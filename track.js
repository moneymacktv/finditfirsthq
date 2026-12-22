/* Find It First: anonymous counts of visits and Amazon clicks, split by where the visitor came from.
   Settings are in track.json. With no "goatcounter" code there, nothing is counted.
   No cookies: the source (tiktok, instagram, youtube, ...) is kept in this tab only. See TRACKING.md. */
(function () {
  if (window.ffTrack) return;
  var script = document.currentScript;
  var base = new URL(".", script ? script.src : location.href);
  var KEY = "ff-source";

  function clean(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30); }
  function fromReferrer() {
    var host = "";
    try { host = new URL(document.referrer).hostname; } catch (e) { return ""; }
    if (!host || host === location.hostname) return "";
    var known = { tiktok: /(^|\.)tiktok\.com$/, instagram: /(^|\.)instagram\.com$/, youtube: /(^|\.)(youtube\.com|youtu\.be)$/,
      facebook: /(^|\.)facebook\.com$/, google: /(^|\.)google\.[a-z.]+$/ };
    for (var k in known) if (known[k].test(host)) return k;
    return "other-site";
  }
  function source() {
    // A platform's own page (/tiktok/) wins, then ?from= in the link, then this tab's earlier source, then the referring site.
    var s = clean(document.documentElement.getAttribute("data-source")) || clean(new URLSearchParams(location.search).get("from"));
    var saved = "";
    try { saved = clean(sessionStorage.getItem(KEY)); } catch (e) {}
    s = s || saved || fromReferrer() || "direct";
    try { sessionStorage.setItem(KEY, s); } catch (e) {}
    return s;
  }
  function productOf(link) {
    var own = link.getAttribute("data-product");
    if (own) return clean(own.slice(0, 80)) || "unknown";
    var parts = location.pathname.replace(/index\.html$/, "").split("/").filter(Boolean);
    return parts[parts.length - 1] || "home";
  }

  var src = source();
  var config = fetch(new URL("track.json", base), { cache: "no-cache" })
    .then(function (r) { return r.ok ? r.json() : {}; })
    .catch(function () { return {}; });
  window.ffTrack = { source: src, config: config };

  var queue = [];
  function send(vars) {
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count(vars);
    else if (queue) queue.push(vars);
  }

  // Listening on the document also covers buttons added later and pages rewritten by the publisher.
  function onClick(e) {
    if (e.type === "auxclick" && e.button !== 1) return;
    var a = e.target.closest && e.target.closest("a[href]");
    if (!a || !/(^|\.)(amazon\.[a-z.]+|amzn\.to)$/.test(a.hostname)) return;
    var product = productOf(a);
    send({ path: "buy-" + src + "-" + product, title: "Amazon click: " + product + " (from " + src + ")", referrer: src, event: true });
  }
  document.addEventListener("click", onClick, true);
  document.addEventListener("auxclick", onClick, true);

  config.then(function (c) {
    var code = clean(c.goatcounter);
    if (!code) { queue = null; return; }
    window.goatcounter = { no_onload: true, endpoint: "https://" + code + ".goatcounter.com/count" };
    send({ path: location.pathname, title: document.title, referrer: src });
    var foot = document.querySelector("footer");
    if (foot) foot.insertAdjacentHTML("beforeend", "<br>We count visits and clicks anonymously, without cookies.");
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://gc.zgo.at/count.js";
    s.onload = function () { var q = queue || []; queue = null; q.forEach(send); };
    s.onerror = function () { queue = null; };
    document.head.appendChild(s);
  });
})();
