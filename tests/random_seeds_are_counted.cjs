/* Seeds laid out at RANDOM touch each other, so three or four of them come
   out as one dark blob. The counter used to throw any blob over 2,500 px away
   as "too big to be a seed", which is how a random tray of about 150 read 111.
   A cluster is split now, never dropped: its area says how many seeds, and
   the peaks of the distance to its edge (then k-means) say where.

   This draws a tray on a canvas, so the true count is known: single seeds,
   pairs touching, clusters of three and five, and big single seeds (the ones
   nearest the camera) which must stay ONE. It runs the shipped counter, lifted
   out of operation_batch_detail.html.

   Run:  NODE_PATH=/opt/node22/lib/node_modules node tests/random_seeds_are_counted.cjs  */
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const src = fs.readFileSync(path.join(__dirname, '..', 'operation', 'operation_batch_detail.html'), 'utf8');
const grab = (a, b) => { const i = src.indexOf(a); return i < 0 ? '' : src.slice(i, src.indexOf(b, i)); };
const code = grab('const SEED_WAIST', '/* THE DOTS HAVE TO SURVIVE') +
    (grab('function _seedSplitBlob', 'function _seedDrawDotsOnImage') || grab('function _seedSolidity', 'function _seedDrawDotsOnImage'));
let pass = 0, fail = 0;
const check = (name, ok, got) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' -> got ' + JSON.stringify(got))); };
(async () => {
    const b = await chromium.launch(), p = await b.newPage();
    await p.setContent('<html><body></body></html>');
    await p.addScriptTag({ content: code + ';window._count=_seedCountLocal;' });
    const r = await p.evaluate(async () => {
        const W = 1600, H = 1800, cv = document.createElement('canvas');
        cv.width = W; cv.height = H;
        const c = cv.getContext('2d');
        c.fillStyle = '#ececea'; c.fillRect(0, 0, W, H);
        let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const seeds = [];
        const put = (x, y, s = 1) => { seeds.push([x, y]); c.fillStyle = '#222326'; c.beginPath();
            c.ellipse(x, y, 22 * s, 16 * s, rnd() * Math.PI, 0, Math.PI * 2); c.fill(); };
        const groups = [];
        // 40 singles, 12 pairs, 6 threes, 3 fives, 4 big singles
        const plan = [].concat(Array(40).fill(1), Array(12).fill(2), Array(6).fill(3), Array(3).fill(5), Array(4).fill('big'));
        let gx = 0, gy = 0;
        for (const k of plan) {
            const cx = 130 + (gx % 8) * 180, cy = 130 + gy * 190;
            if (++gx % 8 === 0) gy++;
            if (k === 'big') { put(cx, cy, 1.35); groups.push(1); continue; }
            put(cx, cy);
            const ang0 = rnd() * 6.28;
            for (let i = 1; i < k; i++) {
                const a = ang0 + i * (6.28 / Math.max(2, k - 1)) * (k > 2 ? 1 : 0.5);
                put(cx + Math.cos(a) * 42, cy + Math.sin(a) * 36);
            }
            groups.push(k);
        }
        const out = await window._count(cv.toDataURL('image/png'), [[20, 20], [20, 980], [980, 980], [980, 20]]);
        return { truth: seeds.length, got: out.count };
    });
    const off = Math.abs(r.got - r.truth);
    check(`a random tray of ${r.truth} counts within 3 (got ${r.got})`, off <= 3, r);
    check('the clusters are not thrown away (count is not short by a whole cluster)', r.got >= r.truth - 3, r);
    await b.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})();
