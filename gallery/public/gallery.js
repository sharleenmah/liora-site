(function () {
  "use strict";
  var gid = location.pathname.split("/")[2];
  var $ = function (s) { return document.querySelector(s); };
  var S = { photos: [], favs: new Set(), email: "", review: null, select: false, sel: new Set(), filter: false, cur: -1, expiresAt: 0 };
  var toastT;

  function api(path, opt) {
    return fetch("/api/g/" + gid + path, Object.assign({ credentials: "same-origin" }, opt || {}));
  }
  function post(path, data) {
    return api(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  }
  function toast(msg, ms) {
    var t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove("show"); }, ms || 2600);
  }
  function show(id) {
    ["#msg", "#login", "#app"].forEach(function (s) { $(s).hidden = s !== id; });
    document.body.classList.toggle("gating", id === "#login");
    window.scrollTo(0, 0);
  }
  function setCover(el, v, kind) {
    if (!v) return;
    el.style.backgroundImage = 'url("/api/g/' + gid + "/" + (kind || "cover") + "?v=" + v + '")';
    el.classList.add("has");
  }
  function message(t, p) {
    $("#msgT").textContent = t;
    $("#msgP").textContent = p || "";
    show("#msg");
  }
  function fmtDate(ms) {
    return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  }
  function fmtSize(b) {
    return b > 1e9 ? (b / 1e9).toFixed(1) + " GB" : Math.max(1, Math.round(b / 1e6)) + " MB";
  }
  function store(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { /* private mode */ } }

  /* ---------- start ---------- */
  api("/info").then(function (r) {
    if (r.status === 404) return message("Gallery not found", "Please check the link in your email, or get in touch and I'll help.");
    if (r.status === 410) return message("This gallery has expired", "Galleries are deleted after 90 days to keep things private. Please get in touch if you need your photos again.");
    return r.json().then(function (j) {
      document.title = j.title + " | LIORA Creative Studio";
      $("#loginTitle").textContent = j.title;
      $("#loginClient").textContent = "Full image gallery";
      setCover($("#gateCover"), j.cover);
      return load(true);
    });
  }).catch(function () { message("Something went wrong", "Please refresh the page and try again."); });

  function load(first) {
    return api("").then(function (r) {
      if (r.status === 401) { show("#login"); $("#pw").focus(); return; }
      if (r.status === 410) return message("This gallery has expired", "Please get in touch if you need your photos again.");
      return r.json().then(function (j) {
        S.photos = j.photos;
        S.favs = new Set(j.favs);
        S.email = j.email;
        S.review = j.review && j.review.link ? j.review : null;
        if (j.book && j.book.enabled) { var bb = $("#btnBook"); bb.hidden = false; bb.href = "/g/" + gid + "/book"; bb.textContent = j.book.status ? "Your photobook" : "Create a photobook"; }
        if (j.canvas && j.canvas.enabled) { var bc = $("#btnCanvas"); bc.hidden = false; bc.href = "/g/" + gid + "/canvas"; bc.textContent = j.canvas.status ? "Your canvas request" : "Order a canvas"; }
        S.expiresAt = j.expiresAt;
        setup(j);
        show("#app");
        render();
      });
    });
  }

  $("#loginForm").addEventListener("submit", function (e) {
    e.preventDefault();
    $("#loginErr").textContent = "";
    post("/login", { password: $("#pw").value }).then(function (r) {
      if (r.ok) return load();
      return r.json().then(function (j) { $("#loginErr").textContent = j.error || "Something went wrong"; });
    });
  });

  function setup(j) {
    document.title = j.title + " | LIORA Creative Studio";
    $("#heroTitle").textContent = j.title;
    $("#heroClient").textContent = "Full image gallery";
    if (j.header) setCover($("#heroCover"), j.header, "header"); else setCover($("#heroCover"), j.cover, "cover");
    var days = Math.ceil((j.expiresAt - Date.now()) / 86400000);
    var ex = $("#expiry");
    ex.textContent = days <= 7
      ? "Download soon: this gallery is deleted in " + days + (days === 1 ? " day" : " days") + " (" + fmtDate(j.expiresAt) + ")"
      : "Available to download until " + fmtDate(j.expiresAt) + " (" + days + " days left)";
    ex.classList.toggle("soon", days <= 7);
    $("#footDate").textContent = fmtDate(j.expiresAt);
    var total = j.photos.reduce(function (n, p) { return n + p.size; }, 0);
    $("#btnAll").innerHTML = 'Download all <span class="zs">(ZIP, ' + fmtSize(total) + ")</span>";
    if (S.review) {
      $("#reviewCard").hidden = false;
      var txt = (S.review.button || "Leave a Google review") + " ↗︎";
      $("#reviewBtn").textContent = txt;
      $("#reviewBtn").href = S.review.link;
      $("#thanksBtn").textContent = txt;
      $("#thanksBtn").href = S.review.link;
    }
  }

  /* ---------- grid ---------- */
  function visible() {
    return S.filter ? S.photos.filter(function (p) { return S.favs.has(p.id); }) : S.photos;
  }
  function render() {
    var list = visible();
    var g = $("#grid");
    g.innerHTML = "";
    var frag = document.createDocumentFragment();
    list.forEach(function (p, i) {
      var d = document.createElement("div");
      d.className = "ph" + (S.favs.has(p.id) ? " fav" : "") + (S.sel.has(p.id) ? " picked" : "");
      d.style.setProperty("--ar", (p.w / p.h).toFixed(4));
      d.dataset.id = p.id;
      d.dataset.i = i;
      d.innerHTML = '<i></i><img alt="" loading="lazy" decoding="async" src="/api/g/' + gid + "/i/t/" + p.id + '">' +
        '<span class="ck"></span><button class="hb" aria-label="Favourite" aria-pressed="' + S.favs.has(p.id) +
        '"><svg class="hi" viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1 4.2 2.4h3.6C14.6 6 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z"/></svg></button>';
      var im = d.querySelector("img");
      im.addEventListener("load", function () { im.classList.add("ld"); });
      if (im.complete) im.classList.add("ld");
      frag.appendChild(d);
    });
    if (!list.length) {
      var e = document.createElement("div");
      e.className = "empty";
      e.textContent = S.filter ? "No favourites yet. Tap the heart on any photo to add it here." : "No photos in this gallery yet.";
      frag.appendChild(e);
    }
    g.appendChild(frag);
    counts();
  }
  function counts() {
    var n = S.photos.length, f = S.favs.size;
    $("#count").textContent = n + (n === 1 ? " photo" : " photos") + (f ? " · " + f + " favourite" + (f === 1 ? "" : "s") : "");
    $("#favLbl").textContent = f ? "Favourites (" + f + ")" : "Favourites";
    $("#btnFavs").classList.toggle("on", S.filter);
    $("#selCount").textContent = S.sel.size ? S.sel.size + " selected" : "Tap photos to select";
    $("#selDl").disabled = !S.sel.size;
  }

  $("#grid").addEventListener("click", function (e) {
    var ph = e.target.closest(".ph");
    if (!ph) return;
    var id = ph.dataset.id;
    if (e.target.closest(".hb")) { toggleFav(id); return; }
    if (S.select) {
      if (S.sel.has(id)) S.sel.delete(id); else S.sel.add(id);
      ph.classList.toggle("picked", S.sel.has(id));
      counts();
      return;
    }
    openLb(+ph.dataset.i);
  });

  function toggleFav(id) {
    var on = !S.favs.has(id);
    if (on) S.favs.add(id); else S.favs.delete(id);
    post("/fav", { id: id, on: on }).then(function (r) { if (!r.ok) throw 0; }).catch(function () {
      if (on) S.favs.delete(id); else S.favs.add(id);
      toast("Couldn't save that favourite. Please try again.");
      syncHearts();
    });
    syncHearts();
    if (S.filter && !on) { render(); if (S.cur >= 0) closeLb(); }
  }
  function syncHearts() {
    document.querySelectorAll(".ph").forEach(function (d) {
      var f = S.favs.has(d.dataset.id);
      d.classList.toggle("fav", f);
      d.querySelector(".hb").setAttribute("aria-pressed", f);
    });
    if (S.cur >= 0) $("#lbFav").classList.toggle("fav", S.favs.has(visible()[S.cur].id));
    counts();
  }

  $("#btnFavs").addEventListener("click", function () {
    S.filter = !S.filter;
    render();
  });
  $("#btnSel").addEventListener("click", function () { setSelect(!S.select); });
  $("#selDone").addEventListener("click", function () { setSelect(false); });
  function setSelect(on) {
    S.select = on;
    if (!on) S.sel.clear();
    $("#selbar").hidden = !on;
    $("#app").classList.toggle("sel", on);
    $("#btnSel").classList.toggle("on", on);
    $("#btnSel").textContent = on ? "Selecting…" : "Select";
    document.querySelectorAll(".ph").forEach(function (d) { d.classList.toggle("picked", S.sel.has(d.dataset.id)); });
    counts();
  }
  $("#selAll").addEventListener("click", function () {
    visible().forEach(function (p) { S.sel.add(p.id); });
    document.querySelectorAll(".ph").forEach(function (d) { d.classList.add("picked"); });
    counts();
  });
  $("#selNone").addEventListener("click", function () {
    S.sel.clear();
    document.querySelectorAll(".ph").forEach(function (d) { d.classList.remove("picked"); });
    counts();
  });

  /* ---------- downloads ---------- */
  var pendingAfterEmail = null;
  function needEmail(fn) {
    if (S.email) return fn();
    pendingAfterEmail = fn;
    $("#emailModal").hidden = false;
    setTimeout(function () { $("#emailIn").focus(); }, 50);
  }
  $("#emailForm").addEventListener("submit", function (e) {
    e.preventDefault();
    $("#emailErr").textContent = "";
    var em = $("#emailIn").value.trim();
    post("/email", { email: em }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok) { $("#emailErr").textContent = j.error || "Something went wrong"; return; }
        S.email = em.toLowerCase();
        $("#emailModal").hidden = true;
        var fn = pendingAfterEmail; pendingAfterEmail = null;
        if (fn) fn();
      });
    });
  });
  $("#emailX").addEventListener("click", function () { $("#emailModal").hidden = true; pendingAfterEmail = null; });

  function startFile(id) {
    needEmail(function () {
      var a = document.createElement("a");
      a.href = "/api/g/" + gid + "/d/" + id;
      a.download = "";
      document.body.appendChild(a);
      a.click();
      a.remove();
      afterDownload("Downloading…");
    });
  }
  function startZip(mode, ids) {
    needEmail(function () {
      var f = $("#zipForm");
      f.action = "/api/g/" + gid + "/zip";
      f.ids.value = ids ? ids.join(",") : "";
      f.mode.value = mode;
      f.submit();
      afterDownload("Your ZIP is on its way. Big galleries can take a minute to start.");
    });
  }
  function afterDownload(msg) {
    toast(msg, 4200);
    if (S.review && !store("thanked")) {
      store("thanked", "1");
      setTimeout(function () { $("#thanksModal").hidden = false; }, 2600);
    }
  }
  function closeThanks() { $("#thanksModal").hidden = true; }
  $("#thanksX").addEventListener("click", closeThanks);
  $("#thanksLater").addEventListener("click", closeThanks);
  $("#thanksBtn").addEventListener("click", function () { setTimeout(closeThanks, 300); });

  $("#btnAll").addEventListener("click", function () { startZip("all"); });
  $("#selDl").addEventListener("click", function () {
    var ids = [...S.sel];
    if (!ids.length) return;
    if (ids.length === 1) return startFile(ids[0]);
    startZip(ids.length === S.photos.length ? "all" : "ids", ids);
  });

  /* ---------- lightbox ---------- */
  function openLb(i) {
    S.cur = i;
    $("#lb").hidden = false;
    document.body.style.overflow = "hidden";
    showLb();
  }
  function showLb() {
    var list = visible(), p = list[S.cur];
    if (!p) return closeLb();
    var im = $("#lbImg");
    im.src = "/api/g/" + gid + "/i/t/" + p.id; // instant placeholder
    var big = new Image();
    big.onload = function () { if (visible()[S.cur] && visible()[S.cur].id === p.id) im.src = big.src; };
    big.src = "/api/g/" + gid + "/i/p/" + p.id;
    $("#lbName").textContent = p.name;
    $("#lbCount").textContent = (S.cur + 1) + " / " + list.length;
    $("#lbFav").classList.toggle("fav", S.favs.has(p.id));
    [-1, 1].forEach(function (d) {
      var n = list[S.cur + d];
      if (n) new Image().src = "/api/g/" + gid + "/i/p/" + n.id;
    });
  }
  function closeLb() { S.cur = -1; $("#lb").hidden = true; document.body.style.overflow = ""; }
  function step(d) {
    var n = visible().length;
    if (!n) return;
    S.cur = (S.cur + d + n) % n;
    showLb();
  }
  $("#lbClose").addEventListener("click", closeLb);
  $("#lbPrev").addEventListener("click", function () { step(-1); });
  $("#lbNext").addEventListener("click", function () { step(1); });
  $("#lbFav").addEventListener("click", function () { var p = visible()[S.cur]; if (p) toggleFav(p.id); });
  $("#lbDl").addEventListener("click", function () { var p = visible()[S.cur]; if (p) startFile(p.id); });
  $("#lbStage").addEventListener("click", function (e) { if (e.target === this) closeLb(); });
  document.addEventListener("keydown", function (e) {
    if (S.cur < 0) return;
    if (e.key === "Escape") closeLb();
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
  });
  var sx = 0, sy = 0;
  $("#lb").addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  $("#lb").addEventListener("touchend", function (e) {
    var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.5) closeLb();
  }, { passive: true });
})();
