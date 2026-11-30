const PEDAL_PHASES = ['boatApproach', 'boatBoard', 'pedal', 'boatCoast', 'pedalRest', 'boatLand', 'boatExit'];

let pedalRiver;
const BOAT_DECK_LIFT = 8;
const BOAT_BOARD_TIME = .52;

let pedalReps = 0;
let boatX = 0;
let boatBoardTime = 0;
let boatSpeed = 0;
let boatWheel = 0;
let boatCameraX = 0;

function positionPedalRiver(start) {
  const end = start + 1080;
  pedalRiver = { start, end, boatStart: start + 46, boatEnd: end - 58, dock: start + 3, land: end + 8, exit: end + 110 };
}

function resetPedalBoat() {
  pedalReps = 0;
  boatX = pedalRiver.boatStart;
  boatBoardTime = 0;
  boatSpeed = 0;
  boatWheel = 0;
  boatCameraX = 0;
}

function pedalSetProgress() {
  const { reps, sets } = workout.boat;
  const setComplete = ['boatCoast', 'pedalRest', 'boatLand', 'boatExit'].includes(gamePhase);
  const set = Math.min(sets, Math.floor(Math.max(0, pedalReps - (setComplete ? 1 : 0)) / reps) + 1);
  return { set, reps: pedalReps - (set - 1) * reps };
}

function pedalTargetX() {
  return pedalRiver.boatStart + (pedalRiver.boatEnd - pedalRiver.boatStart) * pedalReps / workout.boat.total;
}

function savedPedalReps(saved) {
  const count = value => Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0;
  // 좌우별로 기록하던 버전의 진행도도 총 반복 횟수로 복원합니다.
  const total = Array.isArray(saved.pedalSideReps)
    ? saved.pedalSideReps.reduce((sum, reps) => sum + count(reps), 0)
    : count(saved.pedalReps);
  return Math.min(workout.boat.total, total);
}

function restorePedalPosition() {
  boatX = gamePhase === 'boatLand' || gamePhase === 'boatExit' ? pedalRiver.boatEnd : pedalTargetX();
  if (gamePhase === 'boatApproach') playerX = JUMP_OBSTACLES.at(-1) + 38;
  else if (gamePhase === 'boatBoard') playerX = pedalRiver.dock;
  else if (gamePhase === 'boatExit') playerX = pedalRiver.land;
  else playerX = boatX;
  boatCameraX = Math.max(0, playerX - 195);
}

function pedalOnce() {
  if (gamePhase !== 'pedal' || gamePaused || pedalReps >= workout.boat.total) return;
  pedalReps++;
  if (pedalReps % workout.boat.reps === 0) gamePhase = 'boatCoast';
  clearBanner();
  saveProgress();
}

function updatePedalBoat(dt) {
  if (gamePhase === 'boatApproach') {
    playerX = Math.min(pedalRiver.dock, playerX + 560 * dt);
    if (playerX === pedalRiver.dock) {
      gamePhase = 'boatBoard';
      boatBoardTime = 0;
      saveProgress();
    }
  } else if (gamePhase === 'boatBoard' || gamePhase === 'boatLand') {
    boatBoardTime = Math.min(BOAT_BOARD_TIME, boatBoardTime + dt);
    const t = easeInOut(boatBoardTime / BOAT_BOARD_TIME);
    const boarding = gamePhase === 'boatBoard';
    playerX = boarding ? lerp(pedalRiver.dock, boatX, t) : lerp(boatX, pedalRiver.land, t);
    if (boatBoardTime === BOAT_BOARD_TIME) {
      gamePhase = boarding ? 'pedal' : 'boatExit';
      saveProgress();
    }
  } else if (gamePhase === 'pedal' || gamePhase === 'boatCoast') {
    // 누적 반복 수가 목적지를 정합니다. 동작이 멈추면 목표 위치에 감속해 도착합니다.
    const remaining = Math.max(0, pedalTargetX() - boatX);
    const advance = remaining < .25 ? remaining : remaining * (1 - Math.exp(-8 * dt));
    boatX += advance;
    boatSpeed = dt > 0 ? advance / dt : 0;
    boatWheel += advance * .105;
    playerX = boatX;
    if (gamePhase === 'boatCoast' && advance === remaining) {
      boatSpeed = 0;
      if (pedalReps === workout.boat.total) {
        gamePhase = 'boatLand';
        boatBoardTime = 0;
        saveProgress();
      } else beginTimedRest('pedalRest');
    }
  } else if (gamePhase === 'boatExit') {
    playerX = Math.min(pedalRiver.exit, playerX + 154 * dt);
    if (playerX === pedalRiver.exit) startNextMission('boat');
  }
}

function pedalCharacterTop() {
  const ground = LOWER_GROUND_Y - CHARACTER_HEIGHT;
  const seated = ground - BOAT_DECK_LIFT + 7;
  if (gamePhase === 'boatApproach' || gamePhase === 'boatExit') return ground;
  if (gamePhase === 'boatBoard' || gamePhase === 'boatLand') {
    const t = easeInOut(boatBoardTime / BOAT_BOARD_TIME);
    const sit = gamePhase === 'boatBoard' ? t : 1 - t;
    return lerp(ground, seated, sit) - Math.sin(t * Math.PI) * 6;
  }
  return seated - Math.round(Math.sin(boatWheel) * Math.min(2, boatSpeed / 30));
}

