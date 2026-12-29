/* Composants d'interface partagés : pastilles, lignes de tâche et d'événement, fiches, ajout rapide. */
(function (App) {
  'use strict';
  var u = App.u, h = u.h, D = u.D, T = u.T, S = App.store;

  /* ---------- Personnes ---------- */

  function couleur(id) { var p = S.personne(id); return p ? p.couleur || '#888' : '#bbb'; }
  function initiale(id) {
    var p = S.personne(id);
    if (!p) return '?';
    if (p.role === 'groupe') return p.id === 'parents' ? '2' : '★';
    return p.nom.charAt(0).toUpperCase();
  }
  function pastille(id, options) {
    options = options || {};
    var vide = !id;
    return h('span.pastille' + (vide ? '.vide' : '') + (options.petite ? '.petite' : ''), {
      style: vide ? null : { '--c': couleur(id) }, title: vide ? 'À attribuer' : S.nom(id)
    }, vide ? '?' : initiale(id));
  }
  function nomCourt(id) { return id ? S.nom(id) : 'À attribuer'; }
  function barreCouleurs(ids) {
    ids = T.liste(ids);
    if (!ids.length) return 'var(--ligne)';
    if (ids.length === 1) return couleur(ids[0]);
    var pas = 100 / ids.length;
    return 'linear-gradient(' + ids.map(function (id, i) { return couleur(id) + ' ' + (i * pas) + '% ' + ((i + 1) * pas) + '%'; }).join(',') + ')';
  }

  /** Choix de personnes en pastilles cliquables. options : { multiple, valeur, roles, avecVide, libelleVide, onchange } */

  var COULEURS_PROCHES = ['#795548', '#607d8b', '#9e9d24', '#00897b', '#6d4c41', '#5c6bc0', '#8d6e63', '#26a69a'];
  /** Choisir ou ajouter un proche (ami, famille, voisin) pour un trajet. Rappelle cb(id). */
  function choisirProche(cb) {
    fiche('Quelqu\'un d\'autre pour ce trajet', function (f) {
      var z = h('div.pile');
      var proches = S.personnes(function (p) { return p.role === 'proche' || p.role === 'aide'; });
      if (proches.length) {
        z.appendChild(h('div.liste-choix', proches.map(function (p) {
          return h('button.choix-grand', { onclick: function () { f.fermer(); cb(p.id); } }, pastille(p.id), p.nom);
        })));
      }
      var nom = entree({ placeholder: 'Prénom ou lien (Mamie, Camille, voisine…)' });
      z.appendChild(champ(proches.length ? 'Une autre personne' : 'Qui ?', nom, 'Elle est mémorisée : la prochaine fois, un simple clic. Pour l\'école et la crèche, une tâche « prévenir » est créée la veille.'));
      z.appendChild(h('button.bouton.principal', { onclick: function () {
        var n = nom.value.trim();
        if (!n) { nom.focus(); return; }
        var id = u.uid('p');
        S.enregistrer('PERSONNES', { id: id, nom: n, initiales: '', role: 'proche', repas: '', midi_semaine: '', couleur: COULEURS_PROCHES[proches.length % COULEURS_PROCHES.length], couleur_tac: '', mots_cles: '', membres: '', ordre: 20 + proches.length }, { message: false });
        f.fermer(); cb(id);
      } }, 'Ajouter ce proche'));
      return z;
    });
  }

  /** Boutons « qui fait ce trajet » : les parents, ceux déjà choisis (Chloé, Mamie…), et « + » pour quelqu'un d'autre. */
  function boutonsTrajet(x) {
    var qui = Moteur.individus(x.qui, S.donnees());
    var gens = S.personnes(function (p) { return p.role === 'parent' || ((p.role === 'aide' || p.role === 'proche') && qui.indexOf(p.id) >= 0); });
    function attribuer(v) {
      if (x.source === 'interne') S.enregistrer('EVENEMENTS', { id: x.occ.source_id, conducteur: v || '-' }, { message: v ? 'Trajet : ' + S.nom(v) : 'Trajet à attribuer' });
      else { var l = {}; l[x.sens === 'aller' ? 'conducteur' : 'conducteur_retour'] = v || '-'; S.majOccurrence(x.ref, l); }
    }
    return h('div.attribution', gens.map(function (p) {
      var actif = qui.indexOf(p.id) >= 0;
      return h('button.mini' + (actif ? '.actif' : ''), { style: { '--c': p.couleur }, title: p.nom, 'aria-label': (x.sens === 'aller' ? 'Emmené par ' : 'Récupéré par ') + p.nom,
        onclick: function () { attribuer(actif ? '' : p.id); } }, p.initiales || p.nom.charAt(0).toUpperCase());
    }), h('button.mini', { title: 'Quelqu\'un d\'autre (Chloé, famille, ami…)', 'aria-label': 'Confier à quelqu\'un d\'autre', onclick: function () { choisirProche(attribuer); } }, '+'));
  }

  /**
   * Choix de personnes : une seule ligne qui dit qui est choisi ; un toucher ouvre la liste à cocher.
   * options.deplie : la liste reste ouverte (fiches où c'est la seule question).
   */
  function choixPersonnes(options) {
    var valeur = T.liste(options.valeur), ouvert = !!options.deplie;
    var zone = h('div.choix-pers');
    function dire() { options.onchange && options.onchange(options.multiple ? valeur.join(',') : (valeur[0] || '')); }
    function fermer(e) { if (e && zone.contains(e.target)) return; ouvert = false; document.removeEventListener('click', fermer, true); dessiner(); }
    function point(p) { return h('span.point', { style: { background: p.couleur || '#888' } }); }
    function option(actif, contenu, action) {
      return h('button.option-pers' + (actif ? '.active' : ''), { type: 'button', role: options.multiple ? 'checkbox' : 'radio', 'aria-checked': String(actif), onclick: action }, h('span.coche-pers', actif ? '✓' : ''), contenu);
    }
    function dessiner() {
      u.vider(zone);
      var choisis = valeur.map(S.personne).filter(Boolean);
      if (!options.deplie) zone.appendChild(h('button.bouton-pers', { type: 'button', 'aria-expanded': String(ouvert), onclick: function () {
        ouvert = !ouvert;
        if (ouvert) document.addEventListener('click', fermer, true); else document.removeEventListener('click', fermer, true);
        dessiner();
      } }, h('span.noms-pers', choisis.length ? choisis.map(function (p) { return h('span.nom-pers', point(p), p.nom); }) : h('span.meta', options.libelleVide || 'Choisir…')), h('span.chevron', '▾')));
      if (!ouvert) return;
      var l = h('div.liste-pers');
      if (options.avecVide) l.appendChild(option(!valeur.length, options.libelleVide || 'Personne', function () { valeur = []; dire(); if (options.deplie) dessiner(); else fermer(); }));
      S.personnes(function (p) {
        if (options.avecAutre && (p.role === 'aide' || p.role === 'proche')) return valeur.indexOf(p.id) >= 0;   // Chloé, Mamie… : seulement via « Quelqu'un d'autre » ou si déjà choisis
        if (options.avecDeux && p.id === 'parents') return true;
        return options.roles ? options.roles.indexOf(p.role) >= 0 : p.role !== 'proche';
      }).forEach(function (p) {
        var actif = valeur.indexOf(p.id) >= 0;
        l.appendChild(option(actif, [point(p), p.nom], function () {
          if (options.multiple) { valeur = actif ? valeur.filter(function (x) { return x !== p.id; }) : valeur.concat([p.id]); dire(); dessiner(); return; }
          valeur = actif && options.avecVide ? [] : [p.id];
          dire();
          if (options.deplie) dessiner(); else fermer();
        }));
      });
      if (options.avecAutre) l.appendChild(option(false, '＋ Quelqu\'un d\'autre…', function () {
        choisirProche(function (id) { valeur = options.multiple ? valeur.concat([id]) : [id]; dire(); if (options.deplie) dessiner(); else fermer(); });
      }));
      if (options.multiple && !options.deplie) l.appendChild(h('button.bouton.discret.petit.ok-pers', { type: 'button', onclick: function () { fermer(); } }, 'OK'));
      zone.appendChild(l);
    }
    dessiner();
    zone.valeur = function () { return options.multiple ? valeur.join(',') : (valeur[0] || ''); };
    zone.fixer = function (v) { valeur = T.liste(v); dessiner(); };
    return zone;
  }

  /* ---------- Fiches (panneau qui monte du bas) ---------- */

  var pile = [];
  function fiche(titre, contenu, options) {
    options = options || {};
    var fond = h('div.fond-fiche');
    var panneau = h('div.fiche' + (options.large ? '.large' : ''), { role: 'dialog', 'aria-label': titre });
    var corps = h('div.corps-fiche');
    panneau.appendChild(h('div.tete-fiche', h('h2', titre), h('button.icone', { 'aria-label': 'Fermer', onclick: fermer }, '✕')));
    panneau.appendChild(corps);
    fond.appendChild(panneau);
    fond.addEventListener('click', function (e) { if (e.target === fond) fermer(); });
    document.body.appendChild(fond);
    document.body.classList.add('fiche-ouverte');
    var f = { fermer: fermer, corps: corps, panneau: panneau };
    function fermer() {
      fond.classList.add('sortie');
      setTimeout(function () { fond.remove(); }, 180);
      pile = pile.filter(function (x) { return x !== f; });
      if (!pile.length) document.body.classList.remove('fiche-ouverte');
      options.onfermer && options.onfermer();
    }
    pile.push(f);
    marquerRetour();
    var c = typeof contenu === 'function' ? contenu(f) : contenu;
    if (c) u.h && corps.appendChild(c);
    setTimeout(function () { var champ = corps.querySelector('[autofocus]'); if (champ) champ.focus(); }, 60);
    return f;
  }
  // Bouton Retour d'Android : il ferme la fiche du dessus, sans changer la page derrière
  function marquerRetour() { try { if (!(history.state && history.state.fiche)) history.pushState({ fiche: 1 }, ''); } catch (e) { /* aperçu intégré */ } }
  window.addEventListener('popstate', function () { if (!pile.length) return; pile[pile.length - 1].fermer(); if (pile.length) marquerRetour(); });
  window.addEventListener('hashchange', function () { toutFermer(); });

  function toutFermer() { pile.slice().forEach(function (f) { f.fermer(); }); }

  /** Replie les blocs d'une longue page : seul le titre reste. L'état est gardé tant que l'application est ouverte. */
  var plis = {};
  function plierBlocs(zone, page, ouverts) {
    Array.prototype.slice.call(zone.children).filter(function (b) { return b.matches('section.bloc') && b.querySelector('h2'); }).forEach(function (b, i) {
      var h2 = b.querySelector('h2'), cle = page + '|' + h2.textContent.replace(/\d+$/, '');
      if (plis[cle] === undefined) plis[cle] = (ouverts || []).indexOf(i) >= 0;
      var d = h('details.bloc.pli', h('summary', h2.cloneNode(true), h('span.chevron', '▾')));
      d.open = plis[cle];
      d.addEventListener('toggle', function () { plis[cle] = d.open; });
      zone.insertBefore(d, b);
      d.appendChild(b);
    });
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pile.length) pile[pile.length - 1].fermer(); });

  function champ(libelle, element, aide) {
    return h('label.champ', h('span.libelle', libelle), element, aide ? h('span.aide', aide) : null);
  }
  function entree(attrs) { return h('input', Object.assign({ type: 'text' }, attrs || {})); }
  function liste(options, valeur, attrs) {
    var s = h('select', attrs || {});
    options.forEach(function (o) {
      var v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o;
      s.appendChild(h('option', { value: v, selected: String(v) === String(valeur) ? 'selected' : null }, l));
    });
    return s;
  }
  function choixJours(valeur) {
    var v = T.liste(valeur).map(Number), zone = h('div.jours');
    D.JOURS_COURTS.slice(1).forEach(function (j, i) {
      var n = i + 1;
      var b = h('button.puce' + (v.indexOf(n) >= 0 ? '.active' : ''), { type: 'button', onclick: function () {
        b.classList.toggle('active');
      } }, j.replace('.', ''));
      b.dataset.jour = n;
      zone.appendChild(b);
    });
    zone.valeur = function () { return Array.prototype.map.call(zone.querySelectorAll('.active'), function (b) { return b.dataset.jour; }).join(','); };
    return zone;
  }

  /* ---------- Tâches ---------- */

  function texteQuand(t) {
    var p = [];
    if (t.limite && t.date) p.push((t.en_retard ? 'Délai dépassé : ' : 'Au plus tard ') + D.jourCourt(t.date));
    else if (t.heure) p.push(D.heureLisible(t.heure));
    if (t.date_prevue) p.push('reporté');
    return p.join(' · ');
  }

  var GENRES = { appel: { nom: 'Appeler', icone: '📞' }, mail: { nom: 'Écrire', icone: '✉️' }, rdv: { nom: 'Prendre rendez-vous', icone: '📅' }, achat: { nom: 'Acheter', icone: '🛍' }, autre: { nom: 'À faire', icone: '🔔' } };

  /** Responsable habituel de la règle (ou de l'échéance) qui a créé la tâche. */
  function responsableHabituel(t) {
    if (t.source === 'regle') { var r = S.table('REGLES').find(function (x) { return x.id === t.regle; }); return r ? { table: 'REGLES', id: r.id, valeur: r.responsable, alternance: r.alternance } : null; }
    if (t.source === 'echeance') { var e = S.table('ECHEANCES').find(function (x) { return x.id === t.echeance; }); return e ? { table: 'ECHEANCES', id: e.id, valeur: e.responsable } : null; }
    return null;
  }

  /** Une échéance se termine par un rendez-vous pris ou par « fait » (qui programme la suivante), pas par une simple coche. */
  function cocherEcheance(t) {
    if (t.source !== 'echeance' || t.fait) return false;
    var e = S.table('ECHEANCES').find(function (x) { return x.id === t.echeance; }), P = App.pages.echeances;
    if (!e) return false;
    if (T.oui(e.sans_rdv)) { P.fait(e); return true; }
    fiche(e.nom, function (f) {
      return h('div.liste-choix', [['📅', 'Rendez-vous pris', 'Noter la date : il apparaîtra dans la semaine', P.rdvPris], ['✓', 'C\'est déjà fait', 'Et programmer la prochaine fois', P.fait]].map(function (x) {
        return h('button.choix-grand', { type: 'button', onclick: function () { f.fermer(); x[3](e); } }, h('span.ic', x[0]), h('span', h('b', x[1]), h('div.meta', x[2])));
      }));
    });
    return true;
  }

  /* ---------- À faire avant le… : le rappel reste là jusqu'à ce qu'on réponde ---------- */

  var PREMIERS = [[3, '3 jours avant'], [7, '1 semaine avant'], [14, '2 semaines avant'], [30, '1 mois avant'], [60, '2 mois avant'], [90, '3 mois avant'], [180, '6 mois avant']];
  var PUIS = [[1, 'chaque jour'], [3, 'tous les 3 jours'], [7, 'chaque semaine'], [14, 'toutes les 2 semaines'], [30, 'chaque mois']];
  function champsRappel(avant, tous) {
    var a = liste(PREMIERS, +avant || 14), b = liste(PUIS, +tous || 7), z = h('div', h('div.ligne-champs', champ('Premier rappel', a), champ('Puis', b)), h('p.aide', 'Et toujours trois jours avant, la veille et le jour même, tant que ce n\'est pas fait.'));
    z.valeurs = function () { return { avant: a.value, tous: b.value }; };
    z.ecouter = function (fn) { a.addEventListener('change', fn); b.addEventListener('change', fn); };
    return z;
  }
  function dansJours(n) { return n <= 0 ? 'aujourd\'hui' : n === 1 ? 'demain' : n < 21 ? 'dans ' + n + ' jours' : n < 60 ? 'dans ' + Math.round(n / 7) + ' semaines' : 'dans ' + Math.round(n / 30.4) + ' mois'; }
  function plusTard(t) {
    var le = Moteur.prochainRappel(t, D.aujourdhui());
    S.marquer(t, { rappel_le: le }, { message: 'On en reparle ' + D.jourCourt(le) });
  }
  function ligneAvant(t) {
    var l = ligneTache(t, { attribution: !t.responsable });
    return h('div.a-avant', l, h('div.actions-avant', h('span.meta', dansJours(t.rappel.reste)),
      h('button.puce', { type: 'button', onclick: function () { plusTard(t); } }, 'Plus tard'),
      h('button.puce', { type: 'button', onclick: function () { choisirJour(t); } }, '📅 Un jour')));
  }
  function choisirJour(t) {
    fiche('Quand s\'en occuper ?', function (f) {
      var auj = D.aujourdhui(), sam = D.ajouterJours(D.lundi(auj), D.jourSemaine(auj) >= 6 ? 12 : 5), d = entree({ type: 'date', min: auj, max: t.date, 'aria-label': 'Jour choisi' });
      function fixer(j) { if (!j) return; if (j > t.date) j = t.date; S.marquer(t, { rappel_le: j }, { message: 'Noté pour ' + D.jourCourt(j) }); f.fermer(); }
      d.addEventListener('change', function () { fixer(d.value); });
      return h('div.pile', h('p', h('b', t.titre), h('br'), h('span.meta', 'À faire avant le ' + D.jourLong(t.date))),
        h('div.choix', [['Demain', D.ajouterJours(auj, 1)], ['Ce week-end', sam], ['Lundi prochain', D.ajouterJours(D.lundi(auj), 7)]].filter(function (x) { return x[1] <= t.date; }).map(function (x) { return h('button.puce', { type: 'button', onclick: function () { fixer(x[1]); } }, x[0]); })), champ('Un autre jour', d));
    });
  }

  /** Ligne de tâche : case à cocher, titre, responsable. options : { jour, attribution } */
  function ligneTache(t, options) {
    options = options || {};
    var dom = t.domaine && S.domaine(t.domaine);
    var ligne = h('div.tache' + (t.fait ? '.faite' : '') + (t.en_retard ? '.retard' : '') + (t.limite && !t.fait ? '.limite' : '') + (t.important && !t.fait ? '.important' : '') + (t.peutetre && !t.fait ? '.peutetre' : '') + (t.routine ? '.routine' : ''));
    var caseCoche = h('button.coche', { 'aria-label': t.fait ? 'Remettre à faire' : 'Marquer comme fait', onclick: function (e) {
      e.stopPropagation();
      if (cocherEcheance(t)) return;
      ligne.classList.toggle('faite');
      S.marquer(t, { fait: !t.fait });
    } }, t.fait ? '✓' : '');
    var meta = [];
    var q = texteQuand(t);
    if (options.jour && t.date && !(q && q.indexOf(D.jourCourt(t.date)) >= 0)) meta.push(D.jourCourt(t.date));
    if (q) meta.push(q);
    if (t.fait && t.fait_par) meta.push('fait par ' + S.nom(t.fait_par));
    if (t.raison_resp && !t.fait) meta.push('↪ ' + t.raison_resp);
    if (t.privee) meta.push('🔒 pour vous seul');
    if (t.peutetre && !t.fait) meta.push('peut-être');
    if (t.glisse && !t.fait) meta.push('↻ depuis ' + D.jourCourt(t.date_origine));
    if (t.periode === 'weekend' && !t.date && !t.fait) meta.push('samedi ou dimanche');
    if (!t.fait && bruyant(t.titre)) meta.push('🔊 ' + texteBruit(t.date || (t.periode === 'weekend' ? D.ajouterJours(t.semaine, 5) : D.aujourdhui())));
    if (t.photos) meta.push((/\bph/.test(t.photos) ? '📷' : '') + (/\bau/.test(t.photos) ? '🎙 vocal' : ''));
    if (t.notes && !t.fait && options.notes !== false) meta.push('→ ' + String(t.notes).split('\n')[0].slice(0, 60));
    ligne.appendChild(caseCoche);
    ligne.appendChild(h('div.texte-tache', { onclick: function () { ficheTache(t); } },
      h('div.titre-tache', t.important && !t.fait ? h('span.marque-important', '!') : null, t.genre && t.genre !== 'autre' && GENRES[t.genre] ? h('span.icone-dom', GENRES[t.genre].icone) : dom ? h('span.icone-dom', dom.icone) : null, t.titre),
      meta.length ? h('div.meta', meta.join(' · ')) : null));
    if (t.contact) {
      var k = S.table('CONTACTS').find(function (x) { return x.id === t.contact; });
      if (k && k.telephone) ligne.appendChild(h('a.bouton.icone.petit-contact', { href: 'tel:' + k.telephone.replace(/\s/g, ''), title: k.nom + ' : ' + k.telephone, 'aria-label': 'Appeler ' + k.nom, onclick: function (e) { e.stopPropagation(); } }, '📞'));
    }
    if (options.reporter && !t.fait && t.date && !(t.rappel && t.date > D.aujourdhui())) {
      ligne.appendChild(h('button.reporter', { type: 'button', title: 'Reporter à demain', 'aria-label': 'Reporter à demain', onclick: function (e) {
        e.stopPropagation();
        var d = D.ajouterJours(t.date < D.aujourdhui() ? D.aujourdhui() : t.date, 1);
        S.marquer(t, { date: d }, { message: 'Reporté à ' + D.jourCourt(d) });
      } }, 'Demain'));
    }
    if (options.attribution && !t.fait) {
      ligne.appendChild(h('div.attribution', S.parents().concat([S.personne('parents')]).filter(Boolean).map(function (p) {
        var actif = t.responsable === p.id;
        return h('button.mini' + (actif ? '.actif' : ''), { style: { '--c': p.couleur }, title: p.id === 'parents' ? 'Les deux' : p.nom, 'aria-label': 'Confier à ' + (p.id === 'parents' ? 'les deux' : p.nom),
          onclick: function (e) { e.stopPropagation(); S.marquer(t, { responsable: actif ? '' : p.id }, { message: actif ? 'Responsable retiré' : 'Confié à ' + (p.id === 'parents' ? 'vous deux' : p.nom) }); } },
          p.id === 'parents' ? '2' : p.nom.charAt(0).toUpperCase());
      })));
    } else {
      ligne.appendChild(h('button.resp', { 'aria-label': 'Responsable : ' + nomCourt(t.responsable), onclick: function (e) { e.stopPropagation(); choisirResponsable(t); } }, pastille(t.responsable)));
    }
    return ligne;
  }

  /** L'événement (ou la fête) à l'origine d'une tâche : « acheter le cadeau » mène à l'anniversaire. */
  function evenementDeTache(t) {
    var ref = t.ev || '';
    if (!ref || ref.indexOf('proj:') === 0) return null;
    var date = t.ev_date || t.date;
    if (!date) return null;
    var r = S.calcul(D.ajouterJours(date, -1), D.ajouterJours(date, 1));
    return r.occurrences.find(function (o) { return o.ref === ref; }) || null;
  }

  /** ⚡ Imprévu : les cas qui arrivent sans prévenir, en un geste. */
  function imprevu(options) {
    options = options || {};
    var date = options.date || D.aujourdhui();
    fiche('Un imprévu', function (f) {
      function choix(icone, titre, aide, fn) {
        return h('button.choix-grand', { onclick: function () { f.fermer(); fn(); } }, h('span.ic', icone), h('span', h('b', titre), h('div.meta', aide)));
      }
      return h('div.liste-choix',
        choix('🤒', 'Un enfant est malade', 'Prévient l\'école ou la crèche, retire ses trajets, demande qui le garde', function () { formMalade(date); }),
        choix('📅', 'Un rendez-vous s\'ajoute', 'Une phrase suffit : « Dentiste Jeanne vendredi 9h »', function () { ajoutRapide({ mode: 'evenement', date: date }); }),
        choix('🚫', 'Pas d\'école, crèche fermée', 'Grève, journée pédagogique, pont, fermeture exceptionnelle', function () { formFermeture(date); }),
        choix('🚗', 'Changer qui fait un trajet', 'Ouvre les trajets de la semaine', function () { location.hash = '#/trajets'; }));
    });
  }

  function formMalade(date) {
    fiche('Un enfant est malade', function (f) {
      var qui = choixPersonnes({ multiple: true, valeur: '', roles: ['enfant'], deplie: true });
      var duree = liste([['0', 'Aujourd\'hui'], ['1', 'Aujourd\'hui et demain'], ['2', '3 jours'], ['4', 'Toute la semaine']], '0');
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var ids = qui.valeur();
        if (!ids) { u.toast('Choisissez l\'enfant', { erreur: true }); return; }
        var fin = D.ajouterJours(date, +duree.value);
        var noms = T.enumerer(T.liste(ids).map(S.nom));
        S.enregistrerEvenement({ id: '', titre: noms + ' malade', type: 'malade', date: date, date_fin: fin > date ? fin : '', debut: '', fin: '', journee: 'oui', personnes: ids,
          conducteur: '', lieu: '', notes: '', tac_id: '', cree_par: S.moi(), cree_le: u.maintenant() }, false);
        f.fermer();
        u.toast('Noté. Les tâches « prévenir » et « qui le garde » sont dans votre liste.', { duree: 4000 });
      } }, champ('Qui ?', qui), champ('Combien de temps ?', duree),
        h('p.aide', 'Ses trajets et activités sont retirés, il mange à la maison, et l\'outil crée : prévenir l\'école ou la crèche, qui le garde, appeler le médecin.'),
        h('button.bouton.principal', { type: 'submit' }, 'Enregistrer'));
    });
  }

  function formFermeture(date) {
    fiche('Pas d\'école ou crèche fermée', function (f) {
      var quoi = liste([['ecole', 'École'], ['creche', 'Crèche'], ['tout', 'École et crèche']], 'ecole');
      var nom = entree({ value: 'Pas d\'école', placeholder: 'Grève, journée pédagogique…' });
      var jour = entree({ type: 'date', value: date }), jusque = entree({ type: 'date', value: '' });
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var du = jour.value || date, au = jusque.value && jusque.value > du ? jusque.value : du;
        S.enregistrer('PERIODES', { id: u.uid('v'), nom: nom.value.trim() || 'Fermeture', du: du, au: au, concerne: quoi.value }, { message: 'Noté : plus de tâche ni de trajet d\'école ces jours-là' });
        f.fermer();
      } }, champ('Ce qui est fermé', quoi), champ('Pourquoi', nom),
        h('div.ligne-champs', champ('Le', jour), champ('Jusqu\'au (facultatif)', jusque)),
        h('button.bouton.principal', { type: 'submit' }, 'Enregistrer'));
    });
  }

  function choisirResponsable(t) {
    fiche('Qui s\'en occupe ?', function (f) {
      var z = h('div.liste-choix');
      S.personnes(function (p) { return p.role === 'parent' || p.id === 'parents'; }).forEach(function (p) {
        z.appendChild(h('button.choix-grand' + (t.responsable === p.id ? '.actif' : ''), { onclick: function () {
          S.marquer(t, { responsable: p.id }, { message: 'Confié à ' + p.nom }); f.fermer();
        } }, pastille(p.id), p.nom));
      });
      z.appendChild(h('button.choix-grand', { onclick: function () { S.marquer(t, { responsable: '' }, { message: 'Responsable retiré' }); f.fermer(); } }, pastille(''), 'À attribuer'));
      if (t.domaine && S.domaine(t.domaine)) {
        z.appendChild(h('p.aide', 'Par défaut : le responsable du domaine « ' + S.domaine(t.domaine).nom + ' ». Pour changer durablement, voir Responsabilités.'));
      }
      return z;
    });
  }

  function ficheTache(t) {
    fiche(t.titre, function (f) {
      var c = h('div.pile');
      var dom = t.domaine && S.domaine(t.domaine);
      var infos = [];
      infos.push(h('p', h('b', t.limite ? 'Au plus tard : ' : 'Prévu : '), t.date ? D.jourLong(t.date) + (t.heure ? ' à ' + D.heureLisible(t.heure) : '') : 'dès que possible'));
      if (t.notes) infos.push(h('p', h('b', 'Détail : '), t.notes));
      if (dom) infos.push(h('p', h('b', 'Domaine : '), dom.icone + ' ' + dom.nom));
      if (t.personnes && t.personnes.length) infos.push(h('p', h('b', 'Pour : '), T.enumerer(t.personnes.map(S.nom))));
      if (t.fait) infos.push(h('p.ok', 'Fait' + (t.fait_par ? ' par ' + S.nom(t.fait_par) : '') + (t.fait_le ? ', ' + D.jourCourt(t.fait_le.slice(0, 10)) + ' ' + t.fait_le.slice(11, 16).replace(':', ' h ') : '')));
      if (t.source === 'regle') {
        var r = S.table('REGLES').find(function (x) { return x.id === t.regle; });
        if (r) infos.push(h('p.aide', 'Créée automatiquement par la règle « ' + r.nom + ' »' + (t.ev ? ', à cause d\'un événement de l\'agenda.' : '.') + (r.aide ? ' ' + r.aide : '')));
      }
      c.appendChild(h('div.infos', infos));
      var evt = evenementDeTache(t);
      if (evt) {
        c.appendChild(h('div.evenement-lie', h('h3', 'L\'événement concerné'), ligneOccurrence(evt),
          h('button.bouton.discret', { onclick: function () { ficheOccurrence(evt); } }, 'Voir le détail de l\'événement')));
      }
      c.appendChild(h('button.bouton.principal', { onclick: function () { f.fermer(); if (!cocherEcheance(t)) S.marquer(t, { fait: !t.fait }); } }, t.fait ? 'Remettre à faire' : '✓ C\'est fait'));
      if (t.source === 'manuel') {
        var titreT = entree({ value: t.titre, 'aria-label': 'Intitulé de la tâche' });
        titreT.addEventListener('change', function () { if (titreT.value.trim()) S.marquer(t, { titre: titreT.value.trim() }, { message: 'Tâche renommée' }); });
        c.appendChild(champ('Intitulé', titreT));
      }
      var habituel = responsableHabituel(t);
      var zoneToujours = h('div');
      c.appendChild(champ('Qui s\'en occupe' + (habituel ? ' (cette fois)' : ''), choixPersonnes({ valeur: t.responsable, roles: ['parent'], avecVide: true, libelleVide: 'À attribuer',
        onchange: function (v) {
          S.marquer(t, { responsable: v }, { message: v ? 'Confié à ' + S.nom(v) : 'Responsable retiré' });
          if (habituel && v !== habituel.valeur) {
            u.vider(zoneToujours);
            zoneToujours.appendChild(h('button.bouton.discret', { onclick: function () {
              var l = { id: habituel.id, responsable: v }; if (habituel.table === 'REGLES') l.alternance = '';
              S.enregistrer(habituel.table, l, { message: 'Désormais : ' + (v ? S.nom(v) : 'à attribuer') }); u.vider(zoneToujours);
            } }, 'Et aussi les prochaines fois'));
          }
        } }), habituel ? (habituel.alternance ? 'En alternance une semaine sur deux ; ce choix ne vaut que pour cette fois.' : 'Ce choix ne vaut que pour cette fois.') : null));
      c.appendChild(zoneToujours);
      if (t.contact) {
        var k = S.table('CONTACTS').find(function (x) { return x.id === t.contact; });
        if (k) c.appendChild(h('div.infos', h('p', h('b', 'Contact : '), k.nom, k.telephone ? ' · ' : '', k.telephone ? h('a', { href: 'tel:' + k.telephone.replace(/\s/g, '') }, k.telephone) : null,
          k.email ? ' · ' : '', k.email ? h('a', { href: 'mailto:' + k.email }, k.email) : null)));
      }
      if (t.rappel && !t.fait) {
        c.appendChild(h('div.infos', h('p', h('b', 'Prochain rappel : '), t.rappel.actif ? 'maintenant' : D.jourLong(t.rappel.prochain))));
        c.appendChild(h('div.choix', h('button.puce', { type: 'button', onclick: function () { f.fermer(); plusTard(t); } }, 'Plus tard'), h('button.puce', { type: 'button', onclick: function () { f.fermer(); choisirJour(t); } }, '📅 Un jour')));
        if (t.source === 'manuel') {
          var cr = champsRappel(t.rappel_avant, t.rappel_tous);
          cr.ecouter(function () { var v = cr.valeurs(); S.marquer(t, { rappel_avant: v.avant, rappel_tous: v.tous, rappel_le: '' }, { message: 'Rappels réglés' }); });
          c.appendChild(h('details.detail-evt', h('summary', '🔔 Régler les rappels'), cr));
        } else c.appendChild(h('button.bouton.discret', { type: 'button', onclick: function () { f.fermer(); App.pages.echeances.editer(S.table('ECHEANCES').find(function (x) { return x.id === t.echeance; })); } }, '✎ Modifier l\'échéance et ses rappels'));
      } else if (!t.fait) {
        var auj0 = D.aujourdhui(), base0 = t.date && t.date > auj0 ? t.date : auj0, js0 = D.jourSemaine(auj0);
        var samedi = D.ajouterJours(D.lundi(auj0), js0 >= 6 ? 12 : 5);
        var rep = function (libelle, chg) { return h('button.puce', { type: 'button', onclick: function () { S.marquer(t, chg, { message: 'Repoussé : ' + libelle.toLowerCase() }); f.fermer(); } }, libelle); };
        c.appendChild(champ('Repousser', h('div.choix',
          rep('Demain', { date: D.ajouterJours(base0, 1) }),
          rep('Ce week-end', t.source === 'manuel' ? { date: '', semaine: D.lundi(samedi), periode: 'weekend' } : { date: samedi }),
          rep('Semaine prochaine', t.source === 'manuel' ? { date: '', semaine: D.ajouterJours(D.lundi(auj0), 7), periode: '' } : { date: D.ajouterJours(D.lundi(auj0), 7) }),
          t.source === 'manuel' ? rep('🗂 Pas pressé', { date: '', semaine: '', periode: 'plustard' }) : null)));
      }
      var report = entree({ type: 'date', value: (t.glisse ? '' : t.date) || '' });
      if (t.source !== 'echeance') c.appendChild(champ(t.limite && t.source === 'manuel' ? 'Date limite' : t.source === 'manuel' ? 'Date précise' : 'Reporter au', report));
      report.addEventListener('change', function () { S.marquer(t, { date: report.value }, { message: 'Date changée' }); });
      var notes = h('textarea', { rows: 2, placeholder: 'Note (facultatif)' });
      notes.value = t.notes || '';
      notes.addEventListener('change', function () { S.marquer(t, { notes: notes.value }, { message: 'Note enregistrée' }); });
      c.appendChild(champ('Note', notes));
      c.appendChild(App.pages.petits.blocPhotos(t.photos, function (l) { S.marquer(t, { photos: l.join(',') }, { message: 'Enregistré' }); }));
      var actions = h('div.actions');
      if (t.chantier && App.pages.chantiers.trouver(t.chantier)) actions.appendChild(h('button.bouton', { onclick: function () { f.fermer(); App.pages.chantiers.ouvrir(App.pages.chantiers.trouver(t.chantier)); } }, '🛠 Voir le chantier'));
      else if (t.source === 'manuel' && !t.fait) actions.appendChild(h('button.bouton', { title: 'Sort des journées et attend dans la réserve', onclick: function () {
        App.pages.chantiers.noter(t.titre, { notes: t.notes || '', important: t.important ? 'oui' : '' }); S.supprimer('TACHES', t.id, { message: false }); u.toast('Rangé dans les chantiers'); f.fermer();
      } }, '🛠 Un jour (chantiers)'));
      if (t.regle === 'r-bagages' && t.ev) actions.appendChild(h('button.bouton', { onclick: function () {
        var o = trouverOccurrence(t.ev, t.ev_date || t.date); f.fermer(); if (o) App.pages.bagages.depuisOccurrence(o);
      } }, '🧳 Ouvrir la liste de bagages'));
      if (t.source === 'projet') actions.appendChild(h('a.bouton', { href: '#/projets?id=' + t.projet, onclick: function () { f.fermer(); } }, '🎉 Voir toute la préparation'));
      if (t.source === 'echeance' && App.pages.echeances) actions.appendChild(h('button.bouton', { onclick: function () {
        f.fermer(); App.pages.echeances.rdvPris(S.table('ECHEANCES').find(function (x) { return x.id === t.echeance; }));
      } }, '📅 Rendez-vous pris'));
      if (t.ev) actions.appendChild(h('button.bouton', { onclick: function () {
        var o = trouverOccurrence(t.ev, t.ev_date || t.date);
        if (o) { f.fermer(); ficheOccurrence(o); } else u.toast('Événement introuvable sur cette période');
      } }, 'Voir l\'événement'));
      if (t.source === 'manuel') actions.appendChild(h('button.bouton.danger', { onclick: function () { S.supprimer('TACHES', t.id, { message: 'Tâche supprimée' }); f.fermer(); } }, 'Supprimer'));
      else actions.appendChild(h('button.bouton.danger', { onclick: function () { S.marquer(t, { ignoree: 'oui' }, { message: 'Tâche retirée pour cette fois' }); f.fermer(); } }, '🗑 Retirer cette fois'));
      if (t.source === 'regle') actions.appendChild(h('button.bouton', { onclick: function () {
        f.fermer(); App.pages.regles.editer(S.table('REGLES').find(function (x) { return x.id === t.regle; }));
      } }, '⚙ Modifier la règle'));
      c.appendChild(actions);
      return c;
    });
  }

  function trouverOccurrence(ref, date) {
    var lun = D.lundi(date || D.aujourdhui());
    var r = S.calcul(D.ajouterJours(lun, -7), D.ajouterJours(lun, 20));
    return r.occurrences.find(function (o) { return o.ref === ref; });
  }

  /* ---------- Événements ---------- */

  function heures(o) {
    if (o.journee) return o.date !== o.date_fin ? 'jusqu\'au ' + D.jourCourt(o.date_fin) : 'journée';
    return D.heureLisible(o.debut) + (o.fin ? ' à ' + D.heureLisible(o.fin) : '');
  }

  function ligneOccurrence(o) {
    var noms = o.personnes.length ? T.enumerer(o.personnes.map(S.nom)) : '';
    var meta = [heures(o)];
    if (noms) meta.push(noms);
    function trajet(q) { return q === '-' ? 'pas de trajet' : q ? S.nom(q) : '?'; }
    if (o.conducteur === '-' && (o.conducteur_retour || '-') === '-') meta.push('🚶 pas de trajet');
    else if (o.conducteur || o.conducteur_retour) meta.push('🚗 ' + trajet(o.conducteur) + (o.conducteur_retour && o.conducteur_retour !== o.conducteur ? ' / ' + trajet(o.conducteur_retour) : ''));
    else if (o.besoin_conduite && o.personnes.some(function (id) { var p = S.personne(id); return p && p.role === 'enfant'; })) meta.push('🚗 ?');
    return h('div.evenement' + (o.annule ? '.annule' : '') + (o.source === 'activite' ? '.regulier' : ''), {
      style: { '--barre': barreCouleurs(o.personnes) }, onclick: function () { ficheOccurrence(o); }
    }, h('span.ic', o.icone || '•'), h('div', h('div.titre-ev', o.titre, o.source === 'tac' ? h('span.badge', 'TAC') : null), h('div.meta', meta.join(' · '))));
  }

  /** Événement pendant l'école : manque-t-il la classe ? la cantine ? Deux réponses, et les rappels suivent. */
  function blocEcole(o, f) {
    if ((o.source !== 'tac' && o.source !== 'interne') || ['repere', 'trajet', 'conges', 'malade', 'cantine'].indexOf(o.type) >= 0) return null;
    var enfants = o.personnes.filter(function (id) { return (S.personne(id) || {}).role === 'enfant'; });
    if (!enfants.length) return null;
    var occs = S.calcul(o.date, o.date_fin).occurrences.filter(function (a) { return a.source === 'activite' && !a.annule && a.personnes.some(function (p) { return enfants.indexOf(p) >= 0; }); });
    var ecole = occs.filter(function (a) { return a.type === 'ecole'; });
    if (!ecole.length) return null;
    var touche = o.journee || o.date !== o.date_fin || ecole.some(function (a) { return o.debut < a.fin && (o.fin || o.debut) > a.debut; }), dort = Moteur.cantine(S.donnees());
    if (!touche && !o.cantine && !(o.debut < '14:00' && (o.fin || o.debut) > '11:00')) return null;
    var e = Moteur.effetEcole(o, S.donnees()), absent = o.ecole ? o.ecole === 'absent' : e.some(function (x) { return x.ecole.length; }), sans = e.some(function (x) { return x.cantine.length; });
    var note = enfants.some(function (p) { return (dort.oui[o.date] || []).indexOf(p) >= 0; }), mange = note || ecole.some(function (a) { return a.debut <= '12:00' && a.fin >= '13:00'; });
    function choix(champNom, options, actif) {
      return h('div.choix', options.map(function (x) { return h('button.puce' + (actif === x[0] ? '.active' : ''), { type: 'button', onclick: function () { var l = {}; l[champNom] = x[0]; S.majOccurrence(o.ref, l); f.fermer(); } }, x[1]); }));
    }
    return h('div.bloc-ecole', champ('Pendant ce temps, l\'école', choix('ecole', [['present', '🏫 Reste avec sa classe'], ['absent', '🚪 Manque l\'école']], absent ? 'absent' : 'present')),
      champ('Et la cantine ce jour-là', choix('cantine', [['oui', '🍽 Y mange'], ['non', '🏠 N\'y mange pas']], sans || !mange ? 'non' : 'oui'), !mange && !o.cantine ? 'Pas de cantine prévue ce jour-là : personne à prévenir.' : null));
  }

  function ficheOccurrence(o) {
    fiche((o.icone ? o.icone + ' ' : '') + o.titre, function (f) {
      var c = h('div.pile');
      c.appendChild(h('div.infos',
        h('p', h('b', D.jourLong(o.date)), ' · ', heures(o)),
        o.personnes.length ? h('p', h('b', 'Pour : '), T.enumerer(o.personnes.map(S.nom))) : h('p.aide', o.source === 'tac' ? 'Personne reconnue : associez la couleur TAC dans Personnes, ou ajoutez un prénom dans le titre.' : ''),
        o.lieu ? h('p', h('b', 'Lieu : '), o.lieu) : null,
        o.affaires ? h('p', h('b', 'À prévoir : '), o.affaires) : null,
        o.type === 'cantine' ? h('p', '🍽 Déjeuner à la cantine : rien à prévenir.') : o.scolaire ? h('p', '🏫 Pendant l\'école : pas de trajet, personne à prévenir.') : o.type === 'repere' ? h('p', '🎂 Simple repère : aucune tâche.') : null,
        h('p.aide', o.source === 'tac' ? 'Vient de l\'agenda TAC.' : o.source === 'activite' ? 'Activité régulière.' : 'Saisi dans l\'outil' + (o.tac_id ? ', recopié dans TAC.' : '.'))));
      if (o.source === 'tac') {
        c.appendChild(champ('Pour qui (dans l\'outil)', choixPersonnes({ multiple: true, valeur: o.personnes,
          onchange: function (v) { S.majOccurrence(o.ref, { personnes: v || '' }); } })));
      }
      var be = blocEcole(o, f); if (be) c.appendChild(be);
      if (o.scolaire || o.type === 'repere' || o.type === 'cantine') { /* pas de trajet */ }
      else if ((o.besoin_conduite || o.conducteur || o.conducteur_retour) && o.source === 'interne') {
        c.appendChild(champ('Qui fait le trajet ?', choixPersonnes({ valeur: o.conducteur === '-' ? '' : o.conducteur, roles: ['parent', 'aide', 'proche'], avecAutre: true, avecVide: true, libelleVide: 'Pas de trajet',
          onchange: function (v) { S.enregistrer('EVENEMENTS', { id: o.source_id, conducteur: v || '-' }, { message: v ? 'Trajet : ' + S.nom(v) : 'Pas de trajet' }); } })));
      } else if (o.besoin_conduite || o.conducteur || o.conducteur_retour) {
        c.appendChild(h('div.ligne-champs',
          champ('Aller' + (o.depart || o.debut ? ' (' + D.heureLisible(o.depart || o.debut) + ')' : ''), choixPersonnes({ valeur: o.conducteur === '-' ? '' : o.conducteur, roles: ['parent', 'aide', 'proche'], avecAutre: true, avecVide: true, libelleVide: 'Pas de trajet',
            onchange: function (v) { S.majOccurrence(o.ref, { conducteur: v || '-' }); } })),
          champ('Retour' + (o.retour || o.fin ? ' (' + D.heureLisible(o.retour || o.fin) + ')' : ''), choixPersonnes({ valeur: o.conducteur_retour === '-' ? '' : o.conducteur_retour, roles: ['parent', 'aide', 'proche'], avecAutre: true, avecVide: true, libelleVide: 'Pas de trajet',
            onchange: function (v) { S.majOccurrence(o.ref, { conducteur_retour: v || '-' }); } }))));
        if (o.source === 'activite') c.appendChild(h('p.aide', 'Pour cette fois. Les trajets habituels se règlent dans l\'activité.'));
      }
      if (o.source === 'interne') {
        var evi = S.table('EVENEMENTS').find(function (e) { return e.id === o.source_id; });
        if (evi && evi.notes) c.appendChild(h('div.infos', h('p.texte-long', evi.notes)));
        if (evi) c.appendChild(App.pages.petits.blocPhotos(evi.photos, function (l) { S.enregistrer('EVENEMENTS', { id: evi.id, photos: l.join(',') }, { message: 'Enregistré' }); }));
      }
      var liees = S.calcul(D.ajouterJours(o.date, -40), o.date_fin).taches.filter(function (t) { return t.ev === o.ref; });
      if (liees.length) {
        c.appendChild(h('h3', 'Tâches liées'));
        c.appendChild(h('div.taches', liees.map(function (t) { return ligneTache(t, { jour: true }); })));
      }
      var actions = h('div.actions');
      if (o.source === 'tac') {
        var precis = function (valeur, message) {
          var r = S.table('REGLAGES').find(function (x) { return x.id === 'titres_tac'; }), t = {};
          try { t = JSON.parse((r || {}).valeur || '{}') || {}; } catch (e) { t = {}; }
          t[Moteur.cleTitre(o.titre)] = valeur;
          S.enregistrer('REGLAGES', { id: 'titres_tac', valeur: JSON.stringify(t) }, { message: message }); f.fermer();
        };
        if (o.type === 'repere') {
          actions.appendChild(h('button.bouton', { onclick: function () { f.fermer(); App.pages.projets.editer({ genre: 'anniversaire', nom: o.titre, date: o.date, personnes: '' }); } }, '🎉 Organiser une fête'));
          actions.appendChild(h('button.bouton.discret', { onclick: function () { precis('invitation', 'Compris : c\'est une invitation'); } }, 'C\'est une invitation'));
        } else if (o.type === 'anniversaire') actions.appendChild(h('button.bouton.discret', { onclick: function () { precis('repere', 'Compris : simple repère, sans tâche'); } }, '🎂 Simple rappel, sans tâche'));
        else if (o.scolaire) actions.appendChild(h('button.bouton.discret', { onclick: function () { precis('pas_ecole', 'Compris : hors de l\'école'); } }, 'Ce n\'est pas pendant l\'école'));
        else if (['sport', 'activite', 'sortie', 'autre'].indexOf(o.type) >= 0 && o.personnes.some(function (id) { return (S.personne(id) || {}).role === 'enfant'; }))
          actions.appendChild(h('button.bouton.discret', { onclick: function () { precis('ecole', 'Compris : pendant l\'école, à chaque fois'); } }, '🏫 C\'est pendant l\'école'));
      }
      if (/baby|nounou|garde/i.test(o.titre) || o.type === 'babysitting' || o.type === 'sortie_parents') actions.appendChild(h('a.bouton', { href: '#/babysitter?d=' + o.date + (o.fin ? '&r=' + o.fin : ''), onclick: function () { f.fermer(); } }, '🌙 Fiche baby-sitter'));
      if ((o.type === 'voyage' || o.type === 'longtrajet') && App.pages.bagages) actions.appendChild(h('button.bouton', { onclick: function () { f.fermer(); App.pages.bagages.depuisOccurrence(o); } }, '🧳 Bagages'));
      if (o.source === 'projet') actions.appendChild(h('a.bouton', { href: '#/projets?id=' + o.source_id, onclick: function () { f.fermer(); } }, '🎉 Ouvrir la préparation'));
      if (o.source === 'echeance') {
        var ech = S.table('ECHEANCES').find(function (e) { return e.id === o.source_id; });
        actions.appendChild(h('button.bouton.principal', { onclick: function () { f.fermer(); App.pages.echeances.fait(ech); } }, '✓ C\'est fait'));
        actions.appendChild(h('button.bouton', { onclick: function () { f.fermer(); App.pages.echeances.rdvPris(ech); } }, 'Changer la date'));
      } else if (o.source === 'interne') {
        actions.appendChild(h('button.bouton', { onclick: function () {
          f.fermer(); ajoutRapide({ mode: 'evenement', evenement: S.table('EVENEMENTS').find(function (e) { return e.id === o.source_id; }) });
        } }, 'Modifier'));
        actions.appendChild(h('button.bouton.danger', { onclick: function () {
          S.supprimerEvenement(S.table('EVENEMENTS').find(function (e) { return e.id === o.source_id; })); f.fermer();
        } }, 'Supprimer'));
      } else {
        if (o.source === 'tac') {
          actions.appendChild(h('button.bouton', { onclick: function () {
            f.fermer();
            ajoutRapide({ mode: 'evenement', evenement: { id: '', tac_seul: o.source_id, titre: o.titre, type: o.type, date: o.date, date_fin: o.date_fin !== o.date ? o.date_fin : '',
              debut: o.debut_tac || o.debut, fin: o.fin_tac || o.fin, journee: (o.type === 'repere' ? o.journee_tac : o.journee) ? 'oui' : '', personnes: o.personnes.join(','), conducteur: o.conducteur, lieu: o.lieu, notes: '' } });
          } }, '✎ Modifier'));
          var conf = h('button.bouton.danger', { onclick: function () {
            if (!conf.dataset.ok) { conf.dataset.ok = '1'; conf.textContent = 'Confirmer : supprimer de TAC'; return; }
            S.modifierTac({ id: o.source_id, supprimer: true }); f.fermer();
          } }, '🗑 Supprimer');
          actions.appendChild(conf);
        }
        actions.appendChild(h('button.bouton', { onclick: function () { S.majOccurrence(o.ref, { annule: o.annule ? '' : 'oui' }); f.fermer(); } },
          o.annule ? 'Rétablir' : (o.source === 'activite' ? 'Pas cette fois' : 'Ignorer dans l\'outil')));
        if (o.source === 'activite') actions.appendChild(h('button.bouton', { onclick: function () { f.fermer(); App.pages.activites.editer(S.table('ACTIVITES').find(function (a) { return a.id === o.source_id; })); } }, 'Modifier l\'activité'));
      }
      c.appendChild(actions);
      return c;
    });
  }

  /* ---------- Ajout rapide (bouton +) ---------- */

  var DOMAINES_MOTS = {
    creche: 'crèche', ecole: 'école, cantine, cahier, maîtresse, maître, classe, cartable', sante: 'médecin, ordonnance, pharmacie, vaccin, rdv, dentiste, pédiatre',
    activites: 'sport, judo, danse, inscription, conduite', maison: 'ménage, ranger, poubelle, réparer, jardin, ampoule', repas: 'courses, menu, goûter, pique-nique, repas',
    babysitting: 'baby-sitter, babysitter, nounou', linge: 'linge, lessive, vêtements, chaussures, taille', fetes: 'cadeau, anniversaire, invitation', admin: 'impôts, assurance, papier, facture, dossier, mairie, banque'
  };
  function devinerDomaine(titre) {
    var n = T.norm(titre);
    var k = Object.keys(DOMAINES_MOTS).find(function (d) { return T.liste(DOMAINES_MOTS[d]).some(function (m) { return n.indexOf(T.norm(m)) >= 0; }); });
    return k || '';
  }

  function ajoutRapide(options) {
    options = options || {};
    var mode = options.mode === 'rappel' ? 'tache' : (options.mode || (options.evenement ? 'evenement' : 'note')), seul = !!options.evenement;
    var TITRES = { note: 'Ajouter', tache: 'Une tâche', evenement: 'Un rendez-vous', course: 'Une course', autre: 'Autre chose' };
    fiche(seul ? (options.evenement.id || options.evenement.tac_seul ? 'Modifier l\'événement' : 'Nouvel événement') : TITRES[mode], function (f) {
      var c = h('div.pile'), zone = h('div');
      c.appendChild(zone);
      function texteSaisi() { var a = zone.querySelector('[autofocus]'); return a && a.value ? a.value.trim() : options.texte || ''; }
      function aller(m, texte) { options.texte = texte === undefined ? texteSaisi() : texte; mode = m; dessiner(); }
      function dessiner() {
        u.vider(zone);
        if (!seul) {
          var tete = c.closest('.fiche'), tt = tete && tete.querySelector('h2');
          if (tt) tt.textContent = TITRES[mode];
          if (mode !== 'note') zone.appendChild(h('button.retour-ajout', { type: 'button', onclick: function () { aller('note'); } }, '‹ Retour'));
        }
        zone.appendChild(mode === 'note' ? formNote(f, options, aller) : mode === 'autre' ? choixAutre(f, options.texte || '')
          : mode === 'evenement' ? formEvenement(f, options) : mode === 'tache' ? formTache(f, options) : formCourse(f, options));
        if (mode === 'autre') return;
        var a = zone.querySelector('[autofocus]'); if (a) a.focus();
        if (options.texte) { if (a && !a.value) { a.value = options.texte; a.dispatchEvent(new Event('input', { bubbles: true })); } options.texte = ''; }
      }
      dessiner();
      if (options.dicter) setTimeout(function () { var m = zone.querySelector('.micro'); if (m) m.click(); }, 300);
      return c;
    });
  }

  /** Un parent en congé (il est là, il déjeune à la maison) ou parti (ses trajets et ses tâches passent à l'autre). */
  function formAbsence() {
    fiche('🏖 Congé ou absence', function (f) {
      var auj = D.aujourdhui(), ou = 'maison', qui = choixPersonnes({ multiple: true, valeur: S.moi(), roles: ['parent'] }), du = entree({ type: 'date', value: auj, required: true }), au = entree({ type: 'date', value: '' }), lieu = entree({ placeholder: 'Ville, pour la météo' });
      var tac = h('input', { type: 'checkbox', checked: !!S.etat.tacConfigure }), zoneLieu = h('div', { hidden: true }, champ('Où', lieu)), aide = h('p.aide'), seg = h('div.segments');
      function dessiner() {
        u.vider(seg);
        [['maison', '🏠 En congé, là'], ['parti', '🧳 Parti']].forEach(function (x) { seg.appendChild(h('button' + (ou === x[0] ? '.actif' : ''), { type: 'button', onclick: function () { ou = x[0]; dessiner(); } }, x[1])); });
        zoneLieu.hidden = ou !== 'parti';
        aide.textContent = ou === 'parti' ? 'Ses trajets redeviennent à attribuer et ses tâches passent à l\'autre.' : 'Compté à table le midi, et disponible pour les trajets.';
      }
      dessiner();
      return h('form.pile', { onsubmit: function (e) {
        e.preventDefault();
        var ids = T.liste(qui.valeur()); if (!ids.length) { u.toast('Choisissez qui', { erreur: true }); return; }
        var fin = au.value > du.value ? au.value : '', v = lieu.value.trim();
        S.enregistrerEvenement({ id: '', titre: (ou === 'parti' ? 'Déplacement ' : 'Congés ') + T.enumerer(ids.map(S.nom)) + (ou === 'parti' && v ? ' (' + v + ')' : ''), type: ou === 'parti' ? 'deplacement' : 'conge', date: du.value, date_fin: fin, debut: '', fin: '', journee: 'oui',
          personnes: ids.join(','), lieu: ou === 'parti' ? v : '', conducteur: '', notes: '', photos: '', tac_id: '', cree_par: S.moi(), cree_le: u.maintenant() }, tac.checked);
        f.fermer();
      } }, champ('Qui', qui), seg, h('div.ligne-champs', champ('Du', du), champ('Au', au)), zoneLieu, aide, S.etat.tacConfigure ? h('label.case', tac, ' Ajouter aussi à l\'agenda TAC') : null,
        h('p.aide', 'Toute la famille part ? Choisissez plutôt « Voyage ».'), h('button.bouton.principal', { type: 'submit' }, 'Enregistrer'));
    });
  }

  /** Ce qui sert moins souvent, rangé par intention, avec un mot d'explication. Le texte déjà écrit suit. */
  function choixAutre(f, texte) {
    var P = App.pages;
    return h('div.choix-autre', [
      ['À faire', [['⏳', 'Avant une date', 'Contrôle technique, papiers : avec des rappels', function () { P.echeances.editer({ nom: texte, categorie: 'autre', periodicite: 0, reserver_avant: 30, sans_rdv: 'oui' }); }],
        ['🗂', 'Pas pressé', 'Un achat, un courrier, un de ces jours', function () { P.paspresse.editer(texte); }],
        ['🛠', 'Projet', 'Des travaux, avec des étapes', function () { P.chantiers.editer({ titre: texte }); }]]],
      ['À préparer', [['🎉', 'Fête', 'Invités, courses, préparatifs', function () { P.projets.editer({ nom: texte }); }],
        ['🏖', 'Congé ou absence', 'Un parent en vacances ou en déplacement', function () { formAbsence(texte); }],
        ['🧳', 'Voyage', 'Départ et bagages', function () { P.bagages.editerDeplacement({ nom: texte }); }]]],
      ['À garder', [['🎁', 'Cadeau', 'Une idée, partagée ou secrète', function () { P.cadeaux.editer({ titre: texte }); }],
        ['💡', 'Idée', 'Sortie, film, recette', function () { P.idees.editer({ titre: texte }); }],
        ['📓', 'Note', 'Dans mon carnet', function () { P.carnet.editer({ texte: texte }); }],
        ['💬', 'Mot d\'enfant', 'Pour ne pas l\'oublier', function () { P.mots.editer({ texte: texte }); }]]],
      ['Un petit signe', [['💌', 'Pensée', 'Pour l\'autre, ou pour soi', function () { P.pensees.ecrire({ texte: texte }); }]]]
    ].map(function (g) {
      return h('div', h('h3', g[0]), g[1].map(function (x) {
        return h('button.ligne-autre', { type: 'button', onclick: function () { f.fermer(); x[3](); } }, h('span.ic', x[0]), h('span', h('b', x[1]), h('span.meta', x[2])));
      }));
    }));
  }

  /* ---------- Bruit : les heures où l'on peut bricoler, tondre, percer ---------- */
  // Horaires usuels des arrêtés de bruit de voisinage ; modifiables dans les réglages (vérifier auprès de la mairie)
  var BRUIT_DEFAUT = { semaine: '08:30-12:00,14:30-19:30', samedi: '09:00-12:00,15:00-19:00', dimanche: '10:00-12:00' };
  function reglageBruit(cle) { var r = S.table('REGLAGES').find(function (x) { return x.id === 'bruit_' + cle; }); return (r && r.valeur) || BRUIT_DEFAUT[cle]; }
  function plagesBruit(date) {
    var js = D.jourSemaine(date), cle = js === 7 || Moteur.ferie(date) ? 'dimanche' : js === 6 ? 'samedi' : 'semaine';
    return String(reglageBruit(cle)).split(',').map(function (p) { return p.trim().split('-'); }).filter(function (p) { return p.length === 2; });
  }
  function texteBruit(date) { return plagesBruit(date).map(function (p) { return D.heureLisible(p[0]) + '–' + D.heureLisible(p[1]); }).join(', ') || 'pas de bruit'; }
  function bruyant(titre) { return /(perceuse|percer|perforer|tondre|tondeuse|tonte|scie|scier|poncer|ponceuse|marteau|clouer|visseuse|debroussaill|taille-haie|tailler la haie|souffleur|karcher|nettoyeur haute|bricolage|bricoler|meubles?|demonter|monter (le|la|les) (meuble|lit|etagere)|travaux|casser|tronconneuse|bouger)/.test(T.norm(titre || '')); }
  function heureBruitOk(date, hhmm) { return plagesBruit(date).some(function (p) { return hhmm >= p[0] && hhmm <= p[1]; }); }

  /* ---------- La note : on écrit comme on parle, l'outil range ---------- */

  var VERBES_TACHE = /^(appeler|telephoner|rappeler|prendre|envoyer|ecrire|repondre|penser|faire|preparer|reserver|payer|inscrire|remplir|chercher|recuperer|deposer|ranger|laver|trier|commander|reparer|verifier|signer|renouveler|imprimer|ramener|rendre|demander|organiser|emballer|trouver|changer|nettoyer|mettre|sortir|vider|resilier|souscrire|declarer|scanner|relancer|regarder|lire|noter|apporter|rapporter|prevoir|confirmer|completer|regler|prevenir|passer|donner|aller|installer|racheter|recoudre|photocopier)\b/;

  /** Que veut dire cette ligne ? Une tâche, un rendez-vous, ou des courses. */
  var UN_JOUR = /^\s*(?:un de ces jours|un jour|chantier)\s*[:,]?\s+|\s+(?:un de ces jours|un jour|à l'occasion|a l'occasion|l'occasion se présente)\s*$/i;
  // « acheter des rideaux, pas pressé » : dans la liste « Pas pressé »
  var PAS_PRESSE = /\s*[,(]?\s*\b(?:pas press[ée]e?s?|pas urgente?s?|rien ne presse|quand on (?:peut|pourra)|quand j'aurai le temps|plus tard)(?![a-zà-ÿ])\)?\s*/i;
  function classer(texte) {
    var n = T.norm(texte), a = u.analyserSaisie(texte);
    if (PAS_PRESSE.test(texte)) { var sans = texte.replace(PAS_PRESSE, ' ').trim(); if (sans) return { type: 'paspresse', a: u.analyserSaisie(sans), texte: sans }; }
    // « repeindre la chambre un jour » : pas de date, c'est pour la réserve des chantiers
    if (UN_JOUR.test(texte) && !a.date) return { type: 'chantier', texte: texte.replace(UN_JOUR, ' ').trim() };
    var courses = n.match(/^(?:acheter|racheter|plus de|il manque|manque|courses?\s*:)\s*(.*)$/);
    if (courses) {
      var reste = courses[1].trim(), mots = reste.split(/\s+/).filter(Boolean).length;
      var connu = S.table('PRODUITS').some(function (p) { return T.norm(p.nom) && reste.indexOf(T.norm(p.nom)) === 0; });
      // Des rideaux ne sont pas une course de la semaine : un achat particulier, sans urgence
      if (!a.date && !connu && !/,/.test(reste) && /^(acheter|racheter)\b/.test(n) && App.pages.courses.rayonDe(reste) === 'Divers') return { type: 'paspresse', a: a, texte: texte };
      if (!a.date && (connu || mots <= 3 || /,/.test(reste))) return { type: 'course', texte: texte.replace(/^\s*(acheter|racheter|plus de|il manque|manque|courses?\s*:)\s*/i, '').replace(/^(du|de la|de l'|des|le|la|les|un|une)\s+/i, '') };
    }
    if (VERBES_TACHE.test(n) || /^acheter\b/.test(n)) return { type: 'tache', a: a };
    // « lait, couches, pain » : une liste sans date ni heure, ce sont des courses
    if (/,(?!\d)/.test(texte) && !a.date && !a.debut) return { type: 'course', texte: texte };
    var type = Moteur.detecterType(texte, S.donnees());
    if (a.debut || (a.date && type && type !== 'autre')) return { type: 'evenement', a: a, typeEv: type };
    // Un ou deux mots sans date : on dirait une course (« lait », « couches x2 »)
    if (!a.date && n.split(/\s+/).length <= 2 && !/\d{1,2}h/.test(n) && S.table('PRODUITS').some(function (p) { return T.norm(p.nom) === n.replace(/\s*x\s?\d+$/, ''); })) return { type: 'course', texte: texte };
    return { type: 'tache', a: a };
  }

  var MOMENTS = [['matin', '🌅 Matin'], ['midi', '🍽 Midi'], ['apresmidi', '☀️ Après-midi'], ['soir', '🌙 Soir']];
  /** « T Cultura -> récup 2 commandes !! », « Tel Farga ?? ce soir » : qui, important, peut-être, détails, moment. */
  function lireNote(ligne) {
    var r = { texte: ligne, responsable: '', important: false, peutetre: false, notes: '', moment: '' };
    var t = ligne;
    if (/!{2,}/.test(t)) { r.important = true; t = t.replace(/\s*!{2,}\s*/g, ' '); }
    if (/\?{2,}/.test(t)) { r.peutetre = true; t = t.replace(/\s*\?{2,}\s*/g, ' '); }
    var fl = t.split(/\s*-+>\s*/);
    if (fl.length > 1) { t = fl.shift(); r.notes = fl.join(' → ').trim(); }
    S.parents().forEach(function (p) {
      var ini = (p.initiales || p.nom.charAt(0)).toUpperCase();
      var re = new RegExp('^(' + ini + '|' + p.nom.split(/[ -]/)[0] + ')\\s+', 'i');
      if (!r.responsable && (new RegExp('^' + ini + '\\s+').test(t) || re.test(t) && t.match(re)[1].length > 2)) { r.responsable = p.id; t = t.replace(re, ''); }
    });
    var n = T.norm(t);
    var m = n.match(/\b(ce soir|le soir|ce matin|le matin|ce midi|cet apres-midi|cet apres midi|l'apres-midi|aprem)\b/);
    if (m) {
      r.moment = /soir/.test(m[1]) ? 'soir' : /matin/.test(m[1]) ? 'matin' : /midi$/.test(m[1]) && !/apres/.test(m[1]) ? 'midi' : 'apresmidi';
      t = t.replace(new RegExp('\\s*\\b(ce soir|le soir|ce matin|le matin|ce midi|cet après-midi|cet apres-midi|cet après midi|l\'après-midi|aprem)\\b\\s*', 'i'), ' ');
    }
    // MOTS EN MAJUSCULES (sauf les initiales comme PD, PDA) : écriture normale
    r.texte = t.replace(/\s+/g, ' ').trim().replace(/[A-ZÀ-Ý]{4,}/g, function (w) { return w.charAt(0) + w.slice(1).toLowerCase(); });
    if (r.texte === r.texte.toLowerCase() || /^[a-zà-ÿ]/.test(r.texte)) r.texte = r.texte.charAt(0).toUpperCase() + r.texte.slice(1);
    return r;
  }

  /** « cette semaine », « semaine prochaine », « la semaine du 7 » : une tâche à placer dans cette semaine, sans jour. */
  function semaineDe(texte) {
    var n = T.norm(texte), auj = D.aujourdhui();
    var we = n.match(/\b(ce week-?end|le week-?end prochain|week-?end prochain|ce we|le week-?end|samedi ou dimanche|dimanche ou samedi)\b/);
    if (we) {
      var js = D.jourSemaine(auj), lunWe = D.lundi(auj);
      if (/prochain/.test(we[1]) && js >= 6) lunWe = D.ajouterJours(lunWe, 7);
      return { lun: lunWe, weekend: true, reste: texte.replace(/\s*\b(ce week-?end|le week-?end prochain|week-?end prochain|ce we|le week-?end|samedi ou dimanche|dimanche ou samedi)\b\s*/i, ' ').trim() };
    }
    if (/\bcette semaine\b/.test(n)) return { lun: D.lundi(auj), reste: texte.replace(/\s*cette semaine\s*/i, ' ').trim() };
    if (/\bsemaine prochaine\b/.test(n)) return { lun: D.ajouterJours(D.lundi(auj), 7), reste: texte.replace(/\s*(la )?semaine prochaine\s*/i, ' ').trim() };
    var m = n.match(/\bsemaine du (\d{1,2})\b/);
    if (m) {
      for (var i = 0; i < 70; i++) { var d = D.ajouterJours(auj, i); if (+d.slice(8) === +m[1]) return { lun: D.lundi(d), reste: texte.replace(/\s*(la )?semaine du \d{1,2}\s*/i, ' ').trim() }; }
    }
    return null;
  }

  function formNote(f, options, versDetail) {
    var c = h('form.pile.form-note', { onsubmit: function (e) { e.preventDefault(); valider(); } });
    var zoneTexte = h('textarea.note', { rows: 3, autofocus: true, placeholder: 'Écrivez ou dictez.\nEx. : dentiste vendredi 9h30' });
    zoneTexte.value = options.texte || '';
    c.appendChild(vocalZone(zoneTexte));
    var joindre = h('input', { type: 'checkbox', checked: true }), photos = [];
    if (options.message && options.message !== options.texte) c.appendChild(h('details.message-recu', h('summary', '✉️ Le message reçu', h('span.chevron', '▾')), h('p', options.message), h('label.case', joindre, ' Le garder en note')));
    var message = options.message && options.message !== options.texte ? options.message : '';
    var petits = App.pages.petits, zonePhotos = h('div');
    function dessinerPhotos() { u.vider(zonePhotos); zonePhotos.appendChild(petits.blocPhotos(photos, function (l) { photos = l; maj(); })); }
    if (options.fichiers && options.fichiers.length) Promise.all(options.fichiers.map(petits.ajouterPhoto)).then(function (l) { photos = l; dessinerPhotos(); }, function (e) { u.toast(e.message, { erreur: true }); });
    dessinerPhotos();
    var lignes = h('div.lignes-note');
    c.appendChild(lignes);
    c.appendChild(zonePhotos);
    var joindreVisible = !!(options.fichiers && options.fichiers.length);
    var choix = h('div.choix-ajout', h('p.meta', 'Ou choisir :'), h('div.grille-ajout',
      [['✓', 'Tâche', 'tache'], ['📅', 'Rendez-vous', 'evenement'], ['🛒', 'Course', 'course'], ['📷', 'Photo, vocal', '']].map(function (x) {
        return h('button', { type: 'button', onclick: function () { if (x[2]) versDetail(x[2], ''); else { joindreVisible = true; maj(); } } }, h('span', x[0]), x[1]);
      })), h('button.ligne-autre.plus', { type: 'button', onclick: function () { versDetail('autre', ''); } }, h('span.ic', '⋯'), h('span', h('b', 'Autre chose'), h('span.meta', 'Cadeau, projet, voyage, note…')), h('span.chevron', '›')));
    c.appendChild(choix);
    var qui = choixPersonnes({ valeur: S.moi(), roles: ['parent'], avecDeux: true, avecVide: true, libelleVide: 'À attribuer' });
    qui.fixer(S.moi());
    var zoneQui = h('div', { hidden: true }, champ('Les tâches, qui s\'en occupe ?', qui));
    c.appendChild(zoneQui);
    var bouton = h('button.bouton.principal', { type: 'submit', disabled: true }, 'Enregistrer');
    c.appendChild(bouton);
    var carnet = h('button.bouton.discret', { type: 'button', hidden: true, onclick: function () { App.pages.carnet.garder(zoneTexte.value.trim(), photos); f.fermer(); } }, '📓 Juste une note pour moi');
    var ailleurs = h('button.bouton.discret', { type: 'button', hidden: true, onclick: function () { versDetail('autre', zoneTexte.value.trim()); } }, 'Ranger ailleurs ›');
    c.appendChild(h('div.actions-note', carnet, ailleurs));
    var forces = {};   // type choisi à la main pour une ligne
    var items = [];
    var ICONES = { tache: '✓', evenement: '📅', course: '🛒', chantier: '🛠', paspresse: '🗂' }, NOMS = { tache: 'Tâche', evenement: 'Rendez-vous', course: 'Courses', chantier: 'Un jour', paspresse: 'Pas pressé' }, ORDRE = ['tache', 'paspresse', 'evenement', 'course', 'chantier'];

    function lire() {
      return zoneTexte.value.split('\n').map(function (l) { return l.replace(/^[\s\-•*]+/, '').trim(); }).filter(Boolean).map(function (l, i) {
        var note = lireNote(l), cle = i + '|' + l, base = note.texte;
        var k = classer(base);
        if (forces[cle] && forces[cle] !== k.type) k = { type: forces[cle], a: u.analyserSaisie(base), texte: forces[cle] === 'course' ? base.replace(/^\s*(acheter|racheter)\s+/i, '') : base.replace(UN_JOUR, ' ').trim() };
        k.ligne = base; k.cle = cle; k.note = note;
        return k;
      });
    }
    function detail(k) {
      if (k.type === 'course') { var n = k.texte.split(/[,;]/).filter(function (x) { return x.trim(); }).length; return n > 1 ? n + ' articles' : 'à la liste de courses'; }
      var a = k.a || u.analyserSaisie(k.ligne), bits = [];
      if (k.type === 'chantier') bits.push('dans la réserve des chantiers, sans date');
      else if (k.type === 'paspresse') bits.push(a.date ? 'avant le ' + D.jourCourt(a.date) : 'dans la liste « Pas pressé »');
      else if (k.type === 'evenement') {
        bits.push(D.jourCourt(a.date || D.aujourdhui()) + (a.debut ? ' à ' + D.heureLisible(a.debut) : ', toute la journée'));
        var p = Moteur.detecterPersonnes(k.ligne, '', S.donnees());
        if (p.length) bits.push(T.enumerer(p.map(S.nom)));
      } else {
        var sm = !a.date && semaineDe(k.ligne);
        if (a.date && /\b(avant|au plus tard|d'ici)\b/.test(T.norm(k.ligne))) bits.push('🔔 avec des rappels avant le');
        bits.push(sm ? (sm.weekend ? '📝 ce week-end, samedi ou dimanche (' + D.jourCourt(D.ajouterJours(sm.lun, 5)) + ')' : '📝 à placer, semaine du ' + D.jourCourt(sm.lun)) : a.date ? D.jourCourt(a.date) + (a.debut ? ' à ' + D.heureLisible(a.debut) : '') : 'sans date');
        var g = devinerGenre(k.ligne), ct = devinerContact(k.ligne);
        if (ct) bits.push((g === 'appel' ? '📞 ' : '') + ct.nom);
      }
      var nt = k.note || {};
      var dateB = (k.a && k.a.date) || D.aujourdhui();
      if (k.type === 'tache' && bruyant(k.ligne)) bits.push(k.a && k.a.debut && !heureBruitOk(dateB, k.a.debut) ? '⚠ bruit interdit à cette heure (' + texteBruit(dateB) + ')' : '🔊 ' + texteBruit(dateB));
      if (nt.responsable) bits.push('pour ' + S.nom(nt.responsable));
      if (nt.moment) bits.push((MOMENTS.find(function (x) { return x[0] === nt.moment; }) || ['', ''])[1].toLowerCase());
      if (nt.important) bits.push('❗ important');
      if (nt.peutetre) bits.push('peut-être');
      if (nt.notes) bits.push('→ ' + nt.notes);
      return bits.join(' · ');
    }
    function maj() {
      items = lire();
      u.vider(lignes);
      items.forEach(function (k) {
        lignes.appendChild(h('div.ligne-note',
          h('button.type-note.' + k.type, { type: 'button', title: 'Changer : tâche, rendez-vous, courses ou chantier', onclick: function () {
            forces[k.cle] = ORDRE[(ORDRE.indexOf(k.type) + 1) % ORDRE.length]; maj();
          } }, ICONES[k.type], h('span', NOMS[k.type])),
          h('div', h('div.texte-note', k.type === 'course' || k.type === 'chantier' || k.type === 'paspresse' ? k.texte : (k.type === 'tache' && !(k.a && k.a.date) && semaineDe(k.ligne)) ? semaineDe(k.ligne).reste : ((k.a && k.a.titre) || k.ligne).replace(/\s+(avant|au plus tard|d'ici)\s*(le)?\s*$/i, '')), h('div.meta', detail(k))),
          h('button.icone.petit', { type: 'button', 'aria-label': 'Plus d\'options', title: 'Plus d\'options', onclick: function () { if (k.type === 'chantier') { f.fermer(); App.pages.chantiers.editer({ titre: k.texte }); } else if (k.type === 'paspresse') { f.fermer(); App.pages.paspresse.editer(k.texte); } else versDetail(k.type, k.ligne); } }, '⋯')));
      });
      if (items.length) lignes.appendChild(h('p.aide', 'Mal rangé ? Touchez l\'icône pour changer.'));
      zoneQui.hidden = !items.some(function (k) { return (k.type === 'tache' || k.type === 'paspresse') && !(k.note && k.note.responsable); });
      bouton.disabled = !items.length && !photos.length; bouton.hidden = carnet.hidden = bouton.disabled; ailleurs.hidden = !items.length;
      choix.hidden = !!items.length || joindreVisible || !!photos.length || !!options.message; zonePhotos.hidden = !items.length && !joindreVisible && !photos.length;
      bouton.textContent = items.length > 1 ? 'Enregistrer les ' + items.length : 'Enregistrer';
    }
    zoneTexte.addEventListener('input', u.debounce(maj, 200));
    maj();
    if (zoneTexte.value) setTimeout(maj, 0);

    function valider() {
      if (!zoneTexte.value.trim() && photos.length) zoneTexte.value = photos.some(petits.estVocal) ? 'Écouter le vocal' : 'Voir la photo';   // rien d'écrit : la pièce jointe suffit
      items = lire();
      if (!items.length) return;
      var n = { tache: 0, evenement: 0, course: 0, chantier: 0, paspresse: 0 };
      var ph = photos.join(','), original = message && joindre.checked ? message.slice(0, 1500) : '';
      if (ph && !items.some(function (k) { return k.type === 'tache' || k.type === 'evenement' || k.type === 'paspresse'; })) { u.toast('Une photo ou un vocal se joint à une tâche ou à un rendez-vous', { erreur: true }); return; }
      items.forEach(function (k) {
        if (k.type === 'course') { n.course += App.pages.courses.ajouter(k.texte) || 0; return; }
        if (k.type === 'paspresse') {
          App.pages.paspresse.noter(k.texte, { responsable: k.note.responsable || qui.valeur(), important: k.note.important ? 'oui' : '', notes: [k.note.notes, original].filter(Boolean).join('\n'), photos: ph });
          n.paspresse++; return;
        }
        if (k.type === 'chantier') {
          App.pages.chantiers.noter(k.texte.replace(/^./, function (x) { return x.toUpperCase(); }), { responsable: k.note.responsable || '', important: k.note.important ? 'oui' : '', notes: k.note.notes || '' });
          n.chantier++; return;
        }
        var a = k.a || u.analyserSaisie(k.ligne), titre = (a.titre || k.ligne).replace(/^./, function (x) { return x.toUpperCase(); });
        if (k.type === 'evenement') {
          var debut = a.debut || '', fin = a.fin || (debut ? ('0' + Math.min(23, +debut.slice(0, 2) + 1)).slice(-2) + debut.slice(2) : '');
          S.enregistrerEvenement({ id: '', titre: titre, type: Moteur.detecterType(k.ligne, S.donnees()), date: a.date || options.date || D.aujourdhui(), date_fin: '', debut: debut, fin: fin,
            journee: debut ? '' : 'oui', personnes: Moteur.detecterPersonnes(k.ligne, '', S.donnees()).join(','), lieu: '', conducteur: '', notes: [(k.note && k.note.notes) || '', original].filter(Boolean).join('\n'), photos: ph, tac_id: '',
            cree_par: S.moi(), cree_le: u.maintenant() }, !!S.etat.tacConfigure);
          n.evenement++;
          return;
        }
        var ct = devinerContact(k.ligne), sem = !a.date && semaineDe(k.ligne);
        if (sem) titre = sem.reste.replace(/^./, function (x) { return x.toUpperCase(); });
        var butoir = !!a.date && /\b(avant|au plus tard|d'ici)\b/.test(T.norm(k.ligne));
        if (butoir) titre = titre.replace(/\s*(avant|au plus tard|d'ici)\s*(le)?\s*$/i, '').trim() || titre;
        S.enregistrer('TACHES', { id: u.uid('tm'), photos: ph, titre: titre, semaine: sem ? sem.lun : '', periode: sem && sem.weekend ? 'weekend' : '', date: sem ? '' : (a.date || options.date || (k.note.moment ? D.aujourdhui() : '')), heure: a.debut || options.heure || '', limite: butoir ? 'oui' : '', genre: devinerGenre(k.ligne), contact: ct ? ct.id : '',
          domaine: devinerDomaine(k.ligne), responsable: k.note.responsable || qui.valeur(), source: 'manuel', fait: '',
          important: k.note.important ? 'oui' : '', peutetre: k.note.peutetre ? 'oui' : '', notes: [k.note.notes, original].filter(Boolean).join('\n'), moment: k.note.moment || options.moment || '' }, { message: false });
        n.tache++;
      });
      var msg = [n.tache ? n.tache + ' tâche' + (n.tache > 1 ? 's' : '') : '', n.evenement ? n.evenement + ' rendez-vous' : '', n.course ? n.course + ' course' + (n.course > 1 ? 's' : '') : '', n.chantier ? n.chantier + ' chantier' + (n.chantier > 1 ? 's' : '') : '', n.paspresse ? n.paspresse + ' dans « Pas pressé »' : ''].filter(Boolean).join(', ');
      var dejaLa = items.some(function (k) { return k.type === 'course'; }) && !n.course;
      u.toast((msg ? 'Ajouté : ' + msg : '') + (dejaLa ? (msg ? ' (courses déjà sur la liste)' : 'Déjà sur la liste de courses') : ''));
      f.fermer();
    }
    return c;
  }

  /** Comme vocal(), pour une zone de texte : la dictée ajoute une ligne. */
  function vocalZone(zoneTexte) {
    var proxy = { value: '', dispatchEvent: function () {} };
    var bloc = vocal(proxy);
    if (bloc === proxy) return zoneTexte;
    var micro = bloc.querySelector('.micro');
    Object.defineProperty(proxy, 'value', { get: function () { return ''; }, set: function (v) {
      zoneTexte.value = (zoneTexte.value.trim() ? zoneTexte.value.replace(/\s+$/, '') + '\n' : '') + v.trim();
      zoneTexte.dispatchEvent(new Event('input', { bubbles: true }));
    } });
    return h('div.champ-vocal.note-vocale', zoneTexte, micro);
  }

  /** Les retards : une ligne repliée, discrète, qu'on ouvre quand on a le temps de rattraper. */
  function blocRetards(liste, options) {
    if (!liste.length) return null;
    options = options || {};
    var moi = S.moi(), miens = liste.filter(function (t) { return !t.responsable || t.responsable === moi || t.responsable === 'parents'; }).length;
    return h('details.retards-plies', h('summary', h('span.pastille-retard', liste.length), ' en retard' + (miens && miens < liste.length ? ' (dont ' + miens + ' pour vous)' : '') + ' : à rattraper ou à laisser tomber', h('span.chevron', '▾')),
      h('div.taches', liste.map(function (t) { return ligneTache(t, { jour: true, attribution: !t.responsable }); })));
  }

  /** Saisie vocale : un micro à côté du champ (reconnaissance du navigateur, en français). Absent si le navigateur ne la gère pas. */
  function vocal(input) {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return input;
    var rec = null, actif = false;
    var b = h('button.icone.micro', { type: 'button', 'aria-label': 'Dicter', title: 'Dicter' }, '🎤');
    function fin() { actif = false; b.classList.remove('ecoute'); b.setAttribute('aria-label', 'Dicter'); }
    b.addEventListener('click', function () {
      if (actif && rec) { rec.stop(); return; }
      rec = new SR(); rec.lang = 'fr-FR'; rec.interimResults = false; rec.maxAlternatives = 1;
      rec.onresult = function (e) {
        var t = Array.prototype.map.call(e.results, function (r) { return r[0].transcript; }).join(' ').trim();
        if (!t) return;
        input.value = (input.value ? input.value.replace(/\s+$/, '') + ' ' : '') + t.charAt(0).toLowerCase() + t.slice(1);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      };
      rec.onerror = function (e) { fin(); u.toast(e.error === 'not-allowed' ? 'Micro refusé : autorisez-le dans le navigateur' : 'Je n\'ai pas entendu, réessayez', { erreur: true }); };
      rec.onend = fin;
      try { rec.start(); actif = true; b.classList.add('ecoute'); b.setAttribute('aria-label', 'Arrêter la dictée'); } catch (x) { fin(); }
    });
    return h('div.champ-vocal', input, b);
  }

  function formEvenement(f, options) {
    var ev = Object.assign({ titre: '', type: '', date: options.date || D.aujourdhui(), date_fin: '', debut: '', fin: '', journee: '', personnes: '', lieu: '', conducteur: '', notes: '' }, options.evenement || {});
    var donnees = S.donnees();
    var auto = { personnes: !ev.id && !ev.tac_seul, type: !ev.id && !ev.tac_seul };
    var c = h('form.pile', { onsubmit: function (e) { e.preventDefault(); valider(); } });
    var titre = entree({ value: ev.titre, placeholder: 'Ex. : Judo Paul mercredi 14h-15h', autofocus: true, required: true });
    c.appendChild(champ('Quoi, qui, quand', vocal(titre), 'La date, l\'heure, la personne et le type sont reconnus automatiquement.'));
    var date = entree({ type: 'date', value: ev.date, required: true });
    var debut = entree({ type: 'time', value: ev.debut }), fin = entree({ type: 'time', value: ev.fin });
    var dateFin = entree({ type: 'date', value: ev.date_fin || '' });
    var detail = h('details.detail-evt', { open: !!ev.id || !!ev.tac_seul }), resume = h('summary', 'Détails');
    detail.appendChild(resume);
    var contenu = h('div.pile');
    detail.appendChild(contenu);
    contenu.appendChild(h('div.ligne-champs', champ('Date', date), champ('Début', debut), champ('Fin', fin)));
    var plusieurs = h('details', h('summary', 'Sur plusieurs jours, lieu, notes'), h('div.pile', champ('Jusqu\'au (facultatif)', dateFin),
      champ('Lieu', entree({ value: ev.lieu, name: 'lieu' })), champ('Notes', h('textarea', { rows: 2, name: 'notes' }, ev.notes))));
    var pers = choixPersonnes({ multiple: true, valeur: ev.personnes, onchange: function () { auto.personnes = false; majApercu(); } });
    contenu.appendChild(champ('Pour qui', pers));
    var types = S.table('TYPES').slice().sort(function (a, b) { return (+a.ordre || 0) - (+b.ordre || 0); });
    [['conge', '🏖', 'Congé, à la maison'], ['cantine', '🍽', 'Cantine']].forEach(function (x) { if (!types.some(function (y) { return y.id === x[0]; })) types.push({ id: x[0], icone: x[1], nom: x[2] }); });
    var type = liste(types.map(function (t) { return [t.id, t.icone + ' ' + t.nom]; }), ev.type || 'autre');
    type.addEventListener('change', function () { auto.type = false; majApercu(); });
    var cond = choixPersonnes({ valeur: ev.conducteur === '-' ? '' : ev.conducteur, roles: ['parent', 'aide', 'proche'], avecAutre: true, avecVide: true, libelleVide: 'Pas précisé' });
    contenu.appendChild(h('div.ligne-champs', champ('Type', type), champ('Qui fait le trajet (facultatif)', cond)));
    contenu.appendChild(plusieurs);
    c.appendChild(detail);
    var versTac = h('input', { type: 'checkbox', checked: S.etat.tacConfigure && !ev.id ? true : !!ev.tac_id });
    if (S.etat.tacConfigure && !ev.tac_seul) c.appendChild(h('label.case', versTac, ' Ajouter aussi à l\'agenda TAC'));
    if (ev.tac_seul) c.appendChild(h('p.aide', 'Événement de TAC : la modification est faite directement dans l\'agenda.'));
    var apercu = h('div.apercu');
    c.appendChild(apercu);
    c.appendChild(h('button.bouton.principal', { type: 'submit' }, ev.id || ev.tac_seul ? 'Enregistrer' : 'Ajouter l\'événement'));

    function lire() {
      return {
        id: ev.id, titre: titre.value.trim(), type: type.value, date: date.value, date_fin: dateFin.value > date.value ? dateFin.value : '',
        debut: debut.value, fin: fin.value, journee: debut.value ? '' : 'oui', personnes: pers.valeur(), conducteur: cond.valeur(),
        lieu: c.querySelector('[name=lieu]').value, notes: c.querySelector('[name=notes]').value, tac_id: ev.tac_id || ''
      };
    }
    var analyser = u.debounce(function () {
      var a = u.analyserSaisie(titre.value);
      if (a.date) date.value = a.date;
      if (a.debut) { debut.value = a.debut; if (a.fin) fin.value = a.fin; else if (!fin.value || fin.value <= a.debut) fin.value = ('0' + Math.min(23, +a.debut.slice(0, 2) + 1)).slice(-2) + a.debut.slice(2); }
      if (auto.type) type.value = Moteur.detecterType(titre.value, donnees);
      if (auto.personnes) pers.fixer(Moteur.detecterPersonnes(titre.value, '', donnees).join(','));
      titre.dataset.propre = a.titre;
      majApercu();
    }, 250);
    titre.addEventListener('input', analyser);
    [date, debut, fin, dateFin].forEach(function (x) { x.addEventListener('change', majApercu); });

    function majApercu() {
      var e = lire();
      var tn = (types.find(function (t) { return t.id === e.type; }) || {});
      resume.textContent = 'Détails : ' + [e.date ? D.jourCourt(e.date) : '', e.debut ? D.heureLisible(e.debut) + (e.fin ? '–' + D.heureLisible(e.fin) : '') : 'journée',
        e.personnes ? T.enumerer(T.liste(e.personnes).map(S.nom)) : 'personne', tn.nom || ''].filter(Boolean).join(' · ') + '  ✎';
      e.titre = titre.dataset.propre || e.titre;
      u.vider(apercu);
      if (!e.titre || !e.date) return;
      var taches = Moteur.apercu(S.donnees(), e);
      if (!taches.length) { apercu.appendChild(h('p.aide', 'Aucune tâche automatique pour cet événement.')); return; }
      apercu.appendChild(h('div.titre-apercu', '✨ L\'outil créera ' + (taches.length > 1 ? 'ces tâches' : 'cette tâche') + ' :'));
      taches.forEach(function (t) {
        apercu.appendChild(h('div.ligne-apercu' + (t.en_retard ? '.retard' : ''), h('span', t.titre),
          h('span.meta', (t.limite ? 'avant le ' : '') + D.jourCourt(t.date) + (t.en_retard ? ' (délai déjà dépassé)' : '') + ' · ' + nomCourt(t.responsable))));
      });
    }
    function valider() {
      var e = lire();
      e.titre = titre.dataset.propre || e.titre;
      if (!e.titre) return;
      if (ev.tac_seul) {
        S.modifierTac({ id: ev.tac_seul, titre: e.titre, date: e.date, date_fin: e.date_fin, debut: e.debut, fin: e.fin, journee: e.journee });
        var ref = 'tac:' + ev.tac_seul + ':' + e.date;
        if (e.personnes !== ev.personnes || e.conducteur !== ev.conducteur) S.majOccurrence(ref, { personnes: e.personnes || '', conducteur: e.conducteur || '-' });
        f.fermer();
        return;
      }
      if (!e.id) { e.cree_par = S.moi(); e.cree_le = u.maintenant(); }
      S.enregistrerEvenement(e, versTac.checked);
      f.fermer();
    }
    if (ev.id || ev.tac_seul) setTimeout(majApercu, 0);
    return c;
  }

  function formTache(f, options) {
    var c = h('form.pile', { onsubmit: function (e) { e.preventDefault(); valider(); } });
    var titre = entree({ placeholder: 'Ex. : Renouveler l\'ordonnance de Jeanne vendredi', autofocus: true, required: true });
    c.appendChild(champ('Que faut-il faire ?', vocal(titre)));
    var date = entree({ type: 'date', value: options.date || '' });
    var heure = entree({ type: 'time', value: options.heure || '' });
    var limite = h('input', { type: 'checkbox' });
    c.appendChild(h('div.ligne-champs', champ('Quand (facultatif)', date), champ('Heure', heure)));
    var caseLimite = h('label.case', { hidden: !date.value }, limite, ' À faire avant cette date (avec des rappels)');
    date.addEventListener('change', function () { caseLimite.hidden = !date.value; });
    c.appendChild(caseLimite);
    var rappels = champsRappel(14, 7), zoneRappels = h('div', { hidden: true }, rappels);
    c.appendChild(zoneRappels);
    limite.addEventListener('change', function () { zoneRappels.hidden = !limite.checked; });
    var resp = choixPersonnes({ valeur: S.moi(), roles: ['parent'], avecDeux: true, avecVide: true, libelleVide: 'À attribuer' });
    resp.fixer(S.moi());
    c.appendChild(champ('Qui s\'en occupe', resp));
    var privee = h('input', { type: 'checkbox' });
    var plus = h('details.detail-evt', h('summary', 'Répéter, garder pour moi…')), dedans = h('div.pile'); plus.appendChild(dedans);
    c.appendChild(plus);

    // Répétition : simple d'abord, détaillée si besoin
    var repete = liste([['', 'Une seule fois'], ['jours|1', 'Tous les jours'], ['semaine|1', 'Chaque semaine'], ['semaine|2', 'Toutes les 2 semaines'],
      ['mois|1', 'Chaque mois'], ['annee|1', 'Chaque année'], ['autre', 'Autre…']], '');
    var n = entree({ type: 'number', min: '1', value: '3', inputmode: 'numeric' });
    var unite = liste([['jours', 'jours'], ['semaine', 'semaines'], ['mois', 'mois'], ['annee', 'ans']], 'semaine');
    var jusqua = entree({ type: 'date' });
    var jours = choixJours('');
    var zoneAutre = h('div.ligne-champs', { hidden: true }, champ('Tous les', n), champ('', unite));
    var zoneJours = h('div', { hidden: true }, champ('Quels jours', jours));
    var zoneFin = h('div', { hidden: true }, champ('Jusqu\'au (facultatif)', jusqua, 'Vide : sans fin.'));
    var doms = S.table('DOMAINES');
    var dom = liste([['', 'Aucun']].concat(doms.map(function (d) { return [d.id, d.icone + ' ' + d.nom]; })), '');
    [h('div.ligne-champs', champ('Répéter', repete), champ('Domaine', dom)), zoneAutre, zoneJours, zoneFin, h('label.case', privee, ' 🔒 Seulement pour moi')].forEach(function (x) { dedans.appendChild(x); });
    function freq() {
      if (repete.value === 'autre') return { f: unite.value, n: Math.max(1, +n.value || 1) };
      if (!repete.value) return null;
      var x = repete.value.split('|'); return { f: x[0], n: +x[1] };
    }
    function maj() {
      var q = freq();
      zoneAutre.hidden = repete.value !== 'autre';
      zoneJours.hidden = !q || q.f !== 'semaine';
      zoneFin.hidden = !q;
    }
    repete.addEventListener('change', maj); unite.addEventListener('change', maj);
    titre.addEventListener('input', u.debounce(function () {
      var a = u.analyserSaisie(titre.value);
      if (a.date) { date.value = a.date; caseLimite.hidden = false; }
      if (a.debut && !heure.value) heure.value = a.debut;
      titre.dataset.propre = a.titre;
      if (a.date && /\b(avant|au plus tard|d'ici)\b/.test(T.norm(titre.value))) { limite.checked = true; zoneRappels.hidden = false; titre.dataset.propre = a.titre.replace(/\s*(avant|au plus tard|d'ici)\s*(le)?\s*$/i, '').trim() || a.titre; }
      if (!dom.dataset.touche) dom.value = devinerDomaine(titre.value);
    }, 250));
    dom.addEventListener('change', function () { dom.dataset.touche = '1'; });
    c.appendChild(h('button.bouton.principal', { type: 'submit' }, 'Ajouter la tâche'));
    function valider() {
      var t = titre.dataset.propre || titre.value.trim();
      if (!t) return;
      var q = freq(), pv = privee.checked ? S.moi() : '';
      if (q) {
        var debut = date.value || D.aujourdhui();
        var j = q.f === 'semaine' ? (jours.valeur() || String(D.jourSemaine(debut))) : '';
        S.enregistrer('REGLES', { id: u.uid('r-'), nom: t, actif: 'oui', declencheur: 'recurrente', titre: t, frequence: q.f, toutes_les: q.n, jours: j,
          jour_mois: q.f === 'mois' ? String(+debut.slice(8)) : q.f === 'annee' ? debut.slice(5) : '',
          depuis: debut, au: jusqua.value, domaine: dom.value, responsable: resp.valeur(), decalage: 0, heure: heure.value, limite: limite.checked ? 'oui' : '', privee: pv },
          { message: 'Tâche répétée créée' });
      } else {
        var ct = devinerContact(titre.value), vr = limite.checked && date.value ? rappels.valeurs() : { avant: '', tous: '' };
        S.enregistrer('TACHES', { id: u.uid('tm'), titre: t, date: date.value, heure: heure.value, limite: limite.checked ? 'oui' : '', rappel_avant: vr.avant, rappel_tous: vr.tous, domaine: dom.value,
          genre: devinerGenre(titre.value), contact: ct ? ct.id : '', responsable: resp.valeur(), source: 'manuel', fait: '', privee: pv, moment: options.moment || '' }, { message: pv ? 'Tâche ajoutée (visible par vous seul)' : 'Tâche ajoutée' });
      }
      f.fermer();
    }
    return c;
  }

  /** Rappel : « Appeler le pédiatre pour le vaccin de Bébé lundi » ; genre et contact reconnus. */
  function devinerGenre(texte) {
    var n = T.norm(texte);
    if (/(^|\s)(appeler|telephoner|rappeler|tel|telephone|contacter)(\s|$)/.test(n)) return 'appel';
    if (/(^|\s)(ecrire|envoyer|mail|courriel|repondre|msge|msg|message|sms|whatsapp|texto)(\s|$)/.test(n)) return 'mail';
    if (/(rendez-vous|rdv|prendre rendez)/.test(n)) return 'rdv';
    if (/(^|\s)(acheter|commander)(\s|$)/.test(n)) return 'achat';
    return 'autre';
  }
  function devinerContact(texte) {
    var n = ' ' + T.norm(texte) + ' ';
    var meilleur = null, score = 0;
    S.table('CONTACTS').forEach(function (k) {
      var mots = T.norm(k.nom).replace(/[()]/g, ' ').split(/\s+/).filter(function (m) { return m.length > 3; });
      var sc = mots.filter(function (m) { return n.indexOf(' ' + m) >= 0; }).length;
      if (sc > score) { score = sc; meilleur = k; }
    });
    return meilleur;
  }

  function formRappel(f, options) {
    var c = h('form.pile', { onsubmit: function (e) { e.preventDefault(); valider(); } });
    var titre = entree({ placeholder: 'Ex. : Appeler le pédiatre pour le vaccin de Bébé lundi', autofocus: true, required: true });
    c.appendChild(champ('À ne pas oublier', vocal(titre), 'Appeler, écrire, prendre rendez-vous… Le contact est retrouvé s\'il est dans vos contacts.'));
    var genre = liste(Object.keys(GENRES).map(function (g) { return [g, GENRES[g].icone + ' ' + GENRES[g].nom]; }), 'autre');
    var contacts = liste([['', 'Aucun']].concat(S.table('CONTACTS').map(function (k) { return [k.id, k.nom]; })), '');
    c.appendChild(h('div.ligne-champs', champ('Quoi', genre), champ('Contact', contacts)));
    var date = entree({ type: 'date', value: options.date || D.aujourdhui() });
    var heure = entree({ type: 'time' });
    var limite = h('input', { type: 'checkbox' });
    c.appendChild(h('div.ligne-champs', champ('Me le rappeler le', date), champ('Heure', heure), h('label.case.bas', limite, ' Date limite')));
    var resp = choixPersonnes({ valeur: S.moi(), roles: ['parent'], avecVide: true, libelleVide: 'À attribuer' });
    resp.fixer(S.moi());
    c.appendChild(champ('Qui s\'en occupe', resp));
    var versTac = h('input', { type: 'checkbox', checked: S.etat.tacConfigure });
    if (S.etat.tacConfigure) c.appendChild(h('label.case', versTac, ' Notification sur le téléphone (par l\'agenda TAC)'));
    var touche = { genre: false, contact: false };
    genre.addEventListener('change', function () { touche.genre = true; });
    contacts.addEventListener('change', function () { touche.contact = true; });
    titre.addEventListener('input', u.debounce(function () {
      var a = u.analyserSaisie(titre.value);
      if (a.date) date.value = a.date;
      if (a.debut) heure.value = a.debut;
      titre.dataset.propre = a.titre;
      if (!touche.genre) genre.value = devinerGenre(titre.value);
      var k = devinerContact(titre.value);
      if (!touche.contact) contacts.value = k ? k.id : '';
    }, 250));
    c.appendChild(h('button.bouton.principal', { type: 'submit' }, 'Ajouter le rappel'));
    function valider() {
      var t = titre.dataset.propre || titre.value.trim();
      if (!t) return;
      S.enregistrer('TACHES', { id: u.uid('tm'), titre: t, date: date.value, heure: heure.value, limite: limite.checked ? 'oui' : '', genre: genre.value, contact: contacts.value,
        domaine: devinerDomaine(t), responsable: resp.valeur(), source: 'manuel', fait: '', rappel_tac: versTac.checked ? 'oui' : '' }, { message: 'Rappel ajouté' });
      f.fermer();
    }
    return c;
  }

  function formCourse(f) {
    var c = h('form.pile', { onsubmit: function (e) { e.preventDefault(); valider(); } });
    var art = entree({ placeholder: 'Ex. : lait, pain, couches', autofocus: true });
    var qte = entree({ type: 'number', inputmode: 'numeric', min: '1', value: '1', 'aria-label': 'Quantité' });
    qte.style.textAlign = 'center';
    function pas(d) { return h('button.icone', { type: 'button', 'aria-label': d > 0 ? 'Plus' : 'Moins', onclick: function () { qte.value = Math.max(1, (parseInt(qte.value, 10) || 1) + d); } }, d > 0 ? '+' : '−'); }
    var sugg = h('button.bouton.discret', { type: 'button', onclick: function () {
      var on = !art.getAttribute('list');
      if (on) { art.setAttribute('list', 'articles-connus'); art.focus(); } else art.removeAttribute('list');
      sugg.textContent = on ? 'Masquer les suggestions' : 'Voir les suggestions';
    } }, 'Voir les suggestions');
    c.appendChild(champ('Qu\'est-ce qui manque ?', vocal(art), 'Plusieurs articles possibles, séparés par des virgules.'));
    c.appendChild(champ('Quantité', h('div.quantite-ligne', pas(-1), qte, pas(1))));
    c.appendChild(sugg);
    c.appendChild(App.pages.courses.listeConnue());
    c.appendChild(h('button.bouton.principal', { type: 'submit' }, 'Ajouter à la liste'));
    function valider() {
      var t = art.value.trim(), q = parseInt(qte.value, 10) || 1;
      if (q > 1 && t && !/[,;\n]/.test(t) && !/(?:x\s?\d+|\d+\s?x)\s*!?$/i.test(t)) t = t.replace(/\s*!\s*$/, '') + ' x' + q + (/!\s*$/.test(t) ? ' !' : '');
      var n = App.pages.courses.ajouter(t);
      if (n) f.fermer();
    }
    return c;
  }

  App.ui = { plierBlocs: plierBlocs, vocalZone: vocalZone,  toutFermer: toutFermer,
    GENRES: GENRES,
    vocal: vocal, texteBruit: texteBruit, bruyant: bruyant, BRUIT_DEFAUT: BRUIT_DEFAUT, blocRetards: blocRetards, lireNote: lireNote, MOMENTS: MOMENTS, pastille: pastille, couleur: couleur, nomCourt: nomCourt, barreCouleurs: barreCouleurs, choixPersonnes: choixPersonnes, fiche: fiche,
    champ: champ, entree: entree, liste: liste, choixJours: choixJours, ligneTache: ligneTache, imprevu: imprevu, evenementDeTache: evenementDeTache, choisirProche: choisirProche, boutonsTrajet: boutonsTrajet, ficheTache: ficheTache,
    ligneOccurrence: ligneOccurrence, ficheOccurrence: ficheOccurrence, ajoutRapide: ajoutRapide, heures: heures, choisirResponsable: choisirResponsable,
    ligneAvant: ligneAvant, champsRappel: champsRappel, dansJours: dansJours, PREMIERS: PREMIERS, PUIS: PUIS,
    devinerDomaine: devinerDomaine, devinerGenre: devinerGenre, devinerContact: devinerContact
  };
})(window.App);
