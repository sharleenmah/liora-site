// Streams a ZIP file straight from storage without loading photos into memory.
// Photos are already compressed, so they are "stored" (not re-compressed). The checksum (crc)
// of every photo is worked out in the admin page when it is uploaded, so this uses almost no processing.

const enc = new TextEncoder();

export function planZip(files, dateMs) {
  const d = new Date(dateMs);
  const dosTime = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
  const dosDate = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();

  let offset = 0;
  const entries = files.map((f) => {
    const name = enc.encode(f.name);
    const lh = new Uint8Array(30 + name.length);
    const v = new DataView(lh.buffer);
    v.setUint32(0, 0x04034b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 0x0800, true); // UTF-8 file names
    v.setUint16(8, 0, true); // stored
    v.setUint16(10, dosTime, true);
    v.setUint16(12, dosDate, true);
    v.setUint32(14, f.crc >>> 0, true);
    v.setUint32(18, f.size, true);
    v.setUint32(22, f.size, true);
    v.setUint16(26, name.length, true);
    v.setUint16(28, 0, true);
    lh.set(name, 30);
    const e = { lh, name, f, offset };
    offset += lh.length + f.size;
    return e;
  });

  const cdParts = entries.map((e) => {
    const c = new Uint8Array(46 + e.name.length);
    const v = new DataView(c.buffer);
    v.setUint32(0, 0x02014b50, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, 20, true);
    v.setUint16(8, 0x0800, true);
    v.setUint16(10, 0, true);
    v.setUint16(12, dosTime, true);
    v.setUint16(14, dosDate, true);
    v.setUint32(16, e.f.crc >>> 0, true);
    v.setUint32(20, e.f.size, true);
    v.setUint32(24, e.f.size, true);
    v.setUint16(28, e.name.length, true);
    v.setUint16(30, 0, true);
    v.setUint16(32, 0, true);
    v.setUint16(34, 0, true);
    v.setUint16(36, 0, true);
    v.setUint32(38, 0, true);
    v.setUint32(42, e.offset, true);
    c.set(e.name, 46);
    return c;
  });
  const cdSize = cdParts.reduce((n, p) => n + p.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const cd = new Uint8Array(cdSize + 22);
  let p = 0;
  for (const part of cdParts) { cd.set(part, p); p += part.length; }
  cd.set(end, p);

  return { entries, cd, total: offset + cd.length };
}

// Returns { readable, done }. `done` must be given to ctx.waitUntil so the copy keeps running.
export function streamZip(plan, bucket) {
  const { readable, writable } = new FixedLengthStream(plan.total);
  const done = (async () => {
    const w = writable.getWriter();
    try {
      for (const e of plan.entries) {
        const obj = await bucket.get(e.f.key);
        if (!obj || obj.size !== e.f.size) throw new Error("Photo missing or changed: " + e.f.name);
        await w.write(e.lh);
        const r = obj.body.getReader();
        for (;;) {
          const { done: fin, value } = await r.read();
          if (fin) break;
          await w.write(value);
        }
      }
      await w.write(plan.cd);
      await w.close();
    } catch (err) {
      try { await w.abort(err); } catch (_) { /* already closed */ }
    }
  })();
  return { readable, done };
}
