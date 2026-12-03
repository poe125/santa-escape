// ゲーム本体: ループ、入力、移動と当たり判定、描画、テキスト、タイマー
const W = 160, H = 144, TILE = 8;
const FPS = 60;
const TIME_LIMIT = 10 * 60 * FPS; // 10分（ティック数）

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.imageSmoothingEnabled = false;

const el = {
  text: document.getElementById('text'),
  code: document.getElementById('code'),
  digits: [...document.querySelectorAll('#code .digits span')],
  title: document.getElementById('title'),
  ending: document.getElementById('ending'),
  clock: document.getElementById('clock'),
};

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const state = {
  scene: 'title', // title | play | code | ending
  map: 'roof',
  twisted: false,
  flags: {},
  player: { x: 3, y: 9, dir: 'right', moving: false, mx: 0, my: 0, progress: 0 },
  child: null,
  fade: 0, fadeDir: 0, fadeSpeed: 0.06, fadeMid: null, fadeEnd: null,
  shake: 0,
  t: 0,
  timerOn: false,
  timeLeft: TIME_LIMIT,
  over: false,
  endT: 0,
  code: { digits: [0, 0, 0], idx: 0 },
};

// ================= 入力 =================
const keys = {};
const pressed = {};
const KEYMAP = {
  ArrowUp: 'up', w: 'up', W: 'up',
  ArrowDown: 'down', s: 'down', S: 'down',
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
  z: 'ok', Z: 'ok', ' ': 'ok', Enter: 'ok',
  x: 'cancel', X: 'cancel', Escape: 'cancel',
};
function press(k) { if (!keys[k]) pressed[k] = true; keys[k] = true; Sound.unlock(); }
function release(k) { keys[k] = false; }
addEventListener('keydown', e => {
  const k = KEYMAP[e.key];
  if (!k) return;
  e.preventDefault();
  press(k);
});
addEventListener('keyup', e => { const k = KEYMAP[e.key]; if (k) release(k); });
document.querySelectorAll('#pad button').forEach(b => {
  const k = b.dataset.k;
  b.addEventListener('pointerdown', e => { e.preventDefault(); press(k); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => release(k)));
});

// ================= テキスト =================
const textBox = { queue: [], cur: '', shown: 0, active: false, cb: null };
const GLITCH = '▓▒░█ヽ゛＃';

function say(lines, cb) {
  textBox.queue = [...lines];
  textBox.cb = cb || null;
  textBox.active = true;
  el.text.classList.remove('hidden');
  nextLine();
}
function nextLine() {
  if (!textBox.queue.length) {
    textBox.active = false;
    el.text.classList.add('hidden');
    const cb = textBox.cb;
    textBox.cb = null;
    if (cb) cb();
    return;
  }
  textBox.cur = textBox.queue.shift();
  textBox.shown = 0;
}
function updateText() {
  const before = Math.floor(textBox.shown);
  if (textBox.shown < textBox.cur.length) textBox.shown += 0.5;
  if (Math.floor(textBox.shown) !== before && before % 2 === 0) Sound.blip();
  if (pressed.ok) {
    if (textBox.shown < textBox.cur.length) textBox.shown = textBox.cur.length;
    else nextLine();
  }
  if (!textBox.active) return;
  let s = textBox.cur.slice(0, Math.floor(textBox.shown));
  // 暗転後は文字がときどき化ける
  if (state.twisted) {
    s = [...s].map(ch => (ch !== '\n' && Math.random() < 0.015 ? GLITCH[Math.floor(Math.random() * GLITCH.length)] : ch)).join('');
  }
  el.text.textContent = s;
}

// ================= フェード =================
function fadeTo(mid, end, speed = 0.06) {
  state.fadeDir = 1;
  state.fadeMid = mid;
  state.fadeEnd = end || null;
  state.fadeSpeed = speed;
}
function updateFade() {
  if (state.fadeDir === 1) {
    state.fade += state.fadeSpeed;
    if (state.fade >= 1) {
      state.fade = 1;
      state.fadeDir = -1;
      if (state.fadeMid) state.fadeMid();
    }
  } else if (state.fadeDir === -1) {
    state.fade -= state.fadeSpeed;
    if (state.fade <= 0) {
      state.fade = 0;
      state.fadeDir = 0;
      const end = state.fadeEnd;
      state.fadeEnd = null;
      if (end) end();
    }
  }
}

// ================= マップ・移動 =================
function loadMap(name, x, y, dir) {
  state.map = name;
  Object.assign(state.player, { x, y, dir, moving: false, progress: 0 });
  state.child = null;
  if (name === 'hall' && state.flags.childAwake) spawnLeftEnd();
}

