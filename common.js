/* Get to Know Me – shared code for the survey page and the builder */
const CFG = window.GTKM || {};
const NS = "gtkm:" + (CFG.copy || "main") + ":";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = (p = "q") => p + Math.random().toString(36).slice(2, 8);
function jget(k, d) { try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
function jset(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) {} }

/* The sheet link: config.js first; a device can test another link from the builder's Settings */
function apiUrl() { return jget("apiOverride", "") || CFG.api || ""; }
async function apiGet(action, extra = "") {
  const u = apiUrl(); if (!u) throw new Error("nosheet");
  const r = await fetch(u + (u.includes("?") ? "&" : "?") + "action=" + action + extra + "&t=" + Date.now());
  return r.json();
}
async function apiPost(body, keep) {
  const u = apiUrl(); if (!u) throw new Error("nosheet");
  const r = await fetch(u, { method: "POST", keepalive: !!keep, body: JSON.stringify(body) });
  return r.json();
}

/* Question types */
const TYPES = {
  thisorthat: { name: "This or that", hint: "Two big choices. Tap one to move on." },
  choose: { name: "Pick one", hint: "Pick one from a list." },
  multi: { name: "Pick any", hint: "Pick as many as fit." },
  scale: { name: "Scale 1 to 5", hint: "Slide from one end to the other." },
  text: { name: "Short answer", hint: "A few words." },
  longtext: { name: "Tell me more", hint: "Room to write." },
  photos: { name: "Photos", hint: "Upload pictures, like their art." },
  links: { name: "Links and videos", hint: "Paste links to videos, songs, sites." },
  rank: { name: "Put in order", hint: "Tap their favorites 1st, 2nd, 3rd (up to 5)." },
  rateeach: { name: "Rate each one", hint: "1 to 5 for every choice." },
  sort: { name: "Sort them", hint: "Love it, It's OK, Not for me." },
  mostleast: { name: "Most and least", hint: "Pick a favorite and a least favorite." },
  number: { name: "A number", hint: "Like how many pets or siblings." },
  color: { name: "Pick a color", hint: "Tap a color swatch." }
};
const LIST_TYPES = ["choose", "multi", "rank", "rateeach", "sort", "mostleast"];
const NEW_TYPES = ["rank", "rateeach", "sort", "mostleast", "number", "color"];
const HAS_OPTIONS = t => t === "thisorthat" || LIST_TYPES.includes(t);
const COLORS = [["Red", "#e5484d"], ["Orange", "#f76b15"], ["Yellow", "#f5c518"], ["Green", "#30a46c"], ["Teal", "#12a594"], ["Light blue", "#5eb1ef"], ["Blue", "#3e63dd"], ["Purple", "#8e4ec6"], ["Pink", "#e93d82"], ["Brown", "#8d5b3c"], ["Black", "#1c2024"], ["Gray", "#8b8d98"], ["White", "#ffffff"], ["Rainbow", "linear-gradient(90deg,#e5484d,#f5c518,#30a46c,#3e63dd,#8e4ec6)"]];
function typeDefaults(q) {
  if (q.type === "rank" && !q.rankMax) q.rankMax = 3;
  if (q.type === "rateeach" && !(q.ends && q.ends.length === 2)) q.ends = ["Not at all", "A lot"];
  if (q.type === "sort" && !(q.buckets && q.buckets.length === 3)) q.buckets = ["Love it", "It's OK", "Not for me"];
  return q;
}
/* What a follow-up hangs on, in plain words */
function branchLabel(q, o) {
  const l = "“" + o.label + "”";
  if (q.type === "rank") return "If " + l + " is their #1";
  if (q.type === "rateeach") return "If they rate " + l + " 4 or 5";
  if (q.type === "sort") return "If " + l + " goes in “" + ((q.buckets || [])[0] || "Love it") + "”";
  if (q.type === "mostleast") return "If " + l + " is their most";
  return "If they pick " + l;
}
/* The new types keep their own answer, then name which choices count for follow-ups */
function derivePicked(q, a) {
  if (!a) return [];
  if (q.type === "rank") return (a.rank || []).slice(0, 1);
  if (q.type === "rateeach") return Object.keys(a.rates || {}).filter(k => a.rates[k] >= 4);
  if (q.type === "sort") return Object.keys(a.buckets || {}).filter(k => a.buckets[k] === 0);
  if (q.type === "mostleast") return a.most ? [a.most] : [];
  return a.picked || [];
}
function answeredAny(q, a) {
  if (!a) return false;
  return !!((a.rank && a.rank.length) || (a.rates && Object.keys(a.rates).length) || (a.buckets && Object.keys(a.buckets).length) || a.most || a.least || (a.num !== undefined && a.num !== "") || a.color);
}
/* Drawing and tapping the new types (same on the survey and in the builder's preview) */
function newTypeBody(q, a) {
  a = a || {}; const ops = q.options || [], T = q.type;
  if (T === "rank") {
    const max = Math.min(q.rankMax || 3, ops.length), r = a.rank || [];
    return `<p class="muted sm center">Tap your favorite first, then your next favorite. ${r.length ? `<button class="link" data-act="rclear">Start over</button>` : ""}</p>
      <div class="rank">${ops.map(o => { const i = r.indexOf(o.id); return `<button class="rk ${i >= 0 ? "sel" : ""} ${i < 0 && r.length >= max ? "full" : ""}" data-act="rank" data-id="${o.id}"><span class="rkn">${i >= 0 ? i + 1 : ""}</span>${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}<span>${esc(o.label)}</span></button>`; }).join("")}</div>
      <p class="muted sm center">${r.length} of ${max} picked</p>`;
  }
  if (T === "rateeach") {
    const e = q.ends || ["Not at all", "A lot"], rt = a.rates || {};
    return `<div class="rte"><div class="rte-h"><span></span><span class="rte-ends"><small>${esc(e[0])}</small><small>${esc(e[1])}</small></span></div>
      ${ops.map(o => `<div class="rte-r"><span class="rte-l">${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}${esc(o.label)}</span><span class="rte-b">${[1, 2, 3, 4, 5].map(n => `<button class="${rt[o.id] === n ? "sel" : ""}" data-act="rate" data-id="${o.id}" data-n="${n}">${n}</button>`).join("")}</span></div>`).join("")}</div>`;
  }
  if (T === "sort") {
    const bk = q.buckets || ["Love it", "It's OK", "Not for me"], b = a.buckets || {};
    return `<div class="srt">${ops.map(o => `<div class="srt-r"><span class="rte-l">${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}${esc(o.label)}</span><span class="srt-b">${bk.map((l, k) => `<button class="k${k} ${b[o.id] === k ? "sel" : ""}" data-act="sort" data-id="${o.id}" data-n="${k}">${esc(l)}</button>`).join("")}</span></div>`).join("")}</div>`;
  }
  if (T === "mostleast") {
    const row = (which, lab) => `<p class="lab">${lab}</p><div class="chips">${ops.map(o => `<button class="chip ${a[which] === o.id ? "sel" : ""} ${(which === "most" ? a.least : a.most) === o.id ? "off" : ""}" data-act="${which}" data-id="${o.id}">${o.img ? `<img src="${esc(o.img)}" alt="">` : ""}${esc(o.label)}</button>`).join("")}</div>`;
    return `<div class="ml">${row("most", "Like the most")}${row("least", "Like the least")}</div>`;
  }
  if (T === "number") {
    return `<div class="num"><button class="btn big" data-act="minus" aria-label="Less">–</button><input id="numIn" type="number" inputmode="numeric" value="${a.num === undefined ? "" : esc(a.num)}" placeholder="0"><button class="btn big" data-act="plus" aria-label="More">+</button>${q.unit ? `<span class="num-u">${esc(q.unit)}</span>` : ""}</div>`;
  }
  if (T === "color") {
    return `<div class="sw">${COLORS.map(([n, c]) => `<button class="swc ${a.color === n ? "sel" : ""}" data-act="color" data-id="${esc(n)}" title="${esc(n)}"><i style="background:${c}"></i><small>${esc(n)}</small></button>`).join("")}</div>`;
  }
  return "";
}
function newTypeTap(q, a, b) {
  const id = b.dataset.id, n = +b.dataset.n, act = b.dataset.act;
  if (act === "rclear") a.rank = [];
  if (act === "rank") { const r = a.rank || [], max = Math.min(q.rankMax || 3, q.options.length); a.rank = r.includes(id) ? r.filter(x => x !== id) : r.length < max ? r.concat(id) : r; }
  if (act === "rate") { a.rates = a.rates || {}; if (a.rates[id] === n) delete a.rates[id]; else a.rates[id] = n; }
  if (act === "sort") { a.buckets = a.buckets || {}; if (a.buckets[id] === n) delete a.buckets[id]; else a.buckets[id] = n; }
  if (act === "most") { a.most = a.most === id ? "" : id; if (a.least === a.most) a.least = ""; }
  if (act === "least") { a.least = a.least === id ? "" : id; if (a.least === a.most) a.most = ""; }
  if (act === "color") a.color = a.color === id ? "" : id;
  if (act === "plus" || act === "minus") a.num = Math.max(0, (+a.num || 0) + (act === "plus" ? 1 : -1));
  a.picked = derivePicked(q, a); a.skipped = !answeredAny(q, a);
  return a;
}

