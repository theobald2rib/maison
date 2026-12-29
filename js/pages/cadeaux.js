/* Cadeaux : idées pour chacun, par occasion. Chaque idée est partagée ou secrète ; une idée secrète ne quitte jamais le serveur vers l'autre compte. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui, filtre = '', vue = u.pref('cadeaux_vue') || '';
  var OCCASIONS = [['', '🎁', 'Sans occasion'], ['anniversaire', '🎂', 'Anniversaire'], ['noel', '🎄', 'Noël'], ['mariage', '💍', 'Anniversaire de mariage'], ['fete', '🌼', 'Fête (saint)'],
    ['parents', '💐', 'Fête des mères, des pères'], ['naissance', '🕊', 'Naissance, baptême, communion'], ['autre', '✨', 'Autre occasion']];
  function occasion(id) { return OCCASIONS.find(function (o) { return o[0] === (id || ''); }) || OCCASIONS[0]; }
  /** Une envie que j'ai achetée en secret remplace, pour moi seul, l'envie affichée chez l'autre. */
  function visibles() {
    var l = S.table('CADEAUX').filter(function (c) { return !c.privee || c.privee === S.moi(); }), prises = l.map(function (c) { return c.envie; }).filter(Boolean);
    return l.filter(function (c) { return prises.indexOf(c.id) < 0; });
  }
  function pourLui(c) { var a = autre(); return !!a && T.liste(c.pour).indexOf(a.id) >= 0; }
  function autre() { return S.parents().find(function (p) { return p.id !== S.moi(); }); }
  /** Ce qui est pour l'autre est secret d'office ; le reste se partage. Un choix fait pour toute une liste l'emporte. */
  function secretDOffice(pour) {
    var choix = (u.pref('cadeaux_secret') || {})[pour];
    return choix === undefined ? !!autre() && T.liste(pour).indexOf(autre().id) >= 0 : choix;
  }
  function nomPour(c) { return [T.liste(c.pour).map(S.nom).filter(Boolean).join(', '), c.pour_autre].filter(Boolean).join(', ') || 'À qui l\'offrir ?'; }

  function editer(cadeau) {
    var c = Object.assign({ id: '', titre: '', pour: '', pour_autre: '', occasion: filtre && filtre !== 'sans' ? filtre : '', prix: '', lien: '', notes: '', photos: '', statut: '', privee: null, ajoute_par: S.moi(), cree_le: '', envie: '' }, cadeau || {});
    var a = autre(), touche = !!c.id, aMoi = c.ajoute_par === S.moi();
    ui.fiche(c.id ? c.titre : '🎁 Une idée de cadeau', function (f) {
      var titre = ui.entree({ value: c.titre, required: true, autofocus: !c.id, placeholder: 'Ex. : un livre de cuisine italienne' });
      var secret = h('input', { type: 'checkbox', checked: c.id ? !!c.privee : secretDOffice(c.pour), onchange: function () { touche = true; } });
      var pour = ui.choixPersonnes({ multiple: true, valeur: c.pour, roles: ['parent', 'enfant', 'groupe'], onchange: function (v) { if (!touche) secret.checked = secretDOffice(v); } });
      var pourAutre = ui.entree({ value: c.pour_autre, placeholder: 'Parrain, maîtresse, mamie…' });
      var occ = ui.liste(OCCASIONS.map(function (o) { return [o[0], o[1] + ' ' + o[2]]; }), c.occasion);
      var prix = ui.entree({ value: c.prix, placeholder: 'Ex. : 30 €' }), lien = ui.entree({ type: 'url', value: c.lien, placeholder: 'https://…' }), notes = h('textarea', { rows: 2, placeholder: 'Taille, couleur, où l\'acheter…' }), pieces = T.liste(c.photos);
      notes.value = c.notes;
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        if (!titre.value.trim()) return;
        S.enregistrer('CADEAUX', { id: c.id || u.uid('ca'), titre: titre.value.trim(), pour: pour.valeur(), pour_autre: pourAutre.value.trim(), occasion: occ.value, prix: prix.value.trim(), lien: lien.value.trim(), notes: notes.value.trim(),
          photos: pieces.join(','), statut: c.statut, envie: c.envie, privee: c.envie ? c.privee : aMoi ? (secret.checked ? S.moi() : '') : c.privee || '', ajoute_par: c.ajoute_par, cree_le: c.cree_le || u.maintenant() }, { message: secret.checked && aMoi ? '🔒 Gardé secret' : 'Idée notée' });
        f.fermer();
      } }, ui.champ('Le cadeau', ui.vocal(titre)), ui.champ('Pour', pour), ui.champ('Quelqu\'un d\'autre', pourAutre), ui.champ('À quelle occasion', occ),
        c.envie ? h('p.aide', '🤫 Acheté en secret : ' + a.nom + ' voit toujours son envie comme avant.') : aMoi && a ? h('label.case', secret, ' 🔒 Garder secret : ' + a.nom + ' ne le voit pas') : !aMoi ? h('p.aide', 'Idée partagée par ' + S.nom(c.ajoute_par) + '.') : null,
        h('details.detail-evt', c.lien || c.notes || c.prix || c.photos ? { open: true } : {}, h('summary', 'Prix, lien, photo, note'), ui.champ('Prix', prix), ui.champ('Lien', lien), ui.champ('Note', notes), App.pages.petits.blocPhotos(pieces, function (l) { pieces = l; })),
        /^https?:\/\//i.test(c.lien || '') ? h('a.lien', { href: c.lien, target: '_blank', rel: 'noopener' }, 'Ouvrir le lien ↗') : null,
        c.id && !c.statut ? h('button.bouton.discret', { type: 'button', onclick: function () { f.fermer(); aAcheter(c); } }, '🗂 Mettre dans mes achats « Pas pressé »') : null,
        c.statut ? h('button.bouton.discret', { type: 'button', onclick: function () { if (c.envie) S.supprimer('CADEAUX', c.id, { message: 'Redevenu une idée' }); else S.enregistrer('CADEAUX', { id: c.id, statut: '', offert_le: '' }, { message: 'Redevenu une idée' }); f.fermer(); } }, '↩ Redevient une idée') : null,
        h('div.actions', c.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('CADEAUX', c.id, { message: 'Cadeau supprimé' }); f.fermer(); } }, 'Supprimer') : null, h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }
  /** Une idée secrète donne une tâche privée. */
  function aAcheter(c) {
    App.pages.paspresse.noter('Acheter', { titre: 'Acheter : ' + c.titre + ' (' + nomPour(c) + ')', date: '', limite: '', genre: 'achat', contact: '', domaine: '', responsable: S.moi(), privee: c.privee || pourLui(c) ? S.moi() : '', notes: c.lien || '' });
    u.toast('Dans vos achats « Pas pressé »' + (c.privee || pourLui(c) ? ', visible de vous seul' : ''));
  }

  /** « Acheté » sur une envie de l'autre : gardé pour soi, l'autre ne voit rien changer. « Offert » lève le secret. */
  function avancer(c) {
    if (c.statut !== 'achete') {
      if (c.privee || !pourLui(c)) { S.enregistrer('CADEAUX', { id: c.id, statut: 'achete' }, { message: 'Acheté' }); return; }
      S.enregistrer('CADEAUX', Object.assign({}, c, { id: u.uid('ca'), statut: 'achete', privee: S.moi(), envie: c.id }), { message: 'Acheté, et ' + autre().nom + ' n\'en saura rien 🤫' });
      return;
    }
    var envie = c.envie;   // lu avant : l'enregistrement modifie la ligne
    S.enregistrer('CADEAUX', { id: c.id, statut: 'offert', offert_le: D.aujourdhui(), privee: pourLui(c) ? '' : c.privee, envie: '' }, { message: 'Offert 🎁' });
    if (envie) S.supprimer('CADEAUX', envie, { message: false });
  }

  function ligne(c) {
    var o = occasion(c.occasion), achete = c.statut === 'achete';
    return h('div.ligne-cadeau' + (achete ? '.achete' : ''),
      h('button.corps', { type: 'button', onclick: function () { editer(c); } }, h('b', (c.privee ? '🔒 ' : '') + c.titre),
        h('span.meta', [c.occasion ? o[1] + ' ' + o[2] : '', c.prix, achete ? '✓ acheté' : '', c.photos ? '📷' : '', c.ajoute_par !== S.moi() ? (c.pour === c.ajoute_par ? '💡 son envie' : 'idée de ' + S.nom(c.ajoute_par)) : ''].filter(Boolean).join(' · '))),
      c.pour === S.moi() && !achete ? null : h('button.bouton.discret.petit', { type: 'button', onclick: function () { avancer(c); } }, achete ? '🎁 Offert' : '✓ Acheté'));
  }

  function dimanche(an, mois, rang) {   // rang 0 : le dernier du mois
    var l = [], d = new Date(an, mois - 1, 1, 12);
    while (d.getMonth() === mois - 1) { if (d.getDay() === 0) l.push(an + '-' + ('0' + mois).slice(-2) + '-' + ('0' + d.getDate()).slice(-2)); d.setDate(d.getDate() + 1); }
    return rang ? l[rang - 1] : l[l.length - 1];
  }
  /** Ce qui approche (deux mois) : Noël, fêtes des parents, vos dates, anniversaires notés dans TAC. */
  function prochaines() {
    var auj = D.aujourdhui(), fin = D.ajouterJours(auj, 60), l = [], an = +auj.slice(0, 4), vues = {};
    function ajouter(date, titre, occ, pour, quiAutre) { var k = date + T.norm(titre); if (date >= auj && date <= fin && !vues[k]) { vues[k] = true; l.push({ date: date, titre: titre, occasion: occ, pour: pour || '', autre: quiAutre || '' }); } }
    [an, an + 1].forEach(function (y) {
      ajouter(y + '-12-25', 'Noël', 'noel');
      var mai = dimanche(y, 5, 0), lundiPent = Moteur.ferie(D.ajouterJours(mai, 1)) === 'Lundi de Pentecôte';
      ajouter(lundiPent ? dimanche(y, 6, 1) : mai, 'Fête des mères', 'parents'); ajouter(dimanche(y, 6, 3), 'Fête des pères', 'parents');
      var reg = S.table('REGLAGES').find(function (x) { return x.id === 'dates_couple'; });
      Moteur.lireDatesCouple(reg && reg.valeur).forEach(function (x) { ajouter(y + '-' + x.mmjj, x.titre, /mariage/i.test(x.titre) ? 'mariage' : 'autre'); });
    });
    S.assurerTac(auj, fin);
    S.calcul(auj, fin).occurrences.forEach(function (o) {
      if (o.annule || (o.type !== 'repere' && o.type !== 'anniversaire')) return;
      var titre = o.titre.split(/\s*->\s*/)[0], bapteme = /bapt/i.test(titre), nom = titre.replace(/^\s*anniv(ersaire)?\.?\s*(de\s+)?/i, '').trim();
      ajouter(o.date, titre, bapteme ? 'autre' : /^(st|ste|saint|sainte)\b/i.test(titre) ? 'fete' : 'anniversaire', o.personnes.join(','), o.personnes.length || bapteme ? '' : nom);
    });
    return l.sort(function (a, b) { return a.date < b.date ? -1 : 1; }).slice(0, 6);
  }

  function afficher(zone) {
    var toutes = visibles(), enCours = toutes.filter(function (c) { return c.statut !== 'offert'; }), auj = D.aujourdhui(), a = autre();
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Cadeaux'), h('p.sous-titre', 'Notez l\'idée quand elle passe. Partagée, ou 🔒 cachée' + (a ? ' à ' + a.nom : '') + '.')),
      h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Cadeau'), h('button.bouton', { onclick: function () { editer({ pour: S.moi() }); } }, '💡 Une envie à moi'))));
    if (a) zone.appendChild(h('div.segments', [['', 'Tout'], ['partage', '👥 Nos idées'], ['secret', '🔒 Mes secrets']].map(function (x) { return h('button' + (vue === x[0] ? '.actif' : ''), { type: 'button', onclick: function () { vue = x[0]; u.pref('cadeaux_vue', vue); App.app.redessiner(); } }, x[1]); })));
    if (a && vue === 'partage') zone.appendChild(h('p.aide', 'Ce que vous vous soufflez l\'un à l\'autre : vos envies, et des idées pour les enfants ou les proches. Si l\'un achète une envie de l\'autre, rien ne s\'affiche chez lui.'));
    var pr = prochaines();
    if (pr.length && vue !== 'partage') zone.appendChild(h('details.bloc', enCours.length < 6 ? { open: true } : {}, h('summary', h('b', '📆 Bientôt : ' + pr[0].titre + ', ' + D.jourCourt(pr[0].date)), h('span.chevron', '▾')), pr.map(function (x) {
      var ids = T.liste(x.pour), n = enCours.filter(function (c) {
        return (!c.occasion || c.occasion === x.occasion) && (ids.length ? ids.some(function (i) { return T.liste(c.pour).indexOf(i) >= 0; }) : x.autre ? T.norm(c.pour_autre) && T.norm(x.autre).indexOf(T.norm(c.pour_autre)) >= 0 : c.occasion === x.occasion);
      }).length, j = Math.round((D.s2d(x.date) - D.s2d(auj)) / 864e5);
      return h('button.occasion', { type: 'button', onclick: function () { editer({ pour: x.pour, pour_autre: x.autre, occasion: x.occasion }); } }, h('span', occasion(x.occasion)[1]),
        h('span', h('b', x.titre), h('div.meta', D.jourCourt(x.date) + (j ? ' · dans ' + j + ' jour' + (j > 1 ? 's' : '') : ' · aujourd\'hui'))), h('span.meta', n ? n + ' idée' + (n > 1 ? 's' : '') : '+ une idée'));
    })));
    var presentes = OCCASIONS.filter(function (o) { return enCours.some(function (c) { return (c.occasion || '') === o[0]; }); });
    if (presentes.length > 1) zone.appendChild(h('div.choix.defile', h('button.puce' + (filtre ? '' : '.active'), { type: 'button', onclick: function () { filtre = ''; App.app.redessiner(); } }, 'Tout'), presentes.map(function (o) {
      var k = o[0] || 'sans'; return h('button.puce' + (filtre === k ? '.active' : ''), { type: 'button', onclick: function () { filtre = k; App.app.redessiner(); } }, o[1] + ' ' + o[2]);
    }))); else filtre = '';
    var l = enCours.filter(function (c) { return !filtre || (c.occasion || 'sans') === filtre; }).filter(function (c) { return !vue || (vue === 'secret') === !!c.privee; }), groupes = {}, ordre = S.personnes().map(function (p) { return p.id; });
    if (!l.length) zone.appendChild(h('p.calme', vue === 'secret' ? 'Aucun secret pour l\'instant.' : vue === 'partage' ? 'Rien de partagé. Commencez par une envie à vous : ' + a.nom + ' la verra.' : 'Aucune idée pour l\'instant. « J\'aimerais bien… » : c\'est le moment de la noter.'));
    l.forEach(function (c) { var k = c.pour || (c.pour_autre ? '~' + c.pour_autre : '~'); (groupes[k] = groupes[k] || []).push(c); });
    function rang(k) { var i = ordre.indexOf(T.liste(k)[0]); return k.charAt(0) === '~' ? 999 : T.liste(k).length > 1 ? 500 + i : i; }
    Object.keys(groupes).sort(function (x, y) { return rang(x) - rang(y); }).forEach(function (k) {
      var g = groupes[k].sort(function (x, y) { return (x.statut ? 1 : 0) - (y.statut ? 1 : 0); }), miens = g.filter(function (c) { return c.ajoute_par === S.moi(); }), toutSecret = miens.length && miens.every(function (c) { return c.privee; });
      zone.appendChild(h('section.bloc', h('div.tete-cadeaux', h('h2', k === S.moi() ? '💡 Mes envies' : a && k === a.id && g.some(function (c) { return c.ajoute_par === a.id && !c.envie; }) ? '💡 Pour ' + a.nom + ', et ses envies' : 'Pour ' + (k === '~' ? 'quelqu\'un' : k === 'parents' ? 'nous deux' : k === 'famille' ? 'toute la famille' : nomPour(g[0]))),
        a && miens.length && k !== S.moi() ? h('button.bouton.discret.petit', { type: 'button', title: toutSecret ? 'Mes idées pour cette personne sont secrètes' : 'Garder secrètes toutes mes idées pour cette personne', onclick: function () { listeSecrete(k, miens, !toutSecret); } }, toutSecret ? '🔒 Liste secrète' : '👥 Liste partagée') : null), g.map(ligne)));
    });
    var offerts = toutes.filter(function (c) { return c.statut === 'offert'; }).sort(function (x, y) { return x.offert_le < y.offert_le ? 1 : -1; });
    if (offerts.length) zone.appendChild(h('details.bloc.deja-fait', h('summary', '🎁 Déjà offerts (' + offerts.length + ')', h('span.chevron', '▾')), offerts.map(function (c) {
      return h('button.ligne-pensee', { type: 'button', onclick: function () { editer(c); } }, h('b', c.titre), h('span.meta', nomPour(c) + (c.occasion ? ' · ' + occasion(c.occasion)[2] : '') + (c.offert_le ? ' · ' + c.offert_le.slice(0, 4) : '')));
    })));
  }
  /** Toute une liste d'un geste ; les prochaines idées pour cette personne suivent. Montrer des secrets demande confirmation. */
  function listeSecrete(k, miens, secret) {
    function faire() {
      var p = Object.assign({}, u.pref('cadeaux_secret') || {}); if (k.charAt(0) !== '~') p[k] = secret; u.pref('cadeaux_secret', p);
      miens.forEach(function (c) { S.enregistrer('CADEAUX', { id: c.id, privee: secret ? S.moi() : '' }, { message: false }); });
      u.toast(secret ? '🔒 Vos idées de cette liste sont secrètes' : '👥 Liste partagée');
    }
    if (secret) { faire(); return; }
    ui.fiche('Montrer cette liste ?', function (f) {
      return h('div.pile', h('p', autre().nom + ' verra ' + (miens.length > 1 ? 'ces ' + miens.length + ' idées' : 'cette idée') + ' : ' + miens.map(function (c) { return c.titre; }).join(', ') + '.'),
        h('div.actions', h('button.bouton', { type: 'button', onclick: function () { f.fermer(); } }, 'Garder secret'), h('button.bouton.principal', { type: 'button', onclick: function () { f.fermer(); faire(); } }, 'Partager')));
    });
  }
  App.pages.cadeaux = { titre: 'Cadeaux', parent: 'plus', afficher: afficher, editer: editer, prochaines: prochaines };
})(window.App);
