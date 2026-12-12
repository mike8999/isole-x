// Serveur du « Lexique collaboratif » : fiches proposées anonymement, publiées après vote (au moins 4 « pour » sur 5).
// Données : un classeur Google Sheets « Lexique collaboratif » et un dossier Drive « Lexique - images », créés tout seuls.
// Anonymat : aucun nom, aucun compte. Chaque appareil a un jeton aléatoire ; seul son empreinte chiffrée (SHA-256 salée)
// est gardée, pour empêcher de voter deux fois ou de voter pour sa propre fiche. Personne ne peut remonter à l'élève.
//
// Installation (une seule fois) : voir le mode d'emploi donné avec l'appli (README du dépôt, rubrique Lexique).
// Mise à jour : coller ce fichier, Enregistrer, puis Déployer > Gérer les déploiements > ✎ > Version : Nouvelle version > Déployer.

const VOTES_NECESSAIRES = 5;   // nombre de votes pour décider
const POUR_MINI = 4;           // plus de 3/5 → au moins 4 « pour »
const MAX_PAR_MINUTE = 120;    // envois par minute, toutes classes confondues
const CATEGORIES_DEFAUT = ['Tronc commun', 'SIN', 'EE', 'ITEC', 'AC', 'Physique-chimie', 'Mathématiques'];
const MOTS_DEFAUT = ['con', 'conne', 'connard', 'connasse', 'salope', 'salaud', 'pute', 'putain', 'merde', 'encule', 'enculer',
  'batard', 'nique', 'niquer', 'ntm', 'fdp', 'tg', 'ta gueule', 'pd', 'pede', 'enfoire', 'couille', 'couilles', 'bite', 'chier',
  'abruti', 'debile', 'cul', 'nazi', 'hitler', 'bouffon', 'gogol', 'mongol', 'teubé', 'teube', 'pétasse', 'petasse', 'grognasse', 'branleur'];
const COLS = ['id', 'type', 'cible', 'terme', 'definition', 'categorie', 'image', 'statut', 'pour', 'contre', 'auteur', 'cree', 'maj'];

const P_ = () => PropertiesService.getScriptProperties();
const sortie_ = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const txt_ = (s, n) => String(s == null ? '' : s).replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, n);
const maintenant_ = () => Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd HH:mm');

// ---------- Installation : à lancer une fois depuis l'éditeur (bouton ▶ Exécuter) ----------
function installer() {
  const p = P_();
  if (!p.getProperty('SEL')) p.setProperty('SEL', Utilities.getUuid());
  if (!p.getProperty('CODE_CLASSE')) p.setProperty('CODE_CLASSE', 'STI2D');
  if (!p.getProperty('PROF_PIN')) p.setProperty('PROF_PIN', '1234');
  if (!p.getProperty('CATEGORIES')) p.setProperty('CATEGORIES', JSON.stringify(CATEGORIES_DEFAUT));
  if (!p.getProperty('MOTS')) p.setProperty('MOTS', JSON.stringify(MOTS_DEFAUT));
  const ss = classeur_(), dossier = dossier_();
  Logger.log('Classeur : ' + ss.getUrl());
  Logger.log('Dossier images : ' + dossier.getUrl());
  Logger.log('Code de classe : ' + p.getProperty('CODE_CLASSE') + ' · PIN professeur : ' + p.getProperty('PROF_PIN') + ' (à changer dans l\'appli)');
}

function classeur_() {
  const p = P_(), id = p.getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  const ss = SpreadsheetApp.create('Lexique collaboratif');
  const f = ss.getSheets()[0]; f.setName('Fiches'); f.appendRow(COLS); f.setFrozenRows(1);
  const v = ss.insertSheet('Votes'); v.appendRow(['fiche', 'votant', 'valeur', 'date']); v.setFrozenRows(1);
  p.setProperty('SHEET_ID', ss.getId());
  return ss;
}
function dossier_() {
  const p = P_(), id = p.getProperty('DOSSIER_ID');
  if (id) return DriveApp.getFolderById(id);
  const d = DriveApp.createFolder('Lexique - images');
  p.setProperty('DOSSIER_ID', d.getId());
  return d;
}
const cfg_ = () => ({
  categories: JSON.parse(P_().getProperty('CATEGORIES') || JSON.stringify(CATEGORIES_DEFAUT)),
  mots: JSON.parse(P_().getProperty('MOTS') || JSON.stringify(MOTS_DEFAUT)),
});
const empreinte_ = jeton => {
  if (!jeton || String(jeton).length < 16) return '';
  const b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, P_().getProperty('SEL') + '|' + jeton);
  return Utilities.base64EncodeWebSafe(b).slice(0, 22);
};

