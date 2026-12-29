# Astronomie en direct

Application web progressive (PWA) en français pour les astronomes amateurs, débutants comme confirmés : le ciel en temps réel, animé, avec tout ce qu'il faut pour préparer et consigner ses observations.

**En ligne : https://provoxys.github.io/astronomie-en-direct/**

Aucune installation ni compte : l'application fonctionne dans le navigateur, sur téléphone comme sur ordinateur. Elle peut être installée sur l'écran d'accueil et continue de fonctionner hors ligne (sauf météo et éléments orbitaux récents, qui demandent le réseau).

## Fonctionnalités

| Module | Contenu |
|---|---|
| **En direct** | Le Soleil en temps réel (images SDO de la NASA, plusieurs longueurs d'onde), météo spatiale (indice Kp, rayons X, vent solaire), probabilité d'aurore au-dessus de votre lieu, vidéo en direct de l'ISS (lien vers le flux NASA), prochains lancements avec compte à rebours, astéroïdes proches de la Terre, image astronomique du jour de la NASA, humains actuellement dans l'espace. |
| **Ciel en direct** | Carte du ciel animée (canvas 2D) : ~5 000 étoiles jusqu'à la magnitude 6, constellations et leurs noms français, Voie lactée, objets de Messier, Soleil, Lune (phase rendue), planètes, écliptique. Glisser pour se déplacer, pincer ou molette pour zoomer, toucher un astre pour sa fiche. Recherche d'astres, calques, mode boussole (capteurs du téléphone), voyage dans le temps (accéléré, ralenti, pause), export de la carte du ciel de ce soir en image. |
| **Ce soir** | Plan de la soirée : note d'observation sur 100 selon la météo, l'obscurité et la Lune, meilleur créneau, frise de la nuit (crépuscules, nuit noire, Lune levée), heures du Soleil et de la Lune, météo heure par heure, objets à viser en priorité, rappel et ajout à l'agenda. |
| **Planètes et Lune** | Positions en direct des planètes : lever, culmination, coucher, magnitude, taille apparente, distance, fraction éclairée, élongation, constellation. La Lune : phase, âge, illumination, rendu réaliste du disque, calendrier des phases. **Globes 3D texturés** (Three.js) que l'on fait tourner du doigt : carte « La Lune en 3D » et globe dans la fiche de chaque planète (Mercure et Uranus : illustration procédurale, signalée comme telle). |
| **ISS et satellites** | Position en direct de l'ISS, de Tiangong et de Hubble sur une carte du monde, trace au sol, zone de visibilité, prochains passages au-dessus de chez vous (heure, direction, hauteur maximale, visibilité, magnitude estimée), export agenda. |
| **Événements** | Les 12 prochains mois : phases de Lune, super Lunes, éclipses de Lune et de Soleil (avec visibilité depuis votre lieu), pluies d'étoiles filantes, oppositions, plus grandes élongations, rapprochements, équinoxes et solstices. Filtres, export `.ics` (un événement ou toute la sélection), rappels. |
| **Catalogue** | Les 110 objets de Messier et les étoiles brillantes : recherche, filtres (catégorie, constellation, magnitude, visible ce soir, instrument), tri, position en direct, meilleur moment de la nuit, difficulté, instrument conseillé, « comment le trouver » (chemin depuis une étoile brillante) et « ce que vous verrez » à l'œil nu, aux jumelles, au télescope. |
| **Système solaire 3D** | Vue 3D (Three.js) des orbites et des positions des planètes, animation du temps, zoom, recentrage. |
| **Apprendre** | Guide du débutant (œil nu, jumelles, télescope, lecture de carte, pollution lumineuse et échelle de Bortle, sécurité), constellations par saison, glossaire et quiz. |
| **Défis et visite guidée** | Défis d'observation adaptés au ciel de la nuit, badges débloqués avec le journal, visite guidée de la nuit (objets à voir, avec lecture vocale en option via la synthèse vocale du navigateur). |
| **Journal** | Carnet d'observations enregistré sur l'appareil (localStorage), statistiques (objets différents, Messier observés, nuits), conditions remplies automatiquement avec la météo, export et import JSON. |

## Nouveautés de la version 2

- **Fond sonore spatial apaisant** : ambiance générée en continu par le navigateur (Web Audio), bouton haut-parleur en haut, volume et carillons réglables dans les réglages. Il démarre seulement après un toucher (règle des navigateurs).
- **Module « En direct »** regroupant les observations et données en temps réel (voir le tableau).
- **Effets animés de la carte du ciel** : étoiles filantes, ISS, Tiangong et Hubble qui se déplacent en direct, ciel qui change de couleur selon la hauteur du Soleil (crépuscules).
- **Mode réalité augmentée** (bouton 📷) : la carte du ciel se superpose à l'image de la caméra arrière. Nécessite HTTPS et l'autorisation de la caméra.
- **Barre d'outils repliable sur mobile** : le bouton 🧰 ouvre et referme les outils de la carte pour dégager le ciel.
- **Globes 3D texturés** de la Lune et des planètes.
- **Défis, badges et visite guidée de la nuit.**
- **Transitions animées** entre les modules (fondu et glissement d'environ 250 ms), micro-animations au toucher des boutons et des fiches, légère vibration sur les actions principales (Android). Tout est désactivé si l'appareil demande un mouvement réduit (`prefers-reduced-motion`).

En plus : **mode nuit rouge** pour préserver la vision nocturne, choix du lieu (géolocalisation, recherche de ville, coordonnées), fuseau horaire du lieu, installation PWA.

## Utilisation

1. Ouvrez le lien ci-dessus.
2. Touchez le nom du lieu en haut pour choisir votre position (par défaut : Paris).
3. Naviguez entre les modules avec la barre du bas (téléphone) ou le menu latéral (ordinateur). Chaque module a aussi une adresse directe, par exemple `#ciel`, `#soiree`, `#iss`.
4. Le bouton lune/soleil en haut active le mode nuit rouge ; la roue dentée ouvre les réglages.

### En local

L'application est statique (pas d'étape de compilation). Servez le dossier avec n'importe quel serveur HTTP :

```bash
python3 -m http.server 8080
# puis ouvrez http://localhost:8080/
```

### Tests

```bash
npm install          # dépendances de développement uniquement
node --test tests/*.test.js
node tools/browser-test.mjs   # Chromium headless, serveur local sur le port 8080, captures dans docs/captures/
```

## Données et sources

Les calculs sont faits dans le navigateur ; aucune donnée personnelle n'est envoyée. Le lieu sert uniquement à interroger la météo et le géocodage d'Open-Meteo.

| Donnée | Source | Licence |
|---|---|---|
| Positions du Soleil, de la Lune et des planètes, éclipses, saisons, phases | [astronomy-engine](https://github.com/cosinekitty/astronomy) 2.1.19 | MIT |
| Propagation des satellites (SGP4) | [satellite.js](https://github.com/shashwatak/satellite-js) 5.0.0 | MIT |
| Éléments orbitaux (TLE) de l'ISS, Tiangong, Hubble | [CelesTrak](https://celestrak.org/) | Données publiques CelesTrak |
| Vue 3D | [Three.js](https://threejs.org/) 0.160.0 | MIT |
| Météo et recherche de villes | [Open-Meteo](https://open-meteo.com/) | CC BY 4.0 |
| Étoiles (jusqu'à la magnitude 6), noms, constellations, Voie lactée, Messier | [d3-celestial](https://github.com/ofrohn/d3-celestial) d'Olaf Frohn | BSD 3 clauses |
| Catalogue d'étoiles sous-jacent | HYG Database / Yale Bright Star Catalog (via d3-celestial) | Domaine public / usage libre avec attribution |
| Tracés des constellations | Stellarium (via d3-celestial) | Voir Stellarium |
| Contours des terres émergées (carte ISS) | Natural Earth (via d3-celestial) | Domaine public |
| Images du Soleil en direct | [NASA SDO](https://sdo.gsfc.nasa.gov/) (Solar Dynamics Observatory) | Données NASA, domaine public |
| Météo spatiale, indice Kp, rayons X, vent solaire, aurores (OVATION) | [NOAA Space Weather Prediction Center](https://www.swpc.noaa.gov/) | Domaine public (gouvernement américain) |
| Prochains lancements | [Launch Library 2](https://thespacedevs.com/llapi) (The Space Devs) | Selon les conditions de The Space Devs |
| Astéroïdes proches et image astronomique du jour | [NASA Open APIs](https://api.nasa.gov/) (NeoWs, APOD), clé publique `DEMO_KEY` | Données NASA |
| Humains dans l'espace | [international-space-station-APIs](https://github.com/corquaid/international-space-station-APIs) (corquaid) | Voir le dépôt |
| Vidéo en direct de l'ISS | [NASA Live](https://www.nasa.gov/live/) | NASA |
| Texture de la Lune (globe 3D) | [NASA SVS, CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/) (carte couleur LROC de 2019) | Domaine public |
| Textures de Vénus, Mars, Jupiter, Saturne et Neptune (globes 3D) | [NASA-3D-Resources](https://github.com/nasa/NASA-3D-Resources) (dépôt GitHub de la NASA) | Domaine public / libre selon les règles NASA |
| Pluies d'étoiles filantes (longitudes solaires, THZ) | Calendrier de l'[International Meteor Organization (IMO)](https://www.imo.net/) | Données factuelles, attribution IMO |

Les bibliothèques sont chargées depuis jsDelivr, avec une copie locale de secours dans `vendor/`.

Les descriptions en français des objets de Messier, le guide et le glossaire ont été rédigés pour cette application.

## Limites connues

- Le mode boussole dépend des capteurs d'orientation du téléphone (autorisation requise sur iOS) ; il n'a pas été testé sur un appareil réel, et la précision dépend de la calibration de la boussole.
- Les TLE perdent en précision avec le temps : au-delà de quelques jours, les heures de passage de l'ISS peuvent dériver de quelques secondes à quelques minutes.
- La météo vient d'un modèle de prévision : vérifiez le ciel réel.
- Les sources du module « En direct » sont des services tiers : elles peuvent être lentes, indisponibles ou limitées (la clé publique `DEMO_KEY` de la NASA a un quota faible). L'application affiche alors un message et réessaie plus tard.
- Le mode réalité augmentée n'a pas été testé sur un téléphone réel ; sans boussole calibrée, l'orientation de la carte superposée peut être imprécise.
- La vibration au toucher (`navigator.vibrate`) n'existe pas sur iPhone.
- Les magnitudes de l'ISS et les taux horaires des essaims (THZ) sont des estimations.

## Licence

Code sous licence MIT. Les données conservent les licences de leurs sources (voir ci-dessus).
