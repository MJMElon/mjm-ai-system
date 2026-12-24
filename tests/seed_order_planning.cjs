/* Seeds Control: Seed Order Planning and the Seed Delivery Schedule.
   Section 1 drives the rules (nursery_ops/seed_plan.js). Section 2 drives the
   REAL page against an in-memory database, so a save is read back as a row. */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const ROOT = path.join(__dirname, '..');
const PAGE = 'nursery_ops/nursery_ops_seeds.html';
// OCR_LIBS: a folder with pdfjs-dist@3.11.174, tesseract.js@5.1.1, @tesseract.js-data/eng@1.0.0 and
// jspdf@2.5.1 installed (npm install). Section 3 reads a real PDF and a real photo with them.
const LIBS = process.env.OCR_LIBS || '';

let pass = 0, fail = 0;
const ok = (c, m, got) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (got !== undefined ? '  -> got ' + JSON.stringify(got) : '')); } };
const safe = (f, d) => { try { return f(); } catch (e) { return d === undefined ? 'threw: ' + e.message : d; } };

console.log('\n1. the rules');
let SP = null;
try { SP = require(path.join(ROOT, 'nursery_ops/seed_plan.js')); } catch (e) { ok(false, 'nursery_ops/seed_plan.js loads', e.message); }
const R = (id, batch, date, qty, remark, breed) => ({ id, batch_name: batch, transaction_type: 'Seeds_Received', transaction_date: date, quantity_change: qty, remark, breed_name: breed || '' });
const LEDGER = [
  R(1, '281', '2026-11-17', 10500, 'Seeds received. Supplier: Applied Agricultural Resources Sdn. Bhd.. MPOB: 549080-021000. D/O: 014920. DO_Qty: 10000. Incl. 5% FOC.', 'AA Hybrida'),
  R(2, '282', '2026-11-30', 16050, 'Seeds received. Supplier: Tunas Services Enterprise. MPOB: 508134-619000. D/O: 01920. DO_Qty: 15000. Incl. 7% FOC.', 'UP'),
  R(3, '283', '2026-12-08', 10500, 'Seeds received. Supplier: Applied Agricultural Resources Sdn. Bhd.. MPOB: 549080-021000. D/O: 014940. DO_Qty: 10000. Incl. 5% FOC.', 'AA Hybrida'),
  R(4, '283', '2026-12-08', 10500, 'Seeds received. Supplier: Applied Agricultural Resources Sdn. Bhd.. MPOB: 549080-021000. D/O: 014940. DO_Qty: 10000. Incl. 5% FOC.', 'AA Hybrida'),
  R(5, '270', '2026-05-02', 10500, 'Seeds received. Supplier: Applied Agricultural Resources Sdn. Bhd.. MPOB: 1. DO_Qty: 10000.', 'AA Hybrida'),
  R(6, '284', '2026-12-11', 9000, 'Seeds received. Supplier: Applied Agricultural Resources Sdn. Bhd.. D/O: 015000.', 'AA Hybrida'),
];
const recs = safe(() => SP.receptions(LEDGER), []);
const rb = Object.fromEntries((recs || []).map(r => [r.batch, r]));
ok(Array.isArray(recs) && recs.length === 5, 'one reception per batch: 283 saved twice is ONE', recs.length);
ok(rb['281'] && rb['281'].supplier === 'Applied Agricultural Resources Sdn. Bhd.' && rb['281'].qty === 10000 && rb['281'].received === 10500, '281: supplier read up to MPOB, qty is the DO quantity, FOC not counted', rb['281']);
ok(rb['284'] && rb['284'].qty === 9000, '284: no DO_Qty in the remark, so the whole reception counts', rb['284'] && rb['284'].qty);
ok(rb['282'] && rb['282'].doNo === '01920', 'the D/O number is read too', rb['282'] && rb['282'].doNo);

const orders = [
  { id: 1, supplier: 'Applied Agricultural Resources Sdn Bhd', breed: 'AA Hybrida', order_date: '2026-10-20' },
  { id: 2, supplier: 'Tunas Services Enterprise', breed: '', order_date: '2026-10-25' },
  { id: 3, supplier: 'Applied Agricultural Resources Sdn Bhd', breed: '', order_date: '2026-10-01', cancelled_at: '2026-10-05T00:00:00Z' },
];
const dels = [
  { id: 11, order_id: 1, due_date: '2026-11-15', qty: 10000 },
  { id: 12, order_id: 1, due_date: '2026-12-10', qty: 20000 },
  { id: 21, order_id: 2, due_date: '2026-12-01', qty: 15000 },
  { id: 31, order_id: 3, due_date: '2026-11-20', qty: 50000 },
  { id: 13, order_id: 1, due_date: '2027-02-10', qty: 10000 },
];
const Mx = safe(() => SP.match(orders, dels, recs, []), null);
const on = id => Mx ? (Mx.byDelivery[id] || []).map(r => r.batch).join() : 'no match';
ok(on(11) === '281', '281 (17 Nov) is the 15 Nov delivery: same supplier spelled differently, nearest due day', on(11));
ok(on(12) === '283,284', '283 and 284 both arrived against the 10 Dec delivery of 20,000 (partial, then filled)', on(12));
ok(on(21) === '282', 'Tunas 282 is Tunas own delivery', on(21));
ok(on(31) === '', 'a CANCELLED order takes nothing, though its supplier and day fit', on(31));
ok(Mx && Mx.ofBatch['270'] === undefined, '270, received May before any order, is history and not asked', Mx && Mx.ofBatch['270']);
const today = '2026-12-17';
ok(safe(() => SP.deliveryState(dels[0], Mx.byDelivery[11], today)) === 'received', '15 Nov: 10,000 of 10,000 is Received');
ok(safe(() => SP.deliveryState(dels[1], Mx.byDelivery[12], today)) === 'partial', '10 Dec: 10,000 + 9,000 = 19,000 of 20,000 is Partially received', safe(() => SP.deliveryState(dels[1], Mx.byDelivery[12], today)));
const Mh = safe(() => SP.match(orders, dels, recs, [{ batch_name: '284', delivery_id: 13 }, { batch_name: '282', delivery_id: null }]), null);
ok(Mh && (Mh.byDelivery[13] || []).map(r => r.batch).join() === '284' && Mh.byDelivery[13][0].byHand === true, 'a HAND LINK wins: 284 linked to the Feb delivery is that delivery', Mh && Mh.byDelivery[13]);
ok(Mh && Mh.ofBatch['282'] === null && (Mh.byDelivery[21] || []).length === 0, 'a batch SET ASIDE by hand is on no delivery at all', Mh && Mh.ofBatch['282']);
ok(Mh && (Mh.byDelivery[12] || []).map(r => r.batch).join() === '283' && SP.deliveryState(dels[1], Mh.byDelivery[12], today) === 'partial', 'the 10 Dec delivery is Partial once 284 is taken off it', Mh && on(12));
ok(safe(() => SP.deliveryState({ due_date: '2026-12-01', qty: 5 }, [], today)) === 'late' && safe(() => SP.deliveryState({ due_date: '2027-01-01', qty: 5 }, [], today)) === 'scheduled', 'a day gone with nothing is Late, a day to come is Scheduled');

const S = { pnMonths: 3, damagePct: 3, cullPct: 10, bufferPct: 5, roundTo: 100 };
ok(safe(() => SP.seedsFor(8000, S)) === Math.ceil(8000 / 0.97 / 0.9 * 1.05 / 100) * 100, '8,000 seedlings: ÷0.97 ÷0.90 ×1.05, rounded up to the hundred', safe(() => SP.seedsFor(8000, S)));
ok(safe(() => SP.seedsFor(0, S)) === 0, 'no transplant target, no seeds');
const T = { '2027-02': { qty: 8000, plots: [{ nursery: 'BNN', plot: 'B1', qty: 8000 }] } };
const rows = safe(() => SP.monthRows(2026, T, [{ ym: '2026-12', qty: 12345, updated_by: 'Esther' }], orders, dels, recs, S), []);
const ry = Object.fromEntries((rows || []).map(r => [r.ym, r]));
ok(rows.length === 12, 'twelve seed-in months');
ok(ry['2026-11'] && ry['2026-11'].seedlings === 8000 && ry['2026-11'].transplantYM === '2027-02' && ry['2026-11'].suggested === SP.seedsFor(8000, S), 'Nov seeds are for the Feb transplant (3 months in the Pre Nursery)', ry['2026-11']);
ok(ry['2026-11'].planned === ry['2026-11'].suggested && ry['2026-11'].keyed === null, 'with nothing keyed, the plan IS the suggestion');
ok(ry['2026-12'].keyed === 12345 && ry['2026-12'].planned === 12345, 'a figure keyed by hand wins over the suggestion');
ok(ry['2026-11'].ordered === 10000 && ry['2026-12'].ordered === 35000, 'ordered = deliveries due that month, a cancelled order left out', [ry['2026-11'].ordered, ry['2026-12'].ordered]);
ok(ry['2026-11'].received === 25000 && ry['2026-12'].received === 19000, 'received = Seeds In of the month, DO quantity', [ry['2026-11'].received, ry['2026-12'].received]);
ok(ry['2026-12'].toOrder === 0 && ry['2026-11'].toOrder === Math.max(0, ry['2026-11'].planned - 10000), 'still to order = planned less ordered, never below nought');

