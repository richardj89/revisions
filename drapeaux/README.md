# Drapeaux du monde

Un jeu pour apprendre **200 drapeaux** : le drapeau flotte, son pays est en rouge
sur la carte, et il faut choisir le bon nom parmi quatre.

## Les règles

- **5 cœurs** : chaque erreur en coûte un. Au cinquième, la partie s'arrête, on
  voit son score et on peut rejouer.
- **10 étapes de 20 drapeaux**, des plus connus aux moins connus. Le but est
  d'aller jusqu'à 200.
- Après chaque réponse, une petite fiche donne la capitale et une astuce pour
  retenir le drapeau.
- Un drapeau raté revient sept questions plus tard, pour avoir une deuxième chance.
- La partie en cours et le record sont gardés : on peut fermer et continuer après,
  même sur un autre appareil avec le même compte Claude. Un compte garde une seule
  partie, la plus avancée.
- « Voir les drapeaux » permet de feuilleter les 200 fiches sans jouer.

## L'ouvrir sur un ordinateur

Le jeu lit sa carte dans un fichier à part : un double-clic sur `index.html` ne
suffit donc pas. Depuis la racine du dépôt :

```sh
python3 -m http.server
```

puis ouvrir <http://localhost:8000/drapeaux/>.

## Les fichiers

| Fichier           | Rôle                                                            |
| ----------------- | --------------------------------------------------------------- |
| `index.html`      | La page, avec Filou le renard                                   |
| `styles.css`      | Les couleurs (jour et nuit) et la mise en page                  |
| `pays.js`         | **Le contenu** : noms, capitales, astuces, étapes, drapeaux proches |
| `jeu.js`          | Le déroulé : questions, cœurs, étapes, fin, album               |
| `planete.js`      | La planète et la carte                                          |
| `drapeau.js`      | Le drapeau qui flotte                                           |
| `sons.js`         | Les petits bruitages                                            |
| `sauvegarde.js`   | La partie et le record, sur l'appareil et dans l'artefact Claude |
| `data/monde.json` | Les contours des pays et la place des capitales                 |
| `svg/`            | Les 200 drapeaux, nommés par code de pays                       |

Les 200 drapeaux comptent les pays et trois nations du Royaume-Uni : l'Angleterre,
l'Écosse et le pays de Galles.

## Sources

- Drapeaux : fichiers « Flag of … » de [Wikimedia Commons](https://commons.wikimedia.org),
  allégés. La licence de chacun est indiquée sur sa page Commons.
- Carte : [Visionscarto World Atlas](https://github.com/visionscarto/world-atlas)
  (BSD-3-Clause), d'après [Natural Earth](https://www.naturalearthdata.com) (domaine public).
- Polices : Andika (SIL International) et Lilita One (Juan Montoreano), licence
  OFL 1.1, dont le texte est dans `polices/`.
