// Автотест 3.1: компактная панель — «Показать» (галочки статусов), «Типы ▾» (служебные по умолчанию выкл.), «Подпапки».
const { chromium } = require('playwright');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
const setup = p => p.evaluate(async () => {
  const root = await navigator.storage.getDirectory();
  for await (const [n] of root.entries()) await root.removeEntry(n, { recursive: true });
  const dir = async (d, path) => { for (const n of path.split('/')) d = await d.getDirectoryHandle(n, { create: true }); return d; };
  const put = async (d, name, n) => { const f = await d.getFileHandle(name, { create: true }); const w = await f.createWritable(); await w.write(new Uint8Array(n)); await w.close(); };
  const A = await dir(root, 'Проект'), B = await dir(root, 'Бэкап');
  for (const [n, s] of [['1.pdf', 10], ['2.pdf', 11], ['3.pdf', 12], ['a.dxf', 20], ['b.dxf', 21], ['c.dxf', 22], ['d.dxf', 23], ['k.ipt', 30], ['m.ipt', 31], ['r.txt', 5], ['proj.ipj', 3], ['x.log', 4], ['README', 2]]) await put(A, n, s);
  for (const [n, s] of [['1.pdf', 10], ['2.pdf', 99], ['a.dxf', 20], ['b.dxf', 88], ['c.dxf', 22], ['e.dxf', 24], ['k.ipt', 30], ['f.png', 40], ['proj.ipj', 9]]) await put(B, n, s);
  window.__drop = async (id, name) => {
    const d = await root.getDirectoryHandle(name);
    const ev = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', { value: { items: [{ kind: 'file', getAsFileSystemHandle: () => Promise.resolve(d) }] } });
    document.getElementById('side-' + id).dispatchEvent(ev);
  };
});
const compare = async p => { await p.evaluate(() => { __drop('A', 'Проект'); __drop('B', 'Бэкап'); }); await p.waitForTimeout(400); await p.click('#btnCompare'); await p.waitForFunction(() => typeof CMP !== 'undefined' && CMP); await p.waitForTimeout(200); };
const st = p => p.evaluate(() => ({ c: { ...CMP.counts }, rows: [...document.querySelectorAll('#vcontent .vr.t, #vcontent .vr.f')].length,
  names: CMP.pairs.map(x => x.name).sort().join(' '),
  chips: [...document.querySelectorAll('#stChips label')].map(e => (e.querySelector('input').checked ? '' : '-') + e.dataset.st).join(','),
  sum: document.getElementById('summary').textContent, btn: document.getElementById('extBtn').textContent,
  list: [...document.querySelectorAll('#extList label')].map(l => (l.querySelector('input').checked ? '+' : '-') + l.textContent.trim().replace(/\s+/g, ' ')).join(' | ') }));
