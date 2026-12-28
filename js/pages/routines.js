/* Routines : ce qui revient chaque semaine (goûter, devoirs, bains, linge…). On le décrit une fois, l'outil l'écrit chaque jour. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;
  var JOURS = [['1', 'L'], ['2', 'M'], ['3', 'M'], ['4', 'J'], ['5', 'V'], ['6', 'S'], ['7', 'D']];

  // Les choses écrites presque chaque jour
  var SUGGESTIONS = [
    { titre: 'Boîtes à goûter', jours: '1,2,4,5', moment: 'matin' },
    { titre: 'Sortir le déjeuner', jours: '1,3,5,6', moment: 'matin' },
    { titre: 'Préparer le repas', jours: '2,4', moment: 'matin' },
    { titre: 'Plateau goûter', jours: '1,2,3,4,5,6,7', moment: 'midi' },
    { titre: 'Observations', jours: '1,2,3,4,5,6,7', moment: 'apresmidi', privee: true },
    { titre: 'Devoirs et piano', jours: '1,2,4,6,7', moment: 'apresmidi' },
    { titre: 'Bains', jours: '2,4,7', moment: 'soir' },
    { titre: 'Sèche-linge', jours: '3,6,7', moment: 'matin' },
    { titre: 'Plier le linge + repassage', jours: '3,6', moment: 'apresmidi' },
    { titre: 'Préparer les affaires du lendemain', jours: '7,1,2,3,4', moment: 'soir' },
    { titre: 'Ongles des enfants', jours: '7', moment: 'soir' },
    { titre: 'Changer les draps', jours: '6', moment: 'matin', toutes_les: 2 }
  ];

  function routines() { return S.table('REGLES').filter(function (r) { return T.oui(r.routine) && r.declencheur === 'recurrente'; }); }
  function nomMoment(m) { return (ui.MOMENTS.find(function (x) { return x[0] === m; }) || ['', 'Dans la journée'])[1]; }
  function joursLisibles(j) {
    var l = T.liste(j).map(Number).sort();
    if (l.length === 7) return 'tous les jours';
    if (l.join() === '1,2,3,4,5') return 'en semaine';
    if (l.join() === '1,2,4,5') return 'jours d\'école';
    return l.map(function (x) { return D.JOURS[x].slice(0, 3); }).join(', ');
  }

  function creer(s) {
    S.enregistrer('REGLES', { id: u.uid('r-'), nom: s.titre, titre: s.titre, actif: 'oui', declencheur: 'recurrente', frequence: 'semaine', toutes_les: s.toutes_les || 1,
      jours: s.jours, depuis: D.lundi(D.aujourdhui()), moment: s.moment || '', routine: 'oui', responsable: s.responsable || S.moi(), privee: s.privee ? S.moi() : '',
      decalage: 0, heure: '' }, { message: false });
  }

  function afficher(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Routines'), h('p.sous-titre', 'Ce qui revient chaque semaine. Écrit une fois, l\'outil le remet chaque jour dans « Ma journée ».')),
      h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Routine'))));
    var l = routines();
    var parMoment = {};
    l.forEach(function (r) { (parMoment[r.moment || ''] = parMoment[r.moment || ''] || []).push(r); });
    ui.MOMENTS.concat([['', 'Dans la journée']]).forEach(function (m) {
      var rs = parMoment[m[0]];
      if (!rs) return;
      zone.appendChild(h('section.bloc', h('h2', m[1]), rs.map(function (r) {
        return h('div.routine-ligne', { onclick: function () { editer(r); } },
          h('div', h('b', r.titre), h('div.meta', joursLisibles(r.jours) + (+r.toutes_les > 1 ? ', une semaine sur ' + r.toutes_les : '') + ' · ' + S.nom(r.responsable || '') + (r.privee ? ' · 🔒' : ''))),
          h('span.fleche', '›'));
      })));
    });
    // Suggestions
    var deja = l.map(function (r) { return T.norm(r.titre); });
    var sug = SUGGESTIONS.filter(function (s) { return deja.indexOf(T.norm(s.titre)) < 0; });
    if (sug.length) {
      var choisis = {};
      var bloc = h('section.bloc.suggestions-routines', h('h2', l.length ? 'D\'autres idées' : 'Pour commencer'),
        h('p.aide', 'Tirées de la liste de la semaine. Cochez celles qui vous servent ; les jours se modifient ensuite.'));
      sug.forEach(function (s, i) {
        var c = h('input', { type: 'checkbox', checked: !l.length });
        choisis[i] = c;
        bloc.appendChild(h('label.routine-sug', c, h('span', h('b', s.titre), h('span.meta', ' · ' + joursLisibles(s.jours) + ' · ' + nomMoment(s.moment).replace(/^\S+ /, '').toLowerCase() + (s.privee ? ' · 🔒' : '')))));
      });
      bloc.appendChild(h('button.bouton.principal', { type: 'button', onclick: function () {
        var n = 0;
        sug.forEach(function (s, i) { if (choisis[i].checked) { creer(s); n++; } });
        u.toast(n ? n + ' routine' + (n > 1 ? 's' : '') + ' ajoutée' + (n > 1 ? 's' : '') : 'Cochez au moins une routine', { erreur: !n });
      } }, 'Ajouter les routines cochées'));
      zone.appendChild(bloc);
    }
  }

  function editer(regle) {
    var r = Object.assign({ id: '', titre: '', jours: '1,2,3,4,5', moment: 'matin', responsable: S.moi(), privee: '', toutes_les: 1 }, regle || {});
    ui.fiche(r.id ? r.titre : 'Nouvelle routine', function (f) {
      var titre = ui.entree({ value: r.titre, required: true, autofocus: !r.id, placeholder: 'Ex. : Bains, devoirs, sortir le déjeuner' });
      var jours = T.liste(r.jours);
      var choixJ = h('div.jours-routine', JOURS.map(function (j) {
        var b = h('button.jour-placer' + (jours.indexOf(j[0]) >= 0 ? '.actif' : ''), { type: 'button', title: D.JOURS[+j[0]], onclick: function () {
          var i = jours.indexOf(j[0]); if (i >= 0) jours.splice(i, 1); else jours.push(j[0]); b.classList.toggle('actif');
        } }, j[1]);
        return b;
      }));
      var moment = ui.liste(ui.MOMENTS.concat([['', 'Dans la journée']]), r.moment || '');
      var freq = ui.liste([['1', 'Chaque semaine'], ['2', 'Une semaine sur deux']], String(r.toutes_les || 1));
      var qui = ui.choixPersonnes({ valeur: r.responsable, roles: ['parent'], avecDeux: true, avecVide: true, libelleVide: 'À attribuer' });
      var privee = h('input', { type: 'checkbox', checked: !!r.privee });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        if (!jours.length) { u.toast('Choisissez au moins un jour', { erreur: true }); return; }
        var t = titre.value.trim();
        S.enregistrer('REGLES', { id: r.id || u.uid('r-'), nom: t, titre: t, actif: 'oui', declencheur: 'recurrente', frequence: 'semaine', toutes_les: freq.value,
          jours: jours.sort().join(','), depuis: r.depuis || D.lundi(D.aujourdhui()), moment: moment.value, routine: 'oui', responsable: qui.valeur(), privee: privee.checked ? (r.privee || S.moi()) : '',
          decalage: 0, heure: '' }, { message: 'Routine enregistrée' });
        f.fermer();
      } },
        ui.champ('Quoi', titre), ui.champ('Quels jours', choixJ), h('div.ligne-champs', ui.champ('Moment', moment), ui.champ('Rythme', freq)),
        ui.champ('Qui', qui), h('label.case', privee, ' 🔒 Seulement pour moi'),
        h('div.actions', r.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('REGLES', r.id); f.fermer(); } }, 'Supprimer') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  App.pages.routines = { titre: 'Routines', afficher: afficher, parent: 'plus', routines: routines };
})(window.App);
