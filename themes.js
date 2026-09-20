/*
 * themes.js — Le contenu des révisions d'Ella.
 *
 * 👉 POUR AJOUTER UN THÈME PLUS TARD : ajoute simplement un objet dans le
 *    tableau THEMES (tout en bas du fichier). Trois sortes de thèmes :
 *
 *    1) type: "multiplication"  → les questions sont fabriquées toutes seules
 *       à partir des tables choisies (rien d'autre à écrire).
 *
 *    2) type: "quiz"            → tu écris toi-même une liste de questions.
 *       Chaque question = { question, choix: [...], reponse: "la bonne" }
 *       Exemple tout en bas du fichier (commenté).
 *
 *    3) type: "genere"          → le thème fabrique lui-même ses questions
 *       avec une fonction `generer(nombre, familles)`. C'est ce que fait le
 *       thème de solfège ci-dessous (il dessine même de petites portées).
 *
 * Chaque thème a aussi : id, titre, emoji, couleur, et une petite phrase.
 */

/* =========================================================================
   SOLFÈGE · Leçon 1 : la lecture relative et la gamme
   -------------------------------------------------------------------------
   On travaille exactement ce qu'il y a sur la feuille :
     • lire une suite de notes à partir d'une note de départ (lecture relative)
     • reconnaître si ça monte, si ça descend ou si c'est répété
     • connaître la gamme Do Ré Mi Fa Sol La Si (dans les deux sens)
     • le vocabulaire : gamme, notes conjointes, ascendant, descendant
   ========================================================================= */

const NOTES = ["Do", "Ré", "Mi", "Fa", "Sol", "La", "Si"];

// La gamme tourne en rond : après Si on revient à Do.
const noteA = (i) => NOTES[((i % 7) + 7) % 7];

const auHasard = (arr) => arr[Math.floor(Math.random() * arr.length)];

