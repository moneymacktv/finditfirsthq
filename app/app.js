import { DESIGNS, REPO, designName, esc, slugify, isReserved, buyLink, render, github, stampNew, SignInError, AccessError, ChangedError } from "./lib.js?v=3";

const app = document.getElementById("app"), sheet = document.getElementById("sheet"), toastEl = document.getElementById("toast");
const SITE = new URL("../", location.href).href;
const KEY = "fif-key", WAITING = "fif-waiting-for-key", DRAFT = "fif-draft-";
// GitHub refuses two keys with the same name, so each one gets the date and time.
const keyUrl = () => "https://github.com/settings/personal-access-tokens/new?" + new URLSearchParams({
  name: "Find It First " + new Date().toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).replace(/[^\w ]+/g, " ").replace(/\s+/g, " "),
  description: "Lets the Find It First app publish to the website", target_name: REPO.split("/")[0], expires_in: "366", contents: "write" });
const KEYS_PAGE = "https://github.com/settings/personal-access-tokens";
const onPhone = matchMedia("(pointer: coarse)").matches;
const fromIcon = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const PAIRS = [["#FFD84D", "#FF8FB1"], ["#00C2FF", "#FF5CAA"], ["#7C4DFF", "#00E5FF"], ["#32DCC2", "#2685E4"], ["#FF705D", "#FFE27A"], ["#5BD75B", "#FFD84D"], ["#FF4FD8", "#7C4DFF"], ["#FF9F1C", "#2EC4B6"]];

const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};
const DEFAULT_DESIGN = "neonlight";
let gh = github(store.get(KEY)), products = [], picks = [], chosen = new Set(), tab = "picks", templates = {}, cur = null, live = null;
const $ = (s, r = document) => r.querySelector(s);
const clone = (o) => JSON.parse(JSON.stringify(o));
const connected = () => !!store.get(KEY);

