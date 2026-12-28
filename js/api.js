/* Appels au serveur Apps Script (ou au serveur de démonstration si API_URL est vide). */
(function (App) {
  'use strict';
  var CONFIG = window.CONFIG || {};

  function demo() { return !CONFIG.API_URL; }

  function appel(action, data) {
    if (demo()) return App.demo.appel(action, data);
    if (!navigator.onLine) return Promise.reject(Object.assign(new Error('Hors connexion'), { code: 'RESEAU' }));
    return fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: action, data: data || {}, session: App.u.pref('session') }),
      redirect: 'follow'
    }).then(function (r) { return r.json(); }).catch(function () {   // réseau coupé, ou page d'erreur de Google à la place de la réponse
      throw Object.assign(new Error('Serveur injoignable'), { code: 'RESEAU' });
    }).then(function (rep) {
      if (rep.success) return rep.data;
      var e = new Error(rep.error && rep.error.message || 'Erreur');
      e.code = rep.error && rep.error.code;
      if (e.code === 'SESSION' && App.app) App.app.deconnecter(e.message);
      throw e;
    });
  }

  App.api = { appel: appel, demo: demo };
})(window.App);
