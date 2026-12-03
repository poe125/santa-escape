// 効果音とBGMは WebAudio で鳴らす（音声ファイルなし）
const Sound = (() => {
  let ac = null;
  let master = null;
  let musicTimer = null;
  let drone = null;

  function unlock() {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = 0.3;
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
  }

  function tone(freq, dur, type = 'triangle', vol = 0.3, detune = 0, when = 0) {
    if (!ac) return;
    const t0 = ac.currentTime + when;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, freq = 400, when = 0) {
    if (!ac) return;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buf;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    const g = ac.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(ac.currentTime + when);
  }

  // ---- BGM（どちらもパブリックドメインのクリスマスソング）----
  // [Cからの半音数, 拍数]
  const JINGLE_BELLS = (() => {
    const a = [[4, 1], [4, 1], [4, 2], [4, 1], [4, 1], [4, 2], [4, 1], [7, 1], [0, 1.5], [2, 0.5], [4, 4]];
    const mid = [[5, 1], [5, 1], [5, 1.5], [5, 0.5], [5, 1], [4, 1], [4, 1], [4, 0.5], [4, 0.5]];
    return [
      ...a, ...mid, [4, 1], [2, 1], [2, 1], [4, 1], [2, 2], [7, 2],
      ...a, ...mid, [7, 1], [7, 1], [5, 1], [2, 1], [0, 4],
    ];
  })();
  const SILENT_NIGHT = [
    [7, 1.5], [9, 0.5], [7, 1], [4, 3], [7, 1.5], [9, 0.5], [7, 1], [4, 3],
    [14, 2], [14, 1], [11, 3], [12, 2], [12, 1], [7, 3],
    [9, 2], [9, 1], [12, 1.5], [11, 0.5], [9, 1], [7, 1.5], [9, 0.5], [7, 1], [4, 3],
    [9, 2], [9, 1], [12, 1.5], [11, 0.5], [9, 1], [7, 1.5], [9, 0.5], [7, 1], [4, 3],
    [14, 2], [14, 1], [17, 1.5], [14, 0.5], [11, 1], [12, 3], [16, 3],
    [12, 1.5], [7, 0.5], [4, 1], [7, 1.5], [5, 0.5], [2, 1], [0, 6],
  ];
  // 暗転後は短調にする（ミ→ミ♭、ラ→ラ♭、シ→シ♭）
  const MINOR = { 4: 3, 9: 8, 11: 10, 16: 15 };

  // 先読みスケジューリングで、テンポがぶれないように鳴らす
  function playMusic(twisted) {
    stopMusic();
    if (!ac) return;
    const song = twisted
      ? SILENT_NIGHT.map(([n, d]) => [MINOR[n] ?? n, d])
      : JINGLE_BELLS;
    const base = twisted ? 196.0 : 523.25; // 暗転後は低く
    const beat = twisted ? 0.6 : 0.22;     // 暗転後はゆっくり
    let i = 0;
    let next = ac.currentTime + 0.1;
    const id = {};
    musicTimer = id;
    const schedule = () => {
      if (musicTimer !== id) return;
      // タブが裏に回って遅れたときは、まとめて鳴らさずに今から再開
      if (next < ac.currentTime) next = ac.currentTime + 0.05;
      while (next < ac.currentTime + 0.4) {
        const [n, d] = song[i % song.length];
        const when = next - ac.currentTime;
        // 壊れたオルゴール: ときどき音が抜け、音程が揺れ、テンポもよろける
        if (!(twisted && Math.random() < 0.15)) {
          const detune = twisted ? Math.random() * 60 - 30 : 0;
          tone(base * Math.pow(2, n / 12), twisted ? Math.max(1.2, d * beat * 1.5) : Math.max(0.15, d * beat * 0.9),
            twisted ? 'sine' : 'triangle', twisted ? 0.16 : 0.1, detune, when);
        }
        // 明るいほうは音ごとに鈴の音
        if (!twisted) noise(0.04, 0.12, 6000, when);
        next += d * beat * (twisted ? 0.9 + Math.random() * 0.25 : 1);
        i++;
        if (i % song.length === 0) next += beat * (twisted ? 4 : 2); // 1周したら少し間をあける
      }
      setTimeout(schedule, 100);
    };
    schedule();
    if (twisted) startDrone();
  }

  function stopMusic() {
    musicTimer = null;
  }

  function startDrone() {
    if (!ac || drone) return;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = 55;
    g.gain.value = 0.05;
    o.connect(g);
    g.connect(master);
    o.start();
    drone = { o, g };
  }

  function stopAll() {
    stopMusic();
    if (drone) {
      drone.o.stop();
      drone = null;
    }
  }

  return {
    unlock,
    playMusic,
    stopMusic,
    stopAll,
    blip: () => tone(880, 0.03, 'square', 0.03),
    select: () => tone(660, 0.06, 'square', 0.08),
    click: () => { tone(1400, 0.04, 'square', 0.15); noise(0.05, 0.3, 2000); },
    door: () => noise(0.25, 0.6, 300),
    step: (vol = 0.5) => noise(0.12, vol, 180),
    thud: () => { tone(50, 0.8, 'sine', 0.6); noise(0.4, 0.8, 120); },
    tick: (loud = false) => tone(loud ? 2200 : 1800, 0.02, 'square', loud ? 0.12 : 0.04),
    bell: () => { for (let i = 0; i < 3; i++) setTimeout(() => tone(220, 1.5, 'sine', 0.4, -30), i * 700); },
    sting: () => { tone(110, 1.2, 'sawtooth', 0.2, -40); tone(116, 1.2, 'sawtooth', 0.2); },
  };
})();
