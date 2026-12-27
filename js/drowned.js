// Aspecto de ahogados: piel amoratada, ropa empapada, pelo suelto y algas.
window.GAME = window.GAME || {};

GAME.Drowned = (() => {
  const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y, z) => {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const s = (t) => t * t * (3 - 2 * t), fx = s(x - ix), fy = s(y - iy), fz = s(z - iz);
    const l = (a, b, t) => a + (b - a) * t;
    const at = (dx, dy, dz) => hash(ix + dx, iy + dy, iz + dz);
    return l(l(l(at(0, 0, 0), at(1, 0, 0), fx), l(at(0, 1, 0), at(1, 1, 0), fx), fy),
      l(l(at(0, 0, 1), at(1, 0, 1), fx), l(at(0, 1, 1), at(1, 1, 1), fx), fy), fz);
  };
  const ramp = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

  // pinta un color por vértice; los colores multiplican al del material
  const paint = (geo, shade) => {
    const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = [1, 1, 1];
    for (let i = 0; i < p.count; i++) {
      c[0] = c[1] = c[2] = 1;
      shade(c, p.getX(i), p.getY(i), p.getZ(i));
      col.set(c, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  };
  const tint = (c, rgb, k) => { for (let j = 0; j < 3; j++) c[j] += (c[j] * rgb[j] - c[j]) * k; };

  // manchas verdosas y moradas, y venas oscuras bajo la piel
  const skin = (c, x, y, z) => {
    tint(c, [0.62, 0.55, 0.78], ramp(0.52, 0.72, noise(x * 17, y * 17, z * 17)));
    tint(c, [0.78, 0.9, 0.62], ramp(0.55, 0.75, noise(x * 29 + 9, y * 29, z * 29)));
    const w = noise(x * 8, y * 8, z * 8) * 2.5;
    const vein = 1 - ramp(0.0, 0.075, Math.abs(noise(x * 34 + w, y * 25 + w, z * 34) - 0.5));
    tint(c, [0.4, 0.46, 0.66], vein * ramp(0.35, 0.65, noise(x * 11 + 4, y * 11, z * 11)) * 0.85);
  };

  function soak(parts) {
    if (parts.soaked) return;
    parts.soaked = true;
    const R = 0.135, eyes = parts.head.eyes;

    paint(parts.head.skin, (c, x, y, z) => {
      skin(c, x, y, z);
      // cuencas hundidas y amoratadas
      for (const e of eyes) {
        const d = Math.hypot(x - e.pos.x, (y - e.pos.y + R * 0.05) * 1.15, (z - e.pos.z) * 0.6);
        tint(c, [0.3, 0.2, 0.34], 1 - ramp(R * 0.17, R * 0.42, d));
      }
      // boca y punta de la nariz azuladas
      if (z > 0) {
        tint(c, [0.26, 0.22, 0.42], 1 - ramp(R * 0.24, R * 0.5, Math.hypot(x * 0.8, y + R * 0.58)));
        tint(c, [0.68, 0.6, 0.78], 1 - ramp(R * 0.08, R * 0.24, Math.hypot(x, y + R * 0.24)));
      }
    });
    paint(parts.skin, (c, x, y, z) => {
      skin(c, x, y, z);
      // la sangre se queda en manos y pies
      const ends = Math.max(1 - ramp(0.04, 0.2, y), ramp(0.17, 0.24, Math.abs(x)) * (y < 0.66 ? 1 : 0));
      tint(c, [0.5, 0.38, 0.62], ends * 0.85);
    });

    // ropa empapada: cieno abajo, cercos de agua sucia y bajo roto
    const cloth = (c, x, y, z) => {
      const n = noise(x * 14, y * 9, z * 14);
      tint(c, [0.5, 0.56, 0.38], ramp(0.46, 0.7, n) * (1 - ramp(0.45, 0.85, y) * 0.6));
      tint(c, [0.45, 0.45, 0.45], (1 - ramp(0.34, 0.62, y)) * 0.6);
      tint(c, [0.6, 0.62, 0.6], ramp(0.5, 0.8, noise(x * 55, y * 7, z * 55)) * 0.7);
    };
    paint(parts.top, cloth);
    if (parts.bottom) paint(parts.bottom, cloth);
    const p = parts.top.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (y < 0.4) p.setY(i, y + (noise(x * 40, 0, z * 40) - 0.45) * 0.11 * (1 - ramp(0.33, 0.4, y)));
    }
    parts.top.computeVertexNormals();
  }

  const cache = {};
  const { sin, cos } = Math;

  // pelo que se abre en el agua alrededor de la cabeza
  function floatingHair(variant) {
    const key = 'hair' + variant;
    if (cache[key]) return cache[key];
    const { limb, merge } = GAME.Human.kit;
    const long = variant === 0, n = long ? 110 : 50, list = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash(i, 1, variant) * 0.3;
      // hacia los pies (abajo en la figura) hay menos, para no tapar el cuerpo
      const reach = (long ? 0.2 + hash(i, 2, 0) * 0.24 : 0.16 + hash(i, 2, 1) * 0.07) * (sin(a) < -0.6 ? 0.6 : 1);
      const z = -0.05 + hash(i, 3, variant) * 0.09, bend = (hash(i, 4, 0) - 0.5) * 1.1;
      const at = (r, turn, dz) => [cos(a + turn) * r, sin(a + turn) * r + 0.02, z + dz];
      const pts = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t, j) => at(0.09 + reach * t, bend * t * t + sin(t * 9 + i) * 0.11 * t, -0.03 + 0.05 * t + (j % 2) * 0.004));
      list.push(limb(pts, [0.0035, 0.0042, 0.003, 0.0006], 4, 20, false));
    }
    return (cache[key] = merge(list));
  }

  // algas enganchadas en los hombros y el pelo
  function weeds(variant) {
    const key = 'weed' + variant;
    if (cache[key]) return cache[key];
    const { limb, merge } = GAME.Human.kit;
    const s = variant ? -1 : 1;
    const strip = (pts, r) => limb(pts, pts.map((_, i) => (i === pts.length - 1 ? 0.001 : r * (1 - i * 0.12))), 5, 18, false);
    return (cache[key] = merge([
      strip([[s * 0.02, 0.86, -0.07], [s * 0.1, 0.82, 0.05], [s * 0.085, 0.7, 0.115], [s * 0.12, 0.56, 0.14], [s * 0.1, 0.44, 0.19]], 0.011),
      strip([[s * 0.13, 0.81, 0], [s * 0.16, 0.73, 0.06], [s * 0.21, 0.64, 0.05], [s * 0.2, 0.52, 0.09]], 0.008),
      strip([[-s * 0.09, 0.62, 0.09], [-s * 0.04, 0.53, 0.15], [-s * 0.09, 0.42, 0.17], [-s * 0.07, 0.3, 0.16]], 0.009),
      strip([[-s * 0.08, 1.12, 0.09], [-s * 0.13, 1.04, 0.09], [-s * 0.13, 0.94, 0.11], [-s * 0.16, 0.86, 0.09]], 0.007)
    ]));
  }

  return { soak, floatingHair, weeds };
})();
