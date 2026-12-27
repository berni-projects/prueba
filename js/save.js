// Partidas guardadas y ajustes, en el almacenamiento local del navegador.
window.GAME = window.GAME || {};

GAME.Saves = class {
  constructor(prefix) { this.prefix = prefix; }

  get(key) {
    try { return JSON.parse(localStorage.getItem(this.prefix + key)); } catch (e) { return null; }
  }

  set(key, value) {
    try { localStorage.setItem(this.prefix + key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  // una partida de otra versión o estropeada cuenta como ranura vacía
  read(slot) {
    const d = this.get('slot.' + slot);
    return d && d.v === 1 && Array.isArray(d.pos) && Array.isArray(d.tapes) && d.bot ? d : null;
  }

  write(slot, data) { return this.set('slot.' + slot, data); }
  remove(slot) { try { localStorage.removeItem(this.prefix + 'slot.' + slot); } catch (e) { /* sin almacenamiento */ } }

  latest() {
    let best = null;
    for (const slot of GAME.Saves.SLOTS) {
      const d = this.read(slot);
      if (d && (!best || d.date > best.data.date)) best = { slot, data: d };
    }
    return best;
  }

  clear() {
    GAME.Saves.SLOTS.forEach(s => this.remove(s));
    try { localStorage.removeItem(this.prefix + 'settings'); } catch (e) { /* sin almacenamiento */ }
  }
};

GAME.Saves.SLOTS = ['auto', '1', '2', '3'];