let keyProblem = "", toastTimer;
function toast(msg, ms = 3500) { toastEl.textContent = msg; toastEl.classList.add("on"); clearTimeout(toastTimer); if (ms) toastTimer = setTimeout(() => toastEl.classList.remove("on"), ms); }
function openSheet(html, cls = "sh") { sheet.innerHTML = `<div class="${cls}">${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; return sheet.firstElementChild; }
sheet.addEventListener("close", () => store.del(WAITING));
sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest("[data-close]")) sheet.close(); });

// ---------- home ----------
const tile = (p) => {
  const img = p.photo || p.photoUrl;
  return `<span class="tile" style="background:linear-gradient(135deg,${esc(p.copy.accent || "#32DCC2")},${esc(p.copy.accent2 || "#FFE27A")})">${img ? `<img src="${esc(img)}" alt="">` : esc(p.copy.emoji)}</span>`;
};
async function home(reload = true) {
  cur = null;
  app.classList.remove("hasbar");
  document.title = "Find It First";
  if (reload) {
    app.innerHTML = `<div class="top"><h1>Find It First</h1><p>Pick a product and it goes into your design.</p></div><div class="load">Loading your products…</div>`;
    try {
      const [list] = await Promise.all([gh.load(), loadTemplates()]);
      ({ products, picks } = list);
    } catch (e) {
      if (e instanceof SignInError) { store.del(KEY); gh = github(null); keyProblem = e.message; return home(); }
      $(".load").innerHTML = `<p>${esc(e.message)}</p><button class="btn" id="again">Try again</button>`;
      $("#again").onclick = () => home();
      return;
    }
  }
  chosen = new Set([...chosen].filter((slug) => picks.some((p) => p.slug === slug)));
  const draftNew = readDraft("");
  app.innerHTML = `<div class="top"><h1>Find It First</h1><p>Pick a product and it goes into your design.</p></div>
    <div class="tabs"><button data-t="picks" aria-pressed="${tab === "picks"}">Pick products</button><button data-t="site" aria-pressed="${tab === "site"}">On my website (${products.length})</button></div><main>
    ${connected() ? `<p class="ok">✓ Connected. This phone can publish.</p>` : `<div class="key"><b>${keyProblem ? "Connect again to publish" : "Connect once to publish"}</b><p>${keyProblem ? esc(keyProblem) : "Already copied your key? Tap below and paste it."}</p><button class="btn" id="connect">Paste my key</button></div>`}
    ${tab === "picks" ? picksHtml(draftNew) : siteHtml()}</main>${tab === "picks" ? `<div class="foot" id="bulk" hidden><button class="btn"></button></div>` : ""}`;
  app.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { tab = b.dataset.t; home(false); window.scrollTo(0, 0); }));
  app.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => {
    const p = products[b.dataset.i];
    if (!p.readable) return window.open(SITE + p.slug + "/", "_blank", "noopener");
    edit(p);
  }));
  app.querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => edit(fromPick(picks[b.dataset.k]))));
  app.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => {
    const { slug } = picks[b.dataset.c];
    if (!chosen.delete(slug)) chosen.add(slug);
    b.setAttribute("aria-pressed", chosen.has(slug)); bulkBar();
  }));
  if ($("#add")) $("#add").onclick = () => (draftNew ? edit(blank()) : newProduct());
  if ($("#connect")) $("#connect").onclick = () => connect();
  // Coming back from GitHub can restart the app. Open the paste step again instead of starting over.
  if (!connected() && !sheet.open && Date.now() - Number(store.get(WAITING) || 0) < 45 * 60000) connect();
  if ($("#bulk")) { $("#bulk .btn").onclick = publishChosen; bulkBar(); }
  if ($("#disconnect")) $("#disconnect").onclick = () => {
    const s = openSheet(`<h2>Disconnect this phone?</h2><p>You'll need a new key to publish again. Your website stays as it is.</p><div class="stack"><button class="btn" id="yes">Disconnect</button><button class="btn alt" data-close>Keep connected</button></div>`);
    $("#yes", s).onclick = () => { store.del(KEY); gh = github(null); sheet.close(); home(false); };
  };
}
const trendingOn = (p) => { const s = (p.sources || []).filter((x) => x !== "Web"); return s.length ? "Trending on " + s.join(" and ") : "Trending online"; };
function picksHtml(draftNew) {
  return `<ul class="list">${picks.map((p, i) => `<li class="pick"><button class="row" data-k="${i}">${tile(p)}<span><b>${esc(p.name)}</b><small>${esc(trendingOn(p))}${readDraft(p.slug) ? " · edited" : ""}</small></span></button><button class="check" data-c="${i}" aria-pressed="${chosen.has(p.slug)}" aria-label="Choose ${esc(p.name)}"></button></li>`).join("")
    || `<li class="row">No new picks right now. Your Trend Shop adds more after its next scan.</li>`}</ul>
    <div class="stack"><button class="btn alt" id="add">${draftNew ? "Finish your own product" : "Add my own product"}</button></div>`;
}
const siteHtml = () => `<ul class="list">${products.map((p, i) => `<li><button class="row" data-i="${i}">${tile(p)}<span><b>${esc(p.name)}</b><small>${!p.readable ? "Made in a design this app can't edit" : readDraft(p.slug) ? "Changes not published" : p.hasPhoto ? "Live" : "Live · needs a photo"}</small></span><span class="go" aria-hidden="true">›</span></button></li>`).join("") || `<li class="row">Nothing here yet. Pick a product to start.</li>`}</ul>
    <div class="stack"><a class="btn alt" href="${esc(SITE)}" target="_blank" rel="noopener">Open website</a>${connected() ? `<button class="btn bad" id="disconnect">Disconnect this phone</button>` : ""}</div>`;
function bulkBar() {
  const n = chosen.size;
  $("#bulk").hidden = !n; app.classList.toggle("hasbar", !!n);
  $("#bulk .btn").textContent = n === 1 ? "Put 1 product on my website" : `Put ${n} products on my website`;
}
async function loadTemplates() {
  await Promise.all(DESIGNS.map(async ([id]) => {
    if (templates[id]) return;
    const r = await fetch(`templates/${id}.html`, { cache: "no-cache" });
    if (!r.ok) throw new Error("Couldn't load the designs. Try again in a moment.");
    templates[id] = await r.text();
  }));
}

