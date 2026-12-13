/* Get to Know Me – Sheet  (Code.gs v1, Dec 13 2026)
   The Get to Know Me site loads its surveys from this sheet and sends every answer here.
   Tabs (made by setup the first time):
     Settings   – Editor PIN (needed to open the builder), Emojis, Copy
     Surveys    – one row per survey; the Data columns are saved by the site (don't type there)
     Questions  – easy-to-read list of every question and when it shows up (rebuilt each time you save in the builder)
     Responses  – one row per person: name, group, survey, status and a plain-words summary
     Answers    – one row per answer (question, answer, photos, links, notes)
     Uploads    – every photo people upload; files go to the Drive folder "Get to Know Me – Uploads"
   Set up: run setup once (allow it), then Deploy > New deployment > Web app,
   Execute as: Me, Who has access: Anyone. Put the /exec link in the site's config.js (api). */

const UPLOAD_FOLDER = 'Get to Know Me – Uploads';
const CHOICE_FOLDER = 'Get to Know Me – Choice Pictures';
const CHUNK = 45000;

function setup() {
  settings_(); surveysTab_(); questionsTab_(); responsesTab_(); answersTab_(); uploadsTab_();
  const s1 = SpreadsheetApp.getActive().getSheetByName('Sheet1'); if (s1 && s1.getLastRow() === 0) SpreadsheetApp.getActive().deleteSheet(s1);
  folder_(UPLOAD_FOLDER);
  SpreadsheetApp.getActive().setActiveSheet(settings_());
}

function doGet(e) {
  const act = (e && e.parameter && e.parameter.action) || 'surveys';
  if (act === 'surveys') return out_({ ok: true, surveys: readSurveys_().filter(s => s.active !== false), settings: { emojis: setting_('Emojis') === 'On' } });
  return out_({ ok: false, error: 'Unknown action' });
}

function doPost(e) {
  let b = {};
  try { b = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'Bad request' }); }
  const lock = LockService.getScriptLock(); lock.waitLock(25000);
  try {
    // anyone taking a survey
    if (b.action === 'submit') return out_(submit_(b.response || {}, b.rows || []));
    if (b.action === 'upload') return out_(upload_(b));
    // builder only
    if (String(b.key || '') !== String(setting_('Editor PIN'))) return out_({ ok: false, error: 'PIN', msg: 'That PIN doesn’t match the Editor PIN in the Settings tab.' });
    if (b.action === 'check') return out_({ ok: true });
    if (b.action === 'allSurveys') return out_({ ok: true, surveys: readSurveys_(), settings: { emojis: setting_('Emojis') === 'On' } });
    if (b.action === 'saveSurveys') return out_(saveSurveys_(b.surveys || []));
    if (b.action === 'responses') return out_({ ok: true, responses: readResponses_() });
    if (b.action === 'deleteResponse') return out_(deleteResponse_(String(b.id || '')));
    if (b.action === 'setting') { setSetting_(String(b.name), String(b.value)); return out_({ ok: true }); }
    if (b.action === 'choicePic') return out_(choicePic_(b));
    return out_({ ok: false, error: 'Unknown action' });
  } finally { lock.releaseLock(); }
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- tabs ---------- */
function tab_(name, head, widths, color) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground(color || '#dfe6ff');
    sh.setFrozenRows(1);
    (widths || []).forEach((w, i) => sh.setColumnWidth(i + 1, w));
  }
  return sh;
}
function settings_() {
  const sh = tab_('Settings', ['Setting', 'Value', 'Notes'], [150, 160, 520], '#ffe2d4');
  if (!sh.getRange('A2').getValue()) {
    sh.getRange(2, 1, 3, 3).setValues([
      ['Editor PIN', String(Math.floor(1000 + Math.random() * 9000)), 'Type this once on each device to open the builder. Change it any time.'],
      ['Emojis', 'Off', 'On lets choices show emojis. You can also switch this in the builder (Settings).'],
      ['Copy', 'main', 'main for the original, or the copy code (like GK01) for an organization’s copy.']
    ]);
  }
  return sh;
}
const surveysTab_ = () => tab_('Surveys', ['Survey id', 'Title', 'Who it’s for', 'Turned on', 'Big questions', 'Updated', 'Data (saved by the site, don’t type here)'], [110, 220, 140, 90, 110, 150, 300]);
const questionsTab_ = () => tab_('Questions', ['Survey', '#', 'Question', 'Type', 'Shows up', 'Choices', 'They can also add', 'Hidden'], [180, 50, 340, 120, 300, 300, 160, 70]);
const responsesTab_ = () => tab_('Responses', ['Response id', 'Name', 'Group', 'Survey', 'Started', 'Last saved', 'Status', 'About me (summary)', 'Data (saved by the site, don’t type here)'], [110, 140, 120, 180, 150, 150, 90, 480, 200], '#d9f3ee');
const answersTab_ = () => tab_('Answers', ['Response id', 'Name', 'Survey', '#', 'Question', 'Big question?', 'Answer', 'Photos', 'Links', 'Note', 'Saved'], [110, 140, 180, 40, 300, 90, 300, 240, 240, 220, 150], '#d9f3ee');
const uploadsTab_ = () => tab_('Uploads', ['Added', 'Response id', 'Name', 'Survey', 'Question', 'File', 'Link'], [150, 110, 140, 160, 280, 180, 320], '#fff1c2');

