# 🍽️ Meal-planner

Application de préparation de repas : choisissez vos plats pour la semaine (midi/soir) et obtenez automatiquement la liste de courses associée. Application web mobile (PWA installable, fonctionne hors-ligne).

## Fonctionnalités

- **Planning hebdomadaire** : 7 jours × 2 créneaux (midi / soir).
- **Jour des courses personnalisable** : le sélecteur « 🛒 Courses le … » du planning choisit le jour des courses (samedi par défaut) ; les jours planifiés s'ordonnent à partir de ce jour (samedi → vendredi par défaut) et l'onglet Courses rappelle le jour choisi. Réglage persisté localement.
- **Catalogue de 21 plats** avec recherche et filtres par catégorie (volaille, bœuf, poisson, végétarien…), temps de préparation et nombre de portions réglable (les quantités d'ingrédients s'ajustent).
- **Plats personnalisés** : bouton « ＋ Créer un plat personnalisé » dans la sélection. Deux sens de suggestion :
  - **Ingrédients → plat** : saisissez un ou plusieurs ingrédients dispos (séparés par des virgules) puis « 🍳 Proposer » — l'API Mistral propose un plat (prompt inversé), sinon le meilleur plat du catalogue local est proposé (`bestLocalDish`) ; le nom (et les ingrédients) sont pré-remplis.
  - **Plat → ingrédients** : saisissez le nom du plat, les ingrédients sont **suggérés automatiquement** puis modifiables (nom, quantité, unité, rayon).
  - À l'enregistrement, le plat est **persisté** (localStorage + IndexedDB) et rejoint le catalogue (catégorie « Personnalisé », supprimable depuis sa fiche).
- **Suggestions d'ingrédients par l'API Mistral** (`js/mistral.js`) : indiquez votre clé API via l'indicateur discret « API » du formulaire (✓ verte si enregistrée, ✗ rouge + champ de saisie sinon) — elle est **stockée uniquement sur l'appareil** (jamais dans le dépôt) et n'est utilisée que pour appeler `https://api.mistral.ai/v1/chat/completions` (modèle `mistral-small-latest`, réponse JSON validée/normalisée). Le prompt demande **5 à 6 ingrédients max**, **jamais d'eau** (ni « eau tiède »), et **pas de sucre hors desserts** ; le parseur réapplique ces filtres côté client (plafond 6). Sans clé, ou si l'appel échoue (réseau, CORS, 401…), l'app retombe automatiquement sur la **base locale** (`js/data/ingredients.js`, insensible aux accents).
- **Onglet « 📖 Recette »** : liste les plats sélectionnés dans le planning ; la fiche d'un plat affiche ses ingrédients (ajustés aux portions) et un bouton **« ✨ Étapes IA »** qui appelle l'API Mistral (clé enregistrée) pour afficher les **étapes de préparation** générées, mises en cache à l'écran.
- **Liste de courses automatique** : les ingrédients de tous les plats sélectionnés sont fusionnés (quantités additionnées, unités normalisées : kg/g, L/ml, cuillères converties), groupés **par rayon** de supermarché, avec cases à cocher, barre de progression et copie dans le presse-papiers.
- **Persistance locale** : le planning et les cases cochées sont conservés entre les visites via `localStorage` **et** `IndexedDB` (double stockage : si le navigateur efface l'un à la fermeture, l'autre conserve l'historique).
- **Installable et hors-ligne** : manifeste PWA + service worker (fonctionne sans réseau après le premier chargement).

## Installer l'app sur l'écran d'accueil

- **Android (Chrome ou Ecosia)** : ouvrir l'URL → menu ⋮ → **« Installer l'application »** (ou bannière d'installation dans la barre d'adresse) → confirmer. L'app s'ouvre en plein écran et fonctionne hors-ligne après la 1ʳᵉ visite.
- **iPhone (Safari)** : ouvrir l'URL → bouton **Partager** → **« Sur l'écran d'accueil »** → « Ajouter ». Pas de bannière automatique sur iOS : l'ajout est manuel. Une fois ajoutée, les données persistent (sinon iOS peut purger le stockage d'un site non utilisé ~7 jours).
- Retrait : appui long sur l'icône → « Supprimer ».

## Lancer l'application

C'est une application web statique, aucune compilation n'est nécessaire :

```bash
cd meal-planner
npm start          # sert le dossier sur http://localhost:8000
# ou : python3 -m http.server 8000
```

Ouvrir ensuite `http://localhost:8000` dans un navigateur. Sur mobile, utiliser « Ajouter à l'écran d'accueil » pour l'installer comme une application. Pour un accès depuis un téléphone sur le même réseau, lancer le serveur sur l'interface locale (`python3 -m http.server 8000 --bind 0.0.0.0`) puis ouvrir l'adresse IP de la machine.

## Tests

```bash
npm test           # node --test tests/
```

Les tests couvrent la conversion d'unités, la mise à l'échelle des portions, la fusion des ingrédients, le tri par rayon, le format texte de la liste et l'intégrité de la base de recettes.

## Structure

```
meal-planner/
├── index.html                  # page principale
├── manifest.webmanifest        # PWA (installable)
├── sw.js                       # service worker (mode hors-ligne)
├── css/style.css               # styles mobile-first
├── js/
│   ├── app.js                  # interface (planning, sélecteur, courses)
│   ├── days.js                 # jours de la semaine + ordre du planning selon le jour de courses
│   ├── shopping.js             # logique pure : agrégation de la liste de courses
│   ├── store.js                # persistance localStorage
│   └── data/recipes.js         # catalogue des plats et ingrédients
├── icons/                      # icônes PWA (SVG + PNG générés)
├── scripts/make-icons.mjs      # régénère les icônes PNG : node scripts/make-icons.mjs
└── tests/                      # tests unitaires (node --test)
```

## Ajouter un plat

Ajouter une entrée dans `js/data/recipes.js` :

```js
{
  id: "mon-plat",
  name: "Nom du plat",
  category: "Volaille",          // catégorie affichée dans les filtres
  time: 30,                      // minutes
  servings: 4,                   // portions de référence
  ingredients: [
    { name: "Poulet", qty: 500, unit: "g", aisle: "Boucherie" },
    // unités : g, kg, ml, cl, l, c. à soupe, c. à café,
    // pièce, gousse, tranche, boîte, paquet, brique, sachet, botte, pincée
    // rayons : voir AISLE_ORDER dans js/shopping.js
  ],
}
```
