/* Get to Know Me – the builder (for you, and later for each organization's admin) */
let SURVEYS = [], SV = null, TAB = "surveys", PIN = jget("pin", ""), SEL = null, dirty = false;
$("#brand").textContent = (CFG.title || "Get to Know Me") + " · Builder";

/* ---------- load and save ---------- */
async function boot() {
  $("#app").innerHTML = `<div class="card center"><p class="muted">Loading…</p></div>`;
  if (apiUrl()) {
    if (!PIN) return pinGate();
    try {
      const j = await apiPost({ action: "allSurveys", key: PIN });
      if (!j.ok && j.error === "PIN") { PIN = ""; jset("pin", ""); return pinGate("That PIN didn't match. Try again."); }
      if (j.ok) { SURVEYS = j.surveys && j.surveys.length ? j.surveys : (jget("surveys", null) || starterSurveys()); if (j.settings) jset("emojis", !!j.settings.emojis); jset("surveys", SURVEYS); if (!j.surveys || !j.surveys.length) pushSoon(); }
    } catch (e) { banner("Couldn't reach the sheet. Showing what's saved on this device; changes will send when it's back."); }
  } else {
    banner(`Not connected to a sheet yet. Everything saves on this device for now. <a href="#" data-go="settings">Connect a sheet</a>`);
  }
  if (!SURVEYS.length) SURVEYS = jget("surveys", null) || starterSurveys();
  jset("surveys", SURVEYS);
  SV = SURVEYS.find(s => s.id === jget("lastSurvey", "")) || SURVEYS[0];
  render();
}
function pinGate(msg) {
  $("#app").innerHTML = `<div class="card start"><h1>Builder</h1><p>Type the Editor PIN from the <b>Settings</b> tab of this site's Google Sheet. You only do this once on each device.</p>
  <label class="field">Editor PIN<input id="pinIn" type="password" inputmode="numeric" autocomplete="off"></label><p class="bad sm">${esc(msg || "")}</p>
  <button class="btn pri" id="pinGo">Open the builder</button></div>`;
  const go = async () => { const v = $("#pinIn").value.trim(); if (!v) return; try { const j = await apiPost({ action: "check", key: v }); if (j.ok) { PIN = v; jset("pin", v); boot(); } else pinGate("That PIN didn't match. Try again."); } catch (e) { pinGate("Couldn't reach the sheet."); } };
  $("#pinGo").onclick = go; $("#pinIn").onkeydown = e => { if (e.key === "Enter") go(); }; $("#pinIn").focus();
}
function banner(html) { $("#banner").innerHTML = html ? `<div class="banner">${html}</div>` : ""; $$("#banner [data-go]").forEach(a => a.onclick = e => { e.preventDefault(); setTab(a.dataset.go); }); }

let pushT = null;
function saved(state) { const s = $("#saveState"); s.textContent = state; s.className = "pill " + (state === "Saved" ? "" : state === "Saving…" ? "warn" : "bad"); }
function save() { jset("surveys", SURVEYS); pushSoon(); }
function pushSoon() {
  if (!apiUrl() || !PIN) { saved("Saved"); return; }
  saved("Saving…"); clearTimeout(pushT);
  pushT = setTimeout(async () => {
    try { const j = await apiPost({ action: "saveSurveys", key: PIN, surveys: SURVEYS }); saved(j.ok ? "Saved" : "Not saved"); if (!j.ok && j.msg) toast(j.msg); }
    catch (e) { saved("Offline: saved on device"); }
  }, 900);
}
window.addEventListener("beforeunload", () => { if (pushT && apiUrl() && PIN) { clearTimeout(pushT); apiPost({ action: "saveSurveys", key: PIN, surveys: SURVEYS }, true); } });

