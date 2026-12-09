// Serveur de données de « Répartition des postes » (So Caval) — version 7 : restauration avec code, verrou contrôlé par le serveur, sauvegardes automatiques, plusieurs événements,
// + boîte à idées de toutes les applis isole-x (remplace la fonction Netlify) : clé Notion dans la propriété du script NOTION_TOKEN
// + contenu partagé de Neon Rush STI2D (remplace la fonction Netlify neon-contenu) : fichier JSON dans ton Google Drive
// Mise à jour : coller ce fichier dans l'éditeur Apps Script, Enregistrer, puis
// Déployer > Gérer les déploiements > ✎ Modifier > Version : Nouvelle version > Déployer (l'adresse reste la même).
const ANCIEN = 'https://planning-benevoles-tbho.netlify.app/api/state';
const P = PropertiesService.getScriptProperties();
const TAILLE = 8000;
const VERSION = 7;
const EVT_MAX = 60;              // anciens événements gardés
const SAUV_MAX = 40, SAUV_MIN = 15; // 40 sauvegardes gardées ; au plus une toutes les 15 min, sauf suppression
const ESSAIS_MAX = 5, BLOCAGE_S = 600; // 5 codes faux → verrou du cadenas pendant 10 min

function lire_() {
  const n = +(P.getProperty('n') || 0);
  if (!n) return null;
  let txt = '';
  for (let i = 0; i < n; i++) txt += P.getProperty('p' + i) || '';
  return JSON.parse(txt);
}
function ecrire_(obj) {
  const txt = JSON.stringify(obj), parts = {};
  let n = 0;
  for (let i = 0; i < txt.length; i += TAILLE) parts['p' + n++] = txt.slice(i, i + TAILLE);
  const ancien = +(P.getProperty('n') || 0);
  parts.n = String(n);
  P.setProperties(parts);
  for (let i = n; i < ancien; i++) P.deleteProperty('p' + i);
}

// ---- Sauvegardes : chaque version est compressée et rangée dans les propriétés du script ----
const liste_ = () => JSON.parse(P.getProperty('sauv') || '[]');
const resume_ = s => {
  const aff = (s.tasks || []).reduce((a, t) => a + ((t.who || []).length), 0);
  return { c: (s.cats || []).length, t: (s.tasks || []).length, m: (s.members || []).length, a: aff };
};
function sauver_(state, pourquoi) {
  const L = liste_(), k = 's' + Date.now().toString(36);
  const z = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(state), 'application/json')).getBytes());
  const parts = {}; let n = 0;
  for (let i = 0; i < z.length; i += TAILLE) parts[k + '_' + n++] = z.slice(i, i + TAILLE);
  L.unshift(Object.assign({ k, d: Date.now(), n, w: pourquoi }, resume_(state)));
  while (L.length > SAUV_MAX) { const o = L.pop(); for (let i = 0; i < o.n; i++) P.deleteProperty(o.k + '_' + i); }
  parts.sauv = JSON.stringify(L);
  P.setProperties(parts);
}
function relire_(k) {
  const o = liste_().find(x => x.k === k); if (!o) return null;
  let z = ''; for (let i = 0; i < o.n; i++) z += P.getProperty(k + '_' + i) || '';
  return JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(z), 'application/x-gzip')).getDataAsString());
}
// ---- Anciens événements : rangés compressés à part (clés e…), hors des sauvegardes ----
const evts_ = () => JSON.parse(P.getProperty('evts') || '[]');
const gz_ = o => Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(o), 'application/json')).getBytes());
const ungz_ = z => JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(z), 'application/x-gzip')).getDataAsString());
function archiver_(state) {
  const L = evts_(), k = 'e' + Date.now().toString(36), z = gz_(state), parts = {}; let n = 0;
  for (let i = 0; i < z.length; i += TAILLE) parts[k + '_' + n++] = z.slice(i, i + TAILLE);
  L.unshift(Object.assign({ k, d: Date.now(), n, ti: state.title || '', da: state.date || '' }, resume_(state)));
  while (L.length > EVT_MAX) { const o = L.pop(); for (let i = 0; i < o.n; i++) P.deleteProperty(o.k + '_' + i); }
  parts.evts = JSON.stringify(L);
  P.setProperties(parts);
}
function relireEvt_(k) {
  const o = evts_().find(x => x.k === k); if (!o) return null;
  let z = ''; for (let i = 0; i < o.n; i++) z += P.getProperty(k + '_' + i) || '';
  return ungz_(z);
}
function supprimerEvt_(k) {
  const L = evts_(), o = L.find(x => x.k === k); if (!o) return false;
  for (let i = 0; i < o.n; i++) P.deleteProperty(k + '_' + i);
  P.setProperty('evts', JSON.stringify(L.filter(x => x.k !== k)));
  return true;
}
function avantEcriture_(ancien, nouveau) { // garde l'état précédent si c'est utile
  const L = liste_(), a = resume_(ancien), b = resume_(nouveau);
  const perte = b.c < a.c || b.t < a.t || b.m < a.m || b.a <= a.a - 3;
  const vieux = !L.length || Date.now() - L[0].d > SAUV_MIN * 60000;
  if (perte) sauver_(ancien, 'avant suppression');
  else if (vieux) sauver_(ancien, 'automatique');
}
function etat_() {
  let d = lire_();
  if (!d) { // première utilisation : on reprend les données de l'ancien site
    const r = UrlFetchApp.fetch(ANCIEN, { muteHttpExceptions: true });
    d = JSON.parse(r.getContentText());
    ecrire_(d);
  }
  return d;
}
const sortie_ = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const nouvelEtag_ = () => Utilities.getUuid().replace(/-/g, '');

