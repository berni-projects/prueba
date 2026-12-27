// Carteles con la imagen de Squashes.png: busca en cada zona un trozo de pared plana y libre.
window.GAME = window.GAME || {};

GAME.placeSigns = function (zones, doors) {
  const tex = new THREE.Texture(GAME.signImage);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xb4b4b4 });
  const size = 1.7;
  const geo = new THREE.PlaneGeometry(size, size);
  const ray = new THREE.Raycaster();
  const signs = [];
  const BACK = 3.6; // distancia desde el borde de la zona a la que sale el rayo

  for (const zone of zones) {
    zone.group.updateMatrixWorld(true);
    const [x0, z0, x1, z1] = zone.rect;
    const sides = [
      { axis: 'x', edge: x0, s: 1, from: z0, to: z1 }, { axis: 'x', edge: x1, s: -1, from: z0, to: z1 },
      { axis: 'z', edge: z1, s: -1, from: x0, to: x1 }, { axis: 'z', edge: z0, s: 1, from: x0, to: x1 }
    ];
    // la recepción ya tiene el suyo, el gigante
    if (zone.bigSign) { signs.push({ zone: zone.id, pos: zone.bigSign.pos, yaw: zone.bigSign.yaw, stand: false }); continue; }
    let count = 0;
    for (const side of sides) {
      if (count >= 2) break;
      const dir = side.axis === 'x' ? new THREE.Vector3(-side.s, 0, 0) : new THREE.Vector3(0, 0, -side.s);
      const holes = doors.filter(d => (d.a === zone.id || d.b === zone.id) && d.axis === side.axis && d.at === side.edge);
      let placed = false;
      for (const f of [0.34, 0.66, 0.22, 0.78, 0.5, 0.12, 0.88]) {
        const c = side.from + (side.to - side.from) * f;
        if (holes.some(d => Math.abs(d.c - c) < d.w / 2 + size)) continue;
        for (const y of [2.1, 2.7]) {
          // el centro y las cuatro esquinas deben tocar la misma superficie
          const hits = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([u, v]) => {
            const w = c + u * size * 0.56, a = side.edge + side.s * BACK;
            const o = side.axis === 'x' ? new THREE.Vector3(a, y + v * size * 0.56, w) : new THREE.Vector3(w, y + v * size * 0.56, a);
            ray.set(o, dir);
            ray.far = BACK + 0.2;
            const hit = ray.intersectObject(zone.group, true)[0];
            return hit ? hit.distance : -1;
          });
          const d = hits[0];
          if (d < BACK - 2 || hits.some(h => Math.abs(h - d) > 0.04)) continue;
          const at = side.edge + side.s * (BACK - d + 0.04);
          const mesh = new THREE.Mesh(geo, mat);
          if (side.axis === 'x') mesh.position.set(at, y, c);
          else mesh.position.set(c, y, at);
          mesh.rotation.y = Math.atan2(-dir.x, -dir.z);
          zone.group.add(mesh);
          signs.push({ zone: zone.id, pos: mesh.position, yaw: mesh.rotation.y, stand: false });
          placed = true;
          count++;
          break;
        }
        if (placed) break;
      }
    }
    if (count) continue;

    // sin pared libre: cartel sobre un poste
    for (const [fx, fz] of [[0.15, 0.12], [0.85, 0.12], [0.15, 0.88], [0.85, 0.88], [0.5, 0.06]]) {
      const x = x0 + (x1 - x0) * fx, z = z0 + (z1 - z0) * fz;
      ray.set(new THREE.Vector3(x, 1.2, z), new THREE.Vector3(0, -1, 0));
      ray.far = 1.2;
      const floor = ray.intersectObject(zone.group, true)[0];
      if (!floor || floor.point.y < 0.2) continue;
      const g = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 10), new THREE.MeshStandardMaterial({ color: 0x222222 }));
      post.position.y = 0.6;
      const front = new THREE.Mesh(geo, mat);
      front.position.y = 2;
      const back = front.clone();
      back.rotation.y = Math.PI;
      g.add(post, front, back);
      g.position.set(x, floor.point.y, z);
      g.rotation.y = Math.atan2((x0 + x1) / 2 - x, (z0 + z1) / 2 - z);
      zone.group.add(g);
      signs.push({ zone: zone.id, pos: new THREE.Vector3(x, floor.point.y + 2, z), yaw: g.rotation.y, stand: true });
      break;
    }
  }
  return signs;
};
