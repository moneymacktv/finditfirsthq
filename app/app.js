import { DESIGNS, REPO, designName, esc, slugify, isReserved, buyLink, render, github, stampNew, SignInError, ChangedError } from "./lib.js";

const app = document.getElementById("app"), sheet = document.getElementById("sheet"), toastEl = document.getElementById("toast");
const SITE = new URL("../", location.href).href;
const KEY = "fif-key", DRAFT = "fif-draft-";
const KEY_URL = "https://github.com/settings/personal-access-tokens/new?" + new URLSearchParams({
  name: "Find It First phone app", description: "Lets the Find It First app publish to the website", target_name: REPO.split("/")[0], expires_in: "366", contents: "write" });
const PAIRS = [["#FFD84D", "#FF8FB1"], ["#00C2FF", "#FF5CAA"], ["#7C4DFF", "#00E5FF"], ["#32DCC2", "#2685E4"], ["#FF705D", "#FFE27A"], ["#5BD75B", "#FFD84D"], ["#FF4FD8", "#7C4DFF"], ["#FF9F1C", "#2EC4B6"]];

const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del: (k) => { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};
let gh = github(store.get(KEY)), products = [], templates = {}, cur = null, live = null;
const $ = (s, r = document) => r.querySelector(s);
const clone = (o) => JSON.parse(JSON.stringify(o));
const connected = () => !!store.get(KEY);

let toastTimer;
function toast(msg, ms = 3500) { toastEl.textContent = msg; toastEl.classList.add("on"); clearTimeout(toastTimer); if (ms) toastTimer = setTimeout(() => toastEl.classList.remove("on"), ms); }
function openSheet(html, cls = "sh") { sheet.innerHTML = `<div class="${cls}">${html}</div>`; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; return sheet.firstElementChild; }
sheet.addEventListener("click", (e) => { if (e.target === sheet || e.target.closest("[data-close]")) sheet.close(); });

// ---------- home ----------
const tile = (p) => {
  const img = p.photo || p.photoUrl;
  return `<span class="tile" style="background:linear-gradient(135deg,${esc(p.copy.accent || "#32DCC2")},${esc(p.copy.accent2 || "#FFE27A")})">${img ? `<img src="${esc(img)}" alt="">` : esc(p.copy.emoji)}</span>`;
};
async function home(reload = true) {
  cur = null;
  document.title = "Find It First";
  if (reload) {
    app.innerHTML = `<div class="top"><h1>Find It First</h1><p>Your website, from your phone</p></div><div class="load">Loading your products…</div>`;
    try {
      const [list] = await Promise.all([gh.load(), loadTemplates()]);
      products = list;
    } catch (e) {
      if (e instanceof SignInError) { store.del(KEY); gh = github(null); toast(e.message, 6000); return home(); }
      $(".load").innerHTML = `<p>${esc(e.message)}</p><button class="btn" id="again">Try again</button>`;
      $("#again").onclick = () => home();
      return;
    }
  }
  const draftNew = readDraft("");
  app.innerHTML = `<div class="top"><h1>Find It First</h1><p>${products.length} ${products.length === 1 ? "product" : "products"} on your website</p></div><main>
    ${connected() ? "" : `<div class="key"><b>Look around, then connect to publish</b><p>You can try every design now. Publishing needs a one-time setup, about two minutes.</p><button class="btn" id="connect">Connect to publish</button></div>`}
    <ul class="list">${products.map((p, i) => `<li><button class="row" data-i="${i}">${tile(p)}<span><b>${esc(p.copy.headline)}</b><small>${p.readable ? esc(designName(p.design)) + (readDraft(p.slug) ? " · changes not published" : "") : "Made in a design this app can't edit"}</small></span><span class="go" aria-hidden="true">›</span></button></li>`).join("") || `<li class="row">No products yet.</li>`}</ul>
    <div class="stack"><button class="btn" id="add">${draftNew ? "Finish your new product" : "Add a product"}</button>
    <a class="btn alt" href="${esc(SITE)}" target="_blank" rel="noopener">Open website</a>
    ${connected() ? `<button class="btn bad" id="disconnect">Disconnect this phone</button>` : ""}</div></main>`;
  app.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => {
    const p = products[b.dataset.i];
    if (!p.readable) return window.open(SITE + p.slug + "/", "_blank", "noopener");
    edit(p);
  }));
  $("#add").onclick = () => (draftNew ? edit(blank()) : newProduct());
  if ($("#connect")) $("#connect").onclick = () => connect();
  if ($("#disconnect")) $("#disconnect").onclick = () => {
    const s = openSheet(`<h2>Disconnect this phone?</h2><p>You'll need a new key to publish again. Your website stays as it is.</p><div class="stack"><button class="btn" id="yes">Disconnect</button><button class="btn alt" data-close>Keep connected</button></div>`);
    $("#yes", s).onclick = () => { store.del(KEY); gh = github(null); sheet.close(); home(false); };
  };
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
const changed = () => !live.pageSha || pick(cur) !== pick(live);
function readDraft(slug) { try { return JSON.parse(store.get(DRAFT + slug)); } catch { return null; } }
function saveDraft() {
  const id = DRAFT + (live.pageSha ? live.slug : "");
  if (!changed()) return store.del(id);
  if (!store.set(id, JSON.stringify(cur))) toast("Your phone is out of space for drafts. Publish before you close the app.", 6000);
}

