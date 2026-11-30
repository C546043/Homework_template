// 스쿼트 자세로 점프를 제어하고, 푸시업과 카메라 및 BodyPose를 공유합니다.

const SQUAT_JOINT_CONFIDENCE = 0.25;
const SQUAT_DRAW_CONFIDENCE = 0.12;
const SQUAT_CLASS_CONFIDENCE = 0.68;
const SQUAT_CLASSIFY_INTERVAL = 180;
const SQUAT_STABLE_HITS = 3;
const SQUAT_LOST_RESET_MS = 1400;
const SQUAT_TRAINING = {
  url: './MOVE-US-squat-training-data.json',
  featureVersion: 'squat-8-features-v2-three-point',
  labels: ['standing', 'squatting'],
  loadError: '학습 데이터 JSON을 읽지 못했습니다. Live Server로 실행하고 JSON 파일이 같은 폴더에 있는지 확인해 주세요.',
  versionError: '학습 데이터 특징 버전이 다릅니다.',
  sampleError: label => `${label} 학습 데이터 형식이 올바르지 않아요.`
};
// 어깨, 엉덩이, 무릎 순서입니다.
const SQUAT_JOINTS = {
  left: [5, 11, 13],
  right: [6, 12, 14]
};
const SQUAT_LINKS = [
  [5,6], [5,7], [7,9], [6,8], [8,10],
  [5,11], [6,12], [11,12], [11,13], [13,15], [12,14], [14,16]
];

let squatVideo = null;
let squatBodyPose = null;
let squatPoses = [];
let squatNet = null;
let squatNetTrained = false;
let squatCameraActive = false;
let squatCameraLoading = false;
let squatCameraError = '';
let squatPending = 0;
let squatPhase = 'needStanding';
let squatStableLabel = null;
let squatStableHits = 0;
let squatLastPoseAt = 0;
let squatLastClassifyAt = 0;
let squatClassifyPending = false;
let squatGeneration = 0;

const squatElement = id => document.getElementById(id);

function initSquatTracker() {
  squatElement('squat-retry').addEventListener('click', startSquatCamera);
}

function onSquatScreenChange(next) {
  if (next === 'game') {
    startSquatCamera();
  } else {
    stopSquatCamera();
  }
}

function resetSquatTrackerRound() {
  squatPending=0;
  squatPhase='needStanding';
  squatStableLabel=null;
  squatStableHits=0;
  squatLastPoseAt=Date.now();
}

// SQUAT LAB 학습 데이터와 같은 순서로 8개 특징을 계산합니다.
function squatMakeFeatures(pose) {
  return selectPoseFeatures(pose, squatVideo?.elt, SQUAT_JOINTS, SQUAT_JOINT_CONFIDENCE,
    ([shoulder, hip, knee], { width, height }) => {
      const torso = Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y);
      if (torso < 12) return null;

      return [
        (shoulder.y + hip.y) / (2 * height),
        shoulder.y / height,
        hip.y / height,
        knee.y / height,
        (knee.y - hip.y) / height,
        (hip.y - shoulder.y) / height,
        Math.abs(knee.x - hip.x) / width,
        poseJointAngle(shoulder, hip, knee) / 180
      ];
    }
  );
}

async function squatLoadAndTrain() {
  if (squatNetTrained && squatNet) return;
  const samples = await loadPoseTrainingSamples(SQUAT_TRAINING);
  squatNet = await trainPoseClassifier(samples, SQUAT_TRAINING.labels);
  squatNetTrained=true;
}

async function squatWaitVideoReady(capture) {
  const elt=capture?.elt;
  if (!elt) throw new Error('카메라 영상 객체를 생성하지 못했습니다.');
  if (elt.readyState>=2 && elt.videoWidth>0) return;
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{cleanup();reject(new Error('카메라 영상 준비 시간이 초과됐습니다. 카메라 권한을 확인해 주세요.'));},12000);
    const check=()=>{if(elt.readyState>=2&&elt.videoWidth>0){cleanup();resolve();}};
    const fail=()=>{cleanup();reject(new Error('웹캠 영상에 접근하지 못했습니다.'));};
    const cleanup=()=>{clearTimeout(timer);elt.removeEventListener('loadeddata',check);elt.removeEventListener('error',fail);};
    elt.addEventListener('loadeddata',check);
    elt.addEventListener('error',fail);
    check();
  });
}

