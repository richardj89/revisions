/* La planète : une carte du monde dessinée comme un puzzle posé sur un globe.

   Chaque point de la carte est gardé sous forme de vecteur sur la sphère. Pour dessiner,
   on tourne la sphère vers le pays voulu puis on l'aplatit (projection azimutale
   équivalente, qui respecte les surfaces). Le globe entier de l'accueil utilise la même
   carte avec une projection orthographique. */

const RAD = Math.PI / 180;

const surSphere = (lon, lat) => {
  const c = Math.cos(lat * RAD);
  return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)];
};
const surCarte = ([x, y, z]) => [Math.atan2(y, x) / RAD, Math.asin(Math.max(-1, Math.min(1, z))) / RAD];
const angleEntre = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

/* Lit le fichier TopoJSON une fois pour toutes : les polygones (pour les remplir) et les
   traits (pour les frontières et les côtes), chacun avec sa position pour savoir s'il est visible. */
function lireMonde(topo) {
  const { scale, translate } = topo.transform;
  const arcs = topo.arcs.map((arc) => {
    const v = new Float32Array(arc.length * 3);
    let x = 0;
    let y = 0;
    arc.forEach(([dx, dy], i) => {
      x += dx;
      y += dy;
      v.set(surSphere(x * scale[0] + translate[0], y * scale[1] + translate[1]), i * 3);
    });
    return v;
  });

  const calotte = (v) => {
    const c = [0, 0, 0];
    for (let i = 0; i < v.length; i++) c[i % 3] += v[i];
    const n = Math.hypot(c[0], c[1], c[2]) || 1;
    c[0] /= n;
    c[1] /= n;
    c[2] /= n;
    let r = 0;
    for (let i = 0; i < v.length; i += 3) r = Math.max(r, angleEntre(c, [v[i], v[i + 1], v[i + 2]]));
    return { c, r };
  };

  const voisins = arcs.map(() => []);
  const polygones = [];
  for (const g of topo.objects.terres.geometries) {
    for (const poly of g.arcs) {
      const anneaux = poly.map((refs) => {
        const morceaux = refs.map((ref) => {
          voisins[ref < 0 ? ~ref : ref].push(g.id);
          if (ref >= 0) return arcs[ref];
          const a = arcs[~ref];
          const inverse = new Float32Array(a.length);
          for (let i = 0; i < a.length; i += 3) inverse.set(a.subarray(a.length - 3 - i, a.length - i), i);
          return inverse;
        });
        const total = morceaux.reduce((n, m) => n + m.length - 3, 3);
        const v = new Float32Array(total);
        let p = 0;
        morceaux.forEach((m, i) => {
          v.set(i ? m.subarray(3) : m, p);
          p += i ? m.length - 3 : m.length;
        });
        return v;
      });
      polygones.push({ id: g.id, continent: g.c, anneaux, ...calotte(anneaux[0]) });
    }
  }
  const traits = arcs
    .map((v, i) => ({ v, entre: [...new Set(voisins[i])], partage: voisins[i].length > 1, ...calotte(v) }))
    .filter((t) => !(t.partage && t.entre.length === 1)); // la coupe de la Russie n'est pas une frontière
  return { polygones, traits, vues: topo.vues };
}

/* Les quatre nations forment ensemble le Royaume-Uni. */
const MORCEAUX = { gb: ["gb-eng", "gb-sct", "gb-wls", "gb-nir"] };
const morceauxDe = (code) => (code ? MORCEAUX[code] || [code] : []);

/* Rayon de carte à montrer autour d'un pays, selon la région : un tout petit pays a besoin
   de ses voisins pour qu'on comprenne où il est. */
const RECUL = { europe: 9, asie: 11, afrique: 11, amnord: 8, amsud: 13, oceanie: 23 };

const ANNEAU = 44; // plus petit anneau autour d'un pays minuscule, en pixels

class Planete {
  constructor(toile, monde) {
    this.toile = toile;
    this.ctx = toile.getContext("2d");
    this.monde = monde;
    this.camera = { lon: 10, lat: 30, k: 200 };
    this.disque = { x: 0, y: 0, r: 100 };
    this.centre = { x: 0, y: 0 };
    this.zone = { l: 100, h: 100 };
    this.globe = false; // vrai : globe entier (accueil), faux : carte en gros plan (jeu)
    this.cible = null;
    this.leve = 1; // hauteur de la pièce de puzzle mise en valeur, de 0 à 1
    this.couleurs = {};
    this.anim = 0;
  }

