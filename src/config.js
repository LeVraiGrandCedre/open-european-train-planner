// Identité envoyée aux services ouverts : ils demandent à savoir qui les appelle.
// L'adresse de l'installation est ajoutée dès la première visite, pour qu'ils puissent joindre son responsable.
export const REPO = 'https://github.com/LeVraiGrandCedre/open-european-train-planner';
let site = '';
export const setSite = (origin) => { site = origin; };
export const agent = () => `open-european-train-planner/1.0 (${site || REPO})`;
export const contact = () => (site.startsWith('https:') ? site : REPO);
