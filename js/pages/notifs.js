/* Notifications : réglages de CE téléphone, pour la personne connectée. Désactivées tant qu'on ne les demande pas. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, S = App.store, ui = App.ui;
  var CHOIX = [['trajets', '🚗 « Tu l\'emmènes ? »', 'La veille au soir, pour chaque trajet de demain que personne ne fait. On répond d\'un geste.'],
    ['coup', '🤝 Un coup de main', 'Quand la journée de l\'autre est vraiment chargée : une chose précise à lui prendre. Deux fois par semaine au plus.'],
    ['pensee', '💌 Petites pensées', 'Quand l\'autre vous en envoie une. Son contenu ne s\'affiche pas sur l\'écran verrouillé.'],
    ['dates', '💑 Nos dates', 'Trois semaines puis une semaine avant, avec vos idées « à deux ».']];

  function etat() { return u.pref('notif') || null; }   // { secret, prefs }
  function prefs() { var e = etat(); return Object.assign({}, Moteur.NOTIF_DEFAUT, (e && e.prefs) || u.pref('notif_prefs') || {}); }
  function possible() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function cleBinaire(b64) {
    var s = atob((b64 + '==='.slice((b64.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/')), r = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) r[i] = s.charCodeAt(i);
    return r;
  }

  function activer() {
    var p = prefs();
    if (App.api.demo()) { u.pref('notif', { secret: 'demo', prefs: p }); u.toast('Activées (démonstration : rien ne sera envoyé)'); return Promise.resolve(); }
    return Notification.requestPermission().then(function (ok) {
      if (ok !== 'granted') throw new Error('Notifications refusées par le téléphone. À autoriser dans les réglages de Chrome.');
      return Promise.all([navigator.serviceWorker.ready, App.api.appel('Notif_cle')]);
    }).then(function (x) {
      return x[0].pushManager.getSubscription().then(function (deja) { return deja ? deja.unsubscribe() : null; }).then(function () {
        return x[0].pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleBinaire(x[1].cle) });
      });
    }).then(function (abo) {
      return App.api.appel('Notif_abonner', { endpoint: abo.endpoint, prefs: p });
    }).then(function (r) {
      u.pref('notif', { secret: r.secret, prefs: p });
      // Le service worker n'a pas accès à la session : il garde la clé de l'appareil dans son propre espace
      return caches.open('notifications').then(function (c) { return c.put('reglages', new Response(JSON.stringify({ api: window.CONFIG.API_URL, secret: r.secret }))); });
    }).then(function () { u.toast('Notifications activées sur ce téléphone'); });
  }

  function desactiver() {
    var e = etat();
    u.pref('notif', null);
    if (App.api.demo()) { u.toast('Notifications désactivées'); return Promise.resolve(); }
    return Promise.all([
      e ? App.api.appel('Notif_desabonner', { secret: e.secret }).catch(function () {}) : null,
      navigator.serviceWorker.getRegistration().then(function (r) { return r && r.pushManager.getSubscription(); }).then(function (a) { return a && a.unsubscribe(); }).catch(function () {}),
      caches.delete('notifications')
    ]).then(function () { u.toast('Notifications désactivées'); });
  }

  function enregistrerPrefs(p) {
    u.pref('notif_prefs', p);
    var e = etat();
    if (!e) return;
    e.prefs = p; u.pref('notif', e);
    if (!App.api.demo()) App.api.appel('Notif_regler', { secret: e.secret, prefs: p }).catch(function (x) { u.toast('Réglage non envoyé : ' + x.message, { erreur: true }); });
  }

  /** Ce que la personne recevrait aujourd'hui, pour juger avant d'activer. */
  function exemple() {
    var p = prefs(), auj = D.aujourdhui(), hs = +p.heure, d = S.donnees(), l = [];
    [hs - 1, hs].forEach(function (x) { l = l.concat(Moteur.notifications(d, S.moi(), auj, x, p, {})); });
    ui.fiche('Aujourd\'hui, vous auriez reçu', function () {
      function carte(n) { return h('div.notif-exemple', h('b', n.titre), h('div', n.texte), n.actions.length ? h('div.notif-actions', n.actions.map(function (a) { return h('span', a[1]); })) : null); }
      return h('div.pile', l.length ? l.map(carte) : [h('p.calme', 'Rien : pas de trajet oublié, pas de journée trop lourde. On ne dérange que s\'il y a une raison.'),
        h('h3', 'À quoi ça ressemble'), carte({ titre: 'Dentiste, demain à 17 h', texte: 'Tu emmènes Jeanne ?', actions: [['oui', 'Je m\'en charge'], ['non', 'Je ne peux pas']] })]);
    });
  }

  function bloc() {
    var b = h('section.bloc.bloc-notifs');
    function dessiner() {
      u.vider(b);
      var actif = !!etat(), p = prefs();
      b.appendChild(h('h2', '🔔 Notifications sur ce téléphone'));
      b.appendChild(h('p.aide', 'Pour ' + S.nom(S.moi()) + ', sur cet appareil seulement. Coupées par défaut : l\'autre parent ne reçoit rien tant qu\'il ne les active pas chez lui.'));
      if (!App.api.demo() && !possible()) { b.appendChild(h('p', 'Ce navigateur ne les permet pas. Ouvrez l\'application installée depuis Chrome sur Android.')); return; }
      var inter = h('input', { type: 'checkbox', role: 'switch', checked: actif, onchange: function (e) {
        e.target.disabled = true;
        (e.target.checked ? activer() : desactiver()).catch(function (x) { u.toast(x.message, { erreur: true, duree: 5000 }); }).then(dessiner);
      } });
      b.appendChild(h('label.case.notif-inter', inter, h('b', actif ? ' Activées' : ' Désactivées')));
      if (actif) {
        CHOIX.forEach(function (c) {
          b.appendChild(h('label.routine-sug', h('input', { type: 'checkbox', checked: !!p[c[0]], onchange: function (e) { p[c[0]] = e.target.checked ? 'oui' : ''; enregistrerPrefs(p); } }), h('span', h('b', c[1]), h('div.meta', c[2]))));
        });
        var heure = ui.liste([16, 17, 18, 19, 20, 21].map(function (x) { return [String(x), 'Vers ' + x + ' h']; }), String(p.heure));
        heure.addEventListener('change', function () { p.heure = heure.value; enregistrerPrefs(p); });
        b.appendChild(ui.champ('À quelle heure', heure, 'Dans l\'heure qui suit, pas à la minute près. Le coup de main arrive une heure plus tôt.'));
        var reg = S.table('REGLAGES').find(function (x) { return x.id === 'dates_couple'; });
        var dates = h('textarea', { rows: 2, placeholder: '12/05 Anniversaire de mariage' }); dates.value = (reg && reg.valeur) || '';
        dates.addEventListener('change', function () {
          var lus = Moteur.lireDatesCouple(dates.value).length, lignes = dates.value.split('\n').filter(function (l) { return l.trim(); }).length;
          S.enregistrer('REGLAGES', { id: 'dates_couple', valeur: dates.value.trim() }, { message: false });
          u.toast(lus === lignes ? 'Dates enregistrées' : 'Date non comprise, écrivez par exemple « 12/05 Anniversaire »', { erreur: lus !== lignes });
        });
        b.appendChild(ui.champ('Nos dates (une par ligne)', dates));
      }
      if (actif) b.appendChild(h('p.aide', 'Pour recevoir un bilan, réglez-le dans « Mes bilans et rappels ».'));
      b.appendChild(h('div.actions', h('button.bouton.discret', { type: 'button', onclick: exemple }, 'Voir ce que je recevrais aujourd\'hui'),
        actif && !App.api.demo() ? h('button.bouton.discret', { type: 'button', onclick: function () {
          App.api.appel('Notif_essai', { secret: etat().secret }).then(function (r) { u.toast(r.ok ? 'Envoyée, elle arrive' : 'Le téléphone ne répond pas : désactivez puis réactivez', { erreur: !r.ok }); }, function (x) { u.toast(x.message, { erreur: true }); });
        } }, 'M\'envoyer un essai') : null));
    }
    dessiner();
    return b;
  }

  App.pages.notifs = { bloc: bloc };
})(window.App);
