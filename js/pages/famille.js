/* Fiche baby-sitter et mots d'enfants. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;
  function reglage(id) { var r = S.table('REGLAGES').find(function (x) { return x.id === id; }); return r ? String(r.valeur || '') : ''; }
  function fixer(id, v) { if (reglage(id) !== v) S.enregistrer('REGLAGES', { id: id, valeur: v }, { message: false }); }

  /* ---------- Baby-sitter ---------- */

  function afficherBabysitter(zone, params) {
    var date = D.estDate(params.d) ? params.d : D.aujourdhui(), retour = params.r || '';
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Fiche baby-sitter'), h('p.sous-titre', 'Remplie une fois, prête chaque fois. Vous relisez, puis vous l\'envoyez.'))));
    var enfants = S.enfants(), coches = {}, champs = {};
    enfants.forEach(function (e) { coches[e.id] = true; });
    var texte = h('textarea.fiche-texte', { rows: 16, 'aria-label': 'Fiche à envoyer' }), touche = false;
    var c = {
      retour: ui.entree({ type: 'time', value: retour }), repas: ui.entree({ value: App.pages.menus.texteRepas(date, 'soir', false) || '', placeholder: 'Ex. : pâtes au jambon, compote' }),
      consignes: h('textarea', { rows: 3, placeholder: 'Doudou, veilleuse, histoire, écrans, allergies…' }), adresse: ui.entree({ value: reglage('bs_adresse'), placeholder: 'Utile si elle doit appeler les secours' })
    };
    c.consignes.value = reglage('bs_consignes');
    var tels = S.parents().map(function (p) { return { p: p, champ: ui.entree({ type: 'tel', value: reglage('bs_tel_' + p.id), placeholder: '06…' }) }; });
    var contacts = S.table('CONTACTS').filter(function (k) { return k.telephone && /sant|famil|voisin/i.test(T.norm(k.categorie || '')); }), avec = {};
    contacts.forEach(function (k) { avec[k.id] = true; });

    function composer() {
      var l = ['🏡 ' + D.jourLong(date).replace(/^./, function (x) { return x.toUpperCase(); }) + (c.retour.value ? ', retour vers ' + D.heureLisible(c.retour.value) : '')];
      if (c.repas.value.trim()) l.push('', '🍽 Repas : ' + c.repas.value.trim());
      var lits = enfants.filter(function (e) { return coches[e.id]; }).map(function (e) { var v = champs[e.id].value; return '• ' + e.nom + (v ? ' : au lit à ' + D.heureLisible(v) : ''); });
      if (lits.length) l.push('', '🌙 Coucher', lits.join('\n'));
      if (c.consignes.value.trim()) l.push('', '📝 À savoir', c.consignes.value.trim());
      l.push('', '📞 Nous joindre');
      tels.forEach(function (t) { if (t.champ.value.trim()) l.push('• ' + t.p.nom + ' : ' + t.champ.value.trim()); });
      contacts.filter(function (k) { return avec[k.id]; }).forEach(function (k) { l.push('• ' + k.nom + ' : ' + k.telephone); });
      l.push('• Urgences : 15 (SAMU), 18 (pompiers), 112');
      if (c.adresse.value.trim()) l.push('', '📍 Adresse : ' + c.adresse.value.trim());
      return l.join('\n');
    }
    function maj() { if (!touche) texte.value = composer(); }
    texte.addEventListener('input', function () { touche = true; });
    var b1 = h('section.bloc', h('h2', 'Ce soir-là'), h('div.ligne-champs', ui.champ('Notre retour', c.retour), ui.champ('Repas', c.repas)));
    enfants.forEach(function (e) {
      champs[e.id] = ui.entree({ type: 'time', value: reglage('bs_coucher_' + e.id), 'aria-label': 'Coucher de ' + e.nom });
      champs[e.id].addEventListener('change', function () { fixer('bs_coucher_' + e.id, champs[e.id].value); });
      b1.appendChild(h('div.ligne-coucher', h('label.case', h('input', { type: 'checkbox', checked: true, onchange: function (x) { coches[e.id] = x.target.checked; maj(); } }), ' ' + e.nom), h('span.meta', 'au lit à'), champs[e.id]));
    });
    zone.appendChild(b1);
    var pret = tels.some(function (t) { return t.champ.value; });
    zone.appendChild(h('details.bloc', { open: !pret }, h('summary', h('b', 'Ce qui ne change pas'), h('span.chevron', '▾')), h('div.pile', ui.champ('À savoir', c.consignes),
      h('div.ligne-champs', tels.map(function (t) { return ui.champ('Téléphone de ' + t.p.nom, t.champ); })), ui.champ('Adresse', c.adresse),
      contacts.length ? ui.champ('Aussi joignables', h('div.choix', contacts.map(function (k) { return h('label.case', h('input', { type: 'checkbox', checked: true, onchange: function (x) { avec[k.id] = x.target.checked; maj(); } }), ' ' + k.nom); }))) : null)));
    c.consignes.addEventListener('change', function () { fixer('bs_consignes', c.consignes.value.trim()); });
    c.adresse.addEventListener('change', function () { fixer('bs_adresse', c.adresse.value.trim()); });
    tels.forEach(function (t) { t.champ.addEventListener('change', function () { fixer('bs_tel_' + t.p.id, t.champ.value.trim()); }); });
    zone.appendChild(h('section.bloc', h('h2', 'La fiche'), texte, h('div.actions',
      h('button.bouton.discret', { type: 'button', onclick: copier }, 'Copier'),
      h('button.bouton.principal', { type: 'button', onclick: function () {
        if (navigator.share) navigator.share({ text: texte.value }).catch(function (e) { if (e.name !== 'AbortError') copier(); }); else copier();
      } }, '📤 Envoyer'))));
    function copier() { navigator.clipboard.writeText(texte.value).then(function () { u.toast('Fiche copiée : collez-la dans un message'); }, function () { texte.focus(); texte.select(); u.toast('Texte sélectionné : copiez-le'); }); }
    zone.addEventListener('input', function (e) { if (e.target !== texte) maj(); });
    maj();
  }

  /* ---------- Mots d'enfants ---------- */

  function carteMot(m) {
    return h('div.mot-enfant', { style: { '--c': ui.couleur(m.enfant) }, onclick: function () { editerMot(m); } }, h('p', '« ' + m.texte + ' »'),
      h('div.meta', S.nom(m.enfant) + ', ' + D.jourLong(m.date) + ' ' + m.date.slice(0, 4) + (m.contexte ? ' · ' + m.contexte : '')));
  }
  function editerMot(mot) {
    var enfants = S.enfants(), m = Object.assign({ id: '', enfant: '', texte: '', contexte: '', date: D.aujourdhui() }, mot || {}), qui = m.enfant;
    ui.fiche(m.id ? 'Modifier' : 'Un mot d\'enfant', function (f) {
      var t = h('textarea', { rows: 3, autofocus: true, placeholder: 'Ce qu\'il ou elle a dit, tel quel' }), date = ui.entree({ type: 'date', value: m.date }), ctx = ui.entree({ value: m.contexte, placeholder: 'Facultatif : au bain, à table…' });
      t.value = m.texte;
      var ch = h('div.choix');
      function dessiner() { u.vider(ch); enfants.forEach(function (e) { ch.appendChild(h('button.puce' + (qui === e.id ? '.active' : ''), { type: 'button', style: { '--c': e.couleur }, onclick: function () { qui = e.id; dessiner(); } }, e.nom)); }); }
      dessiner();
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        if (!t.value.trim() || !qui) { u.toast(qui ? 'Écrivez la phrase' : 'Qui l\'a dit ?', { erreur: true }); return; }
        S.enregistrer('MOTS', { id: m.id || u.uid('mo'), enfant: qui, texte: t.value.trim().replace(/^[«"]\s*|\s*[»"]$/g, ''), contexte: ctx.value.trim(), date: date.value || D.aujourdhui(), cree_par: m.cree_par || S.moi(), cree_le: m.cree_le || u.maintenant() }, { message: m.id ? 'Modifié' : 'Gardé précieusement' });
        f.fermer();
      } }, ui.vocalZone(t), ui.champ('Qui l\'a dit ?', ch), h('div.ligne-champs', ui.champ('Quand', date), ui.champ('Où, à propos de quoi', ctx)),
        h('div.actions', m.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('MOTS', m.id); f.fermer(); } }, 'Supprimer') : null, h('button.bouton.principal', { type: 'submit' }, 'Garder')));
    });
  }
  var filtre = '';
  function afficherMots(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Mots d\'enfants'), h('p.sous-titre', 'Les phrases qu\'on croit ne jamais oublier.')),
      h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editerMot(null); } }, '+ Un mot'))));
    var tous = S.table('MOTS').slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (!tous.length) { zone.appendChild(h('p.calme', 'Le premier mot reviendra ici, et dans « Ma journée » dans un an, jour pour jour.')); return; }
    zone.appendChild(h('div.filtres', [{ id: '', nom: 'Tous' }].concat(S.enfants()).map(function (e) { return h('button.puce' + (filtre === e.id ? '.active' : ''), { onclick: function () { filtre = e.id; App.app.redessiner(); } }, e.nom); })));
    var an = '';
    tous.filter(function (m) { return !filtre || m.enfant === filtre; }).forEach(function (m) {
      if (m.date.slice(0, 4) !== an) { an = m.date.slice(0, 4); zone.appendChild(h('h2.titre-plus', an)); }
      zone.appendChild(carteMot(m));
    });
  }
  /** Les mots dits ce même jour, une autre année. */
  function souvenirs() {
    var auj = D.aujourdhui();
    return S.table('MOTS').filter(function (m) { return m.date && m.date.slice(5) === auj.slice(5) && m.date < auj; }).map(function (m) {
      var n = +auj.slice(0, 4) - +m.date.slice(0, 4);
      return h('div.souvenir', h('div.meta', '💬 Il y a ' + n + ' an' + (n > 1 ? 's' : '') + ', jour pour jour'), carteMot(m));
    });
  }

  App.pages.babysitter = { titre: 'Fiche baby-sitter', parent: 'plus', statique: true, afficher: afficherBabysitter };
  App.pages.mots = { titre: 'Mots d\'enfants', parent: 'plus', afficher: afficherMots, souvenirs: souvenirs, editer: editerMot };
})(window.App);
