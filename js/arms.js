// Brazos en primera persona: braza, crol y sostenerse a flote.
window.GAME = window.GAME || {};

GAME.Arms = class {
  constructor(scene, camera) {
    this.cam = camera;
    this.upper = 0.3; this.fore = 0.29;
    const { hand, limb, merge } = GAME.Human.kit;
    this.skin = new THREE.MeshStandardMaterial({ color: 0xb49486, roughness: 0.38 });
    this.cloth = new THREE.MeshStandardMaterial({ color: 0x5d6663, roughness: 0.55 });
    this.group = new THREE.Group();
    this.show = 0;
    this.weights = { breast: 0, crawl: 0, tread: 1 };
    this.clock = 0;
    this.sides = [-1, 1].map((s) => {
      // los segmentos se modelan a lo largo de -z
      const upperGeo = limb([[0, 0, 0], [0, 0, -0.14], [0, 0, -this.upper]], [0.062, 0.052, 0.04], 16, 12);
      const foreGeo = limb([[0, 0, 0], [0, 0, -0.09], [0, 0, -this.fore]], [0.038, 0.043, 0.026], 16, 18);
      const handGeo = merge(hand([0, 0, 0], -s, 1.18, true));
      handGeo.rotateX(Math.PI / 2);
      handGeo.rotateZ(-s * Math.PI / 2);
      const make = (geo, mat) => {
        const m = new THREE.Mesh(geo, mat);
        m.frustumCulled = false;
        this.group.add(m);
        return m;
      };
      return {
        s, upper: make(upperGeo, this.cloth), fore: make(foreGeo, this.skin), hand: make(handGeo, this.skin),
        at: new THREE.Vector3(), world: new THREE.Vector3(), wasUnder: true
      };
    });
    this.group.visible = false;
    scene.add(this.group);
  }

  // posición de la muñeca en el espacio de la cámara
  pose(mode, s, phase, t, out) {
    const path = (keys, p) => {
      const n = keys.length, f = (((p % 1) + 1) % 1) * n, i = Math.floor(f), k = f - i;
      const a = keys[(i + n - 1) % n], b = keys[i % n], c = keys[(i + 1) % n], d = keys[(i + 2) % n];
      const spline = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * k + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * k * k + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * k * k * k);
      return out.set(spline(0) * s, spline(1), spline(2));
    };
    if (mode === 'breast') {
      // estirar, abrir, recoger al pecho
      return path([[0.09, -0.27, -0.56], [0.07, -0.24, -0.6], [0.24, -0.27, -0.55], [0.43, -0.35, -0.38], [0.3, -0.46, -0.24], [0.08, -0.42, -0.27]], phase);
    }
    if (mode === 'crawl') {
      return path([[0.17, -0.22, -0.63], [0.15, -0.42, -0.48], [0.18, -0.6, -0.2], [0.33, -0.48, -0.08], [0.45, -0.14, -0.27], [0.3, -0.1, -0.52]], phase + (s > 0 ? 0.5 : 0));
    }
    return out.set(s * (0.31 + Math.sin(t * 2.6) * 0.11), -0.42 + Math.sin(t * 5.2) * 0.022, -0.4 + Math.sin(t * 2.6 + 1.9) * 0.06);
  }

  update(dt, player, ambient, onBreak) {
    this.clock += dt;
    this.show += ((player.swimming ? 1 : 0) - this.show) * Math.min(1, dt * 6);
    this.group.visible = this.show > 0.02;
    if (!this.group.visible) return;
    this.skin.emissive.copy(ambient).multiply(this.skin.color).multiplyScalar(0.75);
    this.cloth.emissive.copy(ambient).multiply(this.cloth.color).multiplyScalar(0.75);

    const mode = player.stroke.mode, w = this.weights;
    for (const k in w) w[k] += ((k === mode ? 1 : 0) - w[k]) * Math.min(1, dt * 5);
    const total = w.breast + w.crawl + w.tread;
    const tmp = this.tmp || (this.tmp = new THREE.Vector3());
    const fwd = this.axis || (this.axis = new THREE.Vector3(0, 0, -1));
    this.cam.updateMatrixWorld();

    for (const side of this.sides) {
      const { s } = side, target = side.at.set(0, 0, 0);
      for (const k in w) target.addScaledVector(this.pose(k, s, player.stroke.phase, this.clock, tmp), w[k] / total);
      // con una pared delante, los brazos se recogen
      target.z *= 1 - player.blockedAhead * 0.45;
      target.y -= (1 - this.show) * 0.6;

      const shoulder = new THREE.Vector3(s * 0.21, -0.34 - (1 - this.show) * 0.4, 0.02);
      const to = target.clone().sub(shoulder);
      const dist = Math.min(this.upper + this.fore - 0.005, Math.max(0.12, to.length()));
      to.normalize();
      const wrist = shoulder.clone().addScaledVector(to, dist);
      // cinemática inversa: el codo se abre hacia fuera y abajo
      const along = (this.upper * this.upper - this.fore * this.fore + dist * dist) / (2 * dist);
      const out = Math.sqrt(Math.max(0, this.upper * this.upper - along * along));
      const pole = new THREE.Vector3(s, -0.7, 0.15);
      pole.addScaledVector(to, -pole.dot(to)).normalize();
      const elbow = shoulder.clone().addScaledVector(to, along).addScaledVector(pole, out);

      side.upper.position.copy(shoulder);
      side.upper.quaternion.setFromUnitVectors(fwd, elbow.clone().sub(shoulder).normalize());
      side.fore.position.copy(elbow);
      const foreDir = wrist.clone().sub(elbow).normalize();
      side.fore.quaternion.setFromUnitVectors(fwd, foreDir);
      side.hand.position.copy(wrist);
      side.hand.quaternion.setFromUnitVectors(fwd, foreDir.lerp(fwd, 0.55).normalize());

      // aviso cuando una mano rompe la superficie
      side.world.copy(wrist).addScaledVector(fwd, 0.08).applyMatrix4(this.cam.matrixWorld);
      const under = side.world.y < 0;
      if (under !== side.wasUnder) onBreak(side.world, under);
      side.wasUnder = under;
    }
    this.group.position.copy(this.cam.position);
    this.group.quaternion.copy(this.cam.quaternion);
  }
};
