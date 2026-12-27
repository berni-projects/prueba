// Ojos que siguen la mirada y modelado de las personas (niños y adultos).
window.GAME = window.GAME || {};

// ---------- ojos ----------
GAME.Eyes = {
  list: [],
  cache: {},

  // globo ocular con la pupila mirando a +z, pintado por vértices
  geometry(o) {
    const key = JSON.stringify(o);
    if (this.cache[key]) return this.cache[key];
    const geo = new THREE.SphereGeometry(1, 40, 34);
    geo.rotateX(Math.PI / 2);
    const p = geo.attributes.position, col = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const a = Math.acos(Math.max(-1, Math.min(1, z)));
      const pupil = o.slit ? (z > 0 && Math.abs(x) < 0.11 && Math.abs(y) < 0.52) : a < 0.23;
      if (pupil) c.set(o.pupil || 0x010101);
      else if (a < o.iris - 0.09) c.set(o.color);
      else if (a < o.iris) c.set(o.color).multiplyScalar(0.3);
      else c.set(o.white).multiplyScalar(1 - Math.min(0.5, Math.max(0, a - 0.8) * 0.6));
      if ((x - 0.2) ** 2 + (y - 0.22) ** 2 < 0.012 && z > 0) c.setRGB(1, 1, 1);
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return (this.cache[key] = geo);
  },

  // crea un ojo de radio r; yaw0 es hacia dónde mira en reposo
  make(r, opts = {}) {
    const o = { white: 0x9a9c94, color: 0x3a5a50, iris: 0.56, slit: false, glow: 1, ...opts };
    const yaw0 = o.yaw0 || 0, range = o.range || 0.62;
    delete o.yaw0; delete o.range;
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
    mat.color.setScalar(o.glow);
    const eye = new THREE.Mesh(this.geometry(o), mat);
    eye.scale.setScalar(r);
    eye.rotation.order = 'YXZ';
    eye.rotation.y = yaw0;
    eye.userData = { yaw0, range };
    this.list.push(eye);
    return eye;
  },

  update(camera) {
    const cam = camera.getWorldPosition(this.tmpA || (this.tmpA = new THREE.Vector3()));
    const v = this.tmpB || (this.tmpB = new THREE.Vector3());
    for (const eye of this.list) {
      const parent = eye.parent;
      if (!parent) continue;
      const m = parent.matrixWorld.elements;
      if (Math.abs(m[12] - cam.x) > 60 || Math.abs(m[14] - cam.z) > 60) continue;
      parent.updateWorldMatrix(true, false);
      v.copy(cam);
      parent.worldToLocal(v).sub(eye.position);
      const { yaw0, range } = eye.userData;
      const yaw = Math.atan2(v.x, v.z) - yaw0;
      const turn = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      eye.rotation.y = yaw0 + Math.max(-range, Math.min(range, turn));
      eye.rotation.x = Math.max(-0.45, Math.min(0.45, -Math.atan2(v.y, Math.hypot(v.x, v.z))));
    }
  }
};

