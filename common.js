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
  links: { name: "Links and videos", hint: "Paste links to videos, songs, sites." }
};
const HAS_OPTIONS = t => ["thisorthat", "choose", "multi"].includes(t);

function blankQ(type = "thisorthat", parent = "", when = "") {
  const q = { id: uid("q"), type, text: "New question", help: "", parent, when, hidden: false, extras: { note: false, photo: false, link: false }, both: false, options: [] };
  if (type === "thisorthat") q.options = [{ id: uid("o"), label: "This" }, { id: uid("o"), label: "That" }];
  if (type === "choose" || type === "multi") q.options = [{ id: uid("o"), label: "Option 1" }, { id: uid("o"), label: "Option 2" }, { id: uid("o"), label: "Option 3" }];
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

/* Plain-words answer, for the sheet and the About Me page */
function answerWords(q, a) {
  if (!a || a.skipped) return "";
  const parts = [];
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
    return `<div class="ab-i">${q.text !== b.title ? `<p class="muted sm">${esc(q.text)}</p>` : ""}${w ? `<p class="ans">${esc(w)}</p>` : ""}
      ${(a.photos || []).length ? `<div class="ph-grid ro">${a.photos.map(p => `<figure><img src="${esc(p.thumb || p.url)}" alt="">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ""}</figure>`).join("")}</div>` : ""}
      ${(a.links || []).map(linkCard).join("")}${a.note ? `<p class="note">${esc(a.note)}</p>` : ""}</div>`;
  }).join("")}</section>`).join("")}</div>`;
}
