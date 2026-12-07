// Автотест 2.9: «Типы файлов» (отбор по расширениям) и «Файлы: Все · Только из A · Только из B».
const { chromium } = require('playwright');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
const setup = p => p.evaluate(async () => {
  const root = await navigator.storage.getDirectory();
  for await (const [n] of root.entries()) await root.removeEntry(n, { recursive: true });
  const dir = async (d, path) => { for (const n of path.split('/')) d = await d.getDirectoryHandle(n, { create: true }); return d; };
  const put = async (d, name, n) => { const f = await d.getFileHandle(name, { create: true }); const w = await f.createWritable(); await w.write(new Uint8Array(n)); await w.close(); };
  const A = await dir(root, 'Проект'), B = await dir(root, 'Бэкап');
  // A: 3 pdf, 4 dxf, 2 ipt, 1 txt;  B: 2 pdf (1 изменён), 4 dxf (1 изменён, 1 новый), 1 ipt, 1 png
  for (const [n, s] of [['1.pdf', 10], ['2.pdf', 11], ['3.pdf', 12], ['a.dxf', 20], ['b.dxf', 21], ['c.dxf', 22], ['d.dxf', 23], ['k.ipt', 30], ['m.ipt', 31], ['r.txt', 5]]) await put(A, n, s);
  for (const [n, s] of [['1.pdf', 10], ['2.pdf', 99], ['a.dxf', 20], ['b.dxf', 88], ['c.dxf', 22], ['e.dxf', 24], ['k.ipt', 30], ['f.png', 40]]) await put(B, n, s);
  window.__drop = async (id, name) => {
    const d = await root.getDirectoryHandle(name);
    const ev = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', { value: { items: [{ kind: 'file', getAsFileSystemHandle: () => Promise.resolve(d) }] } });
    document.getElementById('side-' + id).dispatchEvent(ev);
  };
});
const compare = async p => { await p.evaluate(() => { __drop('A', 'Проект'); __drop('B', 'Бэкап'); }); await p.waitForTimeout(400); await p.click('#btnCompare'); await p.waitForFunction(() => typeof CMP !== 'undefined' && CMP); await p.waitForTimeout(200); };
const st = p => p.evaluate(() => ({ c: { ...CMP.counts }, n: CMP.pairs.length, names: CMP.pairs.map(x => x.name).sort().join(' '),
  chips: [...document.querySelectorAll('#summary .chip')].map(e => e.dataset.st).join(','), sum: document.getElementById('summary').textContent,
  ext: [...document.querySelectorAll('#extChips .xchip')].map(e => (e.classList.contains('on') ? '*' : '') + e.textContent).join(' '), cExt: document.getElementById('cExt').value,
  base: (document.querySelector('#baseSeg button.on') || {}).textContent }));
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  check(await p.isHidden('#filterBar'), 'до сравнения строки фильтров нет');
  await setup(p); await compare(p);
  let s = await st(p);
  console.log('      ', s.ext, '|', s.base, '|', JSON.stringify(s.c));
  check(await p.isVisible('#filterBar') && s.base === 'Все', 'после сравнения: «Файлы: Все» выбрано');
  check(s.ext === 'DXF 8 PDF 5 IPT 3 PNG 1 TXT 1' && await p.$eval('#extChips .xall', e => e.classList.contains('on')), 'типы файлов с числом (A+B), по убыванию; «Все типы» включено');
  check(s.n === 12 && s.c.del === 4 && s.c.new === 2 && s.c.chg === 2 && s.c.same === 4, 'без фильтров: 12 файлов');

  console.log('Типы файлов');
  await p.click('#extChips .xchip[data-e="pdf"]'); s = await st(p);
  check(s.names === '1.pdf 2.pdf 3.pdf' && s.cExt === 'pdf' && s.ext.startsWith('DXF 8 *PDF 5'), 'щелчок по PDF — только PDF; в Настройках «Только расширения» = pdf');
  check(/только типы: pdf/.test(s.sum), 'в сводке видно «только типы: pdf»');
  check(await p.locator('#vcontent .vr.t').count() === 3, 'в таблице 3 строки PDF');
  await p.click('#extChips .xchip[data-e="dxf"]'); s = await st(p);
  check(s.n === 8 && s.cExt === 'pdf, dxf', 'щелчок по DXF — добавлен: PDF и DXF, 8 файлов');
  check(s.ext.startsWith('*DXF 8 *PDF 5'), 'числа у плашек не меняются при отборе');
  await p.click('#extChips .xchip[data-e="pdf"]'); s = await st(p);
  check(s.n === 5 && s.cExt === 'dxf', 'повторный щелчок по PDF — убран');
  await p.click('#extChips .xall'); s = await st(p);
  check(s.n === 12 && s.cExt === '' && !/только типы/.test(s.sum), '«Все типы» — фильтр снят');
  await p.click('#settingsCard summary'); await p.fill('#cExt', 'ipt'); await p.dispatchEvent('#cExt', 'change'); await p.click('#settingsCard summary'); s = await st(p);
  check(s.n === 2 && s.ext.includes('*IPT 3'), 'ввод в Настройках отражается на плашках');
  await p.click('#extChips .xall');

  console.log('Файлы: только из A / только из B');
  await p.click('#baseSeg [data-b="a"]'); s = await st(p);
  check(s.n === 10 && s.c.new === 0 && s.c.del === 4 && !s.chips.includes('new') && s.base === 'Только из A', 'только из A: файлы «только в B» не показаны и не считаются, плашки «Только в B» нет');
  check(/только файлы из A \(не показано «только в B»: 2\)/.test(s.sum), 'в сводке: только файлы из A, не показано 2');
  check(!(await p.$$eval('#vcontent .vr.t', els => els.some(e => e.classList.contains('st-new')))), 'в таблице нет строк «+»');
  await p.click('#baseSeg [data-b="b"]'); s = await st(p);
  check(s.n === 8 && s.c.del === 0 && s.c.new === 2 && !s.chips.includes('del'), 'только из B: 8 файлов, «Только в A» нет');
  await p.click('#extChips .xchip[data-e="dxf"]'); s = await st(p);
  check(s.names === 'a.dxf b.dxf c.dxf e.dxf', 'вместе с типом: только DXF из B');
  await p.click('#btnReport').catch(() => {}); await p.waitForTimeout(300);
  const rep = await p.evaluate(() => buildReport());
  check(rep.includes('Файлы: только из B') && rep.includes('только расширения: dxf'), 'в отчёте указаны оба фильтра');
  console.log('Запоминание');
  await p.reload(); await p.waitForTimeout(300); await setup(p); await compare(p); s = await st(p);
  check(s.base === 'Только из B' && s.cExt === 'dxf' && s.n === 4, 'после перезапуска выбор сохранился');
  await p.click('#baseSeg [data-b="all"]'); await p.click('#extChips .xall'); s = await st(p);
  check(s.n === 12, 'возврат к «Все» и «Все типы»');
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log('Телефон 393');
  const m = await (await b.newContext({ viewport: { width: 393, height: 820 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true })).newPage();
  await m.goto('http://localhost:8765/'); await m.waitForTimeout(300); await setup(m); await compare(m);
  check(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.getElementById('filterBar').getBoundingClientRect().right <= innerWidth + 1), 'строка фильтров переносится, без горизонтальной прокрутки');
  await m.$eval('#filterBar', e => e.scrollIntoView()); await m.screenshot({ path: '/home/claude/work/filters-phone.png' });
  await p.$eval('#filterBar', e => e.scrollIntoView()); await p.screenshot({ path: '/home/claude/work/filters-pc.png' });
  await b.close();
  console.log(fails ? `\nИТОГ: FAIL ${fails}` : '\nИТОГ: всё прошло'); process.exit(fails ? 1 : 0);
})();
