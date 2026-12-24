// Appel à l'aide : ce que l'on sait vraiment, et la fiche « Urgence » (112, 114, où je suis), utilisable seul et hors réseau.
// Un appel resté en attente plus de dix minutes ne part plus tout seul : on demande.
export const OLD = 10 * 60_000;
const and = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`;
export const lasting = ms => ms < 60_000 ? `${Math.max(1, Math.round(ms / 10_000)) * 10} s` : ms < 3600_000 ? `${Math.floor(ms / 60_000)} min` : `${Math.floor(ms / 3600_000)} h ${String(Math.floor(ms / 60_000) % 60).padStart(2, '0')}`;
// Mon appel. « Parti » : le serveur l'a. « Reçu » : un téléphone l'a, pas forcément des yeux. Jamais plus que ce qu'on sait.
// `where` : le lieu que le groupe a de moi (null : aucun) ; `quiet` : ms depuis le dernier mot du serveur ; `off` : cet ami est hors ligne.
export function mine({ urgent, sos, name, online, now, alone, where, quiet = 0, off = () => false }) {
  const wait = urgent?.on ? now - urgent.at : 0, names = l => and((l ?? []).map(name).filter(Boolean));
  if (urgent?.on && urgent.late) return ['Ton appel n’est pas parti', `Il attend depuis ${lasting(wait)}. L’envoyer maintenant ? En cas de danger, appelle le 112.`, 'late'];
  if (urgent?.on) return [wait < 4000 ? 'Envoi de ton appel…' : 'Pas encore parti', wait < 4000 ? 'En cas de danger, appelle le 112.' : 'Je réessaie tout seul. N’attends pas : en cas de danger, appelle le 112.', 'wait'];
  if (urgent) return ['Arrêt en cours…', 'Le groupe voit peut-être encore ton appel.', 'stop'];
  const dark = quiet > 8000, far = where && (where.acc || where.ago > 60_000) && aged(where), call = 'En cas de danger, appelle le 112.';
  const place = where === null ? 'Le groupe ne sait pas où tu es. ' : far && !dark ? `Ta position pour le groupe : ${far}. ` : '';
  if (dark) return [names(sos?.coming) ? `${names(sos.coming)} ${sos.coming.map(name).filter(Boolean).length > 1 ? 'étaient' : 'était'} en route` : names(sos?.got) ? `Reçu par ${names(sos.got)}` : 'Appel parti', `Sans nouvelles du groupe depuis ${lasting(quiet)}. ${place}${call}`, 'dark'];
  const gone = names((sos?.coming ?? []).filter(off));
  if (names(sos?.coming)) return [`${names(sos.coming)} ${sos.coming.map(name).filter(Boolean).length > 1 ? 'arrivent' : 'arrive'}`, `${gone && `Hors ligne pour l’instant : ${gone}. `}${place}${call}`, 'coming'];
  if (names(sos?.got)) return [`Reçu par ${names(sos.got)}`, `Reçu, mais peut-être pas encore vu. ${place}${call}`, 'got'];
  if (alone || !online) return ['Personne n’est connecté', `Tes amis verront l’appel à leur retour. ${place}${call}`, 'none'];
  return ['Appel parti', `Aucun téléphone ne l’a encore confirmé. ${place}${call}`, 'sent'];
}
// Où est la personne qui appelle : sa position en direct, sinon l'endroit de l'appel et son âge.
export const spotOf = p => p?.lat != null ? { lat: p.lat, lon: p.lon, ago: p.age ?? 0 } : p?.sos?.lat != null ? { lat: p.sos.lat, lon: p.sos.lon, ago: p.sos.ago ?? null, acc: p.sos.acc } : null;
export const aged = s => [s.acc && `à ${s.acc < 1000 ? s.acc + ' m' : Math.round(s.acc / 1000) + ' km'} près`, s.ago > 30_000 && `il y a ${lasting(s.ago)}`].filter(Boolean).join(', ');
export const figures = s => `${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}`;

let where = () => null, timer;
const $ = id => document.getElementById(id);
function paint() {
  const s = where(), t = s ? figures(s) : 'Position inconnue', d = s && Date.now() - s.at, sms = 'sms:114?&body=' + encodeURIComponent(`J’ai besoin d’aide.${s ? ` Ma position : ${t}` : ''}`);
  if ($('urgWhere').textContent !== t) $('urgWhere').textContent = t;
  $('urgAge').textContent = !s ? 'Ton téléphone n’a pas encore donné ta position. Décris ce que tu vois autour de toi.' : [s.acc && `À ${s.acc < 1000 ? Math.round(s.acc) + ' m' : Math.round(s.acc / 1000) + ' km'} près`, d < 10_000 ? 'à l’instant' : `il y a ${lasting(d)}`].filter(Boolean).join(', ') + (d > 60_000 ? '. Tu as peut-être bougé depuis.' : '');
  $('urgCopy').hidden = !s; if ($('urgSms').getAttribute('href') !== sms) $('urgSms').setAttribute('href', sms);
}
export function openUrgence(spot, note = '') {
  where = spot; $('urgNote').textContent = note; $('urgNote').hidden = !note; $('urgCopy').textContent = 'Copier ma position'; paint();
  if (!$('urgence').open) $('urgence').showModal();
  clearInterval(timer); timer = setInterval(() => $('urgence').open ? paint() : clearInterval(timer), 1000);
}
if (globalThis.document && $('urgCopy')) $('urgCopy').addEventListener('click', async () => {
  const s = where(); if (!s) return;
  try { await navigator.clipboard.writeText(figures(s)); $('urgCopy').textContent = 'Position copiée'; } catch { $('urgCopy').textContent = 'Copie impossible, lis les chiffres'; getSelection().selectAllChildren($('urgWhere')); }
});
