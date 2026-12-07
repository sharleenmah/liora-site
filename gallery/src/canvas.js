// Photo canvases (printed by Colorland). Client prices are worked out here so the browser can't change them.
// cost = Groupon price + £4 (remove logo) + shipping; client pays cost + MIN_PROFIT, rounded up to x.95.
// Shipping is the full rate for the first canvas in an order, then £4 for each extra one (Groupon's rule).
export const CANVAS_PRICING = { LOGO: 4, EXTRA_SHIP: 4, MIN_PROFIT: 10, MAX_ITEMS: 10 };

// id, w, h (cm, landscape), Colorland list price, Groupon price, shipping for the first canvas
export const CANVAS_SIZES = [
  { id: "30x20", w: 30, h: 20, list: 14.95, gp: 6.49, ship: 8.95 },
  { id: "30x30", w: 30, h: 30, list: 16.95, gp: 8.49, ship: 8.95 },
  { id: "40x30", w: 40, h: 30, list: 24.95, gp: 9.49, ship: 8.95 },
  { id: "50x40", w: 50, h: 40, list: 29.95, gp: 12.99, ship: 10.95 },
  { id: "50x50", w: 50, h: 50, list: 34.95, gp: 13.99, ship: 10.95 },
  { id: "60x40", w: 60, h: 40, list: 34.95, gp: 14.99, ship: 10.95 },
  { id: "60x60", w: 60, h: 60, list: 49.95, gp: 17.99, ship: 10.95 },
  { id: "80x60", w: 80, h: 60, list: 42.95, gp: 22.99, ship: 12.95 },
  { id: "90x60", w: 90, h: 60, list: 44.95, gp: 26.99, ship: 12.95 }
];
export const CANVAS_BY_ID = Object.fromEntries(CANVAS_SIZES.map((s) => [s.id, s]));

const r2 = (n) => Math.round(n * 100) / 100;
const up95 = (n) => r2(Math.ceil(n - 0.95 - 1e-9) + 0.95);

// Price for one canvas; `first` = it carries the full shipping rate.
export function canvasPrice(sizeId, first) {
  const s = CANVAS_BY_ID[sizeId];
  if (!s) return null;
  const ship = first ? s.ship : CANVAS_PRICING.EXTRA_SHIP;
  const cost = r2(s.gp + CANVAS_PRICING.LOGO + ship);
  return { price: up95(cost + CANVAS_PRICING.MIN_PROFIT), cost, profit: r2(up95(cost + CANVAS_PRICING.MIN_PROFIT) - cost) };
}

export function canvasTotal(items) {
  let total = 0, cost = 0;
  const lines = items.map((it, i) => {
    const p = canvasPrice(it.size, i === 0);
    total += p.price; cost += p.cost;
    return p.price;
  });
  return { total: r2(total), cost: r2(cost), lines };
}

export const canvasLabel = (it) => {
  const s = CANVAS_BY_ID[it.size];
  if (!s) return "Canvas";
  const sq = s.w === s.h;
  const [a, b] = sq || it.o !== "p" ? [s.w, s.h] : [s.h, s.w];
  return `${a} × ${b} cm${sq ? "" : it.o === "p" ? " portrait" : " landscape"}`;
};
