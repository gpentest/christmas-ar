# Christmas AR Experience

Essayage de costumes de Noël en réalité augmentée, dans le navigateur. La webcam suit le visage (478 points), un costume 3D s'y accroche, et l'humeur change l'ambiance : un sourire fait neiger, une grimace déclenche l'orage.

Projet réalisé pour la masterclass HETIC, porte ouverte du 12 décembre 2026, à partir du guide « Codons une app de Noël ».

## Lancer l'application

### Avec Docker (conseillé)

```bash
cd christmas-ar
docker compose up -d --build
```

Ouvrez **http://localhost:8000** dans Chrome ou Edge. Pour arrêter : `docker compose down`. Pour changer de port : `PORT=8050 docker compose up -d`.

Installer Docker sur Ubuntu : `sudo apt install docker.io docker-compose-v2`, puis `sudo usermod -aG docker $USER` et reconnexion.

### Sans Docker

```bash
cd christmas-ar
python3 -m http.server 8000
```

Tout est local (bibliothèques, modèle de détection, polices, décors) : **aucune connexion internet n'est nécessaire** une fois le projet copié. Si le dossier `vendor/` manque, lancez `scripts/fetch-vendor.sh`.

> La caméra n'est accessible que sur `localhost` ou en `https`. Depuis un autre appareil du réseau, il faut servir l'application en https.

## Le jour de la démonstration

- **Branchez le chargeur** et fermez les autres applications : la détection du visage tourne sur le processeur.
- Éclairez le visage de face, à 50–80 cm de la caméra, avec un peu d'espace au-dessus de la tête pour le bonnet.
- Si l'orage part tout seul : Réglages > Humeur > « Calibrer mon visage neutre ».
- Sans webcam : « Essayer sans caméra », ou http://localhost:8000/?demo=1.
- Au premier lancement, le détecteur compare GPU et CPU pendant quelques secondes et garde le plus rapide.

| Touche | Action |
|---|---|
| Espace | Photo |
| 1 à 4 | Costume |
| R | Réglages |
| F | Plein écran |

## Organisation du code

| Dossier | Rôle |
|---|---|
| `src/main.js` | Écrans, réglages et boucle d'affichage |
| `src/camera/` | Webcam ; mannequin 3D du mode démonstration |
| `src/vision/` | MediaPipe dans un worker, pose de la tête stabilisée, humeur |
| `src/three/` | Scène, lumière accordée à la webcam, occlusion, peau, mèches, chargement des GLB |
| `src/costumes/` | Bonnet, barbe, moustache, cheveux, lunettes, accessoires, mode grincheux |
| `src/effects/` | Neige, étoiles, nuage, pluie, éclairs |
| `src/photo/`, `src/audio/`, `src/ui/` | Studio photo, sons synthétisés, interface |
| `vendor/`, `assets/` | Dépendances et ressources locales |
| `docker/`, `tests/` | Serveur nginx ; tests de bout en bout |

### Choix techniques

- **Synchronisation** : l'image affichée est toujours celle sur laquelle le visage a été mesuré. Sur une machine lente la vidéo perd des images, mais le costume ne se décale jamais.
- **Stabilité** : position et échelle calculées sur 25 points peu sensibles aux expressions, filtres One-Euro, rotations interpolées, disparition et retour progressifs.
- **Accroche à la peau** : chaque poil de barbe, sourcil et cil est lié à un triangle du visage suivi.
- **Occlusion** : maillage du visage suivi, plus un crâne et un cou approximatifs. Ce n'est pas une reconstruction 3D de la tête.
- **Humeur** : seuil réglable, hystérésis (sortie à 75 % du seuil) et durée minimale.
- **Confidentialité** : la politique de sécurité du serveur Docker interdit à la page de contacter un autre serveur. Seuls les réglages d'affichage sont gardés dans le navigateur.

## Modèles 3D et crédits

