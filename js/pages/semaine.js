/* Semaine : événements et tâches jour par jour, filtres par personne, assistant de préparation du dimanche. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  var filtre = u.pref('filtre_semaine') || '';
  var vue = u.pref('vue_semaine') || 'jours';

  function lundiAffiche(params) {
    if (params.d && D.estDate(params.d)) return D.lundi(params.d);
    var auj = D.aujourdhui();
    return D.lundi(auj);
  }

  function filtrer(r) {
    if (!filtre) return r;
    return {
      occurrences: r.occurrences.filter(function (o) { return o.personnes.indexOf(filtre) >= 0 || o.conducteur === filtre; }),
      taches: r.taches.filter(function (t) { return t.responsable === filtre || (t.personnes || []).indexOf(filtre) >= 0 || (filtre && t.responsable === 'parents' && S.personne(filtre) && S.personne(filtre).role === 'parent'); }),
      alertes: r.alertes, aujourdhui: r.aujourdhui
    };
  }

  function afficher(zone, params) {
    var lun = lundiAffiche(params), dim = D.ajouterJours(lun, 6), auj = D.aujourdhui();
    if (params.preparer) { var lp = lun; setTimeout(function () { history.replaceState(null, '', '#/semaine?d=' + lp); assistant(lp); }, 50); }
    S.assurerTac(lun, dim);
    var r = filtrer(S.calcul(lun, dim));
    var d1 = D.s2d(lun), d2 = D.s2d(dim);
    var libelle = 'Du ' + d1.getDate() + (d1.getMonth() !== d2.getMonth() ? ' ' + D.MOIS[d1.getMonth()] : '') + ' au ' + d2.getDate() + ' ' + D.MOIS[d2.getMonth()];
    var estCourante = lun === D.lundi(auj), estProchaine = lun === D.ajouterJours(D.lundi(auj), 7);

    zone.appendChild(h('div.entete-page',
      h('div.nav-semaine',
        h('a.bouton.icone', { href: '#/semaine?d=' + D.ajouterJours(lun, -7), 'aria-label': 'Semaine précédente' }, '‹'),
        h('div', h('h1', estCourante ? 'Cette semaine' : estProchaine ? 'Semaine prochaine' : 'Semaine'), h('p.sous-titre', libelle)),
        h('a.bouton.icone', { href: '#/semaine?d=' + D.ajouterJours(lun, 7), 'aria-label': 'Semaine suivante' }, '›')),
      h('div.actions-entete.compact',
        h('button.bouton.principal', { onclick: function () { assistant(lun); } }, '✨ Préparer'),
        !estCourante ? h('a.bouton.discret', { href: '#/semaine' }, 'Aujourd\'hui') : null,
        h('button.bouton.discret.icone-texte', { 'aria-label': 'Autres actions', onclick: function () { autresActions(lun, dim, auj); } }, '⋯'))));

    // Une seule rangée : la vue (jour, responsable, trajets) et le filtre par personne en pastilles
    var rangee = h('div.rangee-vues');
    [['jours', 'Jours'], ['personnes', 'Qui'], ['trajets', '🚗']].forEach(function (v) {
      rangee.appendChild(h('button.segment' + (vue === v[0] ? '.actif' : ''), { title: v[0] === 'trajets' ? 'Trajets' : v[0] === 'personnes' ? 'Par responsable' : 'Par jour',
        onclick: function () { vue = v[0]; u.pref('vue_semaine', vue); App.app.redessiner(); } }, v[1]));
    });
    if (vue === 'jours') {
      rangee.appendChild(h('span.sep'));
      S.personnes(function (p) { return p.role === 'parent'; }).forEach(function (p) {
        rangee.appendChild(h('button.filtre-perso' + (filtre === p.id ? '.actif' : ''), { style: { '--c': p.couleur }, title: filtre === p.id ? 'Voir tout le monde' : 'Seulement ' + p.nom,
          onclick: function () { filtre = filtre === p.id ? '' : p.id; u.pref('filtre_semaine', filtre); App.app.redessiner(); } }, (p.initiales || p.nom.charAt(0)).toUpperCase()));
      });
    }
    zone.appendChild(rangee);

    // Les retards ne concernent que la semaine en cours : en regardant une autre semaine, rien n'est « en retard »
    if (lun <= auj && auj <= dim) {
      var enRetard = r.taches.filter(function (t) { return t.date && t.date < lun && !t.fait; });
      var bloc = ui.blocRetards(enRetard);
      if (bloc) zone.appendChild(bloc);
    }
    var lunAuj = D.lundi(auj);
    var brouillons = r.taches.filter(function (t) { return !t.date && t.semaine && !t.fait && (t.semaine === lun || (lun === lunAuj && t.semaine < lun)); });
    var sansDate = r.taches.filter(function (t) { return !t.date && !t.semaine; });
    if (vue !== 'trajets') zone.appendChild(blocAPlacer(brouillons, lun, auj));
    var attente = App.pages.paspresse.liste().filter(function (t) { return !t.date; }).length;
    if (vue !== 'trajets' && attente && lun >= lunAuj) zone.appendChild(h('a.lien-placer', { href: '#/paspresse' }, '🗂 Piocher dans « Pas pressé » (' + attente + ')'));

    if (vue === 'trajets') { zone.appendChild(grilleTrajets(S.calcul(lun, dim), lun)); return; }
    if (vue === 'personnes') zone.appendChild(parResponsable(r, lun, dim, sansDate));
    else zone.appendChild(parJour(r, lun, auj, sansDate));
  }

  function autresActions(lun, dim, auj) {
    ui.fiche('Semaine', function (f) {
      function choix(ic, t, fn) { return h('button.choix-grand', { onclick: function () { f.fermer(); fn(); } }, h('span.ic', ic), h('span', h('b', t))); }
      return h('div.liste-choix',
        choix('⚡', 'Un imprévu', function () { ui.imprevu({ date: lun <= auj && auj <= dim ? auj : lun }); }),
        choix('📝', 'Noter des tâches à placer', function () { noterBrouillons(lun); }),
        S.etat.tacConfigure ? choix('↻', 'Relire l\'agenda TAC', function () { S.rafraichirTac(); }) : null,
        choix('🖨', 'Imprimer la semaine', function () { App.pages.impression.semaine(lun); }));
    });
  }

  /** Les tâches pensées pour la semaine, pas encore placées sur un jour : un jour d'un geste. */
  function blocAPlacer(brouillons, lun, auj) {
    // Rien à placer : un simple lien, pour ne pas encombrer
    if (!brouillons.length) return h('button.lien-placer', { type: 'button', title: 'Noter ce que vous voulez faire cette semaine, sans choisir le jour', onclick: function () { noterBrouillons(lun); } }, '📝 Noter des tâches à placer dans la semaine');
    var b = h('section.bloc.a-placer', h('h2', '📝 À placer cette semaine (' + brouillons.length + ')'));
    brouillons.forEach(function (t) {
      var jours = h('div.jours-placer');
      for (var i = 0; i < 7; i++) (function (d) {
        if (d < auj || (t.periode === 'weekend' && D.jourSemaine(d) < 6)) return;
        jours.appendChild(h('button.jour-placer', { type: 'button', title: D.jourLong(d), onclick: function () {
          S.enregistrer('TACHES', { id: t.id, date: d, semaine: '', periode: '' }, { message: t.titre + ' : ' + D.jourCourt(d) });
        } }, D.JOURS[D.jourSemaine(d)].slice(0, 3), h('small', D.s2d(d).getDate())));
      })(D.ajouterJours(lun, i));
      b.appendChild(h('div.tache-a-placer',
        h('div.titre-placer', ui.ligneTache(t, { attribution: !t.responsable })),
        jours));
    });
    b.appendChild(h('button.bouton.discret', { type: 'button', onclick: function () { noterBrouillons(lun); } }, '+ Noter des tâches pour cette semaine'));
    return b;
  }

  function noterBrouillons(lun) {
    ui.fiche('Pour la semaine du ' + D.jourCourt(lun), function (f) {
      var zoneTexte = h('textarea.note', { rows: 6, autofocus: true, placeholder: 'Une tâche par ligne, sans se soucier du jour :\ntrier les vêtements d\'été\nappeler la mutuelle\npréparer le gâteau de Jeanne' });
      var qui = ui.choixPersonnes({ valeur: S.moi(), roles: ['parent'], avecDeux: true, avecVide: true, libelleVide: 'À attribuer' });
      qui.fixer(S.moi());
      var quand = ui.liste([['', 'Dans la semaine'], ['weekend', 'Le week-end (samedi ou dimanche)']], '');
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var l = zoneTexte.value.split('\n').map(function (x) { return x.replace(/^[\s\-•*]+/, '').trim(); }).filter(Boolean);
        l.forEach(function (t) {
          S.enregistrer('TACHES', { id: u.uid('tm'), titre: t.charAt(0).toUpperCase() + t.slice(1), date: '', semaine: lun, periode: quand.value, responsable: qui.valeur(), source: 'manuel', fait: '' }, { message: false });
        });
        if (l.length) u.toast(l.length + ' tâche' + (l.length > 1 ? 's' : '') + ' à placer');
        f.fermer();
      } }, ui.vocal ? ui.vocal(zoneTexte) : zoneTexte, ui.champ('Quand', quand), ui.champ('Qui s\'en occupe', qui), h('p.aide', 'Elles attendent dans « À placer ». Un jour se choisit ensuite d\'un geste.'),
        h('button.bouton.principal', { type: 'submit' }, 'Garder pour cette semaine'));
    });
  }

  function parJour(r, lun, auj, sansDate) {
    var grille = h('div.semaine'), passes = null;
    for (var i = 0; i < 7; i++) {
      (function (d) {
        var occ = r.occurrences.filter(function (o) { return o.date <= d && o.date_fin >= d; });
        var taches = r.taches.filter(function (t) { return t.date === d; });
        var dd = D.s2d(d);
        var tete = [h('span.nom-jour', D.JOURS[D.jourSemaine(d)]), h('span.num-jour', dd.getDate()), Moteur.ferie(d) ? h('span.ferie', { title: 'Férié : ' + Moteur.ferie(d) }, '🇫🇷 ' + Moteur.ferie(d)) : null];
        var corps = [occ.length ? h('div.evenements', occ.map(ui.ligneOccurrence)) : null,
          taches.length ? h('div.taches', taches.map(function (t) { return ui.ligneTache(t); })) : null,
          !occ.length && !taches.length ? h('p.calme', 'Rien de prévu') : null];
        if (d < auj) {
          // Jour passé : replié, avec ce qu'il reste à faire en évidence
          var reste = taches.filter(function (t) { return !t.fait && t.limite; }).length;   // seules comptent celles qui restent à rattraper, pas les routines d'hier
          var jp = h('details.jour.passe', { id: 'j-' + d },
            h('summary.tete-jour', tete, h('span.resume-jour' + (reste ? '.reste' : ''), reste ? reste + ' à rattraper' : 'passé'), h('span.chevron', '▾')),
            corps);
          // Sur téléphone, les jours passés tiennent sur une seule ligne
          if (window.innerWidth < 700) {
            if (!passes) { passes = { corps: h('div.pile-passes'), reste: 0, n: 0 }; passes.el = h('details.jours-passes', passes.resume = h('summary'), passes.corps); grille.appendChild(passes.el); }
            passes.corps.appendChild(jp); passes.reste += reste; passes.n++;
          } else grille.appendChild(jp);
        } else {
          grille.appendChild(h('section.jour' + (d === auj ? '.aujourdhui' : ''), { id: 'j-' + d },
            h('div.tete-jour', tete, App.pages.petits.puceMeteo(d),
              h('button.icone.ajout-jour', { 'aria-label': 'Ajouter le ' + D.jourCourt(d), onclick: function () { ui.ajoutRapide({ date: d }); } }, '+')),
            corps));
        }
      })(D.ajouterJours(lun, i));
    }
    if (passes) {
      passes.resume.appendChild(h('span', passes.n === 1 ? 'Hier' : passes.n + ' jours passés'));
      passes.resume.appendChild(h('span.resume-jour' + (passes.reste ? '.reste' : ''), passes.reste ? passes.reste + ' à rattraper' : 'rien à rattraper'));
      passes.resume.appendChild(h('span.chevron', '▾'));
    }
    var res = h('div', grille);
    if (sansDate.length) res.appendChild(h('section.bloc', h('h2', 'Dès que possible'), h('div.taches', sansDate.map(function (t) { return ui.ligneTache(t); }))));
    return res;
  }

  function parResponsable(r, lun, dim, sansDate) {
    var res = h('div.par-personne');
    var groupes = S.parents().map(function (p) { return { id: p.id, nom: p.nom }; }).concat([{ id: 'parents', nom: 'Les deux' }, { id: '', nom: 'À attribuer' }]);
    var taches = r.taches.filter(function (t) { return !t.date || (t.date >= lun && t.date <= dim); });
    groupes.forEach(function (g) {
      var siennes = taches.filter(function (t) { return (t.responsable || '') === g.id; });
      if (!siennes.length && g.id === 'parents') return;
      var faites = siennes.filter(function (t) { return t.fait; }).length;
      res.appendChild(h('section.bloc', h('h2', g.id ? ui.pastille(g.id) : ui.pastille(''), ' ', g.nom, h('span.compte', faites + ' / ' + siennes.length)),
        siennes.length ? h('div.taches', siennes.map(function (t) { return ui.ligneTache(t, { jour: true }); })) : h('p.calme', 'Aucune tâche')));
    });
    return res;
  }

  /* ---------- Grille des trajets : créneaux en lignes, jours en colonnes ---------- */

  function creneau(h) { var m = D.minutes(h); m = Math.round(m / 15) * 15; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }

  function grilleTrajets(r, lun) {
    var jours = [];
    for (var i = 0; i < 7; i++) jours.push(D.ajouterJours(lun, i));
    var avecTrajet = jours.filter(function (d, i) { return i < 5 || r.trajets.some(function (x) { return x.date === d; }); });
    var heures = r.trajets.map(function (x) { return creneau(x.heure); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).sort();
    var utilises = {};
    r.trajets.forEach(function (x) { Moteur.individus(x.qui, S.donnees()).forEach(function (id) { utilises[id] = true; }); });
    var adultes = S.personnes(function (p) { return p.role === 'parent' || ((p.role === 'aide' || p.role === 'proche') && utilises[p.id]); });
    if (!heures.length) return h('p.calme', 'Aucun trajet cette semaine. Les trajets viennent des activités (école, crèche, sport) et de TAC (« T conduite école PD »).');
    var table = h('table.grille-trajets', h('thead', h('tr', h('th', ''), avecTrajet.map(function (d) {
      return h('th' + (d === D.aujourdhui() ? '.aujourdhui' : ''), D.JOURS_COURTS[D.jourSemaine(d)] + ' ' + D.s2d(d).getDate());
    }))));
    var corps = h('tbody');
    heures.forEach(function (hh) {
      var tr = h('tr', h('th.heure', D.heureLisible(hh)));
      avecTrajet.forEach(function (d) {
        var ici = r.trajets.filter(function (x) { return x.date === d && creneau(x.heure) === hh; });
        if (!ici.length) { tr.appendChild(h('td.vide')); return; }
        tr.appendChild(h('td', ici.map(function (x) {
          var qui = Moteur.individus(x.qui, S.donnees());
          return h('div.case-trajet' + (qui.length ? '' : '.manque'),
            h('div.libelle-trajet', { title: x.titre, onclick: function () { ui.ficheOccurrence(x.occ); } }, (x.sens === 'aller' ? '→ ' : '← ') + T.enumerer(x.personnes.map(function (id) { var p = S.personne(id); return p && p.initiales ? p.initiales : S.nom(id); })) + ' · ' + x.titre.replace(/\s*[!?]{2,}/g, '').slice(0, 22)),
            ui.boutonsTrajet(x));
        })));
      });
      corps.appendChild(tr);
    });
    table.appendChild(corps);
    return h('div', h('div.defilement', table),
      h('p.aide', 'Une ligne par heure de trajet, comme sur la feuille du frigo. Touchez une initiale pour dire qui fait le trajet. → aller, ← retour.'),
      h('button.bouton', { onclick: function () { App.pages.impression.page(h('div.imp-page.paysage', h('div.imp-titre', 'Trajets de la semaine du ' + D.jourCourt(lun)), table.cloneNode(true))); } }, '🖨 Imprimer la grille'));
  }

  /* ---------- Assistant du dimanche ---------- */

  function assistant(lun) {
    var dim = D.ajouterJours(lun, 6);
    S.assurerTac(lun, dim);
    ui.fiche('Préparer la semaine', function (f) {
      var c = h('div.pile.assistant');
      function dessiner() {
        u.vider(c);
        var r = S.calcul(lun, dim);
        var d1 = D.s2d(lun);
        c.appendChild(h('p.aide', 'Semaine du ' + d1.getDate() + ' ' + D.MOIS[d1.getMonth()] + '. Quelques étapes, dix minutes à deux. Chaque étape se coche toute seule quand il ne reste rien à faire. Touchez un événement ou une tâche pour le modifier ou le supprimer.'));
        c.appendChild(h('div.actions.ajouts-semaine', h('span.meta', 'Ajouter : '),
          h('button.bouton', { onclick: function () { ui.ajoutRapide({ mode: 'evenement', date: lun }); } }, '📅 Événement'),
          h('button.bouton', { onclick: function () { ui.ajoutRapide({ mode: 'tache', date: lun }); } }, '✓ Tâche'),

          h('button.bouton', { onclick: function () { ui.ajoutRapide({ mode: 'course' }); } }, '🛒 Course')));

        // 0. La semaine en un coup d'œil : les événements, jour par jour, modifiables
        var parJour = h('div.apercu-semaine');
        for (var i = 0; i < 7; i++) {
          (function (d) {
            var occ = r.occurrences.filter(function (o) { return o.date <= d && o.date_fin >= d && o.source !== 'activite'; });
            parJour.appendChild(h('div.jour-apercu', h('div.tete-jour', h('b', D.JOURS[D.jourSemaine(d)] + ' ' + D.s2d(d).getDate()),
              h('button.icone.ajout-jour', { 'aria-label': 'Ajouter le ' + D.jourCourt(d), onclick: function () { ui.ajoutRapide({ mode: 'evenement', date: d }); } }, '+')),
              occ.length ? occ.map(ui.ligneOccurrence) : h('span.meta', 'Rien de particulier')));
          })(D.ajouterJours(lun, i));
        }
        c.appendChild(etape('·', 'Les événements de la semaine', true, h('div', h('p.aide', 'Les activités régulières (école, crèche, sport) n\'apparaissent pas ici. Un oubli ? Le + du jour l\'ajoute.'), parJour)));

        // 1. Événements sans personne
        var anonymes = r.occurrences.filter(function (o) { return o.source === 'tac' && !o.personnes.length && !o.annule; });
        c.appendChild(etape(1, 'Qui est concerné par chaque événement', !anonymes.length, anonymes.length ?
          h('div', h('p.aide', 'Ces événements de TAC n\'ont pas de personne reconnue. Indiquez-la pour que les bonnes tâches se créent.'),
            anonymes.map(function (o) {
              return h('div.etape-ligne', h('div', h('b', o.titre), h('span.meta', ' ' + D.jourCourt(o.date))),
                ui.choixPersonnes({ multiple: true, valeur: '', onchange: function (v) { S.majOccurrence(o.ref, { personnes: v }); } }));
            })) : h('p.calme', 'Tous les événements ont leurs personnes.')));

        // 2. Conduites
        var conduites = r.alertes.filter(function (a) { return a.genre === 'conduite' || a.genre === 'conflit'; });
        var occCond = r.occurrences.filter(function (o) { return conduites.some(function (a) { return a.ref === o.ref; }); });
        c.appendChild(etape(2, 'Qui fait les trajets', !occCond.length, occCond.length ? h('div', occCond.map(function (o) {
          return h('div.etape-ligne', h('div', h('b', o.titre), h('span.meta', ' ' + D.jourCourt(o.date) + (o.debut ? ' ' + D.heureLisible(o.debut) : ''))),
            ui.choixPersonnes({ valeur: o.conducteur === '-' ? '' : o.conducteur, roles: ['parent', 'aide', 'proche'], avecAutre: true, avecVide: true, libelleVide: 'Pas de trajet', onchange: function (v) {
              if (o.source === 'interne') S.enregistrer('EVENEMENTS', { id: o.source_id, conducteur: v || '-' }, { message: 'Trajet noté' });
              else S.majOccurrence(o.ref, { conducteur: v || '-', conducteur_retour: v || '-' });
            } }));
        })) : h('p.calme', 'Chaque trajet a quelqu\'un.')));

        // 3. Délais
        var delais = r.taches.filter(function (t) { return t.limite && !t.fait; });
        delais = delais.concat(r.avant.filter(function (t) { return delais.indexOf(t) < 0 && t.rappel.prochain <= dim; }));
        c.appendChild(etape(3, 'Les délais à tenir (crèche, cantine, baby-sitter…)', !delais.length,
          delais.length ? h('div.taches', delais.map(function (t) { return ui.ligneTache(t, { jour: true }); })) : h('p.calme', 'Aucun délai cette semaine.')));

        // 4. À attribuer
        var libres = r.taches.filter(function (t) { return !t.responsable && !t.fait; });
        c.appendChild(etape(4, 'Qui fait quoi', !libres.length, libres.length ? h('div',
          h('p.aide', 'Astuce : donner un responsable à un domaine (Plus › Responsabilités) attribue d\'un coup toutes ses tâches, chaque semaine.'),
          libres.map(function (t) {
            return h('div.etape-ligne', h('div.cliquable', { onclick: function () { ui.ficheTache(t); } }, t.titre, h('span.meta', ' ' + (t.date ? D.jourCourt(t.date) : ''))),
              h('div.boutons-conducteur', S.parents().concat([S.personne('parents')]).filter(Boolean).map(function (p) {
                return h('button.puce', { style: { '--c': p.couleur }, onclick: function () { S.marquer(t, { responsable: p.id }, { message: 'Confié à ' + p.nom }); } }, p.id === 'parents' ? 'Les deux' : p.nom);
              })));
          })) : h('p.calme', 'Chaque tâche a son responsable.')));

        // 5. Menus
        var menus = S.table('MENUS').filter(function (m) { return m.date >= lun && m.date <= dim && m.plat; }).length;
        c.appendChild(etape(5, 'Les menus', menus >= 7, h('div', h('p', menus + ' repas prévus sur 14.'),
          h('a.bouton', { href: '#/menus?d=' + lun, onclick: function () { f.fermer(); } }, 'Préparer les menus'))));

        // Un chantier ce week-end ? (facultatif)
        var chantiers = App.pages.chantiers.blocProposer(lun);
        if (chantiers) c.appendChild(etape('·', 'Un chantier ce week-end ?', true, chantiers));

        // 6. Courses et impression
        var courses = S.table('COURSES').filter(function (x) { return !T.oui(x.achete); }).length;
        c.appendChild(etape(6, 'Courses et papier', false, h('div', h('p', courses + ' article' + (courses > 1 ? 's' : '') + ' sur la liste de courses.'),
          h('div.actions', h('a.bouton', { href: '#/courses', onclick: function () { f.fermer(); } }, 'Liste de courses'),
            h('button.bouton', { onclick: function () { f.fermer(); App.pages.impression.semaine(lun); } }, '🖨 Imprimer la semaine')))));
      }
      function etape(n, titre, ok, contenu) {
        return h('section.etape' + (ok && n !== '·' ? '.ok' : ''), h('h3', h('span.num-etape', ok && n !== '·' ? '✓' : n), titre), contenu);
      }
      dessiner();
      var arret = S.version();
      var t = setInterval(function () { if (!document.body.contains(c)) { clearInterval(t); return; } if (S.version() !== arret) { arret = S.version(); dessiner(); } }, 400);
      return c;
    }, { large: true });
  }

  App.pages.semaine = { titre: 'Semaine', afficher: afficher, assistant: assistant, grilleTrajets: grilleTrajets };
})(window.App);
