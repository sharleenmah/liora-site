(function () {
  "use strict";
  var root = document.getElementById("root");
  var nav = document.getElementById("topNav");
  var toastT;

  function $(s, el) { return (el || document).querySelector(s); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(msg, ms) {
    var t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove("show"); }, ms || 2600);
  }
  function fmtDate(ms) { return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }); }
  function fmtSize(b) { return b > 1e9 ? (b / 1e9).toFixed(2) + " GB" : Math.round(b / 1e5) / 10 + " MB"; }
  function daysLeft(ms) { return Math.ceil((ms - Date.now()) / 86400000); }
  function copy(text, msg) {
    var done = function () { toast(msg || "Copied"); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch (e) { toast("Couldn't copy. Please copy it by hand."); }
      ta.remove();
    }
  }

  var ALPHA = "abcdefghjkmnpqrstuvwxyz23456789";
  function rnd(n) {
    var u = crypto.getRandomValues(new Uint8Array(n)), s = "";
    for (var i = 0; i < n; i++) s += ALPHA[u[i] % ALPHA.length];
    return s;
  }
  function genPassword() { return rnd(4) + "-" + rnd(4); }

  function api(path, opt) {
    opt = opt || {};
    if (opt.json !== undefined) {
      opt.method = opt.method || "POST";
      opt.headers = { "content-type": "application/json" };
      opt.body = JSON.stringify(opt.json);
    }
    opt.credentials = "same-origin";
    return fetch("/api/admin" + path, opt).then(function (r) {
      if (r.status === 401 && path !== "/login") { showLogin(); throw new Error("login"); }
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || "Something went wrong (" + r.status + ")");
        return j;
      });
    });
  }
  function fail(e) { if (e && e.message !== "login") toast(e.message, 4500); }

  /* ---------- routing ---------- */
  window.addEventListener("hashchange", route);
  function route() {
    var h = location.hash;
    var m = h.match(/^#\/g\/([a-z0-9]+)$/);
    if (m) return showGallery(m[1]);
    if (h === "#/new") return showNew();
    showList();
  }

  function setNav(signedIn) {
    nav.innerHTML = signedIn ? '<a href="#" id="navHome">All galleries</a> &nbsp;&nbsp; <button class="lnk" id="navOut">Sign out</button>' : "";
    if (signedIn) $("#navOut").onclick = function () { api("/logout", { method: "POST" }).then(showLogin); };
  }

  /* ---------- login ---------- */
  function showLogin() {
    setNav(false);
    root.innerHTML = '<form class="card login" id="lf"><h1>Gallery admin</h1><label class="field"><span>Admin password</span><input id="ap" type="password" autocomplete="current-password" required></label><button class="btn pri" style="width:100%">Sign in</button><p class="err" id="le" role="alert"></p></form>';
    $("#ap").focus();
    $("#lf").onsubmit = function (e) {
      e.preventDefault();
      api("/login", { json: { password: $("#ap").value } }).then(route).catch(function (er) { $("#le").textContent = er.message; });
    };
  }

  /* ---------- list ---------- */
  function showList() {
    api("/galleries").then(function (d) {
      setNav(true);
      var h = '<div class="row sp"><div><h1>Client galleries</h1><p class="sub">Private galleries for your clients. They are deleted automatically when they expire.</p></div><a class="btn pri" href="#/new">+ New gallery</a></div>';
      if (!d.galleries.length) h += '<div class="card panel" style="text-align:center;color:var(--mute)">No galleries yet. Create your first one.</div>';
      h += '<div class="glist">' + d.galleries.map(function (g) {
        var dl = daysLeft(g.expiresAt);
        return '<a class="card gi" href="#/g/' + g.id + '" style="text-decoration:none"><div><b>' + esc(g.title) + '</b><small>' + esc(g.client || "No client name") + " · " + g.count + " photos · " + fmtSize(g.bytes) + (g.bookStatus ? " · photobook: " + BOOK_STATUS[g.bookStatus].toLowerCase() : "") + '</small></div><span class="tag' + (dl <= 7 ? " warn" : "") + '">' + dl + " days left</span></a>";
      }).join("") + "</div>";
      root.innerHTML = h;
    }).catch(fail);
  }

  /* ---------- create ---------- */
  function showNew() {
    api("/galleries").then(function () {
      setNav(true);
      root.innerHTML = '<h1>New gallery</h1><p class="sub">You can add the photos on the next screen.</p>' +
        '<form class="card form" id="nf">' +
        '<label class="field full"><span>Gallery title</span><input id="nt" placeholder="e.g. Astrid &amp; Will, Wedding" required></label>' +
        '<label class="field"><span>Client name</span><input id="nc" placeholder="e.g. Astrid"></label>' +
        '<label class="field"><span>Client email</span><input id="ne" type="email" placeholder="for the emails and reminders"></label>' +
        '<label class="field"><span>Gallery password</span><div class="pwrow"><input id="np" value="' + genPassword() + '" required><button type="button" class="btn sm" id="ng">New</button></div></label>' +
        '<label class="field"><span>Days until it is deleted</span><input id="nd" type="number" min="1" max="365" value="90"></label>' +
        '<div class="full row"><button class="btn pri">Create gallery</button><a class="btn" href="#">Cancel</a></div>' +
        '<p class="err full" id="ner"></p></form>';
      $("#ng").onclick = function () { $("#np").value = genPassword(); };
      $("#nf").onsubmit = function (e) {
        e.preventDefault();
        api("/galleries", { json: { title: $("#nt").value, client: $("#nc").value, clientEmail: $("#ne").value, password: $("#np").value, days: $("#nd").value } })
          .then(function (r) { location.hash = "#/g/" + r.id; })
          .catch(function (er) { $("#ner").textContent = er.message; });
      };
    }).catch(fail);
  }

  /* ---------- gallery detail ---------- */
  var G = null;
  function showGallery(id) {
    api("/galleries/" + id).then(function (g) { G = g; setNav(true); renderGallery(); }).catch(function (e) {
      fail(e);
      if (e && e.message === "Gallery not found") location.hash = "#";
    });
  }

  function imgPanel(kind, title, desc, g) {
    var v = g[kind];
    return '<div class="card panel"><div class="row sp" style="align-items:flex-start;gap:20px"><div style="flex:1;min-width:230px"><b>' + title + '</b><p class="sub" style="margin:6px 0 14px">' + desc + ' Hover any photo below and press <b>' + (kind === "cover" ? "Cover" : "Header") + '</b> to use it, or upload a different image.</p>' +
      '<div class="row"><button class="btn sm" data-act="imgPick" data-kind="' + kind + '">Upload image</button><input type="file" class="imgFile" data-kind="' + kind + '" accept="image/jpeg,image/png,image/webp" hidden>' + (v ? '<button class="btn sm danger" data-act="imgDel" data-kind="' + kind + '">Remove</button>' : "") + '</div></div>' +
      (v ? '<div class="cvprev" style="background-image:url(\'/api/g/' + g.id + "/" + kind + "?v=" + v + '\')"></div>' : '<div class="cvprev" style="display:flex;align-items:center;justify-content:center;color:var(--mute);font-size:.9rem">' + (kind === "header" && g.cover ? "Using the cover image" : "None yet") + "</div>") + "</div></div>";
  }

  var BOOK_STATUS = { submitted: "Design received", invoiced: "Invoice sent", paid: "Paid", ordered: "Sent to print" };
  function bookPanel(g) {
    var b = Object.assign({ enabled: false, minPages: 28, maxPages: 100, maxPhotos: 60, note: "" }, g.book || {});
    var inp = 'style="width:100%;padding:.6rem .8rem;border:1px solid var(--line);background:rgba(0,0,0,.28);color:var(--paper)"';
    return '<div class="card panel"><div class="row sp"><b>Photobook</b>' + (g.bookStatus ? '<span class="tag warn">' + BOOK_STATUS[g.bookStatus] + "</span>" : "") + "</div>" +
      '<p class="sub" style="margin:6px 0 12px">Let this client design a photobook from their gallery photos. They see a page designer and a 3D preview, then send it to you. You review it and email them a invoice link.</p>' +
      '<label style="display:block;margin:0 0 12px;font-size:.95rem"><input type="checkbox" id="bkOn"' + (b.enabled ? " checked" : "") + "> Offer a photobook to this client</label>" +
      '<div class="form" style="padding:0;box-shadow:none;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px">' +
      '<label class="field"><span>Min pages</span><input id="bkMin" type="number" min="2" step="2" value="' + b.minPages + '"></label>' +
      '<label class="field"><span>Max pages</span><input id="bkMax" type="number" min="2" step="2" value="' + b.maxPages + '"></label>' +
      '<label class="field"><span>Max photos</span><input id="bkPh" type="number" min="1" value="' + b.maxPhotos + '"></label></div>' +
      '<label class="field"><span>Note shown to the client (price, delivery, etc.)</span><input id="bkNote" maxlength="300" value="' + esc(b.note) + '" placeholder="e.g. Hardcover photobooks from \u00a345. I\u2019ll send you an invoice."></label>' +
      '<div class="row"><button class="btn sm pri" data-act="bookSave">Save photobook settings</button>' +
      (g.bookStatus ? '<a class="btn sm" href="/admin/book/' + g.id + '">Open the order</a>' : '<a class="btn sm" href="/admin/book/' + g.id + '">See their draft</a>') + "</div></div>";
  }

  function canvasPanel(g) {
    var c = Object.assign({ enabled: false, note: "" }, g.canvas || {});
    return '<div class="card panel"><div class="row sp"><b>Canvas</b>' + (g.canvasStatus ? '<span class="tag warn">' + BOOK_STATUS[g.canvasStatus] + "</span>" : "") + "</div>" +
      '<p class="sub" style="margin:6px 0 12px">Let this client order photo canvases (9 sizes, Colorland via Groupon). They pick a photo and size and frame it; you get an email, then send a invoice link. Prices already include your \u00a310 minimum profit.</p>' +
      '<label style="display:block;margin:0 0 12px;font-size:.95rem"><input type="checkbox" id="cvOn"' + (c.enabled ? " checked" : "") + "> Offer canvases to this client</label>" +
      '<label class="field"><span>Note shown to the client (optional)</span><input id="cvNote" maxlength="300" value="' + esc(c.note) + '"></label>' +
      '<div class="row"><button class="btn sm pri" data-act="canvasSave">Save canvas settings</button></div><div id="cvOrder"></div></div>';
  }
  function loadCanvasOrder() {
    var box = $("#cvOrder"); if (!box || !G) return;
    api("/galleries/" + G.id + "/canvas").then(function (r) {
      var o = r.order; if (!o) return;
      var ss = ["submitted", "invoiced", "paid", "ordered"];
      box.innerHTML = '<hr style="border:0;border-top:1px solid var(--line);margin:18px 0">' +
        '<p class="sub" style="margin:0 0 10px"><b>' + esc(o.name || "Client") + "</b> (" + esc(o.email) + ") \u00b7 " + new Date(o.submittedAt).toLocaleString("en-GB") + "</p>" +
        '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px">' + o.items.map(function (it, i) {
          var s = it.size.split("x"), sq = s[0] === s[1], d = sq || it.o !== "p" ? s : [s[1], s[0]];
          var ph = G.photos.filter(function (p) { return p.id === it.photo; })[0];
          return '<div style="border:1px solid var(--line);padding:8px"><div style="aspect-ratio:' + d[0] + "/" + d[1] + ';overflow:hidden;position:relative;background:#111"><img src="/api/admin/galleries/' + G.id + "/img/p/" + it.photo + '" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:' + it.px + "% " + it.py + "%;transform:scale(" + it.z / 100 + ");transform-origin:" + it.px + "% " + it.py + '%"></div>' +
            '<div style="font-size:.85rem;margin-top:6px">' + d[0] + " \u00d7 " + d[1] + " cm" + (sq ? "" : it.o === "p" ? " portrait" : " landscape") + "<br>\u00a3" + o.lines[i].toFixed(2) + "<br><span style=\"color:var(--mute)\">" + esc(ph ? ph.name : it.photo) + "</span></div></div>";
        }).join("") + "</div>" +
        '<p class="sub" style="margin:12px 0 4px">Total <b>\u00a3' + o.total.toFixed(2) + "</b> \u00b7 your cost about \u00a3" + o.cost.toFixed(2) + " \u00b7 profit about \u00a3" + (o.total - o.cost).toFixed(2) + "</p>" +
        '<p class="sub" style="margin:0 0 12px">In the Colorland editor: remove the logo, then use the crop shown above for each photo. Order each size via its Groupon voucher (canvases can\u2019t share a basket with photobooks).</p>' +
        (o.addr ? '<p class="sub"><b>Deliver to</b><br>' + esc(o.name) + "<br>" + [o.addr.l1, o.addr.l2, o.addr.city, o.addr.pc].filter(Boolean).map(esc).join("<br>") + "</p>" : "") +
        (o.notes ? '<p class="sub">Note: ' + esc(o.notes) + "</p>" : "") +
        '<div class="row" style="margin-bottom:10px">' + ss.map(function (k) { return '<button class="btn sm' + (o.status === k ? " on" : "") + '" data-cvst="' + k + '">' + BOOK_STATUS[k] + "</button>"; }).join("") + "</div>" +
        '<label class="field"><span>Invoice link (optional)</span><input id="cvLink" placeholder="https://" value="' + esc(o.payLink || "") + '"></label>' +
        '<label class="field"><span>Extra note in the email (optional)</span><input id="cvPN" maxlength="400"></label>' +
        '<div class="row"><button class="btn sm pri" id="cvPay">' + (o.status === "invoiced" ? "Resend invoice email" : "Email the invoice") + "</button></div>";
      box.querySelectorAll("[data-cvst]").forEach(function (b) { b.onclick = function () { api("/galleries/" + G.id + "/canvas/status", { json: { status: b.dataset.cvst } }).then(function () { toast("Status updated"); showGallery(G.id); }).catch(fail); }; });
      $("#cvPay").onclick = function () { var btn = this; btn.disabled = true; api("/galleries/" + G.id + "/canvas/pay", { json: { link: $("#cvLink").value.trim(), note: $("#cvPN").value } }).then(function () { toast("Payment link emailed"); showGallery(G.id); }).catch(function (e) { btn.disabled = false; fail(e); }); };
    }).catch(function () {});
  }

  function renderGallery() {
    var g = G, dl = daysLeft(g.expiresAt), favSet = new Set(g.favs);
    var favNames = g.photos.filter(function (p) { return favSet.has(p.id); }).map(function (p) { return p.name; });
    var h = '<p><a href="#">&larr; All galleries</a></p>' +
      '<h1>' + esc(g.title) + '</h1><p class="sub">' + esc(g.client || "No client name") + " · " + g.photos.length + " photos · " + fmtSize(g.bytes) + "</p>" +

      '<div class="card panel"><div class="kv">' +
      "<span>Gallery link</span><span class=\"row\"><span class=\"mono\">" + esc(g.url) + '</span><button class="btn sm" data-act="copyLink">Copy</button> <a class="btn sm" href="' + esc(g.url) + '" target="_blank" rel="noopener">Open</a></span>' +
      "<span>Password</span><span class=\"row\"><span class=\"mono\">" + esc(g.password) + '</span><button class="btn sm" data-act="copyPw">Copy</button></span>' +
      "<span>Deleted on</span><span class=\"row\"><span>" + fmtDate(g.expiresAt) + ' <span class="tag' + (dl <= 7 ? " warn" : "") + '">' + dl + ' days left</span></span><button class="btn sm" data-act="ext" data-d="7">+7 days</button><button class="btn sm" data-act="ext" data-d="30">+30 days</button><button class="btn sm" data-act="ext" data-d="90">+90 days</button></span>' +
      "<span>Preview emails</span><span><div class=\"row\"><input id=\"tpTo\" type=\"email\" placeholder=\"your email address\" style=\"flex:1;min-width:190px;padding:.55rem .8rem;border:1px solid var(--line);background:rgba(0,0,0,.28);color:var(--paper)\"><button class=\"btn sm\" data-act=\"tp\" data-kind=\"d7\">Send 1-week reminder</button><button class=\"btn sm\" data-act=\"tp\" data-kind=\"d2\">Send 48-hour reminder</button></div><div class=\"sub\" style=\"margin:6px 0 0;font-size:.85rem\">Sends you a copy of the reminder email, as the client would see it. The real reminders aren\u2019t affected.</div></span>" +
      "<span>Email to client</span><span><div class=\"row\"><span>" + (g.clientEmail ? esc(g.clientEmail) : '<em style="color:var(--mute)">No email saved. Add one below.</em>') + '</span>' +
      '<button class="btn sm pri" data-act="send"' + (g.clientEmail ? "" : " disabled") + ">" + (g.sent && g.sent.ready ? "Send again" : "Email link to client") + '</button></div>' +
      '<label style="font-size:14px;display:block;margin-top:8px"><input type="checkbox" id="incPw"> Include the password in the email</label></span>' +
      "</div></div>" +

      '<div class="card panel"><div class="row sp"><b>Edit details</b></div><div class="form" style="padding:14px 0 0;box-shadow:none">' +
      '<label class="field"><span>Gallery title</span><input id="et" value="' + esc(g.title) + '"></label>' +
      '<label class="field"><span>Client name</span><input id="ec" value="' + esc(g.client) + '"></label>' +
      '<label class="field"><span>Client email</span><input id="ee" type="email" value="' + esc(g.clientEmail) + '"></label>' +
      '<label class="field"><span>Password</span><div class="pwrow"><input id="ep" value="' + esc(g.password) + '"><button type="button" class="btn sm" id="eg">New</button></div></label>' +
      '<label class="full" style="display:block;margin:0 0 14px;font-size:.95rem"><input type="checkbox" id="eph"' + (g.emailPhotos === false ? "" : " checked") + '> Show a few of the photos in the reminder emails</label>' +
      '<div class="full"><button class="btn dark" data-act="save">Save changes</button></div></div></div>' +

      bookPanel(g) +
      canvasPanel(g) +

      imgPanel("cover", "Cover image (password page)", "Full-screen behind the password box. Landscape works best.", g) +
      imgPanel("header", "Header image (top of the gallery)", "The banner above the photos. If you don't choose one, the cover image is used here too.", g) +

      "<h2>Photos</h2>" +
      '<div class="row" style="margin:-4px 0 12px"><button class="btn sm" data-act="resort">Re-sort by date taken</button><span class="sub" style="margin:0">Oldest first, using the time your camera saved in each photo. This happens automatically on upload; use this for galleries uploaded earlier.</span></div>' +
      '<div class="drop" id="drop"><p>Drag your JPEGs here, or choose them. Full-size originals are kept for download; previews are made automatically.</p><button class="btn pri" id="pick">Choose photos</button><input type="file" id="files" accept="image/jpeg" multiple hidden>' +
      '<div class="prog" id="prog" hidden><div class="bar2"><i id="barI"></i></div><div class="plog" id="plog"></div><div class="bad" id="bad"></div></div></div>' +
      '<div class="pg" id="pg" style="margin-top:16px">' + g.photos.map(function (p) {
        return '<div class="pt' + (g.coverId === p.id || g.headerId === p.id ? " iscover" : "") + '" title="' + esc(p.name) + '"><img loading="lazy" src="/api/admin/galleries/' + g.id + "/img/t/" + p.id + '" alt="">' + (favSet.has(p.id) ? '<span class="fv">♥︎</span>' : "") + '<button class="cv' + (g.coverId === p.id ? " act" : "") + '" data-act="imgPhoto" data-kind="cover" data-id="' + p.id + '" title="Use as the password page cover">Cover</button><button class="cv hd' + (g.headerId === p.id ? " act" : "") + '" data-act="imgPhoto" data-kind="header" data-id="' + p.id + '" title="Use as the gallery header">Header</button><button class="del" data-act="delp" data-id="' + p.id + '" aria-label="Delete photo">&times;</button></div>';
      }).join("") + "</div>" +

      "<h2>Client activity</h2>" +
      '<div class="card panel"><div class="kv">' +
      "<span>Downloads</span><span>" + (g.stats.downloads || 0) + " single photos · " + (g.stats.zips || 0) + " ZIPs" + (g.stats.last ? " · last " + new Date(g.stats.last).toLocaleString("en-GB") : "") + "</span>" +
      "<span>Emails captured</span><span>" + (g.contacts.length ? '<div class="chips">' + g.contacts.map(function (c) { return '<span class="chip">' + esc(c.email) + "</span>"; }).join("") + "</div>" : '<span style="color:var(--mute)">None yet</span>') + "</span>" +
      "<span>Reminders</span><span>" + ["d7", "d2"].map(function (k) { return (k === "d7" ? "1 week" : "48 hours") + ": " + (g.sent && g.sent[k] ? "sent" : "not yet"); }).join(" · ") + "</span>" +
      "<span>Favourites (" + favNames.length + ")</span><span>" + (favNames.length ? '<button class="btn sm" data-act="copyFavs">Copy list of filenames</button>' : '<span style="color:var(--mute)">None yet</span>') + "</span>" +
      "</div></div>" +

      '<div style="margin-top:34px"><button class="btn danger sm" data-act="delg">Delete this gallery now</button></div>';
    root.innerHTML = h;
    wireGallery(favNames);
    loadCanvasOrder();
  }

  function wireGallery(favNames) {
    $("#eg").onclick = function () { $("#ep").value = genPassword(); };
    root.onclick = function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      var act = b.dataset.act;
      if (act === "copyLink") copy(G.url, "Link copied");
      else if (act === "copyPw") copy(G.password, "Password copied");
      else if (act === "imgPhoto") {
        api("/galleries/" + G.id + "/" + b.dataset.kind, { json: { photoId: b.dataset.id } }).then(function () { toast("Image updated"); showGallery(G.id); }).catch(fail);
      } else if (act === "imgDel") {
        api("/galleries/" + G.id + "/" + b.dataset.kind, { method: "DELETE" }).then(function () { toast("Image removed"); showGallery(G.id); }).catch(fail);
      } else if (act === "imgPick") {
        root.querySelector('.imgFile[data-kind="' + b.dataset.kind + '"]').click();
      }
      else if (act === "resort") {
        b.disabled = true; toast("Sorting\u2026", 8000);
        (function loop() {
          api("/galleries/" + G.id + "/resort", { method: "POST" }).then(function (r) {
            if (r.remaining > 0) return loop();
            toast(r.withDate + " of " + r.total + " photos had a date taken" + (r.withDate < r.total ? ". The rest are ordered by filename." : "."), 5000);
            showGallery(G.id);
          }).catch(function (e) { b.disabled = false; fail(e); });
        })();
      }
      else if (act === "tp") {
        var to = $("#tpTo").value.trim();
        if (!to) { toast("Type your email address first"); $("#tpTo").focus(); return; }
        b.disabled = true;
        api("/galleries/" + G.id + "/test-reminder", { json: { to: to, kind: b.dataset.kind } })
          .then(function () { b.disabled = false; toast("Preview sent to " + to + ". Check your inbox (and spam)."); })
          .catch(function (e) { b.disabled = false; fail(e); });
      }
      else if (act === "bookSave") {
        api("/galleries/" + G.id + "/book/settings", { json: { enabled: $("#bkOn").checked, minPages: $("#bkMin").value, maxPages: $("#bkMax").value, maxPhotos: $("#bkPh").value, note: $("#bkNote").value } })
          .then(function () { toast("Photobook settings saved"); showGallery(G.id); }).catch(fail);
      }
      else if (act === "canvasSave") {
        api("/galleries/" + G.id + "/canvas/settings", { json: { enabled: $("#cvOn").checked, note: $("#cvNote").value } })
          .then(function () { toast("Canvas settings saved"); showGallery(G.id); }).catch(fail);
      }
      else if (act === "copyFavs") copy(favNames.join("\n"), "Favourite filenames copied");
      else if (act === "ext") {
        api("/galleries/" + G.id, { method: "PATCH", json: { extendDays: +b.dataset.d } }).then(function () { toast("Extended"); showGallery(G.id); }).catch(fail);
      } else if (act === "save") {
        api("/galleries/" + G.id, { method: "PATCH", json: { title: $("#et").value, client: $("#ec").value, clientEmail: $("#ee").value, password: $("#ep").value, emailPhotos: $("#eph").checked } })
          .then(function () { toast("Saved"); showGallery(G.id); }).catch(fail);
      } else if (act === "send") {
        b.disabled = true;
        api("/galleries/" + G.id + "/send", { json: { includePassword: $("#incPw").checked } })
          .then(function () { toast("Email sent to " + G.clientEmail); showGallery(G.id); })
          .catch(function (er) { b.disabled = false; fail(er); });
      } else if (act === "delp") {
        if (!confirm("Delete this photo from the gallery?")) return;
        api("/galleries/" + G.id + "/photos/" + b.dataset.id, { method: "DELETE" }).then(function () { showGallery(G.id); }).catch(fail);
      } else if (act === "delg") {
        if (!confirm("Permanently delete this whole gallery and all its photos? This can't be undone.")) return;
        api("/galleries/" + G.id, { method: "DELETE" }).then(function () { toast("Gallery deleted"); location.hash = "#"; }).catch(fail);
      }
    };
    [].forEach.call(root.querySelectorAll(".imgFile"), function (inp) {
      inp.onchange = function () {
        var f = this.files[0], kind = this.dataset.kind; this.value = "";
        if (!f) return;
        toast("Uploading\u2026");
        decode(f).then(function (img) { return scaled(img, 2400, 0.86); }).then(function (blob) {
          return fetch("/api/admin/galleries/" + G.id + "/" + kind, { method: "PUT", body: blob, credentials: "same-origin" });
        }).then(function (r) { if (!r.ok) throw new Error("Upload failed"); toast("Image updated"); showGallery(G.id); }).catch(fail);
      };
    });
    var drop = $("#drop"), input = $("#files");
    $("#pick").onclick = function () { input.click(); };
    input.onchange = function () { startUpload([].slice.call(input.files)); input.value = ""; };
    ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("over"); }); });
    drop.addEventListener("drop", function (e) { startUpload([].slice.call(e.dataTransfer.files)); });
  }

  /* ---------- upload ---------- */
  var CRC_T = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(u8) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function decode(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () { return createImageBitmap(file); }).catch(viaImg);
    }
    return viaImg();
    function viaImg() {
      return new Promise(function (res, rej) {
        var u = URL.createObjectURL(file), im = new Image();
        im.onload = function () { res(im); };
        im.onerror = function () { rej(new Error("Can't read " + file.name)); };
        im.src = u;
      });
    }
  }
  function scaled(img, max, q) {
    var w = img.width || img.naturalWidth, h = img.height || img.naturalHeight;
    var r = Math.min(1, max / Math.max(w, h));
    var c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w * r)); c.height = Math.max(1, Math.round(h * r));
    var x = c.getContext("2d");
    x.imageSmoothingQuality = "high";
    x.drawImage(img, 0, 0, c.width, c.height);
    return new Promise(function (res, rej) { c.toBlob(function (b) { b ? res(b) : rej(new Error("Couldn't make preview")); }, "image/jpeg", q); });
  }
  function retry(fn, n) {
    return fn().catch(function (e) {
      if (n <= 0 || (e && e.message === "login")) throw e;
      return new Promise(function (r) { setTimeout(r, 800); }).then(function () { return retry(fn, n - 1); });
    });
  }
  function put(gid, kind, pid, blob) {
    return retry(function () {
      return fetch("/api/admin/galleries/" + gid + "/obj/" + kind + "/" + pid, { method: "PUT", body: blob, credentials: "same-origin" }).then(function (r) {
        if (r.status === 401) { showLogin(); throw new Error("login"); }
        if (!r.ok) throw new Error("Upload failed (" + r.status + ")");
      });
    }, 3);
  }

  // Reads the "date taken" stamp the camera saved inside the JPEG (EXIF). Returns milliseconds or null.
  function exifTaken(file) {
    return file.slice(0, 262144).arrayBuffer().then(function (buf) {
      var v = new DataView(buf);
      if (v.getUint16(0) !== 0xFFD8) return null;
      var off = 2;
      while (off < v.byteLength - 10) {
        var marker = v.getUint16(off), len = v.getUint16(off + 2);
        if (marker === 0xFFE1 && v.getUint32(off + 4) === 0x45786966) return tiff(v, off + 10);
        if ((marker & 0xFF00) !== 0xFF00) break;
        off += 2 + len;
      }
      return null;
    }).catch(function () { return null; });
  }
  function tiff(v, base) {
    var le = v.getUint16(base) === 0x4949;
    function u16(o) { return v.getUint16(o, le); }
    function u32(o) { return v.getUint32(o, le); }
    function find(ifd, tag) { var n = u16(ifd); for (var i = 0; i < n; i++) { var e = ifd + 2 + i * 12; if (u16(e) === tag) return e; } return 0; }
    function str(e) { var c = u32(e + 4), o = c > 4 ? base + u32(e + 8) : e + 8, s = ""; for (var i = 0; i < c - 1; i++) s += String.fromCharCode(v.getUint8(o + i)); return s; }
    var ifd0 = base + u32(base + 4);
    var ex = find(ifd0, 0x8769), exIfd = ex ? base + u32(ex + 8) : 0;
    var e = exIfd ? (find(exIfd, 0x9003) || find(exIfd, 0x9004)) : 0;
    if (!e) e = find(ifd0, 0x0132);
    if (!e) return null;
    var m = str(e).match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
    if (!m || +m[1] < 1990) return null;
    var ms = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    var sub = exIfd ? find(exIfd, 0x9291) : 0;
    if (sub) { var d = str(sub).replace(/\D/g, ""); if (d) ms += parseInt((d + "000").slice(0, 3), 10); }
    return ms;
  }

  var uploading = false;
  function startUpload(files) {
    if (uploading) return toast("An upload is already running");
    var bad = [];
    var ok = files.filter(function (f) {
      if (!/^image\/jpeg$/.test(f.type) && !/\.jpe?g$/i.test(f.name)) { bad.push(f.name + " (not a JPEG)"); return false; }
      if (f.size > 95e6) { bad.push(f.name + " (over 95 MB)"); return false; }
      return true;
    });
    var gid = G.id, total = ok.length, done = 0, failed = 0, idx = 0, pending = [], chain = Promise.resolve();
    if (!total) return toast(bad.length ? "Only JPEG files can be uploaded" : "No files chosen");
    uploading = true;
    $("#prog").hidden = false;
    $("#bad").textContent = "";
    function ui() {
      $("#barI").style.width = Math.round(((done + failed) / total) * 100) + "%";
      $("#plog").textContent = "Uploaded " + done + " of " + total + (failed ? " (" + failed + " failed)" : "") + ". Please keep this page open.";
    }
    function flush(force) {
      if (pending.length < 5 && !(force && pending.length)) return;
      var batch = pending.splice(0, 5);
      chain = chain.then(function () {
        return retry(function () { return api("/galleries/" + gid + "/photos", { json: { photos: batch.map(function (b) { return b.meta; }) } }); }, 2).then(function (r) {
          batch.forEach(function (b) {
            if (r.rejected.indexOf(b.meta.id) >= 0) { failed++; done--; bad.push(b.meta.name + " (not saved)"); }
          });
        }).catch(function (e) {
          failed += batch.length; done -= batch.length;
          batch.forEach(function (b) { bad.push(b.meta.name + " (" + e.message + ")"); });
        }).then(ui);
      });
    }
    function worker() {
      if (idx >= ok.length) return Promise.resolve();
      var f = ok[idx++];
      return one(f).then(function (meta) { done++; pending.push({ meta: meta }); flush(false); }, function (e) {
        if (e && e.message === "login") throw e;
        failed++; bad.push(f.name + " (" + (e && e.message || "failed") + ")");
      }).then(ui).then(worker);
    }
    function one(f) {
      var pid = rnd(10), meta;
      return decode(f).then(function (img) {
        meta = { id: pid, name: f.name, size: f.size, w: img.width || img.naturalWidth, h: img.height || img.naturalHeight };
        return Promise.all([scaled(img, 2400, 0.88), scaled(img, 600, 0.8), f.arrayBuffer(), exifTaken(f)]).then(function (r) {
          if (img.close) img.close();
          if (r[3]) meta.taken = r[3];
          meta.crc = crc32(new Uint8Array(r[2]));
          return put(gid, "o", pid, f).then(function () { return put(gid, "p", pid, r[0]); }).then(function () { return put(gid, "t", pid, r[1]); });
        });
      }).then(function () { return meta; });
    }
    ui();
    Promise.all([worker(), worker(), worker()]).then(function () {
      flush(true);
      return chain;
    }).then(function () {
      uploading = false;
      if (bad.length) $("#bad").textContent = "Couldn't upload: " + bad.join("; ");
      toast(done + " photo" + (done === 1 ? "" : "s") + " uploaded");
      if (!bad.length) showGallery(gid);
      else api("/galleries/" + gid).then(function (g) { G = g; var keep = $("#bad").textContent; renderGallery(); $("#prog").hidden = false; $("#bad").textContent = keep; $("#plog").textContent = "Finished. " + done + " uploaded, " + failed + " failed."; $("#barI").style.width = "100%"; });
    }).catch(function (e) { uploading = false; fail(e); });
  }

  route();
})();
