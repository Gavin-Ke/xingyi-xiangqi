(function (global) {
  'use strict';

  var NS = global.WitchXiangqi = global.WitchXiangqi || {};

  var ctx = null;
  var muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function setMuted(flag) {
    muted = !!flag;
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    muted = !muted;
    if (!muted) ensureContext();
    return muted;
  }

  function makeNoiseBuffer(c, durationSec) {
    var length = Math.max(1, Math.floor(c.sampleRate * durationSec));
    var buffer = c.createBuffer(1, length, c.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.25));
    }
    return buffer;
  }

  function playTone(c, freqStart, freqEnd, startTime, duration, type, gainPeak) {
    var osc = c.createOscillator();
    var gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
    }
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak || 0.14, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  function playMove() {
    var c = ensureContext();
    if (!c) return;
    var t = c.currentTime;
    // Crisp wooden clack: short bandpass noise + warm thump
    var noise = c.createBufferSource();
    noise.buffer = makeNoiseBuffer(c, 0.055);
    var filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1450, t);
    filter.Q.setValueAtTime(3.2, t);
    var nGain = c.createGain();
    nGain.gain.setValueAtTime(0.24, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(c.destination);
    noise.start(t);

    playTone(c, 320, 120, t, 0.08, 'triangle', 0.18);
  }

  function playCapture() {
    var c = ensureContext();
    if (!c) return;
    var t = c.currentTime;
    var noise = c.createBufferSource();
    noise.buffer = makeNoiseBuffer(c, 0.11);
    var filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, t);
    var nGain = c.createGain();
    nGain.gain.setValueAtTime(0.32, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(c.destination);
    noise.start(t);

    playTone(c, 220, 72, t, 0.16, 'triangle', 0.28);
    playTone(c, 580, 320, t, 0.07, 'sine', 0.12);
  }

  function playCheck() {
    var c = ensureContext();
    if (!c) return;
    var t = c.currentTime;
    // Dramatic metallic gong / alert chime
    playTone(c, 440, 420, t, 0.45, 'triangle', 0.16);
    playTone(c, 659.25, 640, t + 0.02, 0.48, 'sine', 0.14);
    playTone(c, 987.77, 940, t + 0.04, 0.42, 'sine', 0.09);
    playTone(c, 196, 110, t, 0.35, 'sawtooth', 0.045);
  }

  function playMagic() {
    var c = ensureContext();
    if (!c) return;
    var t = c.currentTime;
    // Ascending starry arpeggio
    var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
    for (var i = 0; i < notes.length; i++) {
      playTone(c, notes[i], notes[i] * 1.015, t + i * 0.048, 0.28, 'sine', 0.11);
    }
    // Comical cartoon boing for witch cheating
    var boing = c.createOscillator();
    var lfo = c.createOscillator();
    var lfoGain = c.createGain();
    var gain = c.createGain();
    boing.type = 'triangle';
    boing.frequency.setValueAtTime(210, t + 0.12);
    boing.frequency.exponentialRampToValueAtTime(520, t + 0.28);
    boing.frequency.exponentialRampToValueAtTime(290, t + 0.46);
    lfo.frequency.setValueAtTime(26, t + 0.12);
    lfoGain.gain.setValueAtTime(35, t + 0.12);
    lfo.connect(lfoGain);
    lfoGain.connect(boing.frequency);
    gain.gain.setValueAtTime(0.001, t + 0.12);
    gain.gain.linearRampToValueAtTime(0.11, t + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
    boing.connect(gain);
    gain.connect(c.destination);
    boing.start(t + 0.12);
    lfo.start(t + 0.12);
    boing.stop(t + 0.5);
    lfo.stop(t + 0.5);
  }

  function playPoke() {
    var c = ensureContext();
    if (!c) return;
    var t = c.currentTime;
    playTone(c, 880, 1174.66, t, 0.11, 'sine', 0.12);
    playTone(c, 1318.5, 1760, t + 0.055, 0.18, 'sine', 0.09);
  }

  function playPuff() {
    var c = ensureContext();
    if (!c) return;
    var t = c.currentTime;
    var noise = c.createBufferSource();
    noise.buffer = makeNoiseBuffer(c, 0.18);
    var filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(260, t + 0.18);
    filter.Q.setValueAtTime(1.5, t);
    var nGain = c.createGain();
    nGain.gain.setValueAtTime(0.28, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(c.destination);
    noise.start(t);

    playTone(c, 420, 180, t, 0.14, 'sine', 0.14);
    playTone(c, 740, 980, t + 0.05, 0.14, 'sine', 0.08);
  }

  function playWin() {
    var c = ensureContext();
    if (!c) return;
    var t = c.currentTime;
    var chord = [
      { f: 523.25, d: 0.0, l: 0.22 },
      { f: 659.25, d: 0.09, l: 0.22 },
      { f: 783.99, d: 0.18, l: 0.25 },
      { f: 1046.5, d: 0.28, l: 0.55 },
      { f: 1318.5, d: 0.34, l: 0.52 },
      { f: 1567.98, d: 0.40, l: 0.60 }
    ];
    for (var i = 0; i < chord.length; i++) {
      var n = chord[i];
      playTone(c, n.f, n.f, t + n.d, n.l, i < 3 ? 'triangle' : 'sine', 0.13);
    }
  }

  function playLose() {
    var c = ensureContext();
    if (!c) return;
    var t = c.currentTime;
    // Comedic descending wah-wah
    playTone(c, 392.0, 369.99, t, 0.22, 'sawtooth', 0.065);
    playTone(c, 349.23, 329.63, t + 0.24, 0.22, 'sawtooth', 0.065);
    playTone(c, 311.13, 277.18, t + 0.48, 0.22, 'sawtooth', 0.065);
    playTone(c, 261.63, 220.0, t + 0.72, 0.52, 'sawtooth', 0.075);
  }

  NS.Audio = {
    unlock: unlock,
    setMuted: setMuted,
    isMuted: isMuted,
    toggleMute: toggleMute,
    playMove: playMove,
    playCapture: playCapture,
    playCheck: playCheck,
    playMagic: playMagic,
    playPoke: playPoke,
    playPuff: playPuff,
    playWin: playWin,
    playLose: playLose
  };
})(window);
