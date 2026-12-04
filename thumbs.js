// Миниатюры «Сравнение папок и файлов». Работает в фоновом потоке (Web Worker).
// Файлы только читаются, в сеть ничего не отправляется.
// Поддержка: изображения; DXF (своя отрисовка); DWG, SolidWorks, Inventor — встроенное превью файла.
// PDF рисуется в основном потоке через pdf.js (lib/pdfjs), здесь не обрабатывается.
'use strict';

const TH = (() => {
  const IMG = new Set(['jpg', 'jpeg', 'jfif', 'png', 'gif', 'webp', 'bmp', 'avif', 'ico']);
  function kindOf(name) {
    const m = /\.([^./\\]+)$/.exec(name); if (!m) return null;
    const e = m[1].toLowerCase();
    if (IMG.has(e)) return 'img';
    if (e === 'pdf') return 'pdf';
    if (e === 'dxf') return 'dxf';
    if (e === 'dwg') return 'dwg';
    if (/^sld(prt|asm|drw)$/.test(e)) return 'sw';
    if (/^(ipt|iam|idw|ipn)$/.test(e)) return 'inv';
    return null;
  }

  /* ---------- байты ---------- */
  function indexOf(buf, seq, from = 0) {
    const f = seq[0], last = buf.length - seq.length;
    for (let i = Math.max(0, from); i <= last; i++) {
      if (buf[i] !== f) continue;
      let j = 1; while (j < seq.length && buf[i + j] === seq[j]) j++;
      if (j === seq.length) return i;
    }
    return -1;
  }
  function imgSig(b) {
    if (!b || b.length < 4) return null;
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b[0] === 0x42 && b[1] === 0x4d) return 'image/bmp';
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
    return null;
  }
  const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const PNG_IEND = [0x49, 0x45, 0x4e, 0x44];

  /* ---------- распаковка DEFLATE (raw) ---------- */
  const LBASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  const LEXT = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DBASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  const DEXT = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  const CLORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
  function huff(len, n) {
    const cnt = new Uint16Array(16), off = new Uint16Array(16), sym = new Uint16Array(n);
    for (let i = 0; i < n; i++) cnt[len[i]]++;
    cnt[0] = 0;
    let left = 1;
    for (let i = 1; i < 16; i++) { left <<= 1; left -= cnt[i]; if (left < 0) throw 0; }
    for (let i = 1; i < 15; i++) off[i + 1] = off[i] + cnt[i];
    for (let i = 0; i < n; i++) if (len[i]) sym[off[len[i]]++] = i;
    return { cnt, sym };
  }
  let FIXED = null;
  function fixed() {
    if (FIXED) return FIXED;
    const l = new Uint8Array(288);
    for (let i = 0; i < 288; i++) l[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8;
    const d = new Uint8Array(30).fill(5);
    return (FIXED = [huff(l, 288), huff(d, 30)]);
  }
  // check(out, n) вызывается, когда распаковано ≥ 32 байт: false — прервать (не то, что ищем)
  function inflateRaw(src, pos, maxOut, check) {
    let out = new Uint8Array(1 << 16), op = 0, bb = 0, bc = 0, checked = !check;
    const bits = n => {
      while (bc < n) { if (pos >= src.length) throw 0; bb |= src[pos++] << bc; bc += 8; }
      const v = bb & ((1 << n) - 1); bb >>>= n; bc -= n; return v;
    };
    const room = n => {
      if (op + n <= out.length) return;
      if (op + n > maxOut) throw 0;
      let m = out.length * 2; while (m < op + n) m *= 2;
      const o = new Uint8Array(Math.min(m, maxOut)); o.set(out.subarray(0, op)); out = o;
    };
    const dec = t => {
      let code = 0, first = 0, index = 0;
      for (let len = 1; len < 16; len++) {
        code |= bits(1);
        const c = t.cnt[len];
        if (code - c < first) return t.sym[index + (code - first)];
        index += c; first += c; first <<= 1; code <<= 1;
      }
      throw 0;
    };
    const chk = () => { if (!checked && op >= 32) { checked = true; if (!check(out, op)) throw 1; } };
    try {
      let final;
      do {
        final = bits(1);
        const type = bits(2);
        if (type === 0) {
          bb = 0; bc = 0;
          if (pos + 4 > src.length) throw 0;
          const len = src[pos] | (src[pos + 1] << 8), nlen = src[pos + 2] | (src[pos + 3] << 8);
          if ((len ^ 0xffff) !== nlen) throw 0;
          pos += 4;
          if (pos + len > src.length) throw 0;
          room(len); out.set(src.subarray(pos, pos + len), op); op += len; pos += len; chk();
          continue;
        }
        let lt, dt;
        if (type === 1) [lt, dt] = fixed();
        else if (type === 2) {
          const hlit = bits(5) + 257, hdist = bits(5) + 1, hclen = bits(4) + 4;
          if (hlit > 286 || hdist > 30) throw 0;
          const cl = new Uint8Array(19);
          for (let i = 0; i < hclen; i++) cl[CLORD[i]] = bits(3);
          const ct = huff(cl, 19);
          const lens = new Uint8Array(hlit + hdist);
          for (let i = 0; i < hlit + hdist;) {
            const s = dec(ct);
            if (s < 16) lens[i++] = s;
            else {
              let rep, v = 0;
              if (s === 16) { if (!i) throw 0; v = lens[i - 1]; rep = 3 + bits(2); }
              else if (s === 17) rep = 3 + bits(3);
              else rep = 11 + bits(7);
              if (i + rep > hlit + hdist) throw 0;
              while (rep--) lens[i++] = v;
            }
          }
          if (!lens[256]) throw 0;
          lt = huff(lens.subarray(0, hlit), hlit); dt = huff(lens.subarray(hlit), hdist);
        } else throw 0;
        for (;;) {
          const s = dec(lt);
          if (s < 256) { room(1); out[op++] = s; }
          else if (s === 256) break;
          else {
            const li = s - 257; if (li >= 29) throw 0;
            const len = LBASE[li] + bits(LEXT[li]);
            const ds = dec(dt); if (ds >= 30) throw 0;
            const dist = DBASE[ds] + bits(DEXT[ds]);
            if (dist > op) throw 0;
            room(len);
            for (let k = 0; k < len; k++) { out[op] = out[op - dist]; op++; }
          }
          if (!checked) chk();
        }
        chk();
      } while (!final);
    } catch (e) { return null; }
    if (!checked && check && !check(out, op)) return null;
    return out.subarray(0, op);
  }

  /* ---------- Windows DIB (без заголовка файла) → RGBA ---------- */
  function dib(buf, off) {
    if (buf.length < off + 40) return null;
    const dv = new DataView(buf.buffer, buf.byteOffset + off);
    const hs = dv.getUint32(0, true);
    if (hs !== 40 && hs !== 108 && hs !== 124) return null;
    const rw = dv.getInt32(4, true), rh = dv.getInt32(8, true);
    const planes = dv.getUint16(12, true), bpp = dv.getUint16(14, true), comp = dv.getUint32(16, true);
    const used = dv.getUint32(32, true);
    const w = Math.abs(rw), h = Math.abs(rh), top = rh < 0;
    if (planes !== 1 || w < 4 || h < 4 || w > 8192 || h > 8192 || ![1, 4, 8, 24, 32].includes(bpp)) return null;
    if (!(comp === 0 || (comp === 1 && bpp === 8) || (comp === 3 && bpp === 32))) return null;
    const palN = bpp <= 8 ? (used || 1 << bpp) : 0;
    if (palN > 256) return null;
    const palAt = off + hs + (comp === 3 && hs === 40 ? 12 : 0);
    const pixAt = palAt + palN * 4;
    if (pixAt > buf.length) return null;
    const rgba = new Uint8ClampedArray(w * h * 4);
    const put = (row, x, r, g, b) => { const y = top ? row : h - 1 - row; const o = (y * w + x) * 4; rgba[o] = r; rgba[o + 1] = g; rgba[o + 2] = b; rgba[o + 3] = 255; };
    const pal = i => { const q = palAt + i * 4; return [buf[q + 2], buf[q + 1], buf[q]]; };
    if (comp === 1) {             // RLE8
      let p = pixAt, x = 0, row = 0;
      while (p + 1 < buf.length && row < h) {
        const n = buf[p++], c = buf[p++];
        if (n) { const [r, g, b] = pal(c); for (let i = 0; i < n && x < w; i++) put(row, x++, r, g, b); continue; }
        if (c === 0) { x = 0; row++; } else if (c === 1) break;
        else if (c === 2) { x += buf[p++]; row += buf[p++]; }
        else { for (let i = 0; i < c; i++) { const [r, g, b] = pal(buf[p++]); if (x < w) put(row, x++, r, g, b); } if (c & 1) p++; }
      }
      return { w, h, rgba };
    }
    const stride = ((w * bpp + 31) >> 5) << 2;
    if (pixAt + stride * h > buf.length) return null;
    for (let row = 0; row < h; row++) {
      const base = pixAt + row * stride;
      for (let x = 0; x < w; x++) {
        if (bpp === 24) { const p = base + x * 3; put(row, x, buf[p + 2], buf[p + 1], buf[p]); }
        else if (bpp === 32) { const p = base + x * 4; put(row, x, buf[p + 2], buf[p + 1], buf[p]); }
        else {
          let i;
          if (bpp === 8) i = buf[base + x];
          else if (bpp === 4) i = (buf[base + (x >> 1)] >> (x & 1 ? 0 : 4)) & 15;
          else i = (buf[base + (x >> 3)] >> (7 - (x & 7))) & 1;
          const [r, g, b] = pal(i); put(row, x, r, g, b);
        }
      }
    }
    return { w, h, rgba };
  }
  // результат извлечения: { bytes, type } (готовая картинка) или { dib }
  function asImage(b) {
    const t = imgSig(b);
    if (t) return { bytes: b, type: t };
    for (const o of [0, 4]) { const d = dib(b, o); if (d) return { dib: d }; }
    return null;
  }
  function embedded(b, scanDib) {
    const p = indexOf(b, PNG_SIG);
    if (p >= 0) { const e = indexOf(b, PNG_IEND, p); return { bytes: b.subarray(p, e >= 0 ? e + 8 : b.length), type: 'image/png' }; }
    if (!scanDib) return null;
    for (let k = 0; k + 4 <= b.length; k++) {
      if (b[k + 1] !== 0 || b[k + 2] !== 0 || b[k + 3] !== 0) continue;
      if (b[k] !== 40 && b[k] !== 108 && b[k] !== 124) continue;
      const d = dib(b, k); if (d) return { dib: d };
    }
    return null;
  }

  /* ---------- чтение файла кусками ---------- */
  const rd = async (file, a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());

  /* ---------- DWG: превью по указателю в заголовке ---------- */
  const DWG_SENT = [0x1f, 0x25, 0x6d, 0x07, 0xd4, 0x36, 0x28, 0x28, 0x9d, 0x57, 0xca, 0x3f, 0x9d, 0x44, 0x10, 0x2b];
  async function dwg(file) {
    const head = await rd(file, 0, 0x20);
    if (head[0] !== 0x41 || head[1] !== 0x43) return null;      // 'AC'
    let p = new DataView(head.buffer).getUint32(0x0d, true);
    let sec = p > 0 && p < file.size ? await rd(file, p, p + 16 + 5 + 9 * 16) : new Uint8Array(0);
    if (indexOf(sec.subarray(0, 16), DWG_SENT) !== 0) {
      if (file.size > 64e6) return null;
      const all = await rd(file, 0, file.size);
      p = indexOf(all, DWG_SENT); if (p < 0) return null;
      sec = all.subarray(p, p + 16 + 5 + 9 * 16);
    }
    const dv = new DataView(sec.buffer, sec.byteOffset);
    const n = sec[20]; if (n > 16) return null;
    let png = null, bmp = null;
    for (let i = 0, q = 21; i < n && q + 9 <= sec.length; i++, q += 9) {
      const code = sec[q], at = dv.getUint32(q + 1, true), sz = dv.getUint32(q + 5, true);
      if (sz < 8 || at + sz > file.size) continue;
      if (code === 6) png = [at, sz]; else if (code === 2) bmp = [at, sz];
    }
    if (png) { const b = await rd(file, png[0], png[0] + png[1]); if (imgSig(b)) return { bytes: b, type: imgSig(b) }; }
    if (bmp) { const b = await rd(file, bmp[0], bmp[0] + bmp[1]); const d = dib(b, 0); if (d) return { dib: d }; }
    return null;
  }

  /* ---------- SolidWorks 2015+: PNG в отдельном DEFLATE-потоке ---------- */
  const SW_MAGIC = [0x27, 0x56, 0x67, 0x96, 0x56, 0x77];
  const looksImg = (o, n) => !!imgSig(o) || ((o[0] === 40 || o[0] === 108 || o[0] === 124) && !o[1] && !o[2] && !o[3]) ||
    ((o[4] === 40 || o[4] === 108 || o[4] === 124) && !o[5] && !o[6] && !o[7]);
  async function swModern(file) {
    const CH = 16 << 20, LOOK = 3 << 20;
    let pos = 0, dibFb = null;
    while (pos < file.size) {
      const buf = await rd(file, pos, Math.min(file.size, pos + CH));
      const end = pos + buf.length >= file.size;
      let from = 0, next = pos + buf.length - 8;
      for (;;) {
        const m = indexOf(buf, SW_MAGIC, from); if (m < 0) break;
        if (!end && m + LOOK > buf.length) { next = pos + m; break; }
        from = m + 1;
        const s0 = m + SW_MAGIC.length;
        for (let o = s0; o < s0 + 8 && o < buf.length - 4; o++) {
          const out = inflateRaw(buf, o, 32 << 20, looksImg);
          if (!out) continue;
          const t = imgSig(out);
          if (t) return { bytes: out, type: t };
          if (!dibFb) { const im = asImage(out); if (im && im.dib) dibFb = im; }
        }
      }
      if (end) break;
      pos = Math.max(next, pos + 1);
    }
    return dibFb;
  }

  /* ---------- OLE (составной документ): SolidWorks до 2015, Inventor ---------- */
  function cfb(u) {
    if (u.length < 512 || u[0] !== 0xd0 || u[1] !== 0xcf || u[2] !== 0x11 || u[3] !== 0xe0) return null;
    const dv = new DataView(u.buffer, u.byteOffset, u.length);
    const ss = 1 << dv.getUint16(0x1e, true), mss = 1 << dv.getUint16(0x20, true);
    const nFat = dv.getUint32(0x2c, true), dir0 = dv.getInt32(0x30, true), cut = dv.getUint32(0x38, true);
    const mfat0 = dv.getInt32(0x3c, true), difat0 = dv.getInt32(0x44, true);
    const at = s => (s + 1) * ss;
    const fatSecs = [];
    for (let i = 0; i < 109 && fatSecs.length < nFat; i++) { const s = dv.getInt32(0x4c + i * 4, true); if (s >= 0) fatSecs.push(s); }
    for (let d = difat0, guard = 0; d >= 0 && fatSecs.length < nFat && guard < 1e5; guard++) {
      if (at(d) + ss > u.length) break;
      for (let i = 0; i < ss / 4 - 1 && fatSecs.length < nFat; i++) { const s = dv.getInt32(at(d) + i * 4, true); if (s >= 0) fatSecs.push(s); }
      d = dv.getInt32(at(d) + ss - 4, true);
    }
    const per = ss / 4, fat = new Int32Array(fatSecs.length * per);
    fatSecs.forEach((s, i) => { for (let k = 0; k < per; k++) fat[i * per + k] = at(s) + k * 4 + 4 <= u.length ? dv.getInt32(at(s) + k * 4, true) : -2; });
    const chain = (s, tbl) => { const r = []; while (s >= 0 && s < tbl.length && r.length < tbl.length) { r.push(s); s = tbl[s]; } return r; };
    const big = (s, size) => {
      const ch = chain(s, fat), o = new Uint8Array(Math.min(size, ch.length * ss)); let k = 0;
      for (const x of ch) { if (k >= o.length) break; const a = at(x); o.set(u.subarray(a, Math.min(a + ss, a + o.length - k)), k); k += ss; }
      return o;
    };
    const dirB = big(dir0, chain(dir0, fat).length * ss);
    const ents = [];
    for (let o = 0; o + 128 <= dirB.length; o += 128) {
      const nl = dirB[o + 0x40] | (dirB[o + 0x41] << 8), type = dirB[o + 0x42];
      if (!type) continue;
      let name = ''; for (let i = 0; i + 1 < Math.min(nl, 64) - 1; i += 2) name += String.fromCharCode(dirB[o + i] | (dirB[o + i + 1] << 8));
      const ddv = new DataView(dirB.buffer, dirB.byteOffset + o, 128);
      ents.push({ name, type, start: ddv.getInt32(0x74, true), size: ddv.getUint32(0x78, true) });
    }
    const root = ents.find(e => e.type === 5);
    let mini = null, mfat = null;
    const streams = [];
    for (const e of ents) {
      if (e.type !== 2 || e.size > 64e6) continue;
      let data;
      if (e.size >= cut) data = big(e.start, e.size);
      else {
        if (!mini) {
          mini = root ? big(root.start, root.size) : new Uint8Array(0);
          const mb = big(mfat0, chain(mfat0, fat).length * ss);
          mfat = new Int32Array(mb.buffer, mb.byteOffset, mb.length >> 2);
        }
        const ch = chain(e.start, mfat); data = new Uint8Array(Math.min(e.size, ch.length * mss)); let k = 0;
        for (const x of ch) { if (k >= data.length) break; const a = x * mss; data.set(mini.subarray(a, Math.min(a + mss, a + data.length - k)), k); k += mss; }
      }
      streams.push({ name: e.name, data });
    }
    return streams;
  }
  function ole(u) {
    const st = cfb(u); if (!st) return null;
    let best = null, score = -1;
    for (const s of st) {
      const im = asImage(s.data) || embedded(s.data, s.data.length <= (1 << 20));
      if (!im) continue;
      let sc = im.bytes ? im.bytes.length : im.dib.w * im.dib.h;
      if (/preview|thumbnail/i.test(s.name)) sc += 1e12;
      if (im.type === 'image/png') sc += 1e9;
      if (sc > score) { score = sc; best = im; }
    }
    return best;
  }

  /* ---------- DXF: разбор и отрисовка контура ---------- */
  function dxfParse(text) {
    const L = text.split(/\r?\n/);
    const pairs = [];
    for (let i = 0; i + 1 < L.length; i += 2) pairs.push([+L[i], L[i + 1].trim()]);
    // разбить на сущности по коду 0
    const blocks = new Map(), ents = [];
    let sec = '', cur = null, blk = null;
    const flush = () => { if (!cur) return; (blk ? blk.ents : (sec === 'ENTITIES' ? ents : null))?.push(cur); cur = null; };
    for (let i = 0; i < pairs.length; i++) {
      const [c, v] = pairs[i];
      if (c === 0) {
        flush();
        if (v === 'SECTION') { sec = (pairs[i + 1] && pairs[i + 1][1]) || ''; continue; }
        if (v === 'ENDSEC') { sec = ''; continue; }
        if (sec === 'BLOCKS' && v === 'BLOCK') { blk = { name: '', bx: 0, by: 0, ents: [], hdr: true }; continue; }
        if (sec === 'BLOCKS' && v === 'ENDBLK') { if (blk) blocks.set(blk.name, blk); blk = null; continue; }
        if (sec === 'ENTITIES' || (sec === 'BLOCKS' && blk)) { cur = { t: v, g: [] }; if (blk) blk.hdr = false; }
        continue;
      }
      if (blk && blk.hdr) { if (c === 2) blk.name = v; else if (c === 10) blk.bx = +v; else if (c === 20) blk.by = +v; continue; }
      if (cur) cur.g.push([c, v]);
    }
    flush();
    return { blocks, ents };
  }
  const first = (g, c, d = 0) => { for (const [k, v] of g) if (k === c) return +v; return d; };
  // одна сущность → список ломаных в собственных координатах
  function entPolys(e, out, ctx, depth) {
    const g = e.g;
    if (first(g, 67) === 1) return;                         // пространство листа
    const flip = first(g, 230, 1) < 0;                       // выдавливание -Z: зеркало по X
    const fx = x => flip ? -x : x;
    const arc = (cx, cy, r, a0, a1) => {                     // углы в радианах, против часовой
      while (a1 <= a0) a1 += Math.PI * 2;
      const n = Math.max(4, Math.ceil((a1 - a0) / (Math.PI * 2) * 72));
      const pts = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
      return pts;
    };
    const D = Math.PI / 180;
    switch (e.t) {
      case 'LINE': out.push([[first(g, 10), first(g, 20)], [first(g, 11), first(g, 21)]]); break;
      case 'CIRCLE': { const p = arc(fx(first(g, 10)), first(g, 20), first(g, 40), 0, Math.PI * 2); out.push(p); break; }
      case 'ARC': {
        let a0 = first(g, 50) * D, a1 = first(g, 51) * D;
        if (flip) [a0, a1] = [Math.PI - a1, Math.PI - a0];
        out.push(arc(fx(first(g, 10)), first(g, 20), first(g, 40), a0, a1)); break;
      }
      case 'ELLIPSE': {
        const cx = first(g, 10), cy = first(g, 20), mx = first(g, 11), my = first(g, 21), k = first(g, 40, 1);
        let t0 = first(g, 41, 0), t1 = first(g, 42, Math.PI * 2); while (t1 <= t0) t1 += Math.PI * 2;
        const n = Math.max(8, Math.ceil((t1 - t0) / (Math.PI * 2) * 72)), pts = [];
        for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n, c = Math.cos(t), s = Math.sin(t) * k * (flip ? -1 : 1); pts.push([cx + mx * c - my * s, cy + my * c + mx * s]); }
        out.push(flip ? pts.map(([x, y]) => [-x, y]) : pts); break;
      }
      case 'LWPOLYLINE': {
        const closed = first(g, 70) & 1, vs = [];
        for (const [c, v] of g) { if (c === 10) vs.push({ x: +v, y: 0, b: 0 }); else if (c === 20 && vs.length) vs[vs.length - 1].y = +v; else if (c === 42 && vs.length) vs[vs.length - 1].b = +v; }
        out.push(bulgePoly(vs.map(v => ({ x: fx(v.x), y: v.y, b: flip ? -v.b : v.b })), closed)); break;
      }
      case 'POLYLINE': {
        const vs = (e.verts || []).map(v => ({ x: fx(v.x), y: v.y, b: flip ? -v.b : v.b }));
        if (vs.length) out.push(bulgePoly(vs, first(g, 70) & 1)); break;
      }
      case 'SPLINE': {
        const deg = first(g, 71, 3), knots = [], cp = [], fit = [], w = [];
        for (const [c, v] of g) {
          if (c === 40) knots.push(+v); else if (c === 41) w.push(+v);
          else if (c === 10) cp.push([+v, 0]); else if (c === 20 && cp.length) cp[cp.length - 1][1] = +v;
          else if (c === 11) fit.push([+v, 0]); else if (c === 21 && fit.length) fit[fit.length - 1][1] = +v;
        }
        let pts = cp.length > deg && knots.length === cp.length + deg + 1 ? bspline(deg, cp, knots, w.length === cp.length ? w : null) : (fit.length ? fit : cp);
        if (pts.length > 1) out.push(flip ? pts.map(([x, y]) => [-x, y]) : pts); break;
      }
      case 'INSERT': {
        if (depth > 6) break;
        const b = ctx.blocks.get(g.find(x => x[0] === 2)?.[1]); if (!b) break;
        const sub = [];
        for (const be of b.ents) entPolys(be, sub, ctx, depth + 1);
        const ix = fx(first(g, 10)), iy = first(g, 20), sx = first(g, 41, 1) * (flip ? -1 : 1), sy = first(g, 42, 1);
        const r = first(g, 50) * D * (flip ? -1 : 1), cs = Math.cos(r), sn = Math.sin(r);
        const nc = Math.max(1, first(g, 70, 1)), nr = Math.max(1, first(g, 71, 1)), dc = first(g, 44), dr = first(g, 45);
        for (let ci = 0; ci < Math.min(nc, 50); ci++) for (let ri = 0; ri < Math.min(nr, 50); ri++)
          for (const p of sub) out.push(p.map(([x, y]) => {
            const X = (x - b.bx) * sx + ci * dc, Y = (y - b.by) * sy + ri * dr;
            return [ix + X * cs - Y * sn, iy + X * sn + Y * cs];
          }));
        break;
      }
    }
  }
  function bulgePoly(vs, closed) {
    const pts = [];
    const n = vs.length, m = closed ? n : n - 1;
    if (!n) return pts;
    pts.push([vs[0].x, vs[0].y]);
    for (let i = 0; i < m; i++) {
      const a = vs[i], b = vs[(i + 1) % n];
      if (Math.abs(a.b) > 1e-9) {
        const th = 4 * Math.atan(a.b), dx = b.x - a.x, dy = b.y - a.y, ch = Math.hypot(dx, dy);
        if (ch > 0) {
          const r = ch / (2 * Math.sin(th / 2)), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          const h = r * Math.cos(th / 2), cx = mx - h * dy / ch, cy = my + h * dx / ch;
          const a0 = Math.atan2(a.y - cy, a.x - cx), k = Math.max(2, Math.ceil(Math.abs(th) / (Math.PI * 2) * 72));
          for (let j = 1; j < k; j++) { const t = a0 + th * j / k; pts.push([cx + Math.abs(r) * Math.cos(t), cy + Math.abs(r) * Math.sin(t)]); }
        }
      }
      pts.push([b.x, b.y]);
    }
    return pts;
  }
  function bspline(p, cp, U, w) {
    const n = cp.length, out = [], a = U[p], b = U[n], steps = Math.min(400, n * 12);
    for (let s = 0; s <= steps; s++) {
      let u = a + (b - a) * s / steps; if (s === steps) u = b - 1e-9 * (b - a || 1);
      let k = p; while (k < n - 1 && U[k + 1] <= u) k++;
      const d = [];
      for (let j = 0; j <= p; j++) { const i = k - p + j, ww = w ? w[i] : 1; d.push([cp[i][0] * ww, cp[i][1] * ww, ww]); }
      for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) {
        const i = k - p + j, den = U[i + p - r + 1] - U[i], al = den ? (u - U[i]) / den : 0;
        for (let q = 0; q < 3; q++) d[j][q] = (1 - al) * d[j - 1][q] + al * d[j][q];
      }
      out.push([d[p][0] / d[p][2], d[p][1] / d[p][2]]);
    }
    return out;
  }
  function dxfPolys(text) {
    const ctx = dxfParse(text);
    // POLYLINE + VERTEX + SEQEND → вершины внутрь POLYLINE
    const fold = list => {
      const r = []; let pl = null;
      for (const e of list) {
        if (e.t === 'POLYLINE') { pl = e; e.verts = []; r.push(e); continue; }
        if (e.t === 'VERTEX' && pl) { pl.verts.push({ x: first(e.g, 10), y: first(e.g, 20), b: first(e.g, 42) }); continue; }
        if (e.t === 'SEQEND') { pl = null; continue; }
        r.push(e);
      }
      return r;
    };
    for (const b of ctx.blocks.values()) b.ents = fold(b.ents);
    const out = [];
    for (const e of fold(ctx.ents)) entPolys(e, out, ctx, 0);
    return out.filter(p => p.length > 1 && p.every(([x, y]) => isFinite(x) && isFinite(y)));
  }

  /* ---------- холст ---------- */
  function fitSize(w, h, max, up) { const k = Math.min(max / w, max / h, up ? Infinity : 1); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; }
  async function encode(cv) { return cv.convertToBlob({ type: 'image/webp', quality: 0.85 }); }
  async function fromBitmap(bm, max) {
    const [w, h] = fitSize(bm.width, bm.height, max, false);
    const cv = new OffscreenCanvas(w, h), c = cv.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    c.imageSmoothingQuality = 'high'; c.drawImage(bm, 0, 0, w, h);
    bm.close && bm.close();
    return encode(cv);
  }
  async function fromExtract(im, max, big) {
    if (!im) return null;
    if (im.bytes) {
      const blob = new Blob([im.bytes], { type: im.type });
      if (big) return blob;
      return fromBitmap(await createImageBitmap(blob), max);
    }
    const cv = new OffscreenCanvas(im.dib.w, im.dib.h);
    cv.getContext('2d').putImageData(new ImageData(im.dib.rgba, im.dib.w, im.dib.h), 0, 0);
    if (big) return cv.convertToBlob({ type: 'image/png' });
    return fromBitmap(cv.transferToImageBitmap(), max);
  }
  function drawPolys(polys, max) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of polys) for (const [x, y] of p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (!isFinite(x0)) return null;
    const bw = Math.max(x1 - x0, 1e-9), bh = Math.max(y1 - y0, 1e-9), pad = Math.max(2, Math.round(max * 0.04));
    const [w, h] = fitSize(Math.max(bw, (bw + bh) / 50), Math.max(bh, (bw + bh) / 50), max - 2 * pad, true);
    const k = Math.min(w / bw, h / bh);
    const cv = new OffscreenCanvas(w + 2 * pad, h + 2 * pad), c = cv.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
    c.strokeStyle = '#1d2330'; c.lineWidth = max > 400 ? 1.2 : 1; c.lineJoin = 'round';
    const ox = pad + (w - bw * k) / 2, oy = pad + (h - bh * k) / 2;
    c.beginPath();
    for (const p of polys) {
      c.moveTo(ox + (p[0][0] - x0) * k, oy + (y1 - p[0][1]) * k);
      for (let i = 1; i < p.length; i++) c.lineTo(ox + (p[i][0] - x0) * k, oy + (y1 - p[i][1]) * k);
    }
    c.stroke();
    return cv;
  }

  // Главная функция: файл → Blob (webp) или null (превью нет)
  async function make(file, kind, max, big) {
    if (kind === 'img') {
      if (big) return file;
      return fromBitmap(await createImageBitmap(file), max);
    }
    if (kind === 'dxf') {
      if (file.size > 80e6) return null;
      const text = new TextDecoder('latin1').decode(await file.arrayBuffer());
      if (!/\n\s*0\s*\r?\n\s*SECTION/.test(text.slice(0, 4096)) && !text.startsWith('  0')) return null;
      const cv = drawPolys(dxfPolys(text), max);
      return cv ? (big ? cv.convertToBlob({ type: 'image/png' }) : encode(cv)) : null;
    }
    if (kind === 'dwg') return fromExtract(await dwg(file), max, big);
    if (kind === 'sw' || kind === 'inv') {
      const head = await rd(file, 0, 8);
      if (head[0] === 0xd0 && head[1] === 0xcf) {
        if (file.size > 200e6) return null;
        return fromExtract(ole(await rd(file, 0, file.size)), max, big);
      }
      if (kind === 'sw') return fromExtract(await swModern(file), max, big);
      return null;
    }
    return null;
  }
  return { kindOf, make, inflateRaw, dib, dwg, swModern, ole, cfb, dxfPolys, imgSig };
})();

if (typeof module !== 'undefined') module.exports = TH;
else if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = async ev => {
    const { id, file, kind, max, big } = ev.data;
    try {
      const blob = await TH.make(file, kind, max, big);
      self.postMessage({ id, blob });
    } catch (e) {
      self.postMessage({ id, err: ((e && e.name) || 'Error') + ': ' + ((e && e.message) || String(e)) });
    }
  };
}
