// Las 14 zonas. Cada una reproduce una de las imágenes de referencia.
window.GAME = window.GAME || {};

GAME.buildLevel = function () {
  const { Zone, circlePts } = GAME.World;
  const rectPts = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const smooth = (pts, n = 90) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true)
    .getPoints(n).slice(0, -1).map(v => [v.x, v.z]);
  const PI = Math.PI;

  const door = (a, b, axis, at, c, o = {}) => ({ a, b, axis, at, c, w: 3.4, sill: 0.35, top: 3.4, ...o });
  const doors = [
    door('atrio', 'recepcion', 'z', 0, 24, { type: 'rect', w: 5, top: 4.2 }),
    door('atrio', 'canal', 'x', 48, 8),
    door('atrio', 'circulos', 'z', 50, 11, { sill: -1.2, top: 3.2 }),
    door('atrio', 'caracol', 'z', 50, 34, { sill: -1.1 }),
    door('canal', 'jardin', 'x', 62, 10),
    door('jardin', 'toboganes', 'x', 104, 25, { sill: -0.7, top: 3 }),
    door('jardin', 'ojos', 'z', 50, 82, { type: 'rect', w: 6 }),
    door('toboganes', 'tubos', 'x', 118, 12, { sill: -0.7, top: 3 }),
    door('tubos', 'pozo', 'z', 50, 148, { type: 'rect', top: 4 }),
    door('caracol', 'ojos', 'x', 60, 70, { sill: -0.5 }),
    door('ojos', 'espiral', 'x', 100, 70),
    door('espiral', 'pozo', 'x', 128, 70),
    door('caracol', 'bovedas', 'z', 90, 41, { sill: -1.1, w: 5, top: 4 }),
    door('ojos', 'ondas', 'z', 90, 80, { sill: -0.5 }),
    door('espiral', 'sol', 'z', 90, 108),
    door('pozo', 'abismo', 'z', 90, 142, { sill: -1.2, top: 3.4 }),
    door('bovedas', 'ondas', 'x', 60, 115, { sill: -1.1 }),
    door('ondas', 'sol', 'x', 100, 110, { sill: -1.0 }),
    door('sol', 'abismo', 'x', 116, 115),
    door('circulos', 'bovedas', 'x', 22, 115, { sill: -1.2, w: 3, top: 3 })
  ];

  const P = (tile, floor, ceil, extra = {}) => ({
    tile: { color: tile }, floor: { color: floor }, ceil: { color: ceil },
    chrome: { kind: 'chrome' }, black: { kind: 'black' }, ...extra
  });

  doors.push(...GAME.newDoors(door), ...GAME.extraDoors(door));
  const zones = [];
  const zone = (cfg, build) => {
    const z = new Zone(cfg);
    build(z);
    zones.push(z);
    return z;
  };

  // 1. ATRIO: columnas blancas y piscina curva (descarga.jpg)
  zone({
    id: 'atrio', name: 'ATRIO DE LAS COLUMNAS', rect: [0, 0, 48, 50], ceil: 7.5, depth: -2.2,
    amb: 0x77715f, lampColor: 0xffedc8, fog: 0x8d8a78, fogDensity: 0.008, caustic: 0.7,
    bandColor: new THREE.Color(0.5, 0.44, 0.3),
    water: { deep: 0x0d5a50, absorb: [0.55, 0.14, 0.17] },
    palette: P(0xeeeadb, 0xe6e0cc, 0xe4e0d0, { sun: { color: 0xf2eedf, band: new THREE.Vector4(8, 3.2, 2.0, 2.7) } }),
    view: { pos: [22.5, 0.35, 10.5], yaw: PI + 0.12, pitch: -0.14 }
  }, (z) => {
    z.shell(doors);
    const pool = smooth([[14, 12], [24, 16], [33, 13], [42, 18], [43, 30], [40, 43], [30, 45], [27, 36], [18, 32], [8, 38], [6, 28], [7, 16]]);
    z.slab(rectPts(0.5, 0.5, 47.5, 49.5), [pool], z.depth, 0.35, 'floor');
    // islas curvas con columna
    for (const [x, zz, r] of [[31, 24, 3], [13, 22, 2.4]]) {
      z.slab(circlePts(x, zz, r), [], z.depth, 0.5, 'floor');
      z.cyl(x, zz, 1.25, 0.5, z.ceil);
    }
    for (const [x, zz] of [[37, 40], [21, 40], [10, 44], [40, 9], [9, 8]]) z.cyl(x, zz, 1.05, -2.2, z.ceil);
    z.box(0.5, 0.35, 49.0, 7, 7.5, 49.5, 'sun', false);
    z.box(15, 0.35, 49.0, 30, 7.5, 49.5, 'sun', false);
    z.ladder(20.6, 14.6, -0.33, 0.94);
    for (const [x, zz] of [[12, 12], [34, 8], [26, 28], [40, 34], [14, 40]]) {
      z.light(x, 5.6, zz, 26);
    }
    z.key = { pos: [4, 6.5, 6], target: [28, 0, 30], intensity: 260, color: 0xffe7b8 };
  });

  // 2. CANAL: piscina estrecha, lámparas y escalera al fondo (descarga (3).jpg)
  zone({
    id: 'canal', name: 'CANAL DE NADO', rect: [48, 0, 62, 50], ceil: 4.6, depth: -2.2,
    amb: 0x6b7474, lampColor: 0xf4fbff, fog: 0x768482, fogDensity: 0.01, hum: 1,
    water: { deep: 0x1a6466, absorb: [0.4, 0.1, 0.1] },
    palette: P(0xeef2f1, 0xdfe6e4, 0xd8dcd9, { ceil: { kind: 'plaster', color: 0xd5d9d6 }, stair: { color: 0x7d8886 } }),
    view: { pos: [55, 0.35, 7.6], yaw: PI, pitch: -0.14 }
  }, (z) => {
    z.shell(doors);
    z.slab(rectPts(48.5, 0.5, 61.5, 40), [rectPts(52.4, 9, 57.6, 38)], z.depth, 0.35, 'floor');
    // escalones que suben desde el agua
    for (let i = 0; i < 9; i++) z.box(52.4, z.depth, 31 + i * 0.8, 57.6, z.depth + (i + 1) * 0.283, 31.8 + i * 0.8, 'floor');
    z.box(48.5, z.depth, 40, 52.4, 0.35, 49.5, 'floor');
    z.box(57.6, z.depth, 40, 61.5, 0.35, 49.5, 'floor');
    // escalera seca hacia un rellano oscuro
    for (let i = 0; i < 10; i++) z.box(53, z.depth, 40 + i * 0.75, 57, 0.35 + (i + 1) * 0.26, 40.75 + i * 0.75, 'stair');
    z.box(53, z.depth, 47.5, 57, 2.95, 49.5, 'floor');
    z.box(52.6, 0.35, 40, 53, 4.6, 49.5);
    z.box(57, 0.35, 40, 57.4, 4.6, 49.5);
    z.box(54, 2.95, 49.3, 56, 4.4, 49.45, 'black', false);
    for (const s of [53.2, 56.8]) z.tube([[s, 1.3, 40], [s, 3.9, 47.5]], 0.04, 'chrome', 4, 8);
    // banco lateral
    z.box(59.6, 0.35, 16, 61.5, 0.85, 26);
    z.box(60.6, 0.85, 16, 61.5, 1.35, 26);
    const drain = new THREE.CircleGeometry(0.35, 24);
    drain.rotateX(-PI / 2); drain.translate(55, z.depth + 0.015, 18);
    z.mesh(drain, 'black');
    for (const zz of [8, 20, 32]) z.panel(55, zz, 1.6, 1.1, 24);
    z.light(55, 4.2, 44, 14);
  });

  // 3. JARDÍN INUNDADO: cilindros, plantas y cielo turquesa (descarga (5).jpg)
  zone({
    id: 'jardin', name: 'JARDÍN INUNDADO', rect: [62, 0, 104, 50], ceil: 6.4, depth: -0.9,
    amb: 0x3f5c5c, lampColor: 0xe9fffb, fog: 0x4c7270, fogDensity: 0.022,
    water: { deep: 0x2f7c80, absorb: [0.55, 0.16, 0.14] },
    palette: P(0xe8eeee, 0xbfd0cf, 0x8fc4c0, {
      ceil: { kind: 'plaster', color: 0x74bab6 }, band: { color: 0x24302f }, leaf: { kind: 'leaf' }
    }),
    view: { pos: [82, -0.9, 8], yaw: PI, pitch: 0.04 }
  }, (z) => {
    z.shell(doors);
    let n = 1;
    const rnd = () => ((n = (n * 48271) % 2147483647) / 2147483647);
    const leaves = (x, y, zz, count, spread) => {
      for (let i = 0; i < count; i++) {
        const g = new THREE.PlaneGeometry(0.55, 1.25);
        g.translate(0, 0.6, 0);
        g.rotateX(0.35 + rnd() * 1.1);
        g.rotateY(rnd() * PI * 2);
        g.translate(x + (rnd() - 0.5) * spread, y + rnd() * 0.25, zz + (rnd() - 0.5) * spread);
        z.mesh(g, 'leaf');
      }
    };
    const columns = [[75.5, 17, 3], [88.5, 21, 3.2], [74.5, 33, 3.4], [90, 39, 3], [96, 8, 2.6], [68, 6, 2.4]];
    for (const [x, zz, r] of columns) {
      z.cyl(x, zz, r, -0.9, z.ceil);
      z.cyl(x, zz, r + 0.02, 0.55, 1.5, 'band', { solid: false });
      // jardinera en media luna mirando al pasillo
      const side = x < 82 ? 1 : -1;
      const px = x + side * r, pz = zz - 1.2;
      z.slab(circlePts(px, pz, 1.7, 32), [circlePts(px, pz, 1.35, 32)], -0.9, 0.45);
      z.slab(circlePts(px, pz, 1.36, 32), [], -0.9, 0.2, 'band');
      leaves(px, 0.2, pz, 46, 1.6);
    }
    // escalones y vano oscuro antes de la puerta norte
    for (let i = 0; i < 4; i++) z.box(79, -0.9, 45.2 + i * 0.7, 85, -0.9 + (i + 1) * 0.31, 45.9 + i * 0.7, 'tile');
    z.box(79, -0.9, 48, 85, 0.35, 49.5);
    for (const [x, zz] of [[81, 11], [83, 25], [80, 40], [68, 24], [97, 30], [68, 44]]) z.dome(x, zz, 0.6, 18);
    z.key = { pos: [82, 6, 10], target: [78, 0, 30], intensity: 70, color: 0xdffffa };
  });

  // 4. TOBOGANES ROSAS (images (1).jpg)
  zone({
    id: 'toboganes', name: 'CORREDOR DE TOBOGANES', rect: [104, 0, 118, 50], ceil: 7, depth: -0.7,
    amb: 0x5e5450, lampColor: 0xffe6dd, fog: 0x8a7470, fogDensity: 0.018, hum: 1,
    water: { deep: 0x3f8a74, absorb: [0.55, 0.16, 0.2] },
    palette: P(0xdccfc0, 0xb8cbbd, 0xd8c4bc, {
      vault: { color: 0xf0c9c6 }, slide: { kind: 'plastic', color: 0xf0b7b4 }, slideW: { kind: 'plastic', color: 0xf3ded0 },
      foamA: { kind: 'plastic', color: 0xe79a9a, rough: 0.7 }, foamB: { kind: 'plastic', color: 0xcfc58f, rough: 0.7 },
      foamC: { kind: 'plastic', color: 0x8fc2ad, rough: 0.7 }, ceil: { kind: 'plaster', color: 0xc9bfb4 }
    }),
    view: { pos: [111, -0.7, 8], yaw: PI, pitch: 0.06 }
  }, (z) => {
    z.shell(doors);
    // bóveda
    const vault = new THREE.CylinderGeometry(6.5, 6.5, 36, 48, 1, true, -PI / 2, PI);
    vault.rotateX(-PI / 2); vault.scale(1, 0.55, 1); vault.translate(111, 3.4, 30);
    z.mesh(vault, 'vault', { uvWorld: true, inside: true });
    for (const zz of [12, 48]) {
      const s = new THREE.Shape();
      s.moveTo(104.5, 3.4); s.lineTo(104.5, 7); s.lineTo(117.5, 7); s.lineTo(117.5, 3.4);
      s.absellipse(111, 3.4, 6.45, 3.55, 0, PI, false);
      const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: false, curveSegments: 40 });
      g.translate(0, 0, zz);
      z.mesh(g, 'vault', { uvWorld: true });
    }
    const slide = (x, z0, key, h) => {
      const pts = [[x, -0.05, z0], [x, 0.3, z0 + 2], [x - 0.1, 1.6, z0 + 5], [x - 0.3, h - 0.6, z0 + 7.5],
        [x - 1.6, h, z0 + 9.5], [x - 3, h + 0.2, z0 + 10], [x - 2.2, h + 0.7, z0 + 12], [x + 1, h + 1, z0 + 13]];
      const curve = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)));
      // artesa abierta en la mitad baja, tubo cerrado arriba
      const seg = 110, rad = 20, R = 1.05;
      const pos = [], idx = [], uv = [];
      for (let i = 0; i <= seg; i++) {
        const t = i / seg, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
        const side = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
        const up = new THREE.Vector3().crossVectors(side, tan).normalize();
        const open = t < 0.36 ? PI * 0.55 : PI;
        const rr = R * (1 + 0.05 * Math.max(0, Math.sin(t * 90)));
        for (let j = 0; j <= rad; j++) {
          const a = -open + (j / rad) * open * 2;
          const v = p.clone().addScaledVector(up, -Math.cos(a) * rr + R * 0.8).addScaledVector(side, Math.sin(a) * rr);
          pos.push(v.x, v.y, v.z); uv.push(j / rad, t);
          if (i < seg && j < rad) {
            const k = i * (rad + 1) + j;
            idx.push(k, k + rad + 1, k + 1, k + 1, k + rad + 1, k + rad + 2);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      z.mesh(g, key);
      for (const t of [0.3, 0.52, 0.72, 0.9]) {
        const p = curve.getPointAt(t);
        z.cyl(p.x, p.z, 0.11, -0.7, p.y - 0.15, 'chrome', { seg: 10 });
      }
      z.solidRect(x - 1.1, -0.7, z0, x + 1.1, 1.3, z0 + 5.5);
    };
    slide(114, 14.5, 'slide', 3.6);
    slide(113.4, 24, 'slideW', 3.2);
    slide(113.9, 33.5, 'slide', 3.4);
    // flotadores apilados a la derecha
    const foam = ['foamA', 'foamB', 'foamC'];
    for (let s = 0; s < 3; s++)
      for (let i = 0; i < 3 - (s % 2); i++)
        z.box(105 + 0.1 * (i % 2), -0.1 + i * 0.3, 17 + s * 1.3, 106, 0.2 + i * 0.3, 18.1 + s * 1.3, foam[(s + i) % 3], false);
    z.box(105, -0.7, 17, 106.1, 0.8, 21, 'tile', true);
    for (const zz of [8, 18, 29, 40]) {
      z.lampMesh(new THREE.BoxGeometry(2.6, 0.1, 0.8), 111.5, zz === 8 ? 6.9 : 6.82, zz);
      z.light(111.5, 5.9, zz, 22);
    }
    z.box(117.3, -0.7, 34, 117.45, 2.6, 36, 'black', false);
    z.source = { pos: [114, 0, 15], type: 'water' };
  });

  // 5. LOS CUATRO TUBOS (descarga (4).jpg)
  zone({
    id: 'tubos', name: 'SALA DE LOS DESAGÜES', rect: [118, 0, 156, 50], ceil: 9, depth: -3, wave: 2.4,
    amb: 0x565e66, lampColor: 0xfff2dc, fog: 0x7c929a, fogDensity: 0.009, caustic: 1.1,
    water: { deep: 0x17557c, absorb: [0.45, 0.14, 0.06] },
    palette: P(0xeee9e0, 0xd8dee0, 0xdcdcd8, { pipe: { kind: 'plastic', color: 0xd4d6d4, rough: 0.35 } }),
    view: { pos: [135.5, 0.35, 28], yaw: PI - 0.04, pitch: -0.04 }
  }, (z) => {
    z.shell(doors);
    z.slab(rectPts(118.5, 0.5, 155.5, 49.5), [[[118.5, 14], [143, 14], [143, 49.5], [118.5, 49.5]]], z.depth, 0.35, 'floor');
    z.box(135, -3, 14, 143, 0.35, 29, 'floor');
    for (const x of [123.5, 129, 134.5, 140]) {
      const outer = new THREE.CylinderGeometry(2.2, 2.2, 4, 48, 1, true);
      const inner = new THREE.CylinderGeometry(1.7, 1.7, 4, 48, 1, true);
      const lip = new THREE.RingGeometry(1.7, 2.2, 48);
      for (const g of [outer, inner]) { g.rotateX(PI / 2); g.translate(x, 2.3, 47.6); z.mesh(g, 'pipe'); }
      lip.rotateY(PI); lip.translate(x, 2.3, 45.6); z.mesh(lip, 'pipe');
      const hole = new THREE.CircleGeometry(1.7, 40);
      hole.rotateY(PI); hole.translate(x, 2.3, 49.4); z.mesh(hole, 'black');
      z.solidRect(x - 2.2, 0.1, 45.6, x + 2.2, 4.5, 49.5);
    }
    // barandilla
    for (const h of [1.05, 1.5]) z.tube([[143.2, h, 15], [143.2, h, 30], [143.2, h, 44]], 0.045, 'chrome', 4, 10);
    for (let zz = 15; zz <= 44; zz += 3.6) z.tube([[143.2, 0.35, zz], [143.2, 1.5, zz]], 0.04, 'chrome', 2, 8);
    // pasillo luminoso a la derecha de los tubos
    z.box(143.4, 0.35, 45, 145.8, 9, 49.5);
    z.box(150.2, 0.35, 45, 155.5, 9, 49.5);
    z.lampMesh(new THREE.BoxGeometry(0.15, 3.5, 3), 150.1, 2.5, 47.5);
    z.light(148, 3.5, 46.5, 40);
    for (const [x, zz] of [[126, 10], [146, 14], [128, 28], [150, 34], [134, 40]]) z.light(x, 7, zz, 26);
    z.key = { pos: [152, 8, 12], target: [130, 0, 44], intensity: 170, color: 0xffe8c0 };
    z.source = { pos: [131, 1, 45], type: 'pipes' };
  });

  // 6. CARACOL: escalera en espiral alrededor de la columna (descarga (1).jpg)
  zone({
    id: 'caracol', name: 'LA ESCALERA QUE NO LLEGA', rect: [22, 50, 60, 90], ceil: 9, depth: -1.1,
    amb: 0x414f4d, lampColor: 0xffedce, fog: 0x6d807c, fogDensity: 0.012,
    water: { deep: 0x0d6070, absorb: [0.8, 0.18, 0.14] },
    palette: P(0xeceee8, 0xc8d8d8, 0xdfe3dd, { step: { kind: 'plaster', color: 0xf2f0e8 } }),
    view: { pos: [37, -1.1, 59], yaw: PI + 0.32, pitch: 0.24 }
  }, (z) => {
    const cx = 41, cz = 70;
    z.shell(doors, { ceiling: false });
    z.slab(rectPts(22, 50, 60, 90), [circlePts(cx, cz, 6, 56)], z.ceil, z.ceil + 0.5, 'ceil');
    z.cyl(cx, cz, 6, z.ceil, 17, 'tile', { inside: true, solid: false });
    z.box(34, 17, 63, 48, 17.3, 77, 'ceil', false);
    z.cyl(cx, cz, 2.1, -1.1, 17);
    const N = 34, da = PI / 13;
    for (let i = 0; i < N; i++) {
      const a0 = PI * 0.85 - i * da, a1 = a0 - da * 1.04;
      const pts = [];
      for (let k = 0; k <= 4; k++) { const a = a0 + (a1 - a0) * k / 4; pts.push([cx + Math.cos(a) * 5.6, cz + Math.sin(a) * 5.6]); }
      for (let k = 4; k >= 0; k--) { const a = a0 + (a1 - a0) * k / 4; pts.push([cx + Math.cos(a) * 2, cz + Math.sin(a) * 2]); }
      const top = -0.75 + i * 0.3;
      z.slab(pts, [], top - 0.34, top, 'step');
    }
    // túnel redondo en la pared norte
    const disc = new THREE.CircleGeometry(2.7, 48);
    disc.rotateY(PI); disc.translate(29, 0.4, 89.45); z.mesh(disc, 'black');
    const ring = new THREE.TorusGeometry(2.75, 0.22, 16, 60);
    ring.translate(29, 0.4, 89.45); z.mesh(ring, 'tile');
    z.light(41, 14, 75, 45);
    for (const [x, zz] of [[28, 56], [54, 58], [30, 82], [53, 83]]) z.light(x, 6.5, zz, 14);
    z.key = { pos: [27, 8, 55], target: [42, 0, 70], intensity: 90, color: 0xffe4b4 };
  });

  // 7. CÍRCULOS: portales redondos en agua verde (descarga (2).jpg)
  zone({
    id: 'circulos', name: 'LOS ANILLOS', rect: [0, 50, 22, 130], ceil: 9, depth: -1.2,
    amb: 0x141d17, lampColor: 0xd9ecc4, fog: 0x0e1a12, fogDensity: 0.022, hum: 0.15,
    water: { deep: 0x1c4c34, absorb: [0.6, 0.2, 0.3] },
    palette: P(0xd3d9c4, 0x9db59c, 0xc3c9b4),
    view: { pos: [9.4, -1.2, 55], yaw: PI - 0.04, pitch: 0.03 }
  }, (z) => {
    z.shell(doors);
    for (let zz = 62; zz <= 122; zz += 10) {
      z.wall('x', zz, 0.5, 21.5, -1.7, 9, [{ type: 'circle', c: 11, cy: 1.1, r: 5.4 }], 'tile', 0.9);
      z.light(3.5, 5, zz + 4, 10 - (zz - 62) * 0.08);
    }
    for (let i = 0; i < 5; i++) z.box(17 - i * 0.02, -1.2, 66 + i * 0.6, 21.5, -1.2 + (i + 1) * 0.31, 66.6 + i * 0.6);
    z.box(17, -1.2, 69, 21.5, 0.35, 71);
    z.light(17, 6, 58, 30);
    z.key = { pos: [20, 7.5, 53], target: [6, 0, 70], intensity: 110, color: 0xe6f4c8 };
  });

  // 8. OJOS: muro de aberturas circulares y flotadores (images.jpg)
  zone({
    id: 'ojos', name: 'SALA DE LOS OJOS', rect: [60, 50, 100, 90], ceil: 6, depth: -0.5,
    amb: 0x2e3a36, lampColor: 0xeafff4, fog: 0x55665f, fogDensity: 0.015, caustic: 0.6,
    water: { deep: 0x3d6a62, absorb: [0.4, 0.22, 0.24] },
    palette: P(0xc4d0c8, 0xaebcb4, 0xb6c2ba, {
      ring: { kind: 'plastic', color: 0x1fb392 }, purple: { kind: 'plastic', color: 0x9e3fae }
    }),
    view: { pos: [85, -0.5, 58], yaw: PI + 0.42, pitch: -0.05 }
  }, (z) => {
    z.shell(doors);
    z.wall('x', 76, 60.5, 89, -1, 6, [66, 74, 82].map(c => ({ type: 'circle', c, cy: 1.9, r: 2.8 })), 'tile', 1.1);
    z.box(89, -0.5, 68, 99.5, 0.35, 89.5);
    z.box(88.3, -0.5, 68, 89, -0.08, 80);
    z.box(92, 0.35, 80, 99.5, 1.0, 89.5);
    z.box(70, -0.5, 70.5, 78, -0.2, 75.45);
    z.box(72, -0.2, 73, 78, 0.1, 75.45);
    const torus = new THREE.TorusGeometry(0.75, 0.28, 18, 40);
    torus.rotateX(PI / 2); torus.translate(83.5, 0.1, 66); z.mesh(torus, 'ring');
    const knot = new THREE.TorusKnotGeometry(0.4, 0.13, 80, 12);
    knot.translate(91, 0.9, 75); z.mesh(knot, 'purple');
    z.panel(95, 62, 4, 4, 34);
    for (const [x, zz] of [[70, 58], [68, 84], [84, 84]]) z.light(x, 4.6, zz, 16);
    z.key = { pos: [96, 5.6, 60], target: [72, 0, 76], intensity: 110, color: 0xe4fff2 };
  });

  // 9. ESPIRAL VERDE: escalera que baja bajo el agua (images (2).jpg)
  zone({
    id: 'espiral', name: 'EL REMOLINO', rect: [100, 50, 128, 90], ceil: 8, depth: -16,
    amb: 0x333c30, lampColor: 0xf0ffe0, fog: 0x2c3a2a, fogDensity: 0.006, caustic: 0.3,
    water: { deep: 0x013a22, absorb: [0.75, 0.16, 0.45] },
    palette: P(0xdfe5d2, 0xc6d6bc, 0xd8ddca, { step: { kind: 'plaster', color: 0xf0e8d8 }, nose: { kind: 'plaster', color: 0x6f766a } }),
    view: { pos: [108.7, 0.35, 63.9], yaw: -1.85, pitch: -0.55 }
  }, (z) => {
    const cx = 114, cz = 70;
    z.shell(doors);
    z.slab(rectPts(100.5, 50.5, 127.5, 89.5), [circlePts(cx, cz, 9.6, 64)], z.depth, 0.35, 'floor');
    const arc = [];
    for (let k = 0; k <= 30; k++) { const a = -PI * 0.66 + PI * 0.6 * k / 30; arc.push([cx + Math.cos(a) * 9.62, cz + Math.sin(a) * 9.62]); }
    for (let k = 30; k >= 0; k--) { const a = -PI * 0.66 + PI * 0.6 * k / 30; arc.push([cx + Math.cos(a) * 10.4, cz + Math.sin(a) * 10.4]); }
    z.slab(arc, [], 0.35, z.ceil, 'tile');
    const da = PI / 15;
    for (let i = 0; i < 50; i++) {
      const a0 = -PI * 0.75 + i * da, a1 = a0 + da * 1.04;
      const inner = Math.max(3.6, 5.6 - i * 0.05);
      const pts = [];
      for (let k = 0; k <= 3; k++) { const a = a0 + (a1 - a0) * k / 3; pts.push([cx + Math.cos(a) * 9.65, cz + Math.sin(a) * 9.65]); }
      for (let k = 3; k >= 0; k--) { const a = a0 + (a1 - a0) * k / 3; pts.push([cx + Math.cos(a) * inner, cz + Math.sin(a) * inner]); }
      const top = 0.35 - i * 0.29;
      z.slab(pts, [], top - 1.4, top, 'step');
      const nose = [[9.6, a0], [9.6, a0 + 0.018], [inner, a0 + 0.03], [inner, a0]]
        .map(([r, a]) => [cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
      z.slab(nose, [], top - 0.05, top + 0.012, 'nose', false);
    }
    const floor = new THREE.CircleGeometry(3.4, 40);
    floor.rotateX(-PI / 2); floor.translate(cx, z.depth + 0.02, cz); z.mesh(floor, 'black');
    for (const [x, zz] of [[104, 54], [124, 56], [104, 86], [124, 84]]) z.light(x, 6.2, zz, 9);
    z.light(cx, -5, cz, 7, 0x9fffc0);
    z.key = { pos: [106, 7.5, 58], target: [118, -4, 74], intensity: 55, color: 0xf2ffe0 };
  });

  // 10. POZO: canal alto y oscuro con ojos de buey (descarga (6).jpg)
  zone({
    id: 'pozo', name: 'EL POZO AMARILLO', rect: [128, 50, 156, 90], ceil: 14, depth: -5,
    amb: 0x221f10, lampColor: 0xffd98a, fog: 0x17140a, fogDensity: 0.026, hum: 0.8, caustic: 0.35,
    water: { deep: 0x0c1806, absorb: [0.5, 0.32, 0.55] },
    palette: P(0xd2c99c, 0x8d8a66, 0x9a9474),
    view: { pos: [142, -1.4, 66], yaw: PI, pitch: 0.02 }
  }, (z) => {
    z.shell(doors);
    z.box(128.5, -5, 74, 138, 14, 89.5);
    z.box(146, -5, 58, 155.5, 14, 89.5);
    for (const zz of [68, 80]) {
      z.box(138, -5, zz, 138.7, 14, zz + 2.2);
      z.box(145.3, -5, zz + 1.5, 146, 14, zz + 3.7);
    }
    z.box(128.5, -5, 72.9, 136, 0.35, 74);
    z.porthole(142, 4.2, 89.42, [0, -1], 0.65, 24);
    z.porthole(145.93, 3.6, 75, [-1, 0], 0.65, 18);
    z.porthole(138.07, 3.6, 62, [1, 0], 0.55, 12);
    z.porthole(128.58, 3.2, 62, [1, 0], 0.55, 14);
  });

  // 11. BÓVEDAS: arcos repetidos hacia la oscuridad (images (3).jpg)
  zone({
    id: 'bovedas', name: 'CATEDRAL DE ARCOS', rect: [22, 90, 60, 130], ceil: 7, depth: -1.2,
    amb: 0x2f464a, lampColor: 0xe8fbff, fog: 0x2d4a4e, fogDensity: 0.012,
    water: { deep: 0x0a7a8a, absorb: [0.65, 0.09, 0.08] },
    palette: P(0xf0f5f4, 0x9fdcd8, 0xe0e8e8, { deepTile: { color: 0x6f8886 }, gold: { color: 0xa89a74 } }),
    view: { pos: [40.4, -1.2, 93], yaw: PI - 0.02, pitch: 0.08 }
  }, (z) => {
    z.shell(doors);
    const holes = [29, 41, 53].map(c => ({ type: 'arch', c, w: 8, bottom: -1.2, top: 5.6 }));
    for (const zz of [99, 109, 119]) z.wall('x', zz, 22.5, 59.5, -1.7, 7, holes, 'tile', 1.6);
    // bóvedas de cañón entre los muros
    for (const c of [29, 41, 53])
      for (const [a, b] of [[99.8, 108.2], [109.8, 118.2]]) {
        const g = new THREE.CylinderGeometry(4.6, 4.6, b - a, 40, 1, true, -PI / 2, PI);
        g.rotateX(-PI / 2); g.translate(c, 1.9, (a + b) / 2);
        z.mesh(g, 'tile', { uvWorld: true, inside: true });
      }
    // arcos encajados que terminan en negro
    for (let i = 0; i < 5; i++) {
      const w = 6.4 - i * 0.85, top = 4.9 - i * 0.55;
      z.wall('x', 126.5 + i * 0.6, 41 - 3.6, 41 + 3.6, -1.7, 5.4 - i * 0.25,
        [{ type: 'arch', c: 41, w, bottom: -1.2, top }], i % 2 ? 'gold' : 'deepTile', 0.35);
    }
    z.box(39.5, -1.2, 129.3, 42.5, 2.8, 129.45, 'black', false);
    for (const [x, zz] of [[29, 94], [53, 94], [29, 114], [53, 114], [41, 104]]) z.light(x, 5.4, zz, 13);
    z.light(41, 4.5, 93, 9);
    z.key = { pos: [56, 6.5, 92], target: [36, 0, 108], intensity: 60, color: 0xeafcff };
  });

  // 12. ONDAS: muros curvos con franjas de luz (images (4).jpg)
  zone({
    id: 'ondas', name: 'SALA DE LA TARDE', rect: [60, 90, 100, 130], ceil: 6, depth: -1.0,
    amb: 0x2e3726, lampColor: 0xffe9b0, fog: 0x1b2417, fogDensity: 0.017, hum: 0.1,
    bandColor: new THREE.Color(1.5, 1.25, 0.7),
    water: { deep: 0x11482e, absorb: [0.55, 0.18, 0.34] },
    palette: P(0xd0cea8, 0xa3ad84, 0xb6b594, { lit: { color: 0xd8d4ac, band: new THREE.Vector4(3.4, 1.25, 0.15, 3.9) } }),
    view: { pos: [83.5, -1.0, 127], yaw: -0.22, pitch: 0.05 }
  }, (z) => {
    z.shell(doors);
    for (const [x, zz, r] of [[97, 99, 5], [96, 120, 5.5], [94, 128, 4]]) z.cyl(x, zz, r, -1.5, z.ceil, 'lit');
    for (const [x, zz, r] of [[75, 114, 4], [67, 125, 4.2], [68, 102, 3]]) z.cyl(x, zz, r, -1.5, z.ceil);
    z.box(80, -1.5, 123, 82, 6, 129.5);
    z.box(82.6, -1, 129.3, 86, 3.4, 129.45, 'black', false);
    z.light(88, 4, 104, 22);
    z.light(90, 4, 116, 14);
    z.light(70, 4.5, 112, 6);
  });

  // 13. SOL: corredor turquesa con arcos (images (5).jpg)
  zone({
    id: 'sol', name: 'CORREDOR DEL MEDIODÍA', rect: [100, 90, 116, 130], ceil: 6, depth: -1.1,
    amb: 0x586a58, lampColor: 0xffe2a8, fog: 0x668676, fogDensity: 0.015, caustic: 1.7,
    bandColor: new THREE.Color(0.9, 0.7, 0.34),
    water: { deep: 0x058a80, absorb: [0.6, 0.07, 0.09] },
    palette: P(0xe6e4cc, 0xc4e4d0, 0xd2d2bc, { lit: { color: 0xe8e4c8, band: new THREE.Vector4(5.5, 1.7, 0.0, 3.6) } }),
    view: { pos: [106.6, -1.1, 93], yaw: PI + 0.05, pitch: 0.0 }
  }, (z) => {
    z.shell(doors);
    z.wall('z', 111.5, 90.5, 129.5, -1.6, 6, [97, 106, 115, 124].map(c => ({ type: 'arch', c, w: 4.6, bottom: -1.1, top: 4.6 })), 'tile', 0.9);
    z.wall('z', 103, 90.5, 129.5, -1.6, 6, [99, 110, 121].map(c => ({ type: 'rect', c, w: 4, bottom: -1.0, top: 4.2 })), 'lit', 0.9);
    for (let i = 0; i < 4; i++) z.box(114, -1.1, 95 + i * 0.6, 115.5, -1.1 + (i + 1) * 0.3, 103 - i * 0.6);
    for (const zz of [97, 110, 123]) z.light(101.4, 3, zz, 24, 0xffd58a);
    z.light(108, 5, 104, 12);
    z.light(113.8, 4, 118, 12);
    z.key = { pos: [101, 5.5, 96], target: [112, 0, 108], intensity: 190, color: 0xffd590 };
  });

  // 14. ABISMO: piscina oscura con escalerilla y fondo sin fin (descarga (7).jpg)
  zone({
    id: 'abismo', name: 'LA FOSA', rect: [116, 90, 156, 130], ceil: 5.5, depth: -14,
    amb: 0x17343a, lampColor: 0x9fe6ea, fog: 0x06181c, fogDensity: 0.03, hum: 0.2, wave: 0.5,
    water: { deep: 0x05404a, absorb: [0.4, 0.09, 0.08] },
    palette: P(0x7fb4b4, 0x6fa4a6, 0x3f6266),
    view: { pos: [127.4, 0.35, 95.2], yaw: PI + 0.82, pitch: -0.72 }
  }, (z) => {
    z.shell(doors);
    z.slab(rectPts(116.5, 90.5, 155.5, 129.5), [rectPts(123, 97, 149, 123)], z.depth, 0.35, 'floor');
    z.slab(rectPts(123, 97, 149, 123), [rectPts(127, 101, 145, 119)], z.depth, -2.6, 'tile');
    z.ladder(130, 97, 0, 1);
    z.ladder(149, 112, -1, 0);
    const bottom = new THREE.PlaneGeometry(18, 18);
    bottom.rotateX(-PI / 2); bottom.translate(136, z.depth + 0.02, 110); z.mesh(bottom, 'black');
    for (const [x, zz] of [[122, 96], [150, 96], [122, 124], [150, 124]]) z.light(x, 4.4, zz, 11);
    z.light(136, -4, 101, 5, 0x3fd8d0);
    z.key = { pos: [122, 5.2, 93], target: [132, -3, 104], intensity: 90, color: 0xa8f0f0 };
  });

  const tapes = [
    { pos: [6, 1.0, 5], text: 'CINTA 1 · «El complejo abrió un martes. Nadie recuerda qué martes. Si ves esto, junta las siete cintas y vuelve a los anillos.»' },
    { pos: [112, 0.4, 46], text: 'CINTA 2 · «Los toboganes siguen echando agua. Llevan cerrados once años.»' },
    { pos: [153, 1.0, 5], text: 'CINTA 3 · «Algo golpea dentro de los tubos. Tres veces. Espera. Tres veces.»' },
    { pos: [131, 1.0, 72.3], text: 'CINTA 4 · «El agua del pozo está tibia. Como si alguien acabara de salir.»' },
    { pos: [114.0, -13.4, 70], text: 'CINTA 5 · «Conté los escalones bajando. Cincuenta. Subiendo conté cincuenta y uno.»' },
    { pos: [136, -12.8, 110], text: 'CINTA 6 · «No tiene fondo. Lo que ves negro no es el fondo.»' },
    { pos: [65, 0.0, 86], text: 'CINTA 7 · «Si alguien está parado junto al borde, no le preguntes el nombre.»' },
    { pos: [13, 1.0, 216], text: 'CINTA 8 · «La excursión era de treinta y un niños. Al autobús subieron cero.»' },
    { pos: [143, 1.4, 157], text: 'CINTA 9 · «Desde la azotea no se ve la ciudad. Solo más agua.»' },
    { pos: [73, -3.6, 236.2], text: 'CINTA 10 · «No están nadando. Nunca aprendieron.»' },
    { pos: [120, -0.9, 263], text: 'CINTA 11 · «Los juegos se mueven solos cuando apagan las luces.»' },
    { pos: [146, 1.0, 277], text: 'CINTA 12 · «No lo mires a los ojos. Vuelve a los anillos. AHORA.»' }
  ];

  GAME.newZones(zone, doors);

  GAME.newRooms(zone, doors, tapes);

  return { zones, doors, tapes, exit: { x: 11, z: 127.5 } };
};
