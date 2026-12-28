// Автотест 2.6/4.0: блоки страницы (переход со старого вида), плашки по порядку панелей, цвет идентичных.
const { chromium } = require('playwright'); const feed = require('./feed.js');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  const order = () => p.$$eval('main > .card', els => els.map(e => e.id + (e.hidden ? '(скрыт)' : '')));
  check((await order()).join() === 'foldersCard,resultsCard', 'на странице: Папки, Результат (Настройки и Журнал — в меню)');
  // переход со старого вида страницы (до 3.8)
  await p.evaluate(() => { const k = 'folder-compare-settings-v1', x = JSON.parse(localStorage.getItem(k) || '{}'); x.layout = [{ id: 'trees', on: true }, { id: 'sides', on: false }, { id: 'actions', on: true }, { id: 'settings', on: true }, { id: 'results', on: false }, { id: 'diag', on: false }, { id: 'log', on: true }]; localStorage.setItem(k, JSON.stringify(x)); });
  await p.reload(); await p.waitForTimeout(300);
  check((await order()).join() === 'foldersCard,resultsCard', 'старый сохранённый вид страницы (даже со скрытым «Результатом») — Папки и Результат');
  console.log('Плашки и цвет идентичных');
  const t = Date.UTC(2026, 11, 1, 9);
  await feed(p, 'A', 'A', [['same.pdf', 5, t], ['chg.pdf', 5, t], ['onlyA.pdf', 5, t]]);
  await feed(p, 'B', 'B', [['same.pdf', 5, t], ['chg.pdf', 6, t], ['onlyB.pdf', 5, t]]); await p.waitForTimeout(300);
  const chips = await p.$$eval('#stChips label', els => els.map(e => e.dataset.st));
  check(JSON.stringify(chips) === JSON.stringify(['del', 'same', 'chg', 'new']), 'плашки: Только в A · Идентичны · Изменены · Только в B');
  const col = await p.$eval('#vcontent .vr.t.st-same', e => ({ c: getComputedStyle(e.querySelector('.an')).color, m: getComputedStyle(e.querySelector('.mid')).color }));
  check(col.c === 'rgb(29, 35, 48)' && col.m === 'rgb(21, 128, 61)', 'идентичные — обычный тёмный текст, «=» зелёный: ' + JSON.stringify(col));
  await p.$eval('#resultsCard', e => e.scrollIntoView()); await p.screenshot({ path: 'layout-pc.png' });
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs : ''));
  await b.close(); console.log(fails ? 'ИТОГ: ошибок ' + fails : 'ИТОГ: все проверки пройдены'); process.exit(fails ? 1 : 0);
})();
