// Texturas PBR generadas por código: no hay archivos de imagen externos.
window.GAME = window.GAME || {};

GAME.Textures = (() => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  function canvas(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  }

  function tex(c, srgb) {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // Ruido de valor repetible (tileable)
  function noise(size, cells) {
    const g = [];
    for (let i = 0; i < cells * cells; i++) g.push(rnd());
    const out = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells, fy = (y / size) * cells;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const v = (a, b) => g[((b % cells) * cells) + (a % cells)];
        const top = v(ix, iy) + (v(ix + 1, iy) - v(ix, iy)) * sx;
        const bot = v(ix, iy + 1) + (v(ix + 1, iy + 1) - v(ix, iy + 1)) * sx;
        out[y * size + x] = top + (bot - top) * sy;
      }
    }
    return out;
  }

  function normalFromHeight(h, size, strength) {
    const c = canvas(size), ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
        // El canvas crece hacia abajo y la textura se voltea al subirla
        const dy = (at(x, y - 1) - at(x, y + 1)) * strength;
        const l = Math.hypot(dx, dy, 1);
        const i = (y * size + x) * 4;
        img.data[i] = (-dx / l * 0.5 + 0.5) * 255;
        img.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255;
        img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  // 8x8 azulejos: la textura cubre 1,6 m
  function tiles() {
    const S = 1024, N = 8, T = S / N, G = 3.2;
    const color = canvas(S), rough = canvas(S);
    const cc = color.getContext('2d'), rc = rough.getContext('2d');
    const ci = cc.createImageData(S, S), ri = rc.createImageData(S, S);
    const h = new Float32Array(S * S);
    const shade = [];
    for (let i = 0; i < N * N; i++) shade.push({ l: 232 + rnd() * 20, tx: rnd() - 0.5, ty: rnd() - 0.5 });
    const dirt = noise(S, 6), fine = noise(S, 96);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        const u = x % T, v = y % T;
        const s = shade[Math.floor(y / T) * N + Math.floor(x / T)];
        const edge = Math.min(u, T - u, v, T - v);
        const grout = edge < G;
        const bevel = Math.min(1, Math.max(0, (edge - G * 0.5) / 7));
        h[i] = bevel + (u / T - 0.5) * s.tx * 0.5 + (v / T - 0.5) * s.ty * 0.5;
        const d = Math.max(0, dirt[i] - 0.55) * 60 + (fine[i] - 0.5) * 7;
        const l = grout ? 128 + fine[i] * 30 : s.l - d - (1 - bevel) * 18;
        const p = i * 4;
        ci.data[p] = l; ci.data[p + 1] = l; ci.data[p + 2] = l - (grout ? 4 : d * 0.25); ci.data[p + 3] = 255;
        const r = grout ? 235 : 30 + d * 2.2 + fine[i] * 14;
        ri.data[p] = ri.data[p + 1] = ri.data[p + 2] = r; ri.data[p + 3] = 255;
      }
    }
    cc.putImageData(ci, 0, 0);
    rc.putImageData(ri, 0, 0);
    return { map: tex(color, true), roughnessMap: tex(rough), normalMap: tex(normalFromHeight(h, S, 2.4)) };
  }

  function plaster() {
    const S = 512;
    const a = noise(S, 128), b = noise(S, 24), h = new Float32Array(S * S);
    const c = canvas(S), ctx = c.getContext('2d'), img = ctx.createImageData(S, S);
    for (let i = 0; i < S * S; i++) {
      h[i] = a[i] * 0.7 + b[i] * 0.6;
      const l = 226 + a[i] * 14 + b[i] * 14;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = l;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return { map: tex(c, true), normalMap: tex(normalFromHeight(h, S, 1.6)) };
  }

  function waterNormal() {
    const S = 512, h = new Float32Array(S * S);
    const waves = [];
    for (let i = 0; i < 28; i++) {
      const kx = Math.round((rnd() - 0.5) * 16), ky = Math.round((rnd() - 0.5) * 16);
      if (!kx && !ky) continue;
      waves.push({ kx, ky, ph: rnd() * 6.283, a: 1 / Math.pow(Math.hypot(kx, ky), 1.3) });
    }
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        let v = 0;
        for (const w of waves) v += w.a * Math.sin(6.283185 * (w.kx * x + w.ky * y) / S + w.ph);
        h[y * S + x] = v;
      }
    return tex(normalFromHeight(h, S, 9));
  }

  function leaf() {
    const c = canvas(256), g = c.getContext('2d');
    g.strokeStyle = '#1d3318'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(128, 256); g.quadraticCurveTo(120, 130, 128, 20); g.stroke();
    for (let i = 0; i < 7; i++) {
      for (const side of [-1, 1]) {
        const y = 220 - i * 28;
        g.save(); g.translate(126, y); g.rotate(side * (1.0 - i * 0.06));
        g.fillStyle = `rgb(${28 + rnd() * 25},${70 + rnd() * 45},${30 + rnd() * 20})`;
        g.beginPath(); g.ellipse(0, -34, 13, 36, 0, 0, 7); g.fill();
        g.restore();
      }
    }
    return tex(c, true);
  }

  // teselas pequeñas de tonos distintos
  function mosaic() {
    const c = canvas(512), g = c.getContext('2d'), n = 16, s = 512 / n;
    g.fillStyle = '#6a6e70';
    g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const l = 110 + rnd() * 145;
      g.fillStyle = `rgb(${l * (0.8 + rnd() * 0.2)},${l},${l})`;
      g.fillRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3);
    }
    return tex(c, true);
  }

  // cielo pintado en el techo
  function clouds() {
    const c = canvas(512), g = c.getContext('2d');
    g.fillStyle = '#12309a';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 26; i++) {
      const cx = rnd() * 512, cy = rnd() * 512;
      for (let j = 0; j < 14; j++) {
        const x = cx + (rnd() - 0.5) * 90, y = cy + (rnd() - 0.5) * 34, r = 10 + rnd() * 26;
        for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) {
          const grad = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
          grad.addColorStop(0, 'rgba(150,170,220,0.3)');
          grad.addColorStop(1, 'rgba(150,170,220,0)');
          g.fillStyle = grad;
          g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
        }
      }
    }
    const t = tex(c, true);
    t.repeat.set(0.13, 0.13);
    return t;
  }

  return { tiles, plaster, waterNormal, leaf, mosaic, clouds };
})();