function blankQ(type = "thisorthat", parent = "", when = "") {
  const q = { id: uid("q"), type, text: "New question", help: "", parent, when, hidden: false, extras: { note: false, photo: false, link: false }, both: false, options: [] };
  if (type === "thisorthat") q.options = [{ id: uid("o"), label: "This" }, { id: uid("o"), label: "That" }];
  if (LIST_TYPES.includes(type)) q.options = [1, 2, 3, 4].slice(0, type === "choose" || type === "multi" || type === "mostleast" ? 3 : 4).map(n => ({ id: uid("o"), label: "Option " + n }));
  typeDefaults(q);
  if (type === "scale") q.options = [{ id: uid("o"), label: "Not at all" }, { id: uid("o"), label: "A lot" }];
  return q;
}

/* Starter surveys: shipped with the site so it works before a sheet is connected */
function starterSurveys() {
  const S = [];
  let n = 0;
  const o = (label) => ({ id: "o" + (++n), label });
  const Q = (type, text, opts = [], more = {}) => Object.assign({ id: "q" + (++n), type, text, help: "", parent: "", when: "", hidden: false, extras: { note: false, photo: false, link: false }, both: false, options: opts.map(o) }, more);
  const under = (q, parent, optLabel) => { q.parent = parent.id; q.when = optLabel === "*" ? "*" : parent.options.find(x => x.label === optLabel).id; return q; };

  // Students / anyone
  const s1 = { id: "me", title: "Get to Know Me", intro: "Pick what fits you best. There are no wrong answers. Some answers open up more questions.", audience: "Students", active: true, askName: true, askGroup: false, questions: [] };
  const a = Q("thisorthat", "How do you like to spend free time?", ["Making things", "Moving around"], { big: true });
  const a1 = under(Q("choose", "What do you like to make?", ["Drawing or painting", "Building (LEGO, blocks)", "Crafts", "Music", "Cooking", "Writing stories"]), a, "Making things");
  const a1a = under(Q("photos", "Show us some of your art!", [], { help: "Take a picture or pick from your photos." }), a1, "Drawing or painting");
  const a1b = under(Q("photos", "Show us something you built!"), a1, "Building (LEGO, blocks)");
  const a1c = under(Q("thisorthat", "Play music or listen to music?", ["Play", "Listen"], { both: true }), a1, "Music");
  const a1c1 = under(Q("links", "Share a song or video you love", [], { help: "Paste a YouTube or Spotify link." }), a1c, "*");
  const a1d = under(Q("text", "What's your favorite thing to cook or bake?"), a1, "Cooking");
  const a2 = under(Q("multi", "Which ones do you like?", ["Sports", "Dancing", "Being outside", "Playground", "Swimming", "Biking"]), a, "Moving around");
  const a2a = under(Q("text", "What's your favorite sport or team?"), a2, "Sports");
  const b = Q("thisorthat", "Quiet places or busy places?", ["Quiet", "Busy"], { big: true, both: true });
  const b1 = under(Q("multi", "What helps you feel calm?", ["Headphones", "Soft lights", "A cozy spot", "Something to fidget with", "Music", "A little time alone"]), b, "Quiet");
  const b2 = under(Q("text", "What's your favorite busy place to be?"), b, "Busy");
  const c = Q("thisorthat", "Screens or books?", ["Screens", "Books"], { big: true, both: true });
  const c1 = under(Q("thisorthat", "Videos or games?", ["Videos", "Games"], { both: true }), c, "Screens");
  const c1a = under(Q("links", "Share a video or channel you like"), c1, "Videos");
  const c1b = under(Q("text", "What games do you play?"), c1, "Games");
  const c2 = under(Q("text", "What's a book or kind of story you love?"), c, "Books");
  const d = Q("thisorthat", "When you learn something new: show me or tell me?", ["Show me", "Tell me"], { big: true });
  const d1 = under(Q("multi", "What helps you learn best?", ["Pictures", "Trying it myself", "Someone showing me", "Listening", "Reading", "Working with a friend"]), d, "*");
  const e = Q("scale", "How much do you like working in a group?", ["Not at all", "A lot"], { big: true });
  const f = Q("longtext", "What's something you want people to know about you?", [], { big: true, extras: { note: false, photo: true, link: true } });
  s1.questions = [a, a1, a1a, a1b, a1c, a1c1, a1d, a2, a2a, b, b1, b2, c, c1, c1a, c1b, c2, d, d1, e, f];
  S.push(s1);

  // Staff
  const s2 = { id: "staff", title: "Staff Interest Survey", intro: "Help us get to know you. Pick what fits, and add more where you want to.", audience: "Staff", active: true, askName: true, askGroup: true, questions: [] };
  const g = Q("thisorthat", "Coffee or tea?", ["Coffee", "Tea"], { big: true, both: true });
  const g1 = under(Q("text", "What's your go-to order?"), g, "*");
  const h = Q("thisorthat", "Your work style: planner or go with the flow?", ["Planner", "Go with the flow"], { big: true });
  const h1 = under(Q("multi", "What are you great at?", ["Organizing", "Building relationships", "Calming hard moments", "Making materials", "Data and tracking", "Thinking up fun activities", "Tech"]), h, "*");
  const i = Q("thisorthat", "Being recognized: a public shout-out or a private note?", ["Public shout-out", "Private note"], { big: true });
  const i1 = under(Q("multi", "Favorite small thank-yous", ["Coffee or a drink", "Snacks", "Gift card", "Extra planning time", "Classroom supplies", "A handwritten note"]), i, "*");
  const j = Q("thisorthat", "Learning something new at work: hands-on or watch first?", ["Hands-on", "Watch first"], { big: true });
  const j1 = under(Q("multi", "What would you like more support with?", ["Behavior plans", "Data collection", "Calming hard moments", "Visual supports", "AAC", "Social skills", "Taking care of yourself"]), j, "*");
  const j2 = under(Q("longtext", "Anything specific going on that we could help with?"), j1, "*");
  const k = Q("multi", "Outside of work, what do you enjoy?", ["Art or crafts", "Reading", "Sports or fitness", "Music", "Cooking or baking", "Gardening", "Travel", "Gaming"], { big: true });
  const k1 = under(Q("photos", "Share something you've made!"), k, "Art or crafts");
  const k2 = under(Q("text", "Favorite recipe or dish?"), k, "Cooking or baking");
  const l = Q("links", "Share a video, podcast or book that inspires you", [], { big: true, extras: { note: true, photo: false, link: false } });
  s2.questions = [g, g1, h, h1, i, i1, j, j1, j2, k, k1, k2, l];
  S.push(s2);
  return S;
}

