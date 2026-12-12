export const BACKGROUNDS = {
  none: { name: 'Ma pièce' },
  village: { name: 'Village enneigé', credit: { title: 'Winter town (Hallstatt)', author: 'Unsplash, via Wikimedia Commons', license: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:Winter_town_(Unsplash).jpg' } },
  atelier: { name: 'Atelier', credit: { title: 'Schreinerwerkstatt Boos Aulendorf', author: 'Wikimedia Commons', license: 'Domaine public', url: 'https://commons.wikimedia.org/wiki/File:Schreinerwerkstatt_Boos_Aulendorf.jpg' } },
  paysage: { name: 'Forêt en hiver', credit: { title: 'Snow Forest Winter Gäddede', author: 'Unsplash, via Wikimedia Commons', license: 'CC0', url: 'https://commons.wikimedia.org/wiki/File:Snow_Forest_Winter_G%C3%A4ddede_(Unsplash_3BWzjqbMlDk).jpg' } },
  cheminee: { name: 'Cheminée décorée', credit: { title: 'P20231201AS-0016', author: 'Maison-Blanche, via Wikimedia Commons', license: 'Domaine public', url: 'https://commons.wikimedia.org/wiki/File:P20231201AS-0016.jpg' } },
  studio: { name: 'Studio', generated: true },
};
/** px = surface de rendu maximale, hair = part des mèches dessinées, fx = part des particules */
export const QUALITY = {
  eco: { name: 'Économique', px: 960 * 540, hair: .34, fx: .4, shadow: false, photo: 1080, cam: [640, 480] },
  balanced: { name: 'Équilibré', px: 1366 * 768, hair: .65, fx: .7, shadow: true, photo: 1440, cam: [1280, 720] },
  high: { name: 'Haute qualité', px: 2200 * 1240, hair: 1, fx: 1, shadow: true, photo: 1440, cam: [1280, 720] },
};
export const LIBS = [
  { title: 'three.js 0.160', author: 'three.js authors', license: 'MIT', url: 'https://threejs.org' },
  { title: 'MediaPipe Tasks Vision 0.10.14', author: 'Google', license: 'Apache 2.0', url: 'https://ai.google.dev/edge/mediapipe' },
  { title: 'Polices Fraunces et Figtree', author: 'Undercase Type, Erik Kennedy', license: 'SIL OFL 1.1', url: 'https://fontsource.org' },
];
export const ERRORS = {
  denied: ['Caméra refusée', "Cliquez sur l'icône de caméra à gauche de la barre d'adresse, choisissez « Autoriser », puis réessayez."],
  missing: ['Aucune caméra trouvée', 'Branchez une webcam (ou ouvrez le cache de celle de votre ordinateur), puis réessayez.'],
  busy: ['Caméra déjà utilisée', "Une autre application s'en sert. Fermez la visioconférence ou l'autre onglet, puis réessayez."],
  insecure: ['Caméra inaccessible ici', "Le navigateur n'autorise la caméra que sur une adresse sûre. Ouvrez http://localhost:8000 sur cet ordinateur, ou servez l'application en https."],
  ended: ['Caméra déconnectée', 'La webcam a été débranchée ou coupée. Rebranchez-la, puis réessayez.'],
  mediapipe: ['Détecteur de visage indisponible', "Les fichiers du dossier vendor/mediapipe n'ont pas pu être chargés. Lancez scripts/fetch-vendor.sh (ou reconstruisez l'image Docker), puis réessayez."],
  unknown: ['La caméra ne démarre pas', 'Le navigateur a renvoyé une erreur inattendue. Débranchez puis rebranchez la webcam, et réessayez.'],
};
