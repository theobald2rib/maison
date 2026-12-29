/* Petits plus : partage depuis une autre application, journée allégée, photos, météo, mercis. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store, ui = App.ui;
  function reglage(id) { var r = S.table('REGLAGES').find(function (x) { return x.id === id; }); return r ? String(r.valeur || '') : ''; }

  /* ---------- Photos ---------- */

  var memoire = {};   // id -> image, pour cette ouverture
  /** Réduit la photo (1600 px au plus) : lisible, et quelques centaines de Ko. Les données de position de la photo disparaissent. */
  function reduire(fichier) {
    return new Promise(function (ok, ko) {
      var url = URL.createObjectURL(fichier), img = new Image();
      img.onload = function () {
        var k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = function () { URL.revokeObjectURL(url); ko(new Error('Image illisible')); };
      img.src = url;
    });
  }
  /** Garde la photo sur le téléphone et la met dans la file d'envoi. Renvoie son identifiant. */
  function ajouterPhoto(fichier) {
    return reduire(fichier).then(function (image) {
      var id = 'ph' + u.uid('').toLowerCase().replace(/[^a-z0-9]/g, '');
      return garder(id, image);
    });
  }
  function estVocal(id) { return String(id).indexOf('au') === 0; }
  function garder(id, donnees) {
    memoire[id] = donnees;
    return u.ecrireLocal('photo|' + id, donnees).then(function () { S.envoyer({ type: 'photo', id: id }); return id; });
  }
  function duree(s) { return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  /** Enregistre un vocal dans sa propre fiche (deux minutes au plus). fini(id) est appelé une fois le vocal gardé. */
  function enregistrerVocal(fini) {
    if (!navigator.mediaDevices || !window.MediaRecorder) { u.toast('Ce navigateur n\'enregistre pas le son', { erreur: true }); return; }
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (flux) {
      var type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(function (t) { return MediaRecorder.isTypeSupported(t); });
      var rec = new MediaRecorder(flux, { mimeType: type, audioBitsPerSecond: 32000 }), morceaux = [], garde = false, s = 0;
      var compteur = h('b.compteur-vocal', '0:00'), horloge = setInterval(function () { s++; compteur.textContent = duree(s); if (s >= 120) terminer(true); }, 1000);
      function terminer(ok) { if (rec.state === 'inactive') return; garde = ok; clearInterval(horloge); rec.stop(); flux.getTracks().forEach(function (t) { t.stop(); }); if (ok) f.fermer(); }
      rec.ondataavailable = function (e) { if (e.data.size) morceaux.push(e.data); };
      rec.onstop = function () {
        if (!garde || !morceaux.length) return;
        var l = new FileReader();
        l.onload = function () { garder('au' + u.uid('').toLowerCase().replace(/[^a-z0-9]/g, ''), String(l.result).replace(/^data:(audio\/\w+)[^,]*,/, 'data:$1;base64,')).then(fini); };
        l.readAsDataURL(new Blob(morceaux, { type: type.split(';')[0] }));
      };
      var f = ui.fiche('🎙 Vocal', function () {
        return h('div.pile.fiche-vocal', h('div.onde'), compteur, h('p.aide', 'Parlez, puis touchez « Terminé ». Fermer sans terminer efface l\'enregistrement.'),
          h('button.bouton.principal', { type: 'button', onclick: function () { terminer(true); } }, '⏹ Terminé'));
      }, { onfermer: function () { terminer(false); } });
      rec.start();
    }, function () { u.toast('Micro refusé : autorisez-le dans le navigateur', { erreur: true }); });
  }
  function lecteurVocal(id) {
    var a = h('audio', { controls: true, preload: 'none' }), z = h('div.lecteur-vocal', h('span', '🎙'), a);
    lirePhoto(id).then(function (d) { a.src = d; }, function () { u.vider(z); z.appendChild(h('span.meta', '🎙 Vocal indisponible hors connexion')); });
    return z;
  }
  /** Lecture seule : photos en grand et vocaux. */
  function lecture(ids) {
    return h('div.pile', T.liste(ids).map(function (id) {
      if (estVocal(id)) return lecteurVocal(id);
      var img = h('img.photo-grande', { alt: 'Photo' }); lirePhoto(id).then(function (d) { img.src = d; }, function () { img.alt = 'Photo indisponible hors connexion'; }); return img;
    }));
  }
  function imagePhoto(id) { return memoire[id] ? Promise.resolve(memoire[id]) : u.lireLocal('photo|' + id); }
  function lirePhoto(id) {
    return imagePhoto(id).then(function (x) {
      if (x) return memoire[id] = x;
      return App.api.appel('Photo_lire', { id: id }).then(function (r) { memoire[id] = r.donnees; u.ecrireLocal('photo|' + id, r.donnees); return r.donnees; });
    });
  }
  /** Vignettes et bouton « Photo ». change(liste) est appelé à chaque ajout ou retrait. */
  function blocPhotos(ids, change) {
    var l = T.liste(ids), b = h('div.photos');
    function dessiner() {
      u.vider(b);
      l.forEach(function (id) {
        if (estVocal(id)) {
          var lv = lecteurVocal(id);
          lv.appendChild(h('button.icone.petit', { type: 'button', 'aria-label': 'Retirer le vocal', onclick: function () { l = l.filter(function (x) { return x !== id; }); dessiner(); change(l); } }, '✕'));
          b.appendChild(lv); return;
        }
        var img = h('img', { alt: 'Photo jointe' }), v = h('button.vignette', { type: 'button', 'aria-label': 'Agrandir la photo', onclick: function () {
          ui.fiche('Photo', function (f) {
            return h('div.pile', h('img.photo-grande', { src: img.src, alt: 'Photo jointe' }),
              h('button.bouton.danger', { type: 'button', onclick: function () { l = l.filter(function (x) { return x !== id; }); f.fermer(); dessiner(); change(l); } }, 'Retirer la photo'));
          });
        } }, img);
        lirePhoto(id).then(function (d) { img.src = d; }, function () { v.textContent = '📷 indisponible hors connexion'; });
        b.appendChild(v);
      });
      if (l.length < 6) {
        var champ = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Choisir une photo' });
        champ.addEventListener('change', function () {
          if (!champ.files[0]) return;
          ajouterPhoto(champ.files[0]).then(function (id) { l = l.concat([id]); dessiner(); change(l); }, function (e) { u.toast(e.message, { erreur: true }); });
        });
        b.appendChild(h('label.bouton.discret.ajout-photo', champ, '📷 Photo'));
        b.appendChild(h('button.bouton.discret', { type: 'button', onclick: function () { enregistrerVocal(function (id) { l = l.concat([id]); dessiner(); change(l); }); } }, '🎙 Vocal'));
      }
    }
    dessiner();
    return b;
  }

  /* ---------- Partager vers l'outil ---------- */

  var DEMANDE = /\b(merci de|merci d'|pensez|penser|pense a|n'oubli|oubliez pas|oublie pas|il faut|il faudra|apporter|rapporter|ramener|prevoir|rendre|signer|remplir|completer|payer|regler|inscri|avant le|au plus tard|d'ici|besoin de|peux-tu|peux tu|tu peux|pouvez-vous|pouvez vous|pourrais-tu|pourriez-vous|confirmer|repondre|rappeler|acheter|recuperer)/;
  var POLITESSE = /^(bonjour|bonsoir|coucou|salut|chers? |cheres? |madame|monsieur|cordialement|bien a vous|bonne (journee|soiree|semaine)|a bientot|merci( beaucoup| d'avance| a tous)?|bises?|bisous|l'equipe|re ?:|tr ?:)\b/;
  /** Garde d'un message les phrases utiles, réécrites comme on les noterait. */
  function extraire(texte) {
    var vues = {};
    return String(texte || '').replace(/https?:\/\/\S+/g, ' ').replace(/\[[\d\/:, ]+\]\s*[^:\n]{1,40}:\s/g, '\n').split(/\n+|[.!?…]+(?=\s|$)|;/).map(function (p) {
      return p.replace(/[*_~"«»]/g, '').replace(/[()]/g, ' ').replace(/(\d{1,2})\s?heures?(?!\w)(\s?\d{2})?/gi, function (x, a, b) { return a + 'h' + (b ? b.trim() : ''); }).replace(/,(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
    }).filter(function (p) { return p.length > 5; }).map(function (p) {
      var n = u.sansAccents(p), a = u.analyserSaisie(p), demande = DEMANDE.test(n);
      if (!demande && !a.date && !a.debut) return '';
      if (POLITESSE.test(n) && !demande) return '';
      // « Merci de rapporter le mot signé » → « Rapporter le mot signé »
      var debut = n.match(/^.*?\b(merci de bien vouloir|merci de|merci d'|pensez a|penser a|pense a|n'oubliez pas (?:de|d')?|n'oublie pas (?:de|d')?|il faudra|il faut|peux-tu|peux tu|est-ce que tu peux|tu peux|pouvez-vous|pouvez vous|pourrais-tu|pourriez-vous|vous (?:devez|devrez)|nous vous demandons de)\s*/);
      if (debut && debut[0].length < p.length - 4) p = p.slice(debut[0].length);
      p = p.replace(/^(et|donc|alors|aussi|également|svp|stp)\s+/i, '').replace(/\s+(svp|stp|s'il (te|vous) pla[iî]t)$/i, '').slice(0, 140).trim();
      p = p.replace(/\s+(aura lieu|se tiendra|se déroulera|est prévue?|sera organisée?)(?=\s)/i, '').replace(/^(la|le|les|une|un)\s+(?=(réunion|sortie|kermesse|fête|spectacle|rencontre|visite|rendez-vous|photo|conseil|assemblée))/i, '');
      p = p.charAt(0).toUpperCase() + p.slice(1);
      if (vues[p]) return '';
      vues[p] = true;
      return p;
    }).filter(Boolean).slice(0, 6);
  }

  function recevoir(m) {
    var texte = [m.titre, m.texte].filter(Boolean).filter(function (x, i, a) { return a.indexOf(x) === i; }).join('\n').trim(), l = extraire(texte);
    if (!l.length) l = texte.replace(/https?:\/\/\S+/g, ' ').split('\n').map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 1).map(function (x) { return x.slice(0, 140); });
    ui.ajoutRapide({ mode: 'note', texte: l.join('\n'), message: [texte, m.url && texte.indexOf(m.url) < 0 ? m.url : ''].filter(Boolean).join('\n'), fichiers: m.fichiers || [] });
  }
  /** Le téléphone a ouvert l'application par « Partager » : le message attend dans un tiroir local. */
  function lirePartage() {
    if (!/[?&]partage=1/.test(location.search) || !('caches' in window)) return;
    history.replaceState(null, '', location.pathname + '#/journee');
    caches.open('partage').then(function (c) {
      return Promise.all([c.match('message'), c.match('photo')]).then(function (r) {
        return Promise.all([r[0] ? r[0].json() : {}, r[1] ? r[1].blob() : null]);
      }).then(function (r) {
        caches.delete('partage');
        if (r[0].texte || r[0].titre || r[0].url || r[1]) recevoir(Object.assign(r[0], { fichiers: r[1] ? [r[1]] : [] }));
      });
    }).catch(function () { u.toast('Le partage n\'a pas pu être lu', { erreur: true }); });
  }
  function coller() {
    ui.fiche('Coller un message', function (f) {
      var z = h('textarea', { rows: 7, autofocus: true, placeholder: 'Le mail de l\'école, un message WhatsApp…' });
      return h('div.pile', h('p.aide', 'L\'outil en retire les choses à faire et les rendez-vous. Vous vérifiez avant d\'enregistrer. Depuis le téléphone, « Partager › Organisation » fait la même chose.'), z,
        h('button.bouton.principal', { type: 'button', onclick: function () { if (!z.value.trim()) return; f.fermer(); recevoir({ texte: z.value }); } }, 'Lire le message'));
    });
  }

  /* ---------- Journée difficile ---------- */

  var ROUTINE_GARDEE = /(repas|gouter|dejeuner|diner|biberon|devoir|lendemain|medicament|traitement|messe)/;
  function indispensable(t) {
    var auj = D.aujourdhui();
    if (t.routine) return ROUTINE_GARDEE.test(T.norm(t.titre));
    return !!(t.limite || t.important || (t.heure && t.date === auj) || (t.ev && t.ev_date && t.ev_date <= D.ajouterJours(auj, 1)));
  }
  function allegee() { return u.pref('journee_allegee') === D.aujourdhui(); }
  /** Le jour le moins chargé parmi les cinq prochains. */
  function repartir(taches) {
    var auj = D.aujourdhui(), moi = S.moi(), charge = {}, r = S.calcul(D.ajouterJours(auj, 1), D.ajouterJours(auj, 5)).taches;
    for (var i = 1; i <= 5; i++) charge[D.ajouterJours(auj, i)] = i * 0.1;
    r.forEach(function (t) { if (t.date in charge && !t.fait && !t.routine && (!t.responsable || t.responsable === moi || t.responsable === 'parents')) charge[t.date]++; });
    return taches.map(function (t) { var j = Object.keys(charge).sort(function (a, b) { return charge[a] - charge[b]; })[0]; charge[j]++; return [t, j]; });
  }
  function alleger(taches) {
    var moi = S.moi(), autre = S.parents().find(function (p) { return p.id !== moi; });
    ui.fiche('🌿 Journée difficile', function (f) {
      var choix = {}, c = h('div.pile', h('p', 'On garde l\'indispensable. Le reste part sur les prochains jours les plus calmes, et rien ne s\'affichera en retard.')), liste = h('div.lignes-alleger'), b = h('button.bouton.principal', { type: 'button', onclick: valider });
      taches.forEach(function (t) { choix[t.id] = indispensable(t) ? 'garder' : 'decaler'; });
      function dessiner() {
        u.vider(liste);
        taches.slice().sort(function (a, x) { return (choix[a.id] === 'garder' ? 0 : 1) - (choix[x.id] === 'garder' ? 0 : 1); }).forEach(function (t) {
          var options = [['garder', 'Garder'], ['decaler', t.routine ? 'Sauter' : 'Décaler']];
          if (autre && !t.routine && !t.privee) options.push(['confier', '→ ' + autre.nom.split(' ')[0]]);
          liste.appendChild(h('div.ligne-alleger' + (choix[t.id] === 'garder' ? '' : '.part'), h('div.titre-tache', t.titre, t.limite ? h('span.meta', ' · dernier délai') : null),
            h('div.segments.petit-seg', options.map(function (o) { return h('button' + (choix[t.id] === o[0] ? '.actif' : ''), { type: 'button', onclick: function () { choix[t.id] = o[0]; maj(); } }, o[1]); }))));
        });
      }
      function maj() {
        dessiner();
        var g = taches.filter(function (t) { return choix[t.id] === 'garder'; }).length;
        b.textContent = g ? 'Ne garder que ' + (g > 1 ? 'ces ' + g + ' choses' : 'cette chose') : 'Tout mettre de côté';
      }
      function valider() {
        var ch = repartir(taches.filter(function (t) { return choix[t.id] === 'decaler' && !t.routine; })).map(function (x) { return [x[0], x[0].source === 'manuel' ? { date: x[1], semaine: '', periode: '' } : { date: x[1] }]; });
        taches.forEach(function (t) {
          if (choix[t.id] === 'decaler' && t.routine) ch.push([t, { ignoree: 'oui' }]);
          if (choix[t.id] === 'confier') ch.push([t, { responsable: autre.id }]);
        });
        u.pref('journee_allegee', D.aujourdhui());
        S.marquerPlusieurs(ch, 'Journée allégée. Le reste attendra.', function () { u.pref('journee_allegee', null); });
        f.fermer();
      }
      maj(); c.appendChild(liste); c.appendChild(b);
      return c;
    });
  }

  /* ---------- Merci ---------- */

  function blocMerci() {
    var moi = S.moi(), auj = D.aujourdhui(), res = [], vus = u.pref('merci_vus') || [];
    var faites = S.table('TACHES').filter(function (t) { return T.oui(t.fait) && t.titre && t.fait_le && !t.privee; });
    var recus = faites.filter(function (t) { return t.fait_par === moi && t.merci && t.merci !== moi && t.fait_le.slice(0, 10) >= D.ajouterJours(auj, -4) && vus.indexOf(t.id) < 0; });
    if (recus.length) res.push(h('div.carte-merci', h('span', '💛'), h('div', h('b', S.nom(recus[0].merci) + ' vous dit merci'), h('div.meta', recus.map(function (t) { return t.titre; }).join(', '))),
      h('button.icone', { type: 'button', 'aria-label': 'Fermer', onclick: function () { u.pref('merci_vus', vus.concat(recus.map(function (t) { return t.id; })).slice(-60)); S.notifier(); } }, '✕')));
    var autres = faites.filter(function (t) { return t.fait_par && t.fait_par !== moi && S.personne(t.fait_par) && t.fait_le.slice(0, 10) >= D.ajouterJours(auj, -1); }).sort(function (a, b) { return a.fait_le < b.fait_le ? 1 : -1; }).slice(0, 12);
    if (autres.length) res.push(h('details.taches-autre.a-remercier', h('summary', '✓ ' + S.nom(autres[0].fait_par) + ' a fait ' + autres.length + ' chose' + (autres.length > 1 ? 's' : '') + ' depuis hier', h('span.chevron', '▾')),
      autres.map(function (t) {
        var oui = t.merci === moi;
        return h('div.ligne-merci', h('span', t.titre), h('button.coeur' + (oui ? '.oui' : ''), { type: 'button', 'aria-pressed': String(oui), 'aria-label': 'Merci pour : ' + t.titre, onclick: function () {
          S.enregistrer('TACHES', { id: t.id, merci: oui ? '' : moi }, { message: false }); if (!oui) u.toast('Merci envoyé 💛', { duree: 1500 });
        } }, oui ? '💛' : '🤍'));
      })));
    return res;
  }

  /* ---------- Météo ---------- */

  var meteos = {};
  /** lieu vide : la ville habituelle. */
  function lireMeteo(lieu) {
    var k = lieu || '', m = meteos[k];
    if (!m || Date.now() - m.le > 3600000) { m = meteos[k] = { le: Date.now(), p: App.api.appel('Meteo_lire', lieu ? { lieu: lieu } : {}) }; m.p.catch(function () { delete meteos[k]; }); }
    return m.p;
  }
  /** « 12 rue X, 56170 Quiberon, France » : Quiberon. */
  function ville(adresse) {
    var l = String(adresse || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean), cp = l.find(function (x) { return /\b\d{5}\b/.test(x); });
    return (cp ? cp.replace(/.*\b\d{5}\b/, '') : l[0] || '').trim();
  }
  /** Où je suis ce jour-là : choisi à la main, sinon la ville du voyage ou du déplacement en cours. Vide : à la maison. */
  function lieuDuJour(date) {
    var ici = u.pref('meteo_ici'), moi = S.moi(), donnees = S.donnees();
    if (ici && ici.lieu && date <= ici.jusqu && date >= ici.du) return ici.lieu;
    var v = S.table('DEPLACEMENTS').find(function (x) { return x.lieu && x.du <= date && (x.au || x.du) >= date && Moteur.individus(x.personnes || 'famille', donnees).indexOf(moi) >= 0; });
    if (v) return ville(v.lieu);
    var mots = T.liste((S.table('TYPES').find(function (x) { return x.id === 'longtrajet'; }) || {}).mots).filter(function (x) { return /^[A-ZÀ-Ý]/.test(x); });
    var o = S.calcul(date, date).occurrences.find(function (x) { return !x.annule && ['voyage', 'longtrajet', 'deplacement'].indexOf(x.type) >= 0 && (x.journee || x.date !== x.date_fin) && x.personnes.indexOf(moi) >= 0; });
    if (!o) return '';
    return o.lieu ? ville(o.lieu) : mots.find(function (m) { return T.norm(o.titre).indexOf(T.norm(m)) >= 0; }) || '';
  }
  /** La météo d'un jour, là où l'on est ; ville inconnue : celle de la maison. */
  function meteoDu(date) {
    var lieu = lieuDuJour(date);
    return lireMeteo(lieu).catch(function (e) { if (!lieu) throw e; return lireMeteo(''); }).then(function (m) { return { m: m, lieu: lieu, j: (m.jours || []).find(function (x) { return x.date === date; }) }; });
  }
  /** Petit repère dans l'en-tête d'un jour de la semaine. */
  function puceMeteo(date) {
    var s = h('a.puce-meteo', { hidden: true, href: '#/meteo' }), auj = D.aujourdhui();
    if (date < auj || date > D.ajouterJours(auj, 9)) return s;
    meteoDu(date).then(function (x) { if (!x.j) return; s.hidden = false; s.title = x.m.lieu; s.textContent = icone(x.j.code) + ' ' + Math.round(x.j.max) + '°'; }, function () {});
    return s;
  }
  function icone(code) { return code <= 1 ? '☀️' : code <= 2 ? '🌤' : code <= 3 ? '☁️' : code <= 48 ? '🌫' : code >= 95 ? '⛈' : (code >= 71 && code <= 77) || code === 85 || code === 86 ? '❄️' : '🌧'; }
  function conseils(j) {
    var c = [], neige = icone(j.code) === '❄️', pluie = j.pluie >= 50 && j.mm >= 1;
    if (neige) c.push('bottes et gants'); else if (pluie) c.push(j.mm >= 4 ? 'bottes et imperméable' : 'imperméable');
    if (j.matin <= 3) c.push('gros manteau, bonnet' + (neige ? '' : ' et gants')); else if (j.matin <= 10) c.push('manteau'); else if (j.matin <= 16 && !pluie) c.push('veste le matin');
    if (j.uv >= 6 || j.max >= 27) c.push('casquette et crème solaire');
    if (j.max >= 30) c.push('gourde');
    if (j.vent >= 70) c.push('⚠ vent fort');
    return c;
  }
  function blocMeteo(date) {
    var b = h('div.meteo', { hidden: true });
    meteoDu(date).then(function (r) {
      var m = r.m, j = r.j;
      if (!j) return;
      var c = conseils(j).join(', ');
      b.hidden = false;
      b.appendChild(h('span.ic-grand', icone(j.code)));
      b.appendChild(h('div', h('b', c ? c.charAt(0).toUpperCase() + c.slice(1) : 'Rien de spécial à prévoir'), h('div.meta', Math.round(j.matin) + '° à 8 h, ' + Math.round(j.max) + '° au plus chaud' + (j.pluie >= 30 ? ' · pluie ' + j.pluie + ' %' : '') + ' · ' + m.lieu)));
    }, function () { /* hors connexion : pas de météo, rien à signaler */ });
    return b;
  }
  function libelleTemps(code) { return code <= 0 ? 'Grand soleil' : code <= 1 ? 'Beau temps' : code <= 2 ? 'Quelques nuages' : code <= 3 ? 'Couvert' : code <= 48 ? 'Brouillard' : code >= 95 ? 'Orages' : icone(code) === '❄️' ? 'Neige' : code <= 57 ? 'Bruine' : 'Pluie'; }
  /**
   * Meilleur moment pour sortir : de jour, sec, sans vent fort ni grosse chaleur, deux heures au moins ; le plus long, resserré sur les heures les plus agréables.
   * Renvoie { de, a, sec } (sec : durée du créneau sec, pour le linge) ou null.
   */
  function momentDehors(j, apres) {
    var lever = +(j.lever || '08:00').slice(0, 2) + 1, coucher = +(j.coucher || '18:00').slice(0, 2), series = [], s = null;
    (j.heures || []).forEach(function (x) {
      var bon = x[0] >= Math.max(lever, apres || 0) && x[0] < coucher && x[2] < 30 && x[3] < 0.2 && x[5] < 45 && x[1] >= 3 && x[1] <= 30;
      if (bon) { if (!s) series.push(s = []); s.push(x); } else s = null;
    });
    s = series.sort(function (a, b) { return b.length - a.length; })[0];
    if (!s || s.length < 2) return null;
    var sec = s.length, froid = j.max < 24;   // l'hiver les heures les plus douces, l'été les plus fraîches
    while (s.length > 4) { var debut = s[0][1], fin = s[s.length - 1][1]; if (froid ? debut <= fin : debut >= fin) s = s.slice(1); else s = s.slice(0, -1); }
    return { de: s[0][0], a: s[s.length - 1][0] + 1, sec: sec };
  }
  function carteMeteo(m, j) {
    var auj = j.date === D.aujourdhui(), hr = auj ? new Date().getHours() : 0, d = momentDehors(j, hr), tenue = conseils(j).join(', ');
    function tuile(v, t) { return h('div.tuile-meteo', h('b', v), h('span.meta', t)); }
    var z = h('div.carte-meteo', h('p.resume-meteo', h('span.ic-grand', icone(j.code)), h('b', libelleTemps(j.code) + ', ' + Math.round(j.min) + ' à ' + Math.round(j.max) + '°')),
      tenue ? h('p.tenue-meteo', '🧥 ' + tenue.charAt(0).toUpperCase() + tenue.slice(1)) : null,
      h('div.tuiles-meteo', j.lever ? tuile(D.heureLisible(j.lever), 'lever du soleil') : null, j.coucher ? tuile(D.heureLisible(j.coucher), 'coucher') : null, tuile(Math.round(j.vent) + ' km/h', 'rafales'), tuile(j.pluie + ' %', 'risque de pluie')));
    if ((j.heures || []).length) {
      if (!(auj && hr >= 18)) z.appendChild(d ? h('div.dehors', h('b', '🌳 Idéal pour sortir : ' + d.de + ' h à ' + d.a + ' h'), h('div.meta', 'Sec, de jour, sans vent fort' + (d.sec >= 4 ? '. Le linge peut sécher dehors.' : '.')))
        : h('div.dehors.non', h('b', '🏠 Plutôt une journée à la maison'), h('div.meta', 'Pas deux heures de suite au sec et sans vent fort.')));
      z.appendChild(h('div.heures-meteo', j.heures.filter(function (x) { return x[0] % 2 === 0 && x[0] >= (auj ? Math.min(hr, 16) - 1 : 6); }).map(function (x) {
        return h('div' + (d && x[0] >= d.de && x[0] < d.a ? '.bien' : ''), h('span.meta', x[0] + ' h'), h('span', icone(x[4])), h('b', x[1] + '°'), h('span.meta', x[2] + ' %'));
      })));
    }
    return z;
  }
  /** Une ligne dans « Ma journée » ; un toucher ouvre le détail. */
  function ligneMeteo(date) {
    var b = h('details.bloc.meteo-jour', { hidden: true });
    if (date < D.aujourdhui() || date > D.ajouterJours(D.aujourdhui(), 9)) return b;
    meteoDu(date).then(function (r) {
      var m = r.m, j = r.j;
      if (!j || !j.lever) return;   // serveur pas encore à jour : rien
      var hr = date === D.aujourdhui() ? new Date().getHours() : 0, d = hr < 18 ? momentDehors(j, hr) : null, c = conseils(j)[0];
      b.hidden = false;
      b.appendChild(h('summary', h('span', (r.lieu ? '📍 ' + m.lieu + ' ' : '') + icone(j.code) + ' ', h('b', Math.round(j.min) + ' à ' + Math.round(j.max) + '°'), h('span.meta', [c, d ? 'dehors ' + d.de + '–' + d.a + ' h' : j.pluie >= 50 ? 'pluie ' + j.pluie + ' %' : ''].filter(Boolean).map(function (x) { return ' · ' + x; }).join(''))), h('span.chevron', '▾')));
      b.appendChild(carteMeteo(m, j)); b.appendChild(h('a.lien', { href: '#/meteo' }, 'Toute la semaine ›'));
    }, function () { /* hors connexion */ });
    return b;
  }
  /** Changer de lieu pour quelques jours, sur ce téléphone seulement. */
  function choisirLieu() {
    var ici = u.pref('meteo_ici') || {}, auj = D.aujourdhui();
    ui.fiche('📍 Où êtes-vous ?', function (f) {
      var v = ui.entree({ value: ici.jusqu >= auj ? ici.lieu : '', placeholder: 'Ville, en France ou ailleurs', autofocus: true, required: true }), j = ui.entree({ type: 'date', min: auj, value: ici.jusqu >= auj ? ici.jusqu : D.ajouterJours(auj, 1) });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        lireMeteo(v.value.trim()).then(function (m) { u.pref('meteo_ici', { lieu: v.value.trim(), du: auj, jusqu: j.value || auj }); f.fermer(); u.toast('Météo de ' + m.lieu); App.app.redessiner(); }, function (x) { u.toast(x.message, { erreur: true }); });
      } }, ui.champ('Ville', v), ui.champ('Jusqu\'au', j, 'Ensuite, la météo de la maison revient toute seule.'),
        h('div.actions', ici.lieu ? h('button.bouton', { type: 'button', onclick: function () { u.pref('meteo_ici', {}); f.fermer(); App.app.redessiner(); } }, 'Je suis rentré') : null, h('button.bouton.principal', { type: 'submit' }, 'Voir cette météo')));
    });
  }
  function ligneJour(j) { return h('a.jour-meteo', { href: '#/journee?d=' + j.date }, h('span', D.jourCourt(j.date)), h('span', icone(j.code)), h('b', Math.round(j.min) + ' à ' + Math.round(j.max) + '°'), h('span.meta', [j.pluie >= 30 ? 'pluie ' + j.pluie + ' %' : '', conseils(j)[0]].filter(Boolean).join(' · '))); }
  App.pages.meteo = { titre: 'Météo', parent: 'plus', statique: true, afficher: function (zone) {
    var auj = D.aujourdhui(), lieuAuj = lieuDuJour(auj);
    zone.appendChild(h('div.entete-page', h('div', h('h1', 'Météo'), h('p.sous-titre', 'Que mettre, et quand sortir')), h('div.actions-entete', h('button.bouton.discret', { onclick: choisirLieu }, '📍 Autre lieu'))));
    S.table('DEPLACEMENTS').filter(function (x) { return x.lieu && x.du > auj && x.du <= D.ajouterJours(auj, 9); }).forEach(function (x) {
      var b = h('section.bloc', { hidden: true }); zone.appendChild(b);
      lireMeteo(ville(x.lieu)).then(function (m) {
        var l = m.jours.filter(function (j) { return j.date >= x.du && j.date <= (x.au || x.du); }); if (!l.length) return;
        b.hidden = false; b.appendChild(h('h2', '🧳 ' + x.nom, h('span.compte', m.lieu))); l.forEach(function (j) { b.appendChild(ligneJour(j)); });
      }, function () {});
    });
    var z = h('div', h('p.calme', 'Chargement…')); zone.appendChild(z);
    lireMeteo(lieuAuj).catch(function (e) { if (!lieuAuj) throw e; return lireMeteo(''); }).then(function (m) {
      u.vider(z);
      if (!m.jours.length) { z.appendChild(h('p.calme', 'La météo est coupée dans Personnes et réglages.')); return; }
      m.jours.slice(0, 2).forEach(function (j, i) { z.appendChild(h('section.bloc', h('h2', i ? 'Demain' : 'Aujourd\'hui', h('span.compte', m.lieu)), carteMeteo(m, j))); });
      if (m.jours.length > 2) z.appendChild(h('section.bloc', h('h2', 'Les jours suivants'), m.jours.slice(2).map(ligneJour)));
      z.appendChild(h('p.aide', 'Données Open-Meteo pour ' + m.lieu + '. La ville se change dans ', h('a.lien', { href: '#/reglages' }, 'Personnes et réglages'), '.'));
    }, function (e) { u.vider(z); z.appendChild(h('p.calme', 'Météo indisponible : ' + e.message)); });
  } };

  function reglageMeteo() {
    var ville = reglage('meteo_lieu'), e = ui.entree({ value: ville === 'non' ? '' : ville, placeholder: 'Ville habituelle' });
    function garder(v) { S.enregistrer('REGLAGES', { id: 'meteo_lieu', valeur: v }, { message: false }); meteos = {}; }
    e.addEventListener('change', function () { garder(e.value.trim()); setTimeout(function () { lireMeteo().then(function (m) { u.toast('Météo de ' + m.lieu); }, function (x) { u.toast(x.message, { erreur: true }); }); }, 1500); });
    return h('section.bloc', h('h2', '🌦 Météo'), h('p.aide', 'Affichée dans « Ma journée », « Ce soir » et les bilans, avec ce qu\'il faut mettre. Pendant un voyage, elle suit la ville du voyage. Données Open-Meteo.'),
      ui.champ('Ville', e), h('label.case', h('input', { type: 'checkbox', checked: ville === 'non', onchange: function (x) { garder(x.target.checked ? 'non' : e.value.trim()); } }), ' Ne pas afficher la météo'));
  }

  App.pages.petits = { estVocal: estVocal, lecture: lecture, enregistrerVocal: enregistrerVocal, blocPhotos: blocPhotos, ajouterPhoto: ajouterPhoto, imagePhoto: imagePhoto, extraire: extraire, recevoir: recevoir, lirePartage: lirePartage, coller: coller,
    alleger: alleger, allegee: allegee, blocMerci: blocMerci, blocMeteo: blocMeteo, ligneMeteo: ligneMeteo, puceMeteo: puceMeteo, lieuDuJour: lieuDuJour, ville: ville, momentDehors: momentDehors, conseils: conseils, reglageMeteo: reglageMeteo };
})(window.App);
