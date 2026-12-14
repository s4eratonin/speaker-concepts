// 음악: 팀이 UXTIONARY 홍보 영상용으로 직접 만든 음악(assets/bgm.m4a)을 반복 재생한다. 영상 모드 소리는 페이지 안에서 합성한다.
// 변수: level(음량), bass(저역), beat(박자) → 페이지가 제품 부위에 연결한다.
(function () {
  const S = { on: false, volume: 0.6, tempo: 86, root: 0, song: 0, level: 0, bass: 0, beat: 0, listeners: [] };
  let _wide = 0;
  Object.defineProperty(S, 'wide', { get: () => _wide, set: (v) => { _wide = v; if (S.setSong) S.setSong(v ? 1 : 0); } });
  let bgmShelf = null, bgmBuf = null, bgmSrc = null, bgmGain = null, bgmLoading = false, bgmPos = 0, bgmT0 = 0;
  const BGM_LEN = 62;
  function loadBgm() {
    if (bgmBuf || bgmLoading) return; bgmLoading = true;
    fetch(window.BGM_URL || 'assets/bgm.m4a').then((r) => r.arrayBuffer()).then((b) => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).then((buf) => { bgmBuf = buf; }).catch(() => { bgmLoading = false; });
  }
  function playBgm() {
    if (!bgmBuf || bgmSrc) return;
    if (!bgmGain) { bgmGain = ctx.createGain(); bgmShelf = ctx.createBiquadFilter(); bgmShelf.type = 'lowshelf'; bgmShelf.frequency.value = 160; bgmShelf.gain.value = S.song ? 3 : 0; bgmGain.connect(bgmShelf); bgmShelf.connect(duckGain); }
    const t = ctx.currentTime, off = bgmPos % BGM_LEN;
    bgmSrc = ctx.createBufferSource(); bgmSrc.buffer = bgmBuf; bgmSrc.loop = true; bgmSrc.loopStart = 0; bgmSrc.loopEnd = BGM_LEN;
    bgmGain.gain.cancelScheduledValues(t); bgmGain.gain.setValueAtTime(0, t); bgmGain.gain.linearRampToValueAtTime(0.9, t + 0.5);
    bgmSrc.connect(bgmGain); bgmSrc.start(t, off); bgmT0 = t - off;
  }
  function stopBgm() {
    if (!bgmSrc) return; const t = ctx.currentTime; bgmPos = t - bgmT0;
    bgmGain.gain.cancelScheduledValues(t); bgmGain.gain.setTargetAtTime(0, t, 0.08); const src = bgmSrc; src.stop(t + 0.5); bgmSrc = null;
  }
  let ctx, master, duckGain, analyser, data, timer, nextT = 0, step = 0, raf, side = 1;
  // wide: 0이면 한 소리(가운데), 1이면 음마다 좌우로 번갈아 놓인다. 낮은 음은 늘 가운데.
  function out(node, f) {
    if (!S.wide || !ctx.createStereoPanner || f < 180) { node.connect(duckGain); return; }
    const p = ctx.createStereoPanner(); side = -side; p.pan.value = side * S.wide * 0.85; node.connect(p); p.connect(duckGain);
  }
  // 음악: F장조, 4마디씩 A(Fmaj7 Em7 Dm7 Cmaj7)와 B(Bbmaj7 Am7 Gm7 C7). 32마디 한 바퀴.
  const A = [[-4, 0, 3, 7], [-5, -2, 2, 5], [-7, -4, 0, 3], [-9, -5, -2, 2]], B = [[1, 5, 8, 12], [0, 3, 7, 10], [-2, 1, 5, 8], [-9, -5, -2, 1]];
  const FORM = ['A', 'A', 'B', 'A'];
  // 멜로디: 마디마다 8칸(8분음표). null은 쉼. 숫자는 110Hz 기준 반음.
  const MEL = {
    A: [[15, null, 12, 10, null, 12, null, null], [10, null, 7, null, 5, 7, null, null], [12, null, 10, 8, null, 7, 8, null], [7, null, null, 3, 5, null, null, null]],
    B: [[13, null, 12, null, 8, 10, null, 12], [12, null, 10, null, 7, null, 3, 5], [8, null, 10, 12, null, 13, null, 12], [10, null, null, null, 8, null, 10, null]] };
  // 영상: D단조 느린 화성, 대사, 큰 울림
  const MV = [[-7, -4, 0, 3], [-11, -7, -4, 0], [-4, 0, 3, 7], [-9, -5, -2, 2]];
  const hz = (n) => 110 * Math.pow(2, (n + S.root) / 12);
  let echo, noiseBuf;
  function fx() {
    if (echo) return;
    echo = ctx.createDelay(1); echo.delayTime.value = 60 / S.tempo * 0.75; const fb = ctx.createGain(), wet = ctx.createGain(), lp = ctx.createBiquadFilter();
    fb.gain.value = 0.32; wet.gain.value = 0.28; lp.type = 'lowpass'; lp.frequency.value = 2600; echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(wet); wet.connect(duckGain);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function tone(t, f, dur, type, g, lp, atk, send) {
    const o = ctx.createOscillator(), a = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, t); fl.type = 'lowpass'; fl.frequency.value = lp || 2400;
    a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + (atk || 0.012)); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(a); out(a, f); if (send) a.connect(echo); o.start(t); o.stop(t + dur + 0.05);
  }
  function keys(t, ch, dur, g) { ch.forEach((n, i) => { const f = hz(n) * 2; tone(t + i * 0.008, f, dur, 'triangle', g, 1900, 0.01, true); tone(t + i * 0.008, f * 2, dur * 0.6, 'sine', g * 0.35, 3000, 0.01); }); }
  function kick(t, g) {
    const o = ctx.createOscillator(), a = ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.14);
    a.gain.setValueAtTime(g || 0.85, t); a.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(a); a.connect(duckGain); o.start(t); o.stop(t + 0.36);
  }
  function noise(t, dur, type, freq, q, g, pan) {
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = ctx.createGain(); n.buffer = noiseBuf;
    f.type = type; f.frequency.value = freq; f.Q.value = q; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f); f.connect(a); if (pan) out(a, 6000); else a.connect(duckGain); n.start(t, Math.random() * 0.5); n.stop(t + dur + 0.02);
  }
  function snare(t) { noise(t, 0.16, 'bandpass', 1900, 0.8, 0.22); tone(t, 190, 0.09, 'triangle', 0.12, 1200); }
  function hat(t, g) { noise(t, 0.045, 'highpass', 7000, 0.7, g, true); }
  function voice(t) {          // 대사처럼 들리는 짧은 음절들. 가운데(앞면)에서만 난다.
    const V = [[800, 1200], [500, 900], [320, 2300], [450, 1800], [650, 1100]], n = 3 + Math.floor(Math.random() * 4);
    let x = t;
    for (let i = 0; i < n; i++) {
      const d = 0.11 + Math.random() * 0.12, o = ctx.createOscillator(), a = ctx.createGain(), [f1, f2] = V[Math.floor(Math.random() * V.length)];
      o.type = 'sawtooth'; const p = 130 + Math.random() * 40; o.frequency.setValueAtTime(p, x); o.frequency.linearRampToValueAtTime(p * (0.9 + Math.random() * 0.2), x + d);
      [f1, f2].forEach((ff, k) => { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = ff; bp.Q.value = 7; o.connect(bp); bp.connect(a); });
      a.gain.setValueAtTime(0.0001, x); a.gain.linearRampToValueAtTime(0.5, x + 0.025); a.gain.exponentialRampToValueAtTime(0.0001, x + d);
      a.connect(duckGain); o.start(x); o.stop(x + d + 0.03); x += d + 0.03 + (Math.random() < 0.25 ? 0.18 : 0);
    }
  }
  function schedule() {
    fx();
    if (bgmBuf) { playBgm(); return; }   // 노래 파일이 준비되면 세움 · 눕힘 모두 같은 노래를 튼다
    if (S.song) {            // 영상: 느린 화성 패드, 큰 울림(양 끝), 대사(앞면), 잔향 반짝임(뒷면)
      const spb = 60 / 64 / 2;
      while (nextT < ctx.currentTime + 0.2) {
        const bar = Math.floor(step / 8) % 8, s = step % 8, ch = MV[Math.floor(bar / 2) % 4];
        if (s === 0 && bar % 2 === 0) { ch.forEach((n) => [-6, 0, 6].forEach((dt) => { const o = hz(n) * Math.pow(2, dt / 1200); tone(nextT, o, spb * 16, 'sawtooth', 0.022, 900, 1.2); })); tone(nextT, hz(ch[0]) / 2, spb * 16, 'sine', 0.22, 300, 0.6); }
        if (s === 0 && bar % 4 === 0) { kick(nextT, 0.95); tone(nextT, 46, 1.8, 'sine', 0.5, 200, 0.01); noise(nextT, 1.4, 'lowpass', 400, 0.5, 0.18); }
        if (s === 1 && bar % 2 === 1) voice(nextT);
        if (s === 4 && bar % 4 === 2) voice(nextT);
        if (s === 6 && Math.random() < 0.6) tone(nextT, hz(ch[1 + Math.floor(Math.random() * 3)]) * 4, spb * 6, 'sine', 0.035, 5000, 0.3, true);
        nextT += spb; step++;
      }
      return;
    }
    const spb = 60 / S.tempo / 2, sw = spb * 0.16;
    while (nextT < ctx.currentTime + 0.15) {
      const bar = Math.floor(step / 8) % 32, s = step % 8, sec = FORM[Math.floor(bar / 8)], ch = (sec === 'A' ? A : B)[bar % 4], t = nextT + (s % 2 ? sw : 0);
      const intro = step < 32, pass = Math.floor(bar / 8);
      if (s === 0) keys(t, ch, spb * 3.2, 0.05); if (s === 3) keys(t, ch, spb * 2.4, 0.035); if (s === 6 && bar % 2) keys(t, ch, spb * 1.6, 0.03);
      if (!intro) {
        if (s === 0) kick(t, 0.8); if (s === 5 && bar % 2 === 0) kick(t, 0.5); if (s === 7 && bar % 4 === 3) kick(t, 0.45);
        if (s === 2 || s === 6) snare(t);
        hat(t, s % 2 ? 0.05 : 0.09);
        const r = ch[0] - 12;
        if (s === 0) tone(t, hz(r), spb * 2.6, 'triangle', 0.3, 520); if (s === 3) tone(t, hz(r + 7), spb * 1.4, 'triangle', 0.22, 520); if (s === 6) tone(t, hz(bar % 2 ? r + 12 : r), spb * 1.4, 'triangle', 0.24, 520);
        if (pass >= 1) { const m = MEL[sec][bar % 4][s]; if (m !== null) tone(t, hz(m) * 2, spb * 1.7, 'sine', 0.085, 3200, 0.008, true); }
      }
      nextT += spb; step++;
    }
  }
  function loop() {
    analyser.getByteFrequencyData(data);
    let lo = 0, all = 0;
    for (let i = 0; i < data.length; i++) { all += data[i]; if (i < 6) lo += data[i]; }
    const lv = all / data.length / 110, bs = lo / 6 / 255;
    S.level += (Math.min(1, lv) - S.level) * 0.25; S.beat = Math.max(0, bs - S.bass) * 4; S.bass += (bs - S.bass) * 0.5;
    S.listeners.forEach((f) => f(S)); raf = requestAnimationFrame(loop);
  }
  S.start = function () {
    if (S.on) return;
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (!master) {
      master = ctx.createGain(); duckGain = ctx.createGain(); analyser = ctx.createAnalyser(); analyser.fftSize = 128; data = new Uint8Array(analyser.frequencyBinCount);
      duckGain.connect(master); master.connect(analyser); analyser.connect(ctx.destination);
    }
    loadBgm();
    ctx.resume(); master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(S.volume * 0.8, ctx.currentTime);
    S.on = true; nextT = ctx.currentTime + 0.05; step = 0; timer = setInterval(schedule, 40); cancelAnimationFrame(raf); loop(); S.emit();
  };
  S.stop = function () {            // 멈춤을 누르면 바로 멈춘다
    if (!S.on) return; S.on = false; clearInterval(timer);
    master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0, ctx.currentTime); ctx.suspend();
    cancelAnimationFrame(raf); S.level = S.bass = S.beat = 0; S.listeners.forEach((f) => f(S)); S.emit();
  };
  S.toggle = () => (S.on ? S.stop() : S.start());
  S.gainNow = () => (duckGain ? duckGain.gain.value : 1);
  S.setVolume = function (v) { S.volume = Math.max(0, Math.min(1, v)); if (S.on) master.gain.setTargetAtTime(S.volume * 0.8, ctx.currentTime, 0.04); };
  S.setTempo = (bpm) => { S.tempo = bpm; };
  S.setRoot = (n) => { S.root = n; };
  S.setSong = function (n) {     // 곡을 바꿀 때 잠깐 끊었다가 처음부터
    if (S.song === n) return; S.song = n;
    if (bgmShelf) bgmShelf.gain.setTargetAtTime(n ? 3 : 0, ctx.currentTime, 0.2);   // 눕히면 같은 노래에 저음을 조금 더한다
    if (bgmBuf) return;
    if (S.on) { const t = ctx.currentTime; duckGain.gain.cancelScheduledValues(t); duckGain.gain.setTargetAtTime(0, t, 0.08); duckGain.gain.setTargetAtTime(1, t + 0.5, 0.06); step = 0; nextT = t + 0.5; }
  };
  S.duck = function (k) { if (!S.on) return; const t = ctx.currentTime, g = duckGain.gain; const v = g.value; g.cancelScheduledValues(t); g.setValueAtTime(v, t); g.setTargetAtTime(k, t, 0.06); };
  S.buzz = function () {        // 바닥으로 전하는 낮은 떨림 한 번. 음악은 그대로 둔다.
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume();
    const t = ctx.currentTime, o = ctx.createOscillator(), a = ctx.createGain(); o.type = 'sine'; o.frequency.value = 48;
    a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.55, t + 0.04); a.gain.setValueAtTime(0.55, t + 0.22); a.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    o.connect(a); a.connect(ctx.destination); o.start(t); o.stop(t + 0.4);
  };
  S.onFrame = (f) => S.listeners.push(f);
  S.emit = () => document.dispatchEvent(new CustomEvent('sound', { detail: S.on }));
  window.Sound = S;

  // 공통: 재생 막대, 화면에 들어온 장면 표시
  document.addEventListener('DOMContentLoaded', () => {
    const b = document.querySelector('[data-play]'), v = document.querySelector('[data-vol]');
    if (b) b.addEventListener('click', S.toggle);
    if (v) v.addEventListener('input', () => { S.setVolume(v.value / 100); document.dispatchEvent(new CustomEvent('volume', { detail: v.value / 100 })); });
    document.addEventListener('sound', (e) => { document.body.classList.toggle('playing', e.detail); if (b) { b.textContent = e.detail ? '멈춤' : '재생'; b.setAttribute('aria-pressed', e.detail); } });
    document.querySelectorAll('[data-start]').forEach((x) => x.addEventListener('click', S.start));
  });
})();