/* ---------- tabs ---------- */
$$("#tabs button").forEach(b => b.onclick = () => setTab(b.dataset.t));
function setTab(t) { TAB = t; $$("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.t === t)); closeBox(); render(); }
function render() { if (TAB === "surveys") return surveysTab(); if (TAB === "responses") return responsesTab(); return settingsTab(); }

/* ---------- Surveys tab ---------- */
function shareLink(s) { return location.href.replace(/builder\.html.*$/, "") + "?s=" + encodeURIComponent(s.id); }
function surveysTab() {
  $("#app").innerHTML = `<div class="split3">
    <aside class="side">
      <div class="side-h"><b>Surveys</b><button class="btn sm" id="newS">+ New</button></div>
      <div id="sList">${SURVEYS.map(s => `<button class="slist ${s === SV ? "on" : ""} ${s.active === false ? "off" : ""}" data-id="${esc(s.id)}"><b>${esc(s.title)}</b><small>${esc(s.audience || "")}${s.active === false ? " · off" : ""}</small></button>`).join("")}</div>
      <div class="side-h ol-h"><b>Questions</b><button class="btn sm" id="olAdd">+ Add</button></div>
      <div id="outline"></div>
    </aside>
    <section id="ed"></section>
    <aside class="pvcol" id="pvcol">
      <div class="pv-h"><b>What they see</b><span class="sp"></span><button class="mini" id="pvBack" hidden>‹ Back</button><button class="mini" id="pvRestart">Start over</button></div>
      <div class="phone"><div class="pvscreen" id="pv"></div></div>
      <p class="muted sm pv-tip">Tap answers in here to see where each one leads.</p>
    </aside></div>`;
  $$(".slist").forEach(b => b.onclick = () => { SV = SURVEYS.find(s => s.id === b.dataset.id); jset("lastSurvey", SV.id); FOCUS = null; pvReset(); closeBox(); surveysTab(); });
  $("#newS").onclick = () => { const s = { id: uid("s"), title: "New survey", intro: "Pick what fits you best. There are no wrong answers.", audience: "", active: true, askName: true, askGroup: false, questions: [Object.assign(blankQ("thisorthat"), { text: "This or that?" })] }; SURVEYS.push(s); SV = s; FOCUS = "start"; pvReset(); save(); surveysTab(); };
  $("#olAdd").onclick = () => addQ("", "");
  $("#pvRestart").onclick = () => { pvReset(); PV = "start"; renderPreview(); };
  $("#pvBack").onclick = () => { const b = PVBACK.pop(); if (!b) return; PV = b; const t = b === "start" ? "start" : (topOf(qById(b)) || {}).id; if (VIEW === "one" && t && t !== FOCUS) { FOCUS = t; jset("focus:" + SV.id, t); editor(); } else renderPreview(); };
  window.Sortable && new Sortable($("#sList"), { animation: 150, delay: 150, delayOnTouchOnly: true, onEnd: () => { const ids = $$("#sList .slist").map(b => b.dataset.id); SURVEYS.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); save(); } });
  editor();
}

/* which set is open, and what the preview is showing */
let FOCUS = null, VIEW = jget("view", "one"), PV = null, PVPICK = {}, PVANS = {}, PVBACK = [];
function pvReset() { PV = null; PVPICK = {}; PVANS = {}; PVBACK = []; }
function topOf(q) { while (q && q.parent) q = qById(q.parent); return q; }
function focusId() {
  const bigs = bigQs2(SV);
  if (!FOCUS) FOCUS = jget("focus:" + SV.id, "");
  if (FOCUS !== "start" && !bigs.some(q => q.id === FOCUS)) FOCUS = bigs[0] ? bigs[0].id : "start";
  return FOCUS;
}
function setFocus(id, keepPv) {
  FOCUS = id; jset("focus:" + SV.id, id);
  if (!keepPv) { PV = id; PVBACK = []; }
  closeBox(); editor();
  if (VIEW === "all" && id !== "start") { const c = $(`.qc[data-q="${id}"]`); if (c) c.scrollIntoView({ block: "start", behavior: "smooth" }); }
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function order() { return ["start"].concat(bigQs2(SV).map(q => q.id)); }

function sheadHTML(s) {
  const link = shareLink(s);
  return `<div class="card shead">
      <h1 class="ce" contenteditable="true" data-f="title">${esc(s.title)}</h1>
      <p class="ce muted" contenteditable="true" data-f="audience" data-ph="Who it's for (like Students, Staff, Families)">${esc(s.audience || "")}</p>
      <p class="ce" contenteditable="true" data-f="intro" data-ph="A line people see before they start">${esc(s.intro || "")}</p>
      <div class="row wrapr">
        <label class="tog"><input type="checkbox" data-k="active" ${s.active !== false ? "checked" : ""}><span>Turned on</span></label>
        <label class="tog"><input type="checkbox" data-k="askName" ${s.askName !== false ? "checked" : ""}><span>Ask their name</span></label>
        <label class="tog"><input type="checkbox" data-k="askGroup" ${s.askGroup ? "checked" : ""}><span>Ask class, room or team</span></label>
      </div>
      <div class="sharerow"><input readonly value="${esc(link)}" id="shareIn"><button class="btn sm" id="copyLink">Copy link</button><a class="btn sm" target="_blank" href="${esc(link)}&preview=1">Open full preview</a>
      <span class="sp"></span><button class="btn sm ghost" id="dupS">Duplicate</button><button class="btn sm ghost bad" id="delS">Delete survey</button></div>
    </div>`;
}
function wireShead(s) {
  if (!$("#ed .shead")) return;
  const link = shareLink(s);
  $$("#ed .shead .ce").forEach(el => {
    el.oninput = () => { s[el.dataset.f] = el.textContent.trim(); if (PV === "start" || pvQ() === "start") renderPreview(); };
    el.onblur = () => { s[el.dataset.f] = el.textContent.trim(); save(); refreshSide(); };
    el.onkeydown = e => { if (e.key === "Enter" && el.tagName === "H1") { e.preventDefault(); el.blur(); } };
    el.onfocus = () => { if (PV !== "start") { PV = "start"; renderPreview(); } };
  });
  $$("#ed .shead [data-k]").forEach(c => c.onchange = () => { s[c.dataset.k] = c.checked; save(); refreshSide(); });
  $("#copyLink").onclick = () => { navigator.clipboard.writeText(link).then(() => toast("Link copied")); };
  $("#dupS").onclick = () => { const c = JSON.parse(JSON.stringify(s)); c.id = uid("s"); c.title = s.title + " (copy)"; const map = {}; c.questions.forEach(q => { map[q.id] = uid("q"); }); c.questions.forEach(q => { q.id = map[q.id]; if (q.parent) q.parent = map[q.parent]; }); SURVEYS.push(c); SV = c; FOCUS = null; pvReset(); save(); surveysTab(); };
  $("#delS").onclick = () => confirmBox(`Delete "${s.title}"? Its answers stay in the sheet.`, "Delete", () => { SURVEYS = SURVEYS.filter(x => x !== s); SV = SURVEYS[0] || null; FOCUS = null; pvReset(); save(); surveysTab(); });
}

function editor() {
  const s = SV; if (!s) { $("#ed").innerHTML = `<p class="muted">Make a survey to start.</p>`; return; }
  const f = focusId(), ord = order(), at = ord.indexOf(f), bigs = bigQs2(s);
  const head = `<div class="ed-h card">
      <button class="btn sm" id="edPrev" ${VIEW === "one" && at > 0 ? "" : "disabled"} title="Back one">‹</button>
      <b>${VIEW === "all" ? "All questions" : f === "start" ? "Start screen" : `Question ${at} of ${bigs.length}`}</b>
      <button class="btn sm" id="edNext" ${VIEW === "one" && at < ord.length - 1 ? "" : "disabled"} title="Next one">›</button>
      <span class="sp"></span>
      <div class="seg"><button data-view="one" class="${VIEW === "one" ? "on" : ""}">One at a time</button><button data-view="all" class="${VIEW === "all" ? "on" : ""}">All</button></div>
    </div>`;
  const how = `<p class="muted sm howto">Tap words to change them. Tap a question to see it in the preview. Tap its type button (or the dots) for more settings. Follow-ups only show when someone picks that answer.</p>`;
  let body;
  if (VIEW === "all") body = sheadHTML(s) + how + `<div class="kids big" data-parent="" data-when="">${bigs.map(q => qCard(q)).join("")}</div><button class="btn pri addbig" data-add-parent="" data-add-when="">+ Add a question</button>`;
  else if (f === "start") body = sheadHTML(s) + `<div class="row"><span class="sp"></span>${bigs.length ? `<button class="btn pri" id="edFirst">Go to question 1 ›</button>` : `<button class="btn pri addbig" data-add-parent="" data-add-when="">+ Add the first question</button>`}</div>`;
  else body = how + `<div class="kids big" data-parent="" data-when="">${qCard(qById(f))}</div>
      <div class="row"><button class="btn addbig" data-add-parent="" data-add-when="">+ Add a question after this one</button><span class="sp"></span>${at < ord.length - 1 ? `<button class="btn pri" id="edNext2">Next question ›</button>` : ""}</div>`;
  $("#ed").innerHTML = head + body;
  $("#edPrev").onclick = () => setFocus(ord[at - 1]);
  $("#edNext").onclick = () => setFocus(ord[at + 1]);
  if ($("#edNext2")) $("#edNext2").onclick = () => setFocus(ord[at + 1]);
  if ($("#edFirst")) $("#edFirst").onclick = () => setFocus(ord[1]);
  $$(".seg button").forEach(b => b.onclick = () => { VIEW = b.dataset.view; jset("view", VIEW); closeBox(); editor(); });
  wireShead(s);
  wireTree();
  outline();
  renderPreview();
}

function outline() {
  const el = $("#outline"); if (!el) return;
  const f = focusId(), bigs = bigQs2(SV);
  el.innerHTML = `<button class="oli start ${f === "start" ? "on" : ""}" data-f="start"><span class="oln">S</span><span class="olt"><b>Start screen</b><small>Title, intro, name</small></span></button>` +
    bigs.map((q, i) => { const n = descendants(q.id).length; return `<button class="oli ${f === q.id ? "on" : ""} ${q.hidden ? "hid" : ""}" data-f="${q.id}"><span class="oln">${i + 1}</span><span class="olt"><b>${esc(q.text)}</b><small>${esc((TYPES[q.type] || TYPES.text).name)}${n ? ` · ${n} follow-up${n > 1 ? "s" : ""}` : ""}${q.hidden ? " · hidden" : ""}</small></span></button>`; }).join("");
  $$(".oli", el).forEach(b => b.onclick = () => setFocus(b.dataset.f));
  window.Sortable && new Sortable(el, { draggable: ".oli:not(.start)", animation: 150, delay: 120, delayOnTouchOnly: true, onEnd: () => { reorderSlot($$(".oli:not(.start)", el).map(b => b.dataset.f)); editor(); } });
}

/* ---------- live preview: draws the question the way people see it ---------- */
function pvQ() { if (PV === "start" || (PV && qById(PV))) return PV; return focusId(); }
function tryType(q, t) {
  const c = JSON.parse(JSON.stringify(q)); c.type = t;
  if (t === "thisorthat") c.options = HAS_OPTIONS(q.type) && q.options.length >= 2 ? q.options.slice(0, 2) : q.type === "scale" ? q.options : blankQ(t).options;
  else if (LIST_TYPES.includes(t)) c.options = HAS_OPTIONS(q.type) ? q.options : blankQ(t).options;
  else if (t === "scale") c.options = q.type === "scale" ? q.options : blankQ("scale").options;
  else c.options = [];
  return typeDefaults(c);
}
function renderPreview(over, label) {
  const box = $("#pv"); if (!box) return;
  $("#pvBack").hidden = !PVBACK.length || !!over;
  const id = over ? over.id : pvQ();
  $$(".qc.pv").forEach(c => c.classList.remove("pv"));
  $$(".oli.pvon").forEach(c => c.classList.remove("pvon"));
  if (id === "start") {
    const s = SV;
    box.innerHTML = `<div class="card start"><h1>${esc(s.title)}</h1><p>${esc(s.intro || "")}</p>
      ${s.askName !== false ? `<label class="field">Your name<input disabled placeholder="First name is fine"></label>` : ""}
      ${s.askGroup ? `<label class="field">${esc(s.groupLabel || "Class, room or team")}<input disabled></label>` : ""}
      <div class="row"><button class="btn pri big" id="pvGo">Start</button></div>
      <p class="muted sm">${bigQs(s).length} questions. Your answers open up more questions about what you like.</p></div>`;
    const o = $('.oli[data-f="start"]'); if (o) o.classList.add("pvon");
    $("#pvGo").onclick = () => { const b = bigQs(SV)[0]; if (b) pvGo(b.id); };
    return;
  }
  const q = over || qById(id); if (!q) { box.innerHTML = ""; return; }
  const picks = PVPICK[q.id] || [], T = q.type, emo = emojisOn();
  let body = "";
  if (T === "thisorthat") {
    body = `<div class="tot">${q.options.slice(0, 2).map((o, k) => `<button class="tcard ${k ? "b" : "a"} ${picks.includes(o.id) ? "sel" : ""}" data-o="${o.id}">${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}${o.emoji && emo ? `<i class="em">${esc(o.emoji)}</i>` : ""}<span>${esc(o.label)}</span></button>`).join(`<span class="or">or</span>`)}</div>
      ${q.both ? `<div class="row center"><button class="btn ${picks.includes("both") ? "sel" : ""}" data-o="both">Both</button><button class="btn ${picks.includes("neither") ? "sel" : ""}" data-o="neither">Neither</button></div>` : ""}`;
  } else if (T === "choose" || T === "multi") {
    body = `<div class="chips">${q.options.map(o => `<button class="chip ${picks.includes(o.id) ? "sel" : ""}" data-o="${o.id}">${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}${o.emoji && emo ? `<i class="em">${esc(o.emoji)}</i>` : ""}${esc(o.label)}</button>`).join("")}</div>
      ${q.other !== false ? `<label class="field">Something else?<input disabled placeholder="Type it here"></label>` : ""}`;
  } else if (T === "scale") {
    body = `<div class="scale"><div class="scale-l"><span>${esc((q.options[0] || {}).label || "")}</span><span>${esc((q.options[1] || {}).label || "")}</span></div><div class="scale-b">${[1, 2, 3, 4, 5].map(n => `<button class="sb ${picks.includes("s" + n) ? "sel" : ""}" data-o="s${n}">${n}</button>`).join("")}</div></div>`;
  } else if (NEW_TYPES.includes(T)) body = newTypeBody(q, PVANS[q.id] || {});
  else if (T === "text") body = `<input class="big-in" disabled placeholder="Type your answer">`;
  else if (T === "longtext") body = `<textarea class="big-in" rows="4" disabled placeholder="Type your answer"></textarea>`;
  const e = q.extras || {};
  if (T === "photos" || e.photo) body += `<div class="ph">${T !== "photos" ? `<p class="muted sm">Add a picture (optional)</p>` : ""}<div class="ph-grid"><div class="ph-add">+ Add photos</div></div></div>`;
  if (T === "links" || e.link) body += `<div class="lk">${T !== "links" ? `<p class="muted sm">Add a link (optional)</p>` : ""}<div class="lk-add"><input disabled placeholder="Paste a link"><button class="btn sm" disabled>Add</button></div></div>`;
  if (e.note && T !== "longtext") body += `<label class="field">Anything to add?<textarea rows="2" disabled></textarea></label>`;
  const bigs = bigQs(SV), top = topOf(qById(q.id) || q), bi = bigs.findIndex(b => top && b.id === top.id);
  const topIdOf = x => { const t = topOf(qById(x)); return t && t.id; };
  const pvDone = top ? [...new Set(PVBACK.filter(x => x !== "start" && x !== q.id && topIdOf(x) === top.id))].length : 0;
  const pvAhead = over ? 0 : nextFollowUps(q).length;
  const prog = progressHTML(SV, qById(q.id) || q, pvDone, pvAhead);
  const hiddenNote = (qById(q.id) || q).hidden || (top && top.hidden) ? `<p class="pv-try">Hidden: people won't see this one.</p>` : "";
  box.innerHTML = `${label ? `<p class="pv-try">${esc(label)}</p>` : ""}${hiddenNote}${prog}<div class="card q"><h2>${esc(q.text)}</h2>${q.help ? `<p class="muted">${esc(q.help)}</p>` : ""}${body}</div>${over ? "" : nextStrip(q)}`;
  if (over) return;
  const card = $(`.qc[data-q="${q.id}"]`); if (card) card.classList.add("pv");
  const o = top && $(`.oli[data-f="${top.id}"]`); if (o) o.classList.add("pvon");
  $$("#pv [data-o]").forEach(b => b.onclick = () => {
    const v = b.dataset.o; let p = PVPICK[q.id] || [];
    if (T === "multi") p = p.includes(v) ? p.filter(x => x !== v) : p.concat(v); else p = [v];
    PVPICK[q.id] = p; renderPreview();
  });
  $$("#pv [data-act]").forEach(b => b.onclick = () => { const a = newTypeTap(q, PVANS[q.id] || (PVANS[q.id] = {}), b); PVPICK[q.id] = a.picked; renderPreview(); });
  const ni = $("#pv #numIn"); if (ni) ni.oninput = () => { const a = PVANS[q.id] || (PVANS[q.id] = {}); a.num = ni.value; };
  $$("#pv [data-go]").forEach(b => b.onclick = () => pvGo(b.dataset.go));
}
function nextFollowUps(q) {
  const picks = PVPICK[q.id] || [], isNew = NEW_TYPES.includes(q.type) && q.type !== "number";
  const needsPick = HAS_OPTIONS(q.type) || q.type === "scale" || isNew;
  const answered = isNew ? answeredAny(q, PVANS[q.id]) : picks.length > 0 || !needsPick;
  return SV.questions.filter(x => !x.hidden && x.parent === q.id && (x.when === "*" ? answered : picks.includes(x.when)));
}
function nextStrip(q) {
  const picks = PVPICK[q.id] || [];
  const isNew = NEW_TYPES.includes(q.type) && q.type !== "number";
  const needsPick = HAS_OPTIONS(q.type) || q.type === "scale" || isNew;
  const answered = isNew ? answeredAny(q, PVANS[q.id]) : picks.length > 0 || !needsPick;
  const fu = SV.questions.filter(x => !x.hidden && x.parent === q.id && (x.when === "*" ? answered : picks.includes(x.when)));
  // after this one's follow-ups: the next big question
  const top = topOf(q), bigs = bigQs(SV), nb = bigs[bigs.findIndex(b => top && b.id === top.id) + 1];
  const items = fu.map(x => `<button class="pv-next fu" data-go="${x.id}"><small>Follow-up</small>${esc(x.text)}</button>`);
  if (!q.parent || !fu.length) items.push(nb ? `<button class="pv-next" data-go="${nb.id}"><small>${fu.length ? "Then question " : "Next: question "}${bigs.indexOf(nb) + 1}</small>${esc(nb.text)}</button>` : `<div class="pv-next end"><small>Then</small>They're done and see their About Me page.</div>`);
  return `<div class="pv-strip">${needsPick && !answered ? `<p class="muted sm">Tap an answer above to see where it leads.</p>` : ""}<p class="lab">Next they see</p>${items.join("")}</div>`;
}
function pvGo(id) {
  PVBACK.push(pvQ()); PV = id;
  const t = topOf(qById(id));
  if (VIEW === "one" && t && t.id !== FOCUS) { FOCUS = t.id; jset("focus:" + SV.id, t.id); closeBox(); editor(); }
  else renderPreview();
  const c = $(`.qc[data-q="${id}"]`); if (c) c.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function refreshSide() { const b = $(`.slist[data-id="${CSS.escape(SV.id)}"]`); if (b) { b.querySelector("b").textContent = SV.title; b.querySelector("small").textContent = (SV.audience || "") + (SV.active === false ? " · off" : ""); b.classList.toggle("off", SV.active === false); } }
function bigQs2(s) { return s.questions.filter(q => !q.parent); }
function kidsOf(q, when) { return SV.questions.filter(x => x.parent === q.id && x.when === when); }

function qCard(q) {
  const t = TYPES[q.type] || TYPES.text;
  const opts = HAS_OPTIONS(q.type);
  const branches = [];
  if (opts) q.options.forEach(o => branches.push({ when: o.id, label: branchLabel(q, o) }));
  if (q.type === "thisorthat" && q.both) { branches.push({ when: "both", label: "If they pick “Both”" }); branches.push({ when: "neither", label: "If they pick “Neither”" }); }
  branches.push({ when: "*", label: opts ? "After any answer" : "After they answer" });
  return `<div class="qc ${q.hidden ? "hid" : ""} ${q.parent ? "" : "isbig"} ${SEL === q.id ? "sel" : ""}" data-q="${q.id}">
    <div class="qh">
      <span class="grip" title="Drag to move">⋮⋮</span>
      <button class="tpill" data-edit="${q.id}">${esc(t.name)}</button>
      ${q.parent ? "" : `<span class="bigtag">Question ${bigQs2(SV).indexOf(q) + 1}</span>`}
      <span class="sp"></span>
      <button class="mini" data-hide="${q.id}" title="${q.hidden ? "Show" : "Hide"}">${q.hidden ? "Show" : "Hide"}</button>
      <button class="mini" data-edit="${q.id}" title="More settings">•••</button>
      <button class="mini x" data-del="${q.id}" title="Remove">×</button>
    </div>
    <div class="qt ce" contenteditable="true" data-qt="${q.id}">${esc(q.text)}</div>
    ${q.help ? `<div class="qhelp ce muted" contenteditable="true" data-qhelp="${q.id}">${esc(q.help)}</div>` : ""}
    ${opts ? `<div class="opts" data-opts="${q.id}">${q.options.map(o => `<span class="ochip" data-o="${o.id}">${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}${o.emoji && emojisOn() ? `<i>${esc(o.emoji)}</i>` : ""}<span class="ce" contenteditable="true" data-ol="${q.id}|${o.id}">${esc(o.label)}</span>${q.type === "thisorthat" ? "" : `<button class="ox" data-odel="${q.id}|${o.id}" title="Remove">×</button>`}</span>`).join("")}${q.type === "thisorthat" ? "" : `<button class="ochip add" data-oadd="${q.id}">+ choice</button>`}</div>` : ""}
    ${q.type === "scale" ? `<div class="opts scl"><span class="ochip"><span class="ce" contenteditable="true" data-ol="${q.id}|${q.options[0].id}">${esc(q.options[0].label)}</span></span><span class="muted">1 to 5</span><span class="ochip"><span class="ce" contenteditable="true" data-ol="${q.id}|${q.options[1].id}">${esc(q.options[1].label)}</span></span></div>` : ""}
    ${extrasLine(q)}
    <div class="branches">${branches.map(b => { const ks = kidsOf(q, b.when); return `<div class="br ${ks.length ? "has" : ""}"><div class="br-h"><span>${esc(b.label)}</span><button class="link" data-add-parent="${q.id}" data-add-when="${b.when}">+ follow-up</button></div><div class="kids" data-parent="${q.id}" data-when="${b.when}">${ks.map(k => qCard(k)).join("")}</div></div>`; }).join("")}</div>
  </div>`;
}
function extrasLine(q) {
  const det = q.type === "rank" ? `They rank their top ${Math.min(q.rankMax || 3, q.options.length)}.` : q.type === "rateeach" ? `1 = ${(q.ends || [])[0] || ""}, 5 = ${(q.ends || [])[1] || ""}.` : q.type === "sort" ? `Sorted into: ${(q.buckets || []).join(" · ")}.` : q.type === "number" && q.unit ? `Shows “${q.unit}” after the number.` : "";
  return (det ? `<p class="muted sm xl">${esc(det)}</p>` : "") + extrasLine0(q);
}
function extrasLine0(q) {
  const e = q.extras || {}; const on = [e.note && "a note", e.photo && "photos", e.link && "links"].filter(Boolean);
  const more = [q.type === "thisorthat" && q.both ? "Both / Neither buttons" : ""].filter(Boolean);
  return on.length || more.length ? `<p class="muted sm xl">${on.length ? "They can also add " + on.join(", ") + "." : ""} ${more.join(" ")}</p>` : "";
}

function wireTree() {
  const ed = $("#ed");
  const live = (q, fn) => { fn(q); if (pvQ() === q.id) renderPreview(); else { PV = q.id; renderPreview(); } };
  $$("[data-qt]", ed).forEach(el => { el.oninput = () => live(qById(el.dataset.qt), q => q.text = el.textContent.trim()); });
  $$("[data-qhelp]", ed).forEach(el => { el.oninput = () => live(qById(el.dataset.qhelp), q => q.help = el.textContent.trim()); });
  $$("[data-ol]", ed).forEach(el => { el.oninput = () => { const [qid, oid] = el.dataset.ol.split("|"); live(qById(qid), q => q.options.find(x => x.id === oid).label = el.textContent.trim()); }; });
  // tap a question card to show it in the preview
  $$(".qc", ed).forEach(c => c.addEventListener("click", e => { if (e.target.closest(".qc") !== c || e.target.closest(".link,[data-del],[data-hide]")) return; if (PV !== c.dataset.q) { PV = c.dataset.q; renderPreview(); } }));
  $$("[data-qt]", ed).forEach(el => { el.onblur = () => { const q = qById(el.dataset.qt); q.text = el.textContent.trim() || "Question"; save(); }; el.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); el.blur(); } }; });
  $$("[data-qhelp]", ed).forEach(el => { el.onblur = () => { qById(el.dataset.qhelp).help = el.textContent.trim(); save(); }; });
  $$("[data-ol]", ed).forEach(el => { el.onblur = () => { const [qid, oid] = el.dataset.ol.split("|"); const o = qById(qid).options.find(x => x.id === oid); o.label = el.textContent.trim() || "Choice"; save(); $$(`.br-h span`).length && redrawSoon(); }; el.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); el.blur(); } }; });
  $$("[data-odel]", ed).forEach(b => b.onclick = () => { const [qid, oid] = b.dataset.odel.split("|"); const q = qById(qid); const kids = SV.questions.filter(x => x.parent === qid && x.when === oid); const go = () => { q.options = q.options.filter(x => x.id !== oid); kids.forEach(k => removeQ(k.id)); save(); editor(); }; kids.length ? confirmBox(`That choice has ${kids.length} follow-up${kids.length > 1 ? "s" : ""}. Remove them too?`, "Remove", go) : go(); });
  $$("[data-oadd]", ed).forEach(b => b.onclick = () => { const q = qById(b.dataset.oadd); const o = { id: uid("o"), label: "New choice" }; q.options.push(o); save(); editor(); const el = $(`[data-ol="${q.id}|${o.id}"]`); if (el) { el.focus(); document.execCommand("selectAll", false, null); } });
  $$("[data-add-parent]").forEach(b => b.onclick = () => addQ(b.dataset.addParent, b.dataset.addWhen));
  $$("[data-del]", ed).forEach(b => b.onclick = () => { const q = qById(b.dataset.del); const n = descendants(q.id).length; confirmBox(n ? `Remove this question and its ${n} follow-up${n > 1 ? "s" : ""}?` : "Remove this question?", "Remove", () => { removeQ(q.id); save(); closeBox(); editor(); }); });
  $$("[data-hide]", ed).forEach(b => b.onclick = () => { const q = qById(b.dataset.hide); q.hidden = !q.hidden; save(); editor(); });
  $$("[data-edit]", ed).forEach(b => b.onclick = e => { e.stopPropagation(); openBox(b.dataset.edit, b); });
  // drag to reorder: questions inside the same spot, choices inside the same question
  $$(".kids", ed).forEach(k => window.Sortable && new Sortable(k, { group: "k" + k.dataset.parent + k.dataset.when, handle: ".qh", filter: "button", preventOnFilter: false, animation: 150, delay: 120, delayOnTouchOnly: true, onEnd: () => reorderSlot($$(":scope > .qc", k).map(c => c.dataset.q)) }));
  $$(".opts[data-opts]", ed).forEach(k => window.Sortable && new Sortable(k, { draggable: ".ochip:not(.add)", filter: ".ce,.ox", preventOnFilter: false, animation: 150, delay: 120, delayOnTouchOnly: true, onEnd: () => { const q = qById(k.dataset.opts); const ids = $$(".ochip[data-o]", k).map(c => c.dataset.o); q.options.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); save(); editor(); } }));
}
let rdT = null; function redrawSoon() { clearTimeout(rdT); rdT = setTimeout(() => { if (!document.activeElement || !document.activeElement.isContentEditable) editor(); }, 250); }
function qById(id) { return SV.questions.find(q => q.id === id); }
function descendants(id) { const out = []; const walk = p => SV.questions.filter(x => x.parent === p).forEach(x => { out.push(x); walk(x.id); }); walk(id); return out; }
function removeQ(id) { const gone = new Set([id, ...descendants(id).map(x => x.id)]); SV.questions = SV.questions.filter(q => !gone.has(q.id)); if (gone.has(SEL)) SEL = null; }
function reorderSlot(ids) { const slots = SV.questions.map((q, i) => ids.includes(q.id) ? i : -1).filter(i => i >= 0); const byId = Object.fromEntries(SV.questions.map(q => [q.id, q])); ids.forEach((id, k) => { SV.questions[slots[k]] = byId[id]; }); save(); }
function addQ(parent, when) {
  const q = blankQ(parent ? "choose" : "thisorthat", parent, parent ? when : "");
  q.text = parent ? "Follow-up question" : "This or that?";
  // put it after the last question in that spot (or after its parent)
  const sibs = SV.questions.filter(x => x.parent === parent && (parent ? x.when === when : true));
  const after = sibs.length ? sibs[sibs.length - 1] : (parent ? qById(parent) : null);
  let idx = after ? SV.questions.indexOf(after) + 1 + (sibs.length ? descendants(after.id).length : 0) : SV.questions.length;
  const f = focusId();
  if (!parent && VIEW === "one" && f !== "start") { const blk = [qById(f), ...descendants(f)]; idx = Math.max(...blk.map(x => SV.questions.indexOf(x))) + 1; }
  if (!parent && VIEW === "one" && f === "start") idx = SV.questions.findIndex(x => !x.parent) < 0 ? SV.questions.length : SV.questions.findIndex(x => !x.parent);
  SV.questions.splice(idx, 0, q); SEL = q.id; PV = q.id;
  if (!parent) { FOCUS = q.id; jset("focus:" + SV.id, q.id); }
  save(); editor();
  const el = $(`[data-qt="${q.id}"]`); if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.focus(); document.execCommand("selectAll", false, null); }
  openBox(q.id, el);
}

