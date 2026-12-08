// LIORA client galleries: password-protected photo galleries on Cloudflare (Worker + R2 storage)

import { DAY, sign, verify, encryptPw, decryptPw, safeEq, getCookie, setCookie, rid, json, slug, fmtDate, londonHour } from "./util.js";
import { planZip, streamZip } from "./zip.js";
import { bookPrice } from "./bookprice.js";
import { canvasLabel as cvLabel } from "./canvas.js";
import { sendMail, readyEmail, reminderEmail, bookOwnerEmail, bookReceivedEmail, bookPayEmail, canvasOwnerEmail, canvasReceivedEmail, canvasPayEmail } from "./email.js";
import { CANVAS_SIZES, CANVAS_BY_ID, CANVAS_PRICING, canvasTotal } from "./canvas.js";

const MAX_FAILS = 8;
const FAIL_WINDOW = 15 * 60 * 1000;
const ID_RE = /^[a-z0-9]{6,20}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

export default {
  async fetch(req, env, ctx) {
    try {
      return await handle(req, env, ctx);
    } catch (e) {
      console.error(e && e.stack || e);
      const msg = e && /not set/.test(e.message) ? e.message : "Something went wrong";
      return secure(json({ error: msg }, 500));
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runCron(env, Date.now()));
  }
};

function secure(res) {
  const r = new Response(res.body, res);
  r.headers.set("X-Robots-Tag", "noindex, nofollow");
  r.headers.set("X-Content-Type-Options", "nosniff");
  r.headers.set("X-Frame-Options", "DENY");
  r.headers.set("Referrer-Policy", "no-referrer");
  return r;
}

function secret(env) {
  if (!env.SESSION_SECRET) throw new Error("SESSION_SECRET is not set");
  return env.SESSION_SECRET;
}

async function handle(req, env, ctx) {
  const url = new URL(req.url);
  const p = url.pathname;
  const m = req.method;
  if (p.startsWith("/api/")) return secure(await api(req, env, ctx, url, p, m));
  if (m !== "GET" && m !== "HEAD") return secure(new Response("Not found", { status: 404 }));
  return secure(await staticPage(req, env, url, p));
}

async function staticPage(req, env, url, p) {
  let target = p;
  if (p === "/") target = "/index.html";
  else if (/^\/g\/[a-z0-9]+\/?$/.test(p)) target = "/gallery.html";
  else if (/^\/g\/[a-z0-9]+\/book\/?$/.test(p)) target = "/book.html";
  else if (/^\/admin\/book\/[a-z0-9]+\/?$/.test(p)) target = "/book.html";
  else if (/^\/g\/[a-z0-9]+\/canvas\/?$/.test(p)) target = "/canvas.html";
  else if (p === "/admin" || p === "/admin/") target = "/admin.html";
  const r = await env.ASSETS.fetch(new Request(new URL(target, url), { method: "GET" }));
  if (r.status === 404) return new Response("Not found", { status: 404, headers: { "content-type": "text/plain" } });
  const out = new Response(r.body, r);
  out.headers.set("cache-control", /\.(html|js|css)$/.test(target) ? "no-cache" : "public, max-age=3600");
  return out;
}

/* ---------- storage helpers ---------- */

async function getJSON(env, key, fallback) {
  const o = await env.GALLERY.get(key);
  if (!o) return fallback;
  try { return await o.json(); } catch (e) { return fallback; }
}
const putJSON = (env, key, v) => env.GALLERY.put(key, JSON.stringify(v), { httpMetadata: { contentType: "application/json" } });

async function loadMeta(env, gid) {
  if (!ID_RE.test(gid)) return null;
  return getJSON(env, `g/${gid}/meta.json`, null);
}
const saveMeta = (env, meta) => putJSON(env, `g/${meta.id}/meta.json`, meta);

