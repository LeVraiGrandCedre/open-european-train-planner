/* v5.9 */
// CO2 d'un trajet : quelle énergie, sur combien de kilomètres, dans quel pays. Tout est en grammes par personne et par kilomètre.
import { vector, kms } from './calc.js';

// ================= RÉGLAGES. Sources et dates à côté de chaque chiffre : un seul endroit à mettre à jour.
export const CO2 = {
  // Avion : court-courrier économique, traînées comprises, gouvernement britannique 2026. Le plus prudent des chiffres publiés.
  plane: 125.76, planeFrom: 300,
  wh: 88.2, // train électrique, Wh par personne et par km : moyenne EcoPassenger (UIC), citée par l'UNECE en 2023
  diesel: 80, // train diesel : 25,2 g de gazole par personne et par km (même source), brûlés
  road: 27, // autocar, ou car qui remplace un train
};
// Électricité, g de CO2 par kWh produit, cycle de vie, 2025. Ember.
export const GRID = { GB: 218, IE: 261, DE: 334, IT: 285, ES: 154, PT: 128, BE: 151, NL: 254, LU: 111, AT: 117, CZ: 401, SK: 95, HU: 162, SI: 183, HR: 159, RS: 693, BA: 569, ME: 275, GR: 325, BG: 275, RO: 259, PL: 591, LT: 138, LV: 135, EE: 319, FI: 59, SE: 36, NO: 28, DK: 112, CH: 39, FR: 41, AL: 26, MK: 467, TR: 476 };
export const LAND = { GB: 'Royaume-Uni', IE: 'Irlande', DE: 'Allemagne', IT: 'Italie', ES: 'Espagne', PT: 'Portugal', BE: 'Belgique', NL: 'Pays-Bas', LU: 'Luxembourg', AT: 'Autriche', CZ: 'Tchéquie', SK: 'Slovaquie', HU: 'Hongrie', SI: 'Slovénie', HR: 'Croatie', RS: 'Serbie', BA: 'Bosnie-Herzégovine', ME: 'Monténégro', GR: 'Grèce', BG: 'Bulgarie', RO: 'Roumanie', PL: 'Pologne', LT: 'Lituanie', LV: 'Lettonie', EE: 'Estonie', FI: 'Finlande', SE: 'Suède', NO: 'Norvège', DK: 'Danemark', CH: 'Suisse', FR: 'France', AL: 'Albanie', MK: 'Macédoine du Nord', TR: 'Turquie' };
// Compagnies britanniques, avril 2025 à mars 2026, Office of Rail and Road, table 6103.
// [par personne et km, par voiture électrique et km, par voiture diesel et km, par voiture et km] : le rapport donne l'électrique et le diesel par personne.
const ORR = [
  [/avanti/i, 14.81, 292.9, 1542.6, 314.1], [/caledonian/i, 34.12, 130.2, 1237.2, 386.8], [/chiltern/i, 38.62, 0, 1218.9, 1218.9], [/crosscountry|cross country/i, 55.67, 0, 1468.9, 1468.9], [/east midlands|\bemr\b/i, 52.66, 251.9, 1434.4, 1195.1],
  [/elizabeth/i, 13.54, 317.2, 0, 317.2], [/thameslink|southern\b|gatwick|great northern/i, 16.01, 259.7, 1584.6, 280], [/grand central/i, 54.29, 0, 1822.6, 1822.6], [/great western|\bgwr\b/i, 37.15, 296, 1335.1, 850.1], [/greater anglia|stansted/i, 19.71, 228.7, 1344.8, 344.1],
  [/heathrow express/i, 27.62, 284, 0, 284], [/hull trains/i, 14.68, 300.8, 1564.6, 531.7], [/lner|london north eastern/i, 12.07, 293.8, 1672.7, 348.2], [/overground/i, 21.22, 514.4, 0, 514.4], [/lumo/i, 5.46, 317.1, 0, 317.1], [/merseyrail/i, 9.75, 199.7, 0, 199.7],
  [/northern/i, 54.8, 353, 1299.6, 1014.9], [/scotrail/i, 55.14, 346.8, 1382.1, 765.8], [/south western/i, 18.6, 255.1, 1182.2, 353.8], [/southeastern/i, 22.59, 347.9, 0, 347.9], [/transport for wales|\btfw\b/i, 74.4, 279.4, 1287.3, 1155.9], [/transpennine|\btpe\b/i, 40.85, 254.1, 1468.6, 940.1], [/west midlands|london northwestern/i, 25.38, 301.7, 1559, 517.5],
].map(([re, avg, el, di, all]) => ({ re, avg, el: el && (el * avg) / all, di: di && (di * avg) / all, by: 'ORR 2025-26' }));
const FIXED = [
  { re: /lyria|tgv|ouigo(?! es)|inoui/i, el: 3.1, by: 'SNCF Voyageurs 2026' }, { re: /eurostar/i, el: 9.5, by: 'ORR 2025-26' }, { re: /\bter\b|intercit[ée]s/i, avg: 27.7, by: 'ADEME' },
];