async function startSquatCamera() {
  if (screenMode !== 'game' || squatCameraLoading || squatCameraActive) return;
  squatCameraLoading = true;
  squatCameraError = '';
  squatElement('squat-retry').classList.add('hidden');
  const generation=++squatGeneration;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('카메라 지원이 없습니다. Live Server(http://127.0.0.1)에서 실행해 주세요.');
    if (typeof ml5==='undefined') throw new Error('ml5.js가 로드되지 않았습니다. 인터넷 연결을 확인해 주세요.');
    squatVideo = createVideo([]);
    squatVideo.hide();
    const video = squatVideo.elt;
    video.muted = true;
    video.playsInline = true;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: 'user' },
        width: { ideal: POSE_VIEW_WIDTH },
        height: { ideal: POSE_VIEW_HEIGHT }
      }
    });
    if (generation !== squatGeneration) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    video.srcObject = stream;
    await Promise.all([video.play(), squatWaitVideoReady(squatVideo)]);
    if (generation !== squatGeneration) return;

    // 검출기를 사용하기 전에 TensorFlow 모델이 실제로 준비됐는지 기다립니다.
    squatBodyPose=ml5.bodyPose('MoveNet',{
      modelType:'SINGLEPOSE_THUNDER', enableSmoothing:true,minPoseScore:0.15
    });
    if(!squatBodyPose?.ready) throw new Error('BodyPose.ready를 찾을 수 없습니다. ml5.js 버전을 확인해 주세요.');
    await squatBodyPose.ready;
    if(generation!==squatGeneration) return;
    if(!squatBodyPose.model || typeof squatBodyPose.model.estimatePoses!=='function') {
      throw new Error('BodyPose 모델 초기화에 실패했습니다.');
    }

    squatBodyPose.detectStart(squatVideo, results=>{
      if(generation!==squatGeneration) return;
      squatPoses=Array.isArray(results)?results:[];
    });
    await squatLoadAndTrain();
    if(generation!==squatGeneration) return;
    // 한 카메라 / BodyPose를 스쿼트와 푸시업이 함께 사용합니다.
    // 푸시업 모델 로딩 오류가 나도 이미 정상 작동하는 스쿼트는 그대로 유지합니다.
    if (typeof pushupLoadAndTrain === 'function') {
      try { await pushupLoadAndTrain(); }
      catch (error) {
        if (typeof pushupReportTrainingError === 'function') pushupReportTrainingError(error);
        console.error('[MOVE:US] 푸시업 데이터 또는 학습 오류:',error);
      }
    }
    if(generation!==squatGeneration) return;
    squatCameraActive=true;
    resetSquatTrackerRound();
  } catch (error) {
    if (generation !== squatGeneration) return;
    console.error('[MOVE:US] 스쿼트 카메라 오류:', error);
    stopSquatCamera();
    squatCameraError = error?.name === 'NotAllowedError'
      ? '브라우저에서 카메라 권한을 허용한 뒤 다시 연결해 주세요.'
      : String(error?.message || error);
    squatElement('squat-retry').classList.remove('hidden');
  } finally {
    if (generation === squatGeneration) squatCameraLoading = false;
  }
}

function stopSquatCamera() {
  squatGeneration++;
  try { squatBodyPose?.detectStop?.(); } catch (error) { console.warn('BodyPose stop:', error); }
  const video = squatVideo?.elt;
  if (video?.srcObject) {
    for (const track of video.srcObject.getTracks()) track.stop();
    video.srcObject = null;
  }
  squatVideo?.remove();
  squatVideo = null;
  squatBodyPose = null;
  squatPoses = [];
  squatCameraActive = false;
  squatCameraLoading = false;
  squatCameraError = '';
  squatClassifyPending = false;
  squatStableLabel = null;
  squatStableHits = 0;
}

function squatConfirm(label) {
  if(!label) {squatStableLabel=null;squatStableHits=0;return;}
  if(label===squatStableLabel) squatStableHits++;
  else {squatStableLabel=label;squatStableHits=1;}
  if(squatStableHits<SQUAT_STABLE_HITS) return;
  if(squatPhase==='needStanding' && label==='standing') {
    squatPhase='readyForSquat';
  } else if(squatPhase==='readyForSquat' && label==='squatting') {
    squatPhase='needReturn';
  } else if(squatPhase==='needReturn' && label==='standing') {
    squatPhase='readyForSquat';
    const setLimit = Math.min(workout.jump.total, (Math.floor(jumpCount / workout.jump.reps) + 1) * workout.jump.reps);
    if(screenMode==='game' && gamePhase==='jump' && !gamePaused && jumpCount+squatPending<setLimit) {
      squatPending++;
    }
  }
}

