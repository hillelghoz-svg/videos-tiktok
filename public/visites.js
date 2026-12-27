// Visites en direct. La clé de modération sert une fois ; ce téléphone garde un laissez-passer qui ne montre que ces nombres.
const $ = id => document.getElementById(id), n = v => (v ?? 0).toLocaleString('fr-FR'), el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };
const keep = v => { try { v ? localStorage.setItem('visites', v) : localStorage.removeItem('visites'); } catch {} };
let pass = ''; try { pass = localStorage.getItem('visites') ?? ''; } catch {}
let timer = 0, turn = 0;
const door = text => { pass = ''; $('board').hidden = true; $('door').hidden = false; $('state').textContent = text; };
async function look() {
  clearTimeout(timer); if (!pass || document.hidden) return; const mine = ++turn; let wait = 5000;
  try {
    const r = await fetch('api/visites', { cache: 'no-store', headers: { authorization: 'Bearer ' + pass }, signal: AbortSignal.timeout?.(10_000) }); if (mine !== turn) return;
    if (r.status === 401) { keep(''); return door('Clé refusée.'); }
    if (r.status === 429 && $('board').hidden) return door('Trop d’essais. Attends un moment.');
    if (!r.ok) throw r.status; const d = await r.json(); if (mine !== turn) return; if (d.pass) keep(pass = d.pass); paint(d);
  } catch { if (mine !== turn) return; wait = 15_000; $('live').classList.add('off'); $('live').textContent = 'Pas de réponse, nouvel essai…'; if ($('board').hidden) $('state').textContent = 'Le serveur ne répond pas, nouvel essai…'; }
  timer = setTimeout(look, wait);
}
function paint(d) {
  $('door').hidden = true; $('board').hidden = false; $('state').textContent = d.full ? '' : 'Les anciens totaux ne sont pas encore chargés.';
  const [now] = d.days, before = new Date(now.day + 'T12:00Z'); before.setUTCDate(before.getUTCDate() - 1); const eve = before.toISOString().slice(0, 10);
  for (const [k, v] of Object.entries({ today: now.pages, online: d.online, groups: d.groups, five: d.five, hour: d.hour, yesterday: d.days.find(x => x.day === eve)?.pages, month: d.days.reduce((a, x) => a + (x.pages ?? 0), 0) })) if ($(k).textContent !== n(v)) $(k).textContent = n(v);
  $('live').classList.remove('off'); $('live').textContent = `En direct, ${new Date().toLocaleTimeString('fr-FR')}`;
  $('dayList').replaceChildren(...d.days.map(x => { const r = el('tr', ''), h = el('th', new Date(x.day + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })); h.scope = 'row'; r.append(h, ...['pages', 'cartes', 'groupes'].map(k => el('td', n(x[k])))); return r; }));
}
document.addEventListener('visibilitychange', look);
$('door').addEventListener('submit', e => { e.preventDefault(); pass = $('key').value.trim(); $('key').value = ''; if (pass) { $('state').textContent = 'Chargement…'; look(); } });
$('forget').addEventListener('click', () => { keep(''); clearTimeout(timer); turn++; door('Cet appareil est oublié.'); });
// En appli sur l'écran d'accueil : un appui ouvre directement les nombres.
let ask = null; const alone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; $('put').hidden = alone;
if (/iPhone|iPad/.test(navigator.userAgent)) $('how').textContent = 'Dans Safari : Partager, puis « Sur l’écran d’accueil ». La clé sera demandée une fois dans l’appli.';
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('install').hidden = false; $('how').textContent = 'Un appui sur l’icône ouvrira directement cette page.'; });
$('install').addEventListener('click', async () => { const a = ask; if (!a) return; ask = null; $('install').hidden = true; a.prompt(); if ((await a.userChoice).outcome !== 'accepted') $('how').textContent = 'Dans ton navigateur : menu, puis « Ajouter à l’écran d’accueil ».'; });
addEventListener('appinstalled', () => { $('put').hidden = true; $('state').textContent = 'Installée : cherche l’icône « Visites » sur ton téléphone.'; });
pass ? look() : door('');