// ---- dans quel pays ? Frontières simplifiées (Natural Earth, domaine public), au cinquantième de degré.
const SHAPES = {
  AL: ["967 2093 -3 16 19 22 20 -4 21 -16 4 -17 -4 -30 13 -19 11 -2 3 -12 -18 -25 -18 -7 4 -9 -19 -5 -7 17 -19 8 -7 23 6 14 -1 24 7 18 -12 4"],
  AT: ["476 2364 0 12 12 3 28 -13 6 11 27 -7 61 16 24 -3 17 -9 2 9 -12 25 43 18 7 12 11 -8 32 0 15 19 16 0 38 -11 21 2 24 -10 -5 -11 14 -19 -4 -15 -25 2 -5 -37 -18 -7 -7 -9 -48 -3 -25 -10 -40 5 -66 9 -11 19 -51 -7 -6 -7 -28 3 -44 10 -3 11"],
  BA: ["960 2177 -13 -2 -16 -24 -9 -3 0 -20 -39 17 -4 2 -15 25 -28 17 -25 22 -5 13 -19 14 2 21 26 -9 11 11 20 3 45 -10 42 0 17 -11 17 1 -9 -29 21 -13 -17 -4 12 -13 -14 -8"],
  BE: ["211 2569 27 6 53 -19 -9 -14 18 -4 18 -22 -12 -10 -19 -10 3 -19 -15 -1 -32 13 0 18 -10 -7 -26 -1 2 13 -26 4 -19 11 -9 12 -13 -3 -16 19 41 14 28 -9 16 9"],
  BG: ["1401 2098 -24 -2 -12 8 -36 -7 -13 -11 -13 -2 4 -15 -44 -7 -37 16 -44 -9 -36 -2 4 19 -8 14 -25 16 9 6 -3 20 12 2 14 15 -21 14 -7 27 14 12 16 -10 -5 -10 15 2 61 -4 53 -6 36 16 43 8 40 -9 8 -8 27 -4 -6 -18 -16 1 -11 -11 -2 -22 -20 -14 27 -25"],
  CH: ["476 2376 0 -12 3 -11 44 -10 -1 -16 -12 4 -13 -13 -21 -3 -13 9 -15 -33 -25 21 -4 10 -30 -26 -38 0 -13 25 -17 1 -17 -15 -1 14 47 45 3 8 28 6 40 -1 10 9 45 -12"],
  CZ: ["942 2476 -34 -13 -20 -19 -29 -1 -11 -13 -24 10 -21 -2 -38 11 -16 0 -15 -19 -32 0 -11 8 -59 35 -13 14 7 8 -16 10 13 12 95 28 22 -2 10 8 18 -10 53 -12 -11 -8 24 -16 16 7 -6 9 27 -8 23 -14 34 -5 14 -18"],
  DE: ["476 2376 -45 12 -10 -9 -40 1 -2 23 13 29 15 17 -34 9 -36 0 -20 15 7 17 -18 16 12 10 -18 22 -5 11 11 8 4 17 -13 14 40 8 15 23 -15 4 14 9 9 32 -7 5 11 15 36 1 12 -13 13 4 6 18 18 2 -4 17 -13 7 16 7 -14 18 53 -4 20 -17 29 -8 15 3 -5 -19 24 -3 36 11 23 15 23 -2 20 -14 14 1 7 -15 20 -7 8 -22 -15 -20 25 -18 7 -22 -8 -12 21 -29 -11 -20 -22 2 -95 -28 -13 -12 16 -10 -7 -8 13 -14 59 -35 -7 -12 -43 -18 12 -25 -2 -9 -17 9 -24 3 -61 -16 -27 7 -6 -11 -28 13 -12 -3"],
  DK: ["487 2741 -53 4 -3 26 -24 9 1 50 26 -5 29 26 -13 0 -11 -15 -16 -3 -9 10 17 13 47 6 20 17 29 8 -1 -25 -11 -12 -1 -19 28 -5 1 -11 -27 -4 -7 -18 -29 -18 4 -12 -11 -11 14 -11", "628 2789 -17 -16 10 -9 -16 -5 -2 -18 -10 -2 -10 20 -19 1 -15 26 17 2 8 9 17 -12 2 13 18 8 18 -3 -1 -14"],
  EE: ["1368 2876 -20 4 -21 -3 -27 15 -44 11 -40 -9 10 24 -20 -5 -18 5 -16 28 3 14 29 5 15 9 53 2 3 6 56 -4 18 -5 46 -2 6 3 -28 -32 1 -29 14 -21 -20 -16", "1131 2931 34 -7 -29 -12 -27 -4 -15 5 -1 12 38 6"],
  ES: ["-90 2170 20 -8 -4 -8 59 -13 13 -7 34 0 3 8 36 -12 14 -5 17 -7 31 -1 28 5 1 -25 -58 -33 -52 -11 -56 -59 -12 -18 6 -23 20 -15 -29 -16 -13 -14 -9 -29 -25 -1 -24 -16 -19 -25 -109 -1 -16 -11 -25 -4 -22 -20 -21 8 -23 39 -19 12 -26 -1 -5 20 24 23 -16 21 17 30 -9 4 -18 26 25 3 12 31 -6 33 35 27 -16 7 -4 13 -26 2 -13 -7 -41 3 0 12 -28 -10 4 17 -11 26 -16 9 18 18 32 5 -1 7 28 9 22 -8 80 -1 57 -8 46 5 28 -7 8 4 27 -7 27 4"],
  FI: ["1208 3290 -20 20 -3 14 14 17 -18 18 6 12 -14 1 9 26 -43 22 -39 6 -69 26 22 0 0 7 28 5 40 -28 45 -4 27 8 54 -10 40 19 0 13 14 21 25 13 30 -1 39 8 26 -12 36 -7 10 -10 -25 -15 6 -8 -27 -6 17 -6 -14 -15 10 -15 33 -6 32 -19 -2 -7 -43 -28 1 -7 40 -37 10 -21 -14 -6 -11 -30 24 -10 1 -20 21 -8 -1 -9 -25 -14 21 -12 38 -15 18 -16 -13 -16 -101 -64 -43 -19 -30 -18 -28 0 -79 -10 -25 -7 -110 -19 12 10 -17 10 -20 -10 6 18 -57 11 -4 18 12 32 -17 19 5 12 -13 20 28 21 -6 8 39 6 11 16 35 13 52 31 14 14 36 3 3 31 -38 14 -21 2"],
  FR: ["381 2380 -28 -6 -3 -8 -47 -45 1 -14 17 15 17 -1 13 -25 -11 -11 18 -15 -4 -8 -23 -6 20 -20 -6 -19 39 -13 -9 -16 -3 -1 -3 0 -44 -29 -19 -4 -36 7 -17 11 -22 -3 -28 11 -40 -20 -10 -14 8 -24 -28 -5 -31 1 -17 7 -14 5 -36 12 -3 -8 -34 0 -13 7 -59 13 4 8 -20 8 16 8 12 50 8 49 16 -11 -14 21 -5 29 -32 10 -21 32 11 8 -26 0 4 8 -74 18 -21 -1 -18 11 18 6 -20 10 0 9 74 15 27 -15 13 5 53 1 -9 7 -1 20 -14 24 30 0 6 -15 49 -4 29 7 -12 13 53 15 18 13 -1 24 17 13 30 5 16 -19 13 3 9 -12 19 -11 26 -4 -2 -13 26 1 10 7 0 -18 32 -13 15 1 27 -4 20 -15 36 0 34 -9 -15 -17 -13 -29 2 -23", "474 2140 4 -32 -19 -39 -19 10 -9 18 -3 21 8 10 38 12"],
  GB: ["-133 2581 -32 -12 -40 14 -25 4 -15 -6 -18 13 44 16 20 17 -6 19 -29 -6 29 21 47 9 12 17 3 22 -15 -3 -20 17 6 25 -26 -9 -28 -1 -31 5 23 32 -11 10 3 18 -27 -12 -9 -22 -10 1 7 33 22 35 -24 -11 -24 9 29 26 -12 7 11 8 -1 17 22 0 -9 18 17 1 -3 13 17 -1 83 7 -8 -16 -39 -18 7 -7 -14 -12 37 6 66 0 15 -10 -24 -32 -17 -15 -31 -9 28 -3 -35 -15 38 0 23 -6 24 -16 18 -40 31 -14 30 -19 -6 -5 28 -43 -16 -13 12 -5 14 8 25 0 30 -10 4 -15 -9 -19 -14 -12 -26 -5 -4 -18 37 -1 -1 -9 -60 -21 -49 0 -32 7 -5 -8 -26 -1 0 -6 -48 6 -20 -4 -20 -21 -19 9 -27 -5 -25 -14 -6 11 38 27 20 20 52 1 24 21", "-311 2704 -22 -1 -20 17 -15 -14 -25 5 -13 10 19 10 26 24 37 7 18 -1 27 -28 -1 -19 -21 -11 -10 1", "-310 2918 -18 -13 7 -4 -27 -13 -3 23 39 14 2 -7", "-307 2875 0 -9 24 -5 -14 -9 -41 20 26 11 5 -8"],
  GR: ["1316 2086 15 -16 -14 -8 0 -14 -15 -12 -9 6 -38 8 -15 -7 -16 4 -20 -11 -16 1 5 -16 -10 -10 -17 0 -35 14 -1 -23 34 -38 -22 -1 6 -11 -18 -7 33 -12 35 -19 5 -28 -24 15 -27 -7 22 -22 -16 -5 -22 10 14 -26 -1 -25 -10 13 -20 -13 -15 25 -9 -14 -16 17 -1 23 -21 16 13 17 21 6 55 -18 12 11 -37 13 -47 -6 -18 3 -17 31 -24 16 -15 19 19 5 -4 9 18 7 18 25 -3 12 31 0 17 12 29 1 21 11 36 2 44 9 37 -16 44 7 -4 15 13 2", "1193 1777 23 -9 20 3 38 -6 13 -8 21 4 4 -9 -72 -5 -5 7 -41 8 -17 9 16 6", "1171 1948 34 -14 9 -23 -26 9 -25 20 -20 3 28 5"],
  HR: ["679 2276 39 -2 9 8 15 -9 25 0 -3 14 17 5 1 18 44 15 44 -27 20 -8 32 -2 23 9 12 -37 -7 -17 -17 11 -42 0 -45 10 -20 -3 -11 -11 -26 9 -2 -21 19 -14 5 -13 25 -22 28 -17 15 -25 -34 23 -25 7 -21 -1 -43 37 18 1 -29 21 -2 19 -27 13 -18 -25 -17 13 -2 21"],
  HU: ["1107 2420 31 -15 6 -8 -30 -11 -62 -74 -40 -7 -35 3 -32 -11 -23 -9 -32 2 -20 8 -44 27 -12 18 -9 0 18 7 5 37 25 -2 4 15 31 -11 48 0 4 11 55 7 22 8 7 11 49 2 15 -11 19 3"],
  IE: ["-361 2755 -26 -24 -19 -10 13 -10 25 -5 15 14 20 -17 22 1 -6 -5 10 -20 6 -33 -15 -34 -60 -7 -7 -6 -58 -20 -51 -5 13 10 -27 -4 18 11 -31 2 21 14 -22 0 38 20 -14 2 20 10 11 16 19 5 -27 2 -33 15 11 9 2 19 -10 8 37 2 39 -3 -4 5 24 15 -31 2 19 10 5 13 37 3 15 8 14 -6 -13 -7"],
  IT: ["351 2296 38 0 30 26 4 -10 25 -21 15 33 13 -9 21 3 13 13 12 -4 1 16 28 -3 6 7 51 7 11 -19 66 -9 -16 -13 13 -4 -3 -17 7 -13 -5 10 -67 -17 -3 -10 15 -14 -14 -12 8 -25 15 -11 40 -19 25 -47 43 -31 15 -6 40 0 10 -9 -7 -16 54 -19 43 -20 26 -28 -7 -14 -13 6 -11 17 -19 2 -15 9 -13 -2 -20 -30 4 -11 26 -13 3 -19 -31 -14 -1 -16 -24 -23 -17 0 13 39 11 2 -9 30 -16 31 -38 13 -9 21 -33 8 -18 21 -33 0 -22 12 -50 40 -17 7 -30 26 -33 54 -38 15 -26 5 -34 -25 -29 -8 9 16 -39 13 6 19 -20 20 23 6 4 8 -18 15 11 11", "779 1911 -24 -38 10 -22 -9 -17 -31 6 -18 15 -12 0 -73 36 15 18 8 -7 13 8 26 -10 41 2 17 7 37 2", "482 2044 8 -16 -9 -60 -7 -11 -21 5 -9 -16 -12 0 -11 14 6 32 -3 23 -15 18 2 13 18 -3 32 20 21 -19"],
  LT: ["1138 2718 3 24 -13 11 -24 0 -42 10 -10 41 52 16 40 0 62 -7 39 7 8 -10 26 -3 35 -19 16 -5 -7 -16 15 -2 -45 -19 -16 -29 -39 -18 -64 -2 -6 13 -30 8"],
  LU: ["287 2473 15 36 11 -9 13 -20 -8 -8 -18 -1"],
  LV: ["1330 2783 -16 5 -35 19 -26 3 -8 10 -39 -7 -62 7 -40 0 -52 -16 2 37 14 10 18 28 42 7 29 -20 7 -12 18 -5 32 10 6 7 -4 28 40 9 44 -11 27 -15 21 3 20 -4 24 -14 -10 -20 23 -15 2 -20 -28 -17 -26 2 -23 -9"],
  ME: ["960 2177 17 -16 40 -20 -16 -4 2 -10 -20 4 -19 -22 3 -16 -22 19 -19 10 -4 6 0 20 9 3 16 24 13 2"],
  MK: ["1078 2112 39 4 25 -16 8 -14 -4 -19 -21 -11 -29 -1 -17 -12 -31 0 -11 2 -13 19 4 30 25 15 25 3"],
  NL: ["300 2538 -18 4 9 14 -53 19 -27 -6 -38 8 36 4 -12 9 27 25 10 25 34 15 9 8 26 7 38 2 19 -8 -9 -32 -14 -9 15 -4 -15 -23 -40 -8 13 -14 -4 -17 -11 -8 5 -11"],
  NO: ["1031 3452 -25 -1 10 -13 -18 -11 1 -9 -80 10 -11 -2 1 -16 -13 -12 -30 7 -27 -10 -10 -14 -23 -10 14 -18 -49 -29 3 -9 -47 -8 5 -15 -8 -27 -42 -36 22 -6 3 -14 -9 -8 -33 3 -32 -7 -24 -17 -9 -15 11 -15 -5 -20 9 -16 -7 -28 36 -18 -10 -16 -19 -2 14 -27 -5 -18 -27 -12 -13 -13 6 -15 -8 -19 -13 6 -27 7 -14 20 -19 -29 -24 0 -59 -35 -18 -8 -35 -6 -45 5 -43 20 -9 10 5 15 24 -7 -11 9 4 12 16 12 -46 -19 -11 3 8 21 24 1 22 9 -25 1 21 19 19 8 0 -12 14 17 -32 -8 -33 -26 -19 -8 6 45 -12 24 49 4 53 -1 25 4 -44 1 -67 -5 -16 17 17 2 -21 12 3 9 58 -2 -49 5 -1 10 57 21 23 3 48 -3 17 10 -63 -4 11 13 29 7 26 0 24 11 -9 11 22 5 43 -1 14 -11 39 3 -2 8 33 9 -4 12 -19 -6 1 -7 -51 -13 -15 14 47 31 48 16 -2 12 34 10 9 23 24 16 -2 7 45 4 15 7 -43 -4 5 20 45 24 66 6 -50 3 26 14 25 -6 -8 15 -26 -4 13 14 48 13 13 -17 7 11 -11 9 10 5 59 2 -49 2 4 8 36 9 16 15 20 3 10 16 16 -2 29 15 26 2 -4 -18 21 23 16 -1 -5 -16 10 0 7 19 27 -2 14 7 25 -10 -2 9 -27 12 21 0 45 7 29 -19 6 12 52 23 -8 6 25 9 25 -8 25 1 -24 -15 -12 -23 73 41 12 -3 -8 -23 20 6 10 11 19 4 -16 6 18 8 40 -6 -12 -35 22 24 25 5 56 -16 19 -1 17 -12 -51 -9 -57 2 41 -8 2 -10 27 3 34 -3 0 -12 -32 5 -11 -12 -31 -5 -21 -14 -6 8 25 15 -10 10 -36 7 -26 12 -39 -8 -30 1 -25 -13 -14 -21 0 -13 -40 -19 -54 10 -27 -8 -45 4 -40 28 -28 -5 0 -7 -22 0", "788 3428 28 16 10 -12 -30 -13 -29 0 -36 -9 -18 0 16 10 26 2 16 9 3 21 21 12 11 -3 -15 -10 5 -14 -8 -9", "963 3503 17 -4 -41 -20 -25 -2 3 11 44 24 2 -9", "875 3480 25 -5 -2 -15 -24 0 -16 -9 -8 17 25 12"],
  PL: ["1180 2576 3 -11 22 -23 -6 -21 -13 -2 -54 -42 8 -26 -13 3 -45 17 -51 -1 -43 -10 -16 20 -14 -10 -16 6 -14 18 -34 5 -23 14 -27 8 6 -9 -16 -7 -24 16 11 8 -53 12 -18 10 -10 -8 11 20 -21 29 8 12 -7 22 -25 18 15 20 -8 22 -2 8 0 4 98 17 19 13 35 8 53 6 17 -20 16 -5 31 6 158 -5 30 -8 6 -13 20 -46 -2 -18 -22 -7 -10 -13 23 -11 -3 -26"],
  PT: ["-439 2097 28 10 0 -12 41 -3 13 7 26 -2 4 -13 16 -7 -35 -27 6 -33 -12 -31 -25 -3 18 -26 9 -4 -17 -30 16 -21 -24 -23 5 -20 -22 -9 -38 6 -20 -4 9 20 -3 50 -17 0 4 15 -17 0 5 30 12 10 13 32 11 42 -11 41 5 5"],
  RO: ["1411 2273 27 -11 23 8 24 -7 -7 -21 -26 -4 -3 12 -17 -35 -3 -28 -27 4 -8 8 -40 9 -43 -8 -36 -16 -53 6 -61 4 -15 -2 5 10 -16 10 -10 10 11 8 -11 5 -20 -8 -37 16 4 17 -33 14 0 13 -27 18 40 7 62 74 30 11 13 7 52 -9 20 2 16 -11 28 10 35 4 23 13 18 -5 18 -26 37 -33 8 -17 -7 -33 6 -26"],
  RS: ["1135 2212 -14 -12 7 -27 21 -14 -14 -15 -12 -2 3 -20 -9 -6 -39 -4 10 21 -19 5 -31 25 -21 -22 -40 20 -17 16 14 8 -12 13 17 4 -21 13 9 29 -17 -1 7 17 -12 37 32 11 35 -3 27 -18 0 -13 33 -14 -4 -17 37 -16 20 8 11 -5 -11 -8 10 -10"],
  SE: ["569 2952 13 -6 8 19 -6 15 13 13 27 12 5 18 -14 27 19 2 10 16 -36 18 7 28 -9 16 5 20 -11 15 9 15 24 17 32 7 33 -3 9 8 -3 14 -22 6 42 36 8 27 -5 15 47 8 -3 9 49 29 -14 18 23 10 10 14 27 10 30 -7 13 12 -1 16 11 2 80 -10 -1 9 18 11 -10 13 25 1 69 -26 39 -6 43 -22 -9 -26 14 -1 -6 -12 18 -18 -14 -17 3 -14 20 -20 -53 -3 -18 7 -19 -2 -5 -12 -35 -10 1 -12 -22 -18 19 -17 -25 -14 -13 -16 -70 -19 -16 -12 -22 -3 -7 -14 -28 -3 7 -12 -24 -7 -3 -15 -15 -22 2 -51 21 -8 15 3 41 -26 10 -16 -38 -17 14 -1 -11 -15 -75 -26 0 -18 -11 -20 5 -16 -7 -22 -26 -42 -64 -4 -25 -15 6 -16 -8 -6 -43 -3 -22 4 3 19 -22 25 19 16 -23 14 -34 41 -24 38 -3 30 9 -2", "954 2892 -13 -7 4 -15 -38 -24 0 32 20 14 27 0"],
  SI: ["826 2325 -44 -15 -1 -18 -17 -5 3 -14 -25 0 -15 9 -9 -8 -39 2 7 3 -7 13 3 17 -13 4 16 13 40 -5 25 10 48 3 7 9 9 0 12 -18"],
  SK: ["1127 2454 -20 -34 -19 -3 -15 11 -49 -2 -7 -11 -22 -8 -55 -7 -4 -11 -48 0 -31 11 -14 19 5 11 11 13 29 1 20 19 34 13 16 -6 14 10 16 -20 43 10 51 1 45 -17"],
  TR: ["2076 2076 47 -4 16 6 33 -23 14 -19 -8 -12 7 -16 29 -6 24 -17 3 -2 -12 5 -9 -17 -19 -2 20 -51 -10 -23 17 -8 10 -30 -24 -8 -6 15 -32 -2 -37 7 -21 -14 -5 9 -37 -10 -41 1 -34 -14 -33 -7 -30 1 -28 10 -38 -13 -39 8 -1 -28 -13 -3 -11 -17 -13 4 -4 19 18 18 -7 12 -32 -16 -40 10 -45 -30 -45 -7 -21 7 -18 18 -33 13 -36 3 -13 -31 -35 -4 -27 12 -5 15 -37 6 -32 -7 29 17 -45 0 10 7 -16 11 -7 15 8 15 -48 15 12 18 4 -11 25 0 -17 15 13 8 -17 21 7 13 -35 -5 3 26 28 21 27 3 10 -7 79 5 -5 11 44 5 -24 3 -16 10 14 11 30 -3 21 2 24 -6 22 1 10 11 42 20 54 15 68 -3 13 5 15 -17 38 -2 6 -13 16 -8 14 5 14 -9 66 -13 52 9 42 -7 35 13 28 15", "1401 2098 16 -25 36 -12 -14 -12 -30 5 -34 -5 -12 -15 -24 -9 -29 -21 3 12 27 15 -35 0 -3 5 15 12 0 14 14 8 -15 16 13 11 36 7 12 -8 24 2"]
};
let borders = null;
const load = () => (borders ||= Object.entries(SHAPES).flatMap(([c, rings]) => rings.map((r) => { const n = r.split(' ').map(Number), pts = []; let x = 0, y = 0; for (let k = 0; k < n.length; k += 2) { x += n[k]; y += n[k + 1]; pts.push([x / 50, y / 50]); } const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return { c, pts, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; })));
export function countryAt([lat, lon]) {
  let near = null, best = 0.6;
  for (const b of load()) {
    if (lon < b.box[0] - 0.6 || lon > b.box[2] + 0.6 || lat < b.box[1] - 0.6 || lat > b.box[3] + 0.6) continue;
    let inside = false;
    for (let i = 0, j = b.pts.length - 1; i < b.pts.length; j = i++) {
      const [x1, y1] = b.pts[i], [x2, y2] = b.pts[j];
      if ((y1 > lat) !== (y2 > lat) && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
      const d = Math.hypot((x1 - lon) * 0.65, y1 - lat); if (d < best) { best = d; near = b.c; }
    }
    if (inside) return b.c;
  }
  return near; // sur une côte ou une frontière : le pays le plus proche
}

// ---- quelle énergie ? Lignes connues d'abord, moyenne de la compagnie ensuite.
const inBelt = ([la, lo]) => la > 55.35 && la < 56.22 && lo > -5.1 && lo < -2.9; // Écosse centrale, électrifiée
function engine(name, op, line) {
  const a = line[0], b = line.at(-1), ends = [a, b];
  if (/caledonian/i.test(name)) {
    // Électrique jusqu'à Édimbourg, puis diesel vers les Highlands ; Glasgow et Édimbourg restent sous caténaire.
    if (ends.every((p) => p[0] < 56.05 && p[1] > -4.4)) return () => 'el';
    const gap = (p) => (p[0] - 55.95) ** 2 + ((p[1] + 3.19) * 0.56) ** 2, cut = line.reduce((m, p, n) => (gap(p) < gap(line[m]) ? n : m), 0), north = b[0] > a[0];
    return (n) => ((north ? n > cut : n <= cut) ? 'di' : 'el');
  }
  if (/scotrail/i.test(name)) return ends.every(inBelt) ? () => 'el' : () => 'di';
  if (/avanti/i.test(name)) return ends.some((p) => p[0] < 53.6 && p[1] < -3.05) ? () => 'mix' : () => 'el';
  if (/lner|london north eastern/i.test(name)) return ends.some((p) => p[0] > 56.05) ? () => 'mix' : () => 'el';
  if (op) return op.el && !op.di ? () => 'el' : op.di && !op.el ? () => 'di' : op.el && op.di ? () => 'mix' : () => 'mix';
  return () => 'el';
}
// Un train ou un car sur sa ligne : { km, kg, parts: { el, di, mix, road } en [km, kg], lands: { pays: km électriques }, by, sure }
function ride(name, mode, line, stretch) {
  if (/caledonian/i.test(name) && line.length < 5 && Math.max(line[0][0], line.at(-1)[0]) > 56.05) line = [line[0], [55.952, -3.189], line.at(-1)];
  const cum = kms(line), out = { km: cum.at(-1) * stretch, kg: 0, parts: {}, lands: {}, by: null, sure: true };
  const add = (k, km, g) => { const p = (out.parts[k] ||= [0, 0]); p[0] += km; p[1] += (km * g) / 1000; out.kg += (km * g) / 1000; };
  if (mode === 'bus' || mode === 'coach') { add('road', out.km, CO2.road); out.by = 'repère autocar'; return out; }
  const op = FIXED.find((x) => x.re.test(name)) || ORR.find((x) => x.re.test(name)), kind = engine(name, op, line);
  let land = null, at = -99;
  for (let n = 1; n < line.length; n++) {
    // Un très long segment droit (Eurostar sous la mer, tracé inconnu) est découpé pour ne pas rater un pays.
    const full = cum[n] - cum[n - 1], cuts = Math.max(1, Math.ceil(full / 25));
    for (let q = 0; q < cuts; q++) {
      const u = (q + 0.5) / cuts, km = (full / cuts) * stretch, here = cum[n - 1] + full * u;
      if (here - at > 6) { at = here; land = countryAt([line[n - 1][0] + (line[n][0] - line[n - 1][0]) * u, line[n - 1][1] + (line[n][1] - line[n - 1][1]) * u]) || land; }
      const k = kind(n), grid = GRID[land] ?? 250;
      add(k, km, op?.[k === 'mix' ? 'avg' : k] || (k === 'di' ? CO2.diesel : (CO2.wh * grid) / 1000));
      if (k !== 'di' && land) out.lands[land] = (out.lands[land] || 0) + km;
    }
  }
  out.by = op?.by || 'EcoPassenger et Ember'; out.sure = !!op || Object.keys(out.lands).every((c) => c === 'CH');
  return out;
}
export function carbon(i, track) {
  if (i.type !== 'train' || !(track?.line || i.path)) return null;
  const all = track?.line || i.path, stretch = track?.line ? 1 : 1.2, rides = (i.legs || []).filter((l) => l.mode !== 'walk' && l.a && l.b), list = [];
  if (rides.length > 1) {
    // Chaque train du trajet a sa compagnie, donc son chiffre.
    let from = 0;
    rides.forEach((l, n) => { const len = track?.parts?.[n], line = len ? all.slice(from, from + len) : [l.a, l.b]; from += len || 0; if (line.length > 1) list.push(ride(`${l.operator || ''} ${l.line || ''}`, l.mode, line, len ? 1 : 1.2)); });
  } else list.push(ride(`${i.title} ${rides[0]?.operator || ''}`, rides[0]?.mode || 'train', all, stretch));
  const straight = vector(all[0], all.at(-1)).km, parts = {}, lands = {};
  for (const r of list) { for (const [k, [km, kg]] of Object.entries(r.parts)) { const p = (parts[k] ||= [0, 0]); p[0] += km; p[1] += kg; } for (const [c, km] of Object.entries(r.lands)) lands[c] = (lands[c] || 0) + km; }
  const sum = (k) => list.reduce((n, r) => n + r[k], 0);
  return { km: sum('km'), train: sum('kg'), plane: straight >= CO2.planeFrom ? (straight * CO2.plane) / 1000 : null, parts, lands, by: [...new Set(list.map((r) => r.by))], sure: list.every((r) => r.sure) };
}
// Deux trains à la même heure : on n'en prend qu'un. Celui ajouté à la main remplace celui du programme.
export function taken(items) {
  const out = [], off = [], end = (i) => +new Date(i.stop || i.start);
  for (const i of items.filter((x) => x.type === 'train' && x.start).sort((a, b) => new Date(a.start) - new Date(b.start))) {
    const last = out.at(-1);
    if (last && end(last) - new Date(i.start) > 15 * 60e3) { if (i.custom && !last.custom) { off.push(out.pop()); out.push(i); } else off.push(i); } else out.push(i);
  }
  return { out, off };
}
// Ce qui est déjà fait : trajets finis en entier, trajet en cours au prorata du temps. rows : [{ c, from, to }], c venant de « carbon ».
export function soFar(rows, now) {
  const out = { km: 0, kg: 0, trains: 0, lands: new Set() };
  for (const { c, from, to } of rows) {
    const part = now >= to ? 1 : now <= from ? 0 : (now - from) / (to - from);
    if (!part) continue;
    out.km += c.km * part; out.kg += c.train * part; out.trains++;
    // En route, seul le pays de départ est sûr.
    for (const l of part === 1 ? Object.keys(c.lands) : Object.keys(c.lands).slice(0, 1)) out.lands.add(l);
  }
  return out;
}