const pick = (p, e) => p.click(`#extList input[data-e="${e}"]`);
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  check(await p.isHidden('#filterBar') && await p.isHidden('#viewBar'), 'до сравнения панели нет');
  check(!(await p.$('#onlyDiff')) && !(await p.$('#baseSeg')) && !(await p.$('#cExt')), 'дублей нет: «Только различия», «Файлы: только из A/B», «Только расширения» убраны');
  await setup(p); await compare(p);
  let s = await st(p);
  console.log('      ', s.btn, '|', s.list);
  check(s.chips === 'del,same,chg,new', '«Показать»: 4 галочки по порядку панелей, все включены');
  check(s.btn === 'Типы: все рабочие (6) ▾', 'кнопка «Типы: все рабочие (6)» — служебные не считаются');
  check(s.list === '+DXF 8 | +PDF 5 | +IPT 3 | +без расширения 1 | +PNG 1 | +TXT 1 | -IPJ 2 | -LOG 1', 'в списке рабочие типы включены, служебные (IPJ, LOG) — отдельно и выключены');
  check(!s.names.includes('proj.ipj') && !s.names.includes('x.log') && /не сравниваются по типу: 3/.test(s.sum), 'служебные файлы не сравниваются, в сводке «не сравниваются по типу: 3»');
  check(s.c.same === 4 && s.c.chg === 2 && s.c.del === 5 && s.c.new === 2, 'счётчики: ' + JSON.stringify(s.c));

  console.log('Показать');
  await p.uncheck('#stChips [data-st="same"] input'); s = await st(p);
  check(s.chips === 'del,-same,chg,new' && s.rows === 9, 'снять «Идентичны» — остались только различия (9 строк)');
  await p.uncheck('#stChips [data-st="del"] input'); s = await st(p);
  check(s.rows === 4 && s.chips === '-del,-same,chg,new', 'снять ещё «Только в A» — файлы из B: изменённые и новые (4)');
  check(!(await p.$('#newerSum')), 'даты у изменённых равны — подписи «новее» у «Изменены» нет');
  await p.check('#stChips [data-st="same"] input'); await p.check('#stChips [data-st="del"] input'); s = await st(p);
  check(s.rows === 13, 'вернуть галочки — все 13 строк');

  console.log('Типы ▾');
  check(await p.isHidden('#extList'), 'список типов закрыт');
  await p.click('#extBtn'); check(await p.isVisible('#extList'), 'щелчок по «Типы» — открывается список');
  await pick(p, 'txt'); await pick(p, ''); s = await st(p);
  check(s.btn === 'Типы: 4 из 8 ▾' && !s.names.includes('r.txt') && !s.names.includes('README'), 'снять TXT и «без расширения» — «Типы: 4 из 8», эти файлы не сравниваются');
  check(await p.$eval('#extBtn', e => e.classList.contains('primary')), 'кнопка выделена, когда отбор отличается от обычного');
  check(await p.isVisible('#extList'), 'список остаётся открытым при выборе');
  await pick(p, 'ipj'); s = await st(p);
  check(s.names.includes('proj.ipj') && s.list.includes('+IPJ 2'), 'служебный IPJ можно включить');
  await p.click('#extList [data-x="none"]'); s = await st(p);
  check(s.c.same + s.c.chg + s.c.del + s.c.new === 0 && s.btn === 'Типы: 0 из 8 ▾', '«Ни одного» — ничего не сравнивается');
  await p.click('#extList [data-x="all"]'); s = await st(p);
  check(s.btn === 'Типы: все ▾' && s.names.includes('x.log'), '«Все» — включены и служебные');
  await p.click('#extList [data-x="work"]'); s = await st(p);
  check(s.btn === 'Типы: все рабочие (6) ▾', '«Рабочие» — как по умолчанию');
  await p.mouse.click(1400, 20); await p.waitForTimeout(100);
  check(await p.isHidden('#extList'), 'щелчок мимо — список закрывается');
  await p.click('#extBtn'); await p.keyboard.press('Escape'); check(await p.isHidden('#extList'), 'Esc закрывает список');

  console.log('Запоминание и отчёт');
  await p.click('#extBtn'); await pick(p, 'pdf'); await p.keyboard.press('Escape');
  await p.uncheck('#stChips [data-st="same"] input');
  const rep = await p.evaluate(() => buildReport());
  check(/Показаны: только в A, изменены, только в B/.test(rep) && /Не сравниваются типы: PDF, IPJ, LOG/.test(rep), 'в отчёте: что показано и какие типы не сравниваются');
  await p.reload(); await p.waitForTimeout(300); await setup(p); await compare(p); s = await st(p);
  check(s.chips === 'del,-same,chg,new' && s.btn === 'Типы: 5 из 8 ▾' && !s.names.includes('1.pdf'), 'после перезапуска выбор сохранился');
  await p.check('#stChips [data-st="same"] input'); await p.click('#extBtn'); await p.click('#extList [data-x="work"]');

  console.log('Переход со старых настроек');
  await p.evaluate(() => { const k = 'folder-compare-settings-v1'; const x = JSON.parse(localStorage.getItem(k)); x.onlyDiff = true; x.base = 'b'; x.ext = 'pdf, dxf'; x.hide = []; x.extOff = []; x.extOn = []; localStorage.setItem(k, JSON.stringify(x)); });
  await p.reload(); await p.waitForTimeout(300); await setup(p); await compare(p); s = await st(p);
  check(s.chips === '-del,-same,chg,new', '«Только различия» + «Только из B» → сняты «Идентичны» и «Только в A»');
  check(s.btn === 'Типы: 2 из 8 ▾' && /^[\d.]+pdf|dxf/.test(s.names) && s.names.split(' ').every(n => /\.(pdf|dxf)$/.test(n)), '«Только расширения: pdf, dxf» → в списке включены только PDF и DXF');
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await p.click('#extBtn'); await p.$eval('#resultsCard', e => e.scrollIntoView()); await p.screenshot({ path: '/home/claude/work/ctl-pc.png' }); await p.keyboard.press('Escape');

  console.log('Телефон 393');
  const m = await (await b.newContext({ viewport: { width: 393, height: 820 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true })).newPage();
  await m.goto('http://localhost:8765/'); await m.waitForTimeout(300); await setup(m); await compare(m);
  await m.evaluate(() => document.getElementById('resultsCard').classList.add('filt'));   // «Фильтры ▾» раскрыты
  await m.click('#extBtn');
  check(await m.evaluate(() => { const r = document.getElementById('extList').getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth + 1 && r.right <= innerWidth + 1 && r.left >= 0; }), 'панель и список типов в пределах экрана');
  await m.$eval('#filterBar', e => e.scrollIntoView()); await m.screenshot({ path: '/home/claude/work/ctl-phone.png' });
  await b.close();
  console.log(fails ? `\nИТОГ: FAIL ${fails}` : '\nИТОГ: всё прошло'); process.exit(fails ? 1 : 0);
})();
