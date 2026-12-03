// 調べたときのイベント、ドア、エンディング。
// state / say / fadeTo / loadMap などは main.js で定義している。

const CODE_ANSWER = '748'; // 赤い玉7 / くつした4 / ぼくのとし8

// ---- ドア（出入口） ----
const EXITS = {
  living: [
    { x: 19, y: 7, to: 'hall', tx: 1, ty: 7, dir: 'right',
      cond: () => state.flags.placed, msg: ['まずはプレゼントを置こう。'] },
  ],
  hall: [
    { x: 0, y: 7, to: 'living', tx: 18, ty: 7, dir: 'left' },
    { x: 4, y: 4, to: 'kitchen', tx: 10, ty: 8, dir: 'up' },
    { x: 14, y: 4, to: 'kids', tx: 10, ty: 8, dir: 'up', special: 'kidsDoor' },
    { x: 19, y: 7, special: 'frontDoor' },
  ],
  kitchen: [
    { x: 10, y: 9, to: 'hall', tx: 4, ty: 5, dir: 'down' },
  ],
  kids: [
    { x: 10, y: 9, to: 'hall', tx: 14, ty: 5, dir: 'down' },
  ],
};

function findExit(x, y) {
  return (EXITS[state.map] || []).find(e => e.x === x && e.y === y);
}

// fresh: キーを押した瞬間か（押しっぱなしでメッセージが連発しないように）
function useExit(ex, fresh) {
  const F = state.flags;
  if (ex.special === 'frontDoor') {
    if (fresh) frontDoor();
    return;
  }
  if (ex.special === 'kidsDoor' && !F.kidsOpen) {
    if (!fresh) return;
    if (F.key) {
      say(['小さな鍵で、子ども部屋のドアを開けた。'], () => {
        F.kidsOpen = true;
        Sound.click();
        goThrough(ex);
      });
    } else {
      say(['子ども部屋だ。', '鍵がかかっている。']);
    }
    return;
  }
  if (ex.cond && !ex.cond()) {
    if (fresh) say(ex.msg);
    return;
  }
  goThrough(ex);
}

function goThrough(ex) {
  Sound.door();
  fadeTo(() => loadMap(ex.to, ex.tx, ex.ty, ex.dir), onEnterRoom);
}

function onEnterRoom() {
  const F = state.flags;
  const first = !F['visit_' + state.map];
  F['visit_' + state.map] = true;
  if (state.map === 'living' && first) {
    say(['あたたかい部屋だ。', 'ツリーの下にプレゼントを置こう。']);
  } else if (state.map === 'hall' && first) {
    say(['長い廊下。', '右の突き当たりが玄関のようだ。']);
  }
  if (state.map === 'hall' && state.child) {
    Sound.sting();
    state.shake = 15;
    if (!F.sawChild) {
      F.sawChild = true;
      say(['……。', 'うしろに、だれか いる。', '目を離すと……近づいてくる。']);
    } else {
      say(['……また、うしろに いる。']);
    }
  }
}

// ---- 調べる ----
const T = () => state.twisted;

// 番号の手がかり（暗転後のツリー・くつした、手紙、カード）。全部調べると「あの子」が起きる
const CLUES = ['tree', 'stock', 'letter', 'card'];
const allClues = () => CLUES.every(c => state.flags['clue_' + c]);
function clue(name, lines) {
  say(lines, () => {
    const F = state.flags;
    F['clue_' + name] = true;
    if (!F.childAwake && allClues()) {
      F.childAwake = true;
      Sound.thud();
      state.shake = 20;
      say(['……。', 'どこかで、ガタン、と音がした。']);
    }
  });
}

function treeEvent() {
  const F = state.flags;
  if (!F.placed) {
    say(['ツリーの下にプレゼントを置いた。', 'これで今年の仕事はおしまい。', '……さあ、帰ろう。'], () => {
      F.placed = true;
      Sound.stopMusic();
      Sound.thud();
      state.shake = 30;
      fadeTo(() => {
        state.twisted = true;
        document.body.classList.add('twisted');
        Sound.playMusic(true);
        startTimer();
      }, () => say(['……。', '明かりが消えた。', 'カチャリ。', 'どこかで、鍵の閉まる音がした。']), 0.02);
    });
  } else {
    clue('tree', ['ツリーの赤いオーナメントが、暗闇の中でぼんやり光っている。', '数えてみると……7つ。']);
  }
}

