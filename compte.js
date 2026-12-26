// Combien de monde, sans jamais savoir qui : des additions par jour, et rien d'autre. Ni adresse, ni compte, ni appareil, ni heure n'entrent ici.
export const WHAT = ['pages', 'cartes', 'groupes', 'entrees', 'pic'];
export const today = (at = Date.now()) => new Date(at).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); // 2026-12-26
export function tally(store) {
  let wait = new Map(), busy = null; // « jour quoi » -> nombre pas encore rangé
  const add = (key, n, most) => wait.set(key, most ? Math.max(wait.get(key) ?? 0, n) : (wait.get(key) ?? 0) + n);
  async function write() {
    const l = wait; wait = new Map(); if (!l.size) return;
    let s; try { s = await store(); } catch {}
    for (const [k, n] of l) { const [day, what] = k.split(' '); try { if (!s) throw 0; await s.count(day, what, n, what === 'pic'); } catch { add(k, n, what === 'pic'); } } // la base dort ou manque : on garde pour la prochaine fois
  }
  return {
    one(what) { add(`${today()} ${what}`, 1); },
    most(n) { add(`${today()} pic`, n, true); }, // le plus de téléphones reliés au même moment
    get size() { return [...wait.values()].reduce((a, n) => a + n, 0); },
    save: () => busy ??= write().finally(() => { busy = null; }),
  };
}