function melanger(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 4 réponses possibles : la bonne + des notes voisines dans la gamme.
function choixAutourDe(index, nb) {
  const set = new Set([noteA(index)]);
  for (const d of melanger([1, -1, 2, -2, 3, -3])) {
    if (set.size >= (nb || 4)) break;
    set.add(noteA(index + d));
  }
  return melanger([...set]);
}

// ---- Une petite portée dessinée (SVG) -----------------------------------
// `hauteurs` = la place de chaque note (0 = la note de départ, +1 = un cran
// plus haut, -1 = un cran plus bas). `etiquette` = le nom écrit sous la
// première note, comme sur la feuille de la maîtresse.
function porteeSVG(hauteurs, etiquette, description) {
  const pas = 46;          // espace entre deux notes
  const x0 = 38;           // marge à gauche
  const yMid = 56;         // la ligne du milieu
  const interligne = 22;   // écart entre deux lignes de la portée
  const largeur = x0 * 2 + pas * (hauteurs.length - 1);

  const lignes = [yMid - interligne, yMid, yMid + interligne]
    .map((y) => `<line x1="10" y1="${y}" x2="${largeur - 10}" y2="${y}" stroke="#C9C4E8" stroke-width="3" stroke-linecap="round" />`)
    .join("");

  const notes = hauteurs
    .map((h, i) => {
      const cx = x0 + i * pas;
      const cy = yMid - h * (interligne / 2);
      return `<ellipse cx="${cx}" cy="${cy}" rx="11" ry="8.5" fill="#2D2A45" transform="rotate(-18 ${cx} ${cy})" />`;
    })
    .join("");

  const nom = etiquette
    ? `<text x="${x0}" y="104" text-anchor="middle" class="portee__nom">${etiquette}</text>`
    : "";

  return `<svg class="portee" viewBox="0 0 ${largeur} 112" role="img" aria-label="${description}">${lignes}${notes}${nom}</svg>`;
}

// Fabrique une suite de notes conjointes (elles se suivent) ou répétées,
// en restant bien au milieu de la portée pour que ça reste lisible.
function suiteDeNotes(nb, avecRepetition) {
  const hauteurs = [0];
  for (let i = 1; i < nb; i++) {
    const possibles = [1, -1];
    if (avecRepetition) possibles.push(0);
    let pas = auHasard(possibles);
    // On reste entre -2 et +2 pour ne pas sortir de la portée.
    if (hauteurs[i - 1] + pas > 2 || hauteurs[i - 1] + pas < -2) pas = -pas;
    hauteurs.push(hauteurs[i - 1] + pas);
  }
  return hauteurs;
}

// ---- Les familles d'exercices -------------------------------------------

// 🎵 Lire les notes : on donne la première note, l'enfant lit la suite.
function exoLecture() {
  const depart = Math.floor(Math.random() * 7);
  const hauteurs = suiteDeNotes(3 + Math.floor(Math.random() * 2), true);
  const arrivee = depart + hauteurs[hauteurs.length - 1];
  const nomDepart = noteA(depart);
  return {
    famille: "lecture",
    factKey: "lecture",
    visuel: porteeSVG(hauteurs, nomDepart, `Suite de ${hauteurs.length} notes qui commence par ${nomDepart}`),
    prompt: `La première note est <b>${nomDepart}</b>.<br />Quelle est la <b>dernière</b> note&nbsp;?`,
    aria: `La première note est ${nomDepart}. Quelle est la dernière note ?`,
    choices: choixAutourDe(arrivee, 4),
    answer: noteA(arrivee),
    choixStyle: "notes",
  };
}

// ⬆️⬇️ Monte ou descend : le mouvement, comme dans l'exercice A de la feuille.
function exoSens() {
  const type = auHasard(["monte", "descend", "repete"]);
  const nb = 3 + Math.floor(Math.random() * 2);
  let hauteurs;
  if (type === "monte") hauteurs = Array.from({ length: nb }, (_, i) => i - 1);
  else if (type === "descend") hauteurs = Array.from({ length: nb }, (_, i) => 1 - i);
  else hauteurs = Array.from({ length: nb }, () => 0);

  const bonnes = { monte: "Ça monte ⬆️", descend: "Ça descend ⬇️", repete: "C'est répété ➡️" };
  return {
    famille: "sens",
    factKey: "sens",
    visuel: porteeSVG(hauteurs, "", `Suite de notes qui ${type === "repete" ? "se répètent" : type}`),
    prompt: `Ces notes, qu'est-ce qu'elles font&nbsp;?`,
    aria: "Ces notes, qu'est-ce qu'elles font ?",
    choices: melanger([bonnes.monte, bonnes.descend, bonnes.repete]),
    answer: bonnes[type],
    choixStyle: "mots",
  };
}

// ⬆️⬇️ Monte ou descend, version écrite : une petite gamme à reconnaître.
function exoSensEcrit() {
  const monte = Math.random() < 0.5;
  const depart = Math.floor(Math.random() * 7);
  const suite = [0, 1, 2, 3]
    .map((d) => noteA(depart + (monte ? d : -d)))
    .join(" · ");
  return {
    famille: "sens",
    factKey: "sens",
    prompt: `Cette gamme, elle monte ou elle descend&nbsp;?<br /><span class="suite">${suite}</span>`,
    aria: `La gamme ${suite} monte ou descend ?`,
    choices: melanger(["Elle monte ⬆️", "Elle descend ⬇️"]),
    answer: monte ? "Elle monte ⬆️" : "Elle descend ⬇️",
    choixStyle: "mots",
  };
}

// 🎼 La gamme : la note d'après, la note d'avant, la note qui manque.
function exoGammeSuivante() {
  const i = Math.floor(Math.random() * 7);
  const monte = Math.random() < 0.5;
  const cible = i + (monte ? 1 : -1);
  return {
    famille: "gamme",
    factKey: "gamme",
    prompt: monte
      ? `Quelle note vient <b>juste après</b> ${noteA(i)}&nbsp;?<small class="question__hint">en montant ⬆️</small>`
      : `Quelle note vient <b>juste avant</b> ${noteA(i)}&nbsp;?<small class="question__hint">en descendant ⬇️</small>`,
    aria: monte
      ? `Quelle note vient juste après ${noteA(i)} en montant ?`
      : `Quelle note vient juste avant ${noteA(i)} en descendant ?`,
    choices: choixAutourDe(cible, 4),
    answer: noteA(cible),
    choixStyle: "notes",
  };
}

function exoGammeTrou() {
  const depart = Math.floor(Math.random() * 7);
  const monte = Math.random() < 0.5;
  const sens = monte ? 1 : -1;
  const trou = 1 + Math.floor(Math.random() * 2); // la 2e ou la 3e note
  const suite = [0, 1, 2, 3].map((d) => (d === trou ? "<b>?</b>" : noteA(depart + d * sens)));
  const cible = depart + trou * sens;
  return {
    famille: "gamme",
    factKey: "gamme",
    prompt: `Quelle note manque&nbsp;?<br /><span class="suite">${suite.join(" · ")}</span><small class="question__hint">${monte ? "la gamme monte ⬆️" : "la gamme descend ⬇️"}</small>`,
    aria: `Quelle note manque dans la suite ${suite.join(" ")} ?`,
    choices: choixAutourDe(cible, 4),
    answer: noteA(cible),
    choixStyle: "notes",
  };
}

// 💡 Les mots du solfège (la petite leçon dans le cadre bleu de la feuille).
const MOTS = [
  {
    prompt: `Une gamme <b>ascendante</b>, ça va…`,
    choices: ["du grave vers l'aigu ⬆️", "de l'aigu vers le grave ⬇️"],
    answer: "du grave vers l'aigu ⬆️",
  },
  {
    prompt: `Une gamme <b>descendante</b>, ça va…`,
    choices: ["de l'aigu vers le grave ⬇️", "du grave vers l'aigu ⬆️"],
    answer: "de l'aigu vers le grave ⬇️",
  },
  {
    prompt: `Des notes <b>conjointes</b>, ce sont des notes…`,
    choices: ["juste à côté l'une de l'autre", "très loin l'une de l'autre"],
    answer: "juste à côté l'une de l'autre",
  },
  {
    prompt: `Une <b>gamme</b>, c'est…`,
    choices: ["une suite de notes qui se suivent", "deux notes très éloignées"],
    answer: "une suite de notes qui se suivent",
  },
  {
    prompt: `Après <b>Si</b>, la gamme recommence par…`,
    choices: ["Do", "La", "Mi", "Fa"],
    answer: "Do",
  },
  {
    prompt: `Avant <b>Do</b>, en descendant, il y a…`,
    choices: ["Si", "Ré", "Sol", "La"],
    answer: "Si",
  },
];

let potMots = [];
function exoMots() {
  if (!potMots.length) potMots = melanger(MOTS);
  const q = potMots.pop();
  return {
    famille: "mots",
    factKey: "mots",
    prompt: q.prompt,
    aria: q.prompt.replace(/<[^>]+>/g, ""),
    choices: melanger(q.choices),
    answer: q.answer,
    choixStyle: q.choices.length > 2 || q.choices[0].length > 6 ? "mots" : "notes",
  };
}

const FABRIQUES = {
  lecture: [exoLecture],
  sens: [exoSens, exoSensEcrit],
  gamme: [exoGammeSuivante, exoGammeTrou],
  mots: [exoMots],
};

// Combien de questions de chaque famille dans une partie « tout mélangé ».
const POIDS = { lecture: 4, sens: 3, gamme: 3, mots: 2 };

const THEMES = [
  {
    id: "tables",
    titre: "Les tables de multiplication",
    court: "Calcul",
    emoji: "✖️",
    couleur: "#7C5CFC",
    phrase: "De 2 à 10 — deviens la championne du calcul !",
    type: "multiplication",
    tables: [2, 3, 4, 5, 6, 7, 8, 9, 10],
  },

  {
    id: "solfege",
    titre: "Solfège : la lecture relative",
    court: "Solfège",
    emoji: "🎵",
    couleur: "#4ECDC4",
    phrase: "Leçon 1 : lis les notes et connais ta gamme !",
    type: "genere",

    // Les familles d'exercices proposées avant de jouer.
    familles: [
      { id: "lecture", titre: "Lire les notes", emoji: "🎵", aide: "sur la portée" },
      { id: "sens", titre: "Monte ou descend", emoji: "⬆️", aide: "le mouvement" },
      { id: "gamme", titre: "La gamme", emoji: "🎼", aide: "Do Ré Mi Fa…" },
      { id: "mots", titre: "Les mots", emoji: "💡", aide: "la petite leçon" },
    ],

    // Fabrique une manche de `nombre` questions, dans les familles choisies.
    generer(nombre, familles) {
      const choisies = familles && familles.length
        ? familles.filter((f) => FABRIQUES[f])
        : Object.keys(FABRIQUES);

      const sac = [];
      choisies.forEach((f) => {
        for (let k = 0; k < (POIDS[f] || 1); k++) sac.push(f);
      });

      const plan = [];
      while (plan.length < nombre) plan.push(...melanger(sac));

      return plan.slice(0, nombre).map((f) => auHasard(FABRIQUES[f])());
    },
  },

  // ─────────────────────────────────────────────────────────────────────
  // Les prochains thèmes viendront ici. Exemple prêt à l'emploi (à dé-commenter) :
  //
  // {
  //   id: "lecture",
  //   titre: "Les sons et les mots",
  //   emoji: "📖",
  //   couleur: "#FFC93C",
  //   phrase: "Lis bien, choisis le bon mot !",
  //   type: "quiz",
  //   questions: [
  //     { question: "Quel mot contient le son « ou » ?", choix: ["chat", "loup", "lit"], reponse: "loup" },
  //     { question: "Combien de syllabes dans « ba-teau » ?", choix: ["1", "2", "3"], reponse: "2" },
  //   ],
  // },
  // ─────────────────────────────────────────────────────────────────────
];
