// Constructor de zonas, materiales y colisiones.
window.GAME = window.GAME || {};

GAME.World = (() => {
  const TILE_M = 1.6;
  const WALL = 0.5;
  const shared = { time: { value: 0 } };
  let maps = null;

  function initMaps() {
    maps = {
      tiles: GAME.Textures.tiles(),
      plaster: GAME.Textures.plaster(),
      leaf: GAME.Textures.leaf(),
      mosaic: GAME.Textures.mosaic(),
      clouds: GAME.Textures.clouds()
    };
    patchLights();
  }

  // Cada zona solo recibe la luz de las lámparas que están dentro de ella.
  function patchLights() {
    let c = THREE.ShaderChunk.lights_fragment_begin;
    const gate = (name) => `
      #ifdef ZONE_GATE
      { vec3 lw = cameraPosition + (vec4(${name}.position, 0.0) * viewMatrix).xyz;
        float inZone = step(uRect.x - 0.3, lw.x) * step(lw.x, uRect.z + 0.3) * step(uRect.y - 0.3, lw.z) * step(lw.z, uRect.w + 0.3);
        inZone = max(inZone, step(length(${name}.position), 1.2));
        directLight.color *= inZone; }
      #endif`;
    c = c.replace('getPointLightInfo( pointLight, geometryPosition, directLight );',
      'getPointLightInfo( pointLight, geometryPosition, directLight );' + gate('pointLight'));
    c = c.replace('getSpotLightInfo( spotLight, geometryPosition, directLight );',
      'getSpotLightInfo( spotLight, geometryPosition, directLight );' + gate('spotLight'));
    THREE.ShaderChunk.lights_fragment_begin = c;
  }

  const CAUSTIC_GLSL = `
    float caustic(vec2 p, float t) {
      vec2 i = p; float c = 1.0;
      for (int n = 0; n < 4; n++) {
        float tt = t * (1.0 - (3.0 / float(n + 1)) * 0.35);
        i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
        c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / 0.005), p.y / (cos(i.y + tt) / 0.005)));
      }
      c = 1.17 - pow(c / 4.0, 1.4);
      return pow(abs(c), 8.0);
    }`;

  function decorate(mat, zone, opts) {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        uTime: shared.time,
        uAmb: zone.uniforms.amb,
        uRect: zone.uniforms.rect,
        uCeil: zone.uniforms.ceil,
        uCaustic: zone.uniforms.caustic,
        uBand: { value: opts.band || new THREE.Vector4(0, 0, 0, 0) },
        uBandColor: { value: zone.bandColor }
      });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying vec3 vWNor;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
          vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vWNor = normalize(mat3(modelMatrix) * objectNormal);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          #define ZONE_GATE
          varying vec3 vWPos; varying vec3 vWNor;
          uniform float uTime, uCeil, uCaustic; uniform vec3 uAmb, uBandColor; uniform vec4 uRect, uBand;
          ${CAUSTIC_GLSL}`)
        .replace('#include <opaque_fragment>', `
          {
            float dx = min(vWPos.x - uRect.x - 0.5, uRect.z - 0.5 - vWPos.x);
            float dz = min(vWPos.z - uRect.y - 0.5, uRect.w - 0.5 - vWPos.z);
            float wallD = abs(vWNor.x) > 0.7 ? dz : (abs(vWNor.z) > 0.7 ? dx : min(dx, dz));
            float ao = mix(0.45, 1.0, smoothstep(-0.2, 2.2, wallD));
            if (abs(vWNor.y) < 0.5) ao *= mix(0.55, 1.0, smoothstep(0.0, 2.0, uCeil - vWPos.y));
            float up = 0.82 + 0.18 * vWNor.y;
            outgoingLight = outgoingLight * mix(1.0, ao, 0.6) + diffuseColor.rgb * uAmb * ao * up;
            // Cáusticas bajo el agua y reflejos temblorosos sobre las paredes
            vec2 cp = vec2(vWPos.x + vWPos.y * 0.6, vWPos.z + vWPos.y * 0.4) * 1.7;
            if (vWPos.y < 0.0) {
              float k = caustic(mod(cp, 6.28318) - 250.0, uTime * 0.55);
              outgoingLight += diffuseColor.rgb * k * uCaustic * (uAmb * 2.2 + 0.08) * exp(vWPos.y * 0.22);
            } else if (abs(vWNor.y) < 0.5 && vWPos.y < 3.2) {
              vec2 wp = vec2(vWPos.x + vWPos.z, vWPos.y * 2.6) * 1.1;
              float k = caustic(mod(wp, 6.28318) - 250.0, uTime * 0.45);
              outgoingLight += diffuseColor.rgb * k * uCaustic * uAmb * 0.9 * (1.0 - vWPos.y / 3.2);
            }
            // Haces de luz pintados: x = periodo, y = ancho, z = altura base, w = altura tope
            if (uBand.x > 0.0 && abs(vWNor.y) < 0.6) {
              float a = abs(vWNor.x) > abs(vWNor.z) ? vWPos.z : vWPos.x;
              a += (vWPos.y - uBand.z) * 0.12;
              float m = mod(a, uBand.x);
              float s = smoothstep(0.0, 0.09, m) * (1.0 - smoothstep(uBand.y, uBand.y + 0.09, m));
              s *= smoothstep(uBand.z, uBand.z + 0.08, vWPos.y) * (1.0 - smoothstep(uBand.w, uBand.w + 0.15, vWPos.y));
              outgoingLight += diffuseColor.rgb * uBandColor * s;
            }
          }
          // la luz se pierde con la profundidad
          if (vWPos.y < -1.2) outgoingLight *= exp((vWPos.y + 1.2) * 0.09);
          #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => 'zone';
  }

  // ---------- utilidades de geometría ----------
  function clean(geo) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    g.clearGroups();
    return g;
  }

  // UV en metros según la cara dominante: el azulejo siempre mide lo mismo
  function worldUV(g) {
    const p = g.attributes.position, n = g.attributes.normal;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i += 3) {
      let ax = 0, ay = 0, az = 0;
      for (let j = 0; j < 3; j++) { ax += Math.abs(n.getX(i + j)); ay += Math.abs(n.getY(i + j)); az += Math.abs(n.getZ(i + j)); }
      for (let j = i; j < i + 3; j++) {
        let u, v;
        if (ay >= ax && ay >= az) { u = p.getX(j); v = p.getZ(j); }
        else if (ax >= az) { u = p.getZ(j); v = p.getY(j); }
        else { u = p.getX(j); v = p.getY(j); }
        uv[j * 2] = u / TILE_M; uv[j * 2 + 1] = v / TILE_M;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }

  function flip(g) {
    for (const name of ['position', 'normal', 'uv']) {
      const a = g.attributes[name], s = a.itemSize, arr = a.array;
      for (let i = 0; i < a.count; i += 3)
        for (let k = 0; k < s; k++) {
          const t = arr[(i + 1) * s + k];
          arr[(i + 1) * s + k] = arr[(i + 2) * s + k];
          arr[(i + 2) * s + k] = t;
        }
    }
    const n = g.attributes.normal.array;
    for (let i = 0; i < n.length; i++) n[i] = -n[i];
    return g;
  }

  function circlePts(cx, cz, r, n = 40) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
    }
    return out;
  }

  function pointInPoly(x, z, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, zi] = pts[i], [xj, zj] = pts[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  }

  // ---------- zona ----------
  class Zone {
    constructor(cfg) {
      Object.assign(this, {
        depth: -1.1, ceil: 6, caustic: 1, fog: 0x0a1412, fogDensity: 0.012, wave: 1,
        hum: 0.4, bandColor: new THREE.Color(0, 0, 0)
      }, cfg);
      const [x0, z0, x1, z1] = this.rect;
      this.uniforms = {
        amb: { value: new THREE.Color(this.amb) },
        rect: { value: new THREE.Vector4(x0, z0, x1, z1) },
        ceil: { value: this.ceil },
        caustic: { value: this.caustic }
      };
      this.parts = new Map();
      this.materials = new Map();
      this.solids = [];
      this.emitters = [];
      this.floaters = [];
      this.group = new THREE.Group();
      this.lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.lampColor || 0xfff4dc).multiplyScalar(2.6), fog: false });
    }

    mat(key) {
      let m = this.materials.get(key);
      if (m) return m;
      const def = this.palette[key];
      if (!def) throw new Error(`material ${key} sin definir en ${this.id}`);
      if (def.kind === 'chrome') {
        m = new THREE.MeshStandardMaterial({ color: def.color || 0xdfe6e6, metalness: 1, roughness: 0.18 });
      } else if (def.kind === 'leaf') {
        m = new THREE.MeshStandardMaterial({ map: maps.leaf, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6, color: def.color || 0xffffff });
      } else if (def.kind === 'plastic') {
        m = new THREE.MeshStandardMaterial({ color: def.color, roughness: def.rough ?? 0.22, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 });
      } else if (def.kind === 'black') {
        m = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
      } else if (def.kind === 'glow') {
        m = new THREE.MeshBasicMaterial({ color: new THREE.Color(def.color).multiplyScalar(def.power || 1), fog: false });
      } else if (def.kind === 'glass') {
        m = new THREE.MeshStandardMaterial({ color: 0xbfe0e4, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.22, depthWrite: false });
      } else if (def.kind === 'skybox') {
        m = new THREE.ShaderMaterial({
          vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `varying vec3 vP;
            float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
            void main(){
              float t = clamp((vP.y - 0.5) / 12.0, 0.0, 1.0);
              vec3 c = mix(vec3(0.30, 0.19, 0.30), vec3(0.028, 0.014, 0.085), pow(t, 0.55));
              vec2 g = floor(vec2(vP.z + vP.x, vP.y + vP.x * 0.6) * 7.0);
              c += step(0.9975, h(g)) * t * 0.6;
              gl_FragColor = vec4(c, 1.0);
            }`
        });
      } else if (def.kind === 'skyday') {
        m = new THREE.ShaderMaterial({
          vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
          fragmentShader: `varying vec3 vP;
            void main(){
              float t = clamp((vP.y - 1.4) / 14.0, 0.0, 1.0);
              vec3 c = mix(vec3(0.62, 0.80, 0.88), vec3(0.08, 0.36, 0.66), pow(t, 0.6));
              float a = vP.x + vP.z;
              float cl = sin(a * 0.31) * sin(a * 0.13 + 2.0) * sin(vP.y * 1.9 + sin(a * 0.2) * 2.0);
              c = mix(c, vec3(0.92), smoothstep(0.35, 0.95, cl) * (1.0 - t) * 0.5);
              gl_FragColor = vec4(c, 1.0);
            }`
        });
      } else if (def.kind === 'clouds') {
        m = new THREE.MeshStandardMaterial({ map: maps.clouds, color: 0xffffff, roughness: 0.95 });
      } else if (def.kind === 'mosaic') {
        m = new THREE.MeshStandardMaterial({ map: maps.mosaic, normalMap: maps.tiles.normalMap, color: def.color, roughness: 0.25, envMapIntensity: 0.3 });
      } else if (def.kind === 'plaster') {
        m = new THREE.MeshStandardMaterial({ map: maps.plaster.map, normalMap: maps.plaster.normalMap, color: def.color, roughness: 0.92, envMapIntensity: 0.15 });
      } else {
        const t = maps.tiles;
        m = new THREE.MeshStandardMaterial({
          map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, color: def.color,
          roughness: def.rough ?? 1, metalness: 0, envMapIntensity: def.env ?? 0.35
        });
        m.normalScale.set(0.7, 0.7);
      }
      if (!['black', 'glow', 'glass', 'skybox', 'skyday'].includes(def.kind)) decorate(m, this, def);
      this.materials.set(key, m);
      return m;
    }

    add(geo, key) {
      if (!this.parts.has(key)) this.parts.set(key, []);
      this.parts.get(key).push(geo);
    }

    // Sólidos de colisión
    solidRect(x0, y0, z0, x1, y1, z1) { this.solids.push({ t: 'r', x0, x1, y0, y1, z0, z1 }); }
    solidCircle(x, z, r, y0, y1) { this.solids.push({ t: 'c', x, z, r, y0, y1, x0: x - r, x1: x + r, z0: z - r, z1: z + r }); }
    solidPoly(pts, holes, y0, y1) {
      const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
      this.solids.push({ t: 'p', pts, holes, y0, y1, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) });
    }

    box(x0, y0, z0, x1, y1, z1, key = 'tile', solid = true) {
      const g = clean(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0));
      g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      this.add(worldUV(g), key);
      if (solid) this.solidRect(x0, y0, z0, x1, y1, z1);
    }

    // Losa horizontal de contorno libre con agujeros
    slab(outer, holes, y0, y1, key = 'tile', solid = true) {
      const toV = pts => pts.map(([x, z]) => new THREE.Vector2(x, -z));
      const contour = toV(outer);
      if (!THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
      const shape = new THREE.Shape(contour);
      for (const h of holes) {
        const pts = toV(h);
        if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
        shape.holes.push(new THREE.Path(pts));
      }
      const g = clean(new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false }));
      g.rotateX(-Math.PI / 2);
      g.translate(0, y0, 0);
      this.add(worldUV(g), key);
      if (solid) this.solidPoly(outer, holes, y0, y1);
      // borde redondeado alrededor de cada piscina
      if (solid && y1 > 0.3 && y1 < 0.6) for (const h of holes) this.rim(h, y1);
    }

    rim(pts, y) {
      const up = new THREE.Vector3(0, 1, 0);
      pts.forEach(([ax, az], i) => {
        const [bx, bz] = pts[(i + 1) % pts.length];
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.01) return;
        const q = new THREE.Quaternion().setFromUnitVectors(up, new THREE.Vector3((bx - ax) / len, 0, (bz - az) / len));
        const bar = new THREE.CylinderGeometry(0.11, 0.11, len, 12, 1, true);
        bar.applyQuaternion(q);
        bar.translate((ax + bx) / 2, y - 0.04, (az + bz) / 2);
        this.mesh(bar, 'tile', { uvWorld: true });
        const joint = new THREE.SphereGeometry(0.11, 12, 8);
        joint.translate(ax, y - 0.04, az);
        this.mesh(joint, 'tile', { uvWorld: true });
      });
    }

    cyl(x, z, r, y0, y1, key = 'tile', { solid = true, inside = false, open = true, seg = 56 } = {}) {
      const g = clean(new THREE.CylinderGeometry(r, r, y1 - y0, seg, 1, open));
      const uv = g.attributes.uv;
      const around = Math.max(1, Math.round((2 * Math.PI * r) / TILE_M));
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, (uv.getY(i) * (y1 - y0) + y0) / TILE_M);
      if (inside) flip(g);
      g.translate(x, (y0 + y1) / 2, z);
      this.add(g, key);
      if (solid) this.solidCircle(x, z, r, y0, y1);
    }

    mesh(geometry, key, { uvWorld = false, inside = false } = {}) {
      const g = clean(geometry);
      if (uvWorld) worldUV(g); this.add(inside ? flip(g) : g, key);
    }

    /* Muro con huecos. axis 'x': corre a lo largo de X en z=at. axis 'z': a lo largo de Z en x=at.
       hueco rect/arch: {type, c, w, bottom, top}   círculo: {type:'circle', c, cy, r} */
    wall(axis, at, from, to, y0, y1, holes = [], key = 'tile', thick = WALL) {
      const shape = new THREE.Shape();
      shape.moveTo(from, y0); shape.lineTo(to, y0); shape.lineTo(to, y1); shape.lineTo(from, y1); shape.closePath();
      const gaps = [];
      for (const h of holes) {
        const p = new THREE.Path();
        if (h.type === 'circle') {
          const r = h.r;
          const low = Math.max(h.cy - r, y0 + 0.02);
          const a = Math.asin(Math.max(-1, Math.min(1, (low - h.cy) / r)));
          p.absarc(h.c, h.cy, r, a, Math.PI - a, false);
          p.closePath();
          gaps.push({ a: h.c - r * 0.82, b: h.c + r * 0.82, bottom: h.cy - r * 0.85, top: h.cy + r * 0.8 });
        } else if (h.type === 'arch') {
          const r = h.w / 2, spring = h.top - r, low = Math.max(h.bottom, y0 + 0.02);
          p.moveTo(h.c - r, low); p.lineTo(h.c + r, low); p.lineTo(h.c + r, spring);
          p.absarc(h.c, spring, r, 0, Math.PI, false);
          p.closePath();
          gaps.push({ a: h.c - r, b: h.c + r, bottom: h.bottom, top: h.top - r * 0.35 });
        } else {
          const r = h.w / 2, low = Math.max(h.bottom, y0 + 0.02);
          p.moveTo(h.c - r, low); p.lineTo(h.c + r, low); p.lineTo(h.c + r, h.top); p.lineTo(h.c - r, h.top);
          p.closePath();
          gaps.push({ a: h.c - r, b: h.c + r, bottom: h.bottom, top: h.top });
        }
        shape.holes.push(p);
      }
      const g = clean(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 40 }));
      if (axis === 'x') g.translate(0, 0, at - thick / 2);
      else { g.rotateY(-Math.PI / 2); g.translate(at + thick / 2, 0, 0); }
      this.add(worldUV(g), key);

      const t0 = at - thick / 2, t1 = at + thick / 2;
      const solid = (a, b, lo, hi) => {
        if (b - a <= 0.01 || hi - lo <= 0.01) return;
        if (axis === 'x') this.solidRect(a, lo, t0, b, hi, t1);
        else this.solidRect(t0, lo, a, t1, hi, b);
      };
      gaps.sort((p, q) => p.a - q.a);
      let cur = from;
      for (const gap of gaps) {
        solid(cur, gap.a, y0, y1);
        solid(gap.a, gap.b, gap.top, y1);
        solid(gap.a, gap.b, y0, gap.bottom);
        cur = gap.b;
      }
      solid(cur, to, y0, y1);
    }

    // Paredes perimetrales y puertas
    shell(doors, { ceilKey = 'ceil', ceiling = true, floorKey = 'floor' } = {}) {
      const [x0, z0, x1, z1] = this.rect;
      const y0 = this.depth - 0.5, y1 = this.ceil;
      const sides = [
        ['x', z0 + WALL / 2, x0, x1, 'z', z0],
        ['x', z1 - WALL / 2, x0, x1, 'z', z1],
        ['z', x0 + WALL / 2, z0 + WALL, z1 - WALL, 'x', x0],
        ['z', x1 - WALL / 2, z0 + WALL, z1 - WALL, 'x', x1]
      ];
      for (const [axis, at, from, to, edgeAxis, edge] of sides) {
        const holes = doors.filter(d => d.axis === edgeAxis && d.at === edge && (d.a === this.id || d.b === this.id))
          .map(d => ({ type: d.type || 'arch', c: d.c, w: d.w, bottom: d.sill, top: d.top }));
        this.wall(axis, at, from, to, y0, y1, holes);
        for (const h of holes) {
          const t0 = at - WALL / 2, t1 = at + WALL / 2;
          if (axis === 'x') this.box(h.c - h.w / 2, y0, t0, h.c + h.w / 2, h.bottom, t1, floorKey);
          else this.box(t0, y0, h.c - h.w / 2, t1, h.bottom, h.c + h.w / 2, floorKey);
        }
      }
      this.box(x0, this.depth - 0.5, z0, x1, this.depth, z1, floorKey);
      if (ceiling) this.box(x0, this.ceil, z0, x1, this.ceil + 0.4, z1, ceilKey);
    }

    // ---------- lámparas y accesorios ----------
    light(x, y, z, intensity = 30, color = this.lampColor || 0xfff0d4, range = 26) {
      this.emitters.push({ pos: new THREE.Vector3(x, y, z), color: new THREE.Color(color), intensity, range, zone: this });
    }

    lampMesh(geo, x, y, z) {
      const m = new THREE.Mesh(geo, this.lampMat);
      m.position.set(x, y, z);
      this.group.add(m);
      return m;
    }

    dome(x, z, r = 0.6, intensity = 30) {
      const g = new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
      this.lampMesh(g, x, this.ceil, z);
      this.light(x, this.ceil - r - 0.4, z, intensity);
    }

    panel(x, z, w, d, intensity = 30) {
      this.lampMesh(new THREE.BoxGeometry(w, 0.08, d), x, this.ceil - 0.04, z);
      this.light(x, this.ceil - 0.6, z, intensity);
    }

    porthole(x, y, z, facing, r = 0.6, intensity = 18) {
      const disc = this.lampMesh(new THREE.CircleGeometry(r, 36), x, y, z);
      disc.lookAt(x + facing[0], y, z + facing[1]);
      const ring = new THREE.TorusGeometry(r + 0.05, 0.09, 12, 40);
      ring.rotateY(Math.atan2(facing[0], facing[1]));
      ring.translate(x, y, z);
      this.mesh(ring, 'chrome');
      this.light(x + facing[0] * 0.8, y, z + facing[1] * 0.8, intensity);
    }

    tube(points, radius, key, segments = 64, radial = 12) {
      const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
      this.mesh(new THREE.TubeGeometry(curve, segments, radius, radial, false), key);
      return curve;
    }

    // Escalerilla de piscina: el agua queda hacia (dx,dz) desde el borde
    ladder(x, z, dx, dz, top = 0.35) {
      const sx = -dz, sz = dx;
      for (const s of [-0.34, 0.34]) {
        const bx = x + sx * s, bz = z + sz * s;
        this.tube([
          [bx - dx * 0.65, top, bz - dz * 0.65], [bx - dx * 0.62, top + 0.75, bz - dz * 0.62],
          [bx - dx * 0.2, top + 1.0, bz - dz * 0.2], [bx + dx * 0.22, top + 0.7, bz + dz * 0.22],
          [bx + dx * 0.3, top, bz + dz * 0.3], [bx + dx * 0.3, top - 1.7, bz + dz * 0.3]
        ], 0.04, 'chrome', 48, 10);
      }
      for (let i = 1; i <= 4; i++) {
        const y = top - i * 0.38;
        this.tube([[x + sx * -0.34 + dx * 0.3, y, z + sz * -0.34 + dz * 0.3], [x + sx * 0.34 + dx * 0.3, y, z + sz * 0.34 + dz * 0.3]], 0.035, 'chrome', 2, 8);
      }
    }

    build() {
      for (const [key, list] of this.parts) {
        const geo = ADDONS.mergeGeometries(list, false);
        list.forEach(g => g.dispose());
        const mesh = new THREE.Mesh(geo, this.mat(key));
        const kind = this.palette[key].kind;
        mesh.castShadow = !['black', 'glow', 'glass', 'skybox', 'skyday'].includes(kind);
        mesh.receiveShadow = true;
        this.group.add(mesh);
      }
      this.parts.clear();
      return this.group;
    }
  }

  // ---------- colisiones ----------
  const SAMPLES = [[0, 0]];
  for (let i = 0; i < 8; i++) SAMPLES.push([Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);

  function inside(s, x, z) {
    if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) return false;
    if (s.t === 'r') return true;
    if (s.t === 'c') return (x - s.x) ** 2 + (z - s.z) ** 2 <= s.r * s.r;
    if (!pointInPoly(x, z, s.pts)) return false;
    for (const h of s.holes) if (pointInPoly(x, z, h)) return false;
    return true;
  }

  class Physics {
    constructor(zones) { this.zones = zones; this.cache = []; this.key = ''; }

    near(x, z) {
      const key = (x >> 2) + ',' + (z >> 2);
      if (key !== this.key) {
        this.key = key;
        const bx = (x >> 2) * 4, bz = (z >> 2) * 4;
        this.cache = [];
        for (const zn of this.zones)
          for (const s of zn.solids)
            if (s.x1 >= bx - 2 && s.x0 <= bx + 6 && s.z1 >= bz - 2 && s.z0 <= bz + 6) this.cache.push(s);
      }
      return this.cache;
    }

    // ¿Choca un cilindro de radio r entre lo y hi?
    blocked(x, z, r, lo, hi) {
      for (const s of this.near(x, z)) {
        if (s.y1 <= lo || s.y0 >= hi) continue;
        if (x + r < s.x0 || x - r > s.x1 || z + r < s.z0 || z - r > s.z1) continue;
        for (const [ox, oz] of SAMPLES) if (inside(s, x + ox * r, z + oz * r)) return true;
      }
      return false;
    }

    ground(x, z, r, maxY) {
      let best = -100;
      for (const s of this.near(x, z)) {
        if (s.y1 > maxY || s.y1 <= best) continue;
        for (const [ox, oz] of SAMPLES)
          if (inside(s, x + ox * r, z + oz * r)) { best = s.y1; break; }
      }
      return best;
    }

    ceiling(x, z, r, fromY) {
      let best = 100;
      for (const s of this.near(x, z)) {
        if (s.y0 < fromY || s.y0 >= best) continue;
        for (const [ox, oz] of SAMPLES)
          if (inside(s, x + ox * r, z + oz * r)) { best = s.y0; break; }
      }
      return best;
    }
  }

  return { Zone, Physics, initMaps, shared, circlePts, TILE_M };
})();