// 廊下の左端（x=1）の列で、プレイヤーからいちばん遠いマスに出現する
function spawnLeftEnd() {
  const p = state.player;
  let best = null;
  for (let y = 0; y < ROWS; y++) {
    if (isSolid(1, y) || (p.x === 1 && p.y === y)) continue;
    const d = Math.abs(1 - p.x) + Math.abs(y - p.y);
    if (!best || d > best.d) best = { y, d };
  }
  if (best) state.child = { x: 1, y: best.y, timer: -40 };
}

// （ずるをしたとき）プレイヤーの真うしろ（ふさがっていれば横）に出現する
function spawnBehind() {
  const p = state.player;
  const [fx, fy] = DIRS[p.dir];
  const cands = [[-fx, -fy], [fy, fx], [-fy, -fx], [-fx + fy, -fy + fx], [-fx - fy, -fy - fx]];
  for (const [dx, dy] of cands) {
    if (!isSolid(p.x + dx, p.y + dy)) {
      // 少しだけ猶予をあげる（約1秒）
      state.child = { x: p.x + dx, y: p.y + dy, timer: -40 };
      return;
    }
  }
}

function isSolid(x, y) {
  return !WALKABLE.has(tileAt(state.map, x, y));
}

function updatePlayer() {
  const p = state.player;
  if (p.moving) {
    p.progress++;
    if (p.progress >= TILE) {
      p.x += p.mx;
      p.y += p.my;
      p.moving = false;
      p.progress = 0;
    }
    return;
  }
  if (pressed.ok) return interact();
  const d = ['up', 'down', 'left', 'right'].find(k => keys[k] || pressed[k]); // 一瞬のタップも拾う
  if (!d) return;
  p.dir = d;
  const [dx, dy] = DIRS[d];
  const nx = p.x + dx, ny = p.y + dy;
  const ex = findExit(nx, ny);
  if (ex) return useExit(ex, pressed[d]);
  // 子どもがいるマスには進めない（向きだけ変わる＝にらみつけて止められる）
  if (state.child && state.child.x === nx && state.child.y === ny) return;
  if (!isSolid(nx, ny)) {
    p.moving = true;
    p.mx = dx;
    p.my = dy;
  }
}

function interact() {
  const p = state.player;
  const [dx, dy] = DIRS[p.dir];
  const tx = p.x + dx, ty = p.y + dy;
  const ex = findExit(tx, ty);
  if (ex) return useExit(ex, true);
  const ev = (EVENTS[state.map] || {})[tileAt(state.map, tx, ty)];
  if (ev) ev();
}

// ================= 子ども（目を離すと近づく） =================
const CHILD_STEP = 20; // 何ティックごとに1マス進むか（小さいほど速い）
function updateChild() {
  const c = state.child;
  if (!c) return;
  const p = state.player;
  c.timer++;
  if (c.timer >= CHILD_STEP) {
    c.timer = 0;
    const vx = c.x - p.x, vy = c.y - p.y;
    const [fx, fy] = DIRS[p.dir];
    const watching = fx * vx + fy * vy > 0; // 子どもの方を向いている？
    if (!watching) {
      const tries = Math.abs(vx) >= Math.abs(vy)
        ? [[-Math.sign(vx), 0], [0, -Math.sign(vy)]]
        : [[0, -Math.sign(vy)], [-Math.sign(vx), 0]];
      for (const [sx, sy] of tries) {
        if ((sx || sy) && !isSolid(c.x + sx, c.y + sy)) {
          c.x += sx;
          c.y += sy;
          const dist = Math.abs(c.x - p.x) + Math.abs(c.y - p.y);
          Sound.step(dist < 5 ? 0.8 : 0.35);
          if (dist < 4) state.shake = 4;
          break;
        }
      }
    }
  }
  // 当たり判定: 止まっているなら今のマス、移動中なら移動先のマス（離れていく元のマスは見ない）
  const hit = p.moving
    ? c.x === p.x + p.mx && c.y === p.y + p.my
    : c.x === p.x && c.y === p.y;
  if (hit && !state.over) {
    state.over = true;
    badEnd('caught');
  }
}

