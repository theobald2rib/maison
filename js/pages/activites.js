/* Activités régulières : crèche, école, sport, femme de ménage… (même si elles ne sont pas dans TAC). */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  function resume(a) {
    var j = T.liste(a.jours).map(function (x) { return D.JOURS[+x]; });
    var p = [];
    p.push(j.length ? T.enumerer(j) : 'aucun jour');
    if (a.debut) p.push(D.heureLisible(a.debut) + (a.fin ? ' à ' + D.heureLisible(a.fin) : ''));
    if ((+a.toutes_les || 1) > 1) p.push('une semaine sur ' + a.toutes_les);
    if (a.ferme_pendant) p.push(a.ferme_pendant === 'ecole' ? 'hors vacances scolaires' : 'hors fermetures de la crèche');
    if (a.conducteur || a.conducteur_retour) p.push('🚗 ' + (a.conducteur ? S.nom(a.conducteur) : '?') + (a.depart ? ' (départ ' + D.heureLisible(a.depart) + ')' : '') +
      ((a.conducteur_retour || a.conducteur) !== a.conducteur ? ', retour ' + (a.conducteur_retour ? S.nom(a.conducteur_retour) : '?') : ''));
    return p.join(' · ');
  }

  function afficher(zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Activités régulières'), h('p.sous-titre', 'Ce qui revient chaque semaine. Inutile de le mettre dans TAC : l\'outil le connaît.')),
      h('div.actions-entete', h('button.bouton.principal', { onclick: function () { editer(null); } }, '+ Nouvelle activité'))));
    var acts = S.table('ACTIVITES');
    var groupes = S.personnes(function (p) { return p.role !== 'groupe'; }).map(function (p) { return { id: p.id, nom: p.nom, liste: [] }; });
    var commun = { id: '', nom: 'Toute la maison', liste: [] };
    acts.forEach(function (a) {
      var pers = Moteur.individus(a.personnes, S.donnees());
      if (!pers.length) { commun.liste.push(a); return; }
      groupes.forEach(function (g) { if (pers.indexOf(g.id) >= 0) g.liste.push(a); });
    });
    groupes.concat([commun]).filter(function (g) { return g.liste.length; }).forEach(function (g) {
      zone.appendChild(h('section.bloc', h('h2', g.id ? ui.pastille(g.id) : null, ' ', g.nom), g.liste.map(function (a) {
        var t = S.type(a.type);
        return h('div.activite' + (T.oui(a.actif) || a.actif === '' ? '' : '.inactive'), { onclick: function () { editer(a); } },
          h('span.ic', t ? t.icone : '•'),
          h('div', h('div.titre-ev', a.titre, T.oui(a.dans_tac) ? h('span.badge', 'dans TAC') : null), h('div.meta', resume(a)),
            a.notes ? h('div.meta', a.notes) : null));
      })));
    });
    if (!acts.length) zone.appendChild(h('p.calme', 'Aucune activité pour l\'instant.'));
  }

  function editer(act) {
    var a = Object.assign({ id: '', titre: '', type: 'autre', personnes: '', jours: '', debut: '', fin: '', toutes_les: 1, depuis: '', du: '', au: '', ferme_pendant: '', lieu: '', depart: '', conducteur: '', retour: '', conducteur_retour: '', dans_tac: '', notes: '', actif: 'oui' }, act || {});
    ui.fiche(a.id ? a.titre : 'Nouvelle activité', function (f) {
      var c = h('form.pile', { onsubmit: function (e) { e.preventDefault(); valider(); } });
      var titre = ui.entree({ value: a.titre, required: true, placeholder: 'Ex. : Piscine, Crèche, Catéchisme', autofocus: !a.id });
      var types = S.table('TYPES');
      var type = ui.liste(types.map(function (t) { return [t.id, t.icone + ' ' + t.nom]; }), a.type);
      titre.addEventListener('input', u.debounce(function () { if (!a.id) type.value = Moteur.detecterType(titre.value, S.donnees()); }, 250));
      c.appendChild(h('div.ligne-champs', ui.champ('Activité', titre), ui.champ('Type', type)));
      var pers = ui.choixPersonnes({ multiple: true, valeur: a.personnes });
      c.appendChild(ui.champ('Pour qui', pers));
      var jours = ui.choixJours(a.jours);
      c.appendChild(ui.champ('Quels jours', jours));
      var debut = ui.entree({ type: 'time', value: a.debut }), fin = ui.entree({ type: 'time', value: a.fin });
      var toutes = ui.liste([[1, 'Chaque semaine'], [2, 'Une semaine sur 2']], +a.toutes_les || 1);
      c.appendChild(h('div.ligne-champs', ui.champ('Début', debut), ui.champ('Fin', fin), ui.champ('Fréquence', toutes)));
      var ferme = ui.liste([['', 'Toute l\'année'], ['ecole', 'Sauf vacances scolaires'], ['creche', 'Sauf fermetures de la crèche']], a.ferme_pendant);
      c.appendChild(ui.champ('Pendant les vacances', ferme, 'Les dates de vacances se saisissent dans Plus › Personnes et réglages.'));
      var depart = ui.entree({ type: 'time', value: a.depart }), retour = ui.entree({ type: 'time', value: a.retour });
      var cond = ui.choixPersonnes({ valeur: a.conducteur, roles: ['parent', 'aide', 'proche'], avecAutre: true, avecVide: true, libelleVide: 'Personne / variable' });
      var condRetour = ui.choixPersonnes({ valeur: a.conducteur_retour || a.conducteur, roles: ['parent', 'aide', 'proche'], avecAutre: true, avecVide: true, libelleVide: 'Personne / variable' });
      c.appendChild(h('section.trajets-form', h('h3', '🚗 Trajets habituels'),
        h('div.ligne-champs', ui.champ('Départ de la maison', depart, 'Vide : l\'heure de début.'), ui.champ('Qui emmène', cond)),
        h('div.ligne-champs', ui.champ('Heure pour récupérer', retour, 'Vide : l\'heure de fin.'), ui.champ('Qui récupère', condRetour)),
        h('p.aide', 'Modifiable pour une semaine donnée depuis l\'événement dans Semaine. L\'outil signale un conducteur attendu à deux endroits.')));
      var lieu = ui.entree({ value: a.lieu }), notes = h('textarea', { rows: 2 }, a.notes);
      var du = ui.entree({ type: 'date', value: a.du }), au = ui.entree({ type: 'date', value: a.au });
      var dansTac = h('input', { type: 'checkbox', checked: T.oui(a.dans_tac) });
      var actif = h('input', { type: 'checkbox', checked: T.oui(a.actif) || a.actif === '' });
      c.appendChild(h('details', h('summary', 'Lieu, notes, dates de début et de fin'), h('div.pile',
        ui.champ('Lieu', lieu), ui.champ('Notes', notes), h('div.ligne-champs', ui.champ('À partir du', du), ui.champ('Jusqu\'au', au)),
        h('label.case', dansTac, ' Elle est déjà dans TAC (ne pas l\'afficher deux fois)'),
        h('label.case', actif, ' Activité en cours'))));
      var actions = h('div.actions');
      if (a.id) actions.appendChild(h('button.bouton.danger', { type: 'button', onclick: function () { S.supprimer('ACTIVITES', a.id, { message: 'Activité supprimée' }); f.fermer(); } }, 'Supprimer'));
      actions.appendChild(h('button.bouton.principal', { type: 'submit' }, 'Enregistrer'));
      c.appendChild(actions);
      function valider() {
        if (!titre.value.trim()) return;
        if (!jours.valeur()) { u.toast('Choisissez au moins un jour', { erreur: true }); return; }
        S.enregistrer('ACTIVITES', { id: a.id || u.uid('a-'), titre: titre.value.trim(), type: type.value, personnes: pers.valeur(), jours: jours.valeur(),
          debut: debut.value, fin: fin.value, toutes_les: +toutes.value, depuis: a.depuis || D.lundi(D.aujourdhui()), du: du.value, au: au.value,
          ferme_pendant: ferme.value, lieu: lieu.value, depart: depart.value, conducteur: cond.valeur(), retour: retour.value, conducteur_retour: condRetour.valeur(), dans_tac: dansTac.checked ? 'oui' : '', notes: notes.value,
          actif: actif.checked ? 'oui' : 'non' }, { message: a.id ? 'Activité modifiée' : 'Activité ajoutée' });
        f.fermer();
      }
      return c;
    }, { large: true });
  }

  App.pages.activites = { titre: 'Activités régulières', afficher: afficher, editer: editer };
})(window.App);
