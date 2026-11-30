// Îlots : serveur Google Apps Script
// Données : un fichier « ilots-donnees.json » dans votre Google Drive.
// Sauvegardes : dossier « ilots-sauvegardes » (au plus une toutes les 30 min, 30 gardées).
// Le code prof n'est jamais stocké en clair : l'appli envoie une empreinte.

var P = PropertiesService.getScriptProperties();

function doGet(e) {
  return run(function () {
    var p = (e && e.parameter) || {};
    if (p.action === 'ping') return { ok: true, hasCode: !!P.getProperty('CODE') };
    if (p.action === 'eleve') return eleveView(p.t);
    if (p.action === 'get') {
      var c = P.getProperty('CODE');
      if (!c) return { ok: true, nocode: true, data: null };
      if (p.code !== c) return { ok: false, error: 'code' };
      return { ok: true, data: readData() };
    }
    return { ok: false, error: 'action inconnue' };
  });
}

function doPost(e) {
  return run(function () {
    var b = JSON.parse(e.postData.contents);
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var c = P.getProperty('CODE');
      if (b.action === 'save') {
        if (!c) { P.setProperty('CODE', b.code); c = b.code; }
        if (b.code !== c) return { ok: false, error: 'code' };
        var cur = readData(), rev = (cur && cur.rev) || 0;
        if (cur && !b.force && (b.baseRev || 0) < rev) return { ok: false, conflict: true, data: cur };
        if (cur) backup(cur, b.force);
        var d = b.data;
        d.rev = rev + 1;
        d.savedAt = new Date().toISOString();
        writeData(d);
        return { ok: true, rev: d.rev };
      }
      if (b.action === 'setcode') {
        if (c && b.code !== c) return { ok: false, error: 'code' };
        P.setProperty('CODE', b.newCode);
        return { ok: true };
      }
      return { ok: false, error: 'action inconnue' };
    } finally {
      lock.releaseLock();
    }
  });
}

// Vue élève : uniquement sa classe et les séances visibles
function eleveView(t) {
  var d = readData();
  if (!d || !t) return { ok: false, error: 'introuvable' };
  var cl = null;
  (d.classes || []).forEach(function (c) {
    if ((c.eleves || []).some(function (x) { return x.id === t; })) cl = c;
  });
  if (!cl) return { ok: false, error: 'introuvable' };
  return {
    ok: true,
    classe: { id: cl.id, nom: cl.nom, eleves: cl.eleves },
    roles: d.roles || [],
    seances: (d.seances || []).filter(function (s) { return s.classeId === cl.id && !s.cache; })
  };
}

function run(fn) {
  var r;
  try { r = fn(); } catch (err) { r = { ok: false, error: String((err && err.message) || err) }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function dataFile() {
  var id = P.getProperty('FILE');
  if (id) { try { return DriveApp.getFileById(id); } catch (e) { } }
  var f = DriveApp.createFile('ilots-donnees.json', '', MimeType.PLAIN_TEXT);
  P.setProperty('FILE', f.getId());
  return f;
}
function readData() {
  var t = dataFile().getBlob().getDataAsString('UTF-8');
  return t ? JSON.parse(t) : null;
}
function writeData(d) { dataFile().setContent(JSON.stringify(d)); }

function backupFolder() {
  var id = P.getProperty('FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { } }
  var f = DriveApp.createFolder('ilots-sauvegardes');
  P.setProperty('FOLDER', f.getId());
  return f;
}
function backup(d, force) {
  var last = +P.getProperty('LASTBAK') || 0;
  if (!force && Date.now() - last < 30 * 60000) return;
  var fo = backupFolder();
  fo.createFile('ilots-' + Utilities.formatDate(new Date(), 'Europe/Paris', 'yyyy-MM-dd_HH-mm') + '.json', JSON.stringify(d), MimeType.PLAIN_TEXT);
  P.setProperty('LASTBAK', String(Date.now()));
  var files = [], it = fo.getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(30).forEach(function (f) { f.setTrashed(true); });
}

// À lancer une fois depuis l'éditeur si vous avez oublié le code prof :
// il sera redéfini à la prochaine sauvegarde depuis l'appli.
function oublierCodeProf() { P.deleteProperty('CODE'); }