/* Which questions come next. Big questions are the main path; follow-ups slot in right after the answer that opened them. */
function followUps(survey, q, ans) {
  const picked = ans && ans.picked ? ans.picked : [];
  return survey.questions.filter(x => !x.hidden && x.parent === q.id && (x.when === "*" ? (ans && !ans.skipped) : picked.includes(x.when)));
}
function bigQs(survey) { return survey.questions.filter(x => !x.parent && !x.hidden); }

/* Progress: one bar per numbered question, then small dots for that question's follow-ups (done, now, still coming) */
function progressHTML(sv, q, done, ahead) {
  const bigs = bigQs(sv); let top = q;
  while (top && top.parent) top = sv.questions.find(x => x.id === top.parent);
  const i = bigs.findIndex(b => top && b.id === top.id);
  if (i < 0) return `<p class="muted sm center">Not shown: it's hidden</p>`;
  const n = done + 1 + ahead;
  return `<div class="prog">${bigs.map((b, k) => `<span class="${k < i ? "done" : k === i ? "now" : ""}"></span>`).join("")}</div>
    <p class="qnum">Question ${i + 1} <span>of ${bigs.length}</span></p>
    ${n > 1 ? `<div class="subdots" title="${done} of ${n} answered">${Array.from({ length: n }, (_, k) => `<i class="${k < done ? "done" : k === done ? "now" : ""}"></i>`).join("")}</div>` : ""}`;
}

