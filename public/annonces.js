// File des annonces à l'écran : une seule à la fois, la plus grave d'abord ; aucune n'efface le bouton d'une autre.
const RANK = { aide: 0, danger: 1, far: 2, lost: 2 }; // le reste, 3, ou 2 dès qu'il porte un bouton
const STALE = 15_000, KEEP = 2; // au-delà, une nouvelle en attente n'en est plus une
export class Announcements {
  // show(annonce ou null, vrai si elle en remplace une autre sous le doigt)
  constructor(show, now = () => performance.now()) { this.show = show; this.clock = now; this.now = null; this.wait = []; }
  // still : faux si ce n'est plus vrai, ou un texte pour rafraîchir le détail. mine : réponse à un appui, attendue tout de suite.
  push({ text, type, more, still, mine, role }) { // role : mon rôle dans le groupe change, cela passe devant les nouvelles
    const n = this.clock(), i = { text, type, more, still, mine, acts: [], rank: RANK[type] ?? (role ? 2 : 3), born: n, left: type === 'back' ? 3500 : 7000 };
    this.wait = this.wait.filter(w => w.text !== text || w.more !== more);
    if (this.now && !this.true(this.now)) this.end();
    this.place(i); return i;
  }
  true(i) { const s = i.still?.(); if (s === false) return false; if (typeof s === 'string') i.more = s; return true; }
  place(i) {
    const c = this.now, n = this.clock(), same = c?.text === i.text && c.type === i.type;
    if (!c || same || i.rank < c.rank || (i.mine && c.rank > 1) || (i.rank === 1 && c.rank === 1)) {
      if (c) { this.end(); // une simple nouvelle déjà lue ne revient pas
        if (!same && (!c.mine || c.acts.length) && c.left > 1000 && (c.rank < 3 || n - c.at < 1500)) { c.left = Math.max(3000, c.left); this.wait.unshift(c); } }
      this.start(i, !!c);
    } else {
      if (i.rank > 2) i.left = Math.min(i.left, 4000);
      this.wait.push(i);
      if (i.rank === c.rank) this.arm(Math.max(0, Math.min(c.left, c.rank < 3 ? 4000 : 2500) - (n - c.at))); // on ne fait pas trop attendre la suivante
    }
    this.wait = this.wait.sort((a, b) => a.rank - b.rank).slice(0, KEEP); // tri stable : à rang égal, l'ordre d'arrivée
  }
  start(i, swap) { this.now = i; i.at = this.clock(); this.arm(i.left); this.show(i, swap); }
  arm(ms) { clearTimeout(this.timer); this.timer = setTimeout(() => this.next(), ms); }
  end() { clearTimeout(this.timer); const c = this.now; this.now = null; if (c) c.left -= this.clock() - c.at; }
  next() {
    const swap = !!this.now; this.end();
    for (let i; (i = this.wait.shift());) if (this.clock() - i.born < STALE && this.true(i)) return this.start(i, swap);
    this.show(null);
  }
  // Un bouton ajouté compte : l'annonce passe devant les simples nouvelles.
  act(i, a) {
    i.acts.push(a); const up = i.rank > 2; if (up) i.rank = 2;
    if (this.now === i) return this.show(i, false);
    if (up || !this.wait.includes(i)) { this.wait = this.wait.filter(w => w !== i); this.place(i); }
  }
  drop(f) { this.wait = this.wait.filter(i => !f(i)); if (this.now && f(this.now)) this.next(); }
}
