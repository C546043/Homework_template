const CHARACTER_SPRITE_W = 27;
const CHARACTER_SPRITE_H = 34;
const CHARACTER_PORTRAIT_H = 19;
const CHARACTER_PUNCH_W = 39;

const CHARACTER_PALETTE = {
  '#': '#2c2230', f: '#ffdfb6', s: '#f3b78f', d: '#d99173', p: '#ef9c8e',
  e: '#3e2831', o: '#825543', i: '#fff4df', r: '#a95245', w: '#fff1db', k: '#9f9295'
};

const CHARACTER_ROLE_PALETTES = {
  MOM: {
    H: '#995739', h: '#64382d', L: '#d18b5b', g: '#d6f1eb', j: '#79929d',
    t: '#a978d7', u: '#d09de9', v: '#774f9e', b: '#decdb4', a: '#faebd3', n: '#ab9584'
  },
  ME: {
    H: '#453a49', h: '#302935', L: '#70606c', g: '#f7dda6', j: '#b89669',
    t: '#efbf54', u: '#ffe58d', v: '#c98e36', b: '#4c424d', a: '#72646f', n: '#33303a'
  }
};

// 각 줄은 왼쪽 여백과 실제 픽셀입니다. 점은 투명하게 유지합니다.
const MOM_HAIR = [
  [8, '###########'],
  [6, '##HHHHHHHHHHH##'],
  [5, '#HHLLLHHHHHHHHHH#'],
  [4, '#HHLLHHHHHhHHHHHHH#'],
  [3, '#hHLLHHHHHhHHLLHHHHh#'],
  [3, '#hHHHHHHHHhHHHLLHHHh#'],
  [2, '#hHLLHHHHHHhHHHHLLHHHh#'],
  [2, '#hHHHHHHHHHhHHHHHHHHHh#'],
  [2, '#hHHHHHHHHHhHHHHHHHHHh#'],
  [2, '#hHHHHHHHHHHHHHHHHHHHh#'],
  [2, '#hHHHHHHHHHHHHHHHHHHHh#'],
  [2, '#hHHHHHHHHHHHHHHHHHHHh#'],
  [3, '#hHHHHHHHHHHHHHHHHHh#'],
  [3, '#hHHHHHHHHHHHHHHHHHh#'],
  [3, '#hhHHHHHHhhhhHHHHHhh#'],
  [4, '#hhhHHHhhhhhhhHHhh#'],
  [5, '#####hhhhh#######']
];

const ME_HAIR = [
  [21, '#####'],
  [19, '##HLH#'],
  [8, '##########HHLLH#'],
  [6, '##HHHHHHHHHHHLHH###'],
  [5, '#HHLLLLHHHHHHHHHHHh#'],
  [4, '#hHLLHHHHHHHHHHHhHHh#'],
  [3, '#hHHHHHHHHHHLLHHHhHHh#'],
  [3, '#hHLLHHHHHHLLHHHHhHHh#'],
  [2, '#hHLLHHHHHHHHHHHHHHhHh#'],
  [2, '#hHHHHHHHHHHHHHHHHHhHh#'],
  [2, '#hHHHHHHHHHHHHHHHHHhHh#'],
  [2, '#hHHHHHHHHHHHHHHHHHhHh#'],
  [2, '#hHHHHHHHHHHHHHHHHHhHh#'],
  [3, '#hHHHHHHHHHHHHHHHHhh#'],
  [3, '#hHHHHHHHHHHHHHHHHhh#'],
  [4, '#hHHHHHHHHHHHHHHhh#'],
  [4, '#hHHHHHHHHHHHHHhh##'],
  [5, '#hhhHHHHHHHHHHh##'],
  [5, '##h#.......#hh#']
];

const FACE = [
  [10, 'sffffs'],
  [8, 'sfffffffffs'],
  [7, 'sffffffffffffs'],
  [6, 'sffffffffffffffs'],
  [5, 'dsffffffffffffffsd'],
  [5, 'sffffffffffffffffs'],
  [5, 'sffffffffffffffffs'],
  [5, 'dsffffffffffffffsd'],
  [6, 'sffffffffffffffs'],
  [8, 'sffffffffffs'],
  [10, 'ssssssss']
];

const EXPRESSION = [
  [8, 'ee......ee'],
  [8, 'eee.....eee'],
  [8, 'ieo.....ieo'],
  [8, 'ioe.....ioe'],
  [7, 'pp....s....pp'],
  [12, 'r.r'],
  [13, 'r']
];

const MOM_FRINGE = [
  [6, 'HHHHHHHLHHHHHH'],
  [5, 'HHHHHHH...hHHHH'],
  [5, 'HHHHHHh....HHHHH'],
  [4, 'hHHHHH......hHHHH'],
  [4, 'hHHHh........hHHH'],
  [4, 'hHHh..........hHH'],
  [4, 'hHh............hH'],
  [4, 'hHh............hH'],
  [4, 'hHh............hH'],
  [4, 'hgj.............jgH'],
  [4, 'hgg.............ggH']
];

