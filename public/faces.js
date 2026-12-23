// Personnages en 3D (images de synthèse originales, tools/images.py). L'ordre compte : le numéro est gardé dans les comptes.
export const FACES = ['Aviateur', 'Afro', 'Casque', 'Bonnet', 'Queue de cheval', 'Bandana', 'Carré', 'Casquette', 'Crête', 'Voile', 'Robot', 'Tigre', 'Papi', 'Renard', 'Astronaute', 'Panda'];
const img = src => { const i = document.createElement('img'); i.className = 'face'; i.alt = ''; i.decoding = 'async'; i.draggable = false; i.src = src; return i; };
export const drawn = n => img(`img/a${FACES[n] ? n : 0}.webp?v=1`);
// Photo si on y a droit, sinon le personnage choisi.
export function face(p) {
  const src = p.local ?? (p.photo && `api/photo/${p.photo}`);
  if (!src) return drawn(p.skin ?? 0);
  const i = img(src); i.onerror = () => i.replaceWith(drawn(p.skin ?? 0));
  return i;
}