async function listGalleryIds(env) {
  const ids = [];
  let cursor;
  do {
    const r = await env.GALLERY.list({ prefix: "g/", delimiter: "/", cursor });
    for (const pre of r.delimitedPrefixes) ids.push(pre.slice(2, -1));
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  return ids;
}

async function deleteGallery(env, gid) {
  const keys = [];
  let cursor;
  do {
    const r = await env.GALLERY.list({ prefix: `g/${gid}/`, cursor });
    for (const o of r.objects) keys.push(o.key);
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  const meta = `g/${gid}/meta.json`;
  const rest = keys.filter((k) => k !== meta);
  for (let i = 0; i < rest.length; i += 500) await env.GALLERY.delete(rest.slice(i, i + 500));
  await env.GALLERY.delete(meta); // last, so an interrupted delete is retried by the next hourly run
}

async function failsList(env, key) {
  const now = Date.now();
  const arr = await getJSON(env, key, []);
  return arr.filter((t) => now - t < FAIL_WINDOW);
}
async function addFail(env, key, arr) {
  arr.push(Date.now());
  await putJSON(env, key, arr);
}

async function bump(env, gid, field, n = 1) {
  try {
    const s = await getJSON(env, `g/${gid}/stats.json`, {});
    s[field] = (s[field] || 0) + n;
    s.last = Date.now();
    await putJSON(env, `g/${gid}/stats.json`, s);
  } catch (e) { /* stats are optional */ }
}

let siteCache = { t: 0, v: null };
// Reads the review link and the thank-you offer from the website's CMS settings (content/site.json)
async function getSite(env) {
  const out = { review: { link: "", button: "Leave a Google review" }, offer: { text: "", details: "", button: "", link: `${env.SITE_URL}/contact` } };
  if (env.REVIEW_LINK) out.review.link = env.REVIEW_LINK;
  if (env.OFFER_TEXT) { out.offer.text = env.OFFER_TEXT; out.offer.details = env.OFFER_DETAILS || ""; }
  if (env.REVIEW_LINK || env.OFFER_TEXT) return out;
  if (siteCache.v && Date.now() - siteCache.t < 600000) return siteCache.v;
  try {
    const r = await fetch(env.SITE_URL + "/content/site.json", { signal: AbortSignal.timeout(4000) });
    if (r.ok) {
      const j = await r.json();
      const link = String(j.review_link || "").trim();
      if (/^https:\/\//.test(link)) out.review = { link, button: String(j.review_button || "").trim() || out.review.button };
      out.offer.text = String(j.offer_text || "").trim().slice(0, 120);
      out.offer.details = String(j.offer_details || "").trim().slice(0, 300);
      out.offer.button = String(j.offer_button || "").trim().slice(0, 40);
    }
  } catch (e) { /* leave review and offer hidden */ }
  siteCache = { t: Date.now(), v: out };
  return out;
}
const getReview = async (env) => (await getSite(env)).review;

// Signed links so a few small preview photos can show inside emails without the gallery password
async function emailImgSig(env, gid, pid) {
  return (await sign(secret(env), `em|${gid}|${pid}`)).split(".").pop();
}

// Chooses up to 5 photos for a reminder: the client's favourites if they have picked some, otherwise an even spread
async function emailPhotos(env, meta, favs) {
  if (meta.emailPhotos === false || !meta.photos.length) return [];
  const all = meta.photos;
  const favList = all.filter((x) => favs.includes(x.id));
  let pool = favList.length >= 2 ? favList : all;
  const n = pool.length >= 5 ? 5 : pool.length >= 3 ? 3 : pool.length >= 2 ? 2 : 1;
  const pick = [];
  for (let i = 0; i < n; i++) pick.push(pool[Math.floor(((i + 0.5) * pool.length) / n)]);
  const base = env.GALLERY_URL || "";
  const out = await Promise.all(pick.map(async (x) => ({
    src: `${base}/api/e/${meta.id}/${x.id}/${await emailImgSig(env, meta.id, x.id)}`,
    href: `${base}/g/${meta.id}`, w: x.w, h: x.h
  })));
  out.fromFavs = pool === favList;
  return out;
}


// Photos and price for the order emails (signed small-photo links, like the reminder emails)
async function emailPhoto(env, meta, pid) {
  const x = meta.photos.find((p) => p.id === pid);
  if (!x) return null;
  return { src: `${env.GALLERY_URL || ""}/api/e/${meta.id}/${x.id}/${await emailImgSig(env, meta.id, x.id)}`, w: x.w, h: x.h };
}
// The "10% off your next shoot" offer, valid for 3 months from the day the email is sent.
async function orderOffer(env, kind) {
  const site = await getSite(env);
  const link = `${env.SITE_URL}/contact`;
  if (site.offer && site.offer.text) return { ...site.offer, link };
  const d = new Date(); d.setUTCMonth(d.getUTCMonth() + 3);
  return {
    text: "10% off your next shoot",
    details: kind === "reminder" ? "A thank-you for choosing me. Just mention this email when you get in touch." : "A thank-you for ordering. Just mention this email when you get in touch.",
    button: "Book your next shoot", link, expires: d.getTime()
  };
}
async function bookEmailExtras(env, meta, order) {
  try {
    const b = order.book, price = bookPrice(b);
    const cover = b.cover.photo && b.cover.style !== "type" ? await emailPhoto(env, meta, b.cover.photo) : null;
    const slots = [];
    b.spreads.forEach((sp, i) => sp.slots.forEach((id) => { if (id) slots.push({ id, i }); }));
    const pick = [];
    const want = slots.length >= 8 ? 4 : slots.length >= 2 ? 2 : 0;
    for (let k = 0; k < want; k++) pick.push(slots[Math.floor(((k + 0.5) * slots.length) / want)]);
    const pages = (await Promise.all(pick.map((s) => emailPhoto(env, meta, s.id)))).filter(Boolean);
    return { offer: await orderOffer(env), price, mock: { cover, color: b.cover.color, style: b.cover.style, title: b.cover.title || meta.title, size: b.size, pos: b.cover.pos, pages } };
  } catch (e) { return {}; }
}
async function canvasEmailExtras(env, meta, order) {
  try {
    const items = (await Promise.all(order.items.slice(0, 4).map(async (it, i) => {
      const p = await emailPhoto(env, meta, it.photo);
      const z = CANVAS_BY_ID[it.size], port = it.o === "p" && z && z.w !== z.h;
      return p && z ? { p, portrait: port, ratio: port ? z.w / z.h : z.h / z.w, px: it.px, py: it.py, z: it.z, label: cvLabel(it), price: order.lines[i] } : null;
    }))).filter(Boolean);
    return { offer: await orderOffer(env), items };
  } catch (e) { return {}; }
}

async function buildReminder(env, meta, kind, recipient, now) {
  const [site, favs] = await Promise.all([getSite(env), getJSON(env, `g/${meta.id}/favs.json`, [])]);
  const isClient = recipient && recipient === meta.clientEmail;
  const ep = await emailPhotos(env, meta, favs);
  return reminderEmail(env, meta, `${env.GALLERY_URL}/g/${meta.id}`, kind, {
    review: site.review,
    offer: await orderOffer(env, "reminder"),
    photos: ep, fromFavs: !!ep.fromFavs, photoCount: ep.length,
    stats: { photos: meta.photos.length, favs: favs.length },
    name: isClient ? (meta.client || "").split(/\s+/)[0] : "",
    now
  });
}


/* ---------- photobook ---------- */

const BOOK_DEFAULTS = { enabled: false, minPages: 28, maxPages: 100, maxPhotos: 60, note: "" };
const BOOK_SIZES = ["sq20", "sq30", "a4p", "a4l", "a5l"];
const OLD_SIZES = { square: "sq20", portrait: "a4p", landscape: "a4l" };
const SIZE_PAGES = { sq20: [28, 160], sq30: [28, 160], a4p: [28, 160], a4l: [28, 160], a5l: [32, 100] };
const BOOK_STATUS = ["submitted", "invoiced", "paid", "ordered"];
const bookSettings = (meta) => ({ ...BOOK_DEFAULTS, ...(meta.book || {}) });

// Accepts a book design from the browser and returns a cleaned copy (or an error string).
function cleanBook(b, meta) {
  if (!b || typeof b !== "object") return { error: "No design received" };
  const ids = new Set(meta.photos.map((x) => x.id));
  const pid = (v) => (typeof v === "string" && ids.has(v) ? v : null);
  const st = bookSettings(meta);
  const spreads = Array.isArray(b.spreads) ? b.spreads.slice(0, Math.floor(st.maxPages / 2)) : [];
  const num = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) ? Math.round(Math.min(hi, Math.max(lo, x)) * 100) / 100 : d; };
  const cpos = (p) => (p && typeof p === "object" ? { x: num(p.x, 0, 100, 50), y: num(p.y, 0, 100, 50), z: num(p.z, 1, 3, 1) } : null);
  const pfont = (f) => (["abril", "cormU", "crimson", "forum", "lato", "barlow", "fira", "anton", "yeseva", "allura"].includes(f) ? f : "");
  const ptc = (c, white) => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) && (white || c.toLowerCase() !== "#ffffff") ? c.toLowerCase() : "");
  const pts = (o, white) => ({ font: pfont(o && o.font), tc: ptc(o && o.tc, white), sz: num(o && o.sz, 0.5, 3, 1) });
  const out = {
    size: BOOK_SIZES.includes(OLD_SIZES[b.size] || b.size) ? (OLD_SIZES[b.size] || b.size) : "sq30",
    finish: b.finish === "matte" ? "matte" : b.finish === "fabric" && (OLD_SIZES[b.size] || b.size) !== "a5l" ? "fabric" : "gloss",
    cover: {
      style: clean(b.cover && b.cover.style, 20) || "full",
      color: clean(b.cover && b.cover.color, 12) || "ivory",
      title: clean(b.cover && b.cover.title, 80),
      subtitle: clean(b.cover && b.cover.subtitle, 80),
      ts: { t: pts(b.cover && b.cover.ts && b.cover.ts.t, false), s: pts(b.cover && b.cover.ts && b.cover.ts.s, false) },
      free: (Array.isArray(b.cover && b.cover.free) ? b.cover.free.slice(0, 6) : []).map((f) => ({ x: num(f && f.x, 0, 100, 30), y: num(f && f.y, 0, 100, 12), w: num(f && f.w, 8, 100, 40), h: num(f && f.h, 4, 100, 14), text: clean(f && f.text, 240), ...pts(f, true) })),
      photo: pid(b.cover && b.cover.photo),
      pos: cpos(b.cover && b.cover.pos)
    },
    spreads: spreads.map((sp) => ({
      layout: clean(sp && sp.layout, 24) || "full",
      flip: !!(sp && sp.flip),
      bg: ["cream", "white", "ink"].includes(sp && sp.bg) ? sp.bg : "cream",
      ts: (Array.isArray(sp && sp.ts) ? sp.ts.slice(0, 3) : []).map((o) => pts(o, true)),
      free: (Array.isArray(sp && sp.free) ? sp.free.slice(0, 6) : []).map((f) => ({ x: num(f && f.x, 0, 100, 30), y: num(f && f.y, 0, 100, 42), w: num(f && f.w, 8, 100, 40), h: num(f && f.h, 4, 100, 14), text: clean(f && f.text, 240), ...pts(f, true) })),
      slots: (Array.isArray(sp && sp.slots) ? sp.slots.slice(0, 9) : []).map(pid),
      pos: (Array.isArray(sp && sp.pos) ? sp.pos.slice(0, 9) : []).map(cpos),
      texts: (Array.isArray(sp && sp.texts) ? sp.texts.slice(0, 3) : []).map((t) => clean(t, 240))
    }))
  };
  return { book: out };
}
const bookPhotoCount = (bk) => (bk.cover.photo && bk.cover.style !== "type" ? 1 : 0) + bk.spreads.reduce((n, s) => n + s.slots.filter(Boolean).length, 0);

