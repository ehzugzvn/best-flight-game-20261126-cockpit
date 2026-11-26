// audio.js — all sound is synthesized with WebAudio. No audio files, no
// network. Engine hum follows throttle, wind follows airspeed, plus beeps
// for warnings, a chime for rings and a thud for touchdown.

export function createAudio() {
  const a = {
    ctx: null, master: null, engineOsc: null, engineOsc2: null,
    engineGain: null, windGain: null, windSrc: null, muted: false,
    lastBeep: 0,
  };

  a.ensure = function () {
    if (a.ctx) {
      if (a.ctx.state === 'suspended') a.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      a.ctx = new AC();
      a.master = a.ctx.createGain();
      a.master.gain.value = 0.5;
      a.master.connect(a.ctx.destination);
      // engine: two detuned saws through a lowpass
      a.engineOsc = a.ctx.createOscillator();
      a.engineOsc.type = 'sawtooth';
      a.engineOsc.frequency.value = 55;
      a.engineOsc2 = a.ctx.createOscillator();
      a.engineOsc2.type = 'sawtooth';
      a.engineOsc2.frequency.value = 55.7;
      const lp = a.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 420;
      a.engineGain = a.ctx.createGain();
      a.engineGain.gain.value = 0;
      a.engineOsc.connect(lp); a.engineOsc2.connect(lp);
      lp.connect(a.engineGain); a.engineGain.connect(a.master);
      a.engineOsc.start(); a.engineOsc2.start();
      // wind: looped noise buffer through a bandpass
      const len = a.ctx.sampleRate * 2;
      const buf = a.ctx.createBuffer(1, len, a.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      a.windSrc = a.ctx.createBufferSource();
      a.windSrc.buffer = buf; a.windSrc.loop = true;
      const bp = a.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 600; bp.Q.value = 0.6;
      a.windGain = a.ctx.createGain();
      a.windGain.gain.value = 0;
      a.windSrc.connect(bp); bp.connect(a.windGain); a.windGain.connect(a.master);
      a.windSrc.start();
      return true;
    } catch (e) {
      return false;
    }
  };

  a.update = function (plane) {
    if (!a.ctx || a.muted) return;
    const t = a.ctx.currentTime;
    const throttle = plane.fuel > 0 ? plane.throttle : 0;
    const rpm = 42 + throttle * 68 + plane.speed * 0.25;
    a.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    a.engineOsc2.frequency.setTargetAtTime(rpm * 1.013, t, 0.08);
    a.engineGain.gain.setTargetAtTime(0.02 + throttle * 0.075, t, 0.1);
    a.windGain.gain.setTargetAtTime(Math.min(0.16, plane.speed * 0.0016), t, 0.15);
  };

  a.tone = function (freq, dur, type, vol, when) {
    if (!a.ctx || a.muted) return;
    try {
      const o = a.ctx.createOscillator();
      const g = a.ctx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.2, a.ctx.currentTime + (when || 0));
      g.gain.exponentialRampToValueAtTime(0.001, a.ctx.currentTime + (when || 0) + dur);
      o.connect(g); g.connect(a.master);
      o.start(a.ctx.currentTime + (when || 0));
      o.stop(a.ctx.currentTime + (when || 0) + dur + 0.05);
    } catch (e) { /* audio is best-effort */ }
  };

  a.event = function (name) {
    if (!a.ctx) return;
    if (name === 'ring') { a.tone(880, 0.18, 'sine', 0.25); a.tone(1318, 0.3, 'sine', 0.22, 0.12); }
    if (name === 'takeoff') { a.tone(523, 0.2, 'triangle', 0.2); a.tone(784, 0.3, 'triangle', 0.2, 0.14); }
    if (name === 'landed') { a.tone(392, 0.25, 'triangle', 0.22); a.tone(523, 0.25, 'triangle', 0.22, 0.15); a.tone(659, 0.4, 'triangle', 0.22, 0.3); }
    if (name === 'crashed') { a.tone(110, 0.5, 'sawtooth', 0.25); a.tone(55, 0.8, 'sawtooth', 0.25, 0.1); }
    if (name === 'click') { a.tone(1200, 0.06, 'square', 0.08); }
  };

  a.warnBeep = function (now) {
    if (!a.ctx || a.muted || now - a.lastBeep < 0.9) return;
    a.lastBeep = now;
    a.tone(980, 0.12, 'square', 0.1);
  };

  a.setMuted = function (m) {
    a.muted = m;
    if (a.master) a.master.gain.value = m ? 0 : 0.5;
  };

  return a;
}