// The link starts in 2026; a 2026 order due in late December 2025 still takes its batch.
const lfO = [{ id: 1, supplier: 'PAMOL PLANTATIONS SDN BHD', breed: 'IOI DXP HYBRID', order_date: '2025-12-29' }];
const lfD = [{ id: 1, order_id: 1, due_date: '2025-12-29', qty: 10000 }, { id: 2, order_id: 1, due_date: '2026-02-13', qty: 10000 }];
ok(safe(() => SP.linkFrom(lfO, lfD)) === '2025-12-29' && safe(() => SP.linkFrom([], [])) === '2026-01-01', 'the link starts 1 Jan 2026, or a December delivery of a 2026 order');
const lfR = [{ batch: '246', date: '2025-11-28', supplier: 'PAMOL PLANTATIONS SDN BHD', breed: 'IOI', qty: 10000 }, { batch: '251', date: '2025-12-29', supplier: 'PAMOL PLANTATIONS SDN BHD', breed: 'IOI', qty: 10000 }];
const lfM = safe(() => SP.match(lfO, lfD, lfR, []), { ofBatch: {} });
ok(lfM.ofBatch['251'] === 1 && !('246' in lfM.ofBatch), 'a batch received before 2026 is never matched: 251 takes the Dec delivery, 246 is history', lfM.ofBatch);
// One row per PO: Pamol 021831 Jan 2026 is due 31 Jan, and 251 arrived 29 Dec 2025.
const hlD = [{ id: 1, order_id: 1, due_date: '2026-01-31', qty: 10000 }, { id: 2, order_id: 1, due_date: '2026-02-28', qty: 10000 }];
const hlR = lfR.concat([{ batch: '255', date: '2026-02-13', supplier: 'PAMOL PLANTATIONS SDN BHD', breed: 'IOI', qty: 10000 }]);
const hlA = safe(() => SP.match(lfO, hlD, hlR, []), { ofBatch: {} });
const hlB = safe(() => SP.match(lfO, hlD, hlR, [{ batch_name: '251', delivery_id: 1 }]), { ofBatch: {} });
ok(hlA.ofBatch['251'] === undefined && hlA.ofBatch['255'] === 1, 'without a link 251 (Dec 2025) is history and 255 falls on January', hlA.ofBatch);
ok(hlB.ofBatch['251'] === 1 && hlB.ofBatch['255'] === 2, 'a HAND LINK counts before 2026: 251 is January, 255 is February', hlB.ofBatch);
// A line marked Not supplied waits for nothing: Kimia 022475 Aug and Sep.
const nsO = [{ id: 1, supplier: 'KIMIA UTAMA SDN BHD', breed: 'AAR HYBRIDA 1S', order_date: '2025-11-17' }, { id: 2, supplier: 'KIMIA UTAMA SDN BHD', breed: 'AAR HYBRIDA 1S', order_date: '2026-02-05' }];
const nsD = [{ id: 1, order_id: 1, due_date: '2026-09-30', qty: 10000 }, { id: 2, order_id: 1, due_date: '2026-10-31', qty: 10000 }, { id: 3, order_id: 2, due_date: '2026-09-30', qty: 10000, remark: 'Not supplied, moving to 2027' }];
const nsR = [{ batch: '276', date: '2026-09-16', supplier: 'Applied Agricultural Resources Sdn. Bhd.', breed: 'AA Hybrida 1S', qty: 10000 }, { batch: '278', date: '2026-10-13', supplier: 'Applied Agricultural Resources Sdn. Bhd.', breed: 'AA Hybrida 1S', qty: 10000 }];
const nsM = safe(() => SP.match(nsO, nsD, nsR, []), { ofBatch: {} });
ok(nsM.ofBatch['276'] === 1 && nsM.ofBatch['278'] === 2, 'a Not supplied line takes no batch: 278 (13 Oct) is October, not the empty September', nsM.ofBatch);

console.log('\n1c. PO reader: a delivery is a month, a year and its seeds');
let PO = null;
try { require(path.join(ROOT, 'nursery_ops/po_ocr.js')); PO = globalThis.MJMPoOcr; } catch (e) { ok(false, 'nursery_ops/po_ocr.js loads', e.message); }
const poDels = t => safe(() => PO.parse(t, {}).deliveries.map(d => d.due_date.slice(0, 7) + '=' + d.qty).join(' '), 'threw');
ok(poDels('PO No: 1\nDate: 12/03/2026\nDelivery Month   Year   Qty\nApril   2026   30000\nMay   2026   30000') === '2026-04=30000 2026-05=30000', 'a table of Month  Year  Qty, figures with no comma', poDels('PO No: 1\nDate: 12/03/2026\nDelivery Month   Year   Qty\nApril   2026   30000\nMay   2026   30000'));
ok(poDels('PO No: 1\nDate: 12/03/2026\nJan 2027   Feb 2027   Mar 2027\n30,000   30,000   20,000') === '2027-01=30000 2027-02=30000 2027-03=20000', 'months across one line, the seeds under them');
ok(poDels('PO No: 1\nDate: 12/03/2026\nDelivery: Jan 2027 30,000, Feb 2027 30,000, Mar 2027 20,000') === '2027-01=30000 2027-02=30000 2027-03=20000', 'several months and seeds on one line');
ok(poDels('PO No: 1\nDate: 12/03/2026\n04/2026   30000\n05/2026   30000') === '2026-04=30000 2026-05=30000', 'a month written as 04/2026');
ok(poDels('PO No: 1\nDate: 12/03/2026\nApr-26  30K\nMay-26  30K') === '2026-04=30000 2026-05=30000', 'Apr-26 and 30K');
ok(poDels('PO No: 1\nDate: 12/11/2026\nDelivery schedule\nDecember  30,000\nJanuary  30,000') === '2026-12=30000 2027-01=30000', 'a month with no year: the order year, the next year for a month before the order', poDels('PO No: 1\nDate: 12/11/2026\nDelivery schedule\nDecember  30,000\nJanuary  30,000'));
ok(poDels('PO No: 1\nDate: 12/11/2026\nDelivery Schedule 2027\nJan 30,000\nFeb 30,000') === '2027-01=30000 2027-02=30000', 'a year written over the schedule is used');

// The office own PO layout (PO 023115): a quantity written 10,000.00 SEEDS, the FOC on a line of its own.
const kimia = ['PURCHASE ORDER', 'Supplier : KIMIA UTAMA SDN BHD   PO No.   : 023115', 'Date   : 14/08/2026',
  'No.   Item Description   Qty   Unit', '1 AA HYBRIDA IS OIL PALM GERMINATED SEEDS   0.00   0.00   0.00   0.00   0.00',
  '2 ADD 5% FOC   2,000.00   SEEDS   0.00   0.00   0.00   0.00',
  '3 MONTH OF DELIVERY: MAR 2027   10,000.00 SEEDS   3.20   0.00   0.00 32,000.00',
  '4 MONTH OF DELIVERY: APR 2027   10,000.00 SEEDS   3.20   0.00   0.00 32,000.00',
  '5 MONTH OF DELIVERY: MAY 2027   10,000.00 SEEDS   3.20   0.00   0.00 32,000.00',
  '6 MONTH OF DELIVERY: JUN 2027   10,000.00 SEEDS   3.20   0.00   0.00 32,000.00', 'TOTAL (RM)   128,000.00'].join('\n');
const kp = safe(() => PO.parse(kimia, { suppliers: ['KIMIA UTAMA SDN BHD'] }), {});
ok(poDels(kimia) === '2027-03=10000 2027-04=10000 2027-05=10000 2027-06=10000', 'PO 023115: four months of 10,000.00 SEEDS; 3.20 and 32,000.00 stay money', poDels(kimia));
ok(kp.po_no === '023115' && kp.order_date === '2026-08-14' && kp.supplier === 'KIMIA UTAMA SDN BHD' && /2,000/.test(kp.remark), 'and its PO number, date, supplier, and the 2,000 FOC named, not counted', kp);

