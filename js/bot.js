// EL BAÑERO: autómata socorrista gigante. Diseño propio. Duerme hasta que alguien pulsa el botón;
// desde entonces sigue al jugador a su mismo ritmo, por todas partes, sin apartar la mirada.
window.GAME = window.GAME || {};

GAME.Bot = (() => {
  const HEIGHT = 10.2, CROUCHED = 6.3;   // CROUCHED: lo que mide agachado
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

  // ---------- materiales: esmalte desconchado, latón, hierro ----------
  function paint(base, rust, chips) {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    let seed = 11 + chips;
    const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,250,230'},${rnd() * 0.07})`;
      g.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 14, 2 + rnd() * 14);
    }
    for (let i = 0; i < chips; i++) {
      const x = rnd() * 512, y = rnd() * 512, r = 2 + rnd() * rnd() * 20;
      // chorretón de óxido por debajo del desconchón
      const drip = g.createLinearGradient(x, y, x, y + r * 8);
      drip.addColorStop(0, rust);
      drip.addColorStop(1, 'rgba(90,45,15,0)');
      g.globalAlpha = 0.45;
      g.fillStyle = drip;
      g.fillRect(x - r * 0.35, y, r * 0.7, r * 8);
      g.globalAlpha = 0.9;
      g.fillStyle = rust;
      g.beginPath();
      for (let k = 0; k < 9; k++) g.lineTo(x + Math.cos(k * 0.7) * r * (0.5 + rnd()), y + Math.sin(k * 0.7) * r * (0.5 + rnd()));
      g.fill();
      g.globalAlpha = 1;
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function materials() {
    const std = (o) => new THREE.MeshStandardMaterial({ envMapIntensity: 0.9, ...o });
    return {
      white: std({ map: paint('#b4b7b4', '#4c4438', 45), roughness: 0.34, metalness: 0.85 }),
      red: std({ map: paint('#6c706f', '#3a3228', 45), roughness: 0.38, metalness: 0.85 }),
      buoyA: std({ map: paint('#8e2018', '#3c1a0a', 40), roughness: 0.45, metalness: 0.2 }),
      buoyB: std({ map: paint('#c9c6b4', '#6e3413', 40), roughness: 0.45, metalness: 0.15 }),
      brass: std({ map: paint('#8d9190', '#403a30', 60), roughness: 0.26, metalness: 0.95 }),
      iron: std({ map: paint('#3a3a38', '#5a2c10', 140), roughness: 0.55, metalness: 0.7 }),
      chrome: std({ color: 0xbfc6c6, roughness: 0.16, metalness: 1 }),
      rubber: std({ color: 0x0e0e0d, roughness: 0.85 }),
      weed: std({ color: 0x24340f, roughness: 0.4 }),
      glass: std({ color: 0x9ab8b0, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.16, depthWrite: false }),
      eye: new THREE.MeshBasicMaterial({ color: 0x000000 }),
      lamp: new THREE.MeshBasicMaterial({ color: 0x000000 }),
      furnace: new THREE.MeshBasicMaterial({ color: 0x000000 })
    };
  }

  // ---------- piezas ----------
  class Part {
    constructor() { this.group = new THREE.Group(); this.lists = {}; }
    add(key, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
      if (rx) geo.rotateX(rx);
      if (ry) geo.rotateY(ry);
      if (rz) geo.rotateZ(rz);
      geo.translate(x, y, z);
      (this.lists[key] = this.lists[key] || []).push(geo.index ? geo.toNonIndexed() : geo);
      return this;
    }
    box(key, w, h, d, x, y, z, rx, ry, rz) { return this.add(key, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
    cyl(key, r0, r1, h, x, y, z, rx, ry, rz, seg = 28) { return this.add(key, new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, rx, ry, rz); }
    ball(key, r, x, y, z, seg = 24) { return this.add(key, new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7)), x, y, z); }
    ring(key, R, r, x, y, z, rx, ry, rz, arc = Math.PI * 2) { return this.add(key, new THREE.TorusGeometry(R, r, 12, 56, arc), x, y, z, rx, ry, rz); }
    pipe(key, pts, r, seg = 40) {
      return this.add(key, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, 10, false));
    }
    // corona de remaches alrededor del eje y
    rivets(key, n, radius, y, r = 0.055, sz = 1) {
      n = Math.ceil(n / 2);
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2;
        this.ball(key, r, Math.sin(a) * radius, y, Math.cos(a) * radius * sz, 8);
      }
      return this;
    }
    gear(key, R, x, y, z, ry = 0) {
      const g = new Part();
      g.cyl(key, R, R, 0.16, 0, 0, 0, Math.PI / 2);
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * Math.PI * 2;
        g.box(key, R * 0.2, R * 0.24, 0.16, Math.cos(a) * R * 1.07, Math.sin(a) * R * 1.07, 0, 0, 0, a - Math.PI / 2);
      }
      g.cyl('chrome', R * 0.22, R * 0.22, 0.24, 0, 0, 0, Math.PI / 2);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        g.cyl('rubber', R * 0.17, R * 0.17, 0.18, Math.cos(a) * R * 0.58, Math.sin(a) * R * 0.58, 0, Math.PI / 2);
      }
      for (const k in g.lists) for (const geo of g.lists[k]) this.add(k, geo, x, y, z, 0, ry);
      return this;
    }
    build(mats, parent, x = 0, y = 0, z = 0) {
      for (const k in this.lists) {
        const m = new THREE.Mesh(ADDONS.mergeGeometries(this.lists[k], false), mats[k]);
        m.castShadow = k !== 'glass';
        m.receiveShadow = true;
        this.group.add(m);
      }
      this.group.position.set(x, y, z);
      parent.add(this.group);
      return this.group;
    }
  }

  // manómetro con aguja que tiembla
  function gauge(mats, parent, x, y, z, r, needles) {
    const p = new Part();
    p.cyl('brass', r, r, 0.14, 0, 0, 0, Math.PI / 2).ring('brass', r, r * 0.13, 0, 0, 0.07)
      .cyl('white', r * 0.86, r * 0.86, 0.02, 0, 0, 0.075, Math.PI / 2);
    for (let i = 0; i < 11; i++) {
      const a = -2.2 + i * 0.44;
      p.box('rubber', r * 0.05, r * 0.18, 0.012, Math.sin(a) * r * 0.66, Math.cos(a) * r * 0.66, 0.092, 0, 0, -a);
    }
    const g = p.build(mats, parent, x, y, z);
    const needle = new THREE.Mesh(new THREE.BoxGeometry(r * 0.07, r * 0.72, 0.015).translate(0, r * 0.3, 0), mats.red);
    needle.position.z = 0.11;
    g.add(needle);
    needles.push(needle);
  }

  function model(mats) {
    const root = new THREE.Group(), needles = [], wheels = [];
    const pelvis = new THREE.Group();
    pelvis.position.y = 4.3;
    root.add(pelvis);

    // cadera: bloque de engranajes
    new Part().cyl('iron', 1.15, 0.95, 0.9, 0, 0, 0).ring('brass', 1.15, 0.11, 0, 0.42, 0, Math.PI / 2)
      .cyl('iron', 0.42, 0.42, 3.1, 0, -0.1, 0, 0, 0, Math.PI / 2).rivets('brass', 26, 1.13, 0.2, 0.06)
      .box('red', 0.9, 0.55, 0.2, 0, -0.1, 1.05).build(mats, pelvis);
    for (const s of [-1, 1]) wheels.push(new Part().gear('brass', 0.62, 0, 0, 0, Math.PI / 2).build(mats, pelvis, s * 1.62, -0.1, 0));

    // tronco: una caldera esmaltada
    const torso = new THREE.Group();
    torso.position.y = 0.45;
    pelvis.add(torso);
    const t = new Part();
    const profile = [[0.85, 0], [1.25, 0.25], [1.6, 1.0], [1.78, 2.0], [1.7, 2.7], [1.3, 3.2], [0.62, 3.42], [0.5, 3.5]];
    const barrel = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 64);
    barrel.computeVertexNormals();
    t.add('white', barrel);
    for (const [y, r] of [[0.55, 1.4], [1.0, 1.61], [2.7, 1.72], [3.15, 1.36]]) {
      t.ring('red', r, 0.085, 0, y, 0, Math.PI / 2).rivets('brass', 40, r + 0.07, y + 0.16, 0.05);
    }
    // juntas verticales remachadas
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3 + Math.PI / 6;
      for (let i = 0; i < 9; i++) {
        const y = 1.15 + i * 0.17, r = 1.63 + Math.sin(i / 8 * Math.PI * 0.8) * 0.16;
        t.ball('brass', 0.042, Math.sin(a) * r, y, Math.cos(a) * r, 6);
      }
    }
    // salvavidas en el pecho
    for (let i = 0; i < 8; i++) t.add(i % 2 ? 'buoyB' : 'buoyA', new THREE.TorusGeometry(0.72, 0.2, 14, 14, Math.PI / 4).rotateZ(i * Math.PI / 4), 0, 2.08, 1.8);
    for (const a of [0.8, 2.35, 3.93, 5.5]) t.ring('rubber', 0.24, 0.035, Math.cos(a) * 0.72, 2.08 + Math.sin(a) * 0.72, 1.8, 0, Math.PI / 2, a);
    // boca del horno
    t.ring('iron', 0.46, 0.09, 0, 2.08, 1.84).cyl('furnace', 0.45, 0.45, 0.04, 0, 2.08, 1.77, Math.PI / 2);
    for (let i = -2; i <= 2; i++) t.box('iron', 0.06, 0.9, 0.06, i * 0.16, 2.08, 1.87);
    // chimeneas, depósito y mangueras a la espalda
    for (const s of [-1, 1]) {
      t.cyl('iron', 0.24, 0.28, 2.2, s * 0.85, 3.2, -1.35, -0.12).ring('brass', 0.27, 0.06, s * 0.85, 4.25, -1.48, Math.PI / 2)
        .cyl('brass', 0.34, 0.34, 1.7, s * 0.55, 1.7, -1.78).ball('brass', 0.34, s * 0.55, 2.55, -1.78).ball('brass', 0.34, s * 0.55, 0.85, -1.78)
        .pipe('rubber', [[s * 0.55, 2.8, -1.8], [s * 1.3, 3.2, -1.3], [s * 1.75, 3.0, -0.3], [s * 2.05, 2.75, 0]], 0.13)
        ;
    }
    // placa con el nombre
    const sign = document.createElement('canvas');
    sign.width = 512; sign.height = 96;
    const sg = sign.getContext('2d');
    sg.fillStyle = '#8a6c30'; sg.fillRect(0, 0, 512, 96);
    sg.strokeStyle = '#2a200c'; sg.lineWidth = 8; sg.strokeRect(8, 8, 496, 80);
    sg.fillStyle = '#1c1506'; sg.font = 'bold 50px Courier New'; sg.textAlign = 'center'; sg.textBaseline = 'middle';
    sg.fillText('EL BAÑERO · N.º 1', 256, 50);
    const tex = new THREE.CanvasTexture(sign);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.28), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35, metalness: 0.5 }));
    plate.position.set(0, 0.95, 1.66);
    plate.rotation.x = -0.28;
    torso.add(plate);
    t.build(mats, torso);
    gauge(mats, torso, -0.78, 3.0, 1.33, 0.3, needles);
    gauge(mats, torso, 0.78, 3.0, 1.33, 0.3, needles);
    gauge(mats, torso, -1.12, 1.25, 1.33, 0.22, needles);

    // cabeza: casco de buzo con un solo ojo
    const neck = new THREE.Group();
    neck.position.y = 3.45;
    torso.add(neck);
    const nk = new Part();
    for (let i = 0; i < 4; i++) nk.ring('rubber', 0.5 - i * 0.02, 0.1, 0, i * 0.14, 0, Math.PI / 2);
    nk.cyl('iron', 0.35, 0.35, 0.7, 0, 0.25, 0).build(mats, neck);
    const head = new THREE.Group();
    head.position.y = 0.55;
    neck.add(head);
    const h = new Part();
    h.add('brass', new THREE.SphereGeometry(1.08, 56, 40), 0, 0.62, -0.06);
    h.cyl('brass', 0.98, 1.08, 0.3, 0, -0.12, 0).rivets('iron', 30, 1.07, -0.12, 0.065);
    h.ring('iron', 1.1, 0.07, 0, 0.62, -0.06, Math.PI / 2);
    // marco del ojo
    h.cyl('brass', 0.7, 0.78, 0.5, 0, 0.66, 0.85, Math.PI / 2).ring('brass', 0.68, 0.11, 0, 0.66, 1.12).ring('iron', 0.53, 0.06, 0, 0.66, 1.13)
      .cyl('rubber', 0.55, 0.55, 0.06, 0, 0.66, 1.06, Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      h.cyl('iron', 0.05, 0.05, 0.1, Math.cos(a) * 0.68, 0.66 + Math.sin(a) * 0.68, 1.22, Math.PI / 2, 0, 0, 8);
    }
    // ojos de buey laterales, rejillas y antena
    for (const s of [-1, 1]) {
      h.ring('iron', 0.3, 0.07, s * 1.07, 0.66, -0.06, 0, Math.PI / 2).cyl('rubber', 0.28, 0.28, 0.05, s * 1.06, 0.66, -0.06, 0, 0, Math.PI / 2);
      for (let i = 0; i < 3; i++) h.box('brass', 0.06, 0.6, 0.05, s * 1.11, 0.66, -0.2 + i * 0.14);
      for (let i = 0; i < 4; i++) h.box('rubber', 0.3, 0.045, 0.08, s * 0.5, 0.02 + i * 0.1, 0.94 - i * 0.01, 0, s * 0.42);
      h.pipe('brass', [[s * 0.95, 0.15, -0.4], [s * 1.25, -0.25, -0.2], [s * 0.7, -0.5, -0.1]], 0.07, 20);
    }
    h.cyl('iron', 0.035, 0.05, 0.8, 0.35, 2.0, -0.2).ball('lamp', 0.11, 0.35, 2.45, -0.2).ring('iron', 0.16, 0.03, 0, 1.73, -0.06, Math.PI / 2);
    h.build(mats, head);

    // el ojo: lente, iris de diafragma y persianas
    const eye = new THREE.Group();
    eye.position.set(0, 0.66, 0.72);
    head.add(eye);
    const look = new THREE.Group();
    eye.add(look);
    const e = new Part();
    e.cyl('eye', 0.2, 0.2, 0.04, 0, 0, 0.46, Math.PI / 2);
    e.ring('eye', 0.34, 0.022, 0, 0, 0.44);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      e.box('iron', 0.11, 0.26, 0.02, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.42, 0, 0, a - 1.0);
    }
    e.cyl('rubber', 0.07, 0.07, 0.04, 0, 0, 0.485, Math.PI / 2);
    e.build(mats, look);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 16, 0, Math.PI * 2, 0, 1.0).rotateX(Math.PI / 2), mats.glass);
    glass.position.z = 0.06;
    eye.add(glass);
    const lids = [1, -1].map((s) => {
      const lid = new THREE.Group();
      lid.position.set(0, 0.66 + s * 0.54, 1.2);
      new Part().box('iron', 1.04, 0.56, 0.07, 0, -s * 0.27, 0).box('brass', 1.04, 0.08, 0.1, 0, -s * 0.54, 0).build(mats, lid);
      head.add(lid);
      return { lid, s };
    });

    // brazos: hombro, pistones y mano de tres dedos y pulgar
    const arms = [-1, 1].map((s) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(s * 2.12, 2.72, 0);
      torso.add(shoulder);
      new Part().ball('red', 0.68, 0, 0, 0).ring('brass', 0.68, 0.07, 0, 0, 0, 0, Math.PI / 2).rivets('brass', 18, 0.66, -0.22, 0.05)
        .cyl('iron', 0.3, 0.3, 1.4, 0, -1.1, 0).cyl('white', 0.4, 0.36, 0.9, 0, -0.95, 0).ring('red', 0.4, 0.05, 0, -0.62, 0, Math.PI / 2)
        .cyl('chrome', 0.07, 0.07, 1.5, s * 0.36, -1.35, -0.2).cyl('brass', 0.12, 0.12, 0.8, s * 0.36, -0.9, -0.2)
        .ball('iron', 0.34, 0, -2.2, 0).cyl('brass', 0.17, 0.17, 0.82, 0, -2.2, 0, 0, 0, Math.PI / 2)
        .build(mats, shoulder);
      const elbow = new THREE.Group();
      elbow.position.y = -2.2;
      shoulder.add(elbow);
      const f = new Part();
      f.cyl('white', 0.36, 0.56, 1.7, 0, -1.05, 0).ring('red', 0.55, 0.09, 0, -1.8, 0, Math.PI / 2).rivets('brass', 22, 0.56, -1.62, 0.05)
        .cyl('iron', 0.26, 0.26, 0.5, 0, -2.1, 0).cyl('chrome', 0.06, 0.06, 1.4, 0, -0.9, -0.5, 0.1)
        .pipe('rubber', [[s * 0.2, -0.2, -0.3], [s * 0.55, -0.9, -0.45], [s * 0.3, -2.0, -0.3]], 0.08);
      for (let i = 0; i < 9; i++) f.ring('iron', 0.11, 0.03, s * 0.55, -1.9 - i * 0.17, 0.1, 0, i % 2 ? Math.PI / 2 : 0);
      f.build(mats, elbow);
      const hand = new THREE.Group();
      hand.position.y = -2.35;
      elbow.add(hand);
      new Part().box('iron', 0.62, 0.55, 0.8, 0, -0.15, 0).cyl('brass', 0.14, 0.14, 0.9, 0, -0.42, 0, Math.PI / 2).build(mats, hand);
      const fingers = [[0, -0.42, 0.28], [0, -0.42, 0], [0, -0.42, -0.28], [-s * 0.34, -0.1, 0.42]].map((at, i) => {
        const a = new THREE.Group();
        a.position.set(...at);
        hand.add(a);
        new Part().box('brass', 0.2, 0.5, 0.2, 0, -0.25, 0).cyl('chrome', 0.09, 0.09, 0.26, 0, -0.52, 0, Math.PI / 2).build(mats, a);
        const b = new THREE.Group();
        b.position.y = -0.52;
        a.add(b);
        new Part().box('iron', 0.17, 0.44, 0.17, 0, -0.22, 0).ball('rubber', 0.11, 0, -0.46, 0, 10).build(mats, b);
        return { a, b, thumb: i === 3 };
      });
      return { s, shoulder, elbow, hand, fingers };
    });

    // piernas
    const legs = [-1, 1].map((s) => {
      const hip = new THREE.Group();
      hip.position.set(s * 1.05, -0.15, 0);
      pelvis.add(hip);
      new Part().ball('iron', 0.46, 0, 0, 0).cyl('white', 0.46, 0.38, 1.35, 0, -0.9, 0).ring('red', 0.45, 0.07, 0, -0.45, 0, Math.PI / 2)
        .cyl('iron', 0.24, 0.24, 2.0, 0, -1.05, 0).cyl('chrome', 0.08, 0.08, 1.7, s * 0.4, -1.15, 0.12).cyl('brass', 0.14, 0.14, 0.8, s * 0.4, -0.7, 0.12)
        .rivets('brass', 16, 0.43, -1.35, 0.045).build(mats, hip);
      const knee = new THREE.Group();
      knee.position.y = -2.05;
      hip.add(knee);
      new Part().ball('brass', 0.42, 0, 0, 0).cyl('iron', 0.2, 0.2, 1.1, 0, 0, 0, 0, 0, Math.PI / 2).cyl('red', 0.4, 0.62, 1.55, 0, -0.98, 0)
        .ring('brass', 0.61, 0.08, 0, -1.7, 0, Math.PI / 2).rivets('brass', 24, 0.6, -1.52, 0.05).box('white', 0.5, 0.7, 0.14, 0, -0.55, 0.44, -0.1)
        .pipe('rubber', [[0, -0.1, -0.4], [0, -0.8, -0.78], [0, -1.65, -0.55]], 0.1).build(mats, knee);
      const foot = new THREE.Group();
      foot.position.y = -1.85;
      knee.add(foot);
      const sole = new Part();
      for (let i = 0; i < 7; i++) sole.box('iron', 1.18, 0.07, 0.13, 0, -0.49, -0.42 + i * 0.3);
      for (const x of [-0.56, 0.56]) for (let i = 0; i < 8; i++) sole.ball('brass', 0.055, x, -0.475, -0.45 + i * 0.27, 8);
      sole.ring('brass', 0.3, 0.05, 0, -0.485, 0.5, Math.PI / 2);
      sole.build(mats, foot);
      new Part().cyl('iron', 0.34, 0.34, 0.3, 0, 0.02, 0).box('brass', 1.25, 0.34, 1.75, 0, -0.18, 0.28).cyl('brass', 0.62, 0.66, 0.34, 0, -0.18, 1.1)
        .box('rubber', 1.36, 0.14, 2.1, 0, -0.4, 0.48).ring('iron', 0.3, 0.05, 0, 0.02, 0.85, Math.PI / 2 - 0.3).build(mats, foot);
      return { s, hip, knee, foot };
    });

    return { root, pelvis, torso, neck, head, eye, look, lids, arms, legs, needles, wheels, glass };
  }

  class Bot {
    constructor(scene, physics, zones, doors, zone, pos) {
      this.phys = physics;
      this.zones = zones;
      this.doors = doors;
      this.mats = materials();
      this.m = model(this.mats);
      this.root = this.m.root;
      this.home = V(...pos);
      this.pos = this.home.clone();
      this.yaw = -Math.PI / 2;            // mira hacia la puerta
      this.scale = 1;
      this.zone = zone;
      this.state = 'sleep';
      this.t = 0; this.phase = 0; this.time = 0; this.gait = 0; this.puff = 0;
      this.glitch = 0; this.presence = 0;
      this.speed = 0; this.crouch = 0; this.impact = 0; this.reach = 0; this.plunge = 0;
      this.caught = false; this.grab = 0;   // grab: brazos tendidos hacia la presa
      this.audio = null; this.particles = null;
      scene.add(this.root);
      this.buildSteam(scene);
      this.pose(0);
    }

    buildSteam(scene) {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(230,235,230,0.55)');
      grad.addColorStop(1, 'rgba(230,235,230,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      const map = new THREE.CanvasTexture(c);
      this.steam = Array.from({ length: 36 }, () => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
        s.userData = { life: 0 };
        scene.add(s);
        return s;
      });
      this.nextSteam = 0;
    }

    wake() {
      if (this.state !== 'sleep') return false;
      this.state = 'wake';
      this.t = 0;
      if (this.audio) this.audio.botWake(this.pos);
      return true;
    }

    zoneAt(x, z) { return this.zones.find(q => x >= q.rect[0] && x <= q.rect[2] && z >= q.rect[1] && z <= q.rect[3]); }

    // siguiente punto al que ir: el jugador o la puerta que lleva hacia él
    waypoint(player) {
      const here = this.zoneAt(this.pos.x, this.pos.z), there = this.zoneAt(player.pos.x, player.pos.z);
      if (!here || !there || here === there) return { x: player.pos.x, z: player.pos.z, final: true };
      const from = new Map([[there.id, null]]), queue = [there.id];
      while (queue.length && !from.has(here.id)) {
        const id = queue.shift();
        for (const d of this.doors) {
          if (d.a !== id && d.b !== id) continue;
          const other = d.a === id ? d.b : d.a;
          if (!from.has(other)) { from.set(other, { door: d, next: id }); queue.push(other); }
        }
      }
      const step = from.get(here.id);
      if (!step) return { x: player.pos.x, z: player.pos.z, final: true };
      const { door, next } = step;
      const rect = this.zones.find(q => q.id === next).rect;
      const along = door.axis === 'x';                       // el muro es perpendicular a x
      const dir = (along ? (rect[0] + rect[2]) / 2 : (rect[1] + rect[3]) / 2) > door.at ? 1 : -1;
      const lateral = Math.abs((along ? this.pos.z : this.pos.x) - door.c);
      const depth = ((along ? this.pos.x : this.pos.z) - door.at) * dir;
      // primero se pone de frente a la puerta y luego la cruza
      const at = door.at + dir * (lateral > 0.6 && depth < -1.2 ? -2.5 : 2.5);
      return along ? { x: at, z: door.c } : { x: door.c, z: at };
    }

    // rodea columnas y pilares en vez de atravesarlos
    avoid(dt, dx, dz) {
      const zone = this.zoneAt(this.pos.x, this.pos.z);
      if (!zone) return;
      const body = 1.7 * this.scale;
      for (const s of zone.solids) {
        if (s.y1 - this.pos.y < 2.5 || s.y0 > this.pos.y + 3) continue;
        const w = s.x1 - s.x0, d = s.z1 - s.z0;
        if (s.t === 'p' || (s.t === 'r' && (w < 0.6 || d < 0.6 || w > 4 || d > 4))) continue;
        const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2;
        const min = Math.max(w, d) / 2 + body;
        const ox = this.pos.x - cx, oz = this.pos.z - cz, dist = Math.hypot(ox, oz);
        if (dist >= min) continue;
        const nx = dist > 0.01 ? ox / dist : 1, nz = dist > 0.01 ? oz / dist : 0;
        const side = -nz * dx + nx * dz >= 0 ? 1 : -1;
        this.pos.x = cx + nx * min - nz * side * this.speed * dt;
        this.pos.z = cz + nz * min + nx * side * this.speed * dt;
      }
    }

    // cuánto hay que agacharse: 1 cuando tiene una puerta encima
    doorAhead() {
      let k = 0, door = null;
      for (const d of this.doors) {
        const along = d.axis === 'x';
        const dist = Math.abs((along ? this.pos.x : this.pos.z) - d.at);
        const side = Math.abs((along ? this.pos.z : this.pos.x) - d.c);
        if (dist > 7.5 || side > d.w / 2 + 1.2) continue;
        const near = smooth(7.5, 3.8, dist) * smooth(d.w / 2 + 1.2, d.w / 2, side);
        if (near > k) { k = near; door = d; }
      }
      return { k, door };
    }

    walk(dt, player, eye) {
      const flat = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
      const way = this.waypoint(player);
      const stop = 1.0 + 2.4 * this.scale;
      const { k, door } = this.doorAhead();
      let want = 0, dx = 0, dz = 0, d = 0, heading = this.yaw;
      // va al mismo ritmo que el jugador (mismas velocidades que player.js): andar, correr, vadear o nadar
      const fast = player.keys.ShiftLeft || player.keys.ShiftRight;
      const wade = clamp(-player.pos.y / 1.2, 0, 1);
      const pace = player.swimming ? (fast ? 3.6 : 2.3) : (fast ? 5.4 : 3.1) * (1 - 0.45 * wade);
      if (!(way.final && flat < stop)) {
        dx = way.x - this.pos.x; dz = way.z - this.pos.z; d = Math.hypot(dx, dz);
        if (d > 0.05) { heading = Math.atan2(dx, dz); want = pace; }
      } else heading = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);

      // gira con peso; si tiene que darse la vuelta, frena y pivota dando pasitos
      const off = turn(this.yaw, heading);
      this.yaw += clamp(off * 3.5, -3, 3) * dt;
      want *= smooth(2.2, 0.5, Math.abs(off));
      this.speed += clamp(want - this.speed, -dt * 8, dt * 5);
      const step = Math.min(d, this.speed * dt);
      if (step > 0) {
        this.pos.x += dx / d * step;
        this.pos.z += dz / d * step;
        this.avoid(dt, dx / d, dz / d);
      }
      const pivot = Math.abs(off) > 0.35 ? Math.min(1, Math.abs(off)) * 0.55 : 0;
      const moving = this.speed > 0.15;

      // pisa el suelo que haya, también el fondo de las piscinas
      this.phys.key = '';
      const floor = this.phys.ground(this.pos.x, this.pos.z, 0.4, Math.max(this.pos.y + 2, 0.5));
      if (floor > -50) {
        const gap = floor - this.pos.y;
        this.pos.y += clamp(gap, -dt * 2.5, dt * 3.5);
      }

      // tamaño según el techo y, ante una puerta, se agacha y se recoge para caber
      const zone = this.zoneAt(this.pos.x, this.pos.z);
      if (zone) this.zone = zone;
      let fit = clamp((this.zone.ceil - 0.25 - Math.max(this.pos.y, -1.5)) / HEIGHT, 0.26, 1);
      if (door) {
        const room = (door.top - Math.max(this.pos.y, door.sill) - 0.12) / CROUCHED;
        fit += (Math.min(fit, room) - fit) * k;
      }
      this.scale += (fit - this.scale) * Math.min(1, dt * (fit < this.scale ? 3.2 : 0.8));
      this.crouch += clamp(k - this.crouch, -dt * 0.9, dt * 2.4);

      // ya lo tiene al alcance de la mano
      if (way.final && flat < stop + 0.35 && player.pos.y < this.pos.y + HEIGHT * this.scale) this.caught = true;
      this.reach += ((way.final ? smooth(stop + 8, stop + 1, flat) : 0) - this.reach) * Math.min(1, dt * 2.5);

      // empuja al jugador
      const near = 0.4 + 1.3 * this.scale;
      if (flat < near && Math.abs(player.pos.y - this.pos.y) < 3) {
        const push = (near - flat) * Math.min(1, dt * 3) / (flat || 1);
        player.moveAxis((player.pos.x - this.pos.x) * push, 0);
        player.moveAxis(0, (player.pos.z - this.pos.z) * push);
      }

      this.stride(dt, step, moving ? 1 : pivot, eye);
    }

    // los pasos avanzan con la distancia recorrida, para que los pies no patinen
    stride(dt, dist, target, eye) {
      this.gait += (target - this.gait) * Math.min(1, dt * 3);
      const before = Math.floor((this.phase - Math.PI / 2) / Math.PI);
      this.phase += dist * Math.PI / (3.2 * this.scale) + (dist < dt * 0.15 && target ? dt * 3.2 : 0);
      if (Math.floor((this.phase - Math.PI / 2) / Math.PI) === before || this.gait < 0.2) return;
      this.impact = 1;
      if (this.audio) this.audio.botStep(this.pos, this.scale);
      this.thud = Math.max(0, 1 - this.pos.distanceTo(eye) / 22) * this.scale;
      if (this.particles && this.pos.y < 0 && this.pos.y > -2) this.particles.splash(this.pos.x, this.pos.z, 1.4, 30, 1.2 * this.scale);
    }

    update(dt, player, camera) {
      this.time += dt;
      this.thud = Math.max(0, (this.thud || 0) - dt * 2.5);
      const eye = camera.position;
      if (this.state === 'wake') {
        this.t += dt;
        if (this.t > 8) { this.state = 'follow'; if (this.audio) this.audio.botGroan(this.pos); }
      } else if (this.state === 'follow') this.walk(dt, player, eye);
      this.pose(dt, player, eye);

      const d = this.pos.distanceTo(eye);
      const awake = this.state !== 'sleep';
      this.presence = awake ? Math.max(0, 1 - d / 25) * 0.7 : 0;
      this.glitch = awake ? Math.max(0, 1 - d / 9) * 0.12 : 0;
      this.root.visible = d < 80;
      return { shake: this.thud * 0.05 };
    }

    // coloca todas las articulaciones según esté dormido, despertando, caminando o agachado
    pose(dt, player, eye) {
      const m = this.m, now = this.time, t = this.state === 'follow' ? 99 : this.state === 'wake' ? this.t : -1;
      const open = smooth(0.8, 2.2, t) * (t < 2.2 && Math.sin(t * 22) > 0.2 ? 0.45 : 1);
      const lift = smooth(1.4, 3.0, t);        // levanta la cabeza
      const tuck = smooth(2.8, 4.6, t);        // recoge las piernas
      const rise = smooth(4.6, 7.4, t);        // se pone en pie
      const asleep = 1 - rise;
      const jolt = t > 0 && t < 2.6 ? Math.sin(t * 41) * Math.max(0, Math.sin(t * 7)) * 0.05 : 0; // calambres al arrancar
      const push = smooth(3.8, 4.8, t) * (1 - smooth(5.8, 7.0, t));  // apoya las manos para levantarse
      const stretch = smooth(6.8, 7.6, t) * (1 - smooth(8.0, 9.4, t)); // se desentumece
      this.impact = Math.max(0, this.impact - (dt || 0) * 3.2);
      const hit = Math.sin(this.impact * Math.PI) * rise;
      const g = this.gait * rise, c = this.crouch, reach = this.reach * (1 - c), grab = this.grab, plunge = this.plunge;
      const breathe = Math.sin(now * (t < 0 ? 0.9 : 1.6)) * 0.015;
      const idle = rise * (1 - this.gait);
      const sway = Math.sin(now * 0.55) * idle * (1 - grab);

      // piernas: apoyo y vuelo alternos; la cadera baja lo que pida la pierna que sostiene
      let support = 1.0;
      const poses = m.legs.map((leg) => {
        const p = this.phase + (leg.s > 0 ? 0 : Math.PI);
        const swing = Math.max(0, Math.cos(p));
        const stand = -0.1 - Math.sin(p) * 0.45 * g;
        const bend = 0.2 + Math.pow(swing, 1.4) * 1.05 * g + Math.max(0, -Math.cos(p)) * hit * 0.2;
        const upHip = stand * (1 - c) + (-1.3 - Math.sin(p) * 0.28 * g - swing * 0.2 * g) * c;
        const upKnee = bend * (1 - c) + (2.4 + swing * 0.3 * g) * c;
        const hip = (-1.55 * (1 - tuck) - 1.95 * tuck) * asleep + upHip * rise;
        const knee = (0.08 * (1 - tuck) + 2.25 * tuck) * asleep + upKnee * rise;
        support = Math.max(support, 0.65 + 2.05 * Math.cos(hip) + 1.85 * Math.cos(hip + knee));
        return { leg, hip, knee, swing, p };
      });
      m.pelvis.position.set(-Math.cos(this.phase) * 0.24 * g + sway * 0.18, support - hit * 0.14, 0);
      m.pelvis.rotation.set(0, Math.sin(this.phase) * 0.09 * g, Math.cos(this.phase) * 0.05 * g + sway * 0.025);
      for (const { leg, hip, knee, swing, p } of poses) {
        leg.hip.rotation.set(hip, 0, leg.s * (0.14 * asleep + 0.03 + 0.12 * c));
        leg.knee.rotation.x = knee;
        // planta en el suelo; al volar, despega la punta y cae de talón
        const roll = (swing * 0.35 - Math.max(0, Math.sin(p)) * swing * 0.6) * g;
        leg.foot.rotation.x = -(hip + knee) * Math.max(rise, tuck) + roll - 0.25 * (1 - tuck) * asleep;
      }

      m.torso.rotation.set(
        0.3 * (1 - lift) + tuck * asleep * 0.5 + (0.07 * g + hit * 0.05 + breathe) * rise + c * 1.42 + reach * 0.18 + grab * 0.22 + plunge * 0.45 - stretch * 0.22 + jolt,
        -Math.sin(this.phase) * 0.13 * g + sway * 0.06 + stretch * Math.sin(t * 3) * 0.1,
        -Math.cos(this.phase) * 0.04 * g + jolt);

      for (const arm of m.arms) {
        const swing = Math.sin(this.phase) * arm.s * g;
        const lag = Math.sin(this.phase - 0.6) * arm.s * g;   // el antebrazo va con retraso
        const shake = Math.sin(now * 29 + arm.s) * 0.035 * plunge;
        let x = -0.5 * asleep - 0.5 * tuck * asleep + (swing * 0.55 - 0.05) * rise - push * 0.35;
        let z = 0.16 + breathe + stretch * 0.9 + push * 0.2 + Math.sin(now * 0.9 + arm.s) * 0.03 * idle;
        let e = -0.75 * asleep - 0.3 * rise - Math.max(0, -lag) * 0.55 + push * 0.45 - stretch * 0.6;
        // agachado: brazos recogidos atrás, con los nudillos casi rozando el suelo
        x += (-0.25 + swing * 0.2 - x) * c;
        e += (-2.1 - e) * c;
        z += (0.06 - z) * c;
        // tiende las manos hacia ti
        x -= reach * (0.95 + Math.sin(now * 2.1 + arm.s) * 0.08) + grab * 1.25 - plunge * 0.55;
        e += reach * 0.15 + grab * 0.1 - plunge * 0.2;
        z -= reach * 0.1 + grab * 0.3;
        arm.shoulder.rotation.set(x + shake + jolt, 0, arm.s * z);
        arm.elbow.rotation.x = e - hit * 0.08;
        arm.hand.rotation.set(-lag * 0.3 - reach * 0.35, arm.s * (reach + grab) * 0.4, Math.sin(now * 1.3 + arm.s * 2) * 0.12 * idle);
        arm.fingers.forEach((f, i) => {
          const ripple = Math.sin(now * (2.2 + reach * 3) - i * 0.9 + arm.s) * (0.14 * idle + 0.22 * reach);
          const curl = 0.55 - 0.25 * lift - reach * 0.3 + grab * 0.55 + push * -0.3 - stretch * 0.35 + ripple * (1 - grab) + jolt * 4;
          f.a.rotation.set(0, 0, f.thumb ? -arm.s * (0.7 - reach * 0.35) : -arm.s * curl * 0.4);
          f.b.rotation.z = -arm.s * curl;
        });
      }

      // la mirada: el cuello y el ojo apuntan siempre al jugador
      for (const l of m.lids) l.lid.scale.y = 1 - open * 0.93;
      this.root.position.copy(this.pos);
      this.root.rotation.y = this.yaw;
      this.root.scale.setScalar(this.scale);
      let yaw = 0, pitch = 0.75 * (1 - lift), ex = 0, ey = 0;
      if (eye && lift > 0) {
        this.root.updateWorldMatrix(true, true);
        const at = m.neck.getWorldPosition(this.tmp || (this.tmp = V(0, 0, 0)));
        const dx = eye.x - at.x, dy = eye.y - (at.y + 1.2 * this.scale * (1 - c)), dz = eye.z - at.z;
        const want = turn(this.yaw + m.torso.rotation.y + m.pelvis.rotation.y, Math.atan2(dx, dz));
        yaw = clamp(want, -1.7, 1.7) * lift;
        const down = -Math.atan2(dy, Math.hypot(dx, dz)) - m.torso.rotation.x;
        pitch = clamp(down, -1.45, 0.85) * lift + pitch * (1 - lift);
        ex = clamp(want - yaw, -0.35, 0.35);
        ey = clamp(down - pitch, -0.3, 0.3);
      }
      const follow = dt ? Math.min(1, dt * 5) : 1;
      // ladea la cabeza despacio cuando te observa de cerca
      const tilt = Math.sin(now * 0.37) * 0.22 * idle * (1 - c) * (1 - grab) + grab * Math.sin(now * 0.8) * 0.2 + jolt * 3 + stretch * Math.sin(t * 4.5) * 0.45;
      m.neck.rotation.order = 'YXZ';
      m.neck.rotation.y += (yaw - m.neck.rotation.y) * follow;
      m.neck.rotation.x += (pitch + hit * 0.07 - m.neck.rotation.x) * follow;
      m.neck.rotation.z += (tilt - m.neck.rotation.z) * follow;
      m.head.position.y = 0.55 - c * 0.3 + reach * 0.12;
      m.head.position.z = reach * 0.25;
      m.look.rotation.order = 'YXZ';
      m.look.rotation.set(ey, ex, now * (0.25 + reach * 2.5 + grab * 3) * open);
      m.look.scale.setScalar(1 - Math.max(reach, grab) * 0.22 + Math.sin(now * 2.3) * 0.02); // el iris se cierra sobre ti

      // luces: ojo, horno y piloto
      const pulse = 0.9 + Math.sin(now * (3 + reach * 9)) * 0.1;
      this.mats.eye.color.setRGB(3.6, 1.9 - reach * 1.1 - grab * 1.1, 0.35).multiplyScalar(open * pulse);
      this.mats.furnace.color.setRGB(2.4, 0.7, 0.12).multiplyScalar(open * (0.75 + Math.sin(now * 11) * 0.12 + Math.sin(now * 7.3) * 0.13));
      this.mats.lamp.color.setRGB(2.6, 0.12, 0.08).multiplyScalar(t < 0 ? 0.12 : (Math.sin(now * 5) > 0 ? 1 : 0.15));

      m.needles.forEach((n, i) => { n.rotation.z = 2.0 - open * 2.6 - Math.sin(now * (7 + i * 3)) * 0.12 * open - hit * 0.5; });
      m.wheels.forEach((w, i) => { w.rotation.x += (dt || 0) * (i ? -1 : 1) * (g * 1.8 + (t > 0 && t < 8 ? 1.2 : 0)); });
      this.puffSteam(dt || 0, t);
    }

    puffSteam(dt, t) {
      this.puff -= dt;
      const busy = t > 3 && t < 8;
      if (dt && t >= 0 && this.puff <= 0) {
        this.puff = busy ? 0.08 : 0.55;
        const s = this.steam[this.nextSteam++ % this.steam.length];
        const side = this.nextSteam % 2 ? 1 : -1;
        this.m.torso.updateWorldMatrix(true, false);
        s.position.set(side * 0.85, 4.4, -1.5).applyMatrix4(this.m.torso.matrixWorld);
        s.userData = { life: 2.6, size: this.scale };
      }
      for (const s of this.steam) {
        const u = s.userData;
        if (u.life <= 0) { s.material.opacity = 0; continue; }
        u.life -= dt;
        s.position.y += dt * 1.1;
        s.scale.setScalar((0.5 + (2.6 - u.life) * 0.9) * u.size);
        s.material.opacity = Math.max(0, u.life / 2.6) * 0.45;
      }
    }
  }

  Bot.HEIGHT = HEIGHT;
  return Bot;
})();
