/* AN UNPAID PREPAID ORDER IS HIDDEN, THE SAME AS AN UNPAID CASH ORDER.
   Prepaid pays before collection exactly like cash; the only difference is
   on Sales Web, where it holds its stock longer. Every reader here used to
   ask `paymentMethod === 'cash'`, so an unpaid prepaid order (VZH4N1) showed
   on Order & Collection with its whole balance. Only CREDIT shows unpaid.
   Run: node tests/prepaid_unpaid_is_hidden_like_cash.cjs
*/
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };

const ctx = { window: {} }; ctx.global = ctx.window;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared/shared_stock_analysis.js'), 'utf8'), ctx);
const SA = ctx.window.MJMStockAnalysis || ctx.MJMStockAnalysis;
ok(SA && typeof SA.openOrders === 'function', 'shared_stock_analysis.js exposes openOrders');

const o = (n, terms, status) => ({ id: n, orderNumber: n, paymentMethod: terms, rawStatus: status, derivedStatus: status, balance: 100 });
const open = SA ? SA.openOrders([
  o('CASH-UNPAID', 'cash', 'Pending Payment'),
  o('PRE-UNPAID', 'prepaid', 'Pending Payment'),
  o('CREDIT-UNPAID', 'credit', 'Pending Payment'),
  o('PRE-PAID', 'prepaid', 'Paid'),
  o('NO-TERMS-UNPAID', null, 'Pending Payment'),
]).map(x => x.orderNumber) : [];
ok(!open.includes('PRE-UNPAID'), 'an unpaid prepaid order is not counted as owed');
ok(!open.includes('CASH-UNPAID') && !open.includes('NO-TERMS-UNPAID'), 'an unpaid cash order is still not counted');
ok(open.includes('CREDIT-UNPAID'), 'an unpaid credit order is still counted');
ok(open.includes('PRE-PAID'), 'a paid prepaid order is counted');

const a = fs.readFileSync(path.join(ROOT, 'shared/shared_stock_analysis.js'), 'utf8');
const b = fs.readFileSync(path.join(ROOT, 'supabase/functions/_shared/stock_analysis.js'), 'utf8');
ok(a === b, 'the edge function copy of stock_analysis.js is the same file');

const page = fs.readFileSync(path.join(ROOT, 'operation/operation_stock_sales.js'), 'utf8');
ok(!/paymentMethod \|\| 'cash'\) === 'cash'/.test(page), "the page asks no unpaid filter `=== 'cash'` any more");
ok((page.match(/paymentMethod \|\| 'cash'\) !== 'credit'/g) || []).length === 5, 'all five unpaid filters on the page ask "not credit"');

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