const CANVAS_DEFAULTS = { enabled: false, note: "" };
const canvasSettings = (meta) => ({ ...CANVAS_DEFAULTS, ...(meta.canvas || {}) });
const loadCanvas = (env, gid) => getJSON(env, `g/${gid}/canvas.json`, { order: null });
const saveCanvas = (env, gid, v) => putJSON(env, `g/${gid}/canvas.json`, v);

// Cleans a list of canvases from the browser; the price is always worked out here.
function cleanCanvasItems(list, meta) {
  if (!Array.isArray(list) || !list.length) return { error: "Add at least one canvas." };
  if (list.length > CANVAS_PRICING.MAX_ITEMS) return { error: `Please keep it to ${CANVAS_PRICING.MAX_ITEMS} canvases per request.` };
  const ids = new Set(meta.photos.map((x) => x.id));
  const num = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) ? Math.round(Math.min(hi, Math.max(lo, x)) * 10) / 10 : d; };
  const items = [];
  for (const it of list) {
    if (!it || !ids.has(it.photo)) return { error: "Each canvas needs one of your gallery photos." };
    if (!CANVAS_BY_ID[it.size]) return { error: "Pick a size for each canvas." };
    items.push({ photo: it.photo, size: it.size, o: it.o === "p" ? "p" : "l", px: num(it.px, 0, 100, 50), py: num(it.py, 0, 100, 50), z: num(it.z, 100, 300, 100) });
  }
  return { items };
}

// Delivery details from the order form. Name must be a full name; address needs street, town and a UK-looking postcode.
function cleanDelivery(b) {
  const name = clean(b.name, 120);
  if (name.split(/\s+/).filter(Boolean).length < 2) return { error: "Please enter your full name (first and last)." };
  const a = b.addr || {};
  const addr = { l1: clean(a.l1, 120), l2: clean(a.l2, 120), city: clean(a.city, 80), pc: clean(a.pc, 12).toUpperCase().replace(/\s+/g, " ") };
  if (!addr.l1 || !addr.city) return { error: "Please add your delivery address (street and town or city)." };
  if (!/^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/.test(addr.pc)) return { error: "That postcode doesn't look right. I deliver to UK addresses." };
  return { name, addr };
}

const loadBook = (env, gid) => getJSON(env, `g/${gid}/book.json`, { draft: null, order: null });
const saveBook = (env, gid, v) => putJSON(env, `g/${gid}/book.json`, v);

/* ---------- auth ---------- */

async function isAdmin(req, env) {
  const t = await verify(secret(env), getCookie(req, "la"));
  if (!t) return false;
  const [k, exp] = t.split("|");
  return k === "a" && Number(exp) > Date.now();
}

async function galleryAuthed(req, env, gid) {
  const t = await verify(secret(env), getCookie(req, "lg_" + gid));
  if (!t) return false;
  const [k, id, exp] = t.split("|");
  return k === "g" && id === gid && Number(exp) > Date.now();
}

async function emailCookie(req, env, gid) {
  const t = await verify(secret(env), getCookie(req, "le_" + gid));
  if (!t) return null;
  const [k, id, e] = t.split("|");
  if (k !== "e" || id !== gid) return null;
  try { return decodeURIComponent(e); } catch (_) { return null; }
}

const body = async (req) => { try { return await req.json(); } catch (e) { return {}; } };
const clean = (s, n) => String(s == null ? "" : s).trim().slice(0, n);

/* ---------- router ---------- */