const ME_FRINGE = [
  [6, 'HHHHHHHLHHHHHHH'],
  [5, 'hHHHHHH.HhHHHHH'],
  [5, 'hHHHHHh.HH.HHHHH'],
  [4, 'hHHHHh..hH..hHHHH'],
  [4, 'hHHHh....hH..hHHH'],
  [4, 'hHHh......hH..hHH'],
  [4, 'hHh.........h..hHH'],
  [4, 'hHh............hHH'],
  [4, 'hHh............hHH'],
  [5, 'Hh............hH'],
  [5, 'h#............#h']
];

const HAIR_CLIP = [
  [22, '#gg#'],
  [22, '#g#'],
  [22, '#gg#'],
  [22, '#g#'],
  [22, '#gj#']
];

const OUTFIT = [
  [10, '##dsd##'],
  [8, '##ttsstt##'],
  [7, '#uututttuutu#'],
  [6, '#utvttttttvtu#'],
  [6, '#vttttttttttv#'],
  [7, '##vtttttttv##'],
  [8, '#vttuttttv#'],
  [7, '#vvvvvvvvvvv#'],
  [7, '#abbbnabbbnb#'],
  [7, '#abbbbnabbbb#'],
  [7, '#nbbbb#bbbbn#'],
  [7, '#######n#####'],
  [8, '#fs#...#sf#'],
  [8, '#fs#...#sf#'],
  [7, '#www#...#www#'],
  [6, '#wwkw#...#wkww#'],
  [6, '######...######']
];

const RELAXED_ARMS = [
  [5, '#ss#.........#ss#'],
  [4, '#ffs#..........#sff#'],
  [4, '#ffs#..........#sff#'],
  [3, '#ffs#...........#sff#'],
  [3, '#####...........#####']
];

const RAISED_ARMS = [
  [0, '.###...................###'],
  [0, '#ffs#.................#sff#'],
  [0, '#ffs#.................#sff#'],
  [1, '#fs#.................#sf#'],
  [1, '#fs#.................#sf#'],
  [2, '#fs#...............#sf#'],
  [2, '#ds#...............#sd#'],
  [3, '#ut#.............#tu#'],
  [4, '#vt#...........#tv#'],
  [5, '###...........###']
];

const CLIMB_OUTFIT = [
  [10, '##dsd##'],
  [8, '##tvvttt###'],
  [6, '#uuttttttttut#'],
  [6, '#vttttttttttv#'],
  [7, '#vttttttttv#'],
  [7, '#vtttttuutv#'],
  [8, '#vttuuuutv#'],
  [8, '#vvvvvvvvv#'],
  [7, '#nnbbbbbbnn#'],
  [7, '#nbbbbabbnb#'],
  [7, '#nbbbb#bbbbn#'],
  [7, '##aaa###aaa##'],
  [7, '#sf#....#fs#'],
  [6, '#wwk#...#fs#'],
  [5, '#wwkw#...#fs#'],
  [5, '######...#wkw#'],
  [15, '#wkkw#'],
  [15, '######']
];

const CLIMB_GRIP = [
  [1, '####'],
  [0, '#fwf#'],
  [0, '#ffs#'],
  [1, '#fs#.................####'],
  [1, '#fs#................#fwf#'],
  [1, '#fs#................#sff#'],
  [2, '#sf#................#sf#'],
  [3, '#sf#...............#sf#'],
  [4, '#st#..............#st#'],
  [5, '#vtt#...........#ttv#'],
  [6, '####............####']
];

const BACK_HAIR_DETAIL = [
  [8, 'LLH'],
  [7, 'LHHH'],
  [7, 'HHLH'],
  [6, 'HHLHH..........hhh'],
  [7, 'HHHh..........hhh'],
  [8, 'Hhh........hhh'],
  [9, 'hh........hhh']
];

const PROFILE_FACE = [
  [16, 'sffff#'],
  [15, 'sffffff#'],
  [14, 'sfffeeff#'],
  [14, 'sfffoefff#'],
  [14, 'sfffoefffs#'],
  [15, 'sfpffffff#'],
  [15, 'sfffffrff#'],
  [15, 'sffffff##'],
  [16, '#sssss#']
];

const PROFILE_FRINGE = [
  [15, 'HHHHLHH'],
  [14, 'HHHHHHH'],
  [13, 'hHHHH..H'],
  [13, 'hHHHh..h'],
  [13, 'hHHh'],
  [13, 'hHh']
];

