// Essai du micro avant de partir : quel micro sert vraiment (casque, guidon, téléphone), et ce que les autres entendront.
// Trois secondes gardées dans la page, réécoutées puis oubliées ; rien ne part vers le serveur.
import { Talk } from './talk.js';
import { open } from './salon.js';
const $ = id => document.getElementById(id), KEY = 'micro', wait = ms => new Promise(r => setTimeout(r, ms));
export const chosen = () => { try { Talk.mic = localStorage.getItem(KEY) || null; if (Talk.mic === 'non') Talk.mic = null; } catch {} };
// ctx : le son, ouvert par l'appui. busy : pourquoi ce n'est pas le moment, ou rien. mode, quiet : type de son, copilote en pause.
export function tryMic({ ctx, busy, mode, quiet }) {
  let on = false; const note = t => { $('micNote').textContent = t; };
  const list = async () => {
    const all = (await navigator.mediaDevices.enumerateDevices().catch(() => [])).filter(d => d.kind === 'audioinput' && d.label && !['default', 'communications'].includes(d.deviceId));
    const box = $('micList'); box.hidden = all.length < 2; if (box.hidden) return;
    box.replaceChildren(...[{ deviceId: '', label: 'Automatique' }, ...all].map(d => { const b = document.createElement('button'); b.type = 'button'; b.textContent = d.label; b.setAttribute('aria-pressed', (Talk.mic ?? '') === d.deviceId);
      b.addEventListener('click', () => { if (on) return; try { localStorage.setItem(KEY, d.deviceId); } catch {} Talk.mic = d.deviceId || null; for (const x of box.children) x.setAttribute('aria-pressed', x === b); note('C’est noté. Essaie-le pour vérifier.'); }); return b; }));
  };
  $('micTry').addEventListener('click', async () => {
    if (on) return; const why = busy(); if (why) return note(why);
    const c = ctx(); if (!c || !navigator.mediaDevices) return note('Micro indisponible sur ce téléphone.');
    on = true; quiet(true); mode('play-and-record'); note('J’ouvre le micro…');
    const parts = [], t = new Talk(c, b => parts.push(open(b)));
    try {
      await t.start(); const track = t.stream.getAudioTracks()[0], name = track.label || 'celui du téléphone', other = Talk.mic && track.getSettings().deviceId !== Talk.mic;
      note('Parle, je t’écoute 3 secondes…'); for (let i = 0; i < 50 && parts.length < 30; i++) await wait(100);
      t.stop(); mode('playback'); await list();
      const f = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0, top = 0; for (const p of parts) { f.set(p, at); at += p.length; top = Math.max(top, Math.sqrt(p.reduce((n, x) => n + x * x, 0) / p.length)); }
      const said = `${other ? 'Le micro choisi n’est pas branché. ' : ''}Micro utilisé : ${name}.`;
      if (top < .012) note(`${said} Je n’entends presque rien : rapproche-le${$('micList').hidden ? '' : ', ou choisis-en un autre'}.`); // sous ce niveau, le salon ne laisse rien passer
      else { note(`${said} Voilà ce que tes amis entendront.`); const b = c.createBuffer(1, f.length, 16000), s = c.createBufferSource(); b.getChannelData(0).set(f); s.buffer = b; s.connect(c.destination); s.start(); await Promise.race([new Promise(r => { s.onended = r; }), wait(5000)]); }
    } catch (e) { console.warn('micro', e.name); note('Micro refusé. Autorise-le dans les réglages du navigateur.'); }
    t.stop(); mode('playback'); on = false; quiet(false);
  });
}
