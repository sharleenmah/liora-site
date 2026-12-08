import { canvasLabel, CANVAS_BY_ID } from "./canvas.js";
// Email sending (Resend) and the LIORA-branded email templates (dark, to match the gallery)

import { escapeHtml as h, fmtDate, rid, DAY } from "./util.js";
import { bookDims } from "./bookprice.js";

export async function sendMail(env, { to, subject, html, text }) {
  const msg = { from: env.FROM_EMAIL, to: [to], subject, html, text };
  if (env.REPLY_TO) msg.reply_to = env.REPLY_TO;

  // Local testing: save the email instead of sending it
  if (env.DEV_OUTBOX) {
    await env.GALLERY.put(`dev/outbox/${Date.now()}-${rid(4)}.json`, JSON.stringify({ ...msg, at: Date.now() }));
    return { ok: true };
  }
  if (!env.RESEND_API_KEY) return { ok: false, error: "Email isn't set up yet (RESEND_API_KEY is missing)." };

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
      body: JSON.stringify(msg)
    });
    if (!r.ok) {
      let detail = "";
      try { detail = (await r.json()).message || ""; } catch (_) { /* ignore */ }
      return { ok: false, error: `Email provider said no (${r.status}). ${detail}`.trim() };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: "Couldn't reach the email provider." };
  }
}

const YEL = "#F4C430", CHAR = "#2B2B2D", PAPER = "#FAF8F2", DARK = "#ECE8DC";
// Light theme: dark text on cream. (A dark-themed email gets half-inverted by Gmail dark mode and ends up grey on grey.)
const TXT = "#2B2B2D", SUB = "#5c584f", ACC = "#8a6a00", LINE = "#d9d3c3";
const SERIF = "'Bodoni Moda',Didot,'Bodoni 72',Georgia,'Times New Roman',serif";
const SANS = "'Jost','Helvetica Neue',Helvetica,Arial,sans-serif";
const FONTS = "https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,wght@0,400;0,500;1,400;1,500&family=Jost:wght@300;400;500&display=swap";
const CAPS = `font-family:${SANS};font-size:11px;letter-spacing:3px;text-transform:uppercase;`;

