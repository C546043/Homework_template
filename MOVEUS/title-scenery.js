let titleLandmarks = null;

// 작은 투명 캔버스에 한 번 그린 뒤, 게임의 픽셀 스프라이트처럼 확대합니다.
function makeTitleSprite(width, height, paint) {
  const sprite = createGraphics(width, height);
  sprite.pixelDensity(1);
  sprite.noSmooth();
  sprite.noStroke();
  paint(sprite);
  return sprite;
}

function drawBambooTower(g) {
  // 선전 죽순 빌딩의 뾰족한 꼭대기, 넓어지는 몸통, 잘록한 하단.
  const profile = [[0,1],[4,3],[10,5],[18,8],[26,11],[38,15],[50,18],
    [66,20],[90,20],[101,19],[107,17],[114,13]];
  const center = 26;
  let segment = 0;
  for (let y = 0; y < 114; y++) {
    if (y >= profile[segment + 1][0]) segment++;
    const [from, start] = profile[segment];
    const [to, end] = profile[segment + 1];
    const radius = Math.round(start + (end - start) * (y - from) / (to - from));
    const left = center - radius;
    const width = radius * 2 + 1;
    const glazing = y % 7 < 5 ? '#41677f' : '#385b73';
    const deepGlass = y % 7 < 5 ? '#34556f' : '#2d4a63';

    g.fill('#203b56'); g.rect(left, y, width, 1);
    g.fill(glazing); g.rect(left + 1, y, Math.max(1, width - 3), 1);
    g.fill(deepGlass); g.rect(center + 3, y, Math.max(0, radius - 3), 1);
    if (radius >= 4) {
      g.fill('#65899a'); g.rect(left + 2, y, 1, 1);
      g.fill('#52758b'); g.rect(center - Math.round(radius * .43), y, 2, 1);
    }

    // 검푸른 유리 사이에 꼭대기로 모이는 세로 구조재와 따뜻한 실내 불빛.
    if (radius >= 8) {
      for (let pane = 1; pane < 9; pane++) {
        const x = left + Math.round(width * pane / 9);
        g.fill(pane < 5 ? '#7897a1' : '#557587');
        g.rect(x, y, 1, 1);
        if (y % 6 < 2 && (pane * 13 + Math.floor(y / 6) * 7) % 17 < 5) {
          g.fill(pane < 5 ? '#ecc784' : '#c79d69');
          g.rect(x + 1, y, radius > 15 ? 2 : 1, 1);
        }
      }
    }
    if ((y >= 9 && y < 15 || y >= 30 && y < 42) && y % 4 < 2) {
      g.fill('#d1ad73'); g.rect(left + 2, y, Math.round(width * .52), 1);
    }
  }

  g.fill('#324d61'); g.rect(6, 111, 42, 4);
  g.fill('#586977'); g.rect(9, 108, 34, 4);
  g.fill('#754f43'); g.rect(12, 104, 28, 8);
  for (let band = 0; band < 4; band++) {
    for (let y = 0; y < 7; y++) {
      const x = 12 + band * 7;
      g.fill('#f0bc66'); g.rect(x + y, 104 + y, 1, 1);
      g.fill('#ce9050'); g.rect(x + 6 - y, 104 + y, 1, 1);
    }
  }
  g.fill('#be9476'); g.rect(9, 111, 34, 1);
}

function drawHongmunHall(g) {
  const stone = '#d8ddd2';
  const shade = '#9eafb6';
  const frame = '#b4c6c6';
  const glass = ['#447e89', '#427481', '#539394', '#5b979c', '#376976', '#489089'];

  // 옥상 왼쪽의 높이가 다른 구조물과 오른쪽의 밝은 기둥.
  g.fill(shade); g.rect(31, 15, 32, 11); g.rect(94, 14, 14, 15);
  g.fill(stone); g.rect(35, 7, 27, 19); g.rect(96, 15, 12, 16);
  g.fill('#eef0db'); g.rect(35, 7, 27, 2); g.rect(95, 14, 12, 2);
  g.fill('#a4b9bd'); g.rect(44, 0, 1, 7);
  g.fill('#547680'); g.rect(39, 10, 20, 4); g.rect(39, 17, 20, 5);
  g.fill(frame);
  for (let x = 42; x < 60; x += 5) { g.rect(x, 10, 1, 4); g.rect(x, 17, 1, 5); }
  g.fill('#cbd7cc'); g.rect(96, 22, 12, 1);
  g.fill('#b6c6c6'); g.rect(103, 15, 1, 12);

  // 앞쪽을 크게 가로지르는 개방형 정문. 두 기둥 사이로 하늘과 잔디가 이어집니다.
  g.fill('#a6b7b7'); g.rect(7, 48, 46, 25); g.rect(94, 46, 14, 27);
  g.fill(stone); g.rect(8, 47, 43, 26); g.rect(96, 46, 11, 27);
  g.fill('#c2cec8'); g.rect(45, 53, 6, 20); g.rect(97, 55, 6, 18);
  g.fill('#839a9e'); g.rect(51, 55, 2, 18); g.rect(94, 55, 2, 18);
  g.fill('#ecedde'); g.rect(44, 55, 3, 18); g.rect(96, 55, 2, 18);
  for (let y = 55; y < 71; y += 7) {
    g.fill('#95686b'); g.rect(8, y, 37, 2);
    for (let x = 11; x < 44; x += 7) {
      g.fill(glass[(x + y) % glass.length]); g.rect(x, y + 2, 4, 4);
    }
    g.fill(frame); g.rect(99, y, 7, 1);
  }

  // 긴 청록색 커튼월과 얇은 회백색 격자.
  g.fill('#849ca7'); g.rect(3, 25, 100, 31);
  g.fill(stone); g.rect(3, 24, 100, 2);
  g.fill('#a9bcc0'); g.rect(5, 27, 96, 26);
  for (let row = 0; row < 5; row++) {
    for (let column = 0; column < 24; column++) {
      const x = 5 + column * 4;
      const y = 27 + row * 5;
      g.fill(glass[(column * 7 + row * 5 + Math.floor(column / 5)) % glass.length]);
      g.rect(x, y, 3, 4);
      if ((column * 5 + row * 13) % 19 < 2) {
        g.fill('#a2c2bb'); g.rect(x + 1, y + 1, 1, 1);
      }
    }
  }
  g.fill('#d5ded2'); g.rect(4, 52, 98, 3);
  g.fill('#bec9bc'); g.rect(7, 55, 96, 2);
  g.fill('#7d959b'); g.rect(48, 57, 51, 2);
  g.fill('#d3d8c7'); g.rect(53, 59, 41, 1);
  g.fill('#748d96'); g.rect(3, 27, 2, 25); g.rect(102, 27, 2, 25);
}

