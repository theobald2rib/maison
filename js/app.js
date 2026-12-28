/* Démarrage, connexion, navigation, thème, raccourcis. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, S = App.store, CONFIG = window.CONFIG || {};
  var ONGLETS = [['journee', '☀️', 'Ma journée'], ['semaine', '📅', 'Semaine'], ['taches', '✅', 'Tâches'], ['courses', '🛒', 'Courses'], ['menus', '🍽', 'Menus'], ['plus', '☰', 'Plus']];
  var racine, zonePage, nav, indicateur, choixMoi = null, pageCourante = null, paramsCourants = {};

  function appliquerTheme() {
    var t = u.pref('theme') || 'auto';
    document.documentElement.setAttribute('data-theme', t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : (t === 'sombre' ? 'dark' : 'light'));
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.setAttribute('content', document.documentElement.getAttribute('data-theme') === 'dark' ? '#1b1a17' : '#2e6b5e');
  }

  function iconeTheme() { var t = u.pref('theme') || 'auto'; return t === 'sombre' ? '🌙' : t === 'clair' ? '☀️' : '🌗'; }
  function basculerTheme(e) {
    var t = u.pref('theme') || 'auto';
    var suivant = t === 'auto' ? 'sombre' : t === 'sombre' ? 'clair' : 'auto';
    u.pref('theme', suivant); appliquerTheme();
    if (e && e.currentTarget) e.currentTarget.textContent = iconeTheme();
    u.toast('Thème : ' + (suivant === 'auto' ? 'automatique (celui du téléphone)' : suivant), { duree: 1500 });
  }

  function route() {
    var hash = location.hash.replace(/^#\/?/, '') || 'journee';
    var p = hash.split('?'), params = {};
    (p[1] || '').split('&').forEach(function (kv) { var x = kv.split('='); if (x[0]) params[x[0]] = decodeURIComponent(x[1] || ''); });
    return { page: App.pages[p[0]] && App.pages[p[0]].afficher ? p[0] : 'journee', params: params };
  }

  function afficherPage(garderPosition) {
    var r = route();
    var changement = r.page !== pageCourante || JSON.stringify(r.params) !== JSON.stringify(paramsCourants);
    pageCourante = r.page; paramsCourants = r.params;
    var page = App.pages[r.page];
    var y = garderPosition && !changement ? window.scrollY : 0;
    var actif = document.activeElement, cleFocus = null, sel = null;
    if (actif && zonePage.contains(actif) && actif.matches('input,textarea,select')) {
      cleFocus = actif.getAttribute('aria-label') || actif.getAttribute('placeholder') || actif.name;
      try { sel = [actif.selectionStart, actif.selectionEnd]; } catch (e) { sel = null; }
    }
    u.vider(zonePage);
    if (!S.etat.pret) { zonePage.appendChild(h('p.calme.chargement', 'Chargement…')); return; }
    try { page.afficher(zonePage, r.params); }
    catch (e) { console.error(e); zonePage.appendChild(h('p.calme', 'Erreur d\'affichage : ' + e.message)); }
    var onglet = page.parent || r.page;
    Array.prototype.forEach.call(nav.querySelectorAll('a'), function (a) { a.classList.toggle('actif', a.dataset.page === onglet); });
    document.title = 'Organisation';
    window.scrollTo(0, y);
    if (cleFocus && !changement) {
      var cible = Array.prototype.find.call(zonePage.querySelectorAll('input,textarea,select'), function (x) {
        return (x.getAttribute('aria-label') || x.getAttribute('placeholder') || x.name) === cleFocus;
      });
      if (cible) { cible.focus(); try { if (sel) cible.setSelectionRange(sel[0], sel[1]); } catch (e) { /* champ sans sélection */ } }
    }
  }

  var redessinPrevu = false;
  function redessiner() {
    if (redessinPrevu) return;
    redessinPrevu = true;
    requestAnimationFrame(function () {
      redessinPrevu = false;
      var page = App.pages[pageCourante];
      if (page && page.statique && S.etat.pret && zonePage.childNodes.length) return;
      afficherPage(true);
      majIndicateur();
    });
  }

  function majChoixMoi() {
    if (!choixMoi) return;
    var parents = S.parents();
    if (choixMoi.options.length === parents.length && Array.prototype.every.call(choixMoi.options, function (o, i) { return o.textContent === parents[i].nom; })) return;
    u.vider(choixMoi);
    parents.forEach(function (p) { choixMoi.appendChild(h('option', { value: p.id, selected: S.moi() === p.id ? 'selected' : null }, p.nom)); });
  }

  function majIndicateur() {
    majChoixMoi();
    if (!indicateur) return;
    var n = S.attente();
    indicateur.className = 'synchro' + (n ? (navigator.onLine ? ' envoi' : ' horsligne') : '');
    indicateur.title = n ? n + ' modification(s) en attente d\'envoi' : 'À jour';
    indicateur.textContent = n ? (navigator.onLine ? '⟳' : '⚠') : '';
  }

  function construire() {
    racine = document.getElementById('app');
    u.vider(racine);
    indicateur = h('span.synchro');
    var entete = h('header.entete',
      h('a.marque', { href: '#/accueil' }, h('span.logo', '🏡'), h('span', 'Organisation')),
      indicateur,
      App.api.demo() ? h('div.demo', h('span.badge', 'Démo'), h('label', h('span.je-suis', 'Je suis '), choixMoi = h('select', { 'aria-label': 'Je suis', onchange: function (e) { u.pref('moi', e.target.value); S.notifier(); } }))) : null,
      h('button.icone.theme-btn', { 'aria-label': 'Changer de thème (clair, sombre, automatique)', title: 'Thème', onclick: basculerTheme }, iconeTheme()),
      h('button.icone.aide-btn', { 'aria-label': 'Aide et raccourcis', onclick: aide }, '?'));
    nav = h('nav.onglets', ONGLETS.map(function (o) {
      return h('a', { href: '#/' + o[0], 'data-page': o[0] }, h('span.ic', o[1]), h('span', o[2]));
    }));
    zonePage = h('main.page');
    var fab = h('button.fab', { 'aria-label': 'Ajouter', onclick: function () { App.ui.ajoutRapide({}); } }, '+');
    racine.appendChild(entete);
    racine.appendChild(nav);
    racine.appendChild(zonePage);
    racine.appendChild(fab);
  }

  function aide() {
    App.ui.fiche('Aide', h('div.pile',
      h('p', h('b', '+ '), 'ajoute un événement, une tâche ou une course. Écrivez naturellement : « Dentiste Paul jeudi 17h », la date, l\'heure, la personne et le type sont reconnus.'),
      h('p', 'Cochez une tâche n\'importe où : elle est cochée partout, et chez l\'autre parent. Touchez la pastille à droite d\'une tâche pour la confier à quelqu\'un.'),
      h('p', 'Après chaque action, « Annuler » apparaît quelques secondes en bas de l\'écran.'),
      h('h3', 'Raccourcis clavier'),
      h('ul.liste-simple', h('li', 'n : ajouter'), h('li', 'a : accueil · s : semaine · t : tâches · c : courses · m : menus'), h('li', '? : cette aide'), h('li', 'Échap : fermer')),
      h('a.bouton', { href: '#/guide' }, 'Mise en route')));
  }

  /* ---------- Connexion ---------- */

  function ecranConnexion(message) {
    App.ui.toutFermer();   // une fiche ouverte ne doit pas masquer le bouton
    u.vider(racine = document.getElementById('app'));
    var bouton = h('div#bouton-google');
    racine.appendChild(h('div.connexion', h('div.logo-grand', '🏡'), h('h1', 'Organisation'),
      message ? h('p.erreur-texte', message) : h('p.sous-titre', 'Connectez-vous avec votre compte Google.'), bouton,
      h('p.aide', 'Une seule fois par appareil : la connexion reste active 30 jours, et repart à chaque utilisation.')));
    var s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = function () {
      google.accounts.id.initialize({ client_id: CONFIG.CLIENT_ID, auto_select: true, use_fedcm_for_prompt: true, callback: function (rep) {
        App.api.appel('Session_ouvrir', { jeton: rep.credential, appareil: navigator.userAgent.replace(/.*\(([^)]*)\).*/, '$1') }).then(function (r) {
          var autre = u.pref('dernier_compte') && u.pref('dernier_compte') !== r.utilisateur.email;
          u.pref('session', r.session); u.pref('utilisateur', r.utilisateur); u.pref('dernier_compte', r.utilisateur.email);
          // Autre compte sur le même appareil : on n'hérite ni de sa copie locale ni de ses envois
          Promise.resolve(autre ? Promise.all([u.ecrireLocal('copie', null), u.ecrireLocal('file', [])]) : null).then(function () { location.reload(); });
        }, function (e) { ecranConnexion(e.message); });
      } });
      google.accounts.id.renderButton(bouton, { theme: 'outline', size: 'large', text: 'signin_with', locale: 'fr' });
      google.accounts.id.prompt();   // reconnexion en un geste (ou automatique) si le compte est déjà connu
    };
    document.head.appendChild(s);
  }

  function deconnecter(message) {
    // Session déjà refusée par le serveur (message présent) : rien à fermer, sinon on tournerait en rond
    if (!App.api.demo() && !message && u.pref('session')) App.api.appel('Session_fermer').catch(function () {});
    u.pref('session', null); u.pref('utilisateur', null);
    ecranConnexion(message || 'Vous êtes déconnecté.');
  }

  function lancer() {
    construire();
    S.ecouter(redessiner);
    window.addEventListener('hashchange', function () { afficherPage(false); });
    window.addEventListener('online', majIndicateur);
    window.addEventListener('offline', majIndicateur);
    afficherPage(false);
    S.demarrer().then(function () { majIndicateur(); if (/partage=1/.test(location.search)) App.pages.petits.lirePartage(); else setTimeout(App.pages.guide.bienvenue, 400); }, function (e) {
      zonePage.appendChild(h('p.calme', 'Impossible de charger les données : ' + e.message));
    });
    document.addEventListener('keydown', function (e) {
      if (e.target.matches && e.target.matches('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains('fiche-ouverte')) return;
      var cible = { a: '#/accueil', s: '#/semaine', t: '#/taches', c: '#/courses', m: '#/menus' }[e.key];
      if (cible) { location.hash = cible; e.preventDefault(); }
      else if (e.key === 'n') { App.ui.ajoutRapide({}); e.preventDefault(); }
      else if (e.key === '?') { aide(); e.preventDefault(); }
    });
  }

  function demarrer() {
    appliquerTheme();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', appliquerTheme);
    if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.APERCU) navigator.serviceWorker.register('sw.js').catch(function () {});
    if (App.api.demo() && !App.demo) {   // site publié, pas encore relié au serveur
      document.getElementById('app').appendChild(h('div.connexion', h('div.logo-grand', '🏡'), h('h1', 'Organisation'), h('p.sous-titre', 'Site en ligne. Il reste à renseigner config.js.'))); return;
    }
    if (App.api.demo()) { lancer(); return; }
    var session = u.pref('session');
    if (!session) { ecranConnexion(); return; }
    S.etat.utilisateur = u.pref('utilisateur');
    lancer();
  }

  App.app = { redessiner: redessiner, deconnecter: deconnecter, appliquerTheme: appliquerTheme };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})(window.App);
