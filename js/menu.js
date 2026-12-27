// Menú principal, pausa, final de cinta y paneles (partidas, opciones, controles).
window.GAME = window.GAME || {};

GAME.Menu = class {
  // modos: title (portada), ready (lista para empezar), pause, end
  constructor(saves, on) {
    this.saves = saves;
    this.on = on;
    this.mode = 'title';
    this.panel = null;
    this.intent = 'load';
    this.ready = 'Empezar';
    const $ = (id) => document.getElementById(id);
    this.$ = $;
    this.root = $('menu');
    this.buttons = Object.fromEntries([...this.root.querySelectorAll('[data-act]')].map(b => [b.dataset.act, b]));

    $('start').onclick = () => on.primary(this.mode);
    this.buttons.new.onclick = () => {
      if (this.saves.latest()) this.confirm(this.buttons.new, () => on.newGame());
      else on.newGame();
    };
    this.buttons.save.onclick = () => this.open('slots', 'save');
    this.buttons.load.onclick = () => this.open('slots', 'load');
    this.buttons.options.onclick = () => this.open('options');
    this.buttons.controls.onclick = () => this.open('controls');
    this.buttons.quit.onclick = () => this.confirm(this.buttons.quit, () => on.quit());
    $('panel-close').onclick = () => this.open(null);
    $('opt-full').onclick = () => {
      const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
      if (p && p.catch) p.catch(() => {});
    };
    this.root.addEventListener('click', (e) => { if (e.target.closest('button')) on.sound(); });

    addEventListener('keydown', (e) => {
      if (this.root.classList.contains('hidden')) return;
      if (e.code === 'Escape' && this.panel) { this.open(null); return; }
      if (e.code !== 'ArrowDown' && e.code !== 'ArrowUp') return;
      if (document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName)) return;
      const list = [...this.root.querySelectorAll(this.panel ? '#panel button' : '#items button')].filter(b => b.offsetParent && !b.disabled);
      if (!list.length) return;
      e.preventDefault();
      const i = list.indexOf(document.activeElement), d = e.code === 'ArrowDown' ? 1 : -1;
      list[i < 0 ? 0 : (i + d + list.length) % list.length].focus();
    });
  }

  // los botones destructivos piden una segunda pulsación
  confirm(button, action) {
    if (button.dataset.armed) { this.disarm(button); action(); return; }
    button.dataset.armed = button.textContent;
    button.textContent = '¿Seguro? Pulsa otra vez';
    button.timer = setTimeout(() => this.disarm(button), 3500);
  }

  disarm(button) {
    if (!button.dataset.armed) return;
    clearTimeout(button.timer);
    button.textContent = button.dataset.armed;
    delete button.dataset.armed;
  }

  show(mode, status) {
    this.mode = mode;
    this.root.className = mode;
    if (status !== undefined) this.$('status').textContent = status;
    this.open(null);
    this.refresh();
  }

  hide() {
    if (document.activeElement) document.activeElement.blur();
    this.root.classList.add('hidden');
  }

  refresh() {
    const b = this.buttons, latest = this.saves.latest(), m = this.mode;
    Object.values(b).forEach(x => this.disarm(x));
    this.$('start').textContent = {
      title: latest ? 'Continuar' : 'Nueva partida',
      ready: this.ready,
      pause: 'Reanudar',
      end: latest ? 'Cargar último guardado' : 'Nueva partida'
    }[m];
    b.new.classList.toggle('hidden', !latest || m === 'pause' || m === 'ready');
    b.save.classList.toggle('hidden', m !== 'pause');
    b.load.classList.toggle('hidden', !latest);
    b.quit.classList.toggle('hidden', m === 'title');
  }

  open(panel, intent) {
    this.panel = panel;
    const el = this.$('panel');
    el.classList.toggle('hidden', !panel);
    if (!panel) return;
    if (intent) this.intent = intent;
    el.querySelectorAll('section').forEach(s => s.classList.toggle('hidden', s.dataset.p !== panel));
    this.$('panel-title').textContent = panel === 'slots' ? (this.intent === 'save' ? 'Guardar partida' : 'Cargar partida')
      : panel === 'options' ? 'Opciones' : 'Controles';
    if (panel === 'slots') { this.note(''); this.renderSlots(); }
  }

  note(text) { this.$('slot-note').textContent = text; }

  renderSlots() {
    const box = this.$('slots'), saving = this.intent === 'save';
    const make = (tag, cls, text) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    };
    box.textContent = '';
    for (const slot of GAME.Saves.SLOTS) {
      if (saving && slot === 'auto') continue;
      const d = this.saves.read(slot);
      const card = make('div', 'slot' + (d ? '' : ' empty'));
      const thumb = make('div', 'thumb');
      if (d && /^data:image\/jpeg;base64,/.test(d.thumb)) thumb.style.backgroundImage = `url("${d.thumb}")`;
      else thumb.textContent = 'SIN SEÑAL';
      const info = make('div', 'info');
      info.append(make('b', '', slot === 'auto' ? 'Autoguardado' : 'Cinta ' + slot));
      if (d) {
        const when = new Date(d.date).toLocaleString('es', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        info.append(make('span', '', d.zoneName), make('span', 'dim', `Cintas ${d.tapes.length}/${d.total} · ${d.clock}`), make('span', 'dim', when));
      } else info.append(make('span', 'dim', 'Ranura vacía'));
      const actions = make('div', 'actions');
      if (saving) {
        const go = make('button', '', d ? 'Sobrescribir' : 'Guardar');
        const run = () => {
          const r = this.on.save(slot);
          this.renderSlots();
          this.note(r.msg);
          this.refresh();
        };
        go.onclick = () => (d ? this.confirm(go, run) : run());
        actions.append(go);
      } else if (d) {
        const go = make('button', '', 'Cargar');
        go.onclick = () => this.on.load(slot);
        actions.append(go);
      }
      if (d) {
        const del = make('button', 'del', 'Borrar');
        del.onclick = () => this.confirm(del, () => { this.saves.remove(slot); this.renderSlots(); this.refresh(); });
        actions.append(del);
      }
      card.append(thumb, info, actions);
      box.append(card);
    }
  }
};
