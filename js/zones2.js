// Segunda ala del complejo: 18 zonas basadas en images (6) a images (23).
window.GAME = window.GAME || {};

GAME.newDoors = function (door) {
  const d = (a, b, axis, at, c) => door(a, b, axis, at, c, { sill: 0.35, top: 3.6 });
  const row = (ids, xs, c) => xs.map((x, i) => d(ids[i], ids[i + 1], 'x', x, c));
  return [
    d('bovedas', 'ambar', 'z', 130, 29),
    d('ondas', 'umbrales', 'z', 130, 73.5),
    d('sol', 'escalera', 'z', 130, 109),
    d('abismo', 'azotea', 'z', 130, 136),
    ...row(['orilla', 'ambar', 'umbrales', 'niebla', 'escalera', 'azotea'], [26, 52, 78, 104, 130], 150),
    d('orilla', 'rosa', 'z', 170, 13),
    d('umbrales', 'columnas', 'z', 170, 65),
    d('niebla', 'puentes', 'z', 170, 91),
    d('azotea', 'noche', 'z', 170, 143),
    ...row(['rosa', 'helice', 'columnas', 'puentes', 'lucernario', 'noche'], [26, 52, 78, 104, 130], 214),
    d('rosa', 'coliseo', 'z', 220, 13),
    d('helice', 'infinito', 'z', 220, 44),
    d('columnas', 'mosaico', 'z', 220, 68),
    d('puentes', 'brumoso', 'z', 220, 91),
    d('lucernario', 'luces', 'z', 220, 118),
    d('noche', 'coloso', 'z', 220, 146),
    ...row(['coliseo', 'infinito', 'mosaico', 'brumoso', 'luces', 'coloso'], [36, 62, 84, 108, 136], 274)
  ];
};

