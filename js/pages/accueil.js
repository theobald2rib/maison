/* Tableau de bord d'accueil, personnalisable par parent (blocs affichés et ordre). */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;

  var BLOCS = {
    soir: { titre: 'Ce soir, pour demain', rendu: function () { return blocSoir(); } },
    alertes: { titre: 'À ne pas rater', rendu: blocAlertes },
    mes_taches: { titre: 'Mes tâches', rendu: blocMesTaches },
    programme: { titre: 'Aujourd\'hui', rendu: function () { return blocJour(D.aujourdhui()); } },
    demain: { titre: 'Demain', rendu: function () { return blocJour(D.ajouterJours(D.aujourdhui(), 1)); } },
    conduites: { titre: 'Trajets', rendu: blocConduites },
    attribuer: { titre: 'À attribuer', rendu: blocAttribuer },
    menus: { titre: 'Au menu', rendu: blocMenus },
    courses: { titre: 'Courses', rendu: blocCourses },
    equilibre: { titre: 'Répartition de la semaine', rendu: blocEquilibre },
    bientot: { titre: 'À préparer bientôt', rendu: blocBientot }
  };
  var DEFAUT = ['soir', 'mes_taches', 'alertes', 'menus', 'programme', 'attribuer', 'demain', 'conduites', 'bientot', 'courses', 'equilibre'];
  var edition = false;

  function monCompte() {
    var moi = S.moi();
    return S.table('UTILISATEURS').find(function (x) { return x.personne === moi; }) || null;
  }
  function config() {
    var c = monCompte(), v = null;
    try { v = c && c.tableau ? JSON.parse(c.tableau) : null; } catch (e) { v = null; }
    if (!v || !Array.isArray(v.blocs)) v = { blocs: DEFAUT.slice(), masques: ['equilibre'] };   // « Répartition » reste disponible via Modifier la disposition
    if (v.blocs.indexOf('soir') < 0) v.blocs.unshift('soir');
    DEFAUT.forEach(function (b) { if (v.blocs.indexOf(b) < 0) v.blocs.push(b); });
    v.masques = v.masques || [];
    return v;
  }
  function sauver(v, discret) {
    var c = monCompte();
    if (!c) { u.toast('Compte introuvable pour enregistrer la disposition', { erreur: true }); return; }
    S.enregistrer('UTILISATEURS', { email: c.email, tableau: JSON.stringify(v) }, { message: discret ? false : 'Tableau de bord enregistré' });
  }

  function semaine() { var l = D.lundi(D.aujourdhui()); return S.calcul(l, D.ajouterJours(l, 6)); }
  function prochainsJours() { var a = D.aujourdhui(); return S.calcul(a, D.ajouterJours(a, 7)); }

  function afficher(zone) {
    S.assurerTac(D.lundi(D.aujourdhui()), D.ajouterJours(D.aujourdhui(), 10));
    var moi = S.personne(S.moi());
    var v = config();
    var heure = new Date().getHours();
    zone.appendChild(h('div.entete-page.entete-accueil',
      h('div', h('h1', (heure < 12 ? 'Bonjour' : heure < 18 ? 'Bon après-midi' : 'Bonsoir') + (moi ? ' ' + moi.nom : '')), h('p.sous-titre', D.jourLong(D.aujourdhui()).replace(/^./, function (x) { return x.toUpperCase(); }))),
      edition ? h('div.actions-entete', h('button.bouton.principal', { onclick: function () { edition = false; App.app.redessiner(); } }, '✓ Terminé')) : null));
    if (!edition) {
      zone.appendChild(resumeJour());
      zone.appendChild(h('div.actions-rapides',
        rapide('🛒', 'Course', function () { ui.ajoutRapide({ mode: 'course' }); }),
        rapide('✓', 'Tâche', function () { ui.ajoutRapide({ mode: 'tache' }); }),
        rapide('📅', 'Agenda', function () { ui.ajoutRapide({ mode: 'evenement' }); }),
        rapide('⚡', 'Imprévu', function () { ui.imprevu({ date: D.aujourdhui() }); })));
    }
    if (edition) zone.appendChild(h('p.bandeau-edition', 'Glissez les blocs par leur poignée ⠿ pour les ranger. « Masquer » retire un bloc, « Afficher » le remet. Chaque parent a sa disposition.'));
    // Une fois par an : les vacances de l'année suivante ne sont pas encore saisies
    var horizon = D.ajouterJours(D.aujourdhui(), 60);
    if (!edition && !S.table('PERIODES').some(function (x) { return x.au >= horizon; })) {
      App.pages.rentree.vacancesAuto();   // récupération automatique ; le bandeau ne reste que si elle échoue
      if (u.pref('vacances_essai') && u.pref('vacances_essai') < D.aujourdhui()) zone.appendChild(h('a.bandeau-alerte', { href: '#/reglages' }, '📅 Les prochaines vacances scolaires ne sont pas saisies : les importer ›'));
    }
    // Dimanche : le point de la semaine
    if (!edition && D.jourSemaine(D.aujourdhui()) === 7 && u.pref('prepa_vue') !== D.aujourdhui()) {
      zone.appendChild(h('div.bandeau-alerte.rentree',
        h('a', { href: '#/semaine?d=' + D.ajouterJours(D.aujourdhui(), 1) + '&preparer=1', onclick: function () { u.pref('prepa_vue', D.aujourdhui()); } }, '✨ Dimanche : préparer la semaine qui vient (10 minutes) ›'),
        h('button.icone', { 'aria-label': 'Plus tard', title: 'Masquer', onclick: function () { u.pref('prepa_vue', D.aujourdhui()); App.app.redessiner(); } }, '✕')));
    }
    // Chaque rentrée : les enfants grandissent, les horaires changent
    var an = D.aujourdhui().slice(0, 4), md = D.aujourdhui().slice(5);
    if (!edition && md >= '08-20' && md <= '09-20' && u.pref('rentree_vue') !== an) {
      zone.appendChild(h('div.bandeau-alerte.rentree',
        h('a', { href: '#/reglages', onclick: function (e) { e.preventDefault(); App.pages.rentree.assistant(); } }, '🎒 C\'est la rentrée : ouvrir l\'assistant (changements, jours sans classe) ›'),
        h('button.icone', { 'aria-label': 'C\'est fait', title: 'C\'est fait', onclick: function () { u.pref('rentree_vue', an); App.app.redessiner(); } }, '✓')));
    }
    var grille = h('div.grille-blocs' + (edition ? '.edition' : ''));
    v.blocs.filter(function (b) { return BLOCS[b] && (edition || v.masques.indexOf(b) < 0); }).forEach(function (b) {
      var masque = v.masques.indexOf(b) >= 0;
      var contenu = edition && masque ? h('p.calme', 'Bloc masqué.') : BLOCS[b].rendu();
      if (!contenu) return;
      var sec = h('section.bloc.bloc-' + b + (masque ? '.masque' : ''), { 'data-bloc': b },
        h('h2', edition ? h('span.poignee', { title: 'Glisser pour déplacer', 'aria-hidden': 'true' }, '⠿') : null, BLOCS[b].titre,
          edition ? h('span.outils-bloc',
            h('button.icone.petit', { 'aria-label': 'Monter ' + BLOCS[b].titre, onclick: function () { deplacer(b, -1); } }, '↑'),
            h('button.icone.petit', { 'aria-label': 'Descendre ' + BLOCS[b].titre, onclick: function () { deplacer(b, 1); } }, '↓'),
            h('button.bouton.discret.petit-bouton', { onclick: function () { basculer(b); } }, masque ? 'Afficher' : 'Masquer')) : null),
        contenu);
      grille.appendChild(sec);
    });
    zone.appendChild(grille);
    if (!edition) zone.appendChild(h('p.pied-accueil', h('button.lien', { onclick: function () { edition = true; App.app.redessiner(); window.scrollTo(0, 0); } }, '✥ Modifier la disposition')));
    if (edition && window.Sortable) {
      window.Sortable.create(grille, { handle: '.poignee', animation: 160, ghostClass: 'fantome', delay: 0, onEnd: function () {
        var v2 = config();
        var ordre = Array.prototype.map.call(grille.children, function (x) { return x.dataset.bloc; });
        v2.blocs = ordre.concat(v2.blocs.filter(function (b) { return ordre.indexOf(b) < 0; }));
        sauver(v2, true);
      } });
    }
  }

  function deplacer(b, sens) {
    var v = config(), i = v.blocs.indexOf(b), j = i + sens;
    if (j < 0 || j >= v.blocs.length) return;
    v.blocs.splice(j, 0, v.blocs.splice(i, 1)[0]);
    sauver(v, true);
  }
  function basculer(b) {
    var v = config();
    if (v.masques.indexOf(b) >= 0) v.masques = v.masques.filter(function (x) { return x !== b; }); else v.masques.push(b);
    sauver(v, true);
  }

  /** Déplacements et événements à organiser des 30 prochains jours, avec leur avancement. */
  function blocBientot() {
    var auj = D.aujourdhui(), fin = D.ajouterJours(auj, 30), res = [];
    S.table('DEPLACEMENTS').filter(function (x) { return (x.au || x.du) >= auj && x.du <= fin; }).forEach(function (x) {
      var p = App.pages.bagages.progression(x);
      res.push({ date: x.du, el: h('a.ligne-bientot', { href: '#/bagages?id=' + x.id }, h('span', '🧳 ' + x.nom, h('span.meta', ' · ' + D.jourCourt(x.du))), h('span.meta', 'bagages ' + p.faits + '/' + p.total)) });
    });
    S.table('PROJETS').filter(function (x) { return x.actif !== 'non' && x.date >= auj && x.date <= D.ajouterJours(auj, 60); }).forEach(function (x) {
      var p = App.pages.projets.progression(x);
      res.push({ date: x.date, el: h('a.ligne-bientot', { href: '#/projets?id=' + x.id }, h('span', (App.pages.projets.MODELES[x.genre] || { icone: '🎉' }).icone + ' ' + x.nom, h('span.meta', ' · ' + D.jourCourt(x.date))), h('span.meta', p.faits + '/' + p.total + ' étapes')) });
    });
    var r = S.calcul(auj, fin);
    var lies = S.table('DEPLACEMENTS').map(function (x) { return x.ev_ref; });
    r.occurrences.filter(function (o) { return (o.type === 'voyage' || o.type === 'longtrajet') && !o.annule && lies.indexOf(o.ref) < 0; }).forEach(function (o) {
      res.push({ date: o.date, el: h('button.ligne-bientot', { onclick: function () { App.pages.bagages.depuisOccurrence(o); } }, h('span', '🧳 ' + o.titre, h('span.meta', ' · ' + D.jourCourt(o.date))), h('span.lien', 'Préparer les bagages')) });
    });
    if (!res.length) return h('div', h('p.calme', 'Aucun déplacement ni événement à organiser dans le mois.'), h('a.lien', { href: '#/projets' }, 'Organiser un événement'));
    return h('div.liste-bientot', res.sort(function (a, b) { return a.date < b.date ? -1 : 1; }).map(function (x) { return x.el; }));
  }

  function ligneAlerte(a, r) {
    var t = a.tache && r.taches.find(function (x) { return x.id === a.tache; });
    var o = a.ref && r.occurrences.find(function (x) { return x.ref === a.ref; });
    return h('div.alerte.' + a.niveau, { role: 'button', tabindex: 0, onclick: function () {
        if (t) ui.ficheTache(t);
        else if (o) ui.ficheOccurrence(o);
        else if (a.echeance) App.pages.echeances.editer(S.table('ECHEANCES').find(function (e) { return e.id === a.echeance; }));
        else if (a.ouvert) { var x = Moteur.calculer(S.donnees(), D.aujourdhui(), D.aujourdhui()).ouverts.find(function (o) { return o.id === a.ouvert; }); if (x) App.pages.courses.finir(x); }
      } },
      h('span.puce-alerte'), h('span', h('b', a.texte), h('span.meta', a.detail)),
      ['conflit', 'chevauchement', 'absent', 'conduite'].indexOf(a.genre) >= 0 ? h('button.ignorer-alerte', { title: 'Ne plus signaler', onclick: function (e) {
        e.stopPropagation();
        S.enregistrer('OCCURRENCES', { id: 'al' + a.cle.replace(/[^\w]/g, '').slice(-40), ref: 'alerte:' + a.cle, annule: 'oui' }, { message: 'Alerte masquée' });
      } }, 'Ignorer') : null);
  }

  /** Les tâches déjà listées dans « Mes tâches » ne sont pas répétées ailleurs. */
  function dejaDansMesTaches(t) {
    var moi = S.moi();
    return config().masques.indexOf('mes_taches') < 0 && (t.responsable === moi || t.responsable === 'parents');
  }
  var alertesDeployees = false;

  function blocAlertes() {
    var r = prochainsJours(), s = semaine();
    var vues = {}, alertes = s.alertes.concat(r.alertes).filter(function (a) {
      var k = a.genre + (a.tache || a.ref); if (vues[k]) return false; vues[k] = true; return true;
    });
    alertes = alertes.filter(function (a) {
      if (!a.tache) return true;
      var t = r.taches.find(function (x) { return x.id === a.tache; }) || s.taches.find(function (x) { return x.id === a.tache; });
      return !(t && dejaDansMesTaches(t));
    });
    if (!alertes.length) return h('p.calme', 'Rien d\'urgent. 👍');
    var visibles = alertesDeployees ? alertes.slice(0, 12) : alertes.slice(0, 3);
    return h('div.alertes', visibles.map(function (a) {
      var source = r.taches.find(function (x) { return x.id === a.tache; }) || r.occurrences.find(function (x) { return x.ref === a.ref; }) ? r : s;
      return ligneAlerte(a, source);
    }), alertes.length > 3 ? h('button.bouton.discret.voir-plus', { onclick: function () { alertesDeployees = !alertesDeployees; App.app.redessiner(); } },
      alertesDeployees ? 'Réduire' : 'Voir les ' + (alertes.length - 3) + ' autres') : null);
  }

  /** Section dépliable dont l'état (ouvert ou non) est mémorisé : on ne voit le détail que si on le souhaite. */
  function plie(cle, resume, contenu, classe) {
    var etats = u.pref('depliages') || {};
    var d = h('details.plie' + (classe ? '.' + classe : ''), { open: !!etats[cle] }, h('summary', resume), contenu);
    d.addEventListener('toggle', function () {
      var e = u.pref('depliages') || {};
      e[cle] = d.open;
      u.pref('depliages', e);
    });
    return d;
  }

  function blocMesTaches() {
    var auj = D.aujourdhui(), dem = D.ajouterJours(auj, 1), moi = S.moi();
    var r = S.calcul(auj, dem);
    var miennes = r.taches.filter(function (t) { return (t.responsable === moi || t.responsable === 'parents') && (!t.fait || t.date === auj); });
    if (!miennes.length) return h('p.calme', 'Rien pour vous aujourd\'hui et demain.');
    var parJour = {};
    miennes.forEach(function (t) { var k = !t.date ? 'sans' : t.date < auj ? 'retard' : t.date; (parJour[k] = parJour[k] || []).push(t); });
    var res = h('div.plies');
    [['retard', 'En retard'], [auj, 'Aujourd\'hui'], [dem, 'Demain'], ['sans', 'Dès que possible']].forEach(function (k) {
      var l = parJour[k[0]];
      if (!l) return;
      var restantes = l.filter(function (t) { return !t.fait; }).length;
      res.appendChild(plie('mt-' + (k[0] === auj ? 'auj' : k[0] === dem ? 'dem' : k[0]),
        [h('span.titre-plie', k[1]), h('span.compte' + (k[0] === 'retard' ? '.alerte' : ''), restantes + (restantes < l.length ? ' / ' + l.length : ''))],
        h('div.taches', l.map(function (t) { return ui.ligneTache(t); })), k[0] === 'retard' ? 'retard' : ''));
    });
    return res;
  }

  function blocJour(date) {
    var r = S.calcul(date, date);
    var occ = r.occurrences.filter(function (o) { return o.date <= date && o.date_fin >= date; });
    var taches = r.taches.filter(function (t) { return t.date === date && !dejaDansMesTaches(t) && !(t.fait && date < D.aujourdhui()); });
    var ferie = Moteur.ferie(date);
    var bandeauFerie = ferie ? h('p.ferie', '🇫🇷 Férié : ' + ferie + '. Pas d\'école ni de crèche.') : null;
    if (!occ.length && !taches.length) return h('div', bandeauFerie, h('p.calme', 'Journée calme.'));
    var resume = [occ.length ? occ.length + ' événement' + (occ.length > 1 ? 's' : '') : '', taches.length ? taches.length + ' tâche' + (taches.length > 1 ? 's' : '') : ''].filter(Boolean).join(' · ');
    return h('div', bandeauFerie, plie('jour-' + (date === D.aujourdhui() ? 'auj' : 'dem'), resume,
      h('div', occ.length ? h('div.evenements', occ.map(ui.ligneOccurrence)) : null,
        taches.length ? h('div.taches', taches.map(function (t) { return ui.ligneTache(t); })) : null)));
  }

  function rapide(icone, nom, fn) { return h('button.rapide', { type: 'button', onclick: fn }, h('span.ic', icone), h('span', nom)); }

  /** Une phrase qui dit où on en est, pour ne pas avoir à lire tout l'écran. */
  function resumeJour() {
    var auj = D.aujourdhui(), dem = D.ajouterJours(auj, 1), moi = S.moi(), r = S.calcul(auj, dem);
    var miennes = r.taches.filter(function (t) { return t.responsable === moi || t.responsable === 'parents'; });
    var reste = miennes.filter(function (t) { return !t.fait && t.date && t.date <= auj; });
    var retard = reste.filter(function (t) { return t.date < auj; }).length;
    var faites = miennes.filter(function (t) { return t.fait && t.date === auj; }).length;
    var libres = r.taches.filter(function (t) { return !t.fait && !t.responsable && t.date && t.date <= dem; }).length;
    var hm = ('0' + new Date().getHours()).slice(-2) + ':' + ('0' + new Date().getMinutes()).slice(-2);
    var prochain = r.occurrences.filter(function (o) { return o.source !== 'activite' && !o.journee && o.debut && ((o.date === auj && o.debut > hm) || o.date === dem); })
      .sort(function (a, b) { return (a.date + a.debut) < (b.date + b.debut) ? -1 : 1; })[0];
    var sansConducteur = r.trajets.filter(function (x) { return !x.qui && ((x.date === auj && x.heure > hm) || x.date === dem); }).length;
    var lignes = [];
    lignes.push(h('p.resume-phrase', reste.length
      ? [h('b', reste.length + ' chose' + (reste.length > 1 ? 's' : '') + ' à faire'), ' pour vous aujourd\'hui' + (retard ? ', dont ' + retard + ' en retard' : '') + (faites ? ' · ' + faites + ' déjà faite' + (faites > 1 ? 's' : '') : '') + '.']
      : [h('b', faites ? 'Tout est fait pour aujourd\'hui 🎉' : 'Rien à faire pour vous aujourd\'hui 🌿')]));
    if (prochain) lignes.push(h('p.resume-ligne', '📅 ', h('b', (prochain.date === auj ? 'Tout à l\'heure' : 'Demain') + ' à ' + D.heureLisible(prochain.debut)), ' : ' + prochain.titre));
    if (sansConducteur) lignes.push(h('a.resume-ligne.attention', { href: '#/trajets' }, '🚗 ' + sansConducteur + ' trajet' + (sansConducteur > 1 ? 's' : '') + ' sans conducteur d\'ici demain ›'));
    if (libres) lignes.push(h('a.resume-ligne', { href: '#/taches' }, '🙋 ' + libres + ' tâche' + (libres > 1 ? 's' : '') + ' à attribuer ›'));
    var total = reste.length + faites;
    return h('section.resume-accueil', total ? h('div.jauge', { 'aria-hidden': 'true' }, h('span', { style: { width: Math.round(100 * faites / total) + '%' } })) : null, lignes);
  }

  /** Le soir (à partir de 17 h) : ce qu'il reste à faire ce soir et ce qui attend demain, d'un seul regard. */
  function blocSoir(force) {
    if (force !== true && new Date().getHours() < 17 && !edition && !u.pref('soir_toujours')) return null;
    var auj = D.aujourdhui(), dem = D.ajouterJours(auj, 1), r = S.calcul(auj, dem);
    var ceSoir = r.taches.filter(function (t) { return t.date === auj && !t.fait; });
    var occ = r.occurrences.filter(function (o) { return o.date <= dem && o.date_fin >= dem && o.source !== 'activite'; });
    var trajetsLibres = r.trajets.filter(function (x) { return x.date === dem && !Moteur.individus(x.qui, S.donnees()).length; });
    var res = h('div.soir');
    var ferie = Moteur.ferie(dem);
    if (ferie) res.appendChild(h('p.ferie', '🇫🇷 Demain est férié : ' + ferie + '.'));
    // Les miennes, celles à deux et celles à attribuer ; celles de l'autre tiennent sur une ligne repliée
    var moi = S.moi();
    var miennes = ceSoir.filter(function (t) { return !t.responsable || t.responsable === moi || t.responsable === 'parents'; });
    var autres = ceSoir.filter(function (t) { return miennes.indexOf(t) < 0; });
    res.appendChild(h('h3', miennes.length ? 'À faire ce soir' : 'Ce soir : rien pour vous 👍'));
    if (miennes.length) res.appendChild(h('div.taches', miennes.map(function (t) { return ui.ligneTache(t); })));
    var parQui = {};
    autres.forEach(function (t) { (parQui[t.responsable] = parQui[t.responsable] || []).push(t); });
    Object.keys(parQui).forEach(function (q) {
      var l = parQui[q];
      res.appendChild(h('details.taches-autre', h('summary', ui.pastille(q), ' ', S.nom(q) + ' s\'occupe de ' + l.length + ' tâche' + (l.length > 1 ? 's' : ''), h('span.chevron', '▾')),
        h('div.taches', l.map(function (t) { return ui.ligneTache(t); }))));
    });
    res.appendChild(h('h3', 'Demain, ' + D.jourLong(dem)));
    res.appendChild(App.pages.petits.blocMeteo(dem));
    if (occ.length) res.appendChild(h('div.evenements', occ.map(ui.ligneOccurrence)));
    else res.appendChild(h('p.calme', 'Rien de particulier, une journée habituelle.'));
    if (trajetsLibres.length) res.appendChild(h('a.bandeau-alerte', { href: '#/trajets' }, '🚗 ' + trajetsLibres.length + ' trajet' + (trajetsLibres.length > 1 ? 's' : '') + ' de demain sans conducteur ›'));
    var midi = App.pages.menus.texteRepas(dem, 'midi', false), soir = App.pages.menus.texteRepas(dem, 'soir', false);
    var pn = Moteur.repasPeriode(S.donnees(), dem, dem)[dem].midi.filter(function (x) { return x.lieu === 'piquenique'; });
    if (pn.length) res.appendChild(h('p.indice-repas', '🧺 Pique-nique à préparer : ' + pn.map(function (x) { return x.nom; }).join(', ')));
    if (midi || soir) res.appendChild(h('p.meta', '🍽 Demain : ' + [midi ? 'midi, ' + midi : '', soir ? 'soir, ' + soir : ''].filter(Boolean).join(' · ')));
    else res.appendChild(h('a.lien', { href: '#/menus' }, 'Pas de menu pour demain : en choisir un ›'));
    return res;
  }

  /** Trajets des prochains jours : qui emmène et qui récupère, réglable d'un geste. */
  function blocConduites() {
    var auj = D.aujourdhui(), r = S.calcul(auj, D.ajouterJours(auj, 6));
    var maintenant = new Date(), hm = ('0' + maintenant.getHours()).slice(-2) + ':' + ('0' + maintenant.getMinutes()).slice(-2);
    var liste = r.trajets.filter(function (x) { return !(x.date === auj && x.heure < hm); }).slice(0, 6);
    if (!liste.length) return h('p.calme', 'Aucun trajet prévu.');
    var res = h('div.trajets'), jour = '';
    liste.forEach(function (x) {
      if (x.date !== jour) { jour = x.date; res.appendChild(h('h3', x.date === auj ? 'Aujourd\'hui' : x.date === D.ajouterJours(auj, 1) ? 'Demain' : D.jourLong(x.date))); }
      res.appendChild(h('div.trajet' + (x.qui ? '' : '.manque'),
        h('span.heure', D.heureLisible(x.heure)),
        h('div', { onclick: function () { ui.ficheOccurrence(x.occ); } }, h('div', (x.sens === 'aller' ? 'Emmener ' : 'Récupérer ') + T.enumerer(x.personnes.map(S.nom))), h('div.meta', x.titre + (x.lieu ? ', ' + x.lieu : ''))),
        ui.boutonsTrajet(x)));
    });
    res.appendChild(h('a.bouton.discret.voir-plus', { href: '#/trajets' }, 'Tous les trajets de la semaine ›'));
    var sans = liste.filter(function (x) { return !x.qui; }).length;
    return plie('trajets', [h('span.titre-plie', liste.length + ' prochain' + (liste.length > 1 ? 's' : '') + ' trajet' + (liste.length > 1 ? 's' : '')),
      sans ? h('span.compte.alerte', sans + ' sans personne') : h('span.compte', 'tout est attribué')], res);
  }
  function individus(ids) { return Moteur.individus(ids, S.donnees()); }

  function blocAttribuer() {
    var r = semaine();
    var libres = r.taches.filter(function (t) { return !t.responsable && !t.fait && (!t.date || t.date >= r.aujourdhui); });
    if (!libres.length) return h('p.calme', 'Tout est attribué cette semaine.');
    return h('div.attribuer', libres.slice(0, 10).map(function (t) {
      return h('div.a-attribuer', h('div', { onclick: function () { ui.ficheTache(t); } }, h('div', t.titre), h('div.meta', t.date ? D.jourCourt(t.date) : 'dès que possible')),
        h('div.boutons-conducteur', S.parents().map(function (p) {
          return h('button.puce', { style: { '--c': p.couleur }, onclick: function () { S.marquer(t, { responsable: p.id }, { message: 'Confié à ' + p.nom }); } }, p.nom);
        })));
    }), libres.length > 10 ? h('p.aide', '… et ' + (libres.length - 10) + ' autres dans Semaine.') : null);
  }

  function blocMenus() {
    var auj = D.aujourdhui(), dem = D.ajouterJours(auj, 1);
    function plat(d, r) { return App.pages.menus.texteRepas(d, r, false); }
    var lignes = [[auj, 'midi'], [auj, 'soir'], [dem, 'midi'], [dem, 'soir']].filter(function (x) { return plat(x[0], x[1]); });
    var presences = Moteur.repasPeriode(S.donnees(), auj, dem);
    var piqueniques = [auj, dem].reduce(function (acc, d) {
      return acc.concat(presences[d].midi.filter(function (p) { return p.lieu === 'piquenique'; }).map(function (p) { return '🧺 ' + p.nom + ' : pique-nique ' + (d === auj ? 'aujourd\'hui' : 'demain'); }));
    }, []);
    if (!lignes.length && !piqueniques.length) return h('div', h('p.calme', 'Pas de menu prévu.'), h('a.lien', { href: '#/menus' }, 'Préparer les menus'));
    return h('div.menus-court', piqueniques.map(function (t) { return h('p.indice-repas', t); }), lignes.map(function (x) {
      return h('div.menu-court', h('span.meta', (x[0] === auj ? 'Aujourd\'hui' : 'Demain') + ' ' + x[1]), h('span', plat(x[0], x[1])));
    }), h('a.lien', { href: '#/menus' }, 'Tous les menus'));
  }

  function blocCourses() {
    var restants = S.table('COURSES').filter(function (c) { return !T.oui(c.achete); });
    var urgents = restants.filter(function (c) { return c.urgence === 'urgent'; });
    var bientot = App.pages.courses.aRacheter();
    var champ = ui.entree({ placeholder: 'Ajouter un article…', list: 'articles-connus' });
    var form = h('form.ajout-court', { onsubmit: function (e) { e.preventDefault(); if (App.pages.courses.ajouter(champ.value)) champ.value = ''; } },
      champ, h('button.bouton', { type: 'submit' }, '+'));
    return h('div', form, App.pages.courses.listeConnue(),
      urgents.length ? h('p.urgent-texte', '🔥 Urgent : ' + urgents.map(function (c) { return c.article; }).join(', ')) : null,
      bientot.length ? h('p.meta', '⏰ À racheter bientôt : ' + bientot.slice(0, 5).map(function (x) { return x.p.nom; }).join(', ')) : null,
      h('p', restants.length ? restants.length + ' article' + (restants.length > 1 ? 's' : '') + ' à acheter : ' + restants.slice(0, 6).map(function (c) { return c.article; }).join(', ') + (restants.length > 6 ? '…' : '') : 'Liste vide.'),
      h('a.lien', { href: '#/courses' }, 'Ouvrir la liste'));
  }

  function blocEquilibre() {
    var r = semaine();
    var res = h('div.equilibre');
    var parents = S.parents();
    var total = r.taches.length || 1;
    parents.concat([{ id: 'parents', nom: 'Les deux', couleur: '#888' }, { id: '', nom: 'À attribuer', couleur: '#ccc' }]).forEach(function (p) {
      var siennes = r.taches.filter(function (t) { return (t.responsable || '') === p.id; });
      if (!siennes.length && p.id === 'parents') return;
      var faites = siennes.filter(function (t) { return t.fait; }).length;
      res.appendChild(h('div.barre-equilibre',
        h('span.nom', p.nom), h('span.jauge', h('span', { style: { width: (siennes.length / total * 100) + '%', background: p.couleur } })),
        h('span.meta', siennes.length + ' tâche' + (siennes.length > 1 ? 's' : '') + (siennes.length ? ', ' + faites + ' faite' + (faites > 1 ? 's' : '') : ''))));
    });
    res.appendChild(h('p.aide', 'Pour suivre, pas pour compter les points. Les responsables se règlent par domaine dans Plus › Responsabilités.'));
    return res;
  }

  function personnaliser() {
    var v = config();
    ui.fiche('Mon tableau de bord', function (f) {
      var c = h('div.pile');
      c.appendChild(h('p.aide', 'Choisissez les blocs à afficher et leur ordre. Chaque parent a le sien.'));
      var lst = h('div.liste-blocs');
      function dessiner() {
        u.vider(lst);
        v.blocs.forEach(function (b, i) {
          if (!BLOCS[b]) return;
          var visible = v.masques.indexOf(b) < 0;
          lst.appendChild(h('div.ligne-bloc',
            h('label.case', h('input', { type: 'checkbox', checked: visible, onchange: function () {
              if (visible) v.masques.push(b); else v.masques = v.masques.filter(function (x) { return x !== b; });
              dessiner();
            } }), ' ' + BLOCS[b].titre),
            h('span', h('button.icone', { disabled: i === 0, 'aria-label': 'Monter', onclick: function () { v.blocs.splice(i - 1, 0, v.blocs.splice(i, 1)[0]); dessiner(); } }, '↑'),
              h('button.icone', { disabled: i === v.blocs.length - 1, 'aria-label': 'Descendre', onclick: function () { v.blocs.splice(i + 1, 0, v.blocs.splice(i, 1)[0]); dessiner(); } }, '↓'))));
        });
      }
      dessiner();
      c.appendChild(lst);
      c.appendChild(h('div.actions',
        h('button.bouton', { onclick: function () { v = { blocs: DEFAUT.slice(), masques: [], guide: v.guide }; dessiner(); } }, 'Disposition par défaut'),
        h('button.bouton.principal', { onclick: function () { sauver(v); f.fermer(); } }, 'Enregistrer')));
      return c;
    });
  }

  App.pages = App.pages || {};
  App.pages.accueil = { titre: 'Tableau de bord', parent: 'plus', afficher: afficher, blocSoir: blocSoir };
})(window.App);

