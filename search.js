// The public site's search: one box over every page the site holds (reports, actors and
// their aliases, every catalogue), and indicators by value. Static: names come from
// search/index.json, indicators from search/v-<shard>.json, both written by the site.
// No request leaves the site; results are text and links built with the DOM, never HTML.
(function () {
  "use strict";
  var form = document.getElementById("search-form");
  var box = document.getElementById("search-q");
  var out = document.getElementById("search-results");
  if (!form || !box || !out) return;
  var root = form.getAttribute("data-root") || "";
  var index = null;
  var shards = {};

  function norm(s) { return (s || "").toLowerCase().trim(); }
  function shardOf(v) {
    var a = norm(v).replace(/[^a-z0-9]/g, "");
    return a.length >= 2 ? a.slice(0, 2) : null;
  }
  function getJson(path) {
    return fetch(root + path, { credentials: "omit" }).then(function (r) {
      return r.ok ? r.json() : [];
    });
  }
  function names() {
    return index ? Promise.resolve(index) : getJson("search/index.json").then(function (j) {
      index = j; return j;
    });
  }
  // the reports, the bulk of the index, in a file of their own: other kinds show at once,
  // reports when it arrives; compact rows [title, page, date, original, lang, keys...]
  var reports = null, reportsLoading = null;
  function loadReports(file) {
    if (reports || reportsLoading || !file) return reportsLoading;
    reportsLoading = getJson(file).then(function (rows) {
      reports = (rows || []).map(function (a) {
        return { t: "reports", n: a[0], u: "reports/" + a[1] + ".html", d: a[2],
                 o: a[3] || "", ol: a[4] || "", k: a.slice(5) };
      });
      return reports;
    });
    return reportsLoading;
  }
  function values(q) {
    var s = shardOf(q);
    if (!s) return Promise.resolve([]);
    if (shards[s]) return Promise.resolve(shards[s]);
    return getJson("search/v-" + s + ".json").then(function (j) { shards[s] = j; return j; });
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function render(q, groups) {
    out.textContent = "";
    var total = 0;
    groups.forEach(function (g) {
      if (!g.hits.length) return;
      total += g.hits.length;
      var sec = el("section");
      sec.appendChild(el("span", "caps", g.label + " (" + g.hits.length + (g.more ? "+" : "") + ")"));
      var ul = el("ul", "cited");
      g.hits.forEach(function (h) {
        var li = el("li");
        var a = el("a", null, h.n);
        a.href = root + h.u;
        li.appendChild(a);
        if (h.o) {
          // the title in its own script, marked with its language for fonts and readers
          var o = el("span", "original", "  " + h.o);
          if (h.ol) o.lang = h.ol;
          li.appendChild(o);
        }
        if (h.d) li.appendChild(el("span", "mono-sm muted", "  " + h.d));
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      out.appendChild(sec);
    });
    if (!total) out.appendChild(el("p", "muted", q ? "Nothing matches “" + q + "”." : ""));
  }
  var LIMIT = 50;
  function run(q) {
    q = norm(q);
    if (q.length < 2) { render("", []); return; }
    Promise.all([names(), values(q)]).then(function (r) {
      var byType = {};
      var labels = r[0].types || {};
      if (!reports && r[0].reports) {
        loadReports(r[0].reports).then(function () { if (norm(box.value) === q) run(q); });
      }
      (r[0].entries || []).concat(reports || []).forEach(function (e) {
        var hay = norm(e.n) + "\u0000" + norm(e.o || "") + "\u0000" + norm((e.k || []).join(" "));
        if (hay.indexOf(q) < 0) return;
        var g = byType[e.t] || (byType[e.t] = []);
        g.push(e);
      });
      var vals = (r[1] || []).filter(function (e) { return norm(e.n).indexOf(q) === 0; });
      if (vals.length) byType["value"] = vals;
      var order = (r[0].order || Object.keys(labels)).concat(["value"]);
      var groups = order.filter(function (t) { return byType[t]; }).map(function (t) {
        var hits = byType[t];
        hits.sort(function (a, b) {
          var ea = norm(a.n) === q ? 0 : 1, eb = norm(b.n) === q ? 0 : 1;
          return ea - eb || (b.d || "").localeCompare(a.d || "");
        });
        return { label: t === "value" ? "Indicators" : (labels[t] || t),
                 hits: hits.slice(0, LIMIT), more: hits.length > LIMIT };
      });
      render(q, groups);
    });
  }
  var timer = null;
  box.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { run(box.value); }, 150);
  });
  form.addEventListener("submit", function (ev) { ev.preventDefault(); run(box.value); });
  var initial = new URLSearchParams(window.location.search).get("q");
  if (initial) { box.value = initial; run(initial); }
})();
