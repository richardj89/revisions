/* Le drapeau qui flotte : l'image est découpée en fines tranches verticales que l'on
   déplace en vague, avec un peu d'ombre et de lumière dans les plis. */

const imagesEnMemoire = new Map();

/* Charge (et garde) l'image d'un drapeau. Si le réseau manque, on réessaie jusqu'à l'avoir :
   mieux vaut attendre que montrer un mauvais drapeau. */
function imageDe(code) {
  if (!imagesEnMemoire.has(code)) {
    imagesEnMemoire.set(
      code,
      new Promise((ok) => {
        const essayer = (pause) => {
          const img = new Image();
          img.decoding = "async";
          img.onload = () => ok(img);
          img.onerror = () => setTimeout(essayer, pause, Math.min(2 * pause, 8000));
          img.src = `svg/${code}.svg`;
        };
        essayer(500);
      }),
    );
  }
  return imagesEnMemoire.get(code);
}

class Drapeau {
  constructor(toile, calme) {
    this.toile = toile;
    this.ctx = toile.getContext("2d");
    this.calme = calme; // vrai si la personne préfère moins de mouvement
    this.anim = 0;
    this.avant = 0;
  }

  /* Prépare le drapeau aux dimensions données (en pixels CSS). Renvoie sa taille réelle. */
  poser(img, largeurMax, hauteurMax) {
    const d = Math.min(window.devicePixelRatio || 1, 2.5);
    const ratio = img.naturalWidth / img.naturalHeight || 1.5;
    const l = Math.min(largeurMax, hauteurMax * ratio);
    const h = l / ratio;
    this.img = img;
    this.d = d;
    this.l = l;
    this.h = h;
    this.marge = Math.ceil(h * 0.07) + 2;

    const tissu = document.createElement("canvas");
    tissu.width = Math.max(1, Math.round(l * d));
    tissu.height = Math.max(1, Math.round(h * d));
    const c = tissu.getContext("2d");
    c.drawImage(img, 0, 0, tissu.width, tissu.height);
    // Un filet discret pour que le blanc se détache du ciel, sauf si le drapeau n'est pas un rectangle
    if (ratio >= 1) {
      c.strokeStyle = "rgba(12, 40, 70, 0.28)";
      c.lineWidth = Math.max(1, d);
      c.strokeRect(c.lineWidth / 2, c.lineWidth / 2, tissu.width - c.lineWidth, tissu.height - c.lineWidth);
    }
    this.tissu = tissu;
    this.toile.width = tissu.width;
    this.toile.height = tissu.height + Math.round(2 * this.marge * d);
    this.toile.style.width = `${l}px`;
    this.toile.style.height = `${h + 2 * this.marge}px`;
    this.dessiner(0);
    return { l, h, marge: this.marge };
  }

  dessiner(t) {
    const { ctx, toile, tissu, d } = this;
    if (!tissu) return;
    const L = tissu.width;
    const H = tissu.height;
    const haut = this.marge * d;
    const pas = Math.max(1, Math.round(d));
    const creux = H * 0.045;
    const onde = 7.2 / L;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, toile.width, toile.height);
    const phase = t * 0.0026;
    for (let x = 0; x < L; x += pas) {
      const p = x / L;
      const force = Math.min(1, p * 1.6); // le tissu est tenu contre le mât
      ctx.drawImage(tissu, x, 0, pas, H, x, haut + force * creux * Math.sin(onde * x - phase), pas, H);
    }
    // Ombre et lumière des plis, seulement sur le tissu
    ctx.globalCompositeOperation = "source-atop";
    const plis = ctx.createLinearGradient(0, 0, L, 0);
    for (let i = 0; i <= 24; i++) {
      const p = i / 24;
      const pente = Math.cos(onde * p * L - phase) * Math.min(1, p * 1.6);
      plis.addColorStop(p, pente > 0 ? `rgba(8, 24, 48, ${0.17 * pente})` : `rgba(255, 255, 255, ${-0.2 * pente})`);
    }
    ctx.fillStyle = plis;
    ctx.fillRect(0, 0, toile.width, toile.height);
  }

  flotter() {
    this.arreter();
    if (this.calme) {
      this.dessiner(600);
      return;
    }
    const pas = (t) => {
      this.anim = requestAnimationFrame(pas);
      if (t - this.avant < 30) return; // une trentaine d'images par seconde suffisent
      this.avant = t;
      this.dessiner(t);
    };
    this.anim = requestAnimationFrame(pas);
  }

  arreter() {
    cancelAnimationFrame(this.anim);
  }
}