const EVENTS = {
  roof: {
    C: () => say(['煙突だ。', '今夜最後の家。さっさと届けて帰ろう。'], () => {
      Sound.door();
      fadeTo(() => loadMap('living', 7, 2, 'down'), onEnterRoom);
    }),
  },
  living: {
    T: treeEvent,
    t: treeEvent,
    F: () => say(T()
      ? ['暖炉が……レンガでふさがれている。', 'さっきまで火が燃えていたのに。']
      : ['暖炉。ここから入ってきた。', 'プレゼントを置いたら、ここから帰ろう。']),
    S: () => (T()
      ? clue('stock', ['くつしたが……4つ。', '4つめには『サンタさん』と書いてある。'])
      : say(['くつしたが3つ。', 'パパ、ママ、それと こども。'])),
    P: () => say(T()
      ? ['家族の写真。', '……全員の顔が、黒くぬりつぶされている。']
      : ['家族の写真。みんな楽しそうに笑っている。']),
    W: () => say(T()
      ? ['窓が開かない。', '……外から だれかが こちらを見ている？']
      : ['外は雪。静かな夜だ。']),
    O: () => say(T()
      ? ['ソファがまだ温かい。', 'さっきまで だれか座っていた？']
      : ['ふかふかのソファ。']),
    Q: () => say(T()
      ? [`時計は ${clockText()} をさしている。`, '……秒針の音が、やけに大きい。']
      : ['壁の時計。もうすぐ 23時50分。', '急がないと、夜が明けてしまう。']),
  },
  hall: {
    W: () => say(['窓の外は真っ白だ。', '……家の外が、見えない。']),
  },
  kitchen: {
    R: () => say(['冷蔵庫にメモが貼ってある。', '『サンタさんが きたら にがさないでね』']),
    J: () => {
      const F = state.flags;
      if (F.key) return say(['空っぽのクッキー缶。']);
      say(['サンタさんへのクッキー……', 'の中に、小さな鍵が入っていた。', '【子ども部屋の鍵】を手に入れた。'], () => {
        F.key = true;
        Sound.select();
      });
    },
    K: () => say(['お皿が4枚 並んでいる。', '1枚には『サンタさん』と書いてある。']),
    H: () => say(['ミルクとクッキーが置いてある。', '……ミルクは、とっくに冷めている。']),
    W: () => say(['窓の外は真っ白だ。']),
  },
  kids: {
    B: bedEvent,
    b: bedEvent,
    H: () => {
      clue('letter', ['机の上に手紙がある。', '『サンタさんへ』',
        '『ドアのばんごうは\nツリーの あかいたま、くつした、ぼくの とし\nの じゅんばんだよ』',
        '『ことしは ずっと いっしょに いてね』']);
    },
    Y: () => clue('card', ['バースデーカードだ。', '『8さい おたんじょうび おめでとう』']),
    W: () => say(['窓に 小さな手形が たくさんついている。', '……内側から。']),
  },
};

function bedEvent() {
  const F = state.flags;
  if (F.bedChecked) return say(['空っぽのベッド。', 'シーツが まだ温かい。']);
  say(['ベッドがふくらんでいる。', 'だれか寝ているようだ。', '……そっと めくってみた。'], () => {
    F.bedChecked = true;
    Sound.sting();
    state.shake = 12;
    say(['中は 空っぽだった。']);
  });
}

// ---- 玄関と番号錠 ----
function frontDoor() {
  say(['玄関のドア。', '3ケタの番号錠がかかっている。'], openCode);
}

function checkCode(input) {
  if (input === CODE_ANSWER) return allClues() ? trueEnd() : cheat();
  state.timeLeft -= 60 * 60; // 間違えるたびに1分すすむ
  Sound.step(0.8);
  state.shake = 10;
  say(['ちがうみたいだ。', 'カチリ。……時計の針が、大きく進んだ気がする。']);
}

// 手がかりを調べずに正しい番号を入れたら……
function cheat() {
  const F = state.flags;
  const again = F.cheated;
  F.cheated = true;
  F.childAwake = true;
  Sound.click();
  say(['カチ……', '……ドアは 開かない。'], () => {
    if (!state.child) spawnBehind();
    Sound.sting();
    state.shake = 25;
    say(again ? ['『ねえ、なんで わかったの？』'] : ['『なんで わかったの？』']);
  });
}

// ---- エンディング ----
function badEnd(kind) {
  Sound.stopAll();
  const lines = kind === 'caught'
    ? ['……つかまえた。']
    : ['ボーン……ボーン……ボーン……', '時計が 0時を打った。', '『メリークリスマス、サンタさん』', '『もう かえらなくて いいんだよ』'];
  if (kind === 'caught') { Sound.sting(); state.shake = 40; } else { Sound.bell(); }
  say(lines, () => showEnding('bad', 'BAD END',
    'ずっと いっしょだよ'));
}

function trueEnd() {
  Sound.stopAll();
  Sound.click();
  say(['カチャリ。', 'ドアが開いた。', '冷たい空気。雪のにおい。', '外へ飛び出した。',
    '……振り返ると、家じゅうの窓に\n小さな手形が ついていた。', '『また らいねんも きてね』'],
    () => {
      Sound.playMusic(false);
      showEnding('good', 'TRUE END', 'ESCAPED\nメリークリスマス。');
    });
}
