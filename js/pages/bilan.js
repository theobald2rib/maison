/* Bilans : ce qu'il reste à faire, demain, ce qui vient. Chacun règle les siens (jours, heure, contenu, courriel ou notification). */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui, choisi = '';
  var JOURS = [['1', 'L'], ['2', 'M'], ['3', 'M'], ['4', 'J'], ['5', 'V'], ['6', 'S'], ['7', 'D']];

  function tous() { return Moteur.bilansDe(S.donnees(), S.moi()); }
  function garder(l, message) { S.enregistrer('REGLAGES', { id: 'bilans_' + S.moi(), valeur: JSON.stringify(l) }, { message: message || 'Bilan enregistré' }); }
  function duJour(b) { return T.liste(b.jours).indexOf(String(D.jourSemaine(D.aujourdhui()))) >= 0; }
  /** Le bilan à proposer maintenant : son heure est passée et on ne l'a pas encore ouvert aujourd'hui. Le plus rare d'abord (le dimanche avant celui de tous les soirs). */
  function duMoment() {
    var hr = new Date().getHours(), vus = u.pref('bilans_vus') || {};
    return tous().filter(function (b) { return duJour(b) && hr >= +b.heure && vus[b.id] !== D.aujourdhui(); }).sort(function (a, b) { return T.liste(a.jours).length - T.liste(b.jours).length; })[0] || null;
  }
  function quandTexte(b) {
    var j = T.liste(b.jours), n = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
    return (j.length === 7 ? 'Tous les jours' : j.join() === '1,2,3,4,5' ? 'En semaine' : j.length ? T.enumerer(j.map(function (x) { return n[x]; })).replace(/^./, function (x) { return x.toUpperCase(); }) : 'Jamais') + ' à ' + b.heure + ' h'
      + (b.mail ? ' · 📧' : '') + (b.notif ? ' · 🔔' : '');
  }

  function section(s) {
    var z = h('section.bloc', h('h2', s.titre, s.lignes.length > 3 ? h('span.compte', s.lignes.length) : null));
    if (!s.lignes.length) z.appendChild(h('p.calme', s.vide));
    s.lignes.forEach(function (l) {
      if (l.tache) z.appendChild(l.avant && l.tache.rappel && l.tache.rappel.actif ? ui.ligneAvant(l.tache) : ui.ligneTache(l.tache, { jour: s.id !== 'jour' && s.id !== 'demain', attribution: !l.tache.responsable, reporter: s.id === 'jour' }));
      else z.appendChild(h('a.ligne-bilan', { href: l.url || '#/bilan', onclick: function (e) { if (l.occ) { e.preventDefault(); ui.ficheOccurrence(l.occ); } else if (!l.url) e.preventDefault(); } },
        l.date ? h('span.quand', s.id === 'demain' ? (l.heure ? D.heureLisible(l.heure) : 'journée') : D.jourCourt(l.date) + (l.heure ? ' ' + D.heureLisible(l.heure) : '')) : null, h('span', (l.occ && l.occ.icone ? l.occ.icone + ' ' : '') + l.texte)));
    });
    if (s.id === 'demain') { var m = App.pages.petits.blocMeteo(D.ajouterJours(D.aujourdhui(), 1)); z.insertBefore(m, z.children[1] || null); }
    if (s.note) z.appendChild(h('p.meta', s.note));
    return z;
  }

  function afficher(zone, params) {
    var l = tous(), auj = D.aujourdhui(), moment = duMoment();
    if (params.id && l.some(function (b) { return b.id === params.id; })) choisi = params.id;
    var b = l.find(function (x) { return x.id === choisi; }) || moment || l.filter(duJour)[0] || l[0];
    zone.appendChild(h('div.entete-page', h('div', h('h1', b ? b.nom : 'Bilans'), h('p.sous-titre', D.jourLong(auj))),
      h('div.actions-entete', b ? h('button.bouton.discret', { onclick: function () { editer(b); } }, '✎ Régler') : null, h('button.bouton.discret', { onclick: function () { editer(null); } }, '+ Bilan'))));
    if (l.length > 1) zone.appendChild(h('div.choix.defile', l.map(function (x) { return h('button.puce' + (x === b ? '.active' : ''), { type: 'button', onclick: function () { choisi = x.id; history.replaceState(null, '', '#/bilan'); App.app.redessiner(); } }, x.nom); })));
    if (!b) { zone.appendChild(h('p.calme', 'Aucun bilan. Ajoutez-en un avec « + Bilan ».')); return; }
    if (duJour(b)) { var vus = u.pref('bilans_vus') || {}; vus[b.id] = auj; u.pref('bilans_vus', vus); }
    S.assurerTac(auj, D.ajouterJours(auj, 30));
    var sections = Moteur.bilan(S.donnees(), S.moi(), auj, b.contenu);
    sections.forEach(function (s) { zone.appendChild(section(s)); });
    if (!sections.length) zone.appendChild(h('p.calme', 'Rien à signaler 👍'));
    if (D.jourSemaine(auj) >= 6) zone.appendChild(h('a.lien-placer', { href: '#/semaine?d=' + D.ajouterJours(D.lundi(auj), 7) + '&preparer=1' }, '✨ Préparer la semaine qui vient ›'));
  }

  function editer(bilan) {
    var b = Object.assign({ id: '', nom: '', jours: '1,2,3,4,5,6,7', heure: 20, contenu: 'jour,demain,avant', mail: '', notif: '' }, bilan || {}), jours = T.liste(b.jours), contenu = T.liste(b.contenu);
    ui.fiche(b.id ? 'Régler : ' + b.nom : 'Nouveau bilan', function (f) {
      var nom = ui.entree({ value: b.nom, required: true, placeholder: 'Ex. : Point du mercredi' });
      var heure = ui.liste([6, 7, 8, 9, 12, 14, 16, 17, 18, 19, 20, 21, 22].map(function (x) { return [x, 'Vers ' + x + ' h']; }), +b.heure);
      var zj = h('div.choix', JOURS.map(function (j) { return h('button.puce' + (jours.indexOf(j[0]) >= 0 ? '.active' : ''), { type: 'button', 'aria-label': 'Jour ' + j[0], onclick: function (e) { jours = jours.indexOf(j[0]) >= 0 ? jours.filter(function (x) { return x !== j[0]; }) : jours.concat([j[0]]).sort(); e.currentTarget.classList.toggle('active'); } }, j[1]); }));
      var mail = h('input', { type: 'checkbox', checked: !!b.mail }), notif = h('input', { type: 'checkbox', checked: !!b.notif });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        if (!nom.value.trim() || !contenu.length) { u.toast('Un nom et au moins un contenu', { erreur: true }); return; }
        var n = { id: b.id || u.uid('b').toLowerCase(), nom: nom.value.trim(), jours: jours.join(','), heure: +heure.value, contenu: contenu.join(','), mail: mail.checked ? 'oui' : '', notif: notif.checked ? 'oui' : '' }, l = tous();
        garder(b.id ? l.map(function (x) { return x.id === b.id ? n : x; }) : l.concat([n])); choisi = n.id; f.fermer();
        if (notif.checked && !u.pref('notif')) u.toast('Activez aussi les notifications sur ce téléphone, dans Personnes et réglages', { duree: 5000 });
      } }, ui.champ('Nom', nom), ui.champ('Quels jours', zj), ui.champ('À quelle heure', heure, 'À partir de cette heure, le bilan est proposé en bas de « Ma journée ».'),
        ui.champ('Ce qu\'il contient', h('div.pile', Moteur.SECTIONS_BILAN.map(function (s) { return h('label.case', h('input', { type: 'checkbox', checked: contenu.indexOf(s[0]) >= 0, onchange: function (e) { contenu = contenu.filter(function (x) { return x !== s[0]; }); if (e.target.checked) contenu.push(s[0]); } }), ' ' + s[1]); }))),
        ui.champ('Me l\'envoyer aussi (facultatif)', h('div.pile', h('label.case', mail, ' 📧 Par courriel, à mon adresse'), h('label.case', notif, ' 🔔 Par notification sur mon téléphone'))),
        h('div.actions', b.id ? h('button.bouton.danger', { type: 'button', onclick: function () { garder(tous().filter(function (x) { return x.id !== b.id; }), 'Bilan supprimé'); choisi = ''; f.fermer(); } }, 'Supprimer') : null, h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  function blocReglages() {
    return h('section.bloc', h('h2', '📋 Mes bilans et rappels'), h('p.aide', 'Pour ' + S.nom(S.moi()) + ' seulement. Sans courriel ni notification, le bilan attend simplement dans l\'application.'),
      tous().map(function (b) { return h('button.carte-bilan', { type: 'button', onclick: function () { editer(b); } }, h('span', h('b', b.nom), h('div.meta', quandTexte(b))), h('span', '✎')); }),
      h('div.actions', h('button.bouton', { type: 'button', onclick: function () { editer(null); } }, '+ Bilan'), h('a.bouton.discret', { href: '#/bilan' }, 'Voir')));
  }
  App.pages.bilan = { titre: 'Bilans', parent: 'journee', afficher: afficher, duMoment: duMoment, editer: editer, blocReglages: blocReglages };
})(window.App);
