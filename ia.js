// Copilote : les demandes que la liste de assistant.js ne connaît pas partent vers une IA.
// N'importe quel service compatible « chat/completions » convient. Sans clé, le copilote reste sur sa liste.
const ACTIONS = ['none', 'go', 'eta', 'time', 'where', 'status', 'clear', 'stop', 'hazard', 'say', 'view', 'sos'];
const KINDS = { stop: ['essence', 'cafe', 'manger', 'toilettes'], hazard: ['controle', 'accident', 'objet', 'bouchon', 'travaux', 'glisse'], say: ['essence', 'pause', 'attendez', 'ok', 'devant', 'merci'], view: ['me', 'all'] };
const RULES = `Tu es le copilote vocal d'une application GPS française pour rouler à plusieurs. Tu parles à quelqu'un qui conduit.
Réponds en français simple, chaleureux, en une ou deux phrases courtes (35 mots au plus), sans liste, sans emoji, sans mise en forme : ta réponse est lue à voix haute.
Tu peux répondre aux petites questions générales, raconter une blague, proposer un jeu de route, expliquer un lieu ou une règle de conduite.
Tu n'as pas accès à internet : pour la météo, l'actualité, les prix, les horaires, le trafic ou l'emplacement d'un commerce, dis simplement que tu ne l'as pas, sans jamais inventer.
Ne donne jamais de conseil dangereux ou illégal au volant. En cas de blessé ou de danger, conseille d'appeler le 112.
Si la phrase ressemble à du bruit ou à une conversation entre passagers, réponds seulement « Je n'ai pas compris. ».
Réponds uniquement par un objet JSON : {"dire": "ta réponse", "faire": "none"}.
« faire » vaut autre chose que "none" seulement si la personne le demande clairement :
"go" change la destination (ajoute "lieu" : le nom ou l'adresse demandés, rien d'inventé), "clear" retire la destination, "eta" donne le temps restant, "time" l'heure, "where" situe une personne du groupe (ajoute "lieu" : son prénom), "status" dit si le groupe est au complet,
"stop" propose un arrêt (ajoute "k" : essence, cafe, manger ou toilettes), "hazard" signale un danger (k : controle, accident, objet, bouchon, travaux ou glisse : gravillons, gasoil, boue, verglas), "say" envoie un message au groupe (k : essence, pause, attendez, ok, devant ou merci), "view" change la vue (k : me ou all), "sos" pour un appel à l'aide.`;
const line = (v, n) => String(v ?? '').replace(/[\p{C}<>{}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

// Ce que renvoie l'IA n'est jamais cru sur parole : on ne garde que des actions et des mots connus.
export function tidy(raw) {
  let o; try { o = JSON.parse(String(raw).replace(/^[^{]*/, '').replace(/[^}]*$/, '')); } catch { return null; }
  if (!o || typeof o !== 'object') return null;
  let act = ACTIONS.includes(o.faire) ? o.faire : 'none'; const k = KINDS[act]?.includes(o.k) ? o.k : null, place = line(o.lieu, 100);
  if ((KINDS[act] && !k) || (['go', 'where'].includes(act) && place.length < 2)) act = 'none';
  const said = line(String(o.dire ?? '').replace(/[*_#`]/g, ''), 320);
  if (!said && act === 'none') return null;
  return { said, act, ...(act !== 'none' && k && { k }), ...(['go', 'where'].includes(act) && { place }) };
}
// Le service se devine à la clé : celles de Groq commencent par « gsk_ », sinon Mistral. IA_URL et IA_MODELE permettent d'en choisir un autre.
// L'offre gratuite de Groq compte ses limites par modèle : quand l'un est épuisé, on passe au suivant.
const GROQ = { url: 'https://api.groq.com/openai/v1/chat/completions', model: 'openai/gpt-oss-120b,openai/gpt-oss-20b,qwen/qwen3.8-27b', extra: m => ({ max_tokens: 700, reasoning_effort: m.startsWith('qwen') ? 'none' : 'low' }) }; // ces modèles réfléchissent avant de répondre : il leur faut de la marge
const MISTRAL = { url: 'https://api.mistral.ai/v1/chat/completions', model: 'mistral-small-latest', extra: () => ({}) };
export function copilot({ key = process.env.IA_CLE?.trim(), url = process.env.IA_URL, model = process.env.IA_MODELE, perDay = 1500, ask = fetch } = {}) {
  let day = 0, used = 0;
  const on = !!key, by = key?.startsWith('gsk_') ? GROQ : MISTRAL, extra = url ? () => ({}) : by.extra, spent = new Map(); url ||= by.url; const models = (model || by.model).split(',');
  return {
    on,
    async answer(b) {
      if (!on) return { why: 'off' };
      const q = line(b.q, 300); if (!q) return { why: 'vide' };
      const today = Math.floor(Date.now() / 864e5); if (today !== day) { day = today; used = 0; }
      if (++used > perDay) return { why: 'slow' };
      const past = (Array.isArray(b.past) ? b.past : []).slice(-3).flatMap(p => [{ role: 'user', content: line(p?.q, 300) }, { role: 'assistant', content: JSON.stringify({ dire: line(p?.a, 320), faire: 'none' }) }]).filter(m => m.content);
      const trip = [b.dest && `destination : ${line(b.dest, 80)}`, b.left && `reste : ${line(b.left, 40)}`, b.hour && `heure : ${line(b.hour, 40)}`, Number.isInteger(b.n) && `personnes dans le groupe : ${b.n}`].filter(Boolean).join(' ; ');
      const free = models.filter(m => !(spent.get(m) > Date.now())); let r;
      for (const model of free.length ? free : models.slice(0, 1)) {
        let now; try { now = await ask(url, { method: 'POST', signal: AbortSignal.timeout(6000), headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify({ model, temperature: .5, max_tokens: 200, ...extra(model), response_format: { type: 'json_object' }, messages: [{ role: 'system', content: RULES + (/^[\p{L} '’-]{2,16}$/u.test(b.me ?? '') ? `\nLa personne t'a donné le nom « ${b.me} ».` : '') + (trip ? `\nTrajet en cours, à titre d'information : ${trip}.` : '') }, ...past, { role: 'user', content: q }] }) });
        } catch (e) { console.error('ia', e.name); continue; } // trop lent ou injoignable : le modèle suivant
        if (now.status === 429) { const s = +now.headers?.get?.('retry-after'); spent.set(model, Date.now() + Math.min(s > 0 ? s : 60, 3600) * 1000); }
        if (now.ok || !r) r = now; // si tous échouent, c'est la première raison qui compte
        if (now.ok || now.status === 401) break;
      }
      if (!r) return { why: 'panne' };
      if (!r.ok) { console.error('ia', r.status); return { why: r.status === 429 ? 'slow' : r.status === 401 ? 'cle' : 'panne' }; }
      return tidy((await r.json()).choices?.[0]?.message?.content) ?? { why: 'panne' };
    },
  };
}