/* Plain-words answer, for the sheet and the About Me page */
function answerWords(q, a) {
  if (!a || a.skipped) return "";
  const parts = [];
  const lab = id => ((q.options || []).find(x => x.id === id) || {}).label || "";
  if (q.type === "rank" && a.rank && a.rank.length) parts.push(a.rank.map((id, i) => (i + 1) + ". " + lab(id)).join(", "));
  if (q.type === "rateeach" && a.rates) parts.push((q.options || []).filter(o => a.rates[o.id]).map(o => o.label + " " + a.rates[o.id] + "/5").join(", "));
  if (q.type === "sort" && a.buckets) parts.push((q.buckets || []).map((b, k) => { const xs = (q.options || []).filter(o => a.buckets[o.id] === k).map(o => o.label); return xs.length ? b + ": " + xs.join(", ") : ""; }).filter(Boolean).join(" · "));
  if (q.type === "mostleast") parts.push([a.most ? "Most: " + lab(a.most) : "", a.least ? "Least: " + lab(a.least) : ""].filter(Boolean).join(" · "));
  if (q.type === "number" && a.num !== undefined && a.num !== "") parts.push(a.num + (q.unit ? " " + q.unit : ""));
  if (q.type === "color" && a.color) parts.push(a.color);
  if (NEW_TYPES.includes(q.type)) { if (a.other) parts.push("Other: " + a.other); if (a.note) parts.push("Note: " + a.note); return parts.filter(Boolean).join(" · "); }
  if (a.picked && a.picked.length) parts.push(a.picked.map(id => { if (id === "both") return "Both"; if (id === "neither") return "Neither"; const op = (q.options || []).find(x => x.id === id); return op ? op.label : ""; }).filter(Boolean).join(", "));
  if (a.scale) parts.push(a.scale + " of 5" + (q.options && q.options.length ? " (" + q.options[0].label + " → " + q.options[1].label + ")" : ""));
  if (a.text) parts.push(a.text);
  if (a.other) parts.push("Other: " + a.other);
  if (a.note) parts.push("Note: " + a.note);
  return parts.join(" · ");
}