/* ---------- floating edit box (one at a time, drag it, shrink it, tap off to close) ---------- */
function openBox(id, anchor) {
  const q = qById(id); if (!q) return; SEL = id; if (PV !== id) { PV = id; renderPreview(); }
  $$(".qc.sel").forEach(c => c.classList.remove("sel")); const card = $(`.qc[data-q="${id}"]`); if (card) card.classList.add("sel");
  const box = $("#box"); box.hidden = false;
  const e = q.extras || (q.extras = { note: false, photo: false, link: false });
  const parents = SV.questions.filter(x => x.id !== q.id && !descendants(q.id).some(d => d.id === x.id));
  const spots = [`<option value="|">Make it its own numbered question</option>`].concat(parents.flatMap(p => { const list = (HAS_OPTIONS(p.type) ? p.options.map(o => [o.id, "picks “" + o.label + "”"]) : []).concat([["*", "any answer"]]); return list.map(([w, l]) => `<option value="${p.id}|${w}" ${q.parent === p.id && q.when === w ? "selected" : ""}>After “${esc(p.text.slice(0, 40))}” → ${esc(l)}</option>`); }));
  box.innerHTML = `<div class="fb-h"><b>Question settings</b><span class="sp"></span><button class="mini" id="fbMin" title="Shrink">–</button><button class="mini" id="fbX" title="Close">×</button></div>
  <div class="fb-b">
    <p class="lab">Type</p>
    <div class="tgrid">${Object.entries(TYPES).map(([k, t]) => `<button class="tbtn ${q.type === k ? "on" : ""}" data-type="${k}"><b>${t.name}</b><small>${t.hint}</small></button>`).join("")}</div>
    <label class="field">Helper line (optional)<input id="fbHelp" value="${esc(q.help || "")}" placeholder="Shows under the question"></label>
    ${q.type === "thisorthat" ? `<label class="tog"><input type="checkbox" id="fbBoth" ${q.both ? "checked" : ""}><span>Add Both and Neither buttons</span></label>` : ""}
    ${q.type === "choose" || q.type === "multi" ? `<label class="tog"><input type="checkbox" id="fbOther" ${q.other !== false ? "checked" : ""}><span>Show a "Something else?" box</span></label>` : ""}
    ${q.type === "rank" ? `<label class="field">How many they put in order<select id="fbRank">${[2, 3, 4, 5].filter(n => n <= Math.max(2, q.options.length)).map(n => `<option ${Math.min(q.rankMax || 3, q.options.length) === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>` : ""}
    ${q.type === "rateeach" ? `<p class="lab">Words at each end</p><div class="row"><input class="fb-in" data-end="0" value="${esc((q.ends || [])[0] || "")}" placeholder="1 means…"><input class="fb-in" data-end="1" value="${esc((q.ends || [])[1] || "")}" placeholder="5 means…"></div>` : ""}
    ${q.type === "sort" ? `<p class="lab">The three groups</p><div class="row">${(q.buckets || []).map((b, k) => `<input class="fb-in" data-bk="${k}" value="${esc(b)}">`).join("")}</div><p class="muted sm">Follow-ups go with the first group.</p>` : ""}
    ${q.type === "number" ? `<label class="field">Word after the number (optional)<input id="fbUnit" value="${esc(q.unit || "")}" placeholder="like pets, siblings, hours"></label>` : ""}
    <p class="lab">They can also add</p>
    <div class="row wrapr">${q.type !== "longtext" ? `<label class="tog"><input type="checkbox" data-x="note" ${e.note ? "checked" : ""}><span>A note</span></label>` : ""}${q.type !== "photos" ? `<label class="tog"><input type="checkbox" data-x="photo" ${e.photo ? "checked" : ""}><span>Photos</span></label>` : ""}${q.type !== "links" ? `<label class="tog"><input type="checkbox" data-x="link" ${e.link ? "checked" : ""}><span>Links or videos</span></label>` : ""}</div>
    ${HAS_OPTIONS(q.type) ? `<p class="lab">Pictures on choices (optional)</p>${q.options.map(o => `<div class="oimg"><span>${esc(o.label)}</span>${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}<input data-oimg="${o.id}" value="${esc(o.img || "")}" placeholder="Paste a picture link">${apiUrl() && PIN ? `<label class="btn sm">Upload<input type="file" accept="image/*" hidden data-oup="${o.id}"></label>` : ""}${emojisOn() ? `<input class="em" data-oem="${o.id}" value="${esc(o.emoji || "")}" placeholder="Emoji" maxlength="4">` : ""}</div>`).join("")}` : ""}
    <label class="field">Where it shows up<select id="fbMove">${spots.join("")}</select></label>
    <div class="row"><button class="btn sm" id="fbDup">Duplicate</button><button class="btn sm" id="fbHide">${q.hidden ? "Show it" : "Hide it"}</button><span class="sp"></span><button class="btn sm bad" id="fbDel">Remove</button></div>
  </div>`;
  placeBox(anchor);
  const done = () => { save(); editor(); openBox(id, $(`.qc[data-q="${id}"] .tpill`)); };
  $$(".tbtn", box).forEach(b => { b.onclick = () => { changeType(q, b.dataset.type); done(); };
    b.onmouseenter = () => { if (b.dataset.type !== q.type) renderPreview(tryType(q, b.dataset.type), "Trying “" + TYPES[b.dataset.type].name + "”. Click it to use it."); };
    b.onmouseleave = () => renderPreview(); });
  $("#fbHelp").onchange = ev => { q.help = ev.target.value.trim(); done(); };
  if ($("#fbBoth")) $("#fbBoth").onchange = ev => { q.both = ev.target.checked; done(); };
  if ($("#fbRank")) $("#fbRank").onchange = ev => { q.rankMax = +ev.target.value; PVANS[q.id] = {}; done(); };
  $$("[data-end]", box).forEach(i => i.onchange = () => { q.ends[+i.dataset.end] = i.value.trim() || (i.dataset.end === "0" ? "Not at all" : "A lot"); done(); });
  $$("[data-bk]", box).forEach(i => i.onchange = () => { q.buckets[+i.dataset.bk] = i.value.trim() || ["Love it", "It's OK", "Not for me"][+i.dataset.bk]; done(); });
  if ($("#fbUnit")) $("#fbUnit").onchange = ev => { q.unit = ev.target.value.trim(); done(); };
  if ($("#fbOther")) $("#fbOther").onchange = ev => { q.other = ev.target.checked; save(); };
  $$("[data-x]", box).forEach(c => c.onchange = () => { e[c.dataset.x] = c.checked; done(); });
  $$("[data-oimg]", box).forEach(i => i.onchange = () => { q.options.find(o => o.id === i.dataset.oimg).img = i.value.trim(); done(); });
  $$("[data-oem]", box).forEach(i => i.onchange = () => { q.options.find(o => o.id === i.dataset.oem).emoji = i.value.trim(); done(); });
  $$("[data-oup]", box).forEach(i => i.onchange = async () => { const f = i.files[0]; if (!f) return; toast("Uploading…"); try { const data = await shrinkImage(f, 900); const j = await apiPost({ action: "choicePic", key: PIN, file: f.name, data }); if (j.ok) { q.options.find(o => o.id === i.dataset.oup).img = j.thumb || j.url; done(); } else toast("Couldn't upload"); } catch (er) { toast("Couldn't upload"); } });
  $("#fbMove").onchange = ev => { const [p, w] = ev.target.value.split("|"); moveQ(q, p, w); done(); };
  $("#fbDup").onclick = () => { const c = JSON.parse(JSON.stringify(q)); c.id = uid("q"); c.options.forEach(o => o.id = uid("o")); c.text += " (copy)"; SV.questions.splice(SV.questions.indexOf(q) + 1 + descendants(q.id).length, 0, c); SEL = c.id; save(); editor(); openBox(c.id, $(`.qc[data-q="${c.id}"] .tpill`)); };
  $("#fbHide").onclick = () => { q.hidden = !q.hidden; done(); };
  $("#fbDel").onclick = () => { const n = descendants(q.id).length; confirmBox(n ? `Remove this question and its ${n} follow-up${n > 1 ? "s" : ""}?` : "Remove this question?", "Remove", () => { removeQ(q.id); save(); closeBox(); editor(); }); };
  $("#fbX").onclick = closeBox;
  $("#fbMin").onclick = () => box.classList.toggle("min");
  dragBox(box, $(".fb-h", box));
}
function placeBox(anchor) {
  const box = $("#box"); if (window.innerWidth < 760) { box.style.left = ""; box.style.top = ""; box.classList.add("dock"); return; }
  box.classList.remove("dock");
  if (box.dataset.moved) return;
  const r = anchor ? anchor.getBoundingClientRect() : { right: window.innerWidth / 2, top: 120 };
  const w = 360; let x = Math.min(window.innerWidth - w - 16, r.right + 24);
  const pv = $("#pvcol"); if (pv && pv.offsetParent && pv.getBoundingClientRect().top < window.innerHeight) { const L = pv.getBoundingClientRect().left; if (L > w + 40 && x + w > L - 12) x = L - w - 12; }
  if (x < 16) x = 16;
  box.style.left = x + "px"; box.style.top = Math.max(70, Math.min(window.innerHeight - 420, r.top)) + "px";
}
function dragBox(box, handle) {
  handle.onpointerdown = e => { if (e.target.closest("button") || box.classList.contains("dock")) return; const sx = e.clientX - box.offsetLeft, sy = e.clientY - box.offsetTop; handle.setPointerCapture(e.pointerId);
    handle.onpointermove = m => { box.style.left = (m.clientX - sx) + "px"; box.style.top = (m.clientY - sy) + "px"; box.dataset.moved = 1; };
    handle.onpointerup = () => { handle.onpointermove = null; }; };
}
function closeBox() { const b = $("#box"); if (b) { b.hidden = true; b.innerHTML = ""; } SEL = null; $$(".qc.sel").forEach(c => c.classList.remove("sel")); }
document.addEventListener("pointerdown", e => { const b = $("#box"); if (!b || b.hidden) return; if (e.target.closest("#box, .qc, #modal, #pvcol")) return; closeBox(); });

function changeType(q, t) {
  const old = q.type, had = HAS_OPTIONS(old) || old === "scale";
  q.type = t;
  if (t === "thisorthat") {
    if (had && q.options.length >= 2 && HAS_OPTIONS(old)) { q.options.slice(2).forEach(o => SV.questions.filter(x => x.parent === q.id && x.when === o.id).forEach(x => x.when = "*")); q.options = q.options.slice(0, 2); }
    else if (had && q.options.length >= 2) { /* from a scale: keep the two end labels */ }
    else q.options = [{ id: uid("o"), label: "This" }, { id: uid("o"), label: "That" }];
  }
  else if (LIST_TYPES.includes(t)) { if (!HAS_OPTIONS(old) || !q.options.length) q.options = blankQ(t).options; }
  else if (t === "scale") { q.options = [{ id: uid("o"), label: "Not at all" }, { id: uid("o"), label: "A lot" }]; }
  if (!HAS_OPTIONS(t)) { SV.questions.filter(x => x.parent === q.id && x.when !== "*").forEach(x => x.when = "*"); if (t !== "scale") q.options = []; }
  typeDefaults(q); delete PVANS[q.id]; delete PVPICK[q.id];
}
function moveQ(q, parent, when) {
  const block = [q, ...descendants(q.id)];
  SV.questions = SV.questions.filter(x => !block.includes(x));
  q.parent = parent || ""; q.when = parent ? when : "";
  const sibs = SV.questions.filter(x => x.parent === q.parent && (parent ? x.when === q.when : true));
  const after = sibs.length ? sibs[sibs.length - 1] : (parent ? SV.questions.find(x => x.id === parent) : null);
  const idx = after ? SV.questions.indexOf(after) + 1 + (sibs.length ? descendants(after.id).length : 0) : SV.questions.length;
  SV.questions.splice(idx, 0, ...block);
}

/* ---------- small pop-up ---------- */
function confirmBox(msg, yes, fn) {
  const m = $("#modal"); m.hidden = false;
  m.innerHTML = `<div class="mcard"><p>${esc(msg)}</p><div class="row"><span class="sp"></span><button class="btn" id="mNo">Cancel</button><button class="btn pri bad" id="mYes">${esc(yes)}</button></div></div>`;
  $("#mNo").onclick = () => m.hidden = true; $("#mYes").onclick = () => { m.hidden = true; fn(); };
}
function showModal(html) { const m = $("#modal"); m.hidden = false; m.innerHTML = `<div class="mcard wide"><button class="mini x mclose" id="mX">×</button>${html}</div>`; $("#mX").onclick = () => m.hidden = true; m.onclick = e => { if (e.target === m) m.hidden = true; }; }

/* ---------- Responses tab ---------- */
let RESP = null, RFILTER = "";
async function responsesTab() {
  $("#app").innerHTML = `<div class="card center"><p class="muted">Loading answers…</p></div>`;
  RESP = jget("responses", []);
  let from = "this device";
  if (apiUrl() && PIN) { try { const j = await apiPost({ action: "responses", key: PIN }); if (j.ok) { RESP = j.responses; from = "the sheet"; } } catch (e) {} }
  drawResp(from);
}
function drawResp(from) {
  const list = RESP.filter(r => !RFILTER || r.survey === RFILTER);
  const sv = id => SURVEYS.find(s => s.id === id);
  $("#app").innerHTML = `<div class="card">
    <div class="row wrapr"><h2 style="margin:0">Responses</h2><span class="muted sm">from ${from}</span><span class="sp"></span>
    <select id="rf"><option value="">All surveys</option>${SURVEYS.map(s => `<option value="${esc(s.id)}" ${RFILTER === s.id ? "selected" : ""}>${esc(s.title)}</option>`).join("")}</select>
    <button class="btn sm" id="rSum">Results</button><button class="btn sm" id="rCsv">Download CSV</button></div>
    ${list.length ? `<table class="rt"><thead><tr><th>Name</th><th>Survey</th><th>Group</th><th>Started</th><th>Status</th><th></th></tr></thead><tbody>${list.map(r => `<tr data-r="${esc(r.id)}"><td><b>${esc(r.name || "(no name)")}</b></td><td>${esc((sv(r.survey) || {}).title || r.surveyTitle || r.survey)}</td><td>${esc(r.group || "")}</td><td>${esc(new Date(r.started).toLocaleDateString())}</td><td>${r.finished ? "Finished" : "Partway"}</td><td><button class="btn sm" data-open="${esc(r.id)}">Open</button></td></tr>`).join("")}</tbody></table>` : `<p class="muted">No answers yet. Share a survey's link from the Surveys tab.</p>`}
  </div>`;
  $("#rf").onchange = e => { RFILTER = e.target.value; drawResp(from); };
  $$("[data-open]").forEach(b => b.onclick = () => openResp(RESP.find(r => r.id === b.dataset.open)));
  $("#rCsv").onclick = () => csv(list);
  $("#rSum").onclick = () => results(list);
}
function openResp(r) {
  const s = SURVEYS.find(x => x.id === r.survey);
  if (!s) return showModal(`<p>This survey was deleted, so the page can't be drawn. The answers are still in the sheet.</p>`);
  showModal(`<h2>${esc(r.name || "(no name)")}</h2><p class="muted">${esc(s.title)}${r.group ? " · " + esc(r.group) : ""} · ${esc(new Date(r.started).toLocaleString())}</p>${aboutMe(s, r)}
  <div class="row"><button class="btn" onclick="window.print()">Print</button><span class="sp"></span><button class="btn bad" id="rDel">Delete these answers</button></div>`);
  $("#rDel").onclick = () => confirmBox(`Delete ${r.name || "these"}'s answers? This can't be undone.`, "Delete", async () => {
    RESP = RESP.filter(x => x.id !== r.id); jset("responses", jget("responses", []).filter(x => x.id !== r.id));
    if (apiUrl() && PIN) { try { await apiPost({ action: "deleteResponse", key: PIN, id: r.id }); } catch (e) {} }
    $("#modal").hidden = true; drawResp(apiUrl() ? "the sheet" : "this device");
  });
}
function results(list) {
  const groups = SURVEYS.filter(s => !RFILTER || s.id === RFILTER).map(s => {
    const rs = list.filter(r => r.survey === s.id); if (!rs.length) return "";
    return `<h3>${esc(s.title)} <span class="muted sm">(${rs.length})</span></h3>` + s.questions.filter(q => HAS_OPTIONS(q.type) || q.type === "scale").map(q => {
      const counts = {}; let n = 0;
      rs.forEach(r => { const a = (r.answers || {})[q.id]; if (!a || a.skipped) return; n++; (a.picked || []).forEach(p => counts[p] = (counts[p] || 0) + 1); if (a.scale) counts["s" + a.scale] = (counts["s" + a.scale] || 0) + 1; });
      if (!n) return "";
      const items = q.type === "scale" ? [1, 2, 3, 4, 5].map(k => [String(k), counts["s" + k] || 0]) : q.options.map(o => [o.label, counts[o.id] || 0]).concat(q.both ? [["Both", counts.both || 0], ["Neither", counts.neither || 0]] : []);
      const cap = { rank: " · bars = times put #1", rateeach: " · bars = rated 4 or 5", sort: " · bars = put in “" + ((q.buckets || [])[0] || "") + "”", mostleast: " · bars = picked as most" }[q.type] || "";
      return `<div class="res"><p><b>${esc(q.text)}</b> <span class="muted sm">${n} answered${esc(cap)}</span></p>${items.map(([l, c]) => `<div class="bar"><span>${esc(l)}</span><i style="width:${Math.round(100 * c / n)}%"></i><b>${c}</b></div>`).join("")}</div>`;
    }).join("");
  }).join("");
  showModal(`<h2>Results</h2>${groups || `<p class="muted">No answers to count yet.</p>`}`);
}
function csv(list) {
  const rows = [["Name", "Group", "Survey", "Started", "Finished", "Question", "Answer", "Photos", "Links", "Note"]];
  list.forEach(r => { const s = SURVEYS.find(x => x.id === r.survey); (r.path || []).forEach(id => { const q = s && s.questions.find(x => x.id === id); const a = (r.answers || {})[id]; if (!q || !a || a.skipped) return; rows.push([r.name, r.group, s.title, r.started, r.finished, q.text, answerWords(q, Object.assign({}, a, { note: "" })), (a.photos || []).map(p => p.url && !p.url.startsWith("data:") ? p.url : "").join(" "), (a.links || []).map(l => l.url).join(" "), a.note || ""]); }); });
  const txt = rows.map(r => r.map(c => `"${String(c == null ? "" : c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv" })); a.download = "get-to-know-me-answers.csv"; a.click();
}

/* ---------- Settings tab ---------- */
function settingsTab() {
  const live = CFG.api || "";
  $("#app").innerHTML = `<div class="card">
    <h2>This copy</h2>
    <p><b>${esc(CFG.title || "Get to Know Me")}</b> · ${CFG.copy === "main" || !CFG.copy ? "Main (the original)" : "Copy " + esc(CFG.copy)}${CFG.org ? " · " + esc(CFG.org) : ""}</p>
    <h2>Google Sheet</h2>
    <p>${apiUrl() ? `<span class="ok">Connected.</span> Surveys and answers save to the sheet, so your phone and computer match.` : `<span class="bad">Not connected.</span> Surveys and answers are saved on this device only.`}</p>
    ${jget("apiOverride", "") ? `<p class="muted sm">This device is using a test link instead of the site's link. <a href="#" id="clrOv">Go back to the site's link</a></p>` : ""}
    <label class="field">Sheet link for this device (the Apps Script web app link)<input id="ovIn" value="${esc(jget("apiOverride", "") || "")}" placeholder="${esc(live || "https://script.google.com/macros/s/…/exec")}"></label>
    <div class="row"><button class="btn" id="ovSave">Use this link</button>${PIN ? `<button class="btn ghost" id="forget">Forget the PIN on this device</button>` : ""}</div>
    ${!apiUrl() ? `<button class="btn pri" id="howto">Show me how to connect a sheet</button>` : ""}
    <h2>Look</h2>
    <label class="tog"><input type="checkbox" id="emo" ${emojisOn() ? "checked" : ""}><span>Let choices show emojis (off by default)</span></label>
    <h2>Backups</h2>
    <div class="row"><button class="btn" id="bk">Save a copy of all surveys</button><label class="btn">Load a copy<input type="file" accept=".json" id="ld" hidden></label><button class="btn ghost" id="starter">Add the starter surveys again</button></div>
  </div>`;
  if ($("#clrOv")) $("#clrOv").onclick = e => { e.preventDefault(); jset("apiOverride", ""); location.reload(); };
  $("#ovSave").onclick = () => { jset("apiOverride", $("#ovIn").value.trim()); PIN = ""; jset("pin", ""); location.reload(); };
  if ($("#forget")) $("#forget").onclick = () => { jset("pin", ""); location.reload(); };
  if ($("#howto")) $("#howto").onclick = walkthrough;
  $("#emo").onchange = async e => { jset("emojis", e.target.checked); if (apiUrl() && PIN) { try { await apiPost({ action: "setting", key: PIN, name: "Emojis", value: e.target.checked ? "On" : "Off" }); } catch (x) {} } toast("Saved"); };
  $("#bk").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(SURVEYS, null, 1)], { type: "application/json" })); a.download = "get-to-know-me-surveys.json"; a.click(); };
  $("#ld").onchange = async e => { try { const arr = JSON.parse(await e.target.files[0].text()); if (Array.isArray(arr)) { SURVEYS = arr; SV = SURVEYS[0]; save(); toast("Loaded"); } } catch (x) { toast("That file didn't work"); } };
  $("#starter").onclick = () => { starterSurveys().forEach(s => { s.id = uid("s"); SURVEYS.push(s); }); save(); toast("Starter surveys added"); };
}

/* Visual one-step-at-a-time setup (for copies). Each step draws the screen with the spot to tap. */
const STEPS = [
  { t: "Make the sheet", d: "Go to sheets.new in Chrome. Name it (tap “Untitled spreadsheet” at the top left) something like “Get to Know Me – Main”.", screen: `<div class="mk-bar"><span class="hl">1 Untitled spreadsheet</span></div><div class="mk-grid"></div>` },
  { t: "Open Apps Script", d: "Tap Extensions in the menu, then Apps Script. A new tab opens.", screen: `<div class="mk-menu"><span>File</span><span>Edit</span><span>View</span><span>Insert</span><span class="hl">1 Extensions</span></div><div class="mk-drop"><span class="hl">2 Apps Script</span><span>Add-ons</span><span>Macros</span></div>` },
  { t: "Paste the code", d: "Delete what's in Code.gs. Open the code link below, copy all of it, paste it in, then tap the save icon.", screen: `<div class="mk-ed"><div class="mk-side"><span class="hl">Code.gs</span></div><div class="mk-code"><span class="hl">1 Paste here</span></div></div><div class="mk-tool"><span class="hl">2 Save</span></div>`, link: true },
  { t: "Run setup", d: "Pick setup from the list next to Run, then tap Run. Google asks you to allow it: choose your account, then Advanced, then Go to (unsafe), then Allow. This makes the tabs and your Editor PIN.", screen: `<div class="mk-tool"><span class="hl">1 setup ▾</span><span class="hl">2 Run</span></div><div class="mk-pop">Authorization required<span class="hl">3 Review permissions → Allow</span></div>` },
  { t: "Deploy it", d: "Tap Deploy (blue, top right), then New deployment. Tap the gear, pick Web app. Set Execute as: Me, and Who has access: Anyone. Tap Deploy.", screen: `<div class="mk-tool r"><span class="hl">1 Deploy ▾</span></div><div class="mk-pop"><b>New deployment</b><span class="hl">2 ⚙ Web app</span><span>Execute as: <b class="hl">3 Me</b></span><span>Who has access: <b class="hl">4 Anyone</b></span><span class="hl">5 Deploy</span></div>` },
  { t: "Copy the link", d: "Copy the Web app link (it ends in /exec). Paste it in the box on this Settings tab and tap Use this link. Then type the Editor PIN from the sheet's Settings tab.", screen: `<div class="mk-pop"><b>Deployment successfully updated</b><span>Web app</span><span class="hl">1 https://script.google.com/macros/s/…/exec  Copy</span></div>` }
];
function walkthrough(i = 0) {
  i = typeof i === "number" ? i : 0; const s = STEPS[i];
  const code = location.href.replace(/builder\.html.*$/, "") + "apps-script/Code.gs";
  showModal(`<p class="muted sm">Step ${i + 1} of ${STEPS.length}</p><h2>${esc(s.t)}</h2><div class="mock">${s.screen}</div><p>${esc(s.d)}</p>
  ${s.link ? `<div class="sharerow"><input readonly value="${esc(code)}"><button class="btn sm" id="cpc">Copy</button><a class="btn sm" href="${esc(code)}" target="_blank">Open the code</a></div>` : ""}
  <div class="row"><button class="btn" id="wB" ${i ? "" : "disabled"}>Back</button><span class="sp"></span><button class="btn pri" id="wN">${i === STEPS.length - 1 ? "Done" : "Next"}</button></div>`);
  if ($("#cpc")) $("#cpc").onclick = () => navigator.clipboard.writeText(code).then(() => toast("Copied"));
  $("#wB").onclick = () => walkthrough(i - 1);
  $("#wN").onclick = () => i === STEPS.length - 1 ? ($("#modal").hidden = true) : walkthrough(i + 1);
}

boot();
