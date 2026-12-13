/* Get to Know Me – the survey people fill out */
const P = new URLSearchParams(location.search);
const PREVIEW = P.get("preview") === "1";
let SURVEYS = [], SV = null, R = null, pending = [], hist = [], cur = null;

document.title = CFG.title || "Get to Know Me";
$("#brand").textContent = CFG.title || "Get to Know Me";
if (PREVIEW) { $("#previewBar").hidden = false; $("#exitPreview").onclick = e => { e.preventDefault(); window.close(); location.href = "builder.html"; }; }
$("#sheetDot").className = "dot " + (apiUrl() ? "on" : "off");
$("#sheetDot").title = apiUrl() ? "Answers go to the sheet" : "Not connected to a sheet: answers stay on this device";

async function load() {
  $("#app").innerHTML = `<div class="card center"><p class="muted">Loading…</p></div>`;
  let got = null;
  if (PREVIEW) got = jget("surveys", null);
  if (!got && apiUrl()) { try { const j = await apiGet("surveys"); if (j.ok) { got = j.surveys; if (j.settings && "emojis" in j.settings) jset("emojis", !!j.settings.emojis); } } catch (e) {} }
  if (!got) got = jget("surveys", null);
  if (!got || !got.length) got = starterSurveys();
  SURVEYS = got.filter(s => PREVIEW || s.active !== false);
  const want = P.get("s");
  if (want) { SV = SURVEYS.find(s => s.id === want); if (SV) return startScreen(); }
  if (SURVEYS.length === 1) { SV = SURVEYS[0]; return startScreen(); }
  home();
}

function home() {
  $("#app").innerHTML = `<div class="hero"><h1>${esc(CFG.title || "Get to Know Me")}</h1><p class="muted">Pick a survey to start.</p></div>
  <div class="grid">${SURVEYS.map(s => `<button class="card pick" data-id="${esc(s.id)}"><b>${esc(s.title)}</b><span class="muted">${esc(s.audience || "")}</span><span class="muted sm">${bigQs(s).length} questions</span></button>`).join("") || `<p class="muted">No surveys are turned on yet.</p>`}</div>`;
  $$(".pick").forEach(b => b.onclick = () => { SV = SURVEYS.find(s => s.id === b.dataset.id); history.replaceState(null, "", "?s=" + encodeURIComponent(SV.id) + (PREVIEW ? "&preview=1" : "")); startScreen(); });
}

function startScreen() {
  const saved = !PREVIEW && jget("inprogress:" + SV.id, null);
  $("#app").innerHTML = `<div class="card start">
    <h1>${esc(SV.title)}</h1>
    <p>${esc(SV.intro || "")}</p>
    ${SV.askName !== false ? `<label class="field">Your name<input id="nm" autocomplete="name" placeholder="First name is fine"></label>` : ""}
    ${SV.askGroup ? `<label class="field">${esc(SV.groupLabel || "Class, room or team")}<input id="gp"></label>` : ""}
    <div class="row"><button class="btn pri big" id="go">Start</button>${saved ? `<button class="btn" id="resume">Keep going where you left off</button>` : ""}</div>
    <p class="muted sm">${bigQs(SV).length} questions. Your answers open up more questions about what you like.</p>
  </div>`;
  $("#go").onclick = () => {
    R = { id: uid("r"), survey: SV.id, surveyTitle: SV.title, name: ($("#nm") || {}).value || "", group: ($("#gp") || {}).value || "", started: new Date().toISOString(), finished: "", answers: {}, path: [], copy: CFG.copy || "main" };
    pending = bigQs(SV).map(q => q.id); hist = []; next();
  };
  if (saved) $("#resume").onclick = () => { R = saved.R; pending = saved.pending; hist = saved.hist || []; cur = null; next(saved.cur); };
}

function qById(id) { return SV.questions.find(q => q.id === id); }
function bigIndex() { const bigs = bigQs(SV).map(q => q.id); const done = R.path.filter(id => bigs.includes(id)).length; return { n: Math.min(done + (cur && !cur.parent ? 0 : 0), bigs.length), total: bigs.length }; }

function next(forceId) {
  if (forceId) cur = qById(forceId);
  else { const id = pending.shift(); cur = id ? qById(id) : null; }
  if (!cur) return finish();
  if (!PREVIEW) jset("inprogress:" + SV.id, { R, pending, hist, cur: cur.id });
  draw();
}