function setting_(name) { const v = settings_().getDataRange().getValues(); const r = v.find(x => x[0] === name); return r ? String(r[1]) : ''; }
function setSetting_(name, val) { const sh = settings_(); const v = sh.getDataRange().getValues(); const i = v.findIndex(x => x[0] === name); if (i >= 0) sh.getRange(i + 1, 2).setValue(val); else sh.appendRow([name, val, '']); }

/* long data split across cells so it never hits the cell limit */
function putData_(sh, row, col, obj) {
  const s = JSON.stringify(obj); const parts = [];
  for (let i = 0; i < s.length; i += CHUNK) parts.push(s.slice(i, i + CHUNK));
  const last = Math.max(sh.getLastColumn(), col + parts.length - 1);
  if (last >= col) sh.getRange(row, col, 1, last - col + 1).clearContent();
  sh.getRange(row, col, 1, parts.length).setValues([parts]);
}
function getData_(rowVals, col) { const s = rowVals.slice(col - 1).filter(String).join(''); try { return JSON.parse(s); } catch (e) { return null; } }

/* ---------- surveys ---------- */
function readSurveys_() {
  const sh = surveysTab_(); if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues().map(r => getData_(r, 7)).filter(Boolean);
}
function saveSurveys_(list) {
  const sh = surveysTab_();
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
  const now = new Date();
  list.forEach((s, i) => {
    const row = i + 2;
    sh.getRange(row, 1, 1, 6).setValues([[s.id, s.title || '', s.audience || '', s.active === false ? 'No' : 'Yes', (s.questions || []).filter(q => !q.parent).length, now]]);
    putData_(sh, row, 7, s);
  });
  writeQuestions_(list);
  return { ok: true };
}
function writeQuestions_(list) {
  const sh = questionsTab_();
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
  const TY = { thisorthat: 'This or that', choose: 'Pick one', multi: 'Pick any', scale: 'Scale 1 to 5', text: 'Short answer', longtext: 'Tell me more', photos: 'Photos', links: 'Links and videos' };
  const rows = [];
  list.forEach(s => {
    const qs = s.questions || []; const byId = {}; qs.forEach(q => byId[q.id] = q);
    const depth = q => { let d = 0, p = q; while (p && p.parent) { d++; p = byId[p.parent]; } return d; };
    let n = 0;
    const walk = (parent, when) => qs.filter(q => q.parent === parent && (parent ? q.when === when : true)).forEach(q => {
      n++;
      let shows = 'Big question';
      if (q.parent) { const p = byId[q.parent]; const o = (p.options || []).find(x => x.id === q.when); shows = 'After “' + p.text + '” → ' + (q.when === '*' ? 'any answer' : q.when === 'both' ? 'picks Both' : q.when === 'neither' ? 'picks Neither' : 'picks “' + (o ? o.label : '?') + '”'); }
      const ex = q.extras || {};
      rows.push([s.title, n, '    '.repeat(depth(q)) + q.text, TY[q.type] || q.type, shows, (q.options || []).map(o => o.label).join(', '), [ex.note && 'note', ex.photo && 'photos', ex.link && 'links'].filter(Boolean).join(', '), q.hidden ? 'Yes' : '']);
      const branches = (q.options || []).map(o => o.id).concat(['both', 'neither', '*']);
      branches.forEach(w => walk(q.id, w));
    });
    walk('', '');
  });
  if (rows.length) sh.getRange(2, 1, rows.length, 8).setValues(rows);
}

