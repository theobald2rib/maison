/* Mes notes : un carnet à soi (mots, photos, vocaux), sans date ni case à cocher. Personnel par défaut, partageable note par note. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui, cherche = '';

  function visibles() {
    return S.table('NOTES').filter(function (n) { return !n.privee || n.privee === S.moi(); })
      .sort(function (a, b) { return (T.oui(b.epinglee) ? 1 : 0) - (T.oui(a.epinglee) ? 1 : 0) || (a.modifiee_le < b.modifiee_le ? 1 : -1); });
  }
  function garder(texte, photos) {
    S.enregistrer('NOTES', { id: u.uid('no'), texte: texte, photos: (photos || []).join(','), epinglee: '', privee: S.moi(), cree_par: S.moi(), modifiee_le: u.maintenant() }, { message: 'Gardé dans vos notes' });
  }
  function editer(note) {
    var n = Object.assign({ id: '', texte: '', photos: '', epinglee: '', privee: S.moi(), cree_par: S.moi() }, note || {}), autre = S.parents().find(function (p) { return p.id !== S.moi(); });
    ui.fiche(n.id ? 'Note' : 'Nouvelle note', function (f) {
      var z = h('textarea.note-carnet', { rows: 9, autofocus: !n.id, placeholder: 'La première ligne sert de titre' }), pieces = T.liste(n.photos);
      z.value = n.texte;
      var epingle = h('input', { type: 'checkbox', checked: T.oui(n.epinglee) }), partage = h('input', { type: 'checkbox', checked: !n.privee });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        if (!z.value.trim() && !pieces.length) { u.toast('La note est vide', { erreur: true }); return; }
        S.enregistrer('NOTES', { id: n.id || u.uid('no'), texte: z.value.trim(), photos: pieces.join(','), epinglee: epingle.checked ? 'oui' : '', privee: partage.checked ? '' : S.moi(), cree_par: n.cree_par, modifiee_le: u.maintenant() }, { message: 'Note gardée' });
        f.fermer();
      } }, ui.vocalZone(z), App.pages.petits.blocPhotos(pieces, function (l) { pieces = l; }),
        h('label.case', epingle, ' 📌 Garder en haut'),
        autre && n.cree_par === S.moi() ? h('label.case', partage, ' Partager avec ' + autre.nom) : null,
        h('div.actions',
          n.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('NOTES', n.id, { message: 'Note supprimée' }); f.fermer(); } }, 'Supprimer') : null,
          h('button.bouton.discret', { type: 'button', onclick: function () { if (!z.value.trim()) return; f.fermer(); ui.ajoutRapide({ mode: 'note', texte: z.value.trim() }); } }, '✓ En faire des tâches'),
          h('button.bouton.principal', { type: 'submit' }, 'Garder')));
    });
  }
  function afficher(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Mes notes'), h('p.sous-titre', 'Rien que pour vous, sauf celles que vous partagez.')), h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Note'))));
    var toutes = visibles();
    if (!toutes.length) { zone.appendChild(h('p.calme', 'Une idée, une mesure, une référence, une réflexion : tout ce qui n\'est pas à faire.')); return; }
    if (toutes.length > 5) {
      var c = ui.entree({ type: 'search', placeholder: 'Rechercher dans mes notes', value: cherche, 'aria-label': 'Rechercher dans mes notes' });
      c.addEventListener('input', u.debounce(function () { cherche = c.value; App.app.redessiner(); }, 200));
      zone.appendChild(c);
    } else cherche = '';
    var q = T.norm(cherche), l = toutes.filter(function (n) { return !q || T.norm(n.texte).indexOf(q) >= 0; });
    if (!l.length) zone.appendChild(h('p.calme', 'Aucune note trouvée.'));
    zone.appendChild(h('div.carnet', l.map(function (n) {
      var lignes = String(n.texte || '').split('\n'), vocal = T.liste(n.photos).some(App.pages.petits.estVocal), photo = /\bph/.test(n.photos || '');
      return h('button.carte-note', { type: 'button', onclick: function () { editer(n); } },
        h('b', (T.oui(n.epinglee) ? '📌 ' : '') + (lignes[0] || (vocal ? 'Vocal' : 'Photo'))), lignes.length > 1 ? h('span.suite-note', lignes.slice(1).join('\n').trim().slice(0, 160)) : null,
        h('span.meta', [n.privee ? '' : '👥 partagée' + (n.cree_par !== S.moi() ? ' par ' + S.nom(n.cree_par) : ''), photo ? '📷' : '', vocal ? '🎙' : '', D.jourCourt(String(n.modifiee_le).slice(0, 10))].filter(Boolean).join(' · ')));
    })));
  }
  App.pages.carnet = { titre: 'Mes notes', parent: 'plus', afficher: afficher, garder: garder, editer: editer };
})(window.App);