function progress() {
  const bigs = bigQs(SV);
  // the big question the person is inside of
  let top = cur; while (top && top.parent) top = qById(top.parent);
  const i = bigs.findIndex(b => top && b.id === top.id);
  const topId = q => { let t = qById(q); while (t && t.parent) t = qById(t.parent); return t && t.id; };
  const done = R.path.filter(id => topId(id) === top.id).length;
  const ahead = pending.filter(id => id !== cur.id && topId(id) === top.id).length;
  return progressHTML(SV, cur, done, ahead);
}

function draw() {
  const q = cur, a = R.answers[q.id] || {};
  const T = q.type;
  let body = "";
  if (T === "thisorthat") {
    const ops = q.options.slice(0, 2);
    body = `<div class="tot">${ops.map((o, k) => `<button class="tcard ${k ? "b" : "a"} ${(a.picked || []).includes(o.id) ? "sel" : ""}" data-o="${o.id}">${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}${o.emoji && emojisOn() ? `<i class="em">${esc(o.emoji)}</i>` : ""}<span>${esc(o.label)}</span></button>`).join(`<span class="or">or</span>`)}</div>
    ${q.both ? `<div class="row center"><button class="btn" data-o="both">Both</button><button class="btn" data-o="neither">Neither</button></div>` : ""}`;
  } else if (T === "choose" || T === "multi") {
    body = `<div class="chips">${q.options.map(o => `<button class="chip ${(a.picked || []).includes(o.id) ? "sel" : ""}" data-o="${o.id}">${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}${o.emoji && emojisOn() ? `<i class="em">${esc(o.emoji)}</i>` : ""}${esc(o.label)}</button>`).join("")}</div>
    ${q.other !== false ? `<label class="field">Something else?<input id="other" value="${esc(a.other || "")}" placeholder="Type it here"></label>` : ""}`;
  } else if (T === "scale") {
    const v = a.scale || 3;
    body = `<div class="scale"><div class="scale-l"><span>${esc((q.options[0] || {}).label || "")}</span><span>${esc((q.options[1] || {}).label || "")}</span></div>
      <div class="scale-b">${[1, 2, 3, 4, 5].map(n => `<button class="sb ${a.scale === n ? "sel" : ""}" data-n="${n}">${n}</button>`).join("")}</div></div>`;
  } else if (NEW_TYPES.includes(T)) {
    body = newTypeBody(q, a);
  } else if (T === "text") {
    body = `<input class="big-in" id="txt" value="${esc(a.text || "")}" placeholder="Type your answer">`;
  } else if (T === "longtext") {
    body = `<textarea class="big-in" id="txt" rows="5" placeholder="Type your answer">${esc(a.text || "")}</textarea>`;
  }
  if (T === "photos" || (q.extras && q.extras.photo)) body += photoBox(a, T !== "photos");
  if (T === "links" || (q.extras && q.extras.link)) body += linkBox(a, T !== "links");
  if (q.extras && q.extras.note && T !== "longtext") body += `<label class="field">Anything to add?<textarea id="note" rows="2">${esc(a.note || "")}</textarea></label>`;

  const auto = T === "thisorthat" || T === "choose";
  $("#app").innerHTML = `${progress()}<div class="card q">
    <h2>${esc(q.text)}</h2>${q.help ? `<p class="muted">${esc(q.help)}</p>` : ""}
    ${body}
    <div class="qnav">
      <button class="btn ghost" id="back" ${hist.length ? "" : "disabled"}>Back</button>
      <span class="sp"></span>
      ${cur.parent || pending.some(id => qById(id) && qById(id).parent) ? `<button class="btn ghost" id="skipBig">${skipLabel()}</button>` : ""}
      <button class="btn ghost" id="skip">Skip</button>
      ${auto && !hasExtras(q) ? "" : `<button class="btn pri" id="nextB">Next</button>`}
    </div></div>`;

  // wiring
  $$(".tcard, .row [data-o]").forEach(b => b.onclick = () => { R.answers[q.id] = Object.assign(a, { picked: [b.dataset.o], skipped: false }); if (!hasExtras(q)) answered(); else { $$(".tcard, .row [data-o]").forEach(x => x.classList.toggle("sel", x === b)); } });
  $$(".chip").forEach(b => b.onclick = () => {
    let pk = a.picked || [];
    if (T === "multi") pk = pk.includes(b.dataset.o) ? pk.filter(x => x !== b.dataset.o) : pk.concat(b.dataset.o);
    else pk = [b.dataset.o];
    R.answers[q.id] = Object.assign(a, { picked: pk, skipped: false });
    if (T === "choose" && !hasExtras(q) && !($("#other") || {}).value) return answered();
    $$(".chip").forEach(x => x.classList.toggle("sel", pk.includes(x.dataset.o)));
  });
  $$(".sb").forEach(b => b.onclick = () => { R.answers[q.id] = Object.assign(a, { scale: +b.dataset.n, skipped: false }); $$(".sb").forEach(x => x.classList.toggle("sel", x === b)); });
  $$("#app [data-act]").forEach(b => b.onclick = () => { collect(q, a); newTypeTap(q, a, b); R.answers[q.id] = a; draw(); });
  wirePhotos(q, a); wireLinks(q, a);
  $("#back").onclick = back;
  $("#skip").onclick = () => { R.answers[q.id] = { skipped: true }; answered(); };
  if ($("#skipBig")) $("#skipBig").onclick = () => { R.answers[q.id] = R.answers[q.id] || { skipped: true }; collect(q, a); pushHist(); R.path.push(q.id); while (pending.length && qById(pending[0]) && qById(pending[0]).parent) pending.shift(); sync(); next(); };
  if ($("#nextB")) $("#nextB").onclick = () => { collect(q, a); answered(); };
  const ti = $("#txt"); if (ti) { ti.focus(); if (T === "text") ti.onkeydown = e => { if (e.key === "Enter") { collect(q, a); answered(); } }; }
}
function skipLabel() { let t = cur; while (t && t.parent) t = qById(t.parent); const bigs = bigQs(SV), i = bigs.findIndex(b => t && b.id === t.id); return i >= 0 && i < bigs.length - 1 ? "Skip to question " + (i + 2) : "Skip to the end"; }
function hasExtras(q) { return q.extras && (q.extras.note || q.extras.photo || q.extras.link); }
function collect(q, a) {
  if ($("#txt")) a.text = $("#txt").value.trim();
  if ($("#other")) a.other = $("#other").value.trim();
  if ($("#note")) a.note = $("#note").value.trim();
  if ($("#numIn")) a.num = $("#numIn").value === "" ? "" : +$("#numIn").value;
  if (NEW_TYPES.includes(q.type)) a.picked = derivePicked(q, a);
  const empty = !answeredAny(q, a) && !(a.picked && a.picked.length) && !a.text && !a.other && !a.scale && !(a.photos && a.photos.length) && !(a.links && a.links.length) && !a.note;
  a.skipped = empty;
  R.answers[q.id] = a;
}
function pushHist() { hist.push({ cur: cur.id, pending: pending.slice(), path: R.path.slice() }); }
function answered() {
  const q = cur, a = R.answers[q.id];
  pushHist();
  R.path.push(q.id);
  const fu = followUps(SV, q, a).map(x => x.id);
  pending = fu.concat(pending);
  // send to the sheet each time a big question wraps up (so nothing is lost if they stop early)
  const nxt = pending[0] && qById(pending[0]);
  if (!nxt || !nxt.parent) sync();
  next();
}
function back() {
  const h = hist.pop(); if (!h) return;
  pending = h.pending; R.path = h.path; next(h.cur);
}

