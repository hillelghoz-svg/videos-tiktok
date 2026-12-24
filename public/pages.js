// Ce qui dépend des réglages du serveur : data-if="contact" ou data-if="!contact". Sans réponse, la page garde sa version la plus prudente.
fetch('api/infos', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(i => {
  if (!i) return;
  for (const e of document.querySelectorAll('[data-if]')) { const no = e.dataset.if[0] === '!', k = e.dataset.if.slice(no); e.hidden = !!i[k] === no; }
  if (i.owner) for (const e of document.querySelectorAll('[data-owner]')) e.textContent = i.owner;
  if (i.contact) for (const a of document.querySelectorAll('[data-contact]')) { a.textContent = i.contact; a.href = 'mailto:' + i.contact; }
}).catch(() => {});