// ---------- Filtre de mots interdits (accents, majuscules et l33t neutralisés) ----------
const norme_ = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[4@]/g, 'a').replace(/\$/g, 's').replace(/5/g, 's')
  .replace(/[^a-z]+/g, ' ').trim();
function motInterdit_(texte, mots) {
  const t = ' ' + norme_(texte) + ' ', serre = t.replace(/(\w) (?=\w )/g, '$1'); // attrape aussi « c o n n a r d »
  return mots.find(m => { const n = norme_(m); return n && (t.includes(' ' + n + ' ') || (n.length > 4 && serre.includes(n))); }) || '';
}

// ---------- Lecture des feuilles ----------
function lire_() {
  const ss = classeur_(), f = ss.getSheetByName('Fiches'), v = ss.getSheetByName('Votes');
  const fl = f.getDataRange().getValues().slice(1).map((r, i) => { const o = { ligne: i + 2 }; COLS.forEach((c, k) => o[c] = r[k]); return o; });
  const vl = v.getDataRange().getValues().slice(1);
  return { ss, f, v, fiches: fl, votes: vl };
}
const ecrire_ = (f, o) => f.getRange(o.ligne, 1, 1, COLS.length).setValues([COLS.map(c => o[c] == null ? '' : o[c])]);
const publique_ = o => ({ id: o.id, type: o.type, cible: o.cible, terme: o.terme, definition: o.definition, categorie: o.categorie,
  image: o.image ? 'https://drive.google.com/thumbnail?id=' + o.image + '&sz=w1200' : '', statut: o.statut,
  pour: +o.pour || 0, contre: +o.contre || 0, cree: String(o.cree), maj: String(o.maj) });

// ---------- Contrôles d'accès ----------
function verifCode_(code) {
  const C = CacheService.getScriptCache(), essais = +(C.get('essaisCode') || 0);
  if (essais >= 30) return 'Trop de codes faux : réessaie dans 10 minutes';
  if (String(code || '').trim().toUpperCase() !== String(P_().getProperty('CODE_CLASSE') || '').trim().toUpperCase()) {
    C.put('essaisCode', String(essais + 1), 600); return 'Code de classe incorrect';
  }
  return '';
}
function verifPin_(pin) {
  const C = CacheService.getScriptCache(), essais = +(C.get('essaisPin') || 0);
  if (essais >= 5) return 'Trop de PIN faux : réessaie dans 10 minutes';
  if (String(pin || '') !== String(P_().getProperty('PROF_PIN'))) { C.put('essaisPin', String(essais + 1), 600); return 'PIN incorrect'; }
  C.remove('essaisPin');
  return '';
}

function doGet() { return sortie_({ ok: true, service: 'lexique' }); }

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (_) { return sortie_({ ok: false, error: 'Message illisible' }); }
  if (d.site) return sortie_({ ok: true }); // piège à robots
  const C = CacheService.getScriptCache(), n = +(C.get('n') || 0);
  if (n >= MAX_PAR_MINUTE) return sortie_({ ok: false, error: 'Trop d\'envois, réessaie dans une minute' });
  C.put('n', String(n + 1), 60);

  const prof = d.pin != null && d.pin !== '';
  const err = prof ? verifPin_(d.pin) : verifCode_(d.code);
  if (err) return sortie_({ ok: false, error: err, acces: true });

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    switch (d.action) {
      case 'liste': return sortie_(liste_(d, prof));
      case 'proposer': return sortie_(proposer_(d));
      case 'voter': return sortie_(voter_(d));
      case 'prof': return sortie_(prof ? actionProf_(d) : { ok: false, error: 'PIN nécessaire' });
      default: return sortie_({ ok: false, error: 'Action inconnue' });
    }
  } catch (x) {
    return sortie_({ ok: false, error: 'Erreur du serveur : ' + x.message });
  } finally { try { lock.releaseLock(); } catch (_) {} }
}

