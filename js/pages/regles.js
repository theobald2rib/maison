/* Règles : ce qui crée les tâches toutes seules. Liste en phrases, formulaire guidé, aperçu, idées de règles. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  /** Idées de tâches souvent implicites, prêtes à devenir des règles. */
  var IDEES = [
    { id: 'i-sac-creche', domaine: 'creche', nom: 'Sac de crèche', regle: { declencheur: 'evenement', types: 'creche', titre: 'Préparer le sac de crèche de {personne} (change, doudou)', decalage: -1, heure: '20:30' } },
    { id: 'i-tenue-sport', domaine: 'linge', nom: 'Laver les tenues de sport', regle: { declencheur: 'evenement', types: 'sport', qui: 'enfants', titre: 'Mettre au sale la tenue de sport de {personne}', decalage: 0, heure: '19:00' } },
    { id: 'i-cartables', domaine: 'ecole', nom: 'Cartables et trousses du lundi', regle: { declencheur: 'recurrente', jours: '7', titre: 'Vérifier cartables, trousses et devoirs pour lundi', heure: '18:00', ferme_pendant: 'ecole' } },
    { id: 'i-cantine', domaine: 'ecole', nom: 'Payer la cantine et la garderie', regle: { declencheur: 'recurrente', jours: '6', toutes_les: 4, titre: 'Payer ou recharger la cantine et la garderie', heure: '' } },
    { id: 'i-factures', domaine: 'admin', nom: 'Papiers et factures', regle: { declencheur: 'recurrente', jours: '6', toutes_les: 2, titre: 'Trier le courrier, signer les papiers, payer les factures', heure: '10:00' } },
    { id: 'i-pharmacie', domaine: 'sante', nom: 'Trousse à pharmacie', regle: { declencheur: 'recurrente', jours: '6', toutes_les: 8, titre: 'Vérifier la trousse à pharmacie (doliprane, sérum, pansements)', heure: '' } },
    { id: 'i-ordonnances', domaine: 'sante', nom: 'Ordonnances', regle: { declencheur: 'recurrente', jours: '1', toutes_les: 4, titre: 'Vérifier les ordonnances à renouveler', heure: '' } },
    { id: 'i-draps', domaine: 'maison', nom: 'Changer les draps', regle: { declencheur: 'recurrente', jours: '6', toutes_les: 2, titre: 'Changer les draps', heure: '' } },
    { id: 'i-plantes', domaine: 'maison', nom: 'Arroser les plantes', regle: { declencheur: 'recurrente', jours: '3,6', titre: 'Arroser les plantes', heure: '' } },
    { id: 'i-decongeler', domaine: 'repas', nom: 'Décongeler pour demain', regle: { declencheur: 'recurrente', jours: '1,2,3,4,7', titre: 'Sortir du congélateur pour le repas de demain', heure: '20:00' } },
    { id: 'i-gouters', domaine: 'repas', nom: 'Goûters du lendemain', regle: { declencheur: 'recurrente', jours: '1,2,4,7', titre: 'Préparer les goûters de demain', heure: '20:30', ferme_pendant: 'ecole' } },
    { id: 'i-vetements', domaine: 'linge', nom: 'Vêtements trop petits', regle: { declencheur: 'recurrente', jours: '6', toutes_les: 12, titre: 'Trier les vêtements et chaussures trop petits, noter les tailles', heure: '' } },
    { id: 'i-invitation', domaine: 'fetes', nom: 'Répondre aux invitations', regle: { declencheur: 'evenement', types: 'anniversaire', titre: 'Répondre à l\'invitation ({titre})', decalage: -10, limite: 'oui' } },
    { id: 'i-payer-babysitter', domaine: 'babysitting', nom: 'Payer la baby-sitter', regle: { declencheur: 'evenement', types: 'soiree', qui: 'parents', titre: 'Payer la baby-sitter ({titre})', decalage: 1, heure: '' } },
    { id: 'i-tenues', domaine: 'linge', nom: 'Tenues du lendemain', regle: { declencheur: 'recurrente', jours: '1,2,3,4,7', titre: 'Préparer les tenues des enfants pour demain', heure: '20:00' } },
    { id: 'i-reunion', domaine: 'ecole', nom: 'Réunions d\'école', regle: { declencheur: 'evenement', mots: 'réunion, conseil d\'école', titre: 'Préparer les questions pour : {titre}', decalage: -1, heure: '20:30' } },
    { id: 'i-photos', domaine: 'ecole', nom: 'Sorties : autorisation signée', regle: { declencheur: 'evenement', types: 'sortie', titre: 'Signer l\'autorisation de sortie de {personne}', decalage: -7, limite: 'oui' } },
    { id: 'i-recharge-poussette', domaine: 'maison', nom: 'Voiture : sièges et plein', regle: { declencheur: 'evenement', types: 'voyage,longtrajet', titre: 'Faire le plein et vérifier les sièges auto ({titre})', decalage: -1, heure: '' } }
  ];

  function nouvelleRegle(base) {
    return Object.assign({ id: u.uid('r-'), nom: '', actif: 'oui', declencheur: 'evenement', types: '', sauf_types: '', mots: '', qui: '', pendant: '', titre: '',
      decalage: -1, heure: '', limite: '', frequence: 'semaine', jours: '', toutes_les: 1, jour_mois: '', rang: '', depuis: '', du: '', au: '', sauf: '', ferme_pendant: '',
      domaine: '', responsable: '', alternance: '', rappel_tac: '', aide: '' }, base || {});
  }

  function ajouterIdee(i) {
    var r = nouvelleRegle(Object.assign({ id: i.id, nom: i.nom, domaine: i.domaine, depuis: D.aujourdhui() }, i.regle));
    S.enregistrer('REGLES', r, { message: 'Règle « ' + i.nom + ' » ajoutée' });
  }

  function idees() {
    var existantes = S.table('REGLES').map(function (r) { return r.id; });
    return IDEES.filter(function (i) { return existantes.indexOf(i.id) < 0; });
  }

  var LISIBLE = { personne: 'prénom', titre: 'événement', jour: 'jour', jours: 'jours', heure: 'heure', lieu: 'lieu' };
  function lisible(t) { return String(t || '').replace(/\{(\w+)\}/g, function (m, k) { return '[' + (LISIBLE[k] || k) + ']'; }); }

  function carte(r) {
    var desc = Moteur.decrire(r, S.donnees());
    var dom = S.domaine(r.domaine);
    var resp = T.liste(r.alternance).length > 1 ? 'chacun son tour (' + T.liste(r.alternance).map(S.nom).join(', ') + ')' : r.responsable === 'conducteur' ? 'le conducteur' : r.responsable ? S.nom(r.responsable) : dom && dom.responsable ? S.nom(dom.responsable) + ' (domaine)' : 'à attribuer';
    var actif = T.oui(r.actif);
    return h('div.regle' + (actif ? '' : '.inactive'),
      h('div.texte-regle', { onclick: function () { editer(r); } },
        h('div.nom-regle', dom ? dom.icone + ' ' : '', r.nom || r.titre),
        h('div.phrase', desc.quand + ' → ', h('b', '« ' + lisible(r.titre) + ' »'), desc.moment ? ', ' + desc.moment : '', '.'),
        h('div.meta', 'Responsable : ' + resp + (T.oui(r.rappel_tac) ? ' · rappel dans TAC' : ''))),
      h('label.interrupteur', { title: actif ? 'Désactiver' : 'Activer' }, h('input', { type: 'checkbox', checked: actif, onchange: function (e) {
        S.enregistrer('REGLES', { id: r.id, actif: e.target.checked ? 'oui' : '' }, { message: e.target.checked ? 'Règle activée' : 'Règle désactivée' });
      } }), h('span')));
  }

  function afficher(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Règles'), h('p.sous-titre', 'Ce qui crée les tâches toutes seules, pour ne plus avoir à y penser.')),
      h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editer(nouvelleRegle()); } }, '+ Nouvelle règle'))));
    var regles = S.table('REGLES');
    var ev = regles.filter(function (r) { return r.declencheur !== 'recurrente'; });
    var rec = regles.filter(function (r) { return r.declencheur === 'recurrente'; });
    // Rangées par domaine : on ouvre celui qui nous intéresse
    S.table('DOMAINES').concat([{ id: '', nom: 'Sans domaine', icone: '📁' }]).forEach(function (d) {
      var l = ev.concat(rec).filter(function (r) { return d.id ? r.domaine === d.id : !S.domaine(r.domaine); });
      if (l.length) zone.appendChild(h('section.bloc', h('h2', (d.icone || '•') + ' ' + d.nom, h('span.compte', l.length)), h('div.regles', l.map(carte))));
    });
    var id = idees();
    if (id.length) zone.appendChild(h('section.bloc', h('h2', '💡 Idées de tâches souvent oubliées'), blocIdees(id)));
    ui.plierBlocs(zone, 'regles');
  }

  function blocIdees(liste) {
    return h('div.idees', liste.map(function (i) {
      var dom = S.domaine(i.domaine);
      return h('div.idee', h('div', h('b', (dom ? dom.icone + ' ' : '') + i.nom), h('div.meta', i.regle.titre.replace(/\{personne\}/g, 'l\'enfant').replace(/\s?\(\{titre\}\)/g, '').replace(/\{titre\}/g, 'l\'événement'))),
        h('button.bouton', { onclick: function () { ajouterIdee(i); } }, '+ Ajouter'));
    }));
  }

  function editer(regle) {
    var r = nouvelleRegle(JSON.parse(JSON.stringify(regle)));
    var existe = S.table('REGLES').some(function (x) { return x.id === r.id; });
    ui.fiche(existe ? 'Modifier la règle' : 'Nouvelle règle', function (f) {
      var c = h('form.pile', { onsubmit: function (e) { e.preventDefault(); valider(); } });
      var nom = ui.entree({ value: r.nom, placeholder: 'Ex. : Sac de piscine' });
      c.appendChild(ui.champ('Nom de la règle', nom));
      var decl = h('div.segments');
      var zoneEv = h('div.pile'), zoneRec = h('div.pile');
      [['evenement', '📅 Quand un événement arrive'], ['recurrente', '🔁 À jours fixes']].forEach(function (x) {
        decl.appendChild(h('button' + (r.declencheur === x[0] ? '.actif' : ''), { type: 'button', onclick: function () { r.declencheur = x[0]; majDecl(); } }, x[1]));
      });
      c.appendChild(decl);
      var types = S.table('TYPES');
      var choixType = choixMultiple(types.map(function (t) { return [t.id, t.icone + ' ' + t.nom]; }), r.types);
      zoneEv.appendChild(ui.champ('Pour quels événements', choixType, 'Aucun choisi : tous les événements.'));
      var qui = ui.liste([['', 'Tout le monde'], ['enfants', 'Un enfant'], ['parents', 'Les parents']].concat(S.personnes(function (p) { return p.role !== 'groupe'; }).map(function (p) { return [p.id, p.nom]; })), r.qui);
      var pendant = ui.liste([['', 'Peu importe']].concat(types.map(function (t) { return [t.id, 'Pendant un créneau « ' + t.nom + ' »']; })), r.pendant);
      zoneEv.appendChild(h('div.ligne-champs', ui.champ('Qui est concerné', qui), ui.champ('Seulement si', pendant)));
      var mots = ui.entree({ value: r.mots, placeholder: 'Ex. : piscine, natation' });
      var sauf = choixMultiple(types.map(function (t) { return [t.id, t.icone + ' ' + t.nom]; }), r.sauf_types);
      zoneEv.appendChild(h('details', h('summary', 'Plus de critères'), h('div.pile', ui.champ('Le titre contient l\'un de ces mots', mots), ui.champ('Sauf les événements', sauf))));
      var decalages = [[0, 'Le jour même'], [-1, 'La veille'], [-2, '2 jours avant'], [-3, '3 jours avant'], [-4, '4 jours avant'], [-7, '1 semaine avant'], [-8, '8 jours avant'], [-10, '10 jours avant'], [-14, '2 semaines avant'], [1, 'Le lendemain']];
      if (!decalages.some(function (x) { return x[0] === +r.decalage; })) decalages.push([+r.decalage, Math.abs(r.decalage) + ' jours ' + (r.decalage < 0 ? 'avant' : 'après')]);
      var decal = ui.liste(decalages, +r.decalage || 0);
      var limite = h('input', { type: 'checkbox', checked: T.oui(r.limite) });
      zoneEv.appendChild(h('div.ligne-champs', ui.champ('Quand faire la tâche', decal), h('label.case.bas', limite, ' C\'est une date limite')));

      // Fréquence fine : semaines, jours, mois (le 5, le 1er lundi, le dernier vendredi), année
      var frequence = ui.liste([['semaine', 'Certains jours de la semaine'], ['jours', 'Tous les N jours'], ['mois', 'Chaque mois'], ['annee', 'Chaque année']], r.frequence || 'semaine');
      var toutes = ui.entree({ type: 'number', min: 1, max: 52, value: +r.toutes_les || 1, 'aria-label': 'Intervalle' });
      var uniteToutes = h('span.unite');
      var jours = ui.choixJours(r.jours);
      var zoneJours = h('div', ui.champ('Quels jours', jours));
      var modeMois = ui.liste([['date', 'Le même jour du mois'], ['rang', 'Un jour de la semaine précis']], r.rang ? 'rang' : 'date');
      var jourMois = ui.entree({ type: 'number', min: 1, max: 31, value: /^\d+$/.test(r.jour_mois) ? r.jour_mois : '', placeholder: 'Ex. : 5' });
      var rang = ui.liste([[1, 'Le 1er'], [2, 'Le 2e'], [3, 'Le 3e'], [4, 'Le 4e'], [-1, 'Le dernier']], r.rang || 1);
      var jourRang = ui.liste(D.JOURS.slice(1).map(function (j, i) { return [i + 1, j]; }), T.liste(r.jours)[0] || 1);
      var zoneMois = h('div.pile', ui.champ('Quel jour', modeMois), h('div.ligne-champs.mois-date', ui.champ('Le … du mois', jourMois)),
        h('div.ligne-champs.mois-rang', ui.champ('Lequel', rang), ui.champ('Jour', jourRang)));
      var dateAn = ui.entree({ type: 'text', value: /^\d{2}-\d{2}$/.test(r.jour_mois) ? r.jour_mois.split('-').reverse().join('/') : '', placeholder: 'jj/mm, ex. 15/09' });
      var zoneAn = h('div', ui.champ('Quelle date', dateAn));
      var depuis = ui.entree({ type: 'date', value: r.depuis || D.aujourdhui() });
      zoneRec.appendChild(ui.champ('Fréquence', frequence));
      zoneRec.appendChild(zoneJours); zoneRec.appendChild(zoneMois); zoneRec.appendChild(zoneAn);
      zoneRec.appendChild(h('div.ligne-champs', ui.champ('Tous les', h('div.ligne-unite', toutes, uniteToutes)), ui.champ('En partant du', depuis, 'Sert de repère pour « une semaine sur deux »…')));
      var ferme = ui.liste([['', 'Toute l\'année'], ['ecole', 'Sauf vacances scolaires'], ['creche', 'Sauf fermetures de la crèche']], r.ferme_pendant);
      zoneRec.appendChild(ui.champ('Pendant les vacances', ferme));
      function majFrequence() {
        var fq = frequence.value;
        zoneJours.hidden = fq !== 'semaine';
        zoneMois.hidden = fq !== 'mois';
        zoneAn.hidden = fq !== 'annee';
        zoneMois.querySelector('.mois-date').hidden = modeMois.value !== 'date';
        zoneMois.querySelector('.mois-rang').hidden = modeMois.value !== 'rang';
        uniteToutes.textContent = { semaine: 'semaine(s)', jours: 'jour(s)', mois: 'mois', annee: 'an(s)' }[fq];
      }
      frequence.addEventListener('change', majFrequence); modeMois.addEventListener('change', majFrequence);
      majFrequence();
      c.appendChild(zoneEv); c.appendChild(zoneRec);
      var du = ui.entree({ type: 'date', value: r.du }), au = ui.entree({ type: 'date', value: r.au });
      var saufDates = ui.entree({ value: T.liste(r.sauf).map(function (d) { return d.split('-').reverse().join('/'); }).join(', '), placeholder: 'Ex. : 25/12/2026, 01/01/2027' });
      c.appendChild(h('details' , { open: !!(r.du || r.au || r.sauf) }, h('summary', 'Période et exceptions'), h('div.pile',
        h('div.ligne-champs', ui.champ('Seulement à partir du', du), ui.champ('Jusqu\'au', au)),
        ui.champ('Sauf ces dates', saufDates, 'Séparées par des virgules.'))));

      var titre = ui.entree({ value: r.titre, required: true, placeholder: 'Ex. : Préparer le sac de piscine de {personne}' });
      c.appendChild(ui.champ('La tâche à créer', titre, 'Mots remplacés automatiquement : {personne}, {titre} (de l\'événement), {jour}, {jours}, {heure}.'));
      var heure = ui.entree({ type: 'time', value: r.heure });
      var doms = S.table('DOMAINES');
      var dom = ui.liste([['', 'Aucun']].concat(doms.map(function (d) { return [d.id, d.icone + ' ' + d.nom]; })), r.domaine);
      c.appendChild(h('div.ligne-champs', ui.champ('À quelle heure', heure), ui.champ('Domaine', dom)));
      var resp = ui.liste([['', 'Le responsable du domaine'], ['conducteur', 'Celui qui fait le trajet'], ['alternance', 'Chacun son tour (une semaine chacun)']]
        .concat(S.parents().map(function (p) { return [p.id, p.nom]; })).concat([['parents', 'Les deux']]), T.liste(r.alternance).length > 1 ? 'alternance' : r.responsable);
      var rappel = h('input', { type: 'checkbox', checked: T.oui(r.rappel_tac) });
      c.appendChild(h('div.ligne-champs', ui.champ('Qui s\'en occupe', resp), S.etat.tacConfigure ? h('label.case.bas', rappel, ' Rappel dans TAC') : null));
      var apercu = h('div.apercu');
      c.appendChild(apercu);
      var actions = h('div.actions');
      if (existe) actions.appendChild(h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('REGLES', r.id, { message: 'Règle supprimée' }); f.fermer(); } }, 'Supprimer'));
      actions.appendChild(h('button.bouton.principal', { type: 'submit' }, 'Enregistrer'));
      c.appendChild(actions);

      function lire() {
        return Object.assign({}, r, {
          nom: nom.value.trim() || titre.value.trim(), types: choixType.valeur(), sauf_types: sauf.valeur(), qui: qui.value, pendant: pendant.value, mots: mots.value,
          decalage: r.declencheur === 'recurrente' ? 0 : +decal.value, limite: limite.checked ? 'oui' : '',
          frequence: frequence.value, toutes_les: Math.max(1, +toutes.value || 1), depuis: depuis.value, ferme_pendant: ferme.value,
          jours: frequence.value === 'mois' && modeMois.value === 'rang' ? String(jourRang.value) : jours.valeur(),
          rang: frequence.value === 'mois' && modeMois.value === 'rang' ? +rang.value : '',
          jour_mois: frequence.value === 'mois' && modeMois.value === 'date' ? jourMois.value : frequence.value === 'annee' ? dateAnnee(dateAn.value) : '',
          du: du.value, au: au.value, sauf: lireDates(saufDates.value),
          titre: titre.value.trim(), heure: heure.value, domaine: dom.value,
          responsable: resp.value === 'alternance' ? '' : resp.value, alternance: resp.value === 'alternance' ? S.parents().map(function (p) { return p.id; }).join(',') : '',
          rappel_tac: rappel.checked ? 'oui' : ''
        });
      }
      function majDecl() {
        Array.prototype.forEach.call(decl.children, function (b, i) { b.classList.toggle('actif', ['evenement', 'recurrente'][i] === r.declencheur); });
        zoneEv.hidden = r.declencheur === 'recurrente';
        zoneRec.hidden = r.declencheur !== 'recurrente';
        majApercu();
      }
      var majApercu = u.debounce(function () {
        var x = lire();
        u.vider(apercu);
        if (!x.titre) return;
        var d = S.donnees();
        d.REGLES = d.REGLES.filter(function (y) { return y.id !== x.id; }).concat([Object.assign({}, x, { actif: 'oui' })]);
        var auj = D.aujourdhui();
        var res = Moteur.calculer(d, auj, D.ajouterJours(auj, 27)).taches.filter(function (t) { return t.regle === x.id; });
        apercu.appendChild(h('div.titre-apercu', '✨ Dans les 4 prochaines semaines : ' + (res.length ? res.length + ' tâche' + (res.length > 1 ? 's' : '') : 'aucune tâche')));
        res.slice(0, 5).forEach(function (t) { apercu.appendChild(h('div.ligne-apercu', h('span', t.titre), h('span.meta', D.jourCourt(t.date)))); });
      }, 300);
      c.addEventListener('input', majApercu);
      c.addEventListener('change', majApercu);
      c.addEventListener('click', function (e) { if (e.target.classList.contains('puce')) majApercu(); });
      function valider() {
        var x = lire();
        if (!x.titre) return;
        if (x.declencheur === 'recurrente' && x.frequence === 'semaine' && !x.jours) { u.toast('Choisissez au moins un jour', { erreur: true }); return; }
        if (x.declencheur === 'recurrente' && x.frequence === 'annee' && !x.jour_mois) { u.toast('Indiquez la date (jj/mm)', { erreur: true }); return; }
        S.enregistrer('REGLES', x, { message: existe ? 'Règle modifiée' : 'Règle créée' });
        f.fermer();
      }
      majDecl();
      return c;
    }, { large: true });
  }

  function dateAnnee(v) { var m = String(v).match(/(\d{1,2})\s*\/\s*(\d{1,2})/); return m ? ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : ''; }
  function lireDates(v) {
    return String(v || '').split(/[,;]/).map(function (x) {
      var m = x.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
      return m ? (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2) : '';
    }).filter(D.estDate).join(',');
  }

  function choixMultiple(options, valeur) {
    var v = T.liste(valeur), z = h('div.choix');
    options.forEach(function (o) {
      var b = h('button.puce' + (v.indexOf(o[0]) >= 0 ? '.active' : ''), { type: 'button', onclick: function () { b.classList.toggle('active'); } }, o[1]);
      b.dataset.v = o[0];
      z.appendChild(b);
    });
    z.valeur = function () { return Array.prototype.map.call(z.querySelectorAll('.active'), function (b) { return b.dataset.v; }).join(','); };
    return z;
  }

  App.pages.regles = { titre: 'Règles', afficher: afficher, editer: editer, idees: idees, blocIdees: blocIdees, IDEES: IDEES };
})(window.App);
