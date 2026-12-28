// Автотест 4.0: «Настройки», «Журнал», «Отчёт для чата» — окна из меню ☰; «Назад»/Esc/«‹» — на шаг, ✕ и мимо — закрыть всё.
const { chromium } = require('playwright');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
const vis = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!e && !e.closest('[hidden]') && e.getBoundingClientRect().height > 0; }, sel);
const st = p => p.evaluate(() => ({ depth: LAYERS.length, wins: WINS.join(), h: history.length }));
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const [name, opt] of [['ПК', { viewport: { width: 1400, height: 900 } }], ['Телефон', { viewport: { width: 393, height: 820 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.75 }]]) {
    console.log(name);
    const p = await (await b.newContext(opt)).newPage(); p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8765/'); await p.waitForTimeout(400);
    const blocks = await p.$$eval('main > .card', els => els.filter(e => !e.hidden).map(e => e.id).join());
    check(blocks === 'foldersCard,resultsCard', 'на странице только «Папки» и «Результат»: ' + blocks);
    const items = await p.$$eval('#menu [data-m]', els => els.filter(e => getComputedStyle(e).display !== 'none').map(e => e.textContent).join(' | '));
    console.log('        меню:', items);
    check(/Настройки.*Журнал.*Отчёт для чата.*Проверить обновления/.test(items), 'в меню: Настройки, Журнал, Отчёт для чата, Проверить обновления');
    const d0 = (await st(p)).depth;
    await p.click('#menuBtn'); await p.click('#menu [data-m="set"]'); await p.waitForTimeout(200);
    let s = await st(p);
    check(await vis(p, '#winSet') && !(await vis(p, '#menu')) && s.depth === 1 && s.wins === 'winSet', 'меню → «Настройки»: окно открыто, меню закрыто, один уровень');
    check(await vis(p, '#cTol') && await vis(p, '#exclList') && await vis(p, '[name="tScroll"]') && !(await vis(p, '#winSet .wback')), 'в окне — критерии, исключения, прокрутка; стрелки «‹» нет (окно верхнего уровня)');
    if (name === 'ПК') await p.screenshot({ path: '/home/claude/mock/w-set-pc.png' }); else await p.screenshot({ path: '/home/claude/mock/w-set-ph.png' });
    await p.click('#btnDiag'); await p.waitForTimeout(150);
    check(await vis(p, '#winDiag') && await vis(p, '#winDiag .wback') && (await st(p)).wins === 'winSet,winDiag', '«Диагностика дат…» — вложенное окно со стрелкой «‹»');
    await p.click('#winDiag .wback'); await p.waitForTimeout(300);
    check(!(await vis(p, '#winDiag')) && await vis(p, '#winSet'), '«‹» — обратно в Настройки');
    await p.click('#btnDiag'); await p.waitForTimeout(150);
    if (name === 'ПК') { await p.keyboard.press('Escape'); } else { await p.goBack({ waitUntil: 'commit' }).catch(() => {}); }
    await p.waitForTimeout(300);
    check(!(await vis(p, '#winDiag')) && await vis(p, '#winSet'), (name === 'ПК' ? 'Esc' : '«Назад»') + ' — из Диагностики в Настройки');
    // ⓘ внутри окна: «Назад» закрывает только подсказку
    await p.click('#winSet button.info'); await p.waitForTimeout(150);
    check(await vis(p, '#tipPop'), 'ⓘ в окне показывает подсказку поверх окна');
    if (name === 'ПК') await p.keyboard.press('Escape'); else await p.goBack({ waitUntil: 'commit' }).catch(() => {});
    await p.waitForTimeout(300);
    check(!(await vis(p, '#tipPop')) && await vis(p, '#winSet'), 'шаг назад закрывает подсказку, окно остаётся');
    await p.click('#btnDiag'); await p.waitForTimeout(150);
    await p.click('#winDiag .wx'); await p.waitForTimeout(400);
    s = await st(p);
    check(!(await vis(p, '#winDiag')) && !(await vis(p, '#winSet')) && s.depth === d0, '✕ во вложенном окне закрывает все окна');
    await p.click('#menuBtn'); await p.click('#menu [data-m="log"]'); await p.waitForTimeout(200);
    check(await vis(p, '#winLog') && await vis(p, '#log'), 'меню → «Журнал»: окно с журналом');
    await p.click('#btnReport'); await p.waitForTimeout(200);
    check(await vis(p, '#winRep') && await vis(p, '#winRep .wback') && (await p.inputValue('#reportText')).includes('Сравнение папок'), '«Отчёт для чата» из Журнала — вложенное окно с текстом');
    if (name === 'ПК') await p.keyboard.press('Escape'); else await p.goBack({ waitUntil: 'commit' }).catch(() => {});
    await p.waitForTimeout(300);
    check(!(await vis(p, '#winRep')) && await vis(p, '#winLog'), 'шаг назад — из Отчёта в Журнал');
    if (name === 'ПК') await p.keyboard.press('Escape'); else await p.goBack({ waitUntil: 'commit' }).catch(() => {});
    await p.waitForTimeout(300);
    check(!(await vis(p, '#winLog')) && (await st(p)).depth === d0 && p.url().startsWith('http://localhost:8765/'), 'ещё шаг — окно закрыто, приложение открыто');
    await p.click('#menuBtn'); await p.click('#menu [data-m="rep"]'); await p.waitForTimeout(200);
    check(await vis(p, '#winRep') && !(await vis(p, '#winRep .wback')), 'меню → «Отчёт для чата»: сразу окно отчёта, без «‹»');
    if (name === 'ПК') await p.screenshot({ path: '/home/claude/mock/w-rep-pc.png' });
    // щелчок мимо окна (на ПК) — закрыть
    if (name === 'ПК') { await p.mouse.click(5, 5); } else { await p.click('#winRep .wx'); }
    await p.waitForTimeout(400);
    check(!(await vis(p, '#winRep')) && (await st(p)).depth === d0, (name === 'ПК' ? 'щелчок мимо окна' : '✕') + ' — окно закрыто');
    // быстрый двойной «Назад» не выходит из приложения
    await p.click('#menuBtn'); await p.click('#menu [data-m="log"]'); await p.waitForTimeout(150); await p.click('#btnReport'); await p.waitForTimeout(150);
    await p.evaluate(() => { layerBack(); layerBack(); }); await p.waitForTimeout(600);
    check(!(await vis(p, '#winLog')) && p.url().startsWith('http://localhost:8765/') && await vis(p, '#foldersCard'), 'два «Назад» подряд — окна закрыты, приложение открыто');
    check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'без горизонтальной прокрутки');
  }
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(fails ? `\nИТОГ: FAIL ${fails}` : '\nИТОГ: всё прошло'); process.exit(fails ? 1 : 0);
})();
