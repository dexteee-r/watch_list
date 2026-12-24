# Direction artistique : « Générique »

Watch List se présente comme un début de film. Des titres immenses, une seule affiche à
l'écran, un fond presque noir, et rien d'autre. Avant d'ajouter un élément, la question est :
est-ce qu'il aurait sa place sur un carton de générique ?

Les valeurs vivent dans `src/index.css` (couleurs, tailles, durées) et `src/motion.js`
(mêmes durées pour framer-motion). On n'écrit jamais une couleur ou une durée en dur ailleurs.

## Les règles

1. **Le titre est le décor.** Jost, graisse 400, très grand et serré. Pas de titre en gras,
   pas de majuscules décoratives.
2. **La couleur vient des affiches.** L'interface n'a que du noir chaud, du blanc cassé et
   leurs intermédiaires. Seule exception : `alert`, pour les erreurs.
3. **Une affiche à la fois** sur « Ma liste » et la fiche. Découvrir est la seule grille.
4. **Ni cadre, ni ombre, ni coin arrondi, ni icône.** Un filet d'un pixel sépare, un mot
   souligné se clique. Le bouton plein est réservé à l'action principale de l'écran.
5. **Les réglages parlent.** Les filtres forment une phrase plutôt qu'un formulaire.
6. **Rien n'est caché derrière le survol.** Tout ce qui se fait à la souris se fait au doigt
   et au clavier.

## Couleurs

| Jeton | Rôle |
|---|---|
| `ground` | fond de page |
| `raised` | panneau posé dessus (suggestions, affiche en attente) |
| `ink` | texte principal, bouton plein, épisode vu |
| `soft` | texte secondaire |
| `dim` | grands titres au repos. Jamais du petit texte : contraste insuffisant |
| `line`, `cell` | filets, épisode non vu |
| `alert` | erreurs |

## Mouvement

Un mouvement doit montrer d'où vient une chose ou confirmer un geste. Plus une action est
fréquente, plus son animation est courte.

| Durée | Pour |
|---|---|
| `quick` 160 ms | réponse à un geste : survol, appui |
| `base` 320 ms | un état change : épisode coché, page en fondu |
| `ample` 620 ms | un objet se déplace : affiche, titre |

| Mouvement | Où | Technique |
|---|---|---|
| Shared element transition | l'affiche va de la liste à la fiche, et revient | `navigation.js`, View Transitions |
| Wipe (volet, `clip-path`) | changement d'affiche, première affiche de la connexion | `.wipe` |
| Bobine (les affiches défilent) | connexion, une toutes les 4,5 s | `PosterReel.jsx` |
| Line reveal (ligne qui se lève) | titre de la fiche, connexion | `.rise-line` |
| Stagger (cascade) | entrée des listes, plafonnée à 10 éléments | `rise` dans `motion.js` |
| Vague | « Tout vu » remplit la saison case par case | `.episode`, `--i` |
| Press feedback | le bouton s'enfonce | `.btn:active` |

L'easing est `ease-out` partout (départ franc, arrivée douce), sauf le volet, en `ease-travel`.
On n'anime que `transform`, `opacity` et `clip-path`. Le réglage système « moins de
mouvement » supprime les déplacements ; il ne reste que de courts fondus.

## Lexique

- **Design token** : une valeur nommée (couleur, durée, taille) définie à un seul endroit.
- **Hiérarchie visuelle** : ce que l'œil voit en premier. Ici : titre, affiche, épisode à suivre.
- **Espace négatif** : le vide laissé exprès autour d'un élément pour le mettre en valeur.
- **Échelle typographique** : suite fixe de tailles. `display`, `title`, `lead`, puis le texte.
- **Chiffres tabulaires** : chiffres de même largeur, pour qu'un compteur ne tremble pas.
- **Affordance** : ce qui montre qu'un élément se clique. Ici, le soulignement.
- **Easing** : la façon dont un mouvement accélère et ralentit.
- **Stagger** : des éléments qui partent l'un après l'autre.
- **Hover intent** : court délai avant de réagir au survol, contre les passages involontaires.
- **Interface optimiste** : l'écran répond tout de suite, le serveur confirme ensuite.
- **Interruptible** : une animation qu'on peut rediriger en route, sans file d'attente.
- **Jank** : saccades quand le navigateur ne suit pas.
- **Reduced motion** : réglage système qui demande moins de mouvement.
