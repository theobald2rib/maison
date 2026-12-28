/* Impression : la semaine sur une page A4 paysage (pour le frigo) et la liste de courses. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store;

  function imprimer(contenu) {
    var ancien = document.getElementById('zone-impression');
    if (ancien) ancien.remove();
    var z = h('div#zone-impression', contenu);
    document.body.appendChild(z);
    document.body.classList.add('impression');
    function fin() { document.body.classList.remove('impression'); z.remove(); window.removeEventListener('afterprint', fin); }
    window.addEventListener('afterprint', fin);
    setTimeout(function () { window.print(); }, 50);
  }

  function initiales(id) { return id ? S.nom(id).slice(0, 2) : '?'; }

  function semaine(lun) {
    var dim = D.ajouterJours(lun, 6);
    var r = S.calcul(lun, dim);
    var d1 = D.s2d(lun), d2 = D.s2d(dim);
    var grille = h('div.imp-semaine');
    for (var i = 0; i < 7; i++) {
      var d = D.ajouterJours(lun, i);
      var occ = r.occurrences.filter(function (o) { return o.date <= d && o.date_fin >= d && !o.annule; });
      var taches = r.taches.filter(function (t) { return t.date === d; });
      var soir = App.pages.menus.texteRepas(d, 'soir', true);
      grille.appendChild(h('div.imp-jour',
        h('div.imp-tete', D.JOURS[D.jourSemaine(d)] + ' ' + D.s2d(d).getDate()),
        h('div.imp-ev', occ.map(function (o) {
          return h('div', h('b', o.journee ? '' : o.debut.replace(':', 'h') + ' '), o.titre,
            o.personnes.length && o.personnes.length < 4 ? ' (' + o.personnes.map(S.nom).join(', ') + ')' : '', o.conducteur ? ' 🚗' + initiales(o.conducteur) : '');
        })),
        h('div.imp-taches', taches.map(function (t) {
          return h('div', h('span.imp-case', t.fait ? '✓' : ''), t.titre, h('span.imp-resp', initiales(t.responsable)));
        })),
        soir ? h('div.imp-menu', '🍽 ' + soir) : null));
    }
    var retards = r.taches.filter(function (t) { return t.date < lun || !t.date; });
    imprimer(h('div.imp-page.paysage',
      h('div.imp-titre', 'Semaine du ' + d1.getDate() + ' ' + D.MOIS[d1.getMonth()] + ' au ' + d2.getDate() + ' ' + D.MOIS[d2.getMonth()],
        h('span.imp-legende', S.parents().map(function (p) { return p.nom.slice(0, 2) + ' = ' + p.nom; }).join(' · ') + ' · ? = à attribuer')),
      retards.length ? h('div.imp-retards', h('b', 'À faire au plus vite : '), retards.map(function (t) { return '☐ ' + t.titre; }).join('   ')) : null,
      grille));
  }

  function courses(liste) {
    var restants = S.table('COURSES').filter(function (c) { return !T.oui(c.achete) && (!liste || (c.liste || 'grosses') === liste); });
    var ordre = App.pages.courses.RAYONS.map(function (r) { return r[0]; });
    var parRayon = {};
    restants.forEach(function (c) { (parRayon[c.rayon || 'Divers'] = parRayon[c.rayon || 'Divers'] || []).push(c); });
    imprimer(h('div.imp-page',
      h('div.imp-titre', (liste === 'petites' ? 'Petites courses' : liste === 'grosses' ? 'Grosses courses' : 'Courses') + ' du ' + D.jourCourt(D.aujourdhui())),
      h('div.imp-courses', Object.keys(parRayon).sort(function (a, b) { return ordre.indexOf(a) - ordre.indexOf(b); }).map(function (r) {
        return h('div.imp-rayon', h('b', r), parRayon[r].map(function (c) { return h('div', '☐ ' + (c.urgence === 'urgent' ? '(urgent) ' : '') + c.article + (c.quantite ? ' × ' + c.quantite : '')); }));
      }))));
  }

  App.pages.impression = { semaine: semaine, courses: courses, page: imprimer };
})(window.App);