// ---------- editor ----------
const blank = () => ({ slug: "", name: "", design: "neonlight", readable: true, blurb: "", url: "", hasPhoto: false, photoUrl: "", pageSha: null, scripts: products.find((p) => p.scripts?.length)?.scripts || [],
  copy: { headline: "", subhead: "", bullets: [], who: "", why_trending: "", faq: [], emoji: "🛍️", accent: "#32DCC2", accent2: "#2685E4", cta_text: "Buy now" } });
function edit(p) {
  live = clone(p);
  const d = readDraft(p.pageSha ? p.slug : "");
  cur = clone(p);
  if (d && (d.pageSha || null) === (p.pageSha || null)) Object.assign(cur, d);
  editor();
}
const preview = (design) => render(templates[design], { ...cur, design }, { photoSrc: cur.photo || cur.photoUrl, preview: true });
function editor() {
  window.scrollTo(0, 0);
  const isNew = !live.pageSha;
  app.innerHTML = `<div class="bar"><button class="back" aria-label="Back">‹</button><h2>${esc(cur.name || "New product")}</h2><button id="full">See full page</button></div>
    <div class="reel" aria-label="Designs">${DESIGNS.map(([id, n]) => `<div class="shot" data-d="${id}"><iframe sandbox="" tabindex="-1" title="${n} preview"></iframe></div>`).join("")}</div>
    <div class="names">${DESIGNS.map(([id, n]) => `<button data-n="${id}">${n}${!isNew && live.design === id ? "<small>Live now</small>" : ""}</button>`).join("")}</div>
    <div class="edit"><ul class="list">
      <li><button class="row" id="words"><span><b>Words</b><small>Headline, benefits and questions</small></span><span class="go">›</span></button></li>
      <li><button class="row" id="colors"><span><b>Colors</b><small>Used in every design</small></span><span class="go sw" id="sw"></span></button></li>
      <li><button class="row" id="photo"><span><b>Photo</b><small id="photoNote"></small></span><span class="go">›</span></button></li>
      <li><button class="row" id="link"><span><b>Buy now link</b><small>Your affiliate tag is added for you</small></span><span class="go">›</span></button></li>
    </ul><div class="stack"><button class="btn alt" id="undo" hidden>Undo my changes</button>
    ${isNew ? "" : `<a class="btn alt" href="${esc(SITE + live.slug)}/" target="_blank" rel="noopener">Open live page</a><button class="btn bad" id="down">Take off the website</button>`}</div></div>
    <div class="foot"><button class="btn" id="publish"></button></div>`;
  $(".back").onclick = () => home(false);
  $("#full").onclick = () => { const s = openSheet(`<div class="bar"><h2>${designName(cur.design)}</h2><button data-close>Done</button></div><iframe sandbox="" title="Full page preview"></iframe>`, "full"); $("iframe", s).srcdoc = preview(cur.design); };
  $("#words").onclick = words; $("#colors").onclick = colors; $("#photo").onclick = photo; $("#link").onclick = link;
  $("#undo").onclick = () => { store.del(DRAFT + (isNew ? "" : live.slug)); if (isNew) return home(false); cur = clone(live); editor(); };
  if ($("#down")) $("#down").onclick = takeDown;
  $("#publish").onclick = publish;
  const reel = $(".reel");
  const center = (id, smooth) => { const s = $(`[data-d=${id}]`); reel.scrollTo({ left: s.offsetLeft - reel.offsetLeft - (reel.clientWidth - s.offsetWidth) / 2, behavior: smooth ? "smooth" : "instant" }); };
  app.querySelectorAll("[data-n],[data-d]").forEach((b) => (b.onclick = () => { choose(b.dataset.n || b.dataset.d); center(cur.design, true); }));
  // Swiping to a design chooses it, once the finger has moved it to the middle.
  let t, touched = false;
  for (const ev of ["touchstart", "wheel"]) reel.addEventListener(ev, () => (touched = true), { passive: true });
  reel.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(() => {
    if (!touched || !reel.isConnected) return;
    touched = false;
    const mid = reel.scrollLeft + reel.clientWidth / 2;
    const near = [...reel.children].reduce((a, b) => (Math.abs(b.offsetLeft - reel.offsetLeft + b.offsetWidth / 2 - mid) < Math.abs(a.offsetLeft - reel.offsetLeft + a.offsetWidth / 2 - mid) ? b : a));
    choose(near.dataset.d);
  }, 140); });
  center(cur.design);
  refresh(true);
}
function choose(id) { if (cur.design !== id) { cur.design = id; saveDraft(); } refresh(); }
function refresh(redraw) {
  if (redraw) app.querySelectorAll(".shot").forEach((s) => { const f = $("iframe", s); f.style.transform = `scale(${s.clientWidth / 390})`; f.srcdoc = preview(s.dataset.d); });
  app.querySelectorAll("[data-n]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.n === cur.design));
  app.querySelectorAll("[data-d]").forEach((b) => b.classList.toggle("on", b.dataset.d === cur.design));
  $("#sw").innerHTML = `<i style="background:${esc(cur.copy.accent)}"></i><i style="background:${esc(cur.copy.accent2)}"></i>`;
  $("#photoNote").textContent = cur.photo ? "New photo ready" : cur.photoUrl ? "Real photo on the page" : "None yet. Add a real photo of the item";
  $(".bar h2").textContent = cur.name || "New product";
  const c = changed();
  $("#undo").hidden = !c; $("#undo").textContent = live.pageSha ? "Undo my changes" : "Throw this draft away";
  $("#publish").disabled = !c; $("#publish").textContent = c ? `Publish in ${designName(cur.design)}` : "This is what's live now";
}
const done = () => { sheet.close(); saveDraft(); refresh(true); };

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
  const s = openSheet(`<h2>Buy now link</h2><p>Paste the product's address from amazon.com.</p><label>Amazon link<textarea id="l" autocapitalize="off" spellcheck="false">${esc(cur.url)}</textarea></label><p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Done</button></div>`);
  $("#ok", s).onclick = () => { try { cur.url = buyLink($("#l", s).value, live.url || cur.url); done(); } catch (e) { $(".err", s).textContent = e.message; } };
}
function newProduct() {
  const s = openSheet(`<h2>Add a product</h2><p>Start with these. You can add the rest while you see it in each design.</p>
    <label>Product name<input id="n" maxlength="70" placeholder="Mini desk vacuum"></label><label>Amazon link<textarea id="l" autocapitalize="off" spellcheck="false" placeholder="https://www.amazon.com/dp/…"></textarea></label>
    <p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Pick a design</button><button class="btn alt" data-close>Cancel</button></div>`);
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
function connect(then) {
  const s = openSheet(`<h2>Connect to publish</h2><p>This makes a key that works for your website only. It stays on this phone.</p>
    <ol class="steps"><li>Make the key on GitHub. Most of the form is filled in for you. Set these two things:
      <ul><li>Repository access: <b>Only select repositories</b>, then pick <b>finditfirsthq</b></li><li>Tap <b>Generate token</b> at the bottom, then copy it</li></ul>
      <a class="btn" href="${esc(KEY_URL)}" target="_blank" rel="noopener">Open GitHub</a></li>
    <li>Come back here and paste it.<label>Key<input id="k" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></label></li></ol>
    <p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Connect</button><button class="btn alt" data-close>Not now</button></div>`);
  $("#ok", s).onclick = async (e) => {
    const k = $("#k", s).value.trim(), err = (m) => ($(".err", s).textContent = m);
    if (!/^github_pat_\w{20,}$/.test(k)) return err(/^gh[a-z]_/.test(k) ? "That key opens your whole GitHub account. Use the button above to make one for this website only." : "The key starts with github_pat_. Copy it again and paste the whole thing.");
    e.target.disabled = true; e.target.textContent = "Checking…"; err("");
    const next = github(k);
    try { await next.canPublish(); } catch (x) { e.target.disabled = false; e.target.textContent = "Connect"; return err(x instanceof SignInError ? "GitHub didn't accept this key for finditfirsthq. Check that you picked that repository, then make a new key." : x.message); }
    if (!store.set(KEY, k)) return err("This browser won't let the app remember the key. Turn off private browsing and try again.");
    gh = next; sheet.close(); toast("Connected. You can publish from this phone now.");
    if (then) then(); else home(false);
  };
}
function publish() {
  if (!connected()) return connect(publish);
  if (!cur.copy.headline || !cur.copy.subhead || !cur.copy.bullets.length) { words(); $(".err", sheet).textContent = "Fill in the headline, the line under it, and at least one benefit before you publish."; return; }
  const s = openSheet(`<h2>Publish ${esc(cur.name)}?</h2><p>It goes live on your website in the ${designName(cur.design)} design.</p><p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Publish now</button><button class="btn alt" data-close>Keep editing</button></div>`);
  $("#ok", s).onclick = () => run(s, "Publishing…", async () => {
    const p = stampNew({ ...cur, hasPhoto: cur.hasPhoto || !!cur.photo });
    await gh.publish(p, templates[p.design], cur.photo && cur.photo.split(",")[1]);
    store.del(DRAFT + (live.pageSha ? live.slug : ""));
    watch(p.slug, (r, t) => r.ok && t.includes(p.rev), `${p.name} is live.`);
  });
}
function takeDown() {
  if (!connected()) return connect(takeDown);
  const s = openSheet(`<h2>Take ${esc(live.name)} off the website?</h2><p>Its page and its spot on the home page go away, and links you shared to it stop working.</p><p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Take it off</button><button class="btn alt" data-close>Keep it live</button></div>`);
  $("#ok", s).onclick = () => run(s, "Taking it off…", async () => {
    const { slug, name } = live;
    await gh.takeDown(live); store.del(DRAFT + slug);
    watch(slug, (r) => r.status === 404, `${name} is off your website.`);
  });
}
async function run(s, label, work) {
  const b = $("#ok", s), was = b.textContent; b.disabled = true; b.textContent = label; $(".err", s).textContent = "";
  const lock = (e) => e.preventDefault(); sheet.addEventListener("cancel", lock);
  try { await work(); sheet.close(); toast("Sent. Your website updates in a minute or two…", 0); await home(); }
  catch (e) {
    b.disabled = false; b.textContent = was;
    if (e instanceof SignInError) { store.del(KEY); gh = github(null); connect(); $(".err", sheet).textContent = e.message; return; }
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
