/* Utilitaires communs : DOM, dates, saisie rapide, stockage local, messages. */
window.App = window.App || {};
(function (App) {
  'use strict';
  var D = Moteur.dates, T = Moteur.texte;

  /** Crée un élément : h('div.carte', { onclick: fn }, enfant1, 'texte', [enfants]) */
  function h(sel, attrs) {
    var m = sel.match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i) || [];
    var e = document.createElement(m[1] || 'div');
    (m[2] || '').replace(/([.#])([\w-]+)/g, function (x, t, n) {
      if (t === '.') e.classList.add(n); else e.id = n;
    });
    var enfants = Array.prototype.slice.call(arguments, 2);
    if (attrs && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) { enfants.unshift(attrs); attrs = null; }
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k.slice(0, 2) === 'on' && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) { e.style.setProperty(s, v[s]); });
      else if (k === 'html') e.innerHTML = v;
      else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v;
      else e.setAttribute(k, v === true ? '' : v);
    });
    ajouter(e, enfants);
    return e;
  }
  function ajouter(e, enfants) {
    enfants.forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) ajouter(e, c);
      else e.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
    });
  }
  function vider(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
  function uid(p) { return (p || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function maintenant() { var d = new Date(); return D.d2s(d) + 'T' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }

  /* ---------- Messages éphémères, avec « Annuler » ---------- */
  var zoneToast;
  function toast(texte, options) {
    options = options || {};
    if (!zoneToast) { zoneToast = h('div.toasts'); document.body.appendChild(zoneToast); }
    Array.prototype.slice.call(zoneToast.children).forEach(function (x) { x.remove(); });   // un seul message à la fois
    var t = h('div.toast' + (options.erreur ? '.erreur' : ''), h('span', texte));
    if (options.annuler) t.appendChild(h('button.lien', { onclick: function () { options.annuler(); t.remove(); } }, 'Annuler'));
    if (options.action) t.appendChild(h('button.lien', { onclick: function () { options.action.fn(); t.remove(); } }, options.action.libelle));
    zoneToast.appendChild(t);
    setTimeout(function () { t.classList.add('sortie'); setTimeout(function () { t.remove(); }, 300); }, options.duree || (options.annuler || options.action ? 6000 : 3000));
  }

  /* ---------- Stockage local (IndexedDB, avec repli silencieux) ---------- */
  var base = null;
  function idb() {
    if (base) return base;
    base = new Promise(function (ok) {
      try {
        var r = indexedDB.open('organisation', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
        r.onsuccess = function () { ok(r.result); };
        r.onerror = function () { ok(null); };
      } catch (e) { ok(null); }
    });
    return base;
  }
  function lireLocal(cle) {
    return idb().then(function (db) {
      if (!db) return null;
      return new Promise(function (ok) {
        try { var r = db.transaction('kv').objectStore('kv').get(cle); r.onsuccess = function () { ok(r.result || null); }; r.onerror = function () { ok(null); }; }
        catch (e) { ok(null); }
      });
    });
  }
  function ecrireLocal(cle, valeur) {
    return idb().then(function (db) {
      if (!db) return;
      return new Promise(function (ok) {
        try { var t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(valeur, cle); t.oncomplete = t.onerror = t.onabort = function () { ok(); }; }
        catch (e) { ok(); /* stockage indisponible */ }
      });
    });
  }
  function pref(cle, valeur) {
    try {
      if (arguments.length > 1) { localStorage.setItem('om_' + cle, JSON.stringify(valeur)); return valeur; }
      var v = localStorage.getItem('om_' + cle);
      return v ? JSON.parse(v) : null;
    } catch (e) { return null; }
  }

  /* ---------- Saisie rapide : « Judo Paul mercredi 14h-15h » ---------- */
  /** Minuscules sans accents, même longueur que le texte (pour retrouver les positions). */
  function sansAccents(t) { return String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  var JOURS_NORM = ['', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  function analyserSaisie(texte, auj) {
    auj = auj || D.aujourdhui();
    var reste = ' ' + texte + ' ', res = { date: '', debut: '', fin: '' };
    function retirer(re) { reste = reste.replace(re, ' '); }
    var n = T.norm(reste);
    var m;
    // heures : 14h, 14h30, 14:30, de 14h à 15h30, 14h-15h
    var reH = /(?:\s(?:de|a|à)\s)?(\d{1,2})\s?(?:h|:)\s?(\d{2})?(?:\s?(?:-|a|à|jusqu'a)\s?(\d{1,2})\s?(?:h|:)\s?(\d{2})?)?(?=\s|$)/i;
    m = reste.match(reH);
    if (m && +m[1] < 24) {
      res.debut = ('0' + m[1]).slice(-2) + ':' + (m[2] || '00');
      if (m[3] && +m[3] < 24) res.fin = ('0' + m[3]).slice(-2) + ':' + (m[4] || '00');
      retirer(m[0]);
    }
    n = T.norm(reste);
    if (/(^|\s)apres-demain(\s|$)/.test(n)) { res.date = D.ajouterJours(auj, 2); reste = reste.replace(/\s(?:après|apres)-demain\s/i, ' '); }
    else if (/(^|\s)demain(\s|$)/.test(n)) { res.date = D.ajouterJours(auj, 1); reste = reste.replace(/\sdemain\s/i, ' '); }
    else if (/(^|\s)aujourd'?hui(\s|$)/.test(n) || /(^|\s)ce soir(\s|$)/.test(n)) { res.date = auj; reste = reste.replace(/\s(?:aujourd'?hui)\s/i, ' '); }
    if (!res.date) {   // « mardi 12 janvier », « le 1er février 2027 »
      m = sansAccents(reste).match(/\s(?:le\s)?(?:(?:lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\s)?(?:le\s)?(\d{1,2})(?:er)?\s(janvier|janv\.?|fevrier|fevr?\.?|mars|avril|mai|juin|juillet|juil\.?|aout|septembre|sept\.?|octobre|oct\.?|novembre|nov\.?|decembre|dec\.?)(?:\s(20\d{2}))?(?=\s)/);
      if (m) {
        var mois = ['jan', 'fev', 'mar', 'avr', 'mai', 'juin', 'juil', 'aou', 'sep', 'oct', 'nov', 'dec'].findIndex(function (x) { return m[2].indexOf(x) === 0; }) + 1;
        var dm = (m[3] || auj.slice(0, 4)) + '-' + ('0' + mois).slice(-2) + '-' + ('0' + m[1]).slice(-2);
        if (!m[3] && dm < auj) dm = (+auj.slice(0, 4) + 1) + dm.slice(4);
        if (D.estDate(dm)) { var im = sansAccents(reste).indexOf(m[0]); res.date = dm; reste = reste.slice(0, im) + reste.slice(im + m[0].length); }
      }
    }
    if (!res.date) {
      m = reste.match(/\s(?:le\s)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s/);
      if (m) {
        var an = m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : auj.slice(0, 4);
        var dd = an + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
        if (!m[3] && dd < auj) dd = (+an + 1) + dd.slice(4);
        if (D.estDate(dd)) { res.date = dd; retirer(m[0]); }
      }
    }
    if (!res.date) {
      for (var j = 1; j <= 7; j++) {
        var re = new RegExp('\\s(?:ce\\s|le\\s)?' + JOURS_NORM[j] + '(\\sprochain)?\\s', 'i');
        var mj = sansAccents(reste).match(re);
        if (mj) {
          var ecart = (j - D.jourSemaine(auj) + 7) % 7;
          if (ecart === 0) ecart = 7;
          if (mj[1] && ecart < 3) ecart += 7;   // « vendredi prochain » dit un jeudi : celui de la semaine suivante
          res.date = D.ajouterJours(auj, ecart);
          var debutMot = sansAccents(reste).indexOf(mj[0]);
          reste = reste.slice(0, debutMot) + ' ' + reste.slice(debutMot + mj[0].length);
          break;
        }
      }
    }
    if (!res.date) {
      m = sansAccents(reste).match(/\sle\s(\d{1,2})\s/);
      if (m && +m[1] <= 31) {
        var cand = auj.slice(0, 8) + ('0' + m[1]).slice(-2);
        if (cand < auj) { var p = D.s2d(auj); p.setMonth(p.getMonth() + 1); cand = D.d2s(p).slice(0, 8) + ('0' + m[1]).slice(-2); }
        if (D.estDate(cand)) { res.date = cand; var i = sansAccents(reste).indexOf(m[0]); reste = reste.slice(0, i) + ' ' + reste.slice(i + m[0].length); }
      }
    }
    res.titre = reste.replace(/\s+/g, ' ').replace(/\s+([,.])/g, '$1').trim();
    if (res.titre) res.titre = res.titre.charAt(0).toUpperCase() + res.titre.slice(1);
    return res;
  }

  App.u = {
    h: h, vider: vider, uid: uid, maintenant: maintenant, toast: toast, lireLocal: lireLocal, ecrireLocal: ecrireLocal,
    pref: pref, analyserSaisie: analyserSaisie, sansAccents: sansAccents, D: D, T: T,
    debounce: function (fn, ms) { var t; return function () { var a = arguments, s = this; clearTimeout(t); t = setTimeout(function () { fn.apply(s, a); }, ms); }; }
  };
})(window.App);
