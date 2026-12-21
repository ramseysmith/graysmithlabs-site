/* Today's holiday widget, free from https://graysmithlabs.com/holidays/widget.html */
(function () {
  var me = document.currentScript;
  if (!me || !me.parentNode) return;
  var base = "https://graysmithlabs.com/holidays/";
  var dark = me.getAttribute("data-theme") === "dark";
  var host = document.createElement("div");
  me.parentNode.insertBefore(host, me);
  var root = host.attachShadow ? host.attachShadow({ mode: "open" }) : host;
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function link(cls, href, text) {
    var a = el("a", cls, text);
    a.href = href;
    a.target = "_blank";
    a.rel = "nofollow noopener";
    return a;
  }
  var css = el("style");
  css.textContent =
    ":host{display:block;max-width:600px}*{box-sizing:border-box;margin:0}" +
    ".c{container-type:inline-size;font:15px/1.45 -apple-system,'Segoe UI',system-ui,sans-serif;color:" + (dark ? "#ece8df" : "#15171a") + "}" +
    ".b{border:1px solid " + (dark ? "#2d312d" : "#d8d3c8") + ";border-radius:16px;overflow:hidden;background:" + (dark ? "#1b1e1b" : "#fbf9f4") + "}" +
    ".i{display:block;width:100%;aspect-ratio:2/1;object-fit:contain;background:" + (dark ? "#2a302b" : "#ece6d8") + "}" +
    ".t{padding:14px 16px 12px;min-width:0}.d{font-size:13px;color:" + (dark ? "#aaa59b" : "#625e57") + "}" +
    ".n{display:block;margin:2px 0 6px;font:600 21px/1.2 Georgia,serif;color:inherit;text-decoration:none}.n:hover,.n:focus{text-decoration:underline}" +
    ".k{display:inline-block;margin-top:10px;font-size:12px;color:" + (dark ? "#8fb398" : "#3b5641") + "}" +
    "@container (min-width:460px){.b{display:flex;align-items:stretch}.i{width:44%;aspect-ratio:auto}.t{flex:1}}";
  root.appendChild(css);
  function draw(day) {
    var h = day.holidays[0];
    if (!h) throw new Error("no holiday");
    var c = el("div", "c"), b = el("div", "b"), t = el("div", "t");
    if (h.image) {
      var i = el("img", "i");
      i.alt = "";
      i.width = 400;
      i.height = 200;
      i.src = h.image;
      b.appendChild(i);
    }
    t.appendChild(el("p", "d", day.weekday + ", " + day.label));
    t.appendChild(link("n", day.url, h.name));
    t.appendChild(el("p", "", h.description));
    t.appendChild(link("k", day.credit.url, day.credit.text));
    b.appendChild(t);
    c.appendChild(b);
    root.appendChild(c);
  }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  var now = new Date();
  fetch(base + "api/" + now.getFullYear() + "-" + two(now.getMonth() + 1) + "-" + two(now.getDate()) + ".json")
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(draw)
    .catch(function () { root.appendChild(link("", base, "See today's holiday")); });
})();