// ---------- cuerpos ----------
GAME.Human = (() => {
  let cache = {};
  const merge = (list) => ADDONS.mergeGeometries(list.map(g => (g.index ? g.toNonIndexed() : g)), false);
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 16) => {
    const g = new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.75));
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    return g;
  };

  // tubo de grosor variable con los extremos redondeados
  const limb = (points, radii, radial = 12, seg = 22, caps = true) => {
    const curve = new THREE.CatmullRomCurve3(points.map(p => V(...p)));
    const g = new THREE.TubeGeometry(curve, seg, 1, radial, false);
    const p = g.attributes.position, v = V(0, 0, 0);
    const radius = (t) => {
      const f = t * (radii.length - 1), i = Math.min(radii.length - 2, Math.floor(f));
      return radii[i] + (radii[i + 1] - radii[i]) * (f - i);
    };
    for (let i = 0; i <= seg; i++) {
      const c = curve.getPointAt(i / seg), r = radius(i / seg);
      for (let j = 0; j <= radial; j++) {
        const k = i * (radial + 1) + j;
        v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
        p.setXYZ(k, v.x, v.y, v.z);
      }
    }
    g.computeVertexNormals();
    if (!caps) return g;
    const a = points[0], b = points[points.length - 1];
    return merge([g, ball(radii[0], ...a, 1, 1, 1, 10), ball(radii[radii.length - 1], ...b, 1, 1, 1, 10)]);
  };

  const lathe = (profile, sz, seg = 28) => {
    const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    g.scale(1, 1, sz);
    g.computeVertexNormals();
    return g;
  };

  // punto de la superficie de la cabeza en la dirección d (cuencas, nariz, boca, mentón)
  const surface = (dx, dy, dz, R, gaunt) => {
    const d = V(dx, dy, dz).normalize(), c = V(0, 0, 0);
    const b = (x, y, z, w) => Math.exp(-d.distanceToSquared(c.set(x, y, z).normalize()) / w);
    let k = 1 - (gaunt ? 0.17 : 0.13) * (b(-0.36, 0.03, 0.93, 0.022) + b(0.36, 0.03, 0.93, 0.022))
      + 0.15 * b(0, -0.23, 0.97, 0.006) + 0.06 * b(0, -0.04, 1, 0.005) - 0.05 * b(0, -0.5, 0.86, 0.006)
      + (gaunt ? 0.06 : 0.025) * b(0, -0.8, 0.6, 0.03) + 0.035 * (b(-0.58, -0.18, 0.8, 0.025) + b(0.58, -0.18, 0.8, 0.025))
      + 0.03 * b(0, 0.24, 0.97, 0.08);
    if (gaunt) k -= 0.09 * (b(-0.6, -0.48, 0.65, 0.03) + b(0.6, -0.48, 0.65, 0.03));
    const jaw = d.y < -0.2 ? 1 + (d.y + 0.2) * (gaunt ? 0.34 : 0.2) : 1;
    return V(d.x * k * R * 0.9 * jaw, d.y * k * R * 1.1, d.z * k * R * 0.98);
  };

  // cabeza centrada en el origen, mirando a +z
  // drowned: boca caída y mechones mojados cruzando la cara
  function head(R, style, gaunt, drowned) {
    const skinGeo = new THREE.SphereGeometry(1, 72, 56);
    const p = skinGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const s = surface(p.getX(i), p.getY(i), p.getZ(i), R, gaunt);
      p.setXYZ(i, s.x, s.y, s.z);
    }
    skinGeo.computeVertexNormals();
    const skin = [skinGeo], dark = [], hair = [], eyes = [];
    const er = R * 0.16;
    for (const s of [-1, 1]) {
      const dir = V(s * 0.36, 0.03, 0.93).normalize();
      const at = surface(dir.x, dir.y, dir.z, R, gaunt).addScaledVector(dir, -er * 0.4);
      eyes.push({ pos: at, r: er });
      // párpados
      for (const up of [true, false]) {
        const lid = new THREE.SphereGeometry(er * 1.13, 20, 8, 0, Math.PI * 2, up ? 0 : Math.PI * 0.75, Math.PI * (up ? 0.27 : 0.25));
        lid.rotateX(up ? (drowned ? 0.66 : 0.25) : (drowned ? -0.42 : -0.25));
        lid.translate(at.x, at.y, at.z);
        skin.push(lid);
      }
      // ceja
      hair.push(limb([[s * 0.14, 0.24, 0.96], [s * 0.34, 0.3, 0.9], [s * 0.54, 0.23, 0.8]].map(d => surface(...d, R, gaunt).multiplyScalar(1.01).toArray()), [R * 0.018, R * 0.03, R * 0.012].map(r => r * (drowned ? 0.4 : 1)), 6, 10));
      // oreja
      const ear = new THREE.TorusGeometry(R * 0.15, R * 0.055, 8, 20, Math.PI * 1.55);
      ear.rotateZ(-Math.PI * 0.78);
      ear.rotateY(s * Math.PI * 0.5);
      ear.scale(1, 1.3, 1);
      ear.translate(s * R * 0.89, -R * 0.02, -R * 0.02);
      skin.push(ear, ball(R * 0.11, s * R * 0.87, -R * 0.02, -R * 0.02, 0.45, 1.2, 0.9, 10));
      // aleta y orificio de la nariz
      const wing = surface(s * 0.1, -0.27, 0.95, R, gaunt);
      skin.push(ball(R * 0.05, wing.x * 0.85, wing.y, wing.z - R * 0.045, 1, 0.7, 0.9, 10));
      dark.push(ball(R * 0.022, wing.x * 0.65, wing.y - R * 0.04, wing.z - R * 0.012, 1, 0.55, 0.9, 8));
    }
    // labios entreabiertos
    const lip = (dy, r) => limb([[-0.26, -0.5, 0.83], [-0.12, dy, 0.88], [0, dy - 0.005, 0.89], [0.12, dy, 0.88], [0.26, -0.5, 0.83]]
      .map(d => surface(...d, R, gaunt).toArray()), [R * 0.01, R * r, R * r * 0.9, R * r, R * 0.01], 8, 20, false);
    // en los ahogados los labios son piel (se amoratan) y la boca queda abierta
    (drowned ? skin : dark).push(lip(-0.485, 0.022), lip(drowned ? -0.65 : -0.548, 0.028));
    if (drowned) {
      const m = surface(0, -0.565, 0.84, R, gaunt);
      dark.push(ball(R * 0.14, 0, m.y, m.z - R * 0.047, 1.2, 0.85, 0.42, 16));
    }
    dark.push(ball(R * 0.1, 0, ...[surface(0, -0.515, 0.86, R, gaunt).y, surface(0, -0.515, 0.86, R, gaunt).z - R * 0.04], 1.6, 0.35, 0.4, 10));

    // pelo: casquete y mechones pegados, sin tapar la cara
    const cap = new THREE.SphereGeometry(1, 56, 24, 0, Math.PI * 2, 0, Math.PI / 2);
    const cp = cap.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const x = cp.getX(i), y = cp.getY(i), z = cp.getZ(i);
      const a = Math.atan2(x, z), t = Math.acos(Math.max(-1, Math.min(1, y))) / (Math.PI / 2);
      // el borde del casquete sigue el nacimiento del pelo: alto en la frente, bajo en la nuca
      const s01 = Math.min(1, Math.max(0, (Math.abs(a) - 0.55) / 0.8));
      const theta = t * Math.PI * (0.27 + 0.43 * s01 * s01 * (3 - 2 * s01));
      const s = surface(Math.sin(theta) * Math.sin(a), Math.cos(theta), Math.sin(theta) * Math.cos(a), R, false).multiplyScalar(1.055);
      cp.setXYZ(i, s.x, s.y, s.z);
    }
    cap.computeVertexNormals();
    hair.push(cap);
    let seed = 7;
    const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    const long = style === 'long';
    const count = long ? 170 : style === 'short' ? 120 : 60;
    for (let i = 0; i < count; i++) {
      // a = 0 es la cara; se deja libre
      const a = 0.9 + (i / (count - 1)) * (Math.PI * 2 - 1.8) + (rnd() - 0.5) * 0.12;
      const at = (y, k) => {
        const h = Math.sqrt(Math.max(0, 1 - y * y));
        return surface(Math.sin(a) * h, y, Math.cos(a) * h, R, false).multiplyScalar(k);
      };
      const top = at(0.9, 1.05), mid = at(0.45, 1.1), low = at(0.02, 1.12);
      const pts = [top.toArray(), mid.toArray(), low.toArray()];
      if (long) {
        const end = R * (1.5 + rnd() * 1.3);
        pts.push([low.x * 1.04, -end, low.z * 0.92 - R * 0.1]);
      } else if (style === 'short') pts.push(at(-0.2 - rnd() * 0.2, 1.08).toArray());
      hair.push(limb(pts, [R * 0.035, R * 0.042, R * 0.03, R * 0.004], 5, long ? 14 : 9, false));
    }
    if (drowned) {
      // [ángulo de salida, cuánto cae, deriva hacia un lado]
      for (const [a, low, drift] of [[-0.75, -0.55, 0.2], [-0.45, -0.15, -0.1], [-0.2, 0.22, 0.06], [0.12, 0.28, 0.22], [0.5, -0.7, -0.34], [0.68, -0.3, 0.05], [-0.95, -0.75, 0.1]]) {
        const pts = [];
        for (let i = 0; i <= 5; i++) {
          const t = i / 5, y = 0.9 + (low - 0.9) * t, az = a + drift * t * t + Math.sin(t * 7 + a * 9) * 0.05;
          const h = Math.sqrt(Math.max(0, 1 - y * y));
          pts.push(surface(Math.sin(az) * h, y, Math.cos(az) * h, R, gaunt).multiplyScalar(1.075).toArray());
        }
        hair.push(limb(pts, [R * 0.022, R * 0.026, R * 0.018, R * 0.004], 5, 20, false));
      }
    }
    return { skin: merge(skin), hair: merge(hair), dark: merge(dark), eyes };
  }

  // mano colgando desde la muñeca (w), lado s
  const hand = (w, s, k, long) => {
    const [x, y, z] = w;
    const out = [ball(0.03 * k, x, y - 0.025 * k, z, 0.55, 1.15, 1, 12)];
    for (let i = 0; i < 4; i++) {
      const dz = (i - 1.5) * 0.015 * k, len = (long ? [0.1, 0.125, 0.12, 0.09] : [0.055, 0.068, 0.064, 0.048])[i] * k;
      out.push(limb([[x, y - 0.045 * k, z + dz], [x - s * 0.004, y - 0.045 * k - len * 0.6, z + dz * 1.15], [x - s * 0.018 * k, y - 0.045 * k - len, z + dz * 1.25]], [0.0085 * k, 0.0075 * k, 0.005 * k], 7, 8));
    }
    out.push(limb([[x - s * 0.006, y - 0.01 * k, z + 0.022 * k], [x - s * 0.016 * k, y - 0.045 * k, z + 0.046 * k], [x - s * 0.02 * k, y - 0.075 * k, z + 0.052 * k]], [0.012 * k, 0.009 * k, 0.006 * k], 7, 8));
    return out;
  };

  // pie con dedos, apoyado en y = 0
  const foot = (x, k) => {
    const out = [limb([[x, 0.07 * k, -0.01], [x, 0.035 * k, 0.04 * k], [x, 0.026 * k, 0.1 * k]], [0.034 * k, 0.034 * k, 0.026 * k], 12, 10)];
    for (let i = 0; i < 5; i++) out.push(ball((0.014 - i * 0.0016) * k, x + Math.sign(x) * (i - 1.6) * 0.0145 * k, 0.014 * k, (0.128 - i * 0.006) * k, 1, 0.85, 1.3, 8));
    return out;
  };

  // niño: pies en y = 0, cabeza en y = 1.02
  // pose: 'float' brazos colgando hacia el fondo; 'stand' brazos que el agua separa del cuerpo
  function child(variant, pose) {
    const key = 'child' + variant + pose;
    if (cache[key]) return cache[key];
    const dress = variant === 0;
    const skin = [limb([[0, 0.83, -0.005], [0, 0.9, 0.005], [0, 0.95, 0.01]], [0.047, 0.038, 0.042], 14, 8, false)];
    const top = [], bottom = [], joints = [];
    for (const s of [-1, 1]) {
      const shoulder = [s * 0.112, 0.785, 0];
      let elbow = [s * 0.19, 0.63, -0.008], wrist = [s * 0.225, 0.48, 0.022];
      if (pose === 'float') { elbow = [s * 0.205, 0.67, 0.085]; wrist = [s * (s > 0 ? 0.24 : 0.2), 0.57, s > 0 ? 0.2 : 0.16]; }
      else if (pose === 'stand') { elbow = [s * 0.235, 0.68, 0.015]; wrist = [s * (s > 0 ? 0.34 : 0.3), s > 0 ? 0.61 : 0.55, 0.07]; }
      joints.push({ elbow, wrist });
      skin.push(limb([shoulder, elbow, wrist], [0.038, 0.027, 0.018]), ...hand(wrist, s, 1, false));
      skin.push(limb([[s * 0.072, 0.47, 0], [s * 0.078, 0.28, 0.012], [s * 0.08, 0.19, -0.004], [s * 0.082, 0.06, -0.01]], [0.06, 0.037, 0.038, 0.022], 14, 26), ...foot(s * 0.082, 1));
      // manga corta
      top.push(limb([[s * 0.085, 0.805, 0], [s * 0.13, 0.775, 0], [s * 0.172, 0.69, -0.004]], [0.03, 0.045, 0.036], 14, 12, false));
      if (!dress) bottom.push(limb([[s * 0.05, 0.54, 0], [s * 0.073, 0.47, 0.004], [s * 0.078, 0.33, 0.01]], [0.058, 0.071, 0.048], 16, 14, false));
    }
    if (dress) {
      const g = lathe([[0.215, 0.33], [0.185, 0.43], [0.13, 0.57], [0.105, 0.64], [0.12, 0.72], [0.14, 0.8], [0.09, 0.855], [0.048, 0.87]], 0.72, 48);
      // pliegues de la tela mojada
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const fold = 1 + Math.sin(Math.atan2(z, x) * 13) * 0.085 * Math.max(0, (0.62 - y) / 0.3);
        p.setXYZ(i, x * fold, y, z * fold);
      }
      g.computeVertexNormals();
      top.push(g);
    } else {
      top.push(lathe([[0.108, 0.53], [0.103, 0.62], [0.12, 0.72], [0.14, 0.8], [0.09, 0.855], [0.048, 0.87]], 0.7));
      bottom.push(lathe([[0.01, 0.44], [0.095, 0.47], [0.115, 0.55], [0.106, 0.57]], 0.72));
    }
    return (cache[key] = {
      joints, head: head(0.135, dress ? 'long' : 'short', false, true), headAt: [0, 1.04, 0.012],
      skin: merge(skin), top: merge(top), bottom: bottom.length ? merge(bottom) : null
    });
  }

  // hombre adulto: pies en y = 0, cabeza en y = 2.04. Brazos y piernas van aparte para poder andar
  function adult() {
    if (cache.adult) return cache.adult;
    const skin = [limb([[0, 1.76, -0.01], [0, 1.86, 0.005], [0.008, 1.94, 0.015]], [0.062, 0.05, 0.055], 14, 10, false)];
    const top = [lathe([[0.15, 0.98], [0.145, 1.12], [0.175, 1.36], [0.225, 1.6], [0.21, 1.71], [0.115, 1.78], [0.06, 1.8]], 0.62, 36)];
    const bottom = [lathe([[0.02, 0.9], [0.14, 0.94], [0.165, 1.02], [0.152, 1.07]], 0.68)];
    const move = (list, at) => merge(list).translate(-at[0], -at[1], -at[2]);
    const limbs = [];
    for (const s of [-1, 1]) {
      const shoulder = [s * 0.215, 1.68, -0.005], elbow = [s * 0.275, 1.33, -0.02], wrist = [s * 0.3, 1.02, 0.02];
      const hip = [s * 0.078, 1.02, 0], knee = [s * 0.1, 0.57, 0.012], ankle = [s * 0.115, 0.08, -0.012];
      limbs.push({
        shoulder, elbow, hip, knee,
        upperArm: move([limb([[s * 0.11, 1.73, -0.008], [s * 0.2, 1.68, -0.005], elbow], [0.045, 0.066, 0.042], 14, 28, false), ball(0.043, ...elbow)], shoulder),
        foreArm: move([limb([elbow, [s * 0.29, 1.17, 0], wrist], [0.038, 0.037, 0.023]), ...hand(wrist, s, 1.18, false)], elbow),
        thigh: move([limb([hip, [s * 0.09, 0.8, 0.012], knee], [0.082, 0.066, 0.052], 14, 20, false), ball(0.052, ...knee)], hip),
        shin: move([limb([knee, [s * 0.11, 0.32, 0], ankle], [0.052, 0.05, 0.037], 14, 22, false)], knee),
        foot: move(foot(s * 0.115, 1.55), knee)
      });
    }
    return (cache.adult = { head: head(0.15, 'thin', false), headAt: [0.01, 2.04, 0.015], skin: merge(skin), top: merge(top), bottom: merge(bottom), limbs });
  }
  // monta el modelo con sus materiales y ojos; devuelve el grupo de la cabeza aparte
  function build(parts, mats, eyeOpts, shadows = true) {
    const body = new THREE.Group(), headGroup = new THREE.Group();
    const add = (to, geo, mat) => {
      if (!geo) return;
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = shadows;
      to.add(m);
    };
    add(body, parts.skin, mats.skin);
    add(body, parts.top, mats.top);
    add(body, parts.bottom, mats.bottom);
    add(headGroup, parts.head.skin, mats.skin);
    add(headGroup, parts.head.hair, mats.hair);
    add(headGroup, parts.head.dark, mats.dark);
    for (const e of parts.head.eyes) {
      const eye = GAME.Eyes.make(e.r, eyeOpts);
      eye.position.copy(e.pos);
      headGroup.add(eye);
    }
    headGroup.position.set(...parts.headAt);
    body.add(headGroup);
    // articulaciones: hombro, codo, cadera y rodilla
    const limbs = (parts.limbs || []).map((l) => {
      const joint = (parent, at, from) => {
        const g = new THREE.Group();
        g.position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
        parent.add(g);
        return g;
      };
      const arm = joint(body, l.shoulder, [0, 0, 0]), elbow = joint(arm, l.elbow, l.shoulder);
      const leg = joint(body, l.hip, [0, 0, 0]), knee = joint(leg, l.knee, l.hip);
      add(arm, l.upperArm, mats.top);
      add(elbow, l.foreArm, mats.skin);
      add(leg, l.thigh, mats.bottom);
      add(knee, l.shin, mats.bottom);
      add(knee, l.foot, mats.skin);
      return { arm, elbow, leg, knee };
    });
    return { body, head: headGroup, limbs };
  }

  return { child, adult, build, kit: { hand, limb, merge } };
})();
