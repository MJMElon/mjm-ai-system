/* The Worker Record Transplanting PDF puts every worker on ONE table, fitted to
   the page width. The office: "fit to 宽度 不要分开". */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'nursery_ops', 'plot_maintenance_script.js'), 'utf8');
const a = src.indexOf('function drawTransplantingSheet()');
const body = a < 0 ? '' : src.slice(a, src.indexOf('tchunks.forEach', a));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
ok(a >= 0, 'drawTransplantingSheet is there');
ok(/const tchunks = \[cols\.slice\(\)\];/.test(body), 'the workers are one chunk, never cut into pages');
ok(!/i \+= per/.test(body), 'no loop cuts the crew into chunks');
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
