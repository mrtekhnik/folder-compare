// Автотест 3.3: таблица на всю высоту окна, «Во весь экран», прокрутка вместе со страницей.
const { chromium } = require('playwright');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
const T = Date.UTC(2026, 11, 1, 10);
const feed = p => p.evaluate(T => {
  const mk = (side, root, ch) => {
    const files = [];
    for (let d = 0; d < 8; d++) for (let i = 0; i < 50; i++) { const n = `Узел ${d}/деталь-${String(i).padStart(3, '0')}.pdf`; const x = new File([new Uint8Array(ch && i % 3 === 0 ? 7 : 5)], n.split('/')[1], { lastModified: T }); Object.defineProperty(x, 'webkitRelativePath', { value: root + '/' + n }); files.push(x); }
    const inp = document.querySelector(`#side-${side} [data-f="dirinput"]`);
    Object.defineProperty(inp, 'files', { configurable: true, value: files }); inp.dispatchEvent(new Event('change'));
  };
  mk('A', 'Проект', false); mk('B', 'Бэкап', true);
}, T);
const geo = p => p.evaluate(() => { const vp = document.getElementById('vp').getBoundingClientRect(), w = document.getElementById('vwrap').getBoundingClientRect(), c = document.getElementById('resultsCard').getBoundingClientRect();
  const rows = [...document.querySelectorAll('#vcontent .vr')].filter(r => { const b = r.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; });
  return { vpH: Math.round(vp.height), vpTop: Math.round(vp.top), vpBottom: Math.round(vp.bottom), wBottom: Math.round(w.bottom), cTop: Math.round(c.top), cH: Math.round(c.height), cW: Math.round(c.width), ih: innerHeight, iw: innerWidth, vis: rows.length,
    full: document.getElementById('resultsCard').classList.contains('full'), btn: document.getElementById('btnFull').textContent }; });