function drawRiver(view) {
  const left = Math.max(pedalRiver.start, view.left);
  const right = Math.min(pedalRiver.end, view.right);
  if (right <= left) return;
  const waterY = LOWER_GROUND_Y + 1;
  noStroke();
  // 넓은 픽셀 단으로 먼 산과 맞은편 수풀의 실루엣을 만듭니다.
  for (let x = pedalRiver.start + 32; x < pedalRiver.end - 90; x += 253) {
    fill('#5b9ab1');
    for (let step = 0; step < 6; step++) {
      const start = x + step * 14;
      const end = Math.min(pedalRiver.end, x + 212 - step * 18);
      if (end > start) rect(start, waterY - 20 - step * 12, end - start, 22 + step * 12);
    }
    fill('#77b2bd');
    rect(x + 46, waterY - 62, 43, 10);
    rect(x + 59, waterY - 73, 16, 11);
    for (let tree = 0; tree < 3; tree++) {
      const tx = x + 18 + tree * 63;
      if (tx + 34 > pedalRiver.end) continue;
      const h = 25 + ((tree + 1) * 13 + x) % 17;
      fill('#3f7884'); rect(tx + 15, waterY - h + 12, 8, h);
      fill('#4d8d89'); rect(tx + 6, waterY - h + 8, 27, 16); rect(tx + 13, waterY - h, 13, 14);
      fill('#76aa95'); rect(tx + 10, waterY - h + 9, 8, 7);
    }
  }
  fill('#478fab'); rect(left, waterY, right - left, Math.max(0, view.bottom - waterY));
  fill('#65afc5'); rect(left, waterY, right - left, 8);
  fill('#367c9b'); rect(left, waterY + 49, right - left, Math.max(0, view.bottom - waterY - 49));
  const tick = Number.isFinite(frameCount) ? frameCount : 0;
  for (let row = 0; row < 7; row++) {
    const y = waterY + 13 + row * 13;
    if (y > view.bottom) break;
    const offset = (Math.floor(tick / (4 + row % 3)) * 3 + row * 33) % 94;
    for (let x = Math.floor((left - offset) / 94) * 94 + offset; x < right; x += 94) {
      const from = Math.max(left, x), to = Math.min(right, x + 18 + (row % 3) * 7);
      if (to <= from) continue;
      fill(row % 2 ? '#6daec7' : '#8bccd6'); rect(from, y, to - from, 3);
    }
  }
}

function drawPedalDocks() {
  const ground = LOWER_GROUND_Y;
  for (const x of [pedalRiver.start - 28, pedalRiver.end - 79]) {
    fill('#625049'); rect(x + 9, ground, 8, 34); rect(x + 91, ground, 8, 30);
    fill('#71513e'); rect(x, ground - 5, 108, 12);
    fill('#c79461'); rect(x, ground - 8, 108, 7);
    fill('#e1b480');
    for (let n = 5; n < 106; n += 13) rect(x + n, ground - 8, 7, 3);
  }
}

function drawPedalBoat(view) {
  if (boatX + 72 < view.left || boatX - 102 > view.right) return;
  const x = Math.round(boatX);
  const y = LOWER_GROUND_Y - BOAT_DECK_LIFT;
  // 추진할 때만 물레방아 뒤로 물결과 네모난 물방울이 퍼집니다.
  if (boatSpeed > 3) {
    const width = Math.min(48, 13 + Math.floor(boatSpeed * .20));
    const travel = Math.floor(boatWheel * 5) % 15;
    fill('#b4dfe3'); rect(x - 36 - width, y + 24, width, 3);
    fill('#75bed3'); rect(x - 51 - travel, y + 31, 27, 3);
    fill('#d4edeb'); rect(x - 38 - travel, y + 16 - travel % 8, 5, 4);
    rect(x - 26 - travel, y + 12 + travel % 9, 4, 3);
  }
  fill('#244d64'); rect(x - 35, y + 21, 86, 5);
  fill('#51423c'); rect(x - 42, y - 1, 104, 12); rect(x - 34, y + 8, 88, 15);
  fill('#a26749'); rect(x - 38, y + 3, 95, 8); rect(x - 30, y + 11, 80, 7);
  fill('#d9a66a'); rect(x - 42, y - 2, 105, 5);
  fill('#e7c082'); rect(x - 40, y - 2, 23, 3); rect(x + 34, y - 2, 27, 3);
  fill('#497f83'); rect(x + 23, y - 6, 16, 6);
  fill('#655049'); rect(x - 35, y + 1, 24, 24); rect(x - 38, y + 5, 30, 16);
  fill('#c38f5e');
  for (let spoke = 0; spoke < 8; spoke++) {
    const angle = spoke * Math.PI / 4 + boatWheel;
    const dx = Math.round(Math.cos(angle) * 11);
    const dy = Math.round(Math.sin(angle) * 11);
    rect(x - 25 + dx, y + 11 + dy, 5, 5);
    rect(x - 25 + Math.round(dx / 2), y + 11 + Math.round(dy / 2), 4, 4);
  }
  fill('#edc787'); rect(x - 27, y + 9, 9, 9);
}

function drawPedalBoatRim() {
  const x = Math.round(boatX);
  const y = LOWER_GROUND_Y - BOAT_DECK_LIFT;
  fill('#d9a66a'); rect(x - 6, y - 1, 50, 3);
  fill('#a26749'); rect(x - 6, y + 2, 50, 6);
}
