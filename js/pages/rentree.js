/* Rentrée et année scolaire : changements de situation des enfants, jours sans école, vacances automatiques, rappels par courriel. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, S = App.store, ui = App.ui;

  /* ---------- Vacances scolaires : import automatique, sans rien demander ---------- */

  function zone() { return reglage('zone_scolaire') || u.pref('zone_scolaire') || 'C'; }
  function reglage(id) { var r = S.table('REGLAGES').find(function (x) { return x.id === id; }); return r ? String(r.valeur || '') : ''; }
  function fixer(id, valeur) { S.enregistrer('REGLAGES', { id: id, valeur: valeur }, { message: false }); }

  /** Appelé par l'accueil quand les prochaines vacances manquent : essaie une fois par semaine, en silence. */
  function vacancesAuto() {
    var auj = D.aujourdhui();
    if (u.pref('vacances_essai') && u.pref('vacances_essai') > D.ajouterJours(auj, -7)) return;
    u.pref('vacances_essai', auj);
    App.api.appel('Vacances_proposer', { zone: zone() }).then(function (rep) {
      var existantes = S.table('PERIODES');
      var nouvelles = (rep.periodes || []).filter(function (p) { return !existantes.some(function (x) { return x.du === p.du; }); });
      nouvelles.forEach(function (p) { S.enregistrer('PERIODES', { id: 'v-' + p.du, nom: p.nom, du: p.du, au: p.au, concerne: 'ecole' }, { message: false }); });
      if (nouvelles.length) u.toast('Vacances scolaires mises à jour (zone ' + zone() + ') : ' + nouvelles.length + ' période' + (nouvelles.length > 1 ? 's' : ''), { duree: 4000 });
    }, function () { /* pas de réseau ou calendrier indisponible : le bandeau de l'accueil reste */ });
  }

  /* ---------- Jours sans école : toute la liste de l'année d'un coup ---------- */

  var MOIS = { janv: 1, janvier: 1, fev: 2, fevr: 2, fevrier: 2, mars: 3, avr: 4, avril: 4, mai: 5, juin: 6, juil: 7, juillet: 7, aout: 8, sept: 9, septembre: 9, oct: 10, octobre: 10, nov: 11, novembre: 11, dec: 12, decembre: 12 };

  /** « 12/11, 7 mai, 14/05/2027, du 2 au 4 juin » → [{du, au}]. Sans année : celle de l'année scolaire en cours ou à venir. */
  function lireDates(texte) {
    var auj = D.aujourdhui(), res = [];
    function annee(m) {
      var a = +auj.slice(0, 4), moisAuj = +auj.slice(5, 7);
      var debut = moisAuj >= 7 ? a : a - 1;            // année scolaire : de septembre (debut) à juillet (debut + 1)
      return m >= 8 ? debut : debut + 1;
    }
    function date(j, m, a) {
      j = +j; m = +m; if (!j || !m || j > 31 || m > 12) return '';
      a = a ? (+a < 100 ? 2000 + +a : +a) : annee(m);
      return a + '-' + ('0' + m).slice(-2) + '-' + ('0' + j).slice(-2);
    }
    function une(t) {
      t = u.T.norm(t).replace(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|le|1er)\b/g, function (x) { return x === '1er' ? '1' : ''; }).trim();
      var m = t.match(/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?$/);
      if (m) return date(m[1], m[2], m[3]);
      m = t.match(/^(\d{1,2})\s+([a-z]+)\.?(?:\s+(\d{4}))?$/);
      if (m && MOIS[m[2]]) return date(m[1], MOIS[m[2]], m[3]);
      return '';
    }
    String(texte || '').split(/[,;\n]/).map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (brut) {
      var p = u.T.norm(brut).match(/^(?:du\s+)?(.+?)\s+(?:au|-|a)\s+(.+)$/);
      if (p) {
        var fin = une(p[2]), deb = une(p[1]) || (/^\d{1,2}$/.test(p[1].trim()) && fin ? fin.slice(0, 8) + ('0' + p[1].trim()).slice(-2) : '');
        if (deb && fin && fin >= deb) { res.push({ du: deb, au: fin, brut: brut }); return; }
      }
      var d = une(brut);
      res.push(d ? { du: d, au: d, brut: brut } : { erreur: true, brut: brut });
    });
    return res;
  }

  function champSansEcole() {
    var zoneTexte = h('textarea', { rows: 4, placeholder: 'Ex. : 12/11, 7 mai, du 14 au 15 mai, 6/07' });
    var apercu = h('div.pile');
    var quoi = ui.liste([['ecole', 'École'], ['creche', 'Crèche'], ['tout', 'École et crèche']], 'ecole');
    function lire() { return lireDates(zoneTexte.value); }
    zoneTexte.addEventListener('input', u.debounce(function () {
      u.vider(apercu);
      lire().forEach(function (x) {
        apercu.appendChild(h('p' + (x.erreur ? '.alerte' : '.meta'), x.erreur ? '« ' + x.brut + ' » : date non comprise' :
          '✓ ' + D.jourLong(x.du) + (x.au > x.du ? ' au ' + D.jourLong(x.au) : '') + ' ' + x.du.slice(0, 4)));
      });
    }, 300));
    function enregistrer() {
      var bonnes = lire().filter(function (x) { return !x.erreur; }), deja = S.table('PERIODES');
      var n = 0;
      bonnes.forEach(function (x) {
        if (deja.some(function (p) { return p.du === x.du && p.au === x.au && p.concerne === quoi.value; })) return;
        S.enregistrer('PERIODES', { id: u.uid('v'), nom: quoi.value === 'creche' ? 'Crèche fermée' : 'Pas d\'école', du: x.du, au: x.au, concerne: quoi.value }, { message: false });
        n++;
      });
      return n;
    }
    return { element: h('div.pile', ui.champ('Les dates sans classe (une liste, comme sur le papier de l\'école)', zoneTexte, 'Séparez par des virgules ou des retours à la ligne. L\'année est devinée.'), ui.champ('Concerne', quoi), apercu), enregistrer: enregistrer, vide: function () { return !zoneTexte.value.trim(); } };
  }

  function joursSansEcole() {
    ui.fiche('Jours sans école', function (f) {
      var c = champSansEcole();
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var n = c.enregistrer();
        u.toast(n ? n + ' date' + (n > 1 ? 's' : '') + ' ajoutée' + (n > 1 ? 's' : '') : 'Aucune date nouvelle', { erreur: !n });
        if (n) f.fermer();
      } }, c.element, h('button.bouton.principal', { type: 'submit' }, 'Enregistrer ces dates'));
    });
  }

  /* ---------- Changement de situation d'un enfant (crèche → école…) à une date ---------- */

  function groupes() {
    var g = {};
    S.table('ACTIVITES').forEach(function (a) {
      if (!a.type || !u.T.liste(a.personnes).length || a.actif === 'non') return;
      var t = S.table('TYPES').find(function (x) { return x.id === a.type; });
      if (!g[a.type]) g[a.type] = { id: a.type, nom: t ? t.icone + ' ' + t.nom : a.type, activites: [] };
      g[a.type].activites.push(a);
    });
    return Object.keys(g).map(function (k) { return g[k]; });
  }

  /** Applique : l'enfant quitte les activités du type « quitte » la veille de la date, et rejoint celles du type « rejoint » à la date. */
  function appliquer(enfant, quitte, rejoint, date) {
    var veille = D.ajouterJours(date, -1), n = 0;
    S.table('ACTIVITES').slice().forEach(function (a) {
      var gens = u.T.liste(a.personnes), dedans = gens.indexOf(enfant) >= 0;
      var finie = D.estDate(a.au) && a.au < date;
      if (quitte && a.type === quitte && dedans && !finie) {
        if (gens.length === 1) S.enregistrer('ACTIVITES', { id: a.id, au: veille }, { message: false });
        else {
          S.enregistrer('ACTIVITES', { id: a.id, personnes: gens.filter(function (x) { return x !== enfant; }).join(',') }, { message: false });
          S.enregistrer('ACTIVITES', Object.assign({}, a, { id: u.uid('a'), personnes: enfant, au: veille, dans_tac: '' }), { message: false });
        }
        n++;
      }
      if (rejoint && a.type === rejoint && !dedans && !finie && !a.copie_de) {
        // Une seule copie par activité d'origine : on part de celles qui existaient avant ce changement
        if (S.table('ACTIVITES').some(function (x) { return x.type === rejoint && x.titre === a.titre && x.jours === a.jours && x.debut === a.debut && u.T.liste(x.personnes).indexOf(enfant) >= 0 && !(D.estDate(x.au) && x.au < date); })) return;
        S.enregistrer('ACTIVITES', Object.assign({}, a, { id: u.uid('a'), personnes: enfant, du: date, au: '', dans_tac: '' }), { message: false });
        n++;
      }
    });
    return n;
  }

  function assistant() {
    ui.fiche('Assistant de rentrée', function (f) {
      var gs = groupes(), enfants = S.personnes(function (p) { return p.role === 'enfant'; });
      var c = h('div.pile');
      c.appendChild(h('p.aide', 'À chaque rentrée, ou quand un enfant change de vie en cours d\'année (entrée à l\'école en janvier, nouvelle activité), trois choses à régler. Rien n\'est perdu : les anciennes activités s\'arrêtent simplement à la date choisie.'));

      // 1. Changements
      var liste = h('div.pile'), changements = [];
      function ligne() {
        var qui = ui.liste(enfants.map(function (p) { return [p.id, p.nom]; }), enfants[0] && enfants[0].id);
        var opts = [['', '(rien)']].concat(gs.map(function (g) { return [g.id, g.nom]; }));
        var quitte = ui.liste(opts, ''), rejoint = ui.liste(opts, '');
        var date = ui.entree({ type: 'date', value: '' });
        var x = { qui: qui, quitte: quitte, rejoint: rejoint, date: date };
        changements.push(x);
        function prefill() {
          var actuels = gs.filter(function (g) { return g.activites.some(function (a) { return u.T.liste(a.personnes).indexOf(qui.value) >= 0 && !(D.estDate(a.au) && a.au < D.aujourdhui()); }); });
          var cr = actuels.find(function (g) { return g.id === 'creche'; });
          quitte.value = cr ? 'creche' : '';
          rejoint.value = cr && gs.some(function (g) { return g.id === 'ecole'; }) ? 'ecole' : '';
        }
        qui.addEventListener('change', prefill); prefill();
        liste.appendChild(h('div.changement.pile',
          h('div.ligne-champs', ui.champ('Qui', qui), ui.champ('À partir du', date)),
          h('div.ligne-champs', ui.champ('Quitte', quitte), ui.champ('Rejoint', rejoint))));
      }
      ligne();
      c.appendChild(h('section.bloc', h('h2', '1. Un enfant change de situation'),
        h('p.aide', 'Exemple : Jeanne quitte la crèche et rejoint l\'école à partir du 4 janvier. Elle prend les mêmes horaires et trajets que ses aînés, à ajuster ensuite dans Activités.'),
        liste, h('button.bouton.discret', { type: 'button', onclick: ligne }, '+ Un autre changement')));

      // 2. Jours sans école
      var sans = champSansEcole();
      c.appendChild(h('section.bloc', h('h2', '2. Les jours sans classe de l\'année'), sans.element));

      // Les enfants grandissent : le bébé mange un jour comme les grands
      var petits = enfants.filter(function (p) { return p.repas === 'nourrisson'; });
      if (petits.length) {
        var zoneRepas = h('section.bloc', h('h2', 'Les repas des plus petits'),
          h('p.aide', 'Dans les menus, un bébé a sa ligne à part (biberons, purées). Quand il mange comme les autres, changez-le ici.'));
        petits.forEach(function (p) {
          var l = ui.liste([['nourrisson', 'Repas de bébé, à part'], ['enfant', 'Mange comme les enfants']], p.repas);
          l.addEventListener('change', function () { S.enregistrer('PERSONNES', { id: p.id, repas: l.value }, { message: p.nom + ' : repas mis à jour' }); });
          zoneRepas.appendChild(ui.champ(p.nom, l));
        });
        c.appendChild(zoneRepas);
      }

      // 3. Vacances
      c.appendChild(h('section.bloc', h('h2', '3. Vacances scolaires et jours fériés'),
        h('p.aide', 'Automatique : les vacances de la zone ' + zone() + ' sont récupérées du calendrier officiel dès qu\'elles sont publiées, et les jours fériés sont calculés. Rien à faire.')));

      c.appendChild(h('div.actions',
        h('button.bouton.principal', { type: 'button', onclick: function () {
          var faits = 0, manque = false;
          changements.forEach(function (x) {
            if (!x.quitte.value && !x.rejoint.value) return;
            if (!x.date.value) { manque = true; return; }
            faits += appliquer(x.qui.value, x.quitte.value, x.rejoint.value, x.date.value);
          });
          if (manque) { u.toast('Indiquez la date du changement', { erreur: true }); return; }
          var n = sans.vide() ? 0 : sans.enregistrer();
          u.pref('rentree_vue', D.aujourdhui().slice(0, 4));
          f.fermer();
          u.toast(faits || n ? 'Enregistré : ' + [faits ? faits + ' activité' + (faits > 1 ? 's' : '') + ' ajustée' + (faits > 1 ? 's' : '') : '', n ? n + ' jour' + (n > 1 ? 's' : '') + ' sans classe' : ''].filter(Boolean).join(', ') : 'Rien à changer', { duree: 4000 });
          if (faits) location.hash = '#/activites';
        } }, 'Enregistrer'),
        h('a.bouton.discret', { href: '#/activites', onclick: function () { f.fermer(); } }, 'Voir les activités et horaires')));
      return c;
    });
  }

  /* ---------- Rappels par courriel : le soir pour demain, le dimanche pour la semaine ---------- */

  function blocRappels() {
    var b = h('section.bloc', h('h2', 'Rappels par courriel'),
      h('p.aide', 'Un message court : le soir, ce qu\'il reste à faire et le programme de demain ; le dimanche, la semaine qui vient. Seules les adresses écrites ici les reçoivent.'));
    function heures(id, defaut) {
      var l = ui.liste([['', 'Jamais']].concat([17, 18, 19, 20, 21, 22].map(function (x) { return [String(x), 'Vers ' + x + ' h']; })), reglage(id));
      l.addEventListener('change', function () {
        if (l.value && !dest.value.trim() && S.etat.utilisateur) { dest.value = S.etat.utilisateur.email; fixer('rappel_destinataires', dest.value); }   // soi-même seulement
        fixer(id, l.value); u.toast('Rappel enregistré'); });
      return l;
    }
    var dest = ui.entree({ type: 'text', value: reglage('rappel_destinataires'), placeholder: 'votre adresse' });
    dest.addEventListener('change', function () { fixer('rappel_destinataires', dest.value.trim()); u.toast('Destinataires enregistrés'); });
    b.appendChild(h('div.ligne-champs', ui.champ('Chaque soir', heures('rappel_soir')), ui.champ('Le dimanche', heures('rappel_dimanche'))));
    b.appendChild(ui.champ('Envoyer à', dest, 'Adresses séparées par des virgules.'));
    return b;
  }

  /* ---------- Heures de bruit (bricolage, tondeuse) ---------- */

  function blocBruit() {
    var b = h('section.bloc', h('h2', '🔊 Heures où l\'on peut faire du bruit'),
      h('p.aide', 'Pour le bricolage, la tondeuse, la perceuse. Ce sont les horaires habituels des arrêtés de bruit de voisinage : vérifiez ceux de votre commune auprès de la mairie. Format : 09:00-12:00,15:00-19:00'));
    [['semaine', 'Lundi au vendredi'], ['samedi', 'Samedi'], ['dimanche', 'Dimanche et jours fériés']].forEach(function (x) {
      var e = ui.entree({ value: reglage('bruit_' + x[0]) || ui.BRUIT_DEFAUT[x[0]] });
      e.addEventListener('change', function () { fixer('bruit_' + x[0], e.value.replace(/\s+/g, '')); u.toast('Horaires enregistrés'); });
      b.appendChild(ui.champ(x[1], e));
    });
    return b;
  }

  /* ---------- Raccourcis du téléphone ---------- */

  function blocRaccourcis() {
    var base = location.origin + location.pathname;
    var b = h('section.bloc', h('h2', 'Boutons sur l\'écran d\'accueil du téléphone'),
      h('ol.etapes-raccourcis',
        h('li', 'Installez l\'application : dans Chrome, menu ⋮ › « Ajouter à l\'écran d\'accueil » (ou « Installer l\'application »).'),
        h('li', 'Appui long sur l\'icône 🏡 Organisation : les raccourcis ci-dessous apparaissent.'),
        h('li', 'Gardez le doigt sur un raccourci et faites-le glisser sur l\'écran d\'accueil : il devient un bouton à part. Recommencez pour chacun.')),
      h('p.aide', 'Après une mise à jour, Chrome peut mettre un jour ou deux à afficher les nouveaux raccourcis. Android en montre 4 ou 5 dans le menu selon le téléphone.'));
    [['r-course', 'Course', 'Ajouter un article, avec quantité', '#/ajout?mode=course'],
     ['r-dicter', 'Dicter', 'Le micro s\'ouvre directement', '#/ajout?mode=note&dicter=1'],
     ['r-soir', 'Ce soir', 'Ce qu\'il reste à faire, le programme de demain', '#/soir'],
     ['r-imprevu', 'Imprévu', 'Enfant malade, école fermée…', '#/imprevu'],
     ['r-rdv', 'Rendez-vous', 'Ajouter à l\'agenda en une phrase', '#/ajout?mode=evenement'],
     ['r-semaine', 'Semaine', 'Le programme de la semaine', '#/semaine']].forEach(function (x) {
      b.appendChild(h('div.raccourci', h('img', { src: 'icons/' + x[0] + '.png', alt: '', width: 40, height: 40 }),
        h('div', h('b', x[1]), h('div.meta', x[2])),
        h('a.bouton.discret', { href: x[3] }, 'Essayer')));
    });
    b.appendChild(h('details', h('summary', 'Autre méthode : un lien par bouton'),
      h('p.aide', 'Avec une application de raccourcis (par ex. « Shortcut Maker »), créez un raccourci « Site web » vers l\'un de ces liens :'),
      [['Course', '#/ajout?mode=course'], ['Dicter', '#/ajout?mode=note&dicter=1'], ['Ce soir', '#/soir'], ['Imprévu', '#/imprevu']].map(function (x) {
        return h('p.meta', h('b', x[0] + ' : '), base + x[1]);
      })));
    return b;
  }

  App.pages.rentree = { assistant: assistant, joursSansEcole: joursSansEcole, vacancesAuto: vacancesAuto, blocRappels: blocRappels, blocRaccourcis: blocRaccourcis, blocBruit: blocBruit, lireDates: lireDates, appliquer: appliquer, zone: zone };
})(window.App);
