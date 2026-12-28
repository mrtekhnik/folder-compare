// Автотест миниатюр: SolidWorks, Inventor, DWG, DXF, PDF, JPG/PNG; кэш; крупный просмотр; телефон; запасной способ.
// Нужен сервер: node serve.js <приложение> 8765 (образцы — /tdata/).
const { chromium } = require('playwright');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
const SHOT = process.env.SHOT || '/tmp';
const A = ['fin.slddrw', 'pad.sldprt', 'mx28.sldasm', 'plate.ipt', 'back.idw', 'ex2018.dwg', 'ex2000.dwg', 'plate.dxf', 'drawing.pdf', 'photo.jpg', 'notes.txt'];
const B = ['fin.slddrw', 'mx28.sldasm', 'plate.ipt', 'back.idw', 'ex2018.dwg', 'ex2007.dwg', 'plate.dxf', 'drawing.pdf', 'photo.jpg', 'new.png', 'notes.txt'];
const src = n => n === 'photo.jpg' ? null : n;
async function setup(p, keep) {
  await p.evaluate(async ({ A, B, keep }) => {
    const root = await navigator.storage.getDirectory();
    if (!keep) {
    await new Promise(r => { const q = indexedDB.deleteDatabase('sravnenie-papok-v0'); q.onsuccess = q.onerror = q.onblocked = r; });
    for await (const [n] of root.entries()) await root.removeEntry(n, { recursive: true });
    const mk = async (dname, list, photo) => {
      const d = await (await root.getDirectoryHandle(dname, { create: true })).getDirectoryHandle('Чертежи', { create: true });
      for (const n of list) {
        const from = n === 'photo.jpg' ? photo : n;
        const buf = await (await fetch('/tdata/' + from)).arrayBuffer();
        const w = await (await d.getFileHandle(n, { create: true })).createWritable(); await w.write(buf); await w.close();
      }
    };
    await mk('A', A, 'photo_a.jpg'); await mk('B', B, 'photo_b.jpg');
    }
    window.__drop = async (id, path) => {
      let d = root; for (const n of path.split('/')) d = await d.getDirectoryHandle(n);
      const ev = new Event('drop', { bubbles: true, cancelable: true });
      Object.defineProperty(ev, 'dataTransfer', { value: { items: [{ kind: 'file', getAsFileSystemHandle: () => Promise.resolve(d) }] } });
      document.getElementById('side-' + id).dispatchEvent(ev);
    };
  }, { A, B, keep: !!keep });
}
const compare = async p => {
  await p.evaluate(() => { __drop('A', 'A'); __drop('B', 'B'); }); await p.waitForTimeout(400);
  await p.click('#btnCompare'); await p.waitForFunction(() => typeof CMP !== 'undefined' && CMP, null, { timeout: 10000 }); await p.waitForTimeout(300);
};
const settle = p => p.waitForFunction(() => { const t = [...document.querySelectorAll('#vcontent .thb[data-k]')]; return t.length && t.every(e => !e.classList.contains('wait')); }, null, { timeout: 60000 }).catch(() => {});
const states = p => p.$$eval('#vcontent .thb', els => els.map(e => {
  const r = e.closest('.vr'), name = (e.closest('.an,.bn,.nm').querySelector('.n1,.nt') || {}).textContent;
  const img = e.querySelector('img');
  return { s: e.dataset.s, name, cls: e.className, txt: img ? 'IMG ' + img.naturalWidth + 'x' + img.naturalHeight : e.textContent, ok: !!(img && img.naturalWidth > 8) };
}));

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear());
  await p.evaluate(() => new Promise(r => { const q = indexedDB.deleteDatabase('sravnenie-thumbs'); q.onsuccess = q.onerror = q.onblocked = r; }));
  await p.reload(); await p.waitForTimeout(300);
  await setup(p); await compare(p);
  console.log('ПК: по умолчанию миниатюр нет');
  check(!(await p.isChecked('#thumbs')) && await p.locator('#vcontent .thb').count() === 0, 'галочка «Миниатюры» выключена, картинок в строках нет');
  await p.waitForTimeout(300); const rh = await p.$eval('#vcontent .vr.t', e => Math.round(e.getBoundingClientRect().height) + ' ' + document.getElementById('vtable').className); console.log('       ', rh);
  check(rh.startsWith('28 '), 'строки обычной высоты (28 px)');

  console.log('Миниатюры включены');
  const t0 = Date.now();
  await p.check('#thumbs'); await settle(p);
  const st = await states(p); const dt = Date.now() - t0;
  st.forEach(x => console.log('       ', x.s.toUpperCase(), (x.name || '').padEnd(14), x.txt));
  const exp = n => st.filter(x => x.name === n);
  for (const n of ['fin.slddrw', 'pad.sldprt', 'mx28.sldasm', 'plate.ipt', 'back.idw', 'ex2018.dwg', 'ex2000.dwg', 'ex2007.dwg', 'plate.dxf', 'drawing.pdf', 'photo.jpg', 'new.png'])
    check(exp(n).length && exp(n).every(x => x.ok), `миниатюра ${n}: ${exp(n).map(x => x.s.toUpperCase() + ' ' + x.txt).join(', ')}`);
  check(exp('notes.txt').every(x => x.txt === 'TXT' && x.cls.includes('na')), 'для .txt — подпись типа TXT без картинки');
  console.log('       пустых:', st.filter(x => x.cls.includes('empty')).length, st.length);
  check(st.length === 22, 'где файла нет (только в A / только в B) — миниатюры нет, ячейка заштрихована');
  console.log('       построено за', dt, 'мс');
  check(await p.$eval('#vcontent .vr.t', e => Math.round(e.getBoundingClientRect().height)) === 64, 'строки файлов 64 px');
  check(await p.$eval('#vcontent .vr.g', e => Math.round(e.getBoundingClientRect().height)) === 32, 'строка папки 32 px');
  check(await p.$eval('#vcontent .thb', e => Math.round(e.getBoundingClientRect().width)) === 56, 'миниатюра 56 px');
  check(await p.evaluate(() => document.querySelector('.vwrap').scrollWidth <= document.querySelector('.vwrap').clientWidth + 1), 'без горизонтальной прокрутки на 1500 px');
  await p.$eval('#resultsCard', e => e.scrollIntoView()); await p.screenshot({ path: SHOT + '/thumbs-pc.png' });
  check(await p.evaluate(async () => (await TDB.count()) >= 12), 'миниатюры сохранены в IndexedDB');

  console.log('Крупный просмотр');
  await p.click('#vcontent .vr.st-chg .thb[data-k]');
  await p.waitForFunction(() => document.querySelectorAll('#pvDlg .img img').length === 2, null, { timeout: 15000 }).catch(() => {});
  const pv = await p.evaluate(() => ({ vis: !document.getElementById('pvDlg').hidden, t: document.getElementById('pvTitle').textContent, imgs: [...document.querySelectorAll('#pvDlg .img img')].map(i => i.naturalWidth), caps: [...document.querySelectorAll('#pvDlg .cap')].map(c => c.textContent) }));
  console.log('       ', pv.t, '|', pv.caps.join(' | '), '|', pv.imgs.join(','));
  check(pv.vis && pv.imgs.length === 2 && pv.imgs.every(w => w >= 400), 'изменённый файл: A и B крупно рядом');
  await p.screenshot({ path: SHOT + '/thumbs-preview.png' });
  const t1 = pv.t; await p.keyboard.press('ArrowRight'); await p.waitForTimeout(800);
  check((await p.textContent('#pvTitle')) !== t1, '→ показывает следующий файл');
  await p.keyboard.press('Escape');
  check(await p.isHidden('#pvDlg'), 'Esc закрывает просмотр');
  // SolidWorks крупно — встроенное превью 640×480
  await p.evaluate(() => { const el = [...document.querySelectorAll('#vcontent .thb[data-k]')].find(e => e.closest('.an,.bn').textContent.includes('fin.slddrw')); el.click(); });
  await p.waitForFunction(() => document.querySelectorAll('#pvDlg .img img').length === 2, null, { timeout: 15000 }).catch(() => {});
  check(await p.evaluate(() => [...document.querySelectorAll('#pvDlg .img img')].every(i => i.naturalWidth === 640)), 'чертёж SolidWorks крупно: 640×480');
  await p.click('#pvClose');
  // PDF крупно — резко: под размер окна с учётом плотности экрана, PNG без потерь
  for (const dpr of [1, 2]) {
    const pg = dpr === 1 ? p : await (await b.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 2 })).newPage();
    if (dpr === 2) { await pg.goto('http://localhost:8765/'); await pg.waitForTimeout(300); await setup(pg); await compare(pg); if (!(await pg.isChecked('#thumbs'))) await pg.check('#thumbs'); await settle(pg); }
    for (const nm of ['drawing.pdf', 'plate.dxf']) {
      await pg.evaluate(n => { [...document.querySelectorAll('#vcontent .thb[data-k]')].find(e => e.closest('.an,.bn').textContent.includes(n)).click(); }, nm);
      await pg.waitForFunction(() => document.querySelectorAll('#pvDlg .img img').length === 2 && [...document.querySelectorAll('#pvDlg .img img')].every(i => i.complete && i.naturalWidth), null, { timeout: 20000 }).catch(() => {});
      const r = await pg.evaluate(async () => { const bx = document.querySelector('#pvA .img'), im = bx.querySelector('img'); const bl = await (await fetch(im.src)).blob();
        return { nw: im.naturalWidth, nh: im.naturalHeight, w: Math.round(im.getBoundingClientRect().width), h: Math.round(im.getBoundingClientRect().height), type: bl.type, dpr: devicePixelRatio }; });
      console.log('       ', nm, 'dpr', r.dpr, 'картинка', r.nw + 'x' + r.nh, 'на экране', r.w + 'x' + r.h, r.type);
      check(r.type === 'image/png' && r.nw >= r.w * r.dpr * 0.97 && r.nw <= r.w * r.dpr * 1.1 + 2, `${nm} крупно (экран ×${dpr}): точек картинки = точкам экрана, PNG — резко`);
      await pg.click('#pvA .img img'); await pg.waitForTimeout(200);
      await pg.waitForFunction(() => document.querySelectorAll('#pvDlg .img.zoom').length === 2 && !document.querySelector('#pvDlg .img.busy') && !PV.placing, null, { timeout: 20000 }).catch(() => {});
      const z = await pg.evaluate(() => { const a = document.querySelector('#pvA .img'), b2 = document.querySelector('#pvB .img'), im = a.querySelector('img');
        a.scrollLeft = (a.scrollWidth - a.clientWidth) * 0.7; return new Promise(res => setTimeout(() => res({ nw: im.naturalWidth, shown: Math.round(im.getBoundingClientRect().width), dpr: devicePixelRatio, fa: a.scrollLeft / (a.scrollWidth - a.clientWidth), fb: b2.scrollLeft / (b2.scrollWidth - b2.clientWidth) }), 200)); });
      check(z.shown >= r.w * 2.8 && Math.abs(z.nw / z.dpr - z.shown) <= 2, `${nm}: щелчок — увеличение ×3, перерисовано резко (${z.nw} точек на ${z.shown} px)`);
      check(Math.abs(z.fa - z.fb) < 0.02, `${nm}: при увеличении A и B прокручиваются вместе`);
      // перетаскивание левой кнопкой
      const before = await pg.evaluate(() => { const a = document.querySelector('#pvA .img'); a.scrollLeft = (a.scrollWidth - a.clientWidth) / 2; a.scrollTop = (a.scrollHeight - a.clientHeight) / 2; return { l: a.scrollLeft, t: a.scrollTop }; });
      await pg.waitForTimeout(100);
      const bx = await pg.$eval('#pvA .img', e => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
      await pg.mouse.move(bx.x, bx.y); await pg.mouse.down(); await pg.mouse.move(bx.x - 60, bx.y - 30, { steps: 4 }); await pg.mouse.move(bx.x - 150, bx.y - 80, { steps: 6 });
      check(await pg.evaluate(() => document.querySelector('#pvA .img').classList.contains('drag')), `${nm}: при нажатии курсор «рука сжата»`);
      await pg.mouse.up(); await pg.waitForTimeout(250);
      const after = await pg.evaluate(() => { const a = document.querySelector('#pvA .img'), b2 = document.querySelector('#pvB .img');
        return { l: a.scrollLeft, t: a.scrollTop, zoom: !!document.querySelector('#pvDlg .img.zoom'), fa: a.scrollLeft / (a.scrollWidth - a.clientWidth), fb: b2.scrollLeft / (b2.scrollWidth - b2.clientWidth) }; });
      check(Math.abs(after.l - before.l - 150) <= 3 && Math.abs(after.t - before.t - 80) <= 3 && after.zoom, `${nm}: перетаскивание сдвигает картинку (${Math.round(after.l - before.l)}, ${Math.round(after.t - before.t)}) и не сбрасывает увеличение`);
      check(Math.abs(after.fa - after.fb) < 0.02, `${nm}: при перетаскивании B едет вместе с A`);
      await pg.click('#pvA .img img'); await pg.waitForTimeout(150);
      check(await pg.evaluate(() => !document.querySelector('#pvDlg .img.zoom')), `${nm}: второй щелчок — обратно`);
      if (dpr === 1 && nm === 'drawing.pdf') await pg.screenshot({ path: SHOT + '/pv-pdf.png' });
      await pg.keyboard.press('Escape');
    }
  }

  console.log('Кэш: после перезапуска миниатюры берутся из браузера');
  await p.reload(); await p.waitForTimeout(300);
  await setup(p, true); await compare(p);
  check(await p.isChecked('#thumbs'), 'галочка «Миниатюры» запомнилась');
  const t2 = Date.now(); await settle(p); const dt2 = Date.now() - t2;
  const st2 = await states(p);
  const fromCache = await p.evaluate(() => ({ seq: THUMB.seq, pdf: PDFJS }));
  check(st2.filter(x => x.ok).length === st.filter(x => x.ok).length && fromCache.seq === 0 && !fromCache.pdf, `все из кэша: фоновые потоки и pdf.js не запускались (${dt2} мс)`);
  await p.evaluate(() => { openWin('winSet'); });
  await p.waitForFunction(() => /в кэше: \d+/.test(document.getElementById('thInfo').textContent), null, { timeout: 5000 }).catch(() => {});
  const info = await p.textContent('#thInfo'); console.log('       ', info);
  check(+((info.match(/в кэше: (\d+)/) || [])[1]) >= 12, 'в Настройках видно, сколько миниатюр хранится');
  await p.click('#thClear'); await p.waitForTimeout(400);
  check(/в кэше: 0 шт\./.test(await p.textContent('#thInfo')), '«Очистить миниатюры» очищает кэш');
  await p.waitForTimeout(300); await settle(p);
  check((await states(p)).filter(x => x.ok).length === st.filter(x => x.ok).length, 'после очистки миниатюры строятся заново');

  console.log('Вид «Список»');
  await p.evaluate(() => closeWins()); await p.waitForTimeout(400);
  await p.click('#viewSeg [data-v="list"]'); await p.waitForTimeout(200); await settle(p);
  const ls = await p.$$eval('#vcontent .vr.f', els => els.map(e => e.querySelectorAll('.thb').length));
  check(ls.length === 13 && ls.every(n => n === 2), 'в списке у каждой строки две миниатюры (A и B)');
  check(await p.$eval('#vcontent .vr.f', e => Math.round(e.getBoundingClientRect().height)) === 64, 'строки списка 64 px');
  await p.click('#viewSeg [data-v="two"]');
  await p.uncheck('#thumbs'); await p.waitForTimeout(200);
  check(await p.locator('#vcontent .thb').count() === 0 && await p.$eval('#vcontent .vr.t', e => Math.round(e.getBoundingClientRect().height)) === 28, 'выключение возвращает обычные строки');
  check(errs.length === 0, 'ошибок страницы нет' + (errs.length ? ': ' + errs.join(' | ') : ''));

  console.log('Запасной способ (окно Windows)');
  const q = await b.newPage({ viewport: { width: 1400, height: 900 } }); const qe = []; q.on('pageerror', e => qe.push(e.message));
  await q.goto('http://localhost:8765/'); await q.waitForTimeout(300);
  await q.evaluate(async ({ A, B }) => {
    const feedR = async (side, root, list, photo) => {
      const files = [];
      for (const n of list) { const buf = await (await fetch('/tdata/' + (n === 'photo.jpg' ? photo : n))).arrayBuffer(); const f = new File([buf], n, { lastModified: 1739000000000 }); Object.defineProperty(f, 'webkitRelativePath', { value: root + '/' + n }); files.push(f); }
      const inp = document.querySelector(`#side-${side} [data-f="dirinput"]`);
      Object.defineProperty(inp, 'files', { configurable: true, value: files }); inp.dispatchEvent(new Event('change'));
    };
    await feedR('A', 'A', A, 'photo_a.jpg'); await feedR('B', 'B', B, 'photo_b.jpg');
  }, { A, B });
  await q.waitForTimeout(500);
  if (!(await q.isChecked('#thumbs'))) await q.check('#thumbs');
  await settle(q);
  const sq = await states(q);
  check(sq.filter(x => x.ok).length === 20, 'миниатюры строятся и для папок, открытых через окно Windows: ' + sq.filter(x => x.ok).length);
  const same = await q.evaluate(() => { const ks = [...document.querySelectorAll('#vcontent .vr.st-same .thb[data-k]')].map(e => e.dataset.k); return ks.length && ks.length / new Set(ks).size; });
  check(same === 2, 'идентичный файл в A и B (то же имя, размер, дата) — одна миниатюра на обе стороны');
  check(qe.length === 0, 'ошибок нет' + (qe.length ? ': ' + qe : ''));

  console.log('Телефон 393');
  const ctx = await b.newContext({ viewport: { width: 393, height: 820 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
  const m = await ctx.newPage(); const me = []; m.on('pageerror', e => me.push(e.message));
  await m.goto('http://localhost:8765/'); await m.waitForTimeout(300);
  await setup(m); await compare(m);
  await m.evaluate(() => document.getElementById('resultsCard').classList.add('filt'));   // «Фильтры ▾» раскрыты
  if (!(await m.isChecked('#thumbs'))) await m.check('#thumbs');
  await settle(m);
  const mr = await m.$$eval('#vcontent .vr.t', els => els.map(e => ({ h: Math.round(e.getBoundingClientRect().height), fit: e.getBoundingClientRect().right <= innerWidth + 1 })));
  check(mr.length && mr.every(r => r.h === 104 && r.fit), 'строки 104 px, в ширину экрана');
  check(await m.$eval('#vcontent .thb', e => Math.round(e.getBoundingClientRect().width)) === 44, 'миниатюры 44 px');
  check(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'страница без горизонтальной прокрутки');
  check((await states(m)).filter(x => x.ok).length === 20, 'миниатюры показаны');
  await m.$eval('#resultsCard', e => e.scrollIntoView()); await m.screenshot({ path: SHOT + '/thumbs-phone.png' });
  await m.click('#vcontent .vr.st-chg .thb[data-k]');
  await m.waitForFunction(() => document.querySelectorAll('#pvDlg .img img').length === 2, null, { timeout: 15000 }).catch(() => {});
  check(await m.evaluate(() => { const r = document.querySelector('#pvDlg .box').getBoundingClientRect(); return r.width <= innerWidth && document.querySelectorAll('#pvDlg .img img').length === 2; }), 'просмотр на телефоне: A над B, во весь экран');
  await m.screenshot({ path: SHOT + '/thumbs-phone-pv.png' });
  check(me.length === 0, 'ошибок нет' + (me.length ? ': ' + me : ''));
  await b.close();
  console.log(fails ? `\nИТОГ: FAIL ${fails}` : '\nИТОГ: всё прошло'); process.exit(fails ? 1 : 0);
})();
