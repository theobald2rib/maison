/* Trajets : qui emmène et qui récupère les enfants, semaine par semaine, en liste ou en grille. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;
  var vue = u.pref('vue_trajets') || 'liste';

  function afficher(zone, params) {
    var auj = D.aujourdhui();
    var lun = params.d && D.estDate(params.d) ? D.lundi(params.d) : D.lundi(auj), dim = D.ajouterJours(lun, 6);
    S.assurerTac(lun, dim);
    var r = S.calcul(lun, dim);
    var d1 = D.s2d(lun), d2 = D.s2d(dim);
    var libelle = 'Du ' + d1.getDate() + (d1.getMonth() !== d2.getMonth() ? ' ' + D.MOIS[d1.getMonth()] : '') + ' au ' + d2.getDate() + ' ' + D.MOIS[d2.getMonth()];
    var sans = r.trajets.filter(function (x) { return !x.qui && x.date >= auj; }).length;

    zone.appendChild(h('div.entete-page',
      h('div.nav-semaine',
        h('a.bouton.icone', { href: '#/trajets?d=' + D.ajouterJours(lun, -7), 'aria-label': 'Semaine précédente' }, '‹'),
        h('div', h('h1', 'Trajets'), h('p.sous-titre', libelle)),
        h('a.bouton.icone', { href: '#/trajets?d=' + D.ajouterJours(lun, 7), 'aria-label': 'Semaine suivante' }, '›')),
      h('div.actions-entete',
        lun !== D.lundi(auj) ? h('a.bouton.discret', { href: '#/trajets' }, 'Aujourd\'hui') : null,
        h('button.bouton.discret', { onclick: function () { ui.ajoutRapide({ mode: 'evenement', date: auj >= lun && auj <= dim ? auj : lun }); } }, '+ Sortie'),
        h('button.bouton.discret', { onclick: function () { App.pages.impression.page(h('div.imp-page.paysage', h('div.imp-titre', 'Trajets de la semaine du ' + D.jourCourt(lun)), App.pages.semaine.grilleTrajets(r, lun))); } }, '🖨 Imprimer'))));

    zone.appendChild(h('div.filtres.vues', [['liste', 'Liste'], ['grille', 'Grille']].map(function (x) {
      return h('button.puce' + (vue === x[0] ? '.active' : ''), { onclick: function () { vue = x[0]; u.pref('vue_trajets', vue); App.app.redessiner(); } }, x[1]);
    })));
    zone.appendChild(sans ? h('p.bandeau-alerte', '🚗 ' + sans + ' trajet' + (sans > 1 ? 's' : '') + ' sans personne désignée') : h('p.calme', 'Tous les trajets ont quelqu\'un. 👍'));

    if (vue === 'grille') { zone.appendChild(App.pages.semaine.grilleTrajets(r, lun)); return; }
    if (!r.trajets.length) { zone.appendChild(h('p.calme', 'Aucun trajet cette semaine. Ils viennent des activités (école, crèche, sport) et de TAC (« T conduite école PD »).')); return; }
    var jour = '', bloc = null;
    r.trajets.forEach(function (x) {
      if (x.date !== jour) {
        jour = x.date;
        bloc = h('section.bloc' + (x.date < auj ? '.passe' : ''), h('h2', x.date === auj ? 'Aujourd\'hui' : D.jourLong(x.date).replace(/^./, function (c) { return c.toUpperCase(); })));
        zone.appendChild(bloc);
      }
      bloc.appendChild(h('div.trajet' + (x.qui ? '' : '.manque'),
        h('span.heure', D.heureLisible(x.heure)),
        h('div', { onclick: function () { ui.ficheOccurrence(x.occ); } },
          h('div', (x.sens === 'aller' ? 'Emmener ' : 'Récupérer ') + T.enumerer(x.personnes.map(S.nom))),
          h('div.meta', x.titre + (x.lieu && T.norm(x.lieu) !== T.norm(x.titre) ? ', ' + x.lieu : '') + (x.depuis_tac ? ' · noté dans TAC' : ''))),
        ui.boutonsTrajet(x)));
    });
    zone.appendChild(h('p.aide', 'Touchez une initiale pour dire qui fait le trajet ; « + » pour quelqu\'un d\'autre (famille, ami, baby-sitter). Pour l\'école et la crèche, une tâche « prévenir » est créée la veille.'));
  }

  App.pages.trajets = { titre: 'Trajets', afficher: afficher, parent: 'plus' };
})(window.App);
