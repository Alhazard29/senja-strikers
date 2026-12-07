/* Senja Strikers — audio.js
 * Every sound is synthesized with WebAudio. No audio files, no network.
 * The context is created lazily on the first user gesture (browser policy).
 */
(function () {
  'use strict';

  var ctx = null;
  var muted = false;
  var master = null;

  function ensureCtx() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return ctx;
  }

  function resume() {
    var c = ensureCtx();
    if (c && c.state === 'suspended') c.resume();
  }

  function tone(freqStart, freqEnd, dur, type, vol, when) {
    var c = ensureCtx();
    if (!c || muted) return;
    var t0 = c.currentTime + (when || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(vol || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(dur, vol, filterFreq, when) {
    var c = ensureCtx();
    if (!c || muted) return;
    var t0 = c.currentTime + (when || 0);
    var len = Math.floor(c.sampleRate * dur);
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = c.createBufferSource();
    src.buffer = buf;
    var filt = c.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = filterFreq || 1200;
    filt.Q.value = 0.7;
    var g = c.createGain();
    g.gain.setValueAtTime(vol || 0.4, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(master);
    src.start(t0);
  }

  var AudioSys = {
    /* Call from any keydown / pointerdown handler. */
    unlock: function () { resume(); },

    isMuted: function () { return muted; },

    toggleMute: function () {
      muted = !muted;
      if (!muted) resume();
      return muted;
    },

    /* Short kick thump: low sine drop + a click of noise. */
    kick: function (power) {
      var p = 0.4 + 0.6 * (power || 0.5);
      tone(160, 45, 0.14, 'sine', 0.55 * p);
      noiseBurst(0.05, 0.2 * p, 900);
    },

    /* Soft pass tap. */
    pass: function () {
      tone(220, 140, 0.08, 'triangle', 0.25);
    },

    /* Ball bouncing off a post: metallic ping. */
    post: function () {
      tone(1180, 900, 0.18, 'square', 0.12);
      tone(1760, 1500, 0.12, 'sine', 0.10);
    },

    /* Bounce on the turf. */
    bounce: function () {
      tone(120, 70, 0.06, 'sine', 0.12);
    },

    /* UI click. */
    click: function () {
      tone(660, 520, 0.05, 'square', 0.12);
    },

    /* Referee whistle: two-tone, with a little warble. */
    whistle: function (blasts) {
      var c = ensureCtx();
      if (!c || muted) return;
      var n = blasts || 1;
      for (var i = 0; i < n; i++) {
        var t0 = c.currentTime + i * 0.35;
        var osc = c.createOscillator();
        var g = c.createGain();
        var lfo = c.createOscillator();
        var lfoGain = c.createGain();
        osc.type = 'square';
        osc.frequency.value = 2350;
        lfo.type = 'sine';
        lfo.frequency.value = 28;
        lfoGain.gain.value = 120;
        lfo.connect(lfoGain);
        lfoGain.connect(osc.frequency);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.03);
        g.gain.setValueAtTime(0.16, t0 + 0.22);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
        osc.connect(g);
        g.connect(master);
        osc.start(t0);
        osc.stop(t0 + 0.32);
        lfo.start(t0);
        lfo.stop(t0 + 0.32);
      }
    },

    /* Crowd roar on a goal: rising filtered noise + a happy little horn. */
    cheer: function () {
      noiseBurst(1.6, 0.5, 900);
      noiseBurst(1.2, 0.35, 1600, 0.12);
      tone(392, 392, 0.35, 'sawtooth', 0.10, 0.05);
      tone(523, 523, 0.5, 'sawtooth', 0.10, 0.15);
    },

    /* Short disappointed groan when the other side scores. */
    groan: function () {
      noiseBurst(0.9, 0.22, 500);
      tone(220, 160, 0.5, 'sawtooth', 0.06);
    },

    /* Countdown beep, higher on GO. */
    beep: function (go) {
      tone(go ? 880 : 440, go ? 880 : 440, go ? 0.3 : 0.12, 'sine', 0.25);
    }
  };

  window.AudioSys = AudioSys;
})();
