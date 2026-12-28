// Автотест сопоставления «по файлам» (по умолчанию): проект (A) с подпапками ↔ пакет извещения (B) в другой папке.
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
  const p = await b.newPage({ viewport: { width: 1500, height: 820 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  const load = async (pg) => { await feed(pg, 'A', 'АЮИА.311-03 Шафа ГС', A); await feed(pg, 'B', 'Повідомлення №26-2026 Б', B); await pg.waitForTimeout(300); };
  await load(p);
  const counts = () => p.evaluate(() => CMP.counts);
  console.log('По файлам (по умолчанию)');
  check(await p.isChecked('input[name="cMatch"][value="files"]'), 'по умолчанию выбрано «по файлам»');
  let c = await counts(); console.log('       итог:', JSON.stringify(c));
  check(c.same === 3, 'идентичны 3 (Двері праві — тот же путь; Каркас и Стінка задня .PDF — в других папках)');
  check(c.chg === 1, 'изменён 1 (Cynk-1-k1-form.dxf, в другой папке)');
  check(c.amb === 1, 'неоднозначно 1 (Стінка бокова: две версии в A, ни одна не совпала)');
  check(c.new === 1, 'только в B 1 (ВМ Відомість матеріалів)');
  check(c.del === 3, 'только в A 3 (вторая копия Двері праві, СК Основа, Лист)');
  check((await p.evaluate(() => document.getElementById('summary').textContent + ' ' + [...document.querySelectorAll('#summary [data-tip]')].map(e => e.dataset.tip).join(' '))).includes('3 файла найдены в A в других папках — папка показана под именем'), 'сообщение: 3 файла найдены в других папках');
  check(await p.isHidden('#btnByName'), 'в режиме «по файлам» кнопки-подсказки нет');
  const rows = await p.$$eval('#vcontent .vr.t', els => els.map(e => ({ st: e.className.match(/st-(\w+)/)[1], a: e.querySelector('.an').textContent, b: e.querySelector('.bn').textContent, mid: e.querySelector('.mid').textContent, tip: e.title })));
  rows.forEach(r => console.log('      ', r.mid.padEnd(11), '|', (r.a || '·····').slice(0, 62).padEnd(62), '|', r.b));
  check(rows.length === 9, 'по умолчанию видны все 9 строк, включая «только в A»');
  const kark = rows.find(r => r.b.includes('Каркас'));
  check(kark && kark.a === P + '01.00.00.00 СК Каркас.pdf' + '01 Каркас' && kark.mid === '=', 'файл в другой папке: слева имя, папка в A — второй строкой');
  const geo = await p.$eval('#vcontent .vr.t .an .fold', e => { const n = e.previousElementSibling.getBoundingClientRect(), f = e.getBoundingClientRect(), r = e.closest('.vr').getBoundingClientRect(); return { two: f.top >= n.bottom - 1, h: Math.round(r.height) }; });
  check(geo.two && geo.h === 46, 'папка — второй строкой под именем, строка 46 px');
  const dv = rows.find(r => r.b.includes('Двері праві'));
  check(dv && dv.a === P + '03.01.00.01 Двері праві.pdf' && dv.mid === '=', 'тот же путь: слева просто имя');
  const amb = rows.find(r => r.st === 'amb');
  check(amb && amb.mid === '?' && amb.tip.includes('Архів/') && amb.tip.includes('05 Стінки/'), '«?» неоднозначно: в подсказке оба пути из A');
  check((await p.textContent('.chip.new')).startsWith('Только в B') && (await p.textContent('.chip.del')).startsWith('Только в A'), 'плашки: «Только в B», «Только в A»');
  await p.click('.chip.del'); await p.waitForTimeout(100);
  check(await p.locator('#vcontent .vr.t').count() === 6, 'плашка «Только в A» скрывает остальные файлы проекта');
  await p.evaluate(() => showReport(false)); const rep = await p.inputValue('#reportText');
  check(rep.includes('Сопоставление: по файлам') && rep.includes('Неоднозначно (1)') && rep.includes('↔ A: 03 Двері/'), 'отчёт для чата: режим, неоднозначные, пути A');
  await p.reload(); await p.waitForTimeout(300); await load(p);
  check(await p.locator('#vcontent .vr.t').count() === 6 && await p.$eval('.chip.del', e => e.classList.contains('off')), 'скрытая плашка «Только в A» запоминается');
  await p.click('.chip.del'); await p.waitForTimeout(100);
  console.log('Строго по пути');
  await p.evaluate(() => openWin('winSet')); await p.check('input[name="cMatch"][value="path"]'); await p.evaluate(() => closeWins()); await p.waitForTimeout(400);
  c = await counts();
  check(c.same === 1 && c.new === 5 && c.del === 8, 'строго по пути: совпал 1, только в B 5, только в A 8');
  const hint = await p.textContent('#resMsg') + await p.evaluate(() => document.getElementById('summary').textContent + ' ' + [...document.querySelectorAll('#summary [data-tip]')].map(e => e.dataset.tip).join(' '));
  check(await p.isVisible('#btnByName') && hint.includes('4 из 6 файлов B есть в A, но в других папках'), 'подсказка «4 из 6 … в других папках» + кнопка «Сравнить по файлам»');
  await p.click('#btnByName'); await p.waitForTimeout(200);
  check(await p.isChecked('input[name="cMatch"][value="files"]') && (await counts()).same === 3, 'кнопка возвращает «по файлам»');
  await p.click('#viewSeg [data-v="list"]'); await p.waitForTimeout(100);
  check(await p.locator('#vcontent .vr.f').count() === 9, 'вид «Список» работает');
  await p.click('#viewSeg [data-v="two"]');
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs : ''));
  console.log('Телефон 360');
  const ctx = await b.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true });
  const m = await ctx.newPage(); await m.goto('http://localhost:8765/'); await m.evaluate(() => localStorage.clear()); await m.reload(); await m.waitForTimeout(300);
  await load(m);
  check(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'на телефоне нет горизонтальной прокрутки');
  check(await m.$$eval('#vcontent .vr.t [data-full]', els => els.every(e => e.scrollWidth <= e.clientWidth + 1)), 'на телефоне имена и пути помещаются (сокращены в середине)');
  await m.$eval('#resultsCard', e => e.scrollIntoView()); await m.screenshot({ path: 'files-phone.png' });
  await p.$eval('#resultsCard', e => e.scrollIntoView()); await p.screenshot({ path: 'files-pc.png' });
  await b.close();
  console.log(fails ? 'ИТОГ: ошибок ' + fails : 'ИТОГ: все проверки пройдены'); process.exit(fails ? 1 : 0);
})();
