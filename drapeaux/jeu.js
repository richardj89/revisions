/* Le jeu : écrans, questions, cœurs, étapes et album. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const VIES = 5;
  const PAR_ETAPE = 20;
  const TOTAL = Object.keys(PAYS).length;
  const RETOUR = 7; // un drapeau raté revient sept questions plus tard
  const moinsDeMouvement = matchMedia("(prefers-reduced-motion: reduce)");

  const scene = $("scene");
  const mat = $("mat");
  const guide = $("guide");
  const fanion = $("fanion");
  const cible = $("cible");
  const reponses = $("reponses");
  const bilan = $("bilan");

  const PATIENCE = 6000; // au-delà, on joue sans attendre la copie en ligne

  let memoire = Sauvegarde.reunir(Sauvegarde.lire(), {});
  let carte; // promesse : la carte du monde est chargée
  let connue; // promesse : la partie gardée en ligne est connue, ou on a assez attendu
  let suit = true; // personne n'a joué ici depuis l'ouverture, ou depuis que la page a été quittée des yeux

  let partie = null; // { file, trouves, rates, coeurs, recordAvant, aveugle, quand }
  let ecran = "accueil";
  let phase = "repos"; // repos, voyage, question, jugement, bilan
  let tour = 0; // change à chaque déplacement, pour oublier ce qui était en attente
  let courant = null; // code du pays affiché
  let arrivee = Promise.resolve(); // la planète a fini de tourner
  let fiches = null; // liste feuilletée depuis l'album
  let apresFin = null;

  let planete;
  let globe;
  const drapeau = new Drapeau($("drapeau"), moinsDeMouvement.matches);

  const melanger = (liste) => {
    const l = [...liste];
    for (let i = l.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  };
  const auHasard = (liste) => liste[Math.floor(Math.random() * liste.length)];
  const attendre = (ms) => new Promise((ok) => setTimeout(ok, moinsDeMouvement.matches ? Math.min(ms, 250) : ms));
  const icone = (nom) => `<svg aria-hidden="true"><use href="#i-${nom}"/></svg>`;
  const drapeaux = (n) => `${n} drapeau${n > 1 ? "x" : ""}`;

  /* ---------- Mémoire ---------- */

  const avancee = () => memoire.partie?.trouves.length || 0; // drapeaux trouvés dans la partie gardée

  function garder() {
    memoire.partie = partie;
    partie.quand = Sauvegarde.heure(memoire);
    Sauvegarde.ecrire(memoire);
  }

  /* La partie gardée est finie, ou effacée. */
  function oublier() {
    if (!memoire.partie) return;
    memoire.fin = { quand: Sauvegarde.heure(memoire), trouves: avancee() };
    memoire.partie = null;
  }

  /* Des nouvelles de la copie en ligne : à l'ouverture, ou après avoir joué sur un autre appareil.
     Tant qu'on joue ici, la partie affichée ne bouge pas. */
  function recevoir(enLigne, premiere) {
    const enJeu = partie !== null && memoire.partie === partie;
    if (enJeu && !suit && !premiere) return;
    memoire = Sauvegarde.reunir(memoire, enLigne);
    Sons.actif = memoire.son !== false;
    if (ecran === "accueil") accueil();
    else if (enJeu) {
      if (memoire.partie?.quand === partie.quand) memoire.partie = partie;
      else if (memoire.partie) continuer(); // elle a avancé ailleurs
      else accueil(); // elle s'est terminée ailleurs
    }
    if (premiere) {
      delete memoire.partie?.aveugle;
      Sauvegarde.ecrire(memoire);
    }
  }

  /* ---------- Filou ---------- */

  function filou(dans, humeur = "calme") {
    dans.replaceChildren($("modele-filou").content.firstElementChild.cloneNode(true));
    dans.firstElementChild.dataset.humeur = humeur;
  }
  const humeur = (h) => (guide.firstElementChild.dataset.humeur = h);

  /* ---------- Couleurs de la carte, selon le thème ---------- */

  function couleurs() {
    const s = getComputedStyle(document.documentElement);
    const v = (n) => s.getPropertyValue(`--${n}`).trim();
    return {
      ocean: v("ocean"),
      reperes: v("reperes"),
      tranche: v("tranche"),
      frontiere: v("frontiere"),
      halo: v("halo"),
      haloFin: v("halo-fin"),
      limbeDebut: v("limbe-debut"),
      limbe: v("limbe"),
      ombre: "rgba(10, 40, 80, 0.36)",
      cible: v("piece"),
      cibleTranche: v("piece-bord"),
      cibleBord: v("lisere"),
      continents: Object.fromEntries(
        ["antarctique", "amnord", "amsud", "europe", "afrique", "asie", "oceanie"].map((c) => [c, v(c)]),
      ),
    };
  }

  /* ---------- Changer d'écran ---------- */

  function montrer(nom) {
    if (nom !== ecran) Confettis.ranger();
    ecran = nom;
    for (const id of ["accueil", "scene", "album", "fin"]) $(id).hidden = id !== nom;
    if (nom !== "scene") {
      tour++;
      drapeau.arreter();
    }
  }

  /* ---------- Accueil ---------- */

  function accueil() {
    const retour = ecran !== "accueil";
    partie = null;
    montrer("accueil");
    const n = avancee();
    const [mot, ou] = $("jouer").children;
    mot.textContent = n ? "Continuer" : "Jouer";
    ou.textContent = `${n} sur ${TOTAL}`;
    ou.hidden = $("nouvelle").hidden = !n;
    $("regle").hidden = memoire.record > 0;
    $("record").hidden = !memoire.record;
    $("record").lastElementChild.textContent = `Ton record : ${drapeaux(memoire.record)}`;
    disposerAccueil();
    if (retour) $("jouer").focus({ preventScroll: true });
  }

  function planterFanions() {
    const connus = ETAPES.slice(0, 4).flat().map((p) => p[0]).filter((c) => !["np", "va"].includes(c));
    $("fanions").innerHTML = melanger(connus)
      .slice(0, 24)
      .map((c, i) => `<div style="--a:${i * 15}deg"><img src="svg/${c}.svg" alt=""></div>`)
      .join("");
  }

  function disposerAccueil() {
    if (!globe || ecran !== "accueil") return;
    const r = parseFloat(getComputedStyle($("fanions").firstElementChild).height) - decalageFanions();
    const t = Math.ceil(r * 2.16);
    globe.toile.style.width = globe.toile.style.height = `${t}px`;
    globe.taille(t, t);
    globe.centre = { x: t / 2, y: t / 2 };
    globe.disque = { x: t / 2, y: t / 2, r };
    globe.camera = { lon: 14, lat: 26, k: r };
    globe.couleurs = couleurs();
    globe.dessiner();
  }
  /* Longueur des mâts au-dessus du globe, identique à celle de styles.css. */
  const decalageFanions = () => Math.max(46, Math.min(0.11 * innerHeight, 84));

  /* ---------- Mise en place de la scène ---------- */

  const enLarge = () => innerWidth >= innerHeight;

  function disposer() {
    if (!planete || ecran !== "scene") return;
    const s = scene.getBoundingClientRect();
    const c = $("carte").getBoundingClientRect();
    const m = mat.getBoundingClientRect();
    const z = { x: c.left - s.left, y: c.top - s.top, l: c.width, h: c.height };
    const large = enLarge();

    // La planète
    let hauteur = s.height;
    if (large) {
      const place = Math.max(54, Math.min(z.h * 0.18, 132)); // Filou se tient au-dessus
      const r = Math.min(z.l * 0.57, (z.h - place) * 0.64);
      const l = Math.min(2 * r, z.l);
      const h = s.height - z.y - place;
      planete.disque = { x: z.x + z.l / 2, y: z.y + place + r, r };
      planete.zone = { l: l * 0.94, h: h * 0.86 };
      planete.repos = { x: z.x + z.l / 2, y: z.y + place + h * 0.48 };
      planete.guide = place;
    } else {
      const r = Math.max(s.width * 1.08, z.h * 1.5);
      hauteur = z.y + z.h + 40;
      planete.disque = { x: s.width / 2, y: z.y + 4 + r, r };
      planete.zone = { l: s.width, h: z.h * 0.96 };
      planete.repos = { x: s.width / 2, y: z.y + 4 + z.h * 0.53 };
      planete.guide = Math.min(s.width * 0.21, m.height * 0.56, 150);
    }
    planete.haut = z.y;
    planete.toile.style.height = `${hauteur}px`;
    planete.taille(s.width, hauteur);
    planete.centre = { ...planete.repos };
    planete.couleurs = couleurs();

    // Filou, debout sur l'horizon
    const gh = planete.guide;
    const gl = gh / 1.12;
    const { disque } = planete;
    const halo = `${2.14 * disque.r}px`;
    Object.assign($("halo").style, { left: `${disque.x}px`, top: `${disque.y}px`, width: halo, height: halo });
    let gx = large ? disque.x + Math.min(disque.r * 0.18, 60) : s.width - 8 - gl / 2;
    let angle = Math.asin((gx - disque.x) / disque.r);
    if (!large) {
      // Il penche avec l'horizon : on le rentre un peu pour garder ses oreilles à l'écran
      gx -= gh * 0.74 * Math.sin(angle);
      angle = Math.asin((gx - disque.x) / disque.r);
    }
    Object.assign(guide.style, {
      width: `${gl}px`,
      left: `${gx - gl / 2}px`,
      top: `${disque.y - disque.r * Math.cos(angle) - gh + 3}px`,
      rotate: `${angle}rad`,
    });

    planete.place = large
      ? { l: m.width * 0.8, h: m.height - 46, libre: m.width, centreV: true, pied: m.height - 6 }
      : { l: c.width - $("repere").offsetWidth - 48, h: m.height - 30, libre: c.width - $("repere").offsetWidth - 10, centreV: false, pied: z.y - (m.top - s.top) + 56 };
    if (drapeau.img) installerDrapeau(drapeau.img);
  }

  function installerDrapeau(img) {
    const { l: lMax, h: hMax, libre, centreV, pied } = planete.place;
    const { l, h, marge } = drapeau.poser(img, lMax, hMax);
    const gauche = Math.max(14, (libre - l - 8) / 2);
    const haut = centreV ? Math.max(18, (pied - h) * 0.36) : 14;
    Object.assign($("hampe").style, { left: `${gauche}px`, top: `${haut - 5}px`, height: `${pied - haut + 5}px` });
    Object.assign(drapeau.toile.style, { left: `${gauche + 7}px`, top: `${haut - marge}px` });
    mat.style.setProperty("--chute", `${pied - haut + 20}px`);
  }

  /* L'anneau et le petit drapeau suivent la carte. */
  function placerReperes() {
    if (!courant) return;
    const vue = planete.monde.vues[courant];
    const c = planete.projeter(vue[0], vue[1]);
    cible.style.translate = `${c.x}px ${c.y - 3}px`;
    const p = vue.length > 3 ? planete.projeter(vue[3], vue[4]) : c;
    fanion.style.translate = `${p.x}px ${p.y - 5 * planete.leve}px`;
  }

  /* ---------- Petit planisphère ---------- */

  /* Projection Equal Earth, comme sur beaucoup d'affiches scolaires. */
  function aPlat(lon, lat) {
    const m = Math.sqrt(3) / 2;
    const a = Math.asin(m * Math.sin(lat * RAD));
    const b = a * a;
    const c = b * b * b;
    const k = m * (1.340264 - 0.243318 * b + c * (0.006251 + 0.034164 * b));
    return [(lon * RAD * Math.cos(a)) / k, a * (1.340264 - 0.081106 * b + c * (0.000893 + 0.003796 * b))];
  }

  function planisphere(code) {
    const toile = $("mini");
    const l = toile.clientWidth;
    const h = toile.clientHeight;
    if (!l) return;
    const d = Math.min(devicePixelRatio || 1, 3);
    toile.width = l * d;
    toile.height = h * d;
    const ctx = toile.getContext("2d");
    ctx.scale(d, d);
    const k = l / 5.5;
    const MILIEU = 11; // la coupure passe alors par le détroit de Béring, sans traverser de pays
    const point = (lon, lat) => {
      const [x, y] = aPlat(lon, lat);
      return [l / 2 + k * x, h * 0.57 - k * y];
    };
    const tourner = (lon) => ((lon - MILIEU + 540) % 360) - 180;
    const teintes = couleurs().continents;
    for (const p of planete.monde.polygones) {
      if (p.continent === "antarctique" || p.r < 0.012) continue;
      const v = p.anneaux[0];
      const pas = v.length > 900 ? 12 : 3;
      let avant = null;
      let saut = 0; // une terre à cheval sur le bord de la carte continue hors du cadre
      ctx.beginPath();
      for (let i = 0; i < v.length; i += pas) {
        const [vrai, lat] = surCarte([v[i], v[i + 1], v[i + 2]]);
        const lon = tourner(vrai);
        if (avant !== null && Math.abs(lon - avant) > 180) saut += lon > avant ? -360 : 360;
        avant = lon;
        ctx.lineTo(...point(lon + saut, lat));
      }
      ctx.fillStyle = teintes[p.continent];
      ctx.fill();
    }
    const r = Math.max(4, l / 24);
    const [px, y] = point(tourner(planete.monde.vues[code][0]), planete.monde.vues[code][1]);
    const x = Math.max(r + 3, Math.min(l - r - 3, px));
    for (const [rayon, teinte] of [
      [r + 2, "#fff"],
      [r, "#e4003a"],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, rayon, 0, 7);
      ctx.fillStyle = teinte;
      ctx.fill();
    }
  }

  /* ---------- Voyager jusqu'à un pays ---------- */

  /* La planète tourne, puis le drapeau se hisse. Rend la main dès que le drapeau est en haut :
     les derniers instants du voyage se terminent tout seuls (voir arrivee). */
  async function voyager(code) {
    const moi = ++tour;
    const depuis = courant;
    courant = code;
    phase = "voyage";
    const pays = PAYS[code];
    fermerBilan();
    humeur("calme");
    fanion.classList.remove("plante");
    cible.classList.remove("visible");
    reponses.classList.remove("pretes", "jugees");
    mat.classList.add("baisse");
    $("attente").hidden = true;

    const vue = planete.vueDe(code, pays.continent);
    const angle = angleEntre(surSphere(planete.camera.lon, planete.camera.lat), surSphere(vue.lon, vue.lat));
    const duree = moinsDeMouvement.matches ? 0 : Math.min(1450, 700 + 400 * angle);
    planete.cible = code;
    planete.leve = 0;
    if (duree) {
      if (depuis) Sons.depart();
      guide.classList.add("court");
      guide.firstElementChild.style.scale = planete.sensVers(vue) > 0 ? "1 1" : "-1 1";
    }
    arrivee = planete
      .voler({ ...vue, cy: planete.repos.y }, duree, (t) => {
        planete.leve = Math.max(0, Math.min(1, (t - 0.72) / 0.28));
      })
      .then(() => {
        if (moi !== tour) return;
        guide.classList.remove("court");
        placerReperes();
        entourer(code);
      });

    const lent = setTimeout(() => ($("attente").hidden = moi !== tour), 2500); // le réseau traîne : on le dit
    const [img] = await Promise.all([imageDe(code), attendre(duree * 0.45)]);
    clearTimeout(lent);
    if (moi !== tour) return false;
    $("attente").hidden = true;
    drapeau.img = img;
    installerDrapeau(img);
    drapeau.flotter();
    mat.classList.remove("baisse");
    $("region").textContent = pays.region;
    planisphere(code);
    await attendre(duree * 0.25);
    return moi === tour;
  }

  /* ---------- Questions ---------- */

  function nouvellePartie() {
    partie = {
      file: ETAPES.flatMap((e) => melanger(e.map((p) => p[0]))),
      trouves: [],
      rates: [],
      coeurs: VIES,
      recordAvant: memoire.record,
      aveugle: !Sauvegarde.doc, // la copie en ligne n'a pas encore répondu
    };
    garder();
    commencer();
  }

  function continuer() {
    partie = memoire.partie;
    commencer();
  }

  function commencer() {
    montrer("scene");
    scene.dataset.mode = "jeu";
    fiches = null;
    courant = null;
    fermerBilan();
    afficherCoeurs();
    afficherRoute();
    reponses.innerHTML = '<button class="reponse" disabled><span>…</span></button>'.repeat(4);
    disposer();
    poserQuestion();
  }

  /* Trois autres pays, pris parmi ceux du même niveau ou déjà vus, dont au moins un voisin. */
  function propositions(code) {
    const p = PAYS[code];
    const niveau = Math.max(p.etape, Math.floor(partie.trouves.length / PAR_ETAPE));
    const possibles = melanger(
      Object.values(PAYS).filter((q) => q.code !== code && q.etape <= niveau && !sontJumeaux(q.code, code)),
    );
    const voisins = possibles.filter((q) => q.continent === p.continent);
    const autres = possibles.filter((q) => q.continent !== p.continent);
    const nb = niveau < 2 ? 1 : niveau < 6 ? 2 : 3;
    const faux = [];
    for (const q of [...voisins.slice(0, nb), ...autres, ...voisins.slice(nb)]) {
      if (faux.length === 3) break;
      if (!faux.some((f) => sontJumeaux(f.code, q.code))) faux.push(q);
    }
    return melanger([p, ...faux]);
  }

  async function poserQuestion() {
    const code = partie.file[0];
    for (const c of partie.file.slice(1, 3)) imageDe(c); // on prépare les suivants
    if (!(await voyager(code))) return;
    const choix = propositions(code);
    reponses.innerHTML = choix
      .map((p, i) => `<button class="reponse" data-code="${p.code}" style="--i:${i}"><kbd>${i + 1}</kbd><span>${p.nom}</span></button>`)
      .join("");
    ajusterTextes();
    phase = "question";
    requestAnimationFrame(() => requestAnimationFrame(() => reponses.classList.add("pretes")));
  }

  /* Réduit un peu les noms trop longs pour leur bouton. */
  function ajusterTextes() {
    for (const b of reponses.children) {
      const mot = b.querySelector("span");
      b.style.fontSize = "";
      let t = parseFloat(getComputedStyle(b).fontSize);
      const libre = () => {
        const s = getComputedStyle(b);
        return b.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
      };
      const lignes = () => mot.getBoundingClientRect().height / (t * 1.15);
      while (t > 14 && (mot.scrollWidth > libre() + 1 || mot.offsetWidth > libre() + 1 || lignes() > (t > 19 ? 2.2 : 3.2))) {
        t -= 1;
        b.style.fontSize = `${t}px`;
      }
    }
  }

  async function repondre(bouton) {
    if (phase !== "question" || !bouton) return;
    phase = "jugement";
    suit = false;
    const moi = tour;
    const code = partie.file.shift();
    const choisi = bouton.dataset.code;
    const juste = choisi === code;

    if (juste) {
      partie.trouves.push(code);
      if (!memoire.vus.includes(code)) memoire.vus.push(code);
      memoire.record = Math.max(memoire.record, partie.trouves.length);
    } else {
      partie.coeurs--;
      if (!partie.rates.includes(code)) partie.rates.push(code);
      partie.file.splice(Math.min(RETOUR, partie.file.length), 0, code);
    }
    const fini = partie.coeurs === 0 || !partie.file.length;
    if (fini) {
      oublier();
      Sauvegarde.ecrire(memoire);
    } else garder();

    for (const b of reponses.children) {
      b.disabled = true;
      if (b.dataset.code === code) {
        b.classList.add("juste");
        b.insertAdjacentHTML("beforeend", icone("coche"));
      } else if (b === bouton) {
        b.classList.add("rate");
        b.insertAdjacentHTML("beforeend", icone("croix"));
      }
    }
    reponses.classList.add("jugees");
    humeur(juste ? "joie" : "oups");
    if (juste) {
      Sons.juste();
      const r = bouton.getBoundingClientRect();
      Confettis.lancer(r.left + r.width / 2, r.top, 34, couleursDuDrapeau());
      afficherRoute();
    } else {
      Sons.rate();
      afficherCoeurs();
    }
    await Promise.all([arrivee, attendre(juste ? 750 : 1150)]);
    if (moi !== tour) return;
    ouvrirBilan(code, { juste, choisi, fini });
  }

  /* ---------- La fiche du pays ---------- */

  const LIEU = {
    "Amérique du Nord": "En Amérique du Nord",
    "Amérique centrale": "En Amérique centrale",
    "Amérique du Sud": "En Amérique du Sud",
    Caraïbes: "Dans les Caraïbes",
    "Europe et Asie": "En Europe et en Asie",
  };

  function ouvrirBilan(code, { juste, choisi, fini } = {}) {
    phase = "bilan";
    const p = PAYS[code];
    const jeu = scene.dataset.mode === "jeu";
    bilan.dataset.juste = jeu ? (juste ? "oui" : "non") : "";
    $("bilan-nom").textContent = !jeu
      ? p.avec
      : juste
        ? `${auHasard(["Bravo", "Super", "Bien vu", "Exact", "Génial"])}\u00a0! ${p.phrase}.`
        : `Oups\u00a0! ${p.phrase}.`;
    const lieu = LIEU[p.region] || `En ${p.region}`;
    const capitale = $("bilan-capitale");
    capitale.textContent = p.capitale ? `${lieu}. Capitale\u00a0: ` : `${lieu}.`;
    if (p.capitale) {
      const b = document.createElement("b");
      b.textContent = p.capitale;
      capitale.append(b, p.precision ? ` (${p.precision})` : "");
    }
    $("bilan-astuce").textContent = p.astuce;
    const confusion = $("bilan-confusion");
    confusion.hidden = !jeu || juste;
    if (jeu && !juste) {
      const q = PAYS[choisi];
      confusion.firstElementChild.src = `svg/${choisi}.svg`;
      confusion.lastElementChild.textContent = `${q.avec}, c\u2019est ce drapeau\u2011là.`;
    }
    $("suivant").textContent = jeu && fini ? "Voir mon score" : "Suivant";
    bilan.style.minHeight = enLarge() ? "" : `${$("bas").offsetHeight}px`; // couvre toujours les réponses
    bilan.hidden = false;

    // La carte remonte au-dessus de la fiche pour rester visible
    const moi = tour;
    const planter = () => {
      if (moi !== tour) return;
      placerReperes();
      fanion.firstElementChild.src = `svg/${code}.svg`;
      fanion.lastElementChild.textContent = p.capitale;
      fanion.classList.add("plante");
    };
    degagerDrapeau();
    const vue = vueAuDessusDuBilan();
    if (vue) {
      cible.classList.remove("visible");
      planete.voler(vue, moinsDeMouvement.matches ? 0 : 340).then(() => {
        if (moi !== tour) return;
        planter();
        entourer(code);
      });
    } else planter();
    if (!matchMedia("(pointer: coarse)").matches || document.activeElement !== document.body) $("suivant").focus({ preventScroll: true });
  }

  const fermerBilan = () => {
    bilan.hidden = true;
    mat.style.removeProperty("--reduit");
  };

  /* Sur un écran large et bas, la fiche monte sur le drapeau : on le rapetisse pour qu'il reste entier. */
  function degagerDrapeau() {
    const bas = drapeau.toile.offsetTop + drapeau.toile.offsetHeight;
    const libre = scene.clientHeight - bilan.offsetHeight - mat.offsetTop - 16;
    mat.style.setProperty("--reduit", enLarge() ? Math.min(1, libre / bas) : 1);
  }

  /* Sur un téléphone la fiche couvre le bas de la carte : la vue qui garde le pays visible
     au-dessus, ou null s'il y a assez de place. */
  function vueAuDessusDuBilan() {
    const bord = scene.clientHeight - bilan.offsetHeight;
    const libre = bord - planete.haut;
    if (enLarge() || libre >= planete.zone.h) return null;
    const vue = planete.vueDe(courant, PAYS[courant].continent, { l: planete.zone.l, h: Math.max(70, libre * 0.9) });
    vue.cy = planete.haut + 4 + libre * 0.52;
    // Le nom de la capitale, écrit sous le petit drapeau, doit rester lisible
    const [, , , lon, lat] = planete.monde.vues[courant];
    if (lon !== undefined) vue.cy -= Math.max(0, planete.projeter(lon, lat, vue, vue.cy).y + 26 - bord);
    return vue;
  }

  /* L'anneau autour des tout petits pays. */
  function entourer(code) {
    const t = planete.anneauPour(code);
    cible.classList.toggle("visible", t > 0);
    cible.classList.toggle("point", t === ANNEAU && planete.plusGros(code) < 6);
    if (t) cible.style.setProperty("--t", `${t}px`);
  }

  function suivant() {
    if (phase !== "bilan") return;
    Sons.toucher();
    if (scene.dataset.mode === "fiche") return feuilleter(1);
    if (partie.coeurs === 0 || !partie.file.length) return finir();
    const n = partie.trouves.length;
    if (n && n % PAR_ETAPE === 0 && partie.etapeVue !== n) {
      partie.etapeVue = n;
      garder();
      return etape(n);
    }
    poserQuestion();
  }

  /* ---------- Cœurs et progression ---------- */

  function afficherCoeurs() {
    const n = partie.coeurs;
    const boite = $("coeurs");
    if (boite.children.length !== VIES) boite.innerHTML = icone("coeur").repeat(VIES);
    [...boite.children].forEach((c, i) => c.classList.toggle("perdu", i >= n));
    boite.setAttribute("aria-label", n > 1 ? `Il reste ${n} cœurs` : n ? "Il reste un cœur" : "Plus de cœur");
  }

  function afficherRoute() {
    const n = partie.trouves.length;
    $("compte").textContent = n;
    const dansEtape = n && n % PAR_ETAPE === 0 ? PAR_ETAPE : n % PAR_ETAPE;
    $("piste").style.width = `${(100 * dansEtape) / PAR_ETAPE}%`;
    $("but").classList.toggle("gagne", dansEtape === PAR_ETAPE);
    $("route").setAttribute("aria-valuenow", n);
  }

  /* ---------- Étape et fin de partie ---------- */

  function guirlande(codes) {
    const boite = $("guirlande");
    const l = innerWidth;
    const e = boite.clientHeight / 92;
    const n = Math.min(codes.length, Math.max(5, Math.floor(l / 62)));
    const creux = (x) => e * (16 + 46 * (1 - Math.pow((2 * x) / l - 1, 2)));
    boite.innerHTML =
      `<svg viewBox="0 0 ${l} 92" preserveAspectRatio="none"><path d="M0 16Q${l / 2} 108 ${l} 16"/></svg>` +
      codes
        .slice(-n)
        .map((c, i) => {
          const x = ((i + 0.5) * l) / n;
          return `<img src="svg/${c}.svg" alt="" style="left:${x}px;top:${creux(x) - 1}px;animation-delay:${-i * 0.37}s">`;
        })
        .join("");
  }

  function pageFin({ titre, nombre, suite, mot, revoir = [], mur = false, bouton, action, mine }) {
    montrer("fin");
    filou($("fin-filou"), mine);
    $("fin-titre").textContent = titre;
    $("fin-score").innerHTML = `<b>${nombre}</b> ${suite}`;
    $("fin-mot").textContent = mot;
    $("a-revoir").hidden = !revoir.length;
    $("liste-revoir").innerHTML = revoir.map((c) => `<li>${vignette(c)}</li>`).join("");
    $("rejouer").textContent = bouton;
    $("fin").classList.toggle("gagnee", mur);
    $("mur").hidden = !mur;
    $("mur").classList.remove("pret");
    $("mur").innerHTML = mur ? partie.trouves.map((c) => `<img src="svg/${c}.svg" alt="">`).join("") : "";
    if (mur) Promise.all([...$("mur").children].map((i) => i.decode().catch(() => {}))).then(ajusterMur);
    apresFin = action;
    guirlande(partie.trouves);
    $("fin").querySelector(".fin-corps").scrollTop = 0;
    $("rejouer").focus({ preventScroll: true });
  }

  /* Le mur des 200 drapeaux : aussi grands que possible sans faire défiler. */
  function ajusterMur() {
    const corps = $("mur").parentElement;
    let h = 30;
    do $("mur").style.setProperty("--h", `${h}px`);
    while (--h > 9 && corps.scrollHeight > corps.clientHeight);
    $("mur").classList.add("pret");
  }

  function etape(n) {
    pageFin({
      titre: `Étape ${n / PAR_ETAPE} réussie\u00a0!`,
      nombre: n,
      suite: "drapeaux trouvés",
      mot:
        `Il en reste ${TOTAL - n}, un peu plus difficiles. ` +
        (partie.coeurs === VIES ? "Et tu as encore tous tes cœurs\u00a0!" : `Il te reste ${partie.coeurs} ${partie.coeurs > 1 ? "cœurs" : "cœur"}.`),
      bouton: "Continuer",
      mine: "joie",
      action() {
        montrer("scene");
        disposer();
        poserQuestion();
      },
    });
    Sons.etape();
    Confettis.pluie(90);
  }

  function finir() {
    const n = partie.trouves.length;
    const gagne = !partie.file.length;
    const record = n > partie.recordAvant && n > 0;
    const mots = [
      [0, "Regarde bien la carte et les astuces, tu vas y arriver."],
      [5, "C’est un bon début\u00a0!"],
      [20, "Tu connais déjà beaucoup de drapeaux\u00a0!"],
      [60, "Tu as voyagé très loin\u00a0!"],
      [120, "Quelle mémoire\u00a0! Peu de gens en connaissent autant."],
    ];
    const mot = mots.filter(([seuil]) => n >= seuil).pop()[1];
    pageFin({
      titre: gagne ? "Tu as fait le tour du monde\u00a0!" : record ? "Nouveau record\u00a0!" : "Partie terminée",
      nombre: n,
      suite: n > 1 ? "drapeaux trouvés" : "drapeau trouvé",
      mot: gagne
        ? `Tu les as tous trouvés, et il te reste ${partie.coeurs === VIES ? "tous tes cœurs" : partie.coeurs > 1 ? `${partie.coeurs} cœurs` : "un cœur"}\u00a0!`
        : record || !memoire.record
          ? mot
          : `${mot} Ton record est de ${memoire.record}.`,
      revoir: gagne ? [] : partie.rates.filter((c) => !partie.trouves.includes(c)).concat(partie.rates.filter((c) => partie.trouves.includes(c))),
      mur: gagne,
      bouton: "Rejouer",
      mine: gagne || record ? "joie" : "calme",
      action: nouvellePartie,
    });
    if (gagne || record) {
      Sons.etape();
      Confettis.pluie(gagne ? 260 : 90);
    } else Sons.fin();
  }

  /* ---------- Tous les drapeaux ---------- */

  const vignette = (c, vu) =>
    `<button class="vignette" data-fiche="${c}"><img src="svg/${c}.svg" alt="" loading="lazy"><span>${PAYS[c].nom}</span>${vu ? icone("coche") : ""}</button>`;

  function album() {
    montrer("album");
    $("pages").innerHTML = Object.values(CONTINENTS)
      .map(({ nom, codes }) => {
        const vus = codes.filter((c) => memoire.vus.includes(c)).length;
        return `<section><h3>${nom} <small>${vus} sur ${codes.length} trouvés</small></h3><div class="grille">${codes
          .map((c) => vignette(c, memoire.vus.includes(c)))
          .join("")}</div></section>`;
      })
      .join("");
    $("quitter-album").focus({ preventScroll: true });
  }

  function ouvrirFiche(code, liste, retour) {
    Sons.toucher();
    fiches = { liste, i: liste.indexOf(code), retour, defile: $("pages").scrollTop };
    montrer("scene");
    scene.dataset.mode = "fiche";
    $("pause").innerHTML = icone("croix");
    $("pause").setAttribute("aria-label", "Fermer la fiche");
    reponses.innerHTML = '<button class="reponse" disabled><span>…</span></button>'.repeat(4);
    courant = null;
    disposer();
    afficherFiche();
  }

  async function afficherFiche() {
    const code = fiches.liste[fiches.i];
    for (const d of [1, -1]) imageDe(fiches.liste[(fiches.i + d + fiches.liste.length) % fiches.liste.length]);
    $("titre-fiche").textContent = CONTINENTS[PAYS[code].continent].nom;
    if (!(await voyager(code))) return;
    const moi = tour;
    await arrivee;
    if (moi === tour) ouvrirBilan(code);
  }

  function feuilleter(sens) {
    if (phase !== "bilan" && phase !== "voyage") return;
    fiches.i = (fiches.i + sens + fiches.liste.length) % fiches.liste.length;
    afficherFiche();
  }

  function fermerFiche() {
    const { retour, defile } = fiches;
    fiches = null;
    $("pause").innerHTML = icone("pause");
    $("pause").setAttribute("aria-label", "Pause");
    retour();
    $("pages").scrollTop = defile;
  }

  /* ---------- Confettis ---------- */

  function couleursDuDrapeau() {
    try {
      const t = document.createElement("canvas");
      t.width = t.height = 12;
      const c = t.getContext("2d", { willReadFrequently: true });
      c.drawImage(drapeau.img, 0, 0, 12, 12);
      const px = c.getImageData(0, 0, 12, 12).data;
      const l = [];
      for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) l.push(`rgb(${px[i]},${px[i + 1]},${px[i + 2]})`);
      if (l.length) return l;
    } catch {
      /* on prend les couleurs habituelles */
    }
    return undefined;
  }

  const Confettis = {
    toile: $("confettis"),
    bouts: [],
    anim: 0,
    teintes: ["#ffc629", "#e4003a", "#1f9d5b", "#3f9fd6", "#f4a6c6", "#ffffff"],

    lancer(x, y, n, teintes = this.teintes) {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
        const v = 260 + Math.random() * 330;
        this.bouts.push(this.bout(x, y, v * Math.cos(a), v * Math.sin(a), teintes));
      }
      this.demarrer();
    },
    pluie(n) {
      for (let i = 0; i < n; i++)
        this.bouts.push(this.bout(Math.random() * innerWidth, -20 - Math.random() * innerHeight * 0.9, (Math.random() - 0.5) * 60, 90 + Math.random() * 90, this.teintes));
      this.demarrer();
    },
    ranger() {
      this.bouts = [];
    },
    bout: (x, y, vx, vy, teintes) => ({
      x,
      y,
      vx,
      vy,
      a: Math.random() * 6,
      va: (Math.random() - 0.5) * 12,
      t: 7 + Math.random() * 7,
      c: auHasard(teintes),
    }),
    demarrer() {
      if (moinsDeMouvement.matches) {
        this.bouts = [];
        return;
      }
      if (this.anim) return;
      const d = Math.min(devicePixelRatio || 1, 2);
      this.toile.width = innerWidth * d;
      this.toile.height = innerHeight * d;
      const ctx = this.toile.getContext("2d");
      let avant = performance.now();
      const pas = (t) => {
        const dt = Math.min(0.04, Math.max(0, (t - avant) / 1000));
        avant = t;
        ctx.setTransform(d, 0, 0, d, 0, 0);
        ctx.clearRect(0, 0, innerWidth, innerHeight);
        for (const b of this.bouts) {
          b.vy += 620 * dt;
          if (b.vy > 260) b.vy = 260;
          b.vx *= 1 - 1.2 * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.a += b.va * dt;
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.a);
          ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(b.a * 1.7)));
          ctx.fillStyle = b.c;
          ctx.fillRect(-b.t / 2, -b.t / 3, b.t, b.t * 0.66);
          ctx.restore();
        }
        this.bouts = this.bouts.filter((b) => b.y < innerHeight + 20);
        if (this.bouts.length) this.anim = requestAnimationFrame(pas);
        else {
          this.anim = 0;
          ctx.clearRect(0, 0, innerWidth, innerHeight);
        }
      };
      this.anim = requestAnimationFrame(pas);
    },
  };

  /* ---------- Son ---------- */

  function afficherSon() {
    const b = $("bouton-son");
    b.setAttribute("aria-pressed", String(Sons.actif));
    b.innerHTML = `${icone(Sons.actif ? "son" : "muet")}<span>${Sons.actif ? "Son activé" : "Son coupé"}</span>`;
  }

  /* ---------- Les gestes ---------- */

  /* On peut jouer quand la carte est là et que la partie gardée est retrouvée. */
  async function jouable() {
    await carte;
    if (!avancee()) await connue;
  }

  /* Le doigt est parfois plus rapide que le réseau : on attend avant de quitter l'accueil. */
  async function ouvrir(bouton, action) {
    Sons.toucher();
    bouton.classList.add("attend");
    await jouable();
    bouton.classList.remove("attend");
    if (ecran === "accueil") action();
  }

  function brancher() {
    $("jouer").onclick = () => ouvrir($("jouer"), () => (avancee() ? continuer() : nouvellePartie()));
    $("nouvelle").onclick = () => {
      $("confirmer-texte").textContent = `Ta partie en cours, avec ${drapeaux(avancee())}, sera effacée.`;
      $("confirmer").showModal();
    };
    $("garder").onclick = () => $("confirmer").close();
    $("effacer").onclick = () => {
      $("confirmer").close();
      ouvrir($("nouvelle"), () => {
        oublier();
        nouvellePartie();
      });
    };
    $("voir-album").onclick = () => ouvrir($("voir-album"), album);
    $("quitter-album").onclick = accueil;

    $("pause").onclick = () => {
      Sons.toucher();
      if (fiches) return fermerFiche();
      afficherSon();
      $("menu").showModal();
    };
    $("reprendre").onclick = () => $("menu").close();
    $("bouton-son").onclick = () => {
      Sons.actif = memoire.son = !Sons.actif;
      Sons.toucher();
      afficherSon();
      Sauvegarde.ecrire(memoire);
    };
    $("menu-accueil").onclick = () => {
      $("menu").close();
      accueil();
    };

    reponses.onclick = (e) => repondre(e.target.closest(".reponse:not(:disabled)"));
    $("suivant").onclick = suivant;
    $("precedent").onclick = () => {
      Sons.toucher();
      feuilleter(-1);
    };
    $("rejouer").onclick = () => {
      Sons.toucher();
      apresFin?.();
    };
    $("fin-accueil").onclick = accueil;

    document.addEventListener("click", (e) => {
      const v = e.target.closest("[data-fiche]");
      if (!v) return;
      const code = v.dataset.fiche;
      if (ecran === "album") ouvrirFiche(code, CONTINENTS[PAYS[code].continent].codes, album);
      else {
        // depuis l'écran de fin : on feuillette les drapeaux ratés
        const liste = [...$("liste-revoir").querySelectorAll("[data-fiche]")].map((b) => b.dataset.fiche);
        ouvrirFiche(code, liste, () => montrer("fin"));
      }
    });

    document.addEventListener("keydown", (e) => {
      if (ecran !== "scene" || document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
      if (phase === "question" && /^[1-4]$/.test(e.key)) repondre(reponses.children[e.key - 1]);
      else if (phase === "bilan" && e.key === "ArrowRight") suivant();
      else if (phase === "bilan" && e.key === "Enter" && document.activeElement === document.body) suivant();
      else if (fiches && e.key === "ArrowLeft") feuilleter(-1);
      else if (e.key === "Escape") $("pause").click();
      else return;
      e.preventDefault();
    });

    document.addEventListener("visibilitychange", () => {
      suit = true;
      if (!document.hidden && Sauvegarde.enLigne) recevoir(Sauvegarde.enLigne);
    });

    let attente;
    const revoir = () => {
      clearTimeout(attente);
      attente = setTimeout(() => {
        if (ecran === "accueil") disposerAccueil();
        if (ecran === "fin") {
          guirlande(partie.trouves);
          if (!$("mur").hidden) ajusterMur();
        }
        if (ecran !== "scene") return;
        disposer();
        if (!courant) return;
        planisphere(courant);
        if (reponses.classList.contains("pretes")) ajusterTextes();
        if (phase === "bilan") degagerDrapeau();
        const vue = phase === "bilan" ? vueAuDessusDuBilan() : null;
        planete.voler(vue || { ...planete.vueDe(courant, PAYS[courant].continent), cy: planete.repos.y }, 0).then(placerReperes);
      }, 120);
    };
    addEventListener("resize", revoir);
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", revoir);
    new MutationObserver(revoir).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  }

  /* ---------- Démarrage ---------- */

  /* La carte, sans laquelle on ne peut pas jouer : si le réseau manque, on réessaie. */
  async function chargerCarte() {
    for (let pause = 500; ; pause = Math.min(2 * pause, 8000)) {
      try {
        const reponse = await fetch("data/monde.json");
        if (reponse.ok) return lireMonde(await reponse.json());
      } catch {
        /* réseau coupé */
      }
      await new Promise((ok) => setTimeout(ok, pause));
    }
  }

  async function installerPlanete() {
    const monde = await chargerCarte();
    planete = new Planete($("planete"), monde);
    globe = new Planete($("globe"), monde);
    globe.globe = true;
    disposerAccueil();
  }

  async function demarrer(avant) {
    Sons.actif = memoire.son !== false;
    filou($("marcheur"));
    $("marcheur").classList.add("court", "lent");
    filou(guide);
    planterFanions();
    brancher();
    accueil();

    carte = installerPlanete();
    connue = Promise.race([Sauvegarde.suivre(recevoir), new Promise((ok) => setTimeout(ok, PATIENCE))]);
    await jouable();
    if (avant?.ecran === "scene" && ecran === "accueil" && memoire.partie) continuer();
    await connue;
    document.documentElement.dataset.pret = "oui";
  }

  const chaud = window.claude?.hot;
  chaud?.snapshot?.(() => ({ ecran }));
  if (chaud?.ready) chaud.ready(demarrer);
  else demarrer(chaud?.data ?? {});
})();
