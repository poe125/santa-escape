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

  function tone(freq, dur, type = 'triangle', vol = 0.3, detune = 0) {
    if (!ac) return;
    const t0 = ac.currentTime;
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

  function noise(dur, vol, freq = 400) {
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
    src.start();
  }

  // オリジナルのオルゴール風メロディ（半音単位、-1 は休符）
  const MELODY = [0, 4, 7, 12, 11, 7, 4, 2, 0, 4, 7, 9, 7, 4, 2, -1];

  function playMusic(twisted) {
    stopMusic();
    let i = 0;
    // 壊れたオルゴール: 短調にして、遅く、低く、たまに音が抜ける
    const mel = twisted
      ? MELODY.map(n => (n === 4 ? 3 : n === 9 ? 8 : n === 11 ? 10 : n))
      : MELODY;
    const base = twisted ? 261.63 : 523.25;
    const stepMs = twisted ? 520 : 240;
    musicTimer = setInterval(() => {
      const n = mel[i % mel.length];
      i++;
      if (n < 0) return;
      if (twisted && Math.random() < 0.2) return;
      const detune = twisted ? Math.random() * 50 - 25 : 0;
      tone(base * Math.pow(2, n / 12), twisted ? 1.0 : 0.4, twisted ? 'sine' : 'triangle', twisted ? 0.16 : 0.1, detune);
    }, stepMs);
    if (twisted) startDrone();
  }

  function stopMusic() {
    if (musicTimer) clearInterval(musicTimer);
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