function hash_(code) {
  let sel = P.getProperty('sel');
  if (!sel) { sel = nouvelEtag_(); P.setProperty('sel', sel); }
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sel + String(code).trim())
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}
function codeOk_(code) {
  if (!P.getProperty('codeHash')) return false; // aucun code tant que changerCode() n'a pas été lancé
  return hash_(code) === P.getProperty('codeHash');
}

// Vérifie le code ; renvoie null si bon, sinon la réponse d'erreur
function verifCode_(code) {
  const C = CacheService.getScriptCache(), essais = +(C.get('essais') || 0);
  if (essais >= ESSAIS_MAX) return { code: 429, error: 'Trop de codes faux : réessaie dans 10 minutes.' };
  if (!codeOk_(code)) { C.put('essais', String(essais + 1), BLOCAGE_S); return { code: 403, error: 'Code incorrect.' }; }
  C.remove('essais');
  return null;
}

function doGet(e) {
  const a = e && e.parameter && e.parameter.action;
  if (a === 'neon') return sortie_(neonLire_());
  if (a === 'evenements') return sortie_({ v: VERSION, evenements: evts_().map(o => ({ k: o.k, d: o.d, ti: o.ti, da: o.da, c: o.c, t: o.t, m: o.m, a: o.a })) });
  if (a === 'evenement') { const st = relireEvt_(e.parameter.k); return sortie_(st ? { v: VERSION, state: st } : { code: 404, error: 'Événement introuvable.' }); }
  if (e && e.parameter && e.parameter.action === 'sauvegardes') return sortie_({ v: VERSION, sauvegardes: liste_().map(o => ({ k: o.k, d: o.d, w: o.w, c: o.c, t: o.t, m: o.m, a: o.a })) });
  return sortie_(Object.assign({ v: VERSION }, etat_()));
}

