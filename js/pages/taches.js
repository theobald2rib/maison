/* Tâches : la liste au fil de l'eau, où l'on répartit qui fait quoi tâche par tâche ; rappels et démarches. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  var periode = u.pref('taches_periode') || 'semaine';
  var qui = u.pref('taches_qui') || '';
  var voirFaites = !!u.pref('taches_faites');

  function bornes() {
    var auj = D.aujourdhui(), lun = D.lundi(auj);
    if (periode === 'jour') return [auj, auj];
    if (periode === 'prochaine') return [D.ajouterJours(lun, 7), D.ajouterJours(lun, 13)];
    if (periode === 'quatre') return [auj, D.ajouterJours(auj, 27)];
    return [lun, D.ajouterJours(lun, 6)];
  }

  function garder(t) {
    if (!voirFaites && t.fait) return false;
    if (qui === 'libre') return !t.responsable;
    if (qui === 'moi') return t.responsable === S.moi() || t.responsable === 'parents';
    if (qui) return t.responsable === qui || t.responsable === 'parents';
    return true;
  }

  function puce(actif, texte, fn, couleur) {
    return h('button.puce' + (actif ? '.active' : ''), { style: couleur ? { '--c': couleur } : null, onclick: fn }, texte);
  }

  function afficher(zone) {
    var b = bornes(), auj = D.aujourdhui();
    S.assurerTac(b[0], b[1]);
    var r = S.calcul(b[0], b[1]);
    var toutes = r.taches.filter(garder);
    var libres = r.taches.filter(function (t) { return !t.fait && !t.responsable; }).length;
    zone.appendChild(h('div.entete-page',
      h('div', h('h1', 'Tâches'), h('p.sous-titre', libres ? libres + ' tâche' + (libres > 1 ? 's' : '') + ' à attribuer' : 'Tout est attribué')),
      h('div.actions-entete',
        
        h('a.bouton.discret', { href: '#/paspresse' }, '🗂 Pas pressé'), h('a.bouton.discret', { href: '#/echeances' }, '⏳ Avant le…'),
        h('button.bouton.principal', { onclick: function () { ui.ajoutRapide({ mode: 'tache' }); } }, '+ Tâche'))));

    var f1 = h('div.filtres');
    [['jour', 'Aujourd\'hui'], ['semaine', 'Cette semaine'], ['prochaine', 'Semaine prochaine'], ['quatre', '4 semaines']].forEach(function (x) {
      f1.appendChild(puce(periode === x[0], x[1], function () { periode = x[0]; u.pref('taches_periode', periode); App.app.redessiner(); }));
    });
    f1.appendChild(h('span.espace'));
    f1.appendChild(h('label.case', h('input', { type: 'checkbox', checked: voirFaites, onchange: function (e) { voirFaites = e.target.checked; u.pref('taches_faites', voirFaites); App.app.redessiner(); } }), ' Voir les faites'));
    zone.appendChild(f1);
    var f2 = h('div.filtres');
    [['', 'Tout le monde'], ['libre', 'À attribuer'], ['moi', 'Moi']].forEach(function (x) {
      f2.appendChild(puce(qui === x[0], x[1], function () { qui = x[0]; u.pref('taches_qui', qui); App.app.redessiner(); }));
    });
    S.parents().forEach(function (p) {
      f2.appendChild(puce(qui === p.id, p.nom, function () { qui = p.id; u.pref('taches_qui', qui); App.app.redessiner(); }, p.couleur));
    });
    zone.appendChild(f2);
    zone.appendChild(h('p.aide', 'Touchez une initiale pour confier une tâche (« 2 » = vous deux), ou la pastille pour changer de responsable.'));

    // Rappels et démarches (appeler, écrire, prendre rendez-vous…)
    var rappels = toutes.filter(function (t) { return t.source === 'manuel' && t.genre && t.genre !== 'autre'; });
    if (rappels.length) zone.appendChild(h('section.bloc', h('h2', '🔔 Rappels et démarches'), h('div.taches', rappels.map(function (t) { return ui.ligneTache(t, { jour: true, attribution: !t.responsable }); }))));

    var avant = r.avant.filter(garder);
    if (avant.length) zone.appendChild(h('details.bloc.bloc-avant', { open: avant.some(function (t) { return t.rappel.actif; }) }, h('summary', h('b', '⏳ À faire avant une date (' + avant.length + ')'), h('span.chevron', '▾')), avant.map(function (t) {
      return t.rappel.actif ? ui.ligneAvant(t) : h('div.a-avant', ui.ligneTache(t, { attribution: !t.responsable }), h('div.actions-avant', h('span.meta', ui.dansJours(t.rappel.reste) + ' · on en reparle ' + D.jourCourt(t.rappel.prochain))));
    }), h('a.lien', { href: '#/echeances' }, 'Toutes les échéances ›')));

    var autres = toutes.filter(function (t) { return rappels.indexOf(t) < 0; });
    var retard = autres.filter(function (t) { return t.date && t.date < b[0]; });
    if (retard.length && b[0] <= D.aujourdhui()) zone.appendChild(ui.blocRetards(retard.filter(function (t) { return !t.fait; })) || h('span'));
    var aPlacer = autres.filter(function (t) { return !t.date && t.semaine; });
    if (aPlacer.length) zone.appendChild(h('a.bandeau-alerte.rentree', { href: '#/semaine?d=' + aPlacer.map(function (t) { return t.semaine; }).sort()[0] }, '📝 ' + aPlacer.length + ' tâche' + (aPlacer.length > 1 ? 's' : '') + ' à placer dans la semaine ›'));
    var sansDate = autres.filter(function (t) { return !t.date && !t.semaine; });
    if (sansDate.length) zone.appendChild(h('section.bloc', h('h2', 'Dès que possible'), h('div.taches', sansDate.map(function (t) { return ui.ligneTache(t, { attribution: !t.responsable }); }))));

    for (var d = b[0]; d <= b[1]; d = D.ajouterJours(d, 1)) {
      var duJour = autres.filter(function (t) { return t.date === d; });
      if (!duJour.length) continue;
      var faites = duJour.filter(function (t) { return t.fait; }).length;
      var titreJour = D.jourLong(d).replace(/^./, function (x) { return x.toUpperCase(); });
      var lignes = h('div.taches', duJour.map(function (t) { return ui.ligneTache(t, { attribution: !t.responsable }); }));
      if (d < auj) {
        var reste = duJour.filter(function (t) { return !t.fait && (t.limite || t.source === 'manuel'); }).length;
        zone.appendChild(h('details.bloc.jour.passe', h('summary', h('b', titreJour), h('span.resume-jour' + (reste ? '.reste' : ''), reste ? reste + ' à rattraper' : 'passé'), h('span.chevron', '▾')), lignes));
      } else {
        zone.appendChild(h('section.bloc' + (d === auj ? '.jour-courant' : ''),
          h('h2', titreJour, d === auj ? h('span.badge', 'aujourd\'hui') : null, voirFaites ? h('span.compte', faites + ' / ' + duJour.length) : null), lignes));
      }
    }
    if (!toutes.length) zone.appendChild(h('p.calme', 'Aucune tâche avec ces filtres.'));

    var ech = r.echeances.filter(function (e) { return ['en_retard', 'rdv_pris', 'rdv_passe'].indexOf(e.statut) >= 0; }).slice(0, 6);
    if (ech.length) zone.appendChild(h('section.bloc', h('h2', '🗓 Rendez-vous et échéances à suivre'), ech.map(App.pages.echeances.ligne), h('a.lien', { href: '#/echeances' }, 'Toutes les échéances')));
  }

  App.pages.taches = { titre: 'Tâches', afficher: afficher };
})(window.App);