  taille(l, h) {
    const d = Math.min(window.devicePixelRatio || 1, 2.5);
    this.l = l;
    this.h = h;
    this.d = d;
    this.toile.width = Math.round(l * d);
    this.toile.height = Math.round(h * d);
  }

  /* Le zoom qui montre bien un pays dans la zone visible. */
  zoomPour(rayon, continent, { l, h }) {
    const contexte = Math.max(rayon * 1.75, RECUL[continent] || 10);
    const moyen = Math.sqrt(l * h) / 2;
    const petit = Math.min(l, h) / 2;
    const k = Math.min(
      moyen / (2 * Math.sin((contexte * RAD) / 2)),
      petit / (2 * Math.sin(Math.min(rayon * 1.14, 85) * RAD * 0.5)),
    );
    // Jamais assez loin pour voir l'autre bout du monde, tout étiré, dans les coins
    return Math.max(k, Math.hypot(l, h) / 2 / 1.72);
  }

  vueDe(code, continent, zone = this.zone) {
    const [lon, lat, rayon] = this.monde.vues[code];
    return { lon, lat, k: this.zoomPour(rayon, continent, zone) };
  }

  repere({ lon, lat } = this.camera) {
    const [sl, cl, sp, cp] = [Math.sin(lon * RAD), Math.cos(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD)];
    return { e: [-sl, cl, 0], n: [-sp * cl, -sp * sl, cp], f: [cp * cl, cp * sl, sp] };
  }

  /* Position à l'écran d'un lieu, maintenant ou dans une autre vue. */
  projeter(lon, lat, vue = this.camera, cy = this.centre.y) {
    const { e, n, f } = this.repere(vue);
    const p = surSphere(lon, lat);
    const z = p[0] * f[0] + p[1] * f[1] + p[2] * f[2];
    const s = vue.k * (this.globe ? 1 : Math.sqrt(2 / Math.max(1e-6, 1 + z)));
    return {
      x: this.centre.x + s * (p[0] * e[0] + p[1] * e[1]),
      y: cy - s * (p[0] * n[0] + p[1] * n[1] + p[2] * n[2]),
      visible: z > 0,
    };
  }

  /* Ajoute une ligne de points au tracé en cours, en sautant les points confondus à l'écran. */
  tracer(v, { e, n, f }, ferme, trace = this.ctx) {
    const { globe } = this;
    const { x: cx, y: cy } = this.centre;
    const { k } = this.camera;
    let ax = 0;
    let ay = 0;
    const fin = v.length - 3;
    let leve = true;
    for (let i = 0; i <= fin; i += 3) {
      const a = v[i];
      const b = v[i + 1];
      const c = v[i + 2];
      const z = a * f[0] + b * f[1] + c * f[2];
      let x = a * e[0] + b * e[1];
      let y = a * n[0] + b * n[1] + c * n[2];
      if (globe) {
        if (z < 0) {
          if (!ferme) {
            leve = true;
            continue;
          }
          const m = Math.hypot(x, y) || 1;
          x /= m;
          y /= m;
        }
      } else {
        const s = Math.sqrt(2 / Math.max(1e-6, 1 + z));
        x *= s;
        y *= s;
      }
      const X = cx + k * x;
      const Y = cy - k * y;
      if (leve) trace.moveTo(X, Y);
      else if (i === fin || Math.abs(X - ax) + Math.abs(Y - ay) > 0.9) trace.lineTo(X, Y);
      else continue;
      leve = false;
      ax = X;
      ay = Y;
    }
    if (ferme) trace.closePath();
  }

  dessiner() {
    const { ctx, d, monde, disque, couleurs: coul, camera } = this;
    const r = this.repere();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, this.l, this.h);

