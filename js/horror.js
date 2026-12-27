// La figura del borde de la piscina y la sombra del fondo.
window.GAME = window.GAME || {};

GAME.Horror = class {
  constructor(scene, physics, audio) {
    this.phys = physics;
    this.audio = audio;
    this.figure = this.buildFigure();
    this.figure.visible = false;
    this.shadow = this.buildShadow();
    scene.add(this.figure, this.shadow);
    this.timer = 30;
    this.seen = 0; this.life = 0;
    this.glitch = 0; this.flicker = 0; this.presence = 0;
    this.shadowTime = 0;
    this.introDone = false;
  }

  buildFigure() {
    const g = new THREE.Group();
    const std = (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness });
    // un hombre corriente: camisa sucia, pantalón de trabajo
    const mats = {
      skin: std(0x8d6a58, 0.6), top: std(0x3d3a30, 0.9), bottom: std(0x1c1a17, 0.92),
      hair: std(0x1a120c, 0.6), dark: std(0x4a2420, 0.5)
    };
    const { body, head, limbs } = GAME.Human.build(GAME.Human.adult(), mats, { white: 0xaaa59c, color: 0x3a2414, iris: 0.5, glow: 0.55 });
    head.rotation.z = 0.04;
    // boca entreabierta, del tamaño de la de cualquiera
    const mouth = new THREE.Group();
    const inside = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshBasicMaterial({ color: 0x140303 }));
    inside.scale.set(0.027, 0.013, 0.007);
    const ivory = std(0xb4a684, 0.35);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.0045, 0.003), ivory);
    upper.position.set(0, 0.0065, 0.0065);
    const lower = upper.clone();
    lower.position.y = -0.0075;
    mouth.add(inside, upper, lower);
    mouth.position.set(0, -0.089, 0.133);
    mouth.visible = false;
    head.add(mouth);
    g.add(body);
    g.scale.setScalar(0.89);
    g.rotation.order = 'YXZ';
    g.userData = { head, limbs, mouth };
    return g;
  }

  // deja al hombre de pie y quieto
  relax() {
    const { head, limbs, mouth } = this.figure.userData;
    this.figure.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0.04);
    for (const l of limbs) { l.arm.rotation.x = l.elbow.rotation.x = l.leg.rotation.x = l.knee.rotation.x = 0; }
    mouth.visible = false;
  }
  buildShadow() {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.93 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), mat);
    body.scale.set(0.8, 0.45, 2.6);
    g.add(body);
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.22, 3.4, 8), mat);
      arm.position.set(s * 1.1, -0.1, 0.9);
      arm.rotation.set(Math.PI / 2.3, 0, s * 0.7);
      g.add(arm);
    }
    g.visible = false;
    return g;
  }

  lineOfSight(a, b) {
    const d = new THREE.Vector3().subVectors(b, a);
    const n = Math.ceil(d.length() / 0.45);
    for (let i = 1; i < n; i++) {
      const x = a.x + d.x * i / n, y = a.y + d.y * i / n, z = a.z + d.z * i / n;
      if (this.phys.blocked(x, z, 0.02, y - 0.02, y + 0.02)) return false;
    }
    return true;
  }

  // busca un sitio lejano desde el que se le vea; mejor de reojo que delante de tus narices
  trySpawn(player, camera) {
    const view = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const base = Math.atan2(view.z, view.x);
    let best = null, score = -Infinity;
    for (let i = 0; i < 90; i++) {
      const off = (Math.random() - 0.5) * Math.PI * 2;
      const d = 9 + Math.random() * 24;
      const x = player.pos.x + Math.cos(base + off) * d, z = player.pos.z + Math.sin(base + off) * d;
      this.phys.key = '';
      const y = this.phys.ground(x, z, 0.3, 0.8);
      if (y < -1.3 || this.phys.blocked(x, z, 0.4, y + 0.05, y + 2.1)) continue;
      if (!this.lineOfSight(camera.position, new THREE.Vector3(x, y + 1.7, z))) continue;
      const side = Math.abs(off);
      const s = d + (side > 0.6 && side < 1.9 ? 14 : side <= 0.6 ? 6 : 0);
      if (s > score) { score = s; best = [x, y, z]; }
    }
    if (!best) return false;
    this.figure.position.set(...best);
    this.figure.visible = true;
    this.hidden = 0;
    return true;
  }

  // desaparece de donde estaba; volverá a aparecer más lejos
  vanish(intensity, delay) {
    this.figure.visible = false;
    this.timer = delay;
    this.glitch = Math.max(this.glitch, intensity);
    if (intensity > 0.3) { this.flicker = 0.9; if (this.audio) this.audio.stinger(); }
  }

  reset(delay = 3) {
    this.figure.visible = false;
    this.relax();
    this.shadow.visible = false;
    this.timer = delay;
    this.presence = 0;
  }

  update(dt, player, camera, zone) {
    this.glitch = Math.max(0, this.glitch - dt * 0.9);
    this.flicker = Math.max(0, this.flicker - dt);
    let presence = 0;

    // primera visita a la fosa: alguien ya estaba de pie junto a la escalerilla
    if (!this.introDone && zone.id === 'abismo' && Math.hypot(player.pos.x - 131.8, player.pos.z - 95.8) > 9) {
      this.introDone = true;
      this.figure.position.set(131.8, 0.35, 95.8);
      this.figure.visible = true;
      this.hidden = -6;
    }

    if (this.figure.visible) {
      const f = this.figure.position;
      const head = new THREE.Vector3(f.x, f.y + 1.7, f.z);
      const to = head.clone().sub(camera.position);
      const dist = to.length(), flat = Math.hypot(to.x, to.z);
      const view = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      const sight = this.lineOfSight(camera.position, head);
      const looking = sight && view.dot(to.normalize()) > 0.86;
      // siempre de cara a ti
      this.figure.rotation.y = Math.atan2(player.pos.x - f.x, player.pos.z - f.z);
      if (looking) this.glitch = Math.max(this.glitch, Math.max(0, 1 - dist / 30) * 0.22);
      presence = Math.max(0, 1 - dist / 30) * 0.6;
      this.hidden = sight ? Math.min(0, this.hidden) + (this.hidden < 0 ? dt : 0) : this.hidden + dt;
      // nunca deja que te acerques
      if (flat < 8) this.vanish(0.8, 0.7);
      // si lo pierdes de vista, se busca otro sitio desde donde verte
      else if ((this.hidden > 2.5 || flat > 40) && !looking) this.vanish(0, 0.2);
    } else {
      this.timer -= dt;
      if (this.timer <= 0 && !player.under && !this.trySpawn(player, camera)) this.timer = 1;
    }
    // sombra que cruza bajo el agua en las zonas profundas
    const deep = zone.depth <= -5;
    if (!this.shadow.visible && deep && player.under && Math.random() < dt * 0.12) {
      this.shadow.visible = true;
      this.shadowTime = 0;
      const [x0, z0, x1, z1] = zone.rect;
      this.shadowCenter = new THREE.Vector3((x0 + x1) / 2, Math.max(zone.depth + 3, player.pos.y - 4), (z0 + z1) / 2);
      this.audio.tone({ freq: 70, to: 38, dur: 5, vol: 0.4, type: 'sawtooth', attack: 1.5 });
    }
    if (this.shadow.visible) {
      this.shadowTime += dt;
      const a = this.shadowTime * 0.55, c = this.shadowCenter;
      this.shadow.position.set(c.x + Math.cos(a) * 6, c.y + Math.sin(a * 2) * 0.5, c.z + Math.sin(a) * 6);
      this.shadow.rotation.y = -a;
      presence = Math.max(presence, 0.6);
      if (this.shadowTime > 11 || !player.under) this.shadow.visible = false;
    }
    this.presence = presence;
  }
};