/* Photos */
function photoBox(a, extra) {
  const ph = a.photos || [];
  return `<div class="ph ${extra ? "extra" : ""}">${extra ? `<p class="muted sm">Add a picture (optional)</p>` : ""}
    <div class="ph-grid">${ph.map((p, i) => `<figure><img src="${esc(p.thumb || p.url)}" alt=""><button class="x" data-i="${i}" aria-label="Remove">×</button><input class="cap" data-i="${i}" placeholder="Caption" value="${esc(p.caption || "")}"></figure>`).join("")}
    <label class="ph-add"><input type="file" accept="image/*" multiple id="phIn" hidden><span>+ Add photos</span></label></div>
    <p class="muted sm" id="phMsg"></p></div>`;
}
function wirePhotos(q, a) {
  const inp = $("#phIn"); if (!inp) return;
  inp.onchange = async () => {
    const files = [...inp.files].slice(0, 8);
    a.photos = a.photos || []; R.answers[q.id] = a;
    for (const f of files) {
      $("#phMsg").textContent = "Adding " + f.name + "…";
      try {
        const data = await shrinkImage(f);
        let p = { url: data, thumb: data, caption: "" };
        if (apiUrl() && !PREVIEW) {
          const j = await apiPost({ action: "upload", rid: R.id, survey: SV.id, name: R.name, qid: q.id, question: q.text, file: f.name, data });
          if (j.ok) p = { url: j.url, link: j.link, id: j.id, thumb: data, caption: "" };
        }
        a.photos.push(p);
      } catch (e) { $("#phMsg").textContent = "Couldn't add that one. Try another photo."; }
    }
    a.skipped = false; collect(q, a); draw();
  };
  $$(".ph .x").forEach(b => b.onclick = () => { a.photos.splice(+b.dataset.i, 1); collect(q, a); draw(); });
  $$(".ph .cap").forEach(c => c.onchange = () => { a.photos[+c.dataset.i].caption = c.value; });
}