// ---------- drafts (kept on the phone until published) ----------
const FIELDS = ["name", "design", "copy", "blurb", "url", "photo"];
const pick = (p) => JSON.stringify(FIELDS.map((k) => p[k] ?? ""));
const edited = () => pick(cur) !== pick(live);
const changed = () => !live.pageSha || edited();
const draftId = () => DRAFT + (live.pageSha || live.pick ? live.slug : "");
function readDraft(slug) { try { return JSON.parse(store.get(DRAFT + slug)); } catch { return null; } }
function saveDraft() {
  const id = draftId();
  if (live.pageSha || live.pick ? !edited() : false) return store.del(id);
  if (!store.set(id, JSON.stringify(cur))) toast("Your phone is out of space for drafts. Publish before you close the app.", 6000);
}

// ---------- editor ----------
const blank = () => ({ slug: "", name: "", design: DEFAULT_DESIGN, readable: true, blurb: "", url: "", hasPhoto: false, photoUrl: "", pageSha: null, scripts: products.find((p) => p.scripts?.length)?.scripts || [],
  copy: { headline: "", subhead: "", bullets: [], who: "", why_trending: "", faq: [], emoji: "🛍️", accent: "#32DCC2", accent2: "#2685E4", cta_text: "Buy now" } });
const fromPick = (k) => ({ ...blank(), slug: k.slug, name: k.name, blurb: k.why || "", url: k.url, caution: k.caution || "", pick: true, copy: { ...blank().copy, ...clone(k.copy) } });
/** A product as it stands on this phone: the original plus any edits not published yet. */
function withDraft(p) {
  const d = readDraft(p.pageSha || p.pick ? p.slug : ""), out = clone(p);
  return d && (d.pageSha || null) === (p.pageSha || null) ? Object.assign(out, d) : out;
}
function edit(p) {
  live = clone(p);
  cur = withDraft(p);
  editor();
}
const preview = (p) => render(templates[p.design], p, { photoSrc: p.photo || p.photoUrl, preview: true });
const isSearch = (u) => /\/s\?k=/.test(u || "");
function editor() {
  window.scrollTo(0, 0);
  const isLive = !!live.pageSha, row = (id, title) => `<li><button class="row" id="${id}"><span><b>${title}</b><small id="${id}Note"></small></span><span class="go" aria-hidden="true">›</span></button></li>`;
  app.innerHTML = `<div class="bar"><button class="back" aria-label="Back">‹</button><h2>${esc(cur.name || "New product")}</h2><button id="full">See full page</button></div>
    <div class="shot"><iframe sandbox="" tabindex="-1" title="How the page looks"></iframe></div>
    <div class="edit">${cur.caution ? `<p class="note"><b>Before you promote it:</b> ${esc(cur.caution)}</p>` : ""}
    <h3>Optional changes</h3><ul class="list">${row("photo", "Photo")}${row("link", "Buy now link")}${row("words", "Words")}${row("colors", "Colors")}${row("design", "Design")}</ul>
    <div class="stack"><button class="btn alt" id="undo" hidden></button>
    ${isLive ? `<a class="btn alt" href="${esc(SITE + live.slug)}/" target="_blank" rel="noopener">Open live page</a><button class="btn bad" id="down">Take off the website</button>` : ""}</div></div>
    <div class="foot"><button class="btn" id="publish"></button></div>`;
  $(".back").onclick = () => home(false);
  $("#full").onclick = $(".shot").onclick = () => { const s = openSheet(`<div class="bar"><h2>Full page</h2><button data-close>Done</button></div><iframe sandbox="" title="Full page preview"></iframe>`, "full"); $("iframe", s).srcdoc = preview(cur); };
  $("#words").onclick = words; $("#colors").onclick = colors; $("#photo").onclick = photo; $("#link").onclick = link; $("#design").onclick = design;
  $("#undo").onclick = () => { store.del(draftId()); if (!isLive && !live.pick) return home(false); cur = clone(live); editor(); };
  if ($("#down")) $("#down").onclick = takeDown;
  $("#publish").onclick = publish;
  refresh();
}
function refresh() {
  const shot = $(".shot"), f = $("iframe", shot);
  f.style.transform = `scale(${shot.clientWidth / 390})`; f.srcdoc = preview(cur);
  $("#photoNote").textContent = cur.photo ? "New photo ready" : cur.photoUrl ? "Real photo on the page" : "None yet, so the page shows an emoji";
  $("#linkNote").textContent = isSearch(cur.url) ? "Opens Amazon results. Paste one item to send buyers straight to it" : "Goes to one Amazon item";
  $("#wordsNote").textContent = "Headline, benefits and questions";
  $("#colorsNote").textContent = "Chosen to match the product";
  $("#designNote").textContent = designName(cur.design) + (cur.design === DEFAULT_DESIGN ? ", your template" : "");
  const c = changed(), own = !live.pageSha && !live.pick;
  $("#undo").hidden = !(own || edited()); $("#undo").textContent = own ? "Throw this product away" : "Undo my changes";
  $("#publish").disabled = !c; $("#publish").textContent = !c ? "This is what's live now" : live.pageSha ? "Update my website" : "Put it on my website";
}
const done = () => { sheet.close(); saveDraft(); refresh(); };
function design() {
  const s = openSheet(`<h2>Design</h2><p>Every pick starts in Neon Light. Change it here for this product only.</p><ul class="list">${DESIGNS.map(([id, n]) => `<li><button class="row" data-d="${id}"><span><b>${n}</b></span><span class="go">${cur.design === id ? "✓" : ""}</span></button></li>`).join("")}</ul>`);
  s.querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { cur.design = b.dataset.d; done(); }));
}

