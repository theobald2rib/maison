/* Petites pensées : un mot, une photo ou un vocal pour l'autre ou pour soi, maintenant ou à découvrir plus tard dans la journée.
   Pas d'accusé de lecture : on voit seulement le petit signe que l'autre a choisi de renvoyer. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;
  var IDEES = ['Je pense à toi', 'Merci pour ce matin', 'Courage pour aujourd\'hui, tu gères', 'Ce soir, je m\'occupe de tout', 'Hâte de te retrouver ce soir'];
  var IDEES_SOI = ['Une belle chose d\'aujourd\'hui', 'À me redire dans un mois', 'Ce dont je suis fier', 'Merci pour'];
  var SIGNES = ['❤️', '😘', '😂', '🙏'];

  function autre() { return S.parents().find(function (p) { return p.id !== S.moi(); }); }
  function arrivee(p) { return !p.quand || p.quand <= u.maintenant(); }
  function mesPensees() {
    var moi = S.moi();
    return S.table('PENSEES').filter(function (p) { return p.de === moi || (p.pour === moi && arrivee(p)); }).sort(function (a, b) { return (a.quand || a.cree_le) < (b.quand || b.cree_le) ? 1 : -1; });
  }
  /** « Maintenant », et les moments encore à venir. */
  function moments() {
    var auj = D.aujourdhui(), hm = u.maintenant().slice(11), dem = D.ajouterJours(auj, 1);
    return [['', 'Maintenant']].concat([['12:00', 'À midi'], ['16:00', 'Au goûter'], ['20:30', 'Ce soir']].filter(function (x) { return x[0] > hm; }).map(function (x) { return [auj + 'T' + x[0], x[1]]; }), [[dem + 'T07:00', 'Demain matin'], ['autre', 'Autre…']]);
  }
  function quandLisible(q) {
    var j = q.slice(0, 10), auj = D.aujourdhui();
    return (j === auj ? 'aujourd\'hui' : j === D.ajouterJours(auj, 1) ? 'demain' : j === D.ajouterJours(auj, -1) ? 'hier' : D.jourLong(j)) + ' à ' + D.heureLisible(q.slice(11, 16));
  }
  /** Texte avec liens cliquables (une chanson, un lieu…). */
  function texteLie(t) {
    return h('p.texte-pensee', String(t || '').split(/(https?:\/\/\S+)/).map(function (x) { return /^https?:\/\//.test(x) ? h('a', { href: x, target: '_blank', rel: 'noopener noreferrer' }, x.replace(/^https?:\/\//, '').slice(0, 40)) : x; }));
  }

  function ecrire(options) {
    options = options || {};
    var a = autre();
    var pour = a && !options.soi ? a.id : S.moi();
    ui.fiche('💌 Une pensée', function (f) {
      var z = h('textarea', { rows: 3, autofocus: true, placeholder: 'Un mot, un lien vers une chanson…' }), pieces = [], quand = '';
      z.value = options.texte || '';
      var idees = h('div.filtres.idees-pensee'), qui = h('div.segments');
      function dessinerQui() {
        u.vider(qui); u.vider(idees);
        [a ? [a.id, 'Pour ' + a.nom] : null, [S.moi(), 'Pour moi']].filter(Boolean).forEach(function (x) { qui.appendChild(h('button' + (pour === x[0] ? '.actif' : ''), { type: 'button', onclick: function () { pour = x[0]; dessinerQui(); } }, x[1])); });
        (pour === S.moi() ? IDEES_SOI : IDEES).forEach(function (x) { idees.appendChild(h('button.puce', { type: 'button', onclick: function () { z.value = x + (pour === S.moi() ? ' : ' : ''); z.focus(); } }, x)); });
      }
      dessinerQui();
      var choix = h('div.choix'), perso = ui.entree({ type: 'datetime-local', 'aria-label': 'Date et heure', min: u.maintenant() }), zonePerso = h('div', { hidden: true }, perso);
      function dessiner() { u.vider(choix); moments().forEach(function (m) { choix.appendChild(h('button.puce' + (quand === m[0] ? '.active' : ''), { type: 'button', onclick: function () { quand = m[0]; zonePerso.hidden = quand !== 'autre'; dessiner(); } }, m[1])); }); }
      dessiner();
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var q = quand === 'autre' ? perso.value : quand;
        if (quand === 'autre' && !q) { u.toast('Choisissez le moment', { erreur: true }); return; }
        if (!z.value.trim() && !pieces.length) { u.toast('Un mot, une photo ou un vocal', { erreur: true }); return; }
        S.enregistrer('PENSEES', { id: u.uid('pp'), de: S.moi(), pour: pour, texte: z.value.trim(), photos: pieces.join(','), quand: q || '', vu: '', signe: '', notifiee: '', cree_le: u.maintenant() },
          { message: q && q > u.maintenant() ? (pour === S.moi() ? 'Vous la retrouverez ' : a.nom + ' la découvrira ') + quandLisible(q) : pour === S.moi() ? 'Gardée 💌' : 'Envoyée 💌' });
        f.fermer();
      } }, qui, ui.vocalZone(z), idees, App.pages.petits.blocPhotos([], function (l) { pieces = l; }), ui.champ('Quand la découvrir ?', choix), zonePerso,
        h('button.bouton.principal', { type: 'submit' }, 'C\'est bon'));
    });
  }

  function ouvrir(p) {
    var soi = p.de === p.pour, recue = p.pour === S.moi() && arrivee(p);
    if (recue && !p.vu) S.enregistrer('PENSEES', { id: p.id, vu: 'oui' }, { message: false });
    ui.fiche(soi ? '💌 De vous, pour vous' : recue ? '💌 De ' + S.nom(p.de) : '💌 Pour ' + S.nom(p.pour), function (f) {
      var c = h('div.pile.pensee-ouverte');
      if (p.texte) c.appendChild(texteLie(p.texte));
      if (p.photos) c.appendChild(App.pages.petits.lecture(p.photos));
      c.appendChild(h('p.meta', !arrivee(p) ? (soi ? 'Vous la retrouverez ' : S.nom(p.pour) + ' la découvrira ') + quandLisible(p.quand) : soi ? 'écrite ' + quandLisible(p.cree_le) : quandLisible(p.quand || p.cree_le)));
      if (recue && !soi) {
        c.appendChild(h('div.signes', SIGNES.map(function (s) { return h('button' + (p.signe === s ? '.actif' : ''), { type: 'button', 'aria-label': 'Répondre ' + s, onclick: function () {
          S.enregistrer('PENSEES', { id: p.id, signe: s, vu: 'oui' }, { message: false }); u.toast(s + ' envoyé', { duree: 1500 }); f.fermer();
        } }, s); })));
        c.appendChild(h('button.bouton', { type: 'button', onclick: function () { f.fermer(); ecrire(); } }, 'Répondre avec un mot'));
      } else if (p.signe) c.appendChild(h('p', S.nom(p.pour) + ' a répondu ' + p.signe));
      c.appendChild(h('button.bouton.discret.danger', { type: 'button', onclick: function () { S.supprimer('PENSEES', p.id, { message: recue || arrivee(p) ? 'Supprimée' : 'Annulée, elle ne partira pas' }); f.fermer(); } }, recue || arrivee(p) ? 'Supprimer' : 'Annuler l\'envoi'));
      return c;
    });
  }

  /** En haut de « Ma journée » : les pensées à ouvrir, et le signe reçu en retour. */
  function accueil() {
    var moi = S.moi(), vus = u.pref('signes_vus') || [], res = [];
    mesPensees().filter(function (p) { return p.pour === moi && !p.vu && arrivee(p) && (p.de !== moi || p.quand); }).forEach(function (p) {
      res.push(h('button.enveloppe', { type: 'button', onclick: function () { ouvrir(p); } }, h('span', '💌'), h('b', p.de === moi ? 'Un mot de vous, pour vous' : 'Une petite pensée de ' + S.nom(p.de)), h('span.fleche', '›')));
    });
    var signes = S.table('PENSEES').filter(function (p) { return p.de === moi && p.signe && vus.indexOf(p.id) < 0 && p.cree_le.slice(0, 10) >= D.ajouterJours(D.aujourdhui(), -3); });
    if (signes.length) res.push(h('div.carte-merci', h('span', signes[0].signe), h('div', S.nom(signes[0].pour) + ' a répondu à votre pensée'),
      h('button.icone', { type: 'button', 'aria-label': 'Fermer', onclick: function () { u.pref('signes_vus', vus.concat(signes.map(function (p) { return p.id; })).slice(-60)); S.notifier(); } }, '✕')));
    return res;
  }

  function afficher(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Petites pensées'), h('p.sous-titre', 'Entre vous deux, ou pour soi.')), h('div.actions-entete', h('button.bouton.principal', { onclick: function () { ecrire(); } }, '💌 Écrire'))));
    var l = mesPensees(), attente = l.filter(function (p) { return !arrivee(p); }), passees = l.filter(arrivee);
    if (!l.length) { zone.appendChild(h('p.calme', 'Un mot au milieu de la journée, une photo des enfants, un vocal de dix secondes.')); return; }
    function ligne(p) {
      var recue = p.pour === S.moi(), pieces = T.liste(p.photos);
      return h('button.ligne-pensee' + (recue ? '.recue' : ''), { type: 'button', onclick: function () { ouvrir(p); } },
        h('span', p.de === p.pour && !arrivee(p) ? 'Un mot pour plus tard' : p.texte || (pieces.some(App.pages.petits.estVocal) ? '🎙 Un vocal' : '📷 Une photo'), p.texte && pieces.length ? (pieces.some(App.pages.petits.estVocal) ? ' 🎙' : ' 📷') : ''),
        h('span.meta', (p.de === p.pour ? 'Pour moi' : recue ? S.nom(p.de) : 'Vous') + ' · ' + quandLisible(p.quand || p.cree_le) + (p.signe ? ' · ' + p.signe : '')));
    }
    if (attente.length) zone.appendChild(h('section.bloc', h('h2', 'À découvrir plus tard'), attente.map(ligne)));
    if (passees.length) zone.appendChild(h('section.bloc', h('h2', 'Échangées'), passees.slice(0, 100).map(ligne)));
  }

  App.pages.pensees = { titre: 'Petites pensées', parent: 'plus', afficher: afficher, ecrire: ecrire, accueil: accueil };
})(window.App);
