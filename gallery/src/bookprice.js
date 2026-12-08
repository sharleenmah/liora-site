// Photobook prices, worked out on the server for emails.
// KEEP IN SYNC with the SIZES / PRICING tables in public/book.js (that is what clients see while designing).
const SIZES = {
  sq20: { w: 20, h: 20, bundles: [28, 40, 60, 100, 140], prices: [18.95, 24.95, 34.95, 54.95, 74.95], gp: [6.99, 8.99, 11.99, 14.99, 20], gpf: [8.99, 10.99, 14.99, 17.99, 21.99], fabric: true },
  sq30: { w: 30, h: 30, bundles: [28, 40, 60, 100, 140], prices: [35.95, 44.95, 59.95, 89.95, 119.95], gp: [10.99, 13.99, 19.99, 27.99, 30], gpf: [12.99, 15.99, 21.99, 29.99, 35.99], fabric: true },
  a4p: { w: 21, h: 29.7, bundles: [28, 40, 60, 100, 140], prices: [24.95, 30.95, 40.95, 60.95, 80.95], gp: [7.99, 10.99, 13.99, 16.99, 25.99], gpf: [10.49, 13.49, 16.49, 25.99, 30.99], fabric: true },
  a4l: { w: 29.7, h: 21, bundles: [28, 40, 60, 100, 140], prices: [24.95, 30.95, 40.95, 60.95, 80.95], gp: [7.99, 10.99, 13.99, 16.99, 25.99], gpf: [10.49, 13.49, 16.49, 25.99, 30.99], fabric: true },
  a5l: { w: 21, h: 15, bundles: [32, 40, 60, 80, 100], prices: [17.95, 20.99, 28.59, 36.19, 43.79], gp: [6.99, 7.99, 8.99, 9.99, 11.99], fabric: false }
};
const PRICING = { EXTRA_PAGE: 0.75, FABRIC: 8, LOGO: 4, DELIVERY: 8, CLIENT_PCT: 0.6, MIN_PROFIT: 10 };
const up95 = (x) => { const p = Math.ceil(x) - 0.05; return p < x ? p + 1 : p; };
const r2 = (n) => Math.round(n * 100) / 100;

export const bookDims = (size) => (SIZES[size] ? { w: SIZES[size].w, h: SIZES[size].h } : { w: 30, h: 30 });

// Returns { total, list } (all-in price for the client, and Colorland's own list price) or null.
export function bookPrice(book) {
  const z = SIZES[book && book.size];
  if (!z) return null;
  const pages = book.spreads.length * 2;
  let k = -1;
  z.bundles.forEach((n, i) => { if (pages >= n) k = i; });
  if (k < 0) return null;
  const fab = book.finish === "fabric" && z.fabric;
  const list = z.prices[k] + (fab ? PRICING.FABRIC : 0);
  const cost = (fab ? z.gpf[k] : z.gp[k]) + PRICING.LOGO + PRICING.DELIVERY;
  const total = Math.max(up95(list * PRICING.CLIENT_PCT), up95(cost + PRICING.MIN_PROFIT));
  const extra = (pages - z.bundles[k]) * PRICING.EXTRA_PAGE;
  return { total: r2(total + extra), list: r2(list + extra) };
}
