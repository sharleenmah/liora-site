// Email sending (Resend) and the LIORA-branded email templates

import { escapeHtml as h, fmtDate, rid } from "./util.js";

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

function layout(env, preheader, inner) {
  return `<!doctype html><html><body style="margin:0;background:#F3F1EA;font-family:Helvetica,Arial,sans-serif;color:#2B2B2D">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${h(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F1EA"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:6px">
<tr><td style="background:#2B2B2D;padding:22px 32px;border-radius:6px 6px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:22px;letter-spacing:6px;color:#F4C430">LIORA</td></tr>
<tr><td style="padding:32px;font-size:16px;line-height:1.6">${inner}</td></tr>
<tr><td style="padding:0 32px 28px;font-size:12px;color:#777;line-height:1.5">LIORA Creative Studio &middot; <a href="${h(env.SITE_URL)}" style="color:#777">lioracreativestudio.com</a></td></tr>
</table></td></tr></table></body></html>`;
}

function button(href, label, dark) {
  const bg = dark ? "#2B2B2D" : "#F4C430";
  const fg = dark ? "#F4C430" : "#2B2B2D";
  return `<p style="margin:24px 0"><a href="${h(href)}" style="background:${bg};color:${fg};text-decoration:none;font-weight:600;padding:14px 26px;border-radius:4px;display:inline-block">${h(label)}</a></p>`;
}

function reviewBlock(review) {
  if (!review || !review.link) return "";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0 0;border:2px solid #F4C430;border-radius:6px"><tr><td style="padding:20px 22px">
<div style="font-family:Georgia,serif;font-size:19px;margin-bottom:6px">Loved your photos?</div>
<div style="font-size:15px;line-height:1.55;color:#444">A short Google review is the single biggest thing you can do for a small studio like mine. It&rsquo;s how new clients find me and decide to book. It takes a minute and it genuinely makes a difference. Thank you!</div>
<p style="margin:16px 0 0"><a href="${h(review.link)}" style="background:#2B2B2D;color:#F4C430;text-decoration:none;font-weight:600;padding:11px 20px;border-radius:4px;display:inline-block;font-size:15px">${h(review.button || "Leave a Google review")} &#8599;&#xFE0E;</a></p>
</td></tr></table>`;
}

export function readyEmail(env, meta, link, password) {
  const name = meta.client ? ` ${h(meta.client)}` : "";
  const pw = password
    ? `<p style="background:#F3F1EA;padding:12px 16px;border-radius:4px">Password: <strong style="font-family:monospace;font-size:17px">${h(password)}</strong></p>`
    : `<p style="color:#555">You&rsquo;ll need the gallery password, which I&rsquo;ve sent separately.</p>`;
  const html = layout(env, "Your photos are ready to view and download",
    `<p>Hi${name},</p>
<p>Your photos from <strong>${h(meta.title)}</strong> are ready! You can view them, mark your favourites, and download them in full resolution, either one by one or all together as a ZIP.</p>
${button(link, "View my gallery")}
${pw}
<p style="color:#555">Your gallery stays online until <strong>${h(fmtDate(meta.expiresAt))}</strong>, after which it is permanently deleted, so please download your photos before then. I&rsquo;ll send you a reminder first.</p>`);
  const text = `Hi${meta.client ? " " + meta.client : ""},\n\nYour photos from ${meta.title} are ready: ${link}\n${password ? "Password: " + password + "\n" : "The gallery password was sent separately.\n"}\nYour gallery stays online until ${fmtDate(meta.expiresAt)}, after which it is permanently deleted, so please download your photos before then.\n\nLIORA Creative Studio`;
  return { subject: `Your photos are ready: ${meta.title}`, html, text };
}

export function reminderEmail(env, meta, link, kind, review) {
  const when = kind === "d2" ? "in 48 hours" : "in 1 week";
  const subject = kind === "d2"
    ? `Last chance: your gallery is deleted in 48 hours`
    : `Your photo gallery is deleted in 1 week`;
  const html = layout(env, `Your gallery "${meta.title}" will be deleted ${when}`,
    `<p>Hi${meta.client ? " " + h(meta.client) : ""},</p>
<p>A quick reminder that your gallery <strong>${h(meta.title)}</strong> will be permanently deleted <strong>${when}</strong>, on <strong>${h(fmtDate(meta.expiresAt))}</strong>.</p>
<p>Once it&rsquo;s gone I can&rsquo;t get the photos back, so please download your favourites (or the whole ZIP) now.</p>
${button(link, "Download my photos")}
<p style="color:#555">You&rsquo;ll need the gallery password I sent you. If you&rsquo;ve lost it, just reply to this email.</p>
${reviewBlock(review)}`);
  const text = `Hi${meta.client ? " " + meta.client : ""},\n\nYour gallery "${meta.title}" will be permanently deleted ${when} (${fmtDate(meta.expiresAt)}). Please download your photos now: ${link}\n\nIf you loved your photos, a Google review is the biggest help to a small studio${review && review.link ? ": " + review.link : ""}.\n\nLIORA Creative Studio`;
  return { subject, html, text };
}
