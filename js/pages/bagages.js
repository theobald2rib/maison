/**
 * Bagages : des listes types (pour chaque personne, pour le bébé, pour toute la famille, selon la situation :
 * week-end, vacances, été, ski, avion…) et, pour chaque déplacement, une liste à cocher calculée
 * (quantités selon le nombre de jours), avec qui prépare la valise de qui.
 */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  var SITUATIONS = [['weekend', 'Week-end'], ['vacances', 'Vacances'], ['ete', 'Été, plage'], ['hiver', 'Hiver'], ['ski', 'Ski'], ['avion', 'Avion'], ['grands-parents', 'Chez la famille'], ['camping', 'Camping']];
  var POUR = [['chaque', 'Chaque personne'], ['enfants', 'Chaque enfant'], ['bebe', 'Le bébé'], ['parents', 'Chaque parent'], ['famille', 'Toute la famille (une fois)']];
  var vue = u.pref('bagages_vue') || 'personne';

  function deplacement(id) { return S.table('DEPLACEMENTS').find(function (x) { return x.id === id; }); }
  function nbJours(dep) { return D.estDate(dep.du) && D.estDate(dep.au) ? Math.max(1, D.ecart(dep.du, dep.au) + 1) : 1; }

  function gensDe(dep, pour) {
    var tous = Moteur.individus(dep.personnes || 'famille', S.donnees()).map(S.personne).filter(Boolean);
    var noms = T.liste(pour);
    if (noms.length && noms.every(function (x) { return S.personne(x) && S.personne(x).role !== 'groupe'; })) return tous.filter(function (p) { return noms.indexOf(p.id) >= 0; });
    if (pour === 'enfants') return tous.filter(function (p) { return p.role === 'enfant'; });
    if (pour === 'bebe') return tous.filter(function (p) { return p.repas === 'nourrisson'; });
    if (pour === 'parents') return tous.filter(function (p) { return p.role === 'parent'; });
    return tous.filter(function (p) { return p.repas !== 'nourrisson'; });   // le bébé a sa propre liste
  }

  /** La liste du déplacement : objets des listes types qui conviennent, plus ceux ajoutés à la main, avec leur état. */
  function liste(dep) {
    var sit = T.liste(dep.situations), jours = nbJours(dep);
    var etats = {};
    S.table('BAGAGES').filter(function (b) { return b.deplacement === dep.id; }).forEach(function (b) { etats[b.id] = b; });
    var res = [];
    // Une situation qui a sa propre liste détaillée (ski, été…) remplace la liste générale « toujours / vacances »
    var compte = {};
    S.table('VALISES').forEach(function (v) { T.liste(v.situations).forEach(function (x) { compte[x] = (compte[x] || 0) + 1; }); });
    var complete = sit.some(function (x) { return x !== 'toujours' && x !== 'vacances' && compte[x] >= 30; });
    S.table('VALISES').forEach(function (v) {
      var vs = T.liste(v.situations);
      if (complete && !vs.some(function (x) { return sit.indexOf(x) >= 0 && x !== 'vacances' && compte[x] >= 30; })) return;
      if (vs.indexOf('toujours') < 0 && !vs.some(function (x) { return sit.indexOf(x) >= 0; })) return;
      var qte = +v.par_jour ? String(Math.min(+v.par_jour * jours, 40)) : (v.quantite || '');
      var cibles = v.pour === 'famille' ? [null] : gensDe(dep, v.pour);
      cibles.forEach(function (p) {
        var id = dep.id + '|' + v.id + '|' + (p ? p.id : 'famille');
        var e = etats[id] || {};
        res.push({ id: id, objet: v.objet, categorie: v.categorie || 'Divers', personne: p ? p.id : '', quantite: e.quantite || qte,
          prepare: T.oui(e.prepare), prepare_par: e.prepare_par || '', retire: T.oui(e.retire), valise: v.id });
      });
    });
    Object.keys(etats).forEach(function (k) {
      var b = etats[k];
      if (T.oui(b.ajoute)) res.push({ id: b.id, objet: b.objet, categorie: b.categorie || 'Divers', personne: b.personne || '', quantite: b.quantite || '',
        prepare: T.oui(b.prepare), prepare_par: b.prepare_par || '', retire: T.oui(b.retire), ajoute: true });
    });
    return res;
  }

  function responsableValise(dep, personne) {
    var r = S.table('BAGAGES').find(function (b) { return b.id === dep.id + '|resp|' + (personne || 'famille'); });
    return r ? r.prepare_par : '';
  }

  function progression(dep) {
    var l = liste(dep).filter(function (x) { return !x.retire; });
    return { faits: l.filter(function (x) { return x.prepare; }).length, total: l.length };
  }

  /* ---------- Liste des déplacements ---------- */

  function afficher(zone, params) {
    if (params.id && deplacement(params.id)) { afficherDeplacement(zone, deplacement(params.id)); return; }
    var auj = D.aujourdhui();
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Bagages'), h('p.sous-titre', 'Une liste à cocher par déplacement, calculée à partir de vos listes types.')),
      h('div.actions-entete', h('a.bouton.discret', { href: '#/valises' }, '📋 Listes types'), h('button.bouton.principal', { onclick: function () { editerDeplacement(null); } }, '+ Déplacement'))));

    // Déplacements de l'agenda sans liste
    S.assurerTac(auj, D.ajouterJours(auj, 60));
    var r = S.calcul(auj, D.ajouterJours(auj, 60));
    var lies = S.table('DEPLACEMENTS').map(function (x) { return x.ev_ref; });
    var aPreparer = r.occurrences.filter(function (o) { return (o.type === 'voyage' || o.type === 'longtrajet') && !o.annule && lies.indexOf(o.ref) < 0; });
    if (aPreparer.length) zone.appendChild(h('section.bloc', h('h2', '🧳 Dans l\'agenda'), aPreparer.map(function (o) {
      return h('div.idee', h('div', h('b', o.titre), h('div.meta', D.jourCourt(o.date) + (o.date_fin !== o.date ? ' au ' + D.jourCourt(o.date_fin) : ''))),
        h('button.bouton', { onclick: function () { depuisOccurrence(o); } }, 'Préparer la liste'));
    })));

    var deps = S.table('DEPLACEMENTS').slice().sort(function (a, b) { return a.du < b.du ? -1 : 1; });
    var avenir = deps.filter(function (x) { return (x.au || x.du) >= auj; }), passes = deps.filter(function (x) { return (x.au || x.du) < auj; }).reverse();
    if (!avenir.length) zone.appendChild(h('p.calme', 'Aucun déplacement prévu.'));
    zone.appendChild(h('div.domaines', avenir.map(carte)));
    if (passes.length) zone.appendChild(h('details', h('summary', 'Déplacements passés (' + passes.length + ')'), h('div.domaines', passes.slice(0, 12).map(carte))));
  }

  function carte(dep) {
    var p = progression(dep);
    return h('a.domaine.carte-lien', { href: '#/bagages?id=' + dep.id },
      h('div.tete-domaine', h('span.ic-grand', '🧳'), h('div', h('b', dep.nom), h('div.meta', D.jourCourt(dep.du) + (dep.au && dep.au !== dep.du ? ' au ' + D.jourCourt(dep.au) : '') + ' · ' + nbJours(dep) + ' jour' + (nbJours(dep) > 1 ? 's' : '') +
        (T.liste(dep.situations).length ? ' · ' + T.liste(dep.situations).map(function (s) { return (SITUATIONS.find(function (x) { return x[0] === s; }) || [s, s])[1].toLowerCase(); }).join(', ') : '')))),
      h('div.progression', h('span', { style: { width: (p.total ? p.faits / p.total * 100 : 0) + '%' } })),
      h('span.meta', p.faits + ' / ' + p.total + ' prêts'));
  }

  function devinerSituations(titre, du, au) {
    var n = T.norm(titre), s = [];
    if (/ski|neige|montagne/.test(n)) s.push('ski', 'hiver');
    if (/plage|mer|ete|piscine/.test(n)) s.push('ete');
    if (/avion|vol|aeroport/.test(n)) s.push('avion');
    if (/grands?-parents|mamie|papi|famille|cousins/.test(n)) s.push('grands-parents');
    if (/camping/.test(n)) s.push('camping');
    var jours = D.estDate(au) ? D.ecart(du, au) + 1 : 1;
    s.push(jours <= 3 ? 'weekend' : 'vacances');
    return s.filter(function (x, i) { return s.indexOf(x) === i; }).join(',');
  }

  function depuisOccurrence(o) {
    var ex = S.table('DEPLACEMENTS').find(function (x) { return x.ev_ref === o.ref; });
    if (ex) { location.hash = '#/bagages?id=' + ex.id; return; }
    var id = u.uid('dep');
    S.enregistrer('DEPLACEMENTS', { id: id, nom: o.titre, du: o.date, au: o.date_fin || o.date, situations: devinerSituations(o.titre, o.date, o.date_fin),
      personnes: o.personnes.length ? o.personnes.join(',') : 'famille', ev_ref: o.ref, notes: '', cree_le: D.aujourdhui() }, { message: 'Liste de bagages créée' });
    location.hash = '#/bagages?id=' + id;
  }

  function editerDeplacement(dep) {
    var x = Object.assign({ id: '', nom: '', du: D.aujourdhui(), au: '', situations: '', personnes: 'famille', ev_ref: '', notes: '' }, dep || {});
    ui.fiche(x.id ? x.nom : 'Nouveau déplacement', function (f) {
      var nom = ui.entree({ value: x.nom, required: true, placeholder: 'Ex. : Vacances à la mer', autofocus: !x.id });
      var du = ui.entree({ type: 'date', value: x.du, required: true }), au = ui.entree({ type: 'date', value: x.au });
      var sit = h('div.choix', SITUATIONS.map(function (s) {
        var b = h('button.puce' + (T.liste(x.situations).indexOf(s[0]) >= 0 ? '.active' : ''), { type: 'button', onclick: function () { b.classList.toggle('active'); b.dataset.touche = '1'; } }, s[1]);
        b.dataset.v = s[0];
        return b;
      }));
      nom.addEventListener('change', function () {
        if (x.id || sit.querySelector('[data-touche]')) return;
        var g = T.liste(devinerSituations(nom.value, du.value, au.value));
        Array.prototype.forEach.call(sit.children, function (b) { b.classList.toggle('active', g.indexOf(b.dataset.v) >= 0); });
      });
      var pers = ui.choixPersonnes({ multiple: true, valeur: x.personnes });
      var notes = h('textarea', { rows: 2 }, x.notes), lieu = ui.entree({ value: x.lieu || '', placeholder: 'Ex. : Quiberon' });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var id = x.id || u.uid('dep');
        S.enregistrer('DEPLACEMENTS', { id: id, nom: nom.value.trim(), du: du.value, au: au.value >= du.value ? au.value : du.value,
          situations: Array.prototype.filter.call(sit.children, function (b) { return b.classList.contains('active'); }).map(function (b) { return b.dataset.v; }).join(','),
          personnes: pers.valeur() || 'famille', lieu: lieu.value.trim(), ev_ref: x.ev_ref, notes: notes.value, cree_le: x.cree_le || D.aujourdhui() }, { message: x.id ? 'Déplacement modifié' : 'Liste de bagages créée' });
        f.fermer();
        if (!x.id) location.hash = '#/bagages?id=' + id;
      } }, ui.champ('Quoi', nom), ui.champ('Ville', lieu, 'La météo affichée sera celle de cette ville pendant le séjour.'), h('div.ligne-champs', ui.champ('Départ', du), ui.champ('Retour', au)),
        ui.champ('Type de déplacement', sit, 'Ajoute les objets des listes types correspondantes (maillots pour l\'été, gants pour le ski…).'),
        ui.champ('Qui part', pers), ui.champ('Notes', notes),
        h('div.actions', x.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('DEPLACEMENTS', x.id, { message: 'Déplacement supprimé' }); f.fermer(); location.hash = '#/bagages'; } }, 'Supprimer') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  /* ---------- Un déplacement : la liste à cocher ---------- */

  function afficherDeplacement(zone, dep) {
    var l = liste(dep), p = progression(dep);
    zone.appendChild(h('div.entete-page',
      h('div', h('h1', '🧳 ' + dep.nom), h('p.sous-titre', D.jourLong(dep.du) + (dep.au && dep.au !== dep.du ? ' au ' + D.jourLong(dep.au) : '') + ' · ' + nbJours(dep) + ' jours')),
      h('div.actions-entete', h('a.bouton.discret', { href: '#/bagages' }, '‹ Bagages'), h('button.bouton.discret', { onclick: function () { editerDeplacement(dep); } }, '✎ Modifier'),
        h('button.bouton.discret', { onclick: function () { imprimer(dep); } }, '🖨 Imprimer'), h('button.bouton.principal', { onclick: function () { ajouterObjet(dep); } }, '+ Objet'))));
    zone.appendChild(h('div.progression.grande', h('span', { style: { width: (p.total ? p.faits / p.total * 100 : 0) + '%' } })));
    zone.appendChild(h('div.filtres', h('span.meta', p.faits + ' / ' + p.total + ' prêts'), h('span.espace'),
      [['personne', 'Par personne'], ['categorie', 'Par catégorie']].map(function (x) {
        return h('button.puce' + (vue === x[0] ? '.active' : ''), { onclick: function () { vue = x[0]; u.pref('bagages_vue', vue); App.app.redessiner(); } }, x[1]);
      })));
    var actifs = l.filter(function (x) { return !x.retire; });
    var groupes = {}, ordre = [];
    actifs.forEach(function (x) {
      var k = vue === 'personne' ? (x.personne || 'famille') : x.categorie;
      if (!groupes[k]) { groupes[k] = []; ordre.push(k); }
      groupes[k].push(x);
    });
    if (vue === 'personne') {
      var rang = S.personnes().map(function (p) { return p.id; });
      ordre.sort(function (a, b) { return (a === 'famille') - (b === 'famille') || rang.indexOf(a) - rang.indexOf(b); });
    } else ordre.sort();
    var grille = h('div.courses');
    ordre.forEach(function (k) {
      var items = groupes[k].sort(function (a, b) { return a.categorie < b.categorie ? -1 : a.categorie > b.categorie ? 1 : a.objet < b.objet ? -1 : 1; });
      var faits = items.filter(function (x) { return x.prepare; }).length;
      var titre = vue === 'personne' ? (k === 'famille' ? 'Pour toute la famille' : S.nom(k)) : k;
      var entete = h('h3.tete-valise', h('span', titre + ' · ' + faits + '/' + items.length));
      if (vue === 'personne') {
        var resp = responsableValise(dep, k === 'famille' ? '' : k);
        entete.appendChild(h('div.attribution', { title: 'Qui prépare' }, S.parents().map(function (pa) {
          var actif = resp === pa.id;
          return h('button.mini' + (actif ? '.actif' : ''), { style: { '--c': pa.couleur }, title: 'Préparé par ' + pa.nom, 'aria-label': 'Valise préparée par ' + pa.nom, onclick: function () {
            S.enregistrer('BAGAGES', { id: dep.id + '|resp|' + k, deplacement: dep.id, objet: '(qui prépare)', personne: k === 'famille' ? '' : k, prepare_par: actif ? '' : pa.id },
              { message: titre + ' : ' + (actif ? 'à attribuer' : 'préparé par ' + pa.nom) });
          } }, pa.nom.charAt(0).toUpperCase());
        })));
      }
      grille.appendChild(h('section.rayon', entete, items.map(function (x) { return ligne(dep, x); })));
    });
    zone.appendChild(grille);
    var retires = l.filter(function (x) { return x.retire; });
    if (retires.length) zone.appendChild(h('details.achetes', h('summary', 'Retirés pour ce déplacement (' + retires.length + ')'), retires.map(function (x) {
      return h('div.article', h('span.nom-article', x.objet + (x.personne ? ' (' + S.nom(x.personne) + ')' : '')),
        h('button.bouton.discret', { onclick: function () { majObjet(dep, x, { retire: '' }, 'Remis dans la liste'); } }, 'Remettre'));
    })));
  }

  function majObjet(dep, x, changement, message) {
    S.enregistrer('BAGAGES', Object.assign({ id: x.id, deplacement: dep.id, objet: x.objet, personne: x.personne, categorie: x.categorie, ajoute: x.ajoute ? 'oui' : '' }, changement), { message: message || false });
  }

  function ligne(dep, x) {
    return h('div.article' + (x.prepare ? '.fait' : ''),
      h('button.coche', { 'aria-label': x.prepare ? 'Pas encore prêt' : 'Prêt', onclick: function () {
        majObjet(dep, x, { prepare: x.prepare ? '' : 'oui', prepare_par: x.prepare ? '' : S.moi(), prepare_le: x.prepare ? '' : u.maintenant() }, false);
      } }, x.prepare ? '✓' : ''),
      h('span.nom-article', { onclick: function () { editerObjet(dep, x); } }, x.objet, x.quantite ? h('span.qte', ' × ' + x.quantite) : null,
        vue === 'categorie' && x.personne ? h('span.details-article', S.nom(x.personne)) : vue === 'personne' ? h('span.details-article', x.categorie) : null),
      h('button.icone.petit', { 'aria-label': 'Modifier ' + x.objet, onclick: function () { editerObjet(dep, x); } }, '✎'),
      x.prepare && x.prepare_par ? ui.pastille(x.prepare_par, { petite: true }) : null);
  }

  function editerObjet(dep, x) {
    ui.fiche(x.objet, function (f) {
      var qte = ui.entree({ value: x.quantite || '' });
      return h('form.pile', { onsubmit: function (e) { e.preventDefault(); majObjet(dep, x, { quantite: qte.value.trim() }, 'Quantité modifiée'); f.fermer(); } },
        ui.champ('Quantité pour ce déplacement', qte),
        h('div.actions', h('button.bouton.danger', { type: 'button', onclick: function () {
          if (x.ajoute) S.supprimer('BAGAGES', x.id, { message: 'Objet supprimé' }); else majObjet(dep, x, { retire: 'oui' }, 'Retiré pour ce déplacement');
          f.fermer();
        } }, x.ajoute ? '🗑 Supprimer' : 'Pas pour ce déplacement'), h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  function ajouterObjet(dep) {
    ui.fiche('Ajouter à la liste', function (f) {
      var objet = ui.entree({ required: true, autofocus: true, placeholder: 'Ex. : Vélo de Jeanne, guitare…' });
      var qte = ui.entree({ placeholder: '1' });
      var pers = ui.choixPersonnes({ valeur: '', avecVide: true, libelleVide: 'Toute la famille', roles: ['parent', 'enfant'] });
      var cat = ui.entree({ value: 'Divers', list: 'categories-valises' });
      var cats = S.table('VALISES').map(function (v) { return v.categorie; }).filter(function (c, i, a) { return c && a.indexOf(c) === i; });
      var garder = h('input', { type: 'checkbox' });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var o = objet.value.trim(); if (!o) return;
        S.enregistrer('BAGAGES', { id: u.uid('bg'), deplacement: dep.id, objet: o, personne: pers.valeur(), categorie: cat.value.trim() || 'Divers', quantite: qte.value.trim(), ajoute: 'oui' }, { message: 'Ajouté' });
        if (garder.checked) S.enregistrer('VALISES', { id: u.uid('v-'), objet: o, categorie: cat.value.trim() || 'Divers', pour: pers.valeur() ? 'chaque' : 'famille', quantite: qte.value.trim(), par_jour: '',
          situations: dep.situations || 'toujours', notes: '' }, { message: false });
        f.fermer();
      } }, ui.champ('Objet', objet), h('div.ligne-champs', ui.champ('Quantité', qte), ui.champ('Catégorie', cat)), h('datalist#categories-valises', cats.map(function (c) { return h('option', { value: c }); })),
        ui.champ('Pour qui', pers), h('label.case', garder, ' L\'ajouter aussi aux listes types (pour les prochains déplacements de ce type)'),
        h('button.bouton.principal', { type: 'submit' }, 'Ajouter'));
    });
  }

  function imprimer(dep) {
    var l = liste(dep).filter(function (x) { return !x.retire; });
    var groupes = {};
    l.forEach(function (x) { var k = x.personne ? S.nom(x.personne) : 'Toute la famille'; (groupes[k] = groupes[k] || []).push(x); });
    var z = h('div.imp-page', h('div.imp-titre', 'Bagages : ' + dep.nom + ' (' + D.jourCourt(dep.du) + (dep.au && dep.au !== dep.du ? ' au ' + D.jourCourt(dep.au) : '') + ')'),
      h('div.imp-courses', Object.keys(groupes).map(function (k) {
        return h('div.imp-rayon', h('b', k), groupes[k].map(function (x) { return h('div', (x.prepare ? '☑ ' : '☐ ') + x.objet + (x.quantite ? ' × ' + x.quantite : '')); }));
      })));
    App.pages.impression.page(z);
  }

  /* ---------- Listes types ---------- */

  var vueTypes = u.pref('valises_vue') || 'situation', filtreSit = '';

  /** Les personnes concernées par un objet type (mêmes règles que pour un déplacement). */
  function concernes(v) {
    var tous = S.personnes(function (p) { return p.role === 'parent' || p.role === 'enfant'; });
    if (v.pour === 'famille') return [];
    if (v.pour === 'enfants') return tous.filter(function (p) { return p.role === 'enfant'; });
    if (v.pour === 'bebe') return tous.filter(function (p) { return p.repas === 'nourrisson'; });
    if (v.pour === 'parents') return tous.filter(function (p) { return p.role === 'parent'; });
    return tous.filter(function (p) { return p.repas !== 'nourrisson'; });
  }

  function ligneValise(v, detail) {
    var pour = (POUR.find(function (p) { return p[0] === v.pour; }) || ['', T.liste(v.pour).map(function (x) { return S.nom(x); }).join(', ')])[1];
    var sit = T.liste(v.situations).map(function (x) { return x === 'toujours' ? 'toujours' : (SITUATIONS.find(function (y) { return y[0] === x; }) || [x, x])[1].toLowerCase(); }).join(', ');
    var infos = { situation: [v.categorie, pour], personne: [v.categorie, sit], categorie: [pour, sit] }[detail];
    return h('div.produit', { onclick: function () { editerValise(v); } },
      h('div', h('b', v.objet), h('div.meta', infos.concat([+v.par_jour ? v.par_jour + ' par jour' : v.quantite ? '× ' + v.quantite : '']).filter(function (x, i, a) { return x && a.findIndex(function (y) { return String(y).toLowerCase() === String(x).toLowerCase(); }) === i; }).join(' · '))), h('span.fleche', '›'));
  }

  function afficherValises(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Listes types'), h('p.sous-titre', 'Ce qu\'on emporte d\'habitude. « Toujours » vaut pour tous les déplacements.')),
      h('div.actions-entete', h('a.bouton.discret', { href: '#/bagages' }, '‹ Bagages'), h('button.bouton', { onclick: collerListe }, '📋 Coller une liste'), h('button.bouton.principal', { onclick: function () { editerValise(null); } }, '+ Objet'))));
    var vues = h('div.filtres.vues');
    [['situation', 'Par situation'], ['personne', 'Par personne'], ['categorie', 'Par catégorie']].forEach(function (x) {
      vues.appendChild(h('button.puce' + (vueTypes === x[0] ? '.active' : ''), { onclick: function () { vueTypes = x[0]; u.pref('valises_vue', vueTypes); App.app.redessiner(); } }, x[1]));
    });
    zone.appendChild(vues);
    // Filtre par situation : « Ski » montre le toujours + le ski, comme pour un vrai départ
    if (vueTypes !== 'situation') {
      var sits = h('div.filtres');
      [['', 'Toutes situations']].concat(SITUATIONS).forEach(function (x) {
        sits.appendChild(h('button.puce' + (filtreSit === x[0] ? '.active' : ''), { onclick: function () { filtreSit = x[0]; App.app.redessiner(); } }, x[1]));
      });
      zone.appendChild(sits);
    }
    var tous = S.table('VALISES').filter(function (v) {
      if (vueTypes === 'situation' || !filtreSit) return true;
      var l = T.liste(v.situations);
      return l.indexOf('toujours') >= 0 || l.indexOf(filtreSit) >= 0;
    });
    function bloc(titre, items, detail) {
      if (!items.length) return;
      zone.appendChild(h('section.bloc', h('h2', titre, h('span.compte', items.length)),
        items.slice().sort(function (a, b) { return a.categorie < b.categorie ? -1 : a.categorie > b.categorie ? 1 : a.objet < b.objet ? -1 : 1; }).map(function (v) { return ligneValise(v, detail); })));
    }
    if (vueTypes === 'personne') {
      S.personnes(function (p) { return p.role === 'parent' || p.role === 'enfant'; }).forEach(function (p) {
        bloc(p.nom, tous.filter(function (v) { return concernes(v).some(function (x) { return x.id === p.id; }); }), 'personne');
      });
      bloc('Toute la famille (une fois)', tous.filter(function (v) { return v.pour === 'famille'; }), 'personne');
    } else if (vueTypes === 'categorie') {
      tous.map(function (v) { return v.categorie || 'Divers'; }).filter(function (c, i, a) { return a.indexOf(c) === i; }).sort().forEach(function (c) {
        bloc(c, tous.filter(function (v) { return (v.categorie || 'Divers') === c; }), 'categorie');
      });
    } else {
      [['toujours', 'Toujours']].concat(SITUATIONS).forEach(function (g) {
        bloc(g[1], tous.filter(function (v) { return T.liste(v.situations)[0] === g[0] || (g[0] !== 'toujours' && T.liste(v.situations).indexOf(g[0]) === 0); }), 'situation');
      });
    }
    ui.plierBlocs(zone, 'valises|' + vueTypes);
  }

  /* ---------- Coller une liste écrite ailleurs (notes du téléphone) ---------- */

  /** Devine à qui est destiné un titre de section : « PHILOMÈNE : », « AC : », « PDA : », « MAG : ». */
  function personnesDuTitre(titre) {
    var n = T.norm(titre).replace(/[^a-z ]/g, ' ').trim(), gens = S.personnes(function (p) { return p.role !== 'groupe'; });
    var une = gens.find(function (p) { var pn = T.norm(p.nom); return n === pn || n === pn.slice(0, Math.max(3, n.length)) && n.length >= 3; });
    if (une) return une.id;
    var parInit = function (l) { var g = gens.filter(function (p) { return T.norm(p.initiales || p.nom.charAt(0)) === l; }); return g.length === 1 ? g[0].id : ''; };
    if (/^[a-z]{1,3}$/.test(n)) {
      var x = parInit(n); if (x) return x;
      var ids = n.split('').map(parInit);
      if (ids.every(Boolean)) return ids.join(',');
    }
    return '';
  }

  function lireListe(texte) {
    var cat = 'Divers', pour = 'famille', res = [];
    String(texte || '').split('\n').forEach(function (brut) {
      var l = brut.replace(/^[\s>•\-*–]+/, '').trim();
      if (!l) return;
      var titre = l.match(/^(.{2,40}?)\s*:\s*$/);
      if (titre) { cat = titre[1].replace(/^./, function (c) { return c.toUpperCase(); }); pour = personnesDuTitre(titre[1]) || 'famille'; if (pour !== 'famille') cat = S.nom(pour.split(',')[0]) && pour.indexOf(',') < 0 ? S.nom(pour) : cat; return; }
      var notes = [];
      if (/!!/.test(l)) notes.push('Important');
      if (/\?\?/.test(l)) notes.push('À confirmer');
      l = l.replace(/\s*[!?]{2,}\s*/g, ' ').trim();
      // « Lunettes piscine PD », « Pot A » : les initiales en fin de ligne désignent les enfants
      var pourLigne = pour, fin = l.match(/\s([A-Z]{1,3})$/);
      if (fin && new Set(fin[1].split('')).size === fin[1].length) {
        var qui = personnesDuTitre(fin[1]);
        if (qui) { pourLigne = qui; l = l.slice(0, -fin[0].length).trim(); }
      }
      if ((l.match(/[A-ZÀ-Ý]/g) || []).length > l.replace(/[^A-Za-zÀ-ÿ]/g, '').length * 0.6) l = l.charAt(0) + l.slice(1).toLowerCase();   // ligne en MAJUSCULES
      var q = l.match(/^(\d+)\s+(.*)$/);
      res.push({ objet: (q ? q[2] : l).replace(/^./, function (c) { return c.toUpperCase(); }), quantite: q ? q[1] : '', categorie: cat, pour: pourLigne, notes: notes.join(', ') });
    });
    return res;
  }

  function collerListe() {
    ui.fiche('Coller une liste', function (f) {
      var zoneTexte = h('textarea', { rows: 10, placeholder: 'Collez votre liste, par exemple :\nSac piscine :\nBrassards\nCrème solaire\n\nPHILOMÈNE :\n2 shorts\nGilet marine' });
      var sit = ui.liste(SITUATIONS, 'ete');
      var apercu = h('p.meta');
      zoneTexte.addEventListener('input', u.debounce(function () {
        var l = lireListe(zoneTexte.value), cats = {};
        l.forEach(function (x) { cats[x.categorie] = (cats[x.categorie] || 0) + 1; });
        apercu.textContent = l.length ? l.length + ' objets : ' + Object.keys(cats).map(function (k) { return k + ' (' + cats[k] + ')'; }).join(', ') : '';
      }, 300));
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var l = lireListe(zoneTexte.value);
        if (!l.length) return;
        l.forEach(function (x) { S.enregistrer('VALISES', Object.assign({ id: u.uid('v'), par_jour: '', situations: sit.value }, x), { message: false }); });
        u.toast(l.length + ' objets ajoutés à la liste « ' + (SITUATIONS.find(function (x) { return x[0] === sit.value; }) || ['', sit.value])[1] + ' »');
        f.fermer(); App.app.redessiner();
      } },
        h('p.aide', 'Une ligne par objet. Une ligne qui finit par « : » ouvre une section (un sac, ou le prénom d\'un enfant : « PHILOMÈNE : », « AC : », « PDA : »). « !! » marque un objet important, « ?? » un objet à confirmer.'),
        ui.champ('Pour quel type de départ', sit), zoneTexte, apercu,
        h('button.bouton.principal', { type: 'submit' }, 'Ajouter à la liste type'));
    });
  }

  function editerValise(val) {
    var v = Object.assign({ id: '', objet: '', categorie: 'Divers', pour: 'chaque', quantite: '1', par_jour: '', situations: 'toujours', notes: '' }, val || {});
    ui.fiche(v.id ? v.objet : 'Nouvel objet type', function (f) {
      var objet = ui.entree({ value: v.objet, required: true, autofocus: !v.id }), cat = ui.entree({ value: v.categorie });
      var pour = ui.liste(POUR, v.pour), qte = ui.entree({ value: v.quantite }), pj = ui.entree({ type: 'number', min: 0, max: 20, value: v.par_jour, placeholder: 'Ex. : 1' });
      var sit = h('div.choix', [['toujours', 'Toujours']].concat(SITUATIONS).map(function (s) {
        var b = h('button.puce' + (T.liste(v.situations).indexOf(s[0]) >= 0 ? '.active' : ''), { type: 'button', onclick: function () { b.classList.toggle('active'); } }, s[1]);
        b.dataset.v = s[0];
        return b;
      }));
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var situations = Array.prototype.filter.call(sit.children, function (b) { return b.classList.contains('active'); }).map(function (b) { return b.dataset.v; }).join(',') || 'toujours';
        S.enregistrer('VALISES', { id: v.id || u.uid('v-'), objet: objet.value.trim(), categorie: cat.value.trim(), pour: pour.value, quantite: qte.value.trim(), par_jour: pj.value, situations: situations, notes: v.notes });
        f.fermer();
      } }, h('div.ligne-champs', ui.champ('Objet', objet), ui.champ('Catégorie', cat)), ui.champ('Pour', pour),
        h('div.ligne-champs', ui.champ('Quantité', qte), ui.champ('Ou par jour', pj, 'Ex. : 6 couches par jour.')), ui.champ('Quand l\'emporter', sit),
        h('div.actions', v.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('VALISES', v.id); f.fermer(); } }, 'Supprimer') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  App.pages.bagages = { editerDeplacement: editerDeplacement, titre: 'Bagages', afficher: afficher, parent: 'plus', depuisOccurrence: depuisOccurrence, progression: progression };
  App.pages.valises = { titre: 'Listes types', afficher: afficherValises, parent: 'plus', lireListe: lireListe };
})(window.App);