console.log('\n1b. breed, IP, schedule, planning grid');
ok(safe(() => ['AA Hybrida 1S', 'UPB PREMIER HYBRID', 'IOI DxP HYBRID', 'UP'].map(b => SP.breedGroup(b)).join()) === 'AAR,UP,IOI,UP', 'the three families: AAR, UP, IOI', safe(() => ['AA Hybrida 1S', 'UPB PREMIER HYBRID', 'IOI DxP HYBRID', 'UP'].map(b => SP.breedGroup(b))));
ok(safe(() => SP.breedGroup('', 'Kimia Utama Sdn Bhd')) === 'AAR', 'no breed: the supplier names it (Kimia Utama sells AAR)');
const Mk = safe(() => SP.match([{ id: 9, supplier: 'KIMIA UTAMA SDN BHD', breed: 'AAR HYBRIDA 1S', order_date: '2026-10-01' }], [{ id: 91, order_id: 9, due_date: '2026-11-15', qty: 10000 }], recs, []), null);
ok(Mk && (Mk.byDelivery[91] || []).map(r => r.batch).join() === '281', 'an order through an agent matches on the breed: Kimia AAR takes 281', Mk && Mk.byDelivery[91]);
ok(safe(() => SP.addMonths('2026-11-30', 3)) === '2027-02-28' && safe(() => SP.addMonths('2026-12-01', 3)) === '2027-03-01', 'an IP is good for 3 calendar months, 30 Nov runs to 28 Feb', [safe(() => SP.addMonths('2026-11-30', 3))]);
const ipS = (d, r) => safe(() => SP.ipState(d, r || [], today, 3).state);
ok(ipS({ qty: 10, due_date: '2027-01-10' }) === 'none', 'no IP date: Pending');
ok(ipS({ qty: 10, due_date: '2027-02-10', ip_applied_on: '2026-12-01' }) === 'valid', 'applied 1 Dec for a 10 Feb delivery: valid');
ok(ipS({ qty: 10, due_date: '2027-04-10', ip_applied_on: '2026-12-01' }) === 'short', 'applied 1 Dec for a 10 Apr delivery: it runs out first');
ok(ipS({ qty: 10, due_date: '2026-12-10', ip_applied_on: '2026-08-01' }) === 'expired', 'run out on 1 Nov with the delivery not in: Expired');
ok(ipS({ qty: 10, due_date: '2026-12-10', ip_applied_on: '2026-08-01' }, [{ qty: 10 }]) === 'done', 'a delivery that arrived: the IP has done its job');
const SY = safe(() => SP.scheduleYear(2026, orders, dels, Mx, recs), null);
ok(SY && SY.orders.length === 2 && SY.ordered['2026-12'] === 35000 && SY.ordered['2026-11'] === 10000, 'the 2026 schedule: two live orders, 10,000 due in Nov and 35,000 in Dec, the cancelled one left out', SY && [SY.orders.length, SY.ordered['2026-11'], SY.ordered['2026-12']]);
ok(SY && SY.received['2026-11'] === 25000 && SY.received['2026-12'] === 19000, 'received in the month each batch ARRIVED: 281 and 282 in Nov, 283 and 284 in Dec', SY && [SY.received['2026-11'], SY.received['2026-12']]);
const s1 = SY && SY.orders.find(x => x.o.id === 1);
ok(s1 && s1.total === 40000 && s1.have === 29000 && s1.pct === 72.5 && s1.outstanding === 11000, 'order 1: 29,000 of 40,000 is 72.5%, 11,000 outstanding', s1 && [s1.total, s1.have, s1.pct, s1.outstanding]);
ok(SY && SY.allSeedsIn['2026-05'] === 10000 && SY.received['2026-05'] === 0, 'every Seeds In counts in All Seeds In, on an order or not (270 in May)');
// What arrived belongs to its delivery year: Pamol Jan 2026, batch 251 in on 29 Dec 2025.
const PM = { byDelivery: { 58: [{ batch: '251', date: '2025-12-29', qty: 10000, byHand: true }] } };
const PY = safe(() => SP.scheduleYear(2026, [{ id: 9, supplier: 'PAMOL', breed: 'IOI' }], [{ id: 58, order_id: 9, due_date: '2026-01-31', qty: 10000 }], PM, []), null);
const pr = PY && PY.orders[0];
ok(pr && pr.received['2026-01'] === 10000 && pr.recs['2026-01'] && pr.recs['2026-01'][0].otherYear, 'Pamol Jan 2026: batch 251, in on 29 Dec 2025, shows as received in Jan', pr && pr.received);
const P25 = safe(() => SP.scheduleYear(2025, [{ id: 9, supplier: 'PAMOL', breed: 'IOI' }], [{ id: 58, order_id: 9, due_date: '2026-01-31', qty: 10000 }], PM, []), null);
ok(P25 && P25.orders.length === 0 && P25.received['2025-12'] === 0, 'and not on the 2025 sheet as well, so it is counted once', P25 && P25.received['2025-12']);
// The same supplier and breed is one group: No, Supplier, Breed, Total and % delivered once.
const mk = (id, sup, br, total, have, oc, rc) => ({ o: { id, supplier: sup, breed: br }, total, have, ordered: { '2026-11': oc }, received: { '2026-11': rc } });
const GR = safe(() => SP.scheduleGroups([mk(1, 'Kimia Utama', 'AAR', 30000, 20000, 30000, 20000), mk(2, 'Tunas', 'UP', 10000, 0, 10000, 0), mk(3, 'KIMIA  utama', 'aar', 10000, 10000, 10000, 10000)]), []);
ok(GR.length === 2 && GR[0].rows.map(x => x.o.id).join() === '1,3' && GR[1].rows.map(x => x.o.id).join() === '2', 'two Kimia AAR POs are one group (case and spaces do not split it), Tunas its own', GR.map(g => g.rows.map(x => x.o.id)));
ok(GR[0] && GR[0].ordered === 40000 && GR[0].received === 30000 && GR[0].pct === 75, 'the group Total is the two POs added, 30,000 of 40,000 is 75%', GR[0] && [GR[0].ordered, GR[0].received, GR[0].pct]);
const GR3 = safe(() => SP.scheduleGroups([mk(1, 'KIMIA UTAMA SDN BHD', 'AAR HYBRIDA 1S', 1, 0, 1, 0), mk(2, 'KIMIA UTAMA SDN BHD', 'AA Hybrida 1S', 1, 0, 1, 0)]), []);
ok(GR3.length === 1 && GR3[0].breeds.join('|') === 'AAR HYBRIDA 1S|AA Hybrida 1S', 'two spellings of the AAR breed on Kimia POs are one group, both spellings listed', GR3.map(g => g.breeds));
const GR2 = safe(() => SP.scheduleGroups([mk(1, 'Kimia Utama', 'AAR', 1, 0, 1, 0), mk(2, 'Kimia Utama', 'IOI', 1, 0, 1, 0)]), []);
ok(GR2.length === 2, 'the same supplier with another breed is another group', GR2.length);
const GI = { year: 2027, thisYM: '2026-12', settings: S,
  transplanted: { '2026-03': 8000 }, target: { '2027-06': 9000, '2027-03': 5000 }, salesPlan: { '2027-05': 4000 }, sold: { '2026-11': 300 },
  orders, deliveries: dels, recs, planRows: [], manual: { alloc: { '2027-01': 1500 }, sales: { '2027-06': 777 } } };
