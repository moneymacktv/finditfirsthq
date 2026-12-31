import { DESIGNS, REPO, designName, esc, slugify, isReserved, buyLink, render, github, stampNew, SignInError, AccessError, ChangedError, steps, tiktokLink } from "./lib.js?v=6";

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
let tiktokOn = false, paused = false, openNext = "", viewing = null, loadedAt = 0;
const pageLive = new Map();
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
  cur = null; viewing = null;
  app.classList.remove("hasbar");
  document.title = "Find It First";
  if (reload) {
    app.innerHTML = `<div class="top"><h1>Find It First</h1><p>Pick a product, then watch it launch.</p></div><div class="load">Loading your products…</div>`;
    try {
      const [list] = await Promise.all([gh.load(), loadTemplates()]);
      ({ products, picks, tiktok: tiktokOn, paused } = list); loadedAt = Date.now();
    } catch (e) {
      if (e instanceof SignInError) { store.del(KEY); gh = github(null); keyProblem = e.message; return home(); }
      $(".load").innerHTML = `<p>${esc(e.message)}</p><button class="btn" id="again">Try again</button>`;
      $("#again").onclick = () => home();
      return;
    }
  }
  if (openNext) { const p = products.find((x) => x.slug === openNext); openNext = ""; if (p) return launch(p); }
  chosen = new Set([...chosen].filter((slug) => picks.some((p) => p.slug === slug)));
  const draftNew = readDraft("");
  app.innerHTML = `<div class="top"><h1>Find It First</h1><p>Pick a product, then watch it launch.</p></div>
    <div class="tabs"><button data-t="picks" aria-pressed="${tab === "picks"}">Pick products</button><button data-t="site" aria-pressed="${tab === "site"}">My launches (${products.length})</button></div><main>
    ${connected() ? `<p class="ok">✓ Connected. This phone can publish.</p>` : `<div class="key"><b>${keyProblem ? "Connect again to publish" : "Connect once to publish"}</b><p>${keyProblem ? esc(keyProblem) : "Already copied your key? Tap below and paste it."}</p><button class="btn" id="connect">Paste my key</button></div>`}
    ${tab === "picks" ? picksHtml(draftNew) : siteHtml()}</main>${tab === "picks" ? `<div class="foot" id="bulk" hidden><button class="btn"></button></div>` : ""}`;
  app.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { tab = b.dataset.t; home(false); window.scrollTo(0, 0); }));
  app.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => {
    launch(products.find((p) => p.slug === b.dataset.i));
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
const stepsOf = (p) => steps(p, { tiktok: tiktokOn, paused, pageLive: pageLive.get(p.slug) !== false });
const soon = (l) => new Date(l.post_at) - Date.now() < 60000;
/** "today at 6 PM", in this phone's own time. */
function dayTime(iso) {
  const t = new Date(iso), day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()), n = Math.round((day(t) - day(new Date())) / 864e5);
  const d = n === 0 ? "today" : n === 1 ? "tomorrow" : t.toLocaleDateString("en-US", n > 0 && n < 7 ? { weekday: "long" } : { weekday: "long", month: "short", day: "numeric" });
  return `${d} at ${t.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "")}`;
}
const NEXT = { page: "Going live now", video: "Making the video", ok: "Watch the video and OK it", tiktok: "Going out on TikTok", site: "Adding the video to your website" };
function nextUp(p) {
  const s = stepsOf(p), n = s.find((x) => x.state === "you") || s.find((x) => x.state === "now");
  if (!n) return { text: "Launched everywhere", you: false };
  if (n.state === "you" && n.id === "video") return { text: p.launch?.video === "stuck" ? "Needs your help" : "No video yet", you: p.launch?.video === "stuck" };
  if (n.state === "you" && n.id === "tiktok") return { text: !tiktokOn ? "Ready to post on TikTok" : p.launch?.post_at ? "Paused until your TikTok profile is ready" : "Pick when to post it", you: true };
  if (n.id === "tiktok" && p.launch?.video === "approved" && !soon(p.launch)) return { text: `Posts ${dayTime(p.launch.post_at)}`, you: false };
  return { text: n.id === "video" && p.launch?.video === "queued" ? "Video is in line" : NEXT[n.id], you: n.state === "you" };
}
function siteHtml() {
  const rows = products.map((p) => ({ p, s: stepsOf(p), n: nextUp(p) })).sort((a, b) => b.n.you - a.n.you);
  return `<ul class="list">${rows.map(({ p, s, n }) => `<li><button class="row" data-i="${p.slug}">${tile(p)}<span class="grow"><b>${esc(p.name)}</b><small${n.you ? ' class="you"' : ""}>${esc(n.text)}</small><span class="dots" role="img" aria-label="${s.filter((x) => x.state === "done").length} of ${s.length} steps done">${s.map((x) => `<i class="${x.state}"></i>`).join("")}</span></span><span class="go" aria-hidden="true">›</span></button></li>`).join("") || `<li class="row">Nothing here yet. Pick a product to start.</li>`}</ul>
    <div class="stack"><a class="btn alt" href="${esc(SITE)}" target="_blank" rel="noopener">Open website</a>${connected() ? `<button class="btn bad" id="disconnect">Disconnect this phone</button>` : ""}</div>`;
}

