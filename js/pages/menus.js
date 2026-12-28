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

  /** Mode « un seul menu pour tous » : vrai s'il existe une ligne « tous » pour ce repas. */
  function unifie(date, repas) { return !!menu(date, repas, 'tous'); }

  function basculer(date, repas) {
    if (unifie(date, repas)) {
      var t = menu(date, repas, 'tous');
      ['enfants', 'parents'].forEach(function (g) { S.enregistrer('MENUS', { id: idMenu(date, repas, g), date: date, repas: repas, pour: g, plat: t.plat, plat_id: t.plat_id }, { message: false }); });
      S.supprimer('MENUS', t.id, { message: false });
    } else {
      var e = menu(date, repas, 'enfants'), p = menu(date, repas, 'parents');
      var plat = (e && e.plat) || (p && p.plat) || '';
      S.enregistrer('MENUS', { id: idMenu(date, repas, 'tous'), date: date, repas: repas, pour: 'tous', plat: plat || '…', plat_id: e ? e.plat_id : '' }, { message: false });
      [e, p].forEach(function (x) { if (x) S.supprimer('MENUS', x.id, { message: false }); });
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
      h('div.actions-entete',
        h('a.bouton.discret', { href: '#/plats' }, '📖 Menus habituels'),
        h('button.bouton.discret', { onclick: function () { copier(lun); } }, '⧉ Reprendre une semaine'),
        h('button.bouton', { onclick: function () { ingredientsSemaine(lun); } }, '🛒 Ingrédients de la semaine'))));

    zone.appendChild(resume(presences, lun));
    zone.appendChild(blocAPlacer(lun));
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

  function blocRepas(date, repas, gens) {
    var bloc = h('div.repas');
    var aLaMaison = gens.filter(function (p) { return p.lieu === 'maison'; });
    var absents = gens.filter(function (p) { return p.lieu !== 'maison'; });
    // Qui mange où : replié, on ne voit que le compte et les absents
    bloc.appendChild(h('details.qui-mange',
      h('summary.tete-repas', h('span.nom-repas', repas === 'midi' ? 'Midi' : 'Soir'),
        h('span.meta', (aLaMaison.length ? aLaMaison.length + ' à table' : 'personne à la maison') +
          (absents.length ? ' · sans ' + absents.map(function (p) { return p.nom; }).join(', ') : '')), h('span.chevron', '▾')),
      h('div.presences', gens.map(function (p) {
        var l = L[p.lieu] || L.maison;
        return h('button.presence.' + p.lieu + (p.auto ? '' : '.choisi'), {
          title: p.nom + ' : ' + l.nom + (p.auto && p.raison ? ' (' + p.raison + ')' : p.auto ? '' : ' (choisi à la main)'),
          'aria-label': p.nom + ' ' + l.nom, onclick: function () { choisirLieu(date, repas, p); }
        }, h('span', l.icone), p.nom);
      }))));
    var groupes = {};
    aLaMaison.forEach(function (p) { groupes[p.groupe] = (groupes[p.groupe] || 0) + 1; });
    var tous = unifie(date, repas);
    var lignesAffichees = [];
    if (tous) lignesAffichees.push(['tous', (groupes.enfants || 0) + (groupes.parents || 0)]);
    else ['enfants', 'parents'].forEach(function (g) { if (groupes[g] || menu(date, repas, g)) lignesAffichees.push([g, groupes[g] || 0]); });
    if (groupes.bebe || menu(date, repas, 'bebe')) lignesAffichees.push(['bebe', groupes.bebe || 0]);
    lignesAffichees.forEach(function (x) { bloc.appendChild(ligneMenu(date, repas, x[0], x[1])); });
    if (!tous && groupes.enfants && groupes.parents) {
      bloc.appendChild(h('button.lien.petit-lien', { onclick: function () { basculer(date, repas); } }, 'Même repas pour tous'));
    } else if (tous) {
      bloc.appendChild(h('button.lien.petit-lien', { onclick: function () { basculer(date, repas); } }, 'Séparer enfants et parents'));
    }
    return bloc;
  }

  function ligneMenu(date, repas, pour, nombre) {
    var m = menu(date, repas, pour);
    var champ = ui.entree({ value: m ? m.plat : '', list: 'plats-' + pour, placeholder: pour === 'bebe' ? 'Biberons, purée…' : 'Choisir ou écrire…',
      'aria-label': D.jourCourt(date) + ' ' + repas + ' ' + GROUPES[pour] });
    champ.addEventListener('change', function () { enregistrer(date, repas, pour, champ.value.trim()); });
    return h('div.ligne-menu' + (nombre ? '' : '.vide'),
      h('span.groupe-menu', GROUPES[pour] + (nombre ? ' · ' + nombre : '')),
      h('div.champ-menu', champ, listePlats(pour),
        h('div.outils-menu',
          h('button.icone.petit', { 'aria-label': 'Idem : comme la veille', title: 'Idem : les restes du repas précédent', onclick: function () { idem(date, repas, pour); } }, '='),
          h('button.icone.petit', { 'aria-label': 'Choisir dans les menus habituels', title: 'Menus habituels', onclick: function () { choisirPlat(date, repas, pour); } }, '📖'))));
  }

  /** Idem : le même plat que le repas précédent (midi → soir de la veille, soir → midi du même jour), pour le même groupe. */
  function idem(date, repas, pour) {
    var avant = repas === 'soir' ? [date, 'midi'] : [D.ajouterJours(date, -1), 'soir'];
    var veille = [D.ajouterJours(date, -1), repas];
    var source = [veille, avant].map(function (x) { return menu(x[0], x[1], pour) || menu(x[0], x[1], 'tous'); }).find(Boolean);
    if (!source) { u.toast('Rien à reprendre au repas d\'avant', { erreur: true }); return; }
    var plat = source.plat.replace(/^Idem : /, '');
    S.enregistrer('MENUS', { id: idMenu(date, repas, pour), date: date, repas: repas, pour: pour, plat: 'Idem : ' + plat, plat_id: source.plat_id || '' }, { message: 'Idem : ' + plat });
  }

  /* ---------- Plats à cuisiner cette semaine (la liste de la feuille papier) ---------- */

  function aPlacer(lun) { return S.table('MENUS').filter(function (m) { return m.repas === 'a_cuisiner' && m.date === lun; }); }

  function blocAPlacer(lun) {
    var dim = D.ajouterJours(lun, 6);
    var places = S.table('MENUS').filter(function (m) { return m.date >= lun && m.date <= dim && m.repas !== 'a_cuisiner' && m.plat; }).map(function (m) { return T.norm(m.plat.replace(/^Idem : /, '')); });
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
          liste.appendChild(h('button.plat', { onclick: function () { enregistrer(date, repas, pour, x.p.nom, { silencieux: true }); u.toast(x.p.nom + ' : ' + D.jourCourt(date) + ' ' + repas); f.fermer(); } },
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
