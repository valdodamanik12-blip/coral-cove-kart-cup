// All sound is synthesised with WebAudio — no audio files, nothing to
// load. A little two-stroke engine that follows your speed, a steel-drum
// flavoured chord loop for the island, and one-shot effects for items.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let musicTimer = null;
  let chordStep = 0;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', gain = 0.16, when = 0, slideTo = null) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noise(dur, gain = 0.2, freq = 1200, when = 0) {
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(master);
    src.start(t);
  }

  // Cheerful island loop: C – Am – F – G arpeggios, steel-drum-ish sine
  // pings over a soft bass. Quiet enough to sit under the engine.
  const CHORDS = [
    [261.6, 329.6, 392.0, 523.3],
    [220.0, 261.6, 329.6, 440.0],
    [174.6, 220.0, 261.6, 349.2],
    [196.0, 246.9, 293.7, 392.0],
  ];
  function musicTick() {
    if (!ctx || muted) return;
    const chord = CHORDS[Math.floor(chordStep / 4) % CHORDS.length];
    const note = chord[chordStep % 4];
    tone(note * 2, 0.34, 'sine', 0.045);
    tone(note * 4, 0.12, 'sine', 0.012);
    if (chordStep % 4 === 0) tone(chord[0] / 2, 0.9, 'triangle', 0.07);
    if (chordStep % 2 === 1) noise(0.05, 0.02, 6000);
    chordStep++;
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    startMusic() {
      if (!ensure() || musicTimer) return;
      musicTimer = setInterval(musicTick, 265);
    },
    engine(speedRatio, racing) {
      if (!ctx || !engineOsc) return;
      const target = racing ? 55 + speedRatio * 165 : 0;
      engineOsc.frequency.setTargetAtTime(Math.max(40, target), ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(racing ? 0.035 + speedRatio * 0.03 : 0, ctx.currentTime, 0.09);
    },
    countdownBeep(final) {
      if (!ensure()) return;
      tone(final ? 880 : 440, final ? 0.55 : 0.22, 'square', 0.09);
    },
    pickup() { [660, 880, 1320].forEach((f, i) => tone(f, 0.16, 'sine', 0.12, i * 0.07)); },
    boost() { noise(0.5, 0.16, 700); tone(220, 0.5, 'sawtooth', 0.05, 0, 880); },
    throwItem() { tone(500, 0.25, 'sine', 0.1, 0, 180); },
    shield() { tone(980, 0.4, 'sine', 0.1, 0, 1470); },
    spin() { tone(700, 0.7, 'square', 0.07, 0, 140); noise(0.4, 0.12, 500); },
    shieldPop() { noise(0.25, 0.18, 2400); tone(1200, 0.3, 'sine', 0.1, 0, 600); },
    lap() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'triangle', 0.13, i * 0.09)); },
    finalLap() { [784, 784, 1046].forEach((f, i) => tone(f, 0.3, 'square', 0.08, i * 0.13)); },
    bump() { noise(0.12, 0.1, 300); },
    fanfare() {
      [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
        tone(f, 0.42, 'triangle', 0.15, i * 0.16));
    },
  };
}
