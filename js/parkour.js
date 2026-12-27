// EL SALTO: recorrido largo sobre una piscina negra, con puntos de reaparición.
// Si caes, una de las cabezas sube del fondo y te come.
window.GAME = window.GAME || {};

GAME.buildParkour = function (zone, doors) {
  const X0 = 182, Z0 = 86, X1 = 278, Z1 = 196, DEPTH = -6;
  // la entrada queda a la altura de la puerta; el recorrido va 3 m más arriba, sobre el agua
  const DOOR = 0.35, TOP = 3.35, LIFT = TOP - DOOR;
  // cada tramo repite su patrón de piezas: largo, ancho, desvío del eje, altura y tipo
  const piece = (len, wid, off = 0, top = TOP, type) => ({ len, wid, off, top, type });
  const blocks = [piece(1.4, 1.4, -1.4), piece(1.4, 1.4, 1.3), piece(1.2, 1.2, -0.4), piece(1.4, 1.4, 1.4)];
  const posts = [piece(1, 1, -0.7), piece(1, 1, 0.7)];
  const beams = [piece(5, 0.4, -0.45), piece(5, 0.4, 0.45), piece(4, 0.35, 0)];
  const movers = [piece(2, 2, 0, TOP, 'move')];
  const sinkers = [piece(1.6, 1.6, -0.6, TOP, 'sink'), piece(1.6, 1.6, 0.6, TOP, 'sink')];
  const stairs = [0.85, 1.35, 1.85, 2.35, 2.85, 2.35, 1.6, 0.85, DOOR].map((h, i) => piece(1.5, 1.5, i % 2 ? 0.7 : -0.7, h + LIFT));
  const tiny = [piece(0.8, 0.8, -0.8), piece(0.8, 0.8, 0.8)];

  zone({
    id: 'parkour', name: 'EL SALTO', rect: [X0, Z0, X1, Z1], ceil: 14, depth: DEPTH, amb: 0x2c3a38, lampColor: 0xd8fff0,
    fog: 0x0c1a18, fogDensity: 0.01, hum: 0.5, wave: 0.6, water: { deep: 0x02100e, absorb: [0.75, 0.32, 0.34] },
    palette: {
      tile: { color: 0x9db4ac }, floor: { color: 0xd6d2bc }, ceil: { kind: 'plaster', color: 0x56625e }, dark: { color: 0x26483e },
      warn: { kind: 'plastic', color: 0xd8a818, rough: 0.4 }, weak: { kind: 'plastic', color: 0xb02818, rough: 0.45 },
      go: { kind: 'glow', color: 0x30ff80, power: 1.6 },
      face: { kind: 'plaster', color: 0xc8ccc8 }, chrome: { kind: 'chrome' }, black: { kind: 'black' }
    },
    view: { pos: [190.6, TOP, 100], yaw: -Math.PI / 2, pitch: -0.3 }
  }, (z) => {
    z.shell(doors);
    const course = z.course = { list: [], checkpoints: [], moving: [], sinking: [] };
    const rect = (x0, z0, x1, z1, top, extra = {}) => ({ x0, z0, x1, z1, top, ...extra });

    // entrada: suelo al nivel de la puerta y escalera hasta la altura del recorrido
    z.box(X0 + 0.5, DEPTH, 90, 192, DOOR, 110, 'floor');
    const STEPS = 10, RUN = 0.55, FOOT = 184;
    for (let i = 0; i < STEPS; i++) {
      const x = FOOT + i * RUN, h = DOOR + (i + 1) * LIFT / STEPS;
      z.box(x, DOOR, 97.5, x + RUN, h, 102.5, 'floor');
      z.box(x, h, 97.5, x + 0.08, h + 0.012, 102.5, 'warn', false);
    }
    const foot = FOOT + STEPS * RUN;
    z.box(foot, DOOR, 97.5, 192, TOP, 102.5, 'floor');
    z.box(191.7, TOP, 97.5, 192, TOP + 0.02, 102.5, 'warn', false);
    // barandillas a los lados de la escalera
    for (const zz of [97.55, 102.45]) {
      z.tube([[FOOT, DOOR + 1.05, zz], [foot, TOP + 1.05, zz], [192, TOP + 1.05, zz]], 0.05, 'chrome', 24, 8);
      for (let x = FOOT; x <= 192; x += 1.6) {
        const base = DOOR + Math.min(1, (x - FOOT) / (foot - FOOT)) * LIFT;
        z.tube([[x, base, zz], [x, base + 1.05, zz]], 0.035, 'chrome', 2, 6);
      }
    }
    course.list.push(rect(foot, 97.5, 192, 102.5, TOP));
    course.checkpoints.push({ x: 190.8, y: TOP, z: 100 });
    function place(p) {
      course.list.push(p);
      if (p.type === 'move') course.moving.push(p);
      if (p.type === 'sink') course.sinking.push(p);
      if (p.type === 'cp') {
        course.checkpoints.push({ x: (p.x0 + p.x1) / 2, y: p.top, z: (p.z0 + p.z1) / 2 });
        p.cp = course.checkpoints.length - 1;
      }
    }
    // rellena un tramo recto de `from` a `to`; los huecos salen iguales y cercanos a `gap`
    function leg(axis, lane, from, to, gap, pattern) {
      const dir = Math.sign(to - from), D = Math.abs(to - from);
      const avg = pattern.reduce((s, p) => s + p.len, 0) / pattern.length;
      const n = Math.max(1, Math.round((D - gap) / (avg + gap)));
      const items = Array.from({ length: n }, (_, i) => pattern[i % pattern.length]);
      const space = (D - items.reduce((s, p) => s + p.len, 0)) / (n + 1);
      let at = from;
      for (const q of items) {
        const near = at + dir * space, far = near + dir * q.len;
        at = far;
        const a = Math.min(near, far), b = Math.max(near, far), c = lane + q.off - q.wid / 2, d = lane + q.off + q.wid / 2;
        const info = { type: q.type, axis };
        place(axis === 'x' ? rect(a, c, b, d, q.top, info) : rect(c, a, d, b, q.top, info));
      }
    }
    // descanso con punto de reaparición
    const rest = (x, zz, size = 5) => place(rect(x - size / 2, zz - size / 2, x + size / 2, zz + size / 2, TOP, { type: 'cp' }));

    // 1ª calle: bloques y columnas
    leg('x', 100, 192, 228, 2.3, blocks); rest(230, 100, 4);
    leg('x', 100, 232, 268, 2.1, [...posts, ...blocks]); rest(270.5, 100);
    leg('z', 270.5, 102.5, 125.5, 2, posts); rest(270.5, 128);
    // 2ª calle: vigas y plataformas móviles
    leg('x', 128, 268, 232, 2.1, beams); rest(230, 128, 4);
    leg('x', 128, 228, 194.5, 1.9, movers); rest(192, 128);
    leg('z', 192, 130.5, 153.5, 2.2, sinkers); rest(192, 156);
    // 3ª calle: la torre y los bloques que se hunden
    leg('x', 156, 194.5, 228, 1.7, stairs); rest(230, 156, 4);
    leg('x', 156, 232, 268, 2.3, sinkers); rest(270.5, 156);
    leg('z', 270.5, 158.5, 179.5, 1.8, movers); rest(270.5, 182);
    // 4ª calle: todo junto
    leg('x', 182, 268, 232, 2.3, [...tiny, ...sinkers]); rest(230, 182, 3.5);
    leg('x', 182, 228.25, 196, 2.1, [...movers, ...tiny, beams[2]]);

    const end = rect(X0 + 0.5, 172, 196, 192, TOP, { type: 'end' });
    course.list.push(end);
    course.end = end;
    z.box(end.x0, TOP - 0.4, end.z0, end.x1, TOP, end.z1, 'floor');
    for (const px of [185, 193]) for (const pz of [175, 189]) z.cyl(px, pz, 0.45, DEPTH, TOP - 0.4, 'tile', { solid: false, seg: 16 });
    z.cyl(186, 182, 0.28, TOP, TOP + 1, 'chrome', { open: false, seg: 16 });
    z.lampMesh(new THREE.SphereGeometry(0.22, 16, 10), 186, TOP + 1.2, 182);
    course.bell = { x: 186, z: 182 };
    // hacia dónde mirar al reaparecer: la siguiente pieza
    course.checkpoints.forEach((c, i) => {
      const at = i ? course.list.findIndex(p => p.cp === i) : 0, next = course.list[at + 1];
      c.yaw = i ? Math.atan2(c.x - (next.x0 + next.x1) / 2, c.z - (next.z0 + next.z1) / 2) : -Math.PI / 2;
    });

    for (const lz of [100, 128, 156, 182]) for (let lx = 196; lx < X1 - 4; lx += 18) z.panel(lx, lz, 3, 1.2, 40);
    for (let lx = 196; lx < X1 - 4; lx += 14) {
      z.porthole(lx, TOP + 1.4, Z0 + 0.56, [0, 1], 0.5, 9);
      z.porthole(lx, TOP + 1.4, Z1 - 0.56, [0, -1], 0.5, 9);
    }
    for (let lz = 114; lz < Z1 - 4; lz += 14) {
      z.porthole(X1 - 0.56, TOP + 1.4, lz, [-1, 0], 0.5, 9);
      z.porthole(X0 + 0.56, TOP + 1.4, lz, [1, 0], 0.5, 9);
    }
    z.key = { pos: [200, 13, 92], target: [240, 0, 140], intensity: 280, color: 0xd0ffe8 };
  });
};
GAME.Parkour = class {
  constructor(zones, physics, player, pipe) {
    this.zone = zones.find(z => z.id === 'parkour');
    this.course = this.zone.course;
    this.phys = physics;
    this.player = player;
    this.pipe = pipe;
    this.cp = 0;
    this.done = false;
    this.clock = 0;
    this.eating = null;
    this.buildPlatforms();
    this.buildHead();
  }

  // cada plataforma cuelga del techo por cuatro cables y se comporta como un péndulo
  buildPlatforms() {
    const CEIL = this.zone.ceil, TILE = GAME.World.TILE_M;
    const steel = new THREE.MeshStandardMaterial({ color: 0x8a9492, metalness: 0.7, roughness: 0.35 });
    const box = (w, h, d, key, x = 0, y = 0, z = 0) => {
      const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv;
      // el azulejo mide lo mismo que en las paredes
      const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let i = 0; i < uv.count; i++) {
        const [a, b] = sizes[Math.floor(i / 4)];
        uv.setXY(i, uv.getX(i) * a / TILE, uv.getY(i) * b / TILE);
      }
      const m = new THREE.Mesh(geo, this.zone.mat(key));
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    const list = this.course.list;
    this.bodies = list.slice(1, -1).map((p, i) => {
      const w = p.x1 - p.x0, d = p.z1 - p.z0, x = (p.x0 + p.x1) / 2, z = (p.z0 + p.z1) / 2;
      const g = new THREE.Group();
      g.add(box(w, 0.4, d, p.type === 'cp' ? 'dark' : p.type === 'sink' ? 'weak' : p.type === 'move' ? 'warn' : 'floor', 0, -0.2, 0));
      if (p.type === 'cp') for (const s of [-1, 1]) g.add(box(w - 0.3, 0.03, 0.15, 'go', 0, 0.015, s * (d / 2 - 0.22)));
      else if (!p.type) g.add(box(0.1, 0.012, d, 'warn', -w / 2 + 0.05, 0.006, 0));
      g.position.set(x, p.top, z);
      this.zone.group.add(g);
      // los cables, en una sola malla que luego se inclina con la plataforma
      const rods = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const rod = new THREE.CylinderGeometry(0.018, 0.018, CEIL - p.top, 5, 1, true);
        rod.translate(x + sx * Math.max(0, w / 2 - 0.08), (CEIL + p.top) / 2, z + sz * Math.max(0, d / 2 - 0.08));
        rods.push(rod);
      }
      const cable = new THREE.Mesh(ADDONS.mergeGeometries(rods, false), steel);
      cable.matrixAutoUpdate = false;
      this.zone.group.add(cable);
      const solid = { t: 'r', x0: p.x0, x1: p.x1, y0: p.top - 0.4, y1: p.top, z0: p.z0, z1: p.z1 };
      this.zone.solids.push(solid);
      const body = {
        p, g, cable, solid, x, z, o: new THREE.Vector3(), v: new THREE.Vector3(), phase: i * 2.4,
        mass: Math.max(0.7, Math.min(4, w * d / 2.2)), limit: p.type === 'cp' ? 0.25 : 0.75, t: -1, had: false,
        // las amarillas además van y vienen de lado
        side: p.type === 'move' ? (p.axis === 'x' ? 'z' : 'x') : null, speed: 1 + (i % 4) * 0.18, slide: 0
      };
      p.body = body;
      return body;
    });
    this.fall = new THREE.Vector3();
    this.reset();
  }

  // todo en reposo (al reaparecer)
  reset() {
    for (const b of this.bodies) {
      b.o.set(0, 0, 0); b.v.set(0, 0, 0);
      b.t = -1; b.had = false; b.slide = 0;
      this.place(b, 0);
    }
  }

  // lleva dibujo y colisión a donde está ahora la plataforma
  place(b, drop) {
    const CEIL = this.zone.ceil, p = b.p, L = CEIL - p.top;
    const dx = b.o.x + (b.side === 'x' ? b.slide : 0), dz = b.o.z + (b.side === 'z' ? b.slide : 0), dy = b.o.y + drop;
    b.g.position.set(b.x + dx, p.top + dy, b.z + dz);
    b.g.rotation.set(dz * 0.05, 0, -dx * 0.05);
    const s = b.solid;
    s.x0 = p.x0 + dx; s.x1 = p.x1 + dx; s.z0 = p.z0 + dz; s.z1 = p.z1 + dz;
    s.y1 = p.top + dy; s.y0 = s.y1 - 0.4;
    const sx = dx / L, sz = dz / L, k = (L - b.o.y) / L;
    b.cable.matrix.set(1, -sx, 0, sx * CEIL, 0, k, 0, CEIL * (1 - k), 0, -sz, 1, sz * CEIL, 0, 0, 0, 1);
    b.cable.matrixWorldNeedsUpdate = true;
    b.cable.visible = drop > -0.3;
  }

  // ¿están los pies encima de esta pieza? (donde esté en este momento)
  on(p, pos, slack = 0.3) {
    const s = p.body ? p.body.solid : p, top = p.body ? s.y1 : p.top;
    return Math.abs(pos.y - top) < 0.12 && pos.x > s.x0 - slack && pos.x < s.x1 + slack && pos.z > s.z0 - slack && pos.z < s.z1 + slack;
  }

  swing(dt, here) {
    const pl = this.player, pos = pl.pos;
    // la velocidad con la que se llega en el aire es el golpe al aterrizar
    if (!pl.grounded) this.fall.copy(pl.vel);
    for (const b of this.bodies) {
      // lejos del jugador no hace falta calcular
      if (Math.abs(b.x - pos.x) > 45 || Math.abs(b.z - pos.z) > 45) continue;
      const stood = here && pl.grounded && this.on(b.p, pos);
      const before = { x: b.solid.x0, y: b.solid.y1, z: b.solid.z0 };
      const push = 1 / b.mass;
      if (stood && !b.had) {
        b.v.x += this.fall.x * 0.22 * push;
        b.v.z += this.fall.z * 0.22 * push;
        b.v.y += Math.min(0, this.fall.y) * 0.3 * push;
      }
      if (stood) {
        // andar empuja la plataforma hacia atrás; el peso la inclina y la hunde
        b.v.x += (-pl.vel.x * 0.25 + (pos.x - b.g.position.x) * 0.7) * push * dt;
        b.v.z += (-pl.vel.z * 0.25 + (pos.z - b.g.position.z) * 0.7) * push * dt;
        b.v.y -= 9 * push * dt;
      } else if (b.had && here) {
        // el salto la echa hacia atrás
        b.v.x -= pl.vel.x * 0.18 * push;
        b.v.z -= pl.vel.z * 0.18 * push;
        b.v.y -= 0.8 * push;
      }
      // nunca se quedan quietas del todo
      b.v.x += Math.sin(this.clock * 2.3 + b.phase) * 0.55 * push * dt;
      b.v.z += Math.cos(this.clock * 2.1 + b.phase * 1.7) * 0.55 * push * dt;
      b.v.x += (-5.3 * b.o.x - 0.45 * b.v.x) * dt;
      b.v.z += (-5.3 * b.o.z - 0.45 * b.v.z) * dt;
      b.v.y += (-80 * b.o.y - 5 * b.v.y) * dt;
      b.o.addScaledVector(b.v, dt);
      b.o.x = Math.max(-b.limit, Math.min(b.limit, b.o.x));
      b.o.z = Math.max(-b.limit, Math.min(b.limit, b.o.z));
      b.o.y = Math.max(-0.45, Math.min(0.3, b.o.y));
      if (b.side) b.slide = Math.sin(this.clock * b.speed + b.phase) * 2.4;
      // las rojas: se les sueltan los cables medio segundo después de pisarlas
      let drop = 0;
      if (b.p.type === 'sink') {
        if (b.t < 0 && stood) b.t = 0;
        if (b.t >= 0) {
          b.t += dt;
          if (b.t > 3.5) b.t = -1;
          else drop = b.t < 0.55 ? Math.sin(b.t * 60) * 0.02 : -Math.min(9, (b.t - 0.55) * (b.t - 0.55) * 9);
        }
      }
      this.place(b, drop);
      // quien está encima viaja con ella
      if (stood) {
        pos.x += b.solid.x0 - before.x;
        pos.y += b.solid.y1 - before.y;
        pos.z += b.solid.z0 - before.z;
      }
      b.had = stood;
    }
  }
  // la misma máscara blanca de las paredes, partida por la boca para que pueda abrirse
  buildHead() {
    const skin = this.zone.mat('face');
    const inside = new THREE.MeshBasicMaterial({ color: 0x4a0a08, side: THREE.BackSide, fog: false });
    const v = new THREE.Vector3(), c = new THREE.Vector3();
    const bump = (d, x, y, z, w) => Math.exp(-d.distanceToSquared(c.set(x, y, z).normalize()) / w);
    const half = (from, len) => {
      const geo = new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, from, len);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i);
        const d = v.clone().normalize();
        const k = 1 - 0.09 * bump(d, -0.36, 0.12, 1, 0.03) - 0.09 * bump(d, 0.36, 0.12, 1, 0.03)
          + 0.17 * bump(d, 0, -0.12, 1, 0.008) + 0.08 * bump(d, 0, 0.02, 1, 0.006)
          + 0.06 * bump(d, 0, -0.45, 1, 0.012) + 0.05 * bump(d, 0, -0.8, 1, 0.05);
        p.setXYZ(i, v.x * k * 0.82 * (d.y < -0.3 ? 1 + (d.y + 0.3) * 0.35 : 1), v.y * k * 1.15, v.z * k * 0.55);
      }
      geo.computeVertexNormals();
      const g = new THREE.Group();
      g.add(new THREE.Mesh(geo, skin), new THREE.Mesh(geo, inside));
      return g;
    };
    const cut = Math.acos(-0.3);      // la línea de la boca
    const root = this.head = new THREE.Group();
    root.add(half(0, cut));
    // la mandíbula gira desde atrás
    const jaw = this.jaw = new THREE.Group();
    jaw.position.set(0, -0.36, -0.25);
    const chin = half(cut, Math.PI - cut);
    chin.position.set(0, 0.36, 0.25);
    jaw.add(chin);
    root.add(jaw);
    // labios: uno en cada mitad, sobre el corte
    const lip = new THREE.MeshStandardMaterial({ color: 0x8a3a34, roughness: 0.4 });
    for (const [part, dy] of [[root, 0.025], [chin, -0.025]]) {
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const a = -1.15 + i / 24 * 2.3;
        pts.push(new THREE.Vector3(Math.sin(a) * 0.79, -0.345 + dy, Math.cos(a) * 0.53));
      }
      part.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.035, 10), lip));
    }
    for (const s of [-1, 1]) {
      const eye = GAME.Eyes.make(0.125, { white: 0xb8c0bc, color: 0x24485c, iris: 0.62, range: 0.7 });
      eye.position.set(s * 0.285, 0.135, 0.41);
      root.add(eye);
    }
    root.scale.setScalar(2.8);
    root.rotation.order = 'YXZ';
    root.rotation.x = -Math.PI / 2;    // boca arriba, mirando al que salta
    root.rotation.y = -Math.PI / 2;
    root.position.set(200, -4.2, 100);
    this.zone.group.add(root);
  }

  inside(p) {
    const [x0, z0, x1, z1] = this.zone.rect;
    return p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1;
  }

  get spot() { return this.course.checkpoints[this.cp]; }

  // se llama antes de mover al jugador; devuelve un aviso si ha pasado algo
  update(dt) {
    this.clock += dt;
    const pl = this.player, pos = pl.pos;
    let note = null;
    const here = this.inside(pos);
    this.swing(dt, here);
    if (!here) return null;
    this.phys.key = '';
    // puntos de reaparición y meta
    for (const p of this.course.list) {
      if (p.cp === undefined && p !== this.course.end) continue;
      if (!pl.grounded || !this.on(p, pos, 0)) continue;
      if (p.cp > this.cp) { this.cp = p.cp; note = `PUNTO ${p.cp} DE ${this.course.checkpoints.length - 1} · si caes, volverás aquí.`; }
      if (p === this.course.end && !this.done) { this.done = true; this.cp = 0; note = 'HAS COMPLETADO EL SALTO. Toca la campana (E) para volver.'; }
    }
    // la cabeza acecha por debajo, siguiéndote
    if (!this.eating) {
      const k = Math.min(1, dt * 0.9), [x0, z0, x1, z1] = this.zone.rect;
      this.head.position.x += (Math.max(x0 + 6, Math.min(x1 - 6, pos.x)) - this.head.position.x) * k;
      this.head.position.z += (Math.max(z0 + 6, Math.min(z1 - 6, pos.z)) - this.head.position.z) * k;
      this.head.position.y += (-4.2 + Math.sin(this.clock * 0.8) * 0.25 - this.head.position.y) * Math.min(1, dt * 1.5);
      this.jaw.rotation.x = 0.08 + Math.sin(this.clock * 1.3) * 0.06;
    }
    return note;
  }
  fallen() { return !this.eating && this.inside(this.player.pos) && this.player.pos.y < -0.45; }

  devour() {
    const cam = this.pipe.camera.position;
    // hacia dónde miras: la frente queda delante y la barbilla junto a ti
    const yaw = this.player.yaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    this.head.rotation.y = yaw;
    this.eating = { t: 0, from: cam.clone(), x: cam.x, z: cam.z, fx, fz, bitten: false };
    this.done = false;
  }

  // secuencia: sube, abre la boca, te traga y te escupe en el punto donde habías quedado
  eat(dt, audio) {
    const e = this.eating, cam = this.pipe.camera;
    const clamp = (v) => Math.max(0, Math.min(1, v));
    const ease = (a, b) => { const k = clamp((e.t - a) / (b - a)); return k * k * (3 - 2 * k); };
    const before = e.t;
    e.t += dt;
    const mouthPos = () => {
      this.head.updateMatrixWorld(true);
      // la garganta: justo detrás de la boca
      return this.head.localToWorld(new THREE.Vector3(0, -0.45, 0.1));
    };

    if (e.t < 2.2) {
      const rise = ease(0, 1.1), swallow = ease(0.9, 1.7);
      this.head.position.set(e.x + e.fx * 1.1, -7 + rise * 5.2 + swallow * 1.2, e.z + e.fz * 1.1);
      this.jaw.rotation.x = ease(0.1, 0.9) * 0.8 * (1 - ease(1.62, 1.75));
      const mouth = mouthPos();
      const hover = new THREE.Vector3(mouth.x - e.fx * 2.2, Math.max(e.from.y, 0.7) + 1.1, mouth.z - e.fz * 2.2);
      cam.position.lerpVectors(e.from, hover, ease(0, 0.5)).lerp(mouth, swallow);
      if (e.t < 1.55) cam.lookAt(mouth.x + e.fx * 0.5, mouth.y, mouth.z + e.fz * 0.5);
      cam.rotateZ(Math.sin(e.t * 23) * 0.04 * ease(0.2, 1));
    } else {
      // asoma junto a tu punto, por un lado, y te lanza hasta él
      if (!e.out) {
        const spot = this.spot, [x0, z0, x1, z1] = this.zone.rect;
        let sx = Math.cos(spot.yaw), sz = -Math.sin(spot.yaw);
        if (sx * ((x0 + x1) / 2 - spot.x) + sz * ((z0 + z1) / 2 - spot.z) < 0) { sx = -sx; sz = -sz; }
        // en la salida los lados son suelo: ahí asoma por delante, sobre el agua
        if (!this.cp) { sx = -Math.sin(spot.yaw); sz = -Math.cos(spot.yaw); }
        e.out = { spot, x: spot.x + sx * 5.5, z: spot.z + sz * 5.5, yaw: Math.atan2(-sx, -sz) };
        this.reset();
      }
      const o = e.out, up = ease(2.2, 2.9);
      this.head.rotation.y = o.yaw;
      // cabecea hacia atrás y da el latigazo al escupir
      const lash = Math.sin(clamp((e.t - 2.85) / 0.45) * Math.PI);
      this.head.position.set(o.x, -2.6 + up * 2.1 + lash * 0.7, o.z);
      this.jaw.rotation.x = ease(2.75, 2.95) * 0.85 * (1 - ease(3.7, 4.2));
      const mouth = mouthPos();
      const k = clamp((e.t - 2.95) / 1.25);
      const land = new THREE.Vector3(o.spot.x, o.spot.y + 1.62, o.spot.z);
      cam.position.lerpVectors(mouth, land, k);
      cam.position.y += Math.sin(Math.PI * k) * 2.6;
      // primero ves la boca que te lanza y luego giras hacia el recorrido
      cam.lookAt(mouth);
      const final = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, o.spot.yaw, 0, 'YXZ'));
      cam.quaternion.slerp(final, ease(3.7, 4.2));
      cam.rotateZ(Math.sin(Math.PI * k) * 0.9);
    }
    if (before === 0 && audio) { audio.stinger(); audio.splash(3); }
    if (!e.bitten && e.t >= 1.7) {
      e.bitten = true;
      if (audio) { audio.grab(); audio.splash(2); }
    }
    if (before < 2.95 && e.t >= 2.95 && audio) audio.splash(3);
    return { black: ease(1.55, 1.72) * (1 - ease(2.45, 2.75)), done: e.t >= 4.25 };
  }

  release() {
    this.eating = null;
    this.head.rotation.y = -Math.PI / 2;
  }
};
