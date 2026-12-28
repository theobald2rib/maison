/* Idées : sorties, visites, voyages, films. Une idée notée en passant, retrouvée le jour où on cherche quoi faire. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  var GENRES = [['sortie', '🌳', 'Sortie, activité'], ['visite', '🏰', 'Visite'], ['voyage', '🧳', 'Voyage, week-end'], ['film', '🎬', 'Film, série'], ['resto', '🍽', 'Restaurant'], ['livre', '📚', 'Livre']];
  var POUR = [['enfants', '🧒 Avec les enfants'], ['famille', '👨‍👩‍👧‍👦 En famille'], ['nous2', '💑 À deux']];
  var filtre = { genre: u.pref('idees_genre') || '', pour: u.pref('idees_pour') || '', faites: false };

  function genre(id) { return GENRES.find(function (g) { return g[0] === id; }) || GENRES[0]; }
  function nomPour(id) { return (POUR.find(function (p) { return p[0] === id; }) || ['', ''])[1]; }

  function afficher(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Idées'), h('p.sous-titre', 'Notez-les au fil de l\'eau, retrouvez-les quand on se demande quoi faire.')),
      h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Idée'))));
    var toutes = S.table('IDEES');
    function puce(cle, valeur, libelle) {
      return h('button.puce' + (filtre[cle] === valeur ? '.active' : ''), { type: 'button', onclick: function () { filtre[cle] = valeur; u.pref('idees_' + cle, valeur); App.app.redessiner(); } }, libelle);
    }
    zone.appendChild(h('div.choix.defile', puce('genre', '', 'Tout'), GENRES.map(function (g) { return puce('genre', g[0], g[1] + ' ' + g[2].split(',')[0]); })));
    zone.appendChild(h('div.choix.defile', puce('pour', '', 'Pour tous'), POUR.map(function (p) { return puce('pour', p[0], p[1]); })));

    var l = toutes.filter(function (x) { return (!filtre.genre || x.genre === filtre.genre) && (!filtre.pour || x.pour === filtre.pour); });
    var aFaire = l.filter(function (x) { return !T.oui(x.fait); }), faites = l.filter(function (x) { return T.oui(x.fait); });
    var auj = D.aujourdhui();
    // Les idées dont la période approche d'abord, puis les plus récentes
    aFaire.sort(function (a, b) {
      var pa = D.estDate(a.periode_du) ? a.periode_du : '9', pb = D.estDate(b.periode_du) ? b.periode_du : '9';
      return pa !== pb ? (pa < pb ? -1 : 1) : String(b.ajoute_le || '').localeCompare(String(a.ajoute_le || ''));
    });
    if (!aFaire.length) zone.appendChild(h('div.vide', h('p', toutes.length ? 'Aucune idée dans ce filtre.' : 'Pas encore d\'idée. Un film conseillé, un parc vu sur Instagram, un week-end dont on rêve : notez-le ici.'),
      h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Noter une idée')));
    zone.appendChild(h('div.liste-idees', aFaire.map(function (x) { return carte(x, auj); })));
    if (faites.length) zone.appendChild(h('details.bloc.deja-fait', h('summary', '✓ Déjà fait (' + faites.length + ')', h('span.chevron', '▾')),
      h('div.liste-idees', faites.map(function (x) { return carte(x, auj); }))));
  }

  function carte(x, auj) {
    var g = genre(x.genre), meta = [];
    if (x.pour) meta.push(nomPour(x.pour));
    if (x.lieu) meta.push('📍 ' + x.lieu);
    if (x.duree) meta.push('⏱ ' + x.duree);
    if (x.cout) meta.push('💶 ' + x.cout);
    var periode = D.estDate(x.periode_du) ? (x.periode_au && x.periode_au !== x.periode_du ? 'Du ' + D.jourCourt(x.periode_du) + ' au ' + D.jourCourt(x.periode_au) : 'Le ' + D.jourCourt(x.periode_du)) : '';
    var proche = periode && x.periode_du >= auj && x.periode_du <= D.ajouterJours(auj, 30);
    return h('div.idee' + (T.oui(x.fait) ? '.faite' : ''), { onclick: function () { editer(x); } },
      h('span.ic-grand', g[1]),
      h('div.corps-idee', h('b', x.titre), meta.length ? h('div.meta', meta.join(' · ')) : null,
        periode ? h('div.meta' + (proche ? '.bientot' : ''), '📅 ' + periode + (proche ? ' · bientôt' : '')) : null,
        x.notes ? h('div.meta.notes-idee', x.notes) : null,
        T.oui(x.fait) && x.note ? h('div.meta', '★'.repeat(+x.note) + '☆'.repeat(5 - +x.note)) : null),
      T.oui(x.fait) ? null : h('button.bouton.discret.petit', { type: 'button', onclick: function (e) { e.stopPropagation(); marquerFaite(x); } }, '✓ Fait'));
  }

  function marquerFaite(x) {
    ui.fiche('« ' + x.titre + ' » : c\'était bien ?', function (f) {
      function bouton(n) { return h('button.bouton', { type: 'button', onclick: function () { S.enregistrer('IDEES', { id: x.id, fait: 'oui', fait_le: D.aujourdhui(), note: n ? String(n) : '' }, { message: 'Bien noté' }); f.fermer(); } }, n ? '★'.repeat(n) : 'Sans note'); }
      return h('div.pile', h('p.aide', 'Une note aide à savoir si on y retourne.'), h('div.choix', [5, 4, 3, 2, 1, 0].map(bouton)));
    });
  }

  function editer(idee) {
    var x = Object.assign({ id: '', genre: filtre.genre || 'sortie', titre: '', pour: filtre.pour || '', lieu: '', periode_du: '', periode_au: '', duree: '', cout: '', lien: '', notes: '', fait: '' }, idee || {});
    ui.fiche(x.id ? x.titre : 'Nouvelle idée', function (f) {
      var titre = ui.entree({ value: x.titre, required: true, autofocus: !x.id, placeholder: 'Ex. : Cité de l\'espace, Le Comte de Monte-Cristo, week-end à Collioure' });
      var choixGenre = ui.liste(GENRES.map(function (g) { return [g[0], g[1] + ' ' + g[2]]; }), x.genre);
      var choixPour = ui.liste([['', 'Pour qui ?']].concat(POUR), x.pour);
      var lieu = ui.entree({ value: x.lieu, placeholder: 'Ville, adresse, plateforme…' });
      var du = ui.entree({ type: 'date', value: x.periode_du }), au = ui.entree({ type: 'date', value: x.periode_au });
      var duree = ui.entree({ value: x.duree, placeholder: 'Ex. : demi-journée, 2 h' }), cout = ui.entree({ value: x.cout, placeholder: 'Ex. : 60 € la famille' });
      var lien = ui.entree({ type: 'url', value: x.lien, placeholder: 'https://…' }), notes = h('textarea', { rows: 3, placeholder: 'Qui l\'a conseillé, à réserver, âge minimum…' }, x.notes);
      // Films et livres : « à deux » par défaut
      choixGenre.addEventListener('change', function () { if ((choixGenre.value === 'film' || choixGenre.value === 'livre') && !choixPour.value) choixPour.value = 'nous2'; });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        S.enregistrer('IDEES', { id: x.id || u.uid('i'), genre: choixGenre.value, titre: titre.value.trim(), pour: choixPour.value, lieu: lieu.value.trim(),
          periode_du: du.value, periode_au: au.value, duree: duree.value.trim(), cout: cout.value.trim(), lien: lien.value.trim(), notes: notes.value,
          ajoute_par: x.ajoute_par || S.moi(), ajoute_le: x.ajoute_le || u.maintenant() }, { message: x.id ? 'Idée enregistrée' : 'Idée notée' });
        f.fermer();
      } },
        ui.champ('L\'idée', ui.vocal ? ui.vocal(titre) : titre),
        h('div.ligne-champs', ui.champ('Genre', choixGenre), ui.champ('Pour', choixPour)),
        ui.champ('Où', lieu),
        h('details.detail-evt', x.periode_du ? { open: true } : {}, h('summary', '📅 Une période ? (facultatif)'),
          h('p.aide', 'Ex. : « aux vacances de printemps », « quand il fera beau ». Un rappel arrive deux semaines avant pour s\'organiser.'),
          h('div.ligne-champs', ui.champ('À partir du', du), ui.champ('Jusqu\'au', au))),
        h('details.detail-evt', h('summary', 'Plus de détails'), h('div.ligne-champs', ui.champ('Durée', duree), ui.champ('Budget', cout)), ui.champ('Lien', lien), ui.champ('Notes', notes)),
        /^https?:\/\//i.test(x.lien || '') ? h('a.lien', { href: x.lien, target: '_blank', rel: 'noopener' }, 'Ouvrir le lien ↗') : null,
        h('div.actions', x.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('IDEES', x.id); f.fermer(); } }, 'Supprimer') : null,
          x.id && T.oui(x.fait) ? h('button.bouton', { type: 'button', onclick: function () { S.enregistrer('IDEES', { id: x.id, fait: '', fait_le: '' }); f.fermer(); } }, 'À refaire') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  App.pages.idees = { titre: 'Idées', afficher: afficher, parent: 'plus', editer: editer };
})(window.App);
