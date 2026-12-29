# Astronomie en direct

Application web progressive (PWA) en français pour les astronomes amateurs, débutants comme confirmés : le ciel en temps réel, animé, avec tout ce qu'il faut pour préparer et consigner ses observations.

**En ligne : https://provoxys.github.io/astronomie-en-direct/**

Aucune installation ni compte : l'application fonctionne dans le navigateur, sur téléphone comme sur ordinateur. Elle peut être installée sur l'écran d'accueil et continue de fonctionner hors ligne (sauf météo et éléments orbitaux récents, qui demandent le réseau).

## Fonctionnalités

| Module | Contenu |
|---|---|
| **Ciel en direct** | Carte du ciel animée (canvas 2D) : ~5 000 étoiles jusqu'à la magnitude 6, constellations et leurs noms français, Voie lactée, objets de Messier, Soleil, Lune (phase rendue), planètes, écliptique. Glisser pour se déplacer, pincer ou molette pour zoomer, toucher un astre pour sa fiche. Recherche d'astres, calques, mode boussole (capteurs du téléphone), voyage dans le temps (accéléré, ralenti, pause), export de la carte du ciel de ce soir en image. |
| **Ce soir** | Plan de la soirée : note d'observation sur 100 selon la météo, l'obscurité et la Lune, meilleur créneau, frise de la nuit (crépuscules, nuit noire, Lune levée), heures du Soleil et de la Lune, météo heure par heure, objets à viser en priorité, rappel et ajout à l'agenda. |
| **Planètes et Lune** | Positions en direct des planètes : lever, culmination, coucher, magnitude, taille apparente, distance, fraction éclairée, élongation, constellation. La Lune : phase, âge, illumination, rendu réaliste du disque, calendrier des phases. |
| **ISS et satellites** | Position en direct de l'ISS, de Tiangong et de Hubble sur une carte du monde, trace au sol, zone de visibilité, prochains passages au-dessus de chez vous (heure, direction, hauteur maximale, visibilité, magnitude estimée), export agenda. |
| **Événements** | Les 12 prochains mois : phases de Lune, super Lunes, éclipses de Lune et de Soleil (avec visibilité depuis votre lieu), pluies d'étoiles filantes, oppositions, plus grandes élongations, rapprochements, équinoxes et solstices. Filtres, export `.ics` (un événement ou toute la sélection), rappels. |
| **Catalogue** | Les 110 objets de Messier et les étoiles brillantes : recherche, filtres (catégorie, constellation, magnitude, visible ce soir, instrument), tri, position en direct, meilleur moment de la nuit, difficulté, instrument conseillé, « comment le trouver » (chemin depuis une étoile brillante) et « ce que vous verrez » à l'œil nu, aux jumelles, au télescope. |
| **Système solaire 3D** | Vue 3D (Three.js) des orbites et des positions des planètes, animation du temps, zoom, recentrage. |
| **Apprendre** | Guide du débutant (œil nu, jumelles, télescope, lecture de carte, pollution lumineuse et échelle de Bortle, sécurité), constellations par saison, glossaire et quiz. |
| **Journal** | Carnet d'observations enregistré sur l'appareil (localStorage), statistiques (objets différents, Messier observés, nuits), conditions remplies automatiquement avec la météo, export et import JSON. |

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
| Pluies d'étoiles filantes (longitudes solaires, THZ) | Calendrier de l'[International Meteor Organization (IMO)](https://www.imo.net/) | Données factuelles, attribution IMO |

Les bibliothèques sont chargées depuis jsDelivr, avec une copie locale de secours dans `vendor/`.

Les descriptions en français des objets de Messier, le guide et le glossaire ont été rédigés pour cette application.

## Limites connues

- Le mode boussole dépend des capteurs d'orientation du téléphone (autorisation requise sur iOS) ; il n'a pas été testé sur un appareil réel, et la précision dépend de la calibration de la boussole.
- Les TLE perdent en précision avec le temps : au-delà de quelques jours, les heures de passage de l'ISS peuvent dériver de quelques secondes à quelques minutes.
- La météo vient d'un modèle de prévision : vérifiez le ciel réel.
- Les magnitudes de l'ISS et les taux horaires des essaims (THZ) sont des estimations.

## Licence

Code sous licence MIT. Les données conservent les licences de leurs sources (voir ci-dessus).
