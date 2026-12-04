// Автотест сопоставления «по имени файла». Нужен локальный сервер приложения на :8765 и tests/feed.js.
// Автотест сопоставления «по имени файла»: проект (A) с подпапками ↔ пакет извещения (B) в другой папке.
const { chromium } = require('playwright'); const feed = require('./feed.js');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
const t = Date.UTC(2026, 10, 19, 9, 0, 0), P = 'АЮИА.311-03.';
const A = [
  ['01 Каркас/' + P + '01.00.00.00 СК Каркас.pdf', 293067, t],
  ['03 Двері/' + P + '03.01.00.01 Двері праві.pdf', 54327, t + 1000],
  ['PDF_DXF/' + P + '03.01.00.01 Двері праві.pdf', 54327, t + 1000],            // копия того же файла в другой папке
  ['03 Двері/' + P + '03.01.00.01-Cynk-1-k1-form.dxf', 380104, t + 2000],
  ['05 Стінки/' + P + '05.00.00.02 Стінка бокова.pdf', 46407, t + 3000],
  ['Архів/' + P + '05.00.00.02 Стінка бокова.pdf', 46000, t - 86400000],      // старая версия с тем же именем
  ['07/' + P + '07.00.00.01 Стінка задня.pdf', 44325, t + 4000],
  ['02/' + P + '02.00.00.00 СК Основа.pdf', 1000, t], ['02/' + P + '02.00.00.01 Лист.dxf', 2000, t]
];
const B = [
  ['PDF_DXF/' + P + '01.00.00.00 СК Каркас.pdf', 293067, t],                  // идентичен (другая папка)
  ['PDF_DXF/' + P + '03.01.00.01 Двері праві.pdf', 54327, t + 1000],          // идентичен (в A две копии)
  ['PDF_DXF/' + P + '03.01.00.01-Cynk-1-k1-form.dxf', 380200, t + 86400000],  // изменён
  ['PDF_DXF/' + P + '05.00.00.02 Стінка бокова.pdf', 46500, t + 90000000],    // в A два кандидата, ни один не совпал
  ['PDF_DXF/' + P + '07.00.00.01 Стінка задня.PDF', 44325, t + 4000],         // регистр расширения другой — идентичен
  ['PDF_DXF/' + P + '00.00.00.00 ВМ Відомість матеріалів.pdf', 538053, t]      // нет в проекте
];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1500, height: 800 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await feed(p, 'A', 'АЮИА.311-03 Шафа ГС', A); await feed(p, 'B', 'Повідомлення №26-2026 Б', B); await p.waitForTimeout(300);
  const counts = () => p.evaluate(() => CMP.counts);
  console.log('По пути (по умолчанию)');
  let c = await counts();
  check(c.same === 1 && c.new === 5, 'по пути совпал 1 (копия в PDF_DXF), только в B ' + c.new);
  const hint = await p.textContent('#resMsg');
  check(await p.isVisible('#btnByName') && hint.includes('4 из 6 файлов B есть в A, но в других папках'), 'подсказка: «4 из 6 файлов B есть в A, но в других папках» + кнопка');
  console.log('По имени файла');
  await p.click('#btnByName'); await p.waitForTimeout(200);
  check(await p.isChecked('input[name="cMatch"][value="name"]'), 'в настройках выбрано «по имени файла»');
  c = await counts(); console.log('       итог:', JSON.stringify(c));
  check(c.same === 3, 'идентичны 3 (Каркас, Двері праві — из двух копий, Стінка задня — с .PDF)');
  check(c.chg === 1, 'изменён 1 (Cynk-1-k1-form.dxf)');
  check(c.amb === 1, 'неоднозначно 1 (Стінка бокова: в A две версии, ни одна не совпала)');
  check(c.new === 1, 'нет в A 1 (ВМ Відомість матеріалів)');
  check(c.del === 2, 'только в A 2 (СК Основа, Лист.dxf — их имён нет в пакете)');
  const rows = await p.$$eval('#vcontent .vr.t', els => els.map(e => ({ st: e.className.match(/st-(\w+)/)[1], a: e.querySelector('.an').textContent, b: e.querySelector('.bn').textContent, mid: e.querySelector('.mid').textContent, tip: e.title })));
  rows.forEach(r => console.log('      ', r.mid.padEnd(11), '|', (r.a || '·····').slice(0, 62).padEnd(62), '|', r.b));
  check(rows.length === 6 && !rows.some(r => r.st === 'del'), 'по умолчанию «только в A» скрыто — видны 6 файлов пакета');
  const kark = rows.find(r => r.b.includes('Каркас'));
  check(kark && kark.a.startsWith('01 Каркас/') && kark.mid === '=', 'слева видно, где файл лежит в проекте: ' + (kark && kark.a));
  const dv = rows.find(r => r.b.includes('Двері праві'));
  check(dv && dv.mid === '=' && dv.tip.includes('ещё 1 с таким именем'), 'при двух копиях выбрана идентичная, в подсказке — где вторая');
  const amb = rows.find(r => r.st === 'amb');
  check(amb && amb.mid === '?' && amb.a.includes('2 файла') && amb.tip.includes('Архів/'), '«?» неоднозначно: в подсказке оба пути из A');
  check(await p.isVisible('.chip.amb') && (await p.textContent('.chip.new')).includes('Нет в A'), 'подписи плашек для режима «по имени»');
  await p.click('.chip.del'); await p.waitForTimeout(100);
  check(await p.locator('#vcontent .vr.t.st-del').count() === 2, 'плашка «Только в A» показывает остальные файлы проекта');
  await p.click('#btnReport'); const rep = await p.inputValue('#reportText');
  check(rep.includes('Сопоставление: по имени файла') && rep.includes('Неоднозначно (1)') && rep.includes('↔ A: 03 Двері/'), 'отчёт для чата: режим, неоднозначные, пути A');
  await p.click('#viewSeg [data-v="list"]'); await p.waitForTimeout(100);
  check(await p.locator('#vcontent .vr.f').count() === 8, 'вид «Список» в режиме по имени работает');
  await p.click('#viewSeg [data-v="two"]');
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs : ''));
  await p.reload(); await p.waitForTimeout(300);
  check(await p.isChecked('input[name="cMatch"][value="name"]'), 'режим «по имени» запоминается');
  await feed(p, 'A', 'АЮИА.311-03 Шафа ГС', A); await feed(p, 'B', 'Повідомлення №26-2026 Б', B); await p.waitForTimeout(300);
  await p.click('#lnkByPath'); await p.waitForTimeout(200);
  c = await counts();
  check(await p.isChecked('input[name="cMatch"][value="path"]') && c.new === 5, 'ссылка «Вернуть по пути» возвращает прежний режим');
  console.log('Телефон 360');
  const ctx = await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
  const m = await ctx.newPage(); await m.goto('http://localhost:8765/'); await m.evaluate(() => { localStorage.clear(); }); await m.reload(); await m.waitForTimeout(300);
  await feed(m, 'A', 'Проект', A); await feed(m, 'B', 'Пакет', B); await m.waitForTimeout(300);
  await m.click('#btnByName'); await m.waitForTimeout(200);
  check(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'на телефоне нет горизонтальной прокрутки');
  check(await m.$$eval('#vcontent .vr.t [data-full]', els => els.every(e => e.scrollWidth <= e.clientWidth + 1)), 'на телефоне имена и пути помещаются (сокращены в середине)');
  await m.$eval('#resultsCard', e => e.scrollIntoView()); await m.screenshot({ path: 'byname-phone.png' });
  await p.goto('http://localhost:8765/'); await feed(p, 'A', 'АЮИА.311-03 Шафа ГС', A); await feed(p, 'B', 'Повідомлення №26-2026 Б', B); await p.waitForTimeout(300);
  await p.click('#btnByName').catch(() => {}); await p.waitForTimeout(200);
  await p.$eval('#resultsCard', e => e.scrollIntoView()); await p.screenshot({ path: 'byname-pc.png' });
  await b.close();
  console.log(fails ? 'ИТОГ: ошибок ' + fails : 'ИТОГ: все проверки пройдены'); process.exit(fails ? 1 : 0);
})();