    // Ce qui est visible : tout ce qui touche la calotte tournée vers nous
    const bout = Math.min(this.portee(), Math.hypot(disque.x - this.centre.x, disque.y - this.centre.y) + disque.r);
    const loin = this.globe ? Math.PI / 2 : 2 * Math.asin(Math.min(1, bout / (2 * camera.k)));
    const visible = (o) => {
      const a = angleEntre(o.c, r.f);
      // Une terre située pile à l'autre bout du monde se retournerait comme un gant : on la saute
      return a < loin + o.r && (this.globe || a + o.r < 2.75);
    };
    const polygones = monde.polygones.filter(visible);
    const traits = monde.traits.filter(visible);
    const remplir = (liste, couleur) => {
      ctx.beginPath();
      for (const p of liste) for (const a of p.anneaux) this.tracer(a, r, true);
      ctx.fillStyle = couleur;
      ctx.fill("evenodd");
    };

    // Le halo de l'atmosphère (dans le jeu, il est derrière le drapeau : voir .halo)
    if (this.globe) {
      const halo = ctx.createRadialGradient(disque.x, disque.y, disque.r * 0.985, disque.x, disque.y, disque.r * 1.07);
      halo.addColorStop(0, coul.halo);
      halo.addColorStop(1, coul.haloFin);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(disque.x, disque.y, disque.r * 1.07, 0, 7);
      ctx.fill();
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(disque.x, disque.y, disque.r, 0, 7);
    ctx.clip();

    // L'océan et ses lignes de repère
    ctx.fillStyle = coul.ocean;
    ctx.fillRect(0, 0, this.l, this.h);
    ctx.lineWidth = 1;
    ctx.strokeStyle = coul.reperes;
    ctx.beginPath();
    for (const ligne of this.lignes()) if (visible(ligne)) this.tracer(ligne.v, r, false);
    ctx.stroke();

    // Les terres, comme des pièces de puzzle un peu épaisses
    const epais = this.globe ? 2.5 : 3.5;
    ctx.save();
    ctx.translate(0, epais);
    remplir(polygones, coul.tranche);
    ctx.restore();
    for (const c of Object.keys(coul.continents)) {
      remplir(
        polygones.filter((p) => p.continent === c),
        coul.continents[c],
      );
    }
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const t of traits) if (t.partage) this.tracer(t.v, r, false);
    ctx.lineWidth = this.globe ? 0.7 : 1.2;
    ctx.strokeStyle = coul.frontiere;
    ctx.stroke();

    // Le pays cherché : sa pièce est soulevée
    const ids = morceauxDe(this.cible);
    if (ids.length && !this.globe) {
      const pieces = polygones.filter((p) => ids.includes(p.id));
      const haut = 5 * this.leve;
      ctx.save();
      ctx.translate(0, haut * 0.9 + 1);
      remplir(pieces, coul.ombre);
      ctx.restore();
      const contour = new Path2D();
      for (const p of pieces) for (const a of p.anneaux) this.tracer(a, r, true, contour);
      for (let i = 0; i <= haut; i++) {
        ctx.save();
        ctx.translate(0, -i);
        if (i + 1 > haut) {
          // Le liseré blanc passe dessous, pour ne pas manger les petites îles
          ctx.strokeStyle = coul.cibleBord;
          ctx.lineWidth = 4;
          ctx.stroke(contour);
        }
        ctx.fillStyle = i + 1 > haut ? coul.cible : coul.cibleTranche;
        ctx.fill(contour, "evenodd");
        ctx.restore();
      }
    }