function drawParkPalm(g) {
  for (let y = 12; y < 44; y++) {
    const x = 18 + Math.floor((y - 12) * (y - 12) / 250);
    g.fill('#694c3b'); g.rect(x - 1, y, 4, 1);
    g.fill(y % 5 === 1 ? '#8d6648' : '#b18a60'); g.rect(x, y, 2, 1);
  }
  g.fill('#254b3c');
  for (const [x,y,w,h] of [[2,15,6,3],[6,12,8,3],[11,10,12,4],[22,12,9,3],[28,15,7,3],
    [33,18,5,4],[24,16,5,3],[27,19,5,4],[28,23,3,3],[10,16,5,3],[8,19,4,4],[7,23,3,3],
    [15,5,4,5],[19,4,5,6],[23,6,6,4],[27,7,5,3],[9,6,6,3],[4,8,7,3]]) g.rect(x,y,w,h);
  g.fill('#39704b');
  for (const [x,y,w,h] of [[4,14,7,2],[9,11,13,2],[22,12,7,2],[28,15,8,2],[33,18,4,2],
    [12,15,5,3],[9,18,5,3],[25,17,4,3],[28,20,3,3],[15,8,5,4],[20,5,5,5],
    [24,7,7,2],[7,7,6,2]]) g.rect(x,y,w,h);
  g.fill('#6ba253');
  for (const [x,y,w,h] of [[7,13,6,1],[12,10,9,2],[16,7,3,3],[22,4,4,2],
    [24,6,5,1],[23,11,6,2],[28,14,6,1],[12,15,4,2],[26,17,3,2]]) g.rect(x,y,w,h);
  g.fill('#9eb65d'); g.rect(16, 10, 5, 2); g.rect(23, 5, 3, 1);
}

function drawTitleLandmarks(view, groundY, portrait) {
  if (!titleLandmarks) {
    titleLandmarks = {
      bambooTower: makeTitleSprite(53, 115, drawBambooTower),
      hongmunHall: makeTitleSprite(109, 73, drawHongmunHall),
      palm: makeTitleSprite(38, 44, drawParkPalm)
    };
  }
  const middle = (view.left + view.right) / 2;
  const span = Math.min(680, view.right - view.left);
  const { bambooTower, hongmunHall } = titleLandmarks;
  const towerHeight = Math.round(Math.min(portrait ? 285 : 232, (view.bottom - view.top) * .65));
  const towerWidth = Math.round(towerHeight * bambooTower.width / bambooTower.height);
  const campusWidth = Math.round(span * .36);
  const campusHeight = Math.round(campusWidth * hongmunHall.height / hongmunHall.width);
  image(bambooTower, Math.round(middle - span * .326 - towerWidth / 2), groundY - towerHeight, towerWidth, towerHeight);
  image(hongmunHall, Math.round(middle + span * .305 - campusWidth / 2), groundY - campusHeight, campusWidth, campusHeight);
}

function drawTitlePark(view, groundY) {
  const middle = (view.left + view.right) / 2;
  const span = Math.min(680, view.right - view.left);
  const palm = titleLandmarks.palm;
  for (const [offset, treeHeight, flip] of [[.445, 67, false], [.274, 76, true], [.220, 48, false]]) {
    const width = Math.round(treeHeight * palm.width / palm.height);
    push();
    translate(Math.round(middle - span * offset), groundY);
    if (flip) scale(-1, 1);
    image(palm, -Math.round(width / 2), -treeHeight, width, treeHeight);
    pop();
  }
  if (meadowTexture) {
    image(meadowTexture, Math.round(middle + span * .414), groundY - 56, 44, 56, ...MAP_TILES.pine);
  }
}
