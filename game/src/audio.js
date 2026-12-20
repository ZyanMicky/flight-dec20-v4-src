// Aurora Post Odyssey — all sound is synthesised live with WebAudio:
// a puttering prop engine, chimes for objectives, thuds for hard arrivals.
'use strict';

const LagoonAudio = (() => {
  let ctx = null, master = null, engineOsc = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth';
    const lowpass = ctx.createBiquadFilter(); lowpass.type = 'lowpass'; lowpass.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(lowpass); lowpass.connect(engineGain); engineGain.connect(master);
    engineOsc.start();
    return true;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.18, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(master); osc.start(t); osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol, freq) {
    if (!ensure()) return;
    const t = ctx.currentTime, len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq || 800;
    const g = ctx.createGain(); g.gain.value = vol || 0.25;
    src.connect(filter); filter.connect(g); g.connect(master); src.start(t);
  }

  return {
    unlock() { ensure(); },
    setMuted(m) { muted = !!m; if (master) master.gain.value = muted ? 0 : 0.5; },
    isMuted() { return muted; },
    engine(throttle, speed, running) {
      if (!ctx || !engineOsc) return;
      const target = running ? 0.028 + throttle * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
      engineOsc.frequency.setTargetAtTime(46 + throttle * 74 + speed * 0.22, ctx.currentTime, 0.12);
    },
    ring() { tone(880, 0.16, 'sine', 0.2); setTimeout(() => tone(1318, 0.22, 'sine', 0.18), 70); },
    rescue() { tone(660, 0.14, 'triangle', 0.2); setTimeout(() => tone(990, 0.2, 'triangle', 0.2), 90); },
    drop() { tone(520, 0.35, 'sine', 0.14, 180); },
    splash() { noiseBurst(0.35, 0.22, 620); },
    thud() { noiseBurst(0.22, 0.3, 180); tone(72, 0.25, 'sine', 0.25, 44); },
    alarm() { tone(1180, 0.12, 'square', 0.07); },
    click() { tone(740, 0.06, 'triangle', 0.12); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.2), i * 130)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.34, 'triangle', 0.18), i * 160)); },
  };
})();