// ---- Boîte à idées (toutes les applis) : suggestion anonyme rangée dans la base Notion « Boîte à idées – Isole x ! » ----
const IDEES_DB = '421325f758c0811191e0fe2fe26c38a9';
const IDEES_TYPES = ['Ergonomie', 'Fonctionnalité', 'Bug', 'Autre'];
const IDEES_JEUX = ['Atelier STI2D', 'Jungle collège', 'Planning So Caval', 'Neon Rush STI2D', 'Moniteur Arduino', 'Retour de séance', 'Déphasage Fresnel', 'Arrondis'];
const IDEES_MAX = 30; // au plus 30 suggestions par tranche de 10 min (anti-abus)
function idee_(d) {
  if (d.site) return { ok: true }; // piège à robots : champ caché rempli
  const token = P.getProperty('NOTION_TOKEN');
  if (!token) return { ok: false, error: 'Boîte à idées pas encore configurée' };
  const texte = String(d.texte || '').replace(/\s+/g, ' ').trim().slice(0, 600);
  if (texte.length < 5) return { ok: false, error: 'Écris au moins quelques mots' };
  const C = CacheService.getScriptCache(), n = +(C.get('idees') || 0);
  if (n >= IDEES_MAX) return { ok: false, error: 'Trop de suggestions en ce moment, réessaie plus tard' };
  C.put('idees', String(n + 1), 600);
  const type = IDEES_TYPES.indexOf(d.type) >= 0 ? d.type : 'Autre';
  const jeu = String(d.jeu || '');
  const ecran = String(d.ecran || '').slice(0, 120);
  const props = {
    Suggestion: { title: [{ text: { content: texte } }] },
    Type: { select: { name: type } },
    Statut: { status: { name: 'Nouveau' } },
  };
  if (IDEES_JEUX.indexOf(jeu) >= 0) props.Jeu = { select: { name: jeu } };
  const children = [{ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ text: { content: texte } }] } }];
  if (ecran) children.push({ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ text: { content: 'Écran : ' + ecran }, annotations: { italic: true, color: 'gray' } }] } });
  const r = UrlFetchApp.fetch('https://api.notion.com/v1/pages', {
    method: 'post', muteHttpExceptions: true, contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2022-06-28' },
    payload: JSON.stringify({ parent: { database_id: IDEES_DB }, properties: props, children: children }),
  });
  if (r.getResponseCode() >= 300) { console.error('Notion', r.getResponseCode(), r.getContentText()); return { ok: false, error: 'Envoi impossible pour le moment' }; }
  return { ok: true };
}

// ---- Neon Rush STI2D : contenu modifié par le professeur (questions, cartes, fiches, schémas) ----
// Rangé dans un fichier « neon-rush-contenu.json » de ton Google Drive. Code professeur : celui fixé par
// changerCodeNeon() s'il existe, sinon le même que le cadenas de Répartition des postes.
const NEON_MAX = 900000, NEON_ESSAIS = 15, NEON_BLOCAGE_S = 900;
const neonValide_ = c => c && typeof c === 'object' && ['questions', 'cartes', 'fiches', 'schemas'].every(k => Array.isArray(c[k]));
function neonFichier_() {
  const id = P.getProperty('neonFichier');
  if (id) { try { return DriveApp.getFileById(id); } catch (err) {} }
  return null;
}
function neonLire_() {
  const f = neonFichier_();
  if (!f) return { ok: true, contenu: null, maj: null, reset: P.getProperty('neonReset') === '1' };
  const c = JSON.parse(f.getBlob().getDataAsString());
  return { ok: true, contenu: c.data, maj: c.maj };
}
function neonCodeOk_(code) {
  const h = P.getProperty('neonHash') || P.getProperty('codeHash');
  return !!h && hash_(code) === h;
}
function neon_(d) {
  const C = CacheService.getScriptCache(), essais = +(C.get('neonEssais') || 0);
  if (essais >= NEON_ESSAIS) return { ok: false, error: 'Trop d\'essais : réessaie dans un quart d\'heure' };
  if (!neonCodeOk_(d.code)) { C.put('neonEssais', String(essais + 1), NEON_BLOCAGE_S); Utilities.sleep(700); return { ok: false, error: 'Code incorrect' }; }
  if (d.action === 'check') return { ok: true };
  if (d.action === 'reset') {
    const f = neonFichier_(); if (f) f.setTrashed(true);
    P.deleteProperty('neonFichier'); P.setProperty('neonReset', '1');
    return { ok: true, maj: null };
  }
  if (d.action === 'save') {
    if (!neonValide_(d.contenu)) return { ok: false, error: 'Contenu incomplet' };
    const data = { questions: d.contenu.questions, cartes: d.contenu.cartes, fiches: d.contenu.fiches, schemas: d.contenu.schemas };
    const maj = new Date().toISOString(), txt = JSON.stringify({ maj: maj, data: data });
    if (txt.length > NEON_MAX) return { ok: false, error: 'Contenu trop volumineux' };
    const f = neonFichier_();
    if (f) f.setContent(txt);
    else P.setProperty('neonFichier', DriveApp.createFile('neon-rush-contenu.json', txt, 'application/json').getId());
    P.deleteProperty('neonReset');
    return { ok: true, maj: maj };
  }
  return { ok: false, error: 'Action inconnue' };
}
// Facultatif : code professeur propre à Neon Rush (sinon c'est le code du cadenas). Même méthode que changerCode.
function changerCodeNeon() { P.setProperty('neonHash', hash_('NOUVEAU')); Logger.log('Code Neon Rush changé.'); }
// À lancer une fois (▶ Exécuter) pour autoriser l'accès à Google Drive.
function autoriserDrive() { Logger.log('Drive OK : ' + DriveApp.getRootFolder().getName()); }

