/* Dressing des enfants : ce qu'on a, à quelle taille, pour quelle saison, et ce qui attend dans les cartons. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, T = u.T, S = App.store, ui = App.ui;

  var CATEGORIES = ['Hauts', 'Bas', 'Robes', 'Pulls et gilets', 'Manteaux', 'Pyjamas', 'Sous-vêtements', 'Chaussettes et collants', 'Chaussures', 'Maillots', 'Bonnets, gants', 'Tenues habillées', 'Autre'];
  var SAISONS = [['', 'Toute l\'année'], ['ete', '☀️ Été'], ['hiver', '❄️ Hiver'], ['mi', '🍂 Mi-saison']];
  var ETATS = [['porte', 'À sa taille en ce moment'], ['stock', 'En stock, pour plus tard'], ['petit', 'Trop petit']];
  var vue = { qui: u.pref('dressing_qui') || '', saison: '', cherche: '' };

  function tailleActuelle(id) { var r = S.table('REGLAGES').find(function (x) { return x.id === 'taille_' + id; }); return r ? String(r.valeur || '') : ''; }
  function nomSaison(s) { return (SAISONS.find(function (x) { return x[0] === (s || ''); }) || SAISONS[0])[1]; }
  /** Rang d'une taille pour trier : « 18 mois » < « 2 ans » < « 4 ans » ; pointures à part. */
  function rang(t) {
    var n = T.norm(t || ''), m = n.match(/(\d+)\s*(mois|m\b)/), a = n.match(/(\d+)\s*(ans|a\b)/), p = n.match(/^(\d{2})$/);
    if (m) return +m[1]; if (a) return +a[1] * 12; if (p) return 1000 + +p[1]; return 9999;
  }

  function afficher(zone) {
    var enfants = S.enfants ? S.enfants() : S.personnes(function (p) { return p.role === 'enfant'; });
    if (!vue.qui && enfants[0]) vue.qui = enfants[0].id;
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Dressing'), h('p.sous-titre', 'Avant d\'acheter, on regarde ici.')),
      h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Vêtement'))));

    // Recherche « Avant d'acheter » sur tout le dressing et le stock
    var cherche = ui.entree({ type: 'search', value: vue.cherche, placeholder: '🔎 Avant d\'acheter : « maillot 4 ans », « bottes 27 »…' });
    cherche.addEventListener('input', u.debounce(function () { vue.cherche = cherche.value; App.app.redessiner(); setTimeout(function () { var c = document.querySelector('.recherche-dressing input'); if (c) { c.focus(); c.setSelectionRange(c.value.length, c.value.length); } }, 0); }, 350));
    zone.appendChild(h('div.recherche-dressing', cherche));

    var tous = S.table('DRESSING');
    if (vue.cherche.trim()) {
      var mots = T.norm(vue.cherche).split(/\s+/).filter(Boolean);
      var trouves = tous.filter(function (x) { var t = T.norm([x.article, x.categorie, x.taille, nomSaison(x.saison), S.nom(x.personne), x.emplacement].join(' ')); return mots.every(function (m) { return t.indexOf(m) >= 0; }); });
      zone.appendChild(h('section.bloc', h('h2', trouves.length ? trouves.length + ' trouvé' + (trouves.length > 1 ? 's' : '') + ' : pas besoin d\'acheter ?' : 'Rien de tel : vous pouvez acheter 🛍'),
        h('div.liste-dressing', trouves.map(function (x) { return ligne(x, true); })),
        !trouves.length ? h('button.bouton', { type: 'button', onclick: function () { App.pages.courses.ajouter(vue.cherche); } }, '🛒 Ajouter « ' + vue.cherche + ' » aux courses') : null));
      return;
    }

    zone.appendChild(h('div.choix.defile', enfants.map(function (p) {
      return h('button.puce' + (vue.qui === p.id ? '.active' : ''), { type: 'button', style: { '--c': p.couleur }, onclick: function () { vue.qui = p.id; u.pref('dressing_qui', p.id); App.app.redessiner(); } }, h('span.point', { style: { background: p.couleur } }), p.nom);
    }), h('button.puce' + (vue.qui === 'stock' ? '.active' : ''), { type: 'button', onclick: function () { vue.qui = 'stock'; u.pref('dressing_qui', 'stock'); App.app.redessiner(); } }, '📦 Stock commun')));
    zone.appendChild(h('div.choix', SAISONS.map(function (s) { return h('button.puce' + (vue.saison === s[0] ? '.active' : ''), { type: 'button', onclick: function () { vue.saison = s[0]; App.app.redessiner(); } }, s[0] ? s[1] : 'Toutes saisons'); })));

    var siens = tous.filter(function (x) { return (vue.qui === 'stock' ? !x.personne : x.personne === vue.qui) && (!vue.saison || !x.saison || x.saison === vue.saison); });
    if (vue.qui !== 'stock') {
      var p = S.personne(vue.qui), taille = tailleActuelle(vue.qui);
      var champTaille = ui.entree({ value: taille, placeholder: 'Ex. : 4 ans, pointure 27' });
      champTaille.addEventListener('change', function () { S.enregistrer('REGLAGES', { id: 'taille_' + vue.qui, valeur: champTaille.value.trim() }, { message: 'Taille de ' + p.nom + ' notée' }); });
      zone.appendChild(h('div.ligne-champs.taille-enfant', ui.champ('Taille de ' + p.nom + ' en ce moment', champTaille)));
      // Ce qui attend dans les cartons pour lui, à sa taille ou la suivante
      if (taille) {
        var r0 = rang(taille);
        var pourLui = tous.filter(function (x) { return (x.etat === 'stock' && (!x.personne || x.personne === vue.qui) || (x.etat === 'petit' && x.personne !== vue.qui)) && rang(x.taille) >= r0 && rang(x.taille) <= r0 + 12 && rang(x.taille) < 1000; });
        if (pourLui.length) zone.appendChild(h('details.bloc.stock-dispo', h('summary', '📦 ' + pourLui.length + ' vêtement' + (pourLui.length > 1 ? 's' : '') + ' en stock à sa taille ou la suivante', h('span.chevron', '▾')),
          h('div.liste-dressing', pourLui.map(function (x) { return ligne(x, true); }))));
      }
    }
    var parEtat = {};
    siens.forEach(function (x) { (parEtat[x.etat || 'porte'] = parEtat[x.etat || 'porte'] || []).push(x); });
    if (!siens.length) zone.appendChild(h('div.vide', h('p', 'Rien de noté ici. Commencez par ce qui manque souvent : chaussures, maillots, manteaux.'), h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Vêtement')));
    ETATS.forEach(function (e) {
      var l = parEtat[e[0]];
      if (!l) return;
      l.sort(function (a, b) { return CATEGORIES.indexOf(a.categorie) - CATEGORIES.indexOf(b.categorie) || rang(a.taille) - rang(b.taille); });
      var bloc = h(e[0] === 'petit' ? 'details.bloc' : 'section.bloc', e[0] === 'petit' ? h('summary', e[1] + ' (' + l.length + ')', h('span.chevron', '▾')) : h('h2', e[1] + ' (' + l.length + ')'));
      var cat = '';
      l.forEach(function (x) {
        if (x.categorie !== cat) { cat = x.categorie; bloc.appendChild(h('h3.sous-groupe', cat || 'Autre')); }
        bloc.appendChild(ligne(x, vue.qui === 'stock'));
      });
      zone.appendChild(bloc);
    });
  }

  function ligne(x, avecQui) {
    var meta = [x.taille, x.saison ? nomSaison(x.saison) : '', avecQui ? (x.personne ? S.nom(x.personne) : 'stock commun') : '', x.emplacement ? '📍 ' + x.emplacement : ''].filter(Boolean);
    return h('div.vetement', { onclick: function () { editer(x); } },
      h('div', h('b', x.article + (+x.quantite > 1 ? ' × ' + x.quantite : '')), h('div.meta', meta.join(' · '))),
      x.etat === 'stock' && x.personne !== vue.qui && vue.qui !== 'stock' ? null : h('span.fleche', '›'));
  }

  function editer(v) {
    var x = Object.assign({ id: '', personne: vue.qui === 'stock' ? '' : vue.qui, article: '', categorie: 'Hauts', taille: vue.qui && vue.qui !== 'stock' ? tailleActuelle(vue.qui) : '', saison: vue.saison, quantite: '1', etat: 'porte', emplacement: '', notes: '' }, v || {});
    ui.fiche(x.id ? x.article : 'Nouveau vêtement', function (f) {
      var article = ui.entree({ value: x.article, required: true, autofocus: !x.id, placeholder: 'Ex. : Maillot de bain, bottes de pluie' });
      var cat = ui.liste(CATEGORIES.map(function (c) { return [c, c]; }), x.categorie);
      var taille = ui.entree({ value: x.taille, placeholder: 'Ex. : 4 ans, 27' }), qte = ui.entree({ type: 'number', min: '1', value: x.quantite || '1', inputmode: 'numeric' });
      var saison = ui.liste(SAISONS, x.saison || ''), etat = ui.liste(ETATS, x.etat || 'porte');
      var qui = ui.liste([['', '📦 Stock commun']].concat(S.personnes(function (p) { return p.role === 'enfant'; }).map(function (p) { return [p.id, p.nom]; })), x.personne || '');
      var lieu = ui.entree({ value: x.emplacement, placeholder: 'Ex. : carton grenier « 4-5 ans »' }), notes = h('textarea', { rows: 2 }, x.notes);
      article.addEventListener('input', u.debounce(function () {
        var n = T.norm(article.value);
        var devine = [['maillot', 'Maillots'], ['pyjama', 'Pyjamas'], ['chaussure|botte|basket|sandale|chausson|tong', 'Chaussures'], ['manteau|blouson|anorak|ciré|cire|veste', 'Manteaux'],
          ['pull|gilet|sweat', 'Pulls et gilets'], ['robe', 'Robes'], ['pantalon|jean|short|jupe|legging|bloomer', 'Bas'], ['body|culotte|slip', 'Sous-vêtements'], ['chaussette|collant', 'Chaussettes et collants'], ['bonnet|gant|echarpe|tour de cou', 'Bonnets, gants'], ['t-shirt|tee|haut|blouse|chemise|polo', 'Hauts']]
          .find(function (d) { return new RegExp(d[0]).test(n); });
        if (devine && !x.id) cat.value = devine[1];
        if (!x.id && /maillot|short|tong|sandale/.test(n)) saison.value = 'ete';
        if (!x.id && /manteau|bonnet|gant|botte de neige|anorak/.test(n)) saison.value = 'hiver';
      }, 250));
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        S.enregistrer('DRESSING', { id: x.id || u.uid('dr'), personne: qui.value, article: article.value.trim(), categorie: cat.value, taille: taille.value.trim(), saison: saison.value,
          quantite: qte.value, etat: etat.value, emplacement: lieu.value.trim(), notes: notes.value, ajoute_le: x.ajoute_le || u.maintenant() }, { message: 'Enregistré' });
        f.fermer();
      } },
        ui.champ('Quoi', article),
        h('div.ligne-champs', ui.champ('Catégorie', cat), ui.champ('Combien', qte)),
        h('div.ligne-champs', ui.champ('Taille', taille), ui.champ('Saison', saison)),
        h('div.ligne-champs', ui.champ('À qui', qui), ui.champ('État', etat)),
        ui.champ('Rangé où (facultatif)', lieu), ui.champ('Notes', notes),
        h('div.actions', x.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('DRESSING', x.id); f.fermer(); } }, 'Supprimer') : null,
          x.id && x.etat === 'petit' ? h('button.bouton', { type: 'button', title: 'Le ranger pour le petit frère ou la petite sœur', onclick: function () { S.enregistrer('DRESSING', { id: x.id, personne: '', etat: 'stock' }, { message: 'Rangé dans le stock commun' }); f.fermer(); } }, '📦 Au stock') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  App.pages.dressing = { titre: 'Dressing', afficher: afficher, parent: 'plus' };
})(window.App);