GAME.newZones = function (zone, doors) {
  const { circlePts } = GAME.World;
  const PI = Math.PI;
  const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const smooth = (pts, n = 90) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true)
    .getPoints(n).slice(0, -1).map(v => [v.x, v.z]);
  const P = (tile, floor, ceil, extra = {}) => ({
    tile: { color: tile }, floor: { color: floor }, ceil: { color: ceil },
    chrome: { kind: 'chrome' }, black: { kind: 'black' }, ...extra
  });
  let seed = 11;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const plastic = (color, rough) => ({ kind: 'plastic', color, rough });
  const plaster = (color) => ({ kind: 'plaster', color });

  // suelo seco perimetral con la piscina recortada
  const deck = (z, holes, m = 0.5) => {
    const [x0, z0, x1, z1] = z.rect;
    z.slab(rect(x0 + m, z0 + m, x1 - m, z1 - m), holes, z.depth, 0.35, 'floor');
  };
  const arches = (from, step, n, w, bottom, top, type = 'arch') =>
    Array.from({ length: n }, (_, i) => ({ type, c: from + i * step, w, bottom, top }));
  const leaves = (z, x, y, zz, count, spread) => {
    for (let i = 0; i < count; i++) {
      const g = new THREE.PlaneGeometry(0.4, 1);
      g.translate(0, 0.5, 0); g.rotateX(0.3 + rnd()); g.rotateY(rnd() * PI * 2);
      g.translate(x + (rnd() - 0.5) * spread, y, zz + (rnd() - 0.5) * spread);
      z.mesh(g, 'leaf');
    }
  };
  const solidMesh = (z, geo, x, y, zz, key) => { geo.translate(x, y, zz); z.mesh(geo, key, { uvWorld: true }); };
  const balls = (z, list) => list.forEach(([x, zz], i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 18), z.mat(['ballA', 'ballB', 'ballC'][i % 3]));
    m.position.set(x, 0.12, zz);
    z.floaters.push({ mesh: m, y: 0.12, phase: rnd() * 6 });
    z.group.add(m);
  });
  const ballMats = { ballA: plastic(0xe86a9a), ballB: plastic(0xe8c84a), ballC: plastic(0x6a86d8) };

  // ---------------- fila 1 ----------------
  zone({
    id: 'orilla', name: 'LA ORILLA CURVA', rect: [0, 130, 26, 170], ceil: 5.5, depth: -1.4,
    amb: 0x34453f, lampColor: 0xd8fff0, fog: 0x203630, fogDensity: 0.02,
    water: { deep: 0x126068, absorb: [0.7, 0.16, 0.14] },
    palette: P(0xc4d6cc, 0xb4c8be, 0xa8bcb2),
    view: { pos: [8.5, 0.35, 133.5], yaw: PI + 0.22, pitch: -0.14 }
  }, (z) => {
    z.shell(doors);
    deck(z, [smooth([[10, 136], [17, 137], [22, 143], [22.4, 152], [21, 160], [17, 163], [15, 156], [13, 148], [9.5, 143]])]);
    for (const [r, top] of [[3.2, -0.85], [2.3, -0.45], [1.4, -0.08]]) z.slab(circlePts(22, 147, r, 32), [], z.depth, top, 'floor');
    z.cyl(6, 150, 2.6, 0.35, z.ceil);
    z.wall('x', 161, 12, 22.5, -1.4, 5.5, [{ type: 'arch', c: 17, w: 5, bottom: -1.4, top: 4 }], 'tile', 1.4);
    z.box(14.5, -1.4, 166.5, 19.5, 4, 166.7, 'black', false);
    // foco tirado en el suelo, todavía encendido
    z.tube([[8.9, 0.4, 140], [8.3, 0.38, 141.4], [9.2, 0.38, 142.2], [8.4, 0.38, 144]], 0.025, 'black', 30, 6);
    const head = new THREE.CylinderGeometry(0.22, 0.13, 0.4, 20);
    head.rotateZ(-0.9);
    solidMesh(z, head, 8.9, 0.68, 140, 'chrome');
    z.tube([[8.9, 0.35, 140], [8.9, 0.6, 140]], 0.03, 'chrome', 2, 8);
    z.lampMesh(new THREE.SphereGeometry(0.14, 16, 10), 9.06, 0.82, 140);
    z.light(9.3, 1.1, 140, 9, 0xfff2d0);
    for (const [x, zz] of [[13, 138], [16, 150], [9, 164]]) z.light(x, 4.8, zz, 14);
    z.ladder(10.4, 137.5, 0.8, 0.6);
    z.key = { pos: [5, 5, 135], target: [18, 0, 156], intensity: 55, color: 0xd0ffe8 };
  });

  zone({
    id: 'ambar', name: 'SALÓN DE ÁMBAR', rect: [26, 130, 52, 170], ceil: 5, depth: -0.8,
    amb: 0x3c1c12, lampColor: 0xff9a52, fog: 0x2a0e08, fogDensity: 0.024, caustic: 0.8, hum: 0.2,
    water: { deep: 0x3a140a, absorb: [0.2, 0.55, 0.7] },
    palette: P(0xc4866a, 0x9a6a56, 0xb87a62, { leaf: { kind: 'leaf', color: 0x776644 } }),
    view: { pos: [40, -0.8, 133.5], yaw: PI, pitch: 0.05 }
  }, (z) => {
    z.shell(doors);
    for (const [x, zz] of [[41, 150], [46, 159], [32, 162], [45, 142]]) z.cyl(x, zz, 0.75, -0.8, z.ceil);
    z.box(35.4, -0.8, 154, 37.4, 5, 157);
    for (const [x, zz] of [[33, 141], [40, 164]]) {
      z.slab(circlePts(x, zz, 3.2), [], -0.8, 0.15);
      for (let i = 0; i < 10; i++) {
        const a = i * PI / 5;
        z.cyl(x + Math.cos(a) * 2.8, zz + Math.sin(a) * 2.8, 0.14, 0.15, 3, 'tile', { seg: 12 });
      }
      z.slab(circlePts(x, zz, 3.3), [circlePts(x, zz, 2.3)], 3, 3.45, 'tile', false);
      z.light(x, 2.6, zz, 9);
      for (const s of [-3.6, 3.6]) { z.cyl(x + s, zz, 0.4, -0.8, 0.3, 'tile', { open: false }); leaves(z, x + s, 0.3, zz, 26, 0.5); }
    }
    z.slab(rect(26.5, 130.5, 51.5, 169.5), [smooth([[30, 136], [39, 134], [48, 138], [48.5, 152], [47, 164], [39, 167], [30, 163], [29.5, 150]])], 4.2, 5, 'ceil', false);
    for (const [x, zz] of [[49, 140], [44, 156], [29, 154]]) z.light(x, 3.8, zz, 12);
    z.key = { pos: [50, 4, 148], target: [30, 0, 156], intensity: 80, color: 0xff8a3c };
  });

  zone({
    id: 'umbrales', name: 'LOS UMBRALES', rect: [52, 130, 78, 170], ceil: 7, depth: -1.1,
    amb: 0x2c4440, lampColor: 0xd8fff6, fog: 0x16302c, fogDensity: 0.022, hum: 0.15,
    water: { deep: 0x0a5c54, absorb: [0.75, 0.15, 0.18] },
    palette: P(0xcfe0da, 0x9cc8bc, 0xb8ccc6),
    view: { pos: [60, -1.1, 138], yaw: PI + 0.2, pitch: 0.06 }
  }, (z) => {
    z.shell(doors, { ceiling: false });
    z.slab(rect(52, 130, 78, 170), [rect(57, 140, 72, 154)], 7, 7.4, 'ceil', false);
    z.box(57, 8.8, 140, 72, 9, 154, 'ceil', false);
    for (const [a, b, c, d] of [[57, 140, 57.3, 154], [71.7, 140, 72, 154], [57, 140, 72, 140.3], [57, 153.7, 72, 154]])
      z.box(a, 7.4, b, c, 8.8, d, 'tile', false);
    z.wall('x', 151, 55.5, 68, -1.6, 7, [{ type: 'rect', c: 60, w: 5, bottom: -1.1, top: 4.4 }], 'tile', 1.4);
    z.wall('z', 68, 141, 151.7, -1.6, 7, [{ type: 'rect', c: 146, w: 4.4, bottom: -1.1, top: 4.8 }], 'tile', 1.4);
    z.wall('x', 158, 55.5, 66, -1.6, 7, [{ type: 'rect', c: 60, w: 3.4, bottom: -1.1, top: 3.6 }], 'tile', 1);
    z.wall('x', 164, 56, 66, -1.6, 7, [{ type: 'rect', c: 60, w: 2.2, bottom: -1.1, top: 2.8 }], 'tile', 1);
    z.box(58.6, -1.1, 166, 61.4, 2.8, 166.2, 'black', false);
    for (const [x, zz] of [[64, 143], [73, 148], [60, 155]]) z.light(x, 5.6, zz, 11);
    z.key = { pos: [56, 6.4, 133], target: [70, 0, 150], intensity: 60, color: 0xd0fff0 };
  });

  zone({
    id: 'niebla', name: 'BAÑOS DE NIEBLA', rect: [78, 130, 104, 170], ceil: 6.6, depth: -1.8,
    amb: 0x74827f, lampColor: 0xf2ffff, fog: 0xa9b8b6, fogDensity: 0.04, wave: 0.35, hum: 0.8,
    water: { deep: 0x3c7880, absorb: [0.4, 0.12, 0.1] },
    palette: P(0xe4ebe8, 0xc4d0cc, 0xd4dcd8),
    view: { pos: [91, 0.35, 133], yaw: PI, pitch: -0.08 }
  }, (z) => {
    z.shell(doors);
    deck(z, [rect(87, 135, 95, 164)]);
    for (const x of [84, 98]) z.wall('z', x, 134, 165, 0.35, 6.6, arches(137.5, 4.8, 6, 3.6, 0.35, 4.6), 'tile', 0.9);
    for (let zz = 141; zz <= 161; zz += 6.6)
      z.wall('x', zz, 84.45, 97.55, 3.4, 6.6, [{ type: 'arch', c: 91, w: 11.6, bottom: -4, top: 6.2 }], 'tile', 0.6);
    z.wall('x', 166, 84.45, 97.55, 0.35, 6.6, [{ type: 'rect', c: 91, w: 2.2, bottom: 0.35, top: 3.2 }], 'tile', 0.5);
    z.lampMesh(new THREE.BoxGeometry(1.1, 2.7, 0.08), 91.5, 1.75, 167.4);
    z.light(91, 2.4, 167, 14);
    for (const zz of [138, 144.3, 151, 157.6]) z.panel(91, zz, 4, 0.9, 13);
  });

  zone({
    id: 'escalera', name: 'LA ESCALA', rect: [104, 130, 130, 170], ceil: 11, depth: -2.6,
    amb: 0x34402a, lampColor: 0xf6ffd8, fog: 0x263020, fogDensity: 0.014, hum: 1, wave: 0.25,
    water: { deep: 0x06483c, absorb: [0.65, 0.15, 0.2] },
    palette: P(0xc9d0a8, 0xbcc29a, 0xaab092, { strapA: plastic(0x3f8a72, 0.6), strapB: plastic(0xd8c8b0, 0.6) }),
    view: { pos: [117.5, 0.35, 133.8], yaw: PI, pitch: 0.03 }
  }, (z) => {
    z.shell(doors);
    deck(z, [rect(109, 139, 125, 161)]);
    z.box(116, 5.4, 169.3, 118.6, 7.8, 169.5, 'black', false);
    z.lampMesh(new THREE.BoxGeometry(0.6, 0.18, 0.08), 117.3, 8.25, 169.4);
    for (const x of [116.9, 117.7]) z.tube([[x, 0.35, 168.6], [x, 6.3, 169.3]], 0.05, 'chrome', 2, 8);
    for (let y = 0.7; y < 6; y += 0.36) {
      const zz = 168.6 + (y - 0.35) * 0.118;
      z.tube([[116.9, y, zz], [117.7, y, zz]], 0.03, 'chrome', 2, 6);
    }
    // tumbonas
    for (const zz of [147, 151.5, 156]) {
      for (let i = 0; i < 9; i++) z.box(126.2 + i * 0.24, 0.72, zz, 126.38 + i * 0.24, 0.77, zz + 0.9, i % 2 ? 'strapA' : 'strapB', false);
      for (let i = 0; i < 5; i++) z.box(128.35 + i * 0.13, 0.8 + i * 0.17, zz, 128.47 + i * 0.13, 0.94 + i * 0.17, zz + 0.9, i % 2 ? 'strapA' : 'strapB', false);
      for (const s of [0, 0.9]) {
        z.tube([[126.2, 0.75, zz + s], [128.3, 0.75, zz + s], [129, 1.7, zz + s]], 0.035, 'chrome', 20, 6);
        z.tube([[126.4, 0.35, zz + s], [126.6, 0.75, zz + s]], 0.03, 'chrome', 2, 6);
        z.tube([[128.4, 0.35, zz + s], [128.1, 0.75, zz + s]], 0.03, 'chrome', 2, 6);
      }
      z.solidRect(126.2, 0.35, zz, 129, 0.8, zz + 0.9);
    }
    z.panel(119, 160, 3, 1.4, 45);
    z.light(117.3, 8, 168, 7, 0x9cffb0);
    z.light(110, 8, 140, 18);
    z.key = { pos: [120, 10, 140], target: [117, 0, 165], intensity: 90, color: 0xf4ffd0 };
  });

  zone({
    id: 'azotea', name: 'AZOTEA DE MEDIANOCHE', rect: [130, 130, 156, 170], ceil: 16, depth: -2,
    amb: 0x503650, lampColor: 0xd8b0d0, fog: 0x34204a, fogDensity: 0.006, caustic: 0.4, hum: 0, wave: 0.2,
    water: { deep: 0x0a2c48, absorb: [0.7, 0.2, 0.12] },
    palette: P(0xc0a0b0, 0xb294a6, 0xb69cae, {
      sky: { kind: 'skybox' }, cloud: { kind: 'glow', color: 0x8c7492, power: 1 },
      glass: { kind: 'glass' }, chair: plastic(0xf0ecee, 0.35), leaf: { kind: 'leaf' }
    }),
    view: { pos: [144, 0.35, 165.5], yaw: -0.22, pitch: -0.03 }
  }, (z) => {
    z.shell(doors, { ceiling: false });
    deck(z, [rect(137, 139, 148, 154)]);
    // la pared este deja libre la puerta a EL MIRADOR ROSA (z 137)
    for (const [a, b, y] of [[130.5, 135.3, -2], [135.3, 138.7, 3.6], [138.7, 169.5, -2]]) z.box(155.3, y, a, 155.45, 16, b, 'sky', false);
    z.box(130.5, 15.6, 130.5, 155.4, 15.75, 169.5, 'sky', false);
    for (const [a, b] of [[130.5, 135], [139, 169.5]]) {
      z.box(152.2, 0.35, a, 155.3, 0.6, b, 'cloud', false);
      z.box(152, 0.35, a, 152.12, 1.45, b, 'glass');
      z.tube([[152.06, 1.48, a], [152.06, 1.48, (a + b) / 2], [152.06, 1.48, b]], 0.035, 'chrome', 4, 8);
    }
    for (let zz = 131; zz < 170; zz += 3) if (zz < 135 || zz > 139) z.box(152, 0.35, zz, 152.14, 1.45, zz + 0.08, 'chrome', false);
    z.box(139.2, 0.35, 130.5, 147, 9.5, 132.6);
    z.box(131.5, 0.35, 130.5, 133.6, 6, 134);
    z.box(130.5, 0.35, 156, 132.4, 12, 169.5);
    // silla blanca de plástico
    const cx = 143, cz = 158.5;
    for (const [dx, dz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]])
      z.tube([[cx + dx * 1.15, 0.35, cz + dz * 1.15], [cx + dx, 0.85, cz + dz]], 0.04, 'chair', 2, 8);
    z.box(cx - 0.36, 0.83, cz - 0.36, cx + 0.36, 0.9, cz + 0.36, 'chair', false);
    for (const dx of [-0.3, -0.1, 0.1, 0.3]) z.box(cx + dx - 0.04, 0.9, cz + 0.3, cx + dx + 0.04, 1.6, cz + 0.36, 'chair', false);
    z.box(cx - 0.36, 1.55, cz + 0.29, cx + 0.36, 1.68, cz + 0.37, 'chair', false);
    for (const dx of [-0.36, 0.36]) z.tube([[cx + dx, 0.88, cz - 0.3], [cx + dx, 1.16, cz - 0.28], [cx + dx, 1.18, cz + 0.32]], 0.04, 'chair', 16, 8);
    z.solidRect(cx - 0.4, 0.35, cz - 0.4, cx + 0.4, 1.2, cz + 0.4);
    z.cyl(132, 148, 0.45, 0.35, 0.95, 'tile', { open: false });
    leaves(z, 132, 0.95, 148, 30, 0.4);
    for (const [x, zz] of [[135, 134], [150, 150], [134, 160]]) z.light(x, 6, zz, 14);
    z.light(142, -1, 147, 5, 0x60b0ff);
    z.key = { pos: [151, 11, 164], target: [136, 0, 140], intensity: 120, color: 0xd8a0d8 };
  });

  // ---------------- fila 2 ----------------
  zone({
    id: 'rosa', name: 'GALERÍA ROSA', rect: [0, 170, 26, 220], ceil: 8, depth: -1.6,
    amb: 0x6a3e3e, lampColor: 0xffc8b4, fog: 0x6a3a3c, fogDensity: 0.016, wave: 0.45,
    water: { deep: 0x1c6c60, absorb: [0.6, 0.13, 0.18] },
    palette: P(0xe8a49c, 0xe4d0c8, 0x9ccab8, { mint: { color: 0xa8d8c4 } }),
    view: { pos: [13, 0.35, 172.6], yaw: PI, pitch: -0.05 }
  }, (z) => {
    z.shell(doors);
    deck(z, [rect(10.5, 175, 15.5, 208)]);
    for (let zz = 180; zz <= 204; zz += 8) {
      for (const x of [6.6, 19.4]) z.cyl(x, zz + 4, 0.8, 0.35, 5, 'mint', { seg: 18 });
      z.wall('x', zz, 4, 22, 3.6, 8, [{ type: 'arch', c: 13, w: 14, bottom: -6, top: 7.3 }], zz % 16 === 4 ? 'tile' : 'mint', 0.8);
      for (const x of [5, 21]) { z.cyl(x, zz, 0.55, 0.35, 3.6, 'tile', { seg: 14 }); z.lampMesh(new THREE.SphereGeometry(0.14, 12, 10), x + (x < 13 ? 0.65 : -0.65), 3, zz); z.light(x + (x < 13 ? 1 : -1), 3, zz, 5); }
    }
    for (let zz = 177; zz < 210; zz += 0.6) for (const x of [1.0, 25]) {
      if (Math.abs(zz - 214) > 3 && !(x === 1 && Math.abs(zz - 190) < 2.4)) z.cyl(x, zz, 0.22, 0.35, 6, 'tile', { solid: false, seg: 8 });
    }
    for (let i = 0; i < 5; i++) {
      const w = 7.4 - i * 0.9;
      z.wall('x', 214.5 + i * 0.7, 8.6, 17.4, 0.35, 6.4 - i * 0.4, [{ type: 'arch', c: 13, w, bottom: 0.35, top: 5.6 - i * 0.55 }], i % 2 ? 'mint' : 'tile', 0.4);
    }
    z.box(11.3, 0.35, 218, 14.7, 3, 218.2, 'mint', false);
    for (const zz of [176, 188, 200, 212]) { z.dome(13, zz, 0.3, 11); }
    z.key = { pos: [8, 7, 174], target: [15, 0, 198], intensity: 50, color: 0xffd0c0 };
  });

  zone({
    id: 'helice', name: 'LA HÉLICE', rect: [26, 170, 52, 220], ceil: 8, depth: -1.0,
    amb: 0x14242c, lampColor: 0xb8e4ee, fog: 0x08161c, fogDensity: 0.025, hum: 0.2, wave: 0.4,
    water: { deep: 0x062830, absorb: [0.7, 0.25, 0.2] },
    palette: P(0x6f94a4, 0x567886, 0x50707c, { warm: { color: 0xc8a898 }, slide: plastic(0xa8c8cc, 0.3) }),
    view: { pos: [38, -1, 175], yaw: PI, pitch: 0.1 }
  }, (z) => {
    z.shell(doors);
    z.wall('x', 184, 29.5, 48.5, -1.6, 8, [{ type: 'arch', c: 38, w: 6.6, bottom: -1, top: 5.6 }, { type: 'arch', c: 46, w: 3, bottom: -1, top: 3.6 }], 'tile', 1.6);
    z.wall('x', 193, 29.5, 48.5, -1.6, 8, [{ type: 'arch', c: 36, w: 4.6, bottom: -1, top: 4.8 }, { type: 'arch', c: 45, w: 4, bottom: -1, top: 4.4 }], 'tile', 1);
    z.cyl(35.5, 205, 0.4, -1, 8);
    const pts = [];
    for (let i = 0; i <= 60; i++) {
      const a = i / 60 * PI * 7;
      pts.push([35.5 + Math.cos(a) * 2.2, 7 - i / 60 * 6.8, 205 + Math.sin(a) * 2.2]);
    }
    z.tube(pts, 0.55, 'slide', 240, 16);
    z.solidCircle(35.5, 205, 2.6, -1, 3);
    z.slab(circlePts(35.5, 205, 4.2), [circlePts(35.5, 205, 3.6)], -1, -0.15, 'floor');
    z.box(31, -1, 213, 49, 8, 213.6, 'warm', false);
    z.light(33, 5, 208, 20, 0xffc8a8);
    z.light(38, 7, 188, 11);
    z.light(46, 5, 200, 7);
    z.light(30, 4.5, 177, 8);
    z.key = { pos: [46, 7.4, 198], target: [34, 0, 207], intensity: 60, color: 0xc8f0ff };
  });

  zone({
    id: 'columnas', name: 'LAS COSTILLAS', rect: [52, 170, 78, 220], ceil: 7.5, depth: -1.3,
    amb: 0x687274, lampColor: 0xffffff, fog: 0x7c888a, fogDensity: 0.012, hum: 0.9,
    water: { deep: 0x2a6c64, absorb: [0.5, 0.14, 0.15] },
    palette: P(0xeef0f0, 0xc8d4d0, 0xdce0e0, { smoothW: plastic(0xe4e8e8, 0.2) }),
    view: { pos: [66.5, -1.3, 174.5], yaw: PI + 0.1, pitch: 0.06 }
  }, (z) => {
    z.shell(doors);
    for (let zz = 180; zz <= 204; zz += 8) for (const s of [-1, 1]) {
      const x = 65 + s * 7;
      z.tube([[x + s * 1.4, -1.5, zz], [x, 1.5, zz], [x - s * 0.2, 4, zz], [x + s * 1.2, 7.8, zz]], 1.05, 'smoothW', 48, 32);
      z.solidCircle(x, zz, 1.3, -1.3, 7.5);
    }
    for (let zz = 184; zz <= 200; zz += 8) for (const x of [52.54, 77.46]) {
      const s = new THREE.Shape();
      s.moveTo(-0.45, -1.2); s.lineTo(-0.45, 1.2); s.absarc(0, 1.2, 0.45, PI, 0, true); s.lineTo(0.45, -1.2); s.absarc(0, -1.2, 0.45, 0, PI, true);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false });
      g.rotateY(PI / 2);
      solidMesh(z, g, x - 0.04, 3.2, zz, 'black');
    }
    for (let zz = 178; zz <= 210; zz += 8) for (const x of [61, 69]) z.panel(x, zz, 2, 2, 11);
    z.key = { pos: [56, 7, 176], target: [70, 0, 196], intensity: 60, color: 0xffffff };
  });

  zone({
    id: 'puentes', name: 'LOS PUENTES DE BARRO', rect: [78, 170, 104, 220], ceil: 9, depth: -0.9,
    amb: 0x5a4434, lampColor: 0xffdcae, fog: 0x6c5444, fogDensity: 0.016, hum: 0, wave: 1.8,
    water: { deep: 0x244c48, absorb: [0.45, 0.2, 0.2] },
    palette: P(0xd4b49a, 0x8cb4ac, 0x8a6c58, {
      wallC: plaster(0xd8bca0), brick: { color: 0xb08268, rough: 1 }, mint: plaster(0xc4e4cc)
    }),
    view: { pos: [91, -0.9, 175], yaw: PI, pitch: 0.0 }
  }, (z) => {
    z.shell(doors);
    // puentes: medio anillo con grosor
    const bridge = (x, zz, r, len) => {
      const s = new THREE.Shape();
      s.absarc(0, 0, r + 0.55, 0, PI, false);
      s.lineTo(-r, 0);
      s.absarc(0, 0, r, PI, 0, true);
      s.closePath();
      const g = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false, curveSegments: 32 });
      solidMesh(z, g, x, -0.2, zz - len / 2, 'brick');
      for (const side of [-1, 1]) z.solidRect(x + side * r - (side < 0 ? 0.55 : 0), -0.9, zz - len / 2, x + side * r + (side > 0 ? 0.55 : 0), 0.5, zz + len / 2);
      z.solidRect(x - r, r - 0.2, zz - len / 2, x + r, r + 0.35, zz + len / 2);
    };
    for (const [x, zz] of [[85, 184], [85, 190.5], [85, 197], [97.5, 186], [97.5, 195]]) bridge(x, zz, 2.1, 4);
    for (const x of [81.6, 100.4]) z.wall('z', x, 180, 206, -1.4, 9, arches(184, 6, 4, 4.4, -0.9, 5.6), 'wallC', 0.8);
    z.wall('x', 208, 82, 100, -1.4, 9, arches(86, 5, 3, 3.6, -0.9, 5), 'wallC', 0.9);
    for (const x of [88.5, 93.5]) z.box(x - 0.6, -0.9, 205.6, x + 0.6, 7, 207.6, 'mint');
    for (const zz of [180, 194]) z.light(91, 7.4, zz, 24);
    z.light(84, 5, 213, 10);
    z.light(98, 5, 203, 8);
    z.key = { pos: [102, 8, 176], target: [86, 0, 200], intensity: 150, color: 0xffd8a0 };
  });

  zone({
    id: 'lucernario', name: 'EL LUCERNARIO', rect: [104, 170, 130, 220], ceil: 11, depth: -1.2,
    amb: 0x44604c, lampColor: 0xffe4a4, fog: 0x4a7060, fogDensity: 0.012, caustic: 1.8, hum: 0,
    bandColor: new THREE.Color(0.7, 0.55, 0.28),
    water: { deep: 0x047c70, absorb: [0.6, 0.07, 0.11] },
    palette: P(0xdcd8b4, 0xb8dcc0, 0xc4c4a0, {
      sun: { color: 0xe0dcb8, band: new THREE.Vector4(6.5, 1.4, 1.2, 5.5) }, skyw: { kind: 'glow', color: 0xbfe8ff, power: 1.8 }
    }),
    view: { pos: [110, -1.2, 176], yaw: PI + 0.42, pitch: 0.2 }
  }, (z) => {
    z.shell(doors, { ceiling: false });
    z.slab(rect(104, 170, 130, 220), [circlePts(120, 196, 5)], 11, 11.6, 'ceil', false);
    z.cyl(120, 196, 5, 11.6, 13.5, 'tile', { inside: true, solid: false });
    const sky = new THREE.CircleGeometry(5, 48);
    sky.rotateX(PI / 2);
    solidMesh(z, sky, 120, 13.4, 196, 'skyw');
    for (const [x, zz, r] of [[121, 190, 1.1], [114, 200, 1.4], [122, 206, 1], [110, 190, 0.8]]) z.cyl(x, zz, r, -1.2, 11);
    z.wall('x', 209, 107.5, 126.5, -1.7, 11, [{ type: 'arch', c: 112, w: 5, bottom: -1.2, top: 4.6 }, { type: 'arch', c: 122, w: 4, bottom: -1.2, top: 4 }], 'sun', 1.2);
    z.wall('z', 108, 184, 206, -1.7, 4.4, [{ type: 'arch', c: 189, w: 5, bottom: -1.2, top: 3.8 }, { type: 'arch', c: 199, w: 5, bottom: -1.2, top: 3.8 }], 'sun', 1);
    // balcones curvos
    for (const [x, zz, r, y] of [[126, 200, 6, 4.8], [108, 195, 5, 6.6], [120, 213, 6, 7.2]]) {
      z.slab(circlePts(x, zz, r, 40).map(([a, b]) => [Math.max(104.5, Math.min(129.5, a)), Math.max(170.5, Math.min(219.5, b))]), [], y, y + 0.9, 'tile', false);
    }
    for (let i = 0; i < 12; i++) z.box(111 + i * 0.55, 3 + i * 0.3, 207.2, 111.55 + i * 0.55, 3.3 + i * 0.3, 208.4, 'tile', false);
    z.light(120, 10, 196, 45);
    z.light(111, 4, 213, 14);
    z.light(126, 3.5, 183, 10);
    z.key = { pos: [118, 12.8, 194], target: [123, 0, 201], intensity: 320, color: 0xfff0c0 };
  });

  zone({
    id: 'noche', name: 'EL CIELO PINTADO', rect: [130, 170, 156, 220], ceil: 7, depth: -1.7,
    amb: 0x14204c, lampColor: 0x8cb4ff, fog: 0x06103a, fogDensity: 0.02, hum: 0, wave: 1.3,
    water: { deep: 0x062c54, absorb: [0.6, 0.2, 0.09] },
    palette: P(0x6a80b8, 0x566ca6, 0xffffff, {
      ceil: { kind: 'clouds' }, cap: plastic(0x5a1620, 0.4), dot: plastic(0xc8ccd8, 0.5), leaf: { kind: 'leaf', color: 0x30486a }
    }),
    view: { pos: [139.4, 0.05, 177], yaw: PI - 0.03, pitch: -0.04 }
  }, (z) => {
    z.shell(doors);
    deck(z, [[[137.4, 175], [141.4, 175], [141.6, 184], [143.6, 192], [145, 200], [143, 208], [143, 214], [139.2, 214], [139.2, 207], [141, 200], [139.8, 193], [137.6, 185]]]);
    const mx = 146.6, mz = 193;
    z.cyl(mx, mz, 0.28, 0.35, 3.4);
    const cap = new THREE.SphereGeometry(2.3, 40, 20, 0, PI * 2, 0, PI / 2);
    cap.scale(1, 0.65, 1);
    solidMesh(z, cap, mx, 3.2, mz, 'cap');
    const under = new THREE.CircleGeometry(2.3, 40);
    under.rotateX(PI / 2);
    solidMesh(z, under, mx, 3.2, mz, 'cap');
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, h = 0.25 + (i % 5) * 0.16, rr = Math.cos(h * 1.4) * 2.28;
      const dot = new THREE.SphereGeometry(0.16, 10, 8);
      solidMesh(z, dot, mx + Math.cos(a) * rr, 3.2 + Math.sin(h * 1.4) * 1.52, mz + Math.sin(a) * rr, 'dot');
    }
    for (let i = 0; i < 90; i++) leaves(z, 151 + rnd() * 3, 0.35, 198 + rnd() * 12, 1, 0.5);
    for (const zz of [188, 203]) for (const x of [130.55, 155.45]) {
      z.lampMesh(new THREE.BoxGeometry(0.08, 1.8, 0.4), x, 2.6, zz);
      z.light(x + (x < 143 ? 0.7 : -0.7), 2.6, zz, 9);
    }
    z.light(141, 6, 180, 8);
    z.light(141, -1, 196, 6, 0x70d0ff);
  });

  // ---------------- fila 3 ----------------
  zone({
    id: 'coliseo', name: 'EL COLISEO DE AGUA', rect: [0, 220, 36, 280], ceil: 17, depth: -1.4,
    amb: 0x40585c, lampColor: 0xd8f4f4, fog: 0x44646a, fogDensity: 0.022, hum: 0.3,
    water: { deep: 0x0c4c58, absorb: [0.65, 0.16, 0.13] },
    palette: P(0xbcd0cc, 0x7ca8a8, 0x6c8a8a, { star: { kind: 'glow', color: 0xeaffff, power: 3 } }),
    view: { pos: [12, 0.35, 223.5], yaw: PI + 0.34, pitch: 0.04 }
  }, (z) => {
    z.shell(doors);
    deck(z, [rect(9, 227, 33, 270)]);
    // tres pisos de arcadas
    for (const x of [5.5, 7.6]) {
      const levels = x < 6 ? [[5.2, 9.6], [10, 14]] : [[0.35, 4.4]];
      for (const [b, t] of levels) z.wall('z', x, 226, 270, b, t + 0.9, arches(229, 4, 11, 3, b + 0.02, t), 'tile', 0.8);
    }
    for (const y of [4.9, 9.7]) z.box(0.5, y, 226, 8, y + 0.4, 270, 'tile', false);
    // cúpulas
    for (const [x, zz, r] of [[25, 240, 4], [16, 257, 3], [29, 262, 3.4], [21, 274, 2]]) {
      const g = new THREE.SphereGeometry(r, 44, 30);
      solidMesh(z, g, x, r * 0.35 - 0.6, zz, 'tile');
      z.solidCircle(x, zz, r * 0.92, -1.4, r);
    }
    // canales elevados sobre arquillos
    for (const zz of [232, 249]) z.wall('x', zz, 9, 33, -1.4, 2.2, arches(11.5, 3.8, 6, 2.4, -1.4, 1.4), 'tile', 1);
    z.tube([[14, 2.5, 232], [20, 2.5, 241], [21, 2.5, 249]], 0.35, 'tile', 40, 10);
    for (let i = 0; i < 620; i++) z.box(0, 0, 0, 0.001, 0.001, 0.001, 'star', false);
    z.parts.delete('star');
    for (let i = 0; i < 520; i++) {
      const x = 1 + rnd() * 34, zz = 221 + rnd() * 58;
      const y = 16.9 - Math.pow((x - 18) / 17, 2) * 3;
      const g = new THREE.OctahedronGeometry(0.07);
      g.translate(x, y - 0.1, zz);
      z.mesh(g, 'star');
    }
    for (const [x, zz] of [[18, 228], [30, 232], [12, 244], [22, 254], [14, 266], [29, 272]]) z.light(x, 9, zz, 40);
    for (const zz of [235, 255]) z.light(3, 8, zz, 14, 0xfff0d0);
  });

  zone({
    id: 'infinito', name: 'LAS PISCINAS SIN FIN', rect: [36, 220, 62, 280], ceil: 7.5, depth: -1.7,
    amb: 0x4c565c, lampColor: 0xeaf4ff, fog: 0x56626a, fogDensity: 0.018, hum: 1, wave: 0.2,
    water: { deep: 0x144864, absorb: [0.55, 0.16, 0.08] },
    palette: P(0xd4dade, 0xbac2c6, 0x8a9296),
    view: { pos: [49, 0.35, 223.4], yaw: PI, pitch: -0.08 }
  }, (z) => {
    z.shell(doors);
    deck(z, [226, 236, 246, 256, 266].map(zz => rect(43.5, zz, 54.5, zz + 7)));
    for (const x of [41, 57]) z.wall('z', x, 225, 272, 0.35, 7.5, arches(229, 6, 8, 4.8, 0.35, 5.6), 'tile', 1);
    for (let zz = 234.5; zz < 270; zz += 10)
      z.wall('x', zz, 41.5, 56.5, 4.6, 7.5, [{ type: 'arch', c: 49, w: 14, bottom: -2, top: 6.6 }], 'tile', 0.7);
    for (let zz = 229; zz <= 274; zz += 5) for (const x of [45.5, 52.5]) {
      z.lampMesh(new THREE.BoxGeometry(2.6, 0.08, 1.6), x, 7.45, zz);
      if (zz % 2 === 1) z.light(x, 6.6, zz, 13);
    }
    for (let i = 0; i < 11; i++) z.box(58, 0.35, 236 + i * 0.6, 61.5, 0.35 + (i + 1) * 0.3, 236.6 + i * 0.6, 'floor');
    z.box(58, 3.35, 242.6, 61.5, 3.65, 262, 'floor', false);
    z.box(47, 0.35, 279.3, 51, 3.4, 279.45, 'black', false);
  });

  zone({
    id: 'mosaico', name: 'LA CISTERNA AZUL', rect: [62, 220, 84, 280], ceil: 7.2, depth: -4.5,
    amb: 0x0e2a3c, lampColor: 0x7cc4e8, fog: 0x041420, fogDensity: 0.026, hum: 0.1, wave: 0.2,
    water: { deep: 0x01121c, absorb: [0.55, 0.16, 0.1] },
    palette: P(0x3a90b8, 0x3486ae, 0x2a6c90, {
      tile: { kind: 'mosaic', color: 0x4ca4cc }, floor: { kind: 'mosaic', color: 0x4a9cc4 }, ceil: { kind: 'mosaic', color: 0x3c84a8 }
    }),
    view: { pos: [73, 0.35, 224], yaw: PI, pitch: 0.02 }
  }, (z) => {
    z.shell(doors);
    const holes = [];
    for (const x of [65.5, 71.2, 76.9]) for (let zz = 228; zz <= 264; zz += 7.2) holes.push(rect(x, zz, x + 3.6, zz + 4.6));
    deck(z, holes);
    for (let x = 62.5; x <= 83; x += 4.1) z.box(x, 5.9, 220.5, x + 0.9, 7.2, 279.5, 'ceil', false);
    for (let zz = 222; zz <= 278; zz += 4.6) z.box(62.5, 5.9, zz, 83.5, 7.2, zz + 0.9, 'ceil', false);
    for (const x of [72.3, 73.7]) z.tube([[x, -2, 237], [x, 2, 237], [x, 7.2, 237]], 0.05, 'chrome', 6, 8);
    for (let y = -1.8; y < 7; y += 0.5) z.tube([[72.3, y, 237], [73.7, y, 237]], 0.035, 'chrome', 2, 6);
    z.ladder(65.5, 230.3, 1, 0);
    z.ladder(80.5, 244.7, -1, 0);
    for (const zz of [229, 243, 258, 272]) { z.light(68, 5, zz, 11); z.light(79, 5, zz + 5, 9); }
    z.key = { pos: [64, 6, 222], target: [76, -1, 244], intensity: 70, color: 0x9cd8ff };
  });

  zone({
    id: 'brumoso', name: 'EL RÍO LENTO', rect: [84, 220, 108, 280], ceil: 14, depth: -1.4,
    amb: 0x6a827e, lampColor: 0xe4fff8, fog: 0x9cbab4, fogDensity: 0.038, hum: 0.2, wave: 1.2, caustic: 1.3,
    water: { deep: 0x2a8478, absorb: [0.5, 0.1, 0.14] },
    palette: P(0xdcebe6, 0xc0d8d2, 0xb4c8c4, { glass: { kind: 'glass' }, ...ballMats }),
    view: { pos: [95, 0.0, 225.4], yaw: PI, pitch: 0.12 }
  }, (z) => {
    z.shell(doors);
    const left = [[92.8, 224], [93.6, 232], [98.5, 240], [99, 248], [93, 256], [92.6, 264], [96, 272]];
    const right = [[100.6, 272], [97.4, 264], [97.6, 258], [103, 249], [102.6, 238], [98, 231], [97.4, 224]];
    deck(z, [[...left, ...right]]);
    for (const [x, zz, r] of [[89, 236, 1.1], [105, 230, 1.3], [88.5, 252, 1.4], [105, 259, 1], [89, 269, 1.2]]) {
      z.cyl(x, zz, r, 0.35, 14);
      for (const y of [4.4, 8.6]) {
        const ring = (rr) => circlePts(x, zz, rr, 36).map(([a, b]) => [Math.max(84.5, Math.min(107.5, a)), b]);
        z.slab(ring(r + 3), [], y, y + 0.5, 'tile', false);
        z.slab(ring(r + 3), [ring(r + 2.9)], y + 0.5, y + 1.3, 'glass', false);
        z.light(x + (x < 96 ? 2.2 : -2.2), y - 0.6, zz, 8);
      }
    }
    for (const zz of [228, 244, 262, 275]) z.light(96, 9, zz, 26);
    balls(z, [[95.2, 229], [96, 234.5], [99.8, 242], [101, 247], [96.4, 255], [95, 262], [97.6, 268], [94.8, 226.6]]);
  });

  zone({
    id: 'luces', name: 'EL PARQUE DE LAS MIL LUCES', rect: [108, 220, 136, 280], ceil: 9.5, depth: -10,
    amb: 0x56626c, lampColor: 0xf4f8ff, fog: 0x5c6a74, fogDensity: 0.01, hum: 0.6, wave: 1.7,
    water: { deep: 0x02141c, absorb: [0.4, 0.13, 0.1] },
    palette: P(0xd4dce0, 0xaac4cc, 0xc4ccd2, {
      bulb: { kind: 'glow', color: 0xffffff, power: 2.4 }, red: plastic(0xd83830), yellow: plastic(0xe8b830), blue: plastic(0x2868d0), green: plastic(0x2ca060), purple: plastic(0x7848b0),
      ballA: plastic(0x2040d0), ballB: plastic(0xd02828), ballC: plastic(0x2040d0)
    }),
    view: { pos: [122, -1.5, 232], yaw: PI, pitch: 0.06 }
  }, (z) => {
    z.shell(doors);
    // fondo poco profundo con una fosa negra
    z.slab(rect(108.5, 220.5, 135.5, 279.5), [smooth([[113, 237], [121, 234], [129, 239], [130, 249], [123, 254], [114, 250]], 60)], -10, -1.7, 'floor');
    const pit = new THREE.PlaneGeometry(17, 20);
    pit.rotateX(-PI / 2);
    solidMesh(z, pit, 122, -9.98, 244, 'black');
    for (let y = 0.6; y < 9; y += 0.85) for (let x = 110; x < 135; x += 1.15) {
      const g = new THREE.CircleGeometry(0.13, 10);
      g.rotateY(PI);
      solidMesh(z, g, x, y, 279.45, 'bulb');
    }
    for (let y = 1.2; y < 9; y += 2) for (let zz = 228; zz < 270; zz += 1.6) for (const x of [108.54, 135.46]) {
      const g = new THREE.CircleGeometry(0.14, 10);
      g.rotateY(x < 122 ? PI / 2 : -PI / 2);
      solidMesh(z, g, x, y, zz, 'bulb');
    }
    // torre de juegos
    for (const [x, zz] of [[118, 267], [122, 267], [118, 271], [122, 271], [124.5, 267], [124.5, 271]]) z.cyl(x, zz, 0.14, -1.7, x > 123 ? 3.6 : 4.8, 'purple', { seg: 10 });
    z.box(117.6, 2.2, 266.6, 122.4, 2.45, 271.4, 'yellow');
    for (const [x, y, key] of [[120, 5.4, 'purple'], [124, 4.2, 'red']]) {
      const roof = new THREE.ConeGeometry(x === 120 ? 3 : 1.4, 1.5, 8);
      solidMesh(z, roof, x, y, 269, key);
    }
    z.tube([[118, 2.6, 267], [114, 2.2, 265], [115, 1, 262], [119, -0.3, 261]], 0.6, 'blue', 60, 16);
    z.tube([[120, 2.6, 267], [119, 1.8, 264], [121, 0.6, 262], [122, -0.3, 258]], 0.55, 'red', 60, 16);
    z.tube([[122, 2.6, 268], [127, 2.2, 266], [128, 1, 262], [125, -0.3, 260]], 0.6, 'yellow', 60, 16);
    z.tube([[124.5, 3.3, 269], [128, 2.4, 271], [129, 0.8, 267], [128, -0.3, 265]], 0.5, 'green', 60, 16);
    balls(z, [[117, 236], [127, 251], [114, 256]]);
    for (const [x, zz] of [[115, 228], [129, 232], [112, 246], [132, 258], [116, 262], [126, 274]]) z.light(x, 8, zz, 32);
  });

  zone({
    id: 'coloso', name: 'ALGO DEBAJO', rect: [136, 220, 156, 280], ceil: 10, depth: -11,
    amb: 0x1c221c, lampColor: 0xc4d0b0, fog: 0x0a0e0a, fogDensity: 0.022, hum: 0.3, wave: 0.5, caustic: 0.3,
    water: { deep: 0x030805, absorb: [0.8, 0.55, 0.65] },
    palette: P(0xaab29a, 0xa4ac96, 0x767e6c, { flesh: plaster(0x6c7260) }),
    view: { pos: [146, 0.35, 232], yaw: PI, pitch: -0.3 }
  }, (z) => {
    z.shell(doors);
    deck(z, [rect(139.5, 236, 152.5, 272)], 0.5);
    for (let i = 0; i < 8; i++) z.box(139.5 + i * 0.5, -11, 238, 140 + i * 0.5, 0.05 - i * 0.28, 243, 'floor');
    z.box(143.5, -11, 238, 147, -1.95, 243, 'floor');
    for (const y of [1.15, 1.5]) z.tube([[139.2, y, 235.6], [146, y, 235.6], [152.8, y, 235.6]], 0.06, 'chrome', 8, 8);
    for (let x = 139.2; x <= 153; x += 3.4) z.tube([[x, 0.35, 235.6], [x, 1.5, 235.6]], 0.05, 'chrome', 2, 6);
    z.solidRect(139.2, 0.35, 235.5, 152.8, 1.5, 235.7);
    z.box(136.5, 4.6, 276, 155.5, 5, 279.5, 'floor', false);
    for (let x = 137; x < 156; x += 2.6) z.box(x, 5, 276, x + 0.08, 6.2, 276.1, 'chrome', false);
    z.box(136.5, 6.2, 276, 155.5, 6.3, 276.1, 'chrome', false);
    for (const [x, zz] of [[140, 230], [152, 250], [140, 268]]) z.light(x, 8, zz, 24);
    z.key = { pos: [139, 9, 233], target: [148, -1, 258], intensity: 110, color: 0xd8e4c0 };
    z.giant = { pos: [147, 1.4, 254], radius: 5 };
  });
};
