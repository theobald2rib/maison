/**
 * Moteur de l'organisation de la maison.
 * Partagé tel quel entre le navigateur (docs/js/moteur.js) et Apps Script (Moteur.gs, copié par outils/build.py).
 *
 * À partir des personnes, des activités régulières, des événements (TAC et internes), des périodes de
 * fermeture et des règles, il calcule pour une période :
 *   - les occurrences d'événements à afficher ;
 *   - les tâches (générées par les règles, plus les tâches saisies à la main), avec leur état enregistré ;
 *   - les alertes (délais dépassés ou proches, conduites sans conducteur, conducteur pris deux fois).
 *
 * Une tâche générée a une clé stable (règle | événement | personne) : son état (fait, par qui, responsable,
 * report) est enregistré une seule fois dans TACHES sous cette clé, et toutes les vues lisent ce même état.
 */
var Moteur = (function () {
  'use strict';

  var JOURS = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  var JOURS_COURTS = ['', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

  /* ---------- Dates (chaînes AAAA-MM-JJ, heure locale) ---------- */

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function d2s(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function s2d(s) { var p = String(s).split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function estDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
  function ajouterJours(s, n) { var d = s2d(s); d.setDate(d.getDate() + n); return d2s(d); }
  function jourSemaine(s) { var j = s2d(s).getDay(); return j === 0 ? 7 : j; }
  function ecart(a, b) { return Math.round((s2d(b) - s2d(a)) / 86400000); }
  function lundi(s) { return ajouterJours(s, 1 - jourSemaine(s)); }
  function aujourdhui() { return d2s(new Date()); }
  function minutes(h) {
    if (!h) return null;
    var p = String(h).split(':');
    return +p[0] * 60 + (+p[1] || 0);
  }
  function jourCourt(s) { var d = s2d(s); return JOURS_COURTS[jourSemaine(s)] + ' ' + d.getDate() + '/' + pad(d.getMonth() + 1); }
  function jourLong(s) { var d = s2d(s); return JOURS[jourSemaine(s)] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()]; }
  function heureLisible(h) { if (!h) return ''; var p = h.split(':'); return +p[0] + ' h' + (p[1] && p[1] !== '00' ? ' ' + p[1] : ''); }

  /* ---------- Texte ---------- */

  function norm(t) {
    return String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
  }
  function liste(v) {
    if (Array.isArray(v)) return v.filter(function (x) { return x !== '' && x != null; });
    return String(v == null ? '' : v).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function oui(v) { return v === true || /^(oui|vrai|true|1|x)$/i.test(String(v == null ? '' : v).trim()); }
  function contientMot(texteNorm, mot) {
    var m = norm(mot);
    if (!m) return false;
    var re = new RegExp('(^|[^a-z0-9])' + m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])');
    return re.test(texteNorm);
  }
  function enumerer(noms) {
    if (noms.length <= 1) return noms.join('');
    return noms.slice(0, -1).join(', ') + ' et ' + noms[noms.length - 1];
  }

  /* ---------- Contexte ---------- */

  function contexte(d) {
    var c = {
      personnes: (d.PERSONNES || []).slice().sort(function (a, b) { return (+a.ordre || 0) - (+b.ordre || 0); }),
      types: (d.TYPES || []).slice().sort(function (a, b) { return (+a.ordre || 0) - (+b.ordre || 0); }),
      domaines: d.DOMAINES || [],
      activites: (d.ACTIVITES || []).filter(function (a) { return a.actif === '' || a.actif == null || oui(a.actif); }),
      evenements: d.EVENEMENTS || [],
      tac: d.TAC || [],
      periodes: d.PERIODES || [],
      regles: (d.REGLES || []).filter(function (r) { return oui(r.actif); }),
      taches: d.TACHES || [],
      occurrences: d.OCCURRENCES || [],
      echeances: (d.ECHEANCES || []).filter(function (e) { return e.actif !== 'non'; }),
      projets: (d.PROJETS || []).filter(function (x) { return x.actif !== 'non' && estDate(x.date); }),
      etapes: d.PROJET_ETAPES || [],
      idees: (d.IDEES || []).filter(function (x) { return !oui(x.fait) && estDate(x.periode_du); }),
      ouverts: (d.OUVERTS || []).filter(function (o) { return !oui(o.fini) && estDate(String(o.ouvert_le).slice(0, 10)); })
    };
    // Précisions données d'un geste sur un titre de TAC : { "sambo d": "ecole" | "pas_ecole" | "repere" | "invitation" }
    c.titres = {};
    try { c.titres = JSON.parse(((d.REGLAGES || []).filter(function (r) { return r.id === 'titres_tac'; })[0] || {}).valeur || '{}') || {}; } catch (e) { c.titres = {}; }
    if (!c.types.some(function (t) { return t.id === 'repere'; })) c.types.push({ id: 'repere', nom: 'Anniversaire ou fête (repère)', icone: '🎂', mots: '' });
    c.parId = {};
    c.personnes.forEach(function (p) { c.parId[p.id] = p; });
    c.typeParId = {};
    c.types.forEach(function (t) { c.typeParId[t.id] = t; });
    c.domaineParId = {};
    c.domaines.forEach(function (x) { c.domaineParId[x.id] = x; });
    c.etatParId = {};
    c.taches.forEach(function (t) { c.etatParId[t.id] = t; });
    c.occParRef = {};
    c.occurrences.forEach(function (o) { c.occParRef[o.ref || o.id] = o; });
    if (!c.typeParId.cantine) c.types.push(c.typeParId.cantine = { id: 'cantine', nom: 'Cantine', icone: '🍽', mots: '' });
    if (!c.typeParId.conge) c.types.push(c.typeParId.conge = { id: 'conge', nom: 'Congé, à la maison', icone: '🏖', mots: '' });
    lireCantine(c, d);
    return c;
  }

  /* ---------- Cantine : ce que dit l'agenda l'emporte sur l'habitude ---------- */

  /** « CANTINE PD » : P et D y mangent ce jour-là. */
  function estCantine(titre) { return /^\s*(repas\s+(a la\s+)?)?cantine(\s|$)/.test(norm(titre)); }
  /**
   * c.cantine = { oui: { date: [ids] }, non: { date: [ids] }, jusqu: date }.
   * Quand l'agenda note les jours de cantine (au moins deux), un jour d'école sans mention veut dire « déjeuner à la maison »,
   * jusqu'à la fin de la dernière semaine remplie. Au-delà, on ne sait pas encore : l'habitude s'applique.
   */
  function lireCantine(c, d) {
    var r = { oui: {}, non: {}, jusqu: '', depuis: '' }, notes = 0;
    var mode = ((d.REGLAGES || []).filter(function (x) { return x.id === 'cantine_mode'; })[0] || {}).valeur || '';
    var ecoliers = [];
    c.activites.forEach(function (a) { if (a.type === 'ecole') individus(a.personnes, c).forEach(function (p) { if (ecoliers.indexOf(p) < 0) ecoliers.push(p); }); });
    function noter(sens, date, ids) { ids.forEach(function (p) { ['oui', 'non'].forEach(function (k) { r[k][date] = (r[k][date] || []).filter(function (x) { return x !== p; }); }); r[sens][date].push(p); }); }
    c.tac.map(function (e) { return { ref: 'tac:' + e.id + ':' + e.date, titre: e.titre, date: e.date, couleur: e.couleur }; })
      .concat(c.evenements.map(function (e) { return { ref: 'ev:' + e.id, titre: e.titre, date: e.date, personnes: e.personnes }; })).forEach(function (e) {
        var s = c.occParRef[e.ref] || {}, n = norm(e.titre), oui1 = estCantine(e.titre), non1 = /^pas\s+(de\s+)?cantine(\s|$)/.test(n);
        if (!estDate(e.date) || oui(s.annule) || (!oui1 && !non1 && !s.cantine)) return;
        var ids = individus(s.personnes || e.personnes || '', c);
        if (!ids.length) ids = detecterPersonnes(e.titre, e.couleur, c);
        ids = ids.filter(function (p) { return ecoliers.indexOf(p) >= 0; });
        noter((s.cantine ? s.cantine === 'non' : non1) ? 'non' : 'oui', e.date, ids);
        if (oui1) { notes++; var fin = ajouterJours(lundi(e.date), 6); if (fin > r.jusqu) r.jusqu = fin; if (!r.depuis || lundi(e.date) < r.depuis) r.depuis = lundi(e.date); }
      });
    r.agenda = mode === 'agenda' || (mode !== 'habitude' && notes >= 2);
    c.cantine = r;
  }
  /** Que dit l'agenda pour cet enfant ce jour-là ? 'oui', 'non', ou '' s'il ne dit rien. */
  function cantineNotee(id, date, c) {
    if ((c.cantine.oui[date] || []).indexOf(id) >= 0) return 'oui';
    if ((c.cantine.non[date] || []).indexOf(id) >= 0) return 'non';
    return c.cantine.agenda && date >= c.cantine.depuis && date <= c.cantine.jusqu ? 'non' : '';
  }
  function habitudeCantine(id, date, occs) {
    return occs.some(function (a) { return a.source === 'activite' && a.type === 'ecole' && !a.annule && a.date === date && a.personnes.indexOf(id) >= 0 && (/#m$/.test(a.ref) || couvre(a, CRENEAUX.midi)); });   // « #m » : journée de cantine habituelle, coupée en deux ce jour-là
  }
  /**
   * L'école du jour, enfant par enfant : ceux qui déjeunent à la maison ont un matin et un après-midi (donc deux trajets de plus),
   * ceux qui mangent à la cantine ont une journée d'un bloc.
   */
  function ajusterEcole(occs, c) {
    if (!c.cantine.agenda && !Object.keys(c.cantine.oui).length && !Object.keys(c.cantine.non).length) return occs;
    var finMatin = '11:30', debutAprem = '13:30', res = [], parJour = {};
    c.activites.forEach(function (a) { if (a.type !== 'ecole') return; if (a.fin && a.fin > '10:30' && a.fin <= '12:45') finMatin = a.fin; if (a.debut >= '12:45' && a.debut < '15:00') debutAprem = a.debut; });
    occs.forEach(function (o) { if (o.type === 'ecole' && o.debut && o.fin) (parJour[o.date] = parJour[o.date] || []).push(o); else res.push(o); });
    function copie(o, plus) { var n = Object.assign({}, o, plus); n.jours = o.jours.slice(); var s = c.occParRef[n.ref]; if (s) { if (s.conducteur) n.conducteur = s.conducteur; if (s.conducteur_retour) n.conducteur_retour = s.conducteur_retour; } return n; }
    function rien(q) { return q === '-' ? '-' : ''; }
    Object.keys(parJour).forEach(function (date) {
      var l = parJour[date], matin = l.filter(function (o) { return o.fin <= '12:45'; }), aprem = l.filter(function (o) { return o.debut >= '12:45'; }), blocs = [];
      l.forEach(function (o) {
        if (matin.indexOf(o) >= 0 || aprem.indexOf(o) >= 0) return;
        var maison = o.personnes.filter(function (p) { return cantineNotee(p, date, c) === 'non'; });
        if (!maison.length) { res.push(o); return; }
        o.personnes = o.personnes.filter(function (p) { return maison.indexOf(p) < 0; });
        if (o.personnes.length) res.push(o);
        res.push(copie(o, { ref: o.ref + '#m', personnes: maison, fin: finMatin, retour: '', conducteur_retour: rien(o.conducteur_retour), titre: 'École (matin)' }));
        res.push(copie(o, { ref: o.ref + '#a', personnes: maison, debut: debutAprem, depart: '', conducteur: rien(o.conducteur), titre: 'École (après-midi)' }));
      });
      matin.forEach(function (m) {
        aprem.forEach(function (a) {
          var mangent = m.personnes.filter(function (p) { return a.personnes.indexOf(p) >= 0 && cantineNotee(p, date, c) === 'oui'; });
          if (!mangent.length) return;
          m.personnes = m.personnes.filter(function (p) { return mangent.indexOf(p) < 0; }); a.personnes = a.personnes.filter(function (p) { return mangent.indexOf(p) < 0; });
          blocs.push(copie(m, { ref: m.ref + '#c', personnes: mangent, fin: a.fin, retour: a.retour, conducteur_retour: a.conducteur_retour, titre: 'École et cantine' }));
        });
      });
      res = res.concat(matin.concat(aprem).filter(function (o) { return o.personnes.length; }), blocs);
    });
    return res;
  }

  /** Personnes individuelles derrière une liste d'identifiants (les groupes sont développés). */
  function individus(ids, c) {
    var res = [];
    liste(ids).forEach(function (id) {
      var p = c.parId[id];
      if (!p) return;
      if (p.role === 'groupe') {
        liste(p.membres).forEach(function (m) { if (c.parId[m] && res.indexOf(m) < 0) res.push(m); });
      } else if (res.indexOf(id) < 0) res.push(id);
    });
    return res;
  }

  function nomsDe(ids, c) {
    return enumerer(liste(ids).map(function (id) { return c.parId[id] ? c.parId[id].nom : id; }));
  }

  /** Personnes concernées par un titre et une couleur d'agenda (couleur TAC puis mots-clés du titre). */
  /**
   * Initiales en majuscules dans le titre : « PD » = P + D, « PDA », « TAC » = T + AC, « AM ».
   * Un mot n'est retenu que s'il se découpe entièrement en initiales connues (« PAS », « SMAD » sont ignorés).
   */
  function initialesDuTitre(titre, c) {
    var parInitiale = {};
    c.personnes.forEach(function (p) { liste(p.initiales).forEach(function (i) { if (/^[A-ZÀ-Ý]{1,3}$/.test(i)) parInitiale[i] = p.id; }); });
    var cles = Object.keys(parInitiale).sort(function (a, b) { return b.length - a.length; });
    if (!cles.length) return [];
    var ids = [];
    String(titre || '').split(/[^A-Za-zÀ-ÿ]+/).forEach(function (mot) {
      if (!mot || mot.length > 6 || mot !== mot.toUpperCase()) return;
      var trouves = [], reste = mot;
      while (reste) {
        var k = cles.find(function (x) { return reste.indexOf(x) === 0; });
        if (!k) return;
        trouves.push(parInitiale[k]); reste = reste.slice(k.length);
      }
      trouves.forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); });
    });
    return ids;
  }

  /** Personnes concernées : initiales et prénoms du titre d'abord ; sinon la couleur de l'événement dans TAC. */
  function detecterPersonnes(titre, couleur, c) {
    // « Dr Ducos M + parler D » : c'est M qui y va
    var sans = String(titre || '').replace(/[\s+,(]*\bparler\b.*$/i, ''); if (sans.trim()) titre = sans;
    var ids = initialesDuTitre(titre.split(/\s*->\s*/)[0], c), t = norm(titre);   // après « -> » : des consignes, pas des personnes
    if (!ids.length) ids = initialesDuTitre(titre, c);
    c.personnes.forEach(function (p) {
      var mots = liste(p.mots_cles);
      if (p.role === 'proche') return;
      if (p.role !== 'groupe') mots.push(p.nom);
      if (mots.some(function (m) { return contientMot(t, m); }) && ids.indexOf(p.id) < 0) ids.push(p.id);
    });
    if (!ids.length && couleur) c.personnes.forEach(function (p) { if (String(p.couleur_tac) === String(couleur)) ids.push(p.id); });
    return individus(ids, c);
  }

  /** « Vacances T », « Congés Paul », « RTT T » : un parent ne travaille pas, il est là. Avec un lieu (« Vacances Quiberon »), c'est un départ. */
  function estConge(titre, c) {
    var t = norm(titre).replace(/[^a-z0-9 ]+/g, ' ').trim();
    if (!/(^|\s)(conges?|rtt|vacances|vac)(\s|$)/.test(t)) return false;
    var ids = detecterPersonnes(titre, '', c);
    if (!ids.length || ids.some(function (id) { return !c.parId[id] || c.parId[id].role !== 'parent'; })) return false;
    var connus = 'conge conges rtt vacances vac en de du des les le la et a maison'.split(' ');
    ids.forEach(function (id) { var p = c.parId[id]; [p.nom, p.initiales].concat(liste(p.mots_cles)).forEach(function (x) { norm(x || '').split(/[^a-z0-9]+/).forEach(function (m) { if (m) connus.push(m); }); }); });
    connus.push('parents', 'deux');
    return t.split(/\s+/).every(function (m) { return connus.indexOf(m) >= 0; });
  }

  function detecterType(titre, c) {
    var t = norm(titre);
    if (estCantine(titre)) return 'cantine';
    if (estConge(titre, c)) return 'conge';
    if (/^pas\s/.test(t)) return 'absence';                          // « PAS caté P !! »
    if (/^trajets?\s/.test(t) && !/voiture|train/.test(t)) return 'trajet';   // « Trajets enfants Theobald »
    for (var i = 0; i < c.types.length; i++) {
      if (liste(c.types[i].mots).some(function (m) { return contientMot(t, m); })) return c.types[i].id;
    }
    if (/(^|\s)(deplacement|seminaire|mission)(\s|$)/.test(t)) return 'deplacement';   // un parent absent, même si le type n'existe pas dans les réglages
    return 'autre';
  }

  function enPeriodeFermee(date, quoi, c) {
    if (!quoi) return false;
    // Été : même sans vacances saisies, pas d'école du 8 juillet au 31 août
    if (quoi === 'ecole' && date.slice(5) >= '07-08' && date.slice(5) <= '08-31') return true;
    return c.periodes.some(function (p) {
      return (p.concerne === quoi || p.concerne === 'tout' || !p.concerne) && estDate(p.du) &&
        date >= p.du && date <= (estDate(p.au) ? p.au : p.du);
    });
  }

  function semaineValide(date, toutesLes, depuis) {
    var n = Math.max(1, +toutesLes || 1);
    if (n === 1) return true;
    var ref = estDate(depuis) ? lundi(depuis) : '2026-01-05';
    var semaines = Math.round(ecart(ref, lundi(date)) / 7);
    return ((semaines % n) + n) % n === 0;
  }

  /* ---------- Repères et activités pendant l'école ---------- */

  /** « Sambo D (jogging) -> gourde » et « Sambo D » sont la même activité. */
  function cleTitre(titre) { return norm(String(titre || '').split(/\s*->\s*/)[0].replace(/\([^)]*\)?/g, ' ').replace(/\s-\s.*$/, ' ')).replace(/[^a-z0-9]+/g, ' ').trim(); }

  /** Anniversaire de la famille, de baptême, saint du jour : on le voit, il ne demande rien. Une invitation, si. */
  function estRepere(titre, debut, fin, c) {
    var t = norm(titre), choix = c.titres[cleTitre(titre)];
    if (choix === 'repere') return true;
    if (choix === 'invitation') return false;
    if (/^(St|Ste|Saint|Sainte)[\s-][A-ZÀ-Ý][A-Za-zÀ-ÿ-]+\s*!*$/.test(String(titre).trim())) return true;
    if (!/(^|\s)(anniv|anniversaire)(\s|$)/.test(t)) return false;
    if (/bapteme|mariage|deces/.test(t)) return true;
    if (/invit|(^|\s)chez\s|gouter/.test(t)) return false;
    if (initialesDuTitre(titre, c).some(function (id) { return c.parId[id] && c.parId[id].role === 'enfant'; })) return false;   // « Anniv Paul D » : D est invité
    return !(debut >= '13:30' && fin && minutes(fin) - minutes(debut) >= 90);
  }

  /** L'enfant est-il censé être à l'école à cette heure ? 'ecole', 'ferme' (vacances, férié) ou ''. Une demi-heure de souplesse : « Piscine D » à 8 h 15. */
  function aEcole(id, date, debut, fin, c) {
    var d = minutes(debut), f = fin ? minutes(fin) : d, js = jourSemaine(date);
    var a = c.activites.filter(function (x) {
      return x.type === 'ecole' && x.debut && x.fin && liste(x.jours).map(Number).indexOf(js) >= 0 && individus(x.personnes, c).indexOf(id) >= 0 &&
        (!estDate(x.du) || date >= x.du) && (!estDate(x.au) || date <= x.au) && d >= minutes(x.debut) - 30 && f <= minutes(x.fin) + 15 && d < minutes(x.fin);
    })[0];
    return a ? (ferie(date) || enPeriodeFermee(date, a.ferme_pendant || 'ecole', c) ? 'ferme' : 'ecole') : '';
  }
  var TYPES_ECOLE = ['sport', 'activite', 'sortie', 'autre'];
  function situerEcole(o, c, repete) {
    var enfants = o.personnes.filter(function (id) { return c.parId[id] && c.parId[id].role === 'enfant'; }), choix = c.titres[cleTitre(o.titre)];
    if (!enfants.length || o.ecole === 'absent' || (choix === 'pas_ecole' && !o.ecole)) return o;
    if (o.ecole === 'present') { o.scolaire = true; return o; }
    if (choix !== 'ecole' && (TYPES_ECOLE.indexOf(o.type) < 0 || o.journee || !o.debut)) return o;
    var ou = o.debut ? enfants.map(function (id) { return aEcole(id, o.date, o.debut, o.fin, c); }) : [];
    if (choix === 'ecole' || (ou.length && ou.every(function (x) { return x === 'ecole'; }))) o.scolaire = true;
    // Série hebdomadaire qui continue pendant les vacances : pas d'école, pas de sambo
    if ((repete || choix === 'ecole') && (ou.some(function (x) { return x === 'ferme'; }) || (choix === 'ecole' && (ferie(o.date) || enPeriodeFermee(o.date, 'ecole', c))))) { o.annule = true; o.notes_occ = o.notes_occ || 'Pas d\'école ce jour-là'; }
    return o;
  }

  /* ---------- Occurrences d'événements ---------- */

  function occurrence(o, c) {
    var surcharge = c.occParRef[o.ref];
    if (surcharge) {
      // « - » : pas de trajet à faire (l'enfant y va seul, avec un autre parent, ou on n'y va pas)
      if (surcharge.conducteur) o.conducteur = surcharge.conducteur;
      if (surcharge.conducteur_retour) o.conducteur_retour = surcharge.conducteur_retour;
      if (surcharge.personnes) o.personnes = individus(surcharge.personnes, c);
      o.annule = oui(surcharge.annule);
      if (surcharge.notes) o.notes_occ = surcharge.notes;
      if (surcharge.ecole) o.ecole = surcharge.ecole;
      if (surcharge.cantine) o.cantine = surcharge.cantine;
    }
    o.annule = !!o.annule;
    o.date_fin = estDate(o.date_fin) && o.date_fin > o.date ? o.date_fin : o.date;
    o.jours = [];
    for (var j = o.date; j <= o.date_fin; j = ajouterJours(j, 1)) o.jours.push(j);
    var t = c.typeParId[o.type];
    o.icone = t ? t.icone : '';
    o.besoin_conduite = t ? oui(t.besoin_conduite) : false;
    return o;
  }

  /* ---------- Jours fériés ---------- */
  function pad2(n) { return ('0' + n).slice(-2); }
  function paques(an) {
    var a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
    return an + '-' + pad2(mois) + '-' + pad2(jour);
  }
  var cacheFeries = {};
  function joursFeries(an) {
    if (cacheFeries[an]) return cacheFeries[an];
    var p = paques(an), res = {};
    res[an + '-01-01'] = 'Jour de l\'an'; res[an + '-05-01'] = 'Fête du Travail'; res[an + '-05-08'] = 'Victoire 1945'; res[an + '-07-14'] = 'Fête nationale';
    res[an + '-08-15'] = 'Assomption'; res[an + '-11-01'] = 'Toussaint'; res[an + '-11-11'] = 'Armistice'; res[an + '-12-25'] = 'Noël';
    res[ajouterJours(p, 1)] = 'Lundi de Pâques'; res[ajouterJours(p, 39)] = 'Ascension'; res[ajouterJours(p, 50)] = 'Lundi de Pentecôte';
    return (cacheFeries[an] = res);
  }
  /** Nom du jour férié, ou chaîne vide. */
  function ferie(date) { return (estDate(date) && joursFeries(+date.slice(0, 4))[date]) || ''; }

  function occurrencesActivites(du, au, c) {
    var res = [];
    c.activites.forEach(function (a) {
      if (oui(a.dans_tac)) return;   // déjà dans TAC : on ne la double pas
      var jours = liste(a.jours).map(Number);
      for (var d = du; d <= au; d = ajouterJours(d, 1)) {
        if (jours.indexOf(jourSemaine(d)) < 0) continue;
        if (estDate(a.du) && d < a.du) continue;
        if (estDate(a.au) && d > a.au) continue;
        if (!semaineValide(d, a.toutes_les, a.depuis)) continue;
        if (enPeriodeFermee(d, a.ferme_pendant, c)) continue;
        var typeAct = a.type || detecterType(a.titre, c);
        if ((typeAct === 'ecole' || typeAct === 'creche') && ferie(d)) continue;   // jour férié : ni école ni crèche
        res.push(occurrence({
          ref: 'act:' + a.id + ':' + d, source: 'activite', source_id: a.id,
          titre: a.titre, type: a.type || detecterType(a.titre, c), date: d, debut: a.debut || '', fin: a.fin || '',
          journee: !a.debut, personnes: individus(a.personnes, c), lieu: a.lieu || '',
          conducteur: a.conducteur || '', conducteur_retour: a.conducteur_retour || a.conducteur || '',
          depart: a.depart || '', retour: a.retour || '', notes: a.notes || ''
        }, c));
      }
    });
    return ajusterEcole(res, c);
  }

  function occurrencesEvenements(du, au, c) {
    var res = [], tacInternes = {};
    c.evenements.forEach(function (e) {
      if (e.tac_id) tacInternes[e.tac_id] = true;
      var fin = estDate(e.date_fin) ? e.date_fin : e.date;
      if (!estDate(e.date) || fin < du || e.date > au) return;
      res.push(situerEcole(occurrence({
        ref: 'ev:' + e.id, source: 'interne', source_id: e.id, titre: e.titre,
        type: e.type || detecterType(e.titre, c), date: e.date, date_fin: e.date_fin, debut: e.debut || '', fin: e.fin || '',
        journee: oui(e.journee) || !e.debut, personnes: individus(e.personnes, c), lieu: e.lieu || '',
        conducteur: e.conducteur || '', conducteur_retour: e.conducteur || '', notes: e.notes || '', tac_id: e.tac_id || ''
      }, c), c, false));
    });
    c.projets.forEach(function (x) {
      if (x.date < du || x.date > au) return;
      res.push(occurrence({
        ref: 'proj:' + x.id, source: 'projet', source_id: x.id, titre: x.nom, type: 'fete', date: x.date, debut: x.heure || '', fin: '',
        journee: !x.heure, personnes: individus(x.personnes, c), lieu: x.lieu || '', conducteur: '', conducteur_retour: '', notes: x.notes || ''
      }, c));
    });
    c.echeances.forEach(function (e) {
      if (!estDate(e.rdv) || e.rdv < du || e.rdv > au) return;
      res.push(occurrence({
        ref: 'ech:' + e.id + ':' + e.rdv, source: 'echeance', source_id: e.id, titre: e.nom,
        type: e.categorie === 'sante' ? 'medecin' : detecterType(e.nom, c), date: e.rdv, debut: e.rdv_heure || '', fin: '',
        journee: !e.rdv_heure, personnes: individus(e.personnes, c), lieu: '', conducteur: '', conducteur_retour: '', notes: e.notes || ''
      }, c));
    });
    var serie = {};
    c.tac.forEach(function (e) { var k = cleTitre(e.titre) + '|' + (estDate(e.date) ? jourSemaine(e.date) : ''); serie[k] = (serie[k] || 0) + 1; });
    c.tac.forEach(function (e) {
      if (tacInternes[e.id]) return;   // créé depuis l'outil : la version interne est plus complète
      var fin = estDate(e.date_fin) ? e.date_fin : e.date;
      if (!estDate(e.date) || fin < du || e.date > au) return;
      var principal = String(e.titre).split(/\s*->\s*/)[0];   // ce qui suit « -> » est une liste à préparer, pas le type
      var type = detecterType(principal, c), pers = detecterPersonnes(e.titre, e.couleur, c), cond = '';
      if (type === 'trajet') {   // « T conduite école PD » : T fait le trajet, P et D sont emmenés
        var adultes = pers.filter(function (id) { return c.parId[id] && c.parId[id].role !== 'enfant'; });
        cond = adultes.join(',');
        pers = pers.filter(function (id) { return adultes.indexOf(id) < 0; });
      }
      var morceaux = String(e.titre).split(/\s*->\s*/), repere = estRepere(principal, e.journee ? '' : e.debut || '', e.fin || '', c);
      if (repere) type = 'repere';
      // « Sambo D (Jogging / baskets) », « Rugby D - baskets + jogging » : les affaires à prévoir
      var aff = type === 'sport' ? principal.match(/\(([^)]{4,})\)?/) || principal.match(/\s-\s(.{4,})$/) : null;
      res.push(situerEcole(occurrence({
        ref: 'tac:' + e.id + ':' + e.date, source: 'tac', source_id: e.id, titre: e.titre,
        type: type, date: e.date, date_fin: e.date_fin, debut: repere ? '' : e.debut || '', fin: repere ? '' : e.fin || '', debut_tac: e.debut || '', fin_tac: e.fin || '', journee_tac: !!e.journee || !e.debut,
        affaires: aff ? aff[1].split(/\s*[\/+,]\s*/).map(function (x) { return x.trim().replace(/^[A-Z](?=[a-zà-ÿ])/, function (m) { return m.toLowerCase(); }); }).filter(Boolean).join(', ') : '',
        journee: repere || !!e.journee || !e.debut, personnes: pers, lieu: e.lieu || '',
        conducteur: cond, conducteur_retour: cond, notes: '', couleur_tac: e.couleur || '',
        consignes: morceaux.length > 1 ? morceaux.slice(1).join(' ; ') : ''
      }, c), c, serie[cleTitre(e.titre) + '|' + (estDate(e.date) ? jourSemaine(e.date) : '')] > 1));
    });
    return res;
  }

  function trierOcc(a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.journee !== b.journee) return a.journee ? -1 : 1;
    return (a.debut || '') < (b.debut || '') ? -1 : (a.debut || '') > (b.debut || '') ? 1 : 0;
  }

  /** Les deux occurrences se recouvrent-elles le jour donné ? */
  function chevauche(o, a, jour) {
    if (o.journee || a.journee) return true;
    if (o.date !== o.date_fin) return true;   // événement sur plusieurs jours : journée entière
    if (o.date !== jour || a.date !== jour) return false;
    var d1 = minutes(o.debut), f1 = minutes(o.fin) || d1 + 60;
    var d2 = minutes(a.debut), f2 = minutes(a.fin) || d2 + 60;
    return d1 < f2 && d2 < f1;
  }

  /* ---------- Règles ---------- */

  function filtrePersonnes(r, occ, c) {
    var qui = String(r.qui || '').trim();
    if (!qui) return occ.personnes.slice();
    if (qui === 'enfants' || qui === 'parents') {
      var role = qui === 'enfants' ? 'enfant' : 'parent';
      return occ.personnes.filter(function (id) { return c.parId[id] && c.parId[id].role === role; });
    }
    var voulus = individus(qui, c);
    return occ.personnes.filter(function (id) { return voulus.indexOf(id) >= 0; });
  }

  function remplir(modele, v) {
    return String(modele || '').replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : ''; })
      .replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1')
      .replace(/(^|\s)de ([AEIOUYÉÈÊÀÂÎaeiouyéèêàâî])/g, '$1d\'$2').trim();
  }

  /** Titre d'un événement sans les consignes (« Dr Ducos M -> carnet de santé » devient « Dr Ducos M »). */
  function titreCourt(t) { return String(t || '').split(/\s*->\s*/)[0].replace(/\s*[!?]{2,}\s*/g, ' ').trim(); }
  function motsUtiles(t) { return norm(t).split(/[^a-z0-9]+/).filter(function (m) { return m.length > 3 && ['pour', 'avec', 'dans', 'chez', 'sans'].indexOf(m) < 0; }); }

  function nouvelleTache(r, cle, date, occ, personnes, joursConcernes, c) {
    var v = {
      personne: nomsDe(personnes, c) || 'la famille',
      titre: occ ? titreCourt(occ.titre) : '', lieu: occ ? occ.lieu : '',
      heure: occ && occ.debut ? 'à ' + heureLisible(occ.debut) : '',
      jour: occ ? jourCourt(occ.date) : jourCourt(date),
      jours: joursConcernes ? enumerer(joursConcernes.map(jourCourt)) : (occ ? jourCourt(occ.date) : '')
    };
    return {
      id: cle, titre: remplir(r.titre, v) + (occ && occ.affaires && liste(r.types).indexOf('sport') >= 0 ? ' : ' + occ.affaires : ''), date: date, heure: r.heure || '', limite: oui(r.limite),
      domaine: r.domaine || '', responsable_regle: alternance(r, date) || r.responsable || '', personnes: personnes,
      source: 'regle', regle: r.id, ev: occ ? occ.ref : '', ev_date: occ ? occ.date : '', rappel_tac: oui(r.rappel_tac),
      conducteur: occ ? occ.conducteur : '', privee: r.privee || '', moment: r.moment || '', routine: oui(r.routine)
    };
  }

  /** Types d'événements pour lesquels un enfant quitte vraiment l'école. Un titre inconnu à l'heure de la classe est une activité de classe, sauf choix contraire. */
  var TYPES_ABSENT = ['medecin', 'vaccin', 'absence', 'voyage', 'longtrajet', 'fete', 'deplacement', 'gouter', 'anniversaire'];
  /**
   * Un événement pendant l'école : l'enfant manque-t-il la classe ? la cantine ? les deux ? On ne prévient que ce qu'il faut.
   * Cantine : trois jours avant (réglage de la règle), et seulement si l'enfant devait y manger. École seule : la veille.
   */
  function effetEcole(o, p, occs, c) {
    var res = { ecole: [], cantine: [] }, pasCantine = /^pas\s+(de\s+)?cantine(\s|$)/.test(norm(o.titre));
    var absent = o.ecole ? o.ecole === 'absent' : !o.scolaire && !pasCantine && TYPES_ABSENT.indexOf(o.type) >= 0;
    o.jours.forEach(function (j) {
      var classe = occs.some(function (a) { return a !== o && !a.annule && a.source === 'activite' && a.type === 'ecole' && a.date === j && a.personnes.indexOf(p) >= 0 && chevauche(o, a, j); });
      if (absent && classe) res.ecole.push(j);
      // Devait-il y manger ? L'événement qui dit lui-même « pas de cantine » ne compte pas comme un jour sans repas prévu
      var note = (c.cantine.oui[j] || []).indexOf(p) >= 0 ? 'oui' : (o.cantine === 'non' || pasCantine) ? (c.cantine.agenda ? 'non' : '') : cantineNotee(p, j, c);
      var prevu = note ? note === 'oui' : habitudeCantine(p, j, occs);
      var midi = o.journee || o.date !== o.date_fin || recoupe(o, ['11:45', '13:00']);
      if (o.cantine === 'non' ? classe || habitudeCantine(p, j, occs) : o.cantine !== 'oui' && prevu && (pasCantine || (absent && midi))) res.cantine.push(j);
    });
    return res;
  }
  function absenceEcole(r, o, occs, c, sortie, sauf) {
    if (sauf.indexOf(o.type) >= 0 && !o.ecole && !o.cantine || o.source === 'activite' || o.source === 'projet') return;
    filtrePersonnes(r, o, c).forEach(function (p) {
      if (!c.parId[p] || c.parId[p].role !== 'enfant') return;
      var e = effetEcole(o, p, occs, c), decal = +r.decalage || 0, regle = r, jours = e.ecole.length ? e.ecole : e.cantine;
      if (!jours.length) return;
      if (!e.cantine.length) { regle = Object.assign({}, r, { titre: String(r.titre).replace(/\s+et\s+(de\s+)?la cantine/i, '') }); decal = Math.max(decal, -1); }
      else if (!e.ecole.length) regle = Object.assign({}, r, { titre: 'Prévenir la cantine : {personne} n\'y mange pas ({jours})' });
      sortie.push(nouvelleTache(regle, r.id + '|' + o.ref + '|' + p, ajouterJours(jours[0], decal), o, [p], jours, c));
    });
  }

  function appliquerRegleEvenement(r, occs, c, sortie) {
    var types = liste(r.types), sauf = liste(r.sauf_types), mots = liste(r.mots), decal = +r.decalage || 0;
    occs.forEach(function (o) {
      if (o.annule || o.type === 'a_faire' || o.type === 'trajet' || o.type === 'conges' || o.type === 'repere' || o.type === 'cantine' || o.type === 'conge') return;
      if (r.pendant === 'ecole' && !types.length && !mots.length) { absenceEcole(r, o, occs, c, sortie, sauf); return; }
      if (o.scolaire && r.pendant) return;   // à l'école : personne à prévenir
      if (r.pendant === 'creche' && !types.length && !mots.length && (o.ecole ? o.ecole !== 'absent' : TYPES_ABSENT.indexOf(o.type) < 0)) return;   // « Signature notaire » : l'enfant va quand même à la crèche
      if (/pique-nique/.test(norm(r.titre)) && !o.journee && o.debut && o.fin && (o.debut > '12:30' || o.fin < '12:30')) return;   // sortie d'une heure
      if (types.length && types.indexOf(o.type) < 0) return;
      if (sauf.indexOf(o.type) >= 0) return;
      if (mots.length && !mots.some(function (m) { return contientMot(norm(o.titre), m); })) return;
      var pers = filtrePersonnes(r, o, c);
      if ((r.qui || r.pendant) && !pers.length) return;
      if (r.pendant) {
        pers.forEach(function (p) {
          var jours = o.jours.filter(function (j) {
            return occs.some(function (a) {
              return a !== o && !a.annule && a.type === r.pendant && a.date === j &&
                a.personnes.indexOf(p) >= 0 && chevauche(o, a, j);
            });
          });
          if (!jours.length) return;
          sortie.push(nouvelleTache(r, r.id + '|' + o.ref + '|' + p, ajouterJours(jours[0], decal), o, [p], jours, c));
        });
      } else {
        sortie.push(nouvelleTache(r, r.id + '|' + o.ref, ajouterJours(o.date, decal), o, pers, null, c));
      }
    });
  }

  function ajouterMois(s, n) {
    var p = s.split('-'), an = +p[0], mois = +p[1] - 1 + n, jour = +p[2];
    an += Math.floor(mois / 12); mois = ((mois % 12) + 12) % 12;
    var dernier = new Date(an, mois + 1, 0).getDate();
    return d2s(new Date(an, mois, Math.min(jour, dernier), 12));
  }

  /** Le jour d correspond-il à la fréquence d'une règle répétée ? */
  function dateCorrespond(r, d, c) {
    var depuis = estDate(r.depuis) ? r.depuis : '2026-01-05', n = Math.max(1, +r.toutes_les || 1);
    var freq = r.frequence || 'semaine';
    if (freq === 'jours') { var e = ecart(depuis, d); return e >= 0 && e % n === 0; }
    if (freq === 'annee') {
      var md = /^\d{2}-\d{2}$/.test(r.jour_mois || '') ? r.jour_mois : depuis.slice(5);
      return d.slice(5) === md && (+d.slice(0, 4) - +depuis.slice(0, 4)) % n === 0;
    }
    if (freq === 'mois') {
      var mois = (+d.slice(0, 4) - +depuis.slice(0, 4)) * 12 + (+d.slice(5, 7) - +depuis.slice(5, 7));
      if (mois < 0 || mois % n !== 0) return false;
      var jourDuMois = +d.slice(8), finMois = new Date(+d.slice(0, 4), +d.slice(5, 7), 0).getDate();
      if (r.rang) {   // « le 1er lundi », « le dernier vendredi »
        if (liste(r.jours).map(Number).indexOf(jourSemaine(d)) < 0) return false;
        var rang = +r.rang;
        return rang > 0 ? Math.ceil(jourDuMois / 7) === rang : jourDuMois > finMois - 7;
      }
      var voulu = +r.jour_mois || +depuis.slice(8);
      return jourDuMois === Math.min(voulu, finMois);
    }
    if (liste(r.jours).map(Number).indexOf(jourSemaine(d)) < 0) return false;
    return semaineValide(d, n, depuis);
  }

  function appliquerRegleRecurrente(r, du, au, c, sortie) {
    for (var d = du; d <= au; d = ajouterJours(d, 1)) {
      if (!dateCorrespond(r, d, c)) continue;
      if (enPeriodeFermee(d, r.ferme_pendant, c)) continue;
      sortie.push(nouvelleTache(r, r.id + '|' + d, d, null, individus(r.qui && r.qui !== 'enfants' && r.qui !== 'parents' ? r.qui : '', c), null, c));
    }
  }

  /** Une règle s'applique-t-elle à cette date (plage du / au, dates exclues) ? */
  function dansPlage(r, date) {
    if (estDate(r.du) && date < r.du) return false;
    if (estDate(r.au) && date > r.au) return false;
    return liste(r.sauf).indexOf(date) < 0;
  }

  /** Responsable en alternance : une semaine chacun, à partir de la semaine de « depuis ». */
  function alternance(r, date) {
    var qui = liste(r.alternance);
    if (qui.length < 2) return '';
    var ref = estDate(r.depuis) ? lundi(r.depuis) : '2026-01-05';
    var sem = Math.round(ecart(ref, lundi(date)) / 7);
    return qui[((sem % qui.length) + qui.length) % qui.length];
  }

  /* ---------- Échéances (contrôle technique, dentiste annuel…) ---------- */

  function prochaineEcheance(e) {
    if (estDate(e.prochaine)) return e.prochaine;
    if (estDate(e.derniere) && +e.periodicite) return ajouterMois(e.derniere, +e.periodicite);
    return '';
  }

  /**
   * Dans TAC, certains « événements » sont des choses à faire (« Prendre rdv dentiste !! », « Apporter 20 cookies »),
   * et la fin d'un titre après « -> » liste ce qu'il faut préparer (« Sortie D -> baskets + casquette + pic-nic »).
   * L'outil en fait des tâches, à cocher comme les autres.
   */
  function tachesDepuisTac(occs, c, deja) {
    var res = [];
    occs.forEach(function (o) {
      if (o.source !== 'tac' || o.annule) return;
      var adultes = o.personnes.filter(function (id) { return c.parId[id] && c.parId[id].role === 'parent'; });
      if (o.type === 'a_faire') {
        res.push({ id: 'tacf|' + o.ref, titre: o.titre.replace(/\s*[!?]{2,}\s*/g, ' ').trim(), date: o.date, heure: o.debut || '', limite: /!!/.test(o.titre),
          domaine: '', responsable_regle: adultes.length === 1 ? adultes[0] : '', personnes: o.personnes.filter(function (id) { return adultes.indexOf(id) < 0; }),
          source: 'tac', regle: '', ev: o.ref, ev_date: o.date, rappel_tac: false, conducteur: '' });
      } else if (o.consignes && o.type !== 'trajet') {
        // Une règle prépare déjà la même chose pour cet événement (carnet de santé…) : pas de doublon
        var mc = motsUtiles(o.consignes);
        var doublon = (deja || []).find(function (t) {
          if (t.ev !== o.ref) return false;
          var mt = motsUtiles(t.titre);
          return mc.filter(function (m) { return mt.indexOf(m) >= 0; }).length >= 2;
        });
        if (doublon) { doublon.notes = doublon.notes || o.consignes; return; }
        var enfants = o.personnes.filter(function (id) { return c.parId[id] && c.parId[id].role === 'enfant'; });
        res.push({ id: 'prep|' + o.ref, titre: 'Préparer pour ' + o.titre.split(/\s*->\s*/)[0].replace(/\s*[!?]{2,}\s*/g, ' ').trim() + ' : ' + o.consignes,
          date: o.journee ? ajouterJours(o.date, -1) : ajouterJours(o.date, -1), heure: '20:00', limite: false, domaine: '', responsable_regle: '',
          personnes: enfants, source: 'tac', regle: '', ev: o.ref, ev_date: o.date, rappel_tac: false, conducteur: '' });
      }
    });
    return res;
  }

  /** Étapes des événements à organiser (anniversaire, soirée…) : une tâche à J - « avant ». */
  function tachesProjets(c) {
    var parId = {};
    c.projets.forEach(function (x) { parId[x.id] = x; });
    return c.etapes.filter(function (e) { return parId[e.projet]; }).map(function (e) {
      var x = parId[e.projet], avant = +e.avant || 0;
      return {
        id: 'proj|' + e.id, titre: x.nom + ' : ' + e.titre, date: ajouterJours(x.date, -avant), heure: '', limite: avant > 0,
        domaine: 'fetes', responsable_regle: e.responsable || '', personnes: individus(x.personnes, c), source: 'projet', projet: x.id, etape: e.id,
        regle: '', ev: 'proj:' + x.id, ev_date: x.date, rappel_tac: false, conducteur: ''
      };
    });
  }

  function etatEcheances(c, auj) {
    return c.echeances.map(function (e) {
      var p = prochaineEcheance(e), avant = +e.reserver_avant || 30;
      var reserver = p ? ajouterJours(p, -avant) : '';
      var statut = !p ? 'a_completer' : estDate(e.rdv) ? (e.rdv < auj ? 'rdv_passe' : 'rdv_pris') : p < auj ? 'en_retard' : reserver <= auj ? 'a_reserver' : 'plus_tard';
      return { id: e.id, nom: e.nom, categorie: e.categorie, personnes: individus(e.personnes, c), prochaine: p, reserver: reserver, rdv: e.rdv || '', rdv_heure: e.rdv_heure || '', statut: statut, source: e };
    }).sort(function (a, b) { return (a.rdv || a.prochaine || '9999') < (b.rdv || b.prochaine || '9999') ? -1 : 1; });
  }

  function tachesEcheances(etats, c) {
    return etats.filter(function (x) { return x.prochaine && !x.rdv; }).map(function (x) {
      var e = x.source;
      return {
        id: 'ech|' + e.id + '|' + x.prochaine, titre: (oui(e.sans_rdv) ? '' : 'Prendre rendez-vous : ') + e.nom + (x.personnes.length ? ' (' + nomsDe(x.personnes, c) + ')' : ''),
        rappel_avant: +e.reserver_avant || 30, rappel_tous: +e.rappel_tous || 7, notes_ech: e.notes || '', contact: e.contact || '',
        date: x.prochaine, heure: '', limite: true, domaine: e.domaine || '', responsable_regle: e.responsable || '', personnes: x.personnes,
        source: 'echeance', regle: '', echeance: e.id, ev: '', ev_date: x.prochaine, rappel_tac: true, conducteur: ''
      };
    });
  }


  /** Un proche (ami, famille) fait un trajet d'école ou de crèche : il faut prévenir l'établissement la veille. */
  function tachesPrevenir(occs, c) {
    var res = [];
    trajets(occs.filter(function (o) { return !o.annule; }), c).forEach(function (x) {
      if (!x.occ || (x.occ.type !== 'ecole' && x.occ.type !== 'creche') || x.occ.source !== 'activite') return;
      var proches = individus(x.qui, c).filter(function (id) { return c.parId[id] && c.parId[id].role === 'proche'; });
      if (!proches.length) return;
      var lieu = x.occ.type === 'creche' ? 'la crèche' : 'l\'école';
      res.push({
        id: 'prev|' + x.cle + '|' + proches.join('+'),
        titre: 'Prévenir ' + lieu + ' : ' + nomsDe(proches, c) + (x.sens === 'aller' ? ' emmène ' : ' récupère ') + nomsDe(x.personnes, c),
        date: ajouterJours(x.date, -1), heure: '', limite: true, domaine: x.occ.type === 'creche' ? 'creche' : 'ecole',
        responsable_regle: '', personnes: x.personnes, source: 'trajet', regle: '', ev: x.ref, ev_date: x.date, conducteur: '', genre: 'appel'
      });
    });
    return res;
  }

  /**
   * Garde des enfants : quand l'école ou la crèche ferme un jour de semaine (vacances, pont, journée pédagogique),
   * une tâche demande à l'avance qui garde les enfants concernés. Trois semaines avant pour des vacances, une semaine pour un jour isolé.
   */
  function tachesGarde(c, occs) {
    var res = [];
    c.periodes.forEach(function (p) {
      if (!estDate(p.du)) return;
      var fin = estDate(p.au) ? p.au : p.du, ouvrables = 0;
      for (var d = p.du; d <= fin && ouvrables < 6; d = ajouterJours(d, 1)) if (jourSemaine(d) <= 5 && !ferie(d)) ouvrables++;
      if (!ouvrables) return;
      var quoi = p.concerne === 'creche' ? ['creche'] : p.concerne === 'ecole' ? ['ecole'] : ['ecole', 'creche'];
      var enfants = [];
      c.activites.forEach(function (a) {
        if (quoi.indexOf(a.type) < 0 || a.actif === 'non') return;
        if ((estDate(a.du) && a.du > fin) || (estDate(a.au) && a.au < p.du)) return;
        individus(a.personnes, c).forEach(function (id) { if (c.parId[id] && c.parId[id].role === 'enfant' && enfants.indexOf(id) < 0) enfants.push(id); });
      });
      if (!enfants.length) return;
      // toute la fratrie concernée est en voyage à ce moment-là : rien à organiser
      if ((occs || []).some(function (o) { return loin(o) && o.date <= p.du && o.date_fin >= p.du && enfants.every(function (e) { return o.personnes.indexOf(e) >= 0; }); })) return;
      var long = ouvrables > 3;
      var quand = p.du === fin ? jourCourt(p.du) : 'du ' + jourCourt(p.du) + ' au ' + jourCourt(fin);
      res.push({
        id: 'garde|' + p.id,
        titre: long ? 'Organiser la garde des enfants : ' + (p.nom || 'fermeture') + ' (' + quand + ')'
                    : 'Qui garde ' + nomsDe(enfants, c) + ' ? ' + (p.nom || 'Fermeture') + ' ' + quand,
        date: ajouterJours(p.du, long ? -21 : -7), heure: '', limite: true, domaine: quoi[0] === 'creche' ? 'creche' : 'ecole',
        responsable_regle: '', personnes: enfants, source: 'garde', regle: '', ev: '', ev_date: p.du, conducteur: ''
      });
    });
    return res;
  }

  /** Idées de sortie, de visite ou de voyage avec une période : un rappel deux semaines avant pour s'organiser (réserver, prévoir). */
  function tachesIdees(c) {
    return c.idees.map(function (x) {
      var fin = estDate(x.periode_au) ? x.periode_au : x.periode_du;
      return {
        id: 'idee|' + x.id, titre: 'Idée : ' + x.titre + (fin > x.periode_du ? ' (entre le ' + jourCourt(x.periode_du) + ' et le ' + jourCourt(fin) + ')' : ' (' + jourCourt(x.periode_du) + ')'),
        date: ajouterJours(x.periode_du, -14), heure: '', limite: false, domaine: '', responsable_regle: x.ajoute_par || '',
        personnes: [], source: 'idee', regle: '', ev: '', ev_date: x.periode_du, conducteur: '', privee: ''
      };
    });
  }

  /** Applique l'état enregistré (fait, responsable, report…) et résout le responsable. */
  function appliquerEtat(t, c) {
    var e = c.etatParId[t.id];
    if (e) {
      ['fait_par', 'fait_le', 'notes', 'photos'].forEach(function (k) { if (e[k]) t[k] = e[k]; });
      t.fait = oui(e.fait);
      t.ignoree = oui(e.ignoree);
      if (e.responsable) { t.responsable = e.responsable; t.resp_choisi = true; }
      if (estDate(e.rappel_le)) t.rappel_le = e.rappel_le;
      if (estDate(e.date) && t.source !== 'manuel' && t.source !== 'echeance' && e.date !== t.date) { t.date_prevue = t.date; t.date = e.date; }
      if (e.heure) t.heure = e.heure;
    }
    t.fait = !!t.fait;
    t.ignoree = !!t.ignoree;
    if (!t.responsable) {
      var r = t.responsable_regle;
      if (r === 'conducteur') r = t.conducteur && t.conducteur !== '-' ? t.conducteur : '';
      if (!r && t.domaine && c.domaineParId[t.domaine]) r = c.domaineParId[t.domaine].responsable || '';
      t.responsable = r || '';
    }
    t.responsable_auto = !(e && e.responsable);
    return t;
  }

  function tachesManuelles(c) {
    return c.taches.filter(function (t) { return t.source === 'manuel'; }).map(function (e) {
      return {
        id: e.id, titre: e.titre, date: e.date || '', heure: e.heure || '', limite: oui(e.limite),
        domaine: e.domaine || '', responsable: e.responsable || '', personnes: liste(e.personnes),
        fait: oui(e.fait), fait_par: e.fait_par || '', fait_le: e.fait_le || '', ignoree: oui(e.ignoree),
        notes: e.notes || '', source: 'manuel', ev: e.ev || '', responsable_auto: false,
        genre: e.genre || '', contact: e.contact || '', rappel_tac: oui(e.rappel_tac), privee: e.privee || '', semaine: e.date ? '' : (e.semaine || ''),
        important: oui(e.important), peutetre: oui(e.peutetre), moment: e.moment || '', periode: e.date ? '' : (e.periode || ''), pas_presse: e.periode === 'plustard', rappel_avant: +e.rappel_avant || 14, rappel_tous: +e.rappel_tous || 7, rappel_le: e.rappel_le || '',
        photos: e.photos || '', chantier: e.chantier || '', chantier_etape: e.chantier_etape || ''
      };
    });
  }

  /* ---------- À faire avant le… ---------- */

  /** Les jours où l'on en reparle : dès « rappel_avant » jours avant, puis tous les « rappel_tous » jours, et toujours à J-3, la veille et le jour même. */
  function prochainRappel(t, apres) {
    if (!estDate(t.date)) return '';
    var premier = ajouterJours(t.date, -(+t.rappel_avant || 14)), pas = Math.max(1, +t.rappel_tous || 7);
    for (var j = premier > apres ? premier : ajouterJours(apres, 1); j < t.date; j = ajouterJours(j, 1)) {
      var k = ecart(j, t.date);
      if (k === 1 || k === 3 || (k > 3 && ecart(premier, j) % pas === 0)) return j;
    }
    return t.date;
  }
  /** Un rappel reste affiché jusqu'à ce qu'on réponde (fait, ou plus tard) : on ne le rate pas, et il ne harcèle pas. */
  function aFaireAvant(toutes, auj) {
    return toutes.filter(function (t) { return !t.fait && !t.ignoree && t.limite && t.date > auj && (t.source === 'manuel' || t.source === 'echeance'); }).map(function (t) {
      var premier = ajouterJours(t.date, -t.rappel_avant), le = estDate(t.rappel_le) ? (t.rappel_le > t.date ? t.date : t.rappel_le) : '';
      t.rappel = { premier: premier, prochain: le || premier, reste: ecart(auj, t.date) };
      t.rappel.actif = t.rappel.prochain <= auj;
      return t;
    }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  function avanceMax(c) {
    var m = 2;
    c.regles.forEach(function (r) { if (r.declencheur !== 'recurrente') m = Math.max(m, -(+r.decalage || 0) + 1); });
    return m;
  }

  /**
   * Calcule événements, tâches et alertes de la période [du, au].
   * d : tables (PERSONNES, TYPES, DOMAINES, ACTIVITES, EVENEMENTS, OCCURRENCES, PERIODES, REGLES, TACHES, TAC).
   * options.aujourdhui : date de référence (par défaut la date du jour).
   */
  function calculer(d, du, au, options) {
    options = options || {};
    var c = contexte(d), auj = options.aujourdhui || aujourdhui();
    // Fenêtre élargie : en arrière pour les retards, en avant pour les règles qui anticipent (crèche : 8 jours)
    var fDu = ajouterJours(du < auj ? du : auj, -14), fAu = ajouterJours(au, avanceMax(c));
    var occs = occurrencesActivites(fDu, fAu, c).concat(occurrencesEvenements(fDu, fAu, c)).sort(trierOcc);

    var generees = [];
    c.regles.forEach(function (r) {
      if (r.declencheur === 'recurrente') appliquerRegleRecurrente(r, du, au, c, generees);
      else appliquerRegleEvenement(r, occs, c, generees);
    });
    var retires = retirerMalades(occs, c);
    retirerAbsents(occs, c, retires);
    generees = generees.filter(function (t) {   // pas de tâche pour une activité que l'enfant malade ne fait pas
      if (!t.ev || /^r-malade/.test(t.regle) || !(t.personnes || []).length) return true;
      return !t.personnes.every(function (p) { return retires[t.ev + '|' + p]; });
    });
    var regleParId = {};
    c.regles.forEach(function (r) { regleParId[r.id] = r; });
    var echeances = etatEcheances(c, auj);
    var vues = {};
    var toutes = generees.filter(function (t) {
      var k = t.regle + '|' + t.date + '|' + t.titre;   // SMAD dans TAC et dans les activités : une seule tâche
      if (vues[t.id] || (t.ev && vues[k])) return false; vues[t.id] = vues[k] = true;
      return !regleParId[t.regle] || dansPlage(regleParId[t.regle], t.date);
    }).concat(tachesEcheances(echeances, c)).concat(tachesProjets(c)).concat(tachesPrevenir(occs, c)).concat(tachesGarde(c, occs)).concat(tachesIdees(c)).concat(tachesDepuisTac(occs, c, generees)).concat(tachesManuelles(c)).map(function (t) { return appliquerEtat(t, c); });
    toutes = adapterAuxAbsences(toutes, occs, c);

    var limiteRetard = ajouterJours(auj, -21);
    var taches = toutes.filter(function (t) {
      if (t.ignoree) return false;
      if (!t.date) return !t.fait && !t.pas_presse;   // tâche manuelle sans date : à faire dès que possible ; « pas pressé » attend dans sa liste
      if (t.date >= du && t.date <= au) return true;
      // en retard : non faite, échéance passée, et (pour une règle) l'événement n'est pas encore passé
      return !t.fait && (t.limite || t.source === 'manuel') && t.date < du && t.date <= auj && (t.date >= limiteRetard || t.source === 'manuel') &&
        (!t.ev_date || t.ev_date >= auj);
    }).filter(function (t) {
      // Tâche notée à la main, sans date limite, pas faite : elle glisse au jour même au lieu d'être « en retard »
      // (un appel pas passé hier revient aujourd'hui, sans culpabiliser)
      if (t.source === 'manuel' && !t.limite && !t.fait && t.date && t.date < auj) {
        t.date_origine = t.date; t.date = auj; t.glisse = true;
        return auj >= du && auj <= au;
      }
      return true;
    }).sort(function (a, b) {
      var da = a.date || '0000', db = b.date || '0000';
      if (da !== db) return da < db ? -1 : 1;
      return (a.heure || '99') < (b.heure || '99') ? -1 : 1;
    });
    taches.forEach(function (t) { t.en_retard = !t.fait && !!t.date && t.date < auj && (t.limite || t.source === 'manuel'); t.aujourdhui = t.date === auj; });

    var avant = aFaireAvant(toutes, auj);
    // « Pas pressé » : les choses rangées là, et celles notées avec une date limite encore à venir
    var pasPresse = toutes.filter(function (t) { return t.source === 'manuel' && !t.fait && !t.ignoree && (t.date ? t.date > auj && (t.limite || t.pas_presse) : t.pas_presse); })
      .sort(function (a, b) { return (b.important ? 1 : 0) - (a.important ? 1 : 0) || ((a.date || '9999') < (b.date || '9999') ? -1 : (a.date || '9999') > (b.date || '9999') ? 1 : 0); });
    var visibles = occs.filter(function (o) { return o.date_fin >= du && o.date <= au && o.type !== 'a_faire'; });
    var traj = trajets(visibles, c);
    return { du: du, au: au, aujourdhui: auj, occurrences: visibles, taches: taches, avant: avant, pasPresse: pasPresse, trajets: traj, echeances: echeances,
             ouverts: etatOuverts(c, auj), alertes: alertes(taches, visibles, traj, echeances, auj, c) };
  }

  /* ---------- Produits ouverts (lait infantile, sérum…) ---------- */

  function etatOuverts(c, auj) {
    return c.ouverts.map(function (o) {
      var ouvert = String(o.ouvert_le).slice(0, 10), duree = +o.duree || 0;
      var jeter = duree ? ajouterJours(ouvert, duree) : '';
      return { id: o.id, nom: o.nom, ouvert_le: ouvert, jeter: jeter, reste: jeter ? ecart(auj, jeter) : null, source: o };
    }).sort(function (a, b) { return (a.jeter || '9999') < (b.jeter || '9999') ? -1 : 1; });
  }

  /* ---------- Trajets ---------- */

  function enfantsDe(o, c) { return o.personnes.filter(function (id) { return c.parId[id] && c.parId[id].role === 'enfant'; }); }

  /** Allers et retours des enfants : heure, conducteur, destination. */
  /** Un enfant malade n'est plus de l'école, de la crèche ni du sport ces jours-là : il sort aussi des trajets. */
  function retirerMalades(occs, c) {
    var retires = {};
    occs.filter(function (o) { return o.type === 'malade' && !o.annule; }).forEach(function (m) {
      var malades = enfantsDe(m, c);
      occs.forEach(function (x) {
        if (x === m || x.type === 'malade' || x.annule || x.date !== x.date_fin || x.date < m.date || x.date > m.date_fin) return;
        if (x.type === 'voyage' || x.type === 'longtrajet' || x.type === 'conges' || x.type === 'repere' || x.scolaire) return;
        var touches = x.personnes.filter(function (p) { return malades.indexOf(p) >= 0; });
        if (!touches.length) return;
        touches.forEach(function (p) { retires[x.ref + '|' + p] = true; });
        x.personnes = x.personnes.filter(function (p) { return touches.indexOf(p) < 0; });
        x.malades = (x.malades || []).concat(touches);
        if (!x.personnes.length) x.annule = true;
      });
    });
    return retires;
  }


  /** Types d'événements qui éloignent quelqu'un de la maison pour la journée. */
  var TYPES_LOIN = ['voyage', 'longtrajet', 'deplacement'];
  function loin(o) { return !o.annule && TYPES_LOIN.indexOf(o.type) >= 0 && (o.journee || o.date !== o.date_fin); }

  /**
   * Quelqu'un en voyage ou en déplacement ne va ni à l'école, ni à la crèche, ni au sport ces jours-là,
   * et ne peut pas conduire : il sort des activités régulières, et ses trajets redeviennent « à attribuer ».
   */
  function retirerAbsents(occs, c, retires) {
    occs.filter(loin).forEach(function (m) {
      occs.forEach(function (x) {
        if (x === m || x.annule || x.source !== 'activite' || x.date < m.date || x.date > m.date_fin) return;
        if (!chevauche(m, x, x.date)) return;
        ['conducteur', 'conducteur_retour'].forEach(function (k) {
          if (x[k] && x[k] !== '-' && m.personnes.indexOf(x[k]) >= 0) { x.conducteur_absent = x[k]; x[k] = ''; }
        });
        var touches = x.personnes.filter(function (p) { return m.personnes.indexOf(p) >= 0; });
        if (!touches.length) return;
        touches.forEach(function (p) { retires[x.ref + '|' + p] = true; });
        x.personnes = x.personnes.filter(function (p) { return touches.indexOf(p) < 0; });
        x.absents = (x.absents || []).concat(touches);
        if (!x.personnes.length) x.annule = true;
      });
    });
  }

  /** Parents loin de la maison ce jour-là (voyage, déplacement), avec la raison. */
  function parentsLoin(date, occs, c) {
    var res = {};
    occs.filter(loin).forEach(function (m) {
      if (date < m.date || date > m.date_fin) return;
      m.personnes.forEach(function (p) { if (c.parId[p] && c.parId[p].role === 'parent') res[p] = m; });
    });
    return res;
  }

  /**
   * Maison vide (tous les parents partis) : les routines de la maison sautent.
   * Un seul parent parti : ses tâches passent à l'autre, avec la raison, sauf choix fait à la main.
   */
  function adapterAuxAbsences(taches, occs, c) {
    var parents = c.personnes.filter(function (p) { return p.role === 'parent'; }).map(function (p) { return p.id; });
    if (!parents.length) return taches;
    var cache = {};
    return taches.filter(function (t) {
      if (!t.date || t.fait) return true;
      var abs = cache[t.date] || (cache[t.date] = parentsLoin(t.date, occs, c));
      var partis = parents.filter(function (p) { return abs[p]; });
      if (!partis.length) return true;
      if (partis.length === parents.length) {
        // routine de la maison un jour où personne n'y est (sauf le jour du retour)
        var m = abs[partis[0]];
        return !(t.source === 'regle' && (!t.ev || /^act:/.test(t.ev)) && t.date < m.date_fin);
      }
      if (t.resp_choisi || !t.responsable || partis.indexOf(t.responsable) < 0) return true;
      if (t.ev && abs[t.responsable] && t.ev === abs[t.responsable].ref) return true;   // les préparatifs de son propre départ restent à lui
      var autre = parents.filter(function (p) { return !abs[p]; })[0];
      t.remplace = t.responsable; t.raison_resp = c.parId[t.responsable].nom + ' absent';
      t.responsable = autre;
      return true;
    });
  }

  function trajets(occs, c) {
    var res = [], notes = [];
    occs.forEach(function (o) {
      if (o.annule || o.journee || !o.debut) return;
      if (o.type === 'trajet') {
        var retour = /(r[eé]cup|chercher|retour)/i.test(o.titre);
        notes.push({ ref: o.ref, cle: o.ref + ':' + (retour ? 'retour' : 'aller'), date: o.date, sens: retour ? 'retour' : 'aller', heure: o.debut, qui: o.conducteur,
          personnes: enfantsDe(o, c), titre: o.titre, lieu: o.lieu, source: o.source, occ: o });
        return;
      }
      if (o.type === 'repere' || (o.scolaire && (!o.conducteur || o.conducteur === '-'))) return;   // repère, ou activité pendant l'école : pas de trajet
      var enfants = enfantsDe(o, c);
      if (!enfants.length) return;
      // Les activités régulières (école, crèche…) ont toujours leurs trajets, pour la grille de la semaine ;
      // l'alerte « qui fait le trajet ? » ne concerne que les types où un enfant doit être accompagné.
      if (!o.besoin_conduite && !o.conducteur && !o.depart && o.source !== 'activite') return;
      // Sport ou sortie pendant le temps scolaire (« Rugby D » à 9 h) : pas de trajet à faire
      if (o.source !== 'activite' && TYPES_ECOLE.concat(['ecole', 'gouter']).indexOf(o.type) >= 0 && c.titres[cleTitre(o.titre)] !== 'pas_ecole' && enfants.every(function (id) {
        return occs.some(function (a) { return a.source === 'activite' && (a.type === 'ecole' || a.type === 'creche') && !a.annule && a.date === o.date &&
          a.personnes.indexOf(id) >= 0 && couvre(a, [o.debut, o.fin || o.debut]); });
      })) return;
      if (o.conducteur !== '-') res.push({ ref: o.ref, cle: o.ref + ':aller', date: o.date, sens: 'aller', heure: o.depart || o.debut, qui: o.conducteur || '', personnes: enfants, titre: o.titre, lieu: o.lieu, source: o.source, occ: o });
      if ((o.fin || o.retour) && o.conducteur_retour !== '-') res.push({ ref: o.ref, cle: o.ref + ':retour', date: o.date, sens: 'retour', heure: o.retour || o.fin, qui: o.conducteur_retour || '', personnes: enfants, titre: o.titre, lieu: o.lieu, source: o.source, occ: o });
    });
    // Un trajet noté dans TAC (« T recup piscine PD ») attribue le trajet correspondant (même jour, à 45 minutes près)
    notes.forEach(function (n) {
      var lie = res.find(function (x) {
        return x.date === n.date && !x.qui && x.sens === n.sens && Math.abs(minutes(x.heure) - minutes(n.heure)) <= 45 &&
          (!n.personnes.length || x.personnes.some(function (p) { return n.personnes.indexOf(p) >= 0; }));
      });
      if (lie) { lie.qui = n.qui; lie.depuis_tac = n.titre; }
      else if (n.qui) res.push(n);
    });
    return res.sort(function (a, b) { return a.date !== b.date ? (a.date < b.date ? -1 : 1) : (a.heure < b.heure ? -1 : 1); });
  }

  /* ---------- Alertes et incohérences ---------- */

  function alertes(taches, occs, traj, echeances, auj, c) {
    var res = [], dans4 = ajouterJours(auj, 4), dans14 = ajouterJours(auj, 14);
    function ajouter(a) {
      a.cle = a.cle || (a.genre + ':' + (a.tache || a.ref || a.texte));
      var ignoree = c.occParRef['alerte:' + a.cle];
      if (ignoree && oui(ignoree.annule)) return;
      res.push(a);
    }
    function nom(id) { return (c.parId[id] || {}).nom || id; }
    taches.forEach(function (t) {
      if (t.fait) return;
      if (t.en_retard && (t.limite || t.source === 'manuel')) {
        ajouter({ niveau: 'rouge', genre: 'retard', tache: t.id, texte: t.titre, detail: (t.limite ? 'Délai dépassé depuis ' : 'Prévu ') + jourCourt(t.date) });
      } else if (t.limite && t.date >= auj && t.date <= dans4) {
        ajouter({ niveau: 'orange', genre: 'delai', tache: t.id, texte: t.titre, detail: t.date === auj ? 'Dernier jour aujourd\'hui' : 'Avant le ' + jourCourt(t.date) });
      }
    });
    var avenir = occs.filter(function (o) { return !o.annule && o.date_fin >= auj && o.date <= dans14; });

    // Qui conduit ?
    var sansConducteur = {};
    traj.filter(function (x) { return x.date >= auj && x.date <= dans14 && !x.qui && x.occ.besoin_conduite; }).forEach(function (x) {
      (sansConducteur[x.ref] = sansConducteur[x.ref] || []).push(x);
    });
    Object.keys(sansConducteur).forEach(function (ref) {
      var l = sansConducteur[ref], x = l[0];
      var debut = l.length > 1 ? 'Qui fait le trajet avec ' : x.sens === 'aller' ? 'Qui emmène ' : 'Qui récupère ';
      ajouter({ niveau: 'bleu', genre: 'conduite', cle: 'conduite:' + ref + (l.length > 1 ? '' : ':' + x.sens), ref: ref,
        texte: debut + nomsDe(x.personnes, c) + ' ?', detail: x.titre + ', ' + jourCourt(x.date) + ' à ' + heureLisible(x.heure) });
    });

    // Le conducteur habituel est en déplacement : à réattribuer
    traj.filter(function (x) { return x.date >= auj && x.date <= dans14 && !x.qui && x.occ.conducteur_absent && !x.occ.besoin_conduite; }).forEach(function (x) {
      ajouter({ niveau: 'orange', genre: 'conduite', cle: 'cabsent:' + x.cle, ref: x.ref,
        texte: nom(x.occ.conducteur_absent) + ' absent : qui ' + (x.sens === 'aller' ? 'emmène ' : 'récupère ') + nomsDe(x.personnes, c) + ' ?', detail: x.titre + ', ' + jourCourt(x.date) + ' à ' + heureLisible(x.heure) });
    });

    // Un conducteur à deux endroits, ou pris par un autre rendez-vous
    var proches = traj.filter(function (x) { return x.qui && x.date >= auj && x.date <= dans14; });
    for (var i = 0; i < proches.length; i++) {
      var a = proches[i];
      var conducteurs = individus(a.qui, c);
      for (var j = i + 1; j < proches.length; j++) {
        var b = proches[j];
        if (b.date !== a.date || b.ref === a.ref || norm(b.lieu || b.titre) === norm(a.lieu || a.titre)) continue;
        var commun = individus(b.qui, c).filter(function (q) { return conducteurs.indexOf(q) >= 0; });
        if (commun.length && Math.abs(minutes(a.heure) - minutes(b.heure)) < 30) {
          ajouter({ niveau: 'rouge', genre: 'conflit', cle: 'conflit:' + a.cle + ':' + b.cle, ref: b.ref, texte: nom(commun[0]) + ' doit être à deux endroits',
            detail: jourCourt(a.date) + ' : ' + a.titre + ' à ' + heureLisible(a.heure) + ' et ' + b.titre + ' à ' + heureLisible(b.heure) });
        }
      }
      conducteurs.forEach(function (q) {
        var pris = occs.find(function (o) {
          return !o.annule && o.ref !== a.ref && o.date === a.date && !o.journee && o.debut && o.personnes.indexOf(q) >= 0 &&
            minutes(o.debut) < minutes(a.heure) + 15 && (minutes(o.fin) || minutes(o.debut) + 60) > minutes(a.heure) - 15;
        });
        if (pris) ajouter({ niveau: 'rouge', genre: 'conflit', cle: 'pris:' + a.cle + ':' + q, ref: a.ref, texte: nom(q) + ' est pris pendant un trajet',
          detail: jourCourt(a.date) + ' : « ' + pris.titre + ' » et ' + (a.sens === 'aller' ? 'emmener ' : 'récupérer ') + nomsDe(a.personnes, c) + ' (' + a.titre + ') à ' + heureLisible(a.heure) });
      });
    }

    // Une personne à deux rendez-vous en même temps
    var ignorer = ['ecole', 'creche', 'menage', 'cantine', 'conge'];
    for (var k = 0; k < avenir.length; k++) {
      for (var l = k + 1; l < avenir.length; l++) {
        var x = avenir[k], y = avenir[l];
        if (x.date !== y.date || x.journee || y.journee || !x.debut || !y.debut) continue;
        if (ignorer.indexOf(x.type) >= 0 || ignorer.indexOf(y.type) >= 0) continue;
        var qui = x.personnes.filter(function (p) { return y.personnes.indexOf(p) >= 0; });
        if (qui.length && chevauche(x, y, x.date)) {
          ajouter({ niveau: 'orange', genre: 'chevauchement', cle: 'chev:' + x.ref + ':' + y.ref, ref: y.ref, texte: nomsDe(qui, c) + ' : deux rendez-vous en même temps',
            detail: jourCourt(x.date) + ' : ' + x.titre + ' (' + heureLisible(x.debut) + ') et ' + y.titre + ' (' + heureLisible(y.debut) + ')' });
        }
      }
    }

    // Une tâche confiée à quelqu'un qui est absent ce jour-là
    taches.forEach(function (t) {
      if (t.fait || !t.responsable || !t.date || t.date < auj || t.date > dans14) return;
      individus(t.responsable, c).forEach(function (q) {
        var absent = occs.find(function (o) { return loin(o) && o.personnes.indexOf(q) >= 0 && o.date <= t.date && o.date_fin >= t.date && t.ev !== o.ref; });
        if (absent) ajouter({ niveau: 'orange', genre: 'absent', cle: 'absent:' + t.id + ':' + q, tache: t.id, texte: nom(q) + ' est absent : ' + t.titre, detail: jourCourt(t.date) + ' (' + absent.titre + '). La confier à l\'autre ?' });
      });
    });

    // Échéances
    echeances.forEach(function (e) {
      if (e.statut === 'en_retard') ajouter({ niveau: 'rouge', genre: 'echeance', cle: 'ech:' + e.id + ':' + e.prochaine, echeance: e.id, texte: e.nom + ' : date dépassée', detail: 'Prévu le ' + jourCourt(e.prochaine) + ', pas de rendez-vous noté' });
      if (e.statut === 'rdv_passe') ajouter({ niveau: 'bleu', genre: 'echeance', cle: 'echfait:' + e.id + ':' + e.rdv, echeance: e.id, texte: e.nom + ' : rendez-vous passé', detail: 'Le marquer fait pour programmer le suivant' });
    });

    // Produits ouverts bientôt à jeter
    etatOuverts(c, auj).forEach(function (o) {
      if (o.reste === null || o.reste > 2 || o.reste < -14) return;   // oublié depuis longtemps : on n'insiste plus
      ajouter({ niveau: o.reste < 0 ? 'rouge' : 'orange', genre: 'ouvert', cle: 'ouvert:' + o.id, ouvert: o.id,
        texte: o.nom + (o.reste < 0 ? ' : à jeter' : o.reste === 0 ? ' : à jeter aujourd\'hui' : ' : à jeter dans ' + o.reste + ' jour' + (o.reste > 1 ? 's' : '')),
        detail: 'Ouvert le ' + jourCourt(o.ouvert_le) + ', limite le ' + jourCourt(o.jeter) });
    });

    var ordre = { rouge: 0, orange: 1, bleu: 2 };
    return res.sort(function (x, y) { return ordre[x.niveau] - ordre[y.niveau]; });
  }

  /**
   * Aperçu « intelligent » : tâches que créerait un événement en cours de saisie.
   * ev : { titre, type, date, date_fin, debut, fin, journee, personnes }
   */
  function apercu(d, ev, options) {
    if (!estDate(ev.date)) return [];
    var copie = {};
    Object.keys(d).forEach(function (k) { copie[k] = d[k]; });
    var tmp = {}; Object.keys(ev).forEach(function (k) { tmp[k] = ev[k]; });
    tmp.id = '__apercu__';
    copie.EVENEMENTS = (d.EVENEMENTS || []).concat([tmp]);
    var fin = estDate(ev.date_fin) ? ev.date_fin : ev.date;
    var r = calculer(copie, ajouterJours(ev.date, -60), fin, options);
    return r.taches.filter(function (t) { return t.ev === 'ev:__apercu__'; });
  }

  /** Phrase lisible qui décrit une règle. */
  function decrire(r, d) {
    var c = contexte(d);
    var nomType = function (id) { return c.typeParId[id] ? c.typeParId[id].nom.toLowerCase() : id; };
    var quand;
    var decal = +r.decalage || 0;
    if (r.declencheur === 'recurrente') {
      var j = liste(r.jours).map(function (x) { return JOURS[+x]; }), n = +r.toutes_les || 1, fq = r.frequence || 'semaine';
      var rangs = { '1': '1er', '2': '2e', '3': '3e', '4': '4e', '-1': 'dernier' };
      if (fq === 'jours') quand = n === 1 ? 'Tous les jours' : 'Tous les ' + n + ' jours';
      else if (fq === 'mois') quand = (r.rang ? 'Le ' + rangs[String(r.rang)] + ' ' + (j[0] || '') : 'Le ' + (+r.jour_mois || (estDate(r.depuis) ? +r.depuis.slice(8) : 1))) + (n === 1 ? ' de chaque mois' : ' du mois, tous les ' + n + ' mois');
      else if (fq === 'annee') quand = 'Chaque année le ' + String(r.jour_mois || '').split('-').reverse().join('/');
      else quand = (j.length === 7 ? 'Tous les jours' : 'Chaque ' + enumerer(j)) + (n > 1 ? ', une semaine sur ' + n : '');
      quand = quand +
        (r.ferme_pendant ? ', sauf vacances ' + (r.ferme_pendant === 'creche' ? 'de la crèche' : r.ferme_pendant === 'ecole' ? 'scolaires' : '') : '');
    } else {
      var cible = liste(r.types).length ? enumerer(liste(r.types).map(nomType)) : 'n\'importe quel événement';
      var qui = r.qui === 'enfants' ? ' d\'un enfant' : r.qui === 'parents' ? ' des parents' : r.qui ? ' de ' + nomsDe(r.qui, c) : '';
      quand = 'Quand il y a ' + (liste(r.types).length ? 'un événement « ' + cible + ' »' : cible) + qui +
        (r.pendant ? ' pendant un créneau « ' + nomType(r.pendant) + ' »' : '') +
        (liste(r.mots).length ? ' dont le titre contient ' + enumerer(liste(r.mots).map(function (m) { return '« ' + m + ' »'; })) : '');
    }
    if (estDate(r.du) || estDate(r.au)) quand += (estDate(r.du) ? ', du ' + jourCourt(r.du) : '') + (estDate(r.au) ? ' jusqu\'au ' + jourCourt(r.au) : '');
    if (liste(r.sauf).length) quand += ' (sauf ' + liste(r.sauf).length + ' date' + (liste(r.sauf).length > 1 ? 's' : '') + ')';
    var moment = r.declencheur === 'recurrente' ? '' :
      decal === 0 ? 'le jour même' : decal === -1 ? 'la veille' : decal < 0 ? (r.limite && oui(r.limite) ? 'au plus tard ' : '') + (-decal) + ' jours avant' : decal + ' jours après';
    return { quand: quand, moment: moment + (r.heure ? (moment ? ' à ' : 'à ') + heureLisible(r.heure) : '') };
  }


  /* ---------- Repas : qui mange où ---------- */

  var LIEUX = {
    maison: { nom: 'à la maison', icone: '🏠' }, cantine: { nom: 'à la cantine', icone: '🏫' }, creche: { nom: 'à la crèche', icone: '🧸' },
    piquenique: { nom: 'pique-nique', icone: '🧺' }, dehors: { nom: 'dehors', icone: '🚶' }, absent: { nom: 'absent', icone: '🧳' }
  };
  var CRENEAUX = { midi: ['12:00', '13:00'], soir: ['19:00', '20:30'] };

  function groupeRepas(p) {
    if (p.repas === 'nourrisson') return 'bebe';
    if (p.repas === 'enfant' || (!p.repas && p.role === 'enfant')) return 'enfants';
    return 'parents';
  }

  function couvre(o, creneau) {
    if (o.journee || !o.debut) return false;
    var d = minutes(o.debut), f = minutes(o.fin) || d + 60;
    return d <= minutes(creneau[0]) && f >= minutes(creneau[1]);
  }
  function recoupe(o, creneau) {
    if (o.journee || !o.debut) return false;
    var d = minutes(o.debut), f = minutes(o.fin) || d + 60;
    return d < minutes(creneau[1]) && f > minutes(creneau[0]);
  }

  /** Lieu d'une personne pour un repas, déduit de l'agenda et des activités (sauf choix fait à la main). */
  function lieuRepas(p, date, repas, occs) {
    var siennes = occs.filter(function (o) { return !o.annule && o.personnes.indexOf(p.id) >= 0 && o.date <= date && o.date_fin >= date; });
    var cr = CRENEAUX[repas];
    var voyage = siennes.find(function (o) { return (o.type === 'voyage' || o.type === 'longtrajet') && (o.journee || o.date !== o.date_fin); });
    if (voyage) return { lieu: 'absent', raison: voyage.titre };
    if (repas === 'midi') {
      var sortie = siennes.find(function (o) { return o.type === 'sortie' || contientMot(norm(o.titre), 'pique-nique'); });
      if (sortie) return { lieu: 'piquenique', raison: sortie.titre };
      var absent = siennes.find(function (o) { return o.type === 'absence' && (o.journee || recoupe(o, cr)); });
      if (absent) return { lieu: 'maison', raison: absent.titre };
      var ecole = siennes.find(function (o) { return o.type === 'ecole' && couvre(o, cr); });
      if (ecole) return { lieu: 'cantine', raison: o_titre(ecole) };
      var cant = siennes.find(function (o) { return o.type === 'cantine'; });
      if (cant) return { lieu: 'cantine', raison: cant.titre };
      var creche = siennes.find(function (o) { return o.type === 'creche' && couvre(o, cr); });
      if (creche) return { lieu: 'creche', raison: o_titre(creche) };
    }
    var ailleurs = siennes.find(function (o) { return o.type !== 'ecole' && o.type !== 'creche' && o.type !== 'menage' && o.type !== 'conge' && !o.scolaire && recoupe(o, cr); });
    if (ailleurs) return { lieu: 'dehors', raison: ailleurs.titre };
    if (repas === 'midi' && groupeRepas(p) === 'parents' && jourSemaine(date) <= 5 && p.midi_semaine === 'dehors' && !siennes.some(function (o) { return o.type === 'conge'; })) return { lieu: 'dehors', raison: 'en semaine' };
    return { lieu: 'maison', raison: '' };
  }
  function o_titre(o) { return o.titre + (o.debut ? ' ' + heureLisible(o.debut) + (o.fin ? ' à ' + heureLisible(o.fin) : '') : ''); }

  /**
   * Pour chaque jour et chaque repas : la liste des personnes avec leur lieu (maison, cantine, crèche,
   * pique-nique, dehors, absent) et leur groupe de menu (parents, enfants, bebe).
   * Les choix faits à la main (table PRESENCES) l'emportent.
   */
  function repasPeriode(d, du, au, options) {
    var c = contexte(d), r = calculer(d, du, au, options), res = {};
    var faits = {};
    (d.PRESENCES || []).forEach(function (x) { faits[x.id] = x.lieu; });
    var gens = c.personnes.filter(function (p) { return p.role !== 'groupe' && p.role !== 'aide' && p.role !== 'proche'; });
    for (var j = du; j <= au; j = ajouterJours(j, 1)) {
      res[j] = {};
      ['midi', 'soir'].forEach(function (repas) {
        res[j][repas] = gens.map(function (p) {
          var auto = lieuRepas(p, j, repas, r.occurrences);
          var choix = faits[j + '|' + repas + '|' + p.id];
          return { id: p.id, nom: p.nom, groupe: groupeRepas(p), lieu: choix || auto.lieu, auto: !choix, lieu_auto: auto.lieu, raison: auto.raison };
        });
      });
    }
    return res;
  }

  /* ---------- Notifications : quoi dire, à qui, quand (le serveur envoie, le téléphone affiche) ---------- */

  var NOTIF_DEFAUT = { trajets: 'oui', coup: 'oui', dates: 'oui', pensee: 'oui', soir: '', heure: '18' };

  /** Dates à deux : « 12/05 Anniversaire de mariage », une par ligne. */
  function lireDatesCouple(texte) {
    return String(texte || '').split('\n').map(function (l) {
      var m = l.trim().match(/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-]\d{2,4})?\s*:?\s*(.+)$/);
      return m && +m[1] <= 31 && +m[2] <= 12 && +m[1] && +m[2] ? { mmjj: ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2), titre: m[3].trim() } : null;
    }).filter(Boolean);
  }

  /**
   * Notifications à envoyer à une personne pour cette heure. Fonction pure, testée.
   * @param {Object} envoyees identifiants déjà envoyés : { id: date }
   */
  function notifications(d, personne, date, heure, prefs, envoyees) {
    prefs = Object.assign({}, NOTIF_DEFAUT, prefs || {}); envoyees = envoyees || {};
    var c = contexte(d), moi = c.parId[personne], res = [], hSoir = +prefs.heure || 18;
    if (!moi || moi.role !== 'parent') return [];
    var dem = ajouterJours(date, 1), r = calculer(d, date, dem, { aujourdhui: date });
    var jeSuisLoin = r.occurrences.filter(loin).some(function (o) { return o.personnes.indexOf(personne) >= 0 && o.date <= dem && o.date_fin >= dem; });
    var autres = c.personnes.filter(function (p) { return p.role === 'parent' && p.id !== personne; });
    function ajouter(n) { if (!envoyees[n.id]) res.push(n); }

    // 1. « Tu l'emmènes ? » : la veille au soir, les trajets de demain sans conducteur
    if (oui(prefs.trajets) && heure === hSoir && !jeSuisLoin) {
      var libres = r.trajets.filter(function (x) { return x.date === dem && !x.qui; });
      if (libres.length > 3) ajouter({ id: 'trajets|' + dem, genre: 'info', titre: libres.length + ' trajets de demain sans conducteur', texte: 'À répartir en deux minutes.', url: '#/trajets', actions: [] });
      else libres.forEach(function (x) {
        ajouter({ id: 'trajet|' + x.cle + '|' + x.date, genre: 'trajet', titre: x.titre + ', demain à ' + heureLisible(x.heure),
          texte: 'Tu ' + (x.sens === 'aller' ? 'emmènes ' : 'récupères ') + nomsDe(x.personnes, c) + ' ?', url: '#/trajets',
          ref: x.ref, champ: x.sens === 'aller' ? 'conducteur' : 'conducteur_retour', actions: [['oui', 'Je m\'en charge'], ['non', 'Je ne peux pas']] });
      });
    }

    // 2. Coup de main : la journée de l'autre est vraiment lourde, et nettement plus que la mienne (deux fois par semaine au plus)
    if (oui(prefs.coup) && heure === Math.max(8, hSoir - 1) && !jeSuisLoin) {
      var recents = Object.keys(envoyees).filter(function (k) { return k.indexOf('coup|') === 0 && envoyees[k] > ajouterJours(date, -7); }).length;
      autres.forEach(function (a) {
        if (recents >= 2) return;
        var reste = r.taches.filter(function (t) { return t.date === date && !t.fait && !t.privee && t.responsable === a.id; });
        var charge = function (p) {
          return r.taches.reduce(function (n, t) { return n + (t.date === date && t.responsable === p ? (t.routine ? 0.5 : 1) : 0); }, 0) +
            r.trajets.filter(function (x) { return x.date === date && x.qui === p; }).length +
            r.occurrences.filter(function (o) { return o.date === date && !o.annule && o.source !== 'activite' && !o.journee && o.personnes.indexOf(p) >= 0; }).length;
        };
        if (charge(a.id) < 7 || charge(a.id) < charge(personne) + 3 || !reste.length) return;
        // On propose une chose précise, à faire le soir de préférence
        var choix = reste.slice().sort(function (x, y) { return (x.moment === 'soir' || x.heure >= '17:00' ? 0 : 1) - (y.moment === 'soir' || y.heure >= '17:00' ? 0 : 1); })[0];
        ajouter({ id: 'coup|' + date, genre: 'coup', titre: 'Grosse journée pour ' + a.nom, texte: 'Il lui reste ' + reste.length + ' chose' + (reste.length > 1 ? 's' : '') + '. Tu prends « ' + choix.titre + ' » ?',
          url: '#/journee', tache: { id: choix.id, titre: choix.titre, source: choix.source, regle: choix.regle || '', ev: choix.ev || '' }, actions: [['oui', 'Je la prends'], ['non', 'Pas ce soir']] });
      });
    }

    // 3. Dates à deux : trois semaines avant (réserver), puis une semaine avant, avec les idées notées « à deux »
    if (oui(prefs.dates) && heure === hSoir) {
      var reg = (d.REGLAGES || []).filter(function (x) { return x.id === 'dates_couple'; })[0];
      lireDatesCouple(reg && reg.valeur).forEach(function (x) {
        [21, 7].forEach(function (j) {
          var cible = ajouterJours(date, j);
          if (cible.slice(5) !== x.mmjj) return;
          var idees = (d.IDEES || []).filter(function (i) { return i.pour === 'nous2' && !oui(i.fait) && ['resto', 'sortie', 'voyage', 'visite'].indexOf(i.genre) >= 0; }).slice(0, 3).map(function (i) { return i.titre; });
          ajouter({ id: 'date|' + cible + '|' + j, genre: 'info', titre: x.titre + ' ' + (j === 7 ? 'dans une semaine' : 'dans trois semaines'),
            texte: idees.length ? 'Vos idées : ' + enumerer(idees) + '.' : 'Une réservation ou une baby-sitter à prévoir ?', url: '#/idees', actions: [] });
        });
      });
    }

    // 4. Le résumé du soir
    if (oui(prefs.soir) && heure === hSoir) {
      var miennes = r.taches.filter(function (t) { return t.date === date && !t.fait && (t.responsable === personne || t.responsable === 'parents'); });
      var evts = r.occurrences.filter(function (o) { return !o.annule && o.source !== 'activite' && o.date <= dem && o.date_fin >= dem; });
      if (miennes.length || evts.length) ajouter({ id: 'soir|' + date, genre: 'info', titre: miennes.length ? miennes.length + ' chose' + (miennes.length > 1 ? 's' : '') + ' à faire ce soir' : 'Rien à faire ce soir',
        texte: 'Demain : ' + (evts.length ? evts.slice(0, 3).map(function (o) { return (o.debut ? heureLisible(o.debut) + ' ' : '') + o.titre; }).join(', ') : 'journée habituelle') + '.', url: '#/soir', actions: [] });
    }
    return res;
  }

  /* ---------- Bilans : ce qu'il reste, ce qui vient, ce qu'il faut anticiper ---------- */

  var SECTIONS_BILAN = [['jour', 'Reste à faire aujourd\'hui'], ['demain', 'Demain'], ['semaine', 'Reste de la semaine'], ['agenda', 'Les 7 prochains jours'], ['trajets', 'Trajets sans conducteur'],
    ['avant', 'À faire avant une date'], ['anticiper', 'À anticiper (un mois)'], ['attribuer', 'À attribuer'], ['paspresse', 'Pas pressé'], ['fait', 'Ce qui a été fait']];
  var BILANS_DEFAUT = [
    { id: 'soir', nom: 'Bilan du soir', jours: '1,2,3,4,5,6,7', heure: 20, contenu: 'jour,demain,trajets,avant', mail: '', notif: '' },
    { id: 'dimanche', nom: 'La semaine qui vient', jours: '7', heure: 18, contenu: 'agenda,semaine,trajets,avant,anticiper,attribuer', mail: '', notif: '' }];
  /** Les bilans d'une personne : ceux qu'elle a réglés, sinon les deux proposés. */
  function bilansDe(d, personne) {
    var r = (d.REGLAGES || []).filter(function (x) { return x.id === 'bilans_' + personne; })[0];
    try { var l = r && r.valeur ? JSON.parse(r.valeur) : null; if (Array.isArray(l)) return l; } catch (e) { /* réglage abîmé : ceux d'office */ }
    return BILANS_DEFAUT.map(function (b) { return Object.assign({}, b); });
  }

  /** Contenu d'un bilan pour une personne. Fonction pure : la page, le courriel et la notification disent la même chose. */
  function bilan(d, personne, auj, contenu) {
    var c = contexte(d), voulu = liste(contenu), fin = ajouterJours(auj, 30), r = calculer(d, auj, fin, { aujourdhui: auj }), dem = ajouterJours(auj, 1), dim = ajouterJours(lundi(auj), jourSemaine(auj) === 7 ? 13 : 6);
    var visible = function (t) { return !t.privee || t.privee === personne; }, mienne = function (t) { return visible(t) && (!t.responsable || t.responsable === personne || t.responsable === 'parents'); };
    var taches = r.taches.filter(visible), res = [], vus = {};
    function ajouter(id, lignes, plus) { if (lignes.length || (plus && plus.vide)) res.push(Object.assign({ id: id, titre: SECTIONS_BILAN.filter(function (s) { return s[0] === id; })[0][1], lignes: lignes }, plus || {})); }
    function ligneT(t) { vus[t.id] = true; return { tache: t, texte: t.titre, date: t.date, heure: t.heure }; }
    function ligneO(o) { return { occ: o, texte: o.titre, date: o.date, heure: o.journee ? '' : o.debut }; }
    function evts(du, au) { return r.occurrences.filter(function (o) { return !o.annule && o.source !== 'activite' && o.type !== 'trajet' && o.type !== 'menage' && o.date <= au && o.date_fin >= du; }); }
    var fabrique = {
      jour: function () {
        var l = taches.filter(function (t) { return !t.fait && t.date && t.date <= auj && mienne(t); }), autres = taches.filter(function (t) { return !t.fait && t.date === auj && !mienne(t) && !t.routine; }).length;
        ajouter('jour', l.map(ligneT), { vide: 'Tout est fait pour aujourd\'hui 👍', note: autres ? 'Et ' + autres + ' chose' + (autres > 1 ? 's' : '') + ' pour l\'autre.' : '' });
      },
      demain: function () { ajouter('demain', evts(dem, dem).map(ligneO).concat(taches.filter(function (t) { return !t.fait && t.date === dem && mienne(t) && !t.routine; }).map(ligneT)), { vide: 'Une journée habituelle.', titre: 'Demain, ' + jourLong(dem) }); },
      semaine: function () {
        ajouter('semaine', taches.filter(function (t) { return !t.fait && !t.routine && mienne(t) && !vus[t.id] && ((t.date > auj && t.date <= dim) || (!t.date && t.semaine && t.semaine <= dim)); }).map(ligneT), { titre: jourSemaine(auj) === 7 ? 'À faire la semaine qui vient' : 'Reste de la semaine', vide: 'Rien d\'autre cette semaine.' });
      },
      agenda: function () { ajouter('agenda', evts(dem, ajouterJours(auj, 7)).filter(function (o) { return o.type !== 'cantine'; }).map(ligneO)); },
      trajets: function () { ajouter('trajets', r.trajets.filter(function (x) { return x.date >= auj && x.date <= ajouterJours(auj, 7) && !x.qui && x.occ.besoin_conduite; }).map(function (x) { return { texte: (x.sens === 'aller' ? 'Emmener ' : 'Récupérer ') + nomsDe(x.personnes, c) + ' : ' + x.titre, date: x.date, heure: x.heure, url: '#/trajets' }; })); },
      avant: function () { ajouter('avant', r.avant.filter(function (t) { return mienne(t) && (t.rappel.actif || t.rappel.reste <= 14) && !vus[t.id]; }).map(function (t) { return Object.assign(ligneT(t), { avant: true }); })); },
      anticiper: function () {
        var l = [], types = ['voyage', 'longtrajet', 'fete', 'anniversaire', 'deplacement', 'repere', 'medecin', 'conges', 'conge', 'sortie', 'soiree'], limite = ajouterJours(auj, 7);
        r.occurrences.forEach(function (o) { if (!o.annule && o.source !== 'activite' && types.indexOf(o.type) >= 0 && !o.scolaire && o.date > limite) l.push(ligneO(o)); });
        c.periodes.forEach(function (p) { if (estDate(p.du) && p.du > auj && p.du <= fin && !l.some(function (x) { return x.occ && x.occ.type === 'conges' && ecart(p.du, x.date) >= -3 && ecart(p.du, x.date) <= 3; })) l.push({ texte: p.nom || 'Fermeture', date: p.du }); });
        r.avant.forEach(function (t) { if (visible(t) && !vus[t.id] && t.date <= fin && t.rappel.reste > 14) l.push(Object.assign(ligneT(t), { avant: true })); });
        taches.forEach(function (t) { if (!t.fait && t.limite && !t.routine && !vus[t.id] && t.date > limite && t.source !== 'manuel' && t.source !== 'echeance' && !/^r-cr/.test(t.regle)) l.push(ligneT(t)); });
        ajouter('anticiper', l.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }).slice(0, 15));
      },
      attribuer: function () { ajouter('attribuer', taches.filter(function (t) { return !t.fait && !t.responsable && !t.routine && !vus[t.id] && t.date >= auj && t.date <= ajouterJours(auj, 7); }).map(ligneT)); },
      paspresse: function () { ajouter('paspresse', r.pasPresse.filter(function (t) { return mienne(t) && !t.date; }).slice(0, 5).map(ligneT)); },
      fait: function () { ajouter('fait', c.taches.filter(function (t) { return oui(t.fait) && visible(t) && String(t.fait_le).slice(0, 10) === auj && t.titre; }).map(function (t) { return { texte: '✓ ' + t.titre + (t.fait_par ? ' (' + nomsDe(t.fait_par, c) + ')' : '') }; })); }
    };
    SECTIONS_BILAN.forEach(function (s) { if (voulu.indexOf(s[0]) >= 0) fabrique[s[0]](); });
    return res;
  }

  return {
    cleTitre: cleTitre, prochainRappel: prochainRappel, bilan: bilan, BILANS_DEFAUT: BILANS_DEFAUT, SECTIONS_BILAN: SECTIONS_BILAN, bilansDe: bilansDe,
    cantine: function (d) { return contexte(d).cantine; }, effetEcole: function (o, d) { var c = contexte(d), r = calculer(d, o.date, o.date_fin); return o.personnes.map(function (p) { return Object.assign({ id: p }, effetEcole(o, p, r.occurrences, c)); }); },
    notifications: notifications, NOTIF_DEFAUT: NOTIF_DEFAUT, lireDatesCouple: lireDatesCouple,
    ferie: ferie, repasPeriode: repasPeriode, LIEUX: LIEUX, groupeRepas: groupeRepas, prochaineEcheance: prochaineEcheance, ajouterMois: ajouterMois,
    dateCorrespond: function (r, d) { return dateCorrespond(r, d); },
    calculer: calculer, apercu: apercu, decrire: decrire, detecterType: function (titre, d) { return detecterType(titre, contexte(d)); },
    detecterPersonnes: function (titre, couleur, d) { return detecterPersonnes(titre, couleur, contexte(d)); },
    individus: function (ids, d) { return individus(ids, contexte(d)); },
    dates: { d2s: d2s, s2d: s2d, ajouterJours: ajouterJours, jourSemaine: jourSemaine, lundi: lundi, ecart: ecart, aujourdhui: aujourdhui,
             jourCourt: jourCourt, jourLong: jourLong, heureLisible: heureLisible, estDate: estDate, minutes: minutes, JOURS: JOURS, JOURS_COURTS: JOURS_COURTS, MOIS: MOIS },
    texte: { norm: norm, liste: liste, oui: oui, enumerer: enumerer }
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Moteur;