/* Page « Ce soir, pour demain » (raccourci du téléphone) */
(function (App) {
  'use strict';
  var h = App.u.h;
  App.pages.soir = { parent: 'journee', afficher: function (zone) {
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Ce soir, pour demain'), h('p.sous-titre', 'À faire ce soir et programme de demain'))));
    zone.appendChild(h('section.bloc', App.pages.accueil.blocSoir(true)));
    zone.appendChild(h('p.pied-accueil', h('a.lien', { href: '#/semaine' }, 'Voir toute la semaine ›')));
  } };
})(window.App);

/* Raccourcis du téléphone : #/ajout?mode=course, #/ajout?mode=tache&dicter=1, #/imprevu */
(function (App) {
  'use strict';
  function ouvrir(fn) { return { parent: 'journee', afficher: function (zone, params) {
    App.pages.journee.afficher(zone, {});
    setTimeout(function () { history.replaceState(null, '', '#/journee'); fn(params || {}); }, 80);
  } }; }
  App.pages.ajout = ouvrir(function (p) { App.ui.ajoutRapide({ mode: ['note', 'course', 'tache', 'evenement'].indexOf(p.mode) >= 0 ? p.mode : 'note', dicter: !!p.dicter }); });
  App.pages.imprevu = ouvrir(function () { App.ui.imprevu({ date: App.u.D.aujourdhui() }); });
})(window.App);