(async () => {
  const b = await chromium.launch();
  for (const [W, H] of [[1500, 900], [1900, 1000]]) {
    console.log(`ПК ${W}×${H}`);
    const p = await b.newPage({ viewport: { width: W, height: H } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
    check(await p.evaluate(() => settings.tableScroll === 'page' && document.querySelector('input[name="tScroll"][value="page"]').checked), 'по умолчанию прокрутка — вместе со страницей');
    await p.evaluate(() => { document.getElementById('settingsCard').open = true; }); await p.check('input[name="tScroll"][value="own"]'); await p.evaluate(() => { document.getElementById('settingsCard').open = false; });
    await feed(p); await p.waitForFunction(() => typeof CMP !== 'undefined' && CMP); await p.waitForTimeout(300);
    await p.$eval('#resultsCard', e => e.scrollIntoView()); await p.waitForTimeout(200);
    let g = await geo(p); console.log('       ', JSON.stringify(g));
    check(g.cTop <= 2 && g.cTop + g.cH <= g.ih && g.wBottom >= g.ih - 30, `своя прокрутка: карточка у верха окна — таблица доходит до низа окна (низ ${g.wBottom} из ${g.ih})`);
    check(g.vpH > H * 0.62, `таблица выше прежних 62 % (${g.vpH} px)`);
    const rows1 = g.vis;
    console.log('  Во весь экран');
    await p.click('#btnFull'); await p.waitForTimeout(200); g = await geo(p);
    check(g.full && g.cTop === 0 && g.cH === g.ih && g.cW === g.iw && g.btn === '✕ Обычный вид', 'результат на всё окно, кнопка «✕ Обычный вид»');
    check(g.vpBottom <= g.ih && g.vpBottom >= g.ih - 30 && g.vis >= rows1, `таблица до низа окна, на всю ширину окна (${g.cW} px), строк ${g.vis} — без прокрутки страницы`);
    check(await p.isVisible('#stChips') && await p.isVisible('#search'), 'панель «Показать» и поиск — на месте');
    check(await p.isHidden('#resultsCard > h2') && await p.isHidden('#resMsg') && await p.isHidden('#summary') && (await p.$eval('#filterBar', e => e.getBoundingClientRect().top)) < 20, 'во весь экран сверху сразу панель — без заголовка, сообщений и сводки');
    await p.$eval('#vp', e => e.scrollTop = 3000); await p.waitForTimeout(200);
    check(await p.evaluate(() => [...document.querySelectorAll('#vcontent .vr')].some(r => { const b = r.getBoundingClientRect(); return b.top > 100 && b.bottom < innerHeight; })), 'прокрутка таблицы во весь экран работает');
    await p.evaluate(() => openPreview(V.rows.findIndex(r => r.t === 'f'))); await p.waitForTimeout(200);
    check(await p.isVisible('#pvDlg'), 'крупный просмотр открывается поверх');
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    check(await p.isHidden('#pvDlg') && (await geo(p)).full, 'Esc сначала закрывает просмотр, полный экран остаётся');
    await p.keyboard.press('Escape'); await p.waitForTimeout(150); g = await geo(p);
    check(!g.full && g.btn === '⛶ Во весь экран', 'второй Esc — обычный вид');
    await p.click('#btnFull'); await p.click('#btnFull'); check(!(await geo(p)).full, 'кнопка тоже возвращает обычный вид');
    if (W === 1500) {
      console.log('  Прокрутка вместе со страницей');
      await p.evaluate(() => { document.getElementById('settingsCard').open = true; });
      await p.check('input[name="tScroll"][value="page"]'); await p.evaluate(() => { document.getElementById('settingsCard').open = false; }); await p.waitForTimeout(200);
      g = await geo(p);
      const total = await p.evaluate(() => V.off[V.rows.length]);
      check(Math.abs(g.vpH - total) <= 2, `таблица целиком на странице: высота ${g.vpH} = всем строкам ${total}`);
      await p.$eval('#vwrap', e => e.scrollIntoView()); await p.evaluate(() => window.scrollBy(0, 4000)); await p.waitForTimeout(250);
      const st = await p.evaluate(() => { const c = document.getElementById('ctlBox').getBoundingClientRect(), h = document.querySelector('.vhead.h2').getBoundingClientRect();
        const rows = [...document.querySelectorAll('#vcontent .vr')].filter(r => { const b = r.getBoundingClientRect(); return b.top >= h.bottom - 1 && b.bottom <= innerHeight; });
        return { cTop: Math.round(c.top), hTop: Math.round(h.top), cBottom: Math.round(c.bottom), rows: rows.length }; });
      console.log('       ', JSON.stringify(st));
      check(st.cTop === 0 && Math.abs(st.hTop - st.cBottom) <= 2, 'панель прилипла к верху окна, шапка «Слева A / Справа B» — сразу под ней');
      check(st.rows > 15, `при прокрутке страницы строки дорисовываются (${st.rows} в окне)`);
      await p.screenshot({ path: '/home/claude/work/tablefit-page.png' });
      await p.click('#btnFull'); await p.waitForTimeout(200); g = await geo(p);
      check(g.full && g.vpBottom <= g.ih && g.vpBottom >= g.ih - 30, 'во весь экран из этого режима — своя прокрутка на всё окно');
      await p.screenshot({ path: '/home/claude/work/tablefit-full.png' });
      await p.click('#btnFull');
      await p.reload(); await p.waitForTimeout(300);
      check(await p.isChecked('input[name="tScroll"][value="page"]'), 'выбор прокрутки запоминается');
      await p.evaluate(() => { document.getElementById('settingsCard').open = true; }); await p.check('input[name="tScroll"][value="own"]');
    }
    check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await p.close();
  }
  console.log('Телефон 393');
  const m = await (await b.newContext({ viewport: { width: 393, height: 820 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true })).newPage();
  await m.goto('http://localhost:8765/'); await m.waitForTimeout(300); await m.evaluate(() => { settings.tableScroll = 'own'; saveSettings(); }); await feed(m); await m.waitForFunction(() => typeof CMP !== 'undefined' && CMP); await m.waitForTimeout(300);
  await m.$eval('#resultsCard', e => e.scrollIntoView()); await m.waitForTimeout(200);
  let g = await geo(m); console.log("       ", JSON.stringify(g));
  check(g.wBottom <= g.ih && g.wBottom >= g.ih - 40, `таблица до низа экрана (${g.wBottom} из ${g.ih})`);
  await m.click('#btnFull'); await m.waitForTimeout(200); g = await geo(m);
  check(g.full && g.cW === g.iw && g.vpBottom <= g.ih && await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'во весь экран на телефоне без горизонтальной прокрутки');
  await m.screenshot({ path: '/home/claude/work/tablefit-phone.png' });
  await b.close();
  console.log(fails ? `\nИТОГ: FAIL ${fails}` : '\nИТОГ: всё прошло'); process.exit(fails ? 1 : 0);
})();
