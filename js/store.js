/**
 * Données du site : une seule copie en mémoire, partagée par tous les écrans.
 * Toute modification (tâche cochée, responsable choisi, événement ajouté…) passe par ici :
 * elle est appliquée tout de suite, tous les écrans se redessinent, puis elle part au serveur
 * (ou attend le retour du réseau). L'autre parent la reçoit par le contrôle de révision.
 */
(function (App) {
  'use strict';
  var u = App.u, D = u.D, T = u.T;
  var etat = { tables: {}, rev: 0, tac: {}, fenetresTac: [], tacConfigure: false, utilisateur: null, file: [], pret: false };
  var ecouteurs = [], version = 0, memo = {};

  function ecouter(fn) { ecouteurs.push(fn); }
  function notifier() { version++; memo = {}; ecouteurs.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); }

  function cle(table) { return table === 'UTILISATEURS' ? 'email' : 'id'; }
  function table(nom) { return etat.tables[nom] || (etat.tables[nom] = []); }

  /* ---------- Chargement ---------- */

  function demarrer() {
    return u.lireLocal('copie').then(function (c) {
      if (c && c.tables) {
        etat.tables = c.tables; etat.rev = c.rev || 0; etat.tac = c.tac || {}; etat.tacConfigure = !!c.tacConfigure;
        etat.pret = true; notifier();
      }
      return u.lireLocal('file');
    }).then(function (f) {
      etat.file = f || [];
      return recharger();
    }).catch(function (e) {
      if (!etat.pret) throw e;
      u.toast('Hors connexion : données de la dernière visite.');
    }).then(function () {
      setInterval(verifierRevision, 40000);
      setInterval(function () { etat.fenetresTac = []; assurerTacAffiche(); }, 10 * 60000);
      window.addEventListener('online', viderFile);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) { verifierRevision(); viderFile(); } });
      viderFile();
    });
  }

  var envois = 0, aRecharger = false, essais = 0, lotMax = 50;   // envois terminés ; changements de l'autre à récupérer
  function recharger() {
    var depart = envois;
    aRecharger = false;
    return App.api.appel('Donnees_tout').then(function (r) {
      if (envois !== depart) return recharger();   // une modification est partie entre-temps : cette copie est déjà vieille
      etat.tables = r.tables; etat.rev = r.rev; etat.tacConfigure = !!r.tac_configure; etat.pret = true;
      etat.file.forEach(appliquerLocal);   // les modifications encore en attente restent visibles
      sauverCopie(); notifier();
      return assurerTacAffiche();
    });
  }

  function verifierRevision() {
    if (document.hidden || etat.file.length || !navigator.onLine) return;
    App.api.appel('Donnees_rev').then(function (r) {
      if (r.rev !== etat.rev || aRecharger) recharger().catch(function () {});
    }).catch(function () { /* silencieux */ });
  }

  function sauverCopie() {
    u.ecrireLocal('copie', { tables: etat.tables, rev: etat.rev, tac: etat.tac, tacConfigure: etat.tacConfigure });
  }

  /* ---------- Agenda TAC ---------- */

  var periodeAffichee = [D.aujourdhui(), D.ajouterJours(D.aujourdhui(), 7)], lecturesTac = {};   // l'agenda est lu dès l'ouverture, quel que soit l'écran
  function assurerTacAffiche() { return periodeAffichee ? assurerTac(periodeAffichee[0], periodeAffichee[1]) : Promise.resolve(); }

  /** S'assure que les événements TAC autour de la période sont chargés (avec la marge des règles). */
  function assurerTac(du, au) {
    periodeAffichee = [du, au];
    var besoinDu = D.ajouterJours(du < D.aujourdhui() ? du : D.aujourdhui(), -14), besoinAu = D.ajouterJours(au, 35);
    var couvert = etat.fenetresTac.some(function (f) { return f[0] <= besoinDu && f[1] >= besoinAu; });
    if (couvert) return Promise.resolve();
    var fDu = D.ajouterJours(besoinDu, -7), fAu = D.ajouterJours(besoinAu, 21);
    var kTac = fDu + '|' + fAu;
    if (lecturesTac[kTac]) return lecturesTac[kTac];   // déjà demandé : une seule requête
    return lecturesTac[kTac] = App.api.appel('Agenda_lire', { du: fDu, au: fAu }).then(function (r) {
      delete lecturesTac[kTac];
      etat.tacConfigure = r.configure;
      Object.keys(etat.tac).forEach(function (k) { var e = etat.tac[k]; if (e.date >= fDu && e.date <= fAu || e.date < D.ajouterJours(D.aujourdhui(), -120)) delete etat.tac[k]; });
      (r.evenements || []).forEach(function (e) { etat.tac[e.id + '|' + e.date] = e; });
      etat.fenetresTac.push([fDu, fAu]);
      sauverCopie(); notifier();
    }).catch(function (e) {
      delete lecturesTac[kTac];
      if (e.code !== 'RESEAU') u.toast('Agenda TAC : ' + e.message, { erreur: true });
    });
  }

  /* ---------- Lecture ---------- */

  function donnees() {
    var d = {};
    Object.keys(App.SCHEMA).forEach(function (n) { d[n] = table(n); });
    d.TAC = Object.keys(etat.tac).map(function (k) { return etat.tac[k]; });
    return d;
  }

  /** Calcul du moteur pour une période, mémorisé tant que rien ne change. */
  function calcul(du, au) {
    var k = du + '|' + au;
    k += '|' + moi();
    if (!memo[k]) {
      var r = Moteur.calculer(donnees(), du, au), qui = moi();
      // Tâches privées : seule la personne qui les a créées les voit
      r.taches = r.taches.filter(function (t) { return !t.privee || t.privee === qui; });
      r.avant = r.avant.filter(function (t) { return !t.privee || t.privee === qui; });
      r.pasPresse = r.pasPresse.filter(function (t) { return !t.privee || t.privee === qui; });
      memo[k] = r;
    }
    return memo[k];
  }

  function personne(id) { return table('PERSONNES').find(function (p) { return p.id === id; }) || null; }
  function nom(id) { var p = personne(id); return p ? p.nom : ''; }
  function personnes(filtre) {
    return table('PERSONNES').slice().sort(function (a, b) { return (+a.ordre || 0) - (+b.ordre || 0); })
      .filter(function (p) { return !filtre || filtre(p); });
  }
  function parents() { return personnes(function (p) { return p.role === 'parent'; }); }
  function enfants() { return personnes(function (p) { return p.role === 'enfant'; }); }
  function moi() {
    if (App.api.demo()) return u.pref('moi') || 'papa';
    return etat.utilisateur ? etat.utilisateur.personne : '';
  }
  function type(id) { return table('TYPES').find(function (t) { return t.id === id; }) || null; }
  function domaine(id) { return table('DOMAINES').find(function (t) { return t.id === id; }) || null; }

  /* ---------- Écriture ---------- */

  function appliquerLocal(op) {
    if (!op.table) return;   // modification de l'agenda TAC : rien à changer dans les tables
    var t = table(op.table), k = cle(op.table);
    if (op.type === 'supprimer') {
      var i = t.findIndex(function (x) { return x[k] === op.id; });
      if (i >= 0) t.splice(i, 1);
      return;
    }
    var l = op.ligne, ex = t.find(function (x) { return x[k] === l[k]; });
    var propre = {};
    Object.keys(l).forEach(function (c) { propre[c] = Array.isArray(l[c]) ? l[c].join(',') : (l[c] === true ? 'oui' : l[c] === false ? '' : l[c]); });
    if (ex) Object.keys(propre).forEach(function (c) { ex[c] = propre[c]; });
    else t.push(propre);
  }

  function copieLigne(nomTable, id) {
    var k = cle(nomTable), x = table(nomTable).find(function (y) { return y[k] === id; });
    return x ? JSON.parse(JSON.stringify(x)) : null;
  }

  function pousser(op) {
    appliquerLocal(op);
    etat.file.push(op);
    u.ecrireLocal('file', etat.file);
    sauverCopie();
    notifier();
    viderFile();
  }

  var enCours = false, tacCrees = {};   // événement de l'outil -> identifiant TAC
  function viderFile() {
    if (enCours || !etat.file.length) return;
    enCours = true;
    var op = etat.file[0], lot = [];
    var groupable = function (o) { return o.type === 'enregistrer' || o.type === 'marquer' || o.type === 'supprimer'; };
    while (lot.length < lotMax && etat.file[lot.length] && groupable(etat.file[lot.length])) lot.push(etat.file[lot.length]);
    var n = lot.length || 1;
    var promesse = lot.length ? App.api.appel('Donnees_lot', { ops: lot.map(function (o) { return { type: o.type, table: o.table, ligne: o.ligne, id: o.id, date: o.date }; }) })
      : op.type === 'agenda' ? App.api.appel('Agenda_creer', { id: op.ligne.id })
      : op.type === 'agenda_supprimer' ? App.api.appel('Agenda_supprimer', { tac_id: op.tac_id || tacCrees[op.ev] || '' })
      : op.type === 'photo' ? App.pages.petits.imagePhoto(op.id).then(function (x) { return x ? App.api.appel('Photo_ajouter', { id: op.id, donnees: x }) : null; })
      : App.api.appel('Agenda_maj', op.data);
    promesse.then(function (r) {
      etat.file.splice(0, n);
      envois++; essais = 0; lotMax = 50;
      u.ecrireLocal('file', etat.file);
      if (r && r.rev) {
        if (r.avant !== undefined && r.avant !== etat.rev) aRecharger = true;   // l'autre parent a modifié quelque chose entre-temps
        etat.rev = r.rev;
      }
      if (op.type === 'agenda' && r && r.tac_id) tacCrees[op.ligne.id] = r.tac_id;
      if (op.type === 'agenda_maj' || op.type === 'agenda_supprimer') { etat.fenetresTac = []; assurerTacAffiche(); }
      if (op.type === 'agenda' && r && r.tac_id) {
        if (copieLigne('EVENEMENTS', op.ligne.id)) appliquerLocal({ table: 'EVENEMENTS', ligne: { id: op.ligne.id, tac_id: r.tac_id } });
        etat.fenetresTac = []; assurerTacAffiche();
      }
      enCours = false;
      if (!etat.file.length) { sauverCopie(); if (aRecharger) recharger().catch(function () { aRecharger = true; }); else notifier(); }
      viderFile();
    }, function (e) {
      enCours = false;
      if (e.code === 'SESSION') return;   // la file est gardée : elle repart après la reconnexion
      // Réseau coupé, serveur occupé ou panne passagère de Google : on garde et on réessaie
      if (e.code === 'RESEAU' || e.code === 'OCCUPE' || (e.code === 'ERREUR' && ++essais < 4)) { setTimeout(viderFile, e.code === 'OCCUPE' ? 4000 : 15000); return; }
      essais = 0;
      if (n > 1) { lotMax = 1; viderFile(); return; }   // une seule modification est refusée : on la cherche, les autres passent
      etat.file.shift();
      u.ecrireLocal('file', etat.file);
      if (/^agenda/.test(op.type)) etat.fenetresTac = [];   // on relit le véritable état de TAC
      u.toast('Non enregistré : ' + e.message, { erreur: true });
      recharger().catch(function () {});
      viderFile();
    });
  }

  function proposerAnnulation(message, defaire) {
    u.toast(message, { annuler: defaire });
  }

  /** Crée ou modifie une ligne. options : { message, sansAnnuler } */
  function enregistrer(nomTable, ligne, options) {
    options = options || {};
    var k = cle(nomTable);
    if (!ligne[k]) ligne[k] = u.uid(nomTable.charAt(0));
    var avant = copieLigne(nomTable, ligne[k]);
    pousser({ type: 'enregistrer', table: nomTable, ligne: ligne });
    if (options.message !== false && !options.sansAnnuler) {
      proposerAnnulation(options.message || 'Enregistré', function () {
        if (avant) {
          Object.keys(ligne).forEach(function (c) { if (!(c in avant)) avant[c] = ''; });   // un champ ajouté doit aussi s'effacer
          pousser({ type: 'enregistrer', table: nomTable, ligne: avant });
        } else pousser({ type: 'supprimer', table: nomTable, id: ligne[k] });
        if (options.apresAnnulation) options.apresAnnulation(avant);
      });
    }
    return ligne;
  }

  function supprimer(nomTable, id, options) {
    options = options || {};
    var avant = copieLigne(nomTable, id);
    pousser({ type: 'supprimer', table: nomTable, id: id });
    if (avant && options.message !== false) {
      proposerAnnulation(options.message || 'Supprimé', function () { pousser({ type: 'enregistrer', table: nomTable, ligne: avant }); if (options.apresAnnulation) options.apresAnnulation(avant); });
    }
  }

  /**
   * Change l'état d'une tâche (calculée ou saisie) : { fait: true } coche, { responsable: 'papa' } attribue,
   * { date: '2026-11-12' } reporte, { ignoree: true } écarte. Le même état est lu partout.
   */
  function marquer(t, changement, options) {
    options = options || {};
    var avant = copieLigne('TACHES', t.id);
    var ligne = { id: t.id, source: t.source || 'regle' };
    if (t.source === 'manuel' && !avant) { ligne.titre = t.titre; }
    if (!avant && t.source !== 'manuel') { ligne.titre = t.titre; ligne.regle = t.regle || ''; ligne.ev = t.ev || ''; }
    Object.keys(changement).forEach(function (c) { ligne[c] = changement[c]; });
    if ('fait' in changement) {
      ligne.merci = '';
      ligne.fait = changement.fait ? 'oui' : '';
      ligne.fait_par = changement.fait ? moi() : '';
      ligne.fait_le = changement.fait ? u.maintenant() : '';
    }
    appliquerLocal({ table: 'TACHES', ligne: ligne });
    etat.file.push({ type: 'marquer', table: 'TACHES', ligne: ligne, date: t.rappel ? t.rappel.prochain : t.date });
    u.ecrireLocal('file', etat.file); sauverCopie(); notifier(); viderFile();
    // Une tâche issue d'un chantier le fait avancer
    var suite = 'fait' in changement && t.chantier && App.pages.chantiers ? App.pages.chantiers.suiteTache(t, !!changement.fait) : '';
    function defaire() {
        var retour = avant || { id: t.id, fait: '', fait_par: '', fait_le: '', responsable: '', ignoree: '', date: '', source: t.source || 'regle' };
        appliquerLocal({ table: 'TACHES', ligne: retour });
        etat.file.push({ type: 'marquer', table: 'TACHES', ligne: retour, date: t.date });
        u.ecrireLocal('file', etat.file); sauverCopie(); notifier(); viderFile();
        if ('fait' in changement && t.chantier && App.pages.chantiers) App.pages.chantiers.suiteTache(t, !changement.fait);
    }
    if (options.message !== false) proposerAnnulation(options.message || suite || ('fait' in changement ? (changement.fait ? 'Fait' : 'Remis à faire') : 'Enregistré'), defaire);
    return defaire;
  }

  /** Plusieurs tâches d'un coup, avec une seule annulation. changements : [[tache, { date: … }], …] */
  function marquerPlusieurs(changements, message, apresAnnulation) {
    var retours = changements.map(function (x) { return marquer(x[0], x[1], { message: false }); });
    proposerAnnulation(message, function () { apresAnnulation && apresAnnulation(); retours.forEach(function (r) { r(); }); notifier(); });
    notifier();
  }

  function envoyer(op) { etat.file.push(op); u.ecrireLocal('file', etat.file); viderFile(); }
  function recopierDansTac(id) { envoyer({ type: 'agenda', table: 'EVENEMENTS', ligne: { id: id } }); }
  function retirerDeTac(id, tacId) { envoyer({ type: 'agenda_supprimer', ev: id, tac_id: tacId }); }

  /** Événement saisi dans l'outil, éventuellement recopié dans TAC. */
  function enregistrerEvenement(ev, versTac) {
    var nouveau = !ev.id;
    var tac = versTac || ev.tac_id;
    enregistrer('EVENEMENTS', ev, { message: nouveau ? 'Événement ajouté' : 'Événement modifié', apresAnnulation: function (avant) {
      if (!tac) return;
      if (avant && avant.tac_id) recopierDansTac(ev.id); else retirerDeTac(ev.id, '');   // TAC suit l'annulation
    } });
    if (tac) recopierDansTac(ev.id);
    return ev;
  }

  /** Modifie (ou supprime, avec { supprimer: true }) un événement de TAC. */
  function modifierTac(data) {
    Object.keys(etat.tac).forEach(function (k) {
      if (etat.tac[k].id !== data.id) return;
      if (data.supprimer) delete etat.tac[k];
      else { Object.assign(etat.tac[k], { titre: data.titre, date: data.date, date_fin: data.date_fin || '', debut: data.debut || '', fin: data.fin || '', journee: !data.debut }); }
    });
    etat.file.push({ type: 'agenda_maj', data: data });
    u.ecrireLocal('file', etat.file); sauverCopie(); notifier(); viderFile();
    u.toast(data.supprimer ? 'Supprimé de TAC' : 'Modifié dans TAC');
  }

  function rafraichirTac() { etat.fenetresTac = []; return assurerTacAffiche().then(function () { u.toast('Agenda à jour'); }); }

  function supprimerEvenement(ev) {
    supprimer('EVENEMENTS', ev.id, { message: 'Événement supprimé', apresAnnulation: function () { if (ev.tac_id) recopierDansTac(ev.id); } });
    if (ev.tac_id) retirerDeTac(ev.id, ev.tac_id);
  }

  /** Occurrence d'un événement TAC ou d'une activité : conducteur, annulation. */
  function majOccurrence(ref, changement) {
    var ex = table('OCCURRENCES').find(function (o) { return o.ref === ref; });
    var ligne = Object.assign({ id: ex ? ex.id : 'o' + ref.replace(/[^\w]/g, '').slice(-30) + u.uid().slice(-4), ref: ref }, changement);
    enregistrer('OCCURRENCES', ligne, { message: changement.conducteur !== undefined || changement.conducteur_retour !== undefined ? 'Trajet noté' : 'Enregistré' });
  }

  App.store = {
    etat: etat, demarrer: demarrer, recharger: recharger, ecouter: ecouter, notifier: notifier, assurerTac: assurerTac,
    donnees: donnees, calcul: calcul, table: table, personne: personne, nom: nom, personnes: personnes, parents: parents,
    enfants: enfants, moi: moi, type: type, domaine: domaine, enregistrer: enregistrer, supprimer: supprimer, marquer: marquer, marquerPlusieurs: marquerPlusieurs, envoyer: envoyer,
    enregistrerEvenement: enregistrerEvenement, supprimerEvenement: supprimerEvenement, modifierTac: modifierTac, rafraichirTac: rafraichirTac, majOccurrence: majOccurrence,
    attente: function () { return etat.file.length; }, version: function () { return version; }
  };
})(window.App);