// ================= タイマー =================
function startTimer() {
  state.timerOn = true;
  state.timeLeft = TIME_LIMIT;
  el.clock.classList.remove('hidden');
}
function clockText() {
  const elapsed = Math.floor((TIME_LIMIT - Math.max(0, state.timeLeft)) / FPS); // 秒
  const total = 23 * 3600 + 50 * 60 + elapsed;
  const h = Math.floor(total / 3600) % 24;
  const m = Math.floor(total / 60) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
function updateTimer() {
  if (!state.timerOn || state.over) return;
  state.timeLeft--;
  const sec = state.timeLeft / FPS;
  if (state.timeLeft % FPS === 0 && sec < 180) Sound.tick(sec < 60);
  let s = clockText();
  if (sec < 60) s = [...s].map(ch => (ch !== ':' && Math.random() < 0.1 ? GLITCH[Math.floor(Math.random() * 4)] : ch)).join('');
  el.clock.textContent = s;
  el.clock.classList.toggle('warn', sec < 180);
  if (state.timeLeft <= 0) {
    state.over = true;
    el.code.classList.add('hidden');
    state.scene = 'play';
    badEnd('time');
  }
}

// ================= 番号錠 =================
function openCode() {
  state.scene = 'code';
  state.code = { digits: [0, 0, 0], idx: 0 };
  el.code.classList.remove('hidden');
  renderCode();
}
function renderCode() {
  el.digits.forEach((s, i) => {
    s.textContent = state.code.digits[i];
    s.classList.toggle('sel', i === state.code.idx);
  });
}
function updateCode() {
  const c = state.code;
  if (pressed.left) c.idx = (c.idx + 2) % 3;
  if (pressed.right) c.idx = (c.idx + 1) % 3;
  if (pressed.up) c.digits[c.idx] = (c.digits[c.idx] + 1) % 10;
  if (pressed.down) c.digits[c.idx] = (c.digits[c.idx] + 9) % 10;
  if (pressed.left || pressed.right || pressed.up || pressed.down) { Sound.blip(); renderCode(); }
  if (pressed.cancel) {
    el.code.classList.add('hidden');
    state.scene = 'play';
  } else if (pressed.ok) {
    el.code.classList.add('hidden');
    state.scene = 'play';
    checkCode(c.digits.join(''));
  }
}

// ================= シーン =================
function startGame() {
  el.title.classList.add('hidden');
  state.scene = 'play';
  Sound.playMusic(false);
  say(['12月24日、深夜。', '今夜最後の家に到着した。', '煙突から入ろう。\n（矢印キーで移動 / Zで調べる）']);
}
function showEnding(kind, title, body) {
  state.scene = 'ending';
  state.endT = state.t;
  el.clock.classList.add('hidden');
  el.ending.className = kind;
  el.ending.querySelector('h2').textContent = title;
  el.ending.querySelector('p').textContent = body;
}

// 雪（屋根の上だけ）
const snow = Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 0.2 + Math.random() * 0.4 }));
function updateSnow() {
  for (const f of snow) {
    f.y += f.v;
    f.x += Math.sin((state.t + f.y) * 0.03) * 0.2;
    if (f.y > H) { f.y = -2; f.x = Math.random() * W; }
  }
}

// 暗転後、ときどき遠くで足音
function ambient() {
  if (state.twisted && Math.random() < 1 / (FPS * 10)) Sound.step(0.15);
}

function tick() {
  state.t++;
  if (state.shake > 0) state.shake--;
  updateFade();
  updateSnow();
  if (state.scene === 'title') {
    if (pressed.ok) startGame();
  } else if (state.scene === 'ending') {
    if (pressed.ok && state.t - state.endT > 60) location.reload();
  } else {
    updateTimer();
    if (state.scene === 'code') updateCode();
    else if (textBox.active) updateText();
    else if (state.fadeDir === 0) {
      updatePlayer();
      updateChild();
      ambient();
    }
  }
  for (const k in pressed) pressed[k] = false;
}

// ================= 描画 =================
const darkCv = document.createElement('canvas');
darkCv.width = W;
darkCv.height = H;
const dctx = darkCv.getContext('2d');

function tileSprite(ch, x, y) {
  const F = state.flags;
  switch (ch) {
    case '_': return 'snow';
    case '.': return 'wood';
    case ',': return 'tile';
    case '=': return 'rug';
    case '^': return 'roofEdge';
    case 'C': return 'chimney';
    case '#': return 'wall';
    case 'W': return state.twisted && (state.t + x * 37) % 300 < 8 ? 'winEyes' : 'win';
    case 'P': return state.twisted ? 'photo2' : 'photo';
    case 'S': return state.twisted ? 'stock4' : 'stock3';
    case 'F': return state.twisted ? 'fireBlocked' : (state.t % 30 < 15 ? 'fire1' : 'fire2');
    case 'Q': return 'clockWall';
    case 'Y': return 'card';
    case 'T': return 'treeT';
    case 't': return 'treeB';
    case 'O': return 'sofa';
    case 'D': return 'door';
    case 'E': return 'frontDoor';
    case 'R': return 'fridge';
    case 'K': return 'counter';
    case 'J': return 'jar';
    case 'H': return state.map === 'kitchen' ? 'table' : 'desk';
    case 'B': return F.bedChecked ? 'bedOpen' : 'bedTop';
    case 'b': return 'bedBottom';
    default: return null;
  }
}

