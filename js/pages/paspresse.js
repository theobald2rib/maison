/* Pas pressé : achats particuliers, courriers, démarches sans urgence. Rien n'apparaît dans la journée tant qu'on ne le décide pas. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, S = App.store, ui = App.ui, filtre = u.pref('paspresse_qui') || '', prive = false;
  var GROUPES = [['achat', '🛍 À acheter'], ['ecrire', '✉️ À écrire, à appeler'], ['autre', '✓ À faire']];

  function liste() { var a = D.aujourdhui(); return S.calcul(a, a).pasPresse; }
  function groupe(t) { return t.genre === 'achat' ? 'achat' : t.genre === 'mail' || t.genre === 'appel' ? 'ecrire' : 'autre'; }

  /** « Envoyer l'attestation avant le 15 janvier » : la date devient une date limite. */
  function noter(texte, plus) {
    var a = u.analyserSaisie(texte), titre = (a.date ? a.titre : texte).replace(/\s*(avant|au plus tard|d'ici)\s*(le)?\s*$/i, '').trim() || texte, ct = ui.devinerContact(texte);
    return S.enregistrer('TACHES', Object.assign({ id: u.uid('tm'), titre: titre.charAt(0).toUpperCase() + titre.slice(1), date: a.date || '', limite: a.date ? 'oui' : '', semaine: '', periode: 'plustard',
      genre: ui.devinerGenre(texte), contact: ct ? ct.id : '', domaine: ui.devinerDomaine(texte), responsable: '', privee: '', source: 'manuel', fait: '' }, plus || {}), { message: false });
  }

  function editer(texte) {
    ui.fiche('🗂 Pas pressé', function (f) {
      var z = h('textarea', { rows: 4, autofocus: true, placeholder: 'Une chose par ligne :\nAcheter des rideaux\nEnvoyer l\'attestation avant le 15 janvier\nÉcrire à Marie' }); z.value = texte || '';
      var qui = ui.choixPersonnes({ valeur: S.moi(), roles: ['parent'], avecDeux: true, avecVide: true, libelleVide: 'À attribuer' }), secret = h('input', { type: 'checkbox' });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var l = z.value.split('\n').map(function (x) { return x.replace(/^[\s\-•*]+/, '').trim(); }).filter(Boolean);
        if (!l.length) return;
        l.forEach(function (x) { noter(x, { responsable: qui.valeur(), privee: secret.checked ? S.moi() : '' }); });
        f.fermer(); u.toast(l.length > 1 ? l.length + ' choses rangées dans « Pas pressé »' : 'Rangé dans « Pas pressé »');
      } }, ui.vocalZone(z), h('p.aide', 'Rien n\'encombre vos journées. Avec « avant le… », la chose revient aussi à sa date.'), ui.champ('Qui s\'en occupe', qui),
        h('label.case', secret, ' 🔒 Seulement pour moi'), h('button.bouton.principal', { type: 'submit' }, 'Ranger ici'));
    });
  }

  function afficher(zone) {
    var toutes = liste(), moi = S.moi(), auj = D.aujourdhui();
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Pas pressé'), h('p.sous-titre', 'À acheter, à écrire, à faire un de ces jours, sans encombrer la journée.')),
      h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editer(''); } }, '+ Ajouter'))));
    var saisie = ui.entree({ placeholder: 'Acheter des rideaux, écrire à Marie…', 'aria-label': 'Ajouter à « Pas pressé »' });
    zone.appendChild(h('form.ajout-ligne', { onsubmit: function (e) { e.preventDefault(); if (!saisie.value.trim()) return; var x = saisie.value.trim(); saisie.value = ''; noter(x, { responsable: moi, privee: prive ? moi : '' }); u.toast('Rangé', { duree: 1200 }); } },
      saisie, h('button.bouton' + (prive ? '.principal' : '.discret'), { type: 'button', 'aria-pressed': String(prive), 'aria-label': 'Seulement pour moi', title: 'Seulement pour moi', onclick: function () { prive = !prive; u.toast(prive ? 'Les prochaines seront pour vous seul' : 'Les prochaines seront visibles à deux', { duree: 1800 }); App.app.redessiner(); } }, prive ? '🔒' : '👥'), h('button.bouton', { type: 'submit' }, 'OK')));
    if (toutes.length > 4) zone.appendChild(h('div.choix.defile', [['', 'Tout'], ['moi', 'Pour moi'], ['libre', 'À attribuer']].map(function (x) {
      return h('button.puce' + (filtre === x[0] ? '.active' : ''), { type: 'button', onclick: function () { filtre = x[0]; u.pref('paspresse_qui', filtre); App.app.redessiner(); } }, x[1]);
    }))); else filtre = '';
    var l = toutes.filter(function (t) { return !filtre || (filtre === 'libre' ? !t.responsable : t.responsable === moi || t.responsable === 'parents'); });
    if (!l.length) zone.appendChild(h('p.calme', toutes.length ? 'Rien avec ce filtre.' : 'La liste est vide. Notez ici ce qui peut attendre.'));
    GROUPES.forEach(function (g) {
      var x = l.filter(function (t) { return groupe(t) === g[0]; });
      if (x.length) zone.appendChild(h('section.bloc', h('h2', g[1], h('span.compte', x.length)), h('div.taches', x.map(function (t) { return ui.ligneTache(t, { attribution: !t.responsable }); }))));
    });
    if (l.length) zone.appendChild(h('p.aide', 'Touchez une chose pour la placer un jour (« Repousser » ou « Date précise »). Pour les travaux à étapes, voir ', h('a.lien', { href: '#/chantiers' }, 'Projets et chantiers'), '.'));
    var faites = S.table('TACHES').filter(function (t) { return t.periode === 'plustard' && u.T.oui(t.fait) && String(t.fait_le).slice(0, 10) >= D.ajouterJours(auj, -14) && (!t.privee || t.privee === moi); });
    if (faites.length) zone.appendChild(h('details.bloc.deja-fait', h('summary', '✓ Fait depuis deux semaines (' + faites.length + ')', h('span.chevron', '▾')), h('div.taches', faites.map(function (t) {
      return ui.ligneTache(Object.assign({}, t, { fait: true, limite: false, important: false, personnes: [] }));
    }))));
  }
  App.pages.paspresse = { titre: 'Pas pressé', parent: 'plus', afficher: afficher, liste: liste, noter: noter, editer: editer };
})(window.App);
