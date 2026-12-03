// 20 x 18 タイルのマップ。1文字 = 1タイル (8x8px)。
//  ' ' 夜空  X 闇  # 壁  ^ 屋根のふち  _ 雪  . 木の床  , キッチンの床  = じゅうたん
//  C 煙突  F 暖炉  T/t ツリー(上/下)  P 写真  S くつした  W 窓  O ソファ
//  D ドア  E 玄関  R 冷蔵庫  K カウンター  J クッキー缶  H 机/テーブル
//  B/b ベッド(上/下)  Y バースデーカード  Q 壁かけ時計

const COLS = 20;
const ROWS = 18;

const MAPS = {
  roof: {
    floor: 'snow',
    rows: [
      '                    ',
      '                    ',
      '                    ',
      '                    ',
      '^^^^^^^^^^^^^^^^^^^^',
      '^__________________^',
      '^_____________C____^',
      '^__________________^',
      '^__________________^',
      '^__________________^',
      '^__________________^',
      '^__________________^',
      '^^^^^^^^^^^^^^^^^^^^',
    ],
  },
  living: {
    floor: 'wood',
    rows: [
      'XXXXXXXXXXXXXXXXXXXX',
      'X##W##SF##P##Q#W###X',
      'X..................X',
      'X..............T...X',
      'X..............t...X',
      'X..................X',
      'X.....=======......X',
      'X.....=======......D',
      'X.....=======......X',
      'X...OOO............X',
      'X..................X',
      'X..................X',
      'X..................X',
      'XXXXXXXXXXXXXXXXXXXX',
    ],
  },
  hall: {
    floor: 'wood',
    rows: [
      'XXXXXXXXXXXXXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXX',
      'X###D#####W###D####X',
      'X..................X',
      'X..................X',
      'D.================.E',
      'X..................X',
      'X..................X',
      'XXXXXXXXXXXXXXXXXXXX',
    ],
  },
  kitchen: {
    floor: 'tile',
    rows: [
      'XXXXXXXXXXXXXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXX',
      'XXXX##W##RKJKK##XXXX',
      'XXXX,,,,,,,,,,,,XXXX',
      'XXXX,,,,,,,,,,,,XXXX',
      'XXXX,,,,,,,,,,,,XXXX',
      'XXXX,,,,,HH,,,,,XXXX',
      'XXXX,,,,,,,,,,,,XXXX',
      'XXXX,,,,,,,,,,,,XXXX',
      'XXXXXXXXXXDXXXXXXXXX',
    ],
  },
  kids: {
    floor: 'wood',
    rows: [
      'XXXXXXXXXXXXXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXX',
      'XXXX##W##Y###W##XXXX',
      'XXXX..B.......H.XXXX',
      'XXXX..b.........XXXX',
      'XXXX............XXXX',
      'XXXX............XXXX',
      'XXXX............XXXX',
      'XXXX............XXXX',
      'XXXXXXXXXXDXXXXXXXXX',
    ],
  },
};

// 行の長さ・行数をそろえる（足りない所は闇で埋める）
for (const m of Object.values(MAPS)) {
  const fill = m.floor === 'snow' ? ' ' : 'X';
  const rows = m.rows.map(r => r.padEnd(COLS, fill).slice(0, COLS));
  while (rows.length < ROWS) rows.push(fill.repeat(COLS));
  m.rows = rows;
}

const WALKABLE = new Set(['_', '.', ',', '=']);

function tileAt(mapName, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return 'X';
  return MAPS[mapName].rows[y][x];
}
