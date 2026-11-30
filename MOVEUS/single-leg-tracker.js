const SINGLE_LEG_INTERVAL = 120;
const SINGLE_LEG_STABLE_HITS = 3;
const SINGLE_LEG_GRACE = 1100;
const SINGLE_LEG_CONFIDENCE = .65;
const SINGLE_LEG_BASE = 'pose-1';
const SINGLE_LEG_RAISED = 'pose-2';
const SINGLE_LEG_TRAINING = {
  url: './MOVE-US-single-leg-balance-training-data.json',
  featureVersion: BODY_POSE_FORMAT.version,
  inputSize: BODY_POSE_FORMAT.columns.length,
  labels: [SINGLE_LEG_BASE, SINGLE_LEG_RAISED],
  loadError: '싱글 레그 밸런스 학습 데이터를 불러오지 못했어요.',
  versionError: '싱글 레그 밸런스 학습 데이터의 관절 형식이 다릅니다.',
  sampleError: () => '싱글 레그 밸런스의 두 자세 샘플 형식을 확인해 주세요.'
};

let singleLegModel = null;
let singleLegModelError = '';
let singleLegTraining = false;
let singleLegPending = false;
let singleLegRun = null;

function resetSingleLegTracker(resetError = false) {
  singleLegRun = null;
  if (resetError) singleLegModelError = '';
}

function storedSingleLegSamples() {
  const saved = JSON.parse(localStorage.getItem(POSE_LAB_STORAGE_KEY) ?? 'null');
  if (!Array.isArray(saved?.datasets)) return null;

  for (const data of [...saved.datasets].reverse()) {
    if (data?.featureVersion !== SINGLE_LEG_TRAINING.featureVersion) continue;
    const exercise = String(data.exercise ?? '').replace(/\s/g, '');
    if (!isSingleLegDataset(exercise) && !/^싱글레그(?:밸런스|발란스)$/.test(exercise)) continue;

    const labels = Object.entries(data.labels ?? {});
    const base = labels.find(([, name]) => /^기본\s*자세$/.test(String(name).trim()));
    const raised = labels.find(([, name]) => /^다리\s*든\s*자세$/.test(String(name).trim()));
    if (!base || !raised) continue;

    const samples = {
      [SINGLE_LEG_BASE]: data.samples?.[base[0]],
      [SINGLE_LEG_RAISED]: data.samples?.[raised[0]]
    };
    try {
      return validatePoseTrainingSamples({ featureVersion: data.featureVersion, samples }, SINGLE_LEG_TRAINING);
    } catch {
      // 이 칸에 학습할 샘플이 부족하면 다른 칸을 확인합니다.
    }
  }
  return null;
}

async function loadSingleLegSamples() {
  try {
    return await loadPoseTrainingSamples(SINGLE_LEG_TRAINING);
  } catch (fileError) {
    try {
      const samples = storedSingleLegSamples();
      if (samples) return samples;
    } catch (storageError) {
      console.warn('[MOVE:US] 학습실의 싱글 레그 밸런스 데이터:', storageError);
    }
    throw fileError;
  }
}

async function prepareSingleLegModel() {
  if (singleLegModel || singleLegTraining || singleLegModelError) return;
  singleLegTraining = true;
  try {
    const samples = await loadSingleLegSamples();
    singleLegModel = await trainPoseClassifier(samples, SINGLE_LEG_TRAINING.labels, { normalize: false });
  } catch (error) {
    singleLegModelError = String(error?.message || error);
    console.warn('[MOVE:US] 싱글 레그 밸런스 학습 오류:', error);
  } finally {
    singleLegTraining = false;
  }
}

function acceptSingleLegLabel(run, label) {
  if (!label) {
    run.candidate = null;
    run.hits = 0;
    return;
  }
  run.lastSeen = Date.now();
  run.hits = label === run.candidate ? run.hits + 1 : 1;
  run.candidate = label;
  if (run.hits < SINGLE_LEG_STABLE_HITS) return;

  if (label === SINGLE_LEG_BASE) {
    const completed = run.phase === 'raised';
    run.phase = 'ready';
    if (completed) pedalOnce();
  } else if (label === SINGLE_LEG_RAISED && run.phase === 'ready') {
    run.phase = 'raised';
  }
}

function isSingleLegRunCurrent(run) {
  return run === singleLegRun && run.generation === squatGeneration && squatCameraActive &&
    screenMode === 'game' && gamePhase === 'pedal' && !gamePaused &&
    Date.now() - run.lastSeen <= SINGLE_LEG_GRACE;
}

async function classifySingleLeg(run, inputs) {
  singleLegPending = true;
  try {
    const [result] = await singleLegModel.classify(inputs);
    if (!isSingleLegRunCurrent(run)) return;
    const label = result?.confidence >= SINGLE_LEG_CONFIDENCE &&
      SINGLE_LEG_TRAINING.labels.includes(result.label) ? result.label : null;
    acceptSingleLegLabel(run, label);
  } catch (error) {
    if (!isSingleLegRunCurrent(run)) return;
    singleLegModel = null;
    singleLegModelError = '싱글 레그 밸런스의 자세 인식 중 오류가 발생했어요.';
    resetSingleLegTracker();
    console.warn('[MOVE:US] 싱글 레그 밸런스 분류 오류:', error);
  } finally {
    singleLegPending = false;
  }
}

function updateSingleLegTracker() {
  if (screenMode === 'game' && squatCameraActive &&
      (gamePhase === 'boatApproach' || gamePhase === 'boatBoard' || gamePhase === 'pedal')) {
    prepareSingleLegModel();
  }
  if (screenMode !== 'game' || !squatCameraActive || gamePhase !== 'pedal' || gamePaused || !singleLegModel) {
    resetSingleLegTracker();
    return;
  }

  const now = Date.now();
  if (!singleLegRun || !isSingleLegRunCurrent(singleLegRun)) {
    singleLegRun = {
      generation: squatGeneration, phase: 'start', lastSeen: now,
      nextAt: 0, lastPose: null, candidate: null, hits: 0
    };
  }
  const run = singleLegRun;
  const pose = squatPoses[0];
  if (!pose) {
    acceptSingleLegLabel(run, null);
  } else if (pose !== run.lastPose && now >= run.nextAt && !singleLegPending && !spaceHeld) {
    run.lastPose = pose;
    run.nextAt = now + SINGLE_LEG_INTERVAL;
    const inputs = bodyPoseInputs(pose, squatVideo?.elt);
    if (inputs) classifySingleLeg(run, inputs);
    else acceptSingleLegLabel(run, null);
  }
}