function doPost(e) {
  let b0 = null;
  try { b0 = JSON.parse(e.postData.contents); } catch (err) { return sortie_({ ok: false, error: 'Message illisible' }); }
  if (b0 && b0.action === 'idee') return sortie_(idee_(b0));
  if (b0 && b0.app === 'neon') { const l = LockService.getScriptLock(); l.waitLock(20000); try { return sortie_(neon_(b0)); } finally { l.releaseLock(); } }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const b = JSON.parse(e.postData.contents);
    const cur = etat_(), locked = !!(cur.state && cur.state.locked);

    // Verrouiller / déverrouiller : le code est vérifié ici, jamais dans la page
    if (b && b.action === 'lock') {
      const err = verifCode_(b.code); if (err) return sortie_(err);
      cur.state.locked = !!b.locked;
      cur.etag = nouvelEtag_();
      ecrire_(cur);
      return sortie_(cur);
    }

    // Nouvel événement : l'actuel est rangé dans les anciens (code obligatoire, même si verrouillée)
    if (b && b.action === 'nouveau') {
      if (!b.state || !Array.isArray(b.state.tasks)) return sortie_({ code: 400, error: 'État invalide' });
      const err = verifCode_(b.code); if (err) return sortie_(err);
      archiver_(cur.state);
      sauver_(cur.state, 'avant nouvel événement');
      b.state.locked = false;
      const r = { state: b.state, etag: nouvelEtag_() };
      ecrire_(r);
      return sortie_(r);
    }
    if (b && b.action === 'supprimerEvenement') {
      const err = verifCode_(b.code); if (err) return sortie_(err);
      return sortie_(supprimerEvt_(b.k) ? { ok: true } : { code: 404, error: 'Événement introuvable.' });
    }

    if (b && b.action === 'restaurer') {
      if (locked) return sortie_(Object.assign({ code: 423 }, cur));
      const errR = verifCode_(b.code); if (errR) return sortie_(errR); // restauration réservée à l'administrateur (code du cadenas)
      const old = relire_(b.k);
      if (!old) return sortie_({ code: 404, error: 'Sauvegarde introuvable.' });
      sauver_(cur.state, 'avant restauration');
      old.locked = false;
      const r = { state: old, etag: nouvelEtag_() };
      ecrire_(r);
      return sortie_(r);
    }

    if (!b || !b.state || !Array.isArray(b.state.tasks)) return sortie_({ error: 'État invalide', code: 400 });
    if (locked) return sortie_(Object.assign({ code: 423 }, cur)); // verrouillée : aucune modification acceptée
    if (b.etag && b.etag !== cur.etag) return sortie_(Object.assign({ code: 409 }, cur));
    b.state.locked = false; // seul le cadenas (avec le code) peut verrouiller
    avantEcriture_(cur.state, b.state);
    const etag = nouvelEtag_();
    ecrire_({ state: b.state, etag });
    return sortie_({ etag });
  } finally { lock.releaseLock(); }
}

// Pour choisir ou changer le code du cadenas : remplacer 'NOUVEAU' ci-dessous, ▶ Exécuter changerCode, puis remettre 'NOUVEAU'.
function changerCode() { P.setProperty('codeHash', hash_('NOUVEAU')); Logger.log('Code changé.'); }

// À lancer une fois depuis l'éditeur (▶ Exécuter) pour autoriser l'accès et importer les données.
function initialiser() { P.deleteAllProperties(); Logger.log(JSON.stringify(etat_()).length + ' caractères importés'); }

// Pour tester les sauvegardes depuis l'éditeur : ▶ Exécuter sauvegarderMaintenant
function sauvegarderMaintenant() { sauver_(etat_().state, 'manuelle'); Logger.log(liste_().length + ' sauvegarde(s)'); }
