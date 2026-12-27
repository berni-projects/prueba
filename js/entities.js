// Presencias propias de cada nivel: el hombre de cara a la pared, los rostros y la criatura.
window.GAME = window.GAME || {};

GAME.Entities = class {
  constructor(zones, horror) {
    this.audio = null;
    this.glitch = 0;
    this.presence = 0;
    this.dark = 0;
    this.watchers = []; this.faces = []; this.creatures = [];
    for (const z of zones) {
      if (z.watcher) this.watchers.push(this.buildWatcher(z, horror));
      if (z.face) this.faces.push(this.buildFace(z, z.face, true));
      if (z.relief) this.faces.push(this.buildFace(z, z.relief, false));
      if (z.creature) this.creatures.push(this.buildCreature(z));
    }
  }

  buildWatcher(zone, horror) {
    const figure = horror.buildFigure();
    figure.position.set(...zone.watcher.pos);
    figure.rotation.y = 0; // mira hacia +z: la pared
    zone.group.add(figure);
    return { figure, zone, time: 0, gone: false };
  }

  // Máscara gigante en la pared, mirando hacia -z. Los iris te siguen.
  buildFace(zone, cfg, painted) {
    zone.palette.face = zone.palette.face || { kind: 'plaster', color: 0xc8ccc8 };
    const skin = zone.mat('face');
    const g = new THREE.Group();
    const geo = new THREE.SphereGeometry(1, 72, 56);
    const p = geo.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
    const bump = (d, x, y, z, w) => Math.exp(-d.distanceToSquared(c.set(x, y, z).normalize()) / w);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const d = v.clone().normalize();
      const k = 1 - 0.09 * bump(d, -0.36, 0.12, 1, 0.03) - 0.09 * bump(d, 0.36, 0.12, 1, 0.03)
        + 0.17 * bump(d, 0, -0.12, 1, 0.008) + 0.08 * bump(d, 0, 0.02, 1, 0.006)
        + 0.06 * bump(d, 0, -0.45, 1, 0.012) - 0.05 * bump(d, 0, -0.52, 1, 0.006) + 0.05 * bump(d, 0, -0.8, 1, 0.05);
      p.setXYZ(i, v.x * k * 0.82 * (d.y < -0.3 ? 1 + (d.y + 0.3) * 0.35 : 1), v.y * k * 1.15, v.z * k * 0.55);
    }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, skin));
    const basic = (color) => new THREE.MeshBasicMaterial({ color });
    for (const s of [-1, 1]) {
      const eye = GAME.Eyes.make(0.125, painted
        ? { white: 0xb8c0bc, color: 0x24485c, iris: 0.62, range: 0.7 }
        : { white: 0x9a9a8c, color: 0x2a241c, iris: 0.55, range: 0.7 });
      eye.position.set(s * 0.285, 0.135, 0.41);
      g.add(eye);
      for (const up of [true, false]) {
        const lid = new THREE.Mesh(new THREE.SphereGeometry(0.14, 32, 12, 0, Math.PI * 2, up ? 0 : Math.PI * 0.74, Math.PI * (up ? 0.29 : 0.26)), skin);
        lid.rotation.x = up ? 0.25 : -0.25;
        lid.position.copy(eye.position);
        g.add(lid);
      }
      if (painted) {
        const brow = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 8, 32, Math.PI * 0.6), basic(0x161c20));
        brow.position.set(s * 0.29, 0.14, 0.47);
        brow.rotation.z = Math.PI * 0.2;
        g.add(brow);
      }
    }
    g.position.set(...cfg.pos);
    g.scale.setScalar(cfg.scale);
    g.rotation.y = Math.PI;
    zone.group.add(g);
    return { group: g, zone, painted };
  }

  buildCreature(zone) {
    zone.palette.hide = zone.palette.hide || { kind: 'plastic', color: 0x1c2c30, rough: 0.45 };
    const hide = zone.mat('hide');
    const g = new THREE.Group();
    const add = (geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    const ball = new THREE.SphereGeometry(1, 32, 22);
    add(ball, hide, 0, 0.35, 0.2, 1.05, 0.62, 1.5);      // cráneo
    add(ball, hide, 0, 0.3, 1.9, 0.62, 0.3, 1.35);       // hocico
    const jaw = add(ball, hide, 0, -0.25, 1.6, 0.55, 0.2, 1.45);
    const tooth = new THREE.ConeGeometry(0.07, 0.34, 6);
    const ivory = new THREE.MeshStandardMaterial({ color: 0xcfcbb0, roughness: 0.4 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 9; i++) {
        const x = s * (0.54 - i * 0.035), z = 1.0 + i * 0.23;
        add(tooth, ivory, x, 0.09, z).rotation.x = Math.PI;
        add(tooth, ivory, x * 0.92, -0.13, z + 0.1);
      }
      const eye = GAME.Eyes.make(0.17, { white: 0xc8a018, color: 0xe06010, iris: 0.85, slit: true, glow: 1.8, yaw0: s * 0.8, range: 0.8 });
      eye.position.set(s * 0.72, 0.72, 0.85);
      g.add(eye);
    }
    for (let i = 1; i < 12; i++) {
      const r = 0.95 - i * 0.068;
      add(ball, hide, 0, 0.1 - i * 0.12, -i * 0.85, r, r * 0.7, r * 1.1);
      add(tooth, hide, 0, 0.1 - i * 0.12 + r * 0.75, -i * 0.85, 4, 1.8 - i * 0.1, 4);
    }
    g.scale.setScalar(1.9);
    g.position.set(...zone.creature.pos);
    g.rotation.y = Math.PI;
    zone.group.add(g);
    return { group: g, jaw, zone, home: new THREE.Vector3(...zone.creature.pos), cooldown: 0, warned: false };
  }

  reset() {
    for (const w of this.watchers) { w.gone = false; w.time = 0; w.figure.visible = true; w.figure.rotation.y = 0; }
    for (const c of this.creatures) { c.group.position.copy(c.home); c.cooldown = 4; c.warned = false; }
    this.dark = 0; this.glitch = 0;
  }

  update(dt, time, player, camera, zone, onCaught, say) {
    this.glitch = Math.max(0, this.glitch - dt * 0.7);
    this.dark = Math.max(0, this.dark - dt);
    let presence = 0;

    for (const w of this.watchers) {
      if (w.zone !== zone || w.gone) continue;
      const f = w.figure.position;
      const d = Math.hypot(player.pos.x - f.x, player.pos.z - f.z);
      presence = Math.max(presence, Math.max(0, 1 - d / 18));
      if (d < 6.5 || w.time > 0) {
        w.time += dt;
        const want = Math.atan2(player.pos.x - f.x, player.pos.z - f.z);
        const diff = Math.atan2(Math.sin(want - w.figure.rotation.y), Math.cos(want - w.figure.rotation.y));
        w.figure.rotation.y += diff * Math.min(1, dt * 0.9);
        if (w.time > 3) {
          w.gone = true;
          w.figure.visible = false;
          this.glitch = 1.2;
          this.dark = 3.5;
          if (this.audio) this.audio.stinger();
        }
      }
    }

    for (const face of this.faces) {
      if (face.zone !== zone) continue;
      presence = Math.max(presence, face.painted ? 0.45 : 0.35);
    }

    for (const c of this.creatures) {
      if (c.zone !== zone) continue;
      c.cooldown -= dt;
      const g = c.group, p = g.position;
      const [x0, z0, x1, z1] = c.zone.creature.pool;
      const inWater = player.pos.y < -0.5 && player.pos.x > x0 - 2 && player.pos.x < x1 + 2 && player.pos.z > z0 - 2 && player.pos.z < z1 + 2;
      let tx, ty, tz, speed;
      if (inWater && c.cooldown <= 0) {
        if (!c.warned) { c.warned = true; say('TE HA OÍDO. Sal del agua.', 3); if (this.audio) this.audio.tone({ freq: 90, to: 40, dur: 3, vol: 0.5, type: 'sawtooth', attack: 0.6 }); }
        tx = player.pos.x; ty = player.pos.y + 0.5; tz = player.pos.z; speed = 2.05;
      } else {
        c.warned = false;
        // asoma la cabeza y vigila desde el fondo del estanque
        tx = c.home.x + Math.sin(time * 0.21) * 2.5;
        ty = c.home.y + Math.sin(time * 0.5) * 0.35;
        tz = c.home.z + Math.cos(time * 0.17) * 1.8;
        speed = 1.4;
      }
      const dx = tx - p.x, dy = ty - p.y, dz = tz - p.z, d = Math.hypot(dx, dy, dz);
      if (d > 0.1) {
        const step = Math.min(d, speed * dt) / d;
        p.set(Math.max(x0, Math.min(x1, p.x + dx * step)), p.y + dy * step, Math.max(z0, Math.min(z1, p.z + dz * step)));
      }
      const want = Math.atan2(player.pos.x - p.x, player.pos.z - p.z);
      const diff = Math.atan2(Math.sin(want - g.rotation.y), Math.cos(want - g.rotation.y));
      g.rotation.y += diff * Math.min(1, dt * 1.4);
      c.jaw.position.y = -0.25 - (inWater ? 0.25 + Math.sin(time * 7) * 0.15 : Math.max(0, Math.sin(time * 0.8)) * 0.1);
      const near = Math.hypot(player.pos.x - p.x, player.pos.z - p.z);
      presence = Math.max(presence, Math.max(0.3, 1 - near / 14));
      if (inWater && c.cooldown <= 0 && near < 2.2 && Math.abs(player.pos.y + 0.5 - p.y) < 2) {
        c.cooldown = 6;
        this.glitch = 1.4;
        if (this.audio) this.audio.stinger();
        onCaught('LA CRIATURA TE ARRASTRÓ. La cinta retrocede.');
      }
    }
    this.presence = presence;
  }
};
