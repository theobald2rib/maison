/**
 * Menus de la semaine.
 * Pour chaque repas : qui mange où (déduit de l'agenda : cantine, crèche, pique-nique, sortie, déplacement),
 * puis un menu par groupe présent à la maison (enfants, parents, bébé) ou un seul menu pour tous.
 * Les plats se choisissent dans la base des menus habituels, qui s'enrichit au fil de l'eau.
 */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;
  var L = Moteur.LIEUX;
  var GROUPES = { tous: 'Tous', enfants: 'Enfants', parents: 'Parents', bebe: 'Bébé' };
  var ORDRE_LIEUX = ['maison', 'cantine', 'creche', 'piquenique', 'dehors', 'absent'];

  /* ---------- Données ---------- */

  function lignes(date, repas) { return S.table('MENUS').filter(function (m) { return m.date === date && m.repas === repas; }); }
  function menu(date, repas, pour) {
    return lignes(date, repas).find(function (m) { return (m.pour || 'tous') === pour; });
  }
  function idMenu(date, repas, pour) { return 'm' + date.replace(/-/g, '') + repas.charAt(0) + pour.charAt(0); }

  function platParNom(nom) {
    var n = T.norm(nom);
    return n ? S.table('PLATS').find(function (p) { return T.norm(p.nom) === n; }) : null;
  }

  function enregistrer(date, repas, pour, plat, options) {
    options = options || {};
    var ex = menu(date, repas, pour);
    if (!plat) { if (ex) S.supprimer('MENUS', ex.id, { message: 'Repas retiré' }); return; }
    var base = platParNom(plat);
    S.enregistrer('MENUS', { id: ex ? ex.id : idMenu(date, repas, pour), date: date, repas: repas, pour: pour, plat: plat, plat_id: base ? base.id : '' }, { message: false });
    if (!base && !options.silencieux) {
      u.toast('« ' + plat + ' » ajouté au menu', { action: { libelle: 'Garder dans les habituels', fn: function () { editerPlat({ nom: plat, pour: pour === 'tous' ? 'tous' : pour, repas: repas }); } }, duree: 7000 });
    }
  }

  function derniereFois() {
    var d = {};
    S.table('MENUS').forEach(function (m) {
      var k = m.plat_id || ('n:' + T.norm(m.plat));
      if (!d[k] || d[k] < m.date) d[k] = m.date;
    });
    return d;
  }
  function depuis(plat, dates) {
    var x = dates[plat.id] || dates['n:' + T.norm(plat.nom)];
    if (!x) return { texte: 'jamais prévu', jours: 9999 };
    var n = D.ecart(x, D.aujourdhui());
    if (n < 0) return { texte: 'prévu le ' + D.jourCourt(x), jours: -1 };
    return { texte: n === 0 ? 'aujourd\'hui' : n === 1 ? 'hier' : 'il y a ' + n + ' jours', jours: n };
  }

  /* ---------- Page ---------- */

  function afficher(zone, params) {
    var lun = params.d && D.estDate(params.d) ? D.lundi(params.d) : D.lundi(D.aujourdhui());
    var dim = D.ajouterJours(lun, 6), auj = D.aujourdhui();
    S.assurerTac(lun, dim);
    var presences = Moteur.repasPeriode(S.donnees(), lun, dim);
    var d1 = D.s2d(lun);
    zone.appendChild(h('div.entete-page',
      h('div.nav-semaine',
        h('a.bouton.icone', { href: '#/menus?d=' + D.ajouterJours(lun, -7), 'aria-label': 'Semaine précédente' }, '‹'),
        h('div', h('h1', 'Menus'), h('p.sous-titre', 'Semaine du ' + d1.getDate() + ' ' + D.MOIS[d1.getMonth()])),
        h('a.bouton.icone', { href: '#/menus?d=' + D.ajouterJours(lun, 7), 'aria-label': 'Semaine suivante' }, '›')),
      h('div.actions-entete', dim >= auj ? h('button.bouton.principal', { onclick: function () { remplir(lun, presences); } }, '✨ Remplir la semaine') : null,
        h('button.bouton', { onclick: function () { ingredientsSemaine(lun); } }, '🛒 Courses'))));
    zone.appendChild(h('details.bloc.outils-menus', h('summary', 'Plats habituels, reprendre une semaine, plats à cuisiner', h('span.chevron', '▾')),
      h('div.actions', h('a.bouton.discret', { href: '#/plats' }, '📖 Plats habituels'), h('button.bouton.discret', { onclick: function () { copier(lun); } }, '⧉ Reprendre une semaine')),
      resume(presences, lun), blocAPlacer(lun)));
    var grille = h('div.menus-semaine');
    for (var i = 0; i < 7; i++) {
      (function (d) {
        var carte = d < auj
          ? h('details.menu-jour.jour.passe', h('summary.nom-jour', D.JOURS[D.jourSemaine(d)] + ' ' + D.s2d(d).getDate(), h('span.resume-jour', 'passé'), h('span.chevron', '▾')))
          : h('section.menu-jour' + (d === auj ? '.aujourdhui' : ''), h('div.nom-jour', D.JOURS[D.jourSemaine(d)] + ' ' + D.s2d(d).getDate()));
        ['midi', 'soir'].forEach(function (repas) { carte.appendChild(blocRepas(d, repas, presences[d][repas])); });
        grille.appendChild(carte);
      })(D.ajouterJours(lun, i));
    }
    zone.appendChild(grille);
  }

  function resume(presences, lun) {
    var n = { piquenique: 0, cantine: 0, creche: 0, maison: 0 }, piqueniques = [];
    Object.keys(presences).forEach(function (d) {
      ['midi', 'soir'].forEach(function (r) {
        presences[d][r].forEach(function (p) {
          if (n[p.lieu] !== undefined) n[p.lieu]++;
          if (p.lieu === 'piquenique') piqueniques.push(p.nom + ' ' + D.jourCourt(d));
        });
      });
    });
    var parties = [];
    if (n.piquenique) parties.push(h('span.puce-resume', '🧺 ' + n.piquenique + ' pique-nique' + (n.piquenique > 1 ? 's' : '') + ' : ' + piqueniques.join(', ')));
    if (n.cantine) parties.push(h('span.puce-resume', '🏫 ' + n.cantine + ' repas à la cantine'));
    if (n.creche) parties.push(h('span.puce-resume', '🧸 ' + n.creche + ' à la crèche'));
    parties.push(h('span.puce-resume', '🏠 ' + n.maison + ' couverts à la maison'));
    return h('div.resume-repas', parties);
  }

  function repasDe(date, repas) {
    var o = ['tous', 'enfants', 'parents', 'bebe'];
    return lignes(date, repas).filter(function (m) { return m.plat && m.plat !== '…'; }).sort(function (a, b) { return o.indexOf(a.pour || 'tous') - o.indexOf(b.pour || 'tous'); });
  }
  function nomRepas(date, repas) { return D.JOURS[D.jourSemaine(date)].replace(/^./, function (x) { return x.toUpperCase(); }) + ' ' + repas; }

  /** Un repas = un grand bouton. Vide : « Choisir ». Rempli : le plat, qu'on touche pour changer. */
  function blocRepas(date, repas, gens) {
    var ici = gens.filter(function (p) { return p.lieu === 'maison'; }), absents = gens.filter(function (p) { return p.lieu !== 'maison'; }), prevus = repasDe(date, repas);
    var nom = repas === 'midi' ? 'Midi' : 'Soir', z = h('div.repas');
    if (prevus.length) prevus.forEach(function (m, i) {
      var g = m.pour || 'tous';
      z.appendChild(h('button.repas-prevu', { type: 'button', onclick: function () { choisir(date, repas, g); } }, h('span.nom-repas', i ? '' : nom), h('span.plat-prevu', m.plat, g === 'tous' ? null : h('span.meta', ' · ' + GROUPES[g].toLowerCase()))));
    });
    else z.appendChild(ici.length ? h('button.repas-prevu.choisir-repas', { type: 'button', onclick: function () { choisir(date, repas, 'tous'); } }, h('span.nom-repas', nom), h('span.plat-prevu', '+ Choisir'))
      : h('div.repas-prevu.sans', h('span.nom-repas', nom), h('span.meta', 'Personne à la maison')));
    z.appendChild(h('details.qui-mange', h('summary', h('span.meta', (ici.length ? ici.length + ' à table' : '') + (absents.length ? (ici.length ? ', sans ' : 'Ailleurs : ') + T.enumerer(absents.map(function (p) { return p.nom; })) : '')), h('span.chevron', '▾')),
      h('div.presences', gens.map(function (p) {
        var l = L[p.lieu] || L.maison;
        return h('button.presence.' + p.lieu + (p.auto ? '' : '.choisi'), { title: p.nom + ' : ' + l.nom + (p.auto && p.raison ? ' (' + p.raison + ')' : p.auto ? '' : ' (choisi à la main)'),
          'aria-label': p.nom + ' ' + l.nom, onclick: function () { choisirLieu(date, repas, p); } }, h('span', l.icone), p.nom);
      }))));
    return z;
  }

  /** Un plat pour tous remplace le reste ; un plat pour les enfants laisse celui « pour tous » aux parents, et inversement. */
  function poser(date, repas, pour, plat, silencieux) {
    var t = menu(date, repas, 'tous');
    if (pour === 'tous') ['enfants', 'parents'].forEach(function (g) { var m = menu(date, repas, g); if (m) S.supprimer('MENUS', m.id, { message: false }); });
    else if (pour !== 'bebe' && t) {
      var a = pour === 'enfants' ? 'parents' : 'enfants', ancien = { plat: t.plat, plat_id: t.plat_id };
      S.supprimer('MENUS', t.id, { message: false });
      if (ancien.plat && ancien.plat !== '…') S.enregistrer('MENUS', { id: idMenu(date, repas, a), date: date, repas: repas, pour: a, plat: ancien.plat, plat_id: ancien.plat_id }, { message: false });
    }
    enregistrer(date, repas, pour, plat, { silencieux: silencieux });
  }

  /** La fiche d'un repas : écrire, ou toucher un plat. suite : { texte, suivant } quand on remplit la semaine. */
  function choisir(date, repas, pour, suite) {
    ui.fiche(nomRepas(date, repas), function (f) {
      var c = h('div.pile'), recherche = '', fini = false;
      function valider(plat) {
        if (fini || !plat) return; fini = true;
        poser(date, repas, pour, plat, !!suite); f.fermer();
        if (suite) suite.suivant(); else if (platParNom(plat)) u.toast(nomRepas(date, repas) + ' : ' + plat, { duree: 1500 });
      }
      var seg = h('div.segments'), liste = h('div.liste-plats'), rapides = h('div.choix'), retirer = h('div');
      var saisie = ui.entree({ placeholder: 'Écrire un plat…', 'aria-label': 'Écrire un plat' });
      function dessiner() {
        u.vider(seg); u.vider(liste); u.vider(rapides); u.vider(retirer);
        [['tous', 'Tous'], ['enfants', 'Enfants'], ['parents', 'Parents'], ['bebe', 'Bébé']].forEach(function (g) { seg.appendChild(h('button' + (pour === g[0] ? '.actif' : ''), { type: 'button', onclick: function () { pour = g[0]; dessiner(); } }, g[1])); });
        var lun = D.lundi(date), dim = D.ajouterJours(lun, 6), n = T.norm(recherche), dates = derniereFois();
        var places = S.table('MENUS').filter(function (m) { return m.date >= lun && m.date <= dim && m.repas !== 'a_cuisiner'; }).map(function (m) { return T.norm(m.plat); });
        var veille = [D.ajouterJours(date, -1), 'soir'], avant = repas === 'soir' ? [date, 'midi'] : veille, src = [avant, veille].map(function (x) { return menu(x[0], x[1], pour) || menu(x[0], x[1], 'tous'); }).find(function (m) { return m && m.plat && !/^Restes/.test(m.plat); });
        if (!n) [src ? '♻️ Restes : ' + src.plat : '♻️ Restes', pour === 'bebe' ? '🍼 Biberon' : '🍕 À emporter'].forEach(function (x) { rapides.appendChild(h('button.puce', { type: 'button', onclick: function () { valider(x.replace(/^\S+\s/, '')); } }, x)); });
        aPlacer(lun).filter(function (m) { return places.indexOf(T.norm(m.plat)) < 0 && (!n || T.norm(m.plat).indexOf(n) >= 0); }).forEach(function (m) {
          liste.appendChild(h('button.plat', { type: 'button', onclick: function () { valider(m.plat); } }, h('span', h('b', m.plat), h('span.meta', 'à cuisiner cette semaine')), h('span.badge', '🍲')));
        });
        var plats = S.table('PLATS').filter(function (p) { return convient(p, pour, null) && (!n || T.norm(p.nom + ' ' + p.ingredients).indexOf(n) >= 0); })
          .map(function (p) { return { p: p, d: depuis(p, dates), ideal: !p.repas || p.repas === 'les deux' || p.repas === repas }; })
          .sort(function (a, b) { return (b.ideal - a.ideal) || (b.d.jours - a.d.jours) || (a.p.nom < b.p.nom ? -1 : 1); });
        plats.slice(0, n ? 20 : 8).forEach(function (x) { liste.appendChild(h('button.plat', { type: 'button', onclick: function () { valider(x.p.nom); } }, h('span', h('b', x.p.nom), h('span.meta', [x.p.categorie, x.d.jours === 9999 ? '' : x.d.texte].filter(Boolean).join(' · '))))); });
        if (!n && plats.length > 8) liste.appendChild(h('button.bouton.discret', { type: 'button', onclick: function () { f.fermer(); choisirPlat(date, repas, pour); } }, 'Voir les ' + plats.length + ' plats ›'));
        var m = menu(date, repas, pour);
        if (m && !suite) retirer.appendChild(h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('MENUS', m.id, { message: 'Repas retiré' }); f.fermer(); } }, 'Retirer « ' + m.plat + ' »'));
      }
      saisie.addEventListener('input', u.debounce(function () { recherche = saisie.value; dessiner(); }, 150));
      dessiner();
      if (suite) c.appendChild(h('div.barre-suite', h('span.meta', suite.texte), h('button.bouton.discret.petit', { type: 'button', onclick: function () { if (fini) return; fini = true; f.fermer(); suite.suivant(); } }, 'Passer ›')));
      c.appendChild(h('form.ajout-ligne', { onsubmit: function (e) { e.preventDefault(); var v = saisie.value.trim(); valider(v && v.charAt(0).toUpperCase() + v.slice(1)); } }, saisie, h('button.bouton.principal', { type: 'submit' }, 'OK')));
      c.appendChild(seg); c.appendChild(rapides); c.appendChild(liste); c.appendChild(retirer);
      return c;
    });
  }

  /** Les repas vides de la semaine, l'un après l'autre : un toucher par repas. */
  function remplir(lun, presences) {
    var auj = D.aujourdhui(), l = [], i = -1;
    Object.keys(presences).sort().forEach(function (d) { if (d >= auj) ['midi', 'soir'].forEach(function (r) { if (!repasDe(d, r).length && presences[d][r].some(function (p) { return p.lieu === 'maison' && p.groupe !== 'bebe'; })) l.push([d, r]); }); });
    if (!l.length) { u.toast('Tous les repas de la semaine sont prévus 👍'); return; }
    function suivant() { i++; if (i >= l.length) { u.toast('Semaine remplie 👍'); return; } choisir(l[i][0], l[i][1], 'tous', { texte: 'Repas ' + (i + 1) + ' sur ' + l.length, suivant: function () { setTimeout(suivant, 200); } }); }
    suivant();
  }

  /* ---------- Plats à cuisiner cette semaine (la liste de la feuille papier) ---------- */

  function aPlacer(lun) { return S.table('MENUS').filter(function (m) { return m.repas === 'a_cuisiner' && m.date === lun; }); }

  function blocAPlacer(lun) {
    var dim = D.ajouterJours(lun, 6);
    var places = S.table('MENUS').filter(function (m) { return m.date >= lun && m.date <= dim && m.repas !== 'a_cuisiner' && m.plat; }).map(function (m) { return T.norm(m.plat.replace(/^(Idem|Restes) : /, '')); });
    var liste = aPlacer(lun);
    var champ = ui.entree({ placeholder: 'Ajouter un plat à cuisiner cette semaine…', list: 'plats-tous', 'aria-label': 'Plat à cuisiner' });
    return h('section.bloc.a-cuisiner', h('h2', '🍲 À cuisiner cette semaine'),
      h('p.aide', 'Faites d\'abord la liste des plats de la semaine, puis placez-les sur les jours. Un plat placé est barré.'),
      h('form.ajout-court', { onsubmit: function (e) {
        e.preventDefault();
        var v = champ.value.trim(); if (!v) return;
        var base = platParNom(v);
        S.enregistrer('MENUS', { id: u.uid('mc'), date: lun, repas: 'a_cuisiner', pour: 'tous', plat: base ? base.nom : v, plat_id: base ? base.id : '' }, { message: false });
        champ.value = '';
      } }, champ, h('button.bouton', { type: 'submit' }, '+')),
      h('div.liste-a-cuisiner', liste.map(function (m) {
        var place = places.indexOf(T.norm(m.plat)) >= 0;
        return h('div.plat-a-cuisiner' + (place ? '.place' : ''),
          h('span', m.plat), h('span.actions-plat',
            h('button.bouton.discret.petit-bouton', { onclick: function () { placer(lun, m); } }, place ? 'Replacer' : 'Placer'),
            h('button.icone.petit', { 'aria-label': 'Retirer ' + m.plat, onclick: function () { S.supprimer('MENUS', m.id, { message: 'Retiré' }); } }, '✕')));
      })));
  }

  function placer(lun, m) {
    ui.fiche('Placer : ' + m.plat, function (f) {
      var c = h('div.pile');
      var pour = ui.liste([['tous', 'Toute la famille'], ['enfants', 'Enfants'], ['parents', 'Parents'], ['bebe', 'Bébé']], 'tous');
      c.appendChild(ui.champ('Pour', pour));
      var grille = h('div.grille-placer');
      for (var i = 0; i < 7; i++) {
        (function (d) {
          ['midi', 'soir'].forEach(function (rep) {
            var occupe = lignes(d, rep).filter(function (x) { return x.plat; }).map(function (x) { return x.plat; }).join(', ');
            grille.appendChild(h('button.choix-grand' + (occupe ? '.occupe' : ''), { onclick: function () {
              S.enregistrer('MENUS', { id: idMenu(d, rep, pour.value), date: d, repas: rep, pour: pour.value, plat: m.plat, plat_id: m.plat_id || '' }, { message: m.plat + ' : ' + D.jourCourt(d) + ' ' + rep });
              f.fermer();
            } }, h('span', h('b', D.JOURS_COURTS[D.jourSemaine(d)] + ' ' + rep), occupe ? h('span.meta', ' · ' + occupe) : null)));
          });
        })(D.ajouterJours(lun, i));
      }
      c.appendChild(grille);
      return c;
    }, { large: true });
  }

  var cacheListes = {};
  function listePlats(pour) {
    var id = 'plats-' + pour;
    if (document.getElementById(id) && cacheListes[id] === S.version()) return null;
    cacheListes[id] = S.version();
    var vus = {};
    var noms = S.table('PLATS').filter(function (p) { return convient(p, pour, null); }).map(function (p) { return p.nom; })
      .concat(S.table('MENUS').filter(function (m) { return (m.pour || 'tous') === pour; }).map(function (m) { return m.plat; }))
      .filter(function (n) { var k = T.norm(n); if (!k || vus[k]) return false; vus[k] = 1; return true; });
    var ancien = document.getElementById(id);
    if (ancien) ancien.remove();
    return h('datalist#' + id, noms.map(function (n) { return h('option', { value: n }); }));
  }

  function convient(p, pour, repas) {
    var pp = p.pour || 'tous';
    var okPour = pour === 'bebe' ? pp === 'bebe' : pour === 'tous' ? pp !== 'bebe' : (pp === pour || pp === 'tous');
    var okRepas = !repas || !p.repas || p.repas === 'les deux' || p.repas === repas;
    return okPour && okRepas;
  }

  /* ---------- Choix d'un lieu pour une personne ---------- */

  function choisirLieu(date, repas, p) {
    ui.fiche(p.nom + ', ' + D.jourCourt(date) + ' ' + repas, function (f) {
      var c = h('div.liste-choix');
      if (p.raison) c.appendChild(h('p.aide', 'D\'après l\'agenda : ' + L[p.lieu_auto].nom + ' (' + p.raison + ').'));
      ORDRE_LIEUX.forEach(function (l) {
        c.appendChild(h('button.choix-grand' + (p.lieu === l ? '.actif' : ''), { onclick: function () {
          var id = date + '|' + repas + '|' + p.id;
          if (l === p.lieu_auto) S.supprimer('PRESENCES', id, { message: false });
          else S.enregistrer('PRESENCES', { id: id, date: date, repas: repas, personne: p.id, lieu: l }, { message: p.nom + ' : ' + L[l].nom });
          f.fermer();
        } }, h('span.ic-grand', L[l].icone), L[l].nom.charAt(0).toUpperCase() + L[l].nom.slice(1), l === p.lieu_auto ? h('span.meta', ' (automatique)') : null));
      });
      return c;
    });
  }

  /* ---------- Choix d'un plat dans la base ---------- */

  function choisirPlat(date, repas, pour) {
    var recherche = '', categorie = '';
    ui.fiche('Menus habituels · ' + GROUPES[pour] + ', ' + repas, function (f) {
      var c = h('div.pile');
      var champ = ui.entree({ type: 'search', placeholder: 'Rechercher un plat…', autofocus: true, 'aria-label': 'Rechercher un plat' });
      var cats = h('div.choix'), liste = h('div.liste-plats');
      c.appendChild(champ); c.appendChild(cats); c.appendChild(liste);
      var candidats = S.table('PLATS').filter(function (p) { return convient(p, pour, null); });
      var categories = candidats.map(function (p) { return p.categorie; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort();
      function dessinerCats() {
        u.vider(cats);
        [''].concat(categories).forEach(function (k) {
          cats.appendChild(h('button.puce' + (categorie === k ? '.active' : ''), { type: 'button', onclick: function () { categorie = k; dessinerCats(); dessiner(); } }, k || 'Tous'));
        });
      }
      function dessiner() {
        u.vider(liste);
        var dates = derniereFois(), n = T.norm(recherche);
        var choix = candidats.filter(function (p) {
          return (!categorie || p.categorie === categorie) && (!n || T.norm(p.nom + ' ' + p.ingredients).indexOf(n) >= 0);
        }).map(function (p) { return { p: p, d: depuis(p, dates), ideal: !p.repas || p.repas === 'les deux' || p.repas === repas }; })
          .sort(function (a, b) { return (b.ideal - a.ideal) || (b.d.jours - a.d.jours) || (a.p.nom < b.p.nom ? -1 : 1); });
        if (!choix.length) liste.appendChild(h('p.calme', 'Aucun plat trouvé.'));
        choix.forEach(function (x) {
          liste.appendChild(h('button.plat', { onclick: function () { poser(date, repas, pour, x.p.nom, true); u.toast(x.p.nom + ' : ' + D.jourCourt(date) + ' ' + repas); f.fermer(); } },
            h('span', h('b', x.p.nom), h('span.meta', [x.p.categorie, x.d.texte].filter(Boolean).join(' · '))),
            x.d.jours >= 21 && x.d.jours < 9999 ? h('span.badge', 'idée') : null));
        });
      }
      champ.addEventListener('input', function () { recherche = champ.value; dessiner(); });
      dessinerCats(); dessiner();
      c.appendChild(h('div.actions', h('button.bouton', { onclick: function () { f.fermer(); editerPlat({ nom: recherche, pour: pour === 'tous' ? 'tous' : pour, repas: repas }); } }, '+ Nouveau plat habituel')));
      return c;
    }, { large: true });
  }

  /* ---------- Ingrédients vers les courses ---------- */

  function ingredientsSemaine(lun) {
    var dim = D.ajouterJours(lun, 6), parArticle = {};
    S.table('MENUS').filter(function (m) { return m.date >= lun && m.date <= dim && m.plat; }).forEach(function (m) {
      var p = S.table('PLATS').find(function (x) { return x.id === m.plat_id; }) || platParNom(m.plat);
      if (!p || !p.ingredients) return;
      T.liste(p.ingredients).forEach(function (i) {
        var k = T.norm(i);
        parArticle[k] = parArticle[k] || { nom: i.charAt(0).toUpperCase() + i.slice(1), plats: [] };
        if (parArticle[k].plats.indexOf(p.nom) < 0) parArticle[k].plats.push(p.nom);
      });
    });
    var surListe = S.table('COURSES').filter(function (c) { return !T.oui(c.achete); }).map(function (c) { return T.norm(c.article); });
    ui.fiche('Ingrédients de la semaine', function (f) {
      var c = h('div.pile');
      var cles = Object.keys(parArticle).sort();
      if (!cles.length) { c.appendChild(h('p.calme', 'Aucun plat de la semaine n\'a d\'ingrédients enregistrés. Ils se renseignent dans les menus habituels.')); return c; }
      c.appendChild(h('p.aide', 'Décochez ce que vous avez déjà. Les articles déjà sur la liste sont décochés.'));
      var cases = cles.map(function (k) {
        var a = parArticle[k];
        var input = h('input', { type: 'checkbox', checked: surListe.indexOf(k) < 0 });
        input.dataset.nom = a.nom;
        c.appendChild(h('label.case.ingredient', input, h('span', a.nom, h('span.meta', ' · ' + a.plats.join(', ')))));
        return input;
      });
      c.appendChild(h('button.bouton.principal', { onclick: function () {
        var choisis = cases.filter(function (x) { return x.checked; }).map(function (x) { return x.dataset.nom; });
        if (choisis.length) App.pages.courses.ajouter(choisis.join(','));
        f.fermer();
      } }, 'Ajouter aux courses'));
      return c;
    }, { large: true });
  }

  /** Reprendre une semaine passée : on la voit d'abord, repas par repas, puis on choisit ce qu'on reprend. */
  function copier(lun) {
    var choisie = 1;
    ui.fiche('Reprendre une semaine', function (f) {
      var c = h('div.pile');
      function dessiner() {
        u.vider(c);
        c.appendChild(h('div.filtres', [1, 2, 3, 4, 5, 6].map(function (n) {
          var src = D.ajouterJours(lun, -7 * n);
          var nb = S.table('MENUS').filter(function (m) { return m.date >= src && m.date <= D.ajouterJours(src, 6) && m.plat; }).length;
          return h('button.puce' + (choisie === n ? '.active' : ''), { onclick: function () { choisie = n; dessiner(); } },
            'Sem. du ' + D.s2d(src).getDate() + '/' + (D.s2d(src).getMonth() + 1) + ' (' + nb + ')');
        })));
        var source = D.ajouterJours(lun, -7 * choisie);
        var repas = S.table('MENUS').filter(function (m) { return m.date >= source && m.date <= D.ajouterJours(source, 6) && m.plat; });
        if (!repas.length) { c.appendChild(h('p.calme', 'Aucun menu cette semaine-là.')); return; }
        c.appendChild(h('p.aide', 'Cochez les repas à reprendre. Ils vont sur le même jour de cette semaine ; un repas déjà prévu n\'est pas remplacé.'));
        var cases = [];
        var tableau = h('div.apercu-semaine');
        for (var i = 0; i < 7; i++) {
          var d = D.ajouterJours(source, i);
          var duJour = repas.filter(function (m) { return m.date === d; });
          if (!duJour.length) continue;
          tableau.appendChild(h('div.jour-apercu', h('b', D.JOURS[D.jourSemaine(d)]), duJour.sort(function (x, y) { return x.repas < y.repas ? -1 : 1; }).map(function (m) {
            var cible = D.ajouterJours(m.date, 7 * choisie);
            var occupe = !!menu(cible, m.repas, m.pour || 'tous');
            var cb = h('input', { type: 'checkbox', checked: !occupe, disabled: occupe });
            cb.menu = m;
            cases.push(cb);
            return h('label.case.repas-apercu', cb, h('span', h('span.meta', m.repas + ((m.pour || 'tous') !== 'tous' ? ', ' + GROUPES[m.pour].toLowerCase() : '') + ' : '), m.plat,
              occupe ? h('span.meta', ' (déjà prévu)') : null));
          })));
        }
        c.appendChild(tableau);
        c.appendChild(h('button.bouton.principal', { onclick: function () {
          var k = 0;
          cases.filter(function (x) { return x.checked && !x.disabled; }).forEach(function (x) {
            var m = x.menu, cible = D.ajouterJours(m.date, 7 * choisie);
            S.enregistrer('MENUS', { id: idMenu(cible, m.repas, m.pour || 'tous'), date: cible, repas: m.repas, pour: m.pour || 'tous', plat: m.plat, plat_id: m.plat_id || '' }, { message: false });
            k++;
          });
          u.toast(k + ' repas repris'); f.fermer();
        } }, 'Reprendre les repas cochés'));
      }
      dessiner();
      return c;
    }, { large: true });
  }

  /* ---------- Base des menus habituels ---------- */

  var POUR = [['tous', 'Toute la famille'], ['enfants', 'Enfants'], ['parents', 'Parents'], ['bebe', 'Bébé']];

  function afficherPlats(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Menus habituels'), h('p.sous-titre', 'Les plats que vous faites souvent, avec leurs ingrédients pour la liste de courses.')),
      h('div.actions-entete', h('a.bouton.discret', { href: '#/menus' }, '‹ Menus'), h('button.bouton.principal', { onclick: function () { editerPlat(null); } }, '+ Plat'))));
    var dates = derniereFois();
    POUR.forEach(function (x) {
      var plats = S.table('PLATS').filter(function (p) { return (p.pour || 'tous') === x[0]; }).sort(function (a, b) { return a.nom < b.nom ? -1 : 1; });
      if (!plats.length) return;
      zone.appendChild(h('section.bloc', h('h2', x[1], h('span.compte', plats.length + ' plat' + (plats.length > 1 ? 's' : ''))),
        h('div.liste-plats', plats.map(function (p) {
          return h('button.plat', { onclick: function () { editerPlat(p); } },
            h('span', h('b', p.nom), h('span.meta', [p.categorie, p.repas && p.repas !== 'les deux' ? p.repas : '', depuis(p, dates).texte].filter(Boolean).join(' · ')),
              p.ingredients ? h('span.meta.ingredients', p.ingredients) : null));
        }))));
    });
  }

  function editerPlat(plat) {
    var p = Object.assign({ id: '', nom: '', pour: 'tous', repas: 'les deux', categorie: '', ingredients: '', notes: '' }, plat || {});
    ui.fiche(p.id ? p.nom : 'Nouveau plat habituel', function (f) {
      var nom = ui.entree({ value: p.nom, required: true, autofocus: !p.id });
      var pour = ui.liste(POUR, p.pour), repas = ui.liste([['les deux', 'Midi ou soir'], ['midi', 'Plutôt le midi'], ['soir', 'Plutôt le soir']], p.repas || 'les deux');
      var cats = S.table('PLATS').map(function (x) { return x.categorie; }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort();
      var cat = ui.entree({ value: p.categorie, list: 'categories-plats', placeholder: 'Rapide, Week-end, Poisson…' });
      var ing = h('textarea', { rows: 3, placeholder: 'Séparés par des virgules : pâtes, viande hachée, coulis de tomate' }, p.ingredients);
      var notes = ui.entree({ value: p.notes });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        if (!nom.value.trim()) return;
        S.enregistrer('PLATS', { id: p.id || u.uid('pl-'), nom: nom.value.trim(), pour: pour.value, repas: repas.value, categorie: cat.value.trim(), ingredients: ing.value.trim(), notes: notes.value.trim() },
          { message: p.id ? 'Plat modifié' : 'Ajouté aux menus habituels' });
        f.fermer();
      } }, ui.champ('Plat', nom), h('div.ligne-champs', ui.champ('Pour', pour), ui.champ('Quand', repas)),
        ui.champ('Catégorie', cat), h('datalist#categories-plats', cats.map(function (x) { return h('option', { value: x }); })),
        ui.champ('Ingrédients', ing, 'Ils partent dans la liste de courses avec « Ingrédients de la semaine ».'), ui.champ('Notes', notes),
        h('div.actions', p.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('PLATS', p.id, { message: 'Plat retiré des habituels' }); f.fermer(); } }, 'Supprimer') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  /** Résumé d'un repas pour l'accueil et l'impression : « Enfants : … · Parents : … ». */
  function texteRepas(date, repas, court) {
    return lignes(date, repas).filter(function (m) { return m.plat; })
      .sort(function (a, b) { return ['tous', 'enfants', 'parents', 'bebe'].indexOf(a.pour || 'tous') - ['tous', 'enfants', 'parents', 'bebe'].indexOf(b.pour || 'tous'); })
      .map(function (m) { var g = m.pour || 'tous'; return (g === 'tous' ? '' : (court ? GROUPES[g].slice(0, 3) + '. ' : GROUPES[g] + ' : ')) + m.plat; }).join(court ? ' / ' : ' · ');
  }

  App.pages.menus = { titre: 'Menus', afficher: afficher, texteRepas: texteRepas };
  App.pages.plats = { titre: 'Menus habituels', afficher: afficherPlats, parent: 'menus', editer: editerPlat };
})(window.App);
