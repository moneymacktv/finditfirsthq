/* Find It First: TikTok videos on the site.
   Adds the Shop / Videos tabs, the looping "edge reels" beside the home page, and fills the Videos page.
   Videos come from videos.json (next to this file). To add one, paste its TikTok link into that list. */
(function () {
  var HANDLE = "finditfirsthq";
  var PROFILE = "https://www.tiktok.com/@" + HANDLE;
  var script = document.currentScript;
  var base = new URL(".", script ? script.src : location.href);
  var page = (script && script.getAttribute("data-page")) || "home";
  var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function idOf(url) {
    var m = String(url || "").match(/\/video\/(\d{8,})/) || String(url || "").match(/^(\d{8,})$/);
    return m ? m[1] : null;
  }
  function player(id, opts) {
    var q = opts.preview
      ? "autoplay=1&loop=1&muted=1&controls=0&progress_bar=0&play_button=0&volume_control=0&fullscreen_button=0&timestamp=0&music_info=0&description=0&rel=0&closed_caption=0"
      : "loop=1&music_info=1&description=0&rel=0";
    if (opts.preview && reduceMotion) q = q.replace("autoplay=1", "autoplay=0");
    var f = document.createElement("iframe");
    f.src = "https://www.tiktok.com/player/v1/" + id + "?" + q;
    f.loading = "lazy";
    f.allow = "autoplay; fullscreen; encrypted-media; picture-in-picture";
    f.title = opts.title || "TikTok video";
    if (opts.preview) f.tabIndex = -1;
    return f;
  }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Visit and click counts. Loaded from here so the publisher's home page template needs no change.
  if (!document.querySelector('script[src$="track.js"]')) {
    var t = document.createElement("script");
    t.src = new URL("track.js", base);
    document.head.appendChild(t);
  }

  var css = "" +
    ".ff-nav{display:flex;gap:8px;margin:0 0 6px;flex-wrap:wrap}" +
    ".ff-nav a{color:#b9bde6;text-decoration:none;font-weight:700;font-size:14px;padding:7px 14px;border:1px solid #2a2a5a;border-radius:999px;background:#0d0d26}" +
    ".ff-nav a:hover{border-color:#00f0ff;color:#e9ecff}" +
    ".ff-nav a.on{color:#07071a;background:#00f0ff;border-color:#00f0ff;box-shadow:0 0 14px #00f0ff88}" +
    ".ff-nav .dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#ff2bd6;margin-right:6px;box-shadow:0 0 8px #ff2bd6;animation:ffpulse 1.6s infinite}" +
    "@keyframes ffpulse{50%{opacity:.35}}" +
    ".ff-rail{position:fixed;top:50%;transform:translateY(-50%);width:150px;display:none;flex-direction:column;gap:16px;z-index:5}" +
    ".ff-rail.l{left:calc((100vw - 1000px)/4 - 75px)}.ff-rail.r{right:calc((100vw - 1000px)/4 - 75px)}" +
    "@media (min-width:1340px){.ff-rail.has{display:flex}}" +
    ".ff-phone{display:block;position:relative;width:150px;aspect-ratio:9/16;border-radius:22px;overflow:hidden;background:#000;border:2px solid #2a2a5a;box-shadow:0 0 22px #ff2bd633;animation:fffloat 7s ease-in-out infinite}" +
    ".ff-rail.r .ff-phone{animation-delay:-3.5s;box-shadow:0 0 22px #00f0ff33}" +
    ".ff-rail .ff-phone:nth-child(3){animation-delay:-1.8s}" +
    ".ff-phone:hover{border-color:#ff2bd6}" +
    ".ff-phone iframe{position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none}" +
    ".ff-phone .tap{position:absolute;inset:0;z-index:2}" +
    "@keyframes fffloat{50%{transform:translateY(-8px) rotate(-1deg)}}" +
    "@media (prefers-reduced-motion:reduce){.ff-phone{animation:none}}" +
    ".ff-label{font-size:12px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#ff2bd6;text-align:center;text-shadow:0 0 10px #ff2bd6}" +
    ".ff-strip{display:none;margin:0 0 22px}" +
    "@media (max-width:1339px){.ff-strip.has{display:block}}" +
    ".ff-strip .row{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 2px 10px}" +
    ".ff-strip .ff-phone{flex:0 0 120px;width:120px;scroll-snap-align:start;animation:none;border-radius:18px}" +
    ".ff-strip h2{font-size:15px;margin:0 0 8px;color:#e9ecff}.ff-strip h2 a{color:#00f0ff;font-weight:600;font-size:13px;margin-left:8px}" +
    ".ff-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:20px}" +
    ".ff-card{border:1px solid #2a2a5a;border-radius:22px;background:#0d0d26;padding:12px;transition:.15s}" +
    ".ff-card:hover{border-color:#ff2bd6;box-shadow:0 0 18px #ff2bd655}" +
    ".ff-card .vid{position:relative;aspect-ratio:9/16;border-radius:16px;overflow:hidden;background:#000}" +
    ".ff-card .vid iframe{position:absolute;inset:0;width:100%;height:100%;border:0}" +
    ".ff-card .t{font-weight:800;margin:10px 4px 2px}.ff-card .m{display:flex;gap:12px;flex-wrap:wrap;margin:4px;font-size:14px}" +
    ".ff-card .m a{color:#00f0ff;text-decoration:none}.ff-card .m a.buy{color:#ff2bd6}" +
    ".ff-empty{display:grid;grid-template-columns:auto 1fr;gap:28px;align-items:center;border:1px dashed #3a3a7a;border-radius:24px;padding:28px;background:#0b0b22}" +
    "@media (max-width:640px){.ff-empty{grid-template-columns:1fr;text-align:center;justify-items:center}}" +
    ".ff-empty .ph{width:150px;aspect-ratio:9/16;border-radius:24px;border:2px solid #2a2a5a;background:linear-gradient(160deg,#1a0b2e,#07071a 60%,#00242b);display:grid;place-items:center;font-size:46px;box-shadow:0 0 26px #ff2bd633;animation:fffloat 7s ease-in-out infinite}" +
    ".ff-empty h2{margin:0 0 6px;font-size:24px}.ff-empty p{margin:0 0 16px;color:#9aa0d0}" +
    ".ff-btn{display:inline-block;background:#ff2bd6;color:#07071a;font-weight:800;text-decoration:none;padding:11px 20px;border-radius:999px;box-shadow:0 0 16px #ff2bd688}";
  document.head.appendChild(el("style", null, css));

  // Shop / Videos tabs at the top of the page.
  var wrap = document.querySelector(".wrap") || document.body;
  if (!document.querySelector(".ff-nav")) {
    var root = page === "home" ? "./" : "../";
    var nav = el("nav", "ff-nav",
      '<a href="' + root + '"' + (page === "home" ? ' class="on"' : "") + ">🛍️ Shop</a>" +
      '<a href="' + root + 'videos/"' + (page === "videos" ? ' class="on"' : "") + '><span class="dot"></span>Videos</a>');
    nav.setAttribute("aria-label", "Sections");
    wrap.insertBefore(nav, wrap.firstChild);
  }

  function load() {
    return fetch(new URL("videos.json", base), { cache: "no-cache" })
      .then(function (r) { return r.ok ? r.json() : []; })
      .catch(function () { return []; })
      .then(function (list) {
        if (!Array.isArray(list)) list = (list && list.videos) || [];
        return list.map(function (v) {
          if (typeof v === "string") v = { url: v };
          v.id = idOf(v.url || v.id);
          return v;
        }).filter(function (v) { return v.id; });
      });
  }

  function phone(v) {
    var a = el("a", "ff-phone");
    a.href = v.url || PROFILE + "/video/" + v.id;
    a.target = "_blank"; a.rel = "noopener";
    a.setAttribute("aria-label", "Watch on TikTok" + (v.title ? ": " + v.title : ""));
    a.appendChild(player(v.id, { preview: true, title: v.title }));
    a.appendChild(el("span", "tap"));
    return a;
  }

  function home(videos) {
    if (!videos.length) return;           // nothing posted yet: the home page stays exactly as it was
    var picks = videos.slice(0, 4);
    var l = el("aside", "ff-rail l has"), r = el("aside", "ff-rail r has");
    l.appendChild(el("div", "ff-label", "▶ on our TikTok"));
    picks.forEach(function (v, i) { (i % 2 ? r : l).appendChild(phone(v)); });
    r.appendChild(el("div", "ff-label", "@" + HANDLE));
    document.body.appendChild(l);
    if (picks.length > 1) document.body.appendChild(r);
    // Phones and smaller screens: a swipeable strip under the headline instead.
    var strip = el("section", "ff-strip has",
      '<h2>Fresh from our TikTok<a href="videos/">See all ›</a></h2>');
    var row = el("div", "row");
    videos.slice(0, 8).forEach(function (v) { row.appendChild(phone(v)); });
    strip.appendChild(row);
    var grid = document.querySelector(".g");
    if (grid) grid.parentNode.insertBefore(strip, grid);
  }

  function videosPage(videos) {
    var box = document.getElementById("ff-videos");
    if (!box) return;
    if (!videos.length) {
      box.innerHTML = '<div class="ff-empty"><div class="ph">📱</div><div>' +
        "<h2>First videos dropping soon</h2>" +
        "<p>We show the trending finds on camera as they pop off. Follow along so you see them first.</p>" +
        '<a class="ff-btn" href="' + PROFILE + '" target="_blank" rel="noopener">Follow @' + HANDLE + " on TikTok</a></div></div>";
      return;
    }
    var grid = el("div", "ff-grid");
    videos.forEach(function (v) {
      var c = el("article", "ff-card");
      var vid = el("div", "vid");
      vid.appendChild(player(v.id, { title: v.title }));
      c.appendChild(vid);
      if (v.title) c.appendChild(el("div", "t", esc(v.title)));
      var links = '<a href="' + esc(v.url || PROFILE) + '" target="_blank" rel="noopener">Watch on TikTok ↗</a>';
      if (v.product) links += '<a class="buy" href="../' + esc(String(v.product).replace(/[^a-z0-9-]/g, "")) + '/">See the product ›</a>';
      c.appendChild(el("div", "m", links));
      grid.appendChild(c);
    });
    box.innerHTML = "";
    box.appendChild(grid);
  }

  load().then(function (videos) { page === "videos" ? videosPage(videos) : home(videos); });
})();
