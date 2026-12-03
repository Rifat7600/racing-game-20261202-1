// Synthesized sound: engine hum, skid, impacts and race beeps, all made
// with WebAudio oscillators and filtered noise. No audio files are loaded.
// Everything is guarded so the game still runs with no audio context
// (for example in a screenshot run with no user gesture yet).

const AudioSys = (() => {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      return true;
    } catch (e) {
      return false;
    }
  }

  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (started) return;
    started = true;
    // Engine: a sawtooth plus a detuned square an octave down.
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 70;
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 35;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(lp);
    engineOsc2.connect(lp);
    lp.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();
    // Skid: looped noise through a bandpass, gain driven by drifting.
    const len = ctx.sampleRate * 1;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 22222;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      data[i] = (seed / 0x7fffffff) * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 800;
    bp.Q.value = 1.2;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    noise.connect(bp);
    bp.connect(skidGain);
    skidGain.connect(master);
    noise.start();
  }

  function setEngine(speedRatio, on) {
    if (!ctx || !engineGain) return;
    const t = ctx.currentTime;
    engineGain.gain.setTargetAtTime(on ? 0.045 + speedRatio * 0.05 : 0, t, 0.08);
    engineOsc.frequency.setTargetAtTime(62 + speedRatio * 175, t, 0.05);
    engineOsc2.frequency.setTargetAtTime(31 + speedRatio * 88, t, 0.05);
  }

  function setSkid(amount) {
    if (!ctx || !skidGain) return;
    skidGain.gain.setTargetAtTime(Math.min(0.12, amount * 0.12), ctx.currentTime, 0.06);
  }

  function beep(freq, dur, vol, when) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.14, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  function countdownBeep(final) {
    beep(final ? 880 : 440, final ? 0.5 : 0.22, 0.16);
  }

  function crash(strength) {
    if (!ensure()) return;
    const s = Math.min(1, strength / 220);
    if (s < 0.12) return;
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(130, t0);
    o.frequency.exponentialRampToValueAtTime(38, t0 + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22 * s, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + 0.25);
  }

  function fanfare() {
    [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.34, 0.15, i * 0.13));
  }

  function toggleMute() {
    muted = !muted;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.05);
    return muted;
  }

  function isMuted() {
    return muted;
  }

  return { unlock, setEngine, setSkid, countdownBeep, crash, fanfare, toggleMute, isMuted };
})();
