/* A Seedling incentive row Checked in UNN1 with Wisnu ticked showed as
   "Nothing Checked" under UNN1, because the Transplanting sheet filtered an
   added job by the WORKER's register section. It is the row's nursery. */
const fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'npayroll', 'npayroll_script.js'), 'utf8');
const line = SRC.split('\n').find(l => l.includes("renderCustomJobClaims('transpl'")) || '';
let fail = 0;
if (!/l\.row\.nursery/.test(line)) { fail++; console.log('FAIL the Transplanting sheet files an added job by the row nursery ->', line.trim()); }
console.log((fail ? 0 : 1) + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
