# LIORA client galleries: one-time setup

This is a separate mini-app from your website. It lives at **gallery.lioracreativestudio.com** and does not touch or slow down your main site. Do these steps once, in this order. Nothing here changes your main website.

## 1. Create the storage (Cloudflare R2)
1. Cloudflare dashboard → **R2 Object Storage** → **Create bucket**.
2. Name it exactly `liora-galleries`. Leave everything else as it is.
3. Cloudflare may ask you to add a card to switch R2 on. You are only charged above 10 GB stored, at about 1.2p per GB per month. **Downloads are always free.**

## 2. Set up email (Resend, free)
1. Make a free account at resend.com → **Domains** → **Add domain** → `lioracreativestudio.com`.
2. Resend shows a few DNS records. Choose the Cloudflare option so it adds them for you (or paste them in Cloudflare → DNS).
3. Wait until the domain shows **Verified**.
4. **API Keys** → **Create API key** (permission: "Sending access") → copy it. You'll paste it in step 4.

## 3. Create the gallery app
1. Cloudflare → **Workers & Pages** → **Create** → **Import a repository** → pick `sharleenmah/liora-site`.
2. Project name: `liora-gallery`.
3. **Root directory:** `gallery`  (important!)
4. Leave the build and deploy commands as they are → **Save and Deploy**.
5. (Optional, recommended) Under Settings → Build → **Build watch paths**, include only `gallery/*`, so your normal website edits don't rebuild the gallery.

## 4. Add your secrets
Open the `liora-gallery` project → **Settings** → **Variables and Secrets** → **Add**. Add these (type = **Secret**):

| Name | What to put |
|---|---|
| `ADMIN_PASSWORD` | The password you'll use to log into the gallery admin page. Make it long. |
| `SESSION_SECRET` | Any long random text (40+ characters). You never type it again. |
| `RESEND_API_KEY` | The key from step 2. |

Add one more as a normal **Text** variable:

| Name | What to put |
|---|---|
| `REPLY_TO` | The email address you want client replies to go to. |

Then click **Deploy** again so they take effect.

## 5. Check it works
Go to **gallery.lioracreativestudio.com/admin**, sign in, and create a test gallery with a few photos. Open its link in a private window and try the password, hearts, a download and a ZIP.

## Using it day to day
1. **New gallery** → fill in the title, client name and email. A password is made for you. 90 days is the default.
2. Choose images (optional): a **cover image** behind the password screen, and a separate **header image** for the banner at the top of the gallery (if you skip the header, the cover is used there too). Hover any uploaded photo and press **Cover** or **Header**, or upload a different image. Note that the cover is visible to anyone who has the link, before they enter the password.
3. Drag the JPEGs in. Full-size originals are kept for download, and previews are made automatically. Keep the page open until it finishes.
4. Click **Email link to client** (tick the box to include the password, or send it separately).
5. Clients are emailed automatically **1 week** and **48 hours** before deletion, and the gallery deletes itself on the date shown. Use **+7 / +30 / +90 days** to extend a gallery, which resets the reminders.
6. After they choose favourites you can see them on the gallery page and copy the filenames.

## Good to know
- Your Google review link and button text come from your website's CMS (Site settings). If the link is empty, the review prompts are hidden.
- Reminder emails are only sent between 8am and 8pm UK time.
- The gallery links to the **Privacy Policy** on your Terms & Conditions page. Merge the separate privacy policy pull request so that page exists.


## Photobooks (optional, per gallery)

Clients can design a photobook from their own gallery photos and send it to you. You review it, email them a Stripe payment link, then print.

**Switch it on for a client**
1. Open the gallery in your admin and find the **Photobook** box.
2. Tick **Offer a photobook to this client**, set the minimum and maximum pages, the maximum number of photos, and (optionally) a note such as the price. Save.
3. The client now sees a **Create a photobook** button in their gallery. It starts with a draft made from their favourites and they can change anything: layouts, photos, cover, captions, book size. A **3D preview** lets them flip through the book.

**When a client sends their design**
- You get an email (if you added the `OWNER_EMAIL` text variable in Cloudflare, otherwise it falls back to `REPLY_TO`), and the client gets a confirmation. Nothing is charged.
- In the gallery list and on the gallery page you will see a photobook status. Click **Open the order**.
- There you can see the full design, the list of which original file goes on which page, and a **Print view**. Use it and choose *Save as PDF* to get a printer-ready file (each spread is the right size, using the full-size originals).
- Paste your Stripe payment link, add an optional note (price, delivery time) and press **Email payment link to client**. Then tick off **Paid** and **Sent to print** as you go.

**Important:** the gallery and its original photos are deleted on the expiry date. Use **+30 days** on the gallery page until the book is printed.
