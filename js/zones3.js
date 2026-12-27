// Trece salas más, unidas al complejo: un ala al este (x 156..182) y otra al oeste (x -26..0).
window.GAME = window.GAME || {};

GAME.extraColumns = [
  { x: 156, rooms: [['balcones', 34], ['pasarela', 34], ['galeria', 52], ['mirador', 36], ['banorosa', 26], ['duchas', 34], ['patio', 34]] },
  { x: -26, rooms: [['camara', 30], ['aseos', 24], ['patiopozo', 30], ['columnario', 48], ['rostro', 36], ['criatura', 42]] }
];

// Las puertas se declaran antes de construir ninguna zona, para que las antiguas abran sus muros
GAME.extraDoors = function (door) {
  const list = [];
  for (const col of GAME.extraColumns) {
    let z = 0;
    col.rooms.forEach(([id, len], i) => {
      if (i) {
        const prev = col.rooms[i - 1][0];
        list.push(door(prev, id, 'z', z, col.x + 13, { top: id === 'columnario' || prev === 'columnario' ? 3.2 : 3.6 }));
      }
      z += len;
    });
  }
  const side = (a, b, at, c) => list.push(door(a, b, 'x', at, c, { top: b === 'columnario' ? 3.2 : 3.6 }));
  side('tubos', 'balcones', 156, 17);
  side('pozo', 'pasarela', 156, 56);
  side('abismo', 'galeria', 156, 105);
  side('azotea', 'mirador', 156, 137);
  side('noche', 'duchas', 156, 200);
  side('coloso', 'patio', 156, 228);
  side('atrio', 'camara', 0, 20);
  side('circulos', 'patiopozo', 0, 69);
  side('circulos', 'columnario', 0, 86);
  side('orilla', 'rostro', 0, 160);
  side('rosa', 'criatura', 0, 190);
  list.push(door('galeria', 'parkour', 'x', 182, 98.5, { w: 3.4, top: 3.6 }));
  list.push(door('patio', 'taller', 'x', 182, 230, { w: 4.4, top: 5.6 }));
  return list;
};

