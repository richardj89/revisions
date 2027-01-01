/* La mémoire du jeu : record, drapeaux déjà trouvés et partie en cours.
   Tout est gardé dans le navigateur, et en plus dans l'artefact quand il le permet : on retrouve
   ainsi sa partie sur un autre appareil, ou quand le navigateur a tout oublié. */

const Sauvegarde = {
  cle: "drapeaux.progres",
  ici: null, // ce que le jeu a confié en dernier
  enLigne: null, // ce que contient la copie en ligne
  doc: null, // branché quand la copie en ligne a vraiment répondu
  enCours: false,

  lire() {
    try {
      return JSON.parse(localStorage.getItem(this.cle)) || {};
    } catch {
      return {};
    }
  },

  ecrire(donnees) {
    this.ici = this.reunir(donnees, {});
    try {
      localStorage.setItem(this.cle, JSON.stringify(this.ici));
    } catch {
      /* stockage refusé : la partie vit alors seulement dans la page */
    }
    this.envoyer();
  },

  /* Une seule écriture à la fois, et seulement s'il y a du nouveau. On envoie ce qu'on a, réuni à ce
     qui est déjà en ligne : une partie plus avancée, jouée sur un autre appareil, n'est jamais écrasée. */
  async envoyer(encore = true) {
    if (!this.doc || !this.ici || this.enCours) return;
    const donnees = this.reunir(this.ici, this.enLigne, true);
    if (this.trace(donnees) === this.trace(this.enLigne)) return;
    this.enCours = true;
    try {
      await Promise.race([this.doc.set(donnees), new Promise((_, tropLong) => setTimeout(tropLong, 10000))]);
      this.enLigne = donnees;
      this.enCours = false;
      this.envoyer(); // ce qui a été joué pendant ce temps
    } catch {
      // refusé ou sans réponse : on réessaie une fois, puis à la prochaine question
      this.enCours = false;
      if (encore) setTimeout(() => this.envoyer(false), 1000 + 2000 * Math.random());
    }
  },

  /* Suit la copie en ligne : recevoir(contenu, premiere) est appelé quand elle répond, puis quand un
     autre appareil a joué. Se termine à la première vraie réponse, ou s'il n'y a pas de copie en ligne. */
  async suivre(recevoir) {
    try {
      const claude = window.claude;
      const [db, personne] = await Promise.all([claude?.use?.("db"), claude?.use?.("user")]);
      const id = db && (await personne?.id());
      if (!id) return;
      const doc = db.doc(`data/users/${id}/progres`);
      await new Promise((repondu) => {
        const nouvelle = (vu) => {
          const { fromCache, hasPendingWrites } = vu.metadata;
          if (hasPendingWrites || (fromCache && this.doc)) return; // notre propre écriture, ou un simple rappel
          const contenu = this.reunir(vu.exists ? vu.data() : {}, {});
          const premiere = !fromCache && !this.doc;
          if (!fromCache) {
            // une copie venue du cache est peut-être périmée : on la montre, mais on n'écrit qu'après la vraie réponse
            this.enLigne = contenu;
            this.doc = doc;
            repondu();
          }
          recevoir(contenu, premiere);
        };
        const ecouter = () =>
          doc.onSnapshot(nouvelle, (erreur) => {
            repondu();
            if (erreur?.code === "unavailable") setTimeout(ecouter, 15000);
          });
        ecouter();
      });
    } catch {
      /* pas de copie en ligne : celle du navigateur suffit */
    }
  },

  /* Une partie que l'on peut continuer. */
  valable: (p) =>
    Boolean(p?.coeurs > 0 && p.file?.length && Array.isArray(p.trouves) && Array.isArray(p.rates) && p.file.every((c) => PAYS[c])),

  /* Réunit deux mémoires : le meilleur record, tous les drapeaux trouvés, et une seule partie.
     Celle d'ici passe d'abord, sauf si la même a avancé ailleurs, ou si elle a été commencée à
     l'aveugle, sans savoir qu'il y en avait déjà une. Avec laPlusAvancee, c'est celle qui a le plus
     de drapeaux, quelle qu'elle soit.
     Rend toujours une copie neuve : ce qui vient de la copie en ligne est figé, et le jeu doit pouvoir
     faire avancer la partie. */
  reunir(ici, ailleurs, laPlusAvancee = false) {
    // fin : la dernière partie finie ou effacée. Ses vieilles copies ne reviennent pas.
    const fin = (ailleurs.fin?.quand || 0) > (ici.fin?.quand || 0) ? ailleurs.fin : ici.fin;
    const vivante = (p) => (this.valable(p) && (!fin || p.quand > fin.quand || p.trouves.length > fin.trouves) ? p : null);
    const p = vivante(ici.partie);
    const q = vivante(ailleurs.partie);
    const plusLoin = p && q && (q.trouves.length - p.trouves.length || q.quand - p.quand) > 0;
    const meme = p && q && p.trouves.slice(0, 3).every((c, i) => c === q.trouves[i]); // l'ordre est tiré au sort
    return JSON.parse(
      JSON.stringify({
        record: Math.max(ici.record || 0, ailleurs.record || 0),
        vus: [...new Set([...(ici.vus || []), ...(ailleurs.vus || [])])],
        son: ici.son ?? ailleurs.son,
        fin,
        partie: !p || (plusLoin && (laPlusAvancee || meme || p.aveugle)) ? q : p,
      }),
    );
  },

  /* L'heure, toujours après la dernière connue : l'horloge d'un autre appareil avance peut-être. */
  heure: (m) => Math.max(Date.now(), (m.fin?.quand || 0) + 1, (m.partie?.quand || 0) + 1),

  /* Deux mémoires qui laissent la même trace disent la même chose. */
  trace: (m) => [m.record, m.vus.length, m.son, m.fin?.quand, m.partie?.quand].join(),
};