const lines = (s) => s.split("\n").map((x) => x.trim()).filter(Boolean);
function words() {
  const c = cur.copy, faq = [0, 1, 2].map((i) => c.faq[i] || { q: "", a: "" });
  const s = openSheet(`<h2>Words</h2><p>Keep it true: no prices, star ratings or made-up reviews.</p>
    <label>Headline<input id="w-h" maxlength="90" value="${esc(c.headline)}"></label>
    <label>Line under the headline<textarea id="w-s">${esc(c.subhead)}</textarea></label>
    <label>Emoji<input id="w-e" maxlength="8" value="${esc(c.emoji)}"></label>
    <label>Benefits <small>one per line</small><textarea id="w-b" rows="5">${esc(c.bullets.join("\n"))}</textarea></label>
    <label>Who it's for<textarea id="w-w" rows="4">${esc(c.who)}</textarea></label>
    <label>Why it's trending<textarea id="w-y" rows="4">${esc(c.why_trending)}</textarea></label>
    <label>Short text on the home page<textarea id="w-l" rows="4">${esc(cur.blurb)}</textarea></label>
    ${faq.map((f, i) => `<label>Question ${i + 1}<input id="w-q${i}" value="${esc(f.q)}"></label><label>Answer ${i + 1}<textarea id="w-a${i}">${esc(f.a)}</textarea></label>`).join("")}
    <p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Done</button></div>`);
  const v = (id) => $("#w-" + id, s).value.trim();
  $("#ok", s).onclick = () => {
    if (!v("h")) return void ($(".err", s).textContent = "Add a headline.");
    Object.assign(c, { headline: v("h"), subhead: v("s"), emoji: v("e") || "🛍️", bullets: lines(v("b")).slice(0, 6), who: v("w"), why_trending: v("y"),
      faq: [0, 1, 2].map((i) => ({ q: v("q" + i), a: v("a" + i) })).filter((f) => f.q && f.a).concat(c.faq.slice(3)) });
    cur.blurb = v("l"); done();
  };
}
function colors() {
  const s = openSheet(`<h2>Colors</h2><p>Pick a pair, or mix your own.</p><div class="pairs">${PAIRS.map(([a, b], i) => `<button data-p="${i}" aria-label="Color pair ${i + 1}" style="background:linear-gradient(135deg,${a} 50%,${b} 50%)"></button>`).join("")}</div>
    <div class="two"><label>Main<input type="color" id="c-a" value="${esc(cur.copy.accent || "#32DCC2")}"></label><label>Second<input type="color" id="c-b" value="${esc(cur.copy.accent2 || "#2685E4")}"></label></div><div class="stack"><button class="btn" id="ok">Done</button></div>`);
  s.querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { [cur.copy.accent, cur.copy.accent2] = PAIRS[b.dataset.p]; done(); }));
  $("#ok", s).onclick = () => { cur.copy.accent = $("#c-a", s).value; cur.copy.accent2 = $("#c-b", s).value; done(); };
}
function photo() {
  const img = cur.photo || cur.photoUrl;
  const s = openSheet(`<h2>Photo</h2><p>Use a photo you took of the real item. Amazon doesn't allow copying pictures from its listings.</p>${img ? `<img class="photo" src="${esc(img)}" alt="Current photo">` : ""}
    <p class="err" role="alert"></p><div class="stack"><button class="btn" id="take">${img ? "Choose a different photo" : "Take or choose a photo"}</button><button class="btn alt" data-close>Close</button></div><input type="file" id="f" accept="image/*" hidden>`);
  $("#take", s).onclick = () => $("#f", s).click();
  $("#f", s).onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { cur.photo = await shrink(f); done(); } catch { $(".err", s).textContent = "That picture couldn't be opened. Try another one."; }
  };
}
/** Square crop, 1000 px, JPEG. Redrawing also removes the location stored in phone photos. */
async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url; await im.decode();
    const side = Math.min(im.naturalWidth, im.naturalHeight), out = Math.min(1000, side), c = document.createElement("canvas");
    c.width = c.height = out;
    c.getContext("2d").drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, out, out);
    return c.toDataURL("image/jpeg", 0.84);
  } finally { URL.revokeObjectURL(url); }
}
function link() {
  const s = openSheet(`<h2>Buy now link</h2><p>Paste the product's address from amazon.com. Your affiliate tag is added for you.</p><label>Amazon link<textarea id="l" autocapitalize="off" spellcheck="false">${esc(cur.url)}</textarea></label><p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Done</button><a class="btn alt" href="https://www.amazon.com/s?k=${encodeURIComponent(cur.name)}" target="_blank" rel="noopener">Look for it on Amazon</a></div>`);
  $("#ok", s).onclick = () => { try { cur.url = $("#l", s).value.trim() === cur.url ? cur.url : buyLink($("#l", s).value, live.url); done(); } catch (e) { $(".err", s).textContent = e.message; } };
}
function newProduct() {
  const s = openSheet(`<h2>Add a product</h2><p>Start with these. You write the rest on the next screen.</p>
    <label>Product name<input id="n" maxlength="70" placeholder="Mini desk vacuum"></label><label>Amazon link<textarea id="l" autocapitalize="off" spellcheck="false" placeholder="https://www.amazon.com/dp/…"></textarea></label>
    <p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Next</button><button class="btn alt" data-close>Cancel</button></div>`);
  $("#ok", s).onclick = () => {
    const name = $("#n", s).value.trim(), slug = slugify(name);
    const err = (m) => ($(".err", s).textContent = m);
    if (!slug) return err("Add a product name.");
    if (isReserved(slug) || products.some((p) => p.slug === slug)) return err("That name is already used on your website. Try a different one.");
    let url; try { url = buyLink($("#l", s).value); } catch (e) { return err(e.message); }
    live = blank(); cur = Object.assign(blank(), { name, slug, url }); cur.copy.headline = name;
    sheet.close(); saveDraft(); editor();
  };
}

