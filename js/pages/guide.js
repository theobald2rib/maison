/* Mise en route : les étapes pour installer l'outil à deux, cochées automatiquement quand c'est possible. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  function compte() { var moi = S.moi(); return S.table('UTILISATEURS').find(function (x) { return x.personne === moi; }) || null; }
  function lireTableau() { var c = compte(); try { return c && c.tableau ? JSON.parse(c.tableau) : {}; } catch (e) { return {}; } }
  function cochees() { return lireTableau().guide || {}; }
  function cocher(id, v) {
    var c = compte();
    if (!c) return;
    var t = lireTableau(); t.guide = t.guide || {}; t.guide[id] = v;
    S.enregistrer('UTILISATEURS', { email: c.email, tableau: JSON.stringify(t) }, { message: false });
  }

  function etapes() {
    var manuel = cochees(), auj = D.aujourdhui();
    var pers = S.personnes(function (p) { return p.role !== 'groupe'; });
    return [
      { id: 'personnes', titre: 'Les prénoms et les couleurs de TAC',
        ok: !pers.some(function (p) { return /^Enfant \d$/.test(p.nom); }) && (!S.etat.tacConfigure || S.personnes().some(function (p) { return p.couleur_tac; })),
        texte: 'Remplacez « Enfant 1… » par les prénoms (dans l\'ordre), puis associez chaque couleur de TAC à une personne ou à un groupe (les enfants, les parents, toute la famille). C\'est ce qui permet à l\'outil de savoir qui est concerné.',
        actions: [['Personnes', '#/reglages'], S.etat.tacConfigure ? ['Associer les couleurs', function () { App.pages.reglages.associerCouleurs(); }] : null] },
      { id: 'activites', titre: 'Les activités régulières', manuel: true, ok: !!manuel.activites,
        texte: 'Crèche, école, sport, aide ménagère : tout ce qui revient chaque semaine, même hors de TAC. Les exemples préremplis (crèche, école) sont à vérifier : enfants, jours, horaires.',
        actions: [['Activités', '#/activites']] },
      { id: 'periodes', titre: 'Les vacances et les fermetures', ok: S.table('PERIODES').some(function (p) { return p.au >= auj; }),
        texte: 'Saisissez les vacances scolaires de l\'année et les fermetures de la crèche : l\'outil ne créera pas de tâches d\'école ou de crèche pendant ces périodes.',
        actions: [['Ajouter une période', function () { App.pages.reglages.editerPeriode(null); }]] },
      { id: 'inventaire', titre: 'L\'inventaire des tâches invisibles', manuel: true, ok: !!manuel.inventaire,
        texte: 'Le cœur de la démarche, à faire à deux (30 minutes, une fois). Passez une semaine type en revue, jour par jour, et listez tout ce à quoi il faut penser, surtout ce qui ne se voit pas : anticiper, prévenir, racheter, se souvenir, vérifier. Chaque élément devient une règle (s\'il revient) ou une tâche. Les idées ci-dessous aident à n\'oublier rien.',
        actions: [['Créer une règle', function () { App.pages.regles.editer({}); }], ['Voir les règles', '#/regles']], idees: true },
      { id: 'domaines', titre: 'Qui pense à quoi', ok: S.table('DOMAINES').every(function (d) { return d.responsable; }),
        texte: 'Répartissez les domaines (crèche, école, santé, repas…). Le responsable d\'un domaine reçoit ses tâches et, surtout, c\'est lui qui y pense : l\'autre n\'a plus à le lui rappeler. Une tâche peut toujours être confiée ponctuellement à l\'autre.',
        actions: [['Responsabilités', '#/responsabilites']] },
      { id: 'contacts', titre: 'Les contacts utiles', ok: S.table('CONTACTS').length >= 3,
        texte: 'Crèche, école, pédiatre, baby-sitters, parents qui partagent les trajets : les numéros sous la main, avec les consignes (délais, horaires).',
        actions: [['Contacts', '#/contacts']] },
      { id: 'compte', titre: 'Le deuxième compte', ok: S.table('UTILISATEURS').length >= 2,
        texte: 'Autorisez l\'adresse Google de votre épouse. Chacun aura son tableau de bord, mais les tâches cochées sont les mêmes pour les deux.',
        actions: [['Comptes', '#/reglages']] },
      { id: 'telephones', titre: 'Sur les deux téléphones', manuel: true, ok: !!manuel.telephones,
        texte: 'Ouvrez le site sur le téléphone puis « Ajouter à l\'écran d\'accueil » (iPhone : bouton Partager ; Android : menu ⋮). Il s\'ouvre alors comme une application, même hors connexion.',
        actions: [] },
      { id: 'rituel', titre: 'Le rituel du dimanche', manuel: true, ok: !!manuel.rituel,
        texte: 'Un rendez-vous de 15 minutes, le dimanche soir. Semaine › « Préparer la semaine » : les personnes de chaque événement, qui fait les trajets, les délais, qui fait quoi, les menus, les courses. Puis imprimer la semaine pour le frigo si vous aimez le papier. La règle « Point du dimanche » vous le rappelle.',
        actions: [['Ouvrir l\'assistant', function () { App.pages.semaine.assistant(D.ajouterJours(D.lundi(D.aujourdhui()), D.jourSemaine(D.aujourdhui()) >= 6 ? 7 : 0)); }]] }
    ];
  }

  function afficher(zone) {
    var liste = etapes();
    var faites = liste.filter(function (e) { return e.ok; }).length;
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Mise en route'), h('p.sous-titre', faites + ' étape' + (faites > 1 ? 's' : '') + ' sur ' + liste.length))));
    zone.appendChild(h('div.progression', h('span', { style: { width: (faites / liste.length * 100) + '%' } })));
    zone.appendChild(h('p.aide', 'Un outil n\'aide que s\'il est tenu à jour. Le principe : saisir une fois (règles, activités, responsables), puis laisser l\'outil penser aux détails chaque semaine.'));
    liste.forEach(function (e, i) {
      var sec = h('section.etape' + (e.ok ? '.ok' : ''),
        h('h3', h('span.num-etape', e.ok ? '✓' : i + 1), e.titre),
        h('p', e.texte),
        h('div.actions', e.actions.filter(Boolean).map(function (a) {
          return typeof a[1] === 'string' ? h('a.bouton', { href: a[1] }, a[0]) : h('button.bouton', { onclick: a[1] }, a[0]);
        }), e.manuel ? h('label.case', h('input', { type: 'checkbox', checked: e.ok, onchange: function (ev) { cocher(e.id, ev.target.checked); } }), ' C\'est fait') : null));
      if (e.idees) {
        var id = App.pages.regles.idees();
        if (id.length) sec.appendChild(h('details', h('summary', '💡 ' + id.length + ' idées de tâches souvent oubliées'), App.pages.regles.blocIdees(id)));
      }
      zone.appendChild(sec);
    });
  }

  /** Accueil à la première ouverture. */
  function bienvenue() {
    if (u.pref('bienvenue_vue')) return;
    u.pref('bienvenue_vue', true);
    ui.fiche('Bienvenue', function (f) {
      return h('div.pile',
        h('p', 'Cet outil réunit l\'agenda TAC, les activités de la semaine et toutes les petites choses à penser. Il crée les tâches tout seul :'),
        h('ul.liste-simple',
          h('li', 'un rendez-vous pendant la crèche → « prévenir la crèche », 8 jours avant ;'),
          h('li', 'du sport demain → « préparer le sac » ce soir ;'),
          h('li', 'un dîner des parents → « réserver la baby-sitter ».')),
        h('p', 'Chacun coche ce qu\'il fait, sur son téléphone : c\'est à jour partout. Le bouton ', h('b', '+'), ' ajoute un événement, une tâche ou une course en une ligne.'),
        h('div.actions', h('button.bouton', { onclick: function () { f.fermer(); } }, 'Plus tard'),
          h('a.bouton.principal', { href: '#/guide', onclick: function () { f.fermer(); } }, 'Commencer la mise en route')));
    });
  }

  App.pages.guide = { titre: 'Mise en route', afficher: afficher, parent: 'plus', bienvenue: bienvenue };
})(window.App);
