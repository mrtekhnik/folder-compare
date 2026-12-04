// Автотест: «Без вложенных папок» отдельно для A и B. Нужен локальный сервер на :8765 и tests/feed.js.
// Автотест 2.3: «Без вложенных папок».
const { chromium } = require('playwright'); const feed = require('./feed.js');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  const t = Date.UTC(2026, 11, 1, 9, 0, 0);
  const A = [['a.iam', 10, t], ['b.idw', 20, t], ['КД/c.idw', 30, t], ['PDF/d.pdf', 40, t], ['PDF/sub/e.dxf', 50, t]];
  const B = [['a.iam', 10, t], ['b.idw', 21, t + 86400000], ['КД/c.idw', 30, t], ['PDF/d.pdf', 99, t], ['x.xlsx', 5, t]];
  await feed(p, 'A', 'Проект', A); await feed(p, 'B', 'Копия', B); await p.waitForTimeout(300);
  let c = await p.evaluate(() => CMP.counts);
  check(c.same === 2 && c.chg === 2 && c.new === 1 && c.del === 1, 'с вложенными: 2 =, 2 ≠, 1 только в B, 1 только в A: ' + JSON.stringify(c));
  check(!(await p.isChecked('#flatA')) && !(await p.isChecked('#flatB')), 'по умолчанию галочки A и B выключены');
  await p.check('#flatA'); await p.waitForTimeout(200);
  let c1 = await p.evaluate(() => CMP.counts);
  check(c1.same === 1 && c1.chg === 1 && c1.new === 3 && c1.del === 0, 'без вложенных только в A: файлы подпапок B — «только в B»: ' + JSON.stringify(c1));
  check((await p.textContent('#summary')).replace(/\s+/g, ' ').includes('без вложенных папок: A (не учтено в подпапках: A 3)'), 'в сводке: «без вложенных папок: A»');
  await p.check('#flatB'); await p.waitForTimeout(200);
  c = await p.evaluate(() => CMP.counts);
  check(c.same === 1 && c.chg === 1 && c.new === 1 && c.del === 0, 'без вложенных: только a.iam (=), b.idw (≠), x.xlsx (только B): ' + JSON.stringify(c));
  const sum = (await p.textContent('#summary')).replace(/\s+/g, ' ');
  check(sum.includes('без вложенных папок: A и B (не учтено в подпапках: A 3, B 2)'), 'в сводке: «без вложенных папок: A и B (… A 3, B 2)»');
  const rows = await p.$$eval('#vcontent .vr.t .bn, #vcontent .vr.t .an', els => els.map(e => e.textContent).filter(Boolean));
  check(!rows.some(r => /c\.idw|d\.pdf|e\.dxf/.test(r)), 'файлы из подпапок в таблице не показаны');
  await p.click('#btnReport'); check((await p.inputValue('#reportText')).includes('Вложенные папки: A — не учитываются, B — не учитываются'), 'в отчёте для чата указано');
  await p.reload(); await p.waitForTimeout(300);
  check(await p.isChecked('#flatA') && await p.isChecked('#flatB'), 'галочки запоминаются');
  await feed(p, 'A', 'Проект', A); await feed(p, 'B', 'Копия', B); await p.waitForTimeout(300);
  await p.uncheck('#flatA'); await p.uncheck('#flatB'); await p.waitForTimeout(200);
  check((await p.evaluate(() => CMP.counts.same)) === 2, 'снятие галочки возвращает подпапки без нового обхода');
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs : ''));
  await b.close(); console.log(fails ? 'ИТОГ: ошибок ' + fails : 'ИТОГ: все проверки пройдены'); process.exit(fails ? 1 : 0);
})();
