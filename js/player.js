// Movimiento en primera persona: caminar, vadear, nadar y bucear.
window.GAME = window.GAME || {};

GAME.Player = class {
  constructor(physics, camera) {
    this.phys = physics;
    this.cam = camera;
    this.pos = new THREE.Vector3();   // pies
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.keys = {};
    this.radius = 0.34;
    this.swimming = false; this.under = false; this.grounded = false;
    this.air = 25; this.maxAir = 25;
    this.crouch = 0; this.bob = 0; this.camOffset = 0; this.roll = 0;
    this.stepDist = 0; this.rippleTime = 0; this.bubbleTime = 0;
    this.events = {};
    this.stroke = { phase: 0, mode: 'tread', pulse: 0 };
    this.blockedAhead = 0; this.clock = 0;
  }

  teleport(x, y, z, yaw = this.yaw, pitch = 0) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = pitch;
    this.air = this.maxAir; this.camOffset = 0; this.drag = 0;
    this.stroke.phase = 0; this.stroke.pulse = 0; this.stroke.mode = 'tread';
    this.phys.key = '';
  }

  emit(name, arg) { if (this.events[name]) this.events[name](arg); }

  get height() { return 1.75 - this.crouch * 0.7; }
  get eye() { return 1.62 - this.crouch * 0.7; }

  // Cuánto puede subir de un paso: desde el agua se puede trepar al borde
  maxStep() {
    if (this.pos.y >= -0.05) return 0.45;
    if (this.swimming) return this.pos.y > -1.9 ? Math.min(2.3, 0.6 - this.pos.y) : 0.35;
    return Math.min(1.75, 0.55 - this.pos.y);
  }

  moveAxis(dx, dz) {
    const nx = this.pos.x + dx, nz = this.pos.z + dz, y = this.pos.y, r = this.radius;
    const step = this.maxStep();
    const h = this.swimming ? 1.0 : this.height;
    if (!this.phys.blocked(nx, nz, r, y + 0.02, y + h)) { this.pos.x = nx; this.pos.z = nz; return true; }
    // intentar subir el escalón
    const top = this.phys.ground(nx, nz, r, y + step);
    if (top > y && !this.phys.blocked(nx, nz, r, top + 0.02, top + h)) {
      this.camOffset -= top - y;
      this.pos.set(nx, top, nz);
      if (this.vel.y < 0) this.vel.y = 0;
      return true;
    }
    return false;
  }

  update(dt) {
    const k = this.keys;
    const fwd = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    const side = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    const fast = k.ShiftLeft || k.ShiftRight;
    const down = k.KeyC || k.KeyQ;
    const floor = this.phys.ground(this.pos.x, this.pos.z, this.radius * 0.8, this.pos.y + 0.3);
    const submerged = -this.pos.y;   // profundidad de los pies

    this.drag = Math.max(0, (this.drag || 0) - dt);
    const wasSwimming = this.swimming;
    if (!this.swimming && submerged > 1.32 && floor < -1.36) this.swimming = true;
    else if (this.swimming && (submerged < 1.15 || (floor > -1.25 && this.pos.y - floor < 0.12))) this.swimming = false;
    if (this.swimming && !wasSwimming) { this.vel.y *= 0.7; this.stroke.phase = 0; }
    if (!this.swimming && wasSwimming) this.emit('exit');
    this.clock += dt;

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wish = new THREE.Vector3();

    if (this.swimming) {
      this.crouch += (0 - this.crouch) * Math.min(1, dt * 6);
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      wish.set(-sin * cp * fwd + cos * side, sp * fwd, -cos * cp * fwd - sin * side);
      if (k.Space) wish.y += 1;
      if (down) wish.y -= 1;
      if (wish.lengthSq() > 1) wish.normalize();
      // brazada: el empuje llega al tirar del agua y entre brazadas el cuerpo se desliza
      const st = this.stroke, moving = wish.lengthSq() > 0.01;
      st.mode = moving ? (fast ? 'crawl' : 'breast') : 'tread';
      let thrust = 1;
      if (moving) {
        const before = st.phase;
        st.phase = (st.phase + dt * (fast ? 0.95 : 0.78)) % 1;
        if (fast) {
          st.pulse = Math.abs(Math.sin(st.phase * Math.PI * 2));
          thrust = 0.8 + 0.31 * st.pulse;
          if ((before < 0.5) !== (st.phase < 0.5)) this.emit('stroke', 'crawl');
        } else {
          st.pulse = st.phase > 0.2 && st.phase < 0.65 ? Math.sin(Math.PI * (st.phase - 0.2) / 0.45) : 0;
          thrust = 0.55 + 1.57 * st.pulse;
          if (before < 0.22 && st.phase >= 0.22) this.emit('stroke', 'breast');
        }
      } else st.pulse *= Math.max(0, 1 - dt * 4);
      const speed = fast ? 3.6 : 2.3;
      // el agua frena poco a poco
      const grip = Math.min(1, dt * (moving ? 1.3 + 2.2 * st.pulse : 1.5));
      this.vel.x += (wish.x * speed * thrust - this.vel.x) * grip;
      this.vel.z += (wish.z * speed * thrust - this.vel.z) * grip;
      const reach = this.phys.blocked(this.pos.x - sin * 0.42, this.pos.z - cos * 0.42, this.radius, this.pos.y + 1.0, this.pos.y + 1.6) ? 1 : 0;
      this.blockedAhead += (reach - this.blockedAhead) * Math.min(1, dt * 8);
      let vy = wish.y * speed * (0.6 + 0.4 * thrust);
      const surfaceFeet = -1.47;
      // flotación: cerca de la superficie el cuerpo se queda con la cabeza fuera
      if (!down && this.pos.y > surfaceFeet - 0.55 && wish.y > -0.35) {
        vy = (surfaceFeet + st.pulse * 0.05 - this.pos.y) * 3.2 + Math.sin(this.clock * 2.2) * (moving ? 0.03 : 0.09);
      } else if (!wish.y) vy = 0.22;
      this.vel.y += (vy - this.vel.y) * Math.min(1, dt * 3.5);
      if (this.drag > 0) this.vel.y = -1.3;
    } else {
      this.crouch += ((down ? 1 : 0) - this.crouch) * Math.min(1, dt * 9);
      if (!down && this.crouch > 0.05 && this.phys.blocked(this.pos.x, this.pos.z, this.radius, this.pos.y + 1.1, this.pos.y + 1.75)) this.crouch = 1;
      wish.set(-sin * fwd + cos * side, 0, -cos * fwd - sin * side);
      if (wish.lengthSq() > 1) wish.normalize();
      const wade = Math.min(1, Math.max(0, submerged / 1.2));
      const speed = (fast && !down ? 5.4 : 3.1) * (1 - 0.45 * wade) * (down ? 0.55 : 1);
      const grip = this.grounded ? 10 : 2.5;
      this.vel.x += (wish.x * speed - this.vel.x) * Math.min(1, dt * grip);
      this.vel.z += (wish.z * speed - this.vel.z) * Math.min(1, dt * grip);
      this.vel.y -= (submerged > 0.2 ? 6 : 14) * dt;
      if (submerged > 0.2) this.vel.y = Math.max(this.vel.y, -2.8);
      if (k.Space && this.grounded) { this.vel.y = submerged > 0.3 ? 3.2 : 4.6; this.grounded = false; }
    }

    // horizontal en subpasos para no atravesar muros
    const n = Math.max(1, Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / 0.15));
    for (let i = 0; i < n; i++) {
      if (!this.moveAxis(this.vel.x * dt / n, 0)) this.vel.x = 0;
      if (!this.moveAxis(0, this.vel.z * dt / n)) this.vel.z = 0;
    }

    // vertical
    const prevY = this.pos.y;
    let ny = this.pos.y + this.vel.y * dt;
    const g = this.phys.ground(this.pos.x, this.pos.z, this.radius * 0.8, Math.max(prevY, ny) + 0.05);
    this.grounded = false;
    if (ny <= g) { ny = g; this.vel.y = 0; this.grounded = true; }
    const headRoom = this.swimming ? 1.7 : this.height;
    const ceil = this.phys.ceiling(this.pos.x, this.pos.z, this.radius * 0.8, prevY + headRoom - 0.25);
    if (this.vel.y > 0 && ny + headRoom > ceil) { ny = ceil - headRoom; this.vel.y = 0; }
    this.pos.y = ny;
    if (this.pos.y < -40) this.pos.y = 0.5;

    this.effects(dt, prevY, fast);
    this.updateCamera(dt, side);
  }

  effects(dt, prevY, fast) {
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (prevY > -0.1 && this.pos.y <= -0.1 && this.vel.y < -2.2) {
      this.emit('splash', -this.vel.y);
    }
    if (!this.swimming && this.grounded && hs > 0.5) {
      this.stepDist += hs * dt;
      if (this.stepDist > (fast ? 1.9 : 1.35)) {
        this.stepDist = 0;
        this.emit('step', this.pos.y < -0.05 ? 'wet' : 'dry');
      }
    }
    this.rippleTime -= dt;
    if (this.pos.y < 0 && this.pos.y > -1.75 && this.rippleTime <= 0 && this.vel.length() > 0.4) {
      this.rippleTime = 0.33;
      this.emit('ripple', Math.min(1, hs * 0.3 + 0.2));
    }

    const eyeY = this.pos.y + this.eye;
    const wasUnder = this.under;
    this.under = eyeY + this.camOffset < 0.02;
    if (this.under !== wasUnder) {
      this.emit(this.under ? 'dive' : 'surface', this.air);
    }
    if (this.under) {
      this.air -= dt;
      this.bubbleTime -= dt;
      if (this.bubbleTime <= 0) { this.bubbleTime = 0.2 + Math.random() * 1.1; this.emit('bubble'); }
      if (this.air <= 0) { this.air = 0; this.emit('drown'); }
    } else this.air = Math.min(this.maxAir, this.air + dt * 12);
  }

  updateCamera(dt, side) {
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.camOffset += (0 - this.camOffset) * Math.min(1, dt * 7);
    let by = 0, bx = 0;
    let tip = 0, lean = 0;
    if (this.swimming) {
      const st = this.stroke, wave = Math.sin(st.phase * Math.PI * 2);
      this.bob += dt * 1.7;
      if (st.mode === 'crawl') { bx = wave * 0.045; lean = wave * 0.05; by = st.pulse * 0.02; }
      else if (st.mode === 'breast') { by = st.pulse * 0.075 - 0.02; tip = -st.pulse * 0.03; }
      else { by = Math.sin(this.bob * 2) * 0.028; bx = Math.sin(this.bob) * 0.022; lean = Math.sin(this.bob) * 0.012; }
    } else if (this.grounded && hs > 0.4) {
      this.bob += dt * hs * 2.3;
      by = Math.abs(Math.sin(this.bob)) * 0.055 - 0.028;
      bx = Math.cos(this.bob) * 0.028;
    }
    this.roll += ((-side * (this.swimming ? 0.05 : 0.008) + bx * 0.12 + lean) - this.roll) * Math.min(1, dt * 5);
    const t = performance.now() * 0.001;
    this.cam.position.set(
      this.pos.x + Math.cos(this.yaw) * bx,
      this.pos.y + this.eye + by + this.camOffset + Math.sin(t * 1.4) * 0.006,
      this.pos.z - Math.sin(this.yaw) * bx
    );
    // evitar que el ojo quede cortado justo en la línea del agua
    if (Math.abs(this.cam.position.y) < 0.11) this.cam.position.y = this.under ? -0.11 : 0.11;
    this.cam.rotation.set(this.pitch + tip, this.yaw, this.roll, 'YXZ');
  }
};
