// Billet : ce que chaque téléphone garde pour retrouver son groupe quand le serveur redémarre.
// Signé par le serveur, propre à une personne, sans position ni message. Rien n'est écrit en base.
import { createHash, createHmac, hkdfSync, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { muted } from './respect.js';
export const SHARED = ['limit', 'dest', 'meet', 'closed', 'outing', 'until', 'helper', 'tail']; // réglages du groupe portés par le billet
export const mark = token => createHash('sha256').update(String(token)).digest('base64url').slice(0, 8); // reconnaît le jeton d'une personne retirée, sans le donner aux autres
export function tickets(secret) {
  // Sans base, la clé change à chaque démarrage : aucun billet d'avant n'est accepté.
  const key = secret ? Buffer.from(hkdfSync('sha256', secret, '', 'rallypote-billet', 32)) : randomBytes(32), here = randomUUID().slice(0, 8);
  const sign = s => createHmac('sha256', key).update(s).digest();
  return {
    // Même contenu, même texte : on ne renvoie un billet que s'il a changé.
    content(g, p) {
      const set = {}; for (const k of SHARED) if (g[k] != null) set[k] = g[k];
      return JSON.stringify({ code: g.code, num: g.num, turn: g.turn || undefined, out: g.out?.size ? [...g.out].slice(-10) : undefined, id: p.id, token: p.token, name: p.name, car: p.car, model: p.model ?? undefined, paint: p.paint ?? undefined, color: p.color, skin: p.skin, lead: g.lead === p.id, led: g.led, was: g.deputy ?? undefined, ride: p.ride ?? undefined, mute: muted(g, p) || undefined, setAt: g.setAt, born: g.born, set, by: here });
    },
    issue(content) { const s = Buffer.from(content).toString('base64url'); return `${s}.${sign(s).toString('base64url')}`; },
    // Seulement un billet d'un démarrage précédent (`by`) : un groupe terminé aujourd'hui ne renaît pas. `any` : groupe vide effacé faute de place.
    read(v, code, any) {
      if (typeof v !== 'string' || v.length > 1800) return null;
      const [s, m] = v.split('.'), mac = Buffer.from(m ?? '', 'base64url'), good = sign(s);
      if (mac.length !== good.length || !timingSafeEqual(mac, good)) return null;
      const t = JSON.parse(Buffer.from(s, 'base64url').toString());
      return (any || t.by !== here) && t.code === code && t.set.until > Date.now() ? t : null;
    },
  };
}
