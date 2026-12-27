// Arranque, bucle principal e interfaz.
window.GAME = window.GAME || {};

GAME.start = function () {
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const canvas = $('view');

  // modos de revisión: no autoguardan ni muestran la portada animada
  const review = ['test', 'shot', 'cam', 'sim', 'bot', 'ahoga', 'come', 'panel'].some(k => params.has(k));
  const saves = new GAME.Saves(params.has('test') || params.has('panel') ? 'aguasquietas.test.' : 'aguasquietas.');
  if (params.has('test')) saves.clear();
  const cfg = saves.get('settings') || {};
  for (const id of ['opt-quality', 'opt-vol', 'opt-sens']) if (cfg[id] !== undefined) $(id).value = cfg[id];

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.FogExp2(0x0a1412, 0.012);

  const pipe = new GAME.Renderer.Pipeline(canvas, scene);
  pipe.setQuality($('opt-quality').value);
  if (params.get('q')) { pipe.setQuality(params.get('q')); $('opt-quality').value = params.get('q'); }
  GAME.World.initMaps();

  // entorno tenue para los reflejos del azulejo y el cromo
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.BoxGeometry(20, 10, 20), new THREE.MeshBasicMaterial({ color: 0x3a4442, side: THREE.BackSide })));
  for (const [x, z] of [[-5, -5], [5, 4], [-4, 6], [6, -6]]) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(3, 0.1, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 4.6) }));
    lamp.position.set(x, 4.9, z);
    envScene.add(lamp);
  }
  scene.environment = new THREE.PMREMGenerator(pipe.gl).fromScene(envScene, 0.04).texture;

  const world = GAME.buildLevel();
  const zones = world.zones;
  const physics = new GAME.World.Physics(zones);
  const kids = new GAME.Children(zones, physics);
  const figureFactory = new GAME.Horror(new THREE.Scene(), physics, null);
  const entities = new GAME.Entities(zones, figureFactory);
  for (const z of zones) {
    scene.add(z.build());
    pipe.addWater(z);
  }
  const byId = Object.fromEntries(zones.map(z => [z.id, z]));
  const zoneAt = (x, z) => zones.find(q => x >= q.rect[0] && x <= q.rect[2] && z >= q.rect[1] && z <= q.rect[3]);
  const player = new GAME.Player(physics, pipe.camera);
  const signs = GAME.placeSigns(zones, world.doors);
  GAME.placeBoards(zones);
  const power = new GAME.Power(scene, zones, physics);
  const parkour = new GAME.Parkour(zones, physics, player, pipe);
  const arms = new GAME.Arms(scene, pipe.camera);
  const bot = new GAME.Bot(scene, physics, zones, world.doors, byId.taller, [229.5, 0.55, 230]);
  bot.particles = pipe.particles;
  // mientras duerme no se le puede atravesar
  const botBody = { t: 'r', x0: 221.5, x1: 232, y0: 0.3, y1: 5, z0: 227.5, z1: 232.5 };
  byId.taller.solids.push(botBody);
  // el botón rojo
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc01408, roughness: 0.2, emissive: 0x5a0802 }));
  button.position.set(212, 1.42, 230);
  scene.add(button);
  let nearButton = false;
  function pressButton() {
    if (!bot.wake()) return;
    button.position.y = 1.32;
    button.material.emissive.set(0x150200);
    byId.taller.solids.splice(byId.taller.solids.indexOf(botBody), 1);
    physics.key = '';
    say('Algo muy grande acaba de abrir el ojo.', 7);
    autosave();
  }

  // ---------- luces (cantidad fija para no recompilar shaders) ----------
  const emitters = zones.flatMap(z => z.emitters);
  let pool = [];
  function makeLights() {
    pool.forEach(l => scene.remove(l));
    pool = [];
    for (let i = 0; i < pipe.q.lights; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 30, 1.6);
      scene.add(l);
      pool.push(l);
    }
  }
  makeLights();
  const key = new THREE.SpotLight(0xffffff, 0, 70, 0.95, 0.7, 1.2);
  key.castShadow = true;
  const torch = new THREE.SpotLight(0xfff1d6, 0, 34, 0.46, 0.55, 1.4);
  torch.castShadow = true;
  for (const l of [key, torch]) {
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.035;
    l.shadow.camera.near = 0.3;
    scene.add(l, l.target);
  }
  function setShadowSize() {
    for (const l of [key, torch]) {
      l.shadow.mapSize.set(pipe.q.shadow, pipe.q.shadow);
      if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; }
    }
  }
  setShadowSize();

  // ---------- cintas ----------
  const tapes = world.tapes.map((t, i) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.25, 0.06), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.35 }));
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.6, 1.1) }));
    label.position.set(0, 0.03, 0.032);
    const back = label.clone(); back.position.z = -0.032; back.rotation.y = Math.PI;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.006, 8, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 1.4) }));
    g.add(body, label, back, halo);
    g.position.set(...t.pos);
    scene.add(g);
    return { ...t, id: i, mesh: g, taken: false };
  });

  // salida al final de los anillos
  const exitDisc = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
  exitDisc.position.set(world.exit.x, 1.1, 129.4);
  exitDisc.rotation.y = Math.PI;
  scene.add(exitDisc);

  const state = {
    hunt: null, wet: 0, under: false, glitch: 0, air: 1, presence: 0, zone: byId.atrio,
    running: false, started: false, over: false, time: 0, elapsed: 0, found: 0, subTime: 0, extraGlitch: 0
  };
  const visited = new Set();
  let audio = null, horror = null;
  let flashlight = false;
  // sitios secos junto a una puerta, sin niños encima (los usan las pruebas)
  function spawnSpots() {
    const spots = [];
    for (const d of world.doors) {
      for (const dir of [1, -1]) {
        for (const depth of [2, 3, 4]) {
          const at = d.at + dir * depth;
          const [x, z] = d.axis === 'x' ? [at, d.c] : [d.c, at];
          const zone = zoneAt(x, z);
          if (!zone || zone.id === 'anillos' || zone.id === 'criatura' || zone.id === 'taller') continue; // ni en la salida ni con la criatura
          physics.key = '';
          const y = physics.ground(x, z, 0.34, 1.0);
          if (y < 0 || y > 0.8 || physics.blocked(x, z, 0.34, y + 0.02, y + 1.75)) continue;
          if (kids.list.some(k => Math.hypot(k.x - x, k.z - z) < 8)) continue;
          // de espaldas a la puerta, mirando hacia la sala
          const yaw = d.axis === 'x' ? (dir > 0 ? -Math.PI / 2 : Math.PI / 2) : (dir > 0 ? Math.PI : 0);
          spots.push({ x, y, z, yaw, zone });
        }
      }
    }
    physics.key = '';
    return spots;
  }
  const spots = spawnSpots();
  // cada partida empieza en la recepción, recién entrado por la puerta de la calle
  const spawn = { x: 24, y: 0.35, z: -31, yaw: Math.PI, zone: byId.recepcion };
  let checkpoint = { x: spawn.x, y: spawn.y, z: spawn.z, yaw: spawn.yaw };

  function say(text, sec = 6) {
    $('sub').textContent = text;
    $('sub').style.opacity = 1;
    state.subTime = sec;
  }

  function hud() {
    $('osd-tapes').textContent = `CINTAS ${state.found}/${tapes.length}`;
  }

  function fadeIn(sec) {
    $('fade').style.transition = 'none';
    $('fade').style.background = '#000';
    $('fade').style.opacity = 1;
    requestAnimationFrame(() => {
      $('fade').style.transition = `opacity ${sec}s`;
      $('fade').style.opacity = 0;
    });
  }

  function respawn(msg) {
    player.teleport(checkpoint.x, checkpoint.y, checkpoint.z, checkpoint.yaw);
    state.hunt = null;
    horror.reset();
    entities.reset();
    state.extraGlitch = 1;
    fadeIn(2.5);
    say(msg, 4);
  }

  function setupAudio() {
    audio = new GAME.Audio();
    audio.master.gain.value = +$('opt-vol').value;
    for (const z of zones) if (z.source) audio.addSource(z.source);
    horror = new GAME.Horror(scene, physics, audio);
    kids.audio = audio;
    bot.audio = audio;
    kids.onMeet = () => say('...no están nadando.', 5);
    kids.onPull = () => say('ALGO TE AGARRA DEL TOBILLO — pulsa ESPACIO varias veces', 3);
    entities.audio = audio;
    player.events = {
      step: (k) => audio.step(k),
      stroke: (kind) => {
        audio.stroke(kind, player.under);
        const c = pipe.camera.position;
        if (player.under) pipe.particles.burst(c.x - Math.sin(player.yaw) * 0.7, c.y - 0.35, c.z - Math.cos(player.yaw) * 0.7, 10, 0.5, 0.012);
      },
      splash: (p) => {
        const { x, z } = player.pos;
        audio.splash(p);
        pipe.sim.drop(x, z, 0.65, Math.min(0.055, 0.015 + p * 0.008), 0.45);
        pipe.particles.splash(x, z, Math.min(3.2, 0.8 + p * 0.4), 130, 0.5);
        pipe.particles.burst(x, -0.6, z, 90, 0.8, 0.03);
      },
      ripple: (s) => { if (!player.swimming) pipe.addRipple(player.pos.x, player.pos.z, s); },
      dive: () => {
        audio.splash(0.5);
        pipe.sim.drop(player.pos.x, player.pos.z, 0.5, 0.045, 0.3);
        pipe.particles.burst(pipe.camera.position.x, pipe.camera.position.y - 0.35, pipe.camera.position.z, 45, 0.8);
      },
      surface: (air) => {
        audio.splash(0.3);
        if (air < player.maxAir * 0.6) audio.gasp();
        state.wet = 1;
        pipe.sim.drop(player.pos.x, player.pos.z, 0.5, -0.04, 0.25);
        pipe.particles.splash(player.pos.x, player.pos.z, 1.1, 35, 0.35);
      },
      exit: () => { audio.drips(); state.wet = Math.max(state.wet, 0.55); },
      bubble: () => {
        audio.bubble();
        const c = pipe.camera.position;
        pipe.particles.burst(c.x - Math.sin(player.yaw) * 0.3, c.y - 0.18, c.z - Math.cos(player.yaw) * 0.3, 3 + Math.floor(Math.random() * 7), 0.08, 0.016);
      },
      drown: () => respawn('...el agua te devuelve.')
    };
  }

  // ---------- el último lugar ----------
  function startHunt() {
    state.hunt = new GAME.Hunt(horror, physics, pipe.camera, audio, player);
    say('Te ha visto. ¡CORRE! (Shift)', 5);
  }

  // si te ha cogido, ya no mandas tú
  function updateEating(dt) {
    const h = state.hunt.update(dt);
    player.keys = {};
    flashlight = false;
    state.glitch = h.glitch;
    state.presence = 1;
    state.under = false;
    state.air = 1;
    $('prompt').textContent = '';
    $('fade').style.transition = 'none';
    $('fade').style.background = h.black > 0 ? `rgb(${Math.round(40 * (1 - h.black))},0,0)` : '#3a0002';
    $('fade').style.opacity = Math.max(h.red, h.black);
    audio.update(dt, pipe.camera, state);
    if (!h.done) return;
    state.over = true;
    state.running = false;
    document.exitPointerLock();
    menu.show('end', `TE COMIÓ VIVO — la cinta termina en ${clock(state.elapsed)}.`);
  }
  // ---------- el Bañero te ha cogido: te lleva al agua y te hunde ----------
  // el agua honda más cercana, sin salir de la sala si la hay allí
  function nearestWater(px, pz) {
    const own = zoneAt(px, pz);
    let other = null;
    for (let r = 0; r <= 70; r++) {
      const n = r ? Math.min(64, 8 + r * 3) : 1;
      for (let i = 0; i < n; i++) {
        const x = px + Math.sin(i / n * Math.PI * 2) * r, z = pz + Math.cos(i / n * Math.PI * 2) * r;
        const zone = zoneAt(x, z);
        if (!zone) continue;
        physics.key = '';
        const floor = physics.ground(x, z, 0.6, 0.2);
        if (floor > -1.1 || floor < -50) continue;
        if (zone === own) return { x, z, zone };
        other = other || { x, z, zone };
      }
      if (other && r > 30) break;
    }
    return other || { x: px, z: pz, zone: own };
  }

  function startDrown() {
    const water = nearestWater(player.pos.x, player.pos.z);
    const dx = player.pos.x - bot.pos.x, dz = player.pos.z - bot.pos.z, d = Math.hypot(dx, dz) || 1;
    physics.key = '';
    state.drown = {
      t: 0, water, dir: { x: dx / d, z: dz / d },
      from: pipe.camera.position.clone(), botFrom: bot.pos.clone(),
      botY: Math.max(-2.2, physics.ground(water.x - dx / d * 2.5, water.z - dz / d * 2.5, 0.4, 0.6)),
      sunk: false, bubble: 0
    };
    player.keys = {};
    flashlight = false;
    $('prompt').textContent = '';
    say('TE TIENE.', 3);
    if (audio) { audio.botGroan(bot.pos); audio.grab(); }
  }

  function updateDrown(dt) {
    const g = state.drown, cam = pipe.camera.position;
    const ease = (a, b) => { const k = Math.max(0, Math.min(1, (g.t - a) / (b - a))); return k * k * (3 - 2 * k); };
    g.t += dt;
    player.keys = {};
    const lift = ease(0, 1.3), walk = ease(1.3, 3.8), plunge = ease(3.9, 4.6);
    const size = bot.scale, reach = 1.8 + 3.6 * size;
    const zone = zoneAt(cam.x, cam.z) || g.water.zone;
    if (zone !== state.zone) enterZone(zone);

    // el robot camina hasta el borde del agua sin soltarte
    const tx = g.water.x - g.dir.x * reach, tz = g.water.z - g.dir.z * reach;
    bot.pos.set(g.botFrom.x + (tx - g.botFrom.x) * walk, g.botFrom.y + (g.botY - g.botFrom.y) * walk, g.botFrom.z + (tz - g.botFrom.z) * walk);
    bot.yaw = Math.atan2(g.dir.x, g.dir.z);
    bot.grab = lift * (1 - plunge * 0.65);
    bot.plunge = plunge;
    bot.reach *= 1 - Math.min(1, dt * 4);
    bot.crouch *= 1 - Math.min(1, dt * 3);
    const moved = walk > 0 && walk < 1 ? Math.hypot(tx - g.botFrom.x, tz - g.botFrom.z) * 6 * (g.t - 1.3) / 2.5 * (1 - (g.t - 1.3) / 2.5) / 2.5 * dt : 0;
    bot.stride(dt, moved, walk > 0 && walk < 1 ? 1 : 0, cam);
    bot.time += dt;

    // tú: en vilo delante de su ojo, y luego bajo la superficie
    const high = Math.min(state.zone.ceil - 0.7, Math.max(1.6, bot.pos.y + GAME.Bot.HEIGHT * size * 0.62));
    const hx = bot.pos.x + g.dir.x * reach, hz = bot.pos.z + g.dir.z * reach;
    const sway = Math.sin(g.t * 17) * 0.05 * (g.t < 8 ? 1 : 0);
    cam.set(g.from.x + (hx - g.from.x) * lift + sway, g.from.y + (high - g.from.y) * lift, g.from.z + (hz - g.from.z) * lift + sway);
    cam.y += (-0.55 - Math.max(0, g.t - 4.6) * 0.07 - cam.y) * plunge;
    player.pos.set(cam.x, cam.y - 1.5, cam.z);

    bot.pose(dt, player, cam);
    pipe.scene && pipe.scene.updateMatrixWorld();
    bot.root.updateWorldMatrix(true, true);
    const eye = bot.m.eye.getWorldPosition(new THREE.Vector3());
    if (cam.y < 0) {
      // bajo el agua la refracción levanta lo de fuera: se apunta a donde se ve el ojo, no a donde está
      const ex = eye.x - cam.x, ez = eye.z - cam.z, h = Math.hypot(ex, ez) || 1;
      const bent = Math.asin(Math.sin(Math.atan2(h, eye.y)) / 1.333);
      pipe.camera.lookAt(cam.x + ex / h * Math.sin(bent), cam.y + Math.cos(bent), cam.z + ez / h * Math.sin(bent));
    } else pipe.camera.lookAt(eye);
    pipe.camera.rotateZ(Math.sin(g.t * 9) * 0.07 * plunge * (1 - ease(8, 9)));

    if (!g.sunk && cam.y < 0) {
      g.sunk = true;
      if (audio) audio.splash(3);
      pipe.sim.drop(cam.x, cam.z, 0.9, 0.06, 0.6);
      pipe.particles.splash(cam.x, cam.z, 3, 140, 0.6);
      pipe.particles.burst(cam.x, -0.5, cam.z, 120, 0.9, 0.035);
    }
    if (g.sunk && (g.bubble -= dt) <= 0 && g.t < 8.5) {
      g.bubble = 0.12 + Math.random() * 0.25;
      if (audio) audio.bubble();
      pipe.particles.burst(cam.x, cam.y - 0.25, cam.z, 6, 0.2, 0.02);
      pipe.sim.drop(cam.x, cam.z, 0.5, 0.02, 0.2);
    }
    state.under = player.under = cam.y < 0;
    state.air = g.sunk ? Math.max(0, 1 - (g.t - 4.3) / 4.5) : 1;
    state.glitch = 0.1 + ease(5, 9) * 0.9;
    state.presence = 1;
    $('fade').style.transition = 'none';
    $('fade').style.background = '#000';
    $('fade').style.opacity = ease(7, 10);
    if (audio) audio.update(dt, pipe.camera, state);
    if (state.subTime > 0 && (state.subTime -= dt) <= 0) $('sub').style.opacity = 0;
    if (g.t < 10.4) return;
    state.over = true;
    state.running = false;
    document.exitPointerLock();
    menu.show('end', `EL BAÑERO TE AHOGÓ — la cinta termina en ${clock(state.elapsed)}.`);
  }
  // ---------- El Salto: si caes, la cabeza te come y vuelves al último punto ----------
  function startDevour() {
    parkour.devour();
    state.devour = true;
    player.keys = {};
    $('prompt').textContent = '';
  }
  function updateDevour(dt) {
    player.keys = {};
    const h = parkour.eat(dt, audio);
    state.under = player.under = pipe.camera.position.y < 0;
    state.glitch = 0.15 + h.black * 0.6;
    state.presence = 1;
    $('fade').style.transition = 'none';
    $('fade').style.background = '#000';
    $('fade').style.opacity = h.black;
    if (audio) audio.update(dt, pipe.camera, state);
    if (state.subTime > 0 && (state.subTime -= dt) <= 0) $('sub').style.opacity = 0;
    if (!h.done) return;
    const spot = parkour.spot;
    parkour.release();
    state.devour = false;
    state.under = player.under = false;
    player.teleport(spot.x, spot.y, spot.z, spot.yaw);
    player.updateCamera(1, 0);
    $('fade').style.opacity = 0;
    say(parkour.cp ? `Te escupe en el punto ${parkour.cp}.` : 'Te escupe en la salida.', 4);
  }
  // ---------- zona y ambiente ----------  let lightTimer = 0, active = [];
  function enterZone(z) {
    visited.add(z.id);
    applyZone(z);
  }
  function applyZone(z) {
    state.zone = z;
    $('osd-zone').textContent = z.name;
    if (z.key) {
      key.position.set(...z.key.pos);
      key.target.position.set(...z.key.target);
      key.color.set(z.key.color);
    }
    key.userData.intensity = z.key ? z.key.intensity : 0;
    lightTimer = 0;
  }

  function updateLights(dt) {
    const c = pipe.camera.position, zn = state.zone;
    // la portada enseña el complejo encendido
    const lv = title ? 1 : power.level;
    power.apply(lv);
    lightTimer -= dt;
    if (lightTimer <= 0) {
      lightTimer = 0.15;
      active = emitters
        .map(e => ({ e, s: e.pos.distanceTo(c) + (e.zone === zn ? 0 : 18) }))
        .sort((a, b) => a.s - b.s).slice(0, pool.length).map(o => o.e);
    }
    let flick = horror && horror.flicker > 0 ? (Math.sin(state.time * 63) + Math.sin(state.time * 37) > 0.2 ? 0.12 : 1) : 1;
    if (entities.dark > 0) flick = Math.sin(state.time * 41) > 0.9 ? 0.4 : 0.04;
    pool.forEach((l, i) => {
      const e = active[i];
      if (!e) { l.intensity = 0; return; }
      l.position.copy(e.pos);
      l.color.copy(e.color);
      l.distance = e.range;
      l.intensity = e.intensity * (e.zone === zn ? flick : 1) * (e.always ? 1 : lv);
    });
    for (const z of zones) {
      z.lampMat.color.set(z.lampColor || 0xfff4dc).multiplyScalar((z === zn ? 2.6 * flick : 2.6) * lv * lv);
      const [x0, z0, x1, z1] = z.rect;
      const d = Math.hypot(Math.max(x0 - c.x, 0, c.x - x1), Math.max(z0 - c.z, 0, c.z - z1));
      z.group.visible = d < 48;
      if (z.waterMesh) z.waterMesh.visible = d < 48;
    }
    key.intensity = (key.userData.intensity || 0) * flick * lv;
    scene.fog.color.lerp(new THREE.Color(zn.fog).multiplyScalar(lv), Math.min(1, dt * 1.5));
    scene.fog.density += (zn.fogDensity - scene.fog.density) * Math.min(1, dt * 1.5);

    // brillos sobre el agua de las lámparas más cercanas
    const lp = pipe.common.uLPos.value, lc = pipe.common.uLCol.value;
    for (let i = 0; i < 6; i++) {
      const e = active[i];
      if (e && e.pos.y > 0) { lp[i].copy(e.pos); lc[i].copy(e.color).multiplyScalar(e.intensity * 0.05 * lv); }
      else lc[i].setRGB(0, 0, 0);
    }

    // linterna
    torch.intensity = flashlight ? 46 : 0;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(pipe.camera.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(pipe.camera.quaternion);
    torch.position.copy(c).addScaledVector(right, 0.22).addScaledVector(dir, 0.1);
    torch.position.y -= 0.18;
    torch.target.position.copy(c).addScaledVector(dir, 8);
  }

  // ---------- interacción ----------
  let nearTape = null, nearExit = false, nearSwitch = false, nearBell = false;
  function throwSwitch() {
    if (power.on) return;
    power.set(true);
    audio.click();
    audio.botStep(power.pos, 0.9);
    say(`La luz vuelve a todo el complejo. Encuentra las ${tapes.length} cintas. No dejes de escuchar.`, 8);
    autosave();
  }
  function updateTapes() {
    nearTape = null;
    const c = pipe.camera.position;
    for (const t of tapes) {
      if (t.taken) continue;
      t.mesh.rotation.y = state.time * 1.3;
      t.mesh.position.y = t.pos[1] + Math.sin(state.time * 2 + t.id) * 0.06;
      if (t.mesh.position.distanceTo(c) < 2.4) nearTape = t;
    }
    nearButton = bot.state === 'sleep' && Math.hypot(c.x - 212, c.z - 230) < 2.3 && c.y < 3.5;
    // la puerta de la calle, encadenada
    nearExit = Math.hypot(c.x - 24, c.z + 35) < 2.6;
    nearSwitch = !power.on && Math.hypot(c.x - power.pos.x, c.z - power.pos.z) < 2.6;
    const shut = power.shutAt(c);
    const bell = parkour.course.bell;
    nearBell = c.y > 3 && Math.hypot(c.x - bell.x, c.z - bell.z) < 2.2;
    $('prompt').textContent = nearTape ? '[E] RECOGER CINTA' : nearButton ? '[E] PULSAR EL BOTÓN' : nearSwitch ? '[E] SUBIR LA PALANCA' : nearBell ? '[E] VOLVER A LA ENTRADA' : nearExit ? '[E] ABRIR LA PUERTA' : shut ? 'LA PERSIANA ESTÁ BAJADA · NO HAY CORRIENTE' : '';
  }

  function takeTape(t) {
    t.taken = true;
    t.mesh.visible = false;
    state.found++;
    audio.pickup();
    hud();
    say(t.text, 9);
    autosave();
    horror.glitch = 0.6;
    horror.timer = Math.min(horror.timer, 8);
    const y = physics.ground(player.pos.x, player.pos.z, 0.3, player.pos.y + 0.1);
    if (y > -1.2) checkpoint = { x: player.pos.x, y, z: player.pos.z, yaw: player.yaw };
    if (state.found === tapes.length) {
      exitDisc.material.color.setRGB(2.2, 2.4, 2.1);
      setTimeout(() => say('Algo se ha encendido al final de LOS ANILLOS. (M: plano)', 8), 9200);
    }
  }

  function checkExit() {
    if (state.found < tapes.length || state.over) return;
    if (Math.hypot(player.pos.x - world.exit.x, player.pos.z - world.exit.z) > 3.5) return;
    state.over = true;
    $('fade').style.transition = 'opacity 4s';
    $('fade').style.background = '#eef3ea';
    $('fade').style.opacity = 1;
    audio.stinger();
    setTimeout(() => {
      state.running = false;
      document.exitPointerLock();
      menu.show('end', `FIN DE LA CINTA — escapaste en ${clock(state.elapsed)}. O eso crees.`);
    }, 4600);
  }

  const clock = (s) => [s / 3600, (s / 60) % 60, s % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':');

  function drawMap() {
    const cv = $('map'), g = cv.getContext('2d');
    const list = zones;
    const minX = Math.min(...list.map(z => z.rect[0])), maxX = Math.max(...list.map(z => z.rect[2]));
    const minZ = Math.min(...list.map(z => z.rect[1])), maxZ = Math.max(...list.map(z => z.rect[3]));
    const k = 4, m = 12;
    cv.width = (maxX - minX) * k + m * 2; cv.height = (maxZ - minZ) * k + m * 2;
    const X = (x) => m + (maxX - x) * k, Y = (z) => m + (maxZ - z) * k; // mirando al norte (+z)
    g.font = 'bold 13px Courier New';
    g.textAlign = 'center';
    for (const z of list) {
      const [x0, z0, x1, z1] = z.rect, seen = visited.has(z.id);
      g.strokeStyle = '#7fa794';
      g.fillStyle = seen ? '#163a30' : '#0a1613';
      g.fillRect(X(x1), Y(z1), (x1 - x0) * k, (z1 - z0) * k);
      g.strokeRect(X(x1), Y(z1), (x1 - x0) * k, (z1 - z0) * k);
      g.fillStyle = '#cfe3d8';
      const words = seen ? z.name.split(' ') : ['???'];
      words.forEach((w, i) => g.fillText(w, X((x0 + x1) / 2), Y((z0 + z1) / 2) + (i - words.length / 2) * 12 + 8));
    }
    g.fillStyle = '#e8c36a';
    for (const d of world.doors) {
      const [x, z] = d.axis === 'x' ? [d.at, d.c] : [d.c, d.at];
      g.fillRect(X(x) - 3, Y(z) - 3, 6, 6);
    }
    g.save();
    g.translate(X(player.pos.x), Y(player.pos.z));
    g.rotate(-player.yaw + Math.PI);
    g.fillStyle = '#ff5a5a';
    g.beginPath(); g.moveTo(0, -9); g.lineTo(6, 7); g.lineTo(-6, 7); g.fill();
    g.restore();
  }

  // ---------- atajo de desarrollo ----------
  // 1454: deja una sola zona sin explorar, la que está al otro lado de la puerta más cercana
  let typed = '';
  function devShortcut(key) {
    if (!/^\d$/.test(key)) return;
    typed = (typed + key).slice(-4);
    if (typed !== '1454' || state.hunt) return;
    const here = state.zone.id;
    const gap = (d) => {
      const [x, z] = d.axis === 'x' ? [d.at, d.c] : [d.c, d.at];
      return Math.hypot(player.pos.x - x, player.pos.z - z);
    };
    const door = world.doors.filter(d => d.a === here || d.b === here).sort((a, b) => gap(a) - gap(b))[0];
    const target = byId[door.a === here ? door.b : door.a];
    zones.forEach(z => visited.add(z.id));
    visited.delete(target.id);
    say(`Solo queda un lugar sin mirar: ${target.name}.`, 7);
  }

  // ---------- entrada ----------
  addEventListener('keydown', (e) => {
    if (!state.running) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    player.keys[e.code] = true;
    if (e.repeat) return;
    devShortcut(e.key);
    if (e.code === 'Space' && player.drag > 0) player.drag -= 0.6;
    if (e.code === 'KeyF') { flashlight = !flashlight; audio.click(); }
    if (e.code === 'KeyE' && nearTape) takeTape(nearTape);
    else if (e.code === 'KeyE' && nearButton) pressButton();
    else if (e.code === 'KeyE' && nearSwitch) throwSwitch();
    else if (e.code === 'KeyE' && nearBell) { audio.click(); parkour.done = false; player.teleport(186, 0.35, 107, -Math.PI / 2); fadeIn(1.2); }
    else if (e.code === 'KeyE' && nearExit) { audio.click(); say('Cerrada. La cadena está puesta... por dentro.', 6); }
    if (e.code === 'KeyM') $('map').classList.toggle('hidden');
  });
  addEventListener('keyup', (e) => { player.keys[e.code] = false; });
  addEventListener('blur', () => { player.keys = {}; });
  addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas) return;
    const s = 0.0022 * +$('opt-sens').value;
    player.yaw -= e.movementX * s;
    player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch - e.movementY * s));
  });
  canvas.addEventListener('click', () => { if (state.running) canvas.requestPointerLock(); });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pause(); });
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && !document.pointerLockElement) pause(); });
  function pause() {
    if (!state.running || state.over) return;
    autosave();
    state.running = false;
    player.keys = {};
    menu.show('pause', 'PAUSA ❚❚');
    audio.ctx.suspend();
  }
  function soundOn() {
    if (!audio) setupAudio();
    audio.ctx.resume();
  }
  function play() {
    leaveTitle();
    soundOn();
    menu.hide();
    $('osd').classList.remove('hidden');
    state.running = true;
    const lock = canvas.requestPointerLock();
    if (lock && lock.catch) lock.catch(() => {});
    if (!state.started) {
      state.started = true;
      say(state.loaded ? 'La cinta continúa donde la dejaste.' : 'Está todo apagado. Busca el cuadro de la luz. (F: linterna)', 8);
    }
  }

  // ---------- partidas guardadas ----------
  let autoTimer = 45, leaving = false;
  const botDistance = () => Math.hypot(bot.pos.x - player.pos.x, bot.pos.z - player.pos.z);
  function canSave() {
    if (!state.started) return 'No hay ninguna partida en marcha.';
    if (state.over || state.drown || state.devour) return 'Ya es tarde para guardar.';
    if (state.hunt) return 'No puedes guardar mientras te persigue.';
    if (bot.state === 'follow' && botDistance() < 6) return 'Lo tienes demasiado cerca para guardar.';
    return null;
  }
  // miniatura de lo que se está viendo
  function thumbnail() {
    try {
      pipe.render(state.time, state);
      const cv = document.createElement('canvas'), w = cv.width = 288, h = cv.height = 162;
      const k = Math.max(w / canvas.width, h / canvas.height);
      cv.getContext('2d').drawImage(canvas, (w - canvas.width * k) / 2, (h - canvas.height * k) / 2, canvas.width * k, canvas.height * k);
      return cv.toDataURL('image/jpeg', 0.72);
    } catch (e) { return ''; }
  }
  function writeSave(slot) {
    const why = canSave();
    if (why) return { ok: false, msg: why };
    const ok = saves.write(slot, {
      v: 1, date: Date.now(), zone: state.zone.id, zoneName: state.zone.name, clock: clock(state.elapsed), elapsed: state.elapsed,
      tapes: tapes.filter(t => t.taken).map(t => t.id), total: tapes.length, visited: [...visited],
      pos: parkour.inside(player.pos) ? [parkour.spot.x, parkour.spot.y, parkour.spot.z] : player.pos.toArray(), parkour: parkour.cp, yaw: player.yaw, pitch: player.pitch, checkpoint, flashlight, power: power.on,
      bot: { state: bot.state, t: bot.t, pos: bot.pos.toArray(), yaw: bot.yaw, scale: bot.scale },
      thumb: thumbnail()
    });
    if (ok) {
      $('saved').classList.add('on');
      setTimeout(() => $('saved').classList.remove('on'), 1800);
    }
    return { ok, msg: ok ? 'Partida guardada.' : 'No se pudo guardar: el navegador no deja escribir en su almacenamiento.' };
  }
  // no se guarda con el peligro encima, para no cargar una partida ya perdida
  function autosave() {
    autoTimer = 45;
    if (review || leaving || canSave() || (bot.state === 'follow' && botDistance() < 15)) return;
    writeSave('auto');
  }
  function applySave(d) {
    power.set(d.power !== false, true);   // las partidas antiguas ya tenían luz
    for (const t of tapes) {
      t.taken = d.tapes.includes(t.id);
      t.mesh.visible = !t.taken;
    }
    state.found = tapes.filter(t => t.taken).length;
    if (state.found === tapes.length) exitDisc.material.color.setRGB(2.2, 2.4, 2.1);
    hud();
    if (d.bot.state !== 'sleep') {
      pressButton();
      bot.state = d.bot.state;
      bot.t = d.bot.t;
      bot.pos.fromArray(d.bot.pos);
      bot.yaw = d.bot.yaw;
      bot.scale = d.bot.scale;
    }
    parkour.cp = d.parkour || 0;
    if (zoneAt(d.pos[0], d.pos[2])) player.teleport(...d.pos, d.yaw, d.pitch);
    else player.teleport(spawn.x, spawn.y, spawn.z, spawn.yaw);
    player.updateCamera(1, 0);
    // si al cargar lo tendrías encima, vuelve a salir desde su sala
    if (bot.state === 'follow' && botDistance() < 14) bot.pos.set(229.5, 0.55, 230);
    bot.zone = bot.zoneAt(bot.pos.x, bot.pos.z) || bot.zone;
    visited.clear();
    d.visited.forEach(id => visited.add(id));
    enterZone(zoneAt(player.pos.x, player.pos.z) || spawn.zone);
    state.elapsed = d.elapsed;
    checkpoint = d.checkpoint;
    flashlight = d.flashlight;
    state.loaded = true;
  }

  // cargar o empezar de cero sobre una partida en marcha necesita un mundo limpio: se recarga la página
  const PENDING = 'aguasquietas.pendiente';
  function restart(what) {
    leaving = true;
    try {
      if (what) sessionStorage.setItem(PENDING, what);
      else sessionStorage.removeItem(PENDING);
    } catch (e) { /* sin almacenamiento de sesión */ }
    location.reload();
  }
  const menu = new GAME.Menu(saves, {
    primary: (mode) => {
      if (mode === 'pause' || mode === 'ready') return play();
      const last = saves.latest();
      if (mode === 'end') return restart(last ? last.slot : 'new');
      if (!last) return play();
      leaveTitle();
      applySave(last.data);
      play();
    },
    newGame: () => {
      if (state.started) return restart('new');
      play();
    },
    load: (slot) => {
      const d = saves.read(slot);
      if (!d) return;
      if (state.started || state.loaded) return restart(slot);
      leaveTitle();
      applySave(d);
      play();
    },
    save: writeSave,
    quit: () => { autosave(); restart(null); },
    sound: () => { soundOn(); audio.click(); }
  });
  addEventListener('pagehide', autosave);
  const keepSettings = () => saves.set('settings', Object.fromEntries(['opt-quality', 'opt-vol', 'opt-sens'].map(id => [id, $(id).value])));
  $('opt-vol').oninput = (e) => { if (audio) audio.master.gain.value = +e.target.value; keepSettings(); };
  $('opt-sens').oninput = keepSettings;
  $('opt-quality').onchange = (e) => { pipe.setQuality(e.target.value); setShadowSize(); makeLights(); keepSettings(); };

  // ---------- portada: la cámara recorre el complejo detrás del menú ----------
  const tour = ['atrio', ...zones.filter(z => z.view && !['atrio', 'taller', 'anillos', 'criatura'].includes(z.id)).filter((z, i) => i % 5 === 2).map(z => z.id)];
  let title = null;
  function showTour(i) {
    const z = byId[tour[i % tour.length]];
    title.i = i % tour.length;
    title.t = 0;
    applyZone(z);
    fadeIn(1.8);
  }
  function updateTitle(dt) {
    title.t += dt;
    if (title.t > 11) showTour(title.i + 1);
    const v = byId[tour[title.i]].view, cam = pipe.camera;
    const yaw = v.yaw + Math.sin(title.t * 0.21 - 1.1) * 0.13;
    cam.position.set(v.pos[0] - Math.sin(v.yaw) * title.t * 0.09, v.pos[1] + Math.sin(title.t * 0.7) * 0.03, v.pos[2] - Math.cos(v.yaw) * title.t * 0.09);
    cam.rotation.set(v.pitch, yaw, 0, 'YXZ');
    player.pos.set(cam.position.x, cam.position.y - 1.6, cam.position.z);
    state.under = cam.position.y < 0;
    if (audio) audio.update(dt, cam, state);
  }
  // al salir de la portada se vuelve al punto de aparición
  function leaveTitle() {
    if (!title) return;
    title = null;
    state.under = false;
    player.teleport(spawn.x, spawn.y, spawn.z, spawn.yaw);
    player.updateCamera(1, 0);
    visited.clear();
    enterZone(spawn.zone);
    fadeIn(1.5);
  }
  addEventListener('resize', () => pipe.resize());

  // ---------- agua alrededor del jugador ----------
  let dripTimer = 0;
  function handBreak(at, entered) {
    pipe.sim.drop(at.x, at.z, 0.24, entered ? 0.04 : -0.028, entered ? 0.14 : 0);
    if (Math.abs(at.y) > 0.2) return;
    pipe.particles.splash(at.x, at.z, entered ? 0.9 : 0.6, entered ? 9 : 5, 0.08);
    if (entered) pipe.particles.burst(at.x, -0.1, at.z, 6, 0.12, 0.012);
  }
  function updateWater(dt) {
    arms.update(dt, player, state.zone.uniforms.amb.value, handBreak);
    const p = player.pos;
    pipe.sim.body(0, p.x, p.z, 0.45, 0.045, p.y < -0.05 && p.y > -1.75);
    // los cuerpos que flotan y se mueven también levantan ondas
    const body = kids.floating;
    pipe.sim.body(1, body ? body.x : 0, body ? body.z : 0, 0.4, 0.03, !!body);
    kids.hands = arms.group.visible ? arms.sides.map(s => s.world) : null;
    state.wet = Math.max(0, state.wet - dt * 0.28);
    dripTimer -= dt;
    if (dripTimer <= 0) {
      // goteo del techo
      dripTimer = 0.12 + Math.random() * 0.5;
      pipe.sim.drop(p.x + (Math.random() - 0.5) * 16, p.z + (Math.random() - 0.5) * 16, 0.13, 0.008);
    }
  }

  // ---------- bucle ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    state.time += dt;
    GAME.World.shared.time.value = state.time;

    if (state.running && !state.over && state.drown) updateDrown(dt);
    else if (state.running && !state.over && state.hunt && state.hunt.mode === 'eat') updateEating(dt);
    else if (state.running && !state.over && state.devour) updateDevour(dt);
    else if (title) updateTitle(dt);
    else if (state.running && !state.over) {
      state.elapsed += dt;
      if ((autoTimer -= dt) <= 0) autosave();
      const jump = parkour.update(dt);
      if (jump) { say(jump, 5); autosave(); }
      player.update(dt);
      if (parkour.fallen() && !state.hunt) startDevour();
      updateTapes();
      checkExit();
      const zn = zoneAt(player.pos.x, player.pos.z);
      if (zn && zn !== state.zone) {
        const nuevo = !visited.has(zn.id);
        enterZone(zn);
        if (nuevo && visited.size === zones.length - 1) say('Solo queda un lugar sin mirar. Él lo sabe.', 7);
        // ya no queda nada por explorar
        if (nuevo && visited.size >= zones.length && !state.hunt) startHunt();
      }
      const caught = (msg) => respawn(msg || 'TE ENCONTRÓ. La cinta retrocede.');
      let hunted = null;
      if (state.hunt) {
        hunted = state.hunt.update(dt);
        if (hunted.say) say(hunted.say, 5);
        horror.glitch = hunted.glitch;
        horror.presence = hunted.presence;
        horror.flicker = Math.max(0, horror.flicker - dt);
        if (hunted.done) { state.hunt = null; horror.reset(8); }
      } else if (state.zone.id !== 'parkour') horror.update(dt, player, pipe.camera, state.zone);
      kids.update(dt, state.time, player, state.zone);
      entities.update(dt, state.time, player, pipe.camera, state.zone, caught, say);
      const giant = bot.update(dt, player, pipe.camera);
      if (bot.caught && !state.over) startDrown();
      if (giant.shake) {
        pipe.camera.position.y += Math.sin(state.time * 55) * giant.shake;
        pipe.camera.position.x += Math.cos(state.time * 43) * giant.shake * 0.6;
      }
      state.under = player.under;
      state.extraGlitch = Math.max(0, state.extraGlitch - dt * 0.6);
      state.glitch = Math.min(1.2, horror.glitch + kids.glitch + entities.glitch + state.extraGlitch + bot.glitch + (player.under && player.air < 6 ? (6 - player.air) * 0.05 : 0));
      state.air = player.under ? Math.min(1, player.air / 8) : 1;
      state.presence = Math.max(horror.presence, kids.presence, entities.presence, bot.presence);
      audio.update(dt, pipe.camera, state);

      $('osd-clock').textContent = clock(state.elapsed);
      $('osd-play').style.visibility = Math.floor(state.time) % 2 ? 'hidden' : 'visible';
      $('air').classList.toggle('hidden', player.air > player.maxAir - 0.2);
      $('air-fill').style.width = (100 * player.air / player.maxAir) + '%';
      if (state.subTime > 0 && (state.subTime -= dt) <= 0) $('sub').style.opacity = 0;
      if (!$('map').classList.contains('hidden')) drawMap();
    }
    if (state.running || title) power.update(dt);
    updateLights(dt);
    updateWater(dt);
    if (state.drown || title) arms.group.visible = false;
    GAME.Eyes.update(pipe.camera);
    pipe.render(state.time, state);
  }

  player.teleport(spawn.x, spawn.y, spawn.z, spawn.yaw);
  enterZone(spawn.zone);
  player.updateCamera(0.016, 0);
  hud();
  GAME.debug = { player, physics, world, zones, pipe, state, tapes, scene };

  // Modo de revisión: ?shot=<id> coloca la cámara como en la referencia; ?cam=x,y,z,yaw,pitch la coloca a mano
  const place = (x, y, z, yaw, pitch, zone) => {
    player.teleport(x, y, z, yaw, pitch);
    player.updateCamera(1, 0);
    enterZone(zone || zoneAt(x, z));
    state.under = pipe.camera.position.y < 0;
    player.under = state.under;
    $('menu').classList.add('hidden');
    for (let i = 0; i < 3; i++) frame(performance.now() + i * 400);
  };
  if (params.has('ahoga')) setTimeout(() => { // &ahoga=<segundos>: la secuencia del ahogamiento (para revisar)
    startDrown();
    for (let i = 0; i < +params.get('ahoga') * 20; i++) updateDrown(0.05);
    arms.group.visible = false;
    pipe.render(state.time, state);
  }, 300);
  if (params.has('come')) setTimeout(() => { // &come=<segundos>: la caída en El Salto (para revisar)
    place(212, 3.35, 108, -Math.PI / 2, -0.6);
    startDevour();
    for (let i = 0; i < +params.get('come') * 20; i++) updateDevour(0.05);
    arms.group.visible = false;
    pipe.render(state.time, state);
  }, 300);
  if (params.has('bot')) { // &bot=<segundos>: el Bañero ya despierto (para revisar)
    pressButton();
    bot.state = +params.get('bot') < 8 ? 'wake' : 'follow';
    bot.t = +params.get('bot');
    if (params.get('botat')) bot.pos.set(...params.get('botat').split(',').map(Number));
  }
  if (params.get('cam')) place(...params.get('cam').split(',').map(Number));
  const shot = params.get('shot');
  if (shot && byId[shot]) {
    const v = byId[shot].view;
    if (shot === 'abismo') {
      const h = new GAME.Horror(scene, physics, null);
      h.figure.position.set(131.8, 0.35, 95.8);
      h.figure.rotation.y = -2.2;
      h.figure.visible = true;
    }
    if (params.has('dive')) place(132, -5, 103, Math.PI + 0.9, 0.15, byId[shot]);
    else place(v.pos[0], v.pos[1], v.pos[2], v.yaw, v.pitch, byId[shot]);
  }

  // &sim=<fotogramas>&keys=KeyW,KeyC deja correr el juego tras colocar la cámara (para revisar el nado)
  if (params.get('sim')) {
    $('start').onclick();
    $('menu').classList.add('hidden');
    player.keys = Object.fromEntries((params.get('keys') || '').split(',').map(k => [k, true]));
    if (params.has('hunt')) startHunt(); // &hunt=1: la persecución
    let t = performance.now() + 2000;
    for (let i = 0; i < +params.get('sim'); i++) frame(t += 33);
  }
  $('start').disabled = false;
  power.set(review && !params.has('oscuro'), true);
  let pending = null;
  try { pending = sessionStorage.getItem(PENDING); sessionStorage.removeItem(PENDING); } catch (e) { /* sin almacenamiento de sesión */ }
  const loaded = pending && pending !== 'new' ? saves.read(pending) : null;
  if (loaded) {
    applySave(loaded);
    menu.ready = 'Continuar';
    menu.show('ready', `PARTIDA CARGADA — ${loaded.zoneName} · ${loaded.clock}`);
  } else if (pending === 'new') menu.show('ready', 'CINTA NUEVA LISTA.');
  else {
    const last = saves.latest();
    menu.show('title', last ? `ÚLTIMA PARTIDA — ${last.data.zoneName} · Cintas ${last.data.tapes.length}/${last.data.total}` : 'CINTA LISTA.');
    if (!review) { title = {}; showTour(0); }
  }
  // &panel=load|save|options|controls|pause: abre esa pantalla (para revisar)
  const panel = params.get('panel');
  if (panel) {
    if (panel === 'pause' || panel === 'save' || panel === 'load') {
      leaveTitle();
      state.started = true;
      writeSave('auto');
      writeSave('1');
      menu.show('pause', 'PAUSA ❚❚');
      if (panel !== 'pause') menu.open('slots', panel);
    } else menu.open(panel);
  }
  if (review && !panel && !params.has('test')) menu.hide();
  pipe.gl.setAnimationLoop(frame);

  if (params.has('test')) {
    GAME.selfTest();
    const log = [];
    try {
      $('start').onclick();
      let t = performance.now();
      const run = (n) => { for (let i = 0; i < n; i++) frame(t += 50); };
      flashlight = true;
      $('map').classList.remove('hidden');
      horror.timer = 0;
      run(20);
      log.push(`zonas=${zones.length} niños=${kids.list.length} puertas=${world.doors.length} cintas=${tapes.length}`);
      const sinCartel = zones.filter(z => !signs.some(s => s.zone === z.id)).map(z => z.id);
      log.push(`carteles=${signs.length} zonas sin cartel=${sinCartel.join(',') || 'ninguna'} de pie=${signs.filter(s => s.stand).map(s => s.zone).join(',') || 'ninguno'}`);
      // todas las zonas se alcanzan desde el atrio a través de puertas
      const seen = new Set(['atrio']);
      for (let grew = true; grew;) {
        grew = false;
        for (const d of world.doors) if (seen.has(d.a) !== seen.has(d.b)) { seen.add(d.a); seen.add(d.b); grew = true; }
      }
      log.push(`conectadas=${seen.size}/${zones.length}`);
      // desde cualquier punto de aparición hay que poder caminar
      let atrapados = 0;
      for (const q of spots) {
        let far = 0;
        for (const yaw of [q.yaw, q.yaw + Math.PI, q.yaw + Math.PI / 2, q.yaw - Math.PI / 2]) {
          player.teleport(q.x, q.y, q.z, yaw);
          player.keys = { KeyW: true };
          for (let i = 0; i < 60; i++) player.update(1 / 60);
          far = Math.max(far, Math.hypot(player.pos.x - q.x, player.pos.z - q.z));
        }
        player.keys = {};
        if (far < 1.5) atrapados++;
      }
      log.push(`apariciones=${spots.length} zonas posibles=${new Set(spots.map(q => q.zone.id)).size} atrapados=${atrapados} esta=${spawn.zone.id}`);
      for (const z of zones) {
        const [x0, z0, x1, z1] = z.rect;
        const c = kids.list.find(k => k.zone === z);
        if (c) player.teleport(c.x, c.y - 1, c.z + 1.6, 0);
        else player.teleport((x0 + x1) / 2, -0.8, (z0 + z1) / 2, 0);
        player.updateCamera(0.05, 0);
        enterZone(z);
        for (let i = 0; i < 40; i++) {
          kids.update(0.1, i, player, z);
          entities.update(0.1, i * 0.1, player, pipe.camera, z, () => {}, say);
        }
        run(1);
      }
      // con todas las zonas vistas, el hombre tiene que salir a por ti
      const empieza = !!state.hunt;
      const fresh = () => { state.hunt = null; state.over = false; state.running = true; horror.reset(0); $('menu').classList.add('hidden'); };
      const atAtrio = () => { player.teleport(24, 0.35, 5.5, Math.PI); player.updateCamera(1, 0); enterZone(byId.atrio); };
      // 1) quieto: te alcanza y te come
      fresh(); atAtrio(); startHunt();
      const lejosAlSalir = state.hunt.flatDistance();
      let n = 0;
      while (!state.over && n < 600) { run(1); n++; }
      log.push(`persecución: empieza=${empieza} sale a ${lejosAlSalir.toFixed(1)} m, te come=${state.over} en ${(n * 0.05).toFixed(1)} s`);
      // 2) en una piscina: se queda en el borde y luego se va
      fresh(); atAtrio(); startHunt();
      player.teleport(136, -1.47, 108, 0); enterZone(byId.abismo); state.hunt.pos.set(136, 0.35, 90.8);
      let mira = 0, hondo = 9, borde = 99;
      for (n = 0; n < 700 && state.hunt; n++) {
        run(1);
        if (!state.hunt) break;
        if (state.hunt.mode === 'watch') { mira += 0.05; borde = Math.min(borde, state.hunt.flatDistance()); }
        hondo = Math.min(hondo, state.hunt.pos.y);
      }
      log.push(`piscina: mira ${mira.toFixed(1)} s desde ${borde.toFixed(1)} m, suelo más bajo que pisa=${hondo.toFixed(2)}, se va=${!state.hunt} vivo=${!state.over}`);
      // 3) a pie por todo el complejo
      const nav = new GAME.Nav(physics);
      const todo = nav.search(nav.nearest(24, 5.5, 0.35), null, 400000).all;
      const andables = new Set(todo.map(q => (zoneAt(q.x, q.z) || {}).id).filter(Boolean));
      log.push(`a pie desde el atrio: ${andables.size}/${zones.length} zonas; sin llegar: ${zones.filter(z => !andables.has(z.id)).map(z => z.id).join(',') || 'ninguna'}`);
      // 4) aunque te vayas a otra parte sin camino en seco, acaba llegando
      fresh(); atAtrio(); startHunt();
      const q = spots.find(o => o.zone.id === 'orilla') || spots.find(o => o.zone.id === 'coliseo');
      player.teleport(q.x, q.y, q.z, q.yaw); player.updateCamera(1, 0); enterZone(q.zone);
      let m2 = 0;
      while (!state.over && m2 < 900) { run(1); m2++; }
      log.push(`otra parte (${q.zone.id}): te alcanza=${state.over} en ${(m2 * 0.05).toFixed(1)} s`);
      const t0 = performance.now();
      const lejano = todo[todo.length - 1];
      const ruta = nav.search(nav.nearest(24, 5.5, 0.35), lejano);
      log.push(`ruta más larga: ${ruta.found} ${lejano.g.toFixed(0)} m, ${(performance.now() - t0).toFixed(0)} ms`);
      state.hunt = null; state.over = false; state.running = true;
      visited.clear(); visited.add(state.zone.id);
      horror.reset(0);
      player.teleport(24, 0.35, 5.5, Math.PI);
      player.updateCamera(1, 0);
      enterZone(byId.atrio);
      let lejos = 0, muestras = 0, minima = 999;
      for (let i = 0; i < 100; i++) {
        horror.update(0.1, player, pipe.camera, byId.atrio);
        if (!horror.figure.visible) continue;
        muestras++;
        const d = Math.hypot(horror.figure.position.x - player.pos.x, horror.figure.position.z - player.pos.z);
        minima = Math.min(minima, d);
        if (d >= 8) lejos++;
      }
      log.push(`vigilante: visible=${muestras}/100 lejos=${lejos}/${muestras} distancia mínima=${minima.toFixed(1)}`);
      // atajo de desarrollo: 1454 deja una sola zona, la contigua
      visited.clear(); visited.add('atrio');
      player.teleport(24, 0.35, 5.5, Math.PI);
      enterZone(byId.atrio);
      for (const key of '1454') dispatchEvent(new KeyboardEvent('keydown', { key, code: 'Digit' + key }));
      const falta = zones.filter(z => !visited.has(z.id));
      const contigua = world.doors.some(d => [d.a, d.b].includes('atrio') && falta[0] && [d.a, d.b].includes(falta[0].id));
      run(1);
      log.push(`atajo: sin explorar=${falta.map(z => z.id).join(',')} contigua=${contigua} ataque antes de entrar=${!!state.hunt}`);
      const [fx0, fz0, fx1, fz1] = falta[0].rect;
      player.teleport((fx0 + fx1) / 2, -0.8, (fz0 + fz1) / 2, 0);
      run(1);
      log.push(`atajo: al entrar ataca=${!!state.hunt}`);
      state.hunt = null; horror.reset(0);
      player.teleport(24, 0.35, 5.5, Math.PI);
      enterZone(byId.atrio);
      // el Bañero: duerme, se despierta con el botón y sigue hasta otra sala sin dejar de mirar
      player.teleport(210.6, 0.35, 230, -Math.PI / 2); player.updateCamera(1, 0); enterZone(byId.taller);
      const dormido = bot.state;
      updateTapes();
      dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE' }));
      const pulsado = bot.state;
      for (let i = 0; i < 180; i++) bot.update(0.05, player, pipe.camera);
      const q2 = spots.find(o => o.zone.id === 'atrio');
      player.teleport(q2.x, q2.y, q2.z, q2.yaw); player.updateCamera(1, 0);
      let llega = -1, pequeno = 1, roza = -9, agachado = 0, pasos = 0;
      const caja = new THREE.Box3();
      for (let i = 0; i < 12000; i++) {
        bot.update(0.05, player, pipe.camera);
        pequeno = Math.min(pequeno, bot.scale);
        // al cruzar el vano: ¿la cabeza pasa por debajo del dintel?
        for (const dd of world.doors) {
          const ax = dd.axis === 'x';
          if (Math.abs((ax ? bot.pos.x : bot.pos.z) - dd.at) > 0.15 || Math.abs((ax ? bot.pos.z : bot.pos.x) - dd.c) > dd.w / 2) continue;
          bot.root.updateWorldMatrix(true, true);
          caja.setFromObject(bot.root);
          roza = Math.max(roza, caja.max.y - dd.top);
          agachado = Math.max(agachado, bot.crouch);
          pasos++;
        }
        if (Math.hypot(bot.pos.x - q2.x, bot.pos.z - q2.z) < 6) { llega = i * 0.05; break; }
      }
      bot.update(0.5, player, pipe.camera); bot.update(0.5, player, pipe.camera);
      log.push(`puertas: cruces=${pasos} agachado=${agachado.toFixed(2)} sobresale del dintel=${roza.toFixed(2)} m`);
      scene.updateMatrixWorld(true);
      const ojo = bot.m.look.getWorldPosition(new THREE.Vector3());
      const botGaze = new THREE.Vector3(0, 0, 1).applyQuaternion(bot.m.look.getWorldQuaternion(new THREE.Quaternion()));
      log.push(`bañero: ${dormido} -> ${pulsado} -> ${bot.state}; llega al atrio=${llega >= 0} en ${llega.toFixed(0)} s, escala mínima=${pequeno.toFixed(2)}, mirada=${botGaze.dot(pipe.camera.position.clone().sub(ojo).normalize()).toFixed(2)}`);
      // al atraparte te lleva al agua y te ahoga
      bot.caught = false;
      player.teleport(q2.x, q2.y, q2.z, q2.yaw); player.updateCamera(1, 0);
      for (let i = 0; i < 2000 && !bot.caught; i++) bot.update(0.05, player, pipe.camera);
      const cogido = bot.caught, antes = [state.over, state.running];
      startDrown();
      let hundido = false;
      for (let i = 0; i < 230 && !state.over; i++) { updateDrown(0.05); if (pipe.camera.position.y < 0) hundido = true; }
      log.push(`bañero atrapa=${cogido} hundido=${hundido} final=${state.over} "${$('status').textContent.split(' — ')[0]}"`);
      [state.over, state.running] = antes;
      state.drown = null; bot.caught = false; bot.grab = 0; $('fade').style.opacity = 0; $('menu').classList.add('hidden');
      tapes.forEach(x => takeTape(x));
      player.teleport(world.exit.x, -1.2, world.exit.z - 1, Math.PI);
      state.over = false;
      checkExit();
      // cada ojo cercano debe apuntar hacia la cámara (dentro de su giro máximo)
      player.teleport(-15, 0.35, 156, Math.PI); // delante del rostro grande
      player.updateCamera(1, 0);
      scene.updateMatrixWorld(true);
      GAME.Eyes.update(pipe.camera);
      let cerca = 0, miran = 0;
      for (const eye of GAME.Eyes.list) {
        const at = eye.getWorldPosition(new THREE.Vector3());
        if (at.distanceTo(pipe.camera.position) > 25 || !eye.parent) continue;
        const look = new THREE.Vector3(0, 0, 1).applyQuaternion(eye.getWorldQuaternion(new THREE.Quaternion()));
        cerca++;
        if (look.dot(pipe.camera.position.clone().sub(at).normalize()) > 0.95) miran++;
      }
      // los cuerpos no desaparecen: se empujan y siguen ahí
      for (const [tipo, label] of [['f', 'flotando'], ['b', 'fondo']]) {
        const k = kids.list.find(q => q.type === tipo && !q.doll) || kids.list.find(q => q.type === tipo);
        const y0 = tipo === 'f' ? -1.47 : k.y - 1.0;
        k.doll = null;
        player.teleport(k.x, y0, k.z + 1.2, 0);
        player.vel.set(0, 0, 0);
        const start = new THREE.Vector3(k.x, k.y, k.z);
        for (let i = 0; i < 150; i++) {
          if (i < 60) player.pos.z = k.z + 1.2 - i * 0.03;
          else player.pos.set(k.x + 8, y0, k.z + 8);
          player.pos.y = y0;
          kids.update(1 / 30, i / 30, player, k.zone);
        }
        for (let i = 0; i < 600; i++) kids.update(1 / 30, 5 + i / 30, player, k.zone);
        const d = k.doll, pts = d ? Object.values(d.p) : [];
        const under = pts.filter(q => q.at.y - q.r < physics.ground(q.at.x, q.at.z, q.r * 0.5, q.at.y + 0.3) - 0.05).length;
        log.push(`cuerpo ${label}: activo=${!!d} visible=${k.root.visible} movido=${d ? Math.hypot(d.center.x - start.x, d.center.z - start.z).toFixed(2) : 0} pecho=${d ? d.center.y.toFixed(2) : '-'} cabeza=${d ? d.p.head.at.y.toFixed(2) : '-'} espalda=${d ? (d.p.back.at.y - d.p.front.at.y).toFixed(2) : '-'} atravesados=${under} finito=${pts.every(q => isFinite(q.at.x + q.at.y + q.at.z))}`);
      }
      log.push(`ojos=${GAME.Eyes.list.length} cerca=${cerca} mirándote=${miran}`);
      log.push(`recogidas=${state.found}/${tapes.length} fin=${state.over}`);
      respawn('prueba');
      // guardar y cargar: lo que se guarda vuelve igual
      state.over = false; state.drown = null; state.hunt = null; state.started = true;
      bot.state = 'follow'; bot.pos.set(150, 0.35, 200);
      player.teleport(24, 0.35, 5.5, 1.2, -0.2); enterZone(byId.atrio);
      state.elapsed = 754; visited.delete('taller');
      const hecho = writeSave('2');
      const antesDe = { tapes: state.found, visited: visited.size };
      tapes.forEach(t => { t.taken = false; t.mesh.visible = true; });
      state.found = 0; state.elapsed = 0; visited.clear();
      player.teleport(0, 0, 0, 0); enterZone(byId.abismo);
      const d2 = saves.read('2');
      applySave(d2);
      log.push(`guardado: ${hecho.ok} cintas=${state.found}/${antesDe.tapes} zonas=${visited.size}/${antesDe.visited} en=${state.zone.id} pos=${player.pos.x},${player.pos.z} yaw=${player.yaw} tiempo=${clock(state.elapsed)} bañero=${bot.state} miniatura=${(d2.thumb.length / 1024).toFixed(0)} KB`);
      bot.pos.set(26, 0.35, 6);
      log.push(`guardado con él encima: ${writeSave('3').msg} | cargar lo aleja=${(applySave({ ...d2, bot: { ...d2.bot, pos: [26, 0.35, 6] } }), botDistance() > 14)}`);
      state.hunt = {};
      log.push(`guardado en persecución: ${writeSave('3').msg}`);
      state.hunt = null;
      menu.show('pause', 'PAUSA ❚❚');
      menu.open('slots', 'load');
      log.push(`menú: ranuras=${$('slots').children.length} última=${saves.latest().slot} primario=${$('start').textContent}`);
      // la corriente: apagado la persiana corta el paso; con la palanca se abre
      state.over = false; state.running = true; state.hunt = null; state.drown = null;
      power.set(false, true);
      const cruza = () => {
        player.teleport(24, 0.35, -3, Math.PI);
        player.keys = { KeyW: true };
        for (let i = 0; i < 150; i++) player.update(1 / 60);
        player.keys = {};
        return player.pos.z > 1;
      };
      const sinLuz = { cruza: cruza(), nivel: power.level };
      player.teleport(37, 0.35, -33.6, 0); player.updateCamera(1, 0); enterZone(byId.recepcion);
      updateTapes();
      const aviso = $('prompt').textContent;
      dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE' }));
      for (let i = 0; i < 120; i++) power.update(0.05);
      log.push(`luz: sin corriente cruza=${sinLuz.cruza} nivel=${sinLuz.nivel} aviso="${aviso}" -> encendida=${power.on} nivel=${power.level} cruza=${cruza()}`);
      // El Salto: cada salto del recorrido tiene que poder hacerse
      power.set(true, true); state.over = false; state.running = true;
      const fallan = [];
      const lista = parkour.course.list;
      parkour.reset();
      for (let i = 1; i < lista.length; i++) {
        const a = lista[i - 1], b = lista[i];
        let ok = false;
        const dentro = (v, lo, hi, m) => { const e = Math.min(m, (hi - lo) / 2); return Math.max(lo + e, Math.min(hi - e, v)); };
        const tx = dentro((b.x0 + b.x1) / 2, a.x0, a.x1, 0.1), tz = dentro((b.z0 + b.z1) / 2, a.z0, a.z1, 0.1);
        const lx = dentro(tx, b.x0, b.x1, 0.35), lz = dentro(tz, b.z0, b.z1, 0.35);
        const d = Math.hypot(lx - tx, lz - tz), ux = (lx - tx) / d, uz = (lz - tz) / d;
        const sobre = (m) => { const ex = Math.min(m, (b.x1 - b.x0) / 4), ez = Math.min(m, (b.z1 - b.z0) / 4); return player.pos.x > b.x0 + ex && player.pos.x < b.x1 - ex && player.pos.z > b.z0 + ez && player.pos.z < b.z1 - ez; };
        for (const carrera of [2.4, 1.6, 1, 0.6, 0.2]) for (const correr of [true, false]) for (let salto = -0.1; salto <= 0.6 && !ok; salto += 0.1) {
          player.teleport(tx - ux * carrera, a.top, tz - uz * carrera, Math.atan2(-ux, -uz));
          player.grounded = true;
          for (let f = 0; f < 150; f++) {
            const along = (player.pos.x - tx) * ux + (player.pos.z - tz) * uz;
            player.keys = sobre(0.15) ? {} : { KeyW: true, ShiftLeft: correr, Space: along >= -salto && along < 0.4 };
            player.update(1 / 60);
            if (player.pos.y < -0.45) break;
          }
          player.keys = {};
          ok = player.grounded && Math.abs(player.pos.y - b.top) < 0.1 && player.pos.x > b.x0 - 0.3 && player.pos.x < b.x1 + 0.3 && player.pos.z > b.z0 - 0.3 && player.pos.z < b.z1 + 0.3;
        }
        if (!ok) fallan.push(`${i}:${b.type || 'fijo'}(${d.toFixed(1)}m, sube ${(b.top - a.top).toFixed(1)})`);
      }
      log.push(`salto: plataformas=${lista.length} puntos=${parkour.course.checkpoints.length - 1} imposibles=${fallan.join(',') || 'ninguno'} longitud=${lista.slice(1).reduce((s, p, i) => s + Math.hypot((p.x0 + p.x1 - lista[i].x0 - lista[i].x1) / 2, (p.z0 + p.z1 - lista[i].z0 - lista[i].z1) / 2), 0).toFixed(0)} m móviles=${parkour.course.moving.length} hundibles=${parkour.course.sinking.length}`);
      player.teleport(183, 0.35, 99.5, -Math.PI / 2);
      player.keys = { KeyW: true };
      for (let f = 0; f < 170; f++) player.update(1 / 60);
      player.keys = {};
      log.push(`escalera: desde la puerta sube a y=${player.pos.y.toFixed(2)} x=${player.pos.x.toFixed(1)}`);
      // péndulo: al caer encima se balancea, y quien está quieto se mantiene sobre ella
      parkour.reset();
      const pl1 = lista[3].body;
      player.teleport(pl1.x, 3.9, pl1.z, -Math.PI / 2);
      player.vel.set(3, -3, 0); player.grounded = false;
      enterZone(parkour.zone);
      let lejosMax = 0, bajo = 0;
      for (let f = 0; f < 240; f++) {
        parkour.update(1 / 60);
        player.update(1 / 60);
        lejosMax = Math.max(lejosMax, Math.abs(pl1.o.x));
        bajo = Math.min(bajo, pl1.o.y);
      }
      log.push(`péndulo: colgadas=${parkour.bodies.length} vaivén=${lejosMax.toFixed(2)} m hundimiento=${bajo.toFixed(2)} m sigue encima=${parkour.on(lista[3], player.pos)}`);
      parkour.reset();
      // caer: la cabeza te come y vuelves al punto
      parkour.cp = 2;
      player.teleport(230, -0.6, 115, 0); player.updateCamera(1, 0); enterZone(parkour.zone);
      const cae = parkour.fallen();
      startDevour();
      for (let i = 0; i < 100 && state.devour; i++) updateDevour(0.05);
      log.push(`caída: detectada=${cae} come=${!state.devour} vuelve al punto 2=${Math.abs(player.pos.x - parkour.course.checkpoints[2].x) < 0.01} vivo=${!state.over}`);
      log.push('partida OK');
    } catch (e) { log.push('FALLA partida: ' + e.stack); }
    document.getElementById('selftest').textContent += '\n' + log.join('\n') + '\nFIN2';
  }
};

