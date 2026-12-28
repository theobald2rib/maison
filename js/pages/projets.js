/**
 * Événements à organiser : anniversaire, soirée, baptême, communion… Une date, des invités, et une liste
 * d'étapes datées par rapport au jour J (invitations à J-21, gâteau à J-7…). Chaque étape devient une tâche
 * au bon moment, qu'on confie à l'un ou l'autre et qu'on coche comme les autres.
 */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  var MODELES = {
    anniversaire: { nom: 'Anniversaire d\'enfant', icone: '🎂', etapes: [
      [35, 'Choisir la date, le lieu et le thème'], [28, 'Faire la liste des invités'], [21, 'Envoyer les invitations'], [10, 'Relancer et compter les réponses'],
      [7, 'Commander ou prévoir le gâteau, les bougies'], [7, 'Acheter le cadeau'], [5, 'Prévoir les jeux et activités'], [4, 'Acheter les petits cadeaux pour les invités'],
      [3, 'Faire les courses (goûter, boissons)'], [2, 'Préparer la décoration'], [1, 'Préparer la maison et le matériel'], [0, 'Penser aux photos'], [-3, 'Remercier pour les cadeaux']] },
    soiree: { nom: 'Soirée ou dîner à la maison', icone: '🥂', etapes: [
      [21, 'Fixer la date et la liste des invités'], [14, 'Inviter'], [7, 'Choisir le menu'], [7, 'Réserver la baby-sitter si besoin'], [3, 'Faire les courses'],
      [1, 'Préparer ce qui peut l\'être à l\'avance'], [0, 'Mettre la table, ranger, coucher les enfants']] },
    sacrement: { nom: 'Baptême, communion, confirmation', icone: '🕊', etapes: [
      [120, 'Fixer la date avec la paroisse'], [90, 'Réserver la salle ou le traiteur'], [75, 'Choisir parrain et marraine, prévenir'], [60, 'Envoyer les faire-part ou invitations'],
      [45, 'Préparation avec la paroisse'], [30, 'Prévoir la tenue'], [21, 'Commander les dragées et le gâteau'], [14, 'Compter les réponses'], [10, 'Plan de table'],
      [7, 'Courses et boissons'], [2, 'Décoration et matériel'], [-7, 'Remerciements']] },
    fete: { nom: 'Autre fête', icone: '🎉', etapes: [[21, 'Fixer la date et les invités'], [14, 'Inviter'], [7, 'Prévoir le repas'], [3, 'Courses'], [1, 'Préparer']] }
  };

  function projet(id) { return S.table('PROJETS').find(function (x) { return x.id === id; }); }
  function etapes(id) { return S.table('PROJET_ETAPES').filter(function (e) { return e.projet === id; }); }
  function tachesDe(p) {
    return S.calcul(D.ajouterJours(p.date, -400), D.ajouterJours(p.date, 30)).taches.filter(function (t) { return t.projet === p.id; });
  }
  function progression(p) {
    var t = tachesDe(p);
    return { faits: t.filter(function (x) { return x.fait; }).length, total: t.length };
  }

  /* ---------- Liste ---------- */

  function afficher(zone, params) {
    if (params.id && projet(params.id)) { afficherProjet(zone, projet(params.id)); return; }
    var auj = D.aujourdhui();
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Événements à organiser'), h('p.sous-titre', 'Anniversaires, soirées, baptêmes… avec les étapes qui arrivent au bon moment.')),
      h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Événement à organiser'))));
    var tous = S.table('PROJETS').filter(function (p) { return p.actif !== 'non'; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var avenir = tous.filter(function (p) { return p.date >= D.ajouterJours(auj, -7); }), passes = tous.filter(function (p) { return p.date < D.ajouterJours(auj, -7); }).reverse();
    if (!avenir.length) zone.appendChild(h('p.calme', 'Rien à organiser pour l\'instant.'));
    zone.appendChild(h('div.domaines', avenir.map(carte)));
    if (passes.length) zone.appendChild(h('details', h('summary', 'Passés (' + passes.length + ')'), h('div.domaines', passes.slice(0, 12).map(carte))));
    zone.appendChild(h('section.bloc', h('h2', 'Modèles'), h('p.aide', 'Chaque modèle crée sa liste d\'étapes, à adapter ensuite.'),
      h('div.idees', Object.keys(MODELES).map(function (k) {
        var m = MODELES[k];
        return h('div.idee', h('div', h('b', m.icone + ' ' + m.nom), h('div.meta', m.etapes.length + ' étapes, de J-' + m.etapes[0][0] + ' à J' + (m.etapes[m.etapes.length - 1][0] < 0 ? '+' + (-m.etapes[m.etapes.length - 1][0]) : ''))),
          h('button.bouton', { onclick: function () { editer({ genre: k }); } }, 'Utiliser'));
      }))));
  }

  function carte(p) {
    var pr = progression(p), m = MODELES[p.genre] || MODELES.fete, j = D.ecart(D.aujourdhui(), p.date);
    return h('a.domaine.carte-lien', { href: '#/projets?id=' + p.id },
      h('div.tete-domaine', h('span.ic-grand', m.icone), h('div', h('b', p.nom), h('div.meta', D.jourLong(p.date) + (p.heure ? ' à ' + D.heureLisible(p.heure) : '') +
        (j > 0 ? ' · dans ' + j + ' jour' + (j > 1 ? 's' : '') : j === 0 ? ' · aujourd\'hui' : '')))),
      h('div.progression', h('span', { style: { width: (pr.total ? pr.faits / pr.total * 100 : 0) + '%' } })),
      h('span.meta', pr.faits + ' / ' + pr.total + ' étapes faites'));
  }

  /* ---------- Un événement ---------- */

  function afficherProjet(zone, p) {
    var m = MODELES[p.genre] || MODELES.fete, j = D.ecart(D.aujourdhui(), p.date);
    var pr = progression(p);
    zone.appendChild(h('div.entete-page',
      h('div', h('h1', m.icone + ' ' + p.nom), h('p.sous-titre', D.jourLong(p.date).replace(/^./, function (x) { return x.toUpperCase(); }) + (p.heure ? ' à ' + D.heureLisible(p.heure) : '') +
        (p.lieu ? ' · ' + p.lieu : '') + (j > 0 ? ' · J-' + j : j === 0 ? ' · c\'est aujourd\'hui' : ''))),
      h('div.actions-entete', h('a.bouton.discret', { href: '#/projets' }, '‹ Événements'), h('button.bouton.discret', { onclick: function () { editer(p); } }, '✎ Modifier'),
        h('button.bouton.principal', { onclick: function () { editerEtape(p, null); } }, '+ Étape'))));
    zone.appendChild(h('div.progression.grande', h('span', { style: { width: (pr.total ? pr.faits / pr.total * 100 : 0) + '%' } })));
    var infos = [];
    if (p.personnes) infos.push(h('p', h('b', 'Pour : '), T.enumerer(Moteur.individus(p.personnes, S.donnees()).map(S.nom))));
    if (p.invites) infos.push(h('p', h('b', 'Invités : '), p.invites));
    if (p.budget) infos.push(h('p', h('b', 'Budget : '), p.budget));
    if (p.notes) infos.push(h('p', p.notes));
    infos.push(App.pages.petits.blocPhotos(p.photos, function (l) { S.enregistrer('PROJETS', { id: p.id, photos: l.join(',') }, { message: 'Enregistré' }); }));
    zone.appendChild(h('section.bloc.infos', infos));
    var parEtape = {};
    tachesDe(p).forEach(function (t) { parEtape[t.id.slice(5)] = t; });
    var liste = etapes(p.id).slice().sort(function (a, b) { return (+b.avant || 0) - (+a.avant || 0) || (+a.ordre || 0) - (+b.ordre || 0); });
    zone.appendChild(h('section.bloc', h('h2', 'Étapes', h('span.compte', pr.faits + ' / ' + pr.total)),
      h('p.aide', 'Chaque étape arrive dans les tâches à sa date. Touchez une initiale pour la confier, ✎ pour la modifier.'),
      h('div.taches', liste.map(function (e) {
        var t = parEtape[e.id];
        var quand = +e.avant > 0 ? 'J-' + e.avant : +e.avant < 0 ? 'J+' + (-e.avant) : 'Jour J';
        var ligne = t ? ui.ligneTache(t, { jour: true, attribution: true }) : h('div.tache', h('span', e.titre));
        ligne.insertBefore(h('span.jour-j', quand), ligne.firstChild);
        ligne.appendChild(h('button.icone.petit', { 'aria-label': 'Modifier l\'étape', onclick: function () { editerEtape(p, e); } }, '✎'));
        return ligne;
      }))));
  }

  function editer(proj) {
    var p = Object.assign({ id: '', nom: '', genre: 'anniversaire', date: '', heure: '', lieu: '', personnes: '', invites: '', budget: '', notes: '', actif: 'oui' }, proj || {});
    ui.fiche(p.id ? p.nom : 'Nouvel événement à organiser', function (f) {
      var genre = ui.liste(Object.keys(MODELES).map(function (k) { return [k, MODELES[k].icone + ' ' + MODELES[k].nom]; }), p.genre);
      var nom = ui.entree({ value: p.nom, required: true, placeholder: 'Ex. : Les 7 ans de Jeanne', autofocus: !p.id });
      var date = ui.entree({ type: 'date', value: p.date, required: true }), heure = ui.entree({ type: 'time', value: p.heure });
      var lieu = ui.entree({ value: p.lieu }), pers = ui.choixPersonnes({ multiple: true, valeur: p.personnes });
      var invites = h('textarea', { rows: 2, placeholder: 'Noms ou nombre d\'invités' }, p.invites), budget = ui.entree({ value: p.budget }), notes = h('textarea', { rows: 2 }, p.notes);
      var modele = h('input', { type: 'checkbox', checked: !p.id });
      var versTac = h('input', { type: 'checkbox', checked: false });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var id = p.id || u.uid('pj');
        S.enregistrer('PROJETS', { id: id, nom: nom.value.trim(), genre: genre.value, date: date.value, heure: heure.value, lieu: lieu.value.trim(), personnes: pers.valeur(),
          invites: invites.value, budget: budget.value.trim(), notes: notes.value, actif: 'oui' }, { message: p.id ? 'Modifié' : 'Événement créé' });
        if (!p.id && modele.checked) (MODELES[genre.value] || MODELES.fete).etapes.forEach(function (x, i) {
          S.enregistrer('PROJET_ETAPES', { id: u.uid('pe'), projet: id, titre: x[1], avant: x[0], responsable: '', notes: '', ordre: i }, { message: false });
        });
        if (versTac.checked) S.enregistrerEvenement({ titre: nom.value.trim(), type: 'fete', date: date.value, debut: heure.value, journee: heure.value ? '' : 'oui', personnes: pers.valeur(), lieu: lieu.value.trim() }, true);
        f.fermer();
        if (!p.id) location.hash = '#/projets?id=' + id;
      } }, h('div.ligne-champs', ui.champ('Type', genre), ui.champ('Nom', nom)), h('div.ligne-champs', ui.champ('Date', date), ui.champ('Heure', heure), ui.champ('Lieu', lieu)),
        ui.champ('Pour qui', pers), ui.champ('Invités', invites), h('div.ligne-champs', ui.champ('Budget', budget)), ui.champ('Notes', notes),
        p.id ? null : h('label.case', modele, ' Créer les étapes du modèle (modifiables ensuite)'),
        p.id || !S.etat.tacConfigure ? null : h('label.case', versTac, ' Ajouter aussi la date à l\'agenda TAC'),
        h('div.actions', p.id ? h('button.bouton.danger', { type: 'button', onclick: function () {
          etapes(p.id).forEach(function (e) { S.supprimer('PROJET_ETAPES', e.id, { message: false }); });
          S.supprimer('PROJETS', p.id, { message: 'Événement supprimé' }); f.fermer(); location.hash = '#/projets';
        } }, 'Supprimer') : null, h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  function editerEtape(p, etape) {
    var e = Object.assign({ id: '', projet: p.id, titre: '', avant: 7, responsable: '', notes: '', ordre: etapes(p.id).length }, etape || {});
    ui.fiche(e.id ? 'Modifier l\'étape' : 'Nouvelle étape', function (f) {
      var titre = ui.entree({ value: e.titre, required: true, autofocus: !e.id });
      var avant = ui.entree({ type: 'number', min: -60, max: 365, value: e.avant });
      var resp = ui.choixPersonnes({ valeur: e.responsable, roles: ['parent'], avecVide: true, libelleVide: 'À attribuer' });
      var aide = h('p.aide');
      function maj() { var n = +avant.value || 0; aide.textContent = 'Soit le ' + D.jourLong(D.ajouterJours(p.date, -n)) + (n < 0 ? ' (après l\'événement).' : '.'); }
      avant.addEventListener('input', maj); maj();
      return h('form.pile', { onsubmit: function (ev) {
        ev.preventDefault();
        S.enregistrer('PROJET_ETAPES', { id: e.id || u.uid('pe'), projet: p.id, titre: titre.value.trim(), avant: +avant.value || 0, responsable: resp.valeur(), notes: e.notes, ordre: e.ordre });
        f.fermer();
      } }, ui.champ('Étape', titre), ui.champ('Combien de jours avant', avant, 'Négatif pour après (ex. -3 : remerciements trois jours après).'), aide,
        ui.champ('Qui s\'en occupe', resp),
        h('div.actions', e.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('PROJET_ETAPES', e.id, { message: 'Étape supprimée' }); f.fermer(); } }, 'Supprimer') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  App.pages.projets = { titre: 'Événements à organiser', afficher: afficher, parent: 'plus', progression: progression, editer: editer, MODELES: MODELES };
})(window.App);
