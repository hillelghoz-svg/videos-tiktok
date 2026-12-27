// Combien de monde, sans jamais savoir qui : des additions par jour, et rien d'autre. Ni adresse, ni compte, ni appareil, ni heure n'entrent ici.
export const WHAT = ['pages', 'cartes', 'groupes', 'entrees', 'pic'];
export const today = (at = Date.now()) => new Date(at).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); // 2026-12-26
export function tally(store) {
  let wait = new Map(), busy = null; // « jour quoi » -> nombre pas encore rangé
  let sums = null, reading = null; // totaux de la base lus une fois, puis tenus ici : regarder en direct ne réveille pas la base
  const recent = []; // [minute, visites] de la dernière heure, en mémoire seulement
  const up = (m, k, n) => m.set(k, k.endsWith(' pic') ? Math.max(m.get(k) ?? 0, n) : (m.get(k) ?? 0) + n);
  const minute = () => Math.floor(Date.now() / 60_000), old = () => { while (recent[0]?.[0] <= minute() - 60) recent.shift(); };
  const add = (key, n, most) => wait.set(key, most ? Math.max(wait.get(key) ?? 0, n) : (wait.get(key) ?? 0) + n);
  async function write() {
    const l = wait; wait = new Map(); if (!l.size) return;
    let s; try { s = await store(); } catch {}
    for (const [k, n] of l) { const [day, what] = k.split(' '); try { if (!s) throw 0; await s.count(day, what, n, what === 'pic'); } catch { add(k, n, what === 'pic'); } } // la base dort ou manque : on garde pour la prochaine fois
  }
  return {
    one(what) {
      const k = `${today()} ${what}`; add(k, 1); if (sums) up(sums, k, 1);
      if (what === 'pages') { old(); const m = minute(); if (recent.at(-1)?.[0] === m) recent.at(-1)[1]++; else recent.push([m, 1]); }
    },
    most(n) { const k = `${today()} pic`; add(k, n, true); if (sums) up(sums, k, n); }, // le plus de téléphones reliés au même moment
    get size() { return [...wait.values()].reduce((a, n) => a + n, 0); },
    // Pour la page « visites » : les trente derniers jours et la dernière heure. `full` : faux si la base ne répond pas, on n'a alors que ce qui n'est pas encore rangé.
    async live() {
      if (!sums) await (reading ??= (async () => { try { const s = await store(); if (!s) return; await this.save(); await busy; const m = new Map(), l = await s.days(today(Date.now() - 29 * 864e5)); for (const { day, ...n } of l) for (const k in n) m.set(`${day} ${k}`, Number(n[k])); for (const [k, n] of wait) up(m, k, n); sums = m; } catch {} })().finally(() => { reading = null; }));
      old(); const by = new Map(), from = today(Date.now() - 29 * 864e5), m = minute(), last = n => recent.reduce((a, x) => a + (x[0] > m - n ? x[1] : 0), 0);
      for (const [k, n] of sums ?? wait) { const [day, what] = k.split(' '); if (day < from) continue; if (!by.has(day)) by.set(day, { day }); by.get(day)[what] = n; }
      if (!by.has(today())) by.set(today(), { day: today() });
      return { days: [...by.values()].sort((a, b) => (a.day < b.day ? 1 : -1)), five: last(5), hour: last(60), full: !!sums };
    },
    save: () => busy ??= write().finally(() => { busy = null; }),
  };
}
