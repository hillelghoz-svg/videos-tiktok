// L'accord : demandé une seule fois, avant la première demande de position, seul ou en groupe.
// Sur l'écran d'invitation, c'est « Rejoindre » qui vaut accord : le texte est juste en dessous.
const KEY = 'accord', VERSION = '1', $ = id => document.getElementById(id);
let given = false, asking = null; // given : si le téléphone refuse de garder les réglages, au moins pour cette fois
export function agreed() { try { return given || localStorage.getItem(KEY) === VERSION; } catch { return given; } }
export function accept() { given = true; try { localStorage.setItem(KEY, VERSION); } catch {} }
export const forget = () => $('accord').open && $('accord').close(); // un lien d'invitation a été ouvert entre-temps
// Promesse : vrai si la personne accepte, faux si elle ferme la fenêtre.
export function consent() {
  if (agreed()) return Promise.resolve(true);
  return asking ??= new Promise(done => {
    const d = $('accord'); d.addEventListener('close', () => { asking = null; done(agreed()); }, { once: true });
    if (!d.open) { d.showModal(); d.scrollTop = 0; } // le début du texte d'abord
  });
}
$('accordYes').addEventListener('click', () => { accept(); $('accord').close(); });
$('accordNo').addEventListener('click', () => $('accord').close());
