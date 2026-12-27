// Todo el sonido se sintetiza en tiempo real con WebAudio.
window.GAME = window.GAME || {};

GAME.Audio = class {
  constructor() {
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain();
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.muffle.frequency.value = 18000;
    const comp = ctx.createDynamicsCompressor();
    this.muffle.connect(comp).connect(this.master).connect(ctx.destination);
    this.dry = ctx.createGain();
    this.dry.connect(this.muffle);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(5.5);
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.55;
    this.reverb.connect(this.wet).connect(this.muffle);

    this.white = this.noiseBuffer(false);
    this.brown = this.noiseBuffer(true);
    this.timers = { drip: 1, groan: 12, knock: 25, whisper: 40, lap: 0.5 };
    this.buildBeds();
  }

  impulse(sec) {
    const ctx = this.ctx, len = Math.floor(ctx.sampleRate * sec);
    const b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += (Math.random() * 2 - 1 - lp) * (0.6 - 0.5 * t);
        d[i] = lp * Math.pow(1 - t, 2.6);
      }
    }
    return b;
  }

  noiseBuffer(brown) {
    const ctx = this.ctx, len = ctx.sampleRate * 4;
    const b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else d[i] = w;
    }
    return b;
  }

  gain(v, to = this.dry, send = 0) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    g.connect(to);
    if (send) {
      const s = this.ctx.createGain();
      s.gain.value = send;
      g.connect(s).connect(this.reverb);
    }
    return g;
  }

  filter(type, freq, q, out) {
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    f.connect(out);
    return f;
  }

  loop(buffer, out, rate = 1) {
    const s = this.ctx.createBufferSource();
    s.buffer = buffer; s.loop = true; s.playbackRate.value = rate;
    s.connect(out);
    s.start(0, Math.random() * 3);
    return s;
  }

  osc(type, freq, out) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    o.connect(out); o.start();
    return o;
  }

  lfo(freq, depth, param) {
    const g = this.ctx.createGain();
    g.gain.value = depth;
    g.connect(param);
    this.osc('sine', freq, g);
  }

  panner(x, y, z) {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = 3; p.rolloffFactor = 1.3; p.maxDistance = 90;
    p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z;
    return p;
  }

  buildBeds() {
    // zumbido grave de la sala de máquinas
    this.drone = this.gain(0.2, this.dry, 0.4);
    this.loop(this.brown, this.filter('lowpass', 170, 0.6, this.drone), 0.7);
    for (const f of [43, 43.6, 65.2]) this.osc('sine', f, this.gain(0.07, this.drone));
    // aire de la sala
    const air = this.gain(0.035, this.dry, 0.6);
    const airF = this.filter('bandpass', 420, 0.7, air);
    this.loop(this.brown, airF, 1.6);
    this.lfo(0.07, 180, airF.frequency);
    // chapoteo continuo
    this.waterBed = this.gain(0.05, this.dry, 0.5);
    const wf = this.filter('bandpass', 700, 1.2, this.waterBed);
    this.loop(this.brown, wf, 2.2);
    this.lfo(0.31, 260, wf.frequency);
    this.lfo(0.83, 0.02, this.waterBed.gain);
    // fluorescentes
    this.hum = this.gain(0.02, this.dry, 0.2);
    const hf = this.filter('lowpass', 900, 2, this.hum);
    this.osc('sawtooth', 100, this.gain(0.35, hf));
    this.osc('square', 200.6, this.gain(0.08, hf));
    // siseo de cinta
    this.hiss = this.gain(0.012);
    this.loop(this.white, this.filter('highpass', 3500, 0.5, this.hiss));
    // bajo el agua
    this.deep = this.gain(0);
    this.loop(this.brown, this.filter('lowpass', 260, 2, this.deep), 0.45);
    // presencia
    this.dread = this.gain(0, this.dry, 0.5);
    for (const f of [61, 87.3, 92.5]) this.osc('sawtooth', f, this.filter('lowpass', 380, 4, this.gain(0.12, this.dread)));
    this.static = this.gain(0);
    this.loop(this.white, this.filter('bandpass', 2400, 0.4, this.static), 0.9);
  }

  // fuentes fijas en el mapa (toboganes, desagües)
  addSource(src) {
    const [x, y, z] = src.pos;
    const p = this.panner(x, y, z);
    p.connect(this.dry);
    p.connect(this.reverb);
    if (src.type === 'pipes') {
      this.loop(this.brown, this.filter('lowpass', 500, 1, this.gain(0.9, p)), 1.1);
      this.loop(this.white, this.filter('bandpass', 180, 6, this.gain(0.35, p)), 0.5);
    } else {
      this.loop(this.white, this.filter('bandpass', 1500, 0.5, this.gain(0.16, p)));
      this.loop(this.brown, this.filter('lowpass', 800, 0.7, this.gain(0.4, p)), 1.8);
    }
  }

  burst({ freq = 800, q = 1, type = 'bandpass', dur = 0.2, vol = 0.2, attack = 0.005, send = 0.4, sweep = 0, at = null, buffer = null, delay = 0 }) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    let out = this.dry;
    if (at) { out = this.panner(at.x, at.y, at.z); out.connect(this.dry); }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out);
    const s = ctx.createGain(); s.gain.value = send; g.connect(s).connect(this.reverb);
    const f = this.filter(type, freq, q, g);
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const src = ctx.createBufferSource();
    src.buffer = buffer || this.white;
    src.connect(f);
    src.start(t, Math.random() * 2, dur + 0.05);
  }

  tone({ freq, to, dur = 0.3, vol = 0.1, type = 'sine', at = null, send = 1, delay = 0, attack = 0.01 }) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    let out = this.dry;
    if (at) { out = this.panner(at.x, at.y, at.z); out.connect(this.dry); }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(out);
    const s = ctx.createGain(); s.gain.value = send; g.connect(s).connect(this.reverb);
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    o.connect(g); o.start(t); o.stop(t + dur + 0.05);
  }

  step(kind) {
    const j = 0.85 + Math.random() * 0.3;
    if (kind === 'dry') {
      this.burst({ freq: 1800 * j, q: 0.8, dur: 0.09, vol: 0.13 });
      this.burst({ freq: 260 * j, type: 'lowpass', dur: 0.12, vol: 0.2 });
    } else {
      this.burst({ freq: 900 * j, q: 0.7, dur: 0.35, vol: 0.14, sweep: 350, attack: 0.03 });
      this.burst({ freq: 2600 * j, q: 1.5, dur: 0.22, vol: 0.05, delay: 0.06 });
    }
  }
  stroke(kind, under) {
    const j = 0.85 + Math.random() * 0.3;
    if (under) {
      this.burst({ freq: 320 * j, type: 'lowpass', dur: 0.8, vol: 0.3, attack: 0.25, sweep: 130, buffer: this.brown });
      return;
    }
    // la mano entra, tira del agua y deja caer gotas
    const fast = kind === 'crawl';
    this.burst({ freq: (fast ? 1500 : 800) * j, q: 0.6, dur: fast ? 0.35 : 0.6, vol: fast ? 0.2 : 0.13, attack: fast ? 0.03 : 0.16, sweep: 300 });
    this.burst({ freq: 240 * j, type: 'lowpass', dur: 0.45, vol: 0.2, attack: 0.1, buffer: this.brown });
    for (let i = 0; i < 3; i++) this.burst({ freq: 2200 + Math.random() * 2200, q: 6, dur: 0.05, vol: 0.07, delay: 0.25 + Math.random() * 0.35 });
  }
  // el ataque: un bramido y después los mordiscos
  // el autómata
  botWake(at) {
    this.click();
    for (let i = 0; i < 22; i++) this.burst({ freq: 900 + Math.random() * 900, q: 8, dur: 0.08, vol: 0.5, at, delay: 0.3 + i * 0.3, send: 1 });
    this.tone({ freq: 28, to: 90, dur: 5, vol: 0.45, type: 'sawtooth', at, attack: 1.5 });
    this.tone({ freq: 180, to: 520, dur: 3.5, vol: 0.08, type: 'square', at, delay: 1, attack: 1 });
    for (const d of [3, 4.8, 6.6]) this.burst({ freq: 2600, q: 0.5, dur: 1.3, vol: 0.55, at, delay: d, attack: 0.1, sweep: 900, send: 1.2 });
  }
  botStep(at, size) {
    this.burst({ freq: 70 + (1 - size) * 120, type: 'lowpass', dur: 0.5, vol: 1.1 * (0.4 + size * 0.6), at, buffer: this.brown, send: 1 });
    this.burst({ freq: 520, q: 7, dur: 0.35, vol: 0.4 * size + 0.1, at, delay: 0.05, send: 1.4 });
    this.tone({ freq: 140 + Math.random() * 60, to: 90, dur: 0.6, vol: 0.05, type: 'sawtooth', at, delay: 0.4, attack: 0.25 });
  }
  botGroan(at) {
    for (const f of [55, 82.5, 111]) this.tone({ freq: f, to: f * 0.7, dur: 3, vol: 0.18, type: 'sawtooth', at, attack: 0.8, send: 1.2 });
    this.burst({ freq: 340, q: 9, dur: 2, vol: 0.6, at, attack: 0.6, sweep: 180 });
  }
  // pasos descalzos del que te persigue
  footfall(at, running) {
    this.burst({ freq: 220, type: 'lowpass', dur: 0.14, vol: running ? 0.9 : 0.4, at, buffer: this.brown, send: 0.5 });
    this.burst({ freq: 1500, q: 0.9, dur: 0.07, vol: running ? 0.3 : 0.14, at, send: 0.6 });
  }
  // te agarra y caéis los dos
  grab() {
    this.burst({ freq: 700, q: 0.6, dur: 0.35, vol: 0.4, sweep: 250 });
    this.burst({ freq: 120, type: 'lowpass', dur: 0.5, vol: 0.9, delay: 0.7, buffer: this.brown });
    this.tone({ freq: 95, to: 70, dur: 0.7, vol: 0.18, type: 'sawtooth', send: 0.2 });
  }
  bite() {
    this.burst({ freq: 1500 + Math.random() * 900, q: 2, dur: 0.07, vol: 0.45, send: 0.1 });
    this.burst({ freq: 380, q: 0.8, dur: 0.24, vol: 0.45, delay: 0.04, sweep: 150, send: 0.1 });
    this.burst({ freq: 140, type: 'lowpass', dur: 0.2, vol: 0.6, buffer: this.brown, send: 0.1 });
    // jadeo entre bocados
    this.burst({ freq: 620, q: 3, dur: 0.3, vol: 0.14, attack: 0.12, delay: 0.42, send: 0.2 });
  }
  // golpe blando contra un cuerpo
  bodyKnock(at, strength, wet) {
    const v = Math.min(0.5, 0.2 + strength);
    this.burst({ freq: 150 + Math.random() * 60, type: 'lowpass', dur: 0.25, vol: v, at, buffer: this.brown, send: 0.4 });
    if (wet) this.burst({ freq: 700, q: 0.8, dur: 0.55, vol: v * 0.5, attack: 0.08, sweep: 260, at, send: 0.6 });
  }
  // agua que escurre del cuerpo al salir
  drips() {
    this.burst({ freq: 1600, q: 0.5, dur: 1.1, vol: 0.18, attack: 0.08, sweep: 500 });
    for (let i = 0; i < 16; i++) {
      const f = 900 + Math.random() * 1600;
      this.tone({ freq: f, to: f * 1.8, dur: 0.05, vol: 0.04, delay: 0.3 + i * 0.11 + Math.random() * 0.1, send: 0.8 });
    }
  }
  splash(power) {
    this.burst({ freq: 1200, q: 0.4, dur: 0.9, vol: Math.min(0.5, 0.12 + power * 0.08), sweep: 250, attack: 0.02, send: 0.8 });
    this.burst({ freq: 200, type: 'lowpass', dur: 0.4, vol: 0.3 });
  }
  gasp() { this.burst({ freq: 1100, q: 2.5, dur: 0.8, vol: 0.2, attack: 0.3, sweep: 1900, send: 0.15 }); }
  bubble() { this.tone({ freq: 250 + Math.random() * 300, to: 900, dur: 0.09, vol: 0.05, send: 0.1 }); }
  click() { this.burst({ freq: 3000, q: 4, dur: 0.05, vol: 0.2, send: 0.1 }); }
  pickup() {
    this.click();
    [523, 415, 311].forEach((f, i) => this.tone({ freq: f, dur: 0.9, vol: 0.09, type: 'triangle', delay: i * 0.18 }));
  }
  stinger() {
    for (const f of [110, 116.5, 233, 370]) this.tone({ freq: f, to: f * 0.5, dur: 2.4, vol: 0.1, type: 'sawtooth' });
    this.burst({ freq: 3000, q: 0.3, dur: 0.6, vol: 0.3 });
  }

  // voces infantiles lejanas
  childHum(at) {
    const notes = [587, 523, 466, 523, 587, 392];
    notes.forEach((f, i) => {
      this.tone({ freq: f * (1 + (Math.random() - 0.5) * 0.012), to: f * 0.985, dur: 0.85, vol: 0.07, at, delay: i * 0.62, attack: 0.18, send: 1.6 });
      this.tone({ freq: f * 2.01, dur: 0.7, vol: 0.012, at, delay: i * 0.62, attack: 0.2 });
    });
  }
  childGiggle(at) {
    for (let i = 0; i < 6; i++) {
      const f = 720 + Math.random() * 260 - i * 30;
      this.tone({ freq: f, to: f * 1.35, dur: 0.11, vol: 0.08, at, delay: i * 0.13, type: 'triangle', send: 1.8 });
    }
  }
  childCry(at) {
    for (let i = 0; i < 4; i++) this.tone({ freq: 640 - i * 50, to: 420 - i * 30, dur: 0.6, vol: 0.14, at, delay: i * 0.5, type: 'triangle', attack: 0.1, send: 1.4 });
    this.stinger();
  }

  update(dt, cam, state) {
    const ctx = this.ctx, t = ctx.currentTime, L = ctx.listener;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    if (L.positionX) {
      const set = (p, v) => p.setTargetAtTime(v, t, 0.02);
      set(L.positionX, cam.position.x); set(L.positionY, cam.position.y); set(L.positionZ, cam.position.z);
      set(L.forwardX, f.x); set(L.forwardY, f.y); set(L.forwardZ, f.z);
      set(L.upX, u.x); set(L.upY, u.y); set(L.upZ, u.z);
    } else {
      L.setPosition(cam.position.x, cam.position.y, cam.position.z);
      L.setOrientation(f.x, f.y, f.z, u.x, u.y, u.z);
    }
    const to = (g, v, k = 0.3) => g.gain.setTargetAtTime(v, t, k);
    this.muffle.frequency.setTargetAtTime(state.under ? 480 : 18000, t, 0.08);
    to(this.deep, state.under ? 0.55 : 0, 0.1);
    to(this.hum, state.under ? 0 : 0.035 * state.zone.hum, 0.8);
    to(this.dread, state.presence * 0.5, 0.6);
    to(this.static, state.glitch * state.glitch * 0.16, 0.05);

    const around = (r, y = 1) => {
      const a = Math.random() * Math.PI * 2;
      return { x: cam.position.x + Math.cos(a) * r, y, z: cam.position.z + Math.sin(a) * r };
    };
    const tm = this.timers;
    for (const k in tm) tm[k] -= dt;
    if (tm.drip <= 0) {
      tm.drip = 0.4 + Math.random() * 2.6;
      const f0 = 700 + Math.random() * 1500;
      this.tone({ freq: f0, to: f0 * 2.1, dur: 0.07, vol: 0.14, at: around(3 + Math.random() * 12, 0.1), send: 2 });
    }
    if (tm.lap <= 0) {
      tm.lap = 0.8 + Math.random() * 2;
      this.burst({ freq: 420 + Math.random() * 500, q: 1.5, dur: 0.6, vol: 0.09, attack: 0.2, at: around(4), send: 0.8 });
    }
    if (tm.groan <= 0) {
      tm.groan = 14 + Math.random() * 22;
      const f0 = 55 + Math.random() * 60, at = around(18, 4);
      this.tone({ freq: f0, to: f0 * 0.7, dur: 4, vol: 0.22, type: 'sawtooth', at, attack: 1.2 });
      this.tone({ freq: f0 * 2.76, to: f0 * 2.4, dur: 3, vol: 0.06, at, attack: 0.8 });
    }
    if (tm.knock <= 0) {
      tm.knock = 25 + Math.random() * 40;
      const at = around(14, 2);
      for (let i = 0; i < 3; i++) this.burst({ freq: 190, q: 9, dur: 0.3, vol: 0.9, at, delay: i * 0.55, send: 1.5 });
    }
    if (tm.whisper <= 0) {
      tm.whisper = 30 + Math.random() * 40;
      const at = around(2.5, cam.position.y);
      for (let i = 0; i < 7; i++)
        this.burst({ freq: 700 + Math.random() * 1600, q: 9, dur: 0.28, vol: 0.25 + state.presence * 0.4, attack: 0.09, at, delay: i * 0.21 + Math.random() * 0.08 });
    }
  }
};
