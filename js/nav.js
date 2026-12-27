// Caminos a pie por el complejo (sin meterse en las piscinas).
window.GAME = window.GAME || {};

GAME.Nav = class {
  constructor(physics) {
    this.phys = physics;
    this.cache = new Map();
    this.S = 0.5;            // tamaño de casilla
    this.R = 0.27;           // radio del cuerpo
    this.WATER = -0.6;       // más hondo que esto ya es piscina
  }

  // altura del suelo en la casilla viniendo de la altura `from`, o null si no se puede pisar
  floor(i, j, from) {
    const key = i + ',' + j + ',' + Math.round(from * 4);
    let y = this.cache.get(key);
    if (y !== undefined) return y;
    const x = i * this.S, z = j * this.S;
    y = this.phys.ground(x, z, this.R, from + 0.5);
    if (y < this.WATER || y < from - 1.3 || this.phys.blocked(x, z, this.R, y + 0.06, y + 1.7)) y = null;
    this.cache.set(key, y);
    return y;
  }

  node(i, j, y) { return { i, j, x: i * this.S, z: j * this.S, y, g: 0, prev: null }; }

  // casilla seca más cercana a un punto
  nearest(x, z, y = 0) {
    const ci = Math.round(x / this.S), cj = Math.round(z / this.S);
    for (let r = 0; r <= 30; r++) {
      for (let a = -r; a <= r; a++) {
        for (let b = -r; b <= r; b++) {
          if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
          const h = this.floor(ci + a, cj + b, Math.max(y, 0));
          if (h !== null) return this.node(ci + a, cj + b, h);
        }
      }
    }
    return null;
  }

  // A* (o Dijkstra si no hay meta). Sin camino completo devuelve el que más se acerca.
  search(start, goal, limit = 60000, maxDist = Infinity) {
    const heap = [], seen = new Map(), all = [];
    const h = (n) => (goal ? Math.hypot(n.x - goal.x, n.z - goal.z) + Math.abs(n.y - goal.y) : 0);
    const push = (n, f) => {
      let i = heap.push({ n, f }) - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p].f <= f) break;
        [heap[i], heap[p]] = [heap[p], heap[i]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let m = i;
          for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c].f < heap[m].f) m = c;
          if (m === i) break;
          [heap[i], heap[m]] = [heap[m], heap[i]];
          i = m;
        }
      }
      return top.n;
    };
    const key = (i, j, y) => i + ',' + j + ',' + Math.round(y * 2);
    seen.set(key(start.i, start.j, start.y), 0);
    push(start, h(start));
    let best = start, bestH = h(start), found = false;
    while (heap.length && all.length < limit) {
      const n = pop();
      if (n.done) continue;
      n.done = true;
      all.push(n);
      const d = h(n);
      if (d < bestH) { best = n; bestH = d; }
      if (goal && Math.hypot(n.x - goal.x, n.z - goal.z) < 0.6 && Math.abs(n.y - goal.y) < 1.2) { best = n; found = true; break; }
      if (n.g > maxDist) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const y = this.floor(n.i + di, n.j + dj, n.y);
        if (y === null) continue;
        // en diagonal no se cortan esquinas
        if (di && dj && (this.floor(n.i + di, n.j, n.y) === null || this.floor(n.i, n.j + dj, n.y) === null)) continue;
        const g = n.g + (di && dj ? 1.414 : 1) * this.S;
        const k = key(n.i + di, n.j + dj, y);
        if (seen.has(k) && seen.get(k) <= g) continue;
        seen.set(k, g);
        const m = this.node(n.i + di, n.j + dj, y);
        m.g = g; m.prev = n;
        push(m, g + h(m) * 1.1);
      }
    }
    const path = [];
    for (let n = best; n; n = n.prev) path.push(n);
    path.reverse();
    return { path, found, all };
  }
};
