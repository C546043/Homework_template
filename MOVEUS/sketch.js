// ============================================================
// MOVE:US — STEP 11 / 실제 운동 명칭·주간 경로 3종·불필요한 PREVIEW 표기 삭제
// ① 장애물 점프 (스쿼트)
// ② 페달 보트 (싱글 레그 밸런스)
// ③ 벽 부수기 (무릎 푸시업)
// ④ 사다리 (스탠딩 힙 어브덕션)
// STEP 15: Firebase 로그인 중에는 DAY/진행 중 미션을 계정별로 저장합니다. 오프라인 테스트는 탭 메모리만 사용합니다.
// ============================================================

const GAME_W = 640;
const GAME_H = 360;
const CHARACTER_HEIGHT = 44;
// 각 조각의 위치와 크기입니다. [x, y, 너비, 높이]
const MEADOW_TILES = {
  sky: [0, 0, 32, 80],
  clouds: [32, 0, 192, 80],
  shrubs: [0, 80, 224, 20],
  surface: [0, 100, 64, 32],
  soil: [64, 100, 64, 28],
  wallUpper: [128, 100, 16, 16],
  wallLower: [144, 100, 16, 16],
  ladderRung: [164, 100, 24, 4]
};
let meadowTexture = null;
const LEVEL_W = 4820;
const JUMP_PHASES = ['jump', 'jumpRest'];
const WALL_BLOCK_SIZE = 32;
const WALL_BURST_START = .18;
const WALL_PHASES = ['wallTransition', 'wall', 'wallRest'];
const CLIMB_PHASES = ['ladderTransition', 'climb', 'climbRest', 'ladderWalk', 'climbExit'];
const LADDER_RISE = 285;  // 각 사다리가 화면 높이 가까이 올라가도록 설정
let LADDER_XS = [];
let WALL_START = 0;
const WALL_SPACING = 101;
const LOWER_GROUND_Y = 281;
const FIRST_JUMP_X = 230;
const JUMP_SPACING = 117;
let JUMP_OBSTACLES = [];
let WALL_OBSTACLES = [];

const exerciseTarget = (reps, sets, sides = 1) => ({ reps, sets, turns: sets * sides, total: reps * sets * sides });
const STANDARD_WORKOUT = {
  jump: exerciseTarget(20, 2),
  climb: exerciseTarget(15, 2, 2),
  boat: exerciseTarget(20, 2),
  wall: exerciseTarget(10, 2),
  cook: exerciseTarget(10, 3)
};
const DEMO_WORKOUT = {
  jump: exerciseTarget(3, 1),
  climb: exerciseTarget(3, 1, 2),
  boat: exerciseTarget(6, 1),
  wall: exerciseTarget(3, 1),
  cook: exerciseTarget(3, 1)
};
let workout = STANDARD_WORKOUT;
const EXERCISE_GUIDES = {
  jump: { label: '스쿼트 자세 가이드, 서기와 앉기', frames: ['squat1.png', 'squat2.png'] },
  wall: { label: '무릎 푸시업 자세 가이드, 팔 편 자세와 굽힌 자세', frames: ['pushup.png', 'pushup1.png'] },
  boat: { label: '싱글 레그 밸런스 자세 가이드, 기본 자세와 다리를 뻗은 자세', frames: ['oneleg1.png', 'oneleg2.png'] },
  climb: { label: '스탠딩 힙 어브덕션 자세 가이드, 기본 자세와 다리를 옆으로 든 자세', frames: ['hip1.png', 'hip2.png'] },
  cook: { label: '월 엔젤 자세 가이드, 팔을 내린 W 자세와 올린 Y 자세', frames: ['wallangel1.png', 'wallangel2.png'] }
};
let currentExerciseGuide = null;
const DEMO_DAY_LIMIT = 3;
const WORKOUT_SAVE_VERSION = 11;
// 게임 내부 저장소는 그대로 유지하되, 로그인하면 family-cloud.js가 서버에 동기화합니다.
// 오프라인 테스트에서는 새로고침할 때 초기화됩니다.
const sessionStageProgress = new Map();
const stageActivity = new Map();
const stageReplayCounts = new Map();
const stageUnlockDays = new Map();
// 각 탭의 완료 기록을 별도로 저장하면 동시 플레이나 재전송에도 두 기록이 합쳐집니다.
const stageActivityId = 's' + Array.from(crypto.getRandomValues(new Uint32Array(4)),
  value => value.toString(16).padStart(8, '0')).join('');
const calendarFormatter = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit'
});
const CALENDAR_DAY_MS = 24 * 60 * 60 * 1000;
let cachedCalendarSecond = -1;
let cachedCalendarDay = '';
const DAYS_PER_WEEK = 7;
const PREVIEW_WEEKS_AHEAD = 3; // 현재 주 외에 최대 3주 뒤까지 미리보기
const DAYS_PER_MONTH = 30; // 게임 내 30스테이지를 1개월로 표현 (실제 날짜 제한 없음)
const MONTH_PALETTES = [
  { meadow: '#85B84D', accent: '#F4BE60' },
  { meadow: '#75AC64', accent: '#E8B8EC' },
  { meadow: '#A3B754', accent: '#FFBA8A' },
  { meadow: '#73AE70', accent: '#BCE0EA' }
];
function monthPalette() { return MONTH_PALETTES[Math.floor(completedThrough / DAYS_PER_MONTH) % MONTH_PALETTES.length]; }
let completedThrough = 0; // 순서대로 클리어한 최고 스테이지 번호
let mapWeek = 0; // 0: 1~7, 1: 8~14, 2: 15~21 ... 무제한 페이지 생성
let mapPagePosition = 0;
let mapDrag = null;
let mapCalendarDay = '';
const MAP_SPEECH_LINES = {
  ME: [
    '엄마 모해 빨리와',
    '운덩은 엄마가 하랫잖아',
    '운동이 귀찮라?!',
    '언느 날 따라잡와.',
    '건강하게 오래살오'
  ],
  MOM: [
    '밥 좀 잘 먹고 다녀',
    '빨리 따라와 딸랑구',
    '살 좀 빼야지 ㅋㅋㅋㅋ',
    '꾸준히 하는 게 중요한 거야~~',
    '엄마랑 같이 가자'
  ]
};
let mapSpeech = null;
let mapNoteComposerVersion = 0;