function layout(env, preheader, inner) {
  const GUARD = `background:${CHAR};background-image:linear-gradient(${CHAR},${CHAR})`;
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><link href="${FONTS}" rel="stylesheet"><style>@import url(${FONTS});</style></head>
<body style="margin:0;padding:0;background:${DARK};font-family:${SANS};color:${TXT}">
<span style="display:none;max-height:0;overflow:hidden;mso-hide:all">${h(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${DARK}" style="background:${DARK}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${PAPER}" style="max-width:600px;background:${PAPER};border:1px solid ${YEL}">
<tr><td align="center" bgcolor="${CHAR}" style="${GUARD};padding:34px 20px 22px"><a href="${h(env.SITE_URL)}"><img src="${h(env.GALLERY_URL)}/email-logo.png" width="112" alt="LIORA Creative Studio" style="display:block;border:0;width:112px;height:auto"></a></td></tr>
${inner}
<tr><td align="center" style="padding:10px 28px 38px;${CAPS}color:${SUB};line-height:2">
LIORA Creative Studio<br><a href="${h(env.SITE_URL)}" style="color:${SUB};text-decoration:underline">lioracreativestudio.com</a></td></tr>
</table></td></tr></table></body></html>`;
}

const row = (html, pad = "0 36px") => `<tr><td style="padding:${pad}">${html}</td></tr>`;

function button(href, label, style = "solid") {
  const solid = style === "solid";
  const bg = solid ? YEL : "transparent", fg = solid ? CHAR : YEL;
  return `<a href="${h(href)}" style="display:inline-block;background:${bg};color:${fg};border:1px solid ${YEL};padding:15px 32px;text-decoration:none;${CAPS}font-weight:bold;letter-spacing:2.5px">${h(label)}</a>`;
}

const frame = (p, extra = "") => `<a href="${h(p.href)}"><img src="${h(p.src)}" alt="" width="100%" style="display:block;width:100%;height:auto;border:0${extra}"></a>`;
const FR = "padding:1px;background:#8a7222";

function justified(r, W, GAP) {
  const sum = r.reduce((n, p) => n + p.w / p.h, 0);
  const cells = r.map((p, i) => {
    const pct = (((p.w / p.h) / sum) * (W - GAP * (r.length - 1))) / W * 100;
    const spacer = i < r.length - 1 ? `<td width="${GAP}" style="width:${GAP}px;font-size:0;line-height:0">&nbsp;</td>` : "";
    return `<td width="${pct.toFixed(2)}%" valign="top" style="${FR}">${frame(p)}</td>${spacer}`;
  }).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 ${GAP}px"><tr>${cells}</tr></table>`;
}

// Editorial layout: one big photo beside two stacked ones (heights matched), then a justified row of any extras.
function photoRows(photos) {
  const W = 488, GAP = 8;
  if (photos.length < 3) return photos.length ? justified(photos, W, GAP) : "";
  const ar = (p) => p.w / p.h;
  let best = null;
  for (let i = 0; i < 3; i++) {
    const L = photos[i], [a, b] = photos.slice(0, 3).filter((_, j) => j !== i);
    const wR = ((W - GAP) / ar(L) - GAP) / (1 / ar(L) + 1 / ar(a) + 1 / ar(b));
    const share = wR / (W - GAP);
    const score = Math.abs(share - 0.4);
    if (share > 0.28 && share < 0.55 && (!best || score < best.score)) best = { L, a, b, wR, score };
  }
  const rest = photos.slice(3);
  const extra = rest.length >= 2 ? justified(rest.slice(0, 2), W, GAP) : "";
  if (!best) return justified(photos.slice(0, 3), W, GAP) + extra;
  const rp = best.wR / W * 100, lp = 100 - rp - GAP / W * 100;
  const right = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="${FR}">${frame(best.a)}</td></tr><tr><td height="${GAP}" style="height:${GAP}px;font-size:0;line-height:0">&nbsp;</td></tr><tr><td style="${FR}">${frame(best.b)}</td></tr></table>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 ${GAP}px"><tr><td width="${lp.toFixed(2)}%" valign="top" style="${FR}">${frame(best.L)}</td><td width="${GAP}" style="width:${GAP}px;font-size:0;line-height:0">&nbsp;</td><td width="${rp.toFixed(2)}%" valign="top">${right}</td></tr></table>` + extra;
}

function statsBlock(items) {
  const w = Math.floor(100 / items.length);
  const cells = items.map((s, i) => `<td align="center" width="${w}%" style="padding:6px 6px;${i ? "border-left:1px solid #d9d3c3;" : ""}"><div style="font-family:${SERIF};font-size:26px;color:${TXT};line-height:1.2">${h(s.big)}</div><div style="${CAPS}font-size:10px;color:${SUB};padding-top:4px">${h(s.small)}</div></td>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #d9d3c3;border-bottom:1px solid #d9d3c3;margin:6px 0 26px"><tr>${cells}</tr></table>`;
}

function reviewBlock(review) {
  if (!review || !review.link) return "";
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${YEL}"><tr><td style="padding:6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #6e5c1d" bgcolor="${DARK}"><tr><td align="center" style="padding:30px 22px 32px">
<div style="color:#d9a400;font-size:20px;letter-spacing:7px;padding-left:7px">&#9733;&#9733;&#9733;&#9733;&#9733;</div>
<div style="font-family:${SERIF};font-size:30px;color:${TXT};padding:10px 0 12px;line-height:1.15">Loved your <i style="color:${ACC}">photos?</i></div>
<div style="font-size:15px;line-height:1.65;color:${TXT};max-width:380px;padding-bottom:22px">A Google review is the <b style="color:${ACC};font-weight:500">biggest help</b> you can give a small studio like mine. It&rsquo;s how new clients find me and decide to book, and it only takes a minute.</div>
${button(review.link, (review.button || "Leave a Google review") + " ↗︎", "outline")}
</td></tr></table></td></tr></table>`, "6px 36px 22px");
}

function offerBlock(offer) {
  if (!offer || !offer.text) return "";
  const details = offer.details ? `<div style="font-size:14.5px;line-height:1.6;color:${CHAR};padding:0 0 20px;max-width:380px">${h(offer.details)}</div>` : `<div style="height:20px;line-height:20px">&nbsp;</div>`;
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${YEL}" style="background:${YEL}"><tr><td align="center" bgcolor="${YEL}" style="background:${YEL};padding:34px 24px 36px">
<div style="${CAPS}color:${CHAR};padding-bottom:10px;font-weight:bold">A thank-you from me</div>
<div style="font-family:${SERIF};font-size:34px;line-height:1.12;color:${CHAR};padding-bottom:12px">${h(offer.text)}</div>
${details}
<a href="${h(offer.link)}" style="display:inline-block;background:${CHAR};color:${YEL};padding:15px 32px;text-decoration:none;${CAPS}font-weight:bold;letter-spacing:2.5px">${h(offer.button || "Book your next shoot")}</a>
${offer.expires ? `<div style="font-size:12px;line-height:1.5;color:#4a3d05;padding-top:16px">Valid until ${h(fmtDate(offer.expires))}</div>` : ""}
</td></tr></table>`, "6px 36px 26px");
}

function greeting(name) { return name ? h(name) : "there"; }

export function timeLeft(expiresAt, now) {
  const left = Math.max(0, expiresAt - now);
  if (left <= 2 * DAY + 3600000) { const hrs = Math.max(1, Math.ceil(left / 3600000)); return hrs + (hrs === 1 ? " hour" : " hours"); }
  const d = Math.ceil(left / DAY);
  return d + (d === 1 ? " day" : " days");
}

export function readyEmail(env, meta, link, password, name) {
  const pw = password
    ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto 6px"><tr><td align="center" style="border:1px dashed ${YEL};padding:14px 28px"><div style="${CAPS}font-size:10px;color:${SUB};padding-bottom:4px">Gallery password</div><div style="font-family:Menlo,Consolas,monospace;font-size:21px;color:${ACC}">${h(password)}</div></td></tr></table>`
    : `<div style="font-size:14.5px;color:${SUB}">You&rsquo;ll need the gallery password, which I&rsquo;ve sent separately.</div>`;
  const html = layout(env, "Your photos are ready to view and download",
    row(`<div style="${CAPS}color:${ACC};text-align:center;padding:22px 0 10px">Your photos are ready</div>
<div style="font-family:${SERIF};font-size:38px;line-height:1.1;color:${TXT};text-align:center;padding-bottom:22px">${h(meta.title)}</div>
<div style="font-size:16px;line-height:1.7;color:${TXT}">Hi ${greeting(name)},<br><br>Your photos are ready! You can view them, mark your favourites with a heart, and download them in full resolution, one by one or all together as a ZIP.</div>`) +
    row(`<div style="text-align:center;padding:26px 0 22px">${button(link, "View my gallery")}</div><div style="text-align:center">${pw}</div>`) +
    row(`<div style="font-size:14.5px;line-height:1.7;color:${SUB};text-align:center;padding:18px 0 22px">Your gallery stays online until <b style="color:${TXT};font-weight:500">${h(fmtDate(meta.expiresAt))}</b>, after which it is permanently deleted, so please download your photos before then. I&rsquo;ll send you a reminder first.</div>`));
  const text = `Hi ${name || "there"},\n\nYour photos from ${meta.title} are ready: ${link}\n${password ? "Password: " + password + "\n" : "The gallery password was sent separately.\n"}\nYour gallery stays online until ${fmtDate(meta.expiresAt)}, after which it is permanently deleted, so please download your photos before then.\n\nLIORA Creative Studio`;
  return { subject: `Your photos are ready: ${meta.title}`, html, text };
}

// o: { review, offer, photos:[{src,href,w,h}], stats:{photos,favs}, name, now }
export function reminderEmail(env, meta, link, kind, o = {}) {
  const now = o.now || Date.now();
  const left = timeLeft(meta.expiresAt, now);
  const subject = kind === "d2"
    ? `Last chance: "${meta.title}" is deleted in ${left}`
    : `Reminder: "${meta.title}" is deleted in ${left}`;
  const stats = [];
  if (o.stats && o.stats.photos) stats.push({ big: String(o.stats.photos), small: o.stats.photos === 1 ? "photo" : "photos" });
  if (o.stats && o.stats.favs) stats.push({ big: String(o.stats.favs), small: o.stats.favs === 1 ? "favourite" : "favourites" });
  stats.push({ big: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" }).format(new Date(meta.expiresAt)), small: "deleted on" });
  const photos = o.photos && o.photos.length ? photoRows(o.photos) : "";
  const intro = kind === "d2"
    ? "This is your last reminder. Once the gallery is gone I can&rsquo;t get the photos back, so please download your favourites (or the whole ZIP) now."
    : "Just a heads up so nothing gets lost. Once the gallery is gone I can&rsquo;t get the photos back, so please download your favourites (or the whole ZIP) while you can.";
  const slug = left.replace(" ", "-");
  const hero = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${CHAR}" style="background:${CHAR};background-image:linear-gradient(${CHAR},${CHAR});margin:0 0 18px"><tr><td align="center" style="padding:16px 8px"><img src="${h(env.GALLERY_URL)}/email/time-${slug}.png" width="520" alt="Your photos will be deleted in ${h(left)}" style="display:block;width:100%;max-width:520px;height:auto;border:0;font-family:${SERIF};font-size:30px;line-height:1.2;color:#F4C430"></td></tr></table>`;
  const photoHead = photos ? `<div style="${CAPS}color:${ACC};text-align:center;padding:0 0 16px">${o.fromFavs ? "Some of your favourites" : "A peek at your gallery"}</div>` : "";
  const more = photos && o.stats && o.stats.photos > (o.photoCount || 0) ? `<div style="font-family:${SERIF};font-style:italic;font-size:16px;color:${SUB};text-align:center;padding:6px 0 4px">+ ${o.stats.photos - (o.photoCount || 0)} more waiting in your gallery</div>` : "";
  const html = layout(env, `Your gallery "${meta.title}" will be deleted in ${left}`,
    row(`<div style="${CAPS}color:${ACC};text-align:center;padding:22px 0 12px">Gallery reminder</div>
${hero}`) +
    row(`<div style="font-size:16px;line-height:1.7;font-weight:400;color:${TXT};text-align:center;padding-bottom:22px">Hi ${greeting(o.name)}, your gallery <b style="font-weight:500;color:${ACC}">${h(meta.title)}</b> will be permanently deleted on <b style="font-weight:500">${h(fmtDate(meta.expiresAt))}</b>.<br><br>${intro}</div>`) +
    row(statsBlock(stats)) +
    (photos ? row(photoHead + photos + more, "6px 36px 22px") : "") +
    row(`<div style="text-align:center;padding:10px 0 8px">${button(link, "Download my photos")}</div><div style="font-size:13.5px;line-height:1.6;color:${SUB};text-align:center;padding:16px 0 30px">You&rsquo;ll need the gallery password I sent you. If you&rsquo;ve lost it, just reply to this email.</div>`) +
    offerBlock(o.offer) +
    reviewBlock(o.review));
  const text = `Hi ${o.name || "there"},\n\nYour gallery "${meta.title}" will be permanently deleted in ${left} (${fmtDate(meta.expiresAt)}). Please download your photos now: ${link}\n\nYou'll need the gallery password I sent you; reply to this email if you've lost it.\n` +
    (o.offer && o.offer.text ? `\nA thank-you from me: ${o.offer.text}${o.offer.details ? ". " + o.offer.details : ""}${o.offer.expires ? " Valid until " + fmtDate(o.offer.expires) + "." : ""} ${o.offer.link}\n` : "") +
    (o.review && o.review.link ? `\nIf you loved your photos, a Google review is the biggest help to a small studio: ${o.review.link}\n` : "") +
    `\nLIORA Creative Studio`;
  return { subject, html, text };
}

/* ---------- photobook emails ---------- */
/* ---------- order emails: price offer + mockups ---------- */
const COVER_COL = { ivory: "#ebe5cf", white: "#ececec", greyvelvet: "#c4c4c4", greylinen: "#b5b8b3", pink: "#dccfd3", blue: "#8fbfd4", beige: "#b3a698", spruce: "#1d4a36", graphite: "#45464a" };

// The client's price, shown clearly.
function priceBlock(total, list, what) {
  if (!total) return "";
  const was = "";
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${YEL}"><tr><td align="center" style="padding:26px 20px 24px">
<div style="${CAPS}color:${ACC};padding-bottom:8px">Your price</div>
<div style="font-family:${SERIF};font-size:52px;line-height:1;color:${TXT}">${h(gbp(total))}</div>
${was}
<div style="font-size:14px;line-height:1.6;color:${SUB};padding-top:12px">${h(what)} &middot; free UK delivery</div>
</td></tr></table>`, "6px 36px 24px");
}

function stepsBlock(steps) {
  const cells = steps.map((s, i) => `<tr><td width="34" valign="top" style="padding:7px 0;font-family:${SERIF};font-size:24px;color:${ACC};line-height:1.2">${i + 1}</td><td valign="top" style="padding:9px 0;font-size:15px;line-height:1.6;color:${TXT}">${s}</td></tr>`).join("");
  return row(`<div style="${CAPS}color:${ACC};text-align:center;padding:4px 0 10px">What happens next</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cells}</table>`, "6px 36px 24px");
}

// A cropped photo that survives Gmail/Apple Mail/Outlook: a fixed-size box with overflow hidden and the <img> sized and offset
// inside it (no CSS background shorthand, no object-fit, no position, all of which some mail apps drop). Outlook desktop gets a plain image.
function cropImg(p, W, H, px, py, z) {
  const pw = p.w || 3, ph = p.h || 2, k = Math.max(W / pw, H / ph) * (z || 1);
  const iw = Math.round(pw * k), ih = Math.round(ph * k);
  const l = -Math.round((iw - W) * (px == null ? 50 : px) / 100), t = -Math.round((ih - H) * (py == null ? 50 : py) / 100);
  return `<!--[if mso]><img src="${h(p.src)}" width="${W}" alt="" style="display:block;width:${W}px;height:auto;border:0"><![endif]--><!--[if !mso]><!--><div style="width:${W}px;height:${H}px;overflow:hidden;background:#222;font-size:0;line-height:0"><img src="${h(p.src)}" alt="" width="${iw}" height="${ih}" style="display:block;border:0;width:${iw}px;height:${ih}px;max-width:none;margin:${t}px 0 0 ${l}px"></div><!--<![endif]-->`;
}

// Book mockup from the client's own design: cover on a spine, then a cream page spread. m: { cover, color, style, title, size, pages:[{src,w,h}] }
function bookMockBlock(m) {
  if (!m) return "";
  const d = bookDims(m.size), W = 260, ratio = d.h / d.w;
  const col = m.style === "ink" ? "#1d1d1f" : (COVER_COL[m.color] || COVER_COL.ivory);
  const ink = m.style === "ink" || m.color === "spruce" || m.color === "graphite";
  const spine = `<td width="12" style="width:12px;background:#111;background-image:linear-gradient(90deg,#000,#2b2b2d);font-size:0;line-height:0">&nbsp;</td>`;
  let face;
  if (m.cover && m.style === "photo") { const fw = W - 12, fh = Math.round(fw * ratio), ps = m.pos || {}; face = `<td style="padding:0;background:#222">${cropImg(m.cover, fw, fh, ps.x, ps.y, ps.z)}</td>`; }
  else if (m.cover && m.style === "square") { const fw = W - 12, fh = Math.round(fw * ratio), sd = Math.round(Math.min(fw, fh) * 0.7), ps = m.pos || {}; face = `<td align="center" valign="middle" height="${fh}" style="background:${col};padding:0"><table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto"><tr><td>${cropImg(m.cover, sd, sd, ps.x, ps.y, ps.z)}</td></tr></table></td>`; }
  else if (m.cover && m.style !== "type") { const fw = W - 26, fh = Math.round(fw * ratio), ps = m.pos || {}; face = `<td style="padding:7px;background:${col}">${cropImg(m.cover, fw, fh, ps.x, ps.y, ps.z)}</td>`; }
  else face = `<td align="center" valign="middle" height="${Math.round((W - 12) * ratio)}" style="background:${col};padding:20px;font-family:${SERIF};font-size:26px;line-height:1.15;color:${m.style === "ink" ? YEL : ink ? PAPER : CHAR}">${h(m.title || "")}</td>`;
  const cover = `<table role="presentation" align="center" width="${W}" cellpadding="0" cellspacing="0" style="margin:0 auto;box-shadow:0 14px 30px rgba(0,0,0,.5)"><tr>${spine}${face}</tr></table>`;
  let spread = "";
  const pg = (m.pages || []).slice(0, 4);
  if (pg.length >= 2) {
    const half = (p) => `<td width="49%" valign="middle" style="padding:12px 12px"><img src="${h(p.src)}" alt="" width="100%" style="display:block;width:100%;height:auto;border:0"></td>`;
    const gut = `<td width="2%" style="background:#d6cfb6;background-image:linear-gradient(90deg,#e9e3cc,#c9c1a4,#e9e3cc);font-size:0;line-height:0">&nbsp;</td>`;
    spread = pg.length >= 4
      ? [pg.slice(0, 2), pg.slice(2, 4)].map((r) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f3efe2" style="background:#f3efe2;margin:0 0 8px"><tr>${half(r[0])}${gut}${half(r[1])}</tr></table>`).join("")
      : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f3efe2" style="background:#f3efe2"><tr>${half(pg[0])}${gut}${half(pg[1])}</tr></table>`;
  }
  const title = m.title ? `<div style="font-family:${SERIF};font-style:italic;font-size:18px;color:${SUB};text-align:center;padding:16px 0 4px">${h(m.title)}</div>` : "";
  return row(`<div style="${CAPS}color:${ACC};text-align:center;padding:4px 0 18px">Your design</div>${cover}${title}${spread ? `<div style="height:22px;line-height:22px">&nbsp;</div>${spread}` : ""}`, "6px 36px 24px");
}

// Canvas mockup: each canvas shown as a photo with canvas depth on its edges, with its size and price.
function canvasMockBlock(order, items) {
  if (!items || !items.length) return "";
  const cards = items.slice(0, 4).map((it) => {
    const wpx = it.portrait ? 220 : 280, hpx = Math.round(wpx * (it.ratio || 0.75));
    return `<tr><td align="center" style="padding:0 0 22px"><table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto;width:${wpx}px;max-width:100%;box-shadow:12px 14px 22px rgba(0,0,0,.5)"><tr><td style="padding:0;background:#fff;border-right:6px solid #d9d4c6;border-bottom:6px solid #bdb7a6">${cropImg(it.p, wpx, hpx, it.px, it.py, (it.z || 100) / 100)}</td></tr></table>
<div style="${CAPS}font-size:10px;color:${SUB};padding-top:14px">${h(it.label)} &middot; <span style="color:${TXT}">${h(gbp(it.price))}</span></div></td></tr>`;
  }).join("");
  const more = items.length > 4 ? `<div style="font-family:${SERIF};font-style:italic;font-size:16px;color:${SUB};text-align:center;padding:0 0 8px">+ ${items.length - 4} more</div>` : "";
  return row(`<div style="${CAPS}color:${ACC};text-align:center;padding:4px 0 18px">Your ${items.length === 1 ? "canvas" : "canvases"}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${cards}</table>${more}`, "6px 36px 10px");
}


const SIZES = { sq20: "Square 20 × 20 cm", sq30: "Square 30 × 30 cm", a4p: "A4 Portrait", a4l: "A4 Landscape", a5l: "A5 Landscape", square: "Square 20 × 20 cm", portrait: "A4 Portrait", landscape: "A4 Landscape" };
export const bookSizeLabel = (s) => SIZES[s] || SIZES.sq30;

function bookFacts(order) {
  const b = order.book;
  return `${b.spreads.length * 2} pages · ${order.photosUsed} photos · ${bookSizeLabel(b.size)} · ${b.finish === "matte" ? "matte" : b.finish === "fabric" ? "fabric" : "glossy"} cover`;
}

const addrLines = (o) => (o.addr ? [o.name, o.addr.l1, o.addr.l2, o.addr.city, o.addr.pc].filter(Boolean) : []);
const addrHtml = (o) => (o.addr ? `<div style="margin-top:18px;padding:14px 16px;border:1px solid #d9d3c3;font-size:15px;line-height:1.6;color:${TXT}"><span style="${CAPS}font-size:10px;color:${SUB}">Deliver to</span><br>${addrLines(o).map(h).join("<br>")}</div>` : "");
export function bookOwnerEmail(env, meta, order, adminLink) {
  const html = layout(env, `New photobook request from ${order.name || meta.client || "a client"}`,
    row(`<div style="${CAPS}color:${ACC};text-align:center;padding:22px 0 10px">New photobook request</div>
<div style="font-family:${SERIF};font-size:34px;line-height:1.12;color:${TXT};text-align:center;padding-bottom:18px">${h(order.book.cover.title || meta.title)}</div>
<div style="font-size:16px;line-height:1.7;color:${TXT};text-align:center"><b style="font-weight:500">${h(order.name || meta.client || "A client")}</b> (${h(order.email)}) has designed a photobook from <b style="font-weight:500">${h(meta.title)}</b>.<br>${h(bookFacts(order))}${order.emptySlots ? `<br><span style="color:${ACC}">${order.emptySlots} photo spot${order.emptySlots === 1 ? "" : "s"} left empty</span>` : ""}</div>
${addrHtml(order)}${order.notes ? `<div style="margin-top:18px;padding:14px 16px;border:1px solid #d9d3c3;font-size:15px;line-height:1.6;color:${TXT}"><span style="${CAPS}font-size:10px;color:${SUB}">Their note</span><br>${h(order.notes)}</div>` : ""}`) +
    row(`<div style="text-align:center;padding:26px 0 34px">${button(adminLink, "Open the order")}</div>`));
  const text = `New photobook request from ${order.name || meta.client} (${order.email}) for "${meta.title}".\n${bookFacts(order)}\n${order.addr ? "Deliver to:\n" + addrLines(order).join("\n") + "\n" : ""}${order.notes ? "Note: " + order.notes + "\n" : ""}\nOpen it: ${adminLink}`;
  return { subject: `Photobook request: ${meta.title}`, html, text };
}

export function bookReceivedEmail(env, meta, order, name, o = {}) {
  const title = order.book.cover.title || meta.title;
  const price = o.price;
  const html = layout(env, "I've got your photobook design",
    row(`<div style="${CAPS}color:${ACC};text-align:center;padding:22px 0 10px">Photobook request received</div>
<div style="font-family:${SERIF};font-size:36px;line-height:1.12;color:${TXT};text-align:center;padding-bottom:20px">${h(title)}</div>
<div style="font-size:16px;line-height:1.7;font-weight:400;color:${TXT};text-align:center;padding-bottom:22px">Hi ${greeting(name)}, thank you! I&rsquo;ve received your photobook design and I&rsquo;m excited to see it printed.</div>`) +
    bookMockBlock(o.mock) +
    row(statsBlock([{ big: String(order.book.spreads.length * 2), small: "pages" }, { big: String(order.photosUsed), small: order.photosUsed === 1 ? "photo" : "photos" }, { big: bookSizeLabel(order.book.size).replace(/ \(.*/, "").replace("Square ", "").replace(" cm", ""), small: "size" }]), "6px 36px 0") +
    priceBlock(price && price.total, price && price.list, "Your photobook") +
    stepsBlock([
      "I look over your design and make sure everything prints beautifully.",
      "I send you an invoice. <b style=\"color:" + ACC + ";font-weight:500\">Nothing is charged until then.</b>",
      "Once it&rsquo;s paid, I order your book and it&rsquo;s delivered to your door."
    ]) +
    offerBlock(o.offer) +
    row(`<div style="font-size:14.5px;line-height:1.7;color:${SUB};text-align:center;padding:0 0 30px">If you&rsquo;d like to change anything first, just reply to this email.</div>`));
  const text = `Hi ${name || "there"},\n\nThank you! I've received your photobook design (${bookFacts(order)}).\n${price ? `\nYour price: ${gbp(price.total)} with free UK delivery.\n` : ""}\nNext: I'll look over your design, send you an invoice (nothing is charged until then), and order your book once it's paid.\n\nReply to this email if you'd like to change anything.\n${o.offer && o.offer.text ? `\nA thank-you from me: ${o.offer.text}${o.offer.details ? ". " + o.offer.details : ""}${o.offer.expires ? " Valid until " + fmtDate(o.offer.expires) + "." : ""} ${o.offer.link}\n` : ""}\nLIORA Creative Studio`;
  return { subject: `Your photobook request: ${meta.title}`, html, text };
}

export function bookPayEmail(env, meta, order, link, note, name, o = {}) {
  const title = order.book.cover.title || meta.title;
  const price = o.price;
  const html = layout(env, "Your photobook invoice",
    row(`<div style="${CAPS}color:${ACC};text-align:center;padding:22px 0 10px">Your photobook is ready to order</div>
<div style="font-family:${SERIF};font-size:36px;line-height:1.12;color:${TXT};text-align:center;padding-bottom:20px">${h(title)}</div>
<div style="font-size:16px;line-height:1.7;font-weight:400;color:${TXT};text-align:center;padding-bottom:22px">Hi ${greeting(name)}, your design looks lovely. Here&rsquo;s the invoice for your photobook (${h(bookFacts(order))}).${note ? `<br><br>${h(note)}` : ""}</div>`) +
    bookMockBlock(o.mock) +
    priceBlock(price && price.total, price && price.list, "Your photobook") +
    row(`<div style="text-align:center;padding:4px 0 14px">${button(link, "View invoice")}</div><div style="font-size:14px;line-height:1.7;color:${SUB};text-align:center;padding:12px 0 30px">Once payment comes through I&rsquo;ll send your book to print and let you know when it&rsquo;s on its way.</div>`) +
    offerBlock(o.offer) + row(`<div style="height:14px;line-height:14px">&nbsp;</div>`));
  const text = `Hi ${name || "there"},\n\nYour photobook design looks lovely. Here's your invoice (${bookFacts(order)}):\n${link}\n${price ? `\nYour price: ${gbp(price.total)} with free UK delivery.\n` : ""}${note ? "\n" + note + "\n" : ""}\nOnce payment comes through I'll send it to print.\n${o.offer && o.offer.text ? `\nA thank-you from me: ${o.offer.text}${o.offer.details ? ". " + o.offer.details : ""}${o.offer.expires ? " Valid until " + fmtDate(o.offer.expires) + "." : ""} ${o.offer.link}\n` : ""}\nLIORA Creative Studio`;
  return { subject: `Your photobook invoice: ${meta.title}`, html, text };
}

/* ---------- canvas emails ---------- */
const gbp = (n) => "£" + Number(n).toFixed(2);
function canvasLines(order) {
  return order.items.map((it, i) => `${canvasLabel(it)} — ${gbp(order.lines[i])}`);
}
function canvasListHtml(order) {
  return canvasLines(order).map((l) => `<div style="padding:3px 0">${h(l)}</div>`).join("") +
    `<div style="padding-top:8px;border-top:1px solid #d9d3c3;margin-top:8px"><b style="font-weight:500">Total ${h(gbp(order.total))}</b> incl. free UK delivery</div>`;
}
const canvasCount = (o) => `${o.items.length} canvas${o.items.length === 1 ? "" : "es"}`;

export function canvasOwnerEmail(env, meta, order, adminLink) {
  const html = layout(env, `New canvas request from ${order.name || meta.client || "a client"}`,
    row(`<div style="${CAPS}color:${ACC};text-align:center;padding:22px 0 10px">New canvas request</div>
<div style="font-size:16px;line-height:1.7;color:${TXT};text-align:center;padding-bottom:14px"><b style="font-weight:500">${h(order.name || meta.client || "A client")}</b> (${h(order.email)}) has chosen ${h(canvasCount(order))} from <b style="font-weight:500">${h(meta.title)}</b>.</div>
<div style="font-size:15px;line-height:1.6;color:${TXT};text-align:center">${canvasListHtml(order)}<div style="color:${SUB};font-size:13px;padding-top:8px">Your cost about ${h(gbp(order.cost))} (Groupon + logo removal + shipping)</div></div>
${addrHtml(order)}${order.notes ? `<div style="margin-top:18px;padding:14px 16px;border:1px solid #d9d3c3;font-size:15px;line-height:1.6;color:${TXT}"><span style="${CAPS}font-size:10px;color:${SUB}">Their note</span><br>${h(order.notes)}</div>` : ""}`) +
    row(`<div style="text-align:center;padding:26px 0 34px">${button(adminLink, "Open the order")}</div>`));
  const text = `New canvas request from ${order.name || meta.client} (${order.email}) for "${meta.title}".\n${canvasLines(order).join("\n")}\nTotal ${gbp(order.total)} (your cost about ${gbp(order.cost)})\n${order.addr ? "Deliver to:\n" + addrLines(order).join("\n") + "\n" : ""}${order.notes ? "Note: " + order.notes + "\n" : ""}\nOpen it: ${adminLink}`;
  return { subject: `Canvas request: ${meta.title}`, html, text };
}

export function canvasReceivedEmail(env, meta, order, name, o = {}) {
  const html = layout(env, "I've got your canvas request",
    row(`<div style="${CAPS}color:${ACC};text-align:center;padding:22px 0 10px">Canvas request received</div>
<div style="font-family:${SERIF};font-size:36px;line-height:1.12;color:${TXT};text-align:center;padding-bottom:20px">${h(canvasCount(order))}, <i style="color:${ACC}">on the way</i></div>
<div style="font-size:16px;line-height:1.7;font-weight:400;color:${TXT};text-align:center;padding-bottom:22px">Hi ${greeting(name)}, thank you! I&rsquo;ve received your canvas request.</div>`) +
    canvasMockBlock(order, o.items) +
    priceBlock(order.total, 0, canvasCount(order).replace(/^1 canvas$/, "Your canvas")) +
    stepsBlock([
      "I check the crop looks right for each size.",
      "I send you an invoice. <b style=\"color:" + ACC + ";font-weight:500\">Nothing is charged until then.</b>",
      "Once it&rsquo;s paid, I order your canvas and it&rsquo;s delivered to your door."
    ]) +
    offerBlock(o.offer) +
    row(`<div style="font-size:14.5px;line-height:1.7;color:${SUB};text-align:center;padding:0 0 30px">If you&rsquo;d like to change anything first, just reply to this email.</div>`));
  const text = `Hi ${name || "there"},\n\nThank you! I've received your canvas request:\n${canvasLines(order).join("\n")}\nTotal ${gbp(order.total)} incl. free UK delivery.\n\nNext: I'll check the crops, send you an invoice (nothing is charged until then), and order your canvas once it's paid.\n${o.offer && o.offer.text ? `\nA thank-you from me: ${o.offer.text}${o.offer.details ? ". " + o.offer.details : ""}${o.offer.expires ? " Valid until " + fmtDate(o.offer.expires) + "." : ""} ${o.offer.link}\n` : ""}\nLIORA Creative Studio`;
  return { subject: `Your canvas request: ${meta.title}`, html, text };
}

export function canvasPayEmail(env, meta, order, link, note, name, o = {}) {
  const html = layout(env, "Your canvas invoice",
    row(`<div style="${CAPS}color:${ACC};text-align:center;padding:22px 0 10px">Your canvas is ready to order</div>
<div style="font-size:16px;line-height:1.7;font-weight:400;color:${TXT};text-align:center;padding-bottom:22px">Hi ${greeting(name)}, here&rsquo;s your invoice for your ${h(canvasCount(order))}.${note ? `<br><br>${h(note)}` : ""}</div>`) +
    canvasMockBlock(order, o.items) +
    priceBlock(order.total, 0, canvasCount(order).replace(/^1 canvas$/, "Your canvas")) +
    row(`<div style="text-align:center;padding:4px 0 14px">${button(link, "View invoice")}</div><div style="font-size:14px;line-height:1.7;color:${SUB};text-align:center;padding:12px 0 30px">Once payment comes through I&rsquo;ll order your canvas and let you know when it&rsquo;s on its way.</div>`) +
    offerBlock(o.offer) + row(`<div style="height:14px;line-height:14px">&nbsp;</div>`));
  const text = `Hi ${name || "there"},\n\nHere's your invoice for your ${canvasCount(order)}:\n${canvasLines(order).join("\n")}\nTotal ${gbp(order.total)}\n${link}\n${note ? "\n" + note + "\n" : ""}\nOnce payment comes through I'll order it.\n${o.offer && o.offer.text ? `\nA thank-you from me: ${o.offer.text}${o.offer.details ? ". " + o.offer.details : ""}${o.offer.expires ? " Valid until " + fmtDate(o.offer.expires) + "." : ""} ${o.offer.link}\n` : ""}\nLIORA Creative Studio`;
  return { subject: `Your canvas invoice: ${meta.title}`, html, text };
}
