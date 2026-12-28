// Автотест 3.6: «Сканировать и сравнить» по центру, «Закрыть все» справа; «Отчёт для чата» в «Журнале» и в меню, закрывается.
const { chromium } = require('playwright');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
const feed = p => p.evaluate(() => {
  const f = (side, root, list) => { const files = list.map(n => { const x = new File([new Uint8Array(5)], n); Object.defineProperty(x, 'webkitRelativePath', { value: root + '/' + n }); return x; });
    const inp = document.querySelector(`#side-${side} [data-f="dirinput"]`); Object.defineProperty(inp, 'files', { configurable: true, value: files }); inp.dispatchEvent(new Event('change')); };
  f('A', 'Проект', ['a.pdf', 'b.pdf']); f('B', 'Бэкап', ['a.pdf', 'c.pdf']);
});
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  console.log('Кнопки');
  const g = await p.evaluate(() => { const c = document.getElementById('foldersCard').getBoundingClientRect(), s = document.getElementById('btnCompare').getBoundingClientRect(), x = document.getElementById('btnClear').getBoundingClientRect();
    return { mid: Math.round(s.left + s.width / 2 - (c.left + c.width / 2)), w: Math.round(s.width), right: Math.round(c.right - x.right), xText: document.getElementById('btnClear').textContent, rep: !!document.querySelector('#foldersCard #btnReport') }; });
  console.log('       ', JSON.stringify(g));
  check(Math.abs(g.mid) <= 2 && g.w >= 340, '«Сканировать и сравнить» по центру, шириной ≥ 340 px');
  check(g.xText === 'Закрыть все' && g.right <= 30, '«Закрыть все» — справа');
  check(!g.rep, 'в блоке кнопок «Отчёта для чата» нет');
  await feed(p); await p.waitForFunction(() => typeof CMP !== 'undefined' && CMP); await p.waitForTimeout(200);
  console.log('Отчёт в «Журнале»');
  check(await p.$eval('#btnReport', e => !!e.closest('#logCard')), 'кнопка «Отчёт для чата» — в блоке «Журнал»');
  await p.click('#logCard summary'); await p.click('#btnReport');
  check(await p.isVisible('#reportBox') && (await p.inputValue('#reportText')).includes('c.pdf'), 'отчёт открывается в «Журнале»');
  await p.click('#btnReportClose');
  check(await p.isHidden('#reportBox'), '«Закрыть отчёт» прячет его');
  await p.click('#logCard summary');
  console.log('Отчёт из меню ☰');
  await p.click('#menuBtn'); await p.click('[data-m="rep"]'); await p.waitForTimeout(200);
  check(await p.evaluate(() => document.getElementById('logCard').open) && await p.isVisible('#reportBox') && await p.evaluate(() => document.getElementById('reportBox').getBoundingClientRect().top < innerHeight), 'меню → «Отчёт для чата»: «Журнал» раскрыт, отчёт виден');
  await p.click('#btnReportClose');
  // блок «Журнал» скрыт в «Виде страницы» — из меню отчёт всё равно открывается
  await p.evaluate(() => { document.getElementById('logCard').hidden = true; });
  await p.click('#menuBtn'); await p.click('[data-m="rep"]'); await p.waitForTimeout(200);
  check(await p.isVisible('#reportBox'), 'если «Журнал» скрыт — отчёт из меню всё равно показывается');
  console.log('Закрыть все');
  await p.click('#btnClear'); await p.waitForTimeout(200);
  check(await p.evaluate(() => !S.A.result && !S.B.result && document.getElementById('reportBox').hidden), '«Закрыть все» закрывает папки, результат и отчёт');
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await p.screenshot({ path: '/home/claude/work/actions-pc.png' });
  console.log('Телефон 393');
  const m = await (await b.newContext({ viewport: { width: 393, height: 820 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true })).newPage();
  await m.goto('http://localhost:8765/'); await m.waitForTimeout(300);
  const ph = await m.evaluate(() => { const c = document.getElementById('btnCompare').getBoundingClientRect(), x = document.getElementById('btnClear').getBoundingClientRect(); return [document.documentElement.scrollWidth, innerWidth, c.left, c.right, c.top, x.top]; }); console.log('       ', ph.join(' ')); check(ph[0] <= ph[1] + 1 && ph[3] <= ph[1] && ph[5] === 0, 'на телефоне «Сравнить» в пределах экрана, «Закрыть все» — в меню ☰, без горизонтальной прокрутки');
  await b.close();
  console.log(fails ? `\nИТОГ: FAIL ${fails}` : '\nИТОГ: всё прошло'); process.exit(fails ? 1 : 0);
})();