// Fiches validées + propositions en attente (avec « déjà voté » / « c'est la mienne » pour cet appareil)
function liste_(d, prof) {
  const { fiches, votes } = lire_(), moi = empreinte_(d.jeton);
  const dejaVote = new Set(votes.filter(v => v[1] === moi).map(v => String(v[0])));
  const out = fiches.filter(o => prof || o.statut === 'validee' || o.statut === 'attente').map(o => {
    const p = publique_(o);
    if (o.statut === 'attente') { p.vote = dejaVote.has(String(o.id)); p.mienne = !!moi && o.auteur === moi; }
    return p;
  });
  return { ok: true, fiches: out, config: cfg_(), regle: { votes: VOTES_NECESSAIRES, pour: POUR_MINI },
    code: prof ? P_().getProperty('CODE_CLASSE') : undefined };
}

function proposer_(d) {
  const moi = empreinte_(d.jeton);
  if (!moi) return { ok: false, error: 'Appareil non reconnu, recharge la page' };
  const cfg = cfg_();
  const terme = txt_(d.terme, 80), definition = txt_(d.definition, 2000), categorie = txt_(d.categorie, 40);
  const type = d.cible ? 'modif' : 'nouvelle';
  if (terme.length < 2) return { ok: false, error: 'Le terme est trop court' };
  if (definition.length < 10) return { ok: false, error: 'La définition est trop courte (10 caractères au moins)' };
  if (!cfg.categories.includes(categorie)) return { ok: false, error: 'Choisis une catégorie' };
  const mot = motInterdit_(terme + ' ' + definition, cfg.mots);
  if (mot) return { ok: false, error: 'Ta proposition contient un mot interdit. Reformule-la.' };

  const L = lire_();
  if (L.fiches.filter(o => o.auteur === moi && o.statut === 'attente').length >= 5)
    return { ok: false, error: 'Tu as déjà 5 propositions en attente de vote : attends qu\'elles soient votées.' };
  let cible = null;
  if (type === 'modif') {
    cible = L.fiches.find(o => String(o.id) === String(d.cible) && o.statut === 'validee');
    if (!cible) return { ok: false, error: 'La fiche à modifier n\'existe plus' };
  } else if (L.fiches.some(o => (o.statut === 'validee' || o.statut === 'attente') && norme_(o.terme) === norme_(terme))) {
    return { ok: false, error: 'Ce terme existe déjà (ou attend son vote) : propose plutôt une modification.' };
  }

  let image = '';
  if (d.image) {
    const m = String(d.image).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
    if (!m) return { ok: false, error: 'Image non reconnue' };
    const octets = Utilities.base64Decode(m[2]);
    if (octets.length > 3e6) return { ok: false, error: 'Image trop lourde' };
    const fic = dossier_().createFile(Utilities.newBlob(octets, m[1], 'lexique-' + Date.now() + '.' + m[1].split('/')[1]));
    fic.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    image = fic.getId();
  } else if (cible && !d.retirerImage) image = cible.image; // la modification garde l'image actuelle

  const id = Utilities.getUuid().slice(0, 8), t = maintenant_();
  L.f.appendRow(COLS.map(c => ({ id, type, cible: cible ? cible.id : '', terme, definition, categorie, image, statut: 'attente',
    pour: 0, contre: 0, auteur: moi, cree: t, maj: t })[c]));
  return { ok: true, id };
}

