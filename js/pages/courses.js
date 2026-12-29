/**
 * Courses : liste partagée, grosses courses (drive) ou petites courses (dépannage), urgence,
 * produits habituels avec rythme d'achat appris, préparation de la commande au drive.
 */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  var RAYONS = [
    ['Fruits et légumes', 'pomme, poire, banane, orange, clémentine, citron, kiwi, raisin, fraise, salade, tomate, carotte, courgette, poireau, pomme de terre, oignon, ail, échalote, brocoli, chou, haricot, champignon, avocat, concombre, poivron, légume, fruit, persil, épinard, potiron, butternut'],
    ['Crèmerie', 'lait, beurre, yaourt, yaourts, crème, fromage, emmental, gruyère, comté, mozzarella, parmesan, oeuf, oeufs, œufs, petit suisse, béchamel'],
    ['Boucherie et poisson', 'viande, poulet, steak, jambon, saucisse, saucisses, merguez, lardons, dinde, boeuf, bœuf, porc, veau, agneau, poisson, saumon, cabillaud, thon, crevettes, knacki'],
    ['Épicerie', 'pâtes, riz, farine, sucre, sel, poivre, huile, vinaigre, moutarde, ketchup, mayonnaise, conserve, coulis, sauce, semoule, lentilles, pois chiches, céréales, confiture, chocolat, café, thé, biscuit, biscuits, gâteau, gâteaux, miel, épices, curry, bouillon, chips, compote, compotes, maïs, lait de coco, nouilles, pâte brisée, pâte à pizza, lasagnes, petits pois'],
    ['Boulangerie', 'pain, baguette, brioche, pain de mie, croissant, biscotte'],
    ['Surgelés', 'surgelé, surgelés, glace, glaces, frites, pizza surgelée, poisson pané'],
    ['Boissons', 'eau, jus, sirop, bière, vin, soda'],
    ['Bébé', 'couches, couche, lingettes, liniment, petits pots, lait infantile, sérum, biberon, tétine'],
    ['Hygiène', 'shampoing, gel douche, savon, dentifrice, brosse à dents, coton, mouchoirs, papier toilette, déodorant, crème solaire, pansement'],
    ['Entretien', 'lessive, liquide vaisselle, éponge, sac poubelle, sacs poubelle, essuie-tout, javel, nettoyant, pastilles lave-vaisselle, tablettes, adoucissant'],
    ['Divers', '']
  ];
  var URGENCES = [['urgent', '🔥 Urgent'], ['', 'Normal'], ['plus_tard', 'Quand on peut']];
  var LISTES = { grosses: '🛒 Grosses courses', petites: '🥖 Petites courses', drive: '🚗 Drive' };
  var ICONES_LISTE = { grosses: '🛒', petites: '🥖', drive: '🚗' };
  var SUIVANTE = { grosses: 'drive', drive: 'petites', petites: 'grosses' };
  var CHOIX_LISTES = [['grosses', LISTES.grosses], ['drive', LISTES.drive], ['petites', LISTES.petites]];
  var onglet = u.pref('onglet_courses') || 'tout';

  var optionsVues = false;

  /* ---------- Produits habituels et rythme d'achat ---------- */

  function produitPour(nom) {
    var n = T.norm(nom);
    return S.table('PRODUITS').find(function (p) { return T.norm(p.nom) === n; }) || null;
  }

  function rayonDe(article) {
    var p = produitPour(article);
    if (p && p.rayon) return p.rayon;
    var n = T.norm(article);
    var appris = S.table('COURSES').filter(function (c) { return T.norm(c.article) === n && c.rayon; }).pop();
    if (appris) return appris.rayon;
    var trouve = RAYONS.find(function (r) { return T.liste(r[1]).some(function (m) { return (' ' + n + ' ').indexOf(' ' + T.norm(m)) >= 0; }); });
    return trouve ? trouve[0] : 'Divers';
  }

  /** Dates d'achat d'un produit (ou d'un article de même nom), du plus ancien au plus récent. */
  function achats(nom, produitId) {
    var n = T.norm(nom);
    return S.table('COURSES').filter(function (c) { return T.oui(c.achete) && c.achete_le && (c.produit_id === produitId && produitId || T.norm(c.article) === n); })
      .map(function (c) { return String(c.achete_le).slice(0, 10); }).sort().filter(function (d, i, a) { return a.indexOf(d) === i; });
  }

  /** Fréquence en jours : celle saisie, sinon celle apprise des achats passés (au moins 3 achats). */
  function rythme(p) {
    var a = achats(p.nom, p.id);
    var dernier = a.length ? a[a.length - 1] : '';
    var appris = null;
    if (a.length >= 3) {
      var ecarts = [];
      for (var i = 1; i < a.length; i++) ecarts.push(D.ecart(a[i - 1], a[i]));
      ecarts.sort(function (x, y) { return x - y; });
      appris = ecarts[Math.floor(ecarts.length / 2)];
    }
    var freq = +p.frequence || appris || 0;
    return { frequence: freq, apprise: !+p.frequence && !!appris, dernier: dernier,
             prochain: dernier && freq ? D.ajouterJours(dernier, freq) : '' };
  }

  function surLaListe(nom) {
    var n = T.norm(nom);
    return S.table('COURSES').some(function (c) { return !T.oui(c.achete) && T.norm(c.article) === n; });
  }

  /** Produits habituels à racheter dans les 2 jours (ou déjà en retard), absents de la liste. */
  function aRacheter() {
    var limite = D.ajouterJours(D.aujourdhui(), 2);
    return S.table('PRODUITS').map(function (p) { return { p: p, r: rythme(p) }; })
      .filter(function (x) { return x.r.prochain && x.r.prochain <= limite && !surLaListe(x.p.nom); })
      .sort(function (a, b) { return a.r.prochain < b.r.prochain ? -1 : 1; });
  }

  /* ---------- Ajout ---------- */

  /** « lait, couches x2, pain ! » : plusieurs articles, quantité « x2 », urgence avec « ! ». options : { liste, urgence } */
  function ajouter(texte, options) {
    options = options || {};
    var n = 0;
    String(texte || '').split(/[,\n;]/).map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (brut) {
      var urgent = /!\s*$/.test(brut);
      brut = brut.replace(/!+\s*$/, '').trim();
      var m = brut.match(/^(.*?)\s*(?:x\s?(\d+)|(\d+)\s?x)$/i);
      var article = (m ? m[1] : brut).trim();
      if (!article) return;
      article = article.charAt(0).toUpperCase() + article.slice(1);
      var p = produitPour(article);
      if (p) article = p.nom;
      var ex = S.table('COURSES').find(function (c) { return !T.oui(c.achete) && T.norm(c.article) === T.norm(article); });
      var urgence = urgent ? 'urgent' : (options.urgence || '');
      if (ex) {
        if (urgence === 'urgent' && ex.urgence !== 'urgent') S.enregistrer('COURSES', { id: ex.id, urgence: 'urgent' }, { message: false });
        return;
      }
      S.enregistrer('COURSES', {
        id: u.uid('c'), article: article, rayon: rayonDe(article), quantite: (m ? (m[2] || m[3]) : '') || (p ? p.quantite : ''),
        liste: options.liste || (p && p.liste) || (urgence === 'urgent' ? 'petites' : 'grosses'), urgence: urgence, produit_id: p ? p.id : '',
        ajoute_par: S.moi(), ajoute_le: D.aujourdhui(), achete: '', dans_panier: ''
      }, { message: false });
      n++;
    });
    if (n) {
      var ajoutes = S.table('COURSES').slice(-n).map(function (c) { return c.id; });
      u.toast(n > 1 ? n + ' articles ajoutés' : 'Ajouté à la liste', { annuler: function () { ajoutes.forEach(function (id) { S.supprimer('COURSES', id, { message: false }); }); } });
    }
    return n;
  }

  function listeConnue() {
    var dl = h('datalist#articles-connus'), vus = {};
    S.table('PRODUITS').map(function (p) { return p.nom; }).concat(S.table('COURSES').map(function (c) { return c.article; })).forEach(function (a) {
      var k = T.norm(a); if (k && !vus[k]) { vus[k] = 1; dl.appendChild(h('option', { value: a })); }
    });
    return dl;
  }

  function frequents() {
    var compte = {}, noms = {};
    S.table('COURSES').forEach(function (c) { var k = T.norm(c.article); compte[k] = (compte[k] || 0) + 1; noms[k] = c.article; });
    return Object.keys(compte).filter(function (k) { return !surLaListe(noms[k]) && !produitPour(noms[k]); })
      .sort(function (a, b) { return compte[b] - compte[a]; }).slice(0, 10).map(function (k) { return noms[k]; });
  }

  /* ---------- Page ---------- */

  function afficher(zone) {
    var restants = S.table('COURSES').filter(function (c) { return !T.oui(c.achete); });
    var urgents = restants.filter(function (c) { return c.urgence === 'urgent'; });
    var auDrive = restants.filter(function (c) { return c.liste === 'drive'; });
    zone.appendChild(h('div.entete-page',
      h('div', h('h1', 'Courses'), h('p.sous-titre', restants.length ? restants.length + ' article' + (restants.length > 1 ? 's' : '') + ' à acheter' + (urgents.length ? ', dont ' + urgents.length + ' urgent' + (urgents.length > 1 ? 's' : '') : '') : 'La liste est vide')),
      h('div.actions-entete',
        h('a.bouton.discret', { href: '#/produits' }, '📦 Produits habituels'),
        h('button.bouton.discret', { onclick: function () { App.pages.impression.courses(onglet === 'tout' ? '' : onglet); } }, '🖨 Imprimer'),
        h('button.bouton.principal', { onclick: commandeDrive, disabled: !auDrive.length }, '🚗 Commande drive (' + auDrive.length + ')'))));

    var achats = App.pages.paspresse.liste().filter(function (x) { return x.genre === 'achat'; }).length;
    if (achats) zone.appendChild(h('a.lien-placer', { href: '#/paspresse' }, '🛍 ' + achats + ' achat' + (achats > 1 ? 's' : '') + ' particulier' + (achats > 1 ? 's' : '') + ', pas pressé' + (achats > 1 ? 's' : '') + ' ›'));
    var urgence = '', liste = '';
    var champ = ui.entree({ placeholder: 'lait, couches x2, pain !  (« ! » = urgent)', list: 'articles-connus', 'aria-label': 'Ajouter des articles' });
    var choixListe = h('div.segments.petit-seg', [['', 'Auto'], ['grosses', '🛒 Grosses'], ['drive', '🚗 Drive'], ['petites', '🥖 Petites']].map(function (x, i) {
      return h('button' + (i === 0 ? '.actif' : ''), { type: 'button', onclick: function (e) { liste = x[0]; Array.prototype.forEach.call(e.target.parentNode.children, function (b) { b.classList.toggle('actif', b === e.target); }); } }, x[1]);
    }));
    var choixUrgence = h('div.segments.petit-seg', URGENCES.map(function (x) {
      return h('button' + (x[0] === '' ? '.actif' : ''), { type: 'button', onclick: function (e) { urgence = x[0]; Array.prototype.forEach.call(e.target.parentNode.children, function (b) { b.classList.toggle('actif', b === e.target); }); } }, x[1]);
    }));
    // Les options n'apparaissent qu'en écrivant : le rayon et le magasin sont devinés
    var form = h('form.ajout-courses', { onsubmit: function (e) { e.preventDefault(); if (ajouter(champ.value, { liste: liste, urgence: urgence })) { champ.value = ''; optionsVues = false; form.classList.remove('ecrit'); } } },
      h('div.ajout-court.grand', champ, h('button.bouton.principal', { type: 'submit' }, 'Ajouter'), listeConnue()),
      h('div.options-ajout', choixListe, choixUrgence));
    form.classList.toggle('ecrit', optionsVues);
    champ.addEventListener('input', function () { optionsVues = !!champ.value.trim(); form.classList.toggle('ecrit', optionsVues); });
    zone.appendChild(form);

    var bientot = aRacheter();
    if (bientot.length) {
      zone.appendChild(h('div.frequents.a-racheter', h('span.meta', '⏰ À racheter bientôt : '), bientot.slice(0, 12).map(function (x) {
        return h('button.puce', { title: 'Tous les ' + x.r.frequence + ' jours' + (x.r.apprise ? ' (appris)' : '') + ', dernier achat ' + D.jourCourt(x.r.dernier),
          onclick: function () { ajouter(x.p.nom); } }, '+ ' + x.p.nom);
      }), h('button.puce', { onclick: function () { ajouter(bientot.map(function (x) { return x.p.nom; }).join(',')); } }, 'Tout ajouter')));
    }
    var freq = frequents();
    if (freq.length) zone.appendChild(h('div.frequents', h('span.meta', 'Souvent : '), freq.map(function (a) { return h('button.puce', { onclick: function () { ajouter(a); } }, '+ ' + a); })));

    zone.appendChild(h('div.filtres', [['tout', 'Tout'], ['grosses', LISTES.grosses], ['drive', LISTES.drive], ['petites', LISTES.petites]].map(function (x) {
      var nb = x[0] === 'tout' ? restants.length : restants.filter(function (c) { return (c.liste || 'grosses') === x[0]; }).length;
      return h('button.puce' + (onglet === x[0] ? '.active' : ''), { onclick: function () { onglet = x[0]; u.pref('onglet_courses', onglet); App.app.redessiner(); } }, x[1] + ' (' + nb + ')');
    })));

    var visibles = restants.filter(function (c) { return onglet === 'tout' || (c.liste || 'grosses') === onglet; });
    var urg = visibles.filter(function (c) { return c.urgence === 'urgent'; });
    if (urg.length) zone.appendChild(h('section.rayon.urgents', h('h3', '🔥 Urgent'), urg.map(ligne)));
    var parRayon = {};
    visibles.filter(function (c) { return c.urgence !== 'urgent'; }).forEach(function (c) { (parRayon[c.rayon || 'Divers'] = parRayon[c.rayon || 'Divers'] || []).push(c); });
    var ordre = RAYONS.map(function (r) { return r[0]; });
    var grille = h('div.courses');
    Object.keys(parRayon).sort(function (a, b) { return (ordre.indexOf(a) + 1 || 99) - (ordre.indexOf(b) + 1 || 99); }).forEach(function (r) {
      grille.appendChild(h('section.rayon', h('h3', r), parRayon[r].sort(function (a, b) { return (a.urgence === 'plus_tard') - (b.urgence === 'plus_tard'); }).map(ligne)));
    });
    zone.appendChild(grille);
    zone.appendChild(blocOuverts());
    var recents = S.table('COURSES').filter(function (c) { return T.oui(c.achete) && c.achete_le >= D.ajouterJours(D.aujourdhui(), -3); })
      .sort(function (a, b) { return a.achete_le < b.achete_le ? 1 : -1; });
    if (recents.length) zone.appendChild(h('details.achetes', h('summary', 'Achetés récemment (' + recents.length + ')'), recents.map(ligne)));
  }

  function ligne(c) {
    var achete = T.oui(c.achete);
    return h('div.article' + (achete ? '.fait' : '') + (c.urgence === 'urgent' ? '.urgent' : '') + (c.urgence === 'plus_tard' ? '.plus-tard' : ''),
      h('button.coche', { 'aria-label': achete ? 'Remettre sur la liste' : 'Acheté', onclick: function () {
        S.enregistrer('COURSES', { id: c.id, achete: achete ? '' : 'oui', achete_le: achete ? '' : u.maintenant(), achete_par: achete ? '' : S.moi(), dans_panier: '' }, { message: achete ? 'Remis sur la liste' : 'Acheté' });
      } }, achete ? '✓' : ''),
      h('span.nom-article', { onclick: function () { editer(c); } }, c.article, c.quantite ? h('span.qte', ' × ' + c.quantite) : null,
        c.urgence === 'plus_tard' ? h('span.meta', ' · quand on peut') : null,
        c.details ? h('span.details-article', c.details) : null,
        achete && (c.achete_par || c.achete_le) ? h('span.details-article', 'Acheté' + (c.achete_par ? ' par ' + S.nom(c.achete_par) : '') + (c.achete_le ? ', ' + D.jourCourt(c.achete_le.slice(0, 10)) + (c.achete_le.length > 10 ? ' à ' + c.achete_le.slice(11, 16).replace(':', ' h ') : '') : '')) : null),
      h('button.icone.petit', { title: LISTES[c.liste || 'grosses'] + ' (toucher pour changer)', 'aria-label': 'Changer de liste',
        onclick: function () { var n = SUIVANTE[c.liste || 'grosses']; S.enregistrer('COURSES', { id: c.id, liste: n }, { message: 'Passé en ' + LISTES[n].slice(3).toLowerCase() }); } },
        ICONES_LISTE[c.liste || 'grosses']),
      h('button.icone.petit', { 'aria-label': 'Modifier ' + c.article, title: 'Quantité, détails, supprimer', onclick: function () { editer(c); } }, '✎'),
      ui.pastille(achete ? c.achete_par : c.ajoute_par, { petite: true }));
  }

  function editer(c) {
    ui.fiche(c.article, function (f) {
      var art = ui.entree({ value: c.article }), qte = ui.entree({ value: c.quantite || '', placeholder: 'Ex. : 2, 1 kg, 6' });
      function pas(n) {
        var m = String(qte.value).match(/^(\d+)(.*)$/);
        var v = Math.max(1, (m ? +m[1] : (qte.value ? 1 : 0)) + n);
        qte.value = v + (m ? m[2] : '');
      }
      var details = ui.entree({ value: c.details || '', placeholder: 'Marque, taille, « le bio », « sans gluten »…' });
      var rayon = ui.liste(RAYONS.map(function (r) { return r[0]; }), c.rayon || 'Divers');
      var liste = ui.liste(CHOIX_LISTES, c.liste || 'grosses');
      var urg = ui.liste(URGENCES, c.urgence || '');
      var p = produitPour(c.article);
      var garder = h('input', { type: 'checkbox', checked: !!p, disabled: !!p });
      var infos = ['Ajouté' + (c.ajoute_par ? ' par ' + S.nom(c.ajoute_par) : '') + (c.ajoute_le ? ' le ' + D.jourCourt(c.ajoute_le.slice(0, 10)) : '')];
      if (T.oui(c.achete)) infos.push('Acheté' + (c.achete_par ? ' par ' + S.nom(c.achete_par) : '') + (c.achete_le ? ' le ' + D.jourCourt(c.achete_le.slice(0, 10)) : ''));
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var ligne = { id: c.id, article: art.value.trim(), details: details.value.trim(), quantite: qte.value.trim(), rayon: rayon.value, liste: liste.value, urgence: urg.value };
        if (garder.checked && !p) {
          var id = u.uid('pr-');
          S.enregistrer('PRODUITS', { id: id, nom: ligne.article, rayon: ligne.rayon, liste: ligne.liste, quantite: ligne.quantite, frequence: '', drive: '', notes: ligne.details }, { message: false });
          ligne.produit_id = id;
        }
        S.enregistrer('COURSES', ligne, { message: 'Article modifié' });
        f.fermer();
      } }, h('p.meta', infos.join(' · ')),
        ui.champ('Article', art),
        ui.champ('Quantité', h('div.quantite', h('button.bouton.icone', { type: 'button', 'aria-label': 'Moins', onclick: function () { pas(-1); } }, '−'), qte,
          h('button.bouton.icone', { type: 'button', 'aria-label': 'Plus', onclick: function () { pas(1); } }, '+'))),
        ui.champ('Détails', details),
        h('div.ligne-champs', ui.champ('Rayon', rayon), ui.champ('Liste', liste), ui.champ('Urgence', urg)),
        h('label.case', garder, p ? ' Fait partie des produits habituels' : ' Garder dans les produits habituels'),
        h('div.actions', h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('COURSES', c.id, { message: c.article + ' retiré de la liste' }); f.fermer(); } }, '🗑 Supprimer de la liste'),
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  /* ---------- Produits ouverts ---------- */

  function etatOuverts() { var a = D.aujourdhui(); return S.calcul(a, a).ouverts; }

  function blocOuverts() {
    var liste = etatOuverts();
    return h('section.bloc.ouverts', h('h2', '📦 Produits ouverts', h('button.bouton.discret.petit-bouton', { onclick: function () { ouvrir(null); } }, '+ J\'ouvre un produit')),
      liste.length ? liste.map(ligneOuvert) : h('p.calme', 'Notez ici la boîte de lait infantile ou le flacon que vous ouvrez : l\'outil prévient quand il faut le jeter.'));
  }

  function ligneOuvert(o) {
    var cls = o.reste === null ? '' : o.reste < 0 ? '.perime' : o.reste <= 2 ? '.bientot' : '';
    return h('div.ouvert' + cls,
      h('div', h('b', o.nom), h('div.meta', 'Ouvert le ' + D.jourCourt(o.ouvert_le) + (o.source.ouvert_par ? ' par ' + S.nom(o.source.ouvert_par) : '') +
        (o.jeter ? ' · à jeter le ' + D.jourCourt(o.jeter) : ''))),
      o.reste !== null ? h('span.statut' + (o.reste < 0 ? '.en_retard' : o.reste <= 2 ? '.a_reserver' : '.rdv_pris'), o.reste < 0 ? 'à jeter' : o.reste === 0 ? 'dernier jour' : 'encore ' + o.reste + ' j') : null,
      h('button.bouton', { onclick: function () { finir(o); } }, 'Fini ou jeté'));
  }

  function ouvrir(produit) {
    ui.fiche('J\'ouvre un produit', function (f) {
      var avecDuree = S.table('PRODUITS').filter(function (p) { return +p.apres_ouverture; });
      var nom = ui.entree({ value: produit ? produit.nom : '', list: 'produits-ouverture', required: true, placeholder: 'Ex. : Lait infantile' });
      var dl = h('datalist#produits-ouverture', avecDuree.map(function (p) { return h('option', { value: p.nom }); }));
      var date = ui.entree({ type: 'date', value: D.aujourdhui() });
      var duree = ui.entree({ type: 'number', min: 1, max: 730, value: produit ? produit.apres_ouverture : '', placeholder: 'jours' });
      nom.addEventListener('change', function () { var p = produitPour(nom.value); if (p && +p.apres_ouverture) duree.value = p.apres_ouverture; });
      var memoriser = h('input', { type: 'checkbox', checked: true });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var p = produitPour(nom.value);
        S.enregistrer('OUVERTS', { id: u.uid('o'), nom: nom.value.trim(), produit_id: p ? p.id : '', ouvert_le: date.value, duree: duree.value, ouvert_par: S.moi(), fini: '' },
          { message: nom.value.trim() + (duree.value ? ' : à jeter le ' + D.jourCourt(D.ajouterJours(date.value, +duree.value)) : ' noté') });
        if (p && memoriser.checked && duree.value && duree.value !== p.apres_ouverture) S.enregistrer('PRODUITS', { id: p.id, apres_ouverture: duree.value }, { message: false });
        f.fermer();
      } }, ui.champ('Produit', nom), dl, h('div.ligne-champs', ui.champ('Ouvert le', date), ui.champ('À utiliser dans les (jours)', duree, 'D\'après l\'emballage.')),
        h('label.case', memoriser, ' Retenir cette durée pour ce produit'), h('button.bouton.principal', { type: 'submit' }, 'Noter l\'ouverture'));
    });
  }

  function finir(o) {
    ui.fiche(o.nom, function (f) {
      var c = h('div.pile', h('p', 'Ouvert le ' + D.jourCourt(o.ouvert_le) + '.'));
      function fermer(racheter) {
        S.enregistrer('OUVERTS', { id: o.id, fini: 'oui', fini_le: u.maintenant() }, { message: o.nom + ' : terminé' });
        if (racheter) ajouter(o.nom);
        f.fermer();
      }
      c.appendChild(h('div.actions', h('button.bouton', { onclick: function () { fermer(false); } }, 'Terminé'),
        h('button.bouton.principal', { onclick: function () { fermer(true); } }, 'Terminé et à racheter')));
      return c;
    });
  }

  /* ---------- Commande au drive ---------- */

  function reglage(id) { var r = S.table('REGLAGES').find(function (x) { return x.id === id; }); return r ? r.valeur : ''; }

  /** URL de recherche du drive : l'adresse d'une recherche « lait » faite sur le site, où « lait » devient {q}. */
  function urlRecherche(terme) {
    var modele = reglage('drive_recherche');
    if (!modele || modele.indexOf('{q}') < 0) return '';
    return modele.replace('{q}', encodeURIComponent(terme));
  }

  function texteListe(articles) {
    var ordre = RAYONS.map(function (r) { return r[0]; });
    return articles.slice().sort(function (a, b) { return ordre.indexOf(a.rayon) - ordre.indexOf(b.rayon); })
      .map(function (c) { var p = produitPour(c.article); return (p && p.drive ? p.drive : c.article) + (c.quantite ? ' x ' + c.quantite : ''); }).join('\n');
  }

  function commandeDrive() {
    ui.fiche('Commande drive', function (f) {
      var c = h('div.pile');
      function dessiner() {
        u.vider(c);
        var articles = S.table('COURSES').filter(function (x) { return !T.oui(x.achete) && x.liste === 'drive'; });
        var dansPanier = articles.filter(function (x) { return T.oui(x.dans_panier); }).length;
        var configure = !!urlRecherche('test');
        c.appendChild(h('p.aide', configure
          ? 'Pour chaque article : 🔎 ouvre la recherche de votre drive dans un nouvel onglet, ajoutez le produit au panier, puis cochez-le ici.'
          : 'Réglez d\'abord la recherche de votre drive (en bas) : le bouton 🔎 ouvrira alors directement chaque produit.'));
        c.appendChild(h('div.progression', h('span', { style: { width: (articles.length ? dansPanier / articles.length * 100 : 0) + '%' } })));
        c.appendChild(h('p.meta', dansPanier + ' / ' + articles.length + ' dans le panier'));
        var ordre = RAYONS.map(function (r) { return r[0]; });
        articles.sort(function (a, b) { return (ordre.indexOf(a.rayon) + 1 || 99) - (ordre.indexOf(b.rayon) + 1 || 99); }).forEach(function (a) {
          var p = produitPour(a.article), terme = p && p.drive ? p.drive : a.article, lien = urlRecherche(terme);
          var coche = T.oui(a.dans_panier);
          c.appendChild(h('div.article.drive' + (coche ? '.fait' : ''),
            h('button.coche', { 'aria-label': coche ? 'Retirer du panier' : 'Dans le panier', onclick: function () {
              S.enregistrer('COURSES', { id: a.id, dans_panier: coche ? '' : 'oui' }, { message: false }); setTimeout(dessiner, 30);
            } }, coche ? '✓' : ''),
            h('span.nom-article', a.article, a.quantite ? h('span.qte', ' × ' + a.quantite) : null, terme !== a.article ? h('span.meta', ' · « ' + terme + ' »') : null, h('span.meta', ' · ' + a.rayon)),
            lien ? h('a.bouton.icone', { href: lien, target: '_blank', rel: 'noopener', 'aria-label': 'Chercher ' + terme + ' sur le drive' }, '🔎') : null));
        });
        var texte = texteListe(articles);
        c.appendChild(h('div.actions',
          h('button.bouton', { onclick: function () {
            var ok = function () { u.toast('Liste copiée'); }, ko = function () { u.toast('Copie impossible : sélectionnez le texte de l\'export', { erreur: true }); };
            try { navigator.clipboard.writeText(texte).then(ok, ko); } catch (e) { ko(); }
          } }, '⧉ Copier la liste'),
          h('button.bouton', { onclick: function () { telecharger(articles); } }, '⬇ Export CSV'),
          h('button.bouton.principal', { disabled: !dansPanier, onclick: function () {
            articles.filter(function (x) { return T.oui(x.dans_panier); }).forEach(function (x) {
              S.enregistrer('COURSES', { id: x.id, achete: 'oui', achete_le: u.maintenant(), achete_par: S.moi(), dans_panier: '' }, { message: false });
            });
            u.toast(dansPanier + ' article' + (dansPanier > 1 ? 's' : '') + ' commandé' + (dansPanier > 1 ? 's' : ''));
            f.fermer();
          } }, '✓ Commande passée')));
        var modele = ui.entree({ value: reglage('drive_recherche'), placeholder: 'https://…lait…', 'aria-label': 'Adresse de recherche du drive' });
        c.appendChild(h('details', { open: !configure }, h('summary', 'Régler la recherche de mon drive'), h('div.pile',
          h('p.aide', 'Sur le site de votre drive, cherchez « lait », puis copiez l\'adresse de la page de résultats et collez-la ici. L\'outil remplacera « lait » par chaque produit.'),
          modele, h('button.bouton', { onclick: function () {
            var v = modele.value.trim();
            if (v && v.indexOf('{q}') < 0) v = v.replace(/lait/i, '{q}');
            if (v && v.indexOf('{q}') < 0) { u.toast('Le mot « lait » n\'apparaît pas dans l\'adresse', { erreur: true }); return; }
            S.enregistrer('REGLAGES', { id: 'drive_recherche', valeur: v }, { message: 'Recherche du drive enregistrée' });
            setTimeout(dessiner, 30);
          } }, 'Enregistrer'))));
      }
      dessiner();
      return c;
    }, { large: true });
  }

  function telecharger(articles) {
    var lignes = [['Article', 'Recherche drive', 'Quantité', 'Rayon', 'Urgence']].concat(articles.map(function (a) {
      var p = produitPour(a.article);
      return [a.article, p && p.drive ? p.drive : a.article, a.quantite || '', a.rayon || '', a.urgence === 'urgent' ? 'urgent' : ''];
    }));
    var csv = '﻿' + lignes.map(function (l) { return l.map(function (v) { return /[;"\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v; }).join(';'); }).join('\r\n');
    var a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: 'courses-' + D.aujourdhui() + '.csv' });
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- Base des produits habituels ---------- */

  function dernierAcheteur(p) {
    var n = T.norm(p.nom);
    var x = S.table('COURSES').filter(function (c) { return T.oui(c.achete) && c.achete_par && (c.produit_id === p.id || T.norm(c.article) === n); })
      .sort(function (a, b) { return a.achete_le < b.achete_le ? -1 : 1; }).pop();
    return x ? ' par ' + S.nom(x.achete_par) : '';
  }

  function afficherProduits(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Produits habituels'), h('p.sous-titre', 'Rayon, type de courses, quantité, rythme d\'achat et nom exact au drive.')),
      h('div.actions-entete', h('a.bouton.discret', { href: '#/courses' }, '‹ Courses'), h('button.bouton.principal', { onclick: function () { editerProduit(null); } }, '+ Produit'))));
    var parRayon = {};
    S.table('PRODUITS').forEach(function (p) { (parRayon[p.rayon || 'Divers'] = parRayon[p.rayon || 'Divers'] || []).push(p); });
    var ordre = RAYONS.map(function (r) { return r[0]; });
    var grille = h('div.courses');
    Object.keys(parRayon).sort(function (a, b) { return (ordre.indexOf(a) + 1 || 99) - (ordre.indexOf(b) + 1 || 99); }).forEach(function (r) {
      grille.appendChild(h('section.rayon', h('h3', r), parRayon[r].sort(function (a, b) { return a.nom < b.nom ? -1 : 1; }).map(function (p) {
        var ry = rythme(p), sur = surLaListe(p.nom);
        return h('div.produit',
          h('div', { onclick: function () { editerProduit(p); } }, h('b', p.nom), h('div.meta', [
            LISTES[p.liste || 'grosses'],
            ry.frequence ? 'tous les ' + ry.frequence + ' j' + (ry.apprise ? ' (appris)' : '') : '',
            ry.dernier ? 'acheté ' + D.jourCourt(ry.dernier) + dernierAcheteur(p) : ''].filter(Boolean).join(' · '))),
          h('div.boutons-conducteur', +p.apres_ouverture ? h('button.puce', { onclick: function () { ouvrir(p); } }, '📦 J\'ouvre') : null,
            h('button.puce' + (sur ? '.active' : ''), { disabled: sur, onclick: function () { ajouter(p.nom); } }, sur ? 'sur la liste' : '+ liste')));
      })));
    });
    zone.appendChild(grille);
  }

  function editerProduit(prod) {
    var p = Object.assign({ id: '', nom: '', rayon: '', liste: 'grosses', quantite: '', frequence: '', apres_ouverture: '', drive: '', notes: '' }, prod || {});
    ui.fiche(p.id ? p.nom : 'Nouveau produit habituel', function (f) {
      var nom = ui.entree({ value: p.nom, required: true, autofocus: !p.id });
      var rayon = ui.liste(RAYONS.map(function (r) { return r[0]; }), p.rayon || (p.nom ? rayonDe(p.nom) : 'Divers'));
      nom.addEventListener('change', function () { if (!p.id) rayon.value = rayonDe(nom.value); });
      var liste = ui.liste(CHOIX_LISTES, p.liste || 'grosses');
      var qte = ui.entree({ value: p.quantite, placeholder: 'Ex. : 6, 1 paquet, 2 kg' });
      var ry = p.id ? rythme(p) : null;
      var freq = ui.entree({ type: 'number', min: 1, max: 365, value: p.frequence, placeholder: ry && ry.apprise ? 'appris : ' + ry.frequence : 'jours' });
      var drive = ui.entree({ value: p.drive, placeholder: 'Ex. : lait demi-écrémé Lactel 6x1L' });
      var ouverture = ui.entree({ type: 'number', min: 1, max: 730, value: p.apres_ouverture, placeholder: 'Ex. : 21' });
      var notes = ui.entree({ value: p.notes, placeholder: 'Marque, taille…' });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        S.enregistrer('PRODUITS', { id: p.id || u.uid('pr-'), nom: nom.value.trim(), rayon: rayon.value, liste: liste.value, quantite: qte.value.trim(),
          frequence: freq.value, apres_ouverture: ouverture.value, drive: drive.value.trim(), notes: notes.value.trim() }, { message: p.id ? 'Produit modifié' : 'Produit ajouté' });
        f.fermer();
      } }, ui.champ('Produit', nom), h('div.ligne-champs', ui.champ('Rayon', rayon), ui.champ('Liste', liste)),
        h('div.ligne-champs', ui.champ('Quantité habituelle', qte), ui.champ('À racheter tous les (jours)', freq, 'Vide : appris des achats.')),
        ui.champ('À utiliser dans les … jours après ouverture', ouverture, 'Pour suivre la date à laquelle le jeter (lait infantile, sérum, sauce…). Voir l\'emballage.'),
        ui.champ('Nom à chercher au drive', drive, 'Le terme exact qui trouve le bon produit dans votre drive.'), ui.champ('Notes', notes),
        h('div.actions', p.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('PRODUITS', p.id); f.fermer(); } }, 'Supprimer') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  App.pages.courses = { titre: 'Courses', afficher: afficher, ouvrir: ouvrir, finir: finir, ajouter: ajouter, listeConnue: listeConnue, rayonDe: rayonDe, RAYONS: RAYONS, aRacheter: aRacheter };
  App.pages.produits = { titre: 'Produits habituels', afficher: afficherProduits, parent: 'courses' };
})(window.App);
