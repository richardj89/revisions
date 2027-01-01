/* La mémoire du jeu : record, drapeaux déjà trouvés et partie en cours.
   Tout est gardé dans le navigateur, et en plus dans l'artefact quand il le permet, pour
   retrouver sa partie sur un autre appareil. */

const Sauvegarde = {
  cle: "drapeaux.progres",
  doc: null,
  enCours: false,
  aRefaire: null,
  dernier: "",

  lire() {
    try {
      return JSON.parse(localStorage.getItem(this.cle)) || {};
    } catch {
      return {};
    }
  },

  ecrire(donnees) {
    const propre = JSON.parse(JSON.stringify(donnees));
    try {
      localStorage.setItem(this.cle, JSON.stringify(propre));
    } catch {
      /* stockage refusé : la partie vit alors seulement dans la page */
    }
    this.envoyer(propre);
  },

  /* Une seule écriture à la fois ; la plus récente attend son tour. */
  async envoyer(donnees) {
    if (!this.doc) return;
    const texte = JSON.stringify(donnees);
    if (texte === this.dernier) return;
    if (this.enCours) {
      this.aRefaire = donnees;
      return;
    }
    this.enCours = true;
    try {
      await this.doc.set(donnees);
      this.dernier = texte;
    } catch {
      /* hors ligne ou refusé : la copie du navigateur suffit */
    }
    this.enCours = false;
    const suite = this.aRefaire;
    this.aRefaire = null;
    if (suite) this.envoyer(suite);
  },

  /* Branche la copie en ligne et rend ce qu'elle contient, ou null. */
  async brancher() {
    try {
      const claude = window.claude;
      if (!claude?.use) return null;
      const [db, personne] = await Promise.all([claude.use("db"), claude.use("user")]);
      if (!db || !personne) return null;
      const id = await personne.id();
      if (!id) return null;
      const doc = db.doc(`data/users/${id}/progres`);
      const vu = await doc.get();
      const contenu = vu.exists ? vu.data() : null;
      if (vu.metadata?.fromCache) return contenu; // copie peut-être périmée : on la lit sans la remplacer
      this.doc = doc;
      this.dernier = JSON.stringify(contenu);
      return contenu;
    } catch {
      return null;
    }
  },

  /* Réunit deux mémoires : le meilleur record, tous les drapeaux trouvés, la partie la plus récente. */
  reunir(a, b) {
    const partie = [a.partie, b.partie].filter(Boolean).sort((x, y) => (y.quand || 0) - (x.quand || 0))[0] || null;
    const videe = Math.max(a.videe || 0, b.videe || 0); // une partie terminée ne doit pas revenir
    return {
      record: Math.max(a.record || 0, b.record || 0),
      vus: [...new Set([...(a.vus || []), ...(b.vus || [])])],
      son: a.son ?? b.son ?? true,
      videe,
      partie: partie && (partie.quand || 0) > videe ? partie : null,
    };
  },
};