    // La lumière vient d'en haut à gauche, le bord s'assombrit : c'est une boule
    const ombre = ctx.createRadialGradient(
      disque.x - disque.r * 0.25,
      disque.y - disque.r * 0.35,
      disque.r * 0.55,
      disque.x,
      disque.y,
      disque.r,
    );
    ombre.addColorStop(0, "rgba(6, 40, 84, 0)");
    ombre.addColorStop(0.75, coul.limbeDebut);
    ombre.addColorStop(1, coul.limbe);
    ctx.fillStyle = ombre;
    ctx.fillRect(0, 0, this.l, this.h);
    ctx.restore();
  }

  /* Distance à l'écran entre le centre de la vue et le coin le plus éloigné. */
  portee() {
    const { x, y } = this.centre;
    return Math.hypot(Math.max(x, this.l - x), Math.max(y, this.h - y));
  }

  /* Méridiens et parallèles tous les 15 degrés. */
  lignes() {
    if (this._lignes) return this._lignes;
    const lignes = [];
    const ajoute = (points) => {
      const v = new Float32Array(points.length * 3);
      points.forEach((p, i) => v.set(surSphere(p[0], p[1]), i * 3));
      const m = points[Math.floor(points.length / 2)];
      const c = surSphere(m[0], m[1]);
      const r = Math.max(...points.map((p) => angleEntre(c, surSphere(p[0], p[1]))));
      lignes.push({ v, c, r });
    };
    for (let lon = -180; lon < 180; lon += 15)
      for (let lat = -75; lat < 75; lat += 30) ajoute([...Array(11)].map((_, i) => [lon, lat + i * 3]));
    for (let lat = -75; lat <= 75; lat += 15)
      for (let lon = -180; lon < 180; lon += 30) ajoute([...Array(11)].map((_, i) => [lon + i * 3, lat]));
    return (this._lignes = lignes);
  }

  /* Vole jusqu'à une autre vue en prenant un peu de hauteur. Renvoie une promesse. */
  voler(vers, duree, pendant) {
    cancelAnimationFrame(this.anim);
    this.finVol?.();
    const de = { ...this.camera, cy: this.centre.y };
    const a = surSphere(de.lon, de.lat);
    const b = surSphere(vers.lon, vers.lat);
    const angle = angleEntre(a, b);
    const poser = (t) => {
      let p = b;
      if (t < 1 && angle > 1e-5) {
        const s = Math.sin(angle);
        const [u, w] = s < 1e-3 ? [1 - t, t] : [Math.sin((1 - t) * angle) / s, Math.sin(t * angle) / s];
        p = a.map((x, i) => u * x + w * b[i]);
        const n = Math.hypot(...p) || 1;
        p = p.map((x) => x / n);
      }
      const [lon, lat] = surCarte(p);
      const la = Math.log(de.k);
      const lb = Math.log(vers.k);
      const large = Math.min(this.zone.l, this.zone.h * 1.6) / 2;
      const haut = Math.min(la, lb, Math.log(Math.max(large / (2 * Math.sin(Math.min(angle * 0.55 + 0.12, 1.15) / 2)), this.portee() / 1.9)));
      const milieu = 2 * haut - (la + lb) / 2;
      const k = Math.exp((1 - t) * (1 - t) * la + 2 * t * (1 - t) * milieu + t * t * lb);
      this.camera = { lon, lat, k: t === 1 ? vers.k : k };
      this.centre.y = de.cy + ((vers.cy ?? de.cy) - de.cy) * t;
    };
    return new Promise((fini) => {
      this.finVol = fini;
      if (!duree) {
        poser(1);
        pendant?.(1);
        this.dessiner();
        fini();
        return;
      }
      const debut = performance.now();
      const pas = (maintenant) => {
        const t = Math.min(1, Math.max(0, (maintenant - debut) / duree));
        poser(t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
        pendant?.(t);
        this.dessiner();
        if (t < 1) this.anim = requestAnimationFrame(pas);
        else fini();
      };
      this.anim = requestAnimationFrame(pas);
    });
  }

  /* Direction du voyage à l'écran : +1 vers la droite, -1 vers la gauche. */
  sensVers(vers) {
    const { e } = this.repere();
    const p = surSphere(vers.lon, vers.lat);
    return p[0] * e[0] + p[1] * e[1] >= 0 ? 1 : -1;
  }

  /* Largeur à l'écran du plus gros morceau d'un pays, en pixels. */
  plusGros(code) {
    const ids = morceauxDe(code);
    return 2 * this.camera.k * Math.max(...this.monde.polygones.filter((p) => ids.includes(p.id)).map((p) => p.r));
  }

  /* Diamètre de l'anneau à dessiner autour d'un pays trop petit pour bien se voir, ou 0.
     On regarde son plus gros morceau : un archipel peut être étendu et rester invisible. */
  anneauPour(code) {
    if (this.plusGros(code) > 24) return 0;
    return Math.max(ANNEAU, 4 * this.camera.k * Math.sin((this.monde.vues[code][2] * RAD) / 2) + 26);
  }
}
