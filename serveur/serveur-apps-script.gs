// Serveur « isole-x » (Google Apps Script) — version 1
// Boîte à idées de toutes les applis isole-x (→ base Notion « Boîte à idées – Isole x ! ») et contenu professeur de Neon Rush STI2D (→ Google Drive).
// Propriété du script à créer : NOTION_TOKEN = clé de l'intégration Notion.
// Mise à jour : coller ce fichier dans l'éditeur, Enregistrer, puis Déployer > Gérer les déploiements > ✎ > Nouvelle version > Déployer.
const P = PropertiesService.getScriptProperties();
const sortie_ = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
function hash_(code) {
  let sel = P.getProperty('sel');
  if (!sel) { sel = Utilities.getUuid(); P.setProperty('sel', sel); }
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, sel + String(code).trim())
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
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
// changerCode().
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
  const h = P.getProperty('codeHash');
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

function doGet(e) {
  const a = e && e.parameter && e.parameter.action;
  if (a === 'neon') return sortie_(neonLire_());
  return sortie_({ ok: true, serveur: 'isole-x', v: 1 });
}

function doPost(e) {
  let b = null;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return sortie_({ ok: false, error: 'Message illisible' }); }
  if (b && b.action === 'idee') return sortie_(idee_(b));
  if (b && b.app === 'neon') { const l = LockService.getScriptLock(); l.waitLock(20000); try { return sortie_(neon_(b)); } finally { l.releaseLock(); } }
  return sortie_({ ok: false, error: 'Action inconnue' });
}

// Code professeur de Neon Rush : remplacer 'NOUVEAU' ci-dessous, ▶ Exécuter changerCode, puis remettre 'NOUVEAU'.
// (Le premier lancement demande aussi les autorisations : Notion et Google Drive.)
function changerCode() { P.setProperty('codeHash', hash_('NOUVEAU')); Logger.log('Code changé. Drive OK : ' + DriveApp.getRootFolder().getName() + ' – Notion : ' + (P.getProperty('NOTION_TOKEN') ? 'clé présente' : 'clé MANQUANTE')); }