const GG = safe(() => SP.planGrid(GI), null), gc = ym => GG && GG.cols.find(c => c.ym === ym);
ok(GG && GG.cols.length === 12, 'the grid: twelve month columns');
ok(gc('2027-01') && gc('2027-01').alloc === 1500, 'a keyed Allocated figure stands');
ok(gc('2027-03') && gc('2027-03').propose.suggested === SP.seedsFor(9000, S), 'propose new seed in for Mar is the Jun transplant target as seeds');
ok(gc('2027-02') && gc('2027-02').sched.AAR === 10000 && gc('2027-02').sched.total === 10000, 'scheduled seed in is by family: the Feb AAR delivery', gc('2027-02') && gc('2027-02').sched);
ok(gc('2027-02') && gc('2027-02').m1.qty === 10000 && gc('2027-02').m1.from === 'scheduled', 'a future month counts the SCHEDULED seeds at 1 month');
ok(gc('2027-03') && gc('2027-03').m2.qty === 10000 && gc('2027-04') && gc('2027-04').m3.qty === 10000, 'and they are 2 months old in Mar and 3 months in Apr');
ok(gc('2027-03') && gc('2027-03').trans.value === 5000 && gc('2027-03').trans.from === 'target', 'transplanting in a future month is the Life of Plot target');
ok(gc('2027-06') && gc('2027-06').sales.value === 777 && gc('2027-06').sales.keyed && gc('2027-05').sales.value === 4000, 'sales collection: the target, unless keyed', gc('2027-05') && gc('2027-05').sales);
const G26 = safe(() => SP.planGrid(Object.assign({}, GI, { year: 2026 })), null), g26 = ym => G26 && G26.cols.find(c => c.ym === ym);
ok(g26('2026-12') && g26('2026-12').full === 8000 && g26('2026-12').fullFrom === 'actual' && g26('2026-12').avail === 7200, 'Dec 2026 matured = the 8,000 transplanted in Mar, 7,200 after 10% culled', g26('2026-12'));
ok(g26('2026-11') && g26('2026-11').sales.value === 300 && g26('2026-11').sales.from === 'actual', 'a past month sales collection is the delivery orders');
ok(g26('2026-11') && g26('2026-11').m1.qty === 25000 && g26('2026-11').m1.from === 'actual', 'a past month counts the ACTUAL Seeds In');
const YR = safe(() => SP.yearly(recs, { '2026-11': 300, '2027-02': 500 }, [2026, 2027]), []);
ok(YR[0] && YR[0].seedsIn === 54000 && YR[1].sold === 500 && YR[1].ratio === Math.round(500 / 54000 * 1000) / 10, 'seeds purchased by year, and last year in against this year sold', YR);

console.log('\n2. the page');
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  const ext = path.extname(p);
  res.writeHead(200, { 'Content-Type': ext === '.html' ? 'text/html' : ext === '.js' ? 'application/javascript' : 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});

