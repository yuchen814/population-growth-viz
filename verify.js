/* Browser verification for index.html.
   The sandbox blocks page.goto (both file:// and http://), so the page is loaded
   via setContent. index.html is fully self-contained (no external refs, no fetch),
   so this is an equivalent load path. */
const puppeteer = require('/usr/local/lib/node_modules/puppeteer');
const fs = require('fs');

const HTML = fs.readFileSync(__dirname + '/index.html', 'utf8');

const EXPECT_2023 = {   // recomputed independently of the page
  IND: 1438856267, CHN: 1410575000, USA: 319257560, IDN: 281130367, BRA: 208660842
};

const failures = [];
const check = (name, cond, detail) => {
  console.log(`${cond ? '  PASS' : '  FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
  if (!cond) failures.push(name);
};

/* rAF sampler injected before the page's own script so it captures the
   entrance animation from the very first frame. */
const PROBE = `<script>
window.__frames=[];(function(){var t0=performance.now();(function s(){
  var f={t:performance.now()-t0,bars:{}},rows=document.querySelectorAll('.row');
  rows.forEach(function(r){var c=r.querySelector('.code');if(c)
    f.bars[c.textContent.trim()]=r.querySelector('.bar').getBoundingClientRect().width;});
  if(rows.length)window.__frames.push(f);
  if(f.t<2600)requestAnimationFrame(s);})();})();
</script>`;
const instrumented = HTML.replace('</head>', PROBE + '</head>');

const readBars = () => {
  const out = {};
  document.querySelectorAll('.row').forEach(r => {
    const bar = r.querySelector('.bar');
    out[r.querySelector('.code').textContent.trim()] = {
      px: bar.getBoundingClientRect().width,
      i: r.style.getPropertyValue('--i'),
      ty: r.style.getPropertyValue('--ty'),
      val: r.querySelector('.val').textContent.trim(),
      carry: bar.classList.contains('carry'),
      nodata: r.classList.contains('nodata'),
      opacity: parseFloat(getComputedStyle(r).opacity)
    };
  });
  return out;
};
const num = s => (String(s).match(/[\d,]+/) || [''])[0].replace(/,/g, '');
const wait = ms => new Promise(r => setTimeout(r, ms));

/* Under gVisor a freshly launched Chrome ignores CDP evaluate calls for roughly the
   first half-minute; afterwards they answer in single-digit milliseconds. Poll a
   throwaway page until one responds. Never close a page with a call still pending —
   that wedges the whole connection. */
const deadline = (p, ms) => Promise.race([
  p, new Promise((_, rj) => setTimeout(() => rj(new Error('cdp-timeout')), ms))
]);

async function warmUp(browser, html, tries = 4) {
  const t0 = Date.now();
  for (let i = 1; i <= tries; i++) {
    const p = await browser.newPage();
    await p.setContent(html, { waitUntil: 'domcontentloaded' });
    await wait(2500);
    try {
      await deadline(p.evaluate(() => document.querySelectorAll('.row').length), 25000);
      console.log(`  [cdp warm after ${i} attempt(s), ${((Date.now() - t0) / 1000).toFixed(0)}s]`);
      return;
    } catch (e) { /* leave the page open and try a new one */ }
  }
  throw new Error('CDP never became responsive');
}

const snap = async (p, path) => {
  try { await deadline(p.screenshot({ path }), 20000); console.log('  [saved ' + path + ']'); }
  catch (e) { console.log('  [screenshot ' + path + ' skipped: ' + e.message + ']'); }
};

async function livePage(browser) {
  const p = await browser.newPage();
  await p.setViewport({ width: 1200, height: 1000 });
  return p;
}

(async () => {
  const browser = await puppeteer.launch({
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
    protocolTimeout: 120000
  });
  await warmUp(browser, instrumented);

  /* ================= 1. DEFAULT LOAD (motion on) ================= */
  console.log('\n=== 1. Default load - motion enabled ===');
  const page = await livePage(browser);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  await page.setContent(instrumented, { waitUntil: 'domcontentloaded' });
  await wait(2900);

  check('no JS errors', errors.length === 0, errors.join(' | ') || 'clean');

  const bars = await page.evaluate(readBars);
  check('all 5 countries rendered', Object.keys(bars).length === 5,
        Object.keys(bars).join(','));

  console.log('\n  -- 2023 figures --');
  for (const [code, want] of Object.entries(EXPECT_2023)) {
    check(`${code} = ${want.toLocaleString()}`, num(bars[code].val) === String(want),
          `rendered "${bars[code].val}"`);
  }

  const ratio = bars.USA.px / bars.IND.px, wantRatio = EXPECT_2023.USA / EXPECT_2023.IND;
  check('bar lengths proportional to values', Math.abs(ratio - wantRatio) < 0.02,
        `USA/IND px ${ratio.toFixed(4)} vs value ${wantRatio.toFixed(4)}`);

  check('USA hatched (carried forward from 2014)', bars.USA.carry === true);
  check('BRA hatched (carried forward from 2020)', bars.BRA.carry === true);
  check('CHN not hatched (interpolated)', bars.CHN.carry === false);
  check('USA label states "as of 2014"', /as of 2014/.test(bars.USA.val), bars.USA.val);
  check('CHN label marked estimated', /est\./.test(bars.CHN.val), bars.CHN.val);

  const byRank = Object.keys(bars).sort((a, b) => (+bars[a].i) - (+bars[b].i));
  check('rows ranked largest-first', byRank.join(',') === 'IND,CHN,USA,IDN,BRA', byRank.join(','));
  check('rows vertically separated',
        new Set(Object.values(bars).map(b => b.ty)).size === 5,
        Object.keys(bars).map(c => `${c}@${bars[c].ty}`).join(' '));

  /* ================= 2. STAGGER + EASING ================= */
  console.log('\n=== 2. Entrance animation ===');
  const frames = await page.evaluate(() => window.__frames);
  check('animation frames captured', frames.length > 30, `${frames.length} frames`);

  const order = ['IND', 'CHN', 'USA', 'IDN', 'BRA'];
  const finals = Object.fromEntries(order.map(c => [c, bars[c].px]));

  check('bars start at zero width',
        order.every(c => (frames[0].bars[c] || 0) < finals[c] * 0.1),
        order.map(c => `${c}=${(frames[0].bars[c] || 0).toFixed(0)}px`).join(' '));

  const starts = {};
  order.forEach(c => {
    const f = frames.find(fr => fr.bars[c] > finals[c] * 0.05);
    starts[c] = f ? +f.t.toFixed(0) : null;
  });
  console.log('  bar start times (ms): ' + order.map(c => `${c}=${starts[c]}`).join('  '));

  check('every bar animated', order.every(c => starts[c] !== null));
  const seq = order.map(c => starts[c]);
  check('stagger follows rank order (each starts >= previous)',
        seq.every((v, i) => i === 0 || v >= seq[i - 1] - 15), seq.join(' <= '));
  const spread = Math.max(...seq) - Math.min(...seq);
  check('stagger spread > 250ms (clearly visible)', spread > 250, `${spread}ms`);

  const gaps = seq.slice(1).map((v, i) => v - seq[i]);
  console.log('  inter-bar gaps (ms): ' + gaps.join(', ') + '  (CSS stagger = 110ms)');

  // ease-out: at half the duration a decelerating curve is well past halfway
  const mid = frames.find(f => f.t >= starts.IND + 550);
  const midFrac = mid ? mid.bars.IND / finals.IND : 0;
  check('easing is non-linear (ease-out)', midFrac > 0.6,
        `IND at 50% of duration = ${(midFrac * 100).toFixed(1)}% width (linear approx 50%)`);

  const endFrame = frames[frames.length - 1];
  check('animation settles at final widths',
        order.every(c => Math.abs(endFrame.bars[c] - finals[c]) < 2));

  await snap(page, 'shot-motion.png');

  /* ================= 3. REDUCED MOTION ================= */
  console.log('\n=== 3. prefers-reduced-motion: reduce ===');
  const rm = await livePage(browser);
  const rmErrors = [];
  rm.on('pageerror', e => rmErrors.push(String(e)));
  await rm.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await rm.setContent(instrumented, { waitUntil: 'domcontentloaded' });
  await wait(2000);

  check('no JS errors', rmErrors.length === 0, rmErrors.join(' | ') || 'clean');

  const rmFrames = await rm.evaluate(() => window.__frames);
  const rmBars = await rm.evaluate(readBars);

  const firstReal = rmFrames.find(f => Object.keys(f.bars).length === 5);
  const instant = order.every(c => Math.abs(firstReal.bars[c] - rmBars[c].px) < 2);
  check('bars at final width on first painted frame (no growth)', instant,
        order.map(c => `${c} ${firstReal.bars[c].toFixed(0)}->${rmBars[c].px.toFixed(0)}px`).join(' '));

  const drift = order.map(c => {
    const ws = rmFrames.filter(f => f.bars[c] != null).map(f => f.bars[c]);
    return Math.max(...ws) - Math.min(...ws);
  });
  check('bar widths never animate', Math.max(...drift) < 2,
        'max drift ' + Math.max(...drift).toFixed(2) + 'px');

  const durs = await rm.evaluate(() => ({
    bar: getComputedStyle(document.querySelector('.bar')).transitionDuration,
    row: getComputedStyle(document.querySelector('.row')).transitionDuration,
    delay: getComputedStyle(document.querySelector('.row')).transitionDelay
  }));
  check('CSS transitions neutralized', parseFloat(durs.bar) < 0.01,
        `bar=${durs.bar} row=${durs.row} delay=${durs.delay}`);

  check('all rows fully opaque (content not hidden)',
        Object.values(rmBars).every(b => b.opacity === 1),
        Object.keys(rmBars).map(c => `${c}=${rmBars[c].opacity}`).join(' '));

  console.log('  -- data still complete under reduced motion --');
  for (const [code, want] of Object.entries(EXPECT_2023)) {
    check(`${code} correct`, num(rmBars[code].val) === String(want), `"${rmBars[code].val}"`);
  }

  check('reduced-motion notice shown',
        await rm.evaluate(() => !document.getElementById('rmnotice').hidden));
  check('motion toggle pre-checked from OS setting',
        await rm.evaluate(() => document.getElementById('motion').checked) === true);
  check('no autoplay under reduced motion',
        await rm.evaluate(() => document.getElementById('year').textContent) === '2023');

  await rm.evaluate(() => {
    const s = document.getElementById('scrub');
    s.value = 1990; s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await wait(200);
  const rm1990 = await rm.evaluate(readBars);
  check('scrubbing still works with motion off',
        rm1990.IDN.val.includes('183,501,098'), `IDN 1990 = ${rm1990.IDN.val}`);

  await snap(rm, 'shot-reduced.png');

  /* ================= 4. TIMELINE ================= */
  console.log('\n=== 4. Timeline 1960-2023 ===');
  const rng = await page.evaluate(() => {
    const s = document.getElementById('scrub'); return { min: s.min, max: s.max };
  });
  check('scrubber spans 1960-2023', rng.min === '1960' && rng.max === '2023',
        `${rng.min}-${rng.max}`);

  await page.evaluate(() => {
    const s = document.getElementById('scrub');
    s.value = 1960; s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await wait(450);
  const y60 = await page.evaluate(readBars);
  check('year reads 1960', await page.$eval('#year', e => e.textContent) === '1960');
  check('USA 1960 = 180,671,000 (measured, exact from CSV)',
        y60.USA.val.includes('180,671,000'), y60.USA.val);
  const nd = Object.keys(y60).filter(c => y60[c].nodata).sort();
  check('pre-measurement countries flagged, not fabricated',
        nd.join(',') === 'BRA,CHN,IDN,IND', nd.join(',') || 'none');
  await snap(page, 'shot-1960.png');

  await page.evaluate(() => {
    const s = document.getElementById('scrub');
    s.value = 1990; s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await wait(450);
  const y90 = await page.evaluate(readBars);
  check('1990 shows all five countries', Object.values(y90).every(b => !b.nodata));
  check('IDN 1990 = 183,501,098 (measured, exact from CSV)',
        y90.IDN.val.includes('183,501,098'), y90.IDN.val);
  check('CHN ranked first in 1990', y90.CHN.i === '0', `CHN rank ${y90.CHN.i}`);
  await snap(page, 'shot-1990.png');

  /* ================= 5. PLAYBACK ================= */
  console.log('\n=== 5. Play ===');
  await page.evaluate(() => document.getElementById('play').click());
  await wait(1000);
  const y1 = await page.$eval('#year', e => +e.textContent);
  check('play advances the year', y1 > 1960, `reached ${y1}`);
  check('button switches to Pause',
        /Pause/.test(await page.$eval('#play', e => e.textContent)));
  await wait(9000);
  const y2 = await page.$eval('#year', e => +e.textContent);
  check('playback completes at 2023', y2 === 2023, `ended ${y2}`);
  check('button resets to Play',
        /Play/.test(await page.$eval('#play', e => e.textContent)));

  /* ================= 6. TABLE ================= */
  console.log('\n=== 6. Accessible data table ===');
  const tbl = await page.evaluate(() => ({
    rows: document.querySelectorAll('#tblhost tbody tr').length,
    obs: document.querySelectorAll('#tblhost td.obs').length,
    head: document.querySelectorAll('#tblhost thead th').length
  }));
  check('table has 64 year rows (1960-2023)', tbl.rows === 64, `${tbl.rows} rows`);
  check('table has 6 columns', tbl.head === 6, `${tbl.head}`);
  check('measured cells highlighted', tbl.obs === 79, `${tbl.obs} measured cells`);

  await browser.close();

  console.log('\n' + '='.repeat(60));
  if (failures.length) {
    console.log(`FAILED (${failures.length}):`);
    failures.forEach(f => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('ALL CHECKS PASSED');
})().catch(e => { console.error('FATAL', e); process.exit(1); });
