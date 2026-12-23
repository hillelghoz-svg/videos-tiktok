// Calculs purs, sans affichage : distances et détection de ceux qui décrochent.
export const STALE_MS = 30_000;

export function metres(a, b) {
  const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function km(m) {
  return m < 1000 ? `${Math.round(m / 10) * 10} m`.replace('1000 m', '1,0 km') : `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`;
}
export const live = p => p.online && p.lat != null && p.age < STALE_MS;

// Compare deux instants et dit ce qui vient de changer.
// `status` garde l'état de chacun : ok | far | lost. On ne redevient « ok » qu'à 80 %
// de la limite, sinon quelqu'un pile à la limite déclencherait des alertes en boucle.
export function watch(status, state) {
  const lead = state.members.find(p => p.id === state.lead), out = [];
  const sameLead = status.lead === state.lead, sameLimit = status.limit === state.limit;
  status.lead = state.lead; status.limit = state.limit;
  for (const p of state.members) {
    const was = status.get(p.id);
    let now = was ?? 'ok', d = null;
    if (p.lat == null) continue;
    if (!live(p)) now = 'lost';
    else if (p.id === state.lead) now = 'ok';
    else if (lead && live(lead)) {
      d = metres(p, lead);
      now = d > state.limit ? 'far' : was === 'far' && sameLimit && d > state.limit * .8 ? 'far' : 'ok';
    } else if (was === 'lost') now = 'ok';
    // Changement de chef : personne n'a « rattrapé » personne, on n'annonce rien.
    if (now === 'ok' && was === 'far' && !sameLead) { status.set(p.id, now); continue; }
    if (now !== (was ?? 'ok')) out.push({ id: p.id, name: p.name, type: now === 'ok' ? 'back' : now, was, d });
    status.set(p.id, now);
  }
  for (const id of status.keys()) if (!state.members.some(p => p.id === id)) status.delete(id);
  return out;
}