/* Links */
function linkBox(a, extra) {
  const ls = a.links || [];
  return `<div class="lk ${extra ? "extra" : ""}">${extra ? `<p class="muted sm">Add a link (optional)</p>` : ""}
    ${ls.map((l, i) => `<div class="lk-row">${linkCard(l)}<button class="x" data-i="${i}" aria-label="Remove">×</button></div>`).join("")}
    <div class="lk-add"><input id="lkU" type="url" placeholder="Paste a link (YouTube, Spotify, a site)"><input id="lkL" placeholder="What is it? (optional)"><button class="btn" id="lkB">Add</button></div>
    <p class="muted sm" id="lkMsg"></p></div>`;
}
function wireLinks(q, a) {
  const b = $("#lkB"); if (!b) return;
  b.onclick = () => {
    let u = $("#lkU").value.trim(); if (!u) return;
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    try { new URL(u); } catch (e) { $("#lkMsg").textContent = "That doesn't look like a link."; return; }
    a.links = (a.links || []).concat({ url: u, label: $("#lkL").value.trim() });
    collect(q, a); draw();
  };
  $$(".lk .x").forEach(x => x.onclick = () => { a.links.splice(+x.dataset.i, 1); collect(q, a); draw(); });
}

/* Sending answers */
function rows() {
  return R.path.map(id => { const q = qById(id); const a = R.answers[id] || {}; return q && !a.skipped ? { qid: id, question: q.text, big: !q.parent, answer: answerWords(q, a), photos: (a.photos || []).map(p => p.link || (p.url && !p.url.startsWith("data:") ? p.url : "(photo didn't upload)")).join("\n"), links: (a.links || []).map(l => l.url).join("\n"), note: a.note || "" } : null; }).filter(Boolean);
}
function saveLocal() {
  const all = jget("responses", []); const i = all.findIndex(x => x.id === R.id);
  const copy = JSON.parse(JSON.stringify(R)); // keep photos small on device
  Object.values(copy.answers).forEach(a => (a.photos || []).forEach(p => { if (p.url && p.url.startsWith("data:") && p.url.length > 300000) p.url = p.thumb = ""; }));
  if (i >= 0) all[i] = copy; else all.unshift(copy);
  jset("responses", all.slice(0, 200));
}
async function sync(final) {
  if (PREVIEW) return;
  saveLocal();
  if (!apiUrl()) return;
  const ans = JSON.parse(JSON.stringify(R.answers));
  Object.values(ans).forEach(a => (a.photos || []).forEach(p => { delete p.thumb; if (p.url && p.url.startsWith("data:")) p.url = ""; }));
  try { await apiPost({ action: "submit", response: { id: R.id, survey: SV.id, surveyTitle: SV.title, name: R.name, group: R.group, started: R.started, finished: R.finished, copy: R.copy, answers: ans, path: R.path }, rows: rows() }, final); } catch (e) {}
}

/* The finished About Me page */
function finish() {
  R.finished = new Date().toISOString();
  if (!PREVIEW) { localStorage.removeItem(NS + "inprogress:" + SV.id); sync(true); }
  $("#app").innerHTML = `<div class="card done"><h1>${R.name ? "All about " + esc(R.name) : "All about me"}</h1><p class="muted">${PREVIEW ? "This is what the finished page looks like." : "Thanks! Your answers were sent."}</p></div>${aboutMe(SV, R)}
  <div class="row center noprint"><button class="btn" onclick="window.print()">Print my page</button><button class="btn pri" id="again">Done</button></div>`;
  $("#again").onclick = () => { R = null; history.replaceState(null, "", "./" + (PREVIEW ? "?preview=1" : "")); load(); };
}

load();