function calendarDay(time) {
  const parts = Object.fromEntries(calendarFormatter.formatToParts(time).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function todayInGame() {
  const now = Date.now();
  const second = Math.floor(now / 1000);
  if (second !== cachedCalendarSecond) {
    cachedCalendarSecond = second;
    cachedCalendarDay = calendarDay(now);
  }
  return cachedCalendarDay;
}

function nextDayUnlockDate() {
  return stageUnlockDays.get(completedThrough) ?? '';
}

function canEnterStage(day) {
  return Number.isInteger(day) && day >= 1 && day <= 9999 &&
    (day <= DEMO_DAY_LIMIT || !window.moveusCloud?.isDemo?.()) &&
    (day <= completedThrough || (day === completedThrough + 1 && nextDayUnlockDate() <= todayInGame()));
}

function latestPlayableDay() {
  return canEnterStage(completedThrough + 1) ? completedThrough + 1 : Math.max(1, completedThrough);
}

function mergeStageActivity(activity) {
  for (const [id, source] of Object.entries(activity ?? {})) {
    if (!/^s[0-9a-f]{32}$/.test(id) || !source) continue;
    const current = stageActivity.get(id) ?? { replays: {}, unlockDays: {} };
    for (const [key, count] of Object.entries(source.replays ?? {})) {
      const day = Number(key);
      if (!Number.isInteger(day) || day < 1 || day > 9999 || !Number.isSafeInteger(count) || count <= 0) continue;
      const previous = current.replays[day] ?? 0;
      if (count <= previous) continue;
      current.replays[day] = count;
      stageReplayCounts.set(day, (stageReplayCounts.get(day) ?? 0) + count - previous);
    }
    for (const [key, date] of Object.entries(source.unlockDays ?? {})) {
      const day = Number(key);
      if (!Number.isInteger(day) || day < 1 || day > 9999 || typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      if (!current.unlockDays[day] || date < current.unlockDays[day]) current.unlockDays[day] = date;
      if (!stageUnlockDays.has(day) || date < stageUnlockDays.get(day)) stageUnlockDays.set(day, date);
    }
    stageActivity.set(id, current);
  }
}

function recordStageClear(day, replay) {
  const recorded = stageActivity.get(stageActivityId);
  const change = replay
    ? { replays: { [day]: (recorded?.replays[day] ?? 0) + 1 } }
    : { unlockDays: { [day]: calendarDay(Date.now() + CALENDAR_DAY_MS) } };
  mergeStageActivity({ [stageActivityId]: change });
}

function clearStageRecords() {
  sessionStageProgress.clear();
  stageActivity.clear();
  stageReplayCounts.clear();
  stageUnlockDays.clear();
}
// 주간 경로는 세 가지 배치를 순환합니다.
// WEEK 1은 원래 길을 그대로 사용합니다. WEEK 2, 3에서 살짝씩 굴곡이 달라집니다.
// WEEK 4에서 다시 첫 번째 길로 돌아오고, 이후 무제한 반복됩니다.
const WEEKLY_PATH_VARIANTS = [
  [
    {x:78,y:251}, {x:157,y:207}, {x:238,y:232},
    {x:322,y:168}, {x:410,y:210}, {x:487,y:148}, {x:563,y:116}
  ],
  [
    {x:78,y:251}, {x:157,y:224}, {x:238,y:188},
    {x:322,y:209}, {x:410,y:170}, {x:487,y:164}, {x:563,y:125}
  ],
  [
    {x:78,y:246}, {x:157,y:193}, {x:238,y:227},
    {x:322,y:239}, {x:410,y:185}, {x:487,y:136}, {x:563,y:156}
  ]
];
const MAP_PIXEL = 3;
const MAP_RIVER_X = 333;
const MAP_TILES = {
  grass: [0, 160, 32, 32],
  river: [32, 160, 24, 72],
  pine: [56, 160, 14, 18],
  bush: [72, 160, 16, 9],
  rock: [88, 160, 10, 7],
  flowers: [100, 160, 12, 6],
  cabin: [116, 160, 22, 17]
};
const MAP_SCENERY = {
  pine: [[8, 66], [35, 54], [62, 78], [90, 48], [123, 72], [149, 57], [176, 78], [275, 35], [296, 62],
    [441, 36], [468, 48], [495, 32], [600, 51], [619, 82], [13, 281], [40, 303], [64, 279], [91, 315],
    [212, 296], [242, 310], [263, 285], [398, 303], [425, 309], [562, 263], [587, 285], [610, 259]],
  bush: [[18, 102], [99, 92], [160, 113], [226, 87], [273, 117], [394, 89], [501, 69], [586, 112],
    [15, 215], [102, 156], [245, 257], [293, 277], [398, 277], [475, 227], [591, 215], [143, 322], [517, 323]],
  rock: [[62, 136], [206, 124], [306, 89], [401, 123], [490, 102], [29, 262], [182, 295], [311, 312], [532, 244], [615, 315]],
  flowers: [[115, 121], [181, 145], [255, 104], [300, 134], [429, 85], [558, 68], [592, 182], [58, 286], [132, 269],
    [256, 272], [295, 232], [412, 264], [463, 266], [529, 304], [568, 234]]
};
const MAP_DIGITS = [
  '111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
  '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111'
];
const MAP_ROUTES = WEEKLY_PATH_VARIANTS.map(buildMapRoute);
function stagePositionsForWeek(week = mapWeek) {
  return WEEKLY_PATH_VARIANTS[week % WEEKLY_PATH_VARIANTS.length];
}
const COOK_PHASES = ['cookTransition', 'cook', 'cookRest', 'cookWalk', 'cookDone'];

let screenMode = 'title';
let currentStage = 1;
let playerX = 90;
let movementSpeed = 4;
let holdLeft = false;
let holdRight = false;
let spaceHeld = false;
let gamePaused = false;
let sceneScale = 1, sceneLeft = 0, sceneTop = 0;

// 첫 미션은 스쿼트, 중간은 보트·푸시업·사다리 중 2개, 마지막은 월 엔젤입니다.
// 스테이지 하나의 조합은 저장/복원하며, 3 DAY마다 중간 운동 3종이 모두 등장합니다.
let gamePhase = 'jump';
let middleMissions = ['boat','wall'];
const skippedMissions = new Set();
let cookSet = 1;
let cookReps = 0;
let cookAction = null;
let cookWalk = null;
let dinnerTimer = 0; // 월 엔젤 3세트 완료 후 식사 등장 → 전달 → 환호까지의 경과 시간
let cookingZoom = 1; // 요리 미션에서는 캐릭터/요리 도구를 1.25배로 보여 줍니다.
let jumpCount = 0;
let jumpAnimation = null;
let wallCount = 0;
let wallAnimation = null;
let wallParticles = []; // 벽이 갈라지는 대신 작은 파편들이 흩어집니다.
let ladderCount = 0;
let climbSection = 0;    // 0: 오른쪽, 1: 왼쪽, 2: 오른쪽, 3: 왼쪽
let ladderStep = 0;
let ladderAnimation = null;
let climbExitX = 0;
let verticalCameraY = 0;
let bannerTimeout = 0;
let bannerSticky = false;
// 종료 시각을 저장해 이어서 플레이할 때 남은 시간을 계산합니다.
const REST_DURATION_SECONDS = 30;
const REST_PHASES = new Set(['jumpRest', 'pedalRest', 'wallRest', 'climbRest', 'cookRest']);
let restUntilMs = 0;
let restPausedAtMs = 0;

// STEP 15-1 — 중간 미션 균형 배정 (기존 Firebase 데이터 구조 변경 없음)
// 매 DAY에는 스쿼트/월 엔젤이 고정이고, 아래 3가지 조합 중 하나가 들어갑니다.
// 3 DAY마다 세 조합을 모두 경험하며 연속된 두 DAY에서는 같은 조합이 나오지 않습니다.
// DAY 번호를 기준으로 결정되므로 새로고침/기기 변경/이어하기에도 안정적입니다.
const MIDDLE_COMBINATIONS = [
  ['boat','wall'],  // 페달 보트 + 무릎 푸시업
  ['boat','climb'], // 페달 보트 + 스탠딩 힙 어브덕션
  ['wall','climb']     // 무릎 푸시업 + 스탠딩 힙 어브덕션
];
const middleCombinationOrders = [];
function combinationOrderForBlock(block) {
  // 순서표는 DAY 1~3부터 필요할 때만 생성합니다. 3개씩 섞되
  // 이전 묶음 마지막 조합과 다음 묶음 첫 조합이 겹치지 않게 합니다.
  while (middleCombinationOrders.length <= block) {
    const index = middleCombinationOrders.length;
    const order = [0,1,2];
    if (index > 0) {
      // Math.random 대신 DAY 묶음 번호로 시드를 만들어 기기마다 같은 결과를 냅니다.
      let seed = (Math.imul(index, 0x85ebca6b) ^ 0x9e3779b9) >>> 0;
      for (let i = order.length-1; i > 0; i--) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const j = Math.floor(seed / 4294967296 * (i+1));
        [order[i],order[j]]=[order[j],order[i]];
      }
      if (order[0] === middleCombinationOrders[index-1][2]) {
        [order[0],order[1]]=[order[1],order[0]];
      }
    }
    middleCombinationOrders.push(order);
  }
  return middleCombinationOrders[block];
}
function pickMiddleMissions() {
  if (workout === DEMO_WORKOUT) return ['boat', 'wall', 'climb'];
  const day = Math.max(1, Math.floor(Number(currentStage) || 1));
  // 개발용 ?testPushup=1은 DAY 1에서만 적용 (이전엔 모든 DAY의 조합을 고정했음).
  if (day === 1 && typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('testPushup') === '1') {
    return ['wall','climb'];
  }
  const block = Math.floor((day-1)/3);
  const order = combinationOrderForBlock(block);
  // 지형 배치/이동 로직에 맞춰 두 미션의 순서는 기존처럼 유지합니다.
  return [...MIDDLE_COMBINATIONS[order[(day-1)%3]]];
}
function applyMissionLayout() {
  // 선택된 미션의 끝을 기준으로 다음 미션을 배치합니다.
  JUMP_OBSTACLES = Array.from({ length: workout.jump.total }, (_, i) => FIRST_JUMP_X + i * JUMP_SPACING);
  const previousJumpEnd = JUMP_OBSTACLES.at(-1) + 38;
  positionPedalRiver(previousJumpEnd + 319);
  // 두 운동이 같은 화면에 등장하지 않도록 충분히 떨어트립니다.
  WALL_START = (middleMissions.includes('boat') ? pedalRiver.exit : previousJumpEnd) + 690;
  WALL_OBSTACLES = Array.from({ length: workout.wall.total }, (_, i) => WALL_START + i * WALL_SPACING);
  const previousMissionEnd = middleMissions.includes('wall')
    ? WALL_OBSTACLES.at(-1) + 45
    : pedalRiver.exit;
  const ladderStart = previousMissionEnd + 690;
  LADDER_XS = Array.from({ length: workout.climb.turns }, (_, i) => ladderStart + 260 * i);
}
function nextMissionAfter(id) {
  const order = ['jump', ...middleMissions, 'cook'];
  return order[order.indexOf(id) + 1] || null;
}
function activeMission() {
  if (JUMP_PHASES.includes(gamePhase)) return 'jump';
  if (PEDAL_PHASES.includes(gamePhase)) return 'boat';
  if (WALL_PHASES.includes(gamePhase)) return 'wall';
  if (CLIMB_PHASES.includes(gamePhase)) return 'climb';
  return 'cook';
}

function skipMission() {
  if (screenMode !== 'game' || gamePaused || gamePhase === 'cleared' || gamePhase === 'cookDone') return;
  const mission = activeMission();
  skippedMissions.add(mission);
  restUntilMs = 0;
  restPausedAtMs = 0;
  onActionUp();
  if (mission === 'jump') {
    jumpAnimation = null;
    resetSquatTrackerRound();
    playerX = JUMP_OBSTACLES.at(-1) + 38;
  } else if (mission === 'boat') {
    resetSingleLegTracker();
    playerX = pedalRiver.exit;
  } else if (mission === 'wall') {
    wallAnimation = null;
    wallParticles = [];
    resetPushupQueue();
    playerX = WALL_OBSTACLES.at(-1) + 45;
  } else if (mission === 'climb') {
    ladderAnimation = null;
    resetBodyExerciseTracker();
    playerX = LADDER_XS.at(-1) + 220;
  } else {
    cookAction = null;
    resetBodyExerciseTracker();
    clearStage();
  }
  if (mission !== 'cook') startNextMission(mission);
  updateRestClock();
  updateMissionHud();
}

function startNextMission(id) {
  const next = nextMissionAfter(id);
  if (next === 'boat') {
    gamePhase = 'boatApproach';
    setBanner('싱글 레그 밸런스로 강을 건너자!', false, 2.2);
  } else if (next === 'wall') {
    gamePhase = 'wallTransition';
    setBanner('다음 미션: 벽 부수기 · 푸시업', false, 2.2);
  } else if (next === 'climb') {
    gamePhase = 'ladderTransition';
    setBanner('다음 미션: 사다리 오르기 · 다리 들기', false, 2.2);
  } else if (next === 'cook') {
    gamePhase = 'cookTransition';
    cookSet = 1; cookReps = 0; cookAction = null;
    setBanner('마지막 미션! 모닥불 요리 · WALL ANGEL', false, 2.7);
  }
  saveProgress();
}
function levelEndX() { return Math.max(LEVEL_W, cookingBaseX() + 450); }
function cookingBaseX() {
  // 사다리를 선택하지 않았다면 낮은 지형에서, 선택했다면 마지막 고지대에서 요리합니다.
  return middleMissions.includes('climb') ? LADDER_XS[workout.climb.turns-1] + 219 : WALL_OBSTACLES[workout.wall.total-1] + 76;
}
function cookingGroundY() {
  return middleMissions.includes('climb') ? levelY(workout.climb.turns) : levelY(0);
}
function cookAvatarX(setNumber) {
  const x = cookingBaseX();
  return x + (setNumber === 1 ? 18 : setNumber === 2 ? 98 : 38); // 불 붙이는 첫 세트에서만 왼쪽으로 20px
}
function setup() {
  const canvas = createCanvas(windowWidth, windowHeight);
  canvas.parent('game-container');
  pixelDensity(1);
  noSmooth();
  loadImage('assets/pixel-meadow.png', texture => { meadowTexture = texture; });
  frameRate(30);
  textFont('monospace');
  loadStageCompletion();
  connectButtons();
  connectMapGestures(canvas.elt);
  showScreen('title');
  if (typeof initSquatTracker === 'function') initSquatTracker();
}

function windowResized() {
  const container = document.getElementById('game-container');
  resizeCanvas(container.clientWidth, container.clientHeight, true);
  noSmooth();
  if (screenMode === 'map') updateFamilyMapProgress();
}

function draw() {
  background(screenMode === 'map' ? monthPalette().meadow : '#069DD7');
  sceneScale = min(width / GAME_W, height / GAME_H);
  sceneLeft = (width - GAME_W * sceneScale) / 2;
  sceneTop = (height - GAME_H * sceneScale) / 2;

  push();
  translate(sceneLeft, sceneTop);
  scale(sceneScale);
  if (screenMode === 'map') drawWorldMap();
  else if (screenMode === 'game') drawStageGame();
  else drawTitleBackground();
  pop();
}

function sceneViewport() {
  return {
    left: -sceneLeft / sceneScale,
    right: (width - sceneLeft) / sceneScale,
    top: -sceneTop / sceneScale,
    bottom: (height - sceneTop) / sceneScale
  };
}

function drawTitleBackground() {
  const view = sceneViewport();
  const { left, right, top, bottom } = view;
  const visibleWidth = right - left;
  const middle = (left + right) / 2;
  const portrait = height > width * 1.3;
  const groundY = Math.round(top + (bottom - top) * (portrait ? .82 : .78));
  const isTitle = screenMode === 'title';
  drawMeadowSky(view);
  if (isTitle) drawTitleLandmarks(view, groundY, portrait);
  drawGround(left, right, groundY, bottom, view);
  if (isTitle) drawTitlePark(view, groundY);
  drawCharacter(middle - min(193, visibleWidth * .32), groundY - CHARACTER_HEIGHT, false, isTitle ? 'MOM' : 'ME');
  drawCharacter(middle + min(173, visibleWidth * .31), groundY - CHARACTER_HEIGHT, false, isTitle ? 'ME' : 'MOM');
}

// ------------------------------------------------------------
// 월드맵 — 주간 경로와 스테이지 선택
// ------------------------------------------------------------
function stageNumberOnPage(i, week = mapWeek) { return week * DAYS_PER_WEEK + i + 1; }
function maxMapWeek() {
  // 현재 해금된 DAY가 속한 주 + 3주까지 미리 볼 수 있습니다.
  // 아직 DAY 1만 열렸어도 WEEK 1~4를 탐색할 수 있습니다.
  return Math.floor((latestPlayableDay() - 1) / DAYS_PER_WEEK) + PREVIEW_WEEKS_AHEAD;
}
function setMapWeek(week, animate = false) {
  const nextWeek = Math.max(0, Math.min(maxMapWeek(), week));
  if (mapWeek !== nextWeek) setMapStatus('');
  mapWeek = nextWeek;
  document.getElementById('map-week-title').textContent = `WEEK ${mapWeek + 1}`;
  if (!animate) mapPagePosition = mapWeek;
}

function familyMapDays() {
  return window.moveusCloud?.familyMapDays?.(latestPlayableDay()) ?? { ME: null, MOM: null };
}

function updateFamilyMapProgress() {
  const chart = document.getElementById('family-map-progress');
  const { ME, MOM } = familyMapDays();
  const markers = [
    { id: 'me', role: 'ME', day: ME, label: '나' },
    { id: 'mom', role: 'MOM', day: MOM, label: '엄마' }
  ];
  const days = markers.map(({ day }) => day).filter(day => Number.isInteger(day) && day > 0);
  chart.classList.toggle('hidden', !days.length);
  if (!days.length || screenMode !== 'map') return;

  const weeks = Math.ceil(Math.max(...days) / DAYS_PER_WEEK);
  const totalDays = weeks * DAYS_PER_WEEK;
  const dayPosition = day => 100 * (day - .5) / totalDays;
  const sameDay = days.length === 2 && ME === MOM;
  const daySpacing = chart.clientWidth / totalDays;
  const compact = totalDays > 21 || daySpacing < 25;
  const closeDays = days.length === 2 && !sameDay && Math.abs(ME - MOM) * daySpacing < 70;
  chart.classList.toggle('same-day', sameDay);
  chart.classList.toggle('close-days', closeDays);
  chart.classList.toggle('compact-scale', compact);

  const scale = document.createDocumentFragment();
  const mark = (className, percent, value) => {
    const element = document.createElement('span');
    element.className = className;
    element.style.left = `${percent}%`;
    if (value !== undefined) element.textContent = value;
    scale.append(element);
  };
  const numberedDays = totalDays <= 21 ? Array.from({ length: totalDays }, (_, i) => i + 1) : [...new Set(days)];
  for (const day of numberedDays) {
    const active = days.includes(day);
    mark('map-progress-day-tick', dayPosition(day));
    if (!compact || active) {
      mark(`map-progress-day-number${active ? ' active' : ''}${closeDays && day === MOM && compact ? ' lower' : ''}`,
        dayPosition(day), day);
    }
  }
  for (let i = 0; i <= Math.min(weeks, 8); i++) {
    const boundary = weeks <= 8 ? i : Math.round(i * weeks / 8);
    mark('map-progress-week-tick', 100 * boundary / weeks);
  }
  const weekLabels = Math.min(weeks, 4, Math.max(1, Math.floor(chart.clientWidth / 90)));
  for (let i = 0; i < weekLabels; i++) {
    const week = weekLabels === 1 ? 1 : 1 + Math.round(i * (weeks - 1) / (weekLabels - 1));
    mark('map-progress-week-number', 100 * (week - .5) / weeks, `WEEK ${week}`);
  }
  document.getElementById('map-progress-scale').replaceChildren(scale);

  for (const { id, role, day, label } of markers) {
    const face = document.getElementById(`map-progress-${id}`);
    const visible = days.includes(day);
    face.classList.toggle('hidden', !visible);
    if (!visible) continue;
    if (!face.hasAttribute('src')) face.src = getCharacterSprite(role, 'portrait').canvas.toDataURL();
    face.alt = `${label} · DAY ${day}`;
    face.style.left = `${dayPosition(day)}%`;
  }
}
function buildMapRoute(positions) {
  const bridgeY = Math.round((positions[3].y + positions[4].y) / (2 * MAP_PIXEL)) * MAP_PIXEL;
  const route = [...positions.slice(0, 4), { x: 342, y: bridgeY }, { x: 396, y: bridgeY }, ...positions.slice(4)];
  const columns = Math.ceil(GAME_W / MAP_PIXEL);
  const rows = Math.ceil(GAME_H / MAP_PIXEL);
  const cells = new Uint8Array(columns * rows);

  for (let segment = 1; segment < route.length; segment++) {
    const from = route[segment - 1], to = route[segment];
    const dx = to.x - from.x, dy = to.y - from.y;
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / MAP_PIXEL);
    for (let step = 0; step <= steps; step++) {
      const x = Math.round((from.x + dx * step / steps) / MAP_PIXEL);
      const y = Math.round((from.y + dy * step / steps) / MAP_PIXEL);
      for (let offsetY = -4; offsetY <= 4; offsetY++) {
        for (let offsetX = -4; offsetX <= 4; offsetX++) {
          const distance = offsetX ** 2 + offsetY ** 2;
          if (distance > 18) continue;
          const index = (y + offsetY) * columns + x + offsetX;
          const layer = distance <= 8 ? 3 : distance <= 13 ? 2 : 1;
          cells[index] = Math.max(cells[index], layer);
        }
      }
    }
  }

  const layers = [[], [], []];
  const speckles = [[], []];
  for (let y = 0; y < rows; y++) {
    let start = 0;
    while (start < columns) {
      const layer = cells[y * columns + start];
      let end = start + 1;
      while (end < columns && cells[y * columns + end] === layer) end++;
      if (layer) layers[layer - 1].push([start * MAP_PIXEL, y * MAP_PIXEL, (end - start) * MAP_PIXEL, MAP_PIXEL]);
      start = end;
    }
    for (let x = 0; x < columns; x++) {
      if (cells[y * columns + x] < 2) continue;
      const noise = (x * 31 + y * 73 + x * y * 17) % 29;
      if (noise < 3) speckles[noise === 0 ? 0 : 1].push([x * MAP_PIXEL, y * MAP_PIXEL]);
    }
  }
  return { bridgeY, layers, speckles };
}

function drawWorldMap() {
  const view = sceneViewport();
  const days = familyMapDays();
  const notes = window.moveusCloud?.familyMapNotes?.() ?? {};
  const { ME, MOM } = days;
  const leader = Number.isInteger(ME) && ME > 0 && Number.isInteger(MOM) && MOM > 0 && ME !== MOM
    ? (ME > MOM ? 'ME' : 'MOM') : null;
  if (!leader) {
    mapSpeech = null;
  } else if (leader !== mapSpeech?.role) {
    const lines = MAP_SPEECH_LINES[leader];
    mapSpeech = { role: leader, message: lines[Math.floor(Math.random() * lines.length)] };
  }
  const calendar = todayInGame();
  if (mapCalendarDay !== calendar) {
    if (mapCalendarDay) setMapStatus('');
    mapCalendarDay = calendar;
    updateFamilyMapProgress();
  }
  if (!mapDrag) {
    const distance = mapWeek - mapPagePosition;
    mapPagePosition = Math.abs(distance) < .002 ? mapWeek : mapPagePosition + distance * .24;
  }
  const pageWidth = view.right - view.left;
  const first = Math.floor(mapPagePosition);
  const last = Math.ceil(mapPagePosition);
  if (first === last && (mapSpeech || notes.ME || notes.MOM)) {
    const title = document.getElementById('map-week-title').getBoundingClientRect();
    const canvas = document.getElementById('game-container').getBoundingClientRect();
    view.title = {
      left: (title.left - canvas.left - sceneLeft - 5) / sceneScale,
      right: (title.right - canvas.left - sceneLeft + 5) / sceneScale,
      top: (title.top - canvas.top - sceneTop - 5) / sceneScale,
      bottom: (title.bottom - canvas.top - sceneTop + 5) / sceneScale
    };
  }
  for (let week = first; week <= last; week++) {
    push();
    translate((week - mapPagePosition) * pageWidth, 0);
    if (first !== last) {
      drawingContext.beginPath();
      drawingContext.rect(view.left, view.top, pageWidth, view.bottom - view.top);
      drawingContext.clip();
    }
    drawMapPage(view, week, days, notes);
    pop();
  }
}

function drawMapPage(view, week, days, notes) {
  const positions = stagePositionsForWeek(week);
  noStroke();
  drawMapTerrain(view);
  drawMapTrail(MAP_ROUTES[week % MAP_ROUTES.length]);
  const playableDay = latestPlayableDay();
  for (let i = 0; i < DAYS_PER_WEEK; i++) {
    const badgeRight = positions[i + 1] ? positions[i + 1].x - 24 : view.right;
    drawStageIcon(positions[i], stageNumberOnPage(i, week), monthPalette().accent, playableDay, badgeRight);
  }
  drawMapCharacters(positions, week, days, notes, view);
}

function drawMapCharacters(positions, week, days, notes, view) {
  const first = stageNumberOnPage(0, week);
  const together = days.ME === days.MOM;
  const speakers = [];
  for (const role of ['ME', 'MOM']) {
    const day = days[role];
    if (day === null || day < first || day >= first + DAYS_PER_WEEK) continue;
    const stage = positions[day - first];
    const x = stage.x + (together ? (role === 'ME' ? -18 : 18) : 0);
    const feetY = stage.y - 25;
    fill('#416639');
    rect(x - 15, feetY - 2, 30, 3);
    drawCharacter(x - 15, feetY - CHARACTER_HEIGHT, false, role);
    const message = notes[role] || (role === mapSpeech?.role ? mapSpeech.message : '');
    if (message) speakers.push({ message, x, headY: feetY - CHARACTER_HEIGHT });
  }
  const obstacles = view.title ? [view.title] : [];
  for (const { message, x, headY } of speakers.sort((a, b) => b.headY - a.headY)) {
    const titleRoom = view.title && headY < view.title.bottom + 105
      ? Math.max(view.title.left - view.left, view.right - view.title.right) - 18 : Infinity;
    const maxWidth = Math.min(248, Math.max(120 / sceneScale, titleRoom), (view.right - view.left - 24) / speakers.length);
    obstacles.push(drawMapSpeechBubble(message, x, headY, view, maxWidth, obstacles));
  }
}

function drawMapSpeechBubble(message, x, headY, view, maxWidth, obstacles) {
  push();
  const fontSize = Math.max(11, 13 / sceneScale);
  textFont('Malgun Gothic', fontSize);
  textStyle(BOLD);
  textAlign(CENTER, CENTER);
  noStroke();

  const lines = [];
  let line = '';
  for (const character of message) {
    if (line && textWidth(line + character) > maxWidth - 16) {
      lines.push(line.trimEnd());
      line = character.trimStart();
    } else {
      line += character;
    }
  }
  if (line) lines.push(line.trimEnd());
  const lineHeight = Math.ceil(fontSize * 1.35);
  const boxW = Math.ceil(Math.max(...lines.map(part => textWidth(part)))) + 16;
  const boxH = lineHeight * lines.length + 10;
  const preferredLeft = Math.round(constrain(x - boxW / 2, view.left + 4, view.right - boxW - 6));
  const headGap = sceneScale < 1 ? 32 / sceneScale : 6;
  const minBottom = Math.ceil(view.top + boxH + 4);
  const preferredBottom = Math.max(minBottom, Math.round(headY - headGap));
  let left = preferredLeft;
  let bottom = preferredBottom;
  let bestDistance = Infinity;
  const leftOptions = [preferredLeft, ...obstacles.flatMap(box => [Math.floor(box.left - boxW - 8), Math.ceil(box.right + 8)])];
  const bottomOptions = [preferredBottom, ...obstacles.map(box => Math.floor(box.top - 11))];
  for (const optionBottom of bottomOptions) {
    if (optionBottom < minBottom || optionBottom > preferredBottom) continue;
    for (const optionLeft of leftOptions) {
      if (optionLeft < view.left + 3 || optionLeft + boxW > view.right - 5) continue;
      if (obstacles.some(box => optionLeft < box.right + 4 && optionLeft + boxW > box.left - 4 &&
          optionBottom + 8 > box.top && optionBottom - boxH < box.bottom + 8)) continue;
      const anchorOffset = Math.max(optionLeft - x, x - optionLeft - boxW, 0);
      const distance = Math.abs(optionLeft - preferredLeft) + (preferredBottom - optionBottom) * 2 + anchorOffset * 2;
      if (distance >= bestDistance) continue;
      bestDistance = distance;
      left = optionLeft;
      bottom = optionBottom;
    }
  }
  const top = bottom - boxH;
  const tailX = Math.round(constrain(x, left + 7, left + boxW - 7));

  fill('#43613d');
  rect(left + 3, top + 3, boxW, boxH);
  fill('#273d32');
  rect(left, top, boxW, boxH);
  rect(tailX - 5, bottom - 2, 10, 7);
  rect(tailX - 2, bottom + 5, 4, 3);
  fill('#ffffff');
  rect(left + 2, top + 2, boxW - 4, boxH - 4);
  rect(tailX - 3, bottom - 2, 6, 5);
  rect(tailX - 1, bottom + 3, 2, 2);
  fill('#273d32');
  for (const [index, part] of lines.entries()) {
    text(part, left + boxW / 2, top + 5 + (index + .5) * lineHeight);
  }
  pop();
  return { left, top, right: left + boxW, bottom };
}

function drawMapTile(tile, x, y) {
  if (meadowTexture) image(meadowTexture, x, y, tile[2] * MAP_PIXEL, tile[3] * MAP_PIXEL, ...tile);
}

function drawMapTerrain(view) {
  const grassHeight = MAP_TILES.grass[3] * MAP_PIXEL;
  const grassStart = Math.floor(view.top / grassHeight) * grassHeight;
  for (let y = grassStart; y < view.bottom; y += grassHeight) {
    drawMeadowStrip(MAP_TILES.grass, view.left, view.right, y, y + grassHeight, MAP_PIXEL);
  }

  const riverHeight = MAP_TILES.river[3] * MAP_PIXEL;
  const riverStart = Math.floor(view.top / riverHeight) * riverHeight;
  if (meadowTexture) {
    for (let y = riverStart; y < view.bottom; y += riverHeight) drawMapTile(MAP_TILES.river, MAP_RIVER_X, y);
  } else {
    fill('#40B2D8');
    rect(MAP_RIVER_X + 15, view.top, 45, view.bottom - view.top);
  }

  // 화면 바깥에서도 초원과 숲이 이어집니다.
  const firstRow = Math.floor((view.top - 54) / GAME_H) * GAME_H;
  const firstColumn = Math.floor((view.left - 48) / GAME_W) * GAME_W;
  for (let row = firstRow; row < view.bottom; row += GAME_H) {
    const mirrored = Math.abs(row / GAME_H) % 2 === 1;
    for (let column = firstColumn; column < view.right; column += GAME_W) {
      for (const [name, spots] of Object.entries(MAP_SCENERY)) {
        const tile = MAP_TILES[name];
        const tileWidth = tile[2] * MAP_PIXEL;
        for (const [x, y] of spots) {
          const left = column + (mirrored ? GAME_W - x - tileWidth : x);
          const top = y + row;
          if (mirrored && left < MAP_RIVER_X + 72 && left + tileWidth > MAP_RIVER_X) continue;
          if (left + tileWidth <= view.left || left >= view.right ||
              top + tile[3] * MAP_PIXEL <= view.top || top >= view.bottom) continue;
          drawMapTile(tile, left, top);
        }
      }
    }
  }
  drawMapTile(MAP_TILES.cabin, 477, 267);
}

function drawMapTrail(route) {
  const trailColors = ['#829545', '#AD824E', '#DDB57A'];
  for (const [index, runs] of route.layers.entries()) {
    fill(trailColors[index]);
    for (const run of runs) rect(...run);
  }
  const speckleColors = ['#BA9059', '#F0CA8E'];
  for (const [index, spots] of route.speckles.entries()) {
    fill(speckleColors[index]);
    for (const [x, y] of spots) rect(x, y, MAP_PIXEL, MAP_PIXEL);
  }

  const bridgeX = 342;
  const bridgeY = route.bridgeY - 15;
  fill('#543B30'); rect(bridgeX, bridgeY + 3, 54, 30);
  fill('#9E5A39'); rect(bridgeX, bridgeY, 54, 30);
  fill('#CC8D56'); rect(bridgeX + 3, bridgeY + 6, 48, 18);
  fill('#A96E43');
  for (let x = bridgeX + 9; x < bridgeX + 51; x += 9) rect(x, bridgeY + 6, 3, 18);
  fill('#F0BD78');
  rect(bridgeX, bridgeY, 54, 3);
  rect(bridgeX, bridgeY + 24, 54, 3);
  fill('#704733');
  for (const x of [bridgeX + 3, bridgeX + 45]) {
    rect(x, bridgeY - 3, 6, 9);
    rect(x, bridgeY + 24, 6, 9);
  }
}

function drawStageIcon(stage, number, accent, playableDay, badgeRight) {
  const left = Math.round((stage.x - 21) / MAP_PIXEL) * MAP_PIXEL;
  const top = Math.round((stage.y - 21) / MAP_PIXEL) * MAP_PIXEL;
  const completed = number <= completedThrough;
  const playable = number === playableDay && !completed;
  const monthly = number % DAYS_PER_MONTH === 0;
  const weekly = number % DAYS_PER_WEEK === 0;
  const border = playable ? '#6E452E' : completed ? '#365A45' : '#444D43';
  const face = playable ? '#FFE092' : completed ? '#BFE09A' : '#B0B6A3';
  const shade = playable ? '#D79549' : completed ? '#80AD68' : '#7D8B77';
  const ink = '#293C34';

  if (playable) {
    fill('#FFF1AF');
    rect(left - 3, top, 48, 42);
    rect(left, top - 3, 42, 48);
  }
  fill('#4F713B'); rect(left + 3, top + 6, 42, 42);
  fill(border); rect(left + 3, top, 36, 42); rect(left, top + 3, 42, 36);
  fill(shade); rect(left + 3, top + 3, 36, 36);
  fill(face); rect(left + 6, top + 6, 30, 24);
  fill(border); rect(left + 6, top + 30, 30, 9);

  fill(ink);
  drawMapNumber(number, left + 21, top + 9);
  textAlign(CENTER, CENTER);
  textStyle(BOLD);
  textSize(8);
  fill('#FFF8E3');
  text(playable ? 'PLAY' : completed ? 'REPLAY' : 'LOCK', left + 21, top + 34);

  if (weekly || monthly) {
    fill(border); rect(left + 39, top - 15, 3, 18);
    fill(monthly ? '#D8B7F1' : accent); rect(left + 42, top - 15, 9, 6);
    rect(left + 42, top - 9, 6, 3);
  }
  textStyle(NORMAL);
  const replays = stageReplayCounts.get(number) ?? 0;
  if (completed && replays > 0) drawStageReplayCount(left, top, replays + 1, badgeRight);
}

function drawStageReplayCount(left, top, count, badgeRight) {
  const label = `${count}회\u2009누적!`;
  push();
  const ctx = drawingContext;
  ctx.font = `bold ${Math.max(13, 10.5 / sceneScale)}px "Press Start 2P", "Malgun Gothic", sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  translate(Math.min(left + 32, badgeRight - ctx.measureText(label).width - 5), top + 47);
  rotate(-.10);
  ctx.lineJoin = 'bevel';
  ctx.strokeStyle = '#fff4d8';
  ctx.lineWidth = Math.max(1.7, 1.65 / sceneScale);
  ctx.fillStyle = '#bc283e';
  ctx.strokeText(label, 0, 0);
  ctx.fillText(label, 0, 0);
  ctx.fillStyle = '#e74750';
  ctx.fillRect(-5, 6, 2, 2);
  ctx.fillRect(-3, 3, 2, 2);
  pop();
}

function drawMapNumber(number, centerX, top) {
  const digits = String(number).padStart(2, '0');
  const unit = digits.length < 3 ? MAP_PIXEL : digits.length < 5 ? 2 : 1;
  const width = (digits.length * 4 - 1) * unit;
  const start = Math.round(centerX - width / 2);
  for (const [index, digit] of [...digits].entries()) {
    const pixels = MAP_DIGITS[Number(digit)];
    for (let i = 0; i < pixels.length; i++) {
      if (pixels[i] === '1') rect(start + (index * 4 + i % 3) * unit, top + Math.floor(i / 3) * unit, unit, unit);
    }
  }
}

// 캔버스가 화면 전체 크기이므로 클릭한 위치를 맵 좌표로 환산합니다.
function selectMapDay(canvasX, canvasY) {
  const mapX = (canvasX - sceneLeft) / sceneScale;
  const mapY = (canvasY - sceneTop) / sceneScale;

  const positions = stagePositionsForWeek();
  for (let i=0; i<DAYS_PER_WEEK; i++) {
    const stage=positions[i], number=stageNumberOnPage(i);
    if (abs(mapX-stage.x)<=24 && abs(mapY-stage.y)<=24) {
      if (canEnterStage(number)) {
        enterStage(number);
      } else if (number === completedThrough + 1 && nextDayUnlockDate()) {
        setMapStatus(`DAY ${number}은 ${nextDayUnlockDate()} 00:00에 열려요.`);
      } else {
        setMapStatus(`DAY ${number}은(는) 아직 잠겨 있어요. 오늘 플레이할 수 있는 DAY는 ${latestPlayableDay()}까지예요.`);
      }
      return false;
    }
  }
}

function connectMapGestures(canvas) {
  let lastWheelAt = -Infinity;
  let wheelDistance = 0;
  let wheelHandled = false;
  const root = document.getElementById('game-root');

  root.addEventListener('wheel', event => {
    if (screenMode !== 'map' || event.ctrlKey || event.target?.closest?.('#family-progress, #family-auth, #map-note')) return;
    event.preventDefault();
    if (event.timeStamp - lastWheelAt > 160) {
      wheelDistance = 0;
      wheelHandled = false;
    }
    lastWheelAt = event.timeStamp;
    if (mapDrag || wheelHandled) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
    wheelDistance += delta * unit;
    if (Math.abs(wheelDistance) < 32) return;
    wheelHandled = true;
    setMapWeek(mapWeek + Math.sign(wheelDistance), true);
  }, { passive: false });

  canvas.addEventListener('pointerdown', event => {
    if (screenMode !== 'map' || event.button !== 0 || mapDrag || mapPagePosition !== mapWeek) return;
    mapDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (mapDrag?.id !== event.pointerId) return;
    const dx = event.clientX - mapDrag.x;
    const dy = event.clientY - mapDrag.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 8) mapDrag.moved = true;
    if (!mapDrag.moved) return;
    const offset = Math.max(-1, Math.min(1, dx / canvas.getBoundingClientRect().width));
    mapPagePosition = Math.max(0, Math.min(maxMapWeek(), mapWeek - offset));
  });
  canvas.addEventListener('pointerup', event => {
    if (mapDrag?.id !== event.pointerId) return;
    const drag = mapDrag;
    mapDrag = null;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    const bounds = canvas.getBoundingClientRect();
    if (Math.abs(dx) >= Math.min(80, bounds.width * .16) && Math.abs(dx) > Math.abs(dy)) {
      setMapWeek(mapWeek - Math.sign(dx), true);
    } else if (!drag.moved && Math.max(Math.abs(dx), Math.abs(dy)) < 8) {
      selectMapDay((event.clientX - bounds.left) * width / bounds.width,
        (event.clientY - bounds.top) * height / bounds.height);
    }
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, event => {
      if (mapDrag?.id === event.pointerId) mapDrag = null;
    });
  }
}

// ------------------------------------------------------------
// 화면 전환, 저장, 복원
// ------------------------------------------------------------
function showScreen(next) {
  const splitChanged = (screenMode === 'game') !== (next === 'game');
  if (screenMode === 'game' && next !== 'game') saveProgress();
  if (next === 'map' && screenMode !== 'map') mapSpeech = null;
  screenMode = next;
  document.getElementById('game-root').classList.toggle('game-split', next === 'game');
  if (splitChanged) windowResized();
  mapDrag = null;
  document.getElementById('game-container').classList.toggle('map-gestures', next === 'map');
  if (typeof onSquatScreenChange === 'function') onSquatScreenChange(next);
  if (typeof onPushupScreenChange === 'function') onPushupScreenChange(next);
  if (splitChanged && typeof resetBodyExerciseTracker === 'function') resetBodyExerciseTracker();
  if (splitChanged) resetSingleLegTracker();
  for (const id of ['title', 'map', 'game', 'howto']) {
    document.getElementById(`${id}-screen`).classList.toggle('hidden', id !== next);
  }
  resetMapNoteComposer();
  if (next === 'map') updateFamilyMapProgress();
  holdLeft = false;
  holdRight = false;
  spaceHeld = false;
  document.getElementById('pause-panel').classList.add('hidden');
  document.getElementById('stage-clear').classList.add('hidden');
  document.getElementById('mission-banner').classList.add('hidden');
  gamePaused = false;
  updateRestClock();
  updateExerciseGuide();
}

function openMap(week = Math.floor((latestPlayableDay() - 1) / DAYS_PER_WEEK)) {
  setMapWeek(week);
  setMapStatus('');
  showScreen('map');
}

function setMapStatus(textValue) {
  const status = document.getElementById('map-status');
  status.textContent = textValue;
  status.classList.toggle('hidden', !textValue);
}

function resetStage() {
  workout = window.moveusCloud?.isDemo?.() ? DEMO_WORKOUT : STANDARD_WORKOUT;
  middleMissions = pickMiddleMissions();
  applyMissionLayout();
  skippedMissions.clear();
  jumpCount = 0;
  resetPedalBoat();
  resetSingleLegTracker(true);
  wallCount = 0;
  if (typeof resetPushupTrackerRound === 'function') resetPushupTrackerRound();
  ladderCount = 0;
  if (typeof resetBodyExerciseTracker === 'function') resetBodyExerciseTracker(true);
  restUntilMs = 0; restPausedAtMs = 0;
  climbSection = 0;
  ladderStep = 0;
  playerX = 90;
  climbExitX = LADDER_XS[workout.climb.turns-1] - 15;
  verticalCameraY = 0;
  jumpAnimation = null;
  wallAnimation = null;
  wallParticles = [];
  ladderAnimation = null;
  gamePhase = 'jump';
  cookSet = 1; cookReps = 0; cookAction = null; cookWalk = null; dinnerTimer = 0; cookingZoom = 1;
  spaceHeld = false;
  gamePaused = false;
  clearBanner();
  if (typeof resetSquatTrackerRound === 'function') resetSquatTrackerRound();
}

function enterStage(stageNumber) {
  if (!canEnterStage(stageNumber)) return;
  currentStage = stageNumber;
  resetStage();
  // 새 DAY와 재도전 모두 중간에 나왔다면 같은 탭에서 이어서 진행합니다.
  restoreProgress();
  showScreen('game');
  if (REST_PHASES.has(gamePhase)) clearBanner();
  else if (gamePhase.startsWith('cook')) setBanner('마지막 월 엔젤 요리 미션을 이어서 시작합니다!', false, 2.5);
  updateMissionHud();
  if (typeof resetSquatTrackerRound === 'function') resetSquatTrackerRound();
  if (typeof resetPushupTrackerRound === 'function') resetPushupTrackerRound();
}

function returnToMap() { openMap(Math.floor((currentStage - 1) / DAYS_PER_WEEK)); }

function readSavedProgress(stageNumber = currentStage) {
  const value = sessionStageProgress.get(stageNumber);
  return value ? { value, version: Number(value.version) || 10 } : null;
}
function loadStageCompletion(completedDays = 0) {
  completedThrough = completedDays;
  mapWeek = 0;
  clearStageRecords();
}

function restoreProgress() {
  const found = readSavedProgress();
  if (!found) return;
  const saved = found.value;
  // 완료한 DAY의 기록은 불러오지 않습니다.
  if (saved.completed || saved.phase === 'cleared') return;
  const plankPhases = ['transition', 'balance', 'rest'];
  const replacesSavedPlank = Array.isArray(saved.middleMissions) && saved.middleMissions.includes('balance');
  const savedMissions = Array.isArray(saved.middleMissions)
    ? saved.middleMissions.map(mission => mission === 'balance' ? 'boat' : mission) : [];
  if (workout === STANDARD_WORKOUT) {
    const missionOrder = ['boat', 'wall', 'climb'];
    if (found.version >= 6 && savedMissions.length === 2 && savedMissions[0] !== savedMissions[1] &&
        savedMissions.every(mission => missionOrder.includes(mission))) {
      middleMissions = missionOrder.filter(mission => savedMissions.includes(mission));
    } else if (found.version < 6 || plankPhases.includes(saved.phase) || PEDAL_PHASES.includes(saved.phase)) {
      // 이전 버전에서 진행 중이던 미션이 현재 조합에도 들어가도록 복원합니다.
      middleMissions = CLIMB_PHASES.includes(saved.phase) ? ['wall', 'climb'] : ['boat', 'wall'];
    }
  }
  // 저장된 두 중간 운동이 확정된 후에 지도에서 실제 위치를 계산합니다.
  applyMissionLayout();
  // 플랭크 이후에 저장된 위치는 길어진 강 구간만큼 옮깁니다.
  const movedByRiver = replacesSavedPlank
    ? (middleMissions.includes('wall') ? WALL_START - 2270 : LADDER_XS[0] - 2255) : 0;
  const jumpEnd = JUMP_OBSTACLES.at(-1) + 38;
  const previousJumpEnd = FIRST_JUMP_X + 9 * JUMP_SPACING + 38;
  const oldXToNew = found.version < 8
    ? (middleMissions.includes('climb') ? LADDER_XS[0] - 3200 : WALL_START - 1920)
    : replacesSavedPlank ? movedByRiver : found.version < WORKOUT_SAVE_VERSION ? jumpEnd - previousJumpEnd : 0;
  jumpCount = constrain(Number(saved.jumpCount) || 0, 0, workout.jump.total);
  pedalReps = savedPedalReps(saved);
  wallCount = constrain(Number(saved.wallCount) || 0, 0, workout.wall.total);
  restUntilMs = Number.isFinite(Number(saved.restUntilMs)) ? Math.max(0, Number(saved.restUntilMs)) : 0;
  restPausedAtMs = 0;

  const validPhases = [...JUMP_PHASES, ...plankPhases, ...PEDAL_PHASES, ...WALL_PHASES, ...CLIMB_PHASES, ...COOK_PHASES];
  if (!validPhases.includes(saved.phase)) return;
  gamePhase = saved.phase;
  if (Array.isArray(saved.skippedMissions)) {
    for (const mission of ['jump', ...middleMissions, 'cook']) {
      if (saved.skippedMissions.includes(mission)) skippedMissions.add(mission);
    }
  }

  if (plankPhases.includes(gamePhase)) {
    const finished = gamePhase === 'rest' || Number(saved.balanceElapsed) >= 5;
    gamePhase = finished
      ? (middleMissions.includes('wall') ? 'wallTransition' : 'ladderTransition')
      : 'boatApproach';
    restUntilMs = 0;
  }
  if (gamePhase === 'jump' && jumpCount >= workout.jump.total) {
    gamePhase = middleMissions[0] === 'boat' ? 'boatApproach' :
                middleMissions[0] === 'wall' ? 'wallTransition' : 'ladderTransition';
  }
  if ((gamePhase === 'wall' || gamePhase === 'wallRest') && wallCount >= workout.wall.total) {
    gamePhase = middleMissions.includes('climb') ? 'ladderTransition' : 'cookTransition';
  }

  if (found.version >= 5) {
    // 새 버전 16 이전의 사다리는 10칸x3구간이었습니다. 저장된 총횟수는 유지합니다.
    const oldLadderCount = Math.max(0, Math.floor(Number(saved.ladderCount)||0));
    const oldFormat = Number(saved.ladderExerciseVersion||0) < 2;
    ladderCount = constrain(oldLadderCount, 0, workout.climb.total);
    if (oldFormat) {
      // 이전 30회 미션에서 저장된 반복 횟수를 없애거나 갑자기 2배로 부풀리지 않음
      climbSection = Math.min(workout.climb.turns-1, Math.floor(ladderCount / workout.climb.reps));
      ladderStep = ladderCount - climbSection*workout.climb.reps;
    } else {
      climbSection = constrain(Number(saved.climbSection) || 0, 0, workout.climb.turns - 1);
      ladderStep = constrain(Number(saved.ladderStep) || 0, 0, workout.climb.reps);
      ladderCount = climbSection * workout.climb.reps + ladderStep;
    }
  } else {
    // 이전 step4의 사다리 0~10칸 기록은 첫 번째 구간으로 옮깁니다.
    ladderStep = constrain(Number(saved.ladderCount) || 0, 0, workout.climb.reps);
    ladderCount = ladderStep;
    climbSection = 0;
    if (gamePhase === 'climbExit') gamePhase = 'ladderWalk';
  }
  if (Number(saved.ladderExerciseVersion||0) < 2 && gamePhase === 'climbExit' && ladderCount < workout.climb.total) {
    gamePhase='climb'; // 구버전 사다리는 남은 구간에서 이어 갑니다.
  }
  if (gamePhase === 'climb' && ladderStep >= workout.climb.reps) {
    gamePhase = climbSection === workout.climb.turns - 1 ? 'climbExit'
      : climbSection % 2 === 1 ? 'climbRest' : 'ladderWalk';
  }
  if (PEDAL_PHASES.includes(gamePhase)) {
    // 이전 테스트에서 이미 강을 다 건넌 경우에는 하선부터 이어 갑니다.
    if (found.version < WORKOUT_SAVE_VERSION && gamePhase === 'boatCoast' &&
        saved.pedalSideReps?.[0] >= 8 && saved.pedalSideReps?.[1] >= 8) gamePhase = 'boatLand';
    if ((gamePhase === 'pedal' || gamePhase === 'pedalRest') && pedalReps === workout.boat.total) {
      gamePhase = 'boatCoast';
      restUntilMs = 0;
    }
    restorePedalPosition();
  }
  switch(gamePhase) {
    case 'jump':
    case 'jumpRest':
      playerX = jumpCount ? JUMP_OBSTACLES[jumpCount - 1] + 38 : 90;
      break;
    case 'wallTransition':
      playerX = middleMissions.includes('boat') ? pedalRiver.exit : jumpEnd;
      break;
    case 'wall':
    case 'wallRest':
      playerX = wallCount ? WALL_OBSTACLES[wallCount - 1] + 45 : WALL_OBSTACLES[0] - 47;
      break;
    case 'ladderTransition':
      playerX = middleMissions.includes('wall')
        ? WALL_OBSTACLES[workout.wall.total-1] + 45
        : middleMissions.includes('boat') ? pedalRiver.exit : jumpEnd;
      break;
    case 'climbRest':
      playerX = LADDER_XS[1] - 15;
      break;
    case 'climb':
      playerX = LADDER_XS[climbSection] - 15;
      break;
    case 'ladderWalk':
      playerX = constrain((Number(saved.playerX) || 0) + oldXToNew,
        LADDER_XS[climbSection] - 15, LADDER_XS[climbSection + 1] - 15);
      break;
    case 'climbExit':
      playerX = Number.isFinite(Number(saved.playerX))
        ? Number(saved.playerX) + oldXToNew
        : LADDER_XS[workout.climb.turns-1] - 15;
      climbExitX = playerX;
      climbSection = workout.climb.turns-1;
      ladderStep = workout.climb.reps;
      ladderCount = workout.climb.total;
      break;
    case 'cookTransition':
      playerX = Number.isFinite(Number(saved.playerX))
        ? Number(saved.playerX) + oldXToNew
        : cookingBaseX() - 45;
      break;
    case 'cook':
    case 'cookRest':
    case 'cookWalk':
    case 'cookDone':
      cookSet = constrain(Number(saved.cookSet) || 1, 1, workout.cook.sets);
      cookReps = constrain(Number(saved.cookReps) || 0, 0, workout.cook.reps);
      dinnerTimer = Number(saved.dinnerTimer) || 0;
      playerX = cookAvatarX(cookSet);
      if (gamePhase === 'cookWalk') gamePhase = 'cook';
      if (gamePhase === 'cook' && cookReps >= workout.cook.reps) {
        gamePhase = cookSet < workout.cook.sets ? 'cookRest' : 'cookDone';
      }
      if (gamePhase === 'cookDone') {
        // 이전 저장본의 남은 카운트다운과 혼동하지 않도록 새 식사 연출 처음부터 재생합니다.
        dinnerTimer = saved.dinnerSequence === 2 ? constrain(Number(saved.dinnerTimer) || 0, 0, 5.6) : 0;
        const walk = constrain((dinnerTimer - 1.55) / 1.90, 0, 1);
        playerX = lerp(cookAvatarX(cookSet), cookingBaseX() + 203, easeInOut(walk));
      }
      break;
  }
  if (restUntilMs && REST_PHASES.has(gamePhase)) {
    restUntilMs = Math.min(restUntilMs, Date.now() + REST_DURATION_SECONDS * 1000);
  }
  if (['climb','climbRest','ladderWalk','climbExit','cookTransition','cook','cookRest','cookWalk','cookDone'].includes(gamePhase)) {
    // 이어하기 시 카메라가 첫 프레임에서 아래로 떨어지지 않게 위치 복원
    verticalCameraY = min(0, getCharacterTopY() - 170);
  }
}

function saveProgress() {
  if (screenMode !== 'game' || gamePhase === 'cleared') return;
  // 재도전 진행은 같은 탭에서 이어 하고, 새 DAY의 진행은 계정과 동기화합니다.
  sessionStageProgress.set(currentStage, {
    version:WORKOUT_SAVE_VERSION, stage:currentStage,
    phase:gamePhase, jumpCount,pedalReps,wallCount,
    ladderCount,climbSection,ladderStep,ladderExerciseVersion:2,restUntilMs,playerX,middleMissions:[...middleMissions],cookSet,cookReps,
    dinnerTimer,dinnerSequence:2, skippedMissions:[...skippedMissions], completed:gamePhase==='cleared'
  });
  // 비동기 동기화: 메모리에 먼저 저장하고, 로그인했을 때만 Firebase에 전송합니다.
  if (currentStage === completedThrough + 1) window.moveusCloud?.queueSave?.();
}


// ============================================================
// STEP 15 — Firebase 저장/복원 연결용 순수 함수
// 기존 게임/인식 기능을 변경하지 않으며 유저별 데이터만 읽고 씁니다.
// ============================================================
function moveusCloudRestore(profile) {
  // 플레이 중 계정을 바꾸는 경우에도 이전 플레이 상태를 새 계정에 섞지 않습니다.
  // 화면을 먼저 전환한 뒤 메모리 맵/완료 DAY를 교체해야 합니다.
  if (screenMode === 'game') showScreen('title');
  completedThrough = Math.max(0, Math.min(9999, Math.floor(Number(profile?.completedThrough) || 0)));
  clearStageRecords();
  currentStage = completedThrough + 1;
  moveusCloudMergeActivity(profile);
  restoreCloudStage(profile);
  mapWeek = Math.floor((latestPlayableDay() - 1) / DAYS_PER_WEEK);
  showScreen('title');
}

function restoreCloudStage(profile) {
  const progress = profile?.stageProgress;
  const saved = progress && Object.hasOwn(progress, 'current') ? progress.current : progress;
  const next = completedThrough + 1;
  if (saved && typeof saved === 'object' && !Array.isArray(saved) &&
      Number(saved.stage) === next && saved.phase !== 'cleared' && !saved.completed &&
      !sessionStageProgress.has(next)) {
    sessionStageProgress.set(next, saved);
  }
}

function moveusCloudMergeActivity(profile) {
  mergeStageActivity(profile?.stageProgress?.activity);
  const remoteCompleted = Math.min(9999, Math.floor(Number(profile?.completedThrough) || 0));
  if (remoteCompleted > completedThrough) {
    completedThrough = remoteCompleted;
    restoreCloudStage(profile);
  }
}

function moveusProfilePlayableDay(profile) {
  const completed = Math.max(0, Math.min(9999, Math.floor(Number(profile?.completedThrough) || 0)));
  if (completed === 0) return 1;
  let unlockDay = '';
  for (const source of Object.values(profile?.stageProgress?.activity ?? {})) {
    const date = source?.unlockDays?.[completed];
    if (typeof date === 'string' && (!unlockDay || date < unlockDay)) unlockDay = date;
  }
  return completed < 9999 && unlockDay <= todayInGame() ? completed + 1 : completed;
}

function moveusCloudSnapshot() {
  // 전송 항목은 운동 진행에 필요한 숫자/상태뿐이며 카메라 영상은 보내지 않습니다.
  const activeDay = completedThrough + 1;
  const saved = sessionStageProgress.get(activeDay);
  const p = saved && saved.phase !== 'cleared' && !saved.completed ? saved : null;
  const phase = p?.phase || 'notStarted';
  const activity = stageActivity.get(stageActivityId);
  let exerciseLabel = '운동 시작 전';
  let countLabel = '준비 중';
  if (JUMP_PHASES.includes(phase)) {
    exerciseLabel = '스쿼트 · 장애물 점프';
    countLabel = `${Math.max(0, Number(p.jumpCount)||0)} / ${workout.jump.total}회`;
  } else if (PEDAL_PHASES.includes(phase) || ['transition','balance','rest'].includes(phase)) {
    exerciseLabel = '싱글 레그 밸런스 · 페달 보트';
    countLabel = `${savedPedalReps(p)} / ${workout.boat.total}회`;
  } else if (WALL_PHASES.includes(phase)) {
    exerciseLabel = '무릎 푸시업 · 벽 부수기';
    countLabel = `${Math.max(0, Number(p.wallCount)||0)} / ${workout.wall.total}회`;
  } else if (CLIMB_PHASES.includes(phase)) {
    exerciseLabel = '다리 들기 · 사다리';
    const turn = Math.max(0, Math.min(workout.climb.turns - 1, Number(p.climbSection) || 0));
    const reps = Math.max(0, Math.min(workout.climb.reps, Number(p.ladderStep) || 0));
    countLabel = `${turn % 2 === 0 ? '오른쪽' : '왼쪽'} ${Math.floor(turn / 2) + 1}세트 · ${reps}/${workout.climb.reps}회`;
  } else if (phase.startsWith('cook')) {
    exerciseLabel = '월 엔젤 · 요리';
    const done = (Math.max(1,Number(p.cookSet)||1)-1)*workout.cook.reps + (Number(p.cookReps)||0);
    countLabel = `${Math.max(0,done)} / ${workout.cook.reps*workout.cook.sets}회`;
  }
  return {
    version: 15,
    completedThrough,
    activeDay,
    exerciseLabel,
    countLabel,
    stageProgress: {
      current: p ? JSON.parse(JSON.stringify(p)) : null,
      activity: activity ? { [stageActivityId]: { replays: { ...activity.replays }, unlockDays: { ...activity.unlockDays } } } : {}
    }
  };
}

// 세트 사이 휴식 타이머
function beginTimedRest(phase) {
  restUntilMs = Date.now() + REST_DURATION_SECONDS * 1000;
  restPausedAtMs = 0;
  gamePhase = phase;
  clearBanner();
  updateRestClock();
  saveProgress();
}

function updateRestClock() {
  const overlay = document.getElementById('moveus-rest-clock-overlay');
  const active = screenMode === 'game' && REST_PHASES.has(gamePhase);
  overlay.classList.toggle('hidden', !active);
  if (!active) return;

  const duration = REST_DURATION_SECONDS;
  if (!restUntilMs) restUntilMs = Date.now() + duration * 1000; // 이전 버전 저장본 호환
  const now = gamePaused && restPausedAtMs ? restPausedAtMs : Date.now();
  const remainingMs = Math.max(0, restUntilMs - now);
  const seconds = Math.ceil(remainingMs / 1000);
  const spent = Math.min(duration, Math.max(0, (duration * 1000 - remainingMs) / 1000));

  // 초침은 휴식 시간 동안 시계 중심을 기준으로 한 바퀴 돕니다.
  const progress = duration > 0 ? spent / duration : 0;
  const angle = (progress * 360 - 90) * Math.PI / 180;
  const handX = Math.cos(angle);
  const handY = Math.sin(angle);
  const handLength = 58;
  const tailLength = 10;
  const hand = document.getElementById('moveus-rest-clock-hand');
  hand.setAttribute('x1', (80 - tailLength * handX).toFixed(2));
  hand.setAttribute('y1', (80 - tailLength * handY).toFixed(2));
  hand.setAttribute('x2', (80 + handLength * handX).toFixed(2));
  hand.setAttribute('y2', (80 + handLength * handY).toFixed(2));
  const minutesText = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secondsText = String(seconds % 60).padStart(2, '0');
  document.getElementById('moveus-rest-time').textContent = `${minutesText}:${secondsText}`;

  const [title, description] = gamePhase === 'jumpRest'
    ? ['스쿼트 1세트 완료', `${duration}초 뒤 2세트 ${workout.jump.reps}회를 시작해요.`]
    : gamePhase === 'wallRest'
    ? ['푸시업 1세트 완료', `${duration}초 뒤 2세트 ${workout.wall.reps}회를 시작해요.`]
    : gamePhase === 'climbRest'
      ? ['좌우 1세트 완료', `${duration}초 뒤 오른쪽 다리 ${workout.climb.reps}회부터 2세트를 시작해요.`]
      : gamePhase === 'pedalRest'
        ? [`페달 보트 ${pedalSetProgress().set}세트 완료`, `${duration}초 뒤 ${workout.boat.reps}회를 이어서 진행해요.`]
        : [`${cookSet}세트 완료`, `${duration}초 뒤 ${cookSet + 1}세트를 자동으로 시작해요.`];
  document.getElementById('moveus-rest-title').textContent = title;
  document.getElementById('moveus-rest-description').textContent = description;
  if (remainingMs > 0 || gamePaused) return;
  finishTimedRest();
}

function skipTimedRest() {
  // 운동 횟수/진행도는 건드리지 않고 현재 휴식 구간만 끝냅니다.
  // 타이머가 이미 끝났거나 게임을 중지한 경우 중복 전환하지 않습니다.
  if (screenMode !== 'game' || gamePaused || !REST_PHASES.has(gamePhase)) return;
  finishTimedRest();
}

function finishTimedRest() {
  const finished = gamePhase;
  restUntilMs = 0;
  restPausedAtMs = 0;
  if (finished === 'jumpRest') {
    resetSquatTrackerRound();
    gamePhase = 'jump';
  } else if (finished === 'wallRest') {
    resetPushupQueue();
    gamePhase = 'wall';
  } else if (finished === 'climbRest') {
    gamePhase = 'ladderWalk';
  } else if (finished === 'pedalRest') {
    gamePhase = 'pedal';
  } else if (finished === 'cookRest') {
    cookSet++;
    cookReps = 0;
    cookWalk = { startX: playerX, endX: cookAvatarX(cookSet) };
    gamePhase = 'cookWalk';
  }
  saveProgress();
  clearBanner();
  updateRestClock();
  updateMissionHud();
}

// ------------------------------------------------------------
// 카메라에서 인식한 운동 및 스페이스바 동작
// ------------------------------------------------------------
function onActionDown() {
  if (screenMode !== 'game' || gamePaused || gamePhase === 'cleared') return;
  if (spaceHeld) return; // 키를 꾹 눌러도 벽/점프/사다리는 한 번만 인정
  spaceHeld = true;

  if (gamePhase === 'pedal') {
    resetSingleLegTracker();
    pedalOnce();
  } else if (gamePhase === 'jump' && !jumpAnimation) {
    const obstacleX = JUMP_OBSTACLES[jumpCount];
    if (obstacleX === undefined) return;
    jumpAnimation = { elapsed: 0, duration: 0.64, startX: playerX, finishX: obstacleX + 38 };
    clearBanner();
  } else if (gamePhase === 'wall' && !wallAnimation && wallCount < workout.wall.total) {
    const wallX = WALL_OBSTACLES[wallCount];
    if (wallX === undefined) return;
    wallAnimation = { elapsed: 0, duration: 0.48, startX: playerX, finishX: wallX + 45, burst: false };
    clearBanner();
  } else if (gamePhase === 'climb' && !ladderAnimation) {
    ladderAnimation = { elapsed: 0, duration: 0.32, from: ladderStep };
    clearBanner();
  } else if (gamePhase === 'cook' && !cookAction && cookReps < workout.cook.reps) {
    cookReps++;
    cookAction = { elapsed: 0, duration: .34 };
    clearBanner();
    saveProgress();
  }
}

function onActionUp() { spaceHeld = false; }

function setBanner(message, sticky = false, seconds = 2.2) {
  const element = document.getElementById('mission-banner');
  element.textContent = message;
  element.classList.remove('hidden');
  bannerTimeout = seconds;
  bannerSticky = sticky;
}
function clearBanner() {
  document.getElementById('mission-banner').classList.add('hidden');
  bannerTimeout = 0;
  bannerSticky = false;
}

function togglePause(forcePause = !gamePaused) {
  if (screenMode !== 'game' || gamePhase === 'cleared') return;
  const now=Date.now();
  if(forcePause && !gamePaused && REST_PHASES.has(gamePhase))restPausedAtMs=now;
  if(!forcePause && gamePaused && restPausedAtMs && restUntilMs){restUntilMs+=Math.max(0,now-restPausedAtMs);restPausedAtMs=0;saveProgress();}
  if (gamePaused !== forcePause && typeof resetBodyExerciseTracker === 'function') resetBodyExerciseTracker();
  if (gamePaused !== forcePause) resetSingleLegTracker();
  gamePaused = forcePause;
  spaceHeld = false;
  holdLeft = false;
  holdRight = false;
  document.getElementById('pause-panel').classList.toggle('hidden', !gamePaused);
  document.getElementById('pause-button').textContent = gamePaused ? '▶ RESUME' : 'Ⅱ PAUSE';
  if (gamePaused) saveProgress();
}

function clearStage() {
  if (gamePhase === 'cleared') return;
  const replay = currentStage <= completedThrough;
  gamePhase='cleared';
  spaceHeld=false;
  clearBanner();
  if (!replay) completedThrough = currentStage;
  recordStageClear(currentStage, replay);
  sessionStageProgress.delete(currentStage);
  window.moveusCloud?.queueSave?.({ activityOnly: replay });
  const weekMilestone = !replay && currentStage % DAYS_PER_WEEK === 0;
  const monthMilestone = !replay && currentStage % DAYS_PER_MONTH === 0;
  const card=document.querySelector('#stage-clear .clear-card');
  card.classList.toggle('weekly-clear',weekMilestone && !monthMilestone);
  card.classList.toggle('monthly-clear',monthMilestone);
  document.getElementById('clear-title').textContent=`DAY ${currentStage} CLEAR!`;
  const exerciseNames = {
    jump: '스쿼트',
    boat: '싱글 레그 밸런스',
    wall: '무릎 대고 푸시업',
    climb: '스탠딩 힙 어브덕션',
    cook: '월 엔젤'
  };
  const completedExercises = ['jump', ...middleMissions, 'cook']
    .filter(mission => !skippedMissions.has(mission)).map(mission => exerciseNames[mission]);
  document.getElementById('clear-summary').textContent = completedExercises.length
    ? `오늘 완료한 운동: ${completedExercises.join(' · ')}` : '오늘의 운동을 건너뛰었어요.';
  const milestone = document.getElementById('clear-milestone');
  milestone.textContent = replay
    ? `${(stageReplayCounts.get(currentStage) ?? 0) + 1}회 누적!` : monthMilestone
    ? `✦ MONTH ${Math.floor(currentStage / DAYS_PER_MONTH)} COMPLETE! 새로운 월드 컬러가 열렸어요! ✦`
    : weekMilestone ? `✦ WEEK ${currentStage / DAYS_PER_WEEK} COMPLETE! 일주일의 움직임을 축하해요! ✦`
    : '';
  milestone.classList.toggle('hidden', !milestone.textContent);
  updateClearAction();
  document.getElementById('stage-clear').classList.remove('hidden');
}

function updateClearAction() {
  const button = document.getElementById('clear-next-button');
  const target = latestPlayableDay();
  const label = canEnterStage(completedThrough + 1) ? `▶ DAY ${target}` : `↻ DAY ${currentStage} 다시 하기`;
  if (button.textContent !== label) button.textContent = label;
}

// 플레이 중인 DAY를 처음부터 다시 시작합니다.
function restartFromBeginning() {
  if (!window.confirm('현재 스테이지를 처음부터 다시 시작할까요?')) return;
  resetStage();
  document.getElementById('pause-panel').classList.add('hidden');
  document.getElementById('pause-button').textContent = 'Ⅱ PAUSE';
  saveProgress(); // 현재 탭의 진행 중 DAY 기록만 갱신
  setBanner('첫 번째 운동부터 다시 시작합니다!', false, 2.1);
  updateMissionHud();
}

// ------------------------------------------------------------
// 게임 루프: 스쿼트 → 중간 운동 → 월 엔젤
// ------------------------------------------------------------
function updateGame() {
  if (typeof updateSquatTracker === 'function') updateSquatTracker();
  if (typeof updatePushupTracker === 'function') updatePushupTracker();
  if (typeof updateBodyExerciseTracker === 'function') updateBodyExerciseTracker();
  updateSingleLegTracker();
  updateExerciseCameraError();
  updateRestClock();
  if (gamePaused || gamePhase === 'cleared' || REST_PHASES.has(gamePhase)) return;
  const dt = Math.min(0.06, deltaTime / 1000 || 0);

  if (bannerTimeout > 0 && !bannerSticky) {
    bannerTimeout -= dt;
    if (bannerTimeout <= 0) clearBanner();
  }

  if (gamePhase === 'jump') {
    if (jumpAnimation) {
      jumpAnimation.elapsed += dt;
      const t = constrain(jumpAnimation.elapsed / jumpAnimation.duration, 0, 1);
      playerX = lerp(jumpAnimation.startX, jumpAnimation.finishX, easeInOut(t));
      if (t >= 1) {
        jumpAnimation = null;
        jumpCount++;
        if (jumpCount === workout.jump.total) {
          startNextMission('jump');
        } else if (jumpCount % workout.jump.reps === 0) {
          resetSquatTrackerRound();
          beginTimedRest('jumpRest');
        } else {
          saveProgress();
        }
      }
    } else {
      const dx = getMoveDirection();
      const minX = jumpCount ? JUMP_OBSTACLES[jumpCount - 1] + 38 : 40;
      const maxX = JUMP_OBSTACLES[jumpCount] - 34;
      playerX = constrain(playerX + dx * movementSpeed, minX, maxX);
    }
  } else if (PEDAL_PHASES.includes(gamePhase)) {
    updatePedalBoat(dt);
  } else if (gamePhase === 'wallTransition') {
    playerX = min(WALL_OBSTACLES[0] - 47, playerX + 1000 * dt);
    if (playerX >= WALL_OBSTACLES[0] - 47) {
      gamePhase = 'wall';
      setBanner('벽 부수기 미션을 진행하세요!', false, 2.4);
      saveProgress();
    }
  } else if (gamePhase === 'wall') {
    if (wallAnimation) {
      wallAnimation.elapsed += dt;
      const t = constrain(wallAnimation.elapsed / wallAnimation.duration, 0, 1);
      playerX = lerp(wallAnimation.startX, wallAnimation.finishX, easeInOut(t));
      if (!wallAnimation.burst && t >= WALL_BURST_START) {
        emitWallBurst(WALL_OBSTACLES[wallCount] + 15, LOWER_GROUND_Y - 33);
        wallAnimation.burst = true;
      }
      if (t >= 1) {
        wallAnimation = null;
        wallCount++;
        if (wallCount % workout.wall.reps === 0) {
          resetPushupQueue();
        }
        if (wallCount === workout.wall.total) {
          startNextMission('wall');
        } else if (wallCount % workout.wall.reps === 0) {
          beginTimedRest('wallRest');
        } else {
          saveProgress();
        }
      }
    } else {
      const dx = getMoveDirection();
      const minX = wallCount ? WALL_OBSTACLES[wallCount - 1] + 45 : WALL_OBSTACLES[0] - 90;
      const maxX = WALL_OBSTACLES[wallCount] - 37;
      playerX = constrain(playerX + dx * movementSpeed, minX, maxX);
    }
  } else if (gamePhase === 'ladderTransition') {
    playerX = min(LADDER_XS[0] - 15, playerX + 1000 * dt);
    if (playerX >= LADDER_XS[0] - 15) {
      gamePhase = 'climb';
      setBanner(`오른쪽 다리 1세트 · ${workout.climb.reps}회 시작!`, false, 2.6);
      saveProgress();
    }
  } else if (gamePhase === 'climb') {
    if (ladderAnimation) {
      ladderAnimation.elapsed += dt;
      if (ladderAnimation.elapsed >= ladderAnimation.duration) {
        ladderAnimation = null;
        ladderStep++;
        ladderCount++;
        if (ladderStep === workout.climb.reps) {
          if (climbSection === workout.climb.turns - 1) {
            gamePhase = 'climbExit';
            climbExitX = playerX;
            setBanner('사다리 운동 완료!', false, 2.5);
          } else if (climbSection % 2 === 1) {
            beginTimedRest('climbRest');
          } else {
            gamePhase = 'ladderWalk';
            const nextSide=climbSection%2===0?'왼쪽':'오른쪽';
            setBanner(`다음은 ${nextSide} 다리 ${workout.climb.reps}회`, false, 2.2);
          }
        }
        saveProgress();
      }
    }
  } else if (gamePhase === 'ladderWalk') {
    // 두 사다리 사이 발판은 자동으로 걸어가게 합니다.
    const nextX = LADDER_XS[climbSection + 1] - 15;
    playerX = min(nextX, playerX + 165 * dt);
    if (playerX >= nextX) {
      climbSection++;
      ladderStep = 0;
      gamePhase = 'climb';
      setBanner(`${climbSection % 2 === 0 ? '오른쪽' : '왼쪽'} 다리 ${Math.floor(climbSection / 2) + 1}세트 · ${workout.climb.reps}회`, false, 2.0);
      saveProgress();
    }
  } else if (gamePhase === 'climbExit') {
    climbExitX = min(LADDER_XS[workout.climb.turns-1] + 220, climbExitX + 155 * dt);
    playerX = climbExitX;
    if (climbExitX >= LADDER_XS[workout.climb.turns-1] + 220) startNextMission('climb');
  }

  if (gamePhase === 'cookTransition') {
    const goalX = cookAvatarX(1);
    playerX = min(goalX, playerX + 900 * dt);
    if (playerX >= goalX) {
      gamePhase = 'cook';
      setBanner(`월 엔젤 ${workout.cook.reps}회로 불을 피워 보세요!`, false, 2.7);
      saveProgress();
    }
  } else if (gamePhase === 'cookWalk') {
    const goalX = cookAvatarX(cookSet);
    playerX = playerX < goalX ? min(goalX, playerX + 95*dt) : max(goalX, playerX - 95*dt);
    if (Math.abs(playerX-goalX) < .1) {
      playerX = goalX;
      gamePhase = 'cook';
      setBanner(cookSet === 2 ? `재료를 ${workout.cook.reps}번 썰어 보세요!` :
                `솥 속 재료를 ${workout.cook.reps}번 저어 보세요!`, false, 2.7);
      saveProgress();
    }
  } else if (gamePhase === 'cook' && cookAction) {
    cookAction.elapsed += dt;
    if (cookAction.elapsed >= cookAction.duration) {
      cookAction = null;
      if (cookReps >= workout.cook.reps) {
        if (cookSet < workout.cook.sets) {
          beginTimedRest('cookRest');
        } else {
          gamePhase = 'cookDone';
          dinnerTimer = 0;
          // 기존 가운데 안내가 음식이 솥에서 나오는 연출을 가리지 않도록 제거합니다.
          clearBanner();
        }
        saveProgress();
      }
    }
  } else if (gamePhase === 'cookDone') {
    dinnerTimer += dt;
    // 솥에서 음식 등장(0~0.95s) → 손으로 전달(0.95~1.55s) → 식사 자리로 이동
    // → 음식을 내려놓고 축하(3.45~5.4s). 마지막에만 클리어 화면이 뜹니다.
    const walkT = constrain((dinnerTimer - 1.55) / 1.90, 0, 1);
    playerX = lerp(cookAvatarX(cookSet), cookingBaseX() + 203, easeInOut(walkT));
    if (dinnerTimer >= 5.4) clearStage();
  }

  // 벽 파편을 물리적으로 퍼뜨리는 가벼운 픽셀 애니메이션
  for (const p of wallParticles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 235 * dt; // 간단한 중력
  }
  wallParticles = wallParticles.filter(p => p.life > 0);

  updateMissionHud();
}

function emitWallBurst(x, y) {
  const palette = ['#E9C089','#D8AA72','#A77F5B','#8B664E','#F4D3A2'];
  // 이전 3개 조각에서 약 32개 조각으로 늘림
  for (let i = 0; i < 32; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 38 + Math.random() * 155;
    wallParticles.push({
      x: x + (Math.random() - .5) * 16,
      y: y + (Math.random() - .5) * 34,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 60,
      w: 3 + Math.floor(Math.random() * 7),
      h: 3 + Math.floor(Math.random() * 8),
      color: palette[i % palette.length],
      life: .62 + Math.random() * .52
    });
  }
}

// 발판 좌표를 배경 이미지와 독립적으로 관리합니다.
function levelY(index) { return LOWER_GROUND_Y - index * LADDER_RISE; }
function getCharacterTopY() {
  if (PEDAL_PHASES.includes(gamePhase)) return pedalCharacterTop();
  if (gamePhase === 'climb') {
    const frac = ladderAnimation ?
      constrain(ladderAnimation.elapsed / ladderAnimation.duration, 0, 1) : 0;
    return levelY(climbSection) - CHARACTER_HEIGHT - LADDER_RISE * (ladderStep + frac) / workout.climb.reps;
  }
  if (gamePhase === 'ladderWalk') return levelY(climbSection + 1) - CHARACTER_HEIGHT;
  if (gamePhase === 'climbRest') return levelY(2) - CHARACTER_HEIGHT;
  if (gamePhase === 'climbExit') return levelY(workout.climb.turns) - CHARACTER_HEIGHT;
  if (['cookTransition','cookWalk','cook','cookRest','cookDone','cleared'].includes(gamePhase)) return cookingGroundY() - CHARACTER_HEIGHT;
  return levelY(0) - CHARACTER_HEIGHT;
}

function getMoveDirection() {
  // 직접 캐릭터 이동 기능 없음: 운동 성공 및 구간 전환에 따라 자동 이동.
  return 0;
}

function easeInOut(t) { return t * t * (3 - 2 * t); }

function updateExerciseCameraError() {
  let modelError = '';
  if (squatCameraActive) {
    if (gamePhase === 'wall') modelError = pushupTrainingError;
    else if (gamePhase === 'climb') modelError = bodyExerciseModels.get(HIP_ABDUCTION)?.error;
    else if (gamePhase === 'cook') modelError = bodyExerciseModels.get(WALL_ANGEL)?.error;
    else if (gamePhase === 'pedal') modelError = singleLegModelError;
  }

  const message = squatCameraError || (modelError ? `${modelError} 스페이스바로도 진행할 수 있어요.` : '');
  const notice = document.getElementById('squat-error');
  if (notice.textContent !== message) {
    notice.textContent = message;
    notice.classList.toggle('hidden', !message);
  }
}

function updateMissionHud() {
  if (screenMode !== 'game') return;
  let title, count, progress, setLabel;
  const mission = activeMission();
  const missions = ['jump', ...middleMissions, 'cook'];
  const day = workout === DEMO_WORKOUT ? '시연' : `DAY ${currentStage}`;
  const kicker = `${day} · MISSION ${missions.indexOf(mission) + 1} / ${missions.length}`;
  if (mission === 'jump') {
    const { reps, sets, total } = workout.jump;
    const set = Math.min(sets, Math.floor((jumpCount - (gamePhase === 'jumpRest' ? 1 : 0)) / reps) + 1);
    title = '스쿼트로 장애물을 뛰어넘자!';
    count = `${jumpCount - (set - 1) * reps} / ${reps}회 · 전체 ${jumpCount} / ${total}`;
    progress = 100 * jumpCount / total;
    setLabel = `${set} / ${sets} SET`;
  } else if (mission === 'boat') {
    const set = pedalSetProgress();
    title = '싱글 레그 밸런스로 페달을 밟자!';
    count = `${set.reps} / ${workout.boat.reps}회`;
    progress = gamePhase === 'boatLand' || gamePhase === 'boatExit' ? 100 : 100 * pedalReps / workout.boat.total;
    setLabel = `${set.set} / ${workout.boat.sets} SET`;
  } else if (mission === 'wall') {
    const { reps, sets, total } = workout.wall;
    const set = Math.min(sets, Math.floor((wallCount - (gamePhase === 'wallRest' ? 1 : 0)) / reps) + 1);
    title = gamePhase === 'wallRest' ? '무릎 푸시업 · 세트 휴식' : '무릎 푸시업으로 벽을 부수자!';
    count = `${wallCount - (set - 1) * reps} / ${reps}회 · 전체 ${wallCount} / ${total}`;
    progress = 100 * wallCount / total;
    setLabel = `${set} / ${sets} SET`;
  } else if (mission === 'climb') {
    title = '다리를 옆으로 들어 사다리를 오르자!';
    count = `${Math.min(ladderStep,workout.climb.reps)} / ${workout.climb.reps}회 · 전체 ${ladderCount} / ${workout.climb.total}`;
    const side=climbSection%2===0 ? '오른쪽':'왼쪽';
    progress = 100 * ladderCount / workout.climb.total;
    setLabel = `${Math.floor(climbSection / 2) + 1} / ${workout.climb.sets} SET · ${side}`;
  } else {
    const cookingTitles = ['월 엔젤로 모닥불을 피우자!', '월 엔젤로 재료를 썰자!', '월 엔젤로 솥을 젓자!'];
    title = gamePhase === 'cleared' && skippedMissions.has('cook') ? '오늘의 운동을 마쳤어요.'
      : gamePhase === 'cleared' || gamePhase === 'cookDone' ? '오늘의 식사 완성!' : cookingTitles[cookSet - 1];
    count = `${cookReps} / ${workout.cook.reps}회`;
    progress = 100 * ((cookSet - 1) * workout.cook.reps + cookReps) / workout.cook.total;
    setLabel = `${cookSet} / ${workout.cook.sets} SET`;
  }
  document.getElementById('hud-title').textContent = title;
  document.getElementById('hud-kicker').textContent = kicker;
  document.getElementById('hud-count').textContent = count;
  document.getElementById('hud-set').textContent = setLabel;
  document.getElementById('skip-mission-button').classList.toggle('hidden', gamePhase === 'cleared' || gamePhase === 'cookDone');
  document.getElementById('hud-pedal-hint').classList.toggle('hidden', gamePhase !== 'boatBoard' && gamePhase !== 'pedal');
  document.getElementById('progress-fill').style.width = `${progress}%`;
  document.getElementById('progress-track').setAttribute('aria-valuenow', String(Math.round(progress)));
}

// ------------------------------------------------------------
// 운동 스테이지 그리기
// ------------------------------------------------------------
function updateExerciseGuide() {
  const guide = screenMode === 'game' && !REST_PHASES.has(gamePhase) &&
      gamePhase !== 'cookDone' && gamePhase !== 'cleared'
    ? EXERCISE_GUIDES[activeMission()] ?? null : null;
  if (guide === currentExerciseGuide) return;
  currentExerciseGuide = guide;

  const panel = document.getElementById('exercise-guide');
  panel.classList.add('hidden');
  if (!guide) {
    panel.replaceChildren();
    return;
  }

  panel.setAttribute('aria-label', guide.label);
  const frames = guide.frames.map(file => {
    const image = new Image();
    image.alt = '';
    image.src = `assets/exercise-guides/${file}`;
    return image;
  });
  panel.replaceChildren(...frames);

  // 두 그림이 준비된 뒤 시작하고, 불러오는 사이 미션이 바뀌면 표시하지 않습니다.
  Promise.all(frames.map(image => image.decode())).then(() => {
    if (panel.firstElementChild === frames[0]) panel.classList.remove('hidden');
  }).catch(error => {
    console.warn('[MOVE:US] 운동 가이드 그림:', error);
  });
}

function drawStageGame() {
  const wasBoating = PEDAL_PHASES.includes(gamePhase);
  updateGame();
  updateExerciseGuide();
  if (gamePhase === 'cleared') updateClearAction();
  const boating = PEDAL_PHASES.includes(gamePhase);
  const cookingView = ['cookTransition','cookWalk','cook','cookRest','cookDone','cleared'].includes(gamePhase);
  // 요리 구간만 부드럽게 확대해 불, 도마, 솥, 캐릭터가 조금 더 크게 보이게 합니다.
  const desiredZoom = cookingView ? 1.25 : 1;
  cookingZoom = lerp(cookingZoom, desiredZoom, 0.12);
  if (abs(cookingZoom - desiredZoom) < .004) cookingZoom = desiredZoom;
  const visibleW = GAME_W / cookingZoom;
  const worldEnd = levelEndX();
  const targetCameraX = cookingView
    ? constrain(cookingBaseX()+141-visibleW/2,0,worldEnd-visibleW)
    : constrain(playerX-195,0,worldEnd-GAME_W);
  if (boating || wasBoating) {
    boatCameraX = Math.round(lerp(boatCameraX, targetCameraX, .16) * 100) / 100;
  } else {
    boatCameraX = targetCameraX;
  }
  const cameraX = boating || wasBoating ? boatCameraX : targetCameraX;
  // 사다리의 세로 스크롤은 유지. 요리할 때는 땅이 화면 바깥으로 밀리지 않도록 다시 구성.
  const targetY = cookingView
    ? cookingGroundY() - 290 / cookingZoom
    : min(0, getCharacterTopY() - 170);
  verticalCameraY = lerp(verticalCameraY, targetY, 0.12);
  if (Math.abs(targetY - verticalCameraY) < .05) verticalCameraY = targetY;

  const view = sceneViewport();
  drawMeadowSky(view, -cameraX * .19 - verticalCameraY * .04);
  const terrainView = {
    left: cameraX + view.left / cookingZoom,
    right: cameraX + view.right / cookingZoom,
    top: verticalCameraY + view.top / cookingZoom,
    bottom: verticalCameraY + view.bottom / cookingZoom
  };
  push();
  scale(cookingZoom);
  translate(-cameraX, -verticalCameraY);

  const leftEdge = Math.min(0, terrainView.left);
  const rightEdge = Math.max(worldEnd, terrainView.right);
  const cliffDepth = LADDER_RISE + 156;
  const groundY = levelY(0);
  const groundBottom = Math.max(groundY + cliffDepth, terrainView.bottom);
  const climbing = middleMissions.includes('climb');
  const lowerGroundEnd = climbing ? LADDER_XS[0] - 12 : rightEdge;
  if (middleMissions.includes('boat')) {
    drawRiver(terrainView);
    drawGround(leftEdge, pedalRiver.start, groundY, groundBottom, terrainView);
    drawGround(pedalRiver.end, lowerGroundEnd, groundY, groundBottom, terrainView);
    drawPedalDocks();
  } else {
    drawGround(leftEdge, lowerGroundEnd, groundY, groundBottom, terrainView);
  }
  if (climbing) {
    for (let i = 0; i < workout.climb.turns; i++) {
      const platformY = levelY(i + 1);
      const platformEnd = i === workout.climb.turns - 1 ? rightEdge : LADDER_XS[i + 1] - 12;
      drawGround(LADDER_XS[i] + 29, platformEnd, platformY, platformY + cliffDepth, terrainView);
    }
  }

  if (JUMP_PHASES.includes(gamePhase)) for (let i=0;i<JUMP_OBSTACLES.length;i++) {
    const x=JUMP_OBSTACLES[i];
    if (i < jumpCount) {
      fill('#8ABBA0'); rect(x-3, LOWER_GROUND_Y-9, 36, 9);
      continue;
    }
    fill('#C78B56'); rect(x, LOWER_GROUND_Y-32, 32, 32);
    fill('#E9B371'); rect(x, LOWER_GROUND_Y-32, 32, 7);
    fill('#A56F45'); rect(x+5, LOWER_GROUND_Y-21, 8, 7);
    fill('#274553'); textAlign(CENTER, TOP); textSize(11);
    text(`${i+1}`, x+16, LOWER_GROUND_Y-51);
  }
  // 현재 미션과 전환 중인 다음 미션만 보여 줍니다. 한 화면에 두 운동 금지!
  if (boating) drawPedalBoat(terrainView);
  if (WALL_PHASES.includes(gamePhase)) drawWallStation();
  if (CLIMB_PHASES.includes(gamePhase)) drawLadderStation();
  drawCookingStation();

  let y = getCharacterTopY();
  if (gamePhase === 'jump' && jumpAnimation) {
    const t = constrain(jumpAnimation.elapsed / jumpAnimation.duration, 0, 1);
    y -= Math.sin(Math.PI * t) * 72;
  }
  if (gamePhase === 'cookDone' || (gamePhase === 'cleared' && !skippedMissions.has('cook'))) {
    const celebrating = gamePhase === 'cleared' || dinnerTimer >= 3.45;
    const hop = celebrating ? abs(sin((dinnerTimer - 3.45) * 7)) * 5 : 0;
    drawCharacter(playerX, y - hop, celebrating);
  } else if (['cook','cookRest','cookWalk'].includes(gamePhase) && cookAction) {
    const amount = Math.sin(Math.PI * constrain(cookAction.elapsed / cookAction.duration, 0, 1));
    drawCharacter(playerX + amount*10, y);
  } else if (gamePhase === 'climb') {
    const nextGrip = ladderAnimation && ladderAnimation.elapsed >= ladderAnimation.duration / 2 ? 1 : 0;
    const grip = (ladderStep + nextGrip) % 2 === 0 ? 'climb-left' : 'climb-right';
    drawCharacter(playerX, y, false, undefined, grip);
  } else if (gamePhase === 'wall') {
    const hitFrame = wallAnimation ? wallAnimation.elapsed / wallAnimation.duration : 0;
    const pose = hitFrame >= WALL_BURST_START / 2 && hitFrame < WALL_BURST_START + .18 ? 'punch' : 'guard';
    drawCharacter(playerX, y, false, undefined, pose);
  } else drawCharacter(playerX, y);
  if (boating) drawPedalBoatRim();
  pop();
}

function drawMeadowStrip(tile, left, right, top, bottom, pixelWidth, offset = 0, sourceHeight = tile[3]) {
  if (!meadowTexture || right <= left || bottom <= top) return;
  const [sourceX, sourceY, tileWidth] = tile;
  const stride = tileWidth * pixelWidth;
  const firstTile = Math.floor((left - offset) / stride) * stride + offset;

  for (let x = firstTile; x < right; x += stride) {
    const start = Math.max(left, x);
    const end = Math.min(right, x + stride);
    const width = end - start;
    if (width <= 0) continue;
    image(meadowTexture, start, top, width, bottom - top,
      sourceX + (start - x) / pixelWidth, sourceY, width / pixelWidth, sourceHeight);
  }
}

function drawMeadowSky(view, cloudOffset = 0) {
  const { left, right, top, bottom } = view;
  const visibleHeight = bottom - top;
  noStroke();
  fill('#53CDEF');
  rect(left, top, right - left, visibleHeight);
  drawMeadowStrip(MEADOW_TILES.sky, left, right, top, bottom, 3);

  const cloudHeight = 3 * MEADOW_TILES.clouds[3];
  const cloudsY = top + visibleHeight * .04;
  drawMeadowStrip(MEADOW_TILES.clouds, left, right, cloudsY, cloudsY + cloudHeight, 3, cloudOffset);
  if (visibleHeight > 600) {
    const lowerCloudsY = top + visibleHeight * .38;
    drawMeadowStrip(MEADOW_TILES.clouds, left, right, lowerCloudsY, lowerCloudsY + cloudHeight, 3, cloudOffset - 168);
  }
}

function drawGround(xFrom, xTo, topY, bottomY, view) {
  const left = Math.max(xFrom, view.left);
  const right = Math.min(xTo, view.right);
  const bottom = Math.min(bottomY, view.bottom);
  const shrubHeight = 3 * MEADOW_TILES.shrubs[3];
  if (right <= left || bottom <= view.top || topY - shrubHeight >= bottom) return;

  drawMeadowStrip(MEADOW_TILES.shrubs, left, right, topY - shrubHeight, topY, 3);
  if (topY >= bottom) return;

  // 보이는 잔디 윗면을 발판 높이에 맞춥니다.
  const visibleTop = Math.max(topY, view.top);
  fill('#704634');
  rect(left, visibleTop, right - left, bottom - visibleTop);
  const pixelSize = 3;
  const surfaceBottom = topY + MEADOW_TILES.surface[3] * pixelSize;
  const visibleSurfaceBottom = Math.min(bottom, surfaceBottom);
  if (surfaceBottom > view.top) {
    fill('#8DC44D');
    rect(left, topY, right - left, Math.min(15, bottom - topY));
    drawMeadowStrip(MEADOW_TILES.surface, left, right, topY, visibleSurfaceBottom,
      pixelSize, 0, (visibleSurfaceBottom - topY) / pixelSize);
  }

  const soilHeight = MEADOW_TILES.soil[3] * pixelSize;
  const firstRow = Math.max(0, Math.floor((view.top - surfaceBottom) / soilHeight));
  for (let y = surfaceBottom + firstRow * soilHeight; y < bottom; y += soilHeight) {
    const rowBottom = Math.min(y + soilHeight, bottom);
    drawMeadowStrip(MEADOW_TILES.soil, left, right, y, rowBottom, pixelSize, 0, (rowBottom - y) / pixelSize);
  }
}

function drawWallStation() {
  for (let i = wallCount; i < WALL_OBSTACLES.length; i++) {
    const x = WALL_OBSTACLES[i];
    const hit = i === wallCount && wallAnimation?.burst;
    const separation = hit
      ? constrain((wallAnimation.elapsed / wallAnimation.duration - WALL_BURST_START) / (1 - WALL_BURST_START), 0, 1)
      : 0;
    drawWallBlock(MEADOW_TILES.wallUpper, x - 1 + Math.round(25 * separation),
      levelY(0) - 2 * WALL_BLOCK_SIZE - Math.round(38 * separation));
    drawWallBlock(MEADOW_TILES.wallLower, x - 1 + Math.round(17 * separation),
      levelY(0) - WALL_BLOCK_SIZE + Math.round(19 * separation ** 2));
    fill('#274553'); textAlign(CENTER, TOP); textSize(11);
    text(`${(i % workout.wall.reps)+1}`, x+15, LOWER_GROUND_Y-85);
  }
  // 부서진 벽의 자잘한 픽셀 조각이 바깥으로 흩어지고 아래로 떨어짐
  noStroke();
  for(const p of wallParticles) {
    fill(p.color);
    rect(p.x, p.y, p.w, p.h);
  }
}

function drawWallBlock(tile, x, y) {
  if (meadowTexture) {
    image(meadowTexture, x, y, WALL_BLOCK_SIZE, WALL_BLOCK_SIZE, ...tile);
  } else {
    fill('#673530'); rect(x, y, WALL_BLOCK_SIZE, WALL_BLOCK_SIZE);
    fill('#AC5941'); rect(x + 2, y + 2, WALL_BLOCK_SIZE - 4, WALL_BLOCK_SIZE - 4);
  }
}

function drawLadderStation() {
  for(let s=0;s<workout.climb.turns;s++) {
    const x=LADDER_XS[s];
    const top=levelY(s+1);
    const bottom=levelY(s);
    for (const railX of [x - 18, x + 18]) {
      const railHeight = bottom - top + 18;
      fill('#462522'); rect(railX, top - 8, 8, railHeight);
      fill('#713A2F'); rect(railX + 2, top - 6, 4, railHeight - 4);
      fill('#A25C41'); rect(railX + 2, top - 6, 2, railHeight - 4);
    }
    for (let i = 0; i < workout.climb.reps; i++) {
      const y = Math.round(bottom - 12 - i * (bottom - top) / workout.climb.reps);
      if (meadowTexture) {
        image(meadowTexture, x - 20, y, 48, 8, ...MEADOW_TILES.ladderRung);
      } else {
        fill('#955037'); rect(x - 20, y, 48, 8);
      }
    }
    fill('#462522'); rect(x+29, top-8, 76, 8);
    fill('#B97950'); rect(x+31, top-6, 72, 4);
  }
  fill('#274553'); rect(LADDER_XS[workout.climb.turns-1]+85, levelY(workout.climb.turns)-34, 11, 24);
  fill('#E9B871'); rect(LADDER_XS[workout.climb.turns-1]+82, levelY(workout.climb.turns)-45, 17, 12);
}

// ------------------------------------------------------------
// WALL ANGEL — 불 피우기, 칼질, 국 젓기
// ------------------------------------------------------------
const FIRE_COLORS = { r: '#a53937', o: '#e36739', a: '#ffa247', y: '#ffd769', h: '#fff3b0' };
const FIRE_FRAMES = [
  [
    '.......r.......', '.......or......', '......roor.....',
    '...r..roar.....', '...or.oaaor.r..', '..rooaayaaorro.',
    '..roaayyaaaoro.', '.roaaayhaayaoor', '.roayyhhyayaaor',
    '.roayhhhhyyyaor', '..royhyyhhyorr.', '...rrrrrrrrr...'
  ],
  [
    '.....r.........', '.....or........', '....roor..r....',
    '....roar..or...', '..r.roao.roor..', '..or.oaoyraor..',
    '.rooaaayyaoor..', '.roaayyhayaoor.', '.roayyhyyayaaor',
    '.roayhhhhyyyaor', '..royhyyyhayor.', '...rrrrrrrrr...'
  ]
];
const FIRE_STONES = [[-41, 16, -12], [-23, 15, -9], [-6, 14, -8], [10, 15, -9], [27, 15, -12]];

function drawCampfire(x, ground, fireReps, logDrop, potVisible) {
  // 돌 화덕을 장작과 불꽃 앞뒤로 나눠 그립니다.
  fill('#586345'); rect(x - 47, ground - 4, 94, 4);
  fill('#514344'); rect(x - 43, ground - 9, 86, 6);
  rect(x - 32, ground - 19, 64, 14);
  fill('#706457'); rect(x - 36, ground - 16, 72, 10);
  fill('#372e2e'); rect(x - 25, ground - 14, 50, 9);
  fill('#a69b7e'); rect(x - 29, ground - 20, 19, 5);
  rect(x + 9, ground - 19, 21, 5);

  const logs = Math.min(3, fireReps);
  for (let log = 0; log < logs; log++) {
    const logX = x - 31 + log * 18;
    const logY = ground - 13 - log * 3 - (log === logs - 1 ? logDrop : 0);
    fill('#4b2e29'); rect(logX, logY, 27, 10);
    fill('#885035'); rect(logX + 3, logY, 22, 6);
    fill('#b37345'); rect(logX + 7, logY, 14, 3);
    fill('#d9a268'); rect(logX + 21, logY + 1, 6, 8);
    fill('#94643c'); rect(logX + 23, logY + 3, 2, 4);
  }

  const tick = Math.floor(frameCount / 3);
  const fireLevel = Math.min(5, Math.max(0, fireReps - 4));
  if (fireLevel > 0) {
    const flame = FIRE_FRAMES[Math.floor(tick / 2) % FIRE_FRAMES.length];
    const pixel = potVisible ? 3 : Math.min(5, 2 + Math.ceil(fireLevel / 2));
    const left = x - Math.floor(flame[0].length * pixel / 2);
    for (let row = 0; row < flame.length; row++) {
      const cells = flame[row];
      for (let col = 0; col < cells.length;) {
        const color = cells[col];
        let end = col + 1;
        while (cells[end] === color) end++;
        if (FIRE_COLORS[color]) {
          fill(FIRE_COLORS[color]);
          rect(left + col * pixel, ground - 10 - (flame.length - row) * pixel, (end - col) * pixel, pixel);
        }
        col = end;
      }
    }
  }

  if (fireReps >= 4) {
    const emberCount = fireLevel ? 8 : 4;
    for (let i = 0; i < emberCount; i++) {
      const age = (tick + i * 9) % 25;
      const shift = (i * 11) % 49 - 24 + Math.floor(age / 4) * (i % 2 ? 2 : -2);
      const size = i % 3 === 0 ? 4 : 3;
      fill(age < 13 ? '#ffe486' : '#e68948');
      rect(x + shift, ground - 18 - age * (fireLevel ? 3 : 2), size, size);
    }
  }

  for (const [offset, width, top] of FIRE_STONES) {
    fill('#665951'); rect(x + offset, ground + top, width, 8);
    fill('#b6a68d'); rect(x + offset + 2, ground + top, width - 5, 3);
    if (fireLevel) {
      fill('#d6a367'); rect(x + offset + 3, ground + top + 3, width - 8, 2);
    }
  }
}

function drawCookingStation() {
  if (!['cookTransition','cook','cookWalk','cookRest','cookDone','cleared'].includes(gamePhase)) return;
  const x = cookingBaseX();
  const ground = cookingGroundY();
  const fireX = x + 80;
  const boardX = x + 145;
  // 시연의 3회에서도 장작, 불꽃, 솥을 차례대로 보여 줍니다.
  const fireReps = cookSet > 1 ? 10 : Math.floor(10 * cookReps / workout.cook.reps);
  const potVisible = fireReps >= 10;
  const slices = cookSet > 2 ? 10 : cookSet === 2 ? cookReps : 0;
  const stirring = cookSet === 3;
  const dinnerFinished = gamePhase === 'cookDone' || (gamePhase === 'cleared' && !skippedMissions.has('cook'));
  const servedFromPot = gamePhase === 'cleared' || (dinnerFinished && dinnerTimer >= 0.95);
  const animProgress = cookAction ? constrain(cookAction.elapsed / cookAction.duration, 0, 1) : 1;
  noStroke();
  const logDrop = cookSet === 1 && fireReps <= 3 ? (1 - animProgress) * 28 : 0;
  drawCampfire(fireX, ground, fireReps, logDrop, potVisible);
  // 첫 세트를 마치면 솥을 불 위에 올립니다.
  if (potVisible) {
    const drop = cookSet === 1 && cookReps === workout.cook.reps && cookAction ? (1-animProgress)*66 : 0;
    const potY = ground-54-drop;
    fill('#364D57'); rect(fireX-30, potY, 60, 23);
    fill('#263F49'); rect(fireX-35, potY-6, 70, 9);
    fill('#E6B771'); rect(fireX-23, potY-7, 46, 5);
    fill('#496975'); rect(fireX-36,potY+2,6,9);
    rect(fireX+30,potY+2,6,9);
    if (stirring && !servedFromPot) {
      // 넣었던 채소가 국 속에 보이도록 간단한 픽셀 표현
      for(let i=0;i<6;i++) {
        fill(i%2 ? '#E6A45B' : '#78B477');
        rect(fireX-22+(i*8), potY-7+(i%2)*2, 6, 4);
      }
      // 국자 흔들림과 김. 매번 스페이스를 누를 때 국자가 좌우로 움직임.
      const swing = cookAction ? Math.sin(animProgress*Math.PI*2)*13 : Math.sin(frameCount*.06)*3;
      stroke('#B5936E'); strokeWeight(5);
      line(fireX+4+swing, potY-8, fireX+18-swing*.4, potY-47);
      noStroke(); fill('#FAF5DC');
      rect(fireX-13, potY-49-((frameCount/6)%12), 4, 9);
      rect(fireX+7, potY-62-((frameCount/7)%11), 4, 9);
    }
  }
  // 2세트 재료 손질: 테이블, 도마, 채소, 칼질, 잘린 재료
  if (cookSet >= 2) {
    fill('#986E4D'); rect(boardX-34, ground-40, 75, 11);
    rect(boardX-27,ground-29,7,29); rect(boardX+27,ground-29,7,29);
    fill('#E2C08A'); rect(boardX-25,ground-48,57,8);
    fill('#78A976'); rect(boardX-22,ground-54,17,7);
    fill('#DB9056'); rect(boardX-4,ground-52,19,5);
    for(let i=0;i<slices;i++) {
      fill(i%2 ? '#E3A05E' : '#7CAD6E');
      rect(boardX+7+(i%5)*5,ground-57-Math.floor(i/5)*6,4,6);
    }
    if (cookSet === 2) {
      // 칼은 키를 누를 때 위아래로 움직이고, 자른 재료가 하나씩 쌓임.
      const chopY = cookAction ? Math.sin(animProgress*Math.PI)*13 : 0;
      fill('#485F67'); rect(boardX+8,ground-91+chopY,5,35);
      fill('#E8E7DA'); rect(boardX+3,ground-64+chopY,14,7);
    }
  }
  if (dinnerFinished) {
    // 음식은 항상 솥에서 처음 등장합니다. 먼 곳에 갑자기 생성되거나 공중에 파티클이 날지 않습니다.
    const finalX = x + 243;
    const tableTop = ground - 36;
    noStroke();
    // 원래 음식이 있던 오른쪽 위치에 작고 아늑한 식사 테이블을 배치합니다.
    fill('#A17A53'); rect(finalX-9, tableTop, 69, 8);
    fill('#805E43'); rect(finalX-4, tableTop+8, 7, 29);
    rect(finalX+48, tableTop+8, 7, 29);
    fill('#D7B486'); rect(finalX-9, tableTop-3, 69, 4);

    if (gamePhase === 'cleared' || dinnerTimer >= 3.45) {
      // 직접 가져다 놓은 요리가 식탁 위에 남습니다.
      drawDinnerBowl(finalX+9, tableTop-17);
      fill('#FFF4D1'); textAlign(CENTER, CENTER); textStyle(BOLD);
      textSize(12); text('YUMMY!', finalX+24, ground-97); textStyle(NORMAL);
    } else if (dinnerTimer < 0.95) {
      // 완성된 요리가 솥 안에서 위로 살짝 솟아오릅니다.
      const rise = easeInOut(constrain(dinnerTimer / 0.95, 0, 1));
      drawDinnerBowl(fireX-14, lerp(ground-66, ground-104, rise));
    } else if (dinnerTimer < 1.55) {
      // 솥에서 캐릭터의 손으로 요리를 옮기는 짧은 동작입니다.
      const passT = easeInOut(constrain((dinnerTimer-0.95)/0.60, 0, 1));
      drawDinnerBowl(lerp(fireX-14, cookAvatarX(cookSet)+27, passT),
                     lerp(ground-104, ground-39, passT));
    } else {
      // 캐릭터가 식사를 들고 오른쪽 테이블까지 직접 걸어갑니다.
      drawDinnerBowl(playerX + 27, ground - 39);
    }
  }
}

function drawDinnerBowl(x, y) {
  // 픽셀 2D 음식. 별/벌레처럼 떠다니는 효과 대신 그릇 자체만 보여 줍니다.
  noStroke();
  fill('#FFF2D5'); rect(x+3, y+4, 24, 9);
  fill('#36505B'); rect(x, y+2, 30, 5);
  fill('#E3AA62'); rect(x+4, y, 22, 5);
  fill('#79A977'); rect(x+7, y-3, 6, 5);
  fill('#DA8E55'); rect(x+18, y-4, 6, 6);
  fill('#B9D8C6'); rect(x+9, y+13, 12, 3);
}

function drawCharacter(x, y, celebrating = false, role = window.moveusCloud?.playerRole?.() ?? 'ME',
  pose = celebrating ? 'cheer' : 'idle') {
  const sprite = getCharacterSprite(role, pose);
  const pixelScale = CHARACTER_HEIGHT / sprite.height;
  // 기존 30px 캐릭터의 가운데와 발 위치를 스프라이트에 맞춥니다.
  image(sprite, x + 15 - CHARACTER_SPRITE_W * pixelScale / 2, y, sprite.width * pixelScale, CHARACTER_HEIGHT);
}

// ------------------------------------------------------------
// 기존 버튼 + 미션 키보드/터치 버튼 연결
// ------------------------------------------------------------
const BACKGROUND_MUSIC_GAIN = 0.15;
let backgroundMusicContext = null;

function startBackgroundMusic() {
  const music = document.getElementById('background-music');
  const AudioContext = window.AudioContext ?? window.webkitAudioContext;
  if (!backgroundMusicContext && AudioContext) {
    let context;
    try {
      context = new AudioContext();
      const gain = context.createGain();
      gain.gain.value = BACKGROUND_MUSIC_GAIN;
      context.createMediaElementSource(music).connect(gain);
      gain.connect(context.destination);
      backgroundMusicContext = context;
    } catch (error) {
      context?.close().catch(() => {});
      console.warn('[MOVE:US] 배경음악 볼륨 설정:', error);
    }
  }
  if (backgroundMusicContext) {
    backgroundMusicContext.resume().catch(error => console.warn('[MOVE:US] 배경음악 활성화:', error));
  } else {
    music.volume = BACKGROUND_MUSIC_GAIN;
  }
  music.play().catch(error => console.warn('[MOVE:US] 배경음악 재생:', error));
}

function resetMapNoteComposer() {
  mapNoteComposerVersion++;
  const role = screenMode === 'map' ? window.moveusCloud?.playerRole?.() : null;
  document.getElementById('map-note').classList.toggle('hidden', !role);
  const form = document.getElementById('map-note-form');
  form.reset();
  form.classList.add('hidden');
  const toggle = document.getElementById('map-note-toggle');
  toggle.setAttribute('aria-expanded', 'false');
  const label = role === 'MOM' ? '딸한테 글 남기기' : '엄마한테 글 남기기';
  toggle.textContent = label;
  document.getElementById('map-note-label').textContent = label;
  document.getElementById('map-note-submit').disabled = false;
  document.getElementById('map-note-feedback').textContent = '';
}

function connectMapNoteComposer() {
  const toggle = document.getElementById('map-note-toggle');
  const form = document.getElementById('map-note-form');
  const input = document.getElementById('map-note-text');
  const submit = document.getElementById('map-note-submit');
  const feedback = document.getElementById('map-note-feedback');
  toggle.addEventListener('click', () => {
    const open = !form.classList.toggle('hidden');
    toggle.setAttribute('aria-expanded', String(open));
    if (open) input.focus();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const version = mapNoteComposerVersion;
    const draft = input.value;
    submit.disabled = true;
    feedback.textContent = '글을 올리는 중…';
    try {
      await window.moveusCloud.postMapNote(draft);
      if (version !== mapNoteComposerVersion) return;
      if (input.value === draft) input.value = '';
      feedback.textContent = window.moveusCloud.isDemo() ? '시연 말풍선에 올렸어요.' : '글을 남겼어요.';
    } catch (error) {
      if (version === mapNoteComposerVersion) feedback.textContent = error.message || '글을 올리지 못했어요.';
    } finally {
      if (version === mapNoteComposerVersion) submit.disabled = false;
    }
  });
}

function connectButtons() {
  connectMapNoteComposer();
  document.getElementById('moveus-rest-skip').addEventListener('click', skipTimedRest);
  document.getElementById('play-button').addEventListener('click', () => {
    startBackgroundMusic();
    openMap();
  });
  document.getElementById('family-logout').addEventListener('click', () => {
    document.getElementById('background-music').pause();
  });
  document.getElementById('clear-next-button').addEventListener('click', () =>
    enterStage(canEnterStage(completedThrough + 1) ? completedThrough + 1 : currentStage));
  document.getElementById('map-to-title-button').addEventListener('click', () => showScreen('title'));
  document.getElementById('back-to-map-button').addEventListener('click', returnToMap);
  document.getElementById('howto-button').addEventListener('click', () => showScreen('howto'));
  document.getElementById('howto-back-button').addEventListener('click', () => showScreen('title'));
  document.getElementById('pause-button').addEventListener('click', () => togglePause());
  document.getElementById('skip-mission-button').addEventListener('click', skipMission);
  document.getElementById('resume-button').addEventListener('click', () => togglePause(false));
  document.getElementById('restart-button').addEventListener('click', restartFromBeginning);
  document.getElementById('clear-map-button').addEventListener('click', returnToMap);
  document.getElementById('fullscreen-button').addEventListener('click', toggleFullscreen);

  document.addEventListener('fullscreenchange', () => {
    document.getElementById('fullscreen-button').textContent =
      document.fullscreenElement ? '⛶ WINDOWED' : '⛶ FULLSCREEN';
    setTimeout(() => windowResized(), 60);
  });
  window.addEventListener('keydown', event => {
    if (screenMode === 'map' && !mapDrag && (event.code === 'ArrowLeft' || event.code === 'ArrowRight') &&
        !event.target?.closest?.('#family-progress, #family-auth, #map-note, input, textarea, select')) {
      event.preventDefault();
      if (!event.repeat) setMapWeek(mapWeek + (event.code === 'ArrowRight' ? 1 : -1), true);
    }
    if (event.code === 'Space' && screenMode === 'game') {
      event.preventDefault();
      if (!event.repeat) onActionDown();
    }
    if (event.code === 'KeyP' && screenMode === 'game' && !event.repeat) {
      event.preventDefault();
      togglePause();
    }
  });
  window.addEventListener('keyup', event => {
    if (event.code === 'Space') {
      event.preventDefault();
      onActionUp();
    }
  });
  window.addEventListener('blur', () => {
    holdLeft = false; holdRight = false; onActionUp();
    // 카메라 권한 팝업 때문에 창 포커스가 잠시 사라진 경우는 자동 일시정지하지 않습니다.
    if (screenMode === 'game' && !REST_PHASES.has(gamePhase) && !(typeof squatCameraLoading !== 'undefined' && squatCameraLoading)) togglePause(true);
  });
  // 개발 테스트 중에는 페이지를 떠날 때도 디스크/서버에 저장하지 않습니다.
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    else alert('이 브라우저는 전체 화면을 지원하지 않습니다. PC에서는 F11 키를 사용해 주세요.');
  } catch (_) {
    alert('전체 화면 전환을 사용할 수 없습니다. PC에서는 F11 키를 사용해 주세요.');
  }
}

function keyPressed() {
  if (keyCode === ESCAPE) {
    if (screenMode === 'game') returnToMap();
    else if (screenMode === 'map' && !document.getElementById('map-note-form').classList.contains('hidden')) {
      document.getElementById('map-note-toggle').click();
      document.getElementById('map-note-toggle').focus();
    }
    else if (screenMode === 'map' || screenMode === 'howto') showScreen('title');
    return false;
  }
}
