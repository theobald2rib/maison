/**
 * Échéances : ce qui revient tous les 6 mois, tous les ans ou tous les 2 ans (contrôle technique, révision,
 * dentiste, ophtalmo, chaudière…) ou à une date donnée (visite des 6 ans, passeport à renouveler).
 * L'outil crée la tâche « prendre rendez-vous » assez tôt, puis le rendez-vous apparaît dans la semaine.
 */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  var CATEGORIES = [['sante', '🩺 Santé'], ['voiture', '🚗 Voiture'], ['maison', '🏠 Maison'], ['admin', '📋 Papiers'], ['autre', '📌 Autre']];
  var STATUTS = { plus_tard: 'plus tard', a_reserver: 'à réserver', en_retard: 'en retard', rdv_pris: 'RDV pris', rdv_passe: 'à confirmer', a_completer: 'à compléter' };
  var PERIODES = [[0, 'Une seule fois'], [1, 'Tous les mois'], [3, 'Tous les 3 mois'], [6, 'Tous les 6 mois'], [12, 'Tous les ans'], [24, 'Tous les 2 ans'], [36, 'Tous les 3 ans'], [60, 'Tous les 5 ans'], [120, 'Tous les 10 ans']];
  var AVANCE = [[7, '1 semaine avant'], [14, '2 semaines avant'], [30, '1 mois avant'], [60, '2 mois avant'], [90, '3 mois avant'], [180, '6 mois avant']];

  var IDEES = [
    { nom: 'Contrôle technique', categorie: 'voiture', periodicite: 24, reserver_avant: 30, domaine: 'admin' },
    { nom: 'Révision de la voiture', categorie: 'voiture', periodicite: 12, reserver_avant: 30, domaine: 'admin' },
    { nom: 'Pneus hiver ou été', categorie: 'voiture', periodicite: 6, reserver_avant: 30, domaine: 'admin' },
    { nom: 'Dentiste', categorie: 'sante', periodicite: 12, reserver_avant: 60, domaine: 'sante', parPersonne: true },
    { nom: 'Ophtalmologiste', categorie: 'sante', periodicite: 24, reserver_avant: 90, domaine: 'sante', parPersonne: true },
    { nom: 'Bilan chez le pédiatre', categorie: 'sante', periodicite: 12, reserver_avant: 30, domaine: 'sante', parPersonne: true, enfants: true },
    { nom: 'Entretien de la chaudière', categorie: 'maison', periodicite: 12, reserver_avant: 30, domaine: 'maison' },
    { nom: 'Ramonage', categorie: 'maison', periodicite: 12, reserver_avant: 30, domaine: 'maison' },
    { nom: 'Assurance habitation', categorie: 'admin', periodicite: 12, reserver_avant: 30, domaine: 'admin' },
    { nom: 'Passeport ou carte d\'identité', categorie: 'admin', periodicite: 0, reserver_avant: 90, domaine: 'admin' },
    { nom: 'Inscriptions aux activités', categorie: 'autre', periodicite: 12, reserver_avant: 30, domaine: 'activites' }
  ];

  function frequenceTexte(m) {
    if (!m) return 'une fois';
    if (m % 12 === 0) return m === 12 ? 'tous les ans' : 'tous les ' + m / 12 + ' ans';
    return m === 1 ? 'tous les mois' : 'tous les ' + m + ' mois';
  }

  function etats() { var a = D.aujourdhui(); return S.calcul(a, a).echeances; }

  function libelleStatut(e) {
    if (e.statut === 'rdv_pris') return 'RDV ' + D.jourCourt(e.rdv) + (e.rdv_heure ? ' ' + D.heureLisible(e.rdv_heure) : '');
    if (e.statut === 'plus_tard') return 'réserver vers le ' + D.jourCourt(e.reserver);
    if (e.statut === 'a_reserver') return 'à réserver, pour le ' + D.jourCourt(e.prochaine);
    return STATUTS[e.statut];
  }

  function ligne(e) {
    var cat = CATEGORIES.find(function (c) { return c[0] === e.categorie; });
    return h('div.echeance',
      h('div', { onclick: function () { editer(e.source); } }, h('b', (cat ? cat[1].split(' ')[0] + ' ' : '') + e.nom),
        h('div.meta', [e.personnes.length ? T.enumerer(e.personnes.map(S.nom)) : '', e.prochaine ? 'prévu ' + D.jourCourt(e.prochaine) : 'date à compléter',
          e.source.derniere ? 'dernière fois ' + D.jourCourt(e.source.derniere) : '', frequenceTexte(+e.source.periodicite),
          e.source.responsable ? 'par ' + (e.source.responsable === 'parents' ? 'vous deux' : S.nom(e.source.responsable)) : 'à attribuer'].filter(Boolean).join(' · '))),
      h('span.statut.' + e.statut, libelleStatut(e)),
      h('div.attribution', { title: 'Qui s\'en occupe' }, S.parents().concat([S.personne('parents')]).filter(Boolean).map(function (p) {
        var actif = e.source.responsable === p.id;
        return h('button.mini' + (actif ? '.actif' : ''), { style: { '--c': p.couleur }, title: p.id === 'parents' ? 'Les deux' : p.nom,
          'aria-label': 'Confier à ' + (p.id === 'parents' ? 'vous deux' : p.nom), onclick: function () {
            S.enregistrer('ECHEANCES', { id: e.id, responsable: actif ? '' : p.id }, { message: e.nom + ' : ' + (actif ? 'responsable retiré' : (p.id === 'parents' ? 'vous deux' : p.nom)) });
          } }, p.id === 'parents' ? '2' : p.nom.charAt(0).toUpperCase());
      })),
      e.statut === 'rdv_pris' || e.statut === 'rdv_passe'
        ? h('button.bouton', { onclick: function () { fait(e.source); } }, '✓ Fait')
        : h('button.bouton', { onclick: function () { rdvPris(e.source); } }, '📅 RDV pris'));
  }

  function afficher(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Échéances'), h('p.sous-titre', 'Ce qui revient tous les ans ou plus : l\'outil vous dit quand prendre rendez-vous.')),
      h('div.actions-entete', h('a.bouton.discret', { href: '#/taches' }, '‹ Tâches'), h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Échéance'))));
    var liste = etats();
    if (liste.length) {
      [['Maintenant', ['en_retard', 'a_reserver', 'rdv_passe', 'a_completer']], ['Rendez-vous pris', ['rdv_pris']], ['Plus tard', ['plus_tard']]].forEach(function (g) {
        var x = liste.filter(function (e) { return g[1].indexOf(e.statut) >= 0; });
        if (x.length) zone.appendChild(h('section.bloc', h('h2', g[0], h('span.compte', x.length)), x.map(ligne)));
      });
    } else zone.appendChild(h('p.calme', 'Aucune échéance pour l\'instant. Commencez par les idées ci-dessous.'));
    var existants = S.table('ECHEANCES').map(function (e) { return T.norm(e.nom); });
    var idees = IDEES.filter(function (i) { return !existants.some(function (n) { return n.indexOf(T.norm(i.nom)) === 0; }); });
    if (idees.length) zone.appendChild(h('section.bloc', h('h2', '💡 Idées'), h('div.idees', idees.map(function (i) {
      var p = PERIODES.find(function (x) { return x[0] === i.periodicite; });
      return h('div.idee', h('div', h('b', i.nom), h('div.meta', (p ? p[1] : '') + ', réserver ' + AVANCE.find(function (a) { return a[0] === i.reserver_avant; })[1] + (i.parPersonne ? ', pour chaque personne' : ''))),
        h('button.bouton', { onclick: function () { ajouterIdee(i); } }, '+ Ajouter'));
    }))));
  }

  function ajouterIdee(i) {
    if (i.parPersonne) {
      var gens = S.personnes(function (p) { return i.enfants ? p.role === 'enfant' : p.role === 'parent' || p.role === 'enfant'; });
      gens.forEach(function (p) {
        S.enregistrer('ECHEANCES', { id: u.uid('e-'), nom: i.nom + ' ' + p.nom, categorie: i.categorie, personnes: p.id, periodicite: i.periodicite, derniere: '', prochaine: '',
          reserver_avant: i.reserver_avant, rdv: '', rdv_heure: '', domaine: i.domaine, responsable: '', contact: '', notes: '', actif: 'oui' }, { message: false });
      });
      u.toast(gens.length + ' échéances « ' + i.nom + ' » ajoutées : indiquez la dernière visite de chacun');
    } else {
      editer({ nom: i.nom, categorie: i.categorie, periodicite: i.periodicite, reserver_avant: i.reserver_avant, domaine: i.domaine });
    }
  }

  function editer(ech) {
    var e = Object.assign({ id: '', nom: '', categorie: 'sante', personnes: '', periodicite: 12, derniere: '', prochaine: '', reserver_avant: 30, rdv: '', rdv_heure: '', domaine: '', responsable: '', contact: '', notes: '', actif: 'oui' }, ech || {});
    ui.fiche(e.id ? e.nom : 'Nouvelle échéance', function (f) {
      var nom = ui.entree({ value: e.nom, required: true, placeholder: 'Ex. : Contrôle technique, Dentiste Jeanne' });
      var cat = ui.liste(CATEGORIES, e.categorie);
      var pers = ui.choixPersonnes({ multiple: true, valeur: e.personnes });
      var connue = PERIODES.some(function (x) { return x[0] === (+e.periodicite || 0); });
      var per = ui.liste(PERIODES.concat([['autre', 'Autre fréquence…']]), connue ? +e.periodicite || 0 : 'autre');
      var nbMois = ui.entree({ type: 'number', min: 1, max: 240, value: connue ? '' : e.periodicite, placeholder: 'Ex. : 18', 'aria-label': 'Nombre de mois' });
      var zoneMois = h('div', { hidden: connue }, ui.champ('Tous les … mois', nbMois, '18 pour un an et demi, 1 pour chaque mois.'));
      function mois() { return per.value === 'autre' ? +nbMois.value || 0 : +per.value; }
      per.addEventListener('change', function () { zoneMois.hidden = per.value !== 'autre'; });
      nbMois.addEventListener('input', function () { majCalcul(); });
      var derniere = ui.entree({ type: 'date', value: e.derniere });
      var prochaine = ui.entree({ type: 'date', value: e.prochaine });
      var avance = ui.liste(AVANCE, +e.reserver_avant || 30);
      var calcul = h('p.aide');
      function majCalcul() {
        var p = prochaine.value || (derniere.value && mois() ? Moteur.ajouterMois(derniere.value, mois()) : '');
        calcul.textContent = p ? 'Prochaine fois : ' + D.jourLong(p) + '. Tâche « prendre rendez-vous » le ' + D.jourCourt(D.ajouterJours(p, -(+avance.value))) + '.'
          : (mois() ? 'Indiquez la dernière fois, ou directement la prochaine date.' : 'Indiquez la date prévue.');
      }
      [per, derniere, prochaine, avance].forEach(function (x) { x.addEventListener('change', majCalcul); });
      var doms = S.table('DOMAINES');
      var dom = ui.liste([['', 'Aucun']].concat(doms.map(function (d) { return [d.id, d.icone + ' ' + d.nom]; })), e.domaine);
      var resp = ui.liste([['', 'Le responsable du domaine']].concat(S.parents().map(function (p) { return [p.id, p.nom]; })).concat([['parents', 'Les deux']]), e.responsable);
      var contact = ui.liste([['', 'Aucun']].concat(S.table('CONTACTS').map(function (k) { return [k.id, k.nom]; })), e.contact);
      var notes = ui.entree({ value: e.notes });
      majCalcul();
      return h('form.pile', { onsubmit: function (ev) {
        ev.preventDefault();
        if (!nom.value.trim()) return;
        S.enregistrer('ECHEANCES', { id: e.id || u.uid('e-'), nom: nom.value.trim(), categorie: cat.value, personnes: pers.valeur(), periodicite: mois(),
          derniere: derniere.value, prochaine: prochaine.value, reserver_avant: +avance.value, rdv: e.rdv || '', rdv_heure: e.rdv_heure || '',
          domaine: dom.value, responsable: resp.value, contact: contact.value, notes: notes.value.trim(), actif: 'oui' }, { message: e.id ? 'Échéance modifiée' : 'Échéance ajoutée' });
        f.fermer();
      } }, h('div.ligne-champs', ui.champ('Quoi', nom), ui.champ('Catégorie', cat)), ui.champ('Pour qui', pers),
        h('div.ligne-champs', ui.champ('Revient', per), ui.champ('Réserver', avance)), zoneMois,
        h('div.ligne-champs', ui.champ('Dernière fois', derniere), ui.champ('Prochaine fois (si connue)', prochaine, 'Vide : calculée.')), calcul,
        h('div.ligne-champs', ui.champ('Qui s\'en occupe', resp, 'Reçoit la tâche « prendre rendez-vous ».'), ui.champ('Domaine', dom)), ui.champ('Contact', contact), ui.champ('Notes', notes),
        h('div.actions', e.id ? h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('ECHEANCES', e.id, { message: 'Échéance supprimée' }); f.fermer(); } }, 'Supprimer') : null,
          h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    }, { large: true });
  }

  /** Rendez-vous pris : sa date apparaît dans la semaine et la tâche « prendre rendez-vous » disparaît. */
  function rdvPris(e) {
    if (!e) return;
    ui.fiche('Rendez-vous : ' + e.nom, function (f) {
      var date = ui.entree({ type: 'date', value: e.rdv || Moteur.prochaineEcheance(e) || D.aujourdhui(), required: true });
      var heure = ui.entree({ type: 'time', value: e.rdv_heure || '' });
      return h('form.pile', { onsubmit: function (ev) {
        ev.preventDefault();
        S.enregistrer('ECHEANCES', { id: e.id, rdv: date.value, rdv_heure: heure.value }, { message: 'Rendez-vous noté le ' + D.jourCourt(date.value) });
        f.fermer();
      } }, h('div.ligne-champs', ui.champ('Date', date), ui.champ('Heure', heure)),
        h('p.aide', 'Le rendez-vous s\'affiche dans la semaine, avec les tâches et les trajets habituels.'),
        h('button.bouton.principal', { type: 'submit' }, 'Enregistrer'));
    });
  }

  /** C'est fait : la date sert de « dernière fois », et la suivante est programmée. */
  function fait(e) {
    if (!e) return;
    ui.fiche(e.nom + ' : fait', function (f) {
      var date = ui.entree({ type: 'date', value: e.rdv && e.rdv <= D.aujourdhui() ? e.rdv : D.aujourdhui() });
      return h('form.pile', { onsubmit: function (ev) {
        ev.preventDefault();
        var unique = !+e.periodicite;
        S.enregistrer('ECHEANCES', { id: e.id, derniere: date.value, prochaine: '', rdv: '', rdv_heure: '', actif: unique ? 'non' : 'oui' },
          { message: unique ? 'Terminé' : 'Prochaine fois : ' + D.jourCourt(Moteur.ajouterMois(date.value, +e.periodicite)) });
        f.fermer();
      } }, ui.champ('Fait le', date), h('button.bouton.principal', { type: 'submit' }, '✓ Enregistrer'));
    });
  }

  App.pages.echeances = { titre: 'Échéances', afficher: afficher, parent: 'taches', ligne: ligne, editer: editer, rdvPris: rdvPris, fait: fait };
})(window.App);