/* ---------- answers ---------- */
function submit_(r, rows) {
  if (!r.id) return { ok: false, error: 'No response id' };
  // never keep photo data in the sheet, only links
  Object.keys(r.answers || {}).forEach(k => ((r.answers[k] || {}).photos || []).forEach(p => { delete p.thumb; if (String(p.url || '').indexOf('data:') === 0) p.url = ''; }));
  const sh = responsesTab_(); const now = new Date();
  const ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(x => String(x[0])) : [];
  let row = ids.indexOf(String(r.id)); row = row >= 0 ? row + 2 : sh.getLastRow() + 1;
  const summary = rows.map(x => (x.big ? '■ ' : '   – ') + x.question + ': ' + (x.answer || (x.photos ? 'photos' : x.links ? 'links' : ''))).join('\n').slice(0, 45000);
  sh.getRange(row, 1, 1, 8).setValues([[r.id, r.name || '', r.group || '', r.surveyTitle || r.survey, r.started ? new Date(r.started) : now, now, r.finished ? 'Finished' : 'Partway', summary]]);
  putData_(sh, row, 9, r);
  // Answers: replace this person's rows
  const ash = answersTab_();
  if (ash.getLastRow() > 1) {
    const col = ash.getRange(2, 1, ash.getLastRow() - 1, 1).getValues();
    for (let i = col.length - 1; i >= 0; i--) if (String(col[i][0]) === String(r.id)) ash.deleteRow(i + 2);
  }
  if (rows.length) ash.getRange(ash.getLastRow() + 1, 1, rows.length, 11).setValues(rows.map((x, i) => [r.id, r.name || '', r.surveyTitle || r.survey, i + 1, x.question, x.big ? 'Yes' : '', x.answer || '', x.photos || '', x.links || '', x.note || '', now]));
  return { ok: true };
}
function readResponses_() {
  const sh = responsesTab_(); if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues().map(r => getData_(r, 9)).filter(Boolean).reverse();
}
function deleteResponse_(id) {
  [responsesTab_(), answersTab_()].forEach(sh => {
    if (sh.getLastRow() < 2) return;
    const col = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (let i = col.length - 1; i >= 0; i--) if (String(col[i][0]) === id) sh.deleteRow(i + 2);
  });
  return { ok: true };
}

/* ---------- photos ---------- */
function folder_(name, parent) {
  const it = parent ? parent.getFoldersByName(name) : DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : (parent ? parent.createFolder(name) : DriveApp.createFolder(name));
}
function blob_(data, name) {
  const m = String(data).match(/^data:(image\/[\w+.-]+);base64,(.+)$/);
  if (!m) throw new Error('Not a picture');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 8 * 1024 * 1024) throw new Error('Too big');
  return Utilities.newBlob(bytes, m[1], name || 'photo.jpg');
}
function upload_(b) {
  try {
    const top = folder_(UPLOAD_FOLDER);
    const who = folder_(((b.name || 'No name') + ' – ' + String(b.rid || '')).slice(0, 80), top);
    const f = who.createFile(blob_(b.data, String(b.file || 'photo.jpg').replace(/\.\w+$/, '') + '.jpg'));
    const url = 'https://drive.google.com/thumbnail?id=' + f.getId() + '&sz=w1200';
    uploadsTab_().appendRow([new Date(), b.rid || '', b.name || '', b.survey || '', b.question || '', f.getName(), f.getUrl()]);
    return { ok: true, id: f.getId(), url: url, link: f.getUrl() };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
}
function choicePic_(b) {
  try {
    const f = folder_(CHOICE_FOLDER).createFile(blob_(b.data, b.file || 'choice.jpg'));
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); // choice pictures are shown to everyone taking the survey
    return { ok: true, url: f.getUrl(), thumb: 'https://drive.google.com/thumbnail?id=' + f.getId() + '&sz=w800' };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
}
