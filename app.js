import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, doc, setDoc, updateDoc, deleteDoc,
  onSnapshot, query, orderBy, limit
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const SECTIONS = [
  { id: "development", name: "Development", blurb: "Builds, code, tech decisions and bugs." },
  { id: "ui-ux", name: "UI/UX", blurb: "Flows, screens, usability and feedback." },
  { id: "xr2go", name: "XR2GO", blurb: "Everything for the XR2GO project." },
  { id: "design", name: "Design", blurb: "Visual direction, art and references." },
  { id: "audio", name: "Audio", blurb: "Music, sound effects and voice." },
  { id: "gdd", name: "GDD", blurb: "The game design document and its changes." }
];
const byId = Object.fromEntries(SECTIONS.map(s => [s.id, s]));

let db = null;
let ready = false;      // signed in and connected
let setupError = "";    // shown when Firebase can't start
const notes = {};       // sid -> [{id, data}]
const loaded = {};
const stale = {};
const failed = {};
let current = null;
let cards = {};
let pendingFocus = null;

const notesCol = sid => collection(db, "sections", sid, "notes");
const noteDoc = (sid, id) => doc(db, "sections", sid, "notes", id);

// ---------- Home ----------
const binder = document.getElementById("binder");
SECTIONS.forEach(s => {
  const li = document.createElement("li");
  li.className = "divider";
  const a = document.createElement("a");
  a.href = "#" + s.id;
  const top = document.createElement("div");
  const h = document.createElement("h2"); h.textContent = s.name;
  const p = document.createElement("p"); p.textContent = s.blurb;
  top.append(h, p);
  const c = document.createElement("div"); c.className = "count"; c.id = "count-" + s.id;
  c.textContent = "Open notes";
  a.append(top, c);
  li.appendChild(a);
  binder.appendChild(li);
});

function updateCount(sid) {
  const el = document.getElementById("count-" + sid);
  if (!el || !loaded[sid]) return;
  const n = (notes[sid] || []).length;
  el.textContent = "";
  const b = document.createElement("b"); b.textContent = String(n);
  el.append(b, document.createTextNode(n === 1 ? " note" : " notes"));
}

// ---------- Routing ----------
const homeEl = document.getElementById("home");
const secEl = document.getElementById("section");
function route() {
  const h = (location.hash || "").replace(/^#/, "");
  if (byId[h]) openSection(h);
  else {
    flushAll(); current = null; cards = {};
    secEl.hidden = true; homeEl.hidden = false;
    document.title = "Epic";
  }
}
window.addEventListener("hashchange", route);

function openSection(sid) {
  flushAll();
  current = sid;
  homeEl.hidden = true; secEl.hidden = false;
  document.getElementById("secName").textContent = byId[sid].name;
  document.title = byId[sid].name + " notes | Epic";
  cards = {};
  document.getElementById("notes").textContent = "";
  renderSection();
  window.scrollTo(0, 0);
}

// ---------- Section ----------
function setStatus() {
  const st = document.getElementById("secStatus");
  const notice = document.getElementById("secNotice");
  document.getElementById("newNote").disabled = !ready;
  notice.hidden = true;
  if (setupError) {
    st.textContent = "";
    notice.hidden = false;
    notice.textContent = setupError;
    return;
  }
  if (!ready) { st.textContent = "Connecting…"; return; }
  if (failed[current]) {
    st.textContent = "";
    notice.hidden = false;
    notice.textContent = "This section couldn’t load. Check the Firestore rules, then reload the page.";
  } else if (!loaded[current]) {
    st.textContent = stale[current] ? "Notes can’t be reached yet. They’ll appear when the connection returns." : "Loading notes…";
  } else {
    const n = (notes[current] || []).length;
    st.textContent = n + (n === 1 ? " note" : " notes") + ", saved automatically";
  }
}

function renderSection() {
  if (!current) return;
  setStatus();
  const list = document.getElementById("notes");
  const items = notes[current] || [];
  const seen = {};
  const empty = list.querySelector(".empty");
  if (empty) empty.remove();
  items.forEach((item, idx) => {
    seen[item.id] = true;
    let card = cards[item.id];
    if (!card) { card = buildCard(item.id); cards[item.id] = card; }
    patchCard(card, item.data);
    const at = list.children[idx];
    if (at !== card.el) list.insertBefore(card.el, at || null);
  });
  Object.keys(cards).forEach(id => {
    if (!seen[id]) {
      const c = cards[id];
      if (c.el.contains(document.activeElement) && c.dirty) return;
      c.el.remove(); delete cards[id];
    }
  });
  if (items.length === 0 && loaded[current]) {
    const e = document.createElement("div"); e.className = "empty";
    const s = document.createElement("strong"); s.textContent = "No notes yet";
    e.append(s, document.createTextNode("Start the first note for " + byId[current].name + "."));
    list.appendChild(e);
  }
  if (pendingFocus && cards[pendingFocus]) {
    cards[pendingFocus].title.focus();
    pendingFocus = null;
  }
}

function buildCard(id) {
  const el = document.createElement("article"); el.className = "note";
  const title = document.createElement("input");
  title.className = "title"; title.type = "text"; title.placeholder = "Note title"; title.maxLength = 200;
  title.setAttribute("aria-label", "Note title");
  const body = document.createElement("textarea");
  body.placeholder = "Write your note…"; body.setAttribute("aria-label", "Note text");
  const foot = document.createElement("div"); foot.className = "note-foot";
  const meta = document.createElement("span");
  const actions = document.createElement("span"); actions.className = "actions";
  const del = document.createElement("button"); del.type = "button"; del.className = "btn ghost"; del.textContent = "Delete";
  const ask = document.createElement("span"); ask.hidden = true; ask.textContent = "Delete this note? ";
  const yes = document.createElement("button"); yes.type = "button"; yes.className = "btn danger"; yes.textContent = "Delete";
  const no = document.createElement("button"); no.type = "button"; no.className = "btn ghost"; no.textContent = "Keep";
  ask.append(yes, no);
  actions.append(del, ask);
  foot.append(meta, actions);
  el.append(title, body, foot);

  const card = { id, sid: current, el, title, body, meta, del,
    dirty: false, inflight: false, again: false, timer: null, data: null, saveState: "" };

  const onInput = () => {
    if (!ready) return;
    card.dirty = true; card.saveState = "Saving…"; renderMeta(card);
    clearTimeout(card.timer);
    card.timer = setTimeout(() => save(card), 700);
  };
  title.addEventListener("input", onInput);
  body.addEventListener("input", () => { autosize(body); onInput(); });
  const flush = () => { if (card.dirty) { clearTimeout(card.timer); save(card); } };
  title.addEventListener("blur", flush);
  body.addEventListener("blur", flush);
  title.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); body.focus(); } });
  del.addEventListener("click", () => { del.hidden = true; ask.hidden = false; no.focus(); });
  no.addEventListener("click", () => { ask.hidden = true; del.hidden = false; del.focus(); });
  yes.addEventListener("click", () => {
    clearTimeout(card.timer); card.dirty = false; yes.disabled = true;
    deleteDoc(noteDoc(card.sid, id)).catch(() => {
      yes.disabled = false; card.saveState = "Couldn’t delete. Try again."; renderMeta(card);
    });
  });
  return card;
}

