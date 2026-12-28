/* Chantiers : la réserve des choses à faire « un jour » (travaux, jardin, bricolage, rangement…), comme les tickets
   d'un service informatique. Sans date, elles n'encombrent pas les journées. On s'en charge, on en place un bout
   dans la semaine, on dit que c'est fait. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  var CATEGORIES = [['travaux', '🔨', 'Travaux'], ['jardin', '🌿', 'Jardin'], ['bricolage', '🔧', 'Bricolage'], ['rangement', '📦', 'Rangement'],
    ['couture', '🧵', 'Couture'], ['voiture', '🚗', 'Voiture'], ['papiers', '📋', 'Papiers'], ['autre', '📌', 'Autre']];
  var DUREES = [['', 'Je ne sais pas'], ['heure', 'Une heure ou moins'], ['demi', 'Une demi-journée'], ['journee', 'Une journée'], ['long', 'Plusieurs jours']];
  var SAISONS = [['', 'N\'importe quand'], ['printemps', '🌱 Au printemps'], ['ete', '☀️ En été'], ['automne', '🍂 En automne'], ['hiver', '❄️ En hiver']];
  var MOIS_SAISON = { printemps: [3, 4, 5], ete: [6, 7, 8], automne: [9, 10, 11], hiver: [12, 1, 2] };
  var DEVINE = [['jardin', /jardin|haie|tondre|pelouse|gazon|planter|arbre|taille|potager|desherb|terrasse|feuilles mortes|compost|semer/],
    ['travaux', /peindre|repeindre|peinture|carrelage|parquet|isol|electri|plomb|toit|facade|cloison|salle de bain|fenetre|volet|gouttiere|portail|travaux|enduit|papier peint/],
    ['couture', /coudre|couture|ourlet|rideau|coussin|brod|tricot/], ['voiture', /voiture|pneu|vidange|carrosserie/],
    ['papiers', /papier|dossier|assurance|impot|notaire|scanner|contrat|classer/], ['rangement', /ranger|trier|tri |vider|grenier|cave|garage|debarras|placard|dechetterie|donner/],
    ['bricolage', /reparer|fixer|accrocher|monter|etagere|visser|percer|changer|robinet|ampoule|porte|poignee|meuble|poncer/]];
  var filtre = { categorie: '', temps: '' };

  function cat(id) { return CATEGORIES.find(function (c) { return c[0] === id; }) || CATEGORIES[CATEGORIES.length - 1]; }
  function libelle(l, id) { return (l.find(function (x) { return x[0] === (id || ''); }) || ['', ''])[1]; }
  function devinerCategorie(titre) { var n = T.norm(titre); var d = DEVINE.find(function (x) { return x[1].test(n); }); return d ? d[0] : 'autre'; }

  /* ---------- Étapes : une par ligne dans le classeur, « [x] acheter la peinture » ---------- */
  function lireEtapes(texte) {
    return String(texte || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var m = l.match(/^\[(x| )\]\s*(.*)$/i);
      return m ? { fait: m[1].toLowerCase() === 'x', titre: m[2] } : { fait: false, titre: l };
    });
  }
  function ecrireEtapes(l) { return l.map(function (e) { return '[' + (e.fait ? 'x' : ' ') + '] ' + e.titre; }).join('\n'); }

  function tous() { return S.table('CHANTIERS'); }
  function trouver(id) { return tous().find(function (x) { return x.id === id; }); }
  function ouverts() { return tous().filter(function (x) { return x.statut !== 'fait' && x.statut !== 'abandon'; }); }
  function tachesLiees(id) { return S.table('TACHES').filter(function (t) { return t.chantier === id && !T.oui(t.fait) && !T.oui(t.ignoree); }); }
  function deSaison(x, date) { return !!x.saison && MOIS_SAISON[x.saison].indexOf(+(date || D.aujourdhui()).slice(5, 7)) >= 0; }
  function horsSaison(x) { return !!x.saison && !deSaison(x); }

  /** Les plus utiles d'abord : importants, puis de saison, puis les plus anciens. */
  function trier(l) {
    function poids(x) { return (T.oui(x.important) ? 0 : 4) + (deSaison(x) ? 0 : horsSaison(x) ? 2 : 1); }
    return l.slice().sort(function (a, b) { return poids(a) - poids(b) || String(a.cree_le || '').localeCompare(String(b.cree_le || '')); });
  }

  /* ---------- Page ---------- */

  function afficher(zone, params) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Chantiers'), h('p.sous-titre', 'Tout ce qu\'on fera un jour. Ici, rien ne presse et rien ne se perd.')),
      h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Chantier'))));
    var moi = S.moi(), l = ouverts();
    if (!tous().length) {
      zone.appendChild(h('div.vide', h('p', 'Repeindre une chambre, tailler la haie, réparer une poignée, trier le garage : notez-le ici et n\'y pensez plus jusqu\'au bon moment.'),
        h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Noter un premier chantier')));
      return;
    }
    var pris = l.filter(function (x) { return x.responsable && x.statut !== 'attente'; }), attente = l.filter(function (x) { return x.statut === 'attente'; });
    var libres = l.filter(function (x) { return !x.responsable && x.statut !== 'attente'; });
    var miens = pris.filter(function (x) { return x.responsable === moi || x.responsable === 'parents'; }), autres = pris.filter(function (x) { return miens.indexOf(x) < 0; });

    if (miens.length) zone.appendChild(section('Je m\'en charge', trier(miens)));
    if (autres.length) zone.appendChild(section(S.nom(autres[0].responsable) + ' s\'en charge', trier(autres), true));
    if (attente.length) zone.appendChild(section('⏳ En attente', trier(attente), true));

    // La réserve, avec la question utile : combien de temps ai-je devant moi ?
    var bloc = h('section.bloc', h('h2', 'À prendre (' + libres.length + ')'));
    if (libres.length > 3) {
      var temps = h('div.choix.defile', h('span.meta.question-temps', 'J\'ai…'));
      [['', 'Peu importe'], ['heure', '1 heure'], ['demi', 'Une demi-journée'], ['journee', 'Une journée']].forEach(function (t) {
        temps.appendChild(h('button.puce' + (filtre.temps === t[0] ? '.active' : ''), { type: 'button', onclick: function () { filtre.temps = t[0]; App.app.redessiner(); } }, t[1]));
      });
      bloc.appendChild(temps);
      var presentes = CATEGORIES.filter(function (c) { return libres.some(function (x) { return x.categorie === c[0]; }); });
      if (presentes.length > 1) bloc.appendChild(h('div.choix.defile', [['', '', 'Tout']].concat(presentes).map(function (c) {
        return h('button.puce' + (filtre.categorie === c[0] ? '.active' : ''), { type: 'button', onclick: function () { filtre.categorie = c[0]; App.app.redessiner(); } }, (c[1] ? c[1] + ' ' : '') + c[2]);
      })));
    }
    var rangs = ['heure', 'demi', 'journee', 'long'];
    var montres = trier(libres.filter(function (x) {
      return (!filtre.categorie || x.categorie === filtre.categorie) && (!filtre.temps || (x.duree && rangs.indexOf(x.duree) <= rangs.indexOf(filtre.temps)));
    }));
    if (!montres.length) bloc.appendChild(h('p.calme', libres.length ? 'Rien qui corresponde. Indiquez une durée sur vos chantiers pour les retrouver ici.' : 'La réserve est vide 👏'));
    montres.forEach(function (x) { bloc.appendChild(carte(x)); });
    zone.appendChild(bloc);

    var finis = tous().filter(function (x) { return x.statut === 'fait'; }).sort(function (a, b) { return String(b.fait_le).localeCompare(String(a.fait_le)); });
    if (finis.length) zone.appendChild(h('details.bloc.deja-fait', h('summary', '✓ Terminés (' + finis.length + ')', h('span.chevron', '▾')), finis.slice(0, 30).map(carte)));
    if (params && params.id && trouver(params.id)) { var c = trouver(params.id); setTimeout(function () { history.replaceState(null, '', '#/chantiers'); ouvrir(c); }, 60); }
  }

  function section(titre, l, replie) {
    if (replie) return h('details.bloc.deja-fait', h('summary', titre + ' (' + l.length + ')', h('span.chevron', '▾')), l.map(carte));
    return h('section.bloc', h('h2', titre), l.map(carte));
  }

  function prevuLe(x) {
    var t = tachesLiees(x.id)[0];
    if (!t) return '';
    return t.date ? D.jourCourt(t.date < D.aujourdhui() ? D.aujourdhui() : t.date) : t.periode === 'weekend' ? 'un week-end' : t.semaine ? 'semaine du ' + D.jourCourt(t.semaine) : 'bientôt';
  }

  function carte(x) {
    var e = lireEtapes(x.etapes), faits = e.filter(function (s) { return s.fait; }).length, meta = [];
    var prevu = prevuLe(x), suivante = e.find(function (s) { return !s.fait; });
    if (x.lieu) meta.push('📍 ' + x.lieu);
    if (x.duree) meta.push('⏱ ' + libelle(DUREES, x.duree).toLowerCase());
    if (x.saison) meta.push(libelle(SAISONS, x.saison) + (deSaison(x) ? ', c\'est le moment' : ''));
    if (x.statut === 'attente' && x.attente) meta.push('⏳ ' + x.attente);
    if (x.statut === 'fait') meta.push('fait' + (x.fait_par ? ' par ' + S.nom(x.fait_par) : '') + (x.fait_le ? ', ' + D.jourCourt(x.fait_le.slice(0, 10)) : ''));
    var fini = x.statut === 'fait', aMoi = x.responsable === S.moi() || x.responsable === 'parents';
    function clic(fn) { return function (ev) { ev.stopPropagation(); fn(); }; }
    return h('div.chantier' + (horsSaison(x) && !fini ? '.hors-saison' : ''), { onclick: function () { ouvrir(x); } },
      h('div.chantier-haut', h('span.ic-grand', cat(x.categorie)[1]),
        h('div.chantier-texte', h('b', T.oui(x.important) && !fini ? h('span.marque-important', '!') : null, x.titre), meta.length ? h('div.meta', meta.join(' · ')) : null,
          e.length && !fini ? h('div.meta', faits + ' / ' + e.length + ' étapes' + (suivante ? ' · ensuite : ' + suivante.titre : '')) : null,
          prevu && !fini ? h('div.meta.bientot', '📅 prévu ' + prevu) : null),
        x.responsable && !fini ? ui.pastille(x.responsable) : null),
      e.length && !fini ? h('div.progression', h('span', { style: { width: (faits / e.length * 100) + '%' } })) : null,
      fini ? null : h('div.chantier-actions',
        x.responsable ? null : h('button.bouton.petit', { type: 'button', onclick: clic(function () { prendre(x, S.moi()); }) }, '✋ Je m\'en charge'),
        aMoi && !prevu ? h('button.bouton.petit', { type: 'button', onclick: clic(function () { planifier(x); }) }, '📅 Placer') : null,
        h('button.bouton.discret.petit', { type: 'button', onclick: clic(function () { terminer(x); }) }, '✓ C\'est fait')));
  }

  /* ---------- Actions ---------- */

  function prendre(x, qui) {
    S.enregistrer('CHANTIERS', { id: x.id, responsable: qui, statut: qui ? 'encours' : '', attente: '' }, { message: qui ? (qui === S.moi() ? 'C\'est pour vous' : 'Confié à ' + S.nom(qui)) : 'Remis dans la réserve' });
    if (!qui) tachesLiees(x.id).forEach(function (t) { S.supprimer('TACHES', t.id, { message: false }); });
  }

  function terminer(x) {
    var liees = tachesLiees(x.id), avant = Object.assign({}, x);
    liees.forEach(function (t) { S.enregistrer('TACHES', { id: t.id, fait: 'oui', fait_par: S.moi(), fait_le: u.maintenant() }, { message: false }); });
    S.enregistrer('CHANTIERS', { id: x.id, statut: 'fait', fait_par: S.moi(), fait_le: u.maintenant() }, { message: false });
    u.toast('Chantier terminé 🎉', { annuler: function () {
      S.enregistrer('CHANTIERS', { id: x.id, statut: avant.statut || '', fait_par: '', fait_le: '' }, { message: false });
      liees.forEach(function (t) { S.enregistrer('TACHES', { id: t.id, fait: '', fait_par: '', fait_le: '' }, { message: false }); });
    } });
  }

  /** Une tâche issue d'un chantier vient d'être cochée (ou décochée) : le chantier avance. Renvoie le message à afficher. */
  function suiteTache(tache, fait) {
    var x = trouver(tache.chantier);
    if (!x) return '';
    var e = lireEtapes(x.etapes), message = '';
    var i = tache.chantier_etape ? e.findIndex(function (s) { return s.titre === tache.chantier_etape; }) : -1;
    if (i >= 0) e[i].fait = fait;
    var tout = e.length ? e.every(function (s) { return s.fait; }) : true;
    if (e.length && i < 0) tout = false;   // une tâche libre sur un chantier à étapes ne le termine pas
    var ligne = { id: x.id, etapes: ecrireEtapes(e) };
    if (fait && tout) { ligne.statut = 'fait'; ligne.fait_par = S.moi(); ligne.fait_le = u.maintenant(); message = 'Fait : chantier terminé 🎉'; }
    else if (fait) message = 'Fait : ' + e.filter(function (s) { return s.fait; }).length + ' étape(s) sur ' + e.length;
    else if (x.statut === 'fait') { ligne.statut = x.responsable ? 'encours' : ''; ligne.fait_par = ''; ligne.fait_le = ''; }
    S.enregistrer('CHANTIERS', ligne, { message: false });
    return message;
  }

  /** Placer un bout du chantier dans la semaine : il devient une tâche comme les autres. */
  function planifier(x, quandChoisi) {
    var restantes = lireEtapes(x.etapes).filter(function (s) { return !s.fait; });
    function creer(quand, etape) {
      var auj = D.aujourdhui(), lun = D.lundi(auj), deja = tachesLiees(x.id).find(function (t) { return (t.chantier_etape || '') === (etape || ''); });
      var ligne = { id: deja ? deja.id : u.uid('tm'), titre: etape ? x.titre + ' : ' + etape : x.titre, date: '', semaine: '', periode: '', source: 'manuel', fait: '',
        responsable: x.responsable || S.moi(), important: x.important || '', notes: x.lieu || '', chantier: x.id, chantier_etape: etape || '' };
      if (quand === 'auj') ligne.date = auj;
      else if (quand === 'we') { ligne.semaine = lun; ligne.periode = 'weekend'; }
      else if (quand === 'prochaine') ligne.semaine = D.ajouterJours(lun, 7);
      else ligne.date = quand;
      S.enregistrer('TACHES', ligne, { message: false });
      if (!x.responsable || x.statut === 'attente') S.enregistrer('CHANTIERS', { id: x.id, responsable: x.responsable || S.moi(), statut: 'encours', attente: '' }, { message: false });
      u.toast('Placé : ' + (quand === 'auj' ? 'aujourd\'hui' : quand === 'we' ? 'ce week-end' : quand === 'prochaine' ? 'la semaine prochaine' : D.jourCourt(quand)));
    }
    if (quandChoisi) { creer(quandChoisi, restantes[0] && restantes[0].titre); return; }
    ui.fiche('Placer dans la semaine', function (f) {
      var choix = restantes.length ? ui.liste(restantes.map(function (s) { return [s.titre, s.titre]; }).concat([['', 'Tout le chantier']]), restantes[0].titre) : null;
      function ok(q) { return function () { creer(q, choix ? choix.value : ''); f.fermer(); }; }
      var date = ui.entree({ type: 'date', min: D.aujourdhui(), 'aria-label': 'Un jour précis' });
      date.addEventListener('change', function () { if (date.value) ok(date.value)(); });
      return h('div.pile', h('p', h('b', x.titre)), choix ? ui.champ('Quelle étape ?', choix) : null,
        ui.champ('Quand ?', h('div.choix', h('button.puce', { type: 'button', onclick: ok('auj') }, 'Aujourd\'hui'), h('button.puce', { type: 'button', onclick: ok('we') }, 'Ce week-end'),
          h('button.puce', { type: 'button', onclick: ok('prochaine') }, 'Semaine prochaine'))), ui.champ('Ou un jour précis', date),
        ui.bruyant(x.titre) ? h('p.aide', '🔊 Chantier bruyant. Heures permises le samedi : ' + ui.texteBruit(D.ajouterJours(D.lundi(D.aujourdhui()), 5)) + '.') : null);
    });
  }

  /* ---------- Fiche ---------- */

  function ouvrir(depart) {
    ui.fiche(depart.titre, function (f) {
      var c = h('div.pile');
      function dessiner() {
        var x = trouver(depart.id);
        if (!x) { f.fermer(); return; }
        u.vider(c);
        var fini = x.statut === 'fait', e = lireEtapes(x.etapes), infos = [cat(x.categorie)[1] + ' ' + cat(x.categorie)[2]];
        if (x.lieu) infos.push('📍 ' + x.lieu);
        if (x.duree) infos.push('⏱ ' + libelle(DUREES, x.duree));
        if (x.saison) infos.push(libelle(SAISONS, x.saison));
        if (x.budget) infos.push('💶 ' + x.budget);
        c.appendChild(h('p.meta', infos.join(' · ')));
        if (x.notes) c.appendChild(h('p.notes-idee', x.notes));
        if (fini) {
          c.appendChild(h('p.ok', '✓ Terminé' + (x.fait_par ? ' par ' + S.nom(x.fait_par) : '')));
          c.appendChild(h('button.bouton', { onclick: function () { S.enregistrer('CHANTIERS', { id: x.id, statut: x.responsable ? 'encours' : '', fait_par: '', fait_le: '' }, { message: 'Chantier rouvert' }); dessiner(); } }, 'Rouvrir'));
        } else {
          c.appendChild(h('button.bouton.principal', { onclick: function () { terminer(x); f.fermer(); } }, '✓ C\'est fait'));
          c.appendChild(ui.champ('Qui s\'en charge', ui.choixPersonnes({ valeur: x.responsable, roles: ['parent'], avecDeux: true, avecVide: true, libelleVide: 'Personne (réserve)',
            onchange: function (v) { prendre(x, v); dessiner(); } })));
          var prevu = prevuLe(x);
          c.appendChild(h('div.actions', h('button.bouton', { onclick: function () { f.fermer(); planifier(trouver(x.id)); } }, prevu ? '📅 Prévu ' + prevu + ' : changer' : '📅 Placer dans la semaine')));
        }
        // Étapes
        var bloc = h('div.pile', h('h3', 'Étapes'));
        e.forEach(function (s, i) {
          bloc.appendChild(h('div.etape-chantier', h('label.case', h('input', { type: 'checkbox', checked: s.fait, onchange: function (ev) {
            e[i].fait = ev.target.checked; S.enregistrer('CHANTIERS', { id: x.id, etapes: ecrireEtapes(e) }, { message: false }); dessiner();
          } }), h('span' + (s.fait ? '.barre' : ''), ' ' + s.titre)),
            h('button.icone.petit', { 'aria-label': 'Retirer l\'étape ' + s.titre, onclick: function () { e.splice(i, 1); S.enregistrer('CHANTIERS', { id: x.id, etapes: ecrireEtapes(e) }, { message: 'Étape retirée' }); dessiner(); } }, '✕')));
        });
        var nouvelle = ui.entree({ placeholder: 'Ajouter une étape', 'aria-label': 'Nouvelle étape' });
        bloc.appendChild(h('form.ajout-etape', { onsubmit: function (ev) {
          ev.preventDefault(); var t = nouvelle.value.trim(); if (!t) return;
          e.push({ fait: false, titre: t }); S.enregistrer('CHANTIERS', { id: x.id, etapes: ecrireEtapes(e) }, { message: false }); dessiner();
          var n = c.querySelector('.ajout-etape input'); if (n) n.focus();
        } }, nouvelle, h('button.bouton', { type: 'submit' }, '+')));
        c.appendChild(bloc);
        c.appendChild(App.pages.petits.blocPhotos(x.photos, function (l) { S.enregistrer('CHANTIERS', { id: x.id, photos: l.join(',') }, { message: 'Enregistré' }); }));
        // Matériel
        if (x.materiel) c.appendChild(h('div.pile', h('h3', 'À acheter'), h('p', x.materiel),
          h('button.bouton', { onclick: function () { var n = App.pages.courses.ajouter(x.materiel); u.toast(n ? n + ' article(s) ajouté(s) aux courses' : 'Déjà sur la liste'); } }, '🛒 Ajouter aux courses')));
        c.appendChild(h('div.actions',
          fini ? null : h('button.bouton.discret', { onclick: function () { mettreEnAttente(x, dessiner); } }, x.statut === 'attente' ? '▶ Reprendre' : '⏳ En attente'),
          h('button.bouton.discret', { onclick: function () { f.fermer(); editer(x); } }, '✎ Modifier'),
          h('button.bouton.danger', { onclick: function () { S.supprimer('CHANTIERS', x.id, { message: 'Chantier supprimé' }); f.fermer(); } }, 'Supprimer')));
      }
      dessiner();
      return c;
    });
  }

  function mettreEnAttente(x, apres) {
    if (x.statut === 'attente') { S.enregistrer('CHANTIERS', { id: x.id, statut: x.responsable ? 'encours' : '', attente: '' }, { message: 'Chantier repris' }); apres(); return; }
    ui.fiche('On attend quoi ?', function (f) {
      var quoi = ui.entree({ autofocus: true, placeholder: 'Ex. : devis du peintre, livraison, beau temps' });
      function ok(v) { S.enregistrer('CHANTIERS', { id: x.id, statut: 'attente', attente: v }, { message: 'Mis en attente' }); f.fermer(); apres(); }
      return h('form.pile', { onsubmit: function (e) { e.preventDefault(); ok(quoi.value.trim()); } }, quoi,
        h('div.choix', ['un devis', 'l\'artisan', 'une livraison', 'le beau temps', 'le budget'].map(function (v) { return h('button.puce', { type: 'button', onclick: function () { ok(v); } }, v); })),
        h('button.bouton.principal', { type: 'submit' }, 'Mettre en attente'));
    });
  }

  function editer(depart) {
    var x = Object.assign({ id: '', titre: '', categorie: '', lieu: '', duree: '', saison: '', important: '', responsable: '', materiel: '', budget: '', notes: '', etapes: '' }, depart || {});
    ui.fiche(x.id ? 'Modifier le chantier' : 'Nouveau chantier', function (f) {
      var titre = ui.entree({ value: x.titre, required: true, autofocus: !x.id, placeholder: 'Ex. : Repeindre la chambre des filles' });
      var categorie = ui.liste(CATEGORIES.map(function (c) { return [c[0], c[1] + ' ' + c[2]]; }), x.categorie || (x.titre ? devinerCategorie(x.titre) : 'autre'));
      var touche = !!x.categorie;
      categorie.addEventListener('change', function () { touche = true; });
      titre.addEventListener('input', function () { if (!touche) categorie.value = devinerCategorie(titre.value); });
      var duree = ui.liste(DUREES, x.duree), saison = ui.liste(SAISONS, x.saison), lieu = ui.entree({ value: x.lieu, placeholder: 'Ex. : jardin, chambre, garage' });
      var important = h('input', { type: 'checkbox', checked: T.oui(x.important) });
      var qui = ui.choixPersonnes({ valeur: x.responsable, roles: ['parent'], avecDeux: true, avecVide: true, libelleVide: 'Personne pour l\'instant' });
      var etapes = h('textarea', { rows: 3, placeholder: 'Une étape par ligne :\nchoisir la couleur\nacheter la peinture\nprotéger le sol' }); etapes.value = lireEtapes(x.etapes).map(function (s) { return s.titre; }).join('\n');
      var materiel = ui.entree({ value: x.materiel, placeholder: 'Ex. : peinture, rouleau, bâche' }), budget = ui.entree({ value: x.budget, placeholder: 'Ex. : 150 €' });
      var notes = h('textarea', { rows: 2 }); notes.value = x.notes;
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var anciennes = lireEtapes(x.etapes), v = qui.valeur();
        var nouvelles = etapes.value.split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (t) {
          var a = anciennes.find(function (s) { return s.titre === t; }); return { titre: t, fait: !!(a && a.fait) };
        });
        S.enregistrer('CHANTIERS', { id: x.id || u.uid('ch'), titre: titre.value.trim(), categorie: categorie.value, lieu: lieu.value.trim(), duree: duree.value, saison: saison.value,
          important: important.checked ? 'oui' : '', responsable: v, statut: x.statut === 'attente' || x.statut === 'fait' ? x.statut : v ? 'encours' : '', materiel: materiel.value.trim(), budget: budget.value.trim(),
          notes: notes.value, etapes: ecrireEtapes(nouvelles), cree_par: x.cree_par || S.moi(), cree_le: x.cree_le || u.maintenant() }, { message: x.id ? 'Chantier enregistré' : 'Noté, plus besoin d\'y penser' });
        f.fermer();
      } },
        ui.champ('Quoi ?', ui.vocal(titre)),
        h('div.ligne-champs', ui.champ('Genre', categorie), ui.champ('Combien de temps', duree)),
        h('label.case', important, ' ❗ Important'),
        h('details.detail-evt', x.id ? { open: true } : {}, h('summary', 'Plus de détails'),
          h('div.pile', ui.champ('Qui s\'en charge', qui), h('div.ligne-champs', ui.champ('Où', lieu), ui.champ('Le bon moment', saison)), ui.champ('Étapes', etapes),
            h('div.ligne-champs', ui.champ('À acheter', materiel), ui.champ('Budget', budget)), ui.champ('Notes', notes))),
        h('button.bouton.principal', { type: 'submit' }, 'Enregistrer'));
    });
  }

  /** Ajout rapide depuis la note du bouton + ou depuis une tâche sans date. */
  function noter(titre, extra) {
    S.enregistrer('CHANTIERS', Object.assign({ id: u.uid('ch'), titre: titre, categorie: devinerCategorie(titre), statut: extra && extra.responsable ? 'encours' : '', cree_par: S.moi(), cree_le: u.maintenant() }, extra || {}), { message: false });
  }

  /** Pour un week-end calme : jusqu'à trois propositions (les miens d'abord, puis la réserve). */
  function propositions(n) {
    var moi = S.moi(), l = ouverts().filter(function (x) { return x.statut !== 'attente' && !horsSaison(x) && !tachesLiees(x.id).length && x.duree !== 'long' && (!x.responsable || x.responsable === moi || x.responsable === 'parents'); });
    var miens = trier(l.filter(function (x) { return x.responsable; })), libres = trier(l.filter(function (x) { return !x.responsable; }));
    return miens.concat(libres).slice(0, n || 3);
  }

  /** Bloc « Un chantier ce week-end ? » de la préparation de la semaine. */
  function blocProposer(lun) {
    var l = propositions(3), samedi = D.ajouterJours(lun, 5);
    if (!l.length) return null;
    return h('div', h('p.aide', 'Seulement si le week-end s\'y prête. Un geste suffit pour le placer.'), l.map(function (x) {
      return h('div.etape-ligne', h('div.cliquable', { onclick: function () { ouvrir(x); } }, cat(x.categorie)[1] + ' ' + x.titre, x.duree ? h('span.meta', ' ' + libelle(DUREES, x.duree).toLowerCase()) : null),
        h('div.boutons-conducteur', h('button.puce', { onclick: function () { planifier(x, samedi); } }, 'Samedi ' + D.s2d(samedi).getDate()), h('button.puce', { onclick: function () { planifier(x, D.ajouterJours(samedi, 1)); } }, 'Dimanche ' + D.s2d(D.ajouterJours(samedi, 1)).getDate())));
    }));
  }

  App.pages.chantiers = { titre: 'Projets et chantiers', afficher: afficher, parent: 'plus', editer: editer, ouvrir: ouvrir, trouver: trouver, ouverts: ouverts, noter: noter, suiteTache: suiteTache,
    propositions: propositions, blocProposer: blocProposer, lireEtapes: lireEtapes, devinerCategorie: devinerCategorie };
})(window.App);
