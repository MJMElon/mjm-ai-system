/* A DO IS PAID TO THE GANG THAT LOADED IT.

   worked_by_by_nursery is keyed by the GANG. October 2026 had two UNN 2 DOs
   off N16 (DO-NPGCE401 400, DO-0HVUL302 300) loaded by the UNN 1 gang and
   ticked under UNN1. The Loading Seedlings sheet and the claim asked only the
   plot nursery, so both DOs were on the UNN 2 sheet with nobody ticked and
   paid to nobody. The office own Loading Seedling Payroll pays them to the
   UNN 1 gang.

   Drives the SHIPPED doLoaderQty, and checks both readers call it.
   Run: node tests/a_do_is_paid_to_the_gang_that_loaded_it.cjs */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

let bad = 0;
const is = (g, w, m) => { const a = JSON.stringify(g), b = JSON.stringify(w);
  if (a === b) console.log('ok    ' + m); else { bad++; console.log('FAIL  ' + m + '\n      got  ' + a + '\n      want ' + b); } };

const ctx = vm.createContext({});
vm.runInContext(R('shared/shared_maint_plots.js'), ctx);
const P = ctx.MJMMaintPlots;
const q = (d, lines, n) => (P.doLoaderQty ? P.doLoaderQty(d, n, lines) : 'no doLoaderQty');
const UNN1 = ['Haerul', 'Hamzan Wadi', 'Mahnum', 'Mahsiruddin', 'Muazzin', 'Muhamad Fauzan', 'Repi', 'Wina'];

console.log('\n-- 1. The office case: a UNN 2 DO the UNN 1 gang loaded --');
{
  const d = { do_number: 'DO-NPGCE401', worked_by_by_nursery: { UNN1: UNN1 } };
  const lines = [{ nursery: 'UNN2', qty: 400 }];
  is(q(d, lines, 'UNN1'), 400, 'the UNN 1 gang is paid the 400 it loaded');
  is(q(d, lines, 'UNN2'), 0, 'and the UNN 2 sheet does not carry it with nobody ticked');
}

console.log('\n-- 2. The plot nursery gang ticked BESIDE another: everybody shares it --');
{
  // DO-HJBX2401, Nov 2026: 1,200 off N17, 6 UNN 2 and 5 BNN ticked. It read
  // 200 a head to UNN 2 and nought to BNN. All eleven carried it.
  const d = { do_number: 'DO-HJBX2401', worked_by_by_nursery: {
    BNN: ['Muhamad Irsan', 'Irwan Rano Kasno', 'Muhammad Choirul', 'Wira Wijaya', 'Yuyak'],
    UNN2: ['Anton', 'Awaludin', 'LUKMAN SIREGAR', 'MUSTAFA', 'Muhamad Azhar', 'MARWAN HAKIM'] } };
  const lines = [{ nursery: 'UNN2', qty: 1200 }];
  const bnn = q(d, lines, 'BNN'), unn2 = q(d, lines, 'UNN2');
  is([Math.round(bnn / 5 * 100) / 100, Math.round(unn2 / 6 * 100) / 100], [109.09, 109.09], 'DO-HJBX2401: 1,200 / 11 a head, BNN and UNN 2 alike');
  is(Math.round(bnn + unn2), 1200, 'and the two gangs add to the line');
  const only = { worked_by_by_nursery: { UNN2: ['Anton'] } };
  is(q(only, [{ nursery: 'UNN2', qty: 300 }], 'UNN2'), 300, 'only its own gang ticked: nothing moves');
}

console.log('\n-- 3. Nobody ticked: it stays on its own sheet as a question --');
{
  const d = { worked_by_by_nursery: { UNN1: [] } };
  const lines = [{ nursery: 'BNN', qty: 50 }];
  is([q(d, lines, 'BNN'), q(d, lines, 'UNN1')], [50, 0], 'an unticked DO is the plot nursery row');
}

console.log('\n-- 4. Two other gangs ticked: one line, never paid twice --');
{
  const d = { worked_by_by_nursery: { UNN1: ['Repi'], BNN: ['Yuyak'] } };
  const lines = [{ nursery: 'UNN2', qty: 100 }];
  is([q(d, lines, 'UNN1'), q(d, lines, 'BNN'), q(d, lines, 'UNN2')], [50, 50, 0], 'the line is divided, adding to 100');
}

console.log('\n-- 4b. Two gangs of different sizes: every PERSON is paid the same --');
{
  // The office: 1,000 off a UNN 1 plot, 5 BNN and 6 UNN 2 ticked, read
  // 100 / 83.33 on one row. It is divided by headcount: 1,000 / 11 each.
  const d = { worked_by_by_nursery: { BNN: ['a', 'b', 'c', 'd', 'e'], UNN2: ['f', 'g', 'h', 'i', 'j', 'k'] } };
  const lines = [{ nursery: 'UNN1', qty: 1000 }];
  const bnn = q(d, lines, 'BNN'), unn2 = q(d, lines, 'UNN2');
  is([Math.round(bnn / 5 * 100) / 100, Math.round(unn2 / 6 * 100) / 100], [90.91, 90.91], 'one share a head, whichever gang');
  is(Math.round(bnn + unn2), 1000, 'and the gangs still add to the line');
}

console.log('\n-- 5. A DO over two nurseries, each line on its own --');
{
  const d = { worked_by_by_nursery: { BNN: ['Yuyak'] } };
  const lines = [{ nursery: 'BNN', qty: 60 }, { nursery: 'UNN2', qty: 40 }];
  is([q(d, lines, 'BNN'), q(d, lines, 'UNN2')], [100, 0], 'the BNN gang carried both lines');
}

console.log('\n-- 6. Both readers ask it --');
/* The SHEET files a DO under its PLOT's nursery now (the office: "BNN = BNN
   DO only"), and divides each tab's lines between the gangs by the same
   doLoaderQty -- so the pay is still the gang's and nothing moves. */
is(/MJMMaintPlots\.doLoaderQty\(d, g, mine\)/.test(R('nursery_ops/plot_maintenance_script.js')), true,
   'the Loading Seedlings sheet divides each tab\'s lines between the gangs by doLoaderQty');
is(/MJMMaintPlots\.doLoaderQty\(do_, nursery, maintDoLines\(do_\)\)/.test(R('npayroll/npayroll_script.js')), true,
   'and the claim pays them by the same rule');

console.log(bad ? `\n${bad} FAILED` : '\nall passed');
process.exit(bad ? 1 : 0);
