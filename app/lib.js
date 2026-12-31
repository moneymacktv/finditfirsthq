// Find It First phone app: page building, page reading, and saving to GitHub.
// The page templates and the fields match shop.py (Trend Shop on the Mac), so either one can publish a product.
export const REPO = "moneymacktv/finditfirsthq", BRANCH = "main", TAG = "finditfirst0b-20";
export const SITE_NAME = "Find It First";
export const DESIGNS = [["neonlight", "Neon Light"], ["neon", "Neon Dark"], ["clean", "Clean"], ["bold", "Bold"]];
export const designName = (id) => (DESIGNS.find((d) => d[0] === id) || [0, "Custom"])[1];
const RESERVED = ["app", "videos", "tiktok", "instagram", "youtube", "assets"];
const DISCLOSURE = "As an Amazon Associate I earn from qualifying purchases. This page has affiliate links: if you buy through them I may earn a commission at no extra cost to you.";

export const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" }[c]));
const hex = (v, d) => (/^#[0-9a-f]{6}$/i.test(v || "") ? v : d);
export const slugify = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
export const isReserved = (s) => RESERVED.includes(s);
const longDate = (d) => d.toLocaleDateString("en-US", { month: "long", day: "2-digit", year: "numeric" });
const localIso = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);

// ---------- Amazon links ----------
export const asinOf = (u) => (String(u || "").match(/(?:\/(?:dp|gp\/product|gp\/aw\/d)\/|^)([A-Z0-9]{10})(?=[/?#]|$)/i) || [])[1]?.toUpperCase() || null;
/** Turns what was pasted into a Buy now link with the affiliate tag. The live link is kept untouched for the same product. */
export function buyLink(input, current) {
  const s = String(input || "").trim();
  if (current && s === current) return current;
  const m = s.match(/https?:\/\/\S+/i);
  const raw = m ? m[0] : s;
  if (m) {
    let host = "";
    try { host = new URL(raw).hostname.toLowerCase(); } catch { /* handled below */ }
    if (/^(a\.co|amzn\.to|amzn\.eu)$/.test(host)) throw new Error("That is Amazon's short share link, which can't carry your affiliate tag. Open it in your browser, then copy the long address that has /dp/ in it.");
    if (!/^(www\.|m\.|smile\.)?amazon\.com$/.test(host)) throw new Error("Paste a link from amazon.com.");
  }
  const asin = asinOf(raw);
  if (!asin) throw new Error("I can't find the product in that link. Open the product on Amazon and copy the address that has /dp/ in it.");
  if (current && asinOf(current) === asin) return current;
  return `https://www.amazon.com/dp/${asin}?tag=${TAG}`;
}

// ---------- building a product page ----------
/** p: {slug,name,design,copy,blurb,url,published_at,rev,scripts,hasPhoto}. photoSrc overrides the picture for previews. */
export function render(tpl, p, { photoSrc, preview } = {}) {
  const c = p.copy, photo = photoSrc || (p.hasPhoto ? "photo.jpg" : "");
  const data = { v: 1, name: p.name, slug: p.slug, design: p.design, copy: c, blurb: p.blurb, url: p.url, published_at: p.published_at, rev: p.rev };
  const vals = {
    site_name: SITE_NAME, title: esc(p.name), headline: esc(c.headline || p.name), subhead: esc(c.subhead),
    emoji: esc(c.emoji || "🛍️"), accent: hex(c.accent, "#00f0ff"), accent2: hex(c.accent2, "#ff2bd6"),
    bullets_html: c.bullets.map((b) => `<li>${esc(b)}</li>`).join(""), who_html: esc(c.who), why_html: esc(c.why_trending || p.blurb),
    faq_html: c.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join(""),
    cta_url: esc(p.url), cta_text: esc(c.cta_text || "Buy now"), disclosure: esc(DISCLOSURE), updated: longDate(new Date()), home_url: "../",
    photo_html: photo ? `<img class="photo" src="${esc(photo)}" alt="${esc(p.name)}" onerror="this.remove()">` : "",
    extra_html: preview ? "" : `<script type="application/json" id="fif-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>\n${(p.scripts || []).join("\n")}`,
  };
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vals[k] ?? "");
}

// ---------- reading a product page (made here or on the Mac) ----------
export function parsePage(html, slug) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const own = doc.getElementById("fif-data");
  const scripts = [...doc.querySelectorAll("script")].filter((s) => s !== own).map((s) => s.outerHTML);
  const url = doc.querySelector("a.btn")?.getAttribute("href") || "";
  if (own) {
    try {
      const d = JSON.parse(own.textContent);
      if (d.copy && d.design) return { slug, name: d.name, design: d.design, copy: d.copy, blurb: d.blurb || "", url: url || d.url, published_at: d.published_at, rev: d.rev, scripts };
    } catch { /* fall through and read the page itself */ }
  }
  const text = (sel) => doc.querySelector(sel)?.textContent.trim() || "";
  const css = doc.querySelector("style")?.textContent || "";
  const design = doc.querySelector("main .card") ? "bold" : doc.querySelector(".pill") ? "clean" : css.includes("--ad:") ? "neonlight" : css.includes("background:#07071a") ? "neon" : null;
  const col = (v) => (css.match(new RegExp(`--${v}:\\s*(#[0-9a-fA-F]{6})`)) || [])[1];
  if (!design || !doc.querySelector("h1") || !url) return null;
  const para = {};
  doc.querySelectorAll("section, .card").forEach((s) => {
    const h = s.querySelector("h2")?.textContent || "", t = s.querySelector(":scope > p")?.textContent.trim();
    if (!t) return;
    if (/why/i.test(h)) para.why = t; else para.who = t;
  });
  return {
    slug, design, url, scripts, blurb: "", rev: null, published_at: null,
    name: doc.title.split(" · ")[0].trim() || slug,
    copy: {
      headline: text("h1"), subhead: text(".sub"), bullets: [...doc.querySelectorAll("ul.pts li")].map((l) => l.textContent.trim()),
      who: para.who || "", why_trending: para.why || "",
      faq: [...doc.querySelectorAll("details")].map((d) => ({ q: d.querySelector("summary")?.textContent.trim() || "", a: d.querySelector("p")?.textContent.trim() || "" })),
      emoji: text(".art").slice(0, 8) || "🛍️", accent: col("a"), accent2: col("b"),
      cta_text: (text("a.btn") || "Buy now").replace(/\s*→$/, ""),
    },
  };
}

// ---------- home page: only the one product's card is touched ----------
const cardRe = (slug) => new RegExp(`<a\\b[^>]*\\bhref="${slug}/"[^>]*>[\\s\\S]*?</a>`);
const GRID = '<div class="g">';
export function indexCards(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return [...doc.querySelectorAll(".g a.c")].map((a) => ({
    slug: (a.getAttribute("href") || "").replace(/^\.\//, "").replace(/\/$/, ""),
    emoji: a.querySelector(".e")?.textContent || "🛍️", headline: a.querySelector(".n")?.textContent || "", blurb: a.querySelector(".w")?.textContent || "",
  })).filter((c) => /^[a-z0-9-]{1,60}$/.test(c.slug));
}
const stampDate = (h) => h.replace(/Updated [A-Z][a-z]+ \d{2}, \d{4}\./, `Updated ${longDate(new Date())}.`);
export function putCard(html, p) {
  const card = `<a class="c" href="${p.slug}/"><div class="e">${esc(p.copy.emoji)}</div><div class="n">${esc(p.copy.headline)}</div><div class="w">${esc(p.blurb)}</div></a>`;
  if (cardRe(p.slug).test(html)) return stampDate(html.replace(cardRe(p.slug), () => card));
  if (!html.includes(GRID)) throw new Error("The home page has a new layout this app doesn't know, so nothing was changed.");
  return stampDate(html.replace(GRID, () => GRID + card).replace("<p>First picks coming soon.</p>", ""));
}
export const dropCard = (html, slug) => stampDate(html.replace(cardRe(slug), ""))
  .replace(GRID + "</div>", GRID + "<p>First picks coming soon.</p></div>");

// ---------- launches: where each product is on its way to TikTok ----------
// Saved in app/launches.json: {tiktok: true once posting is connected, paused: true while nothing may go out, launches: {slug: {name, video, script, caption, file, note, change, post_at, tiktok, ...}}}
// post_at is when an approved video goes on TikTok. launch_post.py on the server posts it then, and marks it "posting" while it does.
// video: queued > making > ready > approved > posted. "stuck" means Claude needs something and says so in note.
export const LAUNCHES = "app/launches.json", VIDEOS = "videos.json";
const noLaunches = () => ({ tiktok: false, launches: {} });
const videoUrl = (v) => (typeof v === "string" ? v : v?.url || "");
/** A link copied on a phone is often a short one. Claude turns those into the full address later. */
export function tiktokLink(input) {
  const s = (String(input || "").match(/https?:\/\/\S+/i) || [])[0] || "";
  let u; try { u = new URL(s); } catch { throw new Error("Paste the link from TikTok. Tap Share on your video, then Copy link."); }
  if (!/(^|\.)tiktok\.com$/.test(u.hostname.toLowerCase())) throw new Error("That isn't a TikTok link. Tap Share on your video, then Copy link.");
  const full = u.pathname.match(/^\/@[\w.-]+\/video\/\d{8,}/);
  if (!full && !/^(vm|vt)\./i.test(u.hostname) && !/^\/t\//.test(u.pathname)) throw new Error("That link opens a profile, not a video. Open your video, tap Share, then Copy link.");
  return { url: "https://" + u.hostname.toLowerCase() + (full ? full[0] : u.pathname), full: !!full };
}
/** The six steps every product goes through. state: done, now (moving by itself), you (needs a tap), wait. */
export function steps(p, { tiktok = false, paused = false, pageLive = true } = {}) {
  const l = p.launch || {}, v = l.video || "none", ok = ["approved", "posting", "posted"].includes(v), made = ok || v === "ready", posted = v === "posted";
  return [
    { id: "pick", title: "Picked", state: "done" },
    { id: "page", title: "Page on your website", state: pageLive ? "done" : "now" },
    { id: "video", title: "Video made", state: made ? "done" : v === "none" || v === "stuck" ? "you" : "now" },
    { id: "ok", title: "Your OK", state: ok ? "done" : made ? "you" : "wait" },
    { id: "tiktok", title: "Posted on TikTok", state: posted ? "done" : v === "posting" ? "now" : v === "approved" ? (tiktok && l.post_at && !paused ? "now" : "you") : "wait" },
    { id: "site", title: "Video on your website", state: p.onVideos ? "done" : posted ? "now" : "wait" },
  ];
}

// ---------- GitHub ----------
/** GitHub no longer knows this key (mistyped, expired or deleted). */
export class SignInError extends Error {}
/** The key is real but has no permission to change the website. It can be fixed on GitHub without making a new one. */
export class AccessError extends Error {}
export class ChangedError extends Error {}
export function github(token) {
  async function api(path, method = "GET", body) {
    const headers = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
    if (token) headers.Authorization = "Bearer " + token;
    if (body) headers["Content-Type"] = "application/json";
    let r;
    try { r = await fetch(`https://api.github.com/repos/${REPO}/${path}`, { method, headers, cache: "no-store", body: body && JSON.stringify(body) }); }
    catch { throw new Error("No connection. Check your internet and try again."); }
    if (r.ok) return r.json();
    if (r.status === 401) throw new SignInError("GitHub doesn't recognize this key anymore. It may have been deleted, replaced or expired.");
    const why = String((await r.json().catch(() => ({}))).message || "");
    if (r.status === 429 || r.headers.get("retry-after") || /rate limit|abuse/i.test(why)) throw new Error("GitHub is asking to slow down. Wait a few minutes and try again.");
    if (token && method !== "GET" && (r.status === 403 || r.status === 404)) throw new AccessError("Your key works, but it isn't allowed to change finditfirsthq yet.");
    if (r.status === 403) throw new Error("GitHub is asking to slow down. Wait a few minutes and try again.");
    const e = new Error(`GitHub had a problem (${r.status}). Nothing was published.`); e.status = r.status; throw e;
  }
  const raw = async (sha, path) => {
    let r;
    try { r = await fetch(`https://raw.githubusercontent.com/${REPO}/${sha}/${path}`); } catch { throw new Error("No connection. Check your internet and try again."); }
    if (!r.ok) throw new Error("Couldn't load the website. Try again in a moment.");
    return r.text();
  };
  async function head() {
    const sha = (await api(`git/ref/heads/${BRANCH}`)).object.sha;
    const t = await api(`git/trees/${sha}?recursive=1`);
    return { sha, tree: t.sha, files: new Map(t.tree.filter((f) => f.type === "blob").map((f) => [f.path, f.sha])) };
  }
  const readJson = async (h, path, fallback) => { if (!h.files.has(path)) return fallback; try { return JSON.parse(await raw(h.sha, path)); } catch (e) { if (e instanceof SyntaxError) return fallback; throw e; } };
  const readLaunches = async (h) => { const d = await readJson(h, LAUNCHES, null); return d && d.launches ? d : noLaunches(); };
  const text = (path, data) => ({ path, mode: "100644", type: "blob", content: typeof data === "string" ? data : JSON.stringify(data, null, 1) + "\n" });
  return {
    raw, head,
    async load() {
      const h = await head(), index = await raw(h.sha, "index.html");
      const picksP = h.files.has("app/picks.json") ? raw(h.sha, "app/picks.json").then((t) => JSON.parse(t).picks).catch(() => []) : [];
      const [state, videos] = await Promise.all([readLaunches(h), readJson(h, VIDEOS, [])]);
      const products = await Promise.all(indexCards(index).filter((c) => h.files.has(c.slug + "/index.html")).map(async (c) => {
        const p = parsePage(await raw(h.sha, c.slug + "/index.html"), c.slug);
        const more = { launch: state.launches[c.slug] || null, onVideos: videos.some((v) => v?.product === c.slug) };
        if (!p) return { ...more, slug: c.slug, readable: false, name: c.headline, copy: { emoji: c.emoji, headline: c.headline }, design: "" };
        const hasPhoto = h.files.has(c.slug + "/photo.jpg");
        return { ...p, ...more, readable: true, blurb: c.blurb, hasPhoto, pageSha: h.files.get(c.slug + "/index.html"),
          photoUrl: hasPhoto ? `https://raw.githubusercontent.com/${REPO}/${h.sha}/${c.slug}/photo.jpg` : "" };
      }));
      const onSite = new Set(products.map((p) => p.slug));
      const picks = (await picksP).filter((x) => x && /^[a-z0-9-]{1,60}$/.test(x.slug) && !isReserved(x.slug) && !onSite.has(x.slug) && !h.files.has(x.slug + "/index.html")
        && x.copy && Array.isArray(x.copy.bullets) && Array.isArray(x.copy.faq) && /^https:\/\/www\.amazon\.com\//.test(x.url));
      return { products, picks, tiktok: !!state.tiktok, paused: !!state.paused };
    },
    /** Saving an unattached blob proves the key can write, without changing the site. */
    canPublish: () => api("git/blobs", "POST", { content: "Find It First app key check", encoding: "utf-8" }),
    /** One commit on top of the newest version. build(head) returns {message, tree}; retried if the site moved meanwhile. */
    async commit(build) {
      for (let i = 0; i < 3; i++) {
        const h = await head(), { message, tree } = await build(h);
        const t = await api("git/trees", "POST", { base_tree: h.tree, tree });
        const c = await api("git/commits", "POST", { message, tree: t.sha, parents: [h.sha] });
        try { await api(`git/refs/heads/${BRANCH}`, "PATCH", { sha: c.sha, force: false }); return c.sha; }
        catch (e) { if (e.status !== 422 && e.status !== 409) throw e; }
      }
      throw new Error("The website kept changing while publishing. Try again in a minute.");
    },
    /** items: [{p, tpl, photo}] where photo is base64 or empty. All of them go live together, or none do. */
    async publish(items) {
      const photos = [];
      for (const it of items) photos.push(it.photo ? (await api("git/blobs", "POST", { content: it.photo, encoding: "base64" })).sha : null);
      return this.commit(async (h) => {
        const tree = [], file = (path, content) => ({ path, mode: "100644", type: "blob", content });
        let index = await raw(h.sha, "index.html");
        items.forEach(({ p, tpl }, i) => {
          const path = p.slug + "/index.html";
          if ((h.files.get(path) || null) !== (p.pageSha || null)) throw new ChangedError(p.pageSha ? "This product changed on your website since you opened it." : `${p.name} is already on your website.`);
          // Buyer tracking: every product page loads track.js once the site has it.
          if (h.files.has("track.js") && !(p.scripts || []).some((x) => x.includes("track.js"))) p = { ...p, scripts: [...(p.scripts || []), '<script src="../track.js" defer></script>'] };
          tree.push(file(path, render(tpl, p)));
          index = putCard(index, p);
          if (photos[i]) tree.push({ path: p.slug + "/photo.jpg", mode: "100644", type: "blob", sha: photos[i] });
        });
        tree.push(file("index.html", index));
        const fresh = items.filter(({ p }) => !p.pageSha);
        if (fresh.length) {
          const state = await readLaunches(h), now = new Date().toISOString();
          // The list shows the last item first, so the videos are made in that order too.
          [...fresh].reverse().forEach(({ p }) => { state.launches[p.slug] = { name: p.name, added: now, updated: now, video: "queued" }; });
          tree.push(text(LAUNCHES, state));
        }
        const [a] = items;
        return { message: items.length === 1 ? `Publish ${a.p.name} (${a.p.design}) from phone` : `Publish ${items.length} products from phone`, tree };
      });
    },
    /** Moves one product along. link, when given, also puts its TikTok on the website's Videos tab. */
    setLaunch(p, change, message, link, top) {
      return this.commit(async (h) => {
        const state = await readLaunches(h), was = state.launches[p.slug] || {};
        if ((was.video || "none") !== (p.launch?.video || "none") || (was.file || "") !== (p.launch?.file || "")) throw new ChangedError("This launch moved along since you opened it.");
        state.launches[p.slug] = { name: p.name, added: new Date().toISOString(), ...was, ...change, updated: new Date().toISOString() };
        if (top) Object.assign(state, top);
        const tree = [text(LAUNCHES, state)];
        if (link) {
          const list = await readJson(h, VIDEOS, []);
          if (!list.some((v) => videoUrl(v) === link)) tree.push(text(VIDEOS, [{ url: link, title: p.name, product: p.slug }, ...list]));
        }
        return { message, tree };
      });
    },
    takeDown: function (p) {
      return this.commit(async (h) => {
        const state = await readLaunches(h), clip = `app/videos/${p.slug}.mp4`, videos = await readJson(h, VIDEOS, []);
        const tree = [...h.files.keys()].filter((f) => f.startsWith(p.slug + "/") || f === clip).map((path) => ({ path, mode: "100644", type: "blob", sha: null }));
        tree.push(text("index.html", dropCard(await raw(h.sha, "index.html"), p.slug)));
        if (state.launches[p.slug]) { delete state.launches[p.slug]; tree.push(text(LAUNCHES, state)); }
        // Its TikTok stays on the Videos tab, without the link to the page that's gone.
        if (videos.some((v) => v?.product === p.slug)) tree.push(text(VIDEOS, videos.map((v) => { if (v?.product !== p.slug) return v; const { product, ...rest } = v; return rest; })));
        return { message: `Unpublish ${p.name} from phone`, tree };
      });
    },
  };
}
export const stampNew = (p) => ({ ...p, rev: crypto.randomUUID(), published_at: p.published_at || localIso(new Date()) });