(async () => {
  let chromium;
  try { ({ chromium } = require('playwright')); } catch (e) { console.log('  playwright missing'); process.exit(1); }
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const browser = await chromium.launch();
  const DB = {
    shared_inventory_logs: LEDGER.concat([
      { id: 50, batch_name: '250', plot_name: 'B1', transaction_type: 'Transplanted', transaction_date: '2026-03-10', quantity_change: 8000, remark: 'Date: 2026-03-10' },
    ]),
    shared_plots: [{ plot_name: 'B1', nursery_name: 'BNN' }],
    shared_breeds: [{ name: 'AA Hybrida' }, { name: 'UP' }],
    nops_seed_orders: [], nops_seed_deliveries: [], nops_seed_delivery_links: [], nops_seed_plan_months: [], nops_maint_config: [],
  };
  async function open(perms, db) {
    const page = await browser.newPage({ viewport: { width: 1360, height: 1000 } });
    page.setDefaultTimeout(3000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());
    // Tailwind cannot be fetched here; its .hidden is the one class the page leans on.
    // TWCSS=/path/out.css draws it with a real Tailwind build (for SHOT=/dir screenshots).
    const tw = process.env.TWCSS ? fs.readFileSync(process.env.TWCSS, 'utf8') : '.hidden{display:none!important}';
    await page.route('**/cdn.tailwindcss.com/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'document.head.insertAdjacentHTML("beforeend", ' + JSON.stringify('<style>' + tw + '</style>') + ')' }));
    await page.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await page.route('**/fonts.googleapis.com/**', r => r.fulfill({ status: 200, body: '' }));
    // The free OCR: pdf.js and Tesseract, served from an npm install (OCR_LIBS) in the CDN's place.
    if (LIBS) await page.route(/cdn\.jsdelivr\.net\/npm\/(pdfjs-dist|tesseract\.js|tesseract\.js-core|@tesseract\.js-data\/eng)@[^/]+\/(.*)$/, r => {
      const m = r.request().url().match(/npm\/(pdfjs-dist|tesseract\.js|tesseract\.js-core|@tesseract\.js-data\/eng)@[^/]+\/(.*)$/);
      const f = path.join(LIBS, 'node_modules', m[1], m[2].split('?')[0]);
      if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
      const type = /\.wasm$/.test(f) ? 'application/wasm' : /\.js$/.test(f) ? 'application/javascript' : 'application/octet-stream';
      return r.fulfill({ status: 200, contentType: type, body: fs.readFileSync(f) });
    });
    await page.route('**/shared_nelos_dock.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await page.addInitScript(({ db, perms }) => {
      const DB = window.__DB = JSON.parse(JSON.stringify(db));
      let seq = 1000;
      function q(table) {
        const st = { f: [], op: 'select', payload: null, single: false, from: 0, to: 1e9, conflict: null, back: false };
        const rows = () => (DB[table] = DB[table] || []);
        const match = r => st.f.every(([k, v, how]) => how === 'in' ? v.map(String).includes(String(r[k])) : String(r[k]) === String(v));
        const run = () => {
          if (table === 'shared_profiles') return { data: { id: 'u1', full_name: 'Esther', email: 'e@x.com', user_type: 'system', permissions: perms }, error: null };
          if (DB[table] === undefined && !['nops_maint_config'].includes(table)) return st.single ? { data: null, error: null } : { data: [], error: null };
          if (st.op === 'insert') {
            const add = (Array.isArray(st.payload) ? st.payload : [st.payload]).map(x => Object.assign({ id: ++seq, created_at: new Date().toISOString() }, x));
            rows().push(...add);
            return { data: st.single ? add[0] : add, error: null };
          }
          if (st.op === 'upsert') {
            const k = st.conflict || 'id';
            (Array.isArray(st.payload) ? st.payload : [st.payload]).forEach(x => {
              const i = rows().findIndex(r => String(r[k]) === String(x[k]));
              if (i >= 0) rows()[i] = Object.assign({}, rows()[i], x); else rows().push(Object.assign({ id: ++seq }, x));
            });
            return { data: null, error: null };
          }
          if (st.op === 'update') { rows().forEach((r, i) => { if (match(r)) rows()[i] = Object.assign({}, r, st.payload); }); return { data: null, error: null }; }
          if (st.op === 'delete') { DB[table] = rows().filter(r => !match(r)); if (table === 'nops_seed_orders') { const ids = new Set(DB.nops_seed_orders.map(o => o.id)); DB.nops_seed_deliveries = DB.nops_seed_deliveries.filter(d => ids.has(d.order_id)); } return { data: null, error: null }; }
          const r = rows().filter(match).sort((a, b) => (a.id || 0) - (b.id || 0));
          if (st.single) return { data: r[0] || null, error: null };
          return { data: r.slice(st.from, Math.min(st.to, st.from + 999) + 1), error: null };
        };
        const self = {
          select() { if (st.op !== 'select') st.back = true; return self; },
          insert(p) { st.op = 'insert'; st.payload = p; return self; },
          upsert(p, o) { st.op = 'upsert'; st.payload = p; st.conflict = o && o.onConflict; return self; },
          update(p) { st.op = 'update'; st.payload = p; return self; },
          delete() { st.op = 'delete'; return self; },
          eq(k, v) { st.f.push([k, v]); return self; }, in(k, v) { st.f.push([k, v, 'in']); return self; },
          order() { return self; }, limit() { return self; }, neq() { return self; }, is() { return self; }, not() { return self; }, or() { return self; },
          range(a, b) { st.from = a; st.to = b; return self; },
          maybeSingle() { st.single = true; return Promise.resolve(run()); }, single() { st.single = true; return Promise.resolve(run()); },
          then(a, b) { return Promise.resolve(run()).then(a, b); },
        };
        return self;
      }
      window.supabase = { createClient: () => ({
        from: q, rpc: () => Promise.resolve({ data: [], error: null }),
        storage: { from: (b) => ({ upload: async (path, f, o) => { (window.__UPLOADS = window.__UPLOADS || []).push({ bucket: b, path, type: o && o.contentType, size: f.size }); return { data: { path }, error: null }; },
          getPublicUrl: (path) => ({ data: { publicUrl: 'https://files.test/' + b + '/' + path } }) }) },
        functions: { invoke: async (name, o) => { window.__INVOKE = { name, body: o && o.body }; return window.__FN_RESP || { data: null, error: { message: 'no stub' } }; } },
        auth: {
          getSession: async () => ({ data: { session: { user: { id: 'u1', email: 'e@x.com' } } }, error: null }),
          getUser: async () => ({ data: { user: { id: 'u1', email: 'e@x.com' } }, error: null }),
          onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
          signOut: async () => ({ error: null }),
        },
        channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: () => {},
      }) };
    }, { db, perms });
    await page.goto(`http://localhost:${port}/${PAGE}`, { waitUntil: 'load' }).catch(() => {});
    await page.waitForTimeout(1500);
    return { page, errors };
  }
  try {
    const { page, errors } = await open({ modules: { nursery_ops: 'admin' } }, DB);
    const shown = sel => page.evaluate(s => { const e = document.querySelector(s); return !!e && !e.classList.contains('hidden'); }, sel).catch(() => false);
    ok(await shown('#main'), 'the page opens');
    ok(errors.length === 0, 'no script errors', errors);
    const tabs = await page.$$eval('.seg button[data-tab]', b => b.map(x => x.textContent.trim())).catch(() => []);
    ok(tabs.join('|') === 'Seed Order Planning|Seed Delivery Schedule|Calculators', 'three parts: Seed Order Planning, Seed Delivery Schedule, Calculators', tabs);
    ok(await shown('#view-plan') && !(await shown('#view-delivery')), 'it opens on Seed Order Planning');
    ok((await page.$$eval('#plan-head th', t => t.length).catch(() => 0)) === 13, 'the planning grid: a label column and twelve months');
    ok((await page.$$eval('[data-plan]', t => t.length).catch(() => 0)) === 12, 'a Propose new seed in box per month');
    const labs = await page.$$eval('#plan-body td.lab', t => t.map(x => x.textContent.trim())).catch(() => []);
    ok(['Full matured MN seedling', 'Allocated / estimate deliver', 'Propose new seed in', 'Scheduled seed in', '1 month', '2 months', '≥ 3 months', 'PN total amount', 'Sales collection', 'Transplanting / empty plot / new expansion', 'Vacant in MN (BNN, UNN 1, UNN 2)', 'PN remaining seedling (> 3 months)'].every(l => labs.includes(l)), 'the rows of the office sheet', labs);
    await page.fill('[data-grid="alloc|' + (await page.evaluate(() => YEAR)) + '-05"]', '2,000').catch(() => {});
    await page.dispatchEvent('[data-grid^="alloc|"][data-grid$="-05"]', 'change').catch(() => {});
    await page.waitForTimeout(300);
    const gcfg = await page.evaluate(() => (window.__DB.nops_maint_config || []).find(r => r.key === 'seed_plan_grid'));
    ok(gcfg && JSON.parse(gcfg.txt_value).alloc[(await page.evaluate(() => YEAR)) + '-05'] === 2000, 'a keyed cell is stored in seed_plan_grid', gcfg);
    ok(await page.evaluate(() => document.querySelector('[data-grid^="alloc|"][data-grid$="-05"]').classList.contains('keyed')), 'and shows it is keyed');
    const yt = await page.textContent('#plan-yearly').catch(() => '');
    ok(/Seeds purchased/.test(yt) && /54,000/.test(yt), 'the yearly table: seeds purchased in 2026', yt.slice(0, 160));
    const st = await page.textContent('#target-state').catch(() => '');
    ok(/Propose new seed in =/.test(st), 'the Life of Plot transplant targets were read', st);
    const tgt = await page.evaluate(() => Object.keys(target).length ? target : null).catch(() => null);
    ok(!!tgt, 'a transplant target came back from Life of Plot for B1', tgt);
    const sugOk = await page.evaluate(() => SP.monthRows(YEAR - 1, target, [], [], [], [], settings).concat(SP.monthRows(YEAR, target, [], [], [], [], settings), SP.monthRows(YEAR + 1, target, [], [], [], [], settings))
      .filter(r => r.seedlings > 0).every(r => r.suggested === SP.seedsFor(r.seedlings, settings))).catch(() => false);
    ok(sugOk, 'every suggestion is that target turned into seeds');

    // A planned figure keyed by hand, and taken back off.
    await page.fill('[data-plan="' + (await page.evaluate(() => YEAR)) + '-03"]', '4,500').catch(() => {});
    await page.dispatchEvent('[data-plan$="-03"]', 'change').catch(() => {});
    await page.waitForTimeout(250);
    let pm = await page.evaluate(() => window.__DB.nops_seed_plan_months);
    ok(pm.length === 1 && pm[0].qty === 4500 && pm[0].updated_by === 'Esther', 'a planned figure is stored, with who keyed it', pm);
    ok(await page.evaluate(() => document.querySelector('[data-plan$="-03"]').classList.contains('keyed')), 'and the box shows it is keyed by hand');
    await page.fill('[data-plan$="-03"]', '').catch(() => {});
    await page.dispatchEvent('[data-plan$="-03"]', 'change').catch(() => {});
    await page.waitForTimeout(250);
    pm = await page.evaluate(() => window.__DB.nops_seed_plan_months);
    ok(pm.length === 0, 'emptying it puts the month back on the suggestion', pm);

    const SHOT = process.env.SHOT;
    if (SHOT) await page.screenshot({ path: path.join(SHOT, 'seed_plan.png'), fullPage: true });
    // An order with two deliveries.
    await page.click('.seg button[data-tab="delivery"]').catch(() => {});
    ok(await shown('#view-delivery') && (await shown('#year-step')), 'Seed Delivery Schedule opens, with the year stepper');
    const setMY = (n, ym) => page.evaluate(([n, ym]) => { const r = document.querySelectorAll('#o-dls .dl-row')[n - 1]; r.querySelector('.dl-mon').value = ym.slice(5, 7); r.querySelector('.dl-yr').value = ym.slice(0, 4); }, [n, ym]).catch(() => {});
    ok(!(await page.$('#add-order-btn')), 'there is no New Order button: an order comes in through Upload PO');
    await page.evaluate(() => openOrder(null)).catch(() => {});
    const boxes = await page.$$eval('#o-dls .dl-row:first-child input:not([type=hidden]), #o-dls .dl-row:first-child select', e => e.map(x => x.className)).catch(() => []);
    ok(boxes.length === 3 && /dl-mon/.test(boxes[0]) && /dl-yr/.test(boxes[1]) && /dl-qty/.test(boxes[2]), 'a delivery row is Month, Year and Seeds, nothing else', boxes);
    await page.fill('#o-po', 'PO-31').catch(() => {});
    await page.fill('#o-date', '2026-10-20').catch(() => {});
    await page.fill('#o-supplier', 'Applied Agricultural Resources Sdn Bhd').catch(() => {});
    await page.fill('#o-breed', 'AA Hybrida').catch(() => {});
    await setMY(1, '2026-11');
    await page.fill('#o-dls .dl-row:nth-child(1) .dl-qty', '10000').catch(() => {});
    await page.click('#o-add-dl').catch(() => {});
    await setMY(2, '2026-12');
    await page.fill('#o-dls .dl-row:nth-child(2) .dl-qty', '20000').catch(() => {});
    ok((await page.textContent('#o-total').catch(() => '')) === '30,000', 'the order total adds its deliveries', await page.textContent('#o-total').catch(() => ''));
    await page.click('#o-save').catch(() => {});
    await page.waitForTimeout(400);
    const db1 = await page.evaluate(() => window.__DB);
    ok(db1.nops_seed_orders.length === 1 && db1.nops_seed_orders[0].po_no === 'PO-31' && db1.nops_seed_orders[0].created_by === 'Esther', 'one order stored, with its PO and who keyed it', db1.nops_seed_orders);
    ok(db1.nops_seed_deliveries.length === 2 && db1.nops_seed_deliveries.every(d => d.order_id === db1.nops_seed_orders[0].id), 'its two deliveries stored against it', db1.nops_seed_deliveries);
    ok(db1.nops_seed_deliveries.map(d => d.due_date).sort().join() === '2026-11-30,2026-12-31', 'a month and year is stored as the last day of that month', db1.nops_seed_deliveries);
    const card = await page.textContent('#sched').catch(() => '');
    const rl = await page.$$eval('#sched td.rl', t => t.map(x => x.textContent.trim())).catch(() => []);
    const hd = await page.$$eval('#sched thead th', t => t.slice(0, 5).map(x => x.textContent.trim())).catch(() => []);
    ok(hd.join('|') === 'No|Breed|Supplier|PO|Month', 'the schedule reads No, Breed, Supplier, then PO', hd);
    const spans = await page.$$eval('#sched tbody tr.first td.of', t => t.map(x => x.getAttribute('rowspan'))).catch(() => []);
    ok(spans.length === 8 && spans.every(x => x === '5'), 'one PO: No, Breed, Supplier, PO, Total, % delivered, Outstanding and Remarks span its five rows', spans);
    ok(rl.join('|') === 'Batch|Delivery date|IP|Ordered|Received', 'each order is the sheet five rows: Batch, Delivery date, IP, Ordered, Received', rl);
    ok(/281/.test(card) && /283/.test(card) && /284/.test(card), 'what arrived is matched by itself off Seeds In: 281, 283 and 284', card.slice(0, 300));
    ok(/96\.7%/.test(card) && /1,000/.test(card), 'the order reads 96.7% delivered, 1,000 outstanding', card.slice(0, 400));
    const ipt = await page.$$eval('#sched .ipb', b => b.map(x => x.className.split(' ').pop())).catch(() => []);
    ok(ipt.join() === 'done,none', 'IP: the Nov delivery arrived, the Dec delivery has none applied', ipt);
    const hid0 = await page.evaluate(() => { const w = document.getElementById('dl-month-wrap'); return !!w && w.classList.contains('hidden'); });
    ok(hid0, 'the summary table is hidden until asked for');
    await page.click('#dl-table-btn').catch(() => {});
    const tblOpen = await page.evaluate(() => { const w = document.getElementById("dl-month-wrap"); return !!w && !w.classList.contains('hidden') && document.getElementById('dl-table-btn').textContent.trim(); });
    ok(tblOpen === "Hide table", "Show table opens it, and the button then reads Hide table", tblOpen);
    const dm = await page.textContent('#dl-month').catch(() => '');
    ok(/Dec 2026/.test(dm) && /20,000/.test(dm), 'the summary table shows the December order', dm.slice(0, 200));
    ok(/<rect/.test(await page.innerHTML('#dl-chart').catch(() => '')), 'and the summary chart is drawn');
    if (process.env.SHOT) { const el = await page.$('#dl-chart'); if (el) await el.screenshot({ path: path.join(process.env.SHOT, 'dl_chart.png') }); }
    const ch = await page.evaluate(() => { const c = document.getElementById('dl-chart'); return c ? { txt: [...c.querySelectorAll('text')].map(t => t.textContent), bars: c.querySelectorAll('rect').length } : null; });
    ok(ch && ch.txt.includes('Seeds (quantity)') && ch.txt.some(t => /^Month \(\d{4}\)$/.test(t)), 'both chart axes are titled', ch && ch.txt.slice(0, 8));
    ok(ch && !ch.txt.some(t => /^\d+(\.\d+)?[kK]$/.test(t)), 'no figure on the chart is shortened to a k', ch && ch.txt.filter(t => /k$/i.test(t)));
    ok(ch && ch.txt.filter(t => /^\d{1,3}(,\d{3})+$/.test(t)).length >= ch.bars, 'every bar carries its figure in full', ch && ch.bars);
    ok(!/All Seeds In/.test(dm), 'the month table has no All Seeds In column');
    await page.click('#sched .ipb.none').catch(() => {});
    await page.fill('#ip-date', '2026-12-01').catch(() => {});
    await page.click('#ip-save').catch(() => {});
    await page.waitForTimeout(300);
    const dDec = await page.evaluate(() => window.__DB.nops_seed_deliveries.find(d => d.due_date === '2026-12-31'));
    ok(dDec && dDec.ip_applied_on === '2026-12-01', 'pressing the IP cell stores the day it was applied', dDec);
    const ipt2 = await page.$$eval('#sched .ipb', b => b.map(x => x.textContent.trim())).catch(() => []);
    ok(/01 Dec → 01 Mar/.test(ipt2.join(' ')), 'and the cell reads applied 1 Dec, good to 1 Mar', ipt2);
    const pend = await page.evaluate(() => ({ cells: document.getElementById('sched').textContent, clear: document.getElementById('ip-clear').textContent.trim() }));
    ok(!/Not applied/.test(pend.cells) && pend.clear === 'Pending', 'an IP with no day reads Pending, never Not applied', pend.clear);
    const icons = await page.evaluate(() => { const bad = [...document.querySelectorAll('#view-delivery button, #view-delivery a.po-view')].filter(b => !b.classList.contains('ipb') && b.offsetParent && !b.querySelector('svg')).map(b => b.textContent.trim()); return { bad, link: !document.querySelector('#sched [data-linkto]') && !!document.querySelector('#add-batch-btn svg'), noPlus: !/\+ Link/.test(document.getElementById('sched').textContent.replace(/Link a Seeds In/g, '')) }; });
    ok(icons.bad.length === 0 && icons.link, 'every press on the schedule is a vector icon (the IP cell keeps its words)', icons);
    // A batch number is plain green text with a grey X, no chip.
    const btl = await page.evaluate(() => { const b = document.querySelector('#sched .bt'), x = b && b.querySelector('[data-unlink]'); if (!b || !x) return null; const cs = getComputedStyle(b), xs = getComputedStyle(x); return { bg: cs.backgroundColor, border: cs.borderTopStyle, color: cs.color, weight: cs.fontWeight, x: xs.color, tip: x.title, br: !!b.parentElement.querySelector('br') }; });
    ok(btl && (btl.bg === 'rgba(0, 0, 0, 0)' || btl.bg === 'transparent') && btl.border === 'none' && btl.color === 'rgb(27, 67, 50)' && Number(btl.weight) >= 500 && Number(btl.weight) <= 600, 'a batch number is plain MJM green text, medium weight, no background or border', btl);
    ok(btl && btl.x === 'rgb(203, 213, 225)' && btl.tip === 'Remove Batch Number' && !btl.br, 'its X is light grey with the tooltip Remove Batch Number, and the numbers sit in one wrapping row', btl);
    // The add-batch window: Add batch, batch and breed only in the list, the rest below once picked.
    await page.click('#add-batch-btn').catch(() => {});
    await page.waitForTimeout(200);
    const lw = await page.evaluate(() => { const o = [...document.querySelectorAll('#l-pick option')].filter(x => x.value).map(x => x.textContent.trim()); const m = document.getElementById('link-modal'); return { title: document.getElementById('l-title').textContent.trim(), opts: o, dlv: [...document.querySelectorAll('#l-dlv optgroup')].map(g => g.label + ': ' + [...g.querySelectorAll('option')].map(x => x.textContent.trim()).join(' | ')), dlvShown: !document.getElementById('l-dlv-wrap').classList.contains('hidden'), disabled: document.getElementById('l-save').disabled, detailHidden: document.getElementById('l-detail').classList.contains('hidden'), icons: m.querySelectorAll('.l-btn svg').length, scroll: m.scrollHeight > m.clientHeight + 1, w: m.getBoundingClientRect().width }; });
    ok(lw.title === 'Add batch' && lw.dlvShown && lw.dlv.length > 0 && lw.dlv.every(g => /\w{3} \d{4} · .+ · [\d,]+ seeds/.test(g)), 'the + beside Upload PO opens Add batch, asking the delivery month grouped by order first', lw.dlv);
    ok(lw.opts.length > 0 && lw.opts.every(t => /^Batch \S+( · .+)?$/.test(t) && !/\d{2} \w{3} \d{4}/.test(t) && !/·.*·/.test(t)), 'each batch reads only its number and breed', lw.opts.slice(0, 3));
    ok(lw.disabled && lw.detailHidden, 'nothing is picked yet: Add is greyed and no details show', lw);
    ok(lw.icons === 2 && lw.w >= 680 && !lw.scroll, 'Cancel and Add carry vector icons, the window is wide and does not scroll', lw);
    if (lw.opts.length) {
      await page.evaluate(() => { const s = document.getElementById('l-pick'); s.value = [...s.options].find(x => x.value).value; s.dispatchEvent(new Event('change')); });
      const half = await page.evaluate(() => document.getElementById('l-save').disabled);
      ok(half, 'a batch with no delivery month chosen cannot be added yet', half);
      await page.evaluate(() => { const s = document.getElementById('l-dlv'); s.value = [...s.options].find(x => x.value).value; s.dispatchEvent(new Event('change')); });
      const ld = await page.evaluate(() => ({ text: document.getElementById('l-detail').textContent, hidden: document.getElementById('l-detail').classList.contains('hidden'), disabled: document.getElementById('l-save').disabled }));
      ok(!ld.hidden && !ld.disabled && /Goes into/.test(ld.text) && /Seeds In/.test(ld.text) && /Supplier/.test(ld.text), 'with both picked, the month it goes into and the batch details show below', ld.text);
      if (SHOT) await page.screenshot({ path: path.join(SHOT, 'seed_add_batch.png') });
    }
    await page.click('#link-modal [data-close]').catch(() => {});
    if (SHOT) { await page.evaluate(() => { document.querySelector('#sched').parentElement.scrollLeft = 0; }); const el = await page.$('#sched'); if (el) await el.screenshot({ path: path.join(SHOT, 'seed_schedule.png') }); }
    const loose = await page.textContent('#loose-list').catch(() => '');
    ok(/282/.test(loose) && !/>281</.test(loose), 'Tunas 282, on no order, is listed as received on no order', loose.slice(0, 200));

    if (SHOT) { await page.click('[data-edit]').catch(() => {}); await page.waitForTimeout(200); await page.screenshot({ path: path.join(SHOT, 'seed_order_modal.png') }); await page.click('#order-modal [data-close]').catch(() => {}); await page.screenshot({ path: path.join(SHOT, 'seed_delivery.png'), fullPage: true }); }
    // Not this delivery: set aside, then undone.
    await page.click('[data-unlink="284"]').catch(() => {});
    await page.waitForTimeout(300);
    let lk = await page.evaluate(() => window.__DB.nops_seed_delivery_links);
    ok(lk.length === 1 && lk[0].batch_name === '284' && lk[0].delivery_id === null, 'pressing × on 284 sets it aside as on no order', lk);
    ok(/284/.test(await page.textContent('#loose-list').catch(() => '')), '284 moves to Received, on no order');
    await page.click('[data-unaside="284"]').catch(() => {});
    await page.waitForTimeout(300);
    lk = await page.evaluate(() => window.__DB.nops_seed_delivery_links);
    ok(lk.length === 0 && /284/.test(await page.textContent('#sched').catch(() => '')), 'Undo matches it automatically again', lk);

    // Cancel keeps the record.
    await page.click('[data-cancel]').catch(() => {});
    await page.waitForTimeout(300);
    const o = await page.evaluate(() => window.__DB.nops_seed_orders[0]);
    ok(o && o.cancelled_at && o.cancelled_by === 'Esther', 'Cancel order is a record, never a deletion', o);

    // Upload PO: read, the form opens filled, nothing stored until Save.
    console.log('\n3. Upload PO');
    ok(await shown('#po-btn'), 'an Upload PO button beside + New Order');
    if (!LIBS || !fs.existsSync(path.join(LIBS, 'node_modules/jspdf'))) ok(false, 'OCR_LIBS names a folder with pdfjs-dist, tesseract.js, @tesseract.js-data/eng and jspdf installed');
    // A real PO, as an accounting system prints it: a PDF with text in it.
    let pdfBuf = Buffer.from('%PDF-1.4 test');
    try {
      const { jsPDF } = require(path.join(LIBS, 'node_modules/jspdf'));
      const d = new jsPDF();
      ['MEGA JUTAMAS SDN BHD', 'PURCHASE ORDER', 'To: APPLIED AGRICULTURAL RESOURCES SDN BHD          PO No: PO-31',
       '                                                    Date: 02/11/2026',
       'No.  Description                 Qty            Unit Price      Amount',
       '1    AA Hybrida germinated seeds  15,000 seeds   3.00            45,000.00',
       '     FOC 5% 750 seeds', 'Delivery Schedule:', '15/01/2027   10,000', 'Delivery 2   5,000',
       'Total 15,000                  Grand Total RM 45,000.00'].forEach((l, i) => d.text(l, 10, 15 + i * 8));
      pdfBuf = Buffer.from(d.output('arraybuffer'));
    } catch (e) { ok(false, 'a test PO PDF is made with jspdf', e.message); }
    const nOrd = (await page.evaluate(() => window.__DB.nops_seed_orders.length));
    await page.setInputFiles('#po-file', { name: 'PO-31.pdf', mimeType: 'application/pdf', buffer: pdfBuf }).catch(e => ok(false, 'setInputFiles', e.message));
    await page.waitForSelector('#order-modal:not(.hidden)', { timeout: 20000 }).catch(() => {});
    ok(await page.evaluate(() => !window.__INVOKE), 'nothing is sent to a server or an AI: the PO is read here, for free');
    ok(await shown('#order-modal'), 'the order form opens');
    const f = await page.evaluate(() => { const o_ = id => document.getElementById(id).value; return ({ po: o_('o-po'), d: o_('o-date'), s: o_('o-supplier'), b: o_('o-breed'), r: o_('o-remark'), t: document.getElementById('o-total').textContent,
      dl: [...document.querySelectorAll('#o-dls .dl-row')].map(r => [r.querySelector('.dl-yr').value + '-' + r.querySelector('.dl-mon').value, r.querySelector('.dl-qty').value]) }); });
    ok(f.po === 'PO-31' && f.d === '2026-11-02', 'the PO number and the order date are read off the PDF', f);
    ok(/^Applied Agricultural Resources Sdn\.? Bhd\.?$/.test(f.s) && f.b === 'AA Hybrida', 'the supplier and breed take the spellings already in use, so Seeds In still matches', f);
    ok(/FOC/.test(f.r) && /750/.test(f.r), 'the FOC is left out of the seeds and named in the remark', f.r);
    ok(JSON.stringify(f.dl) === JSON.stringify([['2027-01', '10000'], ['-', '5000']]) && f.t === '15,000', 'one row per delivery, the whole-order item line not counted twice', f.dl);
    const ban = await page.textContent('#o-read').catch(() => '');
    ok(/Read from PO-31\.pdf/.test(ban) && /no month/.test(ban) && /already on the schedule/.test(ban) && /Text read/.test(ban), 'the banner says check, the missing date, that PO-31 is already there, and offers the text read', ban);
    ok((await page.evaluate(() => window.__DB.nops_seed_orders.length)) === nOrd, 'NOTHING is stored before Save');
    await page.click('#o-save').catch(() => {});
    await page.waitForTimeout(300);
    ok((await page.evaluate(() => window.__DB.nops_seed_orders.length)) === nOrd && await shown('#order-modal'), 'a delivery with no month is refused like a typed one');
    await setMY(2, '2027-02');
    await page.click('#o-save').catch(() => {});
    await page.waitForTimeout(400);
    const db3 = await page.evaluate(() => window.__DB);
    const no = db3.nops_seed_orders[db3.nops_seed_orders.length - 1];
    ok(db3.nops_seed_orders.length === nOrd + 1 && no.order_date === '2026-11-02' && db3.nops_seed_deliveries.filter(d => d.order_id === no.id).length === 2, 'Save stores it through the ordinary save', no);
    const up = await page.evaluate(() => window.__UPLOADS || []);
    ok(up.length === 1 && up[0].bucket === 'documents' && /^seed_po\/\d{4}\/\d+_[a-z0-9]+_PO-31\.pdf$/.test(up[0].path) && up[0].type === 'application/pdf', 'the PO file is uploaded to documents/seed_po/ on Save', up);
    ok(Array.isArray(no.po_files) && no.po_files.length === 1 && no.po_files[0].name === 'PO-31.pdf' && /files\.test\/documents\/seed_po\//.test(no.po_files[0].url) && no.po_files[0].by === 'Esther', 'and kept on the order: its link, name and who', no.po_files);
    const views = await page.$$eval('#sched a.po-view', a => a.map(x => [x.textContent.trim(), x.getAttribute('href'), x.target])).catch(() => []);
    ok(views.length === 1 && views[0][0].includes('View PO') && views[0][1] === no.po_files[0].url && views[0][2] === '_blank', 'the schedule shows View PO, opening the file in a new tab', views);
    // Edit: the file is listed with View, another is attached, the first taken off.
    await page.click('[data-edit="' + no.id + '"]').catch(() => {});
    const listed = await page.$$eval('#o-pofiles a', a => a.map(x => x.getAttribute('href'))).catch(() => []);
    ok(listed.length === 1 && listed[0] === no.po_files[0].url, 'Edit lists the PO file with View', listed);
    await page.setInputFiles('#o-po-input', [{ name: 'page2.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('jpg') }]).catch(() => {});
    ok((await page.$$eval('#o-pofiles > div', d => d.length).catch(() => 0)) === 2, 'Attach PO adds a second file to the list');
    await page.click('#o-pofiles [data-pofx="k0"]').catch(() => {});
    await page.click('#o-save').catch(() => {});
    await page.waitForTimeout(400);
    const no2 = await page.evaluate(id => window.__DB.nops_seed_orders.find(o => o.id === id), no.id);
    ok(no2.po_files.length === 1 && no2.po_files[0].name === 'page2.jpg', 'Save keeps exactly what is listed: the new photo, the removed PDF off the order', no2.po_files);
    ok((await page.evaluate(() => window.__UPLOADS.length)) === 2, 'only the new file is uploaded; nothing is deleted from storage');
    await page.evaluate(() => openOrder(null)).catch(() => {});
    ok(!(await shown('#o-read')), 'a blank order form opens with no PO banner');
    await page.click('#order-modal [data-close]').catch(() => {});
    // A PHOTO of a PO: read by Tesseract, in the browser.
    const shotPage = await browser.newPage({ viewport: { width: 900, height: 420 } });
    await shotPage.setContent('<body style="margin:30px;font:22px Arial;background:#fff;color:#000;line-height:1.6">PURCHASE ORDER<br>PO No: 022999<br>Date: 05/12/2026<br>Supplier: Tunas Services Enterprise<br>UP Premier seeds &nbsp; Qty 20,000 seeds<br>Delivery: March 2027</body>');
    const photo = await shotPage.screenshot(); await shotPage.close();
    await page.setInputFiles('#po-file', { name: 'po-photo.png', mimeType: 'image/png', buffer: photo }).catch(() => {});
    await page.waitForSelector('#order-modal:not(.hidden)', { timeout: 60000 }).catch(() => {});
    const g = await page.evaluate(() => ({ po: document.getElementById('o-po').value, d: document.getElementById('o-date').value, s: document.getElementById('o-supplier').value,
      dl: [...document.querySelectorAll('#o-dls .dl-row')].map(r => [r.querySelector('.dl-yr').value + '-' + r.querySelector('.dl-mon').value, r.querySelector('.dl-qty').value]), ban: document.getElementById('o-read').textContent }));
    ok(g.po === '022999' && g.d === '2026-12-05' && g.s === 'Tunas Services Enterprise', 'a photo is read by free OCR: PO number, date, supplier', g);
    ok(JSON.stringify(g.dl) === JSON.stringify([['2027-03', '20000']]), 'its seeds, due the end of the month the PO names', g.dl);
    ok(/Read from a photo/.test(g.ban), 'and the banner says it came off a picture, to check carefully', g.ban);
    await page.click('#order-modal [data-close]').catch(() => {});
    await page.route('**/cdn.jsdelivr.net/npm/pdfjs-dist@*/**', r => r.abort());
    await page.evaluate(() => { delete window.pdfjsLib; });
    await page.setInputFiles('#po-file', { name: 'y.pdf', mimeType: 'application/pdf', buffer: pdfBuf }).catch(() => {});
    await page.waitForTimeout(800);
    ok(!(await shown('#order-modal')) && /PO not read: Could not load the free OCR reader/.test(await page.textContent('#toast').catch(() => '')), 'a reader that cannot load says why and opens nothing');
    await page.setInputFiles('#po-file', { name: 'x.docx', mimeType: 'application/msword', buffer: Buffer.from('d') }).catch(() => {});
    await page.waitForTimeout(200);
    ok(/not a PDF or a photo/.test(await page.textContent('#toast').catch(() => '')), 'a Word file is refused before anything is sent');
    ok(/Upload PO/.test(await page.textContent('#po-btn').catch(() => '')) && !(await page.evaluate(() => document.getElementById('po-btn').disabled)), 'the button comes back after each read');

    errors.length = 0;

    // A plain user sees the planning settings and cannot save them.
    const p2 = await open({ modules: { nursery_ops: 'normal' } }, Object.assign({}, DB, { nops_seed_orders: undefined, nops_seed_deliveries: undefined, nops_seed_delivery_links: undefined, nops_seed_plan_months: undefined }));
    await p2.page.evaluate(() => { delete window.__DB.nops_seed_orders; });
    await p2.page.click('#set-open').catch(() => {});
    ok(await p2.page.evaluate(() => document.getElementById('set-save').disabled), 'a plain user sees the settings and cannot save them');
    await p2.page.close();
    await page.close();
  } catch (e) {
    ok(false, 'the browser half ran to the end', e.message);
  }
  // Section 4, a page of its own: the live 2026 shape, three Kimia POs (two
  // spellings of the AAR breed) and two Tunas POs. A group spans every row
  // of its POs.
  try {
    const O = (id, po, sup, br) => ({ id, po_no: po, order_date: '2026-01-05', supplier: sup, breed: br });
    const Dl = (id, oid, due, qty) => ({ id, order_id: oid, due_date: due, qty });
    const g = await open({ modules: { nursery_ops: 'admin' } }, Object.assign({}, DB, {
      nops_seed_orders: [O(1, '021830', 'KIMIA UTAMA SDN BHD', 'AAR HYBRIDA 1S'), O(2, '021833', 'TUNAS SERVICES ENTERPRISE', 'UP PREMIER HYBRID'),
        O(3, '022217', 'KIMIA UTAMA SDN BHD', 'AAR HYBRIDA 1S'), O(4, '023115', 'KIMIA UTAMA SDN BHD', 'AA Hybrida 1S'), O(5, '022196', 'TUNAS SERVICES ENTERPRISE', 'UP PREMIER HYBRID')],
      nops_seed_deliveries: [Dl(11, 1, '2026-02-28', 10000), Dl(12, 2, '2026-03-31', 10000), Dl(13, 3, '2026-04-30', 10000), Dl(14, 4, '2026-09-30', 10000), Dl(15, 5, '2026-10-31', 10000)] }));
    await g.page.click('.seg button[data-tab="delivery"]').catch(() => {});
    await g.page.waitForTimeout(300);
    const grid = await g.page.evaluate(() => [...document.querySelectorAll('#sched tbody tr.bfirst')].map(tr => ({
      no: tr.cells[0].textContent.trim(), sup: tr.cells[2].textContent.trim(), span: tr.cells[0].getAttribute('rowspan'),
      pos: (() => { const out = []; let r = tr; const n = +tr.cells[0].getAttribute('rowspan'); for (let i = 0; i < n; i++, r = r.nextElementSibling) if (r.dataset.order) out.push([...r.querySelectorAll('td.of')].find(c => c.getAttribute('rowspan') === '5').textContent.trim().slice(0, 6)); return out; })(),
    })));
    ok(grid.length === 2 && grid[0].sup.startsWith('KIMIA') && grid[0].span === '15' && grid[0].pos.join() === '021830,022217,023115', 'Kimia: one No, Breed and Supplier cell over its three POs (15 rows)', grid);
    ok(grid[1] && grid[1].sup.startsWith('TUNAS') && grid[1].span === '10' && grid[1].pos.join() === '021833,022196', 'Tunas: one cell over its two POs', grid[1]);
    const tot = await g.page.evaluate(() => { const tr = document.querySelector('#sched tbody tr.first'); return [...tr.cells].filter(c => c.getAttribute('rowspan') === '15').map(c => c.textContent.trim()); });
    ok(tot.length === 5 && /30,000/.test(tot[3]), 'Total and % delivered are merged over the group too, 30,000 ordered', tot);
    // One breed from two suppliers is one breed block, the supplier cell per supplier.
    const g2 = await open({ modules: { nursery_ops: 'admin' } }, Object.assign({}, DB, {
      nops_seed_orders: [O(1, 'P1', 'KIMIA UTAMA SDN BHD', 'AAR HYBRIDA 1S'), O(2, 'P2', 'TUNAS SERVICES ENTERPRISE', 'UP PREMIER HYBRID'), O(3, 'P3', 'APPLIED AGRICULTURAL RESOURCES', 'AA Hybrida 1S')],
      nops_seed_deliveries: [Dl(21, 1, '2026-02-28', 10000), Dl(22, 2, '2026-03-31', 10000), Dl(23, 3, '2026-04-30', 10000)] }));
    await g2.page.click('.seg button[data-tab="delivery"]').catch(() => {});
    await g2.page.waitForTimeout(300);
    const bl = await g2.page.evaluate(() => [...document.querySelectorAll('#sched tbody tr[data-order]')].map(tr => ({ o: tr.dataset.order, bf: tr.classList.contains('bfirst'), tone: tr.classList.contains('bk1') ? 1 : 0, span: tr.classList.contains('bfirst') ? tr.cells[1].getAttribute('rowspan') : null, bg: getComputedStyle(tr.cells[tr.cells.length - 1]).backgroundColor })));
    ok(bl.map(x => x.o).join() === '1,3,2', 'the AAR orders of two suppliers sit together, before UP', bl);
    ok(bl[0] && bl[0].bf && bl[0].span === '10' && !bl[1].bf && bl[2].bf, 'one Breed cell over both AAR suppliers (10 rows), a new block for UP', bl);
    ok(bl[0] && bl[0].tone === 0 && bl[1].tone === 0 && bl[2].tone === 1 && bl[0].bg !== bl[2].bg, 'alternate breeds wear a faint different tint', bl);
    await g2.page.close();
    if (process.env.SHOT) { const el = await g.page.$('#sched'); if (el) await el.screenshot({ path: path.join(process.env.SHOT, 'seed_schedule_groups.png') }); }
    await g.page.close();
  } catch (e) { ok(false, 'section 4 ran', e.message); }
  await browser.close();
  server.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
