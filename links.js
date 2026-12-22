/* Find It First: fills the TikTok, Instagram and YouTube link pages (/tiktok/, /instagram/, /youtube/).
   Products come from the home page and each product page, so a newly published product shows up by itself.
   Every Amazon link on one of these pages carries that page's own tracking ID from track.json, the same for every visitor. */
(function () {
  var box = document.getElementById("ff-links");
  var platform = document.documentElement.getAttribute("data-source");
  var home = new URL("../", location.href);

  function getDoc(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.text();
    }).then(function (t) { return new DOMParser().parseFromString(t, "text/html"); });
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function amazonLink(doc, tag) {
    var a = doc.querySelector('a[href*="amazon."]');
    if (!a) return null;
    var u = new URL(a.getAttribute("href"));
    if (/^[a-z0-9-]+-\d\d$/i.test(tag || "")) u.searchParams.set("tag", tag);
    return u.href;
  }

  var config = window.ffTrack ? window.ffTrack.config : Promise.resolve({});
  Promise.all([getDoc(home), config]).then(function (r) {
    var tag = ((r[1] || {}).tags || {})[platform];
    var cards = Array.prototype.slice.call(r[0].querySelectorAll("a.c[href]"));
    return Promise.all(cards.map(function (c) {
      var url = new URL(c.getAttribute("href"), home);
      var slug = url.pathname.split("/").filter(Boolean).pop();
      function text(sel) { var n = c.querySelector(sel); return n ? n.textContent : ""; }
      return getDoc(url).then(function (d) { return amazonLink(d, tag); }).catch(function () { return null; })
        .then(function (buy) {
          var card = el("article", "p");
          card.appendChild(el("div", "e", text(".e")));
          card.appendChild(el("h2", "", text(".n")));
          var row = el("div", "row");
          if (buy) {
            var b = el("a", "buy", "Buy on Amazon");
            b.href = buy; b.target = "_blank"; b.rel = "nofollow sponsored noopener";
            b.setAttribute("data-product", slug);
            row.appendChild(b);
          }
          var more = el("a", "more", "See details");
          more.href = url.href;
          row.appendChild(more);
          card.appendChild(row);
          return card;
        });
    }));
  }).then(function (cards) {
    if (!cards.length) throw new Error("no products");
    box.textContent = "";
    cards.forEach(function (c) { box.appendChild(c); });
  }).catch(function () {
    box.textContent = "";
    var a = el("a", "buy", "See today's finds");
    a.href = home.href;
    box.appendChild(a);
  });
})();
