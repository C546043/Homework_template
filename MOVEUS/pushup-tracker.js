// 팔 펴기 → 굽히기 → 다시 펴기를 감지해 벽 하나를 부숩니다.

const PUSHUP_TRAINING = {
  url: './MOVE-US-knee-pushup-training-data.json',
  featureVersion: 'knee-pushup-8-features-v1-arm',
  labels: ['up', 'down'],
  loadError: '푸시업 학습 데이터 JSON을 불러오지 못했어요. 파일명과 Live Server 실행을 확인해 주세요.',
  versionError: '푸시업 학습 데이터의 특징 버전이 다릅니다.',
  sampleError: label => `${label} 자세 샘플이 24개 이상이며 8개 숫자여야 합니다.`
};
const PUSHUP_JOINT_CONFIDENCE=0.24;
const PUSHUP_CLASS_CONFIDENCE=0.67;
const PUSHUP_STABLE_CLASSIFICATIONS=3;
const PUSHUP_CLASSIFY_INTERVAL_MS=190;
const PUSHUP_LOST_POSE_RESET_MS=1500;
// 어깨, 팔꿈치, 손목 순서입니다.
const PUSHUP_JOINTS = {
  left: [5, 7, 9],
  right: [6, 8, 10]
};

let pushupNet=null;
let pushupNetTrained=false;
let pushupTrainingPromise=null;
let pushupTrainingError='';
let pushupPending=0;
let pushupPhase='needUp';
let pushupStableLabel=null;
let pushupStableHits=0;
let pushupLastPoseAt=0;
let pushupLastClassifyAt=0;
let pushupClassifyPending=false;
let pushupGeneration=0;
let pushupLastPhase='';

function pushupReportTrainingError(error){
  pushupTrainingError=String(error?.message||error||'학습 오류');
}

// KNEE PUSH-UP LAB 학습 데이터와 같은 순서로 8개 특징을 계산합니다.
function pushupMakeFeatures(pose){
  return selectPoseFeatures(pose, squatVideo?.elt, PUSHUP_JOINTS, PUSHUP_JOINT_CONFIDENCE,
    ([shoulder, elbow, wrist], { width, height }) => {
      const upperArm = Math.hypot(shoulder.x - elbow.x, shoulder.y - elbow.y);
      const forearm = Math.hypot(wrist.x - elbow.x, wrist.y - elbow.y);
      if (upperArm < 10 || forearm < 10) return null;

      return [
        poseJointAngle(shoulder, elbow, wrist) / 180,
        shoulder.y / height,
        elbow.y / height,
        wrist.y / height,
        (shoulder.y - wrist.y) / height,
        Math.abs(elbow.y - shoulder.y) / height,
        Math.abs(shoulder.x - wrist.x) / width,
        Math.abs(elbow.x - wrist.x) / width
      ];
    }
  );
}

function pushupLoadAndTrain(){
  if(pushupNetTrained&&pushupNet)return Promise.resolve();
  if(pushupTrainingPromise)return pushupTrainingPromise;
  const job=(async()=>{
    pushupTrainingError='';
    const samples = await loadPoseTrainingSamples(PUSHUP_TRAINING);
    pushupNet = await trainPoseClassifier(samples, PUSHUP_TRAINING.labels);
    pushupNetTrained=true;
  })();
  pushupTrainingPromise=job;
  return job.finally(()=>{if(pushupTrainingPromise===job)pushupTrainingPromise=null;});
}

function resetPushupSequence(){
  pushupPhase='needUp';
  pushupStableLabel=null;
  pushupStableHits=0;
  pushupClassifyPending=false;
  pushupLastPoseAt=Date.now();
  pushupGeneration++;
}
function resetPushupTrackerRound(){
  resetPushupQueue();
  pushupLastPhase='';
}
function onPushupScreenChange(next){
  if(next!=='game'){
    resetPushupQueue();
    pushupLastPhase='';
  }
}
function resetPushupQueue(){
  pushupPending=0;
  resetPushupSequence();
}
// 성공한 KNEE PUSH-UP LAB의 연속 3회 판정 및 상태 전이를 그대로 적용합니다.
function pushupConfirm(label){
  if(!label){pushupStableLabel=null;pushupStableHits=0;return;}
  if(label===pushupStableLabel)pushupStableHits++;
  else{pushupStableLabel=label;pushupStableHits=1;}
  if(pushupStableHits<PUSHUP_STABLE_CLASSIFICATIONS)return;
  if(pushupPhase==='needUp'&&label==='up'){
    pushupPhase='needDown';
  }else if(pushupPhase==='needDown'&&label==='down'){
    pushupPhase='needReturn';
  }else if(pushupPhase==='needReturn'&&label==='up'){
    pushupPhase='needDown';
    if(screenMode==='game'&&gamePhase==='wall'&&!gamePaused){
      const setCeiling = Math.min(workout.wall.total, (Math.floor(wallCount / workout.wall.reps) + 1) * workout.wall.reps);
      if(wallCount+pushupPending<setCeiling){
        pushupPending++;
      }
    }
  }
}
function pushupClassifyTick(feature){
  if(!feature||!pushupNetTrained||!pushupNet||pushupClassifyPending||
    Date.now()-pushupLastClassifyAt<PUSHUP_CLASSIFY_INTERVAL_MS)return;
  pushupClassifyPending=true;
  pushupLastClassifyAt=Date.now();
  const generation=pushupGeneration;
  try{
    pushupNet.classify([...feature.inputs],(...args)=>{
      pushupClassifyPending=false;
      if(generation!==pushupGeneration||!squatCameraActive||gamePhase!=='wall'||gamePaused)return;
      const results=Array.isArray(args[0])?args[0]:Array.isArray(args[1])?args[1]:null;
      if(!results?.length)return;
      const top=results[0];
      const confidence = Number(top.confidence) || 0;
      pushupConfirm(confidence>=PUSHUP_CLASS_CONFIDENCE?top.label:null);
    });
  }catch(error){pushupClassifyPending=false;console.warn('푸시업 분류 오류:',error);}
}

function updatePushupTracker(){
  if(screenMode!=='game')return;
  if(gamePhase==='wall' && pushupLastPhase==='wallTransition'){
    resetPushupSequence();
  }
  pushupLastPhase=gamePhase;
  if(gamePhase!=='wall' || !squatCameraActive || !pushupNetTrained || gamePaused) return;

  // 점프와 벽 파괴 애니메이션은 모두 1인식=1액션으로 연결하고 중복 입력을 제한합니다.
  if(pushupPending>0&&!wallAnimation&&!spaceHeld&&wallCount<workout.wall.total){
    onActionDown();onActionUp();
    if(wallAnimation)pushupPending--;
  }
  const feature=squatPoses.length?pushupMakeFeatures(squatPoses[0]):null;
  if(feature){
    pushupLastPoseAt=Date.now();
    pushupClassifyTick(feature);
  }else if(Date.now()-pushupLastPoseAt>PUSHUP_LOST_POSE_RESET_MS){
    resetPushupSequence();
  }
}
