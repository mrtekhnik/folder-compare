// Автотест 2.1: «Выбрать папку…» открывает окно выбора папки и читает её полностью; B внутри A по содержимому.
const { chromium } = require('playwright'); const feed = require('./feed.js');
const fs = require('fs'), path = require('path');
let fails = 0; const check = (c, m) => { console.log((c ? '  OK   ' : '  FAIL ') + m); if (!c) fails++; };
(async () => {
  // тестовая папка на диске: корень + подпапка
  const root = path.join(__dirname, 'pick-data', 'Paket-26-2026');  // латинское имя папки: Playwright не передаёт путь с «№»
  fs.rmSync(path.join(__dirname, 'pick-data'), { recursive: true, force: true });
  fs.mkdirSync(path.join(root, 'PDF_DXF'), { recursive: true });
  for (const n of ['311-03.ipj', 'АЮИА.311-03.00.00.00.00 СК.iam', 'АЮИА.311-03.00.00.00.00 ВМ.xlsx']) fs.writeFileSync(path.join(root, n), 'x'.repeat(10));
  for (const n of ['АЮИА.311-03.01.00.00.00 СК Каркас.pdf', 'АЮИА.311-03.03.01.00.01-Cynk-1-k1-form.dxf']) fs.writeFileSync(path.join(root, 'PDF_DXF', n), 'y'.repeat(20));
  const b = await chromium.launch(); let p = await b.newPage({ viewport: { width: 1500, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  console.log('Кнопка «Выбрать папку…» — окно Chrome, общее место для A и B');
  await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const d = await root.getDirectoryHandle('pk', { create: true });
    const f = await d.getFileHandle('a.pdf', { create: true }); const w = await f.createWritable(); await w.write('x'); await w.close();
    window.__opts = []; window.showDirectoryPicker = async o => { window.__opts.push(o); return d; };
  });
  await p.click('#side-A [data-act="more"]'); await p.click('#side-A [data-act="pick"]'); await p.waitForTimeout(200);
  await p.click('#side-B [data-act="more"]'); await p.click('#side-B [data-act="pick"]'); await p.waitForTimeout(300);
  const opts = await p.evaluate(() => window.__opts);
  check(opts.length === 2 && opts.every(o => o.id === 'cmp' && o.mode === 'read'), 'A и B открывают окно Chrome с одним общим местом (id «cmp»): ' + JSON.stringify(opts));
  check((await p.textContent('#side-B [data-f="name"]')) === 'pk' && !(await p.isDisabled('#side-B [data-act="recent"]')), 'папка из окна Chrome выбрана и запомнена в «Недавних»');
  console.log('Ссылка «через окно Windows» — полный список');
  await p.close(); p = await b.newPage({ viewport: { width: 1500, height: 900 } }); p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/'); await p.waitForTimeout(300);
  const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.click('#side-B [data-act="more"]').then(() => p.click('#side-B [data-act="pick2"]'))]);
  check(!!fc, 'ссылка открывает окно Windows');
  await fc.setFiles(root); await p.waitForTimeout(400);
  check((await p.textContent('#side-B [data-f="name"]')) === 'Paket-26-2026', 'имя папки без пометок');
  const n = await p.evaluate(() => S.B.result.files.map(f => f.p).sort());
  check(n.length === 5 && n.includes('311-03.ipj') && n.includes('PDF_DXF/АЮИА.311-03.01.00.00.00 СК Каркас.pdf'), 'прочитаны все 5 файлов: и из корня папки, и из PDF_DXF');
  check((await p.textContent('#side-B [data-f="msg"]')).includes('Прочитано файлов: 5'), 'сообщение «Прочитано файлов: 5»');
  check((await p.textContent('#side-B [data-act="pick2"]')) === 'Через окно Windows…', 'в «⋯» — пункт «Через окно Windows…»');
  console.log('B внутри A — по содержимому');
  await p.close(); const p2 = await b.newPage({ viewport: { width: 1500, height: 900 } }); p2.on('pageerror', e => errs.push(e.message));
  await p2.goto('http://localhost:8765/'); await p2.waitForTimeout(300);
  const t = Date.UTC(2026, 10, 26, 9, 0, 0), P = 'АЮИА.311-03.';
  const pk = [['311-03.ipj', 60, t], [P + '00.00.00.00 СК.iam', 470, t], ['PDF_DXF/' + P + '01.00.00.00 СК Каркас.pdf', 293, t]];
  const A = [['311-03.ipj', 60, t], [P + '00.00.00.00 СК.iam', 470, t],
    ['01 Рама/PDF,DXF/' + P + '01.00.00.00 СК Каркас.pdf', 295, t + 86400000],              // оригинал изменён после пакета
    ...pk.map(([n, sz, m]) => ['Повідомлення/Повідомлення №26-2026 Б/' + n, sz, m])];
  await feed(p2, 'A', 'АЮИА.311-03 Шафа ГС', A); await feed(p2, 'B', 'Повідомлення №26-2026 Б', pk); await p2.waitForTimeout(300);
  check((await p2.getAttribute('#side-B [data-f="where"]', 'title')) === 'Лежит внутри A: Повідомлення/Повідомлення №26-2026 Б — исключена из A (определено по содержимому)', 'под B: «Лежит внутри A: … — исключена из A (определено по содержимому)»');
  const c = await p2.evaluate(() => CMP.counts);
  check(c.chg === 1 && c.same === 1, 'копия пакета исключена (служебный .ipj не сравнивается): изменённый оригинал «Каркас» виден (≠): ' + JSON.stringify(c));
  check((await p2.evaluate(() => document.getElementById('summary').textContent + ' ' + [...document.querySelectorAll('#summary [data-tip]')].map(e => e.dataset.tip).join(' '))).includes('её 3 файла исключены из A'), 'сообщение об исключении 3 файлов');
  await feed(p2, 'B', 'Другая папка', [['x.pdf', 1, t]]); await p2.waitForTimeout(200);
  check((await p2.getAttribute('#side-B [data-f="where"]', 'title')) === 'Отдельная папка (не внутри A)', 'другая папка — «Отдельная папка (не внутри A)»');
  check(errs.length === 0, 'ошибок нет' + (errs.length ? ': ' + errs : ''));
  await b.close(); fs.rmSync(path.join(__dirname, 'pick-data'), { recursive: true, force: true });
  console.log(fails ? 'ИТОГ: ошибок ' + fails : 'ИТОГ: все проверки пройдены'); process.exit(fails ? 1 : 0);
})();
