/* Petits bruitages fabriqués par le navigateur, sans fichier audio et sans voix. */

const Sons = {
  actif: true,
  ctx: null,

  pret() {
    if (!this.actif) return null;
    try {
      this.ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      // en pause au départ, et sur iPhone après un appel ou un passage dans une autre app
      if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch {
      return null;
    }
  },

  /* notes : [fréquence, début, durée] en hertz et en secondes */
  jouer(notes, { forme = "triangle", volume = 0.16 } = {}) {
    const ctx = this.pret();
    if (!ctx) return;
    try {
      const t0 = ctx.currentTime + 0.01;
      for (const [f, debut, duree, vers] of notes) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = forme;
        o.frequency.setValueAtTime(f, t0 + debut);
        if (vers) o.frequency.exponentialRampToValueAtTime(vers, t0 + debut + duree);
        g.gain.setValueAtTime(0.0001, t0 + debut);
        g.gain.exponentialRampToValueAtTime(volume, t0 + debut + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + debut + duree);
        o.connect(g).connect(ctx.destination);
        o.start(t0 + debut);
        o.stop(t0 + debut + duree + 0.02);
      }
    } catch {
      /* un bruitage raté ne doit jamais arrêter le jeu */
    }
  },

  toucher() {
    this.jouer([[520, 0, 0.07]], { volume: 0.08 });
  },
  depart() {
    this.jouer([[240, 0, 0.5, 620]], { forme: "sine", volume: 0.05 });
  },
  juste() {
    this.jouer([
      [659, 0, 0.14],
      [880, 0.09, 0.16],
      [1319, 0.18, 0.3],
    ]);
  },
  rate() {
    this.jouer(
      [
        [311, 0, 0.2, 262],
        [233, 0.17, 0.34, 175],
      ],
      { volume: 0.13 },
    );
  },
  etape() {
    this.jouer([
      [523, 0, 0.16],
      [659, 0.12, 0.16],
      [784, 0.24, 0.16],
      [1047, 0.36, 0.42],
      [784, 0.36, 0.42],
    ]);
  },
  fin() {
    this.jouer([
      [523, 0, 0.2],
      [494, 0.18, 0.2],
      [440, 0.36, 0.2],
      [392, 0.54, 0.5],
    ]);
  },
};