async function api(req, env, ctx, url, p, m) {
  let r;

  /* ===== admin ===== */
  if (p === "/api/admin/login" && m === "POST") {
    if (!env.ADMIN_PASSWORD) return json({ error: "ADMIN_PASSWORD is not set" }, 500);
    const key = "rl/admin.json";
    const fails = await failsList(env, key);
    if (fails.length >= MAX_FAILS) return json({ error: "Too many tries. Please wait 15 minutes." }, 429);
    const b = await body(req);
    if (!(await safeEq(clean(b.password, 200), env.ADMIN_PASSWORD))) {
      await addFail(env, key, fails);
      return json({ error: "Wrong password" }, 401);
    }
    const maxAge = 12 * 3600;
    const tok = await sign(secret(env), `a|${Date.now() + maxAge * 1000}`);
    return json({ ok: true }, 200, { "set-cookie": setCookie(req, "la", tok, maxAge) });
  }
  if (p === "/api/admin/logout" && m === "POST") {
    return json({ ok: true }, 200, { "set-cookie": setCookie(req, "la", "", 0) });
  }

  if (p.startsWith("/api/admin/")) {
    if (!(await isAdmin(req, env))) return json({ error: "Not signed in" }, 401);
    r = await adminApi(req, env, ctx, url, p, m);
    if (r) return r;
    return json({ error: "Not found" }, 404);
  }

  /* ===== client ===== */
  let mt;
  if ((mt = p.match(/^\/api\/e\/([a-z0-9]+)\/([a-z0-9]+)\/([\w-]+)$/)) && m === "GET") {
    const [, egid, epid, esig] = mt;
    if (!(await safeEq(esig, await emailImgSig(env, egid, epid)))) return new Response("Not found", { status: 404 });
    const meta = await loadMeta(env, egid);
    if (!meta || Date.now() >= meta.expiresAt) return new Response("Not found", { status: 404 });
    const o = await env.GALLERY.get(`g/${egid}/t/${epid}`);
    if (!o) return new Response("Not found", { status: 404 });
    return new Response(o.body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=86400" } });
  }
  if ((mt = p.match(/^\/api\/g\/([a-z0-9]+)(\/.*)?$/))) {
    const gid = mt[1];
    const sub = mt[2] || "";
    const meta = await loadMeta(env, gid);
    if (!meta) return json({ error: "Gallery not found" }, 404);
    if (Date.now() >= meta.expiresAt) return json({ error: "expired" }, 410);

    if (sub === "/info" && m === "GET") return json({ title: meta.title, client: meta.client || "", cover: meta.cover || 0 });

    if ((mt = sub.match(/^\/(cover|header)$/)) && m === "GET") {
      const o = await env.GALLERY.get(`g/${gid}/c/${mt[1]}`);
      if (!o) return new Response("Not found", { status: 404 });
      return new Response(o.body, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=3600" } });
    }

    if (sub === "/login" && m === "POST") {
      const key = `g/${gid}/rl.json`;
      const fails = await failsList(env, key);
      if (fails.length >= MAX_FAILS) return json({ error: "Too many tries. Please wait 15 minutes and try again." }, 429);
      const b = await body(req);
      const real = await decryptPw(secret(env), meta.pw);
      if (!(await safeEq(clean(b.password, 200), real))) {
        await addFail(env, key, fails);
        return json({ error: "That password isn't right" }, 401);
      }
      const maxAge = Math.min(30 * DAY, meta.expiresAt - Date.now()) / 1000;
      const tok = await sign(secret(env), `g|${gid}|${Date.now() + maxAge * 1000}`);
      return json({ ok: true }, 200, { "set-cookie": setCookie(req, "lg_" + gid, tok, maxAge) });
    }

    if (!(await galleryAuthed(req, env, gid))) return json({ error: "password" }, 401);

    if (sub === "" && m === "GET") {
      const [favs, email, review] = await Promise.all([
        getJSON(env, `g/${gid}/favs.json`, []),
        emailCookie(req, env, gid),
        getReview(env)
      ]);
      return json({
        title: meta.title,
        client: meta.client || "",
        cover: meta.cover || 0,
        header: meta.header || 0,
        expiresAt: meta.expiresAt,
        photos: meta.photos.map((x) => ({ id: x.id, name: x.name, w: x.w, h: x.h, size: x.size })),
        favs,
        email: email || "",
        review,
        book: { enabled: bookSettings(meta).enabled, status: meta.bookStatus || "" },
        canvas: { enabled: canvasSettings(meta).enabled, status: meta.canvasStatus || "" }
      });
    }

    if ((mt = sub.match(/^\/i\/([tp])\/([a-z0-9]+)$/)) && m === "GET") {
      const o = await env.GALLERY.get(`g/${gid}/${mt[1]}/${mt[2]}`);
      if (!o) return new Response("Not found", { status: 404 });
      return new Response(o.body, {
        headers: { "content-type": "image/jpeg", "content-length": String(o.size), "cache-control": "private, max-age=3600" }
      });
    }

    if (sub === "/fav" && m === "POST") {
      const b = await body(req);
      const id = clean(b.id, 20);
      if (!meta.photos.some((x) => x.id === id)) return json({ error: "Unknown photo" }, 400);
      const favs = new Set(await getJSON(env, `g/${gid}/favs.json`, []));
      if (b.on) favs.add(id); else favs.delete(id);
      await putJSON(env, `g/${gid}/favs.json`, [...favs]);
      return json({ ok: true, count: favs.size });
    }

    if (sub === "/email" && m === "POST") {
      const b = await body(req);
      const email = clean(b.email, 254).toLowerCase();
      if (!EMAIL_RE.test(email)) return json({ error: "That email doesn't look right" }, 400);
      const contacts = await getJSON(env, `g/${gid}/contacts.json`, []);
      if (!contacts.some((c) => c.email === email)) {
        contacts.push({ email, at: Date.now() });
        await putJSON(env, `g/${gid}/contacts.json`, contacts);
      }
      const maxAge = Math.min(30 * DAY, meta.expiresAt - Date.now()) / 1000;
      const tok = await sign(secret(env), `e|${gid}|${encodeURIComponent(email)}`);
      return json({ ok: true }, 200, { "set-cookie": setCookie(req, "le_" + gid, tok, maxAge) });
    }

    // The browser tells us when a photo's real shape differs from the size stored at upload (e.g. a rotated phone photo).
    if (sub === "/dims" && m === "POST") {
      const b = await body(req), d = b && typeof b.d === "object" && b.d ? b.d : {};
      let n = 0;
      for (const x of meta.photos) {
        const v = d[x.id]; if (!Array.isArray(v)) continue;
        const w = Math.round(Number(v[0])), h = Math.round(Number(v[1]));
        if (!(w >= 1 && h >= 1 && w <= 30000 && h <= 30000)) continue;
        if (Math.abs(w / h - x.w / x.h) / (x.w / x.h) > 0.03) { x.w = w; x.h = h; n++; }
      }
      if (n) await saveMeta(env, meta);
      return json({ ok: true, fixed: n });
    }

    if (sub === "/book" && m === "GET") {
      const bk = await loadBook(env, gid);
      return json({ settings: bookSettings(meta), draft: bk.draft, status: bk.order ? bk.order.status : "", submittedAt: bk.order ? bk.order.submittedAt : 0 });
    }

    if (sub === "/book" && m === "PUT") {
      if (!bookSettings(meta).enabled) return json({ error: "Photobooks aren't switched on for this gallery" }, 403);
      const c = cleanBook(await body(req), meta);
      if (c.error) return json({ error: c.error }, 400);
      const bk = await loadBook(env, gid);
      bk.draft = c.book; bk.updatedAt = Date.now();
      await saveBook(env, gid, bk);
      return json({ ok: true });
    }

    if (sub === "/book/submit" && m === "POST") {
      const st = bookSettings(meta);
      if (!st.enabled) return json({ error: "Photobooks aren't switched on for this gallery" }, 403);
      const b = await body(req);
      const email = clean(b.email, 254).toLowerCase();
      if (!EMAIL_RE.test(email)) return json({ error: "That email doesn't look right" }, 400);
      const dv = cleanDelivery(b);
      if (dv.error) return json({ error: dv.error }, 400);
      const c = cleanBook(b.book, meta);
      if (c.error) return json({ error: c.error }, 400);
      const bk0 = c.book, pages = bk0.spreads.length * 2;
      const [szMin, szMax] = SIZE_PAGES[bk0.size] || [28, 160];
      const minP = Math.max(st.minPages, szMin), maxP = Math.min(st.maxPages, szMax);
      if (pages < minP) return json({ error: `Your book needs at least ${minP} pages (it has ${pages}).` }, 400);
      if (pages > maxP) return json({ error: `Your book can have at most ${maxP} pages.` }, 400);
      const used = bookPhotoCount(bk0);
      if (used > st.maxPhotos) return json({ error: `Please use no more than ${st.maxPhotos} photos (you have ${used}).` }, 400);
      if (used === 0) return json({ error: "Add some photos first." }, 400);
      const empty = Math.max(0, Number(b.emptySlots) || 0);
      const bk = await loadBook(env, gid);
      const order = {
        book: bk0, name: dv.name, addr: dv.addr, email, notes: clean(b.notes, 800),
        photosUsed: used, emptySlots: Math.min(empty, 999), status: "submitted", submittedAt: Date.now()
      };
      bk.draft = bk0; bk.order = order; bk.updatedAt = Date.now();
      await saveBook(env, gid, bk);
      meta.bookStatus = "submitted";
      await saveMeta(env, meta);
      const first = (order.name || meta.client || "").split(/\s+/)[0];
      const owner = env.OWNER_EMAIL || env.REPLY_TO;
      const link = `${env.GALLERY_URL || new URL(req.url).origin}/admin#/g/${gid}`;
      const sends = [sendMail(env, { to: email, ...bookReceivedEmail(env, meta, order, first, await bookEmailExtras(env, meta, order)) })];
      if (owner) sends.push(sendMail(env, { to: owner, ...bookOwnerEmail(env, meta, order, link) }));
      ctx.waitUntil(Promise.all(sends));
      return json({ ok: true });
    }

    if (sub === "/canvas" && m === "GET") {
      const cv = await loadCanvas(env, gid);
      return json({ settings: canvasSettings(meta), sizes: CANVAS_SIZES.map((z) => ({ id: z.id, w: z.w, h: z.h })), status: cv.order ? cv.order.status : "", submittedAt: cv.order ? cv.order.submittedAt : 0 });
    }

    if (sub === "/canvas/submit" && m === "POST") {
      if (!canvasSettings(meta).enabled) return json({ error: "Canvases aren't switched on for this gallery" }, 403);
      const b = await body(req);
      const email = clean(b.email, 254).toLowerCase();
      if (!EMAIL_RE.test(email)) return json({ error: "That email doesn't look right" }, 400);
      const dv = cleanDelivery(b);
      if (dv.error) return json({ error: dv.error }, 400);
      const c = cleanCanvasItems(b.items, meta);
      if (c.error) return json({ error: c.error }, 400);
      const t = canvasTotal(c.items);
      const cv = await loadCanvas(env, gid);
      const order = {
        items: c.items, total: t.total, lines: t.lines, cost: t.cost, name: dv.name, addr: dv.addr, email, notes: clean(b.notes, 800),
        status: "submitted", submittedAt: Date.now()
      };
      cv.order = order;
      await saveCanvas(env, gid, cv);
      meta.canvasStatus = "submitted";
      await saveMeta(env, meta);
      const first = (order.name || meta.client || "").split(/\s+/)[0];
      const owner = env.OWNER_EMAIL || env.REPLY_TO;
      const link = `${env.GALLERY_URL || new URL(req.url).origin}/admin#/g/${gid}`;
      const sends = [sendMail(env, { to: email, ...canvasReceivedEmail(env, meta, order, first, await canvasEmailExtras(env, meta, order)) })];
      if (owner) sends.push(sendMail(env, { to: owner, ...canvasOwnerEmail(env, meta, order, link) }));
      ctx.waitUntil(Promise.all(sends));
      return json({ ok: true, total: t.total });
    }

    // downloads: need the password AND an email
    if ((mt = sub.match(/^\/d\/([a-z0-9]+)$/)) && m === "GET") {
      if (!(await emailCookie(req, env, gid))) return json({ error: "email" }, 403);
      const ph = meta.photos.find((x) => x.id === mt[1]);
      if (!ph) return new Response("Not found", { status: 404 });
      const o = await env.GALLERY.get(`g/${gid}/o/${ph.id}`);
      if (!o) return new Response("Not found", { status: 404 });
      ctx.waitUntil(bump(env, gid, "downloads"));
      return new Response(o.body, {
        headers: {
          "content-type": "image/jpeg",
          "content-length": String(o.size),
          "content-disposition": disposition(ph.name),
          "cache-control": "private, no-store"
        }
      });
    }

    if (sub === "/zip" && (m === "GET" || m === "POST")) {
      if (!(await emailCookie(req, env, gid))) return json({ error: "email" }, 403);
      let list;
      let sel = url.searchParams.get("ids") || "";
      let mode = url.searchParams.get("mode") || "";
      if (m === "POST") {
        try { const f = await req.formData(); sel = String(f.get("ids") || ""); mode = String(f.get("mode") || ""); } catch (e) { /* empty */ }
      }
      if (mode === "all") list = meta.photos;
      else if (mode === "favs") {
        const favs = new Set(await getJSON(env, `g/${gid}/favs.json`, []));
        list = meta.photos.filter((x) => favs.has(x.id));
      } else {
        const want = new Set(sel.split(",").slice(0, 3000));
        list = meta.photos.filter((x) => want.has(x.id));
      }
      if (!list.length) return json({ error: "No photos selected" }, 400);
      const used = new Set();
      const files = list.map((x) => {
        let name = x.name, n = 2;
        while (used.has(name.toLowerCase())) name = x.name.replace(/(\.[^.]*)?$/, `-${n++}$1`);
        used.add(name.toLowerCase());
        return { name, size: x.size, crc: x.crc, key: `g/${gid}/o/${x.id}` };
      });
      const plan = planZip(files, Date.now());
      if (plan.total > 4e9) return json({ error: "That's too many photos for one ZIP. Please download in two or more batches." }, 413);
      const { readable, done } = streamZip(plan, env.GALLERY);
      ctx.waitUntil(done);
      ctx.waitUntil(bump(env, gid, "zips"));
      return new Response(readable, {
        headers: {
          "content-type": "application/zip",
          "content-length": String(plan.total),
          "content-disposition": disposition(slug(meta.title) + ".zip"),
          "cache-control": "private, no-store"
        }
      });
    }
  }

  return json({ error: "Not found" }, 404);
}

function disposition(name) {
  const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/* ---------- admin API ---------- */

// Reads the camera's "date taken" stamp from the start of a JPEG (EXIF). Returns milliseconds, or null if there isn't one.
function exifTaken(buf) {
  try {
    const v = new DataView(buf);
    if (v.getUint16(0) !== 0xffd8) return null;
    let off = 2;
    while (off < v.byteLength - 10) {
      const marker = v.getUint16(off), len = v.getUint16(off + 2);
      if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) return exifTiff(v, off + 10);
      if ((marker & 0xff00) !== 0xff00) break;
      off += 2 + len;
    }
  } catch (e) { /* no usable EXIF */ }
  return null;
}
function exifTiff(v, base) {
  const le = v.getUint16(base) === 0x4949;
  const u16 = (o) => v.getUint16(o, le), u32 = (o) => v.getUint32(o, le);
  const find = (ifd, tag) => { const n = u16(ifd); for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; if (u16(e) === tag) return e; } return 0; };
  const str = (e) => { const c = u32(e + 4), o = c > 4 ? base + u32(e + 8) : e + 8; let r = ""; for (let i = 0; i < c - 1; i++) r += String.fromCharCode(v.getUint8(o + i)); return r; };
  const ifd0 = base + u32(base + 4);
  const ex = find(ifd0, 0x8769), exIfd = ex ? base + u32(ex + 8) : 0;
  let e = exIfd ? (find(exIfd, 0x9003) || find(exIfd, 0x9004)) : 0;
  if (!e) e = find(ifd0, 0x0132);
  if (!e) return null;
  const m = str(e).match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
  if (!m || +m[1] < 1990) return null;
  let ms = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
  const sub = exIfd ? find(exIfd, 0x9291) : 0;
  if (sub) { const d = str(sub).replace(/\D/g, ""); if (d) ms += parseInt((d + "000").slice(0, 3), 10); }
  return ms;
}

const collator = new Intl.Collator("en", { numeric: true });
// Photos are kept in the order they were taken (camera timestamp); photos with no timestamp fall back to filename order
function sortPhotos(list) {
  list.sort((a, b) => (a.taken && b.taken && a.taken !== b.taken ? a.taken - b.taken : collator.compare(a.name, b.name)));
}

function summary(meta) {
  return {
    id: meta.id, title: meta.title, client: meta.client, clientEmail: meta.clientEmail,
    createdAt: meta.createdAt, expiresAt: meta.expiresAt,
    bookStatus: meta.bookStatus || "", canvasStatus: meta.canvasStatus || "", count: meta.photos.length, bytes: meta.photos.reduce((n, x) => n + x.size, 0), sent: meta.sent
  };
}

function normalizeFlags(meta, now) {
  const left = meta.expiresAt - now;
  const s = meta.sent;
  let changed = false;
  if (left > 7 * DAY && (s.d7 || s.d2)) { s.d7 = false; s.d2 = false; changed = true; }
  else if (left > 2 * DAY && s.d2) { s.d2 = false; changed = true; }
  return changed;
}

async function adminApi(req, env, ctx, url, p, m) {
  if (p === "/api/admin/galleries" && m === "GET") {
    const ids = await listGalleryIds(env);
    const metas = await Promise.all(ids.map((id) => loadMeta(env, id)));
    const list = metas.filter(Boolean).map(summary).sort((a, b) => b.createdAt - a.createdAt);
    return json({ galleries: list });
  }

  if (p === "/api/admin/galleries" && m === "POST") {
    const b = await body(req);
    const title = clean(b.title, 120);
    const password = clean(b.password, 100);
    const clientEmail = clean(b.clientEmail, 254).toLowerCase();
    if (!title) return json({ error: "Please give the gallery a title" }, 400);
    if (password.length < 4) return json({ error: "The password needs at least 4 characters" }, 400);
    if (clientEmail && !EMAIL_RE.test(clientEmail)) return json({ error: "The client email doesn't look right" }, 400);
    const days = Math.min(365, Math.max(1, parseInt(b.days, 10) || 90));
    const now = Date.now();
    const meta = {
      id: rid(10), title, client: clean(b.client, 120), clientEmail,
      createdAt: now, expiresAt: now + days * DAY,
      pw: await encryptPw(secret(env), password),
      photos: [], sent: { ready: false, d7: false, d2: false }
    };
    await saveMeta(env, meta);
    return json({ ok: true, id: meta.id });
  }

  let mt = p.match(/^\/api\/admin\/galleries\/([a-z0-9]+)(\/.*)?$/);
  if (mt) {
    const gid = mt[1], sub = mt[2] || "";
    const meta = await loadMeta(env, gid);
    if (!meta) return json({ error: "Gallery not found" }, 404);

    if (sub === "" && m === "GET") {
      const [favs, contacts, stats] = await Promise.all([
        getJSON(env, `g/${gid}/favs.json`, []),
        getJSON(env, `g/${gid}/contacts.json`, []),
        getJSON(env, `g/${gid}/stats.json`, {})
      ]);
      const { pw, ...rest } = meta;
      return json({
        ...rest, ...summary(meta),
        password: await decryptPw(secret(env), pw),
        url: `${env.GALLERY_URL || url.origin}/g/${gid}`,
        favs, contacts, stats
      });
    }

    if (sub === "" && m === "PATCH") {
      const b = await body(req);
      if (b.title != null) { const t = clean(b.title, 120); if (!t) return json({ error: "Title can't be empty" }, 400); meta.title = t; }
      if (b.client != null) meta.client = clean(b.client, 120);
      if (b.clientEmail != null) {
        const e = clean(b.clientEmail, 254).toLowerCase();
        if (e && !EMAIL_RE.test(e)) return json({ error: "That email doesn't look right" }, 400);
        meta.clientEmail = e;
      }
      if (b.password != null) {
        const pw = clean(b.password, 100);
        if (pw.length < 4) return json({ error: "The password needs at least 4 characters" }, 400);
        meta.pw = await encryptPw(secret(env), pw);
      }
      if (b.emailPhotos != null) meta.emailPhotos = !!b.emailPhotos;
      if (b.extendDays != null) {
        const d = parseInt(b.extendDays, 10);
        if (!d || d < -365 || d > 365) return json({ error: "Choose between 1 and 365 days" }, 400);
        meta.expiresAt = Math.max(Date.now() + DAY, meta.expiresAt + d * DAY);
      }
      normalizeFlags(meta, Date.now());
      await saveMeta(env, meta);
      return json({ ok: true, expiresAt: meta.expiresAt });
    }

    if (sub === "/book" && m === "GET") {
      const bk = await loadBook(env, gid);
      return json({
        settings: bookSettings(meta), draft: bk.draft, order: bk.order,
        title: meta.title, client: meta.client || "", clientEmail: meta.clientEmail || "", expiresAt: meta.expiresAt,
        photos: meta.photos.map((x) => ({ id: x.id, name: x.name, w: x.w, h: x.h }))
      });
    }

    if (sub === "/book/settings" && m === "POST") {
      const b = await body(req);
      const cur = bookSettings(meta);
      const n = (v, lo, hi, d) => { const x = parseInt(v, 10); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
      const minP = n(b.minPages, 2, 200, cur.minPages) & ~1, maxP = n(b.maxPages, 2, 200, cur.maxPages) & ~1;
      if (minP > maxP) return json({ error: "The minimum number of pages can't be more than the maximum" }, 400);
      meta.book = {
        enabled: b.enabled != null ? !!b.enabled : cur.enabled,
        minPages: minP, maxPages: maxP,
        maxPhotos: n(b.maxPhotos, 1, 500, cur.maxPhotos),
        note: b.note != null ? clean(b.note, 300) : cur.note
      };
      await saveMeta(env, meta);
      return json({ ok: true, settings: meta.book });
    }

    if (sub === "/book/status" && m === "POST") {
      const b = await body(req);
      const bk = await loadBook(env, gid);
      if (!bk.order) return json({ error: "No order yet" }, 400);
      if (!BOOK_STATUS.includes(b.status)) return json({ error: "Unknown status" }, 400);
      bk.order.status = b.status; await saveBook(env, gid, bk);
      meta.bookStatus = b.status; await saveMeta(env, meta);
      return json({ ok: true });
    }

    if (sub === "/book/pay" && m === "POST") {
      const b = await body(req);
      const link = clean(b.link, 600);
      if (!/^https:\/\/[^\s]+$/.test(link)) return json({ error: "Paste the full invoice link (it should start with https://)" }, 400);
      const bk = await loadBook(env, gid);
      if (!bk.order) return json({ error: "No order yet" }, 400);
      const o = bk.order;
      const mail = bookPayEmail(env, meta, o, link, clean(b.note, 400), (o.name || meta.client || "").split(/\s+/)[0], await bookEmailExtras(env, meta, o));
      const r = await sendMail(env, { to: o.email, ...mail });
      if (!r.ok) return json({ error: r.error }, 502);
      o.status = "invoiced"; o.invoicedAt = Date.now(); o.payLink = link;
      await saveBook(env, gid, bk);
      meta.bookStatus = "invoiced"; await saveMeta(env, meta);
      return json({ ok: true });
    }

    if (sub === "/canvas" && m === "GET") {
      const cv = await loadCanvas(env, gid);
      return json({ settings: canvasSettings(meta), order: cv.order });
    }

    if (sub === "/canvas/settings" && m === "POST") {
      const b = await body(req);
      const cur = canvasSettings(meta);
      meta.canvas = { enabled: b.enabled != null ? !!b.enabled : cur.enabled, note: b.note != null ? clean(b.note, 300) : cur.note };
      await saveMeta(env, meta);
      return json({ ok: true, settings: meta.canvas });
    }

    if (sub === "/canvas/status" && m === "POST") {
      const b = await body(req);
      const cv = await loadCanvas(env, gid);
      if (!cv.order) return json({ error: "No order yet" }, 400);
      if (!BOOK_STATUS.includes(b.status)) return json({ error: "Unknown status" }, 400);
      cv.order.status = b.status; await saveCanvas(env, gid, cv);
      meta.canvasStatus = b.status; await saveMeta(env, meta);
      return json({ ok: true });
    }

    if (sub === "/canvas/pay" && m === "POST") {
      const b = await body(req);
      const link = clean(b.link, 600);
      if (!/^https:\/\/[^\s]+$/.test(link)) return json({ error: "Paste the full invoice link (it should start with https://)" }, 400);
      const cv = await loadCanvas(env, gid);
      if (!cv.order) return json({ error: "No order yet" }, 400);
      const o = cv.order;
      const mail = canvasPayEmail(env, meta, o, link, clean(b.note, 400), (o.name || meta.client || "").split(/\s+/)[0], await canvasEmailExtras(env, meta, o));
      const r = await sendMail(env, { to: o.email, ...mail });
      if (!r.ok) return json({ error: r.error }, 502);
      o.status = "invoiced"; o.invoicedAt = Date.now(); o.payLink = link;
      await saveCanvas(env, gid, cv);
      meta.canvasStatus = "invoiced"; await saveMeta(env, meta);
      return json({ ok: true });
    }

    if (sub === "" && m === "DELETE") {
      await deleteGallery(env, gid);
      return json({ ok: true });
    }

    let om = sub.match(/^\/img\/([top])\/([a-z0-9]{6,16})$/);
    if (om && m === "GET") {
      const o = await env.GALLERY.get(`g/${gid}/${om[1]}/${om[2]}`);
      if (!o) return new Response("Not found", { status: 404 });
      return new Response(o.body, { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=600" } });
    }

    om = sub.match(/^\/obj\/([opt])\/([a-z0-9]{6,16})$/);
    if (om && m === "PUT") {
      await env.GALLERY.put(`g/${gid}/${om[1]}/${om[2]}`, req.body, { httpMetadata: { contentType: "image/jpeg" } });
      return json({ ok: true });
    }

    if (sub === "/photos" && m === "POST") {
      const b = await body(req);
      const incoming = Array.isArray(b.photos) ? b.photos.slice(0, 50) : [];
      const have = new Set(meta.photos.map((x) => x.id));
      const added = [], rejected = [];
      for (const x of incoming) {
        const id = clean(x && x.id, 16);
        if (!/^[a-z0-9]{6,16}$/.test(id) || have.has(id)) { rejected.push(id); continue; }
        const size = Number(x.size), crc = Number(x.crc), w = Number(x.w), h = Number(x.h);
        if (!(size > 0) || !Number.isInteger(crc) || !(w > 0) || !(h > 0)) { rejected.push(id); continue; }
        const [o, pr, t] = await Promise.all(["o", "p", "t"].map((k) => env.GALLERY.head(`g/${gid}/${k}/${id}`)));
        if (!o || !pr || !t || o.size !== size) { rejected.push(id); continue; }
        const taken = Number(x.taken) > 0 ? Math.round(Number(x.taken)) : null;
        meta.photos.push({ id, name: clean(x.name, 200).replace(/[\\/:*?"<>|\x00-\x1f]/g, "_") || id + ".jpg", size, crc: crc >>> 0, w: Math.round(w), h: Math.round(h), taken });
        have.add(id);
        added.push(id);
      }
      sortPhotos(meta.photos);
      await saveMeta(env, meta);
      return json({ ok: true, added, rejected, total: meta.photos.length });
    }

    if (sub === "/resort" && m === "POST") {
      // Fixes galleries uploaded before date-ordering existed: reads the date taken from the stored originals, a few at a time
      const todo = meta.photos.filter((x) => !x.taken && !x.dateChecked).slice(0, 25);
      for (const ph of todo) {
        const o = await env.GALLERY.get(`g/${gid}/o/${ph.id}`, { range: { offset: 0, length: 131072 } });
        ph.taken = o ? exifTaken(await o.arrayBuffer()) : null;
        ph.dateChecked = true;
      }
      sortPhotos(meta.photos);
      await saveMeta(env, meta);
      return json({ ok: true, remaining: meta.photos.filter((x) => !x.taken && !x.dateChecked).length, withDate: meta.photos.filter((x) => x.taken).length, total: meta.photos.length });
    }

    const im = sub.match(/^\/(cover|header)$/);
    if (im && m === "POST") {
      const kind = im[1];
      const b = await body(req);
      const ph = meta.photos.find((x) => x.id === clean(b.photoId, 16));
      if (!ph) return json({ error: "Photo not found" }, 404);
      const src = await env.GALLERY.get(`g/${gid}/p/${ph.id}`);
      if (!src) return json({ error: "Preview missing" }, 404);
      await env.GALLERY.put(`g/${gid}/c/${kind}`, src.body, { httpMetadata: { contentType: "image/jpeg" } });
      meta[kind] = Date.now();
      meta[kind + "Id"] = ph.id;
      await saveMeta(env, meta);
      return json({ ok: true });
    }
    if (im && m === "PUT") {
      const kind = im[1];
      await env.GALLERY.put(`g/${gid}/c/${kind}`, req.body, { httpMetadata: { contentType: "image/jpeg" } });
      meta[kind] = Date.now();
      meta[kind + "Id"] = null;
      await saveMeta(env, meta);
      return json({ ok: true });
    }
    if (im && m === "DELETE") {
      const kind = im[1];
      await env.GALLERY.delete(`g/${gid}/c/${kind}`);
      meta[kind] = 0;
      meta[kind + "Id"] = null;
      await saveMeta(env, meta);
      return json({ ok: true });
    }

    om = sub.match(/^\/photos\/([a-z0-9]{6,16})$/);
    if (om && m === "DELETE") {
      const id = om[1];
      meta.photos = meta.photos.filter((x) => x.id !== id);
      await saveMeta(env, meta);
      await env.GALLERY.delete(["o", "p", "t"].map((k) => `g/${gid}/${k}/${id}`));
      const favs = await getJSON(env, `g/${gid}/favs.json`, []);
      if (favs.includes(id)) await putJSON(env, `g/${gid}/favs.json`, favs.filter((f) => f !== id));
      return json({ ok: true });
    }

    if (sub === "/test-reminder" && m === "POST") {
      // Sends a preview of a reminder to an address you choose. Doesn't affect the real reminders.
      const b = await body(req);
      const to = clean(b.to, 254).toLowerCase();
      if (!EMAIL_RE.test(to)) return json({ error: "Type the email address to send the preview to" }, 400);
      const kind = b.kind === "d2" ? "d2" : "d7";
      const sample = { ...meta, expiresAt: Date.now() + (kind === "d2" ? 2 : 7) * DAY };
      const mail = await buildReminder(env, sample, kind, meta.clientEmail, Date.now());
      const r = await sendMail(env, { to, ...mail, subject: "[Preview] " + mail.subject });
      if (!r.ok) return json({ error: r.error }, 502);
      return json({ ok: true });
    }

    if (sub === "/send" && m === "POST") {
      const b = await body(req);
      if (!meta.clientEmail) return json({ error: "Add the client's email address first" }, 400);
      const pw = b.includePassword ? await decryptPw(secret(env), meta.pw) : "";
      const mail = readyEmail(env, meta, `${env.GALLERY_URL || url.origin}/g/${gid}`, pw, (meta.client || "").split(/\s+/)[0]);
      const r = await sendMail(env, { to: meta.clientEmail, ...mail });
      if (!r.ok) return json({ error: r.error }, 502);
      meta.sent.ready = true;
      await saveMeta(env, meta);
      return json({ ok: true });
    }
  }

  // local testing only
  if (env.DEV_OUTBOX) {
    if (p === "/api/admin/dev/outbox" && m === "GET") {
      const l = await env.GALLERY.list({ prefix: "dev/outbox/" });
      const items = await Promise.all(l.objects.map((o) => getJSON(env, o.key, null)));
      return json({ items: items.filter(Boolean) });
    }
    if (p === "/api/admin/dev/cron" && m === "POST") {
      const b = await body(req);
      return json(await runCron(env, Number(b.now) || Date.now(), !!b.ignoreHours));
    }
  }
  return null;
}

/* ---------- hourly job: reminders + deleting expired galleries ---------- */

export async function runCron(env, now, ignoreHours) {
  const out = { deleted: [], reminders: [] };
  const ids = await listGalleryIds(env);
  for (const id of ids) {
    const meta = await loadMeta(env, id);
    if (!meta) continue;
    if (now >= meta.expiresAt) {
      await deleteGallery(env, id);
      out.deleted.push(id);
      continue;
    }
    let changed = normalizeFlags(meta, now);
    const left = meta.expiresAt - now;
    const hr = londonHour(now);
    if (meta.photos.length && (ignoreHours || (hr >= 8 && hr < 20))) {
      let kind = null;
      if (left <= 2 * DAY && !meta.sent.d2) kind = "d2";
      else if (left <= 7 * DAY && left > 2 * DAY && !meta.sent.d7) kind = "d7";
      if (kind) {
        const contacts = await getJSON(env, `g/${id}/contacts.json`, []);
        const to = [...new Set([meta.clientEmail, ...contacts.map((c) => c.email)].filter(Boolean))];
        let okCount = 0;
        for (const addr of to) {
          const mail = await buildReminder(env, meta, kind, addr, now);
          const r = await sendMail(env, { to: addr, ...mail });
          if (r.ok) okCount++; else console.error("reminder failed", id, r.error);
        }
        if (okCount) {
          meta.sent[kind] = true;
          if (kind === "d2") meta.sent.d7 = true;
          changed = true;
          out.reminders.push({ id, kind, to });
        }
      }
    }
    if (changed) await saveMeta(env, meta);
  }
  return out;
}
