// All sound is made here, nothing is downloaded.
export function makeAudio() {
  let ac, out, burnG, fanG, windG, noise, muted = false, birds = 0, note = 0;
  const S = { birdsong: 1, music: true };
  function start() {
    if (ac) { ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = muted ? 0 : .8; out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * .94 + w * .06; d[i] = w * .35 + b * 2.4; }
    const loop = (type, f, q) => { const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(out); s.start(0, Math.random() * 2); return g; };
    burnG = loop('lowpass', 1300, .5); fanG = loop('bandpass', 260, 1.2); windG = loop('lowpass', 320, .3);
    const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = 58; og.gain.value = .25; o.connect(og).connect(fanG); o.start();
  }
  const to = (g, v, t = .08) => g && g.gain.setTargetAtTime(v, ac.currentTime, t);
  function tone(f, t, len, vol, type = 'sine', slide = 0) { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, s + len); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vol, s + Math.min(.03, len / 4)); g.gain.exponentialRampToValueAtTime(.0001, s + len); o.connect(g).connect(out); o.start(s); o.stop(s + len + .05); }
  function puff(len, f, vol, t = 0) { if (!ac) return; const s = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), n = ac.currentTime + t; s.buffer = noise; fl.type = 'bandpass'; fl.frequency.value = f; g.gain.setValueAtTime(vol, n); g.gain.exponentialRampToValueAtTime(.0001, n + len); s.connect(fl).connect(g).connect(out); s.start(n, Math.random() * 2, len); }
  const chords = [[261.6, 329.6, 392, 523.3], [220, 261.6, 329.6, 440], [174.6, 261.6, 349.2, 440], [196, 246.9, 293.7, 392]];
  return {
    start, S, get muted() { return muted; },
    mute(m) { muted = m; if (ac) to(out, m ? 0 : .8); },
    click() { tone(520, 0, .07, .08, 'triangle'); }, clip() { tone(1500, 0, .05, .09, 'square'); tone(2100, .05, .06, .06, 'square'); },
    done() { tone(523, 0, .35, .1, 'triangle'); tone(784, .11, .5, .1, 'triangle'); },
    radio() { puff(.09, 2400, .25); puff(.06, 2000, .2, .14); }, thud(v = 1) { puff(.35, 110, 1.6 * v); puff(.2, 900, .15 * v, .03); }, splash() { puff(.8, 1500, .5); puff(.5, 700, .4, .1); }, bag() { puff(.16, 420, .5); },
    // up: rising beeps, down: falling beeps, hot: a steady triple
    alarm(k) { const n = k === 'climb' ? [620, 880] : k === 'sink' ? [520, 330] : [740, 740, 740]; n.forEach((f, i) => tone(f, i * .16, .14, .13, 'square')); },
    flap() { puff(.13, 380, .7); },
    moo() { tone(150, 0, 1.1, .09, 'sawtooth', .8); }, horn() { tone(330, 0, .25, .06, 'square'); tone(415, .02, .25, .05, 'square'); },
    update(dt, { burn, fan, vent, height }) {
      if (!ac) return;
      to(burnG, burn ? .85 : 0, burn ? .04 : .13); to(fanG, fan * .5, .4); to(windG, .05 + Math.min(.12, height / 3000) + (vent ? .3 : 0), .3);
      birds -= dt; if (birds < 0) { birds = .7 + Math.random() * 3.5; const v = .035 * Math.max(0, 1 - height / 130); if (v > .002) { const f = 2300 + Math.random() * 1900, n = 2 + Math.random() * 4 | 0; for (let i = 0; i < n; i++) tone(f * (1 + Math.random() * .12), i * .13, .1, v, 'sine', i % 2 ? .75 : 1.3); } }
      note -= dt; if (note < 0 && S.music) { const c = chords[Math.floor(ac.currentTime / 9.6) % 4], f = c[Math.random() * 4 | 0] * (Math.random() < .3 ? 2 : 1); tone(f, 0, 3.4, burn ? .012 : .034, 'triangle'); if (Math.random() < .35) tone(c[0] / 2, 0, 5, .04); note = [.6, 1.2, 1.2, 1.8, 2.4][Math.random() * 5 | 0]; }
    },
  };
}
