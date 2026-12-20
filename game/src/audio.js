// Procedural WebAudio: engine hum tied to throttle, ring chimes, thumps. No assets.
export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
  }

  function tone(freq, dur, type = 'sine', vol = 0.16, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  return {
    unlock: ensure,
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    engine(throttle, speedKt, flying) {
      if (!ctx || muted) return;
      const target = flying ? 0.015 + throttle * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.1);
      engineOsc.frequency.setTargetAtTime(52 + throttle * 95 + speedKt * 0.22, ctx.currentTime, 0.1);
    },
    event(name) {
      if (!ctx || muted) return;
      if (name === 'ring') { tone(880, 0.18); tone(1318, 0.28, 'sine', 0.14, 0.09); }
      else if (name === 'ring-center') { tone(1046, 0.16); tone(1568, 0.3, 'sine', 0.15, 0.08); tone(2093, 0.4, 'sine', 0.1, 0.16); }
      else if (name === 'takeoff') tone(523, 0.25, 'triangle', 0.12);
      else if (name === 'touchdown') tone(140, 0.22, 'triangle', 0.2);
      else if (name === 'hard-landing' || name === 'offstrip') tone(82, 0.4, 'square', 0.16);
      else if (name === 'crash') { tone(58, 0.9, 'square', 0.22); tone(44, 1.2, 'sawtooth', 0.18, 0.08); }
      else if (name === 'sortie-complete') [659, 784, 1046].forEach((f, i) => tone(f, 0.35, 'triangle', 0.14, i * 0.13));
      else if (name === 'refuel') tone(740, 0.2, 'triangle', 0.1);
    },
  };
}
