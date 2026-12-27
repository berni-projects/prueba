// Los niños ahogados: flotan boca abajo o esperan de pie en el fondo.
window.GAME = window.GAME || {};

GAME.Children = class {
  constructor(zones, physics) {
    this.phys = physics;
    this.zones = zones;
    this.list = [];
    this.audio = null;
    this.cooldown = 0;
    this.pullCooldown = 20;
    this.glitch = 0;
    this.presence = 0;
    this.met = false;
    this.populate();
    this.giants = zones.filter(z => z.giant).map(z => this.buildGiant(z));
  }

  materials(zone) {
    Object.assign(zone.palette, {
      kidSkin: { kind: 'plastic', color: 0xa3b4ad, rough: 0.38 },
      kidLip: { kind: 'plastic', color: 0x1c1626, rough: 0.2 },
      kidWeed: { kind: 'plastic', color: 0x23320f, rough: 0.25 },
      kidShorts: { kind: 'plastic', color: 0x20262a, rough: 0.35 },
      kidHair: { kind: 'plastic', color: 0x0b0d0b, rough: 0.22 },
      kidA: { kind: 'plastic', color: 0x642c32, rough: 0.34 },
      kidB: { kind: 'plastic', color: 0x2a3a52, rough: 0.34 },
      kidC: { kind: 'plastic', color: 0x857f62, rough: 0.34 }
    });
    // piel y ropa llevan las manchas pintadas por vértice
    for (const k of ['kidSkin', 'kidShorts', 'kidA', 'kidB', 'kidC']) zone.mat(k).vertexColors = true;
    return {
      skin: zone.mat('kidSkin'), hair: zone.mat('kidHair'), dark: zone.mat('kidLip'), bottom: zone.mat('kidShorts'),
      weed: zone.mat('kidWeed'), cloth: ['kidA', 'kidB', 'kidC'].map(k => zone.mat(k))
    };
  }

  populate() {
    // [zona, x, z, tipo]  f = flotando, b = de pie en el fondo, s = sentado al borde
    const spots = [
      ['atrio', 36, 34, 'f'], ['atrio', 14, 26, 'b'], ['canal', 55, 22, 'b'], ['jardin', 80, 30, 'f'],
      ['toboganes', 109, 40, 'f'], ['tubos', 128, 36, 'f'], ['tubos', 134, 40, 'f'], ['caracol', 46, 80, 'f'],
      ['circulos', 8, 96, 'f'], ['ojos', 70, 62, 'f'], ['espiral', 112, 74, 'b'], ['pozo', 142, 77, 'f'],
      ['bovedas', 41, 114, 'f'], ['ondas', 82, 108, 'f'], ['sol', 107, 120, 'f'],
      ['abismo', 133, 108, 'b'], ['abismo', 140, 113, 'b'], ['abismo', 138, 104, 'f'],
      ['orilla', 17, 148, 'f'], ['umbrales', 62, 147, 'f'], ['niebla', 91, 152, 'f'], ['niebla', 89, 160, 'b'],
      ['escalera', 117, 152, 'b'], ['escalera', 112, 144, 'f'], ['azotea', 142, 147, 'f'],
      ['rosa', 13, 219, 's'], ['rosa', 13, 196, 'f'], ['columnas', 65, 192, 'f'], ['puentes', 91, 200, 'f'],
      ['noche', 140.4, 193, 'f'], ['lucernario', 117, 186, 'f'],
      ['coliseo', 18, 244, 'f'], ['coliseo', 24, 252, 'f'], ['coliseo', 14, 236, 'b'],
      ['infinito', 49, 240, 'b'], ['infinito', 46, 259, 'f'], ['mosaico', 73, 238.9, 'b'], ['mosaico', 67.3, 252, 'b'],
      ['brumoso', 95.5, 232, 'f'], ['brumoso', 100, 246, 'f'], ['brumoso', 95, 260, 'f'],
      ['luces', 121, 243, 'f'], ['luces', 118, 246, 'b'], ['luces', 125, 247, 'b'], ['coloso', 142, 266, 'f'],
      ['pasarela', 163, 48, 'b'], ['galeria', 167, 95, 'f'], ['banorosa', 169, 169, 'f'], ['duchas', 166, 196, 'f'],
      ['patiopozo', -18, 68, 'f'], ['columnario', -17, 104, 'b'], ['columnario', -8, 117, 'b'], ['columnario', -21, 112, 'b'],
      ['rostro', -13, 144, 'f']
    ];
    let i = 0;
    for (const [id, x, z, wanted] of spots) {
      const zone = this.zones.find(q => q.id === id);
      const m = this.materials(zone);
      this.phys.key = '';
      const floor = this.phys.ground(x, z, 0.25, -0.1);
      let type = wanted;
      if (type === 'b' && floor > -1.5) type = 'f';
      if (type === 'f' && floor > -0.45) continue;
      const root = new THREE.Group();
      const floating = type === 'f';
      const parts = GAME.Human.child(i % 2, floating ? 'float' : 'stand');
      GAME.Drowned.soak(parts);
      // ojos velados: sin brillo vivo y con la pupila lechosa
      const { body, head } = GAME.Human.build(parts, { ...m, top: m.cloth[i % 3] },
        { white: 0x8f948a, color: 0x8ea09c, pupil: 0x4a5654, iris: 0.6, glow: 0.85 });
      const extra = (geo, mat, to) => { const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; to.add(mesh); };
      extra(GAME.Drowned.weeds(i % 2), m.weed, body);
      if (floating) extra(GAME.Drowned.floatingHair(i % 2), m.hair, head);
      // la cabeza cuelga sin fuerza
      head.rotation.set(floating ? -0.2 : 0.22, 0, (i % 2 ? -1 : 1) * (0.16 + (i % 3) * 0.08));
      body.position.y = -0.58; // el grupo gira alrededor del centro del cuerpo
      root.add(body);
      const size = 0.95 + (i % 4) * 0.07;
      root.scale.setScalar(size);
      let y = -0.04;
      if (type === 'b') y = Math.max(floor, -6) + 0.6 * size;
      if (type === 's') y = this.phys.ground(x, z, 0.25, 1) + 0.58 * size;
      root.position.set(x, y, z);
      root.rotation.order = 'YXZ';
      const yaw = (i * 2.39) % (Math.PI * 2);
      root.rotation.y = yaw;
      if (type === 'f') root.rotation.x = Math.PI / 2;
      zone.group.add(root);
      this.list.push({ root, body, head, parts, zone, type, x, y, z, yaw, size, phase: i * 1.7, turn: 0, doll: null });
      i++;
    }
    this.phys.key = '';
  }

  buildGiant(zone) {
    const { pos, radius } = zone.giant;
    const group = new THREE.Group();
    const geo = new THREE.SphereGeometry(radius, 96, 72);
    const p = geo.attributes.position, v = new THREE.Vector3();
    // cráneo alargado con cuencas, nariz y boca hundidas
    const dent = (dir, x, y, z, w) => Math.exp(-dir.distanceToSquared(new THREE.Vector3(x, y, z).normalize()) / w);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const d = v.clone().normalize();
      let k = 1 - 0.17 * dent(d, -0.4, 0.02, 1, 0.035) - 0.17 * dent(d, 0.4, 0.02, 1, 0.035)
        + 0.09 * dent(d, 0, -0.18, 1, 0.012) - 0.11 * dent(d, 0, -0.55, 1, 0.03) + 0.04 * dent(d, 0, 0.24, 1, 0.12);
      if (d.y < -0.2) k *= 1 + d.y * 0.18;
      p.setXYZ(i, v.x * k * 0.88, v.y * k * 1.08, v.z * k);
    }
    geo.computeVertexNormals();
    zone.palette.flesh = zone.palette.flesh || { kind: 'plastic', color: 0x707864, rough: 0.42 };
    const head = new THREE.Mesh(geo, zone.mat('flesh'));
    head.castShadow = head.receiveShadow = true;
    group.add(head);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 4);
    const dark = new THREE.MeshBasicMaterial({ color: 0x030402 });
    const flesh = zone.mat('flesh');
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.13, 24, 16), dark);
    mouth.position.set(0, -radius * 0.52, radius * 0.69);
    mouth.scale.set(1.3, 0.55, 0.5);
    group.add(mouth);
    for (const s of [-1, 1]) {
      const at = new THREE.Vector3(s * radius * 0.29, radius * 0.01, radius * 0.74);
      const eye = GAME.Eyes.make(radius * 0.12, { white: 0x8c8a72, color: 0x6a5a14, iris: 0.6, range: 0.75 });
      eye.position.copy(at);
      group.add(eye);
      for (const up of [true, false]) {
        const lid = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.134, 32, 12, 0, Math.PI * 2, up ? 0 : Math.PI * 0.74, Math.PI * (up ? 0.29 : 0.26)), flesh);
        lid.rotation.x = up ? 0.25 : -0.25;
        lid.position.copy(at);
        group.add(lid);
      }
    }
    group.position.set(...pos);
    group.rotation.order = 'YXZ';
    group.rotation.set(0.1, Math.PI, 0.14);
    zone.group.add(group);
    return { group, zone, y: pos[1] };
  }

  update(dt, time, player, zone) {
    this.glitch = Math.max(0, this.glitch - dt);
    this.cooldown -= dt;
    this.pullCooldown -= dt;
    this.knockCooldown = (this.knockCooldown || 0) - dt;
    let presence = 0;

    for (const z of this.zones)
      for (const f of z.floaters) f.mesh.position.y = f.y + Math.sin(time * 1.3 + f.phase) * 0.035;

    for (const g of this.giants) {
      g.group.position.y = g.y + Math.sin(time * 0.35) * 0.3;
      if (zone !== g.zone) continue;
      // la cabeza gira muy despacio hacia ti
      const want = Math.atan2(player.pos.x - g.group.position.x, player.pos.z - g.group.position.z);
      let diff = Math.atan2(Math.sin(want - g.group.rotation.y), Math.cos(want - g.group.rotation.y));
      g.group.rotation.y += diff * Math.min(1, dt * 0.12);
      presence = Math.max(presence, 0.75);
    }

    // lo que puede empujar un cuerpo: el jugador y sus manos
    const pushers = [{ x: player.pos.x, z: player.pos.z, y0: player.pos.y + 0.3, y1: player.pos.y + player.height - 0.2, r: 0.3 }];
    for (const h of this.hands || []) if (player.swimming) pushers.push({ x: h.x, z: h.z, y0: h.y, y1: h.y, r: 0.07 });
    let nearest = null, nearestDist = 6;

    for (const c of this.list) {
      const r = c.root;
      if (c.doll) {
        const at = c.doll.center;
        const d = Math.hypot(player.pos.x - at.x, player.pos.z - at.z);
        if (d > 25) continue;
        const before = at.clone();
        const hit = c.doll.step(dt, time, pushers);
        if (hit > 0.02) {
          // empujar un cuerpo frena al que empuja
          player.vel.x *= 1 - Math.min(0.5, dt * 2.5);
          player.vel.z *= 1 - Math.min(0.5, dt * 2.5);
          this.knock(at, hit);
        }
        const moving = before.distanceTo(at) > dt * 0.06;
        if (moving && at.y > -0.4 && d < nearestDist) { nearest = at; nearestDist = d; }
        if (c.zone === zone) presence = Math.max(presence, Math.max(0, 1 - d / 12) * 0.6);
        continue;
      }
      // al primer roce pierde la postura y pasa a moverse como un cuerpo
      if (Math.hypot(player.pos.x - r.position.x, player.pos.z - r.position.z) < 1.6 && GAME.Ragdoll.touches(c, pushers)) {
        c.doll = new GAME.Ragdoll(c, this.phys, c.type === 'b');
        this.glitch = 0.5;
        this.knock(r.position, 0.3);
        continue;
      }
      if (c.zone !== zone) continue;
      const dx = player.pos.x - r.position.x, dz = player.pos.z - r.position.z;
      const flat = Math.hypot(dx, dz);
      const dist = Math.hypot(flat, player.pos.y + 1 - r.position.y);
      presence = Math.max(presence, Math.max(0, 1 - dist / 12) * 0.7);

      if (c.type === 'f') {
        r.position.y = c.y + Math.sin(time * 0.9 + c.phase) * 0.035;
        r.rotation.y = c.yaw + Math.sin(time * 0.11 + c.phase) * 0.5;
        // cuando pasas cerca, se da la vuelta
        if (flat < 2.6) c.turn = Math.min(Math.PI, c.turn + dt * 0.9);
        r.rotation.z = c.turn;
      } else {
        const want = Math.atan2(dx, dz);
        const diff = Math.atan2(Math.sin(want - r.rotation.y), Math.cos(want - r.rotation.y));
        if (dist < 16) r.rotation.y += diff * Math.min(1, dt * 0.8);
        r.position.y = c.y + Math.sin(time * 0.7 + c.phase) * 0.05;
        if (c.type === 'b' && player.under && dist < 9 && dist > 1.2) {
          const to = new THREE.Vector3(dx, player.pos.y + 0.9 - r.position.y, dz).normalize();
          r.position.addScaledVector(to, dt * 0.45);
          c.y += to.y * dt * 0.45;
        }
        // tira de ti si nadas justo encima
        if (c.type === 'b' && player.swimming && flat < 2.2 && this.pullCooldown <= 0) {
          this.pullCooldown = 35;
          player.drag = 2.8;
          this.glitch = 0.7;
          if (this.audio) this.audio.childCry(r.position);
          if (this.onPull) this.onPull();
        }
      }

      if (flat < 3 && !this.met) { this.met = true; if (this.onMeet) this.onMeet(); }
      if (this.audio && this.cooldown <= 0 && dist < 9) {
        this.cooldown = 7 + Math.random() * 9;
        if (Math.random() < 0.5) this.audio.childHum(r.position); else this.audio.childGiggle(r.position);
      }
    }
    this.floating = nearest;
    this.presence = presence;
  }

  knock(at, strength) {
    if (!this.audio || this.knockCooldown > 0) return;
    this.knockCooldown = 0.9;
    this.audio.bodyKnock(at, strength, at.y < 0);
  }
};
