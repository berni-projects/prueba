// Cuerpo sin vida: partículas unidas por articulaciones flojas, con flotación, arrastre y choques.
// La malla se deforma siguiendo las partículas.
window.GAME = window.GAME || {};

GAME.Ragdoll = (() => {
  const STEP = 1 / 90, G = 9.8;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // puntos del cuerpo en reposo (coordenadas del modelo)
  function restPoints(parts) {
    const j = parts.joints;
    return {
      pelvis: [0, 0.5, 0], chest: [0, 0.74, 0], head: [0, 1.04, 0.012], back: [0, 0.68, -0.1], front: [0, 0.68, 0.1],
      shL: [-0.112, 0.785, 0], shR: [0.112, 0.785, 0], hipL: [-0.072, 0.47, 0], hipR: [0.072, 0.47, 0],
      elL: j[0].elbow, elR: j[1].elbow, haL: j[0].wrist, haR: j[1].wrist,
      knL: [-0.078, 0.28, 0.012], knR: [0.078, 0.28, 0.012], ftL: [-0.082, 0.06, -0.01], ftR: [0.082, 0.06, -0.01]
    };
  }
  const RADIUS = { pelvis: 0.085, chest: 0.09, head: 0.11, back: 0.03, front: 0.03, shL: 0.05, shR: 0.05, hipL: 0.06, hipR: 0.06,
    elL: 0.035, elR: 0.035, haL: 0.035, haR: 0.035, knL: 0.045, knR: 0.045, ftL: 0.04, ftR: 0.04 };

  // huesos: [punto inicial, punto final]; el 0 es el tronco
  const BONES = [['pelvis', 'chest'], ['chest', 'head'], ['shL', 'elL'], ['elL', 'haL'], ['shR', 'elR'], ['elR', 'haR'],
    ['hipL', 'knL'], ['knL', 'ftL'], ['hipR', 'knR'], ['knR', 'ftR']];

  // reparte cada vértice entre los dos huesos más cercanos
  function skin(geo, rest, kind, dress) {
    if (geo.attributes.skinIndex) return;
    const p = geo.attributes.position, idx = new Uint16Array(p.count * 4), w = new Float32Array(p.count * 4);
    const segs = BONES.map(([a, b], i) => {
      const from = V(...rest[a]), to = V(...rest[b]);
      if (i === 3 || i === 5) to.addScaledVector(to.clone().sub(from).normalize(), 0.09); // la mano
      if (i === 0) to.y = 0.83;
      return new THREE.Line3(from, to);
    });
    const v = V(0, 0, 0), q = V(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const d = segs.map((s, k) => Math.max(0.004, s.closestPointToPoint(v, true, q).distanceTo(v) - (k === 0 ? 0.075 : 0)));
      // la falda y la camiseta van con el tronco; solo las mangas siguen al brazo
      if (kind === 'top') {
        const sleeve = Math.abs(v.x) > 0.115 && v.y > 0.66;
        for (let k = 1; k < d.length; k++) if (!(sleeve && k === (v.x < 0 ? 2 : 4))) d[k] = 99;
      } else if (dress && kind === 'bottom') for (let k = 1; k < d.length; k++) d[k] = 99;
      let a = 0, b = 1;
      if (d[b] < d[a]) { a = 1; b = 0; }
      for (let k = 2; k < d.length; k++) {
        if (d[k] < d[a]) { b = a; a = k; } else if (d[k] < d[b]) b = k;
      }
      const wa = Math.pow(d[a], -5), wb = Math.pow(d[b], -5);
      idx[i * 4] = a; idx[i * 4 + 1] = b;
      w[i * 4] = wa / (wa + wb); w[i * 4 + 1] = wb / (wa + wb);
    }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
  }

  class Ragdoll {
    constructor(rig, physics, sunk) {
      const { root, body, head, parts } = rig;
      this.phys = physics;
      this.body = body; this.headGroup = head;
      this.scale = root.scale.x;
      this.acc = 0;
      root.updateWorldMatrix(true, true);
      const rest = restPoints(parts);
      this.rest = rest;

      this.p = {};
      for (const k in rest) {
        const at = body.localToWorld(V(...rest[k]));
        let density = 0.975;                       // cabeza y miembros cuelgan
        if (['pelvis', 'chest', 'shL', 'shR', 'hipL', 'hipR'].includes(k)) density = 1.08; // el aire del pecho flota
        if (k === 'back') density = 1.4;           // y hace que quede boca abajo
        if (k === 'front') density = 0.8;
        if (sunk) density *= 0.93;                 // los del fondo ya tienen agua en los pulmones
        this.p[k] = { at, prev: at.clone(), r: RADIUS[k] * this.scale, density };
      }

      this.links = [];
      const link = (a, b, stiff = 1, min = false) => this.links.push({ a: this.p[a], b: this.p[b], len: this.p[a].at.distanceTo(this.p[b].at), stiff, min });
      const torso = ['pelvis', 'chest', 'shL', 'shR', 'hipL', 'hipR', 'back', 'front'];
      for (let i = 0; i < torso.length; i++) for (let j = i + 1; j < torso.length; j++) link(torso[i], torso[j]);
      // cuello blando
      link('chest', 'head'); link('shL', 'head', 0.06); link('shR', 'head', 0.06); link('front', 'head', 0.03); link('back', 'head', 0.03);
      for (const s of ['L', 'R']) {
        link('sh' + s, 'el' + s); link('el' + s, 'ha' + s);
        link('hip' + s, 'kn' + s); link('kn' + s, 'ft' + s);
        // topes: ni los codos ni las rodillas se doblan del todo, ni los miembros atraviesan el tronco
        const apart = (a, b, k) => this.links.push({ a: this.p[a], b: this.p[b], len: this.p[a].at.distanceTo(this.p[b].at) * k, stiff: 0.6, min: true });
        apart('sh' + s, 'ha' + s, 0.45); apart('hip' + s, 'ft' + s, 0.5); apart('chest', 'kn' + s, 0.55);
        apart('chest', 'el' + s, 0.75); apart('pelvis', 'ha' + s, 0.6); apart('head', 'ha' + s, 0.4);
        // los músculos flojos aún oponen algo de resistencia
        link('chest', 'kn' + s, 0.012); link('hip' + s, 'ft' + s, 0.008); link('chest', 'ha' + s, 0.002);
      }
      link('knL', 'knR', 0.5, true); link('ftL', 'ftR', 0.5, true);

      this.buildSkin(parts, rest);
      const h = V(...rest.head);
      this.headOffset = head.position.clone().sub(h);
      this.headRot = head.quaternion.clone();
      this.pose();
    }

    buildSkin(parts, rest) {
      const body = this.body;
      this.bones = BONES.map(([a]) => {
        const b = new THREE.Bone();
        b.position.set(...rest[a]);
        body.add(b);
        return b;
      });
      body.updateWorldMatrix(true, true);
      const skeleton = new THREE.Skeleton(this.bones);
      const dress = !parts.bottom;
      for (const mesh of body.children.filter(c => c.isMesh)) {
        const kind = mesh.geometry === parts.top ? 'top' : mesh.geometry === parts.bottom ? 'bottom' : 'skin';
        skin(mesh.geometry, rest, kind, dress);
        const s = new THREE.SkinnedMesh(mesh.geometry, mesh.material);
        s.castShadow = mesh.castShadow;
        s.receiveShadow = mesh.receiveShadow;
        s.frustumCulled = false;
        body.add(s);
        s.updateWorldMatrix(false, false);
        s.bind(skeleton, s.matrixWorld);
        body.remove(mesh);
      }
    }

    get center() { return this.p.chest.at; }

    // capsules: [{ x, z, y0, y1, r }] que empujan al cuerpo
    step(dt, time, capsules) {
      this.acc = Math.min(this.acc + dt, STEP * 5);
      let touched = 0;
      const list = Object.values(this.p);
      while (this.acc >= STEP) {
        this.acc -= STEP;
        for (const q of list) {
          const surface = Math.sin(time * 1.4 + q.at.x * 1.7 + q.at.z * 1.3) * 0.012;
          const wet = Math.min(1, Math.max(0, (surface - q.at.y + q.r) / (2 * q.r)));
          const drag = Math.exp(-(0.08 + wet * 2.3) * STEP);
          const vx = (q.at.x - q.prev.x) * drag, vy = (q.at.y - q.prev.y) * drag, vz = (q.at.z - q.prev.z) * drag;
          q.prev.copy(q.at);
          q.at.x += vx;
          q.at.y += vy + G * (q.density * wet - 1) * STEP * STEP;
          q.at.z += vz;
        }
        for (const c of capsules) for (const q of list) {
          const y = Math.min(c.y1, Math.max(c.y0, q.at.y));
          const dx = q.at.x - c.x, dy = q.at.y - y, dz = q.at.z - c.z;
          const d = Math.hypot(dx, dy, dz), min = c.r + q.r;
          if (d >= min || d < 1e-5) continue;
          // un cuerpo pesa: cede poco a poco
          const k = Math.min(0.012, (min - d) * 0.25) / d;
          q.at.x += dx * k; q.at.y += dy * k * 0.6; q.at.z += dz * k;
          touched = Math.max(touched, min - d);
        }
        for (let n = 0; n < 6; n++) {
          for (const l of this.links) {
            const a = l.a.at, b = l.b.at;
            const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
            const d = Math.hypot(dx, dy, dz) || 1e-5;
            if (l.min && d >= l.len) continue;
            const k = (d - l.len) / d * 0.5 * l.stiff;
            a.x += dx * k; a.y += dy * k; a.z += dz * k;
            b.x -= dx * k; b.y -= dy * k; b.z -= dz * k;
          }
        }
        for (const q of list) this.collide(q);
      }
      this.pose();
      return touched;
    }

    collide(q) {
      const ph = this.phys, r = q.r, at = q.at, prev = q.prev;
      // paredes y bordes
      if (ph.blocked(at.x, at.z, r * 0.8, at.y - r * 0.4, at.y + r * 0.4)) {
        const fx = ph.blocked(at.x, prev.z, r * 0.8, at.y - r * 0.4, at.y + r * 0.4);
        const fz = ph.blocked(prev.x, at.z, r * 0.8, at.y - r * 0.4, at.y + r * 0.4);
        if (fx || !fz) at.x = prev.x;
        if (fz || !fx) at.z = prev.z;
      }
      // suelo, con rozamiento
      const ground = ph.ground(at.x, at.z, r * 0.5, Math.max(at.y, prev.y) + 0.03);
      if (at.y - r < ground) {
        at.y = ground + r;
        prev.x += (at.x - prev.x) * 0.25;
        prev.z += (at.z - prev.z) * 0.25;
        prev.y = at.y;
      }
    }

    // coloca los huesos y la cabeza según las partículas
    pose() {
      const body = this.body, rest = this.rest;
      body.updateWorldMatrix(true, false);
      const inv = this.inv || (this.inv = new THREE.Matrix4());
      inv.copy(body.matrixWorld).invert();
      const local = {};
      for (const k in this.p) local[k] = this.p[k].at.clone().applyMatrix4(inv);
      const up = local.chest.clone().sub(local.pelvis).normalize();
      const right = local.shR.clone().sub(local.shL);
      right.addScaledVector(up, -right.dot(up)).normalize();
      const front = right.clone().cross(up);
      const torso = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, front));
      this.bones.forEach((bone, i) => {
        const [a, b] = BONES[i];
        bone.position.copy(local[a]);
        if (i === 0) { bone.quaternion.copy(torso); return; }
        // giro mínimo respecto al tronco para que el miembro no se retuerza
        const from = V(...rest[b]).sub(V(...rest[a])).normalize().applyQuaternion(torso);
        const to = local[b].clone().sub(local[a]).normalize();
        bone.quaternion.setFromUnitVectors(from, to).multiply(torso);
      });
      const neck = this.bones[1];
      this.headGroup.position.copy(V(...rest.head).sub(V(...rest.chest)).add(this.headOffset).applyQuaternion(neck.quaternion).add(neck.position));
      this.headGroup.quaternion.copy(neck.quaternion).multiply(this.headRot);
    }
  }

  // ¿roza algo de una cápsula a este cuerpo todavía quieto?
  Ragdoll.touches = (rig, capsules) => {
    const rest = restPoints(rig.parts), v = V(0, 0, 0), s = rig.root.scale.x;
    rig.root.updateWorldMatrix(true, true);
    for (const k in rest) {
      rig.body.localToWorld(v.set(...rest[k]));
      for (const c of capsules) {
        const y = Math.min(c.y1, Math.max(c.y0, v.y));
        if (Math.hypot(v.x - c.x, v.y - y, v.z - c.z) < c.r + RADIUS[k] * s) return true;
      }
    }
    return false;
  };

  return Ragdoll;
})();
