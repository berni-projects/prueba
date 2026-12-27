// LA RECEPCIÓN: la entrada del complejo, en el extremo sur. Puerta de la calle, taquilla,
// mostrador, torniquetes y el cartel gigante. Toda en seco.
window.GAME = window.GAME || {};

GAME.buildReception = function (zone) {
  const PI = Math.PI;
  const F = 0.35;                 // altura del suelo
  const WALL_S = -35.5;           // cara interior de la pared del fondo
  const tile = (color) => ({ color });
  const plastic = (color, rough) => ({ kind: 'plastic', color, rough });

  // rótulo pintado en un lienzo
  function label(z, w, h, x, y, zz, yaw, draw) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * 160); cv.height = Math.round(h * 160);
    draw(cv.getContext('2d'), cv.width, cv.height);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: 0xa8a8a8 }));
    mesh.position.set(x, y, zz);
    mesh.rotation.y = yaw;
    z.group.add(mesh);
    return mesh;
  }
  const board = (lines, bg = '#123a30', fg = '#f1ead2') => (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(9, 9, w - 18, h - 18);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const step = (h - 30) / lines.length;
    lines.forEach((t, i) => {
      let size = Math.min(step * 0.78, 90);
      do { g.font = `bold ${size}px "Courier New", monospace`; size -= 2; } while (g.measureText(t).width > w - 40 && size > 10);
      g.fillText(t, w / 2, 15 + step * (i + 0.5));
    });
  };

  zone({
    id: 'recepcion', name: 'LA RECEPCIÓN', rect: [4, -36, 44, 0], ceil: 15, depth: -0.2, amb: 0x5c584c, lampColor: 0xfff0cc,
    fog: 0x4a483e, fogDensity: 0.009, hum: 0.9, wave: 0.2, caustic: 0,
    water: { deep: 0x0a2a26, absorb: [0.5, 0.2, 0.22] },
    palette: {
      tile: tile(0xe4dfca), floor: tile(0xc9c2a8), ceil: { kind: 'plaster', color: 0xd8d4c4 }, dark: tile(0x2f5a4c),
      wood: plastic(0x6b4424, 0.45), woodDark: plastic(0x3a2414, 0.5), top: plastic(0x1f5148, 0.2), iron: plastic(0x2c2e2e, 0.45),
      red: plastic(0x8a1c14, 0.35), brass: plastic(0x9a7a34, 0.28), cream: plastic(0xd9d0b0, 0.5), leaf: plastic(0x24542c, 0.6),
      chrome: { kind: 'chrome' }, black: { kind: 'black' }, glass: { kind: 'glass' }, lamp: { kind: 'glow', color: 0xfff0cc, power: 2 }
    },
    view: { pos: [24, F, -3], yaw: 0, pitch: 0.13 }
  }, (z) => {
    z.shell([{ a: 'atrio', b: 'recepcion', axis: 'z', at: 0, c: 24, w: 5, sill: F, top: 4.2, type: 'rect' }]);
    z.box(4.5, -0.2, -35.5, 43.5, F, -0.5, 'floor');
    // zócalo verde y cenefa
    for (const [x0, z0, x1, z1] of [[4.5, -35.5, 4.6, -0.5], [43.4, -35.5, 43.5, -0.5], [4.6, -35.5, 21.4, -35.4], [26.6, -35.5, 43.4, -35.4],
      [4.6, -0.6, 21.4, -0.5], [26.6, -0.6, 43.4, -0.5]]) {
      z.box(x0, F, z0, x1, 1.6, z1, 'dark', false);
      z.box(x0, 1.6, z0, x1, 1.72, z1, 'brass', false);
    }

    // ---------- el cartel gigante ----------
    const tex = new THREE.Texture(GAME.signImage);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    const giant = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 10.4), new THREE.MeshBasicMaterial({ map: tex, color: 0x9a9a9a }));
    giant.position.set(24, 9.45, WALL_S + 0.14);
    z.group.add(giant);
    z.box(18.6, 4.1, WALL_S, 29.4, 14.85, WALL_S + 0.1, 'woodDark', false);
    z.bigSign = { pos: giant.position, yaw: 0 };

    // ---------- la puerta de la calle: doble hoja acristalada, encadenada ----------
    z.box(21.5, F, WALL_S, 26.5, 3.95, WALL_S + 0.08, 'black', false);
    for (const x0 of [21.6, 24.02]) {
      const x1 = x0 + 2.38;
      for (const [a, b, c, d] of [[x0, F, x0 + 0.2, 3.75], [x1 - 0.2, F, x1, 3.75], [x0, F, x1, 1.0], [x0, 3.5, x1, 3.75], [x0, 1.85, x1, 2.0]])
        z.box(a, b, WALL_S + 0.08, c, d, WALL_S + 0.24, 'wood', false);
      z.box(x0 + 0.2, 1.0, WALL_S + 0.13, x1 - 0.2, 3.5, WALL_S + 0.17, 'glass', false);
    }
    for (const [x0, x1] of [[21.3, 21.6], [26.4, 26.7]]) z.box(x0, F, WALL_S, x1, 3.95, WALL_S + 0.35, 'brass', false);
    z.box(21.3, 3.75, WALL_S, 26.7, 4.05, WALL_S + 0.35, 'brass', false);
    for (const x of [23.6, 24.4]) z.tube([[x, 1.5, WALL_S + 0.3], [x, 2.6, WALL_S + 0.3]], 0.05, 'chrome', 2, 10);
    // cadena y candado
    for (let i = 0; i < 9; i++) {
      const link = new THREE.TorusGeometry(0.085, 0.022, 8, 16);
      if (i % 2) link.rotateX(PI / 2);
      link.translate(23.6 + i * 0.1, 2.05 - Math.sin(i / 8 * PI) * 0.22, WALL_S + 0.36);
      z.mesh(link, 'iron');
    }
    z.box(23.88, 1.55, WALL_S + 0.32, 24.12, 1.8, WALL_S + 0.42, 'brass', false);
    z.solidRect(21.3, F, -35.5, 26.7, 4, -35.1);
    label(z, 1.5, 0.45, 29, 2.9, WALL_S + 0.03, 0, board(['SALIDA'], '#0d5a32')).userData.always = true;
    label(z, 2.2, 1.0, 29.3, 1.9 + 0.1, WALL_S + 0.12, 0, board(['HORARIO', '10:00 - 20:00', 'CERRADO'], '#e9e1c2', '#2a1a10'));

    // ---------- la taquilla ----------
    z.box(7, F, -29.3, 15, 1.35, -29, 'dark');
    z.box(6.9, 1.35, -29.4, 15.1, 1.47, -28.65, 'wood');
    for (const x of [7, 14.7]) z.box(x, F, -35.5, x + 0.3, 3.6, -29, 'dark');
    z.box(7, 3.0, -29.3, 15, 3.6, -29, 'dark');
    z.box(6.8, 3.6, -35.5, 15.2, 3.85, -28.6, 'woodDark', false);
    z.box(7.3, 1.47, -29.18, 14.7, 3.0, -29.14, 'glass');
    for (const x of [7.3, 9.75, 12.25, 14.7]) z.box(x - 0.05, 1.47, -29.22, x + 0.05, 3.0, -29.1, 'brass', false);
    // ventanillas: aro para hablar y ranura
    for (const x of [8.5, 13.5]) {
      const ring = new THREE.TorusGeometry(0.22, 0.03, 8, 28);
      ring.translate(x, 2.15, -29.1);
      z.mesh(ring, 'brass');
      z.box(x - 0.35, 1.49, -29.15, x + 0.35, 1.55, -29.1, 'black', false);
    }
    label(z, 6, 0.55, 11, 3.3, -28.97, 0, board(['TAQUILLA · ENTRADAS']));
    label(z, 3.2, 1.7, 11, 2.3, -35.44, 0, board(['TARIFAS', 'ADULTO ..... 600', 'NIÑO ....... 300', 'BAÑO LIBRE . 100', 'NO HAY REEMBOLSO'], '#e9e1c2', '#2a1a10'));
    // interior: caja registradora, rollo de entradas y taburete
    z.box(9.2, F, -31.4, 13.2, 1.15, -30.6, 'wood');
    z.box(9.6, 1.15, -31.3, 10.6, 1.55, -30.75, 'iron', false);
    z.box(9.7, 1.55, -31.2, 10.5, 1.85, -31.0, 'cream', false);
    const roll = new THREE.CylinderGeometry(0.22, 0.22, 0.16, 24);
    roll.rotateZ(PI / 2); roll.translate(12, 1.37, -30.9); z.mesh(roll, 'red');
    z.cyl(11.4, -32.6, 0.35, F, 0.9, 'woodDark', { open: false, seg: 20 });
    // entradas sueltas por el suelo
    for (let i = 0; i < 26; i++) {
      const t = new THREE.BoxGeometry(0.28, 0.006, 0.13);
      t.rotateY(i * 2.4);
      t.translate(8 + (i * 1.71) % 7, F + 0.006 + i * 0.0002, -28.3 + (i * 0.93) % 3);
      z.mesh(t, i % 4 ? 'cream' : 'red');
    }
    // cola marcada con postes y cordón
    for (const x of [8.2, 13.8]) {
      const zs = [-27.6, -25.2, -22.8];
      for (const zz of zs) {
        z.cyl(x, zz, 0.07, F, 1.35, 'brass', { open: false, seg: 12 });
        z.cyl(x, zz, 0.24, F, F + 0.07, 'brass', { solid: false, open: false, seg: 20 });
        const knob = new THREE.SphereGeometry(0.11, 14, 10); knob.translate(x, 1.42, zz); z.mesh(knob, 'brass');
      }
      for (let i = 0; i < 2; i++) z.tube([[x, 1.3, zs[i]], [x, 1.02, (zs[i] + zs[i + 1]) / 2], [x, 1.3, zs[i + 1]]], 0.045, 'red', 20, 8);
    }

    // ---------- la recepción ----------
    z.box(33, F, -24, 34.1, 1.45, -12, 'wood');
    z.box(34.1, F, -24, 38.5, 1.45, -22.9, 'wood');
    z.box(32.8, 1.45, -24.2, 34.3, 1.58, -11.8, 'top');
    z.box(34.3, 1.45, -24.2, 38.7, 1.58, -22.7, 'top');
    for (let zz = -23.2; zz < -12.4; zz += 1.35) z.box(32.93, 0.6, zz, 33, 1.25, zz + 0.95, 'woodDark', false);
    label(z, 5.2, 0.9, 33.5, 4.2, -18, -PI / 2, board(['RECEPCIÓN']));
    for (const zz of [-20.4, -15.6]) z.tube([[33.5, 15, zz], [33.5, 4.65, zz]], 0.03, 'iron', 2, 6);
    // timbre, teléfono, libro de visitas y monitor
    const bell = new THREE.SphereGeometry(0.17, 20, 10, 0, PI * 2, 0, PI / 2); bell.translate(33.3, 1.58, -16); z.mesh(bell, 'chrome');
    z.box(33.25, 1.58, -19.2, 33.75, 1.72, -18.6, 'red', false);
    z.tube([[33.5, 1.72, -19.2], [33.5, 1.86, -18.9], [33.5, 1.72, -18.6]], 0.06, 'red', 14, 8);
    z.box(33.15, 1.58, -14.6, 33.9, 1.62, -13.6, 'cream', false);
    z.box(33.6, 1.58, -22, 34.2, 1.72, -21.3, 'iron', false);
    z.box(33.55, 1.72, -22.1, 34.25, 2.3, -21.2, 'cream', false);
    z.box(34.25, 1.82, -22, 34.28, 2.2, -21.3, 'black', false);
    // silla y casillero de llaves con sus chapas
    z.box(36.6, F, -18.4, 37.6, 0.95, -17.4, 'woodDark');
    z.box(37.45, 0.95, -18.4, 37.6, 2.0, -17.4, 'woodDark', false);
    z.box(43.15, 1.8, -22, 43.4, 4.2, -14, 'woodDark', false);
    for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) {
      const y = 2.1 + j * 0.55, zz = -21.6 + i * 0.9;
      z.box(43.08, y + 0.14, zz - 0.04, 43.15, y + 0.2, zz + 0.04, 'brass', false);
      if ((i * 7 + j * 3) % 5) z.box(43.09, y - 0.14, zz - 0.11, 43.13, y + 0.12, zz + 0.11, (i + j) % 3 ? 'cream' : 'red', false);
    }
    label(z, 2.6, 0.8, 43.38, 4.9, -18, -PI / 2, board(['TOALLAS Y LLAVES', 'PIDA AQUÍ']));
    // reloj parado a las tres y cuarto
    label(z, 1.4, 1.4, 43.44, 6.6, -18, -PI / 2, (g, w) => {
      const c = w / 2;
      g.fillStyle = '#e9e1c2'; g.beginPath(); g.arc(c, c, c - 4, 0, PI * 2); g.fill();
      g.strokeStyle = '#1c140c'; g.lineWidth = 8; g.stroke();
      for (let i = 0; i < 12; i++) {
        const a = i / 6 * PI;
        g.beginPath(); g.moveTo(c + Math.sin(a) * c * 0.75, c - Math.cos(a) * c * 0.75);
        g.lineTo(c + Math.sin(a) * c * 0.86, c - Math.cos(a) * c * 0.86); g.stroke();
      }
      g.lineWidth = 7; g.beginPath(); g.moveTo(c + c * 0.66, c); g.lineTo(c, c); g.lineTo(c + c * 0.45, c + c * 0.07); g.stroke();
    });

    // ---------- torniquetes entre el vestíbulo y las piscinas ----------
    for (const x of [18.4, 20.8, 23.2, 24.8, 27.2, 29.6]) {
      z.box(x - 0.22, F, -10.2, x + 0.22, 1.3, -8.8, 'chrome');
      z.box(x - 0.24, 1.3, -10.25, x + 0.24, 1.4, -8.75, 'iron', false);
    }
    for (const x of [18.4, 20.8, 24.8, 27.2]) for (const a of [0, 1, 2]) {
      const t = a * PI * 2 / 3;
      z.tube([[x + 0.22, 1.05, -9.5], [x + 1.0, 1.05 + Math.cos(t) * 0.45, -9.5 + Math.sin(t) * 0.45]], 0.035, 'chrome', 2, 8);
    }
    for (const [a, b] of [[4.6, 18.2], [29.8, 43.4]]) {
      for (const y of [0.85, 1.3]) z.tube([[a, y, -9.5], [b, y, -9.5]], 0.05, 'brass', 2, 8);
      for (let x = a + 0.2; x <= b; x += 2.2) z.cyl(x, -9.5, 0.06, F, 1.3, 'brass', { solid: false, seg: 10 });
      z.solidRect(a, F, -9.6, b, 1.35, -9.4);
    }
    label(z, 4.6, 0.7, 24, 4.9, -0.53, PI, board(['A LAS PISCINAS  ▲']));
    label(z, 3.6, 0.55, 33, 1.62, -9.4, 0, board(['PASE CON SU ENTRADA']));

    // ---------- sala de espera ----------
    for (const zz of [-20, -15]) {
      z.box(6, 0.75, zz, 7.2, 0.95, zz + 3.6, 'red', false);
      z.box(5.8, 0.95, zz, 6.0, 1.8, zz + 3.6, 'red', false);
      for (const dz of [0.2, 3.2]) z.box(6.1, F, zz + dz, 7.1, 0.75, zz + dz + 0.2, 'iron', false);
      z.solidRect(5.8, F, zz, 7.2, 1.0, zz + 3.6);
    }
    for (const [x, zz] of [[6, -23], [6, -10.8], [42, -26], [42, -11], [18.5, -34.2], [32, -34.2]]) {
      z.cyl(x, zz, 0.55, F, 1.15, 'woodDark', { open: false, seg: 20 });
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4, lean = 0.35 + (i % 4) * 0.2;
        z.tube([[x, 1.1, zz], [x + Math.cos(a) * lean * 0.5, 2.2 + (i % 3) * 0.3, zz + Math.sin(a) * lean * 0.5],
          [x + Math.cos(a) * lean * 1.5, 1.8 + (i % 5) * 0.2, zz + Math.sin(a) * lean * 1.5]], 0.05, 'leaf', 10, 5);
      }
    }
    label(z, 3.0, 2.0, 4.62, 3.4, -15, PI / 2, board(['NORMAS', 'DÚCHESE ANTES', 'NO CORRA', 'NO SE QUEDE', 'DESPUÉS DEL CIERRE'], '#e9e1c2', '#2a1a10'));
    // felpudo
    label(z, 4, 1.6, 24, F + 0.012, -33, 0, board(['BIENVENIDOS'], '#4a2a18', '#cdb98a')).rotation.x = -PI / 2;

    // ---------- luces ----------
    for (const x of [13, 35]) for (const zz of [-29, -18, -6]) z.panel(x, zz, 3.4, 1.1, 34);
    z.light(24, 11, -29, 60);
    z.light(11, 2.8, -31.5, 9);
    z.light(36, 3.4, -18, 14);
    z.key = { pos: [24, 14, -18], target: [24, 6, -35], intensity: 220, color: 0xffe2ac };
  });
};

