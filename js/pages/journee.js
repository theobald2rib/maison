/* Ma journée : la journée comme une liste écrite à la main, par moments (matin, midi, après-midi, soir),
   avec les trajets comme repères, les routines cochées d'un geste. Ce qui est fait disparaît. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;
  var BORNES = { matin: ['00:00', '11:59'], midi: ['12:00', '13:59'], apresmidi: ['14:00', '17:59'], soir: ['18:00', '23:59'] };
  var HEURE_MOMENT = { matin: '09:00', midi: '12:00', apresmidi: '15:00', soir: '19:00' };

  function heureDe(x) { return x.debut || (x.heure && /^\d{1,2}:\d{2}$/.test(x.heure) ? x.heure : ''); }
  function momentDe(hhmm) { return hhmm < '12:00' ? 'matin' : hhmm < '14:00' ? 'midi' : hhmm < '18:00' ? 'apresmidi' : 'soir'; }
  function minutes(hhmm) { var p = String(hhmm).split(':'); return (+p[0] || 0) * 60 + (+p[1] || 0); }

  function afficher(zone, params) {
    var auj = D.aujourdhui(), jour = D.estDate(params.d) ? params.d : auj, moi = S.moi();
    S.assurerTac(jour < auj ? jour : auj, D.ajouterJours(jour > auj ? jour : auj, 7));
    var r = S.calcul(jour <= auj ? jour : auj, jour);
    var titre = jour === auj ? 'Ma journée' : jour === D.ajouterJours(auj, 1) ? 'Demain' : jour === D.ajouterJours(auj, -1) ? 'Hier' : D.jourLong(jour).replace(/^./, function (c) { return c.toUpperCase(); });
    var nav = function (n) { return '#/journee?d=' + D.ajouterJours(jour, n); };
    zone.appendChild(h('div.entete-page.entete-jour',
      h('a.bouton.icone', { href: nav(-1), 'aria-label': 'Jour précédent' }, '‹'),
      h('div', h('h1', titre), h('p.sous-titre', (/^[A-Z][a-z]+ \d/.test(titre) ? '' : D.jourLong(jour)) + (Moteur.ferie(jour) ? ' 🇫🇷 ' + Moteur.ferie(jour) : ''))),
      h('a.bouton.icone', { href: nav(1), 'aria-label': 'Jour suivant' }, '›')));
    if (jour !== auj) zone.appendChild(h('p.retour-jour', h('a.lien', { href: '#/journee' }, '↩ Revenir à aujourd\'hui')));

    // Les tâches qui me concernent (les miennes, à deux, à attribuer) ; celles de l'autre restent repliées
    var pourMoi = function (t) { return !t.responsable || t.responsable === moi || t.responsable === 'parents'; };
    var duJour = r.taches.filter(function (t) { return t.date === jour || (jour === auj && !t.date && !t.semaine && !t.fait) || (!t.date && t.periode === 'weekend' && !t.fait && D.jourSemaine(jour) >= 6 && t.semaine <= D.lundi(jour) && jour >= auj) || (jour === auj && t.date && t.date < auj && !t.fait && (t.limite || t.source === 'manuel')); });
    var miennes = duJour.filter(pourMoi), autres = duJour.filter(function (t) { return !pourMoi(t) && !t.fait; });
    var faites = miennes.filter(function (t) { return t.fait; });
    var aFaire = miennes.filter(function (t) { return !t.fait; });
    var retards = aFaire.filter(function (t) { return t.date && t.date < jour; });
    aFaire = aFaire.filter(function (t) { return retards.indexOf(t) < 0; });

    // Appels et messages à faire (d'ici une semaine, ou sans date)
    var semaine = S.calcul(auj, D.ajouterJours(auj, 7));
    var appels = jour === auj ? semaine.taches.filter(function (t) { return !t.fait && (t.genre === 'appel' || t.genre === 'mail') && pourMoi(t) && (!t.date || t.date <= D.ajouterJours(auj, 7)); }) : [];
    var alertes = jour === auj ? S.calcul(auj, D.ajouterJours(auj, 2)).alertes.filter(function (a) { return a.niveau === 'rouge' && a.genre !== 'retard'; }) : [];
    zone.appendChild(h('div.barre-jour',
      alertes.length ? h('a.puce.alerte-puce', { href: '#/accueil' }, '⚠ ' + alertes.length + ' à régler') : null,
      appels.length ? h('button.puce', { type: 'button', onclick: function () { ficheAppels(appels); } }, '📞 ' + appels.length + ' appel' + (appels.length > 1 ? 's' : '') + ' / message' + (appels.length > 1 ? 's' : '')) : null,
      (D.jourSemaine(jour) >= 6 || Moteur.ferie(jour)) ? h('span.puce.info-bruit', { title: 'Heures où l\'on peut faire du bruit (bricolage, tondeuse)' }, '🔊 ' + ui.texteBruit(jour)) : null,
      h('button.puce', { type: 'button', onclick: function () { ui.imprevu({ date: jour }); } }, '⚡ Imprévu'),
      jour === auj ? h('button.puce', { type: 'button', 'aria-label': 'Envoyer une petite pensée', onclick: function () { App.pages.pensees.ecrire(); } }, '💌') : null,
      jour === auj && !App.pages.petits.allegee() && aFaire.length + retards.length >= 3 ? h('button.puce', { type: 'button', onclick: function () { App.pages.petits.alleger(retards.concat(aFaire)); } }, '🌿 Alléger') : null));

    if (jour === auj || jour === D.ajouterJours(auj, 1)) zone.appendChild(App.pages.petits.ligneMeteo(jour));
    if (jour === auj) App.pages.pensees.accueil().forEach(function (x) { zone.appendChild(x); });

    var total = aFaire.length + faites.length;
    if (total) zone.appendChild(h('div.jauge-jour', h('div.jauge', h('span', { style: { width: Math.round(100 * faites.length / total) + '%' } })),
      h('span.meta', faites.length + ' / ' + total + ' fait' + (faites.length > 1 ? 's' : ''))));

    var allegee = jour === auj && App.pages.petits.allegee();
    if (jour === auj) App.pages.petits.blocMerci().slice(0, 9).forEach(function (x) { if (x.classList.contains('carte-merci')) zone.appendChild(x); });
    if (jour === auj) App.pages.mots.souvenirs().forEach(function (x) { zone.appendChild(x); });
    if (allegee) zone.appendChild(h('p.bandeau-doux', '🌿 Journée allégée. Le reste attendra.'));
    var br = allegee ? null : ui.blocRetards(retards);
    if (br) zone.appendChild(br);

    var occ = r.occurrences.filter(function (o) { return !o.annule && o.date <= jour && o.date_fin >= jour; });
    var hm = jour === auj ? ('0' + new Date().getHours()).slice(-2) + ':' + ('0' + new Date().getMinutes()).slice(-2) : (jour < auj ? '24:00' : '00:00');
    var passes = occ.filter(function (o) { return !o.journee && o.debut && (o.fin || o.debut) < hm; });
    var aVenir = occ.filter(function (o) { return passes.indexOf(o) < 0; });
    var trajets = r.trajets.filter(function (x) { return x.date === jour && x.heure; });
    var trajetsVenir = trajets.filter(function (x) { return x.heure >= hm || !x.qui; });

    // À faire avant une date : ce dont c'est le moment de reparler (ou prévu ce jour-là)
    var avant = r.avant.filter(function (t) { return pourMoi(t) && t.date > jour && (jour === auj ? t.rappel.actif : jour > auj && t.rappel.prochain === jour); });
    if (avant.length && !allegee) {
      var bA = h('section.bloc.bloc-avant', h('h2', '⏳ À faire avant…', avant.length > 3 ? h('span.compte', avant.length) : null), avant.slice(0, 3).map(ui.ligneAvant));
      if (avant.length > 3) bA.appendChild(h('details', h('summary', 'Et ' + (avant.length - 3) + ' autre' + (avant.length > 4 ? 's' : '')), avant.slice(3).map(ui.ligneAvant)));
      zone.appendChild(bA);
    }

    // 1. Dans la journée : sans heure ni moment (les choses à caser où l'on peut), et les événements de la journée entière
    var libres = aFaire.filter(function (t) { return !heureDe(t) && !t.moment && !t.routine; })
      .sort(function (a, b) { return (b.important ? 1 : 0) - (a.important ? 1 : 0) || (a.peutetre ? 1 : 0) - (b.peutetre ? 1 : 0) || (a.date ? 0 : 1) - (b.date ? 0 : 1); });
    var journee = aVenir.filter(function (o) { return o.journee || !o.debut; });
    if (libres.length || journee.length) {
      zone.appendChild(h('section.bloc.bloc-jour', h('h2', 'Dans la journée'),
        journee.length ? h('div.evenements.compact', journee.map(ui.ligneOccurrence)) : null,
        libres.length ? h('div.taches', libres.map(function (t) { return ui.ligneTache(t, { attribution: !t.responsable, reporter: true }); })) : null));
    }

    // 2. Les moments
    var moment = jour === auj ? momentDe(hm) : '';
    ui.MOMENTS.forEach(function (m) {
      var cle = m[0], b = BORNES[cle];
      var items = aVenir.filter(function (o) { return !o.journee && o.debut && o.debut >= b[0] && o.debut <= b[1]; }).map(function (o) { return { h: o.debut, fin: o.fin || o.debut, occ: o }; })
        .concat(aFaire.filter(function (t) { return !t.routine && (heureDe(t) ? momentDe(heureDe(t)) === cle : t.moment === cle); }).map(function (t) { return { h: heureDe(t) || '', fin: heureDe(t), tache: t }; }))
        .concat(trajetsVenir.filter(function (x) { return momentDe(x.heure) === cle; }).map(function (x) { return { h: x.heure, fin: x.heure, trajet: x }; }))
        .sort(function (a, b2) { return (a.h || '99') < (b2.h || '99') ? -1 : (a.h || '99') > (b2.h || '99') ? 1 : (a.trajet ? -1 : a.occ ? 0 : 1); });
      var rout = miennes.filter(function (t) { return t.routine && (t.moment === cle || (!t.moment && cle === 'matin')); });
      var routFaites = rout.filter(function (t) { return t.fait; }).length;
      var passe = jour < auj || (jour === auj && b[1] < hm);
      if (!items.length && !rout.length && (passe || jour < auj)) return;
      if (!items.length && (!rout.length || routFaites === rout.length) && passe) return;
      var sec = h('section.bloc.moment' + (cle === moment ? '.maintenant' : '') + (passe ? '.passe' : ''), h('h2', m[1], cle === moment ? h('span.badge', 'maintenant') : null));
      if (rout.length) {
        sec.appendChild(h('div.routines-jour', rout.map(function (t) {
          return h('button.routine-puce' + (t.fait ? '.faite' : ''), { type: 'button', title: t.fait ? 'Remettre à faire' : 'Fait', onclick: function () { S.marquer(t, { fait: !t.fait }, { message: false }); } },
            h('span.coche-mini', t.fait ? '✓' : ''), t.titre);
        })));
      }
      items.forEach(function (it, i) {
        if (it.occ) sec.appendChild(h('div.creneau', h('span.heure', D.heureLisible(it.h)), ui.ligneOccurrence(it.occ)));
        else if (it.tache) sec.appendChild(h('div.creneau.creneau-tache', h('span.heure', it.h ? D.heureLisible(it.h) : ''), ui.ligneTache(it.tache, { attribution: !it.tache.responsable, reporter: true })));
        else sec.appendChild(ligneTrajet(it.h, it.trajet));
        var suivant = items[i + 1];
        if (it.occ && jour >= auj && it.fin >= hm && (!suivant || !suivant.h || minutes(suivant.h) - minutes(it.fin) >= 30))
          sec.appendChild(plus(jour, it.fin, '', 'Une tâche après ' + it.occ.titre.split(/[ ,(]/)[0] + (it.occ.fin ? ' (' + D.heureLisible(it.fin) + ')' : '')));
      });
      if (!passe) sec.appendChild(plus(jour, '', cle, items.length ? 'Ajouter ' + (cle === 'soir' ? 'ce soir' : cle === 'midi' ? 'à midi' : cle === 'matin' ? 'ce matin' : 'cet après-midi') : 'Rien de prévu · ajouter'));
      zone.appendChild(sec);
    });

    // 3. Fait ou passé : replié
    var nbPasses = faites.filter(function (t) { return !t.routine; }).length + passes.length;
    if (nbPasses) zone.appendChild(h('details.bloc.deja-fait', h('summary', '✓ ' + [faites.filter(function (t) { return !t.routine; }).length ? faites.filter(function (t) { return !t.routine; }).length + ' faite' + (faites.length > 1 ? 's' : '') : '', passes.length ? passes.length + ' passé' + (passes.length > 1 ? 's' : '') : ''].filter(Boolean).join(' · '), h('span.chevron', '▾')),
      passes.length ? h('div.evenements.compact', passes.map(ui.ligneOccurrence)) : null,
      h('div.taches', faites.filter(function (t) { return !t.routine; }).map(function (t) { return ui.ligneTache(t); }))));

    // 4. Celles de l'autre, sur une ligne
    var parQui = {};
    autres.filter(function (t) { return !t.routine; }).forEach(function (t) { (parQui[t.responsable] = parQui[t.responsable] || []).push(t); });
    Object.keys(parQui).forEach(function (q) {
      zone.appendChild(h('details.taches-autre', h('summary', ui.pastille(q), ' ', S.nom(q) + ' s\'occupe de ' + parQui[q].length + ' tâche' + (parQui[q].length > 1 ? 's' : ''), h('span.chevron', '▾')),
        h('div.taches', parQui[q].map(function (t) { return ui.ligneTache(t); }))));
    });

    if (jour === auj) App.pages.petits.blocMerci().forEach(function (x) { if (x.classList.contains('a-remercier')) zone.appendChild(x); });

    // Week-end ou jour férié : un rappel discret de la réserve, jamais en semaine
    if (jour === auj && !allegee && (D.jourSemaine(auj) >= 6 || Moteur.ferie(auj)) && App.pages.chantiers.propositions(1).length) zone.appendChild(h('a.lien-placer.lien-chantiers', { href: '#/chantiers' }, '🛠 Un moment devant vous ? Voir les chantiers ›'));
    var attente = jour === auj && !allegee && (D.jourSemaine(auj) >= 6 || Moteur.ferie(auj)) ? App.pages.paspresse.liste().length : 0;
    if (attente) zone.appendChild(h('a.lien-placer', { href: '#/paspresse' }, '🗂 ' + attente + ' chose' + (attente > 1 ? 's' : '') + ' pas pressée' + (attente > 1 ? 's' : '') + ' ›'));
    var aPlacer = jour === auj && !allegee ? r.taches.filter(function (t) { return !t.date && t.semaine && t.semaine <= D.lundi(auj) && !t.fait; }) : [];
    if (aPlacer.length) zone.appendChild(h('a.bandeau-alerte.rentree', { href: '#/semaine' }, '📝 ' + aPlacer.length + ' tâche' + (aPlacer.length > 1 ? 's' : '') + ' à placer cette semaine ›'));
    var bl = jour === auj ? App.pages.bilan.duMoment() : null;
    if (bl) zone.appendChild(h('a.bandeau-alerte.rentree', { href: '#/bilan?id=' + bl.id }, '📋 ' + bl.nom + ' ›'));
    else if (jour === auj && new Date().getHours() >= 17) zone.appendChild(h('a.bandeau-alerte.rentree', { href: '#/soir' }, '🌙 Ce soir, pour demain : préparer la journée de demain ›'));
    if (jour === auj && D.jourSemaine(auj) === 7 && u.pref('prepa_vue') !== auj) zone.appendChild(h('a.bandeau-alerte.rentree', { href: '#/semaine?d=' + D.ajouterJours(auj, 1) + '&preparer=1', onclick: function () { u.pref('prepa_vue', auj); } }, '✨ Dimanche : préparer la semaine qui vient ›'));
    if (jour === auj && !S.table('PERIODES').some(function (p) { return p.concerne !== 'creche' && String(p.au || p.du) >= auj && /vacances/i.test(p.nom || ''); })) App.pages.rentree.vacancesAuto();
    var nbRoutines = App.pages.routines.routines().length;
    zone.appendChild(h('p.pied-accueil', h('a.lien', { href: '#/routines' }, nbRoutines ? '🔁 Mes routines (' + nbRoutines + ')' : '🔁 Créer mes routines (goûter, devoirs, bains…)'), ' · ', h('a.lien', { href: '#/accueil' }, 'Tableau de bord ›')));
  }

  function ligneTrajet(heure, x) {
    var sens = x.sens === 'aller' ? 'emmène' : 'récupère';
    var enfants = T.enumerer((x.personnes || []).map(S.nom));
    var lieu = x.lieu || (x.occ && x.occ.lieu) || x.titre.split(/[ ,(]/)[0];
    return h('a.creneau.creneau-trajet' + (x.qui ? '' : '.libre'), { href: '#/trajets' }, h('span.heure', D.heureLisible(heure)),
      h('span.texte-trajet', '🚗 ', x.qui ? h('b', S.nom(x.qui)) : h('b', 'Qui'), ' ' + sens + ' ' + enfants + (x.qui ? '' : ' ?'), h('span.meta', ' · ' + lieu)));
  }

  function plus(jour, heure, moment, texte) {
    return h('button.inserer', { type: 'button', onclick: function () { ui.ajoutRapide({ date: jour, heure: heure, moment: moment }); } }, h('span', '+'), h('span.meta', texte));
  }

  function ficheAppels(liste) {
    ui.fiche('À appeler, à écrire', function (f) {
      var appels = liste.filter(function (t) { return t.genre === 'appel'; }), mess = liste.filter(function (t) { return t.genre !== 'appel'; });
      return h('div.pile', h('p.aide', 'Tout d\'un coup, dans un moment calme. Le numéro s\'affiche quand le contact est connu.'),
        appels.length ? h('section', h('h3', '📞 Appeler (' + appels.length + ')'), h('div.taches', appels.map(function (t) { return ui.ligneTache(t, { jour: true }); }))) : null,
        mess.length ? h('section', h('h3', '✉️ Écrire (' + mess.length + ')'), h('div.taches', mess.map(function (t) { return ui.ligneTache(t, { jour: true }); }))) : null);
    });
  }

  App.pages.journee = { titre: 'Ma journée', afficher: afficher };
})(window.App);
