// Le garage : véhicules, peintures, et ce qu'il faut pour les gagner. Lu par la page et par le serveur.
// Noms et formes à nous : aucune marque, aucun logo. Un prix ne monte jamais, sinon une voiture gagnée se refermerait.
export const MODELS = [
  { id: 'quartier', name: 'Quartier', kind: 'auto' }, { id: 'ricochet', name: 'Ricochet', kind: 'auto' }, { id: 'patron', name: 'Patron', kind: 'auto' }, { id: 'large', name: 'Grand Large', kind: 'auto' },
  { id: 'van', name: 'Van', kind: 'van' }, { id: 'moto', name: 'Moto', kind: 'moto' }, { id: 'scoot', name: 'Scooter', kind: 'scoot' },
  { id: 'colosse', name: 'Colosse', kind: 'auto', virees: 1, pubs: 1 }, { id: 'epingle', name: 'Épingle', kind: 'auto', virees: 1, pubs: 1 },
  { id: 'tonnerre', name: 'Tonnerre', kind: 'auto', virees: 3, pubs: 1 }, { id: 'eclair', name: 'Éclair', kind: 'auto', virees: 3, pubs: 1 },
  { id: 'minuit', name: 'Minuit', kind: 'auto', virees: 5, pubs: 2 }, { id: 'furie', name: 'Furie', kind: 'auto', virees: 5, pubs: 2 }, { id: 'meteore', name: 'Météore', kind: 'auto', virees: 5, pubs: 2 },
];
export const PAINTS = [['Noir', '#101114'], ['Blanc nacré', '#eef0f4'], ['Gris', '#6d737c'], ['Rouge', '#d40a12'], ['Orange', '#ff6a00'], ['Jaune', '#ffc400'], ['Vert', '#0c6b3f'], ['Bleu', '#1552ff'], ['Bleu nuit', '#14235c'], ['Violet', '#6a24d6'], ['Rose', '#ff4f9a']];
export const model = id => MODELS.find(m => m.id === id) ?? null;
export const KINDS = { auto: 'quartier', van: 'van', moto: 'moto', scoot: 'scoot' }; // sans choix, ou venu d'une ancienne version
export const LOOK = { quartier: 7, ricochet: 3, patron: 0, large: 2, van: 1, moto: 3, scoot: 10, colosse: 0, epingle: 5, tonnerre: 4, eclair: 1, minuit: 9, furie: 3, meteore: 7 }; // peinture montrée dans la rangée
// `g` : { virees, vues: { modèle: vidéos vues } }
export const owned = (id, g) => { const m = model(id); return !!m && (!m.virees || (g?.virees ?? 0) >= m.virees || (g?.vues?.[id] ?? 0) >= m.pubs); };