// ============ ATRACCIONES ============
// Cada atracción nueva del complejo se apunta aquí: sale sola en el plano y en el panel de la recepción.
GAME.ATTRACTIONS = [
  { zone: 'taller', name: 'EL BAÑERO', text: 'El socorrista mecánico. Pulse el botón rojo.' },
  { zone: 'parkour', name: 'EL SALTO', text: 'Cruce la piscina sin caer. Se entra por La Galería Infinita.' }
];

// Panel con el plano del complejo y panel de atracciones. Se llama con todas las zonas ya creadas.
GAME.placeBoards = function (zones) {
  const home = zones.find(z => z.id === 'recepcion');
  const INK = '#2a1a10', PAPER = '#e9e1c2', RED = '#a3170d';

  function text(g, value, x, y, size, width, color = INK) {
    g.fillStyle = color;
    do { g.font = `bold ${size}px "Courier New", monospace`; size -= 1; } while (g.measureText(value).width > width && size > 7);
    g.fillText(value, x, y);
  }

  // texto partido en líneas que caben en `width`
  function wrap(g, value, width, size) {
    g.font = `bold ${size}px "Courier New", monospace`;
    const lines = [''];
    for (const word of value.split(' ')) {
      const last = lines[lines.length - 1], next = last ? last + ' ' + word : word;
      if (last && g.measureText(next).width > width) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    return lines;
  }

  function dot(g, x, y, r, n) {
    g.fillStyle = RED;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    text(g, String(n), x, y + 1, r * 1.3, r * 1.8, '#fff');
  }

  // panel de pie, sobre dos postes, mirando hacia (fx,fz)
  function stand(x, z, fx, fz, w, h, px, draw) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(w * px); cv.height = Math.round(h * px);
    const g = cv.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = PAPER; g.fillRect(0, 0, cv.width, cv.height);
    draw(g, cv.width, cv.height);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const root = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 0.5 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, h + 0.24, 0.12), wood);
    back.position.y = 1.0 + h / 2;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, color: 0xa8a8a8 }));
    face.position.set(0, back.position.y, 0.07);
    root.add(back, face);
    const yaw = Math.atan2(fx - x, fz - z);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.0, 12), wood);
      post.position.set(s * w * 0.38, 0.5, 0);
      root.add(post);
      home.solidCircle(x + Math.cos(yaw) * s * w * 0.38, z - Math.sin(yaw) * s * w * 0.38, 0.3, 0.35, 3);
    }
    home.solidCircle(x, z, 0.5, 0.35, 3);
    root.position.set(x, 0.35, z);
    root.rotation.y = yaw;
    home.group.add(root);
  }

  // ---------- plano (mirando al norte desde la recepción: el este queda a la izquierda) ----------
  const minX = Math.min(...zones.map(z => z.rect[0])), maxX = Math.max(...zones.map(z => z.rect[2]));
  const minZ = Math.min(...zones.map(z => z.rect[1])), maxZ = Math.max(...zones.map(z => z.rect[3]));
  stand(18.6, -23.5, 24, -31, 4.6, 4.8, 320, (g, W, H) => {
    g.fillStyle = '#123a30'; g.fillRect(0, 0, W, 96);
    text(g, 'PLANO DEL COMPLEJO', W / 2, 50, 66, W - 60, PAPER);
    const top = 120, k = Math.min((W - 40) / (maxX - minX), (H - top - 80) / (maxZ - minZ));
    const ox = (W - (maxX - minX) * k) / 2;
    const X = (x) => ox + (maxX - x) * k, Y = (z) => top + (maxZ - z) * k;
    for (const z of zones) {
      const [x0, z0, x1, z1] = z.rect, w = (x1 - x0) * k, h = (z1 - z0) * k;
      const n = GAME.ATTRACTIONS.findIndex(a => a.zone === z.id);
      g.fillStyle = n >= 0 ? '#e8b48c' : z === home ? '#e8c84a' : '#b7d6cc';
      g.fillRect(X(x1), Y(z1), w, h);
      g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(X(x1), Y(z1), w, h);
      const lines = wrap(g, z.name, w - 6, 19);
      lines.forEach((l, i) => text(g, l, X(x1) + w / 2, Y(z1) + h / 2 + (i - (lines.length - 1) / 2) * 20, 19, w - 6));
      if (n >= 0) dot(g, X(x1) + w / 2, Y(z1) + 24, 18, n + 1);
    }
    dot(g, 40, H - 40, 18, 1);
    g.textAlign = 'left';
    text(g, 'ATRACCIÓN', 68, H - 39, 26, 220);
    g.fillStyle = '#e8c84a'; g.fillRect(W - 360, H - 56, 34, 34);
    text(g, 'USTED ESTÁ AQUÍ', W - 314, H - 39, 26, 290, RED);
  });

  // ---------- atracciones ----------
  stand(29.4, -23.5, 24, -31, 3.4, 4.0, 256, (g, W, H) => {
    g.fillStyle = RED; g.fillRect(0, 0, W, 120);
    text(g, 'ATRACCIONES', W / 2, 62, 80, W - 60, PAPER);
    const row = Math.min(240, (H - 220) / GAME.ATTRACTIONS.length);
    GAME.ATTRACTIONS.forEach((a, i) => {
      const y = 140 + row * i, room = zones.find(z => z.id === a.zone);
      g.textAlign = 'center';
      dot(g, 76, y + 62, 36, i + 1);
      g.textAlign = 'left';
      text(g, a.name, 140, y + 42, 62, W - 170, RED);
      if (room) text(g, room.name, 140, y + 92, 34, W - 170);
      wrap(g, a.text, W - 80, 30).forEach((l, j) => text(g, l, 40, y + 142 + j * 34, 30, W - 80));
    });
    g.textAlign = 'center';
    text(g, 'Busque su número en el plano', W / 2, H - 50, 34, W - 60);
  });
};
