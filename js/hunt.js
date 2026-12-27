// El caníbal: en el último lugar sin mirar sale a por ti. Se puede huir corriendo o metiéndose en una piscina.
window.GAME = window.GAME || {};

GAME.Hunt = class {
  constructor(horror, physics, camera, audio, player) {
    this.horror = horror;
    this.cam = camera;
    this.audio = audio;
    this.player = player;
    this.nav = GAME.Hunt.nav || (GAME.Hunt.nav = new GAME.Nav(physics));
    this.figure = horror.figure;
    const rig = this.figure.userData;
    this.head = rig.head; this.limbs = rig.limbs; this.mouth = rig.mouth;

    this.mode = 'chase';
    this.t = 0; this.time = 0; this.plan = 0; this.stride = 0; this.said = false;
    this.path = []; this.step = 0;

    // aparece a unos metros y a la vista, donde se pueda llegar hasta ti andando
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.lost = 0;
    this.appear(true);
    horror.shadow.visible = false;
    horror.flicker = 1.2;
    audio.stinger();
    this.place(0, 0);
  }

  inPool() { return this.player.swimming || this.player.pos.y < -0.6; }

  // se coloca en la parte seca donde estás tú: al principio a la vista, después sin que lo veas
  appear(visible) {
    const p = this.player.pos, eye = this.cam.position;
    const near = this.nav.nearest(p.x, p.z, p.y);
    if (!near) return false;
    const around = this.nav.search(near, null, 9000, 22).all;
    const view = new THREE.Vector3(0, 0, -1).applyQuaternion(this.cam.quaternion);
    let pick = null, score = -Infinity;
    for (let k = 0; k < around.length; k += 3) {
      const n = around[k];
      const d = Math.hypot(n.x - p.x, n.z - p.z);
      if (d < 7) continue;
      const head = new THREE.Vector3(n.x, n.y + 1.7, n.z);
      const seen = this.horror.lineOfSight(eye, head);
      const ahead = view.dot(head.sub(eye).normalize()) > 0.4;
      const s = visible ? Math.min(d, 16) + (seen ? (ahead ? 40 : 15) : 0) : -Math.abs(d - 14) - (seen ? (ahead ? 60 : 15) : 0);
      if (s > score) { score = s; pick = n; }
    }
    if (!pick) { if (!visible) return false; pick = around[around.length - 1] || near; }
    this.pos.set(pick.x, pick.y, pick.z);
    this.yaw = Math.atan2(p.x - pick.x, p.z - pick.z);
    this.path = []; this.step = 0; this.plan = 0;
    return true;
  }

  goTo(x, y, z) {
    const start = this.nav.nearest(this.pos.x, this.pos.z, this.pos.y);
    if (!start) return false;
    const r = this.nav.search(start, { x, y, z });
    this.path = r.path; this.step = 0;
    return r.found;
  }

  // avanza por el camino; devuelve false cuando ya no queda
  walk(dt, speed) {
    let left = speed * dt, moved = 0;
    while (left > 0 && this.step < this.path.length) {
      const n = this.path[this.step];
      const dx = n.x - this.pos.x, dz = n.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d <= left) {
        this.pos.x = n.x; this.pos.z = n.z; left -= d; moved += d; this.step++;
      } else {
        this.pos.x += dx / d * left; this.pos.z += dz / d * left; moved += left; left = 0;
      }
      this.pos.y += (n.y - this.pos.y) * Math.min(1, dt * 12);
      if (d > 0.05) {
        const want = Math.atan2(dx, dz);
        this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * Math.min(1, dt * 10);
      }
    }
    return moved > 0.001;
  }

  face(dt) {
    const want = Math.atan2(this.player.pos.x - this.pos.x, this.player.pos.z - this.pos.z);
    this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * Math.min(1, dt * 5);
  }

  // coloca la figura y mueve piernas y brazos según lo deprisa que va
  place(dt, speed) {
    const run = Math.min(1, speed / 4.3), moving = speed > 0 ? 1 : 0;
    this.stride += dt * speed * 2.3;
    const a = this.stride, f = this.figure;
    f.visible = true;
    f.rotation.set(run * 0.22, this.yaw, 0, 'YXZ');
    f.position.set(this.pos.x, this.pos.y + Math.abs(Math.cos(a)) * 0.06 * run, this.pos.z);
    this.limbs.forEach((l, i) => {
      const s = i % 2 ? -1 : 1; // los pares son el lado izquierdo
      const swing = Math.sin(a) * s;
      l.leg.rotation.x = -swing * (0.35 + run * 0.5) * moving;
      l.knee.rotation.x = Math.max(0, Math.cos(a) * s) * (0.5 + run * 0.9) * moving;
      l.arm.rotation.x = swing * (0.25 + run * 0.6) * moving;
      l.elbow.rotation.x = -(0.12 + run * 1.1);
    });
    this.head.rotation.set(-run * 0.18, 0, this.mode === 'watch' ? 0.22 : 0.04);
    this.mouth.visible = false;
  }

  flatDistance() { return Math.hypot(this.player.pos.x - this.pos.x, this.player.pos.z - this.pos.z); }

  // devuelve { mode, glitch, presence, red, black, done, say }
  update(dt) {
    this.time += dt;
    if (this.mode === 'eat') return this.eat(dt);
    const p = this.player.pos, dist = this.flatDistance(), pool = this.inPool();
    let speed = 0, say = null;
    this.plan -= dt;

    if (this.mode === 'chase') {
      if (pool) { this.mode = 'watch'; this.t = 0; this.plan = 0; }
      else if (this.time > 1.2) {                 // un instante de ventaja
        if (this.plan <= 0) {
          this.plan = dist > 30 ? 1.2 : 0.4;
          this.reachable = this.goTo(p.x, p.y, p.z);
        }
        speed = 4.3;                              // más que andando, menos que corriendo
        const moved = this.walk(dt, speed);
        if (dist < 3 && Math.abs(p.y - this.pos.y) < 1.2) {   // el último tramo, directo a por ti
          const k = Math.min(dist, speed * dt) / (dist || 1);
          if (this.horror.lineOfSight(new THREE.Vector3(this.pos.x, this.pos.y + 1, this.pos.z), new THREE.Vector3(p.x, p.y + 1, p.z))) {
            this.pos.x += (p.x - this.pos.x) * k; this.pos.z += (p.z - this.pos.z) * k;
            this.face(dt);
          }
        } else if (!moved) { speed = 0; this.face(dt); }
        // si desde donde está no hay camino en seco (o se ha quedado muy atrás), rodea y sale por otro lado
        this.lost = !this.reachable || dist > 35 ? this.lost + dt : 0;
        if (this.lost > 2.5) {
          const seen = this.horror.lineOfSight(this.cam.position, new THREE.Vector3(this.pos.x, this.pos.y + 1.7, this.pos.z));
          if (!seen || this.lost > 6) { if (this.appear(false)) this.lost = 0; }
        }
        // si ni así tiene por dónde, se cansa
        if (this.lost > 14) this.leave();
      } else this.face(dt);
      if (this.time > 7 && !this.said) { this.said = true; say = '...no se mete en el agua.'; }
      if (!pool && dist < 0.95 && Math.abs(p.y - this.pos.y) < 1.5) return this.startEating();
    } else if (this.mode === 'watch') {
      // se acerca al borde y te mira; no se moja
      if (!pool) { this.mode = 'chase'; this.plan = 0; }
      else {
        if (this.plan <= 0) { this.plan = 1.5; this.goTo(p.x, 0, p.z); }
        speed = this.walk(dt, 2.4) ? 2.4 : 0;
        if (!speed) this.face(dt);
        this.t += speed ? dt * 0.4 : dt;
        if (this.t > 9) this.leave();
      }
    } else if (this.mode === 'leave') {
      this.t += dt;
      speed = this.walk(dt, 2.1) ? 2.1 : 0;
      const seen = this.horror.lineOfSight(this.cam.position, new THREE.Vector3(this.pos.x, this.pos.y + 1.7, this.pos.z));
      if (this.t > 12 || (this.t > 2 && (!speed || (!seen && dist > 12)))) return { mode: 'gone', done: true, glitch: 0.3, presence: 0, say: 'Se ha ido. De momento.' };
    }

    this.place(dt, speed);
    this.footsteps(dt, speed);
    const close = Math.max(0, 1 - dist / 18);
    return { mode: this.mode, glitch: close * close * 0.35, presence: this.mode === 'leave' ? 0.2 : 0.35 + close * 0.65, say };
  }

  // se da la vuelta y se marcha lo más lejos de ti que pueda
  leave() {
    this.mode = 'leave';
    this.t = 0;
    const start = this.nav.nearest(this.pos.x, this.pos.z, this.pos.y);
    const around = this.nav.search(start, null, 12000, 30).all;
    const p = this.player.pos;
    let far = start;
    for (const n of around) if (Math.hypot(n.x - p.x, n.z - p.z) > Math.hypot(far.x - p.x, far.z - p.z)) far = n;
    const path = [];
    for (let n = far; n; n = n.prev) path.push(n);
    this.path = path.reverse(); this.step = 0;
  }

  footsteps(dt, speed) {
    this.beat = (this.beat || 0) - dt * speed;
    if (speed <= 0 || this.beat > 0) return;
    this.beat = 1.4;
    this.audio.footfall({ x: this.pos.x, y: this.pos.y + 0.1, z: this.pos.z }, this.mode === 'chase');
  }

  // ---------- si te alcanza ----------
  startEating() {
    this.mode = 'eat';
    this.t = 0;
    this.bites = 0;
    this.start = this.cam.position.clone();
    this.floorY = this.player.pos.y;
    this.dir = new THREE.Vector3(this.pos.x - this.player.pos.x, 0, this.pos.z - this.player.pos.z);
    if (this.dir.lengthSq() < 0.01) this.dir.set(0, 0, -1).applyQuaternion(this.cam.quaternion).setY(0);
    this.dir.normalize();
    this.look = this.cam.quaternion.clone();
    this.audio.grab();
    return this.eat(0);
  }

  // te sujeta, te tira al suelo y muerde: un hombre, con boca de hombre
  eat(dt) {
    this.t += dt;
    const t = this.t, cam = this.cam, f = this.figure;
    const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
    const fall = smooth(0.5, 1.3, t);
    // un mordisco cada 0,85 s: baja hasta tu cuello y vuelve a levantar la cara
    const phase = t > 1.6 && t < 5.8 ? ((t - 1.6) % 0.85) / 0.85 : 0;
    const down = smooth(0.12, 0.3, phase) * (1 - smooth(0.55, 0.9, phase));
    const number = t > 1.6 && t < 5.8 ? Math.floor((t - 1.6) / 0.85) + 1 : 0;
    if (number > this.bites && phase > 0.28) { this.bites = number; this.audio.bite(); }
    const jolt = down * smooth(0.25, 0.32, phase) * (1 - smooth(0.32, 0.5, phase));

    cam.position.copy(this.start);
    cam.position.y += (this.floorY + 0.22 - this.start.y) * fall;
    cam.position.x += Math.sin(t * 53) * 0.025 * jolt;
    cam.position.y += Math.sin(t * 71) * 0.025 * jolt;

    // dónde queda su boca respecto a tus ojos
    const face = cam.position.clone().addScaledVector(this.dir, 0.6 * (1 - fall) + (0.55 - down * 0.14) * fall);
    face.y += fall * (0.62 - down * 0.4) - (1 - fall) * 0.05;

    f.visible = true;
    f.rotation.set(0.15 + fall * 0.55 + down * 0.3, Math.atan2(-this.dir.x, -this.dir.z), 0, 'YXZ');
    this.head.rotation.set(-fall * 0.25 + down * 0.15, down * 0.3, 0.1 + down * 0.25);
    for (const l of this.limbs) {
      l.arm.rotation.x = -1.35 + fall * 0.5;
      l.elbow.rotation.x = -0.5;
      l.leg.rotation.x = -fall * 1.5;
      l.knee.rotation.x = fall * 2.1;
    }
    this.mouth.visible = phase < 0.3 || phase > 0.6;
    f.position.set(0, 0, 0);
    f.updateMatrixWorld(true);
    const at = this.mouth.getWorldPosition(new THREE.Vector3());
    f.position.copy(face).sub(at);
    f.updateMatrixWorld(true);

    // miras su cara; cuando baja a morder ya no alcanzas a verla entera
    const target = face.clone();
    target.y += down * 0.2 - 0.04;
    const m = new THREE.Matrix4().lookAt(cam.position, target, new THREE.Vector3(0, 1, 0));
    this.look.slerp(new THREE.Quaternion().setFromRotationMatrix(m), Math.min(1, dt * 9));
    cam.quaternion.copy(this.look);
    cam.updateMatrixWorld();

    const weak = smooth(2.4, 6.2, t);
    return {
      mode: 'eat', glitch: 0.08 + jolt * 0.2 + weak * 0.25, presence: 1,
      red: Math.min(0.55, jolt * 0.35 + weak * 0.3),
      black: smooth(5.2, 6.4, t),
      done: t > 8
    };
  }
};