// ---------- publishing ----------
function connect(then, problem = "", anyway = false) {
  if (onPhone && !fromIcon && !anyway) {
    const s = openSheet(`<h2>Open the app from its icon</h2><p>You're in the browser. A key pasted here isn't shared with the app on your Home Screen, so the app would ask for it again.</p>
      <ol class="steps"><li>No icon yet? Tap Share, then <b>Add to Home Screen</b>.</li><li>Close this page and open <b>Find It First</b> from the icon.</li><li>Tap <b>Paste my key</b> there.</li></ol>
      <div class="stack"><button class="btn" data-close>OK</button><button class="btn alt" id="anyway">Connect in this browser instead</button></div>`);
    $("#anyway", s).onclick = () => connect(then, problem, true);
    return;
  }
  const s = openSheet(`<h2>Paste your key</h2><p>You do this once. The key stays on this phone and only works for your website.</p>
    <label>Key<input id="k" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="github_pat_…"></label>
    <div class="err" role="alert"></div>
    <div class="stack"><button class="btn" id="ok">Connect</button>${navigator.clipboard?.readText ? `<button class="btn alt" id="paste">Paste what I copied</button>` : ""}</div>
    <h3>Need a key?</h3>
    <ol class="steps"><li>Open GitHub with the button below. The form is mostly filled in.</li><li>Under Repository access, choose <b>Only select repositories</b> and pick <b>finditfirsthq</b>.</li>
      <li>Check that Permissions shows <b>Contents: Read and write</b>.</li><li>Tap <b>Generate token</b>, copy it, and come back here.</li></ol>
    <div class="stack"><a class="btn alt" id="make" href="${esc(keyUrl())}" target="_blank" rel="noopener">Make a key on GitHub</a></div>
    <p class="hint">Made one but lost the copy? GitHub shows a key only once. <a href="${KEYS_PAGE}" target="_blank" rel="noopener" id="mine">Open your keys</a>, tap its name, then <b>Regenerate token</b>. Your website isn't affected.</p>
    <div class="stack"><button class="btn alt" id="later">Not now</button></div>`);
  const box = $("#k", s), ok = $("#ok", s), err = (html) => { $(".err", s).innerHTML = html; $(".err", s).scrollIntoView({ block: "nearest" }); };
  if (problem) err(esc(problem));
  $("#make", s).onclick = $("#mine", s).onclick = () => store.set(WAITING, String(Date.now()));
  $("#later", s).onclick = () => { store.del(WAITING); sheet.close(); };
  if ($("#paste", s)) $("#paste", s).onclick = async () => {
    let t = ""; try { t = await navigator.clipboard.readText(); } catch { return err("Your phone didn't allow that. Press and hold in the box above, then tap Paste."); }
    box.value = t.trim(); ok.click();
  };
  ok.onclick = async () => {
    // Accept the key even with spaces, line breaks or other text copied around it.
    const text = box.value, k = (text.replace(/\s+/g, "").match(/github_pat_[A-Za-z0-9_]{20,}/) || [])[0];
    if (!text.trim()) return err("The box is empty. Copy the key on GitHub, then paste it here.");
    if (!k) return err(/\bgh[a-z]_/.test(text) ? "That key opens your whole GitHub account. Use the button below to make one for this website only." : "That isn't the key. The right one starts with github_pat_ and is about 90 characters long.");
    box.value = k; ok.disabled = true; ok.textContent = "Checking…"; err("");
    const next = github(k), reset = () => { ok.disabled = false; ok.textContent = "Connect"; };
    try { await next.canPublish(); } catch (x) {
      reset();
      if (x instanceof AccessError) return err(ACCESS_HELP);
      return err(esc(x instanceof SignInError ? "GitHub doesn't recognize this key. Copy the whole thing again. If you made a newer key or regenerated it, only the newest copy works." : x.message));
    }
    if (!store.set(KEY, k) || store.get(KEY) !== k) { reset(); return err("This phone won't let the app remember the key. Turn off private browsing and try again."); }
    navigator.storage?.persist?.().catch(() => {});
    store.del(WAITING); keyProblem = ""; gh = next; sheet.close(); toast("Connected. You can publish from this phone now.");
    if (then) then(); else home(false);
  };
}
const ACCESS_HELP = `Your key is real, but it isn't allowed to change finditfirsthq yet. You don't need a new one. <a href="${KEYS_PAGE}" target="_blank" rel="noopener">Open your keys</a>, tap this key, then <b>Edit</b>. Pick <b>finditfirsthq</b> under Only select repositories, set <b>Contents</b> to <b>Read and write</b>, and save. Then come back and try again.`;
const forSite = (p) => ({ p: stampNew({ ...p, hasPhoto: p.hasPhoto || !!p.photo }), tpl: templates[p.design], photo: p.photo ? p.photo.split(",")[1] : "" });
function publish() {
  if (!connected()) return connect(publish);
  if (!cur.copy.headline || !cur.copy.subhead || !cur.copy.bullets.length) { words(); $(".err", sheet).textContent = "Fill in the headline, the line under it, and at least one benefit before you publish."; return; }
  const item = forSite(cur), id = draftId(), s = openSheet(`<h2>${esc(cur.name)}</h2><p>Sending it to your website.</p><p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Try again</button><button class="btn alt" data-close>Close</button></div>`);
  const go = () => run(s, "Publishing…", async () => {
    await gh.publish([item]);
    store.del(id); tab = "site";
    watch(item.p.slug, (r, t) => r.ok && t.includes(item.p.rev), `${item.p.name} is live.`);
  });
  $("#ok", s).onclick = go; go();
}
function publishChosen() {
  if (!connected()) return connect(publishChosen);
  const list = picks.filter((p) => chosen.has(p.slug)).map((k) => withDraft(fromPick(k)));
  if (!list.length) return;
  const n = list.length, label = n === 1 ? list[0].name : `${n} products`;
  const s = openSheet(`<h2>Put ${esc(label)} on your website?</h2><p>${n === 1 ? "It goes" : "They go"} live in your template.</p><ul class="list">${list.map((p) => `<li class="row">${tile(p)}<b>${esc(p.name)}</b></li>`).join("")}</ul><p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Publish now</button><button class="btn alt" data-close>Not yet</button></div>`);
  $("#ok", s).onclick = () => run(s, "Publishing…", async () => {
    const items = list.map(forSite);
    // Newest first on the home page, in the order shown here.
    await gh.publish(items.reverse());
    list.forEach((p) => store.del(DRAFT + p.slug)); chosen.clear(); tab = "site";
    const last = items[0].p;
    watch(last.slug, (r, t) => r.ok && t.includes(last.rev), n === 1 ? `${label} is live.` : `All ${n} products are live.`);
  });
}
function takeDown() {
  if (!connected()) return connect(takeDown);
  const s = openSheet(`<h2>Take ${esc(live.name)} off the website?</h2><p>Its page and its spot on the home page go away, and links you shared to it stop working.</p><p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Take it off</button><button class="btn alt" data-close>Keep it live</button></div>`);
  $("#ok", s).onclick = () => run(s, "Taking it off…", async () => {
    const { slug, name } = live;
    await gh.takeDown(live); store.del(DRAFT + slug); tab = "site";
    watch(slug, (r) => r.status === 404, `${name} is off your website.`);
  });
}
async function run(s, label, work) {
  const b = $("#ok", s), was = b.textContent; b.disabled = true; b.textContent = label; $(".err", s).textContent = "";
  const lock = (e) => e.preventDefault(); sheet.addEventListener("cancel", lock);
  try { await work(); sheet.close(); toast("Sent. Your website updates in a minute or two…", 0); await home(); }
  catch (e) {
    b.disabled = false; b.textContent = was;
    if (e instanceof SignInError) { store.del(KEY); gh = github(null); keyProblem = e.message; connect(null, e.message, true); return; }
    if (e instanceof AccessError) { $(".err", s).innerHTML = ACCESS_HELP; return; }
    $(".err", s).textContent = e.message;
    if (e instanceof ChangedError) { b.textContent = live.pageSha ? "Load the newest version" : "OK"; b.onclick = () => { if (live.pageSha) store.del(DRAFT + live.slug); sheet.close(); home(); }; }
  } finally { sheet.removeEventListener("cancel", lock); }
}
/** Checks the real website until the change shows, so "live" always means live. */
async function watch(slug, ok, msg) {
  for (const wait of [8, 10, 12, 15, 20, 25, 30, 30, 30, 30]) {
    await new Promise((r) => setTimeout(r, wait * 1000));
    try { const r = await fetch(`${SITE}${slug}/?check=${Date.now()}`, { cache: "no-store" }); if (ok(r, await r.text())) return toast(msg, 6000); } catch { /* offline: try again */ }
  }
  toast("Saved, but the website is slow to update. Check it again in a few minutes.", 8000);
}

home();