// ?test : comprueba puertas, cintas y nado con la física real
GAME.selfTest = function () {
  const { player, world, tapes, physics } = GAME.debug;
  const out = [];
  const run = (frames, keys) => {
    player.keys = keys;
    for (let i = 0; i < frames; i++) player.update(1 / 60);
    player.keys = {};
  };
  for (const d of world.doors) {
    for (const dir of [1, -1]) {
      const start = d.at - dir * 2.2;
      const [x, z] = d.axis === 'x' ? [start, d.c] : [d.c, start];
      let y = physics.ground(x, z, 0.34, 1.0);
      if (y < -1.45) y = -1.47;
      // yaw 0 mira a -z
      const yaw = d.axis === 'x' ? (dir > 0 ? -Math.PI / 2 : Math.PI / 2) : (dir > 0 ? Math.PI : 0);
      const stuckAtStart = physics.blocked(x, z, 0.34, y + 0.02, y + 1.7);
      player.teleport(x, y, z, yaw);
      run(240, { KeyW: true });
      const p = d.axis === 'x' ? player.pos.x : player.pos.z;
      const ok = !stuckAtStart && (p - d.at) * dir > 1.2;
      if (!ok) out.push(`FALLA puerta ${d.a}-${d.b} dir ${dir} pos ${player.pos.x.toFixed(1)},${player.pos.y.toFixed(2)},${player.pos.z.toFixed(1)}${stuckAtStart ? ' (inicio bloqueado)' : ''}`);
    }
  }
  for (const t of tapes) {
    const [x, y, z] = t.pos;
    if (physics.blocked(x, z, 0.1, y - 0.1, y + 0.1)) out.push(`FALLA cinta ${t.id + 1} dentro de un sólido`);
    const g = physics.ground(x, z, 0.3, y);
    if (y - g > 2.5 && g > -5) out.push(`AVISO cinta ${t.id + 1} muy alta sobre suelo ${g}`);
  }
  // desde cada puerta hay que poder adentrarse 7 m en las dos salas (a pie o nadando)
  const STEP = 0.5, R = 0.34;
  const floorAt = (x, z, from) => {
    const y = Math.max(-1.47, physics.ground(x, z, R, from + (from >= -0.05 ? 0.45 : Math.min(2.05, 0.55 - from))) /* mismos escalones que el jugador */);
    if (!physics.blocked(x, z, R, y + 0.05, y + 1.6)) return y;
    // al bajar de un bordillo el cuerpo sigue un instante a la altura anterior
    return y < from && !physics.blocked(x, z, R, from + 0.05, from + 1.6) ? from : null;
  };
  for (const d of world.doors) {
    for (const dir of [1, -1]) {
      const along = d.axis === 'x';
      const start = along ? [d.at, d.c] : [d.c, d.at];
      const y0 = Math.max(-1.47, physics.ground(start[0], start[1], R, 1.0));
      const queue = [[0, 0, y0]], seen = new Set(['0,0']);
      let deep = 0;
      while (queue.length && deep < 7) {
        const [i, j, y] = queue.shift();
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, b = j + dj, k = a + ',' + b;
          if (seen.has(k) || a < 0 || a * STEP > 12 || Math.abs(b * STEP) > 11) continue;
          const u = d.at + dir * a * STEP, v = d.c + b * STEP;
          const ny = floorAt(along ? u : v, along ? v : u, y);
          if (ny === null) continue;
          seen.add(k);
          queue.push([a, b, ny]);
          deep = Math.max(deep, a * STEP);
        }
      }
      if (deep < 7) out.push(`FALLA paso cerrado en ${dir > 0 ? d.b : d.a} desde la puerta ${d.a}-${d.b} (solo ${deep} m)`);
    }
  }
  // nado: caer a la fosa, bucear y salir
  player.teleport(136, 0.5, 110, 0);
  run(120, {});
  out.push(`nado: flota=${player.swimming} pies=${player.pos.y.toFixed(2)}`);
  run(180, { KeyC: true });
  out.push(`buceo: bajo=${player.under} pies=${player.pos.y.toFixed(2)} aire=${player.air.toFixed(1)}`);
  run(300, { Space: true });
  out.push(`ascenso: bajo=${player.under} pies=${player.pos.y.toFixed(2)}`);
  run(900, { KeyW: true });
  out.push(`salida del agua: nadando=${player.swimming} pos=${player.pos.x.toFixed(1)},${player.pos.y.toFixed(2)},${player.pos.z.toFixed(1)}`);
  console.log('SELFTEST\n' + out.join('\n'));
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = 'SELFTEST\n' + out.join('\n') + '\nFIN';
  document.body.appendChild(pre);
};