GAME.newRooms = function (zone, doors, tapes) {
  const { circlePts } = GAME.World;
  const PI = Math.PI;
  const W = 26;
  const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const P = (tile, floor, ceil, extra = {}) => ({
    tile: { color: tile }, floor: { color: floor }, ceil: { color: ceil },
    chrome: { kind: 'chrome' }, black: { kind: 'black' }, ...extra
  });
  const plastic = (color, rough) => ({ kind: 'plastic', color, rough });
  const plaster = (color) => ({ kind: 'plaster', color });
  const glow = (color, power) => ({ kind: 'glow', color, power });
  let seed = 5;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

  const solidMesh = (z, geo, x, y, zz, key) => { geo.translate(x, y, zz); z.mesh(geo, key, { uvWorld: true }); };
  const leaves = (z, x, y, zz, count, len, droop) => {
    for (let i = 0; i < count; i++) {
      const g = new THREE.PlaneGeometry(len * 0.32, len);
      g.translate(0, len / 2, 0);
      g.rotateX(droop + rnd() * 0.5);
      g.rotateY(i / count * PI * 2);
      g.translate(x, y, zz);
      z.mesh(g, 'leaf');
    }
  };
  // barandilla entre dos puntos
  const rail = (z, ax, az, bx, bz, key = 'chrome', y = 0.35, h = 1.05) => {
    z.tube([[ax, y + h, az], [(ax + bx) / 2, y + h, (az + bz) / 2], [bx, y + h, bz]], 0.05, key, 8, 8);
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 1.6));
    for (let i = 0; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, zz = az + (bz - az) * i / n;
      z.tube([[x, y, zz], [x, y + h, zz]], 0.035, key, 2, 6);
    }
    z.solidRect(Math.min(ax, bx) - 0.06, y, Math.min(az, bz) - 0.06, Math.max(ax, bx) + 0.06, y + h, Math.max(az, bz) + 0.06);
  };

  const defs = {};
  // cada grupo registra sus salas y sus cintas; se colocan al final según GAME.extraColumns
  const group = (rooms, extra) => {
    for (const r of rooms) defs[r.id] = r;
    for (const [id, x, y, zz, text] of extra) defs[id].tapes = [...(defs[id].tapes || []), { x, y, z: zz, text }];
  };

  // ============ GALERÍAS BLANCAS ============
  group([
    {
      id: 'balcones', len: 34, view: [20.5, 0.35, 2.5, PI - 0.5, -0.32],
      cfg: {
        name: 'LOS BALCONES', ceil: 7, depth: -3.2, amb: 0x8a8568, lampColor: 0xfff6dc, fog: 0xa8a488, fogDensity: 0.01,
        water: { deep: 0x2a7c9a, absorb: [0.45, 0.1, 0.07] }, palette: P(0xf0ecd8, 0xe8e2c8, 0xeae6d2)
      },
      build: (z, at, x0, z0) => {
        z.shell(doors);
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 33.5),
          [rect(x0 + 4, z0 + 8, x0 + 22, z0 + 18), rect(x0 + 4, z0 + 20.5, x0 + 22, z0 + 29)], z.depth, 0.35, 'floor');
        rail(z, ...at(4, 7.8), ...at(10.6, 7.8));
        rail(z, ...at(15.4, 7.8), ...at(22, 7.8));
        // puente central
        z.box(x0 + 11.4, 0.0, z0 + 8, x0 + 14.6, 0.35, z0 + 18, 'floor');
        z.box(x0 + 11.4, 0.0, z0 + 20.5, x0 + 14.6, 0.35, z0 + 29, 'floor');
        // túnel de anillos sobre el segundo estanque
        for (let i = 0; i < 3; i++) z.wall('x', z0 + 30.4 + i * 1.1, x0 + 2, x0 + 10.5, 0.35, 7,
          [{ type: 'circle', c: x0 + 6.2, cy: 2.2, r: 2.6 - i * 0.35 }], 'tile', 0.5);
        // losas colgantes
        z.box(x0 + 0.5, 5.2, z0 + 0.5, x0 + 6, 7, z0 + 24);
        z.box(x0 + 18, 5.8, z0 + 10, x0 + 25.5, 7, z0 + 33.5);
        for (const [x, zz] of [[6, 4], [20, 6], [13, 16], [8, 26], [20, 27], [13, 31]]) z.light(x0 + x, 4.8, z0 + zz, 17);
        z.key = { pos: [x0 + 23, 6.4, z0 + 4], target: [x0 + 8, -1, z0 + 22], intensity: 120, color: 0xfff0c8 };
      }
    },
    {
      id: 'pasarela', len: 34, view: [13, 0.35, 3, PI, -0.08],
      cfg: {
        name: 'LA PASARELA', ceil: 9, depth: -6, amb: 0x78868e, lampColor: 0xf4fbff, fog: 0x8c9aa2, fogDensity: 0.012,
        water: { deep: 0x031c24, absorb: [0.5, 0.18, 0.14] }, wave: 0.6, palette: P(0xeef2f4, 0xe6eaec, 0xdfe4e6, { roof: plaster(0xe4e8ea), lamp: glow(0xffffff, 2.4) })
      },
      build: (z, at, x0, z0) => {
        z.shell(doors, { ceiling: false });
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 33.5), [rect(x0 + 2, z0 + 6, x0 + 24, z0 + 20)], z.depth, 0.35, 'floor');
        z.box(x0 + 11.8, -0.1, z0 + 6, x0 + 14.2, 0.35, z0 + 20, 'floor');
        for (const [a, b] of [[4, 11.4], [14.6, 22]]) rail(z, ...at(a, 20.4), ...at(b, 20.4));
        // tejado a dos aguas
        for (const s of [-1, 1]) {
          const roof = new THREE.BoxGeometry(14.6, 0.3, 33);
          roof.rotateZ(-s * 0.36);
          solidMesh(z, roof, x0 + 13 + s * 6.6, 6.55, z0 + 17, 'roof');
          const lamp = new THREE.CircleGeometry(1.1, 36);
          lamp.rotateX(PI / 2);
          lamp.rotateZ(-s * 0.36);
          for (const zz of [10, 24]) {
            const g = lamp.clone();
            solidMesh(z, g, x0 + 13 + s * 5, 6.95, z0 + zz, 'lamp');
            z.light(x0 + 13 + s * 4.6, 5.8, z0 + zz, 30);
          }
        }
        for (const x of [2.5, 23.5]) z.cyl(x0 + x, z0 + 27, 1.5, 0.35, 4, 'tile', { open: false });
        for (const x of [10.2, 15.8]) z.box(x0 + x - 0.9, 0.35, z0 + 33.3, x0 + x + 0.9, 3.2, z0 + 33.45, 'black', false);
        z.light(x0 + 13, 4, z0 + 4, 16);
        z.key = { pos: [x0 + 4, 7, z0 + 3], target: [x0 + 16, 0, z0 + 24], intensity: 90, color: 0xf0f8ff };
      }
    },
    {
      id: 'galeria', len: 52, view: [17.6, 0.35, 2.5, PI, 0.02],
      cfg: {
        name: 'LA GALERÍA INFINITA', ceil: 6.4, depth: -5, amb: 0x848c9a, lampColor: 0xf2f8ff, fog: 0xc2ccd4, fogDensity: 0.03,
        water: { deep: 0x02080c, absorb: [0.9, 0.7, 0.6] }, wave: 0.15,
        palette: P(0xeef0f6, 0xe4e6ee, 0xd8dce2, { meadow: plaster(0xa8b89c), flowerA: plastic(0xb890c0), flowerB: plastic(0xd8cc70) })
      },
      build: (z, at, x0, z0, z1) => {
        z.shell(doors);
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 51.5), [rect(x0 + 6.5, z0 + 5, x0 + 15.5, z0 + 47)], z.depth, 0.35, 'floor');
        // arcos a la izquierda del jugador
        z.wall('z', x0 + 20.5, z0 + 1, z1 - 1, 0.35, 6.4,
          Array.from({ length: 9 }, (_, i) => ({ type: 'arch', c: z0 + 5.5 + i * 5, w: 2.4, bottom: 0.35, top: 5 })), 'tile', 1.6);
        // pradera imposible al otro lado del canal
        z.box(x0 + 0.5, 0.35, z0 + 5, x0 + 6.3, 0.5, z0 + 47, 'meadow');
        for (let i = 0; i < 700; i++) {
          const g = new THREE.OctahedronGeometry(0.05 + rnd() * 0.05);
          g.translate(x0 + 0.8 + rnd() * 5.3, 0.55, z0 + 5.2 + rnd() * 41.5);
          z.mesh(g, i % 2 ? 'flowerA' : 'flowerB');
        }
        for (let zz = 3; zz < 51; zz += 3.6) for (const x of [3.5, 9.5, 15.5]) z.lampMesh(new THREE.BoxGeometry(1.3, 0.06, 1.3), x0 + x, 6.36, z0 + zz);
        for (let zz = 5; zz < 50; zz += 7) for (const x of [7, 18]) z.light(x0 + x, 5.6, z0 + zz, 12);
      }
    }
  ], [
    ['balcones', 6.2, 1.4, 29.6, 'CINTA · «Los azulejos se cuentan solos. Ayer había uno más.»'],
    ['pasarela', 13, -4.8, 13, 'CINTA · «Debajo de la pasarela algo respira despacio.»'],
    ['galeria', 3.4, 1.3, 26, 'CINTA · «La pradera no se puede tocar. Alguien lo intentó.»']
  ]);

  // ============ VERANO PERPETUO ============
  group([
    {
      id: 'mirador', len: 36, view: [13, 0.35, 4.6, PI, -0.06],
      cfg: {
        name: 'EL MIRADOR ROSA', ceil: 18, depth: -2.2, amb: 0x9a6a78, lampColor: 0xffffff, fog: 0x9cc8e0, fogDensity: 0.004, hum: 0, caustic: 1.4, wave: 0.4,
        water: { deep: 0x0a6ca8, absorb: [0.55, 0.1, 0.05] },
        palette: P(0x8ed0e8, 0xf08098, 0xffffff, {
          floor: plaster(0xf0788c), pink: plaster(0xec7c94), red: plastic(0xd82830, 0.3), sky: { kind: 'skyday' }, sea: glow(0x1a6c92, 1), lounger: plastic(0xb898c8, 0.4)
        })
      },
      build: (z, at, x0, z0, z1) => {
        z.shell(doors, { ceiling: false, floorKey: 'tile' });
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 35.5), [rect(x0 + 9, z0 + 7, x0 + 17, z0 + 29)], z.depth, 0.35, 'floor');
        // cielo y mar pintados sobre los muros, dejando libre la puerta
        z.box(x0 + 25.3, 1.4, z0 + 0.5, x0 + 25.45, 18, z1 - 0.5, 'sky', false);
        for (const [a, b, y] of [[0.5, 15.3, 1.4], [15.3, 18.7, 3.6], [18.7, 35.5, 1.4]]) z.box(x0 + 0.55, y, z0 + a, x0 + 0.7, 18, z0 + b, 'sky', false);
        z.box(x0 + 0.5, 17.6, z0 + 0.5, x0 + 25.5, 17.75, z1 - 0.5, 'sky', false);
        for (const [a, b] of [[0.5, 11], [15, 25.5]]) {
          z.box(x0 + a, 1.6, z1 - 0.72, x0 + b, 18, z1 - 0.57, 'sky', false);
          z.box(x0 + a, 0.35, z1 - 0.75, x0 + b, 1.6, z1 - 0.55, 'sea', false);
        }
        z.box(x0 + 11, 4, z1 - 0.72, x0 + 15, 18, z1 - 0.57, 'sky', false);
        for (const [x, a, b] of [[25.15, 0.5, 35.4], [0.72, 0.5, 15.3], [0.72, 18.7, 35.4]]) z.box(x0 + x, 0.35, z0 + a, x0 + x + 0.13, 1.4, z0 + b, 'sea', false);
        z.box(x0 + 11, 0.35, z1 - 1, x0 + 11.3, 3.7, z1 - 0.5, 'pink');
        z.box(x0 + 14.7, 0.35, z1 - 1, x0 + 15, 3.7, z1 - 0.5, 'pink');
        z.box(x0 + 11, 3.6, z1 - 1, x0 + 15, 4.1, z1 - 0.5, 'pink');
        // pabellón rosa
        for (const zz of [22, 27.5]) for (const x of [2, 6]) z.box(x0 + x, 0.35, z0 + zz, x0 + x + 0.9, 6, z0 + zz + 0.9, 'pink');
        z.box(x0 + 1.4, 6, z0 + 21.2, x0 + 7.6, 7.2, z0 + 29.4, 'pink');
        z.box(x0 + 1.6, 7.2, z0 + 21.4, x0 + 7.4, 7.6, z0 + 29.2, 'pink', false);
        // tumbona
        z.tube([[x0 + 6.8, 0.75, z0 + 23], [x0 + 6.8, 0.6, z0 + 24.5], [x0 + 6.8, 0.75, z0 + 25.4], [x0 + 6.8, 1.4, z0 + 26.2]], 0.28, 'lounger', 24, 10);
        // barandillas y escalerillas rojas
        rail(z, ...at(17.2, 29.4), ...at(21, 29.4), 'red');
        for (const s of [-0.35, 0.35]) z.tube([[x0 + 17.9, 0.35, z0 + 12 + s], [x0 + 17.8, 1.35, z0 + 12 + s], [x0 + 17.1, 1.4, z0 + 12 + s], [x0 + 16.75, 0.6, z0 + 12 + s], [x0 + 16.75, -1.2, z0 + 12 + s]], 0.07, 'red', 40, 10);
        z.tube([[x0 + 13, -0.8, z0 + 7.4], [x0 + 13, 1.25, z0 + 7.4], [x0 + 13, 1.3, z0 + 6.7], [x0 + 13, 0.35, z0 + 6.6]], 0.09, 'red', 32, 10);
        z.light(x0 + 13, 12, z0 + 16, 60);
        z.key = { pos: [x0 + 23, 15, z0 + 8], target: [x0 + 8, 0, z0 + 22], intensity: 380, color: 0xfff4e0 };
      }
    },
    {
      id: 'banorosa', len: 26, view: [13, 0.35, 2.6, PI, -0.26],
      cfg: {
        name: 'EL BAÑO ROSA', ceil: 6.6, depth: -1.7, amb: 0x8a5468, lampColor: 0xffc8e8, fog: 0x9a6c84, fogDensity: 0.018, wave: 2.6,
        water: { deep: 0x2a9098, absorb: [0.55, 0.09, 0.1] },
        palette: P(0xf2a8bc, 0xee98ae, 0xf0d8e0, { rail: plastic(0xe8e4dc, 0.3), lamp: glow(0xffc878, 2.2) })
      },
      build: (z, at, x0, z0, z1) => {
        z.shell(doors);
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 25.5), [rect(x0 + 7, z0 + 6, x0 + 19, z0 + 19)], z.depth, 0.35, 'floor');
        // escalones de entrada al agua
        for (let i = 0; i < 6; i++) z.box(x0 + 10.6, z.depth, z0 + 6 + i * 0.55, x0 + 15.4, 0.1 - i * 0.28, z0 + 6.55 + i * 0.55, 'floor');
        for (const x of [10.5, 15.5]) rail(z, ...at(x, 3.6), ...at(x, 6), 'rail');
        // escalera del fondo hacia el rellano
        for (let i = 0; i < 6; i++) z.box(x0 + 17, z.depth, z0 + 16 + i * 0.5, x0 + 22, -0.7 + i * 0.42, z0 + 16.5 + i * 0.5, 'floor');
        z.box(x0 + 17, z.depth, z0 + 19, x0 + 25.5, 1.75, z0 + 21.5, 'floor');
        rail(z, ...at(17, 16.2), ...at(17, 21.5), 'rail', 0.35, 1.6);
        // ojo de buey
        const ring = new THREE.TorusGeometry(1.15, 0.2, 16, 48);
        solidMesh(z, ring, x0 + 8.5, 4.4, z1 - 0.55, 'rail');
        const glass = new THREE.CircleGeometry(1.05, 40);
        glass.rotateY(PI);
        solidMesh(z, glass, x0 + 8.5, 4.4, z1 - 0.53, 'lamp');
        for (const d of [[2.1, 0.08], [0.08, 2.1]]) z.box(x0 + 8.5 - d[0] / 2, 4.4 - d[1] / 2, z1 - 0.62, x0 + 8.5 + d[0] / 2, 4.4 + d[1] / 2, z1 - 0.56, 'rail', false);
        z.light(x0 + 8.5, 4.2, z1 - 2, 12, 0xffb860);
        z.light(x0 + 23, 1.4, z0 + 20, 8, 0xc060ff);
        z.light(x0 + 2, 1.4, z0 + 21, 8, 0xc060ff);
        for (const [x, zz] of [[13, 7], [8, 15], [18, 12]]) z.light(x0 + x, 5.6, z0 + zz, 16);
      }
    },
    {
      id: 'duchas', len: 34, view: [13, 0.35, 3, PI - 0.06, 0.0],
      cfg: {
        name: 'LAS DUCHAS BLANCAS', ceil: 7, depth: -1.6, amb: 0x84828c, lampColor: 0xfff8f4, fog: 0xc0bcc4, fogDensity: 0.016, wave: 0.5,
        bandColor: new THREE.Color(0.55, 0.52, 0.5),
        water: { deep: 0x3c8a84, absorb: [0.45, 0.1, 0.12] },
        palette: P(0xe8e6ea, 0xe0dee4, 0xd8d6da, { wall: plaster(0xe8e4e8), sun: { kind: 'plaster', color: 0xe8e4e8, band: new THREE.Vector4(14, 6, 0.4, 4.2) }, lamp: glow(0xffffff, 2) })
      },
      build: (z, at, x0, z0, z1) => {
        z.shell(doors);
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 33.5), [rect(x0 + 3, z0 + 6, x0 + 23, z0 + 22)], z.depth, 0.35, 'floor');
        for (const [x, zz, h] of [[8, 25, 3.2], [13.5 - 4.5, 29, 2.8], [6, 27, 3.6], [19, 23.6, 2.6]]) {
          z.cyl(x0 + x, z0 + zz, 0.24, 0.35, h, 'wall', { seg: 16 });
          for (const s of [-1, 1]) z.tube([[x0 + x, h - 0.2, z0 + zz], [x0 + x + s * 0.5, h + 0.7, z0 + zz], [x0 + x + s * 1.3, h + 0.8, z0 + zz], [x0 + x + s * 1.5, h + 0.35, z0 + zz]], 0.17, 'wall', 24, 10);
        }
        // nichos y ojo redondo en los muros
        for (const x of [4, 6.4, 8.8]) z.box(x0 + x, 0.35, z1 - 0.62, x0 + x + 1.8, 2, z1 - 0.52, 'black', false);
        const hole = new THREE.CircleGeometry(1.3, 40);
        hole.rotateY(PI);
        solidMesh(z, hole, x0 + 22, 1.9, z1 - 0.53, 'black');
        const lamp = new THREE.CircleGeometry(2.6, 48);
        lamp.rotateX(PI / 2);
        solidMesh(z, lamp, x0 + 13, 6.98, z0 + 17, 'lamp');
        z.box(x0 + 25.35, 0.35, z0 + 2, x0 + 25.45, 7, z1 - 2, 'sun', false);
        z.light(x0 + 13, 5.8, z0 + 17, 45);
        for (const [x, zz] of [[7, 5], [20, 29], [7, 30]]) z.light(x0 + x, 5.6, z0 + zz, 14);
        z.key = { pos: [x0 + 3, 6.4, z0 + 12], target: [x0 + 18, 0, z0 + 28], intensity: 80, color: 0xffffff };
      }
    },
    {
      id: 'patio', len: 34, view: [13, 0.35, 2.4, PI, 0.06],
      cfg: {
        name: 'EL PATIO DE LA LUNA', ceil: 14, depth: -2, amb: 0x343a48, lampColor: 0xffe8c0, fog: 0x1c2230, fogDensity: 0.008, hum: 0, wave: 0.6,
        water: { deep: 0x040c18, absorb: [0.6, 0.28, 0.18] },
        palette: P(0x9a9ca4, 0x8a8c96, 0x767880, {
          wall: plaster(0x9c9a9c), floor: plaster(0x8c8c94), sky: { kind: 'skybox' }, trunk: plastic(0x3a2c20, 0.8), leaf: { kind: 'leaf', color: 0x6a8a58 }
        })
      },
      build: (z, at, x0, z0, z1) => {
        z.shell(doors, { ceiling: false });
        z.box(x0 + 0.5, 13.6, z0 + 0.5, x0 + 25.5, 13.75, z1 - 0.5, 'sky', false);
        const L = [[3, 9], [9, 10], [12, 13.5], [8.5, 16], [10, 19], [6, 21], [3, 18]];
        const R = [[23, 8], [16.5, 10], [15, 14], [18.5, 17], [15.5, 20], [18, 22], [23, 20]];
        const hole = (pts) => new THREE.CatmullRomCurve3(pts.map(([x, zz]) => new THREE.Vector3(x0 + x, 0, z0 + zz)), true)
          .getPoints(60).slice(0, -1).map(v => [v.x, v.z]);
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 33.5), [hole(L), hole(R)], z.depth, 0.35, 'floor');
        // gran abertura circular
        z.wall('x', z0 + 6.5, x0 + 0.5, x0 + 25.5, 0.35, 11, [{ type: 'circle', c: x0 + 13, cy: 3.4, r: 4.6 }], 'wall', 1.6);
        // muro del fondo con ventanas redondas
        z.wall('x', z0 + 28, x0 + 0.5, x0 + 25.5, 0.35, 6,
          [4.5, 9, 13, 17, 21.5].map(x => ({ type: x === 13 ? 'arch' : 'circle', c: x0 + x, cy: 3, r: 1.7, w: 3.4, bottom: 0.35, top: 3.8 })), 'wall', 1);
        z.cyl(x0 + 17.6, z0 + 24.5, 0.24, 0.35, 7.6, 'trunk', { seg: 10 });
        leaves(z, x0 + 17.6, 7.5, z0 + 24.5, 16, 3.2, 1.1);
        leaves(z, x0 + 17.6, 7.6, z0 + 24.5, 9, 2.4, 0.4);
        leaves(z, x0 + 22.5, 9.5, z0 + 8, 12, 3, 1.5);
        for (const [x, zz, i] of [[4, 3, 6], [22, 24, 10], [4, 24, 8], [13, 31, 8], [13, 14, 5]]) z.light(x0 + x, 4, z0 + zz, i);
        z.key = { pos: [x0 + 2, 12, z0 + 30], target: [x0 + 16, 0, z0 + 14], intensity: 140, color: 0xa8c0ff };
      }
    }
  ], [
    ['mirador', 4, 1.3, 25, 'CINTA · «El mar no hace ruido. Acércate: no hace ningún ruido.»'],
    ['banorosa', 23, 2.7, 20.4, 'CINTA · «Mamá dijo cinco minutos. Van once años.»'],
    ['duchas', 13, -0.9, 14, 'CINTA · «Las duchas se abren solas a las tres.»'],
    ['patio', 4, 1.3, 31, 'CINTA · «Por fin es de noche. Ojalá no lo fuera.»']
  ]);

  // ============ CINTA DE SEGURIDAD ============
  group([
    {
      id: 'camara', len: 30, view: [22.5, 0.35, 2, PI - 0.55, -0.1],
      cfg: {
        name: 'CÁMARA 3', ceil: 5.4, depth: -1.6, amb: 0x2a2610, lampColor: 0xffe8a8, fog: 0x18160a, fogDensity: 0.02, hum: 1, wave: 0.15,
        water: { deep: 0x0c1204, absorb: [0.7, 0.55, 0.8] },
        palette: P(0x9c9458, 0x7a7648, 0xb8b498, {
          wall: plaster(0x9c9050), ceil: plaster(0xc4c0a8), floor: plaster(0x787444), white: plastic(0xd8d4b8, 0.5), curtain: plastic(0x3a4020, 0.8), leaf: { kind: 'leaf', color: 0x687038 }
        })
      },
      build: (z, at, x0, z0, z1) => {
        z.shell(doors, { floorKey: 'floor' });
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 29.5), [rect(x0 + 16, z0 + 6, x0 + 23, z0 + 17)], z.depth, 0.35, 'floor');
        for (const [a, b, c, d] of [[15.4, 5.4, 16, 17.6], [23, 5.4, 23.6, 17.6], [16, 5.4, 23, 6], [16, 17, 23, 17.6]]) z.box(x0 + a, 0.35, z0 + b, x0 + c, 0.75, z0 + d, 'wall');
        z.ladder(x0 + 19.5, z0 + 5.5, 0, 1, 0.75);
        // tarima con sillas y mesas
        z.box(x0 + 0.5, 0.35, z0 + 22, x0 + 10.6, 1.15, z1 - 0.5, 'wall');
        z.box(x0 + 15.4, 0.35, z0 + 22, x0 + 25.5, 1.15, z1 - 0.5, 'wall');
        z.box(x0 + 0.5, 1.15, z0 + 22, x0 + 10.6, 1.22, z1 - 0.5, 'white', false);
        z.box(x0 + 15.4, 1.15, z0 + 22, x0 + 25.5, 1.22, z1 - 0.5, 'white', false);
        const chair = (x, zz, s) => {
          for (const [dx, dz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) z.tube([[x + dx, 1.2, zz + dz], [x + dx, 1.65, zz + dz]], 0.03, 'white', 2, 6);
          z.box(x - 0.3, 1.63, zz - 0.3, x + 0.3, 1.7, zz + 0.3, 'white', false);
          z.box(x + s * 0.24, 1.7, zz - 0.3, x + s * 0.3, 2.3, zz + 0.3, 'white', false);
        };
        for (const x of [2.5, 7.5, 18.5, 23]) {
          chair(x0 + x - 0.8, z0 + 25, -1); chair(x0 + x + 0.8, z0 + 25, 1);
          z.box(x0 + x - 0.4, 1.9, z0 + 24.6, x0 + x + 0.4, 1.95, z0 + 25.4, 'white', false);
          z.tube([[x0 + x, 1.2, z0 + 25], [x0 + x, 1.9, z0 + 25]], 0.05, 'white', 2, 6);
        }
        for (let i = 0; i < 14; i++) z.cyl(x0 + 1, z0 + 5 + i * 0.85, 0.38, 0.35, 3.8, 'curtain', { solid: false, seg: 10 });
        z.cyl(x0 + 2, z0 + 19, 0.35, 0.35, 1, 'wall', { open: false });
        leaves(z, x0 + 2, 1, z0 + 19, 22, 1.1, 0.5);
        z.box(x0 + 0.5, 4.9, z0 + 0.5, x0 + 5, 5.4, z1 - 0.5, 'ceil', false);
        z.box(x0 + 21, 4.9, z0 + 0.5, x0 + 25.5, 5.4, z1 - 0.5, 'ceil', false);
        for (const x of [3, 8, 18, 23]) {
          z.lampMesh(new THREE.CircleGeometry(0.14, 16).rotateX(PI / 2), x0 + x, x < 5 || x > 21 ? 4.88 : 5.38, z1 - 1.6);
          z.light(x0 + x, 4.2, z1 - 1.8, 11);
        }
        z.light(x0 + 13, 4.6, z0 + 10, 12);
        z.watcher = { pos: [x0 + 8, 1.22, z1 - 1.1] };
      }
    },
    {
      id: 'aseos', len: 24, view: [13.6, 0.35, 8.5, PI - 0.1, -0.1],
      cfg: {
        name: 'LOS ASEOS', ceil: 5.2, depth: -2.4, amb: 0x4a525c, lampColor: 0xe8f0ff, fog: 0x2c343c, fogDensity: 0.024, hum: 1, wave: 0.2,
        water: { deep: 0x03080e, absorb: [0.8, 0.6, 0.5] },
        palette: P(0xccd0d0, 0x8c96a4, 0x6a7078, { bluet: { color: 0x3a5478 }, white: plastic(0xdcdcd6, 0.25), pipe: plastic(0x8a9092, 0.3), face: plaster(0xd8d8d0), junk: plastic(0x6a5a30, 0.7) })
      },
      build: (z, at, x0, z0, z1) => {
        z.shell(doors);
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 23.5), [rect(x0 + 16, z0 + 8, x0 + 18.6, z0 + 17)], z.depth, 0.35, 'floor');
        z.box(x0 + 18.8, 0.35, z0 + 1, x0 + 20, 5.2, z0 + 20, 'bluet');
        // lavabos
        for (const zz of [8, 11.5, 15]) {
          z.box(x0 + 8, 1.05, z0 + zz, x0 + 9.2, 1.45, z0 + zz + 1.5, 'white', false);
          z.box(x0 + 8, 0.35, z0 + zz + 0.55, x0 + 8.4, 1.05, z0 + zz + 0.95, 'white', false);
          z.tube([[x0 + 8.05, 1.9, z0 + zz + 0.75], [x0 + 8.45, 1.95, z0 + zz + 0.75], [x0 + 8.55, 1.75, z0 + zz + 0.75]], 0.04, 'chrome', 12, 6);
        }
        z.box(x0 + 7.4, 0.35, z0 + 6, x0 + 8, 5.2, z0 + 18, 'tile');
        z.box(x0 + 8, 2.5, z0 + 8, x0 + 8.6, 2.62, z0 + 16.5, 'white', false);
        for (const zz of [8.6, 9.4, 12, 15.5]) z.cyl(x0 + 8.3, z0 + zz, 0.14, 2.62, 3.1, 'white', { solid: false, open: false, seg: 12 });
        // tuberías
        for (let i = 0; i < 6; i++) z.tube([[x0 + 9, 3.5 + i * 0.22, z1 - 0.8], [x0 + 18, 3.5 + i * 0.22, z1 - 0.8]], 0.07, 'pipe', 2, 8);
        z.tube([[x0 + 17.4, -0.6, z0 + 16], [x0 + 17.4, 2.2, z0 + 16], [x0 + 16.6, 3, z0 + 18], [x0 + 14, 3.2, z1 - 0.7]], 0.3, 'pipe', 48, 14);
        for (let i = 0; i < 70; i++) {
          const x = x0 + 8.6 + rnd() * 6.8, zz = z0 + 5 + rnd() * 15, s = 0.06 + rnd() * 0.18;
          const g = new THREE.BoxGeometry(s * 1.6, s * 0.35, s);
          g.rotateY(rnd() * 3); g.rotateZ(rnd() * 0.3);
          solidMesh(z, g, x, 0.38, zz, i % 5 ? 'white' : 'junk');
        }
        for (const [x, zz] of [[11, 9], [10.2, 18], [15, 19]]) z.cyl(x0 + x, z0 + zz, 0.13, 0.35, 0.95, 'junk', { solid: false, open: false, seg: 10 });
        for (const [x, zz] of [[13, 7], [14, 17], [4, 12], [23, 12]]) z.light(x0 + x, 4.4, z0 + zz, 13);
        z.relief = { pos: [x0 + 9.6, 2.6, z1 - 0.62], scale: 1.75 };
      }
    },
    {
      id: 'patiopozo', len: 30, view: [13, 0.35, 2, PI, -0.12],
      cfg: {
        name: 'EL PATIO DE LAS VENTANAS', ceil: 17, depth: -4, amb: 0x2c4034, lampColor: 0xd8f0c8, fog: 0x14241c, fogDensity: 0.015, wave: 0.4,
        water: { deep: 0x022818, absorb: [0.65, 0.14, 0.32] },
        palette: P(0xb8b894, 0x6c9c84, 0x5c6c5c, { dark: { color: 0x0c241c }, lit: glow(0xffe0a0, 1.6), fall: glow(0x7ce8c8, 0.9) })
      },
      build: (z, at, x0, z0, z1) => {
        z.shell(doors);
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 29.5), [rect(x0 + 4, z0 + 4, x0 + 22, z0 + 26)], z.depth, 0.35, 'floor');
        for (const [x, zz] of [[8, 8], [17, 8], [8, 19], [17, 19]]) z.box(x0 + x - 2.6, -4, z0 + zz - 2.6, x0 + x + 2.6, -3.95, z0 + zz + 2.6, 'dark', false);
        z.cyl(x0 + 13, z0 + 15, 2.2, -4, -1.4, 'dark', { open: false });
        z.box(x0 + 12, -4, z0 + 4, x0 + 14, -1.6, z0 + 26, 'floor');
        // rejilla de ventanas negras
        let n = 0;
        for (let y = 2.4; y < 15; y += 2.6) {
          for (let x = 3; x < 24; x += 2.9) if (y > 4 || Math.abs(x - 13) > 3) {
            z.box(x0 + x - 0.65, y, z1 - 0.56, x0 + x + 0.65, y + 1.4, z1 - 0.5, n++ % 29 === 11 ? 'lit' : 'black', false);
          }
          for (let zz = 3; zz < 28; zz += 2.9) for (const x of [0.5, 25.44]) z.box(x0 + x, y, z0 + zz - 0.65, x0 + x + 0.06, y + 1.4, z0 + zz + 0.65, n++ % 31 === 7 ? 'lit' : 'black', false);
        }
        z.box(x0 + 3, 0.35, z1 - 0.62, x0 + 4.6, 5.5, z1 - 0.56, 'fall', false);
        z.light(x0 + 4, 3, z1 - 1.8, 14, 0x80ffd0);
        for (const [x, zz] of [[13, 15], [6, 6], [20, 23]]) z.light(x0 + x, 11, z0 + zz, 36);
        z.key = { pos: [x0 + 3, 15, z0 + 3], target: [x0 + 17, -2, z0 + 20], intensity: 190, color: 0xd0ffd8 };
      }
    }
  ], [
    ['camara', 19.5, -0.9, 11.5, 'CINTA · «CÁMARA 3, 03:14. El hombre no se ha movido en seis días.»'],
    ['aseos', 17.3, -1.6, 10, 'CINTA · «La cara de la pared era más pequeña la semana pasada.»'],
    ['patiopozo', 13, -0.9, 20, 'CINTA · «Ciento cuarenta ventanas. Ninguna habitación detrás.»']
  ]);

  // ============ BAJO LA SUPERFICIE ============
  group([
    {
      id: 'columnario', len: 48, view: [13, -5.6, 8, PI, 0.14],
      cfg: {
        name: 'EL BOSQUE SUMERGIDO', ceil: 3.6, depth: -7.5, amb: 0x2c7090, lampColor: 0xd8f8ff, fog: 0x2c6478, fogDensity: 0.012, hum: 0.1, caustic: 1.5, wave: 1.4,
        water: { deep: 0x0a6c9c, absorb: [0.34, 0.07, 0.045] },
        palette: P(0xd0f0f4, 0xb0dce4, 0x5c8c9c, { lamp: glow(0xeaffff, 3) })
      },
      build: (z, at, x0, z0, z1) => {
        z.shell(doors);
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 47.5), [rect(x0 + 0.6, z0 + 4.5, x0 + 25.4, z0 + 43.5)], z.depth, 0.35, 'floor');
        for (const [x, zz] of [[13, 17], [6, 14], [20, 15], [8, 25], [19, 27], [13, 34], [5, 37], [21, 39]]) {
          z.cyl(x0 + x, z0 + zz, 1.15, -7.5, 3.6);
          const lamp = new THREE.SphereGeometry(0.34, 20, 14);
          solidMesh(z, lamp, x0 + x, -1.3, z0 + zz - 1.15, 'lamp');
          z.light(x0 + x, -1.6, z0 + zz - 2.2, 17);
        }
        for (const zz of [8, 44]) for (const x of [6, 20]) z.light(x0 + x, 2.8, z0 + zz, 10);
      }
    }
  ], [
    ['columnario', 6, -6.6, 16.6, 'CINTA · «Aquí abajo se oye a los que no subieron.»'],
    ['columnario', 19, -6.6, 24, 'CINTA · «No mires hacia arriba. La superficie no siempre está.»'],
    ['columnario', 13, -6.6, 39, 'CINTA · «Contén el aire. Cuenta hasta veinte. Sube.»']
  ]);

  // ============ PARQUE CERRADO ============
  group([
    {
      id: 'rostro', len: 36, view: [12.5, 0.35, 8, PI - 0.1, 0.03],
      cfg: {
        name: 'LA SALA DEL ROSTRO', ceil: 8, depth: -2.4, amb: 0x3c5260, lampColor: 0xf0f8ff, fog: 0x34505c, fogDensity: 0.018, wave: 0.9,
        water: { deep: 0x0c5c74, absorb: [0.55, 0.13, 0.09] },
        palette: P(0xb8ccd4, 0xaac0ca, 0x8ca0ac, {
          n1: plastic(0xd03028), n2: plastic(0x2850c0), n3: plastic(0x30a040), n4: plastic(0xe0c020), n5: plastic(0x702890),
          face: plaster(0xb8c4c8), white: plastic(0xe8ecec, 0.25), leaf: { kind: 'leaf', color: 0x80c060 }, trunk: plastic(0x8a5a30, 0.7)
        })
      },
      build: (z, at, x0, z0, z1) => {
        z.shell(doors);
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 35.5), [rect(x0 + 5, z0 + 5, x0 + 18, z0 + 19), rect(x0 + 5, z0 + 21, x0 + 20, z0 + 30)], z.depth, 0.35, 'floor');
        for (let i = 0; i < 12; i++) z.tube([[x0 + 24.6 - (i % 2) * 0.35, 0.35, z0 + 14 + i * 0.62], [x0 + 24.6 - (i % 2) * 0.35, 4.6 + (i % 3) * 0.45, z0 + 14 + i * 0.62]], 0.29, 'n' + (i % 5 + 1), 2, 14);
        z.solidRect(x0 + 24, 0.35, z0 + 13.6, x0 + 25.5, 6, z0 + 21.4);
        z.cyl(x0 + 4, z0 + 27, 1, 0.35, 8);
        z.cyl(x0 + 3.5, z0 + 22, 0.12, 0.35, 3.4, 'trunk', { seg: 8 });
        leaves(z, x0 + 3.5, 3.4, z0 + 22, 11, 1.7, 1.1);
        for (const zz of [8, 23, 27]) z.ladder(x0 + 5, z0 + zz, 1, 0);
        for (let zz = 3; zz < 34; zz += 2.8) for (const x of [8, 18]) z.lampMesh(new THREE.CircleGeometry(0.2, 16).rotateX(PI / 2), x0 + x, 7.97, z0 + zz);
        for (let zz = 6; zz < 34; zz += 8.5) for (const x of [8, 18]) z.light(x0 + x, 7, z0 + zz, 17);
        for (const [x, zz] of [[11, 10], [13, 25]]) {
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 28, 20), z.mat(zz > 20 ? 'n2' : 'n1'));
          ball.position.set(x0 + x, 0.14, z0 + zz);
          z.floaters.push({ mesh: ball, y: 0.14, phase: x });
          z.group.add(ball);
        }
        // sobre la puerta, el rostro
        z.face = { pos: [x0 + 8.6, 3.4, z0 + 31.4], scale: 2.9 };
        z.solidRect(x0 + 6.4, 0.35, z0 + 30.6, x0 + 10.9, 7, z0 + 32.4);
      }
    },
    {
      id: 'criatura', len: 42, view: [13, 0.35, 2.6, PI - 0.1, -0.03],
      cfg: {
        name: 'EL ESTANQUE GRANDE', ceil: 11, depth: -9, amb: 0x3c6474, lampColor: 0xdcf8ff, fog: 0x3c6070, fogDensity: 0.014, wave: 1.2,
        water: { deep: 0x032c48, absorb: [0.55, 0.15, 0.09] },
        palette: P(0x9cc4cc, 0xd0e4e8, 0x6c8c98, {
          blue: plaster(0x2858a8), cloud: plaster(0xe8f0f8), window: glow(0xf4fbff, 1.7), hide: plastic(0x1c2c30, 0.45), lamp: glow(0xffffff, 2.5),
          ballA: plastic(0xe0c020), ballB: plastic(0x2040c0), ballC: plastic(0x30a040)
        })
      },
      build: (z, at, x0, z0, z1) => {
        z.shell(doors);
        z.slab(rect(x0 + 0.5, z0 + 0.5, x0 + 25.5, z0 + 41.5), [rect(x0 + 4, z0 + 12, x0 + 22, z0 + 36)], z.depth, 0.35, 'floor');
        // barandillas con huecos
        rail(z, ...at(4, 11.6), ...at(11, 11.6));
        rail(z, ...at(15, 11.6), ...at(22, 11.6));
        rail(z, ...at(5.5, 5), ...at(5.5, 9.5));
        for (const x of [3, 23]) for (const zz of [17, 30]) z.cyl(x0 + x, z0 + zz, 0.75, 0.35, 11, 'tile', { seg: 28 });
        // muro pintado de nubes con ventanales en el fondo
        z.box(x0 + 0.5, 0.35, z1 - 0.62, x0 + 10.6, 8.5, z1 - 0.52, 'blue', false);
        z.box(x0 + 15.4, 0.35, z1 - 0.62, x0 + 25.5, 8.5, z1 - 0.52, 'blue', false);
        for (const x of [3, 8, 18, 23]) {
          z.box(x0 + x - 1.8, 1, z1 - 0.68, x0 + x + 1.8, 5, z1 - 0.62, 'window', false);
          z.light(x0 + x, 3.5, z1 - 2, 12);
        }
        for (let i = 0; i < 60; i++) {
          const x = rnd() * 25, y = 5.6 + rnd() * 2.6;
          if (x > 10 && x < 16) continue;
          for (let j = 0; j < 3; j++) {
            const g = new THREE.CircleGeometry(0.2 + (j === 1 ? 0.09 : 0), 14);
            g.rotateY(PI);
            solidMesh(z, g, x0 + 0.6 + x + j * 0.23, y + (j === 1 ? 0.07 : 0), z1 - 0.64 - j * 0.004, 'cloud');
          }
        }
        for (const x of [0.5, 25.5]) z.wall('z', x0 + (x < 13 ? 1.2 : 24.8), z0 + 2, z1 - 2, 6, 9.6,
          Array.from({ length: 9 }, (_, i) => ({ type: 'arch', c: z0 + 5 + i * 4, w: 2.4, bottom: 6.5, top: 9.2 })), 'tile', 0.6);
        for (let zz = 8; zz < 40; zz += 7) {
          z.lampMesh(new THREE.SphereGeometry(0.22, 14, 10), x0 + 8, 9.4, z0 + zz);
          for (const x of [7, 19]) z.light(x0 + x, 8.6, z0 + zz, 26);
        }
        ['ballA', 'ballB', 'ballC'].forEach((k, i) => {
          const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 18), z.mat(k));
          ball.position.set(x0 + 7 + i * 5, 0.12, z0 + 17 + i * 6);
          z.floaters.push({ mesh: ball, y: 0.12, phase: i * 2 });
          z.group.add(ball);
        });
        z.creature = { pos: [x0 + 9, 0.45, z0 + 23], pool: [x0 + 5.5, z0 + 13.5, x0 + 20.5, z0 + 34.5] };
      }
    }
  ], [
    ['rostro', 3, 1.3, 33, 'CINTA · «Si parpadea, no lo cuentes.»'],
    ['criatura', 13, -6, 24, 'CINTA · «El parque cerró el día que aprendió a nadar.»'],
    ['criatura', 23.4, 1.3, 39, 'CINTA · «Última cinta. La salida sigue en los anillos.»']
  ]);

  // ============ LA SALA DEL BAÑERO ============
  // nave enorme: pasarela central seca, dos estanques, columnas, galerías y la maquinaria del fondo
  zone({
    id: 'taller', name: 'LA SALA DEL BAÑERO', rect: [182, 200, 234, 260], ceil: 22, depth: -2.6, amb: 0x343c3a, lampColor: 0xffe6b4,
    fog: 0x141c1a, fogDensity: 0.009, hum: 0.8, wave: 0.35, water: { deep: 0x052420, absorb: [0.6, 0.2, 0.24] },
    palette: P(0xa8b0a0, 0x8a9084, 0x4a504a, {
      iron: plastic(0x2c2e2c, 0.5), rust: plastic(0x5a3018, 0.7), brass: plastic(0x8a6c2c, 0.3), red: plastic(0x8a1c14, 0.35),
      pipe: plastic(0x56605c, 0.4), green: plaster(0x3f7a52), lamp: glow(0xffdc9c, 2.6), warn: plastic(0xc8a018, 0.5)
    }),
    view: { pos: [186, 0.35, 230], yaw: -PI / 2, pitch: 0.12 }
  }, (z) => {
    z.shell(doors);
    z.slab(rect(182.5, 200.5, 233.5, 259.5), [rect(190, 207, 214, 220), rect(190, 240, 214, 253)], z.depth, 0.35, 'floor');
    // franjas de aviso en los bordes de la pasarela
    for (const zz of [220.1, 239.6]) for (let x = 190; x < 214; x += 1.2) z.box(x, 0.35, zz, x + 0.6, 0.37, zz + 0.3, 'warn', false);
    // columnas con capitel y zuncho
    for (const x of [193, 205, 217]) for (const zz of [204, 224, 236, 256]) {
      if (x === 217 && (zz === 224 || zz === 236)) continue;
      z.cyl(x, zz, 1.05, 0.35, 22, 'tile', { open: false, seg: 32 });
      z.cyl(x, zz, 1.35, 0.35, 1.1, 'iron', { solid: false, seg: 32 });
      z.cyl(x, zz, 1.35, 19.4, 22, 'iron', { solid: false, seg: 32 });
      for (const y of [6, 12]) z.cyl(x, zz, 1.12, y, y + 0.3, 'rust', { solid: false, seg: 32 });
    }
    // galerías altas con barandilla
    for (const [a, b] of [[200.5, 203.5], [256.5, 259.5]]) {
      z.box(182.5, 10, a, 233.5, 10.35, b, 'iron', false);
      const edge = a < 230 ? b - 0.1 : a + 0.1;
      z.tube([[183, 11.4, edge], [208, 11.4, edge], [233, 11.4, edge]], 0.07, 'brass', 2, 8);
      for (let x = 183; x < 234; x += 2.2) z.tube([[x, 10.35, edge], [x, 11.4, edge]], 0.045, 'brass', 2, 6);
    }
    // paño verde pintado detrás del autómata
    z.box(233.2, 0.35, 218, 233.45, 19, 242, 'green', false);
    z.light(226, 12, 222, 26, 0x9cffb4);
    z.light(226, 12, 238, 26, 0x9cffb4);
    // muro del fondo: dos ruedas dentadas, tuberías y válvulas
    for (const [zz, y, r] of [[218, 13, 4.2], [243, 9, 3.2], [240, 15.4, 2.1]]) {
      const hoop = new THREE.TorusGeometry(r, 0.42, 14, 56); hoop.rotateY(PI / 2); solidMesh(z, hoop, 232.7, y, zz, 'rust');
      const hub = new THREE.CylinderGeometry(r * 0.2, r * 0.2, 0.8, 24); hub.rotateZ(PI / 2); solidMesh(z, hub, 232.7, y, zz, 'iron');
      for (let i = 0; i < 24; i++) {
        const tooth = new THREE.BoxGeometry(0.6, 0.7, 0.55); tooth.translate(0, r + 0.6, 0); tooth.rotateX(i / 24 * PI * 2);
        solidMesh(z, tooth, 232.7, y, zz, 'rust');
        if (i % 4 === 0) { const spoke = new THREE.BoxGeometry(0.35, r, 0.35); spoke.translate(0, r / 2, 0); spoke.rotateX(i / 24 * PI * 2); solidMesh(z, spoke, 232.7, y, zz, 'iron'); }
      }
    }
    for (let i = 0; i < 7; i++) {
      const zz = 222.5 + i * 2.5;
      z.tube([[232.6, 0.35, zz], [232.6, 14 + (i % 3) * 2, zz], [231, 17 + (i % 3) * 1.4, zz], [229, 22, zz]], 0.28 + (i % 2) * 0.12, i % 3 ? 'pipe' : 'rust', 40, 12);
      const valve = new THREE.TorusGeometry(0.5, 0.07, 10, 28); valve.rotateY(PI / 2); solidMesh(z, valve, 231.9, 3 + (i % 3), zz, 'red');
      z.tube([[231.9, 3 + (i % 3), zz], [232.7, 3 + (i % 3), zz]], 0.09, 'iron', 2, 8);
      for (const a of [0, 1]) z.tube([[231.9, 3 + (i % 3) - (a ? 0 : 0.5), zz - (a ? 0.5 : 0)], [231.9, 3 + (i % 3) + (a ? 0 : 0.5), zz + (a ? 0.5 : 0)]], 0.045, 'red', 2, 6);
    }
    // plataforma donde descansa y mangueras que lo alimentaban
    z.box(228.5, 0.35, 225, 233.5, 0.55, 235, 'iron', false);
    for (const s of [-1, 1]) {
      z.tube([[232.8, 6, 230 + s * 4], [230.5, 1, 230 + s * 3.4], [228.4, 0.6, 230 + s * 2.6], [227, 2.2, 230 + s * 1.2]], 0.2, 'iron', 40, 10);
      z.tube([[233, 9, 230 + s * 1.5], [231, 5, 230 + s * 1.6], [229.6, 3.4, 230 + s * 0.7]], 0.14, 'rust', 30, 10);
    }
    // lámparas colgantes
    for (const x of [188, 200, 212, 224]) for (const zz of [214, 246]) {
      z.tube([[x, 22, zz], [x, 15.4, zz]], 0.04, 'iron', 2, 6);
      const hood = new THREE.ConeGeometry(1.1, 0.8, 28, 1, true); solidMesh(z, hood, x, 15.2, zz, 'iron');
      const bulb = new THREE.SphereGeometry(0.42, 18, 12); solidMesh(z, bulb, x, 14.85, zz, 'lamp');
      z.light(x, 13.5, zz, 46);
    }
    for (const zz of [225, 235]) { z.light(224, 7, zz, 30, 0xffc070); z.light(188, 5, zz, 12); }
    // el botón, sobre su pedestal
    z.cyl(212, 230, 0.55, 0.35, 0.5, 'warn', { open: false, seg: 28 });
    z.cyl(212, 230, 0.26, 0.5, 1.3, 'iron', { open: false, seg: 24 });
    z.cyl(212, 230, 0.42, 1.3, 1.42, 'brass', { solid: false, open: false, seg: 28 });
    z.key = { pos: [204, 20, 218], target: [229, 2, 231], intensity: 520, color: 0xffd9a0 };
  });

  GAME.buildReception(zone);
  GAME.buildParkour(zone, doors);

  for (const col of GAME.extraColumns) {
    let z0 = 0;
    for (const [id, len] of col.rooms) {
      const r = defs[id], oz = z0, z1 = z0 + len, view = r.view;
      const at = (x, zz) => [col.x + x, oz + zz];
      zone({
        ...r.cfg, id, rect: [col.x, oz, col.x + W, z1],
        view: { pos: [col.x + view[0], view[1], oz + view[2]], yaw: view[3], pitch: view[4] }
      }, z => r.build(z, at, col.x, oz, z1));
      for (const t of r.tapes || []) tapes.push({ pos: [col.x + t.x, t.y, oz + t.z], text: t.text });
      z0 = z1;
    }
  }
};