function patchCard(card, data) {
  card.data = data;
  const editing = card.dirty || card.inflight;
  card.title.readOnly = !ready; card.body.readOnly = !ready; card.del.hidden = !ready;
  if (!editing) {
    const t = typeof data.title === "string" ? data.title : "";
    const b = typeof data.body === "string" ? data.body : "";
    if (card.title.value !== t && document.activeElement !== card.title) card.title.value = t;
    if (card.body.value !== b && document.activeElement !== card.body) card.body.value = b;
  }
  autosize(card.body);
  renderMeta(card);
}

function renderMeta(card) {
  card.meta.textContent = card.saveState || "";
}

function save(card) {
  if (!ready) return;
  if (card.inflight) { card.again = true; return; }
  card.inflight = true; card.again = false;
  updateDoc(noteDoc(card.sid, card.id), {
    title: card.title.value.slice(0, 200),
    body: card.body.value.slice(0, 100000),
    updatedAt: Date.now()
  }).then(() => {
    card.inflight = false;
    if (card.again) { save(card); return; }
    card.dirty = false; card.saveState = ""; renderMeta(card);
  }, () => {
    card.inflight = false;
    card.saveState = "Couldn’t save. Keep typing to retry.";
    renderMeta(card);
  });
}

function flushAll() {
  Object.values(cards).forEach(c => { if (c.dirty) { clearTimeout(c.timer); save(c); } });
}

document.getElementById("newNote").addEventListener("click", function () {
  if (!ready || !current) return;
  const ref = doc(notesCol(current));
  const now = Date.now();
  pendingFocus = ref.id;
  this.disabled = true;
  setDoc(ref, { title: "", body: "", createdAt: now, updatedAt: now }).then(() => {
    this.disabled = false;
    if (pendingFocus && cards[pendingFocus]) { cards[pendingFocus].title.focus(); pendingFocus = null; }
  }, () => {
    this.disabled = false; pendingFocus = null;
    document.getElementById("secStatus").textContent = "Couldn’t add a note. Try again.";
  });
});

function autosize(t) { t.style.height = "auto"; t.style.height = Math.max(110, t.scrollHeight) + "px"; }

// ---------- Data ----------
function subscribe(sid) {
  const timer = setTimeout(() => { stale[sid] = true; if (current === sid) setStatus(); }, 10000);
  const q = query(notesCol(sid), orderBy("createdAt", "desc"), limit(500));
  onSnapshot(q, snap => {
    notes[sid] = snap.docs.map(d => ({ id: d.id, data: d.data() || {} }));
    if (!snap.metadata.fromCache) { loaded[sid] = true; stale[sid] = false; clearTimeout(timer); }
    updateCount(sid);
    if (current === sid) renderSection();
  }, () => {
    clearTimeout(timer); failed[sid] = true; loaded[sid] = true;
    if (current === sid) setStatus();
  });
}

route();

try {
  if (!firebaseConfig || String(firebaseConfig.apiKey).includes("PASTE")) {
    throw new Error("missing-config");
  }
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  db = getFirestore(app);
  let started = false;
  onAuthStateChanged(auth, u => {
    if (u && !started) {
      started = true; ready = true;
      SECTIONS.forEach(s => subscribe(s.id));
      if (current) renderSection();
    }
  });
  signInAnonymously(auth).catch(() => {
    setupError = "Sign-in failed. In Firebase, turn on Anonymous sign-in under Authentication.";
    if (current) setStatus();
  });
} catch (e) {
  setupError = "Notes aren’t connected yet. Add your Firebase settings to firebase-config.js (see README).";
  if (current) setStatus();
}

window.addEventListener("pagehide", flushAll);
