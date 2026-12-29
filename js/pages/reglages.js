/* Personnes et couleurs TAC, types d'événements, vacances et fermetures, comptes, affichage. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  var COULEURS_TAC = [['', 'Couleur de l\'agenda'], ['1', 'Lavande'], ['2', 'Sauge'], ['3', 'Raisin'], ['4', 'Flamant rose'], ['5', 'Banane'], ['6', 'Mandarine'],
    ['7', 'Paon'], ['8', 'Graphite'], ['9', 'Myrtille'], ['10', 'Basilic'], ['11', 'Tomate']];
  var HEX_TAC = { 1: '#7986cb', 2: '#33b679', 3: '#8e24aa', 4: '#e67c73', 5: '#f6bf26', 6: '#f4511e', 7: '#039be5', 8: '#616161', 9: '#3f51b5', 10: '#0b8043', 11: '#d50000' };

  function afficher(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Personnes et réglages'))));

    // Personnes
    var pers = h('section.bloc', h('h2', 'La famille'),
      h('p.aide', 'La couleur TAC sert à reconnaître qui est concerné par un événement de l\'agenda. Les mots-clés aussi (prénom, surnom) s\'ils sont dans le titre.'));
    S.personnes().forEach(function (p) {
      pers.appendChild(h('div.personne', { onclick: function () { editerPersonne(p); } }, ui.pastille(p.id),
        h('div', h('b', p.nom), h('div.meta', [p.role === 'groupe' ? 'Groupe : ' + T.enumerer(T.liste(p.membres).map(S.nom)) : p.role === 'parent' ? 'Parent' : p.role === 'aide' ? 'Autre adulte' : p.role === 'proche' ? 'Proche (trajets)' : 'Enfant',
          p.couleur_tac ? 'TAC : ' + (COULEURS_TAC.find(function (c) { return c[0] === String(p.couleur_tac); }) || ['', '?'])[1] : 'pas de couleur TAC',
          p.initiales ? 'initiales : ' + p.initiales : '', p.mots_cles ? 'mots-clés : ' + p.mots_cles : ''].filter(Boolean).join(' · '))),
        p.couleur_tac ? h('span.point-tac', { style: { background: HEX_TAC[p.couleur_tac] } }) : null));
    });
    pers.appendChild(h('div.actions',
      S.etat.tacConfigure ? h('button.bouton', { onclick: associerCouleurs }, '🎨 Associer les couleurs de TAC') : null,
      h('button.bouton', { onclick: function () { editerPersonne(null); } }, '+ Personne ou groupe')));
    zone.appendChild(pers);

    // Vacances
    var per = h('section.bloc', h('h2', 'Vacances et fermetures'),
      h('p.aide', 'Pendant ces périodes, l\'école ou la crèche ne comptent pas : pas de tâche « prévenir la cantine », pas de « vérifier les cahiers ».'));
    S.table('PERIODES').slice().sort(function (a, b) { return a.du < b.du ? -1 : 1; }).forEach(function (p) {
      per.appendChild(h('div.periode', { onclick: function () { editerPeriode(p); } }, h('b', p.nom),
        h('span.meta', ' ' + (p.du ? D.jourCourt(p.du) : '') + ' au ' + (p.au ? D.jourCourt(p.au) : '') + ' · ' + ({ ecole: 'école', creche: 'crèche', tout: 'école et crèche' }[p.concerne] || 'tout'))));
    });
    per.appendChild(h('div.actions', h('button.bouton', { onclick: function () { editerPeriode(null); } }, '+ Période'),
      h('button.bouton', { onclick: function () { App.pages.rentree.joursSansEcole(); } }, '+ Jours sans école (liste)'),
      h('button.bouton', { onclick: function () { App.pages.rentree.assistant(); } }, '🎒 Assistant de rentrée'),
      h('button.bouton', { onclick: importerVacances }, '↻ Vacances scolaires')));
    per.appendChild(h('p.aide', 'Les vacances scolaires (zone C, académie de Toulouse) et les jours fériés se mettent à jour tout seuls. Les jours sans classe donnés par l\'école en début d\'année se saisissent d\'un coup avec « Jours sans école ». Les fermetures de la crèche se saisissent à la main : touchez une période pour la dupliquer d\'une année sur l\'autre.'));
    zone.appendChild(per);

    // Cantine
    var modeC = ui.liste([['', 'Automatique'], ['agenda', 'Les jours notés « CANTINE » dans TAC'], ['habitude', 'Toujours les mêmes jours (activités régulières)']], (S.table('REGLAGES').find(function (x) { return x.id === 'cantine_mode'; }) || {}).valeur || '');
    modeC.addEventListener('change', function () { S.enregistrer('REGLAGES', { id: 'cantine_mode', valeur: modeC.value }, { message: 'Cantine : enregistré' }); });
    var lu = Moteur.cantine(S.donnees());
    zone.appendChild(h('section.bloc', h('h2', '🍽 Cantine'), ui.champ('Les jours de cantine sont', modeC, 'Automatique : dès que TAC contient deux « CANTINE », ce sont ces jours qui comptent, jusqu\'à la dernière semaine remplie.'),
      h('p.aide', lu.agenda ? 'En ce moment : d\'après TAC' + (lu.jusqu ? ', rempli jusqu\'au ' + D.jourCourt(lu.jusqu) : '') + '.' : 'En ce moment : d\'après les activités régulières.')));
    zone.appendChild(App.pages.notifs.bloc());
    zone.appendChild(App.pages.bilan.blocReglages());
    zone.appendChild(App.pages.rentree.blocRaccourcis());
    zone.appendChild(App.pages.rentree.blocBruit());
    zone.appendChild(App.pages.petits.reglageMeteo());

    // Types
    var typ = h('section.bloc', h('h2', 'Types d\'événements'),
      h('p.aide', 'Un mot du titre suffit à reconnaître le type : « Judo » est du sport, « Pédiatre » de la santé.'));
    S.table('TYPES').slice().sort(function (a, b) { return (+a.ordre || 0) - (+b.ordre || 0); }).forEach(function (t) {
      typ.appendChild(h('div.type-ligne', { onclick: function () { editerType(t); } }, h('span.ic', t.icone), h('div', h('b', t.nom), h('div.meta', t.mots || ''))));
    });
    zone.appendChild(typ);

    // Comptes
    var cpt = h('section.bloc', h('h2', 'Comptes autorisés'), h('p.aide', 'Les adresses Google qui peuvent ouvrir le site.'));
    S.table('UTILISATEURS').forEach(function (x) {
      cpt.appendChild(h('button.personne.compte-ligne', { type: 'button', 'aria-label': 'Modifier le compte de ' + (x.nom || x.email), onclick: function () { editerCompte(x); } }, ui.pastille(x.personne), h('div', h('b', x.nom || x.email), h('div.meta', x.email + (x.email === (S.etat.utilisateur || {}).email ? ' (vous)' : '')))));
    });
    cpt.appendChild(h('button.bouton', { onclick: function () { editerCompte(null); } }, '+ Compte'));
    zone.appendChild(cpt);

    // Affichage
    var theme = u.pref('theme') || 'auto';
    zone.appendChild(h('section.bloc', h('h2', 'Affichage'),
      h('div.segments', [['auto', 'Automatique'], ['clair', 'Clair'], ['sombre', 'Sombre']].map(function (x) {
        return h('button' + (theme === x[0] ? '.actif' : ''), { onclick: function () { u.pref('theme', x[0]); App.app.appliquerTheme(); App.app.redessiner(); } }, x[1]);
      })),
      App.api.demo() ? null : h('button.bouton', { onclick: function () { App.app.deconnecter(); } }, 'Se déconnecter')));
    ui.plierBlocs(zone, 'reglages');
  }

  function editerPersonne(personne) {
    var p = Object.assign({ id: '', nom: '', role: 'enfant', repas: '', midi_semaine: '', couleur: '#888888', couleur_tac: '', mots_cles: '', membres: '', ordre: S.table('PERSONNES').length + 1 }, personne || {});
    ui.fiche(p.id ? p.nom : 'Nouvelle personne', function (f) {
      var nom = ui.entree({ value: p.nom, required: true }), role = ui.liste([['parent', 'Parent'], ['enfant', 'Enfant'], ['aide', 'Autre adulte (nounou, baby-sitter, grands-parents) : peut faire des trajets'], ['proche', 'Proche (ami, famille, voisin) : fait parfois un trajet'], ['groupe', 'Groupe (plusieurs personnes)']], p.role);
      var couleur = ui.entree({ type: 'color', value: p.couleur || '#888888' });
      var tac = ui.liste(COULEURS_TAC, p.couleur_tac);
      tac.addEventListener('change', function () { if (HEX_TAC[tac.value]) couleur.value = HEX_TAC[tac.value]; });
      var mots = ui.entree({ value: p.mots_cles, placeholder: 'Ex. : Jeanne, Jeannette' });
      var initiales = ui.entree({ value: p.initiales || '', placeholder: 'Ex. : P, AC', maxlength: 8 });
      var repas = ui.liste([['', 'Selon le rôle'], ['adulte', 'Menu des parents'], ['enfant', 'Menu des enfants'], ['nourrisson', 'Nourrisson (biberons, purées)']], p.repas);
      var midi = ui.liste([['', 'À la maison'], ['dehors', 'Dehors (travail)']], p.midi_semaine);
      var zoneRepas = h('div.ligne-champs', { hidden: p.role === 'groupe' }, ui.champ('Repas', repas), ui.champ('Le midi en semaine', midi, 'Sert au nombre de couverts.'));
      var membres = ui.choixPersonnes({ multiple: true, valeur: p.membres, roles: ['parent', 'enfant'] });
      var zoneMembres = h('div', { hidden: p.role !== 'groupe' }, ui.champ('Membres', membres));
      role.addEventListener('change', function () { zoneMembres.hidden = role.value !== 'groupe'; zoneRepas.hidden = role.value === 'groupe'; });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        S.enregistrer('PERSONNES', { id: p.id || u.uid('p'), nom: nom.value.trim(), role: role.value, couleur: couleur.value, couleur_tac: tac.value,
          mots_cles: mots.value, membres: role.value === 'groupe' ? membres.valeur() : '', ordre: p.ordre, repas: repas.value, midi_semaine: midi.value, initiales: initiales.value.trim().toUpperCase() });
        f.fermer();
      } }, h('div.ligne-champs', ui.champ('Prénom ou nom', nom), ui.champ('Rôle', role)),
        h('div.ligne-champs', ui.champ('Couleur dans TAC', tac), ui.champ('Couleur ici', couleur)),
        ui.champ('Initiales utilisées dans TAC', initiales, 'En majuscules dans les titres : « T conduite école PD » se lit « T emmène P et D ».'),
        ui.champ('Mots-clés dans les titres', mots, 'Séparés par des virgules. Le prénom est toujours reconnu.'), zoneMembres, zoneRepas,
        h('div.actions', p.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('PERSONNES', p.id); f.fermer(); } }, 'Supprimer') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  function associerCouleurs() {
    ui.fiche('Couleurs de TAC', function (f) {
      var c = h('div.pile', h('p.calme', 'Lecture de l\'agenda…'));
      App.api.appel('Agenda_couleurs').then(function (groupes) {
        u.vider(c);
        c.appendChild(h('p.aide', 'Voici les couleurs utilisées dans TAC ces derniers mois, avec des exemples. Indiquez à qui correspond chacune.'));
        groupes.forEach(function (g) {
          var actuel = S.personnes().find(function (p) { return String(p.couleur_tac) === String(g.couleur); });
          var nomC = (COULEURS_TAC.find(function (x) { return x[0] === String(g.couleur); }) || ['', g.couleur])[1];
          var choix = ui.liste([['', '(personne en particulier)']].concat(S.personnes().map(function (p) { return [p.id, p.nom]; })), actuel ? actuel.id : '');
          choix.addEventListener('change', function () {
            S.personnes().filter(function (p) { return String(p.couleur_tac) === String(g.couleur) && p.id !== choix.value; }).forEach(function (p) {
              S.enregistrer('PERSONNES', { id: p.id, couleur_tac: '' }, { message: false });
            });
            if (choix.value) S.enregistrer('PERSONNES', { id: choix.value, couleur_tac: g.couleur, couleur: HEX_TAC[g.couleur] || S.personne(choix.value).couleur }, { message: nomC + ' associé' });
          });
          c.appendChild(h('div.couleur-tac', h('span.point-tac.grand', { style: { background: HEX_TAC[g.couleur] || 'var(--accent)' } }),
            h('div', h('b', nomC + ' (' + g.nombre + ')'), h('div.meta', g.exemples.join(' · '))), choix));
        });
      }, function (e) { u.vider(c); c.appendChild(h('p.calme', e.message)); });
      return c;
    }, { large: true });
  }


  /** Vacances scolaires officielles, proposées puis validées. */
  function importerVacances() {
    ui.fiche('Vacances scolaires', function (f) {
      var zone = ui.liste([['A', 'Zone A'], ['B', 'Zone B'], ['C', 'Zone C (Toulouse, Paris…)']], u.pref('zone_scolaire') || 'C');
      var liste = h('div.pile'), etat = h('p.aide', 'Choisissez votre zone puis chargez le calendrier.');
      var choix = [];
      function charger() {
        u.pref('zone_scolaire', zone.value);
        u.vider(liste); liste.appendChild(h('p.aide', 'Chargement…')); choix = [];
        App.api.appel('Vacances_proposer', { zone: zone.value }).then(function (rep) {
          u.vider(liste);
          var existantes = S.table('PERIODES');
          var nouvelles = rep.periodes.filter(function (p) { return !existantes.some(function (x) { return x.du === p.du; }); });
          if (!nouvelles.length) { liste.appendChild(h('p.calme', 'Tout est déjà à jour. 👍')); return; }
          nouvelles.forEach(function (p) {
            var c = h('input', { type: 'checkbox', checked: true });
            choix.push({ p: p, c: c });
            liste.appendChild(h('label.case', c, ' ', h('b', p.nom), ' ', h('span.meta', D.jourCourt(p.du) + ' au ' + D.jourCourt(p.au))));
          });
          liste.appendChild(h('button.bouton.principal', { onclick: function () {
            var a = choix.filter(function (x) { return x.c.checked; });
            a.forEach(function (x) { S.enregistrer('PERIODES', { id: 'v-' + x.p.du, nom: x.p.nom, du: x.p.du, au: x.p.au, concerne: 'ecole' }, { message: false }); });
            u.toast(a.length + ' période' + (a.length > 1 ? 's' : '') + ' ajoutée' + (a.length > 1 ? 's' : ''));
            f.fermer();
          } }, 'Ajouter les périodes cochées'));
        }, function (e) { u.vider(liste); liste.appendChild(h('p.alerte', e.message)); });
      }
      zone.addEventListener('change', charger);
      setTimeout(charger, 0);
      return h('div.pile', ui.champ('Zone', zone), etat, liste);
    });
  }

  function editerPeriode(per) {
    var p = Object.assign({ id: '', nom: '', du: '', au: '', concerne: 'ecole' }, per || {});
    ui.fiche(p.id ? p.nom : 'Nouvelle période', function (f) {
      var nom = ui.entree({ value: p.nom, required: true, placeholder: 'Ex. : Vacances de Noël' });
      var du = ui.entree({ type: 'date', value: p.du, required: true }), au = ui.entree({ type: 'date', value: p.au, required: true });
      var quoi = ui.liste([['ecole', 'École (vacances scolaires)'], ['creche', 'Crèche (fermeture)'], ['tout', 'École et crèche']], p.concerne);
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        S.enregistrer('PERIODES', { id: p.id || u.uid('v'), nom: nom.value.trim(), du: du.value, au: au.value < du.value ? du.value : au.value, concerne: quoi.value });
        f.fermer();
      } }, ui.champ('Nom', nom), h('div.ligne-champs', ui.champ('Du', du), ui.champ('Au (inclus)', au)), ui.champ('Ce qui est fermé', quoi),
        h('div.actions', p.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('PERIODES', p.id); f.fermer(); } }, 'Supprimer') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    });
  }

  function editerType(t) {
    ui.fiche(t.icone + ' ' + t.nom, function (f) {
      var nom = ui.entree({ value: t.nom }), icone = ui.entree({ value: t.icone, maxlength: 4 }), mots = h('textarea', { rows: 3 }, t.mots);
      var cond = h('input', { type: 'checkbox', checked: T.oui(t.besoin_conduite) });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        S.enregistrer('TYPES', { id: t.id, nom: nom.value.trim(), icone: icone.value.trim(), mots: mots.value, besoin_conduite: cond.checked ? 'oui' : '' });
        f.fermer();
      } }, h('div.ligne-champs', ui.champ('Icône', icone), ui.champ('Nom', nom)), ui.champ('Mots qui le reconnaissent', mots, 'Séparés par des virgules.'),
        h('label.case', cond, ' Un enfant doit être accompagné (l\'outil demande qui fait le trajet)'),
        h('button.bouton.principal', { type: 'submit' }, 'Enregistrer'));
    });
  }

  function editerCompte(compte) {
    var x = compte || { email: '', nom: '', personne: 'maman', tableau: '' }, soi = !!compte && x.email === (S.etat.utilisateur || {}).email;
    ui.fiche(compte ? 'Compte de ' + (x.nom || x.email) : 'Nouveau compte', function (f) {
      var mail = ui.entree({ type: 'email', required: true, value: x.email, placeholder: 'adresse@gmail.com', disabled: soi }), nom = ui.entree({ required: true, value: x.nom });
      var pers = ui.choixPersonnes({ valeur: x.personne, roles: ['parent'] });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var adresse = mail.value.trim().toLowerCase();
        if (adresse !== x.email && S.table('UTILISATEURS').some(function (c) { return c.email === adresse; })) { u.toast('Cette adresse est déjà autorisée', { erreur: true }); return; }
        S.enregistrer('UTILISATEURS', { email: adresse, nom: nom.value.trim(), personne: pers.valeur(), tableau: x.tableau || '' }, { message: compte ? 'Compte modifié' : 'Compte ajouté' });
        if (compte && adresse !== x.email) S.supprimer('UTILISATEURS', x.email, { message: false });   // l'ancienne adresse est déconnectée aussitôt
        f.fermer();
      } }, ui.champ('Adresse Google', mail, soi ? 'C\'est l\'adresse avec laquelle vous êtes connecté.' : 'À déclarer aussi dans Google Cloud, page Audience, « Utilisateurs de test ».'), ui.champ('Prénom', nom), ui.champ('C\'est', pers),
        h('div.actions', compte && !soi ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('UTILISATEURS', x.email, { message: 'Accès retiré' }); f.fermer(); } }, 'Retirer l\'accès') : null,
          h('button.bouton.principal', { type: 'submit' }, compte ? 'Enregistrer' : 'Autoriser')));
    });
  }

  App.pages.reglages = { titre: 'Personnes et réglages', afficher: afficher, parent: 'plus', associerCouleurs: associerCouleurs, editerPeriode: editerPeriode };
})(window.App);
