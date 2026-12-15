/* PENDING BOOKINGS SHOW FIRST ON THE CALENDAR.

   The office, over a day cell showing TAN ANAK A (pending) beside SUNGAI
   MAK (confirmed) and "+3 more": "如果有pending的先show pending的,
   Example 2个就show 2个都是Pending的". Only two pills fit a cell, so the
   ones still waiting to be confirmed go first.

   Lifts pendingFirst out of the shipped page and checks the cell reads it
   before cutting to two. Run: node tests/pending_bookings_show_first.cjs */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'operation', 'operation_collection_booking.html'), 'utf8');
let pass = 0, fail = 0;
function check(n, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  console.log((ok ? '  ok   ' : '  FAIL ') + n + (ok ? '' : '\n         got  ' + JSON.stringify(got) + '\n         want ' + JSON.stringify(want)));
}
const i = src.indexOf('function pendingFirst(');
let pendingFirst = null;
if (i < 0) { fail++; console.log('  FAIL the page has a pendingFirst rule'); }
else {
  const body = src.slice(i, src.indexOf('\n}\n', i) + 2);
  pendingFirst = new Function(body + '; return pendingFirst;')();
}
if (pendingFirst) {
  const day = [
    { n: 'SUNGAI MAK', status: 'confirmed' }, { n: 'A', status: 'completed' },
    { n: 'TAN ANAK A', status: 'pending' }, { n: 'B', status: 'confirmed' }, { n: 'LEE', status: 'pending' }];
  check('two pending on a day: both pills are pending', pendingFirst(day).slice(0, 2).map(b => b.n), ['TAN ANAK A', 'LEE']);
  check('the rest keep their order after them', pendingFirst(day).slice(2).map(b => b.n), ['SUNGAI MAK', 'A', 'B']);
  check('one pending: it leads, the first other follows',
    pendingFirst([{ n: 'X', status: 'confirmed' }, { n: 'P', status: 'pending' }]).map(b => b.n), ['P', 'X']);
  check('no pending: order unchanged', pendingFirst([{ n: 'X' }, { n: 'Y' }]).map(b => b.n), ['X', 'Y']);
  check('nothing booked is nothing', pendingFirst(null), []);
}
const cell = src.indexOf('bks.slice(0, 2).forEach');
check('the day cell sorts before cutting to two', cell > 0 && src.lastIndexOf('bks = pendingFirst(bks)', cell) > src.lastIndexOf('var bks =', cell), true);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
