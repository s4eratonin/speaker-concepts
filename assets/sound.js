// 페이지 안에서 합성하는 음악. 외부 음원을 쓰지 않는다.
// 변수: level(음량), bass(저역), beat(박자) → 페이지가 제품 부위에 연결한다.
(function () {
  const S = { on: false, wide: 0, volume: 0.6, tempo: 92, root: 0, song: 0, level: 0, bass: 0, beat: 0, listeners: [] };
  let ctx, master, duckGain, analyser, data, timer, nextT = 0, step = 0, raf, side = 1;
  // wide: 0이면 한 소리(가운데), 1이면 음마다 좌우로 번갈아 놓인다. 낮은 음은 늘 가운데.
  function out(node, f) {
    if (!S.wide || !ctx.createStereoPanner || f < 180) { node.connect(duckGain); return; }
    const p = ctx.createStereoPanner(); side = -side; p.pan.value = side * S.wide * 0.85; node.connect(p); p.connect(duckGain);
  }
  const CH = [[0, 3, 7, 10], [5, 8, 12, 15], [3, 7, 10, 14], [-2, 2, 5, 9]];
  const CH2 = [[0, 4, 7, 12], [9, 12, 16, 21], [5, 9, 12, 17], [7, 11, 14, 19]];   // 두 번째 곡: 밝은 장조
  const hz = (n) => 110 * Math.pow(2, (n + S.root) / 12);

  function tone(t, f, dur, type, g, lp) {
    const o = ctx.createOscillator(), a = ctx.createGain(), fl = ctx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, t); fl.type = 'lowpass'; fl.frequency.value = lp || 2400;
    a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + 0.02); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(a); out(a, f); o.start(t); o.stop(t + dur + 0.05);
  }
  function kick(t) {
    const o = ctx.createOscillator(), a = ctx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    a.gain.setValueAtTime(0.9, t); a.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(a); a.connect(duckGain); o.start(t); o.stop(t + 0.35);
  }
  function hat(t) {
    const n = ctx.createBufferSource(), b = ctx.createBuffer(1, 2200, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const a = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000; a.gain.value = 0.12;
    n.buffer = b; n.connect(f); f.connect(a); out(a, 6000); n.start(t);
  }
  function schedule() {
    const spb = 60 / S.tempo / 2;
    while (nextT < ctx.currentTime + 0.15) {
      const bar = Math.floor(step / 8) % 4, s = step % 8, ch = (S.song ? CH2 : CH)[bar];
      if (S.song) {            // 두 번째 곡: 네 박 킥, 통통 튀는 아르페지오, 패드 없음
        if (s % 2 === 0) kick(nextT); hat(nextT);
        tone(nextT, hz(ch[0]) / 2 * (s % 2 ? 2 : 1), spb * 0.7, 'square', 0.13, 700);
        tone(nextT, hz(ch[[0, 2, 1, 3, 2, 1, 3, 2][s]]) * 2, spb * 0.55, 'square', 0.07, 2600);
        if (s === 0 || s === 5) tone(nextT, hz(ch[3]) * 4, spb * 1.5, 'sine', 0.07, 4000);
        nextT += spb; step++; continue;
      }
      if (s === 0 || s === 4) kick(nextT);
      if (s % 2 === 1) hat(nextT);
      if (s === 0 || s === 3 || s === 6) tone(nextT, hz(ch[0]) / 2, spb * 1.6, 'sawtooth', 0.22, 420);
      if (s === 0) ch.forEach((n, i) => tone(nextT + i * 0.012, hz(n) * 2, spb * 7.5, 'triangle', 0.07, 1800));
      if (s === 2 || s === 5 || s === 7) tone(nextT, hz(ch[(step * 3) % 4]) * 4, spb * 1.2, 'sine', 0.06, 3000);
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
    ctx.resume(); master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(S.volume * 0.8, ctx.currentTime);
    S.on = true; nextT = ctx.currentTime + 0.05; step = 0; timer = setInterval(schedule, 40); cancelAnimationFrame(raf); loop(); S.emit();
  };
  S.stop = function () {            // 멈춤을 누르면 바로 멈춘다
    if (!S.on) return; S.on = false; clearInterval(timer);
    master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0, ctx.currentTime); ctx.suspend();
    cancelAnimationFrame(raf); S.level = S.bass = S.beat = 0; S.listeners.forEach((f) => f(S)); S.emit();
  };
  S.toggle = () => (S.on ? S.stop() : S.start());
  S.setVolume = function (v) { S.volume = Math.max(0, Math.min(1, v)); if (S.on) master.gain.setTargetAtTime(S.volume * 0.8, ctx.currentTime, 0.04); };
  S.setTempo = (bpm) => { S.tempo = bpm; };
  S.setRoot = (n) => { S.root = n; };
  S.setSong = function (n) {     // 곡을 바꿀 때 잠깐 끊었다가 처음부터
    if (S.song === n) return; S.song = n;
    if (S.on) { const t = ctx.currentTime; duckGain.gain.cancelScheduledValues(t); duckGain.gain.setTargetAtTime(0, t, 0.03); duckGain.gain.setTargetAtTime(1, t + 0.42, 0.03); step = 0; nextT = t + 0.45; }
  };
  S.duck = function (k) { if (S.on) duckGain.gain.setTargetAtTime(k, ctx.currentTime, 0.12); };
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
