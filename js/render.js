// Renderizado: agua con reflexión y refracción reales, bloom y filtro de cinta.
window.GAME = window.GAME || {};

GAME.Renderer = (() => {
  const QUALITY = {
    low: { scale: 0.65, refl: 0.3, shadow: 512, lights: 6, msaa: 0, bloom: false },
    med: { scale: 0.85, refl: 0.45, shadow: 1024, lights: 9, msaa: 2, bloom: true },
    high: { scale: 1.0, refl: 0.6, shadow: 2048, lights: 12, msaa: 4, bloom: true }
  };

  const FS_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

  // oleaje: suma de ondas cortas; devuelve altura y pendiente
  const WAVES_GLSL = `
    vec3 waves(vec2 p, float t){
      vec3 r = vec3(0.0);
      vec2 d; float k, a, ph;
      #define W(dx, dz, len, amp) d = normalize(vec2(dx, dz)); k = 6.28318 / len; a = amp; ph = dot(d, p) * k + t * sqrt(9.8 * k) * 0.55; r.x += sin(ph) * a; r.yz += d * cos(ph) * a * k;
      W(1.0, 0.35, 3.1, 0.0085)
      W(-0.55, 1.0, 2.2, 0.0060)
      W(0.2, -1.0, 1.35, 0.0034)
      W(-1.0, -0.6, 0.93, 0.0021)
      W(0.8, 0.9, 0.61, 0.0012)
      W(-0.3, -0.85, 0.43, 0.0008)
      return r;
    }`;

  const WATER_VERT = `
    uniform float uTime, uWave; uniform mat4 uReflMatrix;
    varying vec3 vW; varying vec4 vRefl; varying vec4 vClip;
    ${WAVES_GLSL}
    void main(){
      vec4 w = modelMatrix * vec4(position, 1.0);
      w.y += waves(w.xz, uTime).x * uWave;
      vW = w.xyz;
      vRefl = uReflMatrix * w;
      vClip = projectionMatrix * viewMatrix * w;
      gl_Position = vClip;
    }`;

  const WATER_FRAG = `
    uniform sampler2D tColor, tDepth, tRefl, tNormal, tSim;
    uniform float uTime, uWave, uUnder, uNear, uFar, uSimSpan, uSimPx;
    uniform vec2 uSimCenter;
    uniform vec3 uDeep, uAbsorb, uAmb;
    uniform vec3 uLPos[6]; uniform vec3 uLCol[6];
    varying vec3 vW; varying vec4 vRefl; varying vec4 vClip;
    ${WAVES_GLSL}
    float linZ(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }
    void main(){
      vec2 p = vW.xz;
      float dist = length(cameraPosition - vW);
      float detail = 1.0 / (1.0 + dist * 0.07);
      vec3 a = texture2D(tNormal, p * 0.23 + uTime * vec2(0.024, 0.015)).xyz * 2.0 - 1.0;
      vec3 b = texture2D(tNormal, p * 0.57 + uTime * vec2(-0.021, 0.034)).xyz * 2.0 - 1.0;
      vec2 grad = waves(p, uTime).yz * (0.65 + 1.1 * uWave)
                - (a.xy + b.xy * 0.55) * 0.062 * (0.5 + 0.5 * uWave) * (0.3 + 0.7 * detail);

      // ondas simuladas alrededor del jugador
      float foam = 0.0, focus = 0.0;
      vec2 suvSim = (p - uSimCenter) / uSimSpan + 0.5;
      if (all(greaterThan(suvSim, vec2(0.0))) && all(lessThan(suvSim, vec2(1.0)))) {
        vec3 c = texture2D(tSim, suvSim).xyz;
        float l = texture2D(tSim, suvSim - vec2(uSimPx, 0.0)).x, r = texture2D(tSim, suvSim + vec2(uSimPx, 0.0)).x;
        float d = texture2D(tSim, suvSim - vec2(0.0, uSimPx)).x, u = texture2D(tSim, suvSim + vec2(0.0, uSimPx)).x;
        float cell = uSimSpan * uSimPx;
        vec2 slope = vec2(r - l, u - d) / (2.0 * cell) * 1.4;
        grad += slope / (1.0 + length(slope) * 1.6);
        focus = clamp((l + r + d + u - 4.0 * c.x) / cell, -0.6, 0.6);
        foam = c.z;
      }
      vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
      vec3 V = (cameraPosition - vW) / dist;
      vec2 suv = vClip.xy / vClip.w * 0.5 + 0.5;
      float surfZ = vClip.w;
      vec3 nView = mat3(viewMatrix) * (N - vec3(0.0, 1.0, 0.0));

      vec3 col;
      if (uUnder < 0.5) {
        float flatBehind = linZ(texture2D(tDepth, suv).x);
        float thick0 = max(flatBehind - surfZ, 0.0);
        vec2 off = -nView.xy * min(thick0, 1.6) * 0.16 / max(1.0, surfZ * 0.4);
        float behind = linZ(texture2D(tDepth, suv + off).x);
        if (behind < surfZ) { off = vec2(0.0); behind = flatBehind; }
        // dispersión: cada color se desvía un poco distinto
        vec3 refr = vec3(texture2D(tColor, suv + off * 0.92).r, texture2D(tColor, suv + off).g, texture2D(tColor, suv + off * 1.09).b);
        float thick = max(behind - surfZ, 0.0);
        float path = thick * dist / surfZ;
        refr *= 1.0 + focus * 1.3 * smoothstep(0.05, 0.4, thick);
        vec3 T = exp(-uAbsorb * path * 0.7);
        vec3 scatter = uDeep * (uAmb * 1.6 + 0.12);
        refr = refr * T + scatter * (1.0 - T);

        vec3 ruv = vRefl.xyz / vRefl.w;
        vec2 roff = vec2(nView.x, -abs(nView.y)) * 0.11;
        vec3 refl = texture2D(tRefl, ruv.xy + roff).rgb * 0.5
                  + texture2D(tRefl, ruv.xy + roff * 1.35).rgb * 0.25
                  + texture2D(tRefl, ruv.xy + roff * 0.65).rgb * 0.25;
        float F = 0.022 + 0.978 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        col = mix(refr, refl, clamp(F * 1.15, 0.0, 0.95));

        for (int i = 0; i < 6; i++) {
          vec3 L = uLPos[i] - vW; float d = length(L); L /= d;
          vec3 H = normalize(L + V);
          float nh = max(dot(N, H), 0.0);
          col += uLCol[i] * (pow(nh, 1400.0) * 46.0 + pow(nh, 140.0) * 1.1) / (8.0 + d * d);
        }
        float bubbles = texture2D(tNormal, p * 4.7 + uTime * 0.05).x * texture2D(tNormal, p * 7.9 - uTime * 0.07).y;
        col = mix(col, vec3(0.62, 0.72, 0.7) * (uAmb * 1.4 + 0.18), clamp(foam * smoothstep(0.24, 0.38, bubbles), 0.0, 0.4));
        col = mix(texture2D(tColor, suv).rgb, col, smoothstep(0.0, 0.09, thick));
      } else {
        vec3 n = -N;
        float c = max(dot(n, V), 0.0);
        // ventana de Snell: fuera de ella la superficie es un espejo
        float k = 1.0 - 1.769 * (1.0 - c * c);
        float window = smoothstep(0.0, 0.22, k);
        vec3 ruv = vRefl.xyz / vRefl.w;
        vec3 mirror = texture2D(tRefl, ruv.xy + nView.xy * 0.09).rgb * exp(-uAbsorb * 1.1) + uDeep * (uAmb * 0.8 + 0.04);
        vec2 off = nView.xy * 0.22;
        vec3 above = vec3(texture2D(tColor, suv + off * 0.94).r, texture2D(tColor, suv + off).g, texture2D(tColor, suv + off * 1.07).b);
        float F = 0.022 + 0.978 * pow(1.0 - sqrt(max(k, 0.0)), 5.0);
        col = mix(mirror, mix(above * 1.08, mirror, F), window);
        col += uDeep * (uAmb + 0.2) * exp(-k * k * 90.0) * 0.55;
        for (int i = 0; i < 6; i++) {
          vec3 L = normalize(uLPos[i] - vW);
          col += uLCol[i] * pow(max(dot(refract(-V, n, 1.333), L), 0.0), 500.0) * 0.5 * window;
        }
        col += uDeep * (uAmb + 0.15) * foam * 0.35;
      }
      gl_FragColor = vec4(col, 1.0);
    }`;
  const BLIT_FRAG = `
    uniform sampler2D tColor, tDepth; varying vec2 vUv;
    void main(){ gl_FragColor = texture2D(tColor, vUv); gl_FragDepth = texture2D(tDepth, vUv).x; }`;

  const FINAL_FRAG = `
    uniform sampler2D tColor, tDepth;
    uniform float uTime, uUnder, uGlitch, uNear, uFar, uExposure, uAir, uWet;
    uniform mat4 uInvProj, uCamWorld;
    uniform vec3 uDeep, uAbsorb, uAmb; uniform vec2 uRes;
    varying vec2 vUv;
    float hash(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p + 19.19); return fract(p.x * p.y); }
    float linZ(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }
    vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    // rayo de la vista en coordenadas del mundo; z = distancia por unidad de profundidad
    void ray(vec2 uv, out vec3 dir, out float stretch){
      vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0);
      vec3 view = v.xyz / v.w;
      stretch = length(view) / max(0.001, -view.z);
      dir = normalize(mat3(uCamWorld) * view);
    }
    vec3 sampleScene(vec2 uv){
      vec3 c = texture2D(tColor, uv).rgb;
      if (uUnder > 0.5) {
        vec3 dir; float stretch; ray(uv, dir, stretch);
        float d = linZ(texture2D(tDepth, uv).x) * stretch;
        // por encima de la superficie ya no hay agua que absorba
        if (dir.y > 0.0) d = min(d, max(0.0, -uCamWorld[3].y) / dir.y);
        vec3 T = exp(-uAbsorb * d * 0.3);
        c = c * T + uDeep * (uAmb * 1.5 + 0.1) * (1.0 - T);
      }
      return c;
    }
    // haces de luz que bajan desde la superficie ondulada
    float shafts(vec2 uv){
      vec3 dir; float stretch; ray(uv, dir, stretch);
      vec3 cam = uCamWorld[3].xyz;
      float len = min(linZ(texture2D(tDepth, uv).x) * stretch, 12.0);
      if (dir.y > 0.0) len = min(len, max(0.0, -cam.y) / dir.y);
      float step_ = len / 14.0, sum = 0.0;
      float t = step_ * hash(uv * 917.0 + fract(uTime));
      for (int i = 0; i < 14; i++) {
        vec3 q = cam + dir * t;
        if (q.y < 0.0) {
          vec2 s = q.xz + vec2(0.34, 0.2) * -q.y;
          float n = sin(s.x * 2.3 + uTime * 0.7 + sin(s.y * 1.7 - uTime * 0.5))
                  + sin(s.y * 2.9 - uTime * 0.9 + sin(s.x * 1.3 + uTime * 0.4))
                  + sin((s.x - s.y) * 1.6 + uTime * 0.3);
          sum += pow(clamp(n / 3.0 * 0.5 + 0.5, 0.0, 1.0), 5.0) * exp(q.y * 0.28) * exp(-t * 0.12) * step_;
        }
        t += step_;
      }
      return sum;
    }
    // gotas que resbalan por la lente al salir del agua
    vec2 lensDrops(vec2 uv, out float shine){
      vec2 off = vec2(0.0); shine = 0.0;
      for (int i = 0; i < 2; i++) {
        float scale = i == 0 ? 7.0 : 15.0;
        vec2 g = uv * vec2(scale * uRes.x / uRes.y, scale);
        g.y += uTime * (i == 0 ? 0.55 : 0.2) * (0.4 + hash(vec2(floor(g.x), 3.0)));
        vec2 id = floor(g), f = fract(g) - 0.5;
        float h = hash(id + float(i) * 17.0);
        if (h > 0.62) {
          f -= vec2(hash(id + 1.3), hash(id + 7.7)) * 0.4 - 0.2;
          float r = 0.1 + 0.22 * hash(id + 4.2);
          float d = length(f * vec2(1.25, 1.0));
          float m = (1.0 - smoothstep(r * 0.65, r, d)) * smoothstep(1.0 - uWet - 0.25, 1.0 - uWet + 0.15, h * 0.9);
          off -= f * m * 0.09;
          shine += m * smoothstep(r * 0.45, r * 0.85, d) * 0.5;
        }
      }
      return off;
    }
    void main(){      vec2 uv = vUv;
      // lente de videocámara
      vec2 cc = uv - 0.5;
      uv = 0.5 + cc * (1.0 + dot(cc, cc) * 0.07) * 0.966;
      if (uUnder > 0.5) uv += vec2(sin(uv.y * 18.0 + uTime * 2.1), cos(uv.x * 15.0 + uTime * 1.7)) * 0.0035;
      float shine = 0.0;
      if (uWet > 0.001) uv += lensDrops(vUv, shine) * min(1.0, uWet * 1.6);
      // errores de seguimiento de la cinta
      float line = floor(uv.y * 240.0);
      float jitter = (hash(vec2(line, floor(uTime * 24.0))) - 0.5) * (0.0007 + uGlitch * 0.012);
      float band = smoothstep(0.93, 1.0, sin(uv.y * 3.0 - uTime * 0.7 + sin(uTime * 0.21) * 4.0));
      jitter += band * (hash(vec2(line, uTime)) - 0.5) * (0.003 + uGlitch * 0.04);
      if (uGlitch > 0.35) jitter += step(0.86, hash(vec2(floor(uv.y * 14.0), floor(uTime * 11.0)))) * (uGlitch - 0.35) * 0.09;
      uv.x += jitter;
      float ab = 0.0011 + dot(cc, cc) * 0.004 + uGlitch * 0.012;
      vec3 col = vec3(sampleScene(uv + vec2(ab, 0.0)).r, sampleScene(uv).g, sampleScene(uv - vec2(ab, 0.0)).b);
      // sangrado horizontal del color
      vec3 bleed = (sampleScene(uv - vec2(3.0 / uRes.x, 0.0)) + sampleScene(uv - vec2(7.0 / uRes.x, 0.0))) * 0.5;
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(col, bleed - dot(bleed, vec3(0.299, 0.587, 0.114)) + lum, 0.35);
      if (uUnder > 0.5) col += (uDeep * 1.6 + vec3(0.05, 0.09, 0.09)) * (uAmb + 0.22) * shafts(uv) * 0.75;
      col += shine * uWet * (uAmb + 0.12) * 0.35;
      col = aces(col * uExposure);
      col = pow(col, vec3(1.0 / 2.2));
      // etalonaje: negros lechosos y saturación baja
      lum = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(lum), col, 0.88 - uGlitch * 0.6);
      col = col * 0.965 + vec3(0.012, 0.02, 0.018);
      col *= 0.955 + 0.045 * sin(vUv.y * uRes.y * 1.6);
      col += (hash(vUv * uRes + fract(uTime) * 91.7) - 0.5) * (0.055 + uGlitch * 0.35);
      col += band * hash(vec2(uv.x * 40.0, line + uTime)) * 0.035;
      float vig = smoothstep(1.02, 0.28, length(cc * vec2(1.05, 1.15)));
      col *= mix(0.45, 1.0, vig) * (1.0 - (1.0 - uAir) * smoothstep(0.1, 0.7, length(cc)));
      col *= 1.0 - smoothstep(0.985, 1.0, max(abs(uv.x - 0.5), abs(uv.y - 0.5)) * 2.0);
      gl_FragColor = vec4(col, 1.0);
    }`;

  class Pipeline {
    constructor(canvas, scene) {
      this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
      this.gl.setPixelRatio(1);
      this.gl.shadowMap.enabled = true;
      this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
      this.gl.shadowMap.autoUpdate = false;
      this.scene = scene;
      this.waterScene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(74, 1, 0.08, 320);
      this.mirror = new THREE.PerspectiveCamera();
      this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.fsScene = new THREE.Scene();
      this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
      this.quad.frustumCulled = false;
      this.fsScene.add(this.quad);

      this.blit = new THREE.ShaderMaterial({
        uniforms: { tColor: { value: null }, tDepth: { value: null } },
        vertexShader: FS_VERT, fragmentShader: BLIT_FRAG, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true
      });
      this.final = new THREE.ShaderMaterial({
        uniforms: {
          tColor: { value: null }, tDepth: { value: null }, uTime: { value: 0 }, uUnder: { value: 0 }, uGlitch: { value: 0 },
          uNear: { value: 0.08 }, uFar: { value: 320 }, uExposure: { value: 0.84 }, uAir: { value: 1 },
          uWet: { value: 0 }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
          uDeep: { value: new THREE.Color() }, uAbsorb: { value: new THREE.Vector3() }, uAmb: { value: new THREE.Color() },
          uRes: { value: new THREE.Vector2() }
        },
        vertexShader: FS_VERT, fragmentShader: FINAL_FRAG, depthTest: false, depthWrite: false
      });
      this.waterNormal = GAME.Textures.waterNormal();
      this.common = {
        tColor: { value: null }, tDepth: { value: null }, tRefl: { value: null }, tNormal: { value: this.waterNormal },
        uTime: { value: 0 }, uUnder: { value: 0 }, uNear: { value: 0.08 }, uFar: { value: 320 },
        uReflMatrix: { value: new THREE.Matrix4() },
        uLPos: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, -99, 0)) },
        uLCol: { value: Array.from({ length: 6 }, () => new THREE.Color(0, 0, 0)) },
        tSim: { value: null }, uSimCenter: { value: new THREE.Vector2() }, uSimSpan: { value: 24 }, uSimPx: { value: 1 / 256 }
      };
      this.sim = new GAME.Water.Sim(this.gl);
      this.particles = new GAME.Water.Particles(this.sim);
      this.common.uSimCenter.value = this.sim.center;
      this.common.uSimSpan.value = this.sim.span;
      this.common.uSimPx.value = this.sim.px;
      this.lastTime = 0;
      this.setQuality('high');
    }

    addWater(zone) {
      const [x0, z0, x1, z1] = zone.rect;
      const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, Math.ceil((x1 - x0) * 1.5), Math.ceil((z1 - z0) * 1.5));
      geo.rotateX(-Math.PI / 2);
      geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          ...this.common,
          uWave: { value: zone.wave },
          uDeep: { value: new THREE.Color(zone.water.deep) },
          uAbsorb: { value: new THREE.Vector3(...zone.water.absorb) },
          uAmb: zone.uniforms.amb
        },
        vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      zone.waterMesh = mesh;
      this.waterScene.add(mesh);
    }

    addRipple(x, z, strength) {
      this.sim.drop(x, z, 0.22 + strength * 0.12, 0.012 + strength * 0.022);
    }

    setQuality(name) {
      this.q = QUALITY[name] || QUALITY.high;
      this.resize();
    }

    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      const k = Math.min(this.q.scale * Math.min(window.devicePixelRatio || 1, 1.5), 1920 / Math.max(w, 1));
      const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
      this.gl.setSize(W, H, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      for (const rt of [this.sceneRT, this.mainRT, this.reflRT]) if (rt) rt.dispose();
      const depth = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
      this.sceneRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthTexture: depth, samples: this.q.msaa });
      this.mainRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
      this.reflRT = new THREE.WebGLRenderTarget(Math.round(W * this.q.refl), Math.round(H * this.q.refl), { type: THREE.HalfFloatType });
      if (this.bloom) this.bloom.dispose();
      this.bloom = new ADDONS.UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.36, 0.5, 1.35);
      this.bloom.setSize(W / 2, H / 2);
      this.final.uniforms.uRes.value.set(W, H);
    }

    // Cámara reflejada respecto al plano y = 0 con recorte oblicuo
    updateMirror(under) {
      const cam = this.camera, m = this.mirror;
      const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      const p = cam.position;
      m.position.set(p.x, -p.y, p.z);
      m.up.set(up.x, -up.y, up.z);
      m.lookAt(p.x + dir.x, -(p.y + dir.y), p.z + dir.z);
      m.updateMatrixWorld();
      m.projectionMatrix.copy(cam.projectionMatrix);
      this.common.uReflMatrix.value
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
      const plane = new THREE.Plane(new THREE.Vector3(0, under ? -1 : 1, 0), 0.02).applyMatrix4(m.matrixWorldInverse);
      const c = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = m.projectionMatrix.elements;
      const q = new THREE.Vector4((Math.sign(c.x) + e[8]) / e[0], (Math.sign(c.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      c.multiplyScalar(2 / c.dot(q));
      e[2] = c.x; e[6] = c.y; e[10] = c.z + 1; e[14] = c.w;
    }

    render(time, state) {
      const gl = this.gl, cam = this.camera;
      cam.updateMatrixWorld();
      const under = state.under ? 1 : 0;
      this.common.uTime.value = time;
      this.common.uUnder.value = under;
      gl.shadowMap.needsUpdate = true;

      const dt = Math.min(0.05, Math.max(0, time - this.lastTime));
      this.lastTime = time;
      this.sim.update(dt, cam.position);
      this.common.tSim.value = this.sim.texture;
      this.particles.update(dt, cam.position, gl.domElement.height / (2 * Math.tan(cam.fov * Math.PI / 360)), !!under);

      // reflejo del aire visto desde arriba, o del fondo visto desde abajo
      this.updateMirror(!!under);
      gl.setRenderTarget(this.reflRT);
      gl.clear();
      gl.render(this.scene, this.mirror);
      gl.setRenderTarget(this.sceneRT);
      gl.clear();
      gl.render(this.scene, cam);

      gl.setRenderTarget(this.mainRT);
      gl.clear();
      this.quad.material = this.blit;
      this.blit.uniforms.tColor.value = this.sceneRT.texture;
      this.blit.uniforms.tDepth.value = this.sceneRT.depthTexture;
      gl.render(this.fsScene, this.fsCam);
      this.common.tColor.value = this.sceneRT.texture;
      this.common.tDepth.value = this.sceneRT.depthTexture;
      this.common.tRefl.value = this.reflRT.texture;
      gl.autoClear = false;
      gl.render(this.waterScene, cam);
      gl.render(this.particles.scene, cam);
      gl.autoClear = true;

      if (this.q.bloom) {
        gl.autoClear = false;
        this.bloom.render(gl, null, this.mainRT, 0, false);
        gl.autoClear = true;
      }

      const u = this.final.uniforms;
      u.tColor.value = this.mainRT.texture;
      u.tDepth.value = this.sceneRT.depthTexture;
      u.uTime.value = time % 1000;
      u.uUnder.value = under;
      u.uGlitch.value = state.glitch;
      u.uAir.value = state.air;
      u.uWet.value = state.wet || 0;
      u.uInvProj.value.copy(cam.projectionMatrixInverse);
      u.uCamWorld.value.copy(cam.matrixWorld);
      u.uDeep.value.set(state.zone.water.deep);
      u.uAbsorb.value.set(...state.zone.water.absorb);
      u.uAmb.value.copy(state.zone.uniforms.amb.value);
      this.quad.material = this.final;
      gl.setRenderTarget(null);
      gl.render(this.fsScene, this.fsCam);
    }
  }

  return { Pipeline, QUALITY };
})();