const BOX_STANCE = [
  [12, '##dss##'],
  [9, '##vttstt###'],
  [7, '##vvtttuuu###'],
  [7, '#vvvtttutttut#'],
  [7, '#vvtttutttttv#'],
  [8, '#vttutttttv#'],
  [8, '#vttttttttv#'],
  [8, '#vvvvvvvvv#'],
  [7, '#nnbbbbbbnn#'],
  [7, '#nbbbbabbnbb#'],
  [6, '#nbbb########bb#'],
  [6, '#abs#.......#bs#'],
  [6, '#fs#........#sf#'],
  [5, '#fs#.........#sf#'],
  [4, '#wkk#.........#wkw#'],
  [4, '#wwwk#........#wwkw#'],
  [4, '######........######']
];

const BOX_GUARD = [
  [24, '####'],
  [23, '#ffs##'],
  [22, '#fss#'],
  [17, '####sfs#'],
  [16, '#fff#sf#'],
  [16, '#fsstsf#'],
  [17, '#ssstv#'],
  [18, '######']
];

const BOX_STRAIGHT = [
  [30, '####'],
  [26, '########'],
  [21, '#######ffffw#'],
  [17, '####uuuuttffffw#'],
  [17, '#tttuuuttssssdk#'],
  [18, '#vttttvv####'],
  [16, '#######'],
  [15, '#fff##'],
  [15, '#sfs#'],
  [16, '####']
];

const BOX_FIST = [
  [33, '#####'],
  [32, '#ffif#'],
  [32, '#fffs##'],
  [32, '#sfds##'],
  [33, '#####']
];

const characterSprites = new Map();

function getCharacterSprite(role, pose = 'idle') {
  const outfit = Object.hasOwn(CHARACTER_ROLE_PALETTES, role) ? role : 'ME';
  const key = `${outfit}-${pose}`;
  if (characterSprites.has(key)) return characterSprites.get(key);

  const palette = { ...CHARACTER_PALETTE, ...CHARACTER_ROLE_PALETTES[outfit] };
  const rgb = Object.fromEntries(Object.entries(palette).map(([symbol, color]) => {
    const hex = Number.parseInt(color.slice(1), 16);
    return [symbol, [hex >> 16, hex >> 8 & 255, hex & 255, 255]];
  }));
  const boxing = pose === 'guard' || pose === 'punch';
  const climbing = pose === 'climb-left' || pose === 'climb-right';
  const sprite = createImage(boxing ? CHARACTER_PUNCH_W : CHARACTER_SPRITE_W,
    pose === 'portrait' ? CHARACTER_PORTRAIT_H : CHARACTER_SPRITE_H);
  sprite.loadPixels();
  const paint = (top, rows, mirrored = false) => {
    rows.forEach(([left, row], y) => {
      Array.from(row).forEach((symbol, x) => {
        if (symbol === '.') return;
        const pixelX = mirrored ? CHARACTER_SPRITE_W - 1 - left - x : left + x;
        const index = ((top + y) * sprite.width + pixelX) * 4;
        sprite.pixels.set(rgb[symbol], index);
      });
    });
  };

  if (climbing) {
    const mirrored = pose === 'climb-right';
    paint(16, CLIMB_OUTFIT, mirrored);
    paint(outfit === 'MOM' ? 2 : 0, outfit === 'MOM' ? MOM_HAIR : ME_HAIR, outfit === 'ME');
    paint(6, BACK_HAIR_DETAIL);
    if (outfit === 'ME') paint(6, HAIR_CLIP, true);
    paint(11, CLIMB_GRIP, mirrored);
  } else if (boxing) {
    paint(17, BOX_STANCE);
    paint(outfit === 'MOM' ? 2 : 0, outfit === 'MOM' ? MOM_HAIR : ME_HAIR, outfit === 'ME');
    paint(8, PROFILE_FACE);
    paint(6, PROFILE_FRINGE);
    if (outfit === 'ME') paint(6, HAIR_CLIP, true);
    if (pose === 'punch') {
      paint(15, BOX_STRAIGHT);
      paint(15, BOX_FIST);
    } else paint(13, BOX_GUARD);
  } else {
    if (pose === 'cheer') paint(14, RAISED_ARMS);
    else if (pose !== 'portrait') paint(22, RELAXED_ARMS);
    if (pose !== 'portrait') paint(17, OUTFIT);
    paint(outfit === 'MOM' ? 2 : 0, outfit === 'MOM' ? MOM_HAIR : ME_HAIR);
    paint(7, FACE);
    paint(11, EXPRESSION);
    paint(6, outfit === 'MOM' ? MOM_FRINGE : ME_FRINGE);
    if (outfit === 'ME') paint(6, HAIR_CLIP);
  }
  sprite.updatePixels();
  characterSprites.set(key, sprite);
  return sprite;
}
