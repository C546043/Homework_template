// 게임과 자세 학습실이 공유하는 관절 좌표 처리와 분류기 학습.
const POSE_VIEW_WIDTH = 640;
const POSE_VIEW_HEIGHT = 480;
const POSE_LAB_STORAGE_KEY = 'moveus-pose-lab-v1';
const SINGLE_LEG_LABELS = ['RIGHT_FRONT', 'RIGHT_BACK', 'LEFT_FRONT', 'LEFT_BACK'];
const SINGLE_LEG_NAMES = {
  오른발앞으로: 'RIGHT_FRONT', 오른쪽다리앞으로: 'RIGHT_FRONT',
  오른발뒤로: 'RIGHT_BACK', 오른쪽다리뒤로: 'RIGHT_BACK',
  왼발앞으로: 'LEFT_FRONT', 왼쪽다리앞으로: 'LEFT_FRONT',
  왼발뒤로: 'LEFT_BACK', 왼쪽다리뒤로: 'LEFT_BACK'
};

function singleLegSampleName(value) {
  const name = String(value ?? '').toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');
  return SINGLE_LEG_LABELS.find(label => label.replace('_', '') === name) ?? SINGLE_LEG_NAMES[name];
}

function isSingleLegDataset(exercise) {
  return String(exercise ?? '').toLowerCase().replace(/[^a-z]/g, '') === 'singlelegbalance';
}

const poseScore = point => Number(point?.confidence ?? point?.score ?? 0);

function poseCoordinateSize(pose, video) {
  const rawWidth = Number(video?.videoWidth) || POSE_VIEW_WIDTH;
  const rawHeight = Number(video?.videoHeight) || POSE_VIEW_HEIGHT;
  const points = pose?.keypoints || [];
  const maxX = Math.max(0, ...points.map(point => Number(point.x) || 0));
  const maxY = Math.max(0, ...points.map(point => Number(point.y) || 0));
  const usesVideoSize = (maxX > POSE_VIEW_WIDTH + 4 || maxY > POSE_VIEW_HEIGHT + 4) &&
    rawWidth > 0 && rawHeight > 0;
  return usesVideoSize
    ? { width: rawWidth, height: rawHeight }
    : { width: POSE_VIEW_WIDTH, height: POSE_VIEW_HEIGHT };
}

const BODY_POSE_JOINTS = [
  'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow', 'left_wrist', 'right_wrist',
  'left_hip', 'right_hip', 'left_knee', 'right_knee', 'left_ankle', 'right_ankle'
];
const BODY_POSE_FORMAT = {
  version: 'moveus-body-joints-v1',
  columns: BODY_POSE_JOINTS.flatMap(joint => ['x', 'y', 'visible'].map(value => `${joint}_${value}`))
};

function bodyPoseInputs(pose, video) {
  const dimensions = poseCoordinateSize(pose, video);
  const scaleX = (video?.videoWidth || dimensions.width) / dimensions.width;
  const scaleY = (video?.videoHeight || dimensions.height) / dimensions.height;
  const points = BODY_POSE_JOINTS.map((_, index) => {
    const point = pose?.keypoints?.[index + 5];
    return point && poseScore(point) >= .25 && Number.isFinite(point.x) && Number.isFinite(point.y) &&
      point.x >= 0 && point.x <= dimensions.width && point.y >= 0 && point.y <= dimensions.height
      ? { x: point.x * scaleX, y: point.y * scaleY } : null;
  });
  const shoulders = points.slice(0, 2).filter(Boolean);
  const hips = points.slice(6, 8).filter(Boolean);
  if (!shoulders.length || !hips.length || points.filter(Boolean).length < 6) return null;

  const midpoint = pair => pair.length === 1 ? pair[0] : {
    x: (pair[0].x + pair[1].x) / 2, y: (pair[0].y + pair[1].y) / 2
  };
  const anchor = midpoint(hips);
  const shoulder = midpoint(shoulders);
  const torso = Math.hypot(shoulder.x - anchor.x, shoulder.y - anchor.y);
  if (torso < 14) return null;

  // 몸통 길이로 정규화하면서 몸의 방향과 좌우 관절 순서를 보존합니다.
  return points.flatMap(point => point
    ? [(point.x - anchor.x) / torso, (point.y - anchor.y) / torso, 1]
    : [0, 0, 0]);
}

function poseJointAngle(a, b, c) {
  const ax = a.x - b.x, ay = a.y - b.y;
  const cx = c.x - b.x, cy = c.y - b.y;
  const length = Math.hypot(ax, ay) * Math.hypot(cx, cy);
  if (length < 0.0001) return 0;
  const cosine = Math.max(-1, Math.min(1, (ax * cx + ay * cy) / length));
  return Math.acos(cosine) * 180 / Math.PI;
}

function selectPoseFeatures(pose, video, jointsBySide, minConfidence, makeInputs) {
  if (!pose?.keypoints?.length) return null;
  const dimensions = poseCoordinateSize(pose, video);
  const candidates = [];

  for (const [side, indices] of Object.entries(jointsBySide)) {
    const points = indices.map(index => pose.keypoints[index]);
    if (points.some(point => !point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
        poseScore(point) < minConfidence)) continue;
    if (points.some(({ x, y }) => x < 0 || x > dimensions.width || y < 0 || y > dimensions.height)) continue;

    const inputs = makeInputs(points, dimensions);
    if (!inputs || !inputs.every(value => Number.isFinite(value) && Math.abs(value) < 3)) continue;
    const quality = points.reduce((total, point) => total + poseScore(point), 0) / points.length;
    candidates.push({ inputs, quality, side });
  }

  candidates.sort((a, b) => b.quality - a.quality);
  return candidates[0] || null;
}

async function loadPoseTrainingSamples({ url, featureVersion, labels, loadError, versionError, sampleError, inputSize = 8 }) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(loadError);
  return validatePoseTrainingSamples(await response.json(), { featureVersion, labels, versionError, sampleError, inputSize });
}

function validatePoseTrainingSamples(data, { featureVersion, labels, versionError, sampleError, inputSize = 8 }) {
  if (data.featureVersion !== featureVersion) throw new Error(versionError);

  for (const label of labels) {
    const rows = data.samples?.[label];
    if (!Array.isArray(rows) || rows.length < 24 ||
        !rows.every(row => Array.isArray(row) && row.length === inputSize && row.every(Number.isFinite))) {
      throw new Error(sampleError(label));
    }
  }
  return data.samples;
}

async function trainPoseClassifier(samples, labels, { normalize = true } = {}) {
  const network = ml5.neuralNetwork({ task: 'classification', debug: false });
  for (const label of labels) {
    for (const row of samples[label]) network.addData(row, [label]);
  }
  if (normalize) network.normalizeData();
  await new Promise((resolve, reject) => {
    const training = network.train({ epochs: 50 }, (_, error) => error ? reject(error) : resolve());
    training?.then?.(resolve, reject);
  });
  return network;
}