function drawMap(pal) {
  const m = MAPS[state.map];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const ch = m.rows[y][x];
      if (ch === ' ' || ch === 'X') {
        ctx.fillStyle = PALETTES[pal].k;
        ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
        // 夜空の星
        if (ch === ' ' && (x * 73 + y * 151) % 7 === 0) {
          ctx.fillStyle = (state.t + x * 11) % 90 < 70 ? PALETTES[pal].w : PALETTES[pal].c;
          ctx.fillRect(x * TILE + (x * 5) % 7, y * TILE + (y * 3) % 7, 1, 1);
        }
        continue;
      }
      // 透明部分のある家具の下には床を敷く
      ctx.drawImage(getSprite(m.floor, pal), x * TILE, y * TILE);
      const s = tileSprite(ch, x, y);
      if (s && s !== m.floor) ctx.drawImage(getSprite(s, pal), x * TILE, y * TILE);
    }
  }
  if (state.map === 'roof') ctx.drawImage(getSprite('moon', pal), 16 * TILE, 1 * TILE);
}

function drawDarkness(cx, cy) {
  dctx.globalCompositeOperation = 'source-over';
  dctx.clearRect(0, 0, W, H);
  dctx.fillStyle = 'rgba(3, 3, 10, 0.93)';
  dctx.fillRect(0, 0, W, H);
  dctx.globalCompositeOperation = 'destination-out';
  let r = 36 + Math.sin(state.t * 0.08) * 1.5;
  if (Math.random() < 0.02) r -= 10; // 明かりがちらつく
  const g = dctx.createRadialGradient(cx, cy, 4, cx, cy, r);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  dctx.fillStyle = g;
  dctx.fillRect(0, 0, W, H);
  ctx.drawImage(darkCv, 0, 0);
}

function render() {
  const pal = state.twisted ? 'cold' : 'warm';
  ctx.save();
  if (state.shake > 0) ctx.translate(Math.round(Math.random() * 4 - 2), Math.round(Math.random() * 4 - 2));

  drawMap(pal);

  if (state.map === 'living' && state.flags.placed) ctx.drawImage(getSprite('present', pal), 14 * TILE, 4 * TILE);

  const p = state.player;
  const px = p.x * TILE + (p.moving ? p.mx * p.progress : 0);
  const py = p.y * TILE + (p.moving ? p.my * p.progress : 0);
  const bob = p.moving && p.progress >= 4 ? -1 : 0;
  const sp = p.dir === 'up' ? 'santaU' : p.dir === 'down' ? 'santaD' : 'santaR';
  ctx.drawImage(getSprite(sp, pal, p.dir === 'left'), px, py + bob);
  // 子どもはサンタより手前に描く（捕まったときに見えるように）
  if (state.child) ctx.drawImage(getSprite('child', pal), state.child.x * TILE, state.child.y * TILE);

  if (state.map === 'roof') {
    ctx.fillStyle = PALETTES[pal].w;
    for (const f of snow) ctx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
  }

  if (state.twisted && state.map !== 'roof') drawDarkness(px + 4, py + 4);

  // 暗闇に浮かぶ赤い目
  if (state.child && state.t % 120 > 4) {
    ctx.fillStyle = PALETTES.cold.o;
    ctx.fillRect(state.child.x * TILE + 2, state.child.y * TILE + 2, 1, 1);
    ctx.fillRect(state.child.x * TILE + 5, state.child.y * TILE + 2, 1, 1);
  }

  // ノイズの横線
  if (state.twisted && Math.random() < 0.04) {
    ctx.fillStyle = 'rgba(200, 200, 220, 0.15)';
    ctx.fillRect(0, Math.floor(Math.random() * H), W, 1 + Math.floor(Math.random() * 2));
  }
  ctx.restore();

  if (state.fade > 0) {
    ctx.fillStyle = `rgba(0,0,0,${state.fade})`;
    ctx.fillRect(0, 0, W, H);
  }
}

// ================= ループ（60fps固定） =================
let last = performance.now();
let acc = 0;
function loop(now) {
  acc += Math.min(100, now - last);
  last = now;
  while (acc >= 1000 / FPS) {
    tick();
    acc -= 1000 / FPS;
  }
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
