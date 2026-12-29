/* Menu « Plus », responsabilités par domaine, contacts, historique des modifications. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  function afficherPlus(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Plus'))));
    var groupes = [
      ['Au quotidien', [
        ['#/accueil', '📊', 'Tableau de bord'], ['#/trajets', '🚗', 'Trajets'], ['#/bilan', '📋', 'Bilans'], ['#/soir', '🌙', 'Ce soir, pour demain'], ['#/contacts', '📇', 'Contacts'], ['#/meteo', '🌦', 'Météo'],
        ['#/babysitter', '🧸', 'Fiche baby-sitter'], ['#/pensees', '💌', 'Petites pensées'], ['#/carnet', '📓', 'Mes notes'], ['#/mots', '💬', 'Mots d\'enfants']]],
      ['Prévoir', [
        ['#/echeances', '⏳', 'À faire avant'], ['#/projets', '🎉', 'Fêtes et événements'], ['#/bagages', '🧳', 'Bagages'],
        ['#/dressing', '👕', 'Dressing'], ['#/paspresse', '🗂', 'Pas pressé'], ['#/cadeaux', '🎁', 'Cadeaux'], ['#/idees', '💡', 'Idées et films'], ['#/chantiers', '🛠', 'Projets, chantiers']]]
    ];
    groupes.forEach(function (g) {
      zone.appendChild(h('h2.titre-plus', g[0]));
      zone.appendChild(h('div.tuiles-plus', g[1].map(function (e) { return h('a.tuile-plus', { href: e[0] }, h('span.ic-grand', e[1]), h('b', e[2])); })));
    });
    zone.appendChild(h('button.bouton.large-plus', { type: 'button', onclick: function () { App.pages.petits.coller(); } }, '✉️ Coller un message à trier'));
    zone.appendChild(h('h2.titre-plus', 'Ce que l\'outil sait de vous'));
    zone.appendChild(h('div.menu-plus.court', [
      ['#/activites', '🏫', 'Activités régulières', 'Crèche, école, sport, ménage'],
      ['#/routines', '🔁', 'Routines', 'Goûter, devoirs, bains, linge'],
      ['#/responsabilites', '🤝', 'Qui s\'occupe de quoi', 'Le responsable habituel de chaque domaine'],
      ['#/regles', '⚙', 'Règles', 'Ce qui crée les tâches toutes seules'],
      ['#/reglages', '👨‍👩‍👧‍👦', 'Personnes et réglages', 'Couleurs TAC, vacances, comptes, rappels'],
      ['#/guide', '🧭', 'Mise en route', 'Les étapes pour tout installer'],
      ['#/historique', '🕘', 'Historique', 'Qui a modifié quoi, et revenir en arrière']
    ].map(function (e) {
      return h('a.entree-plus', { href: e[0] }, h('span.ic-grand', e[1]), h('span', h('b', e[2]), h('span.meta', e[3])), h('span.fleche', '›'));
    })));
  }

  /* ---------- Responsabilités ---------- */

  function afficherResponsabilites(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Responsabilités'),
      h('p.sous-titre', 'Le responsable d\'un domaine reçoit ses tâches par défaut. Chaque tâche se confie ensuite à qui on veut, dans Tâches ou en préparant la semaine.')),
      h('div.actions-entete', h('button.bouton', { onclick: function () { editerDomaine(null); } }, '+ Domaine'))));
    var auj = D.aujourdhui(), r = S.calcul(auj, D.ajouterJours(auj, 27));
    zone.appendChild(h('div.domaines', S.table('DOMAINES').map(function (d) {
      var nb = r.taches.filter(function (t) { return t.domaine === d.id; }).length;
      return h('section.domaine' + (d.responsable ? '' : '.libre'),
        h('div.tete-domaine', { onclick: function () { editerDomaine(d); } }, h('span.ic-grand', d.icone || '•'), h('div', h('b', d.nom), h('div.meta', d.description || '')),
          h('span.compte', nb + ' tâche' + (nb > 1 ? 's' : '') + ' / 4 sem.')),
        h('div.boutons-conducteur', S.parents().concat([S.personne('parents')]).filter(Boolean).map(function (p) {
          return h('button.puce' + (d.responsable === p.id ? '.active' : ''), { style: { '--c': p.couleur }, onclick: function () {
            S.enregistrer('DOMAINES', { id: d.id, responsable: d.responsable === p.id ? '' : p.id }, { message: d.nom + ' : ' + (d.responsable === p.id ? 'à attribuer' : (p.id === 'parents' ? 'les deux' : p.nom)) });
          } }, p.id === 'parents' ? 'Les deux' : p.nom);
        })));
    })));
    zone.appendChild(h('p.aide', 'Une tâche peut toujours être confiée à l\'autre ponctuellement, depuis la tâche elle-même.'));
  }

  function editerDomaine(dom) {
    var d = Object.assign({ id: '', nom: '', icone: '📁', responsable: '', description: '' }, dom || {});
    ui.fiche(d.id ? d.nom : 'Nouveau domaine', function (f) {
      var nom = ui.entree({ value: d.nom, required: true }), icone = ui.entree({ value: d.icone, maxlength: 4 }), desc = ui.entree({ value: d.description });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        S.enregistrer('DOMAINES', { id: d.id || u.uid('d-'), nom: nom.value.trim(), icone: icone.value.trim(), description: desc.value.trim() });
        f.fermer();
      } }, h('div.ligne-champs', ui.champ('Icône', icone), ui.champ('Nom', nom)), ui.champ('Ce que ça couvre', desc),
        h('div.actions', d.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('DOMAINES', d.id); f.fermer(); } }, 'Supprimer') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  /* ---------- Contacts ---------- */

  var recherche = '';
  function afficherContacts(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Contacts')),
      h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editerContact(null); } }, '+ Contact'))));
    var champ = ui.entree({ type: 'search', placeholder: 'Rechercher…', value: recherche, 'aria-label': 'Rechercher un contact' });
    champ.addEventListener('input', u.debounce(function () { recherche = champ.value; App.app.redessiner(); }, 200));
    zone.appendChild(champ);
    var n = T.norm(recherche);
    var liste = S.table('CONTACTS').filter(function (k) { return !n || T.norm([k.nom, k.categorie, k.notes, k.telephone].join(' ')).indexOf(n) >= 0; });
    var parCat = {};
    liste.forEach(function (k) { (parCat[k.categorie || 'Autres'] = parCat[k.categorie || 'Autres'] || []).push(k); });
    Object.keys(parCat).sort().forEach(function (cat) {
      zone.appendChild(h('section.bloc', h('h2', cat), parCat[cat].sort(function (a, b) { return a.nom < b.nom ? -1 : 1; }).map(function (k) {
        return h('div.contact',
          h('div', { onclick: function () { editerContact(k); } }, h('b', k.nom), k.personnes ? h('span.meta', ' · ' + T.enumerer(T.liste(k.personnes).map(S.nom))) : null,
            k.notes ? h('div.meta', k.notes) : null),
          h('div.actions-contact',
            k.telephone ? h('a.bouton.icone', { href: 'tel:' + k.telephone.replace(/\s/g, ''), 'aria-label': 'Appeler ' + k.nom }, '📞') : null,
            k.telephone ? h('a.bouton.icone', { href: 'sms:' + k.telephone.replace(/\s/g, ''), 'aria-label': 'SMS à ' + k.nom }, '💬') : null,
            k.email ? h('a.bouton.icone', { href: 'mailto:' + k.email, 'aria-label': 'Écrire à ' + k.nom }, '✉') : null));
      })));
    });
    if (!liste.length) zone.appendChild(h('p.calme', recherche ? 'Aucun contact trouvé.' : 'Aucun contact. Commencez par la crèche, l\'école, le pédiatre et les baby-sitters.'));
  }

  var CATEGORIES = ['Crèche', 'École', 'Santé', 'Baby-sitting', 'Activités', 'Conduites partagées', 'Famille', 'Maison', 'Administratif', 'Autres'];
  function editerContact(contact) {
    var k = Object.assign({ id: '', nom: '', categorie: 'Santé', telephone: '', email: '', adresse: '', personnes: '', notes: '' }, contact || {});
    ui.fiche(k.id ? k.nom : 'Nouveau contact', function (f) {
      var nom = ui.entree({ value: k.nom, required: true, autofocus: !k.id }), cat = ui.liste(CATEGORIES, k.categorie);
      var tel = ui.entree({ type: 'tel', value: k.telephone }), mail = ui.entree({ type: 'email', value: k.email }), adr = ui.entree({ value: k.adresse });
      var pers = ui.choixPersonnes({ multiple: true, valeur: k.personnes }), notes = h('textarea', { rows: 3 }, k.notes);
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        S.enregistrer('CONTACTS', { id: k.id || u.uid('k'), nom: nom.value.trim(), categorie: cat.value, telephone: tel.value.trim(), email: mail.value.trim(),
          adresse: adr.value.trim(), personnes: pers.valeur(), notes: notes.value });
        f.fermer();
      } }, h('div.ligne-champs', ui.champ('Nom', nom), ui.champ('Catégorie', cat)), h('div.ligne-champs', ui.champ('Téléphone', tel), ui.champ('E-mail', mail)),
        ui.champ('Adresse', adr), ui.champ('Pour qui', pers), ui.champ('Notes (horaires, consignes, délais…)', notes),
        h('div.actions', k.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('CONTACTS', k.id); f.fermer(); } }, 'Supprimer') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  /* ---------- Historique ---------- */

  var NOMS_TABLES = { TACHES: 'Tâche', EVENEMENTS: 'Événement', REGLES: 'Règle', ACTIVITES: 'Activité', COURSES: 'Courses', MENUS: 'Menu', CONTACTS: 'Contact',
    PERSONNES: 'Personne', DOMAINES: 'Domaine', OCCURRENCES: 'Événement (ajustement)', PERIODES: 'Période', TYPES: 'Type', UTILISATEURS: 'Compte', MOTS: 'Mot d\'enfant', NOTES: 'Note', CHANTIERS: 'Chantier', PRODUITS: 'Produit', REGLAGES: 'Réglage', IDEES: 'Idée', DRESSING: 'Dressing' };

  function afficherHistorique(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Historique'), h('p.sous-titre', 'Les 150 dernières modifications.'))));
    var liste = h('div.historique', h('p.calme', 'Chargement…'));
    zone.appendChild(liste);
    App.api.appel('Journal_lister', { n: 150 }).then(function (lignes) {
      u.vider(liste);
      if (!lignes.length) liste.appendChild(h('p.calme', 'Aucune modification pour l\'instant.'));
      lignes.forEach(function (l) {
        var obj = {};
        try { obj = JSON.parse(l.apres || l.avant || '{}'); } catch (e) { obj = {}; }
        var quoi = obj.titre || obj.nom || obj.article || obj.plat || l.id;
        liste.appendChild(h('div.ligne-historique',
          h('div', h('b', (NOMS_TABLES[l.table] || l.table) + ' : '), quoi, h('div.meta', l.action + ' · ' + l.quand.replace('T', ' ').slice(0, 16) + ' · ' + l.qui)),
          h('button.bouton.discret', { onclick: function () {
            App.api.appel('Journal_restaurer', { ligne: l.ligne }).then(function () { u.toast('Restauré'); S.recharger(); App.app.redessiner(); },
              function (e) { u.toast(e.message, { erreur: true }); });
          } }, l.action === 'création' ? 'Annuler' : 'Restaurer')));
      });
    }, function (e) { u.vider(liste); liste.appendChild(h('p.calme', 'Historique indisponible : ' + e.message)); });
  }

  App.pages.plus = { titre: 'Plus', afficher: afficherPlus };
  App.pages.responsabilites = { titre: 'Responsabilités', afficher: afficherResponsabilites, parent: 'plus' };
  App.pages.contacts = { titre: 'Contacts', afficher: afficherContacts, parent: 'plus' };
  App.pages.historique = { titre: 'Historique', afficher: afficherHistorique, parent: 'plus', statique: true };
})(window.App);
