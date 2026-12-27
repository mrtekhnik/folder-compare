// Автотест 2.6: вид страницы (показ и порядок блоков), меню «Настройки», плашки по порядку панелей, цвет идентичных.
const { chromium } = require('playwright'); const feed = require('./feed.js');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 1000 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  const order = () => p.$$eval('main > [id]', els => els.filter(e => ['foldersCard', 'settingsCard', 'resultsCard', 'diagCard', 'logCard'].includes(e.id)).map(e => e.id + (e.hidden ? '(скрыт)' : '')));
  let o = await order(); console.log('       по умолчанию:', o.join(', '));
  check(JSON.stringify(o) === JSON.stringify(['foldersCard', 'settingsCard', 'resultsCard', 'diagCard(скрыт)', 'logCard']), 'по умолчанию: Папки, Настройки, Результат, Диагностика (скрыта), Журнал');
  check(!(await p.$('#sides.card')) && !(await p.$('#treesCard')) && !(await p.$('#actionsCard')) && !(await p.$('#btnCompare2')), 'старых блоков «Папки A и B», «Кнопки», «Дерево папок» нет — один блок «Папки»');
  await p.click('#settingsCard summary');
  const items = await p.$$eval('#layoutList .excl-item span', els => els.map(e => e.textContent));
  check(items.length === 5 && items[0] === 'Папки', 'в настройках «Вид страницы» — 5 блоков: ' + items.join(', '));
  check(await p.isDisabled('#layoutList .excl-item:nth-child(1) input') && await p.isDisabled('#layoutList .excl-item:nth-child(2) input'), '«Папки» и «Настройки» скрыть нельзя');
  await p.click('#layoutList .excl-item:nth-child(5) input');          // скрыть «Журнал»
  await p.click('#layoutList .excl-item:nth-child(3) [data-mv="-1"]');  // «Результат» выше «Настроек»
  o = await order(); console.log('       после изменений:', o.join(', '));
  check(JSON.stringify(o) === JSON.stringify(['foldersCard', 'resultsCard', 'settingsCard', 'diagCard(скрыт)', 'logCard(скрыт)']), '«Журнал» скрыт, «Результат» поднят выше «Настроек»');
  await p.reload(); await p.waitForTimeout(300);
  check(JSON.stringify(await order()) === JSON.stringify(o), 'вид страницы запоминается');
  await p.evaluate(() => document.getElementById('settingsCard').open = false);
  await p.click('#menuBtn'); await p.click('#menu [data-m="set"]'); await p.waitForTimeout(200);
  check(await p.$eval('#settingsCard', e => e.open), 'меню ☰ → «Настройки» открывает настройки');
  await p.click('#layoutReset'); await p.waitForTimeout(100);
  check((await order()).join() === 'foldersCard,settingsCard,resultsCard,diagCard(скрыт),logCard', '«Порядок по умолчанию» возвращает исходный вид');
  // переход со старого вида страницы (до 3.8)
  await p.evaluate(() => { const k = 'folder-compare-settings-v1', x = JSON.parse(localStorage.getItem(k)); x.layout = [{ id: 'trees', on: true }, { id: 'sides', on: false }, { id: 'actions', on: true }, { id: 'settings', on: true }, { id: 'results', on: true }, { id: 'diag', on: false }, { id: 'log', on: true }]; localStorage.setItem(k, JSON.stringify(x)); });
  await p.reload(); await p.waitForTimeout(300);
  check((await order()).join() === 'foldersCard,settingsCard,resultsCard,diagCard(скрыт),logCard', 'старый сохранённый вид страницы переходит на новый блок «Папки»');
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
