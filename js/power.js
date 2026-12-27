// La corriente del complejo: cuadro de luz en la recepción y persiana en la puerta de las piscinas.
// Sin corriente todo está a oscuras y la persiana bajada.
window.GAME = window.GAME || {};

GAME.Power = class {
  // se crea cuando la recepción ya tiene todos sus carteles y paneles
  constructor(scene, zones, physics) {
    this.scene = scene;
    this.zones = zones;
    this.physics = physics;
    this.on = true;
    this.level = 1;          // cuánta luz hay: de OFF a 1
    this.t = 99;
    this.open = 1;           // persiana: 0 bajada, 1 subida
    this.shown = -1;
    this.home = zones.find(z => z.id === 'recepcion');
    this.pos = new THREE.Vector3(37, 1.9, -35.3);
    this.amb = zones.map(z => z.uniforms.amb.value.clone());
    this.buildSwitch();
    this.buildShutter();
    // lo que brilla por sí mismo (carteles, rótulos) también tiene que apagarse
    this.unlit = [];
    this.home.group.traverse(o => {
      const m = o.material;
      if (o.isMesh && m && m.isMeshBasicMaterial && m !== this.home.lampMat && !o.userData.always && !this.unlit.some(u => u.m === m)) {
        this.unlit.push({ m, color: m.color.clone() });
      }
    });
  }

  buildSwitch() {
    const g = new THREE.Group();
    const std = (color, rough = 0.5) => new THREE.MeshStandardMaterial({ color, roughness: rough });
    const box = (w, h, d, mat, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };
    box(1.5, 1.9, 0.22, std(0x56605c, 0.4), 0, 0, 0);
    box(1.3, 1.7, 0.02, std(0x2c2e2e), 0, 0, 0.12);
    for (const x of [-0.42, 0.42]) for (let i = 0; i < 4; i++) box(0.22, 0.14, 0.08, std(0x111111), x, 0.45 - i * 0.28, 0.16);
    // la palanca: abajo apagado, arriba encendido
    this.lever = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.6, 12), std(0xdfe6e6, 0.2));
    arm.position.y = 0.3;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 16), std(0xc01408, 0.25));
    grip.rotation.z = Math.PI / 2;
    grip.position.y = 0.62;
    this.lever.add(arm, grip);
    this.lever.position.set(0, -0.1, 0.2);
    g.add(this.lever);
    // piloto y rótulo: se ven a oscuras
    this.pilot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.3, 0.2), fog: false }));
    this.pilot.position.set(0, 0.68, 0.18);
    this.pilot.userData.always = true;
    g.add(this.pilot);
    const cv = document.createElement('canvas');
    cv.width = 384; cv.height = 80;
    const c = cv.getContext('2d');
    c.fillStyle = '#c8a018'; c.fillRect(0, 0, 384, 80);
    c.fillStyle = '#140c04'; c.font = 'bold 44px "Courier New", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('⚡ LUZ GENERAL', 192, 42);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.32), new THREE.MeshBasicMaterial({ map: tex, color: 0x8a8a8a }));
    sign.position.set(0, 1.18, 0.12);
    sign.userData.always = true;
    g.add(sign);
    g.position.set(this.pos.x, this.pos.y, this.pos.z - 0.06);
    this.home.group.add(g);
    // tubo que sube hasta el techo y luz de emergencia sobre el cuadro
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 11.7, 10), std(0x56605c, 0.4));
    pipe.position.set(this.pos.x, 8.7, -35.38);
    this.home.group.add(pipe);
    this.home.light(this.pos.x, 3.2, -34.2, 4, 0xff3020, 12);
    this.home.emitters[this.home.emitters.length - 1].always = true;
  }

  // la persiana de la puerta de las piscinas
  buildShutter() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x6d7674, roughness: 0.45, metalness: 0.5 });
    this.shutters = [[24, 0, false, 5.1]].map(([x, z, turned, w]) => {
      const g = new THREE.Group();
      for (let y = 0.35; y < 4.3; y += 0.2) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(turned ? 0.14 : w, 0.19, turned ? w : 0.14), mat);
        slat.position.set(x, y + 0.1, z);
        g.add(slat);
      }
      this.home.group.add(g);
      const hx = turned ? 0.15 : w / 2 + 0.05, hz = turned ? w / 2 + 0.05 : 0.15;
      return { x, z, group: g, solid: { t: 'r', x0: x - hx, x1: x + hx, y0: 0.3, y1: 4.4, z0: z - hz, z1: z + hz } };
    });
  }

  // ¿hay una persiana bajada a mano?
  shutAt(p) { return !this.on && this.shutters.some(s => Math.hypot(p.x - s.x, p.z - s.z) < 2.6); }
  // instant: sin parpadeos ni ruido de persiana (al cargar o empezar)
  set(on, instant = false) {
    this.on = on;
    this.t = instant ? 99 : 0;
    if (instant) this.open = on ? 1 : 0;
    for (const s of this.shutters) {
      const at = this.home.solids.indexOf(s.solid);
      if (on && at >= 0) this.home.solids.splice(at, 1);
      else if (!on && at < 0) this.home.solids.push(s.solid);
    }
    this.physics.key = '';
    this.update(0);
  }

  update(dt) {
    this.t += dt;
    const off = GAME.Power.OFF;
    // al dar la corriente los tubos parpadean antes de quedarse fijos
    if (!this.on) this.level = off;
    else if (this.t < 2) this.level = Math.sin(this.t * 31) + Math.sin(this.t * 13) > 1.4 - this.t ? 0.35 + this.t * 0.3 : off;
    else this.level = 1;
    if (this.on) this.open = Math.min(1, this.open + (this.t > 1.6 ? dt / 3 : 0));
    for (const s of this.shutters) {
      s.group.position.y = this.open * 4.1;
      s.group.visible = this.open < 1;
    }
    this.lever.rotation.x = this.on ? 0.55 : 2.6;
    this.pilot.material.color.setRGB(this.on ? 0.3 : 5, this.on ? 4 : 0.3, 0.2);
  }

  // aplica la luz ambiente, los reflejos y los rótulos a un nivel dado
  apply(level) {
    if (level === this.shown) return;
    this.shown = level;
    this.zones.forEach((z, i) => z.uniforms.amb.value.copy(this.amb[i]).multiplyScalar(level));
    this.scene.environmentIntensity = level;
    for (const u of this.unlit) u.m.color.copy(u.color).multiplyScalar(level);
  }
};

GAME.Power.OFF = 0.05;