function squatClassifyTick(features) {
  if(!features || !squatNetTrained || !squatNet || squatClassifyPending ||
     Date.now()-squatLastClassifyAt<SQUAT_CLASSIFY_INTERVAL) return;
  squatClassifyPending=true;
  squatLastClassifyAt=Date.now();
  const generation = squatGeneration;
  const startSet = Math.floor(jumpCount / workout.jump.reps);
  try {
    squatNet.classify([...features.inputs],(...args)=>{
      squatClassifyPending=false;
      if(generation!==squatGeneration || !squatCameraActive || !squatNetTrained || gamePhase!=='jump' ||
        startSet !== Math.floor(jumpCount / workout.jump.reps)) return;
      const results=Array.isArray(args[0])?args[0]:(Array.isArray(args[1])?args[1]:null);
      if(!results?.length) return;
      const top=results[0];
      const confidence = Number(top.confidence) || 0;
      squatConfirm(confidence>=SQUAT_CLASS_CONFIDENCE?top.label:null);
    });
  } catch(e) {squatClassifyPending=false;console.warn('스쿼트 분류 오류:',e);}
}

function squatDrawPreview() {
  const canvas=squatElement('squat-preview');
  const ctx=canvas?.getContext('2d');
  if(!ctx) return;
  ctx.clearRect(0,0,POSE_VIEW_WIDTH,POSE_VIEW_HEIGHT);
  ctx.fillStyle='#213b45';ctx.fillRect(0,0,POSE_VIEW_WIDTH,POSE_VIEW_HEIGHT);
  const source=squatVideo?.elt;
  if(!source || source.readyState<2 || !source.videoWidth) {
    ctx.font='17px monospace';ctx.fillStyle='#e5eed7';ctx.textAlign='center';
    ctx.fillText(squatCameraLoading?'CAMERA LOADING...':'CAMERA OFF',320,245);
    return;
  }
  const iw=source.videoWidth, ih=source.videoHeight;
  const ratio=Math.min(POSE_VIEW_WIDTH/iw,POSE_VIEW_HEIGHT/ih);
  const dw=iw*ratio, dh=ih*ratio;
  const dx=(POSE_VIEW_WIDTH-dw)/2,dy=(POSE_VIEW_HEIGHT-dh)/2;
  ctx.save();
  ctx.translate(POSE_VIEW_WIDTH, 0);
  ctx.scale(-1, 1);
  // object-fit: contain과 동일한 계산: 모든 영상 프레임이 보이고 잘리는 곳은 없습니다.
  ctx.drawImage(source,dx,dy,dw,dh);
  const pose=squatPoses[0];
  if(pose && squatElement('squat-points')?.checked) {
    const dimensions=poseCoordinateSize(pose, source);
    ctx.translate(dx,dy);ctx.scale(dw/dimensions.width,dh/dimensions.height);
    ctx.lineWidth=2;ctx.strokeStyle='#FFD178';ctx.fillStyle='#73F4B0';
    for(const [ia,ib] of SQUAT_LINKS) {
      const a=pose.keypoints?.[ia],b=pose.keypoints?.[ib];
      if(poseScore(a)>SQUAT_DRAW_CONFIDENCE&&poseScore(b)>SQUAT_DRAW_CONFIDENCE) {
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      }
    }
    for(const kp of pose.keypoints||[]) if(poseScore(kp)>SQUAT_DRAW_CONFIDENCE) {
      ctx.beginPath();ctx.arc(kp.x,kp.y,3,0,Math.PI*2);ctx.fill();
    }
  }
  ctx.restore();
}

function updateSquatTracker() {
  if(screenMode!=='game') return;
  squatDrawPreview();
  if(!squatCameraActive || gamePhase!=='jump' || gamePaused) return;

  // 점프 애니메이션(0.64초) 중에 다음 스쿼트가 잡혀도 큐에 남겨 둡니다.
  if(squatPending>0 && !jumpAnimation && !spaceHeld && jumpCount<workout.jump.total) {
    onActionDown();
    onActionUp();
    if(jumpAnimation) squatPending--;
  }
  const feature=squatPoses.length?squatMakeFeatures(squatPoses[0]):null;
  if(feature) {
    squatLastPoseAt=Date.now();
    squatClassifyTick(feature);
  } else if(Date.now()-squatLastPoseAt>SQUAT_LOST_RESET_MS) {
    squatStableLabel=null;
    squatStableHits=0;
    squatPhase='needStanding';
  }
}
