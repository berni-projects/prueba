// Agua viva: simulación de ondas en la GPU y partículas (gotas, burbujas, sedimento).
window.GAME = window.GAME || {};

GAME.Water = (() => {
  const SIZE = 256, SPAN = 24, TEXEL = SPAN / SIZE, STEP = 1 / 60;
  const MAX_DROPS = 16, MAX_BODIES = 3;

  const VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  // r = altura (m), g = velocidad, b = espuma
  const STEP_FRAG = `
    uniform sampler2D tPrev; uniform vec2 uShift, uCenter; uniform float uSpan, uPx;
    uniform vec4 uDrop[${MAX_DROPS}]; uniform float uDropFoam[${MAX_DROPS}];
    uniform vec4 uBody[${MAX_BODIES}]; uniform vec2 uBodyShape[${MAX_BODIES}];
    varying vec2 vUv;
    vec3 read(vec2 uv){
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec3(0.0);
      return texture2D(tPrev, uv).rgb;
    }
    float bump(float d, float r){ return d < r ? 0.5 + 0.5 * cos(3.14159265 * d / r) : 0.0; }
    void main(){
      vec2 uv = vUv + uShift;
      vec3 c = read(uv);
      vec3 l = read(uv - vec2(uPx, 0.0)), r = read(uv + vec2(uPx, 0.0));
      vec3 d = read(uv - vec2(0.0, uPx)), u = read(uv + vec2(0.0, uPx));
      float avg = (l.x + r.x + d.x + u.x) * 0.25;
      float vel = (c.y + (avg - c.x) * 1.25) * 0.986;
      float h = (c.x + vel) * 0.996;
      float foam = max(0.0, (c.z + (l.z + r.z + d.z + u.z - 4.0 * c.z) * 0.12) * 0.988 - 0.0012);
      vec2 w = uCenter + (vUv - 0.5) * uSpan;
      for (int i = 0; i < ${MAX_DROPS}; i++) {
        vec4 q = uDrop[i];
        if (q.z <= 0.0) continue;
        float k = bump(length(w - q.xy), q.z);
        h -= k * q.w;
        foam = min(1.0, foam + k * uDropFoam[i]);
      }
      // cuerpos en movimiento: desplazan agua y dejan estela
      for (int i = 0; i < ${MAX_BODIES}; i++) {
        vec4 b = uBody[i]; vec2 s = uBodyShape[i];
        if (s.x <= 0.0) continue;
        h += (bump(length(w - b.zw), s.x) - bump(length(w - b.xy), s.x)) * s.y;
      }
      float edge = smoothstep(0.0, 0.06, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
      gl_FragColor = vec4(clamp(h, -0.25, 0.25) * edge, vel * edge, foam * edge, 1.0);
    }`;

  class Sim {
    constructor(gl) {
      this.gl = gl;
      const opts = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
      this.a = new THREE.WebGLRenderTarget(SIZE, SIZE, opts);
      this.b = new THREE.WebGLRenderTarget(SIZE, SIZE, opts);
      this.center = new THREE.Vector2(0, 0);
      this.span = SPAN; this.px = 1 / SIZE;
      this.acc = 0; this.queue = [];
      this.bodies = Array.from({ length: MAX_BODIES }, () => ({ x: 0, z: 0, px: 0, pz: 0, r: 0, amp: 0, fresh: true }));
      this.mat = new THREE.ShaderMaterial({
        uniforms: {
          tPrev: { value: null }, uShift: { value: new THREE.Vector2() }, uCenter: { value: this.center },
          uSpan: { value: SPAN }, uPx: { value: 1 / SIZE },
          uDrop: { value: Array.from({ length: MAX_DROPS }, () => new THREE.Vector4()) },
          uDropFoam: { value: new Array(MAX_DROPS).fill(0) },
          uBody: { value: Array.from({ length: MAX_BODIES }, () => new THREE.Vector4()) },
          uBodyShape: { value: Array.from({ length: MAX_BODIES }, () => new THREE.Vector2()) }
        },
        vertexShader: VERT, fragmentShader: STEP_FRAG, depthTest: false, depthWrite: false
      });
      this.scene = new THREE.Scene();
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
      quad.frustumCulled = false;
      this.scene.add(quad);
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }

    // amp > 0 hunde la superficie (m)
    drop(x, z, radius, amp, foam = 0) {
      if (this.queue.length < 48) this.queue.push({ x, z, radius, amp, foam });
    }

    body(i, x, z, radius, amp, active) {
      const b = this.bodies[i];
      if (!active) { b.r = 0; b.fresh = true; return; }
      if (b.fresh || Math.hypot(x - b.x, z - b.z) > 1) { b.px = x; b.pz = z; b.x = x; b.z = z; b.fresh = false; }
      b.x = x; b.z = z; b.r = radius; b.amp = amp;
    }

    get texture() { return this.a.texture; }

    update(dt, camPos) {
      this.acc = Math.min(this.acc + dt, STEP * 4);
      const u = this.mat.uniforms;
      while (this.acc >= STEP) {
        this.acc -= STEP;
        // la ventana sigue a la cámara, desplazada en texeles enteros
        const cx = Math.round(camPos.x / TEXEL) * TEXEL, cz = Math.round(camPos.z / TEXEL) * TEXEL;
        u.uShift.value.set((cx - this.center.x) / SPAN, (cz - this.center.y) / SPAN);
        this.center.set(cx, cz);
        for (let i = 0; i < MAX_DROPS; i++) {
          const d = this.queue.shift();
          if (d) { u.uDrop.value[i].set(d.x, d.z, d.radius, d.amp); u.uDropFoam.value[i] = d.foam; }
          else u.uDrop.value[i].set(0, 0, 0, 0);
        }
        this.bodies.forEach((b, i) => {
          const moved = Math.hypot(b.x - b.px, b.z - b.pz) > 0.001;
          u.uBody.value[i].set(b.x, b.z, b.px, b.pz);
          u.uBodyShape.value[i].set(moved ? b.r : 0, b.amp);
          b.px = b.x; b.pz = b.z;
        });
        u.tPrev.value = this.a.texture;
        this.gl.setRenderTarget(this.b);
        this.gl.render(this.scene, this.cam);
        [this.a, this.b] = [this.b, this.a];
      }
    }
  }

  // ---------- partículas ----------
  const P_VERT = `
    attribute float aSize, aAlpha; uniform float uScale; varying float vA;
    void main(){
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vA = aAlpha * smoothstep(0.12, 0.45, -mv.z);
      gl_PointSize = min(64.0, aSize * uScale / max(0.1, -mv.z));
      gl_Position = projectionMatrix * mv;
    }`;
  const P_FRAG = `
    uniform vec3 uColor; uniform float uRing; varying float vA;
    void main(){
      vec2 p = gl_PointCoord * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0 || vA <= 0.0) discard;
      float body = 1.0 - smoothstep(0.55, 1.0, r);
      float ring = smoothstep(0.5, 0.85, r) * (1.0 - smoothstep(0.85, 1.0, r)) + 0.08;
      float glint = 1.0 - smoothstep(0.08, 0.28, length(p - vec2(-0.32, -0.34)));
      float a = mix(body, ring + glint, uRing);
      gl_FragColor = vec4(uColor * (1.0 + glint * 1.5), a * vA);
    }`;

  class Cloud {
    constructor(scene, count, color, ring) {
      this.count = count; this.next = 0;
      this.pos = new Float32Array(count * 3);
      this.vel = new Float32Array(count * 3);
      this.size = new Float32Array(count);
      this.alpha = new Float32Array(count);
      this.life = new Float32Array(count);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
      this.mat = new THREE.ShaderMaterial({
        uniforms: { uScale: { value: 500 }, uColor: { value: new THREE.Color(color) }, uRing: { value: ring } },
        vertexShader: P_VERT, fragmentShader: P_FRAG, transparent: true, depthWrite: false
      });
      this.points = new THREE.Points(g, this.mat);
      this.points.frustumCulled = false;
      scene.add(this.points);
    }

    spawn(x, y, z, vx, vy, vz, size, life) {
      const i = this.next++ % this.count;
      this.pos.set([x, y, z], i * 3);
      this.vel.set([vx, vy, vz], i * 3);
      this.size[i] = size; this.life[i] = life; this.alpha[i] = 1;
    }

    flush() {
      const a = this.points.geometry.attributes;
      a.position.needsUpdate = a.aSize.needsUpdate = a.aAlpha.needsUpdate = true;
    }
  }

  const rand = (a) => (Math.random() - 0.5) * a;

  class Particles {
    constructor(sim) {
      this.sim = sim;
      this.scene = new THREE.Scene();
      this.drops = new Cloud(this.scene, 500, 0xbfd8d6, 0);
      this.bubbles = new Cloud(this.scene, 400, 0x9ccfd0, 1);
      this.motes = new Cloud(this.scene, 600, 0x8fb0a0, 0);
      const m = this.motes;
      for (let i = 0; i < m.count; i++) m.spawn(rand(10), -Math.random() * 6, rand(10), rand(0.04), rand(0.03), rand(0.04), 0.006 + Math.random() * 0.012, 1);
      this.clock = 0;
    }

    splash(x, z, power, n = 40, spread = 0.25) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * spread, s = (0.3 + Math.random()) * power;
        this.drops.spawn(x + Math.cos(a) * r, 0.02, z + Math.sin(a) * r, Math.cos(a) * s * 0.35, s * (0.5 + Math.random() * 0.7), Math.sin(a) * s * 0.35, 0.008 + Math.random() * 0.02, 2);
      }
    }

    burst(x, y, z, n, spread, size = 0.02) {
      if (y > -0.03) return;
      for (let i = 0; i < n; i++)
        this.bubbles.spawn(x + rand(spread), y + rand(spread), z + rand(spread), rand(0.3), 0.2 + Math.random() * 0.5, rand(0.3), size * (0.35 + Math.random()), 8);
    }

    update(dt, camPos, scale, under) {
      this.clock += dt;
      const d = this.drops;
      for (let i = 0; i < d.count; i++) {
        if (d.life[i] <= 0) continue;
        const k = i * 3;
        d.life[i] -= dt;
        d.vel[k + 1] -= 9.8 * dt;
        d.pos[k] += d.vel[k] * dt; d.pos[k + 1] += d.vel[k + 1] * dt; d.pos[k + 2] += d.vel[k + 2] * dt;
        if (d.pos[k + 1] < 0 && d.vel[k + 1] < 0) {
          // cada gota que cae deja su propio anillo
          if (Math.random() < 0.35) this.sim.drop(d.pos[k], d.pos[k + 2], 0.12, 0.006);
          d.life[i] = 0;
        }
        d.alpha[i] = d.life[i] > 0 ? 0.75 : 0;
      }
      const b = this.bubbles;
      for (let i = 0; i < b.count; i++) {
        if (b.life[i] <= 0) continue;
        const k = i * 3;
        b.life[i] -= dt;
        const rise = 0.35 + b.size[i] * 14;
        b.vel[k] *= 1 - dt * 2.5; b.vel[k + 2] *= 1 - dt * 2.5;
        b.vel[k + 1] += (rise - b.vel[k + 1]) * Math.min(1, dt * 3);
        b.pos[k] += (b.vel[k] + Math.sin(this.clock * 9 + i) * 0.07) * dt;
        b.pos[k + 1] += b.vel[k + 1] * dt;
        b.pos[k + 2] += (b.vel[k + 2] + Math.cos(this.clock * 8 + i * 1.7) * 0.07) * dt;
        if (b.pos[k + 1] > -0.015) {
          if (Math.random() < 0.15) this.sim.drop(b.pos[k], b.pos[k + 2], 0.12, 0.004);
          b.life[i] = 0;
        }
        b.alpha[i] = b.life[i] > 0 ? 0.8 : 0;
      }
      d.points.visible = !under;
      const m = this.motes;
      m.points.visible = under;
      if (under) {
        const wrap = (v, c, s) => c + ((((v - c + s / 2) % s) + s) % s) - s / 2;
        for (let i = 0; i < m.count; i++) {
          const k = i * 3;
          m.pos[k] = wrap(m.pos[k] + m.vel[k] * dt, camPos.x, 10);
          m.pos[k + 1] = wrap(m.pos[k + 1] + m.vel[k + 1] * dt, camPos.y, 6);
          m.pos[k + 2] = wrap(m.pos[k + 2] + m.vel[k + 2] * dt, camPos.z, 10);
          m.alpha[i] = m.pos[k + 1] < -0.05 ? 0.35 : 0;
        }
      }
      for (const c of [d, b, m]) { c.mat.uniforms.uScale.value = scale; c.flush(); }
    }
  }

  return { Sim, Particles };
})();