/* Photos: shrink before sending so uploads are quick on phones */
function shrinkImage(file, max = 1400) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = rej; img.src = fr.result;
    };
    fr.onerror = rej; fr.readAsDataURL(file);
  });
}
function ytId(u) { const m = String(u).match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/); return m ? m[1] : ""; }
function linkCard(l) {
  const y = ytId(l.url);
  let host = ""; try { host = new URL(l.url).hostname.replace(/^www\./, ""); } catch (e) {}
  return `<a class="linkcard" href="${esc(l.url)}" target="_blank" rel="noopener">${y ? `<img src="https://i.ytimg.com/vi/${y}/mqdefault.jpg" alt="">` : `<span class="lc-ic">${esc((host[0] || "L").toUpperCase())}</span>`}<span><b>${esc(l.label || host || l.url)}</b><small>${esc(host)}</small></span></a>`;
}
function emojisOn() { return !!jget("emojis", false); }
function toast(msg) { let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); } t.textContent = msg; t.className = "show"; clearTimeout(t._h); t._h = setTimeout(() => t.className = "", 2200); }

/* The About Me page: answers grouped under each big question */
function aboutMe(sv, r) {
  const qs = id => sv.questions.find(q => q.id === id);
  const blocks = []; let blk = null;
  r.path.forEach(id => {
    const q = qs(id); const a = r.answers[id]; if (!q || !a || a.skipped) return;
    if (!q.parent || !blk) { blk = { title: q.text, items: [] }; blocks.push(blk); }
    blk.items.push({ q, a });
  });
  return `<div class="about">${blocks.map(b => `<section class="card ab"><h3>${esc(b.title)}</h3>${b.items.map(({ q, a }) => {
    const w = answerWords(q, Object.assign({}, a, { note: "" }));
    const sw = q.type === "color" && a.color ? (COLORS.find(c => c[0] === a.color) || [])[1] : "";
    return `<div class="ab-i">${q.text !== b.title ? `<p class="muted sm">${esc(q.text)}</p>` : ""}${w ? `<p class="ans">${sw ? `<i class="ab-sw" style="background:${sw}"></i>` : ""}${esc(w)}</p>` : ""}
      ${(a.photos || []).length ? `<div class="ph-grid ro">${a.photos.map(p => `<figure><img src="${esc(p.thumb || p.url)}" alt="">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ""}</figure>`).join("")}</div>` : ""}
      ${(a.links || []).map(linkCard).join("")}${a.note ? `<p class="note">${esc(a.note)}</p>` : ""}</div>`;
  }).join("")}</section>`).join("")}</div>`;
}