function voter_(d) {
  const moi = empreinte_(d.jeton);
  if (!moi) return { ok: false, error: 'Appareil non reconnu, recharge la page' };
  const valeur = d.valeur === 'pour' ? 'pour' : d.valeur === 'contre' ? 'contre' : '';
  if (!valeur) return { ok: false, error: 'Vote non reconnu' };
  const L = lire_(), o = L.fiches.find(x => String(x.id) === String(d.id));
  if (!o || o.statut !== 'attente') return { ok: false, error: 'Ce vote est déjà terminé' };
  if (o.auteur === moi) return { ok: false, error: 'Tu ne peux pas voter pour ta propre proposition' };
  if (L.votes.some(v => String(v[0]) === String(o.id) && v[1] === moi)) return { ok: false, error: 'Tu as déjà voté pour celle-ci' };

  L.v.appendRow([o.id, moi, valeur, maintenant_()]);
  o[valeur] = (+o[valeur] || 0) + 1;
  o.maj = maintenant_();
  const max = VOTES_NECESSAIRES - POUR_MINI; // au-delà de 1 « contre », 4 « pour » sur 5 ne sont plus possibles
  if (o.pour >= POUR_MINI) publier_(L, o);
  else if (o.contre > max) { o.statut = 'rejetee'; supprimerImageSiOrpheline_(L, o); }
  ecrire_(L.f, o);
  return { ok: true, statut: o.statut, pour: o.pour, contre: o.contre };
}

// Une fiche validée : nouvelle → publiée ; modification → recopiée dans la fiche d'origine
function publier_(L, o) {
  if (o.type !== 'modif') { o.statut = 'validee'; return; }
  const c = L.fiches.find(x => String(x.id) === String(o.cible));
  if (!c) { o.statut = 'validee'; o.type = 'nouvelle'; o.cible = ''; return; }
  const ancienne = c.image;
  ['terme', 'definition', 'categorie', 'image'].forEach(k => c[k] = o[k]);
  c.maj = maintenant_();
  ecrire_(L.f, c);
  o.statut = 'integree';
  if (ancienne && ancienne !== c.image) supprimerImageSiOrpheline_(L, { image: ancienne, id: '' });
}
function supprimerImageSiOrpheline_(L, o) {
  if (!o.image) return;
  const encore = L.fiches.some(x => x.id !== o.id && x.image === o.image && ['validee', 'attente'].includes(x.statut));
  if (!encore) try { DriveApp.getFileById(o.image).setTrashed(true); } catch (_) {}
}

// ---------- Actions professeur ----------
function actionProf_(d) {
  const p = P_();
  if (d.quoi === 'reglages') {
    if (d.codeClasse != null) { const c = txt_(d.codeClasse, 30); if (c.length < 3) return { ok: false, error: 'Code de classe trop court (3 caractères min.)' }; p.setProperty('CODE_CLASSE', c); }
    if (d.nouveauPin != null && d.nouveauPin !== '') { const c = String(d.nouveauPin); if (!/^\d{4,8}$/.test(c)) return { ok: false, error: 'PIN : 4 à 8 chiffres' }; p.setProperty('PROF_PIN', c); }
    if (Array.isArray(d.categories)) { const c = d.categories.map(x => txt_(x, 40)).filter(Boolean); if (!c.length) return { ok: false, error: 'Il faut au moins une catégorie' }; p.setProperty('CATEGORIES', JSON.stringify(c)); }
    if (Array.isArray(d.mots)) p.setProperty('MOTS', JSON.stringify(d.mots.map(x => txt_(x, 40)).filter(Boolean)));
    return { ok: true };
  }
  const L = lire_(), o = L.fiches.find(x => String(x.id) === String(d.id));
  if (!o) return { ok: false, error: 'Fiche introuvable' };
  switch (d.quoi) {
    case 'publier': publier_(L, o); break;                       // valider sans attendre le vote
    case 'masquer': o.statut = 'masquee'; break;                  // retirer du lexique (récupérable)
    case 'revoter': o.statut = 'attente'; o.pour = 0; o.contre = 0;
      L.v.getDataRange().getValues().map((r, i) => String(r[0]) === String(o.id) ? i + 1 : 0).filter(Boolean).reverse()
        .forEach(i => i > 1 && L.v.deleteRow(i));
      break;
    case 'supprimer':
      supprimerImageSiOrpheline_(L, o);
      L.f.deleteRow(o.ligne);
      return { ok: true };
    case 'editer':
      ['terme', 'definition', 'categorie'].forEach(k => { if (d[k] != null) o[k] = txt_(d[k], k === 'definition' ? 2000 : 80); });
      if (d.retirerImage) { supprimerImageSiOrpheline_(L, o); o.image = ''; }
      break;
    default: return { ok: false, error: 'Action inconnue' };
  }
  o.maj = maintenant_();
  ecrire_(L.f, o);
  return { ok: true };
}
