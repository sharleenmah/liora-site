(function () {
  "use strict";
  var path = location.pathname;
  var ADMIN = /^\/admin\/book\//.test(path);
  var gid = path.split("/")[ADMIN ? 3 : 2];
  var API = ADMIN ? "/api/admin/galleries/" + gid : "/api/g/" + gid;
  var IMG = ADMIN ? API + "/img/" : API + "/i/";
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  /* ---------- layouts: [x, y, w, h] in % of the two-page spread ---------- */
  var LAYOUTS = [
    { id: "full", n: "Full spread", s: [[0, 0, 100, 100]] },
    { id: "full-pg", n: "Full page", s: [[0, 0, 50, 100]] },
    { id: "two-full", n: "Two pages", s: [[0, 0, 50, 100], [50, 0, 50, 100]] },
    { id: "one-framed", n: "Single framed", s: [[8, 12, 34, 76]] },
    { id: "two-framed", n: "Two framed", s: [[7, 13, 36, 74], [57, 13, 36, 74]] },
    { id: "big-two", n: "Large + two", s: [[0, 0, 50, 100], [57, 10, 36, 38], [57, 52, 36, 38]] },
    { id: "stack3", n: "Large + three", s: [[0, 0, 50, 100], [55, 10, 38, 24], [55, 38, 38, 24], [55, 66, 38, 24]] },
    { id: "mosaic", n: "Collage", s: [[0, 0, 50, 100], [54, 10, 20, 50], [54, 62, 20, 28], [76, 10, 20, 28], [76, 40, 20, 50]] },
    { id: "four-large", n: "Four + large", s: [[4, 8, 21, 41], [27, 8, 21, 41], [4, 51, 21, 41], [27, 51, 21, 41], [50, 0, 50, 100]] },
    { id: "collage6", n: "Collage of six", s: [[4, 8, 44, 34], [4, 44, 21, 48], [27, 44, 21, 48], [52, 8, 21, 48], [75, 8, 21, 48], [52, 58, 44, 34]] },
    { id: "frame-text", n: "Photo + words", s: [[0, 0, 50, 100], [58, 38, 34, 52]], t: [[58, 17, 34, 14, "sm", "l"]] },
    { id: "quote", n: "Words + photo", s: [[57, 10, 36, 80]], t: [[8, 36, 36, 28, "xl", "c"]] },
    { id: "pano", n: "Panorama", s: [[6, 14, 88, 62]], t: [[6, 80, 88, 8, "md", "c"]] },
    { id: "quad", n: "Four", s: [[6, 14, 41, 34], [53, 14, 41, 34], [6, 52, 41, 34], [53, 52, 41, 34]] },
    { id: "six-stack", n: "Six stacked", s: [[6, 10, 40, 24], [6, 37, 40, 24], [6, 64, 40, 24], [54, 10, 40, 24], [54, 37, 40, 24], [54, 64, 40, 24]] },
    { id: "chapter", n: "Words only", s: [], t: [[14, 38, 72, 24, "xl", "c"]] }
  ];
  var LBY = {}; LAYOUTS.forEach(function (l) { LBY[l.id] = l; });

  /* ---------- single-page layouts: [x, y, w, h] in % of ONE page. A spread can mix a left and a right one ("pg:<left>:<right>") ---------- */
  var PAGES = [
    { id: "1f", c: 1, n: "Full bleed", s: [[0, 0, 100, 100]] }, { id: "1i", c: 1, n: "Inset", s: [[10, 10, 80, 80]] },
    { id: "1l", c: 1, n: "Landscape", s: [[8, 28, 84, 44]] }, { id: "1p", c: 1, n: "Portrait", s: [[20, 10, 60, 80]] },
    { id: "1s", c: 1, n: "Small, centred", s: [[28, 32, 44, 36]] }, { id: "1t", c: 1, n: "Top", s: [[0, 0, 100, 64]] },
    { id: "1c", c: 1, n: "With caption", s: [[10, 10, 80, 66]], t: [[10, 80, 80, 10, "md", "c"]] },
    { id: "2a", c: 2, n: "Stacked", s: [[10, 8, 80, 40], [10, 52, 80, 40]] }, { id: "2b", c: 2, n: "Side by side", s: [[6, 28, 41, 44], [53, 28, 41, 44]] },
    { id: "2c", c: 2, n: "Large + wide", s: [[0, 0, 100, 62], [10, 68, 80, 26]] }, { id: "2d", c: 2, n: "Two tall", s: [[8, 10, 40, 80], [52, 10, 40, 80]] },
    { id: "3a", c: 3, n: "Row of three", s: [[6, 30, 28, 40], [36, 30, 28, 40], [66, 30, 28, 40]] }, { id: "3b", c: 3, n: "Large + two", s: [[8, 8, 84, 44], [8, 56, 40, 36], [52, 56, 40, 36]] },
    { id: "3c", c: 3, n: "Tall + two", s: [[8, 8, 52, 84], [64, 8, 28, 40], [64, 52, 28, 40]] }, { id: "3d", c: 3, n: "Stack of three", s: [[10, 8, 80, 26], [10, 37, 80, 26], [10, 66, 80, 26]] },
    { id: "4a", c: 4, n: "Grid", s: [[8, 10, 40, 38], [52, 10, 40, 38], [8, 52, 40, 38], [52, 52, 40, 38]] }, { id: "4b", c: 4, n: "Large + three", s: [[8, 8, 84, 48], [8, 60, 26, 32], [37, 60, 26, 32], [66, 60, 26, 32]] },
    { id: "4c", c: 4, n: "Tall + three", s: [[8, 8, 52, 84], [64, 8, 28, 26], [64, 37, 28, 26], [64, 66, 28, 26]] },
    { id: "5a", c: 5, n: "Two + three", s: [[8, 8, 40, 40], [52, 8, 40, 40], [8, 52, 26, 40], [37, 52, 26, 40], [66, 52, 26, 40]] },
    { id: "5b", c: 5, n: "Wide + four", s: [[8, 8, 84, 36], [8, 48, 40, 20], [52, 48, 40, 20], [8, 72, 40, 20], [52, 72, 40, 20]] },
    { id: "6a", c: 6, n: "Two by three", s: [[8, 8, 40, 26], [52, 8, 40, 26], [8, 37, 40, 26], [52, 37, 40, 26], [8, 66, 40, 26], [52, 66, 40, 26]] },
    { id: "6b", c: 6, n: "Three by two", s: [[8, 22, 26, 26], [37, 22, 26, 26], [66, 22, 26, 26], [8, 52, 26, 26], [37, 52, 26, 26], [66, 52, 26, 26]] },
    { id: "7a", c: 7, n: "Seven", s: [[8, 8, 40, 26], [52, 8, 40, 26], [8, 37, 26, 26], [37, 37, 26, 26], [66, 37, 26, 26], [8, 66, 40, 26], [52, 66, 40, 26]] },
    { id: "8a", c: 8, n: "Two by four", s: [[8, 8, 40, 18], [52, 8, 40, 18], [8, 30, 40, 18], [52, 30, 40, 18], [8, 52, 40, 18], [52, 52, 40, 18], [8, 74, 40, 18], [52, 74, 40, 18]] },
    { id: "9a", c: 9, n: "Three by three", s: [[8, 8, 26, 26], [37, 8, 26, 26], [66, 8, 26, 26], [8, 37, 26, 26], [37, 37, 26, 26], [66, 37, 26, 26], [8, 66, 26, 26], [37, 66, 26, 26], [66, 66, 26, 26]] },
    { id: "ca", c: 12, n: "Three by four", s: [[8, 8, 26, 17], [37, 8, 26, 17], [66, 8, 26, 17], [8, 31, 26, 17], [37, 31, 26, 17], [66, 31, 26, 17], [8, 54, 26, 17], [37, 54, 26, 17], [66, 54, 26, 17], [8, 77, 26, 17], [37, 77, 26, 17], [66, 77, 26, 17]] },
    { id: "0w", c: 0, n: "Words only", s: [], t: [[12, 38, 76, 24, "xl", "c"]] }, { id: "0b", c: 0, n: "Blank page", s: [] }
  ];
  var PBY = {}; PAGES.forEach(function (l) { PBY[l.id] = l; });
  var PAGE_GROUP = function (c) { return c === 0 ? "No photos" : c === 12 ? "10+ photos" : c + (c === 1 ? " photo" : " photos"); };
  function LAY(id) {
    if (LBY[id]) return LBY[id];
    var m = /^pg:(\w+):(\w+)$/.exec(id || "");
    if (!m || !PBY[m[1]] || !PBY[m[2]]) return LBY.full;
    var a = PBY[m[1]], b = PBY[m[2]];
    var sc = function (o) { return function (r) { return [o + r[0] / 2, r[1], r[2] / 2, r[3]].concat(r.slice(4)); }; };
    return (LBY[id] = { id: id, n: "Single pages", s: a.s.map(sc(0)).concat(b.s.map(sc(50))), t: (a.t || []).map(sc(0)).concat((b.t || []).map(sc(50))) });
  }
  function pageParts(sp) { var m = /^pg:(\w+):(\w+)$/.exec(sp.layout || ""); return m ? [m[1], m[2]] : null; }
  var COVERS = [
    { id: "full", n: "Full photo, title at bottom" }, { id: "full-center", n: "Full photo, centred title" }, { id: "line", n: "Full photo with fine border" },
    { id: "photo", n: "Full page photo, no text" }, { id: "square", n: "Centred square photo, no text" },
    { id: "framed", n: "Framed photo on colour" }, { id: "split", n: "Photo above, colour band below" }, { id: "small", n: "Small photo on colour" },
    { id: "type", n: "Title only (no photo)" }, { id: "ink", n: "Charcoal & gold" }
  ];
  var PALETTE = { ivory: ["#ebe5cf", "#2b2b2d", "Cream eco-leather"], white: ["#ececec", "#2b2b2d", "White fabric with glitter"], greyvelvet: ["#c4c4c4", "#2b2b2d", "Light grey velvet"], greylinen: ["#b5b8b3", "#2b2b2d", "Grey-green linen"], pink: ["#dccfd3", "#2b2b2d", "Pale pink"], blue: ["#8fbfd4", "#2b2b2d", "Pale blue"], beige: ["#b3a698", "#2b2b2d", "Linen beige"], spruce: ["#1d4a36", "#f3f1ea", "Spruce green"], graphite: ["#45464a", "#f3f1ea", "Graphite faux leather"] }; // colours match Colorland fabric covers
  var COLOR_STYLES = { framed: 1, split: 1, small: 1, type: 1, square: 1 };
  var NO_TEXT = { photo: 1, square: 1 };
  var noPhotoCover = function () { return S.book.cover.style === "type"; };
  // Sizes, page bundles and Colorland print prices (standard coated paper, glossy/matte hardcover). Prices checked on colorland.com/uk/pricing.
  // Fabric cover = +£8 (not offered on A5). A5 prices include the hardcover upgrade (+£2); the A5 140-page price is the 100-page price + 40 extra pages at £0.75.
  var SIZES = {
    sq20: { n: "Square 20 × 20 cm", w: 20, h: 20, bundles: [28, 40, 60, 100, 140], prices: [18.95, 24.95, 34.95, 54.95, 74.95], gp: [6.99, 8.99, 11.99, 14.99, 20], gpf: [8.99, 10.99, 14.99, 17.99, 21.99], max: 160, fabric: true },
    sq30: { n: "Square 30 × 30 cm", w: 30, h: 30, bundles: [28, 40, 60, 100, 140], prices: [35.95, 44.95, 59.95, 89.95, 119.95], gp: [10.99, 13.99, 19.99, 27.99, 30], gpf: [12.99, 15.99, 21.99, 29.99, 35.99], max: 160, fabric: true },
    a4p: { n: "A4 Portrait", w: 21, h: 29.7, bundles: [28, 40, 60, 100, 140], prices: [24.95, 30.95, 40.95, 60.95, 80.95], gp: [7.99, 10.99, 13.99, 16.99, 25.99], gpf: [10.49, 13.49, 16.49, 25.99, 30.99], max: 160, fabric: true },
    a4l: { n: "A4 Landscape", w: 29.7, h: 21, bundles: [28, 40, 60, 100, 140], prices: [24.95, 30.95, 40.95, 60.95, 80.95], gp: [7.99, 10.99, 13.99, 16.99, 25.99], gpf: [10.49, 13.49, 16.49, 25.99, 30.99], max: 160, fabric: true },
    a5l: { n: "A5 Landscape (21 × 15 cm)", w: 21, h: 15, bundles: [32, 40, 60, 80, 100], prices: [17.95, 20.99, 28.59, 36.19, 43.79], gp: [6.99, 7.99, 8.99, 9.99, 11.99], max: 100, fabric: false }
  };
  var OLD_SIZE = { square: "sq20", portrait: "a4p", landscape: "a4l" };
  var COVER_TYPES = { gloss: "Glossy", matte: "Matte", fabric: "Fabric" };
  // £ added on top of Colorland's price. The client sees one all-in total with "free UK delivery".
  // Client price = the HIGHER of (CLIENT_PCT of Colorland's list price) and (what you pay via Groupon + logo fee + delivery + MIN_PROFIT).
  // gp / gpf = Groupon voucher price (standard / fabric) per bundle. 140-page standard prices for 20x20 (£20) and 30x30 (£30) as stated by Sharleen.
  var PRICING = { EXTRA_PAGE: 0.75, FABRIC: 8, LOGO: 4, DELIVERY: 8, CLIENT_PCT: 0.6, MIN_PROFIT: 10 };
  function sizeOf(b) { return SIZES[b.size] || SIZES.sq20; }
  function pagesMin() { return Math.max(sizeOf(S.book).bundles[0], S.set.minPages || 0); }
  function pagesMax() { return Math.min(sizeOf(S.book).max, S.set.maxPages || 999); }
  function up95(x) { var p = Math.ceil(x) - 0.05; return p < x ? p + 1 : p; }
  function bundlePrice(z, i, fin) {
    var fab = fin === "fabric" && z.fabric, list = z.prices[i] + (fab ? PRICING.FABRIC : 0);
    var cost = (fab ? z.gpf[i] : z.gp[i]) + PRICING.LOGO + PRICING.DELIVERY;
    var pct = up95(list * PRICING.CLIENT_PCT), floor = up95(cost + PRICING.MIN_PROFIT), total = Math.max(pct, floor);
    return { total: total, list: list, cost: cost, profit: total - cost, rule: floor > pct ? "minimum profit" : "60% of Colorland" };
  }
  function bookPrice(b) {
    var z = SIZES[b.size]; if (!z) return null;
    var pages = b.spreads.length * 2, k = -1;
    z.bundles.forEach(function (n, i) { if (pages >= n) k = i; });
    if (k < 0) return null;
    var p = bundlePrice(z, k, b.finish), extra = (pages - z.bundles[k]) * PRICING.EXTRA_PAGE;
    return { total: p.total + extra, list: p.list + extra, cost: p.cost + extra, profit: p.profit, rule: p.rule };
  }
  function allIn(z, i, fin) { return bundlePrice(z, i, fin).total; }
  function gbp(n) { return "£" + (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, ""); }
  var S = { photos: [], by: {}, favs: new Set(), set: { enabled: true, minPages: 28, maxPages: 100, maxPhotos: 60, note: "" }, book: null, sel: -1, pick: null, adj: null, tab: "design", filter: "all", status: "", order: null, email: "", client: "", title: "" };
  var toastT, saveT, saveSeq = 0;

  function toast(msg, ms) { var t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, ms || 2800); }
  function msg(t, p) { $("#msgT").textContent = t; $("#msgP").innerHTML = p || ""; $("#msg").hidden = false; $("#app").hidden = true; }
  function jget(url) { return fetch(url, { credentials: "same-origin" }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || "Error"); e.status = r.status; throw e; } return j; }); }); }
  function jsend(url, method, data) { return fetch(url, { method: method, credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(data) }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || "Error"); e.status = r.status; throw e; } return j; }); }); }

  /* ---------- book helpers ---------- */
  function specAR() { var z = sizeOf(S.book); return (2 * z.w) / z.h; }
  function pageAR() { var z = sizeOf(S.book); return z.w / z.h; }
  function newSpread(layout) { var l = LBY[layout || "two-framed"]; return { layout: l.id, flip: false, bg: "cream", slots: l.s.map(function () { return null; }), pos: l.s.map(function () { return null; }), texts: (l.t || []).map(function () { return ""; }), ts: [], free: [] }; }
  function defaultBook() { return { size: "sq30", cover: { style: "full", color: "ivory", title: S.title, subtitle: "", photo: null, pos: null }, finish: "gloss", spreads: [] }; }
  function rects(sp) {
    var l = LAY(sp.layout);
    var fx = function (r) { return sp.flip ? [100 - r[0] - r[2], r[1], r[2], r[3]].concat(r.slice(4)) : r; };
    return { s: l.s.map(fx), t: (l.t || []).map(fx) };
  }
  function normSpread(sp) { var l = LAY(sp.layout); while (sp.slots.length < l.s.length) sp.slots.push(null); sp.slots.length = l.s.length; var tl = (l.t || []).length; while (sp.texts.length < tl) sp.texts.push(""); sp.texts.length = tl; sp.pos = sp.pos || []; while (sp.pos.length < l.s.length) sp.pos.push(null); sp.pos.length = l.s.length; sp.ts = sp.ts || []; sp.free = sp.free || []; return sp; }
  function usedCount() { var b = S.book; return (b.cover.photo && !noPhotoCover() ? 1 : 0) + b.spreads.reduce(function (n, s) { return n + s.slots.filter(Boolean).length; }, 0); }
  function emptyCount() { var b = S.book; return (b.cover.photo || noPhotoCover() ? 0 : 1) + b.spreads.reduce(function (n, s) { return n + s.slots.filter(function (x) { return !x; }).length; }, 0); }
  function usedSet() { var u = {}, b = S.book; if (b.cover.photo && !noPhotoCover()) u[b.cover.photo] = 1; b.spreads.forEach(function (s) { s.slots.forEach(function (x) { if (x) u[x] = 1; }); }); return u; }
  function src(id, kind) { return IMG + kind + "/" + id; }

  /* ---------- photo placement inside a frame: position (x,y in %) and zoom ---------- */
  // If the stored size of a photo doesn't match the real image (rotated phone photos can be recorded sideways), use the real one so it isn't squashed, and tell the server.
  var dimFix = {}, dimT = 0;
  function checkDims(id, im) {
    var p = S.by[id], nw = im.naturalWidth, nh = im.naturalHeight; if (!p || !nw || !nh) return;
    if (Math.abs(nw / nh - p.w / p.h) / (p.w / p.h) <= 0.03) return;
    var r = nw / nh; // keep the stored scale, correct the shape
    p.w = nw; p.h = nh; dimFix[id] = [nw, nh];
    clearTimeout(dimT); dimT = setTimeout(function () {
      var d = dimFix; dimFix = {};
      if (!ADMIN) jsend(API + "/dims", "POST", { d: d }).catch(function () {});
      drawCanvas(); drawStrip(); drawTray();
    }, 500);
  }
  function fitImg(id, sar, pos, kind) {
    var p = S.by[id], ar = p.w / p.h, z = (pos && pos.z) || 1, x = pos && pos.x != null ? pos.x : 50, y = pos && pos.y != null ? pos.y : 50;
    var wp = Math.max(1, ar / sar) * z * 100, hp = wp * sar / ar;
    var im = document.createElement("img"); im.alt = ""; im.draggable = false; im.src = src(id, kind);
    im.onload = function () { checkDims(id, im); };
    im.style.cssText = "position:absolute;max-width:none;width:" + wp + "%;height:" + hp + "%;left:" + (-(wp - 100) * x / 100) + "%;top:" + (-(hp - 100) * y / 100) + "%";
    return im;
  }
  // while a photo is being adjusted: show the part that is cropped away (faded), and a centre move handle
  function ghostify(slot) {
    if (!slot || !slot.classList.contains("adjusting")) return;
    $$(".ghost", slot).forEach(function (g) { g.remove(); });
    var im = slot.querySelector("img:not(.ghost)"); if (!im) return;
    var wp = parseFloat(im.style.width), hp = parseFloat(im.style.height), l = parseFloat(im.style.left), t = parseFloat(im.style.top);
    var f = function (v) { return Math.max(0, Math.round(v * 100) / 100) + "%"; };
    im.style.clipPath = "inset(" + f(-t / hp * 100) + " " + f(100 - (100 - l) / wp * 100) + " " + f(100 - (100 - t) / hp * 100) + " " + f(-l / wp * 100) + ")";
    var g = im.cloneNode(); g.className = "ghost"; g.style.clipPath = ""; im.parentNode.insertBefore(g, im);
    if (!slot.querySelector(".mv")) slot.insertAdjacentHTML("beforeend", '<div class="mv" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg></div>');
  }
  function getPos(key) { return key === "cover" ? S.book.cover.pos : (S.book.spreads[S.sel].pos || [])[+key] || null; }
  function setPos(key, v) {
    if (key === "cover") { S.book.cover.pos = v; return; }
    var sp = S.book.spreads[S.sel]; sp.pos = sp.pos || []; while (sp.pos.length < sp.slots.length) sp.pos.push(null); sp.pos[+key] = v;
  }

  /* ---------- rendering of pages ---------- */
  // opts: { edit:bool, kind:"t"|"p"|"o"|"auto" }
  function slotButtons(key, filled) {
    return '<button class="rm" data-rm="' + key + '" aria-label="Remove photo">&times;</button><button class="adj" data-adj="' + key + '" aria-label="Move and zoom photo" title="Move / zoom photo">&#10021;</button>';
  }
  // Free text boxes (drag, resize, own font/size/colour). Used on spreads and on the front cover.
  function renderFree(el, list, opts) {
    (list || []).forEach(function (f, j) {
      var d = document.createElement("div");
      d.className = "txt md free" + (f.align === "c" ? " c" : "");
      d.style.cssText = "left:" + f.x + "%;top:" + f.y + "%;width:" + f.w + "%;height:" + f.h + "%;" + tstyle(f);
      if (opts.edit) {
        if (S.tsel && S.tsel.k === "f" && S.tsel.j === j) d.classList.add("tsel");
        var ta = document.createElement("textarea");
        ta.value = f.text || ""; ta.dataset.f = j; ta.placeholder = "Type here"; ta.rows = 1; d.appendChild(ta);
        d.insertAdjacentHTML("beforeend", '<i class="fmv" data-fa="mv" title="Drag to move">&#10021;</i><i class="frs" data-fa="rs" title="Drag to resize">&#8690;</i><i class="frm" data-fa="rm" title="Delete text box">&times;</i>');
      } else if (f.text) { d.innerHTML = '<div class="t">' + esc(f.text) + "</div>"; }
      else return;
      el.appendChild(d);
    });
  }
  // The thing that owns the free text boxes on the page being edited: the cover or the current spread.
  function host() { return S.sel < 0 ? S.book.cover : S.book.spreads[S.sel]; }
  function hostFree() { var o = host(); o.free = o.free || []; return o.free; }
  function renderSpread(sp, opts) {
    opts = opts || {};
    var R = rects(sp), el = document.createElement("div"), ar = specAR();
    el.className = "sp2 " + sp.bg + (opts.edit ? " edit" : "");
    R.s.forEach(function (r, k) {
      var id = sp.slots[k], d = document.createElement("div");
      d.className = "slot " + (id ? "filled" : "empty");
      d.style.cssText = "left:" + r[0] + "%;top:" + r[1] + "%;width:" + r[2] + "%;height:" + r[3] + "%";
      d.dataset.k = k;
      if (id && S.by[id]) {
        var kind = opts.kind === "auto" ? (r[2] >= 30 ? "p" : "t") : (opts.kind || "p");
        d.appendChild(fitImg(id, (r[2] * ar) / r[3], sp.pos && sp.pos[k], kind));
        if (opts.edit) {
          var adjOn = S.adj === String(k);
          d.draggable = !adjOn; if (adjOn) d.classList.add("adjusting");
          d.insertAdjacentHTML("beforeend", slotButtons(k) + (adjOn ? '<i class="scl a" data-s="tl"></i><i class="scl b" data-s="tr"></i><i class="scl c" data-s="bl"></i><i class="scl d" data-s="br"></i>' : "")); if (adjOn) ghostify(d);
        }
      }
      el.appendChild(d);
    });
    R.t.forEach(function (r, j) {
      var d = document.createElement("div");
      d.className = "txt " + r[4] + (r[5] === "c" ? " c" : "");
      d.style.cssText = "left:" + r[0] + "%;top:" + r[1] + "%;width:" + r[2] + "%;height:" + r[3] + "%;" + tstyle(tsOf(sp, j));
      if (opts.edit && S.tsel && S.tsel.k === "t" && S.tsel.j === j) d.classList.add("tsel");
      var v = sp.texts[j] || "";
      if (opts.edit) {
        var ta = document.createElement("textarea");
        ta.value = v; ta.dataset.j = j; ta.placeholder = r[4] === "xl" ? "Add a title or quote" : "Add a caption";
        ta.rows = 1; d.appendChild(ta);
      } else if (v) { d.innerHTML = '<div class="t">' + esc(v) + "</div>"; }
      el.appendChild(d);
    });
    renderFree(el, sp.free, opts);
    return el;
  }

  // Text fonts (Google Fonts, all offered in Colorland's editor) and text colours (no white: it won't print on cream pages)
  var FONTS = [
    ["", "Bodoni Moda", '"Bodoni Moda",Georgia,serif', 400, "Bodoni Moda (default)"],
    ["abril", "Abril Fatface", '"Abril Fatface",serif', 400, "Abril Fatface"],
    ["cormU", "Cormorant Unicase", '"Cormorant Unicase",serif', 700, "Cormorant Unicase"],
    ["crimson", "Crimson Text", '"Crimson Text",serif', 400, "Crimson Text"],
    ["forum", "Forum", '"Forum",serif', 400, "Forum"],
    ["lato", "Lato", '"Lato",sans-serif', 400, "Lato"],
    ["barlow", "Barlow", '"Barlow",sans-serif', 400, "Barlow"],
    ["fira", "Fira Sans", '"Fira Sans",sans-serif', 400, "Fira Sans"],
    ["anton", "Anton", '"Anton",sans-serif', 400, "Anton"],
    ["yeseva", "Yeseva One", '"Yeseva One",serif', 400, "Yeseva One"],
    ["allura", "Allura", '"Allura",cursive', 400, "Allura (script)"]
  ];
  var FBY = {}; FONTS.forEach(function (f) { FBY[f[0]] = f; });
  var TCOLS = [["", "Automatic"], ["#1a1a1a", "Black"], ["#4a4a4a", "Charcoal"], ["#8a8a8a", "Grey"], ["#c9a227", "Gold"], ["#b5651d", "Copper"], ["#c0392b", "Red"], ["#7a1f2b", "Burgundy"], ["#e29bb0", "Pink"], ["#1f3a5f", "Navy"], ["#5b9bd5", "Sky blue"], ["#2f5d3a", "Forest"]], TWHITE = ["#ffffff", "White"];
  function tstyle(o) { var f = FBY[o && o.font] || FBY[""], s = ""; if (o && o.font) s += "--tf:" + f[2].replace(/"/g, "'") + ";--tw:" + f[3] + ";"; if (o && o.tc) s += "--tc:" + o.tc + ";"; if (o && o.sz && o.sz !== 1) s += "--ts:" + o.sz + ";"; return s; }
  function tsOf(sp, j) { return Object.assign({ font: sp.font, tc: sp.tc }, sp.ts && sp.ts[j]); }
  function coverTS(c, w) { return Object.assign({ font: c.font, tc: c.tc }, c.ts && c.ts[w]); }
  function fontOpts() { return FONTS.map(function (f) { return '<option value="' + f[0] + '" style="font-family:' + f[2].replace(/"/g, "'") + '">' + f[4] + "</option>"; }).join(""); }
  function drawTc(box, cur, pages) { box.innerHTML = (pages ? TCOLS.concat([TWHITE]) : TCOLS).map(function (c) { return '<button type="button" class="sw' + ((cur || "") === c[0] ? " on" : "") + (c[0] ? "" : " auto") + '" data-tc="' + c[0] + '" title="' + c[1] + '" style="' + (c[0] ? "background:" + c[0] : "") + '">' + (c[0] ? "" : "A") + "</button>"; }).join(""); }
  function spreadTexts(s) {
    var out = s.texts.map(function (t, i) { return t ? "&ldquo;" + esc(t) + "&rdquo;" + fontNote(tsOf(s, i)) : ""; }).concat((s.free || []).map(function (f) { return f.text ? "&ldquo;" + esc(f.text) + "&rdquo; (text box)" + fontNote(f) : ""; })).filter(Boolean);
    return out.length ? "<br>" + out.join("<br>") : "";
  }
  function fontNote(o) { var f = FBY[o.font], c = TCOLS.concat([TWHITE]).filter(function (x) { return x[0] && x[0] === o.tc; })[0]; return (f && o.font ? " [" + f[1] + "]" : "") + (o.sz && o.sz !== 1 ? " [" + Math.round(o.sz * 100) + "%]" : "") + (c ? " [" + c[1] + " text]" : ""); }
  function lum(hex) { var n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
  // Back cover: solid colour with the small LIORA Creative Studio logo, black or white depending on the colour
  function renderBack() {
    var st = S.book.cover.style, bg = st === "ink" ? "#1d1d1f" : (PALETTE[S.book.cover.color] || PALETTE.ivory)[0];
    var el = document.createElement("div"); el.className = "cv back"; el.style.background = bg; el.style.color = lum(bg) > 0.55 ? "#111" : "#fff";
    el.innerHTML = '<div class="blogo"><i class="m"></i><i class="s"></i></div>';
    return el;
  }
  var COVER_BOX = { photo: [0, 0, 100, 100], full: [0, 0, 100, 100], "full-center": [0, 0, 100, 100], line: [0, 0, 100, 100], framed: [9, 8, 82, 64], split: [0, 0, 100, 62], small: [26, 13, 48, 48], ink: [20, 17, 60, 46] };
  // a physically square photo, centred on the cover whatever the book's shape
  function squareBox() { var a = pageAR(), w = 70 * Math.min(1, 1 / a), h = 70 * Math.min(a, 1); return [(100 - w) / 2, (100 - h) / 2, w, h]; }
  function renderCover(opts) {
    opts = opts || {};
    var c = S.book.cover, el = document.createElement("div"), st = c.style, pal = PALETTE[c.color] || PALETTE.ivory;
    el.className = "cv " + st;
    if (COLOR_STYLES[st]) { el.style.background = pal[0]; el.style.color = pal[1]; }
    var box = st === "square" ? squareBox() : COVER_BOX[st];
    if (box) {
      var kind = opts.kind === "auto" ? "p" : (opts.kind || "p");
      var slot = document.createElement("div");
      slot.className = "slot " + (c.photo ? "filled" : "empty");
      slot.dataset.k = "cover";
      slot.style.cssText = "left:" + box[0] + "%;top:" + box[1] + "%;width:" + box[2] + "%;height:" + box[3] + "%";
      if (c.photo && S.by[c.photo]) {
        slot.appendChild(fitImg(c.photo, (box[2] * pageAR()) / box[3], c.pos, kind));
        if (opts.edit) { var adjOn = S.adj === "cover"; slot.draggable = !adjOn; if (adjOn) slot.classList.add("adjusting"); slot.insertAdjacentHTML("beforeend", slotButtons("cover") + (adjOn ? '<i class="scl a"></i><i class="scl b"></i><i class="scl c"></i><i class="scl d"></i>' : "")); if (adjOn) ghostify(slot); }
      }
      el.appendChild(slot);
    }
    if (st === "full") el.insertAdjacentHTML("beforeend", '<div class="shade"></div>');
    if (st === "full-center") el.insertAdjacentHTML("beforeend", '<div class="shade2"></div>');
    if (st === "line") el.insertAdjacentHTML("beforeend", '<div class="shade"></div><div class="rule"></div>');
    if (st === "ink") el.insertAdjacentHTML("beforeend", '<div class="mark" style="top:5%"></div>');
    var ct = coverTS(c, "t"), cs = coverTS(c, "s");
    if (!NO_TEXT[st]) el.insertAdjacentHTML("beforeend", '<div class="ttl"><b style="' + tstyle(ct) + (ct.tc ? "color:" + ct.tc + ";" : "") + '">' + esc(c.title || "Your title") + "</b>" + (c.subtitle ? '<i style="' + tstyle(cs) + (cs.tc ? "color:" + cs.tc + ";" : "") + '">' + esc(c.subtitle) + "</i>" : "") + "</div>");
    renderFree(el, c.free, opts);
    if (opts.edit) el.classList.add("edit");
    return el;
  }

  /* ---------- design tab ---------- */
  function setAR(el, ar) { el.style.aspectRatio = String(ar); }

  function drawCanvas() {
    var cv = $("#canvas"), b = S.book;
    cv.innerHTML = "";
    if (S.sel < 0) {
      cv.classList.add("cover"); setAR(cv, pageAR());
      cv.appendChild(renderCover({ edit: !ADMIN, kind: "auto" }));
      $("#spLabel").textContent = "Front cover";
    } else {
      cv.classList.remove("cover"); setAR(cv, specAR());
      var sp = b.spreads[S.sel];
      cv.appendChild(renderSpread(sp, { edit: !ADMIN, kind: "auto" }));
      $("#spLabel").textContent = "Pages " + (S.sel * 2 + 1) + "–" + (S.sel * 2 + 2);
    }
    cv.classList.toggle("adjmode", S.adj !== null);
    drawAdjBar();
    $("#prevSp").disabled = S.sel <= -1;
    $("#nextSp").disabled = S.sel >= b.spreads.length - 1;
    if (!ADMIN) {
      $("#coverTools").hidden = S.sel >= 0;
      $("#spreadTools").hidden = S.sel < 0;
      if (S.sel < 0) { $("#covTitle").closest(".field").hidden = $("#covSub").closest(".field").hidden = !!NO_TEXT[b.cover.style]; $("#covStyle").value = b.cover.style; $("#covTitle").value = b.cover.title; $("#covSub").value = b.cover.subtitle; drawSwatches(); }
      else drawLayoutPicker();
      drawTxtBar();
    }
  }

  // ---- per-text style bar: every text (cover title, subtitle, layout text, free text box) has its own font, size and colour ----
  function tsTarget() {
    var t = S.tsel, b = S.book;
    if (S.sel < 0) {
      if (t && t.k === "f" && hostFree()[t.j]) return t;
      if (!t || (t.k !== "cT" && t.k !== "cS")) t = S.tsel = { k: "cT" };
      return t;
    }
    var sp = b.spreads[S.sel];
    if (!t || (t.k !== "t" && t.k !== "f") || (t.k === "t" && t.j >= sp.texts.length) || (t.k === "f" && !sp.free[t.j])) return (S.tsel = null);
    return t;
  }
  function tsGet(t) {
    var b = S.book, sp = S.sel >= 0 ? b.spreads[S.sel] : null;
    if (t.k === "cT") return coverTS(b.cover, "t"); if (t.k === "cS") return coverTS(b.cover, "s");
    return t.k === "f" ? hostFree()[t.j] : tsOf(sp, t.j);
  }
  function tsPatch(p) {
    var t = tsTarget(); if (!t) return;
    var b = S.book, sp = S.sel >= 0 ? b.spreads[S.sel] : null, o;
    if (t.k === "cT" || t.k === "cS") { b.cover.ts = b.cover.ts || {}; var w = t.k === "cT" ? "t" : "s"; o = b.cover.ts[w] = b.cover.ts[w] || {}; }
    else if (t.k === "f") o = hostFree()[t.j];
    else { sp.ts = sp.ts || []; o = sp.ts[t.j] = sp.ts[t.j] || {}; }
    Object.assign(o, p); drawCanvas(); refreshStripItem(); queueSave();
  }
  function drawTxtBar() {
    if (ADMIN) return;
    var t = tsTarget(), bar = $("#txtBar");
    bar.hidden = !t; $("#tbHint").hidden = !!t || S.sel < 0;
    if (!t) return;
    var s = tsGet(t), pages = S.sel >= 0 || t.k === "f";
    $("#tbWhat").textContent = "Text style: " + (t.k === "cT" ? "cover title" : t.k === "cS" ? "cover subtitle" : t.k === "f" ? "text box" : "page text") + " (only this text changes)";
    $("#tbFont").value = s.font || "";
    $("#tbSize").value = Math.round((s.sz || 1) * 100); $("#tbSizeV").textContent = Math.round((s.sz || 1) * 100) + "%";
    drawTc($("#tbTc"), s.tc, pages);
    $("#tbHexBox").hidden = !pages;
    if (pages) { $("#tbHex").value = /^#[0-9a-f]{6}$/i.test(s.tc || "") ? s.tc : "#1a1a1a"; $("#tbHexT").value = s.tc || ""; }
    $("#tbDel").hidden = t.k !== "f";
  }
  function drawSwatches() {
    var box = $("#covColors");
    box.innerHTML = Object.keys(PALETTE).map(function (k) { return '<button type="button" class="sw' + (S.book.cover.color === k ? " on" : "") + '" data-c="' + k + '" title="' + PALETTE[k][2] + '" style="background:' + PALETTE[k][0] + '"></button>'; }).join("");
  }
  function glyph(l, flip) {
    var sp = { layout: l.id, flip: flip };
    var R = rects(sp), h = "";
    R.s.forEach(function (r) { h += '<i style="left:' + r[0] + "%;top:" + r[1] + "%;width:" + r[2] + "%;height:" + r[3] + '%"></i>'; });
    R.t.forEach(function (r) { var y = r[1] + r[3] / 2; h += '<u style="left:' + r[0] + "%;top:" + y + "%;width:" + r[2] + '%"></u>'; });
    return h;
  }
  function pageGlyph(l) {
    var h = "";
    l.s.forEach(function (r) { h += '<i style="left:' + r[0] + "%;top:" + r[1] + "%;width:" + r[2] + "%;height:" + r[3] + '%"></i>'; });
    (l.t || []).forEach(function (r) { h += '<u style="left:' + r[0] + "%;top:" + (r[1] + r[3] / 2) + "%;width:" + r[2] + '%"></u>'; });
    return h;
  }
  function drawLayoutPicker() {
    var sp = S.book.spreads[S.sel], mode = S.layMode || "both";
    $$("#layMode button").forEach(function (b) { b.classList.toggle("on", b.dataset.m === mode); });
    if (mode === "both") {
      $("#layouts").innerHTML = LAYOUTS.map(function (l) {
        return '<div class="lay' + (sp && sp.layout === l.id ? " on" : "") + '" data-l="' + l.id + '"><div class="g">' + glyph(l, sp && sp.flip) + "</div><span>" + l.n + "</span></div>";
      }).join("");
    } else {
      var cur = sp && pageParts(sp), side = mode === "R" ? 1 : 0, last = -1, h = "", ar = pageAR();
      PAGES.forEach(function (l) {
        if (l.c !== last) { last = l.c; h += '<div class="layhead">' + PAGE_GROUP(l.c) + "</div>"; }
        h += '<div class="lay pg' + (cur && cur[side] === l.id ? " on" : "") + '" data-p="' + l.id + '"><div class="g" style="aspect-ratio:' + Math.round(ar * 100) / 100 + '">' + pageGlyph(l) + "</div><span>" + l.n + "</span></div>";
      });
      $("#layouts").innerHTML = h;
    }
    $$("#bgSeg button").forEach(function (b) { b.classList.toggle("on", sp && sp.bg === b.dataset.bg); });
  }
  // put a single-page layout on the left or right page, keeping the other page's photos
  function sideItems(sp) {
    var R = rects(sp), out = [{ slots: [], pos: [], texts: [], ts: [] }, { slots: [], pos: [], texts: [], ts: [] }];
    R.s.forEach(function (r, k) { var o = out[r[0] + r[2] / 2 < 50 ? 0 : 1]; o.slots.push(sp.slots[k] || null); o.pos.push((sp.pos && sp.pos[k]) || null); });
    R.t.forEach(function (r, j) { var o = out[r[0] + r[2] / 2 < 50 ? 0 : 1]; o.texts.push(sp.texts[j] || ""); o.ts.push((sp.ts && sp.ts[j]) || null); });
    return out;
  }
  function applyPage(pid) {
    var sp = S.book.spreads[S.sel], side = S.layMode === "R" ? 1 : 0, cur = pageParts(sp), items = sideItems(sp);
    var ids = cur ? cur.slice() : ["1i", "1i"]; ids[side] = pid;
    var slots = [], pos = [], texts = [], tsn = [];
    [0, 1].forEach(function (i) {
      var L = PBY[ids[i]], keep = i !== side && cur, it = items[i], n = L.s.length, tn = (L.t || []).length, pool = it.slots.filter(Boolean);
      for (var k = 0; k < n; k++) { slots.push(keep ? it.slots[k] || null : (pool[k] || null)); pos.push(keep ? it.pos[k] || null : null); }
      for (var j = 0; j < tn; j++) { texts.push(it.texts[j] || ""); tsn.push(it.ts[j] || null); }
    });
    sp.layout = "pg:" + ids[0] + ":" + ids[1]; sp.flip = false; sp.slots = slots; sp.pos = pos; sp.texts = texts; sp.ts = tsn; S.adj = null;
    changed();
  }

  function drawStrip() {
    var b = S.book, h = "";
    h += '<div class="si cvr' + (S.sel < 0 ? " on" : "") + '" data-i="-1"><div class="m" style="--ar:' + pageAR() + '" data-m="c"></div><small>Cover</small></div>';
    b.spreads.forEach(function (s, i) { h += '<div class="si' + (S.sel === i ? " on" : "") + '" data-i="' + i + '"' + (ADMIN ? "" : ' draggable="true"') + '><div class="m" style="--ar:' + specAR() + '" data-m="' + i + '"></div><small>' + (i * 2 + 1) + "–" + (i * 2 + 2) + "</small></div>"; });
    var st = $("#strip"); st.innerHTML = h;
    $$(".m", st).forEach(function (m) {
      var k = m.dataset.m;
      m.appendChild(k === "c" ? renderCover({ kind: "t" }) : k === "b" ? renderBack() : renderSpread(b.spreads[+k], { kind: "t" }));
    });
    var on = $(".si.on", st); if (on && st.scrollTo) { var x = on.offsetLeft - st.clientWidth / 2 + on.clientWidth / 2; st.scrollTo({ left: x, behavior: "smooth" }); }
  }

  var trayKey = "";
  function drawTray() {
    var u = usedSet(), list = S.photos.filter(function (p) {
      if (S.filter === "fav") return S.favs.has(p.id);
      if (S.filter === "unused") return !u[p.id];
      return true;
    });
    var key = S.filter + "|" + list.map(function (p) { return p.id; }).join(",");
    if (key === trayKey && list.length) {
      /* same photos as before: just refresh the ticks, so the panel doesn't flicker or jump while you work */
      $$("#tgrid .tp").forEach(function (t) { t.classList.toggle("used", !!u[t.dataset.id]); t.classList.toggle("pick", S.pick === t.dataset.id); });
    } else {
    trayKey = key;
    $("#tgrid").innerHTML = list.length ? list.map(function (p) {
      return '<div class="tp' + (u[p.id] ? " used" : "") + (S.pick === p.id ? " pick" : "") + '" draggable="true" data-id="' + p.id + '"><img loading="lazy" alt="" draggable="false" src="' + src(p.id, "t") + '"></div>';
    }).join("") : '<p class="hint" style="grid-column:1/-1">Nothing here yet.</p>';
    }
    $("#fFav").hidden = !S.favs.size;
    $("#trayHint").textContent = S.pick ? "Now tap a spot on the page to place it." : "Drag a photo onto a spot on the page, or tap a photo and then tap a spot.";
  }

  function stats() {
    var b = S.book, pages = b.spreads.length * 2, used = usedCount(), st = S.set;
    drawPkg();
    var mn = pagesMin(), mx = pagesMax(), pOk = pages >= mn && pages <= mx;
    $("#bkStat").innerHTML = '<span class="chip2 ' + (pOk ? "ok" : "bad") + '">' + pages + " pages (" + mn + "–" + mx + ")</span>" +
      '<span class="chip2 ' + (used > st.maxPhotos ? "bad" : "ok") + '">' + used + " / " + st.maxPhotos + " photos</span>" +
      (function () { var p = bookPrice(b); return p ? '<span class="chip2 ok">' + gbp(p.total) + (ADMIN ? " (Colorland list " + gbp(p.list) + " · your cost ≈ " + gbp(p.cost) + " via Groupon incl. logo + delivery · profit ≈ " + gbp(p.profit) + " · " + p.rule + ")" : " · free UK delivery") + "</span>" : ""; })();
    if (ADMIN) return;
    var m = $("#sbMsg"), btn = $("#bSubmit"), empty = emptyCount();
    var text = "", bad = false;
    if (pages < mn) { text = "Add <b>" + (mn - pages) + " more pages</b> (minimum " + mn + ")."; bad = true; }
    else if (used === 0) { text = "Add some photos to your book."; bad = true; }
    else if (empty) text = "<b>" + empty + " empty photo spot" + (empty === 1 ? "" : "s") + "</b> left. You can still send it, or fill them first.";
    else text = "<b>Looking good!</b> When you're happy, send it to me.";
    if (S.status && !bad) text = "<b>Sent.</b> If you change anything, send it again so I have the latest version.";
    m.innerHTML = text; m.classList.toggle("bad", bad);
    btn.disabled = bad;
    btn.textContent = S.status ? "Send updated design" : "Send to Sharleen";
  }

  function drawAll() { drawCanvas(); drawStrip(); if (!ADMIN) drawTray(); stats(); if (S.tab === "preview") book3d.refresh(); }
  function changed(keepStrip) {
    stats(); drawCanvas(); if (!keepStrip) drawStrip(); else refreshStripItem(); drawTray();
    queueSave();
  }
  function refreshStripItem() {
    var m = $('#strip .m[data-m="' + (S.sel < 0 ? "c" : S.sel) + '"]'); if (!m) return;
    m.innerHTML = ""; m.appendChild(S.sel < 0 ? renderCover({ kind: "t" }) : renderSpread(S.book.spreads[S.sel], { kind: "t" }));
    var bm = $('#strip .m[data-m="b"]'); if (bm) { bm.innerHTML = ""; bm.appendChild(renderBack()); }
  }

  /* ---------- undo / redo (snapshots of the whole design) ---------- */
  var hist = { st: [], i: -1, t: null };
  function histInit() { hist.st = [JSON.stringify(S.book)]; hist.i = 0; histBtns(); }
  function histBtns() { var u = $("#bUndo"), r = $("#bRedo"); if (u) u.disabled = hist.i <= 0; if (r) r.disabled = hist.i >= hist.st.length - 1; }
  function histCommit() {
    clearTimeout(hist.t); if (!S.book || hist.i < 0) return;
    var s = JSON.stringify(S.book); if (s === hist.st[hist.i]) return;
    hist.st.length = hist.i + 1; hist.st.push(s); if (hist.st.length > 80) hist.st.shift(); hist.i = hist.st.length - 1; histBtns();
  }
  function histNote() { clearTimeout(hist.t); hist.t = setTimeout(histCommit, 500); }
  function histGo(d) {
    histCommit(); var n = hist.i + d; if (n < 0 || n >= hist.st.length) return;
    hist.i = n; S.book = JSON.parse(hist.st[n]); S.book.spreads.forEach(normSpread);
    S.sel = Math.min(S.sel, S.book.spreads.length - 1); S.adj = null; S.tsel = null;
    coverUI(); changed(); if (S.tab === "preview") book3d.refresh(); histBtns();
  }
  function drawAllPages() {
    var b = S.book, h = '<div class="si cvr" data-i="-1"><div class="m" style="--ar:' + pageAR() + '" data-m="c"></div><small>Cover</small></div>';
    b.spreads.forEach(function (s, i) { h += '<div class="si" data-i="' + i + '"><div class="m" style="--ar:' + specAR() + '" data-m="' + i + '"></div><small>Pages ' + (i * 2 + 1) + "–" + (i * 2 + 2) + "</small></div>"; });
    h += '<div class="si"><div class="m" style="--ar:' + pageAR() + '" data-m="b"></div><small>Back cover</small></div>';
    var g = $("#allGrid"); g.innerHTML = h;
    $$(".m", g).forEach(function (m) { var k = m.dataset.m; m.appendChild(k === "c" ? renderCover({ kind: "t" }) : k === "b" ? renderBack() : renderSpread(b.spreads[+k], { kind: "t" })); });
  }

  /* ---------- saving ---------- */
  function queueSave() {
    if (ADMIN) return;
    histNote();
    $("#saved").textContent = "Saving…";
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      var n = ++saveSeq;
      jsend(API + "/book", "PUT", S.book).then(function () { if (n === saveSeq) $("#saved").textContent = "Saved"; }).catch(function (e) { $("#saved").textContent = "Couldn't save: " + e.message; });
    }, 700);
  }

  /* ---------- placing photos ---------- */
  function place(target, id) {
    var b = S.book, u = usedSet();
    var cur = target === "cover" ? b.cover.photo : b.spreads[S.sel].slots[+target];
    if (!u[id] || cur === id) { /* ok */ }
    if (!cur && usedCount() >= S.set.maxPhotos) { toast("Your book can hold up to " + S.set.maxPhotos + " photos."); return false; }
    if (target === "cover" && noPhotoCover()) { toast("This cover style has no photo. Choose another style to add one."); return false; }
    setSlot(target, id);
    return true;
  }
  function getSlot(target) { return target === "cover" ? S.book.cover.photo : S.book.spreads[S.sel].slots[+target]; }
  function setSlot(target, id) { if (target === "cover") S.book.cover.photo = id; else S.book.spreads[S.sel].slots[+target] = id; setPos(target, null); if (S.adj === String(target)) S.adj = null; }

  function bindDesign() {
    var canvas = $("#canvas");
    bindAdjust(canvas);
    canvas.addEventListener("click", function (e) {
      var rm = e.target.closest("[data-rm]");
      if (rm) { setSlot(rm.dataset.rm, null); changed(true); e.stopPropagation(); return; }
      var aj = e.target.closest("[data-adj]");
      if (aj) { S.adj = S.adj === aj.dataset.adj ? null : aj.dataset.adj; drawCanvas(); e.stopPropagation(); return; }
      var slot = e.target.closest(".slot"); if (!slot) return;
      var k = slot.dataset.k;
      if (S.pick) { if (place(k, S.pick)) { S.pick = null; changed(true); } return; }
      if (!getSlot(k)) { $("#tray").classList.remove("flash"); void $("#tray").offsetWidth; $("#tray").classList.add("flash"); toast("Choose a photo from your photos, then tap this spot."); $("#tray").scrollIntoView({ behavior: "smooth", block: "nearest" }); }
    });
    canvas.addEventListener("input", function (e) {
      var ta = e.target.closest("textarea"); if (!ta) return;
      if (ta.dataset.f !== undefined) hostFree()[+ta.dataset.f].text = ta.value; else S.book.spreads[S.sel].texts[+ta.dataset.j] = ta.value;
      refreshStripItem(); queueSave();
    });
    canvas.addEventListener("focusin", function (e) {
      var ta = e.target.closest && e.target.closest("textarea"); if (!ta || (S.sel < 0 && ta.dataset.f === undefined)) return;
      S.tsel = ta.dataset.f !== undefined ? { k: "f", j: +ta.dataset.f } : { k: "t", j: +ta.dataset.j };
      $$("#canvas .txt").forEach(function (t) { t.classList.remove("tsel"); }); ta.parentNode.classList.add("tsel");
      drawTxtBar();
    });
    var fdrag = null;
    canvas.addEventListener("pointerdown", function (e) {
      var h = e.target.closest("[data-fa]"); if (!h) return;
      var box = h.parentNode, fl = hostFree(), ta = box.querySelector("textarea"), j = +ta.dataset.f, f = fl[j];
      if (h.dataset.fa === "rm") { fl.splice(j, 1); S.tsel = null; changed(); return; }
      e.preventDefault(); h.setPointerCapture(e.pointerId);
      S.tsel = { k: "f", j: j };
      fdrag = { a: h.dataset.fa, j: j, f: f, r: box.parentNode.getBoundingClientRect(), x: e.clientX, y: e.clientY, ox: f.x, oy: f.y, ow: f.w, oh: f.h, box: box };
    });
    canvas.addEventListener("pointermove", function (e) {
      if (!fdrag) return;
      var d = fdrag, dx = (e.clientX - d.x) / d.r.width * 100, dy = (e.clientY - d.y) / d.r.height * 100, f = d.f;
      if (d.a === "mv") { f.x = Math.round(Math.min(100 - f.w, Math.max(0, d.ox + dx)) * 10) / 10; f.y = Math.round(Math.min(100 - f.h, Math.max(0, d.oy + dy)) * 10) / 10; }
      else { f.w = Math.round(Math.min(100 - f.x, Math.max(8, d.ow + dx)) * 10) / 10; f.h = Math.round(Math.min(100 - f.y, Math.max(4, d.oh + dy)) * 10) / 10; }
      d.box.style.left = f.x + "%"; d.box.style.top = f.y + "%"; d.box.style.width = f.w + "%"; d.box.style.height = f.h + "%";
    });
    function endFdrag() { if (!fdrag) return; fdrag = null; refreshStripItem(); queueSave(); drawCanvas(); }
    canvas.addEventListener("pointerup", endFdrag); canvas.addEventListener("pointercancel", endFdrag);
    canvas.addEventListener("dragstart", function (e) {
      var slot = e.target.closest(".slot.filled"); if (!slot) return;
      e.dataTransfer.setData("text/plain", "sl:" + slot.dataset.k); e.dataTransfer.effectAllowed = "move";
    });
    canvas.addEventListener("dragover", function (e) { var s = e.target.closest(".slot"); if (s) { e.preventDefault(); $$(".slot.over", canvas).forEach(function (x) { if (x !== s) x.classList.remove("over"); }); s.classList.add("over"); } });
    canvas.addEventListener("dragleave", function (e) { var s = e.target.closest(".slot"); if (s) s.classList.remove("over"); });
    canvas.addEventListener("drop", function (e) {
      var s = e.target.closest(".slot"); if (!s) return; e.preventDefault(); s.classList.remove("over");
      var d = e.dataTransfer.getData("text/plain") || "", k = s.dataset.k;
      if (d.indexOf("ph:") === 0) { if (place(k, d.slice(3))) changed(true); }
      else if (d.indexOf("sl:") === 0) { var from = d.slice(3); if (from !== k) { var a = getSlot(from), bb = getSlot(k), pa = getPos(from), pb = getPos(k); setSlot(k, a); setSlot(from, bb); setPos(k, pa); setPos(from, pb); changed(true); } }
    });

    $("#tgrid").addEventListener("click", function (e) {
      var tp = e.target.closest(".tp"); if (!tp) return;
      S.pick = S.pick === tp.dataset.id ? null : tp.dataset.id; drawTray();
      if (S.pick) toast("Now tap a spot on the page.", 1800);
    });
    $("#tgrid").addEventListener("dragstart", function (e) { var tp = e.target.closest(".tp"); if (!tp) return; e.dataTransfer.setData("text/plain", "ph:" + tp.dataset.id); e.dataTransfer.effectAllowed = "copy"; });
    $("#filt").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; S.filter = b.dataset.f; $$("#filt button").forEach(function (x) { x.classList.toggle("on", x === b); }); drawTray(); });

    $("#layouts").addEventListener("click", function (e) {
      var l = e.target.closest(".lay"); if (!l) return;
      if (l.dataset.p) return applyPage(l.dataset.p);
      var sp = S.book.spreads[S.sel], old = [], oldPos = [], oldT = sp.texts.slice(), oldTS = (sp.ts || []).slice();
      sp.slots.forEach(function (id, i) { if (id) { old.push(id); oldPos.push(null); } });
      sp.layout = l.dataset.l; var ll = LAY(sp.layout); S.adj = null;
      // keep the photos you already placed, in order, as far as the new layout has room
      sp.slots = ll.s.map(function (_, i) { return old[i] || null; });
      sp.pos = ll.s.map(function () { return null; });
      sp.texts = (ll.t || []).map(function (_, i) { return oldT[i] || ""; }); sp.ts = (ll.t || []).map(function (_, i) { return oldTS[i] || null; });
      // photos that no longer fit simply go back to the tray
      changed();
    });
    $("#layMode").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; S.layMode = b.dataset.m; drawLayoutPicker(); });
    $("#bFlip").onclick = function () { var sp = S.book.spreads[S.sel]; sp.flip = !sp.flip; S.adj = null; changed(); };
    $("#bgSeg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; S.book.spreads[S.sel].bg = b.dataset.bg; changed(); });
    $("#bDup").onclick = function () {
      if (S.book.spreads.length * 2 + 2 > pagesMax()) return toast("That's the maximum number of pages (" + pagesMax() + ").");
      var c = JSON.parse(JSON.stringify(S.book.spreads[S.sel])); c.slots = c.slots.map(function () { return null; }); c.pos = c.slots.map(function () { return null; });
      S.book.spreads.splice(S.sel + 1, 0, c); S.sel++; changed();
    };
    $("#bDel").onclick = function () {
      if (S.book.spreads.length <= 1) return toast("A book needs at least one spread.");
      S.book.spreads.splice(S.sel, 1); S.sel = Math.min(S.sel, S.book.spreads.length - 1); changed();
    };
    $("#bLeft").onclick = function () { move(-1); };
    $("#bRight").onclick = function () { move(1); };
    function move(d) { var a = S.book.spreads, i = S.sel, j = i + d; if (j < 0 || j >= a.length) return; var t = a[i]; a[i] = a[j]; a[j] = t; S.sel = j; changed(); }
    $("#bAdd").onclick = function () {
      if (S.book.spreads.length * 2 + 2 > pagesMax()) return toast("That's the maximum number of pages (" + pagesMax() + ").");
      S.book.spreads.push(newSpread("two-framed")); S.sel = S.book.spreads.length - 1; changed();
    };
    $("#bAuto").onclick = function () {
      var has = usedCount() > 0;
      if (has && !confirm("This will replace your current layout with a fresh suggestion. Continue?")) return;
      autofill(); S.sel = -1; changed(); toast("Here's a first draft. Change anything you like!");
    };
    $("#prevSp").onclick = function () { if (S.sel > -1) { S.sel--; S.adj = null; drawAll(); } };
    $("#nextSp").onclick = function () { if (S.sel < S.book.spreads.length - 1) { S.sel++; S.adj = null; drawAll(); } };
    var strip = $("#strip");
    strip.addEventListener("click", function (e) { var si = e.target.closest(".si"); if (!si) return; S.sel = +si.dataset.i; S.adj = null; drawCanvas(); $$(".si", strip).forEach(function (x) { x.classList.toggle("on", x === si); }); });
    var dragI = null;
    strip.addEventListener("dragstart", function (e) { var si = e.target.closest(".si"); if (!si || si.classList.contains("cvr")) return; dragI = +si.dataset.i; e.dataTransfer.setData("text/plain", "sp:" + dragI); si.classList.add("dragging"); });
    strip.addEventListener("dragend", function () { $$(".si.dragging", strip).forEach(function (x) { x.classList.remove("dragging"); }); });
    strip.addEventListener("dragover", function (e) { if (dragI !== null) e.preventDefault(); });
    strip.addEventListener("drop", function (e) {
      var si = e.target.closest(".si"); if (!si || dragI === null) return; e.preventDefault();
      var to = +si.dataset.i; if (to < 0 || to === dragI) { dragI = null; return; }
      var a = S.book.spreads, it = a.splice(dragI, 1)[0]; a.splice(to, 0, it); S.sel = to; dragI = null; changed();
    });

    $("#covStyle").innerHTML = COVERS.map(function (c) { return '<option value="' + c.id + '">' + c.n + "</option>"; }).join("");
    $("#covStyle").onchange = function () { S.book.cover.style = this.value; S.adj = null; changed(true); drawSwatches(); };
    $("#covColors").addEventListener("click", function (e) { var b = e.target.closest(".sw"); if (!b) return; S.book.cover.color = b.dataset.c; changed(true); drawSwatches(); });
    $("#adjZoom").oninput = function () { zoomTo(S.adj, this.value / 100); };
    $("#adjReset").onclick = function () { setPos(S.adj, null); drawCanvas(); refreshStripItem(); queueSave(); };
    $("#adjDone").onclick = function () { S.adj = null; drawCanvas(); };
    $("#covTitle").oninput = function () { S.book.cover.title = this.value; drawCanvas(); refreshStripItem(); queueSave(); };
    $$(".fontSel").forEach(function (s) { s.innerHTML = fontOpts(); });
    $("#tbFont").onchange = function () { tsPatch({ font: this.value }); drawTxtBar(); };
    $("#tbSize").oninput = function () { $("#tbSizeV").textContent = this.value + "%"; tsPatch({ sz: +this.value / 100 }); };
    $("#tbTc").addEventListener("click", function (e) { var x = e.target.closest(".sw"); if (!x) return; tsPatch({ tc: x.dataset.tc }); drawTxtBar(); });
    $("#tbHex").oninput = function () { tsPatch({ tc: this.value.toLowerCase() }); $("#tbHexT").value = this.value.toLowerCase(); drawTc($("#tbTc"), this.value.toLowerCase(), true); };
    $("#tbHexT").oninput = function () { var v = this.value.trim(); if (v && v[0] !== "#") v = "#" + v; if (/^#[0-9a-f]{6}$/i.test(v)) { $("#tbHex").value = v; tsPatch({ tc: v.toLowerCase() }); drawTc($("#tbTc"), v.toLowerCase(), true); } };
    $("#tbReset").onclick = function () { var t = tsTarget(); if (!t) return; tsPatch({ font: "", tc: "", sz: 1 }); drawTxtBar(); };
    $("#tbDel").onclick = function () { var t = tsTarget(); if (!t || t.k !== "f") return; hostFree().splice(t.j, 1); S.tsel = null; changed(); };
    $("#bUndo").onclick = function () { histGo(-1); };
    $("#bRedo").onclick = function () { histGo(1); };
    $("#bAll").onclick = function () { drawAllPages(); $("#allP").hidden = false; };
    $("#allClose").onclick = function () { $("#allP").hidden = true; };
    $("#allP").addEventListener("click", function (e) {
      if (e.target === $("#allP")) { $("#allP").hidden = true; return; }
      var si = e.target.closest(".si"); if (!si || si.dataset.i === undefined) return;
      S.sel = +si.dataset.i; S.adj = null; S.tsel = null; $("#allP").hidden = true; drawStrip(); drawCanvas();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !$("#allP").hidden) { $("#allP").hidden = true; return; }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        var t = e.target; if (t && /^(TEXTAREA|INPUT|SELECT)$/.test(t.tagName)) return;
        e.preventDefault(); histGo(e.shiftKey ? 1 : -1);
      }
    });
    $("#bText").onclick = $("#bCText").onclick = function () {
      var fl = hostFree(); if (fl.length >= 6) return toast("That's the maximum of 6 text boxes on " + (S.sel < 0 ? "the cover." : "a spread."));
      fl.push({ x: 30, y: S.sel < 0 ? 12 : 42, w: 40, h: 14, text: "", font: "", tc: "", sz: 1 }); S.tsel = { k: "f", j: fl.length - 1 }; changed();
      setTimeout(function () { var ta = $('#canvas textarea[data-f="' + (fl.length - 1) + '"]'); if (ta) ta.focus(); }, 30);
    };
    $("#covTitle").onfocus = function () { S.tsel = { k: "cT" }; drawTxtBar(); };
    $("#covSub").onfocus = function () { S.tsel = { k: "cS" }; drawTxtBar(); };
    $("#covSub").oninput = function () { S.book.cover.subtitle = this.value; drawCanvas(); refreshStripItem(); queueSave(); };
    $("#sizeSel").innerHTML = Object.keys(SIZES).map(function (k) { return '<option value="' + k + '">' + SIZES[k].n + "</option>"; }).join("");
    $("#pkgBox").addEventListener("click", function (e) {
      var t = e.target.closest(".pk"); if (!t) return;
      if (t.dataset.size) { S.book.size = t.dataset.size; $("#sizeSel").value = t.dataset.size; if (S.book.finish === "fabric" && !sizeOf(S.book).fabric) setFinish("gloss"); coverUI(); if (S.book.spreads.length * 2 < pagesMin()) setPages(pagesMin()); else changed(); if (S.tab === "preview") book3d.refresh(); }
      else if (t.dataset.fin) setFinish(t.dataset.fin);
      else if (t.dataset.pages) setPages(+t.dataset.pages);
    });
    $("#sizeSel").onchange = function () { S.book.size = this.value; if (S.book.finish === "fabric" && !sizeOf(S.book).fabric) setFinish("gloss"); coverUI(); changed(); if (S.tab === "preview") book3d.refresh(); };
    $("#coverSel").onchange = function () { setFinish(this.value); };
    document.addEventListener("keydown", function (e) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (S.tab === "preview") { if (e.key === "ArrowRight") book3d.next(); if (e.key === "ArrowLeft") book3d.prev(); }
      else { if (e.key === "ArrowRight") $("#nextSp").click(); if (e.key === "ArrowLeft") $("#prevSp").click(); }
    });
  }

  /* ---------- move & zoom a photo inside its frame ---------- */
  function bindAdjust(canvas) {
    var drag = null, scale = null, pts = {};
    function dims(slot, key) {
      var id = getSlot(key), p = S.by[id], pos = getPos(key) || {}, z = pos.z || 1, r = slot.getBoundingClientRect();
      var sar = r.width / r.height, ar = p.w / p.h, wp = Math.max(1, ar / sar) * z * 100, hp = wp * sar / ar;
      return { r: r, ovX: (wp - 100) / 100 * r.width, ovY: (hp - 100) / 100 * r.height, pos: { x: pos.x != null ? pos.x : 50, y: pos.y != null ? pos.y : 50, z: z } };
    }
    function paint(slot, key, pos) { var old = slot.querySelector("img:not(.ghost)"); if (!old) return; var n = fitImg(getSlot(key), slot.getBoundingClientRect().width / slot.getBoundingClientRect().height, pos, old.src.split("/").slice(-2, -1)[0] === "t" ? "t" : "p"); n.src = old.src; old.replaceWith(n); ghostify(slot); }
    canvas.addEventListener("pointerdown", function (e) {
      var slot = e.target.closest(".slot.adjusting"); if (!slot || e.target.closest("button")) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var sc = e.target.closest(".scl"), keyS = slot.dataset.k;
      if (sc || Object.keys(pts).length === 2) {
        var rr = slot.getBoundingClientRect(), cx = rr.left + rr.width / 2, cy = rr.top + rr.height / 2, ids2 = Object.keys(pts), dd;
        if (sc) dd = Math.hypot(e.clientX - cx, e.clientY - cy); else dd = Math.hypot(pts[ids2[0]].x - pts[ids2[1]].x, pts[ids2[0]].y - pts[ids2[1]].y);
        scale = { slot: slot, key: keyS, d0: Math.max(dd, 8), z0: (getPos(keyS) || {}).z || 1, cx: cx, cy: cy, handle: !!sc };
        drag = null; if (sc) slot.setPointerCapture(e.pointerId); e.preventDefault(); return;
      }
      var key = slot.dataset.k, d = dims(slot, key); drag = { slot: slot, key: key, x0: e.clientX, y0: e.clientY, d: d, pos: d.pos };
      slot.setPointerCapture(e.pointerId); e.preventDefault();
    });
    canvas.addEventListener("pointermove", function (e) {
      if (pts[e.pointerId]) pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (scale) {
        var dd, ids2 = Object.keys(pts);
        if (scale.handle) dd = Math.hypot(e.clientX - scale.cx, e.clientY - scale.cy); else if (ids2.length >= 2) dd = Math.hypot(pts[ids2[0]].x - pts[ids2[1]].x, pts[ids2[0]].y - pts[ids2[1]].y); else return;
        zoomTo(scale.key, scale.z0 * dd / scale.d0, true); return;
      }
      if (!drag) return;
      var d = drag.d, x = d.pos.x, y = d.pos.y;
      if (d.ovX > 0.5) x = Math.max(0, Math.min(100, d.pos.x - (e.clientX - drag.x0) / d.ovX * 100));
      if (d.ovY > 0.5) y = Math.max(0, Math.min(100, d.pos.y - (e.clientY - drag.y0) / d.ovY * 100));
      drag.pos = { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, z: d.pos.z };
      paint(drag.slot, drag.key, drag.pos);
    });
    function end(e) { if (e && e.pointerId != null) delete pts[e.pointerId]; if (scale) { scale = null; return; } if (!drag) return; setPos(drag.key, drag.pos); var k = drag.key; drag = null; refreshStripItem(); queueSave(); }
    canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("wheel", function (e) {
      var slot = e.target.closest(".slot.adjusting"); if (!slot) return; e.preventDefault();
      zoomTo(slot.dataset.k, ((getPos(slot.dataset.k) || {}).z || 1) * (e.deltaY < 0 ? 1.06 : 0.94));
    }, { passive: false });
  }
  function zoomTo(key, z) {
    z = Math.max(1, Math.min(3, z)); var p = getPos(key) || {};
    setPos(key, { x: p.x != null ? p.x : 50, y: p.y != null ? p.y : 50, z: Math.round(z * 100) / 100 });
    var slot = $('#canvas .slot[data-k="' + key + '"]');
    if (slot) { var old = slot.querySelector("img:not(.ghost)"); var n = fitImg(getSlot(key), slot.getBoundingClientRect().width / slot.getBoundingClientRect().height, getPos(key), "p"); n.src = old.src; old.replaceWith(n); ghostify(slot); }
    var zr = $("#adjZoom"); if (zr && +zr.value !== Math.round(z * 100)) zr.value = Math.round(z * 100);
    refreshStripItem(); queueSave();
  }
  function drawAdjBar() {
    var bar = $("#adjBar"); bar.hidden = S.adj === null || ADMIN;
    if (S.adj !== null) { var p = getPos(S.adj) || {}; $("#adjZoom").value = Math.round((p.z || 1) * 100); }
  }

  /* ---------- auto-fill ---------- */
  var AUTO = ["full", "big-two", "two-framed", "mosaic", "frame-text", "two-full", "stack3", "pano", "quad", "four-large", "collage6", "six-stack", "full-pg"];
  function autofill() {
    var st = S.set, ar = specAR();
    var pool = S.favs.size >= 8 ? S.photos.filter(function (p) { return S.favs.has(p.id); }) : S.photos.slice();
    pool = pool.slice(0, st.maxPhotos);
    var b = S.book; b.spreads = [];
    // cover: the photo that is closest to the page shape
    var pa = pageAR(), best = 0, bs = 1e9;
    pool.forEach(function (p, i) { var d = Math.abs(Math.log((p.w / p.h) / pa)); if (d < bs) { bs = d; best = i; } });
    b.cover.photo = pool.length ? pool[best].id : null; if (!b.cover.title) b.cover.title = S.title;
    var rest = pool.filter(function (_, i) { return i !== best; }), i = 0, recent = [], maxSp = Math.floor(Math.min(pagesMax(), 40) / 2);
    while (i < rest.length && b.spreads.length < maxSp) {
      var pick = null, ps = -1e9;
      AUTO.forEach(function (id, ci) {
        var l = LBY[id], n = l.s.length; if (n > rest.length - i) return;
        if (recent.indexOf(id) >= 0) return;
        var sc = 0; l.s.forEach(function (r, k) { var sar = (r[2] * ar) / r[3], p = rest[i + k]; sc -= Math.abs(Math.log(sar / (p.w / p.h))); });
        sc = sc / n - ci * 0.02 + (n > 1 ? 0.1 : 0);
        if (sc > ps) { ps = sc; pick = l; }
      });
      if (!pick) pick = LBY.full;
      var sp = newSpread(pick.id); sp.flip = b.spreads.length % 2 === 1 && pick.id !== "full" && pick.id !== "two-full";
      sp.slots = pick.s.map(function (_, k) { return rest[i + k].id; }); i += pick.s.length;
      b.spreads.push(sp); recent.push(pick.id); if (recent.length > 2) recent.shift();
    }
    while (b.spreads.length * 2 < pagesMin()) b.spreads.push(newSpread("two-framed"));
    S.sel = -1;
  }

  /* ---------- 3D preview ---------- */
  var book3d = (function () {
    var host, bc, cur = -1, busy = false, built = false;
    function pageContent(kind, i, side) {
      var wrap = document.createElement("div"); wrap.className = "pc side" + side;
      var layers = '<div class="tex"></div><div class="sheen"></div>';
      if (kind === "cover") { var c = renderCover({ kind: "p" }); c.style.width = "100%"; c.style.position = "absolute"; c.style.left = "0"; wrap.className = "pc"; wrap.appendChild(c); wrap.insertAdjacentHTML("beforeend", '<div class="tex' + (/^(full|full-center|line|photo)$/.test(S.book.cover.style) ? "" : " cloth") + '"></div><div class="sheen"></div>'); return wrap; }
      var sp = S.book.spreads[i];
      if (!sp) { wrap.style.background = "#eeeade"; wrap.insertAdjacentHTML("beforeend", layers); return wrap; }
      wrap.appendChild(renderSpread(sp, { kind: "p" }));
      wrap.insertAdjacentHTML("beforeend", layers);
      return wrap;
    }
    function fillFace(face, kind, i, side) { face.innerHTML = ""; face.appendChild(pageContent(kind, i, side)); face.insertAdjacentHTML("beforeend", '<div class="shadeflip"></div>'); }
    function size() {
      var st = $("#stage"), w = st.clientWidth, h = st.clientHeight, ar = pageAR();
      var pw = Math.min((w - 60) / 2.15, (h * 0.74) * ar); pw = Math.max(120, pw);
      host.style.setProperty("--pw", pw + "px"); host.style.setProperty("--ph", (pw / ar) + "px");
      var n = S.book.spreads.length * 2; host.style.setProperty("--T", Math.max(9, Math.min(30, n * 0.8 * pw / 420)) + "px");
      $("#stage").style.setProperty("--pw", pw + "px");
      ["--pw", "--ph", "--T"].forEach(function (v) { bc.style.setProperty(v, host.style.getPropertyValue(v)); });
    }
    function fillBack() {
      bc.innerHTML = '<div class="edge l"></div><div class="edge t"></div><div class="bface"></div>';
      var f = $(".bface", bc); f.appendChild(renderBack()); f.insertAdjacentHTML("beforeend", '<div class="tex cloth"></div><div class="sheen"></div>');
    }
    function toBack() {
      busy = true; host.classList.add("away");
      setTimeout(function () { fillBack(); bc.classList.add("pre", "show"); void bc.offsetWidth; bc.classList.remove("pre"); $("#stage").classList.add("isclosed"); }, 520);
      setTimeout(function () { cur = S.book.spreads.length; host.style.visibility = "hidden"; label(); busy = false; }, 1250);
    }
    function fromBack() {
      busy = true; bc.classList.add("pre"); bc.classList.remove("show");
      setTimeout(function () { host.style.visibility = "visible"; setState(S.book.spreads.length - 1); void host.offsetWidth; host.classList.remove("away"); $("#stage").classList.remove("isclosed"); }, 520);
      setTimeout(function () { busy = false; }, 1700);
    }
    function build() {
      host = $("#book3d"); bc = $("#bcover"); size();
      host.innerHTML = '<div class="pg3 L"><div class="edge l"></div><div class="edge t"></div></div><div class="pg3 R"><div class="edge r"></div><div class="edge t"></div></div><div class="leaf iscover"><div class="face f"></div><div class="face b"></div></div><div class="cast castL"></div><div class="cast castR"></div>';
      host.dataset.finish = S.book.finish || "gloss";
      built = true; setState(cur);
    }
    function setState(c) {
      cur = c;
      var L = $(".pg3.L", host), R = $(".pg3.R", host), leaf = $(".leaf", host), f = $(".face.f", leaf), bk = $(".face.b", leaf);
      host.classList.toggle("closed", c < 0); host.classList.toggle("open", c >= 0);
      $("#stage").classList.toggle("isclosed", c < 0);
      leaf.classList.add("noanim"); leaf.classList.remove("mid");
      var set = function (pg, kind, i, side) { $$(".pc", pg).forEach(function (x) { x.remove(); }); var pc = pageContent(kind, i, side); pg.insertBefore(pc, pg.firstChild); };
      if (c < 0) {
        L.style.visibility = "hidden";
        set(R, "sp", 0, "R");
        leaf.classList.add("iscover"); leaf.classList.remove("flipped");
        fillFace(f, "cover", 0, "R"); fillFace(bk, "sp", 0, "L");
      } else {
        L.style.visibility = "visible";
        set(L, "sp", c, "L");
        var last = c >= S.book.spreads.length - 1;
        set(R, "sp", c, "R");
        // idle leaf rests flipped (cover on the left) when book is open at spread 0, otherwise hidden behind
        leaf.classList.remove("iscover");
        if (c === 0) { leaf.classList.add("iscover", "flipped"); fillFace(f, "cover", 0, "R"); fillFace(bk, "sp", 0, "L"); }
        else { leaf.classList.add("flipped"); fillFace(f, "sp", c - 1, "R"); fillFace(bk, "sp", c, "L"); leaf.style.visibility = "hidden"; }
        if (c === 0) leaf.style.visibility = "visible"; else leaf.style.visibility = "hidden";
        $(".edge.r", R).style.display = last ? "none" : "";
      }
      if (c < 0) { leaf.style.visibility = "visible"; $(".edge.r", R).style.display = ""; }
      void leaf.offsetWidth; leaf.classList.remove("noanim");
      label();
    }
    function label() { var n = S.book.spreads.length; $("#pvLbl").textContent = cur >= n ? "Back cover" : cur < 0 ? "Front cover" : "Pages " + (cur * 2 + 1) + "–" + (cur * 2 + 2) + " of " + n * 2; $("#pvPrev").disabled = cur < 0; $("#pvNext").disabled = cur >= n; }
    function flip(dir) {
      if (busy) return; var n = S.book.spreads.length, to = cur + dir; if (to < -1 || to > n) return;
      if (cur >= n) { if (dir < 0) fromBack(); return; }
      if (to === n) { toBack(); return; }
      busy = true;
      host.classList.remove("flipF", "flipB"); void host.offsetWidth; host.classList.add(dir > 0 ? "flipF" : "flipB");
      var L = $(".pg3.L", host), R = $(".pg3.R", host), leaf = $(".leaf", host), f = $(".face.f", leaf), bk = $(".face.b", leaf);
      leaf.style.visibility = "visible";
      var set = function (pg, i, side) { $$(".pc", pg).forEach(function (x) { x.remove(); }); pg.insertBefore(pageContent("sp", i, side), pg.firstChild); };
      leaf.classList.add("noanim");
      if (dir > 0) {
        // leaf carries the right page of `cur` (or the cover) over to become the left page of `to`
        if (cur < 0) { leaf.classList.add("iscover"); fillFace(f, "cover", 0, "R"); } else { leaf.classList.remove("iscover"); fillFace(f, "sp", cur, "R"); }
        fillFace(bk, "sp", to, "L"); set(R, to, "R"); leaf.classList.remove("flipped");
        if (cur >= 0) set(L, cur, "L"); else L.style.visibility = "hidden";
        void leaf.offsetWidth; leaf.classList.remove("noanim");
        if (cur < 0) { host.classList.remove("closed"); host.classList.add("open"); $("#stage").classList.remove("isclosed"); L.style.visibility = "visible"; set(L, to, "L"); L.style.visibility = "visible"; L.style.opacity = "0"; }
        requestAnimationFrame(function () { leaf.classList.add("flipped", "mid"); });
        setTimeout(function () { leaf.classList.remove("mid"); }, 520);
      } else {
        // going back: the leaf carries the left page of `cur` back across, revealing the left page of `to`
        if (to < 0) { leaf.classList.add("iscover"); fillFace(f, "cover", 0, "R"); } else { leaf.classList.remove("iscover"); fillFace(f, "sp", to, "R"); }
        fillFace(bk, "sp", cur, "L");
        leaf.classList.add("flipped");
        if (to >= 0) set(L, to, "L"); else { L.style.visibility = "hidden"; }
        set(R, cur, "R");
        void leaf.offsetWidth; leaf.classList.remove("noanim");
        if (to < 0) { host.classList.remove("open"); host.classList.add("closed"); $("#stage").classList.add("isclosed"); }
        requestAnimationFrame(function () { leaf.classList.remove("flipped"); leaf.classList.add("mid"); });
        setTimeout(function () { leaf.classList.remove("mid"); }, 520);
      }
      setTimeout(function () { L.style.opacity = ""; host.classList.remove("flipF", "flipB"); setState(to); busy = false; }, 1180);
    }
    return {
      show: function () { if (!built) build(); else { size(); } },
      refresh: function () { if (!host) return; var n = S.book.spreads.length; if (cur > n) cur = n; size(); if (cur >= n) { fillBack(); label(); return; } setState(cur); },
      next: function () { flip(1); }, prev: function () { flip(-1); },
      resize: function () { if (built) size(); },
      finish: function () { if (host) host.dataset.finish = S.book.finish || "gloss"; },
      light: function () {}
    };
  })();

  /* ---------- tabs ---------- */
  function tab(t) {
    S.tab = t;
    $$("#tabs button").forEach(function (b) { b.classList.toggle("on", b.dataset.tab === t); });
    $("#design").hidden = t !== "design"; $("#preview").hidden = t !== "preview"; $("#printv").hidden = t !== "print";
    if (!ADMIN) $("#submitBar").hidden = false;
    if (t === "preview") { book3d.show(); book3d.refresh(); }
    if (t === "print") printView();
  }

  function setFinish(f) {
    if (f === "fabric" && !sizeOf(S.book).fabric) f = "gloss";
    S.book.finish = f;
    if (f === "fabric") { S.book.cover.style = "type"; S.adj = null; }
    coverUI(); drawSwatches(); changed(); if (typeof book3d !== "undefined" && book3d.finish) book3d.finish(); if (S.tab === "preview") book3d.refresh();
  }
  function spreadEmpty(sp) { return !sp.slots.some(Boolean) && !(sp.texts || []).some(Boolean); }
  function setPages(n) {
    var a = S.book.spreads, want = Math.ceil(n / 2);
    if (n > pagesMax()) return toast("That's more than the maximum for this book (" + pagesMax() + " pages).");
    while (a.length < want) a.push(newSpread("two-framed"));
    while (a.length > want && spreadEmpty(a[a.length - 1])) a.pop();
    if (a.length > want) toast("Move or remove the photos on your last pages first, then pick the smaller package.");
    S.sel = Math.min(S.sel, a.length - 1); changed();
  }
  function drawPkg() {
    var b = S.book, z = sizeOf(b), pages = b.spreads.length * 2, fin = b.finish;
    $("#pkgSizes").innerHTML = Object.keys(SIZES).map(function (k) { var s = SIZES[k]; return '<button type="button" class="pk' + (b.size === k ? " on" : "") + '" data-size="' + k + '"><b>' + s.n + "</b><small>from " + gbp(allIn(s, 0, fin === "fabric" && s.fabric ? "fabric" : "gloss")) + "</small></button>"; }).join("");
    $("#pkgCovers").innerHTML = Object.keys(COVER_TYPES).filter(function (k) { return k !== "fabric" || z.fabric; }).map(function (k) { return '<button type="button" class="pk sm' + (fin === k ? " on" : "") + '" data-fin="' + k + '"><b>' + COVER_TYPES[k] + "</b><small>" + (k === "fabric" ? "+" + gbp(PRICING.FABRIC) + ", text only" : "included") + "</small></button>"; }).join("");
    var cur = -1; z.bundles.forEach(function (n, i) { if (pages >= n) cur = i; });
    $("#pkgBundles").innerHTML = z.bundles.map(function (n, i) { return '<button type="button" class="pk sm' + (i === cur ? " on" : "") + '"' + (n > pagesMax() ? " disabled" : "") + ' data-pages="' + n + '"><b>' + n + " pages</b><small>" + gbp(allIn(z, i, fin)) + "</small></button>"; }).join("");
    var extra = cur >= 0 ? pages - z.bundles[cur] : 0;
    $("#pkgNote").innerHTML = "Prices include printing, a hardcover, free UK delivery (about 7 working days) and my finishing touches. " + (extra > 0 ? "<b>" + pages + " pages</b> = the " + z.bundles[cur] + "-page package + " + extra + " extra pages at " + gbp(PRICING.EXTRA_PAGE) + " each." : "Need more? Extra pages are " + gbp(PRICING.EXTRA_PAGE) + " each.");
  }
  function coverUI() {
    var f = S.book.finish, z = sizeOf(S.book), sel = $("#coverSel");
    if (f === "fabric" && !z.fabric) f = S.book.finish = "gloss";
    sel.innerHTML = Object.keys(COVER_TYPES).filter(function (k) { return k !== "fabric" || z.fabric; }).map(function (k) { return '<option value="' + k + '">' + COVER_TYPES[k] + (k === "fabric" ? " (text only)" : "") + "</option>"; }).join("");
    sel.value = f;
    $("#covStyle").value = S.book.cover.style; $("#covStyle").disabled = f === "fabric";
    $$("#finishSeg button").forEach(function (b) { b.classList.toggle("on", b.dataset.fin === f); b.hidden = b.dataset.fin === "fabric" && !z.fabric; });
    $("#finishNote").textContent = f === "matte" ? "Soft, non-reflective cover. Colours look calm and rich." : f === "fabric" ? "Linen-style fabric cover with your title printed on it." : "A subtle sheen with slightly more vivid colour.";
  }
  function printView() {
    var z = sizeOf(S.book), pv = $("#printv");
    var css = "@page{size:" + z.w * 2 + "cm " + z.h + "cm;margin:0}@page cover{size:" + z.w + "cm " + z.h + "cm;margin:0}";
    var st = $("#pstyle") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "pstyle" })); st.textContent = css;
    pv.innerHTML = '<div class="ptools"><button class="btn pri" id="doPrint">Print / save as PDF</button><span class="fine" style="margin:0">Choose &ldquo;Save as PDF&rdquo;, paper size is set automatically (' + z.w * 2 + "&times;" + z.h + ' cm per spread), margins none. Uses the full-size originals.</span></div>';
    var cov = document.createElement("div"); cov.className = "pcov"; cov.style.cssText = "width:" + z.w + "cm;height:" + z.h + "cm;max-width:100%"; cov.appendChild(renderCover({ kind: "o" })); pv.appendChild(cov);
    S.book.spreads.forEach(function (sp) { var d = document.createElement("div"); d.className = "psp"; d.style.cssText = "width:" + z.w * 2 + "cm;height:" + z.h + "cm;max-width:100%"; d.appendChild(renderSpread(sp, { kind: "o" })); pv.appendChild(d); });
    var bk = document.createElement("div"); bk.className = "pcov"; bk.style.cssText = "width:" + z.w + "cm;height:" + z.h + "cm;max-width:100%"; bk.appendChild(renderBack()); pv.appendChild(bk);
    $("#doPrint").onclick = function () { window.print(); };
  }

  /* ---------- submit ---------- */
  function bindSubmit() {
    var modal = $("#submitModal");
    $("#bSubmit").onclick = function () {
      var empty = emptyCount(), b = S.book;
      $("#smSummary").textContent = b.spreads.length * 2 + " pages with " + usedCount() + " photos (" + sizeOf(b).n + ")." + (function () { var p = bookPrice(b); return p ? " Price: " + gbp(p.total) + " with free UK delivery (about 7 working days)." : ""; })();
      $("#smNote").textContent = (empty ? empty + " photo spot" + (empty === 1 ? " is" : "s are") + " still empty. " : "") + (S.set.note ? S.set.note + " " : "") + "Nothing is charged yet: I'll check your design and send you an invoice.";
      $("#smName").value = $("#smName").value || S.fullName || S.client; $("#smEmail").value = $("#smEmail").value || S.email; $("#smErr").textContent = "";
      modal.hidden = false;
    };
    $("[data-close]", modal).onclick = function () { modal.hidden = true; };
    modal.addEventListener("click", function (e) { if (e.target === modal) modal.hidden = true; });
    $("#smGo").onclick = function () {
      var btn = this; btn.disabled = true; $("#smErr").textContent = "";
      clearTimeout(saveT);
      jsend(API + "/book/submit", "POST", { book: S.book, name: $("#smName").value, email: $("#smEmail").value, addr: { l1: $("#smA1").value, l2: $("#smA2").value, city: $("#smCity").value, pc: $("#smPC").value }, notes: $("#smNotes").value, emptySlots: emptyCount() })
        .then(function () { modal.hidden = true; S.status = "submitted"; stats(); toast("Sent! I'll email you your invoice soon.", 5000); })
        .catch(function (e) { $("#smErr").textContent = e.message; })
        .then(function () { btn.disabled = false; });
    };
  }

  /* ---------- admin panel ---------- */
  var STATUS = { submitted: "Submitted", invoiced: "Invoice sent", paid: "Paid", ordered: "Sent to print" };
  function adminPanel(o, d) {
    var p = $("#adminPanel"); p.hidden = false;
    if (!o) { p.innerHTML = "<h2>No order yet</h2><p>The client hasn&rsquo;t sent this design. You&rsquo;re seeing their latest draft.</p>"; return; }
    var rows = [], b = o.book, n = 1;
    var nm = function (id) { return S.by[id] ? esc(S.by[id].name) : "<em>(photo removed)</em>"; };
    rows.push("<tr><td>Cover</td><td>" + (b.cover.style === "type" ? "<em>no photo</em>" : b.cover.photo ? nm(b.cover.photo) : "<em>empty</em>") + "</td><td>" + (COVERS.filter(function (c) { return c.id === b.cover.style; })[0] || {n: b.cover.style}).n + (/^(framed|split|small|type|square)$/.test(b.cover.style) ? " (" + ((PALETTE[b.cover.color] || [])[2] || b.cover.color) + ")" : "") + (NO_TEXT[b.cover.style] ? "" : " · " + esc(b.cover.title) + fontNote(coverTS(b.cover, "t"))) + (!NO_TEXT[b.cover.style] && b.cover.subtitle ? " / " + esc(b.cover.subtitle) + fontNote(coverTS(b.cover, "s")) : "") + (b.cover.free || []).filter(function (f) { return f.text; }).map(function (f) { return "<br>&ldquo;" + esc(f.text) + "&rdquo; (text box)" + fontNote(f); }).join("") + "</td></tr>");
    b.spreads.forEach(function (s) {
      var R = rects(s), names = s.slots.map(function (id) { return id ? nm(id) : "<em>empty</em>"; }).join("<br>");
      rows.push("<tr><td>Pages " + n + "&ndash;" + (n + 1) + "</td><td>" + names + "</td><td>" + esc(LAY(s.layout).n) + (s.flip ? " (flipped)" : "") + " · " + s.bg + spreadTexts(s) + "</td></tr>"); n += 2;
    });
    p.innerHTML = "<h2>Photobook order</h2>" +
      '<div class="kv2"><span>Status</span><span><b>' + (STATUS[o.status] || o.status) + '</b> · <span id="stBtns">' + ["invoiced", "paid", "ordered"].map(function (k) { return '<button class="btn sm' + (o.status === k ? " on" : "") + '" data-st="' + k + '">' + STATUS[k] + "</button> "; }).join("") + "</span></span>" +
      "<span>From</span><span>" + esc(o.name) + " &lt;" + esc(o.email) + "&gt;</span>" +
      "<span>Sent</span><span>" + new Date(o.submittedAt).toLocaleString("en-GB") + "</span>" +
      "<span>Size</span><span>" + sizeOf(b).n + " · " + (COVER_TYPES[b.finish] || "Glossy") + " cover · " + b.spreads.length * 2 + " pages · " + o.photosUsed + " photos" + (o.emptySlots ? " · " + o.emptySlots + " empty spots" : "") + "</span>" +
      (o.addr ? "<span>Deliver to</span><span>" + esc(o.name) + "<br>" + [o.addr.l1, o.addr.l2, o.addr.city, o.addr.pc].filter(Boolean).map(esc).join("<br>") + "</span>" : "") +
      (o.notes ? "<span>Their note</span><span>" + esc(o.notes) + "</span>" : "") +
      "<span>Invoice link</span><span><input id=\"payLink\" placeholder=\"Link to your invoice, if you have one online (https://...)\" value=\"" + esc(o.payLink || "") + "\"><input id=\"payNote\" placeholder=\"Optional note, e.g. price and delivery time\"><button class=\"btn sm pri\" id=\"payGo\">" + (o.invoicedAt ? "Email it again" : "Email payment link to client") + "</button><span class=\"err\" id=\"payErr\"></span></span></div>" +
      '<p class="fine" style="margin:0 0 6px">Use <b>Print view</b> above, then &ldquo;Save as PDF&rdquo; to get a printer-ready file. This table lists which original file goes on each page.</p>' +
      "<table><tr><th>Where</th><th>Photo file(s)</th><th>Layout</th></tr>" + rows.join("") + "</table>" +
      '<p class="fine">The gallery (and these originals) is deleted on its expiry date, so extend it from the gallery page until the book has been printed.</p>';
    $$("[data-st]", p).forEach(function (bt) { bt.onclick = function () { jsend(API + "/book/status", "POST", { status: bt.dataset.st }).then(function () { o.status = bt.dataset.st; adminPanel(o, d); toast("Status updated"); }).catch(function (e) { toast(e.message); }); }; });
    $("#payGo").onclick = function () {
      var btn = this; btn.disabled = true; $("#payErr").textContent = "";
      jsend(API + "/book/pay", "POST", { link: $("#payLink").value, note: $("#payNote").value })
        .then(function () { o.status = "invoiced"; o.invoicedAt = Date.now(); o.payLink = $("#payLink").value; adminPanel(o, d); toast("Invoice emailed to " + o.email); })
        .catch(function (e) { $("#payErr").textContent = e.message; btn.disabled = false; });
    };
  }

  /* ---------- start ---------- */
  function start(info, bk) {
    S.photos = info.photos; S.photos.forEach(function (p) { S.by[p.id] = p; });
    S.title = info.title; S.client = (info.client || "").split(/\s+/)[0] ? info.client : ""; S.email = info.email || info.clientEmail || "";
    S.favs = new Set(info.favs || []);
    if (bk.settings) S.set = bk.settings;
    var d = ADMIN ? ((bk.order && bk.order.book) || bk.draft) : bk.draft;
    S.book = d && d.spreads ? d : defaultBook();
    S.book.spreads.forEach(normSpread); if (OLD_SIZE[S.book.size]) S.book.size = OLD_SIZE[S.book.size]; if (!SIZES[S.book.size]) S.book.size = "sq30"; if (!S.book.finish || S.book.finish === "satin") S.book.finish = "gloss"; if (S.book.finish === "fabric") S.book.cover.style = "type"; if (!S.book.cover.color) S.book.cover.color = "ivory";
    histInit();
    S.status = ADMIN ? "" : (bk.status || "");
    S.order = bk.order || null;
    $("#bkTitle").textContent = info.title;
    $("#bkEyebrow").textContent = ADMIN ? "Photobook order" : "Create your photobook";
    $("#backLink").href = ADMIN ? "/admin#/g/" + gid : "/g/" + gid;
    $("#backLink").textContent = ADMIN ? "Back to gallery admin" : "Back to gallery";
    $("#app").hidden = false; $("#msg").hidden = true;
    if (ADMIN) {
      ["#tools", ".tray", "#submitBar", "#bAdd", "#bAuto", "#pkgBox", "#bUndo", "#bRedo", "#bAll"].forEach(function (s) { var e = $(s); if (e) e.hidden = true; });
      $(".dgrid").style.gridTemplateColumns = "1fr"; $("#sizeSel").closest(".field").hidden = true; $("#tabPrint").hidden = false;
      $("#bkTitle").textContent = info.title + " · " + (info.client || "");
      adminPanel(bk.order, bk);
    } else {
      bindDesign(); bindSubmit();
      $("#sizeSel").value = S.book.size;
      if (!S.book.spreads.length) {
        if (S.photos.length) { autofill(); queueSave(); setTimeout(function () { toast("I've made a first draft from your photos. Change anything you like!", 5000); }, 500); }
        else S.book.spreads = [newSpread("full")];
      }
      S.sel = -1;
    }
    $$("#tabs button").forEach(function (b) { b.onclick = function () { tab(b.dataset.tab); }; });
    $("#pvNext").onclick = function () { book3d.next(); }; $("#pvPrev").onclick = function () { book3d.prev(); };
    $("#stage").addEventListener("click", function (e) {
      var r = $("#book3d").getBoundingClientRect(); var x = e.clientX - (r.left + r.width / 2);
      if (S.tab === "preview") { if ($("#bcover").classList.contains("show")) book3d.prev(); else if (x > 0 || $("#book3d").classList.contains("closed")) book3d.next(); else book3d.prev(); }
    });
    var tx = null; $("#stage").addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; }, { passive: true });
    $("#stage").addEventListener("touchend", function (e) { if (tx === null) return; var dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 40) { e.preventDefault && 0; dx < 0 ? book3d.next() : book3d.prev(); } tx = null; });
    window.addEventListener("resize", function () { book3d.resize(); });
    $("#finishSeg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b || ADMIN) return; setFinish(b.dataset.fin); });
    if (ADMIN) { $("#finishSeg").style.pointerEvents = "none"; $("#coverSel").disabled = true; }
    coverUI();
    drawAll();
    if (ADMIN && /[?&]print=1/.test(location.search)) tab("print");
  }

  function boot() {
    if (ADMIN) {
      Promise.all([jget(API + "/book"), jget(API)]).then(function (r) {
        var bk = r[0], g = r[1];
        start({ title: bk.title, client: bk.client, clientEmail: bk.clientEmail, photos: bk.photos, favs: g.favs }, bk);
      }).catch(function (e) { if (e.status === 401) location.href = "/admin"; else msg("Couldn't load", esc(e.message)); });
      return;
    }
    jget(API).then(function (info) {
      if (!info.book || !info.book.enabled) return msg("Photobooks aren’t available for this gallery", 'Get in touch with Sharleen if you&rsquo;d like one. <a href="/g/' + gid + '" style="color:var(--yel)">Back to your gallery</a>');
      return jget(API + "/book").then(function (bk) { start(info, bk); });
    }).catch(function (e) {
      if (e.status === 401) location.href = "/g/" + gid;
      else if (e.status === 410) msg("This gallery has expired", "");
      else msg("Couldn’t load your photobook", esc(e.message));
    });
  }
  boot();
})();
