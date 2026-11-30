(() => {
  const STORAGE_KEY = POSE_LAB_STORAGE_KEY;
  const MIN_SAMPLES = 24;
  const BATCH_SIZE = 24;
  const INTERVAL_MS = 1000 / 8;
  const PREPARE_MS = 8000;
  const MODEL_PATH = './models/movenet-lightning/model.json';
  const DEFAULT_SLOTS = {
    1: ['HipAbduction', ['기본 자세', '왼다리들기', '오른다리들기']],
    3: ['WallAngel', ['팔 들음', '팔 내림']],
    4: ['SingleLegBalance', ['기본 자세', '다리 든 자세']]
  };
  const { formats, bodyInputs, pushupInputs } = PoseLabFeatures;
  const $ = id => document.getElementById(id);
  const canvas = $('preview');
  const ctx = canvas.getContext('2d');
  const video = document.createElement('video');
  video.width = POSE_VIEW_WIDTH;
  video.height = POSE_VIEW_HEIGHT;
  video.playsInline = true;
  video.muted = true;

  let slots = [];
  let activeId = 1;
  let selectedLabel = null;
  let storageUnavailable = false;
  let camera = 'off';
  let cameraSession = 0;
  let videoDeadline = 0;
  let detector = null;
  let detectorLoad = null;
  let trackingSession = 0;
  let trackingStartedAt = null;
  let inferencePending = false;
  let detectorWarmedUp = false;
  let lastVideoTime = -1;
  let nextInferenceAt = 0;
  let pose = null;
  let poseTick = 0;
  let poseReceivedAt = 0;
  let capture = null;
  let training = false;
  let testing = false;
  let testSession = 0;
  let classificationPending = false;
  let nextTestAt = 0;

  function makeSlot(id, format = 'body') {
    const labels = format === 'pushup'
      ? [{ key: 'up', name: '팔 편 자세' }, { key: 'down', name: '팔 굽힌 자세' }]
      : [{ key: 'pose-1', name: '자세 A' }, { key: 'pose-2', name: '자세 B' }];
    return { id, name: '', format, labels, samples: Object.fromEntries(labels.map(label => [label.key, []])), model: null };
  }

  function defaultSlot(id) {
    const slot = makeSlot(id);
    const preset = DEFAULT_SLOTS[id];
    if (!preset) return slot;
    const [name, names] = preset;
    slot.name = name;
    slot.labels = names.map((name, index) => ({ key: `pose-${index + 1}`, name }));
    slot.samples = Object.fromEntries(slot.labels.map(({ key }) => [key, []]));
    return slot;
  }

  function activeSlot() { return slots.find(slot => slot.id === activeId); }
  function sampleCount(slot) { return slot.labels.reduce((sum, label) => sum + slot.samples[label.key].length, 0); }
  function busy() { return capture !== null || training; }

  function trainingLabels(slot) {
    if (!isSingleLegDataset(slot.name)) return slot.labels;
    const poses = slot.labels.filter(label => singleLegSampleName(label.name));
    return new Set(poses.map(label => singleLegSampleName(label.name))).size === SINGLE_LEG_LABELS.length
      ? poses : slot.labels;
  }

  function canTrain(slot, labels = trainingLabels(slot)) {
    return labels.length > 0 && labels.every(label => slot.samples[label.key].length >= MIN_SAMPLES);
  }

  function feedback(message) {
    $('feedback').textContent = storageUnavailable ? `${message} 브라우저 저장이 제한되어 있으니 JSON으로 저장해 주세요.` : message;
  }

  function toDataset(slot) {
    const format = formats[slot.format];
    return {
      app: 'MOVE:US POSE LAB',
      schemaVersion: 1,
      featureVersion: format.version,
      slot: slot.id,
      exercise: slot.name,
      labels: Object.fromEntries(slot.labels.map(label => [label.key, label.name])),
      featureNames: format.columns,
      samples: slot.samples
    };
  }

  function fromDataset(data, id) {
    const format = Object.keys(formats).find(key => formats[key].version === data?.featureVersion);
    if (!format || !data.samples || typeof data.samples !== 'object' || Array.isArray(data.samples)) {
      throw new Error('이 학습실 또는 기존 무릎 푸시업 형식의 JSON을 선택해 주세요.');
    }
    const slot = makeSlot(id, format);
    const keys = Object.keys(data.samples);
    const validKeys = format === 'pushup' ? keys.length === 2 && keys.includes('up') && keys.includes('down')
      : keys.length >= 2 && keys.every(key => /^pose-[1-9]\d*$/.test(key));
    const rowLength = formats[format].columns.length;
    if (!validKeys || !keys.every(key => Array.isArray(data.samples[key]) &&
        data.samples[key].every(row => Array.isArray(row) && row.length === rowLength && row.every(Number.isFinite)))) {
      throw new Error('파일의 자세 이름이나 샘플 형식이 올바르지 않아요.');
    }
    const ordered = format === 'pushup' ? ['up', 'down'] : keys;
    slot.name = typeof data.exercise === 'string' ? data.exercise.trim().slice(0, 40) : '';
    slot.labels = ordered.map((key, i) => ({
      key, name: (typeof data.labels?.[key] === 'string' && data.labels[key].trim().slice(0, 36)) ||
        slot.labels[i]?.name || `자세 ${i + 1}`
    }));
    slot.samples = Object.fromEntries(ordered.map(key => [key, data.samples[key]]));
    if (isSingleLegDataset(slot.name) && SINGLE_LEG_LABELS.every(name =>
      slot.labels.some(label => singleLegSampleName(label.name) === name))) {
      slot.labels = slot.labels.filter(label => {
        if (!/^대기( 자세)?$/.test(label.name) || slot.samples[label.key].length) return true;
        delete slot.samples[label.key];
        return false;
      });
    }
    return slot;
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ activeId, datasets: slots.map(toDataset) }));
      storageUnavailable = false;
    } catch {
      storageUnavailable = true;
    }
  }

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      for (const data of saved?.datasets || []) {
        if (!Number.isSafeInteger(data?.slot) || data.slot < 1 || slots.some(slot => slot.id === data.slot)) continue;
        try { slots.push(fromDataset(data, data.slot)); } catch { storageUnavailable = true; }
      }
      activeId = saved?.activeId || 1;
    } catch { storageUnavailable = true; }
    for (let id = 1; id <= 4; id++) {
      const index = slots.findIndex(slot => slot.id === id);
      if (index < 0) {
        slots.push(defaultSlot(id));
      } else if (id === 2 && slots[index].name === 'Plank' && !sampleCount(slots[index]) &&
          slots[index].labels.map(label => label.name).join('|') === '준비자세|버틴자세|틀린자세-엉덩이 들림') {
        slots[index] = makeSlot(id);
      } else if (Object.hasOwn(DEFAULT_SLOTS, id)) {
        const slot = slots[index];
        const empty = makeSlot(id);
        const blank = !slot.name && JSON.stringify(slot.labels) === JSON.stringify(empty.labels);
        const oldBalancePreset = id === 4 && slot.name === 'SingleLegBalance' &&
          slot.labels.map(label => label.name).join('|') === SINGLE_LEG_LABELS.join('|');
        if (slot.format === 'body' && !sampleCount(slot) && (blank || oldBalancePreset)) {
          slots[index] = defaultSlot(id);
        }
      }
    }
    slots.sort((a, b) => a.id - b.id);
    if (!activeSlot()) activeId = slots[0].id;
  }

  function button(text, action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    element.addEventListener('click', action);
    return element;
  }

  function tabText(slot) { return slot.name ? `${slot.id}번 · ${slot.name}` : `${slot.id}번`; }

  function renderSlots() {
    $('slots').replaceChildren(...slots.map(slot => {
      const tab = button(tabText(slot), () => chooseSlot(slot.id));
      tab.dataset.slot = slot.id;
      tab.setAttribute('aria-pressed', String(slot.id === activeId));
      tab.disabled = busy();
      return tab;
    }));
  }

  function updateCaptureButton() {
    $('start-capture').disabled = busy() || camera !== 'ready' || !selectedLabel;
  }

  function resetPoseSamples(slot, label) {
    const count = slot.samples[label.key].length;
    if (busy() || slot !== activeSlot() || !count) return false;
    if (!window.confirm(`‘${label.name}’ 자세의 샘플 ${count}개를 초기화할까요?`)) return false;

    stopTesting();
    slot.model?.dispose?.();
    slot.model = null;
    slot.samples[label.key] = [];
    persist();
    render();
    showTestPrompt();
    feedback(`‘${label.name}’ 자세의 샘플 ${count}개를 초기화했어요. 다시 수집할 수 있어요.`);
    return true;
  }

  function render() {
    const slot = activeSlot();
    const locked = busy();
    const total = sampleCount(slot);
    renderSlots();
    $('add-slot').disabled = locked;
    $('slot-heading').textContent = `${slot.id}번 데이터`;
    $('total-count').textContent = `총 ${total}개`;
    $('exercise-name').value = slot.name;
    $('exercise-name').disabled = locked;
    $('format').value = slot.format;
    $('format').disabled = locked || total > 0;
    $('format-info').textContent = slot.format === 'pushup' ? '두 자세의 데이터를 기존 게임용 형식으로 저장해요.'
      : '어깨부터 발목까지 보이는 관절을 기록해요. 자세마다 24개 이상 모아 주세요.';
    $('add-label').hidden = slot.format === 'pushup';
    $('add-label').disabled = locked;
    $('labels').replaceChildren(...slot.labels.map((label, i) => {
      const row = document.createElement('div');
      row.className = 'label-row';
      const select = document.createElement('input');
      select.type = 'radio';
      select.name = 'capture-pose';
      select.checked = selectedLabel === label.key;
      select.disabled = locked;
      select.setAttribute('aria-label', `${label.name} 선택`);
      const reset = button('초기화', () => {
        if (resetPoseSamples(slot, label)) $('labels').children[i].querySelector('input[type="radio"]').focus();
      });
      reset.className = 'quiet sample-reset';
      reset.disabled = locked || !slot.samples[label.key].length;
      reset.setAttribute('aria-label', `${label.name} 자세 샘플 초기화`);
      select.addEventListener('change', () => {
        selectedLabel = label.key;
        updateCaptureButton();
        feedback(`${label.name} 선택 · 데이터 수집 시작을 누르세요.`);
      });
      const name = document.createElement('input');
      name.value = label.name;
      name.maxLength = 36;
      name.disabled = locked || slot.format === 'pushup';
      name.setAttribute('aria-label', `${i + 1}번째 자세 이름`);
      name.addEventListener('change', () => {
        const previousLabels = trainingLabels(slot);
        label.name = name.value.trim() || `자세 ${i + 1}`;
        name.value = label.name;
        select.setAttribute('aria-label', `${label.name} 선택`);
        reset.setAttribute('aria-label', `${label.name} 자세 샘플 초기화`);
        persist();
        refreshTrainingLabels(slot, previousLabels);
      });
      const count = document.createElement('span');
      count.textContent = `${slot.samples[label.key].length}개`;
      row.append(select, name, count, reset);
      return row;
    }));
    const readyToTest = canTrain(slot);
    $('train').disabled = locked || !readyToTest;
    $('train').textContent = training ? '학습 중' : slot.model ? '다시 학습' : '학습하기';
    $('test').disabled = !testing && (locked || !readyToTest);
    $('test').textContent = testing ? '테스트 멈추기' : '인식 테스트';
    $('export').disabled = locked || total === 0;
    $('import').disabled = locked || total > 0;
    $('camera-button').textContent = camera === 'off' ? '카메라 켜기' : camera === 'loading' ? '연결 취소' : '카메라 끄기';
    $('camera-status').textContent = { off: '꺼짐', loading: '카메라 연결 중', ready: '미리보기' }[camera];
    $('camera-placeholder').hidden = camera === 'ready';
    $('cancel-capture').hidden = !capture;
    $('capture-status').hidden = !capture;
    updateCaptureButton();
  }

  function showPrediction(message, confidence = null) {
    const text = $('prediction-text');
    const score = $('prediction-confidence');
    const result = confidence !== null;
    const percent = result ? `${Math.round(confidence * 100)}%` : '';
    if (text.textContent !== message) text.textContent = message;
    if (score.textContent !== percent) score.textContent = percent;
    score.hidden = !result;
    $('prediction').classList.toggle('has-result', result);
  }

  function stopTesting() {
    if (testing) stopTracking();
    testing = false;
    testSession++;
    classificationPending = false;
    showTestPrompt();
  }

  function showTestPrompt() {
    showPrediction(canTrain(activeSlot()) ? '저장된 자세로 인식 테스트를 시작할 수 있어요.'
      : `자세마다 샘플을 ${MIN_SAMPLES}개 이상 모아 주세요.`);
  }

  function refreshTrainingLabels(slot, previousLabels) {
    const nextLabels = trainingLabels(slot);
    if (nextLabels.length === previousLabels.length && nextLabels.every((label, i) => label === previousLabels[i])) return;
    stopTesting();
    slot.model?.dispose?.();
    slot.model = null;
    render();
  }

  function chooseSlot(id) {
    if (busy() || id === activeId) return;
    activeId = id;
    selectedLabel = null;
    stopTesting();
    persist();
    render();
    feedback(`${id}번 칸을 열었어요.`);
  }

  async function startCamera() {
    const session = ++cameraSession;
    camera = 'loading';
    videoDeadline = 0;
    render();
    feedback('브라우저에서 카메라 권한을 허용해 주세요.');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Live Server 또는 HTTPS에서 페이지를 열어 주세요.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
      if (session !== cameraSession) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      video.srcObject = stream;
      videoDeadline = performance.now() + 12000;
      Promise.resolve(video.play()).catch(error => {
        if (session !== cameraSession || hasVideoFrame()) return;
        stopCamera();
        feedback(`카메라 영상을 재생하지 못했어요. ${error?.message || error}`);
      });
    } catch (error) {
      if (session !== cameraSession) return;
      stopCamera();
      feedback(error?.name === 'NotAllowedError' ? '브라우저에서 카메라 권한을 허용하고 다시 시도해 주세요.' : String(error?.message || error));
    }
  }

  function hasVideoFrame() {
    return video.srcObject && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0;
  }

  function updateCameraPreview(now) {
    if (camera !== 'loading') return;
    if (hasVideoFrame()) {
      camera = 'ready';
      render();
      if (testing) startTestTracking();
      else feedback('카메라가 연결됐어요. 자세를 선택하고 데이터 수집 시작을 누르세요.');
    } else if (videoDeadline && now >= videoDeadline) {
      stopCamera();
      feedback('카메라 영상 준비 시간이 초과됐어요. 카메라를 다시 켜 주세요.');
    }
  }

  function stopCamera() {
    cameraSession++;
    stopTracking();
    for (const track of video.srcObject?.getTracks() || []) track.stop();
    video.srcObject = null;
    camera = 'off';
    capture = null;
    stopTesting();
    render();
  }

  function withTimeout(promise, milliseconds, message) {
    let timer;
    const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), milliseconds); });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
  }

  async function loadDetector() {
    if (!window.ml5?.bodyPose) throw new Error('관절 인식 라이브러리가 아직 로드되지 않았어요. 인터넷 연결을 확인해 주세요.');
    if (window.location.protocol === 'file:') throw new Error('모델 파일을 읽으려면 Live Server에서 학습실을 열어 주세요.');
    const modelUrl = new URL(MODEL_PATH, document.baseURI).href;
    try {
      const initializing = ml5.bodyPose('MoveNet', {
        modelType: 'SINGLEPOSE_LIGHTNING', enableSmoothing: true, minPoseScore: .15, modelUrl
      });
      // p5 1.x 없이 사용할 때 bodyPose()는 모델 대신 Promise를 반환합니다.
      const ready = Promise.resolve(initializing).then(async model => {
        if (model?.ready) await model.ready;
        if (typeof model?.detect !== 'function') throw new Error('BodyPose API를 사용할 수 없어요.');
        return model;
      });
      const model = await withTimeout(ready, 20000, '모델 준비 시간이 초과됐어요.');
      detectorWarmedUp = false;
      return model;
    } catch (error) {
      console.warn('[MOVE:US] 로컬 MoveNet 모델 로딩 실패', modelUrl, error);
      throw new Error(`학습실의 관절 모델을 열지 못했어요. ${error?.message || error}`);
    }
  }

  function prepareDetector() {
    detectorLoad ||= loadDetector().catch(error => { detectorLoad = null; throw error; });
    return detectorLoad;
  }

  function stopTracking() {
    trackingSession++;
    trackingStartedAt = null;
    pose = null;
  }

  function trackingError(session, message) {
    if (session !== trackingSession) return;
    stopTracking();
    capture = null;
    stopTesting();
    render();
    feedback(message);
  }

  async function startTracking() {
    stopTracking();
    const session = trackingSession;
    $('camera-status').textContent = '관절 모델 준비 중';
    if (capture) $('capture-status').textContent = '관절 인식 모델 준비 중';
    try {
      const model = await prepareDetector();
      if (session !== trackingSession) return;
      detector = model;
      trackingStartedAt = performance.now();
      lastVideoTime = -1;
      nextInferenceAt = 0;
      $('camera-status').textContent = '관절 인식 중';
    } catch (error) {
      trackingError(session, String(error?.message || error));
    }
  }

  async function detectTick(now) {
    if (trackingStartedAt === null || inferencePending || now < nextInferenceAt ||
        !hasVideoFrame() || video.currentTime === lastVideoTime) return;
    const session = trackingSession;
    lastVideoTime = video.currentTime;
    nextInferenceAt = now + 45;
    inferencePending = true;
    try {
      const results = await withTimeout(detector.detect(video), detectorWarmedUp ? 3000 : 15000,
        '카메라 화면에서 관절을 읽는 시간이 초과됐어요.');
      if (session !== trackingSession) return;
      detectorWarmedUp = true;
      pose = results?.[0] || null;
      poseTick++;
      poseReceivedAt = performance.now();
    } catch (error) {
      if (session !== trackingSession) return;
      detectorLoad = null;
      trackingError(session, `관절 인식을 시작하지 못했어요. ${error?.message || error}`);
    } finally {
      inferencePending = false;
    }
  }

  function drawPreview(visiblePose) {
    ctx.fillStyle = '#11242b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!hasVideoFrame()) return;
    const ratio = Math.min(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
    const width = video.videoWidth * ratio, height = video.videoHeight * ratio;
    const x = (canvas.width - width) / 2, y = (canvas.height - height) / 2;
    ctx.save();
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, x, y, width, height);
    if (visiblePose && $('show-joints').checked) {
      const dimensions = poseCoordinateSize(visiblePose, video);
      const pointX = point => x + point.x * width / dimensions.width;
      const pointY = point => y + point.y * height / dimensions.height;
      const points = visiblePose.keypoints;
      const usable = point => poseScore(point) >= .25 && Number.isFinite(point?.x) && Number.isFinite(point?.y);
      ctx.strokeStyle = '#f1c76e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const [a, b] of detector?.getConnections?.() || []) {
        if (!usable(points[a]) || !usable(points[b])) continue;
        ctx.moveTo(pointX(points[a]), pointY(points[a]));
        ctx.lineTo(pointX(points[b]), pointY(points[b]));
      }
      ctx.stroke();
      ctx.fillStyle = '#b9e0a7';
      for (const point of points) {
        if (!usable(point)) continue;
        ctx.beginPath();
        ctx.arc(pointX(point), pointY(point), 3, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function beginCapture() {
    const label = activeSlot().labels.find(candidate => candidate.key === selectedLabel);
    if (busy() || camera !== 'ready' || !label) return;
    stopTesting();
    capture = { label, rows: [], collectAt: null, next: null, lastTick: poseTick };
    render();
    feedback(`${label.name}의 관절을 찾고 있어요. 관절이 잡히면 8초 뒤에 수집을 시작해요.`);
    startTracking();
  }

  function captureTick(now, inputs) {
    if (capture.collectAt === null) {
      if (!inputs) {
        setCaptureStatus('관절을 찾는 중 · 어깨부터 발목까지 화면에 들어오게 맞춰 주세요.');
        if (now - trackingStartedAt > 25000) {
          trackingError(trackingSession, '필요한 관절을 잡지 못했어요. 몸이 잘 보이도록 위치를 맞추고 다시 수집을 시작해 주세요.');
        }
        return;
      }
      capture.collectAt = poseReceivedAt + PREPARE_MS;
      capture.next = capture.collectAt;
    }
    if (now < capture.collectAt) {
      setCaptureStatus(`${capture.label.name} · ${Math.ceil((capture.collectAt - now) / 1000)}초 뒤 시작`);
      return;
    }
    if (now - capture.collectAt > 25000) {
      trackingError(trackingSession, '24개를 모으지 못했어요. 이전에 저장한 데이터는 유지됩니다. 위치를 맞춘 뒤 다시 시도하세요.');
      return;
    }
    if (inputs && poseReceivedAt >= capture.next && poseTick !== capture.lastTick) {
      capture.rows.push(inputs);
      capture.lastTick = poseTick;
      // 놓친 간격을 건너뛰고, 같은 관절 결과를 여러 번 저장하지 않습니다.
      capture.next += (Math.floor((now - capture.next) / INTERVAL_MS) + 1) * INTERVAL_MS;
    }
    const progress = `${capture.rows.length}/${BATCH_SIZE}`;
    setCaptureStatus(inputs ? `${capture.label.name} · ${progress}` : `관절 다시 찾는 중 · ${progress}`);
    if (capture.rows.length !== BATCH_SIZE) return;

    const slot = activeSlot();
    const { label, rows } = capture;
    slot.samples[label.key].push(...rows);
    slot.model?.dispose?.();
    slot.model = null;
    capture = null;
    stopTracking();
    persist();
    render();
    showTestPrompt();
    feedback(`${label.name} ${rows.length}개를 저장했어요. 필요한 샘플이 모두 있으면 바로 인식 테스트를 할 수 있어요.`);
  }

  function setCaptureStatus(message) {
    const status = $('capture-status');
    if (status.textContent !== message) status.textContent = message;
  }

  async function trainSlot(slot, session = null) {
    const labels = trainingLabels(slot);
    if (busy() || !canTrain(slot, labels)) return false;
    training = true;
    render();
    feedback(session === null ? '이 칸에 저장된 자세를 학습 중이에요.' : '저장된 자세로 인식 테스트를 준비 중이에요.');
    let network;
    try {
      await prepareDetector();
      if (session !== null && session !== testSession) return false;
      network = ml5.neuralNetwork({ task: 'classification', debug: false });
      for (const { key } of labels) {
        for (const row of slot.samples[key]) network.addData(row, [key]);
      }
      if (slot.format === 'pushup') network.normalizeData();
      await network.train({ epochs: 50 }, () => {});
      slot.model?.dispose?.();
      slot.model = network;
      if (session === null) feedback('학습이 끝났어요. 수집에 쓰지 않은 자세로 인식 테스트를 해 보세요.');
      return true;
    } catch (error) {
      network?.dispose?.();
      if (session === null || session === testSession) feedback(`학습에 실패했어요. ${error?.message || error}`);
      return false;
    } finally {
      training = false;
      render();
    }
  }

  async function startTestTracking() {
    const slot = activeSlot();
    const session = testSession;
    if (!slot.model) {
      showPrediction('저장된 자세를 학습 중이에요.');
      const ready = await trainSlot(slot, session);
      if (session !== testSession) return;
      if (!ready) {
        stopTesting();
        render();
        return;
      }
    }
    nextTestAt = 0;
    showPrediction('관절 인식을 준비 중이에요.');
    feedback('인식 테스트 중이에요. 카메라 앞에서 자세를 바꿔 보세요.');
    startTracking();
  }

  async function classifyTick(now, inputs) {
    if (!inputs) { showPrediction('필요한 관절이 보이지 않아요.'); return; }
    if (classificationPending || now < nextTestAt) return;
    classificationPending = true;
    nextTestAt = now + 240;
    const session = testSession;
    const slot = activeSlot();
    try {
      const [top] = await slot.model.classify(inputs);
      if (session !== testSession || performance.now() - poseReceivedAt > 600 || !pose) return;
      const label = slot.labels.find(label => label.key === top?.label);
      if (label && top.confidence >= .65) showPrediction(label.name, top.confidence);
      else showPrediction('자세를 확실하게 구분하지 못했어요.');
    } catch {
      if (session !== testSession) return;
      slot.model?.dispose?.();
      slot.model = null;
      stopTesting();
      render();
      feedback('인식 중 오류가 발생했어요. 인식 테스트를 다시 눌러 주세요.');
    } finally {
      if (session === testSession) classificationPending = false;
    }
  }

  function frame(now) {
    updateCameraPreview(now);
    const recent = now - poseReceivedAt <= 600 ? pose : null;
    drawPreview(recent);
    if (trackingStartedAt !== null && (capture || testing)) {
      detectTick(now);
      const extract = activeSlot().format === 'pushup' ? pushupInputs : bodyInputs;
      const inputs = recent ? extract(recent, video) : null;
      if (capture) captureTick(now, inputs);
      else classifyTick(now, inputs);
    }
    requestAnimationFrame(frame);
  }

  function exportSlot() {
    const slot = activeSlot();
    if (busy() || !sampleCount(slot)) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(toDataset(slot), null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = slot.format === 'pushup' ? 'MOVE-US-knee-pushup-training-data.json' : `MOVE-US-pose-slot-${slot.id}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    feedback(`${slot.id}번 칸의 데이터만 JSON으로 내보냈어요.`);
  }

  $('add-slot').addEventListener('click', () => {
    if (busy()) return;
    const id = slots.at(-1).id + 1;
    slots.push(makeSlot(id));
    chooseSlot(id);
  });
  $('exercise-name').addEventListener('change', event => {
    const slot = activeSlot();
    const previousLabels = trainingLabels(slot);
    slot.name = event.target.value.trim();
    $('slots').querySelector(`[data-slot="${slot.id}"]`).textContent = tabText(slot);
    persist();
    refreshTrainingLabels(slot, previousLabels);
  });
  $('format').addEventListener('change', event => {
    const slot = activeSlot();
    if (busy() || sampleCount(slot)) return;
    slots[slots.indexOf(slot)] = { ...makeSlot(slot.id, event.target.value), name: slot.name };
    selectedLabel = null;
    stopTesting();
    persist();
    render();
  });
  $('add-label').addEventListener('click', () => {
    const slot = activeSlot();
    if (busy() || slot.format !== 'body') return;
    const index = slot.labels.length + 1;
    let number = index;
    while (Object.hasOwn(slot.samples, `pose-${number}`)) number++;
    const key = `pose-${number}`;
    slot.labels.push({ key, name: `자세 ${index}` });
    slot.samples[key] = [];
    stopTesting();
    slot.model?.dispose?.();
    slot.model = null;
    persist();
    render();
  });
  $('camera-button').addEventListener('click', () => camera === 'off' ? startCamera() : stopCamera());
  $('start-capture').addEventListener('click', beginCapture);
  $('cancel-capture').addEventListener('click', () => {
    capture = null;
    stopTracking();
    render();
    feedback('이번 묶음의 수집을 취소했어요. 이전 샘플은 그대로 저장돼 있어요.');
  });
  $('train').addEventListener('click', async () => {
    const slot = activeSlot();
    if (busy() || !canTrain(slot)) return;
    stopTesting();
    await trainSlot(slot);
    showTestPrompt();
  });
  $('test').addEventListener('click', () => {
    if (testing) {
      stopTesting();
      render();
      return;
    }
    if (busy() || !canTrain(activeSlot())) return;
    testing = true;
    render();
    if (camera === 'ready') startTestTracking();
    else {
      showPrediction('카메라를 연결하고 있어요.');
      if (camera === 'off') startCamera();
    }
  });
  $('export').addEventListener('click', exportSlot);
  $('import').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const slot = activeSlot();
    if (!file || busy() || sampleCount(slot)) return;
    try {
      const imported = fromDataset(JSON.parse(await file.text()), slot.id);
      if (busy() || sampleCount(slot) || !slots.includes(slot)) throw new Error('활동을 마치고 빈 칸에서 다시 불러와 주세요.');
      slots[slots.indexOf(slot)] = imported;
      if (activeId === slot.id) selectedLabel = null;
      persist();
      render();
      if (activeId === slot.id) showTestPrompt();
      feedback(`${slot.id}번 칸에 데이터를 불러왔어요. 샘플이 충분하면 바로 인식 테스트를 할 수 있어요.`);
    } catch (error) { feedback(String(error?.message || error)); }
  });
  window.addEventListener('pagehide', stopCamera);

  restore();
  render();
  showTestPrompt();
  if (canTrain(activeSlot())) feedback('저장된 샘플로 바로 인식 테스트를 할 수 있어요.');
  else if (storageUnavailable) feedback('자세 수집을 시작할 수 있어요.');
  requestAnimationFrame(frame);
})();