Les modèles par défaut (bonnet, barbe, moustache, sourcils, cheveux, cils, lunettes rondes, houx, boucles d'oreilles, nez, bois de renne, nuage, mannequin) sont **générés en code** pour ce projet. Ils ne proviennent pas de fichiers d'artistes, ce que le panneau Crédits indique.

| Ressource | Auteur | Licence |
|---|---|---|
| [LowPoly Glasses Pack](https://opengameart.org/content/lowpoly-glasses-pack) (glasses3, converti en GLB, matériaux refaits) | iPoly3D | CC0 |
| [Winter town](https://commons.wikimedia.org/wiki/File:Winter_town_(Unsplash).jpg) | Unsplash, via Wikimedia Commons | CC0 |
| [Schreinerwerkstatt Boos Aulendorf](https://commons.wikimedia.org/wiki/File:Schreinerwerkstatt_Boos_Aulendorf.jpg) | Wikimedia Commons | Domaine public |
| [Snow Forest Winter Gäddede](https://commons.wikimedia.org/wiki/File:Snow_Forest_Winter_G%C3%A4ddede_(Unsplash_3BWzjqbMlDk).jpg) | Unsplash, via Wikimedia Commons | CC0 |
| [P20231201AS-0016](https://commons.wikimedia.org/wiki/File:P20231201AS-0016.jpg) | Maison-Blanche, via Wikimedia Commons | Domaine public |
| three.js 0.160 / MediaPipe 0.10.14 / Fraunces et Figtree | | MIT / Apache 2.0 / OFL |

### Ajouter un modèle d'artiste

Exemple avec le bonnet du guide, « Free Xmas Hat » de Maru Studio (CC BY, téléchargement avec un compte Sketchfab gratuit) :

1. placez le fichier dans `assets/models/santa-hat.glb` ;
2. dans `assets/models/models.json`, passez `"enabled"` à `true` pour `hat-marustudio` ;
3. relancez `docker compose up -d --build`, puis choisissez-le dans Réglages > Costume ;
4. ajustez-le dans Réglages > Ajuster > Réglages avancés. « Copier les valeurs » donne les nombres à reporter.

`pose` : `width` = largeur en largeurs de visage, `pivot` = point d'accroche (0 à 1 dans la boîte du modèle), `position`, `rotation` en degrés, `hide` = parties à masquer. La pose fournie pour ce bonnet vient du guide et n'a pas été vérifiée avec le fichier.

## Tests

```bash
python3 -m venv .venv && .venv/bin/pip install websockets pillow
.venv/bin/python tests/fausse_camera.py portrait.jpg /tmp/cam.mjpeg
.venv/bin/python tests/e2e.py http://localhost:8000/ /tmp/cam.mjpeg
```

Les tests pilotent un vrai Chrome, avec une fausse webcam qui diffuse un portrait en mouvement.

### Résultats du 12 décembre 2026 (conteneur Docker, Chrome, Intel i3-7100U / HD 620)

55 vérifications réussies sur 55 :

- accueil, les 4 costumes, ajout d'accessoires, couleurs, taille, 5 décors, 3 niveaux graphiques, miroir, effets, plein écran ;
- sourire et grimace : transition progressive, orage, éclairs, retour exact au costume d'origine ;
- webcam simulée : visage suivi, lunettes calées sur le nez, détourage, photo, 4 cadres, PNG, caméra éteinte en quittant ;
- aucune requête vers l'extérieur, pas de fuite de mémoire GPU ;
- pannes : caméra refusée, absente, occupée, débranchée ; détecteur inaccessible ; GLB introuvable ; WebGL absent ; rendu logiciel sans GPU.

Firefox : le rendu et le détecteur démarrent sans erreur ; le reste n'y a pas été testé.

### Performances mesurées

| Situation | Affichage | Détection du visage |
|---|---|---|
| Mannequin, qualité équilibrée | 35 à 45 images/s | sans objet |
| Webcam simulée, sur batterie, machine très chargée | 20 à 35 images/s | 2 à 6 par seconde |

Ces mesures ont été prises dans un mauvais cas : processeur bridé sur batterie et déjà occupé à 90 % par d'autres programmes. La cible de 30 images/s **avec la webcam n'est donc pas vérifiée** ; refaites l'essai chargeur branché (Réglages > Image > Performances).

### Limites connues

- Aucun essai avec une vraie personne devant la webcam : le suivi a été testé sur un portrait en mouvement, et les grimaces sur le mannequin. Vérifiez la sensibilité sur place.
- Le teint vert s'arrête au contour du visage : oreilles et cou gardent leur couleur.
- Au-delà d'environ 45° de rotation, la précision du suivi baisse.
- Le détourage peut laisser passer un peu d'arrière-plan entre le bras et le corps.
- Un seul visage à la fois.
- Sans WebGL 2, même logiciel, l'application affiche une explication mais ne peut pas fonctionner.
