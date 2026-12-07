import { canvasLabel, CANVAS_BY_ID } from "./canvas.js";
// Email sending (Resend) and the LIORA-branded email templates (dark, to match the gallery)

import { escapeHtml as h, fmtDate, rid, DAY } from "./util.js";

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

const YEL = "#F4C430", CHAR = "#2B2B2D", PAPER = "#FAF8F2", MUTE = "#d8d5cc", DARK = "#1d1d1f";
const SERIF = "'Bodoni Moda',Didot,'Bodoni 72',Georgia,'Times New Roman',serif";
const SANS = "'Jost','Helvetica Neue',Helvetica,Arial,sans-serif";
const FONTS = "https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,wght@0,400;0,500;1,400;1,500&family=Jost:wght@300;400;500&display=swap";
const CAPS = `font-family:${SANS};font-size:11px;letter-spacing:3px;text-transform:uppercase;`;

function layout(env, preheader, inner) {
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><link href="${FONTS}" rel="stylesheet"><style>@import url(${FONTS});</style></head>
<body style="margin:0;padding:0;background:${DARK};font-family:${SANS};color:${PAPER}">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${h(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${DARK}" style="background:${DARK}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${CHAR}" background="${h(env.GALLERY_URL)}/email-grain.jpg" style="max-width:600px;background:${CHAR} url(${h(env.GALLERY_URL)}/email-grain.jpg);border:1px solid ${YEL}">
<tr><td align="center" style="padding:40px 20px 6px"><a href="${h(env.SITE_URL)}"><img src="${h(env.GALLERY_URL)}/email-logo.png" width="112" alt="LIORA Creative Studio" style="display:block;border:0;width:112px;height:auto"></a></td></tr>
${inner}
<tr><td align="center" style="padding:10px 28px 38px;${CAPS}color:${MUTE};line-height:2">
LIORA Creative Studio<br><a href="${h(env.SITE_URL)}" style="color:${MUTE};text-decoration:underline">lioracreativestudio.com</a></td></tr>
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
  const cells = items.map((s, i) => `<td align="center" width="${w}%" style="padding:6px 6px;${i ? "border-left:1px solid #4a4a4d;" : ""}"><div style="font-family:${SERIF};font-size:26px;color:${PAPER};line-height:1.2">${h(s.big)}</div><div style="${CAPS}font-size:10px;color:${MUTE};padding-top:4px">${h(s.small)}</div></td>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #4a4a4d;border-bottom:1px solid #4a4a4d;margin:6px 0 26px"><tr>${cells}</tr></table>`;
}

function reviewBlock(review) {
  if (!review || !review.link) return "";
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${YEL}"><tr><td style="padding:6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #6e5c1d" bgcolor="${DARK}"><tr><td align="center" style="padding:30px 22px 32px">
<div style="color:${YEL};font-size:20px;letter-spacing:7px;padding-left:7px">&#9733;&#9733;&#9733;&#9733;&#9733;</div>
<div style="font-family:${SERIF};font-size:30px;color:${PAPER};padding:10px 0 12px;line-height:1.15">Loved your <i style="color:${YEL}">photos?</i></div>
<div style="font-size:15px;line-height:1.65;color:${PAPER};max-width:380px;padding-bottom:22px">A Google review is the <b style="color:${YEL};font-weight:500">biggest help</b> you can give a small studio like mine. It&rsquo;s how new clients find me and decide to book, and it only takes a minute.</div>
${button(review.link, (review.button || "Leave a Google review") + " ↗︎", "outline")}
</td></tr></table></td></tr></table>`, "6px 36px 22px");
}

function offerBlock(offer) {
  if (!offer || !offer.text) return "";
  const details = offer.details ? `<div style="font-size:14.5px;line-height:1.6;color:${CHAR};padding:0 0 20px;max-width:380px">${h(offer.details)}</div>` : `<div style="height:20px;line-height:20px">&nbsp;</div>`;
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${YEL}" style="background:${YEL}"><tr><td align="center" style="padding:34px 24px 36px">
<div style="${CAPS}color:${CHAR};padding-bottom:10px;font-weight:bold">A thank-you from me</div>
<div style="font-family:${SERIF};font-size:34px;line-height:1.12;color:${CHAR};padding-bottom:12px">${h(offer.text)}</div>
${details}
<a href="${h(offer.link)}" style="display:inline-block;background:${CHAR};color:${YEL};padding:15px 32px;text-decoration:none;${CAPS}font-weight:bold;letter-spacing:2.5px">${h(offer.button || "Book your next shoot")}</a>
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
    ? `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto 6px"><tr><td align="center" style="border:1px dashed ${YEL};padding:14px 28px"><div style="${CAPS}font-size:10px;color:${MUTE};padding-bottom:4px">Gallery password</div><div style="font-family:Menlo,Consolas,monospace;font-size:21px;color:${YEL}">${h(password)}</div></td></tr></table>`
    : `<div style="font-size:14.5px;color:${MUTE}">You&rsquo;ll need the gallery password, which I&rsquo;ve sent separately.</div>`;
  const html = layout(env, "Your photos are ready to view and download",
    row(`<div style="${CAPS}color:${YEL};text-align:center;padding:22px 0 10px">Your photos are ready</div>
<div style="font-family:${SERIF};font-size:38px;line-height:1.1;color:${PAPER};text-align:center;padding-bottom:22px">${h(meta.title)}</div>
<div style="font-size:16px;line-height:1.7;color:${PAPER}">Hi ${greeting(name)},<br><br>Your photos are ready! You can view them, mark your favourites with a heart, and download them in full resolution, one by one or all together as a ZIP.</div>`) +
    row(`<div style="text-align:center;padding:26px 0 22px">${button(link, "View my gallery")}</div><div style="text-align:center">${pw}</div>`) +
    row(`<div style="font-size:14.5px;line-height:1.7;color:${MUTE};text-align:center;padding:18px 0 22px">Your gallery stays online until <b style="color:${PAPER};font-weight:500">${h(fmtDate(meta.expiresAt))}</b>, after which it is permanently deleted, so please download your photos before then. I&rsquo;ll send you a reminder first.</div>`));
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
  const hero = `<div align="center" style="padding:0 0 18px"><img src="${h(env.GALLERY_URL)}/email/time-${slug}.png" width="520" alt="Your photos will be deleted in ${h(left)}" style="display:block;width:100%;max-width:520px;height:auto;border:0;font-family:${SERIF};font-size:30px;line-height:1.2;color:${YEL}"></div>`;
  const photoHead = photos ? `<div style="${CAPS}color:${YEL};text-align:center;padding:0 0 16px">${o.fromFavs ? "Some of your favourites" : "A peek at your gallery"}</div>` : "";
  const more = photos && o.stats && o.stats.photos > (o.photoCount || 0) ? `<div style="font-family:${SERIF};font-style:italic;font-size:16px;color:${MUTE};text-align:center;padding:6px 0 4px">+ ${o.stats.photos - (o.photoCount || 0)} more waiting in your gallery</div>` : "";
  const html = layout(env, `Your gallery "${meta.title}" will be deleted in ${left}`,
    row(`<div style="${CAPS}color:${YEL};text-align:center;padding:22px 0 12px">Gallery reminder</div>
${hero}`) +
    row(`<div style="font-size:16px;line-height:1.7;font-weight:400;color:${PAPER};text-align:center;padding-bottom:22px">Hi ${greeting(o.name)}, your gallery <b style="font-weight:500;color:${YEL}">${h(meta.title)}</b> will be permanently deleted on <b style="font-weight:500">${h(fmtDate(meta.expiresAt))}</b>.<br><br>${intro}</div>`) +
    row(statsBlock(stats)) +
    (photos ? row(photoHead + photos + more, "6px 36px 22px") : "") +
    row(`<div style="text-align:center;padding:10px 0 8px">${button(link, "Download my photos")}</div><div style="font-size:13.5px;line-height:1.6;color:${MUTE};text-align:center;padding:16px 0 30px">You&rsquo;ll need the gallery password I sent you. If you&rsquo;ve lost it, just reply to this email.</div>`) +
    offerBlock(o.offer) +
    reviewBlock(o.review));
  const text = `Hi ${o.name || "there"},\n\nYour gallery "${meta.title}" will be permanently deleted in ${left} (${fmtDate(meta.expiresAt)}). Please download your photos now: ${link}\n\nYou'll need the gallery password I sent you; reply to this email if you've lost it.\n` +
    (o.offer && o.offer.text ? `\nA thank-you from me: ${o.offer.text}${o.offer.details ? ". " + o.offer.details : ""} ${o.offer.link}\n` : "") +
    (o.review && o.review.link ? `\nIf you loved your photos, a Google review is the biggest help to a small studio: ${o.review.link}\n` : "") +
    `\nLIORA Creative Studio`;
  return { subject, html, text };
}

/* ---------- photobook emails ---------- */
const SIZES = { sq20: "Square 20 × 20 cm", sq30: "Square 30 × 30 cm", a4p: "A4 Portrait", a4l: "A4 Landscape", a5l: "A5 Landscape", square: "Square 20 × 20 cm", portrait: "A4 Portrait", landscape: "A4 Landscape" };
export const bookSizeLabel = (s) => SIZES[s] || SIZES.sq30;

function bookFacts(order) {
  const b = order.book;
  return `${b.spreads.length * 2} pages · ${order.photosUsed} photos · ${bookSizeLabel(b.size)} · ${b.finish === "matte" ? "matte" : b.finish === "fabric" ? "fabric" : "glossy"} cover`;
}

export function bookOwnerEmail(env, meta, order, adminLink) {
  const html = layout(env, `New photobook request from ${order.name || meta.client || "a client"}`,
    row(`<div style="${CAPS}color:${YEL};text-align:center;padding:22px 0 10px">New photobook request</div>
<div style="font-family:${SERIF};font-size:34px;line-height:1.12;color:${PAPER};text-align:center;padding-bottom:18px">${h(order.book.cover.title || meta.title)}</div>
<div style="font-size:16px;line-height:1.7;color:${PAPER};text-align:center"><b style="font-weight:500">${h(order.name || meta.client || "A client")}</b> (${h(order.email)}) has designed a photobook from <b style="font-weight:500">${h(meta.title)}</b>.<br>${h(bookFacts(order))}${order.emptySlots ? `<br><span style="color:${YEL}">${order.emptySlots} photo spot${order.emptySlots === 1 ? "" : "s"} left empty</span>` : ""}</div>
${order.notes ? `<div style="margin-top:18px;padding:14px 16px;border:1px solid #4a4a4d;font-size:15px;line-height:1.6;color:${PAPER}"><span style="${CAPS}font-size:10px;color:${MUTE}">Their note</span><br>${h(order.notes)}</div>` : ""}`) +
    row(`<div style="text-align:center;padding:26px 0 34px">${button(adminLink, "Open the order")}</div>`));
  const text = `New photobook request from ${order.name || meta.client} (${order.email}) for "${meta.title}".\n${bookFacts(order)}\n${order.notes ? "Note: " + order.notes + "\n" : ""}\nOpen it: ${adminLink}`;
  return { subject: `Photobook request: ${meta.title}`, html, text };
}

export function bookReceivedEmail(env, meta, order, name) {
  const html = layout(env, "I've got your photobook design",
    row(`<div style="${CAPS}color:${YEL};text-align:center;padding:22px 0 10px">Photobook request received</div>
<div style="font-family:${SERIF};font-size:36px;line-height:1.12;color:${PAPER};text-align:center;padding-bottom:20px">${h(order.book.cover.title || meta.title)}</div>
<div style="font-size:16px;line-height:1.7;font-weight:400;color:${PAPER}">Hi ${greeting(name)},<br><br>Thank you! I&rsquo;ve received your photobook design (${h(bookFacts(order))}). I&rsquo;ll look it over, make sure everything prints beautifully, and send you an invoice with a payment link shortly. Nothing is charged until then.<br><br>If you&rsquo;d like to change anything first, just reply to this email.</div>`) +
    row(`<div style="height:30px;line-height:30px">&nbsp;</div>`));
  const text = `Hi ${name || "there"},\n\nThank you! I've received your photobook design (${bookFacts(order)}). I'll look it over and send you an invoice with a payment link shortly. Nothing is charged until then.\n\nReply to this email if you'd like to change anything.\n\nLIORA Creative Studio`;
  return { subject: `Your photobook request: ${meta.title}`, html, text };
}

export function bookPayEmail(env, meta, order, link, note, name) {
  const html = layout(env, "Your photobook invoice",
    row(`<div style="${CAPS}color:${YEL};text-align:center;padding:22px 0 10px">Your photobook is ready to order</div>
<div style="font-family:${SERIF};font-size:36px;line-height:1.12;color:${PAPER};text-align:center;padding-bottom:20px">${h(order.book.cover.title || meta.title)}</div>
<div style="font-size:16px;line-height:1.7;font-weight:400;color:${PAPER}">Hi ${greeting(name)},<br><br>Your design looks lovely. Here&rsquo;s the secure payment link for your photobook (${h(bookFacts(order))}).${note ? `<br><br>${h(note)}` : ""}<br><br>Once payment comes through I&rsquo;ll send it off to print and let you know when to expect it.</div>`) +
    row(`<div style="text-align:center;padding:26px 0 34px">${button(link, "Pay securely")}</div>`));
  const text = `Hi ${name || "there"},\n\nYour photobook design looks lovely. Here's the secure payment link (${bookFacts(order)}):\n${link}\n${note ? "\n" + note + "\n" : ""}\nOnce payment comes through I'll send it to print.\n\nLIORA Creative Studio`;
  return { subject: `Your photobook invoice: ${meta.title}`, html, text };
}

/* ---------- canvas emails ---------- */
const gbp = (n) => "£" + Number(n).toFixed(2);
function canvasLines(order) {
  return order.items.map((it, i) => `${canvasLabel(it)} — ${gbp(order.lines[i])}`);
}
function canvasListHtml(order) {
  return canvasLines(order).map((l) => `<div style="padding:3px 0">${h(l)}</div>`).join("") +
    `<div style="padding-top:8px;border-top:1px solid #4a4a4d;margin-top:8px"><b style="font-weight:500">Total ${h(gbp(order.total))}</b> incl. free UK delivery</div>`;
}
const canvasCount = (o) => `${o.items.length} canvas${o.items.length === 1 ? "" : "es"}`;

export function canvasOwnerEmail(env, meta, order, adminLink) {
  const html = layout(env, `New canvas request from ${order.name || meta.client || "a client"}`,
    row(`<div style="${CAPS}color:${YEL};text-align:center;padding:22px 0 10px">New canvas request</div>
<div style="font-size:16px;line-height:1.7;color:${PAPER};text-align:center;padding-bottom:14px"><b style="font-weight:500">${h(order.name || meta.client || "A client")}</b> (${h(order.email)}) has chosen ${h(canvasCount(order))} from <b style="font-weight:500">${h(meta.title)}</b>.</div>
<div style="font-size:15px;line-height:1.6;color:${PAPER};text-align:center">${canvasListHtml(order)}<div style="color:${MUTE};font-size:13px;padding-top:8px">Your cost about ${h(gbp(order.cost))} (Groupon + logo removal + shipping)</div></div>
${order.notes ? `<div style="margin-top:18px;padding:14px 16px;border:1px solid #4a4a4d;font-size:15px;line-height:1.6;color:${PAPER}"><span style="${CAPS}font-size:10px;color:${MUTE}">Their note</span><br>${h(order.notes)}</div>` : ""}`) +
    row(`<div style="text-align:center;padding:26px 0 34px">${button(adminLink, "Open the order")}</div>`));
  const text = `New canvas request from ${order.name || meta.client} (${order.email}) for "${meta.title}".\n${canvasLines(order).join("\n")}\nTotal ${gbp(order.total)} (your cost about ${gbp(order.cost)})\n${order.notes ? "Note: " + order.notes + "\n" : ""}\nOpen it: ${adminLink}`;
  return { subject: `Canvas request: ${meta.title}`, html, text };
}

export function canvasReceivedEmail(env, meta, order, name) {
  const html = layout(env, "I've got your canvas request",
    row(`<div style="${CAPS}color:${YEL};text-align:center;padding:22px 0 10px">Canvas request received</div>
<div style="font-size:16px;line-height:1.7;font-weight:400;color:${PAPER}">Hi ${greeting(name)},<br><br>Thank you! I&rsquo;ve received your canvas request:<br><br>${canvasListHtml(order)}<br>I&rsquo;ll check the crops look right for each size, then send you an invoice with a payment link shortly. Nothing is charged until then.<br><br>If you&rsquo;d like to change anything first, just reply to this email.</div>`) +
    row(`<div style="height:30px;line-height:30px">&nbsp;</div>`));
  const text = `Hi ${name || "there"},\n\nThank you! I've received your canvas request:\n${canvasLines(order).join("\n")}\nTotal ${gbp(order.total)} incl. free UK delivery.\n\nI'll check the crops and send you an invoice with a payment link shortly. Nothing is charged until then.\n\nLIORA Creative Studio`;
  return { subject: `Your canvas request: ${meta.title}`, html, text };
}

export function canvasPayEmail(env, meta, order, link, note, name) {
  const html = layout(env, "Your canvas invoice",
    row(`<div style="${CAPS}color:${YEL};text-align:center;padding:22px 0 10px">Your canvas is ready to order</div>
<div style="font-size:16px;line-height:1.7;font-weight:400;color:${PAPER}">Hi ${greeting(name)},<br><br>Here&rsquo;s the secure payment link for your ${h(canvasCount(order))}:<br><br>${canvasListHtml(order)}${note ? `<br>${h(note)}` : ""}<br>Once payment comes through I&rsquo;ll send it off to print and let you know when to expect it.</div>`) +
    row(`<div style="text-align:center;padding:26px 0 34px">${button(link, "Pay securely")}</div>`));
  const text = `Hi ${name || "there"},\n\nHere's the secure payment link for your ${canvasCount(order)}:\n${canvasLines(order).join("\n")}\nTotal ${gbp(order.total)}\n${link}\n${note ? "\n" + note + "\n" : ""}\nOnce payment comes through I'll send it to print.\n\nLIORA Creative Studio`;
  return { subject: `Your canvas invoice: ${meta.title}`, html, text };
}
