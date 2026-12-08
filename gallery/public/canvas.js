(function () {
  "use strict";
  var gid = location.pathname.split("/")[2];
  var API = "/api/g/" + gid;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var gbp = function (n) { return "£" + n.toFixed(2); };

  /* Prices (kept in step with src/canvas.js; the server works out the real total). cost = Groupon + 4 logo + shipping, price = cost + 10 rounded up to x.95 */
  var SIZES = [
    { id: "30x20", w: 30, h: 20, gp: 6.49, ship: 8.95 }, { id: "30x30", w: 30, h: 30, gp: 8.49, ship: 8.95 }, { id: "40x30", w: 40, h: 30, gp: 9.49, ship: 8.95 },
    { id: "50x40", w: 50, h: 40, gp: 12.99, ship: 10.95 }, { id: "50x50", w: 50, h: 50, gp: 13.99, ship: 10.95 }, { id: "60x40", w: 60, h: 40, gp: 14.99, ship: 10.95 },
    { id: "60x60", w: 60, h: 60, gp: 17.99, ship: 10.95 }, { id: "80x60", w: 80, h: 60, gp: 22.99, ship: 12.95 }, { id: "90x60", w: 90, h: 60, gp: 26.99, ship: 12.95 }
  ];
  var BY = {}; SIZES.forEach(function (s) { BY[s.id] = s; });
  function r2(n) { return Math.round(n * 100) / 100; }
  function price(id, first) { var s = BY[id], cost = r2(s.gp + 4 + (first ? s.ship : 4)); return r2(Math.ceil(cost + 10 - 0.95 - 1e-9) + 0.95); }

  var S = { photos: [], items: [], pick: -1 };
  var by = {};

  function msg(t, p) { $("#app").hidden = true; $("#msg").hidden = false; $("#msgT").textContent = t; $("#msgP").innerHTML = p || ""; }
  function jget(u) { return fetch(u, { credentials: "same-origin" }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || "Error"); e.status = r.status; throw e; } return j; }); }); }
  function jpost(u, d) { return fetch(u, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(d) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || "Error"); e.status = r.status; throw e; } return j; }); }); }
  var thumb = function (id) { return API + "/i/t/" + id; };
  var full = function (id) { return API + "/i/p/" + id; };

  function dims(it) { var s = BY[it.size], sq = s.w === s.h; return sq || it.o !== "p" ? [s.w, s.h] : [s.h, s.w]; }
  function newItem() { return { photo: S.photos.length ? S.photos[0].id : "", size: "40x30", o: "l", px: 50, py: 50, z: 100 }; }

  function lowRes(it) {
    var ph = by[it.photo]; if (!ph || !ph.w) return false;
    var d = dims(it), rPh = ph.w / ph.h, rCv = d[0] / d[1];
    var cropW = (rPh >= rCv ? ph.h * rCv : ph.w) / (it.z / 100); /* pixels across the canvas width after the crop */
    return cropW / (d[0] / 2.54) < 100; /* under about 100 dots per inch looks soft on a wall canvas */
  }

  function render() {
    var box = $("#items"); box.innerHTML = "";
    S.items.forEach(function (it, i) {
      var d = dims(it), p = price(it.size, i === 0), sq = BY[it.size].w === BY[it.size].h;
      var maxW = Math.min(420, d[0] >= d[1] ? 420 : 420 * d[0] / d[1]), cw = maxW, ch = cw * d[1] / d[0];
      if (ch > 380) { ch = 380; cw = ch * d[0] / d[1]; }
      var el = document.createElement("div"); el.className = "citem";
      el.innerHTML =
        '<div class="cstage"><div class="cv' + (it.photo ? "" : " empty") + '" style="width:' + cw + "px;height:" + ch + 'px" data-i="' + i + '">' +
        (it.photo ? '<img alt="" draggable="false" src="' + full(it.photo) + '" style="object-position:' + it.px + "% " + it.py + "%;transform:scale(" + it.z / 100 + ");transform-origin:" + it.px + "% " + it.py + '%">' : "Choose a photo") + "</div></div>" +
        '<div class="cctl"><div class="row" style="justify-content:space-between"><h3>Canvas ' + (i + 1) + '</h3>' + (S.items.length > 1 ? '<button class="btn sm danger" data-rm="' + i + '">Remove</button>' : "") + "</div>" +
        '<div class="row"><button class="btn sm" data-pick="' + i + '">' + (it.photo ? "Change photo" : "Choose photo") + "</button>" +
        (sq ? "" : '<button class="btn sm' + (it.o === "l" ? " on" : "") + '" data-o="l" data-i="' + i + '">Landscape</button><button class="btn sm' + (it.o === "p" ? " on" : "") + '" data-o="p" data-i="' + i + '">Portrait</button>') + "</div>" +
        '<div class="szg">' + SIZES.map(function (s) { return '<button class="sz' + (s.id === it.size ? " on" : "") + '" data-sz="' + s.id + '" data-i="' + i + '">' + s.w + " &times; " + s.h + "<small>" + gbp(price(s.id, i === 0)) + "</small></button>"; }).join("") + "</div>" +
        '<label class="rg">Zoom<input type="range" min="100" max="300" value="' + it.z + '" data-z="' + i + '"></label>' +
        (lowRes(it) ? '<p class="warn">This photo may look a little soft at this size. A smaller size or less zoom will print sharper.</p>' : "") +
        '<div class="price">' + gbp(p) + '</div><small class="sub">' + (i === 0 ? "incl. free UK delivery" : "incl. delivery with your first canvas") + "</small></div>";
      box.appendChild(el);
    });
    var t = S.items.reduce(function (n, it, i) { return n + price(it.size, i === 0); }, 0);
    $("#total").textContent = gbp(t);
    $("#totalSub").textContent = S.items.length + " canvas" + (S.items.length === 1 ? "" : "es") + " · free UK delivery";
    $("#addBtn").hidden = S.items.length >= 10;
  }

  /* drag to reposition */
  var drag = null;
  document.addEventListener("pointerdown", function (e) {
    var cv = e.target.closest && e.target.closest(".cv"); if (!cv) return;
    var i = +cv.dataset.i, it = S.items[i];
    if (!it.photo) { openPicker(i); return; }
    var r = cv.getBoundingClientRect();
    drag = { i: i, x: e.clientX, y: e.clientY, px: it.px, py: it.py, w: r.width, h: r.height, el: cv };
    cv.classList.add("drag"); cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
  });
  document.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var it = S.items[drag.i], k = 100 / Math.max(1, it.z - 100 + 40); /* gentle: the more zoom, the more room to move */
    it.px = Math.min(100, Math.max(0, drag.px - (e.clientX - drag.x) / drag.w * 100 * Math.max(0.5, k * 2)));
    it.py = Math.min(100, Math.max(0, drag.py - (e.clientY - drag.y) / drag.h * 100 * Math.max(0.5, k * 2)));
    var im = drag.el.querySelector("img");
    if (im) { im.style.objectPosition = it.px + "% " + it.py + "%"; im.style.transformOrigin = it.px + "% " + it.py + "%"; }
  });
  function endDrag() { if (drag) { drag.el.classList.remove("drag"); drag = null; } }
  document.addEventListener("pointerup", endDrag); document.addEventListener("pointercancel", endDrag);

  function openPicker(i) {
    S.pick = i;
    $("#pgrid").innerHTML = S.photos.map(function (p) { return '<button data-ph="' + p.id + '"><img loading="lazy" alt="" src="' + thumb(p.id) + '"></button>'; }).join("");
    $("#picker").hidden = false;
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.pick != null) openPicker(+b.dataset.pick);
    else if (b.dataset.ph) { var it = S.items[S.pick]; it.photo = b.dataset.ph; it.px = 50; it.py = 50; it.z = 100; $("#picker").hidden = true; render(); }
    else if (b.dataset.sz) { var t = S.items[+b.dataset.i]; t.size = b.dataset.sz; render(); }
    else if (b.dataset.o) { S.items[+b.dataset.i].o = b.dataset.o; render(); }
    else if (b.dataset.rm != null) { S.items.splice(+b.dataset.rm, 1); render(); }
  });
  document.addEventListener("input", function (e) {
    var z = e.target.dataset && e.target.dataset.z; if (z == null) return;
    var it = S.items[+z]; it.z = +e.target.value;
    var im = document.querySelector('.cv[data-i="' + z + '"] img'); if (im) im.style.transform = "scale(" + it.z / 100 + ")";
  });
  document.addEventListener("change", function (e) { if (e.target.dataset && e.target.dataset.z != null) render(); });

  $("#pickX").onclick = function () { $("#picker").hidden = true; };
  $("#addBtn").onclick = function () { var n = newItem(); var last = S.items[S.items.length - 1]; if (last) n.size = last.size; S.items.push(n); render(); };
  $("#sendBtn").onclick = function () {
    if (S.items.some(function (it) { return !it.photo; })) { alert("Choose a photo for each canvas first."); return; }
    var t = S.items.reduce(function (n, it, i) { return n + price(it.size, i === 0); }, 0);
    $("#smSum").textContent = S.items.length + " canvas" + (S.items.length === 1 ? "" : "es") + " · " + gbp(t) + " including free UK delivery. Nothing is charged until you pay my invoice.";
    $("#smErr").textContent = ""; $("#sendModal").hidden = false;
  };
  $("#smCancel").onclick = function () { $("#sendModal").hidden = true; };
  $("#smGo").onclick = function () {
    var b = $("#smGo"); b.disabled = true; $("#smErr").textContent = "";
    jpost(API + "/canvas/submit", { name: $("#smName").value, email: $("#smEmail").value, addr: { l1: $("#smA1").value, l2: $("#smA2").value, city: $("#smCity").value, pc: $("#smPC").value }, notes: $("#smNotes").value, items: S.items })
      .then(function () { $("#sendModal").hidden = true; $("#doneModal").hidden = false; })
      .catch(function (e) { $("#smErr").textContent = e.message; b.disabled = false; });
  };
  $("#backLink").href = "/g/" + gid; $("#doneBack").href = "/g/" + gid;

  jget(API).then(function (info) {
    if (!info.canvas || !info.canvas.enabled) return msg("Canvases aren’t available for this gallery", 'Get in touch with Sharleen if you&rsquo;d like one. <a href="/g/' + gid + '" style="color:var(--yel)">Back to your gallery</a>');
    S.photos = info.photos || []; S.photos.forEach(function (p) { by[p.id] = p; });
    if (info.email) $("#smEmail").value = info.email;
    if (info.client) $("#smName").value = info.client;
    return jget(API + "/canvas").then(function (c) {
      if (c.settings && c.settings.note) { $("#note").textContent = c.settings.note; $("#note").hidden = false; }
      S.items = [newItem()];
      $("#app").hidden = false; render();
    });
  }).catch(function (e) {
    if (e.status === 401) location.href = "/g/" + gid;
    else if (e.status === 410) msg("This gallery has expired", "");
    else msg("Couldn’t load canvases", esc(e.message));
  });
})();