// ---------- one product's launch ----------
const POST = `<button class="btn" data-a="now">Post it now</button><button class="btn alt" data-a="time">Pick a time</button>`;
function launch(p) {
  viewing = p; cur = null;
  app.classList.remove("hasbar");
  const l = p.launch || {}, v = l.video || "none", s = stepsOf(p), page = SITE + p.slug + "/", clip = l.file ? new URL(l.file, SITE).href : "";
  const note = l.note ? `<p>${esc(l.note)}</p>` : "", showClip = clip && ["ready", "approved", "posting"].includes(v);
  const player = showClip ? `<video class="clip" src="${esc(clip)}#t=0.1" controls playsinline preload="metadata"></video>` : "";
  const caption = l.caption ? `<p class="cap">${esc(l.caption)}</p>` : "";
  const body = {
    pick: "",
    page: pageLive.get(p.slug) === false ? `<p>Your website is updating. This takes a minute or two.</p>` : `<div class="acts"><a class="btn alt" href="${esc(page)}" target="_blank" rel="noopener">Open page</a>${p.readable ? `<button class="btn alt" data-a="edit">Edit page</button>` : ""}</div>`,
    video: v === "none" ? `<p>Your avatar holds the product and talks about it.</p><div class="acts"><button class="btn" data-a="queue">Make the video</button></div>`
      : v === "stuck" ? `${note || "<p>Claude left a question in your project chat.</p>"}<div class="acts"><button class="btn" data-a="queue">Try again</button></div>`
      : v === "queued" ? (note || `<p>In line. Claude makes videos each evening${p.hasPhoto ? "." : ". Add a photo of the item before then and he'll hold the right one."}</p>`) + (!p.hasPhoto && p.readable ? `<div class="acts"><button class="btn alt" data-a="photo">Add a photo</button></div>` : "")
      : v === "making" ? (note || `<p>Being made now. It shows up here when it's ready.</p>`) : "",
    ok: v === "ready" ? `${note}${player}${caption}<div class="acts one">${tiktokOn ? POST : `<button class="btn" data-a="approve">Looks good</button>`}<button class="btn alt" data-a="caption">Edit the caption</button><button class="btn alt" data-a="change">Change the video</button></div>` : "",
    tiktok: v === "posted" ? `<div class="acts"><a class="btn alt" href="${esc(l.tiktok || "https://www.tiktok.com/@finditfirsthq")}" target="_blank" rel="noopener">Watch on TikTok</a></div>`
      : v === "posting" ? `<p>On its way to TikTok now. The link shows up here in a minute or two.</p>${player}${caption}`
      : v !== "approved" ? "" : `${tiktokOn ? note + `<p>${!l.post_at ? "When should it go on TikTok?" : paused ? `You paused posting until your TikTok profile is right. When it is, tap the button and this posts ${soon(l) ? "right away" : dayTime(l.post_at)}.` : soon(l) ? "Posting in a minute or two." : `Posts ${dayTime(l.post_at)}.`}</p>` : `<p>Automatic posting isn't connected yet, so this one is yours to post. Turn on TikTok's AI-generated and paid promotion labels.</p>`}${player}${caption}
        <div class="acts one">${tiktokOn ? `${paused && l.post_at ? `<button class="btn" data-a="resume">My TikTok profile is ready</button>` : ""}${l.post_at && !paused && soon(l) ? `<button class="btn alt" data-a="time">Change the time</button>` : l.post_at ? POST.replace("Pick a time", "Change the time").replace('"btn"', '"btn alt"') : POST}<button class="btn alt" data-a="hold">Don't post it</button>` : `<button class="btn" data-a="share">Send video to TikTok</button><button class="btn alt" data-a="copy">Copy the caption</button>`}<button class="btn alt" data-a="posted">I posted it</button></div>`,
    site: p.onVideos ? `<div class="acts"><a class="btn alt" href="${esc(SITE)}videos/" target="_blank" rel="noopener">Open Videos tab</a></div>` : v === "posted" ? `<p>Claude adds it at the next check.</p>` : "",
  };
  const n = s.filter((x) => x.state === "done").length, word = { done: "Done", now: "Happening now", you: "Your turn", wait: "Not yet" };
  app.innerHTML = `<div class="bar"><button class="back" aria-label="Back">‹</button><h2>${esc(p.name)}</h2><button id="again">Refresh</button></div>
    <main><div class="lead">${tile(p)}<div><b>${n === s.length ? "Launched everywhere" : `${n} of ${s.length} steps done`}</b><small>${esc(n === s.length ? "Nothing left to do." : nextUp(p).text)}</small></div></div>
    <ol class="track">${s.map((x) => `<li class="${x.state}"><i aria-hidden="true"></i><div><b>${x.title}</b><span class="sr">${word[x.state]}</span>${body[x.id]}</div></li>`).join("")}</ol></main>`;
  $(".back").onclick = () => { tab = "site"; home(false); };
  $("#again").onclick = () => reopen(p.slug);
  app.querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => ACTIONS[b.dataset.a](p, l, clip, b)));
  // Fetched ahead, because the phone only opens its share menu right after a tap.
  if ($('[data-a="share"]')) getClip(clip);
}
function reopen(slug) { tab = "site"; openNext = slug; return home(); }
const clips = new Map();
const getClip = (url) => { if (!clips.has(url)) clips.set(url, fetch(url).then((r) => { if (!r.ok) throw 0; return r.blob(); }).then((b) => { const f = new File([b], "find-it-first.mp4", { type: "video/mp4" }); clips.set(url, f); return f; }).catch(() => { clips.delete(url); return null; })); return clips.get(url); };
/** Asks once, saves the change, then shows the launch again. */
function move(p, { title, text, button, field = "", change, message }) {
  if (!connected()) return connect(() => move(p, { title, text, button, field, change, message }));
  live = p;
  const s = openSheet(`<h2>${title}</h2><p>${text}</p>${field}<p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">${button}</button><button class="btn alt" data-close>Not now</button></div>`);
  $("#ok", s).onclick = () => {
    let next; try { next = change(s); } catch (e) { $(".err", s).textContent = e.message; return; }
    run(s, "Saving…", async () => { await gh.setLaunch(p, next.set, message, next.link, next.top); openNext = p.slug; tab = "site"; }, "Saved.");
  };
}
const local = (t) => new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
/** Your OK for exactly this video and caption, with the time it goes out. */
const approve = (p, t) => ({ set: { video: "approved", note: "", approved_file: p.launch.file, approved_caption: p.launch.caption || "", post_at: t.toISOString().slice(0, 19) + "Z" } });
const ACTIONS = {
  edit: (p) => edit(p),
  photo: (p) => { edit(p); photo(); },
  queue: (p) => move(p, { title: "Make the video?", text: "It joins the line, and Claude makes it in the evening. You see it before it's posted.", button: "Make the video", change: () => ({ set: { video: "queued", note: "" } }), message: `Queue video for ${p.name} from phone` }),
  approve: (p) => move(p, { title: "Happy with this video?", text: "Next you post it on TikTok from your phone.", button: "Yes, it's good", change: () => ({ set: { video: "approved", note: "" } }), message: `Approve ${p.name} video from phone` }),
  now: (p) => move(p, { title: "Post this to TikTok now?", text: `It goes out on @finditfirsthq ${paused ? "as soon as you say your TikTok profile is ready" : "in a minute or two"}, with this caption and the AI-generated label. Then it's added to your website. Once it's out, it can't be stopped from here.`, button: "Yes, post it now", change: () => approve(p, new Date()), message: `Approve ${p.name} video from phone` }),
  time: (p, l) => move(p, { title: "When should it post?", text: "Any day, any time. It goes out on @finditfirsthq with this caption and the AI-generated label, then it's added to your website.", button: "Save the time", field: `<label>Day and time<input id="when" type="datetime-local" value="${local(l.post_at && !soon(l) ? new Date(l.post_at) : new Date(Math.ceil((Date.now() + 9e5) / 36e5) * 36e5))}"></label>`,
    change: (s) => { const t = new Date($("#when", s).value); if (isNaN(t)) throw new Error("Pick a day and time first."); if (t < Date.now()) throw new Error("That time has passed. Pick a later one."); if (t > Date.now() + 60 * 864e5) throw new Error("Pick a day within the next two months."); return approve(p, t); }, message: `Schedule ${p.name} video from phone` }),
  resume: (p, l) => move(p, { title: "Is your TikTok profile right?", text: `Posting turns back on, and this video posts ${soon(l) ? "right away" : dayTime(l.post_at)}. So does anything else you've approved with a time.`, button: "Yes, start posting", change: () => ({ set: {}, top: { paused: false } }), message: `Start posting again: TikTok profile is ready (${p.name}) from phone` }),
  hold: (p) => move(p, { title: "Stop this post?", text: "The video goes back to waiting for your OK.", button: "Don't post it", change: () => ({ set: { video: "ready", note: "", post_at: undefined } }), message: `Hold ${p.name} video from phone` }),
  change: (p) => move(p, { title: "What should change in the video?", text: "Say it in your own words. Claude makes a new version in the evening, which uses another HeyGen video.", button: "Send", field: `<label>Your change<textarea id="c" rows="4" maxlength="600"></textarea></label>`,
    change: (s) => { const t = $("#c", s).value.trim(); if (!t) throw new Error("Write what you want changed."); return { set: { video: "queued", change: t, note: "" } }; }, message: `Ask for a change to ${p.name} video from phone` }),
  caption: (p, l) => move(p, { title: "Edit the caption", text: "This is the text under your TikTok. The video stays the same.", button: "Save caption", field: `<label>Caption<textarea id="cap" rows="7" maxlength="2000">${esc(l.caption || "")}</textarea></label>`,
    change: (s) => { const t = $("#cap", s).value.trim(); if (!t) throw new Error("Write a caption first."); return { set: { caption: t } }; }, message: `Edit ${p.name} caption from phone` }),
  posted: (p) => move(p, { title: "Paste the TikTok link", text: "On your video, tap Share, then Copy link. It then shows on your website too.", button: "Add it to my website", field: `<label>TikTok link<textarea id="t" autocapitalize="off" spellcheck="false"></textarea></label>`,
    change: (s) => { const t = tiktokLink($("#t", s).value); return { set: { video: "posted", tiktok: t.url, note: "" }, link: t.full ? t.url : "" }; }, message: `Add ${p.name} TikTok from phone` }),
  copy: async (p, l) => { try { await navigator.clipboard.writeText(l.caption || ""); toast("Caption copied."); } catch { toast("Press and hold the caption to copy it."); } },
  share: async (p, l, clip, b) => {
    let f = clips.get(clip);
    if (!(f instanceof File)) { b.disabled = true; b.textContent = "Getting the video…"; f = await getClip(clip); b.disabled = false; b.textContent = "Send video to TikTok"; if (!f) return toast("The video didn't load. Try again in a minute."); return toast("Ready. Tap it once more."); }
    if (!navigator.canShare?.({ files: [f] })) return window.open(clip, "_blank", "noopener");
    try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== "AbortError") toast("Your phone couldn't share it. Press and hold the video to save it."); }
  },
};
// Claude moves launches along while the app is closed, so look again when it comes back.
document.addEventListener("visibilitychange", () => {
  if (document.hidden || sheet.open || cur || Date.now() - loadedAt < 60000 || !connected()) return;
  if (viewing) reopen(viewing.slug); else if (tab === "site") home();
});
function bulkBar() {
  const n = chosen.size;
  $("#bulk").hidden = !n; app.classList.toggle("hasbar", !!n);
  $("#bulk .btn").textContent = n === 1 ? "Launch 1 product" : `Launch ${n} products`;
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
  viewing = null;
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
  $(".back").onclick = () => { const p = isLive && products.find((x) => x.slug === live.slug); if (p) launch(p); else home(false); };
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
  $("#publish").disabled = !c; $("#publish").textContent = !c ? "This is what's live now" : live.pageSha ? "Update my website" : "Launch it";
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
    store.del(id); tab = "site"; openNext = item.p.slug;
    watch(item.p.slug, (r, t) => r.ok && t.includes(item.p.rev), `${item.p.name} is live.`);
  });
  $("#ok", s).onclick = go; go();
}
function publishChosen() {
  if (!connected()) return connect(publishChosen);
  const list = picks.filter((p) => chosen.has(p.slug)).map((k) => withDraft(fromPick(k)));
  if (!list.length) return;
  const n = list.length, label = n === 1 ? list[0].name : `${n} products`;
  const s = openSheet(`<h2>Launch ${esc(label)}?</h2><p>${n === 1 ? "The page goes" : "The pages go"} live now, and Claude starts on ${n === 1 ? "the video" : "the videos"}. Nothing is posted on TikTok until you OK it.</p><ul class="list">${list.map((p) => `<li class="row">${tile(p)}<b>${esc(p.name)}</b></li>`).join("")}</ul><p class="err" role="alert"></p><div class="stack"><button class="btn" id="ok">Launch</button><button class="btn alt" data-close>Not yet</button></div>`);
  $("#ok", s).onclick = () => run(s, "Publishing…", async () => {
    const items = list.map(forSite);
    // Newest first on the home page, in the order shown here.
    await gh.publish(items.reverse());
    list.forEach((p) => store.del(DRAFT + p.slug)); chosen.clear(); tab = "site";
    const last = items[0].p; if (n === 1) openNext = last.slug;
    watch(last.slug, (r, t) => r.ok && t.includes(last.rev), n === 1 ? `${label} is live.` : `All ${n} products are live.`, items.map((x) => x.p.slug));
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
async function run(s, label, work, said = "Sent. Your website updates in a minute or two…") {
  const b = $("#ok", s), was = b.textContent; b.disabled = true; b.textContent = label; $(".err", s).textContent = "";
  const lock = (e) => e.preventDefault(); sheet.addEventListener("cancel", lock);
  try { await work(); sheet.close(); toast(said, said === "Saved." ? 3500 : 0); await home(); }
  catch (e) {
    b.disabled = false; b.textContent = was;
    if (e instanceof SignInError) { store.del(KEY); gh = github(null); keyProblem = e.message; connect(null, e.message, true); return; }
    if (e instanceof AccessError) { $(".err", s).innerHTML = ACCESS_HELP; return; }
    $(".err", s).textContent = e.message;
    if (e instanceof ChangedError) { b.textContent = live.pageSha ? "Load the newest version" : "OK"; b.onclick = () => { if (cur && live.pageSha) store.del(DRAFT + live.slug); if (viewing) openNext = viewing.slug; sheet.close(); home(); }; }
  } finally { sheet.removeEventListener("cancel", lock); }
}
/** Checks the real website until the change shows, so "live" always means live. */
async function watch(slug, ok, msg, all = [slug]) {
  const settle = (is) => { all.forEach((x) => (is === null ? pageLive.delete(x) : pageLive.set(x, is))); if (viewing && all.includes(viewing.slug) && !sheet.open) launch(viewing); };
  settle(false);
  for (const wait of [8, 10, 12, 15, 20, 25, 30, 30, 30, 30]) {
    await new Promise((r) => setTimeout(r, wait * 1000));
    try { const r = await fetch(`${SITE}${slug}/?check=${Date.now()}`, { cache: "no-store" }); if (ok(r, await r.text())) { settle(null); return toast(msg, 6000); } } catch { /* offline: try again */ }
  }
  settle(null);
  toast("Saved, but the website is slow to update. Check it again in a few minutes.", 8000);
}

home();
