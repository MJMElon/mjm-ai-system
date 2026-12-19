# Working on MJM Nursery's systems

Notes for whoever picks this up next, human or otherwise.

## Hand over the SQL. Every time.

**The container cannot reach Supabase.** Not "should not" — the firewall
blocks it, so nothing run from a shell here will ever reach the database.

**THERE IS NOW A SECOND PATH, AND IT IS NOT THE SAME THING.** A session may
carry a **Supabase MCP connector** (`mcp__Supabase__*`), which goes out
through Anthropic rather than through this container, so the firewall does
not apply to it. Where it is attached, `list_projects` names
**`mjm-ai-system` = `kibqjztozokohqmhqqqf`** and `execute_sql` really does
read the live database. **Check whether it is there before saying a question
cannot be answered from here** — a whole afternoon of this file's history is
checks written and handed over for an answer that was one call away.

What that changes and what it does not:

- **A READ IS NOW ANSWERABLE HERE.** A `CHECK_` file can be RUN rather than
  only handed over, so *"what does this actually move"* is a tool call
  instead of a round trip. The photos switch below was found this way after
  two checks had been handed over and both pastes came back mangled.
- **A WRITE IS STILL HANDED OVER, and that is a rule rather than a
  limitation.** These are somebody's payroll and somebody's seedlings; the
  office has to be able to read what is about to happen, run it when they
  choose, and run it again later. So a repair is still a `RUN_ME_` file,
  still tested on the scratch Postgres first, and still pasted to them.
  **Ask before applying one, every time**, even when the connector would
  allow it.
- **THE CHECK IS STILL WRITTEN DOWN.** A finding read out of a tool call and
  reported in chat is a finding nobody can re-run next month. The file goes
  in `shared/` as before, and the answer in the reply says which file it is.
- **THE PASTE RULES STILL APPLY**, because the office still pastes these
  files. The connector is a second reader, never a reason to write SQL only
  a connector could run.

So any change that needs something run in the database is not finished when
the code is pushed. It is finished when the person has a block of SQL they can
paste into the Supabase SQL Editor and run. Give it to them without being
asked, in the same reply as the change.

**AND WHEN A PASTE COMES BACK WITH A WORD FROM INSIDE A STRING AS A MISSING
RELATION, THE SQL IS NOT WHAT IS WRONG.** `relation "worker_photos" does not
exist` and then `relation "the" does not exist` are both words that occur in
this repository's checks only inside quotes — the second from
`'the company photos switch'`. Whatever the office was pasting into was
losing the quote marks. Do not go looking for the bug in the file: run the
check yourself if the connector is there, and otherwise point them at the
file in `shared/` rather than at the chat message, which is what mangles.

What that SQL should be:

- **One file, one paste.** Not "re-run these three files" — assemble the parts
  that actually changed into a single block. `shared/RUN_ME_*.sql` are examples.
- **Safe to run twice.** `IF NOT EXISTS`, `CREATE OR REPLACE`, `ADD COLUMN IF
  NOT EXISTS`. Somebody will run it twice.
- **Ending in a check** that prints what should have happened, so they can see
  it worked rather than hoping. Say what a good result looks like.
- **One result set.** The SQL Editor shows only the LAST statement's result, so
  a file of nine queries answers eight questions into the void. UNION ALL them.
- **Survives a paste.** The editor is not psql: it has choked on a regular
  expression, on a backslash, and on `ERROR: 42601: syntax error at end of
  input` with nothing to point at. So: no regex and no backslashes (`split_part`,
  `position()`, `left()`, `LIKE` with no escapes do the same work); the file
  ENDS at its last semicolon, with the explanation of what to look for ABOVE the
  query rather than trailing after it; and no semicolon inside a comment. A
  trailing comment block is a statement with no statement in it, which is what
  that error reads like.
- **No apostrophe in a comment, ever.** Same error, same empty caret, and it
  cost a paste after everything else on this list was already obeyed. psql
  strips a `--` comment BEFORE parsing, so the file runs fine on the scratch
  Postgres; the editor counts quotes FIRST, so one apostrophe — the possessive
  of a month, a "doesn't" — opens a string literal that never closes, swallows
  the rest of the file, and leaves a statement with no statement in it. An
  EVEN number survives by luck, which is worse than failing, because it makes
  the rule look like it does not exist: 95 files in `shared/` carried an odd
  count the day this was found. Write "the September row" and "does not".
  **All 219 files in `shared/` have now been swept** — 183 of them changed —
  and `tests/sql_pastes_into_the_editor.cjs` holds every one of them to it.
  `tools/sweep_sql_comment_apostrophes.py` is what did it, and the care is all
  in finding a comment: a line beginning `--` INSIDE a string literal is DATA,
  block comments count the same way, and a `$$ … $$` body is CODE with its own
  comments and strings. A `startswith('--')` gets all three wrong. It was
  proved by deleting every comment from the old and the new copy of each file
  independently and comparing what was left: **0 files differed outside a
  comment.**

  Three paste rules are still owed across the older files, each its own
  sweep, and the test prints the count every run: **147 carry a semicolon in a
  comment**, 30 contain a backslash, and 46 do not end at a semicolon.
- **Tested first.** There is a scratch Postgres 16 for this — see below. Run
  the SQL against a stubbed copy of the real tables before handing it over, and
  test it against the state the database is ACTUALLY in, not a fresh one.

If a change needs no SQL, say so plainly. "Nothing to run" is an answer they
need as much as the SQL is.

## One batch is the example, never the scope

Bugs arrive as a screenshot of one batch, because that is the one somebody
was looking at. **The fix belongs to every batch**, and so does the answer:
if batch 232's Premium Care is missing from 1st Culling, so is every other
batch's, and a fix that names 232 has fixed nothing.

The page code is shared, so a change there is global by construction. The
trap is the SQL handed over with it: a file with one batch number on line 1
puts the person back where they started, opening batches one at a time to
find the rest. **Write the repair to sweep every batch**, with a rule
precise enough that the batches which are fine are left alone, and have it
print which ones it touched. `shared/RUN_ME_clear_stale_tab_signoff.sql` is
the shape: what counts as needing the repair, what was deliberately kept,
and a second run that finds nothing.

A per-batch query still earns its place as the drill-down once the
batch-wide one has named a batch — `CHECK_which_batches_completed.sql` and
`CHECK_batch_not_completed.sql` are that pair. The batch-wide one comes
first.

## Interrow spraying counts what was there BEFORE the 2nd culling

Every other maintenance job is done TO the seedlings — P & D spraying,
manuring, weeding — so a batch 2nd culled last week is that many fewer to
treat, and the linked quantity takes the culling off.

**Interrow spraying is the ground BETWEEN the rows.** A 2nd culling takes the
dead seedling out of a polybag that is still sitting exactly where it was:
same rows, same gaps, same walk, same spray. So an interrow row is worth the
figure *before* the culling comes off — B5 in Sep 2026 reads 6,515 on the
other three jobs and **6,788** on interrow, the difference being its 273 2nd
culled.

**A batch keyed on the row still decides, interrow included.** Interrow is
usually the whole plot — the worker walks the lot in one go — and leaving the
batch cell empty is how that is said, because an empty batch cell has always
meant every batch standing there. Somebody who writes a batch on the row has
answered the question, and this rule does not overrule them: it is about the
2nd culling and nothing else.

It is the quantity, so it is the piece-rate money: the Work Maintenance list,
the Worker Record capacity totals and the payroll salary claim all quote it.
The rule therefore lives in `PlotMovement.isInterrow` / `qtyOpts(record)` /
`liveCount(evs, {keepCull2})` in `shared/shared_plot_movement.js`, and
`recQty(record)` / `recBatches(record)` read the work type off the record and
apply it — so a new caller gets it without knowing it exists. Do not
re-implement it in a page.

**The job is the `jenis`, never the chemical.** The chemical changes round to
round — Monex one round, something else the next — and says nothing about
which job it is.

A quantity KEYED BY HAND still wins over all of this, which is the one way an
interrow row can go on showing the old smaller number;
`shared/CHECK_interrow_qty_keyed.sql` names those rows on every plot.

**And interrow is not the only thing that keeps the 2nd culling standing** —
a 3rd culling does too, because it already contains it. That is the Summary
Report's own condition and the link obeys it now; see *"A 2ND CULLING WAS
BEING TAKEN OFF TWICE"* below. Two unrelated reasons, one skip, and
`cull2Superseded` is where the second one lives.

The Nursery Movement Report and the phone's batch list still subtract the 2nd
culling, because they answer "what is standing", which is a different
question. That difference is deliberate and is written out in that file.

### It SUBTRACTED and could not say so, which reads the same as not subtracting

The office looked at a P & D Spraying row and said *"2nd cull的记录没被
consider"*. It was considered — the culling had come off exactly as the rule
above says — and the row had no way to prove it. **A figure with the culling
deducted and a figure with no culling to deduct are the same number on
screen**, so a working rule and a broken one are indistinguishable, and the
only way to tell was to open the batch report and do the arithmetic.

`linkedQty` had the figure the whole time (`cull2`), and used it for ONE
sentence: the interrow line saying why that row reads higher. The other two
cases said nothing.

**`cull2Off`** is what was taken off, on every job but interrow. One line,
muted, under the figure: *2nd culling taken off: 273 seedlings.*

**`cull2Later` is the half that actually bites**, and it is a fact rather
than a fault. A culling dated AFTER the work day is correctly left out —
those seedlings were standing when somebody sprayed — so the figure reads
high and nothing anywhere said why. It is now named, in amber, with the day
it is dated: *A 2nd culling of 273 is dated 05 Sep 2026, after this work, so
it is NOT in the figure above.*

**IT IS NOT IN THE ARITHMETIC AND MUST NOT BE.** The loop counts it while
skipping it, which is the whole point: the number does not move, the screen
stops being silent. `cull2LaterOn` is the EARLIEST one left out — the next
thing that would move this figure if the work date were a day later.

**And the reason a culling lands on a day nobody chose:** `saveTab5` writes
the row as soon as a Dead figure is keyed and **does not require the Cull
Date**, so the remark reads `CullDate: ` with nothing after it. `logDate`
then falls through `transaction_date` → the remark → **`created_at`, the day
somebody pressed Save**, which can be weeks after the work. That is how a
correct rule comes to look like a broken one.

`shared/CHECK_what_date_a_2nd_culling_lands_on.sql` is the size of it: every
2nd culling row, the day it counts on, and which of the three the day came
from — the `created_at` fallbacks sorted FIRST, because those are the only
ones sitting on a day nobody chose. Key the Cull Date on Tab 5 and every
quantity on that plot settles by itself.

The new checks at the end of `tests/interrow_keeps_cull2.cjs` drive the real
`linkedQty` and the real modal over B5's own 6,788 and 273; **8 of its 25
fail on the previous code**.

## A tab's sync must never run twice at once

The batch detail tabs all have one shape: clear the tab's array, `await` two
database reads, then push the rows in. `switchTab` fires that sync **without
awaiting it**, and `prewarmAllTabs` runs the same syncs at page load. Click a
tab while the page is still warming up and the two runs interleave — the
second pushes its rows onto the array the first has already merged, and
`_t5MergeByPlot` **sums** the saved figures of rows it merges.

Every figure on 2nd Culling came out **double**, and nothing said so: the row
arithmetic still agreed with itself (5,949 − 486 = 5,463). Then Save writes
what is on screen, so one open-and-save wrote the doubled figure into the
ledger and the next open doubled that — 10 → 20 → 40, over weeks, with a
person's name against every save.

So every call goes through `syncOnce(tab, fn)`, which chains them, and a sync
builds its rows in a list of its own and assigns at the end. Two rules for
anything of this shape:

1. **Never fire an async rebuild without serialising it.** A function that
   clears shared state, awaits, and then writes to it is a race with itself.
2. **A merge that SUMS is a loaded gun.** If the same row can arrive twice it
   will, and summing hides it behind arithmetic that still adds up.

`tests/cull2_not_doubled.cjs` reproduces it — on the previous code two
overlapping runs give 486 / 34 / 6 and five give ×5.

What was already saved is found by its own fingerprint: the doubling summed
the TRANSPLANTED quantity too, and `saveTab5` writes that into the remark,
while the real total is the sum of the plot's `Transplanted` rows — which
that tab cannot touch. `shared/CHECK_cull2_doubled_sweep.sql` and
`shared/RUN_ME_undouble_cull2.sql` are that pair. Two limits worth knowing:
a Dead somebody TYPED in the doubled session was saved as typed and must not
be divided (the division not coming out whole is how it is told apart), and
a later clean save writes the remark's Transplanted back correct while
leaving the doubled Dead — wiping the fingerprint but not the fault.

**And the fingerprint undercounts.** Save rewrites that Transplanted every
time, so it only ever records the multiple of the LAST save, while the Dead
compounds across them: 252's U10 went 2 → 4 → 8 with the remark saying
"times 2" each time. Dividing once left it at 4. There is nothing in the data
that says how many saves a row went through, so the second division has to
come from the office or the paper — `RUN_ME_undouble_cull2_252_again.sql`
names its two rows rather than guessing a rule.

### And the other half of that race is the PLOT, which went in as `?`

Serialising the syncs fixed the syncs. It did nothing about **a SAVE
pressed while one is in flight**, and that is the same window seen from the
other side: `t6_plotData` is CLEARED at the top of `syncTab6` and filled in
again only at the end, while the rows it drew are still on the screen. A
Save in that second or two reads every figure off the SCREEN — which is why
the figures all came out right — and every plot out of the empty ARRAY,
which is `t6_plotData[rowIdx]?.plot || '?'`.

**IT HAPPENED, 16 Dec 2026 at 15:27, to batch 249.** The office asked
*"batch249发生什么事情"* and then *"资料全部消失"*. One press stored seven
`3rd_Culling` rows and five `Cull3_Transfer` rows against a plot called
**`?`**, which exists nowhere, plus `From: [?|main]` on every movement. The
sweep is exact: those twelve were the only rows in the whole database
carrying no plot on a type that needs one, and all twelve were saved that
afternoon.

**NOTHING WAS DELETED AND THAT IS NOT THE SAME AS NOTHING BEING WRONG.**
Three things, and the third is what the office saw:

- **the culling came off NOTHING.** `shared_plot_batch_balance` keys on the
  plot, so U7, B9, N17 and N19 went on reading as though every seedling
  were still standing — on the Movement Report, on Life of Plot, and on the
  **Work Maintenance capacity link, which is the piece-rate money**. The
  transfers did not leave their source plots either.
- **the batch could never be Completed**, that rule asking whether every
  plot the batch used has been 3rd culled and signed.
- **and on the next reload the page could not match a single stored row to
  a plot, so it drew the drone maps and the cull dates EMPTY.** That is the
  screen the office was looking at, and **one more Save would have written
  those blanks over the figures for good** — which is the only way this
  fault can actually destroy anything, and it had not happened yet.

**THE OFFICE GAVE THE RULE IN ONE LINE** — *"verify过的东西不可以不见！
lock了unlock的也不可以不见！"* — and they are right about the shape:
`safeReplaceLogs` clears every row of the type for the batch on every save,
so three rows carrying Esther Wong's own signature were replaced by rows
filed against no plot, and nothing anywhere said so.

`plotNamesAreReady(tabKey, rowSelector, plotOf, tabLabel)` is the gate,
asked by `saveTab5` and `saveTab6` alike. Five things in it:

- **IT DOES TWO THINGS BECAUSE NEITHER ALONE IS ENOUGH.** It **waits** for
  that tab's own `_tabSyncChain`, which CLOSES the window rather than
  guarding it; and it then **refuses** a row it still cannot name, because
  a window closed by waiting is one that reopens the day somebody adds
  another writer of that array.
- **IT REFUSES THE WHOLE SAVE AND NEVER THE ONE ROW.** Dropping the row it
  could not name would let `safeReplaceLogs` delete what is stored and put
  nothing back — the same loss, quietly.
- **IT IS ASKED BEFORE THE DUPLICATE-MOVEMENT QUESTION AND BEFORE ANY
  UPLOAD**, so a save that is going to be refused leaves no files in
  storage behind it.
- **IT IS AN `error` AND NOT A `warn`**, which on this page means exactly
  one thing: what you keyed is not in the database. Here it is not.
- **TAB 5 IS GATED THOUGH IT HAS NEVER FIRED.** The shape is identical, and
  the tab it DID fire on was the one nobody had guarded either.

**THE `|| '?'` IS LEFT STANDING ON PURPOSE**, in both saves. It is
unreachable through the gate, and the test asserts the gate rather than the
fallback — but a save that silently stored a blank plot instead would be
the same fault wearing a different character.

`shared/RUN_ME_a_row_must_name_its_plot.sql` is the repair, and it **does
not guess**: it reads the `Transplanted:` figure out of each row's own
remark and takes the ONE plot of that batch whose transplants, or transfers
in, come to exactly that. None, or more than one, is **NAMED and left
alone**. On batch 249 all seven are unambiguous, and the two carrying a
drone map land on B9 and N17 — which is what their upload paths
(`cull3_docs/249/B9-…`) say independently, so the rule is confirmed by
something it does not read. For a movement it repairs only `<X>-R` from
`<X>` where the batch really was in X; **B7-R is named for the office**,
because batch 249 was never in B7 and which plot those seedlings came off
is not a thing a file should decide.

`tests/a_row_must_name_its_plot.cjs` is 17 checks and **10 fail on the
previous build**, the headline one reproducing the office's own press —
`got ["?","?","?","?"]` from a Save pressed 200ms into a slow sync.
**Section 1 is the CONTROL** and the rest means nothing without it: an
ordinary settled save must still store its rows, or a gate that simply
refused everything would pass every check below it.

## A row that reads "No photo" is THREE different things

The office: *"FC 说自己每个plot都有拍照 但是现在有一部分HQ看不到 FC说拿不到
照片因为是用system拍的"*. The Work Records Photo cell reads **No photo** when
no phone record behind that row carries a link in `photo_urls`, and three
quite different things end there:

| | |
|---|---|
| **the record has no link** | the upload was refused and the picture was dropped. The FC Portal said nothing when it happened — see the phone repository, which now raises on a dropped line and counts a refusal. The picture is gone. |
| **the link is there and the file is not** | written and never landed, or deleted from the bucket afterwards. Gone, but it says where it was. |
| **the file is there and nobody can read it** | the `documents` bucket is not public, or no policy lets a reader have it. **NOTHING IS LOST** — it is a setting. |

And a fourth that is the good news if it turns up: a file in the bucket that
NO record names. The picture is safe and only the link went missing.

**WHICH ONE IT IS CANNOT BE READ FROM THE CODE**, which is the whole reason
this section is a check and not a diagnosis.
`shared/CHECK_why_a_maintenance_photo_is_missing.sql` answers all four in one
paste and **reads section 0 first**: a bucket reading NOT PUBLIC is the third
case and no record has lost anything. Everything after it joins
`photo_urls` against `storage.objects`, so *the link is there* and *the file
is there* are told apart rather than guessed at.

Two things about it: the object name is cut out of the public URL with
`split_part(url, '/object/public/documents/', 2)` because the SQL Editor
cannot be handed a regular expression; and the FOLDER tells the two writers
apart — `maint_photos/` is the FC Portal, `worker_photos/` is a worker phone
signed in with a PIN — so a read policy that names one prefix and not the
other shows as one lot visible and the other not. Tested on the scratch
Postgres against a landed photo, a link with no file, records with no link,
an orphan file, a bucket that is not public, a bucket that is missing, a
database where everything is right (which draws the *nothing to report*
lines), and twice.

**Nothing to run in the database** for the phone-side fix; this file only
reads.

### AND THE RUN SETTLED IT: the bucket is fine and the DAY is what drifts

The office ran it on the real database and the first two cases were ruled out
in one line: the bucket is **PUBLIC** with two read policies, and **all 3,273
links name a file that is really there — 0 broken**. So nothing is
unreadable and no link dangles. What was left was 2,277 records with no link
at all, and **355 files no record names**.

**THE RECORD IS THE WRONG UNIT, and that alone reads as two thirds of the
month being unphotographed.** One plot, one day, one job is ONE WALK and ONE
photograph, but it is one RECORD PER WORKER — seven people weeding U10 on 01
Oct is seven records and one picture, so six of them are born with no photo
and always were. `CHECK_was_the_plot_photographed.sql` counts the WALK for
that reason, and `CHECK_find_the_photos_of_a_plot.sql` takes a list of plots
and hands back every file for them with a full clickable link.

**A -R PLOT IS WALKED WITH ITS PARENT**, which the office said themselves
about one of these rows — *N5-R PxD do together with N5* — so the photo sits
on the parent. Asking for a -R plot therefore asks for its parent too, and
the plot column of each file says which of the two it is.

#### AND A 14-DAY PAIRING WAS WRITTEN, RUN, AND REVERSED BY WHAT IT MOVED

`shared/CHECK_which_photo_belongs_to_which_record.sql` was written to pair
the loose files with the photoless walks, on the theory that an orphan file
is a record whose DATE was corrected after the photo went up: the file keeps
the day it was uploaded under, the record moves, and the same picture reads
as *no record* on one side and *no photo* on the other. It paired a file with
the nearest photoless walk of the same plot and job within 14 days.

**IT OFFERED 58 PAIRINGS AND 46 OF THEM WERE WRONG**, which is the third
time in this file that *what does this actually move* has overturned a rule
that read perfectly well on paper — the stock adjustment gate and the
unflown 3rd culling are the other two, and the shape is identical every
time. Only the 12 at NOUGHT days apart were right, and those 12 were exactly
what the previous check had already named. **The pairing found nothing new
and nearly filed 46 wrong pictures.**

**THE 46 ARE RETRY DUPLICATES OF ANOTHER DAY.** 19 Sep N20 pd carries its
pictures on a record AND four loose copies of the same press, so the check
offered those four to the 18 Sep N20 pd record, which is a different
morning. Sixteen pairings had that shape, every one of them a day whose own
walk was already photographed. **A picture of the wrong morning against a
crew work is worse than an empty cell**, and the hover would have said the
photo was provided.

**SO THE QUESTION IS ASKED OF THE PHOTO OWN DAY FIRST**, which is the whole
of the corrected rule and gives three answers that are three different
things:

| | |
|---|---|
| **PUT IT BACK** | the walk of that very day, plot and job exists and carries no photo. The link went and the picture is here. Safe, and this is the only one that is. |
| **NO RECORD** | there is NO walk of that day, plot and job at all. Somebody walked the plot and photographed it and **no row ever landed**, so that work is on no sheet and on no claim either. |
| **retry duplicate** | that day already has its pictures. The save was sent twice. Nothing is lost and there is nothing to do. |

A nearby photoless walk is still offered, but **only for a NO RECORD photo
and never for a duplicate**, and it is labelled MAYBE rather than printed as
an answer.

**AND NO RECORD IS THE ONE THAT IS ABOUT PAY, not about photos.** 07 Nov N12
P & D holds SIXTEEN files whose timestamps span 208 seconds in runs of three
— the save being sent again and again, each attempt uploading the pictures
afresh — and **no field record of that day, plot and job exists at all**. So
the theory above is wrong for exactly the plots it was written for: those
records did not move, they never landed. The pictures are the only evidence
left that the work was done, and the same shape as *a plot the salary claim
does not know pays nobody*: nothing in the system mentions it.

Tested on the scratch Postgres against the pairing it got wrong (a day with
its own photos plus four duplicates, beside a different photoless day of the
same plot and job — the duplicates must NOT be offered), a same-day loss, a
press with no record at all, a no-record photo with a photoless walk three
days off, the -R parent rule, a plot outside the list, a folder name that is
not a date, a database where everything is right (which draws the four
*nothing to report* lines), and twice.

**It names `storage.objects` directly and is not guarded for its absence**,
unlike the optional tables elsewhere in these files: the run above proves
that table is there, and a database without the storage schema has no photos
to ask about.

#### AND THEN THE OFFICE ASKED FOR THEM PUT BACK

*"你先plug in全部no photo但其实是有photo的工作"*.
`shared/RUN_ME_restore_maintenance_photos.sql` is the repair, and it writes
**the PUT IT BACK class and nothing else** — a loose photo whose own day,
plot and job has a record carrying none. The duplicates and the no-record
ones are counted and named in the result rather than touched, and a nearby
walk is never used, for the reason the section above is entirely about.

Six things in it, and four are rules this file already has:

- **IT SWEEPS EVERY PLOT**, not the twenty the office listed. One batch is
  the example, never the scope — the scratch run put a BNN photo back that
  no check had been pointed at.
- **THE RULE IS WRITTEN ONCE, as a view that does not outlive the run.** It
  is read twice (once to say what is about to happen, once to write it), and
  a second copy of the matching is a second thing to get wrong. It is
  DROPPED before the block ends, so the project is left carrying nothing the
  Supabase linter warns about — the same reason these files create no temp
  table.
- **THE PROOF IS READ AFTER THE WRITE, INSIDE THE BLOCK.** A data-modifying
  CTE answers off the snapshot from before the statement, which is how
  `RUN_ME_close_september_maintenance.sql` once printed 6 where it should
  read nought. Every piece of the result is collected into session settings
  and the final query only prints them, and every piece is `COALESCE`d,
  because `set_config` with a NULL blanks the line being built.
- **WHICH RECORD OF THE WALK HOLDS THE LINK DOES NOT MATTER**, which was
  checked rather than assumed: `_proofCell` matches the row's own
  `_fieldIds` AND every record of the same day, plotKey and jenis, so the
  lowest id is used and the cell reads the same either way.
- **THE SITE ADDRESS IS READ OFF AN EXISTING LINK**, so there is nothing to
  paste in. A database where no record carries one at all writes nothing and
  says so, rather than storing a half-built URL.
- **Safe to run twice by construction**: a walk that now has a photo is no
  longer a walk with none. Nothing is deleted and no file leaves storage.

Tested on the scratch Postgres against the shape that matters most — a day
with its own photos on a record PLUS four retry duplicates, beside a
different photoless day of the same plot and job, where the assertion is
that the second record is **still empty afterwards** — and against a
same-day loss, a press with no record, a plot outside the list (which is
restored, and should be), a folder name that is not a date, a database where
no record carries any link, and three runs in a row.

**IT PUT 28 PHOTOS BACK ONTO 9 RECORDS AND NOT ONE WAS A ROW THE OFFICE HAD
SENT IN**, which is the question to be ready for: *里面的那些plot怎么没有*.
Five of the nine were plots nobody had asked about (B4, U9, N11, U4, N3),
found only because the repair sweeps every plot. The office own rows are a
different class, and the answer is not a reading of the code —
`shared/CHECK_what_happened_to_the_rows_i_asked_about.sql` takes a list of
plot, day and job exactly as the Work Records list shows them and answers
each one off the data: **ALREADY HAS A PHOTO** (so the cell should not read
No photo), **CAN BE PUT BACK** (run the restore), **NEVER UPLOADED** (the
record is there, the bucket holds nothing for that day), or **NO RECORD THAT
DAY** — and for that last one it prints which days that plot and job DOES
carry records on, so the day the record really holds is read off the data
instead of guessed at. Its last section lists every photo the bucket holds
for those plots that month whatever day it sits under, so a plot is never
reported empty when it is not.

#### A WHOLE DAY WITH NO PHOTO MAY BE THE WRONG APP, not a failed upload

10 Nov 2026 reads 15 records keyed, nought carrying a photo and nought
files in the bucket, with 9 Nov at 36 files and 12 Nov at 39. That looks
exactly like the upload breaking for a day, and it may not be, for a
reason the earlier checks could not see.

**THE TWO APPS SIGN THEIR RECORDS DIFFERENTLY, and that is the one thing
in the data that tells them apart.** The FC Portal passes
`reportedBy: staffName`, so a record of its own carries the CONDUCTOR;
`worker_submit_maint` writes `reported_by = w.full_name` and says so in
its own words, so a worker phone carries the WORKER. **Not one of the 15
records on 10 Nov carries Amri**, who is on nearly every other UNN 2
record, so that round looks as though it was keyed on worker phones.

**AND A WORKER PHONE PHOTO IS ALLOWED TO BE ABSENT.** It does not ride on
the record: the phone asks `worker_photo_ticket` for a TICKET, uploads
into `worker_photos/<ticket>/` and only then names the files in the
payload — and that ticket is REFUSED where the office has the photos
switch off for that worker or `RUN_ME_worker_photos.sql` has never been
run. `workerMaintSource.js` throws `WORKER_PHOTOS_REFUSED` and **the work
is saved without the pictures on purpose**. In that case there was never a
photo to lose and nothing is broken.

**AND THE DAY CHECK BESIDE THIS COULD NOT SEE IT, which is the trap worth
keeping: its worker phone column was NOUGHT by construction on every day
of the year.** A worker photo's second path segment is the ticket UUID,
not a date, so the `LIKE '____-__-__'` that keeps a date-shaped folder
excluded every one of them — and the column read as evidence that the
worker app had sent nothing that day when it could not have said
otherwise about any day. `CHECK_was_a_whole_day_of_photos_lost.sql`
counts them by `storage.objects.created_at` now, in Malaysian time.
**A filter that one side of a comparison cannot pass is a comparison with
one side missing.**

`shared/CHECK_can_a_worker_phone_take_a_photo_at_all.sql` is what settles
it off the data: whether the bucket holds ANY `worker_photos` file ever
(a nought answers the whole question), whether the ticket table and its
three functions are installed, and then every name on 10 Nov with whether
the payroll register knows it — on the register is a worker phone, off it
is a staff account — and whether that person has EVER carried a photo on
any record on any day. **A name that never has one is a path that cannot
make one, not a day that failed.** Tested on the scratch Postgres with the
machinery absent and no worker photo (which draws the NO lines), with it
installed and a worker photo that really landed, with no record on 10 Nov
at all, and twice.

**Nothing to run in the database** for the question itself; what the run
may show is owed is `RUN_ME_worker_photos.sql`.

##### AND IT WAS ONE TICK: Upload photo is OFF for every worker

The run ended it, and the shape of the answer is worth more than the answer.

| | |
|---|---|
| the bucket | **3,628 photos, and NOT ONE of them from a worker phone** |
| the machinery | installed — the ticket table and all three functions |
| the storage policy | fine, a policy does let `anon` write the folder |
| **the company photos switch** | **`false`, set explicitly** |
| workers who may upload | **0 of 63** |

`worker_company_switches()` reads `{actions,maintenance}` as
`{"gps": true, "photos": false, "workers": false}` — so somebody ticked
that block and left **— Upload photo** off. `worker_photo_ticket` therefore
raises *photos are switched off for you* at every worker phone, and
`workerMaintSource.js` catches it and saves the work without the pictures,
exactly as it is written to. **Nothing was ever lost, because nothing was
ever taken.**

**AND THE FIELD CONDUCTOR WAS RIGHT THE WHOLE TIME**, which is the thing to
say first next time a report of this shape arrives. His own records read
**Amri 331 of 335, Handan 442 of 447, Lalu Aenal 341 of 342, Azhar 9 of 9**.
Every name under them reads nought. So the No photo rows the office was
looking at were never his: they are the records a WORKER PHONE keyed, and
the office had unticked the one row that lets a worker phone photograph
anything.

**WHAT THE WHOLE INVESTIGATION COST, and it is a lesson about the unit
rather than about photos.** It ran: the bucket is public and nothing is
broken → the record is the wrong unit, a walk is one photo and one record
per worker → a 14-day pairing, which offered 46 wrong pictures and was
reversed by its own run → a restore of the 28 that were genuinely safe →
a whole-day check, whose worker column could not have said anything → and
only then the per-PERSON photo rate, which answers it in one glance.
**The question was never which photos are missing. It was whose records
have never had one**, and that could have been the first query.

**TICKING IT CHANGES NOTHING ALREADY RECORDED.** A record keyed before the
tick has no photo and never will — there is no picture anywhere to attach,
which is the one thing the restore proved by finding only nine. What it
changes is every worker record from that day on, and `gps: true` beside it
says the office has already made this kind of decision deliberately once.
**So it is theirs to tick, not a repair**: the camera on a worker phone is
more work for a worker, and the office switched it off.

`shared/CHECK_why_a_worker_phone_never_uploads.sql` is the file, and its
three sections are the only three things that can cause this: the company
switch, a worker own record, and the storage policy.

## A plot the salary claim does not know pays nobody

A work record names its PLOT and nothing else, so the plot is what puts it
back under a nursery. `shared/shared_maint_plots.js` is the one list both the
schedule and the salary claim read, and a plot missing from it is capacity
dropped on the floor — the claim shows dashes, which look exactly like a
quiet month.

It has now happened twice. First UNN 2 drawn as V1-V40 on one side and N1-N20
on the other. Then the **transfer plots**: a "-R" plot is made by a
3rd-culling transfer and is in no hardcoded list anywhere. The schedule grew
ways to draw one (a capacity keyed against it, rows of its own); the claim
never did, so every maintenance record on B3-R fell onto the orphan list.

`loadAll()` reads both `nops_maint_custom_plots` and **`shared_plots`** —
Seedling Stock, where the office says which nursery a plot is in, and the
same table the Setting page's capacity grid is built from. It spells the
nursery its own way ("UNN 1"), so the match is on letters and digits.

**When a new kind of plot appears, this file is the second place to change.**
The orphan list on the claim is what says it has not been.

### AND IT WAS THE ONLY MODULE THAT HAD BEEN TOLD

The office, in one line: *"help to link the plot from system settings of
nursery seedling stock management. I saw nelos, audit system all's plot data
doesnt link from there. I want to link from system settings as if there are
new plot added, all our modules will adding the new plots also."*

**They were right about both modules, and about six more.** A plot is added
in ONE place — **Seedling Stock Management → System Settings → Add Plot**,
which inserts a row into `shared_plots` (`operation/operation_settings.html`,
and a ✕ on that page deletes one). The section above is Work Maintenance and
the salary claim reading it. **EIGHT other places carried the four ranges
written out instead** — P01-P52, B01-B14, U01-U18, N01-N20 — and nothing
else:

| | |
|---|---|
| `shared/shared_nelos_dock.js` | the raise form on **52** office pages |
| `audit/audit_script.js` | Plot Condition: the grid and its plot dropdown |
| `audit/audit_height_script.js` | Seedling Height: the same two |
| `audit/audit_papan_script.js` | Papan Tanda: the batch form |
| `audit/audit_pending.js` | the home board's plot ORDER and plot list |
| `audit/audit_home.html` | `_PLOT_NUR`, which nursery a plot is in |
| `Barcode_Counter` `NelosNewCase.jsx` | the FC Portal's raise form |
| `Mobile` `NelosNewCase.jsx` | the Admin Portal's raise form |

So a plot the office added was on every other screen in the company and on
none of those, and **the live case is the transfer plots**: a `-R` plot is
made by a 3rd-culling transfer and is in no hardcoded range anywhere, so the
one plot somebody most needs to raise a case about was the one plot no raise
form would offer. Plots past the end of a range — B15, U19 — go the same way.

**AND NOTHING ON ANY OF THEM SAID A WORD.** A grid that draws the plots it
has always drawn is indistinguishable from a grid that is right, which is the
shape this file keeps finding.

**THE RANGES ARE THE FALLBACK, AND THEY WERE THE FLOOR FOR A DAY.** Whatever
`shared_plots` holds is what a picker offers; the ranges answer for a nursery
Seedling Stock holds no plot for. That is the shape the office asked for in
their next sentence and the paragraph below is why.

### AND THEN A DELETION HAD TO BITE, which the floor was what stopped

The office, the same day the adding half shipped: *"i deleted a plot, make it
remove from all modules too. i added a plot, make it add for all modules
too."*

**THE FIRST HALF WORKED AND THE SECOND COULD NOT.** With the ranges as a
FLOOR, B14 was offered whether or not `shared_plots` had a row for it, so the
✕ on the settings page deleted a row and changed nothing anybody could see —
and `loadSharedPlots` said so in its own words, as a feature: *"MERGED into
NURSERY_PLOTS rather than replacing it … dropping it would take those rows
off the screen."*

**SO THE ANSWER IS THE LIST, AND THE RANGES ARE WHAT ANSWERS WITH NO SIGNAL.**
`MJMMaintPlots.offered()` is the one place that says it and the four other
copies read it or restate it. The sentence that comment was protecting is kept
as a RULE of its own rather than as a side effect of never narrowing at all,
and that is the whole of the difference:

- **A READ THAT FAILS CHANGES NOTHING.** Every picker offers exactly what it
  offered before — the fail-open rule every gate here follows. **An empty
  plot list is a module nobody can use**, and a grid that went blank because
  a table could not be read is far worse than one that is a plot short. So
  `loadStockStrict` hands back an `ok` beside the plots, and **only a reply
  that really arrived narrows anything**: `loadStock` returning an empty
  object cannot be told from a refusal, which is exactly the shape that would
  have emptied four modules at once.
- **IT IS ASKED PER NURSERY, and the Pre Nursery is why.** A nursery
  `shared_plots` holds no plot for keeps its whole range, because **an absent
  answer is nobody having been asked** — the rule this file already follows
  for a permission. PN is counted in TRAYS and may have no row at all, so a
  global test would wipe P01–P52 off every picker in the company.
- **A PLOT CARRYING SAVED ROWS IS PUT BACK**, on the schedule. That is
  `_mergePlotsWithRows`' own sentence — *"a row that is saved must never be a
  row that cannot be seen"* — and it is STRONGER than the deletion: a month of
  keyed figures must not vanish because somebody tidied the plot list
  afterwards. **The spelling comes off the RANGES and never off the list as it
  stands**, because `_narrowToStock` runs at three call sites: a map built from
  the list stops being able to place B13 the moment it has narrowed it away
  once, and a month of records landing on the second pass would never bring it
  back.
- **A STALE CAPACITY CANNOT RESURRECT A DELETED PLOT.** A capacity has put a
  plot on the schedule since the Setting grid was written, so without a guard
  it hands B14 straight back and the ✕ does nothing. `_mergeCapacityPlots`
  skips a nursery that was narrowed.
- **AND IT FIXED THE ADDING HALF ON THE SCHEDULE TOO**, which nobody had
  noticed: a plot the office added with no capacity and no saved row never
  reached `NURSERY_PLOTS` at all, because only those two things ever put one
  there. The previous-code run of the test names it — *B15 is there, the
  office added it* fails.

**WHAT IT COSTS, and both are named rather than buried:**

- **A "-R" PLOT DELETED WHILE IT CARRIES KEYED ROWS LOSES THEM OFF THE
  SCREEN.** Nothing left in the system says whose plot it is: it is in no
  range, and Seedling Stock is the only thing that ever claimed it.
  `_mergePlotsWithRows` refuses to guess a nursery from the plot LETTER, which
  is right — the ZZ row in `maint_plot_with_rows.cjs` is that rule. **NOTHING
  IS DELETED**: the records sit untouched in `nops_maint_records`, and putting
  the plot back on the settings page is one press and brings every row back.
- **IF `shared_plots` IS SHORT OF A ROW, A PLOT NOBODY DELETED DISAPPEARS.**
  This environment cannot reach Supabase, so whether that list is complete is
  not knowable from here — which is the whole reason section 4 of the check
  below exists, and why it is the thing to run FIRST.

**FOUR FILES MAY HOLD A COPY OF THE RANGES, and each says the same rules:**

- `shared/shared_maint_plots.js` — the office repository's ONE read of
  `shared_plots`, and **the one place that says which of the two answers** —
  `offered()`, read by the audit module and restated by the other three.
- `audit/audit_plots.js` — **NEW**, and the audit module's one list. See
  below.
- `shared/shared_nelos_dock.js` — `loadPlots()`. A second copy of the read,
  and deliberately: that file is loaded **bare on 52 pages** and depends on
  nothing but itself, where `shared_maint_plots.js` is on four of them.
  Adding it to the other 48 to save eight lines is the worse trade.
- `src/lib/nurseryPlots.js` in **both** phone repositories, word for word.
  Different repositories cannot import from each other, so the only thing
  that keeps those two in step is a check, and section 5 of the test is it.

#### audit_plots.js, and the two things the shared list cannot know

The audit module had **five** copies of the ranges, five copies of
`canonPlot` and five plot→nursery maps. `audit/audit_plots.js` is all of it
once, and it adds exactly two things to the shared list:

- **THE PADDED SPELLING.** This module has always written a plot as `B01`;
  `shared_plots` holds what the office typed, which is `B1`. Every saved
  audit, every grid key and every deep link in the module is in the padded
  form, so `canon()` is the one way in and `B4-R` arrives as **`B04-R`**.
  Handing the module the office's spelling instead would have silently
  orphaned every audit ever saved.
- **THE LIVE OBJECTS.** `all()` and `byPlot()` hand back the SAME objects
  every time and `load()` fills them IN PLACE. That is what made this a
  four-line change in each of the five files rather than a rewrite of every
  reader: a grid that reads `NURSERY_PLOTS[tab]` on each draw picks up a plot
  that arrived after the first draw, and so does a lookup on
  `PLOT_TO_NURSERY[p]`. **`setList` therefore EMPTIES AND REFILLS each array
  rather than reassigning it** (`arr.length = 0`), which is the only reason a
  plot the office DELETED can leave a grid that has already been drawn — the
  deletion half needs the live objects even more than the adding half did.
  **It also means nothing may SNAPSHOT them** — the
  reverse-lookup IIFE at the top of each of those five files was exactly
  that, and it is why this file owns `byPlot()`. The test forbids the IIFE
  coming back.

Three more things in it:

- **`audit_maintenance_script.js` was the first in the module to read the
  shared list** and did it on its own — its own shim over the audit client,
  its own index, its own copy of the ranges. It reads this file now, so there
  is ONE shim and not two, and its four-answer ladder became three because
  step 1 and step 2 are the same lookup. What survives all of it is still
  **counted and named**: a job nobody can see is a job nobody does.
- **IT IS A HARD DEPENDENCY, and that is a real failure mode worth knowing.**
  All five scripts read `MJMAuditPlots` at their TOP LEVEL, so a page that
  could not fetch it does not half-work — the script half-EVALUATES, every
  function declaration exists and every `let` after the throw is left in its
  temporal dead zone. That reads as *"Cannot access 'unplacedTasks' before
  initialization"*, which is what `maintenance_list_survives_no_line.cjs`
  said the moment its fixture was one script short. So: `audit_sw.js`
  **precaches** it (`VER` → `mjm-26111701`), every page loads it BEFORE the
  script that reads it, and the test asserts the order on all six pages.
  `shared_maint_plots.js` is NOT a hard dependency — without it the module
  keeps the four ranges — so it stays with the other `../shared` files,
  outside the precache list.
- **With no line it sends nothing.** Two requests to the service worker's own
  synthetic 503 answer nothing and cost a round trip each; the ranges are the
  right answer with no signal, the way every offline cache here works.

#### LETTERS AND DIGITS WAS NOT ENOUGH, and a test is what said so

The usual `plotKey` rule — letters and digits, upper-cased — is the one every
crossing of this boundary uses, and **it is wrong wherever the ranges are
written PADDED.** `B01` and `B1` are two different keys under it, so the
office's `B1` was added BESIDE the range's `B01` and the picker offered one
plot twice under two spellings. `B04-R` and `B4-R` go the same way.

So the key in the dock and in both phone copies drops the leading zeros off
the number as well. **`shared_maint_plots.js` is untouched** because its own
base is written UNPADDED, so the office's spelling already dedupes against
it — and `audit_plots.js` does not need it either, because `canon()` pads the
office's plot before comparing. Three files, three different reasons, one
answer; the day a fourth is written, that is the question to ask of it.

**It took a test to see.** Nobody would have found a plot offered twice by
reading the code, and on a real database it reads as a picker with a
duplicate in it, which is exactly the kind of thing that gets lived with.

#### What is NOT in this, and the one thing still owed

- **A FIFTH NURSERY.** A plot in `shared_plots` filed under anything but
  PN / BNN / UNN1 / UNN2 — the estate, `UNE` — is **left out of every
  picker**, because there is no tab or column to draw it under. It is NOT
  dropped silently: section 4 of the SQL check names every one. Giving the
  modules a fifth nursery is its own change and a large one, since every
  module keys on those four.
- **`is_active`.** The PALMS board retires a plot with
  `is_active: false` (`nursery_ops_palms_board.html`), and **no reader in
  this change filters on it** — the same as every reader before it. A
  retired plot is still offered. Deliberate for now: the ranges are the
  floor anyway, so filtering would only ever hide a plot the pickers go on
  offering from the range, which is two rules disagreeing rather than one.
  **THE ONE THING THAT DOES OBEY IT IS THE MAP** (`shared_plot_map.js`,
  which drops a row reading false). So *inactive* today means **not drawn
  on a map** and nothing else, and the office asked what it meant the day
  they noticed — **19 of the 110 rows were already false**, every one of
  them a `-R` plot keyed between June and August. The day they want a
  **stop using this plot but keep its records** state, that is the one line
  in each of the four readers; until they ask, the ✕ on the settings page
  is the only way a plot leaves a picker.
- **The dock carries no `?v=` on its 52 pages** — a documented exposure of
  that file, the same one `shared_cf_select.js` has on 53. The change is
  additive and soft, so a browser holding yesterday's copy behaves exactly
  as it does today; it needs **one hard reload per machine** to pick the
  plots up.
- **audit.mjmnursery.com IS NO LONGER IN USE** (the office, Dec 2026): the
  audit module is used at ai.mjmnursery.com/audit/, live once pushed. What
  follows is history.
- **THE AUDIT MIRROR IS HOW THIS REACHES audit.mjmnursery.com**, and it
  runs hourly: `MJMNurseryAudit` copies `audit/` and `shared/*.js` from
  here, so nothing of this is live there until it has. **Check its last
  commit before concluding an audit change did not work** — and check it on
  the REMOTE. A local clone of that repository goes stale like any other,
  and reading one here is how this paragraph first came to say the mirror
  was a month behind when it had synced four days earlier. Its own README
  has the rest: GitHub pauses a scheduled workflow after about 60 days
  without a commit, and the Actions tab is where it is re-enabled and run
  by hand.

`shared/CHECK_which_plots_each_module_offers.sql` is what answers *what does
this actually move*: every plot each side holds, how many are inside the
ranges and how many are NEW, every new plot named, **every plot that LEAVES**,
and every plot whose nursery matches none of the four. **"0 NEW" is a real
possible answer** and means the office has not yet keyed a plot outside a
range — the link is then doing nothing visible, which is not the same as not
working.

**SECTION 4 IS THE ONE TO READ FIRST, and it is the handover this change
cannot be trusted without.** It names every range plot of a keyed nursery
that Seedling Stock has no row for, with what if anything puts it back — a
hand-added row, a saved work record, or nothing — because **this environment
cannot reach Supabase and whether that list is COMPLETE is not knowable from
here.** A plot in it the office never deleted means `shared_plots` is short of
a row, and the answer is to add the plot back on the settings page: one press,
and it returns everywhere. Tested on the scratch Postgres against the
office's own shapes with two deletions, against a database with no
hand-added-plots table and no work records (which correctly flips the
kept-by-a-record plot to *gone*), with no `shared_plots` at all, with every
nursery keyed in full, which draws the *nothing to report* lines, and against
a **sparse** BNN holding three plots, which names all eleven that leave.

`tests/a_plot_added_in_the_office_reaches_every_module.cjs` is 89 checks and
**50 fail on the previous code**. It drives the shipped `shared_maint_plots
.js` and `audit_plots.js`, the REAL Plot Condition page and the REAL dock in
a real browser, and ends with the section that stops this coming back: a
sweep asserting the four owners each hold the ranges AND read Seedling
Stock, that the eight freed files hold neither ranges nor a snapshot map,
that the two phone copies are the same file, and that every page loads the
plot list first. **Its first run against the previous code DIED** on an
ENOENT for a file that does not exist there, which is the house trap again —
it names the missing file as a failure now and asks the fifty checks
underneath it. Its fixture is built round a DELETION now (B14 keyed nowhere,
B15 and B4-R added, the Pre Nursery deliberately never keyed), so the adding
half and the deletion half are held by one file.

`tests/a_deleted_plot_leaves_the_schedule.cjs` is the Work Maintenance half,
which is the only module with a saved-rows rule: 24 checks, **7 of them
failing on the previous code**, the first in the office's own terms. Its
section 4 drives the ORDER that breaks a list-built spelling map — narrow with
no records, then narrow again with the records back — because that is the one
way to catch the second-pass bug, and a fixture that happens to load its
records first passes over it.

#### AND THE ADD BUTTON ONLY EVER INSERTED, so one plot was on the list twice

The office asked where the plot numbers are controlled and, told it is the ✕
and the + on that page, found the next thing: **N5-R had TWO rows in UNN 2**.
`addPlot` in `operation/operation_settings.html` does one INSERT and asks
nothing, so a second press for a plot already on the list makes a second row —
and every picker in the company then offers that plot twice under two
identical options.

**THEIR OWN QUESTION WAS THE RIGHT ONE AND THE ANSWER WAS BETTER THAN THEY
FEARED** — *"合二为一比较好 因为怕两边都有数据"*. There was nothing to merge,
and it is worth writing down why, because the same worry will come back the
next time a row is duplicated anywhere here: **nothing in this system points
at a `shared_plots` row by id.** There is no foreign key onto that table at
all, and every work record, ledger row, capacity figure and stock allocation
names its PLOT as text — which is the rule this file already has one heading
for (*a work record names its PLOT and nothing else*). So N5-R's 29
maintenance records, 32 ledger rows, 1 capacity and 4 allocations were one
lot filed under the name, never two. The two rows were identical on every
column but the id and the insert time, and both carried no map boundary.

`shared/RUN_ME_one_row_per_plot.sql` is the repair, and four of its rules are
rules this file already has:

- **IT SWEEPS EVERY PLOT.** One batch is the example, never the scope.
- **IT DELETES ONLY A TRUE COPY** — every column matching except the id and
  the insert time, compared through `to_jsonb` so a column added later is
  compared too — and keeps the EARLIEST row. A plot whose rows genuinely
  DIFFER is left alone and NAMED, because which of them is right is a
  question about that plot. That covers a row spelled differently in its own
  name as well: choosing which spelling survives is the same kind of
  decision, so it names the pair and stops.
- **THE INDEX IS THE NEVER AGAIN, because the form is not the only writer.**
  A row can be made by hand in the dashboard, and a browser holding the page
  goes on running the old form. `shared_plots_one_row_per_plot` is unique on
  `upper(btrim(plot_name))`, and it is only installed once the table really
  holds one row per plot — a run that could not finish the clearing leaves it
  off and says so.
- **A REFUSED PRESS MUST NOT READ AS A BROKEN BUTTON.** With the index in,
  pressing Add twice comes back 23505, so `addPlot` now says *N5-R is already
  on the list* in words and names the pencil for changing its nursery. A raw
  duplicate-key alert is the same fault the office already met on the section
  ✕ of the audit board.

**It also names, and does not touch, a plot spelled two ways** — `B01` beside
`B1`, which `plotKey` reads as ONE plot and this table holds as two rows. The
spelling test is the app's own, leading zeros included, written without a
regular expression because the SQL Editor has choked on one. Production has
none today.

**WHAT IT MOVED: 110 rows to 109**, one copy of N5-R, the index installed.
Dry-run first against the real 110 rows on the scratch Postgres, then run.
Also tested there against a plot whose two rows differ (deletes nothing,
names it, leaves the index off), a copy differing only in case and a stray
space, an empty list, and twice in a row.

`tests/one_row_per_plot.cjs` is 23 checks and **6 fail on the previous
page**: it reads the repair file with the COMMENTS STRIPPED, because the file
explains in prose what it does not do and a plain search reads the
explanation as the thing itself — the house trap, met again — and then drives
the REAL settings page with the database refusing, once with a 23505 and once
with a policy error, so the one message that must NOT be softened is held
beside the one that must.

## A month keeps its own work records

The schedule has always been stored per (nursery, month) in `nops_maint_state`.
The work RECORDS were not: ONE JSONB list for the whole system, and a
generated row's slot — `pd|W1|P|N15` — is the same string in every month. So
stepping to October and syncing matched October's round 1 against SEPTEMBER's
row and reused it. Nothing was deleted; **September was relabelled as
October**, which is why a month that has gone by could not be printed again,
and why a printed sheet was the only copy of it.

It was invisible while the field refilled the date and quantity every month.
The moment a full cell stopped being overwritten, September's hand-keyed
figures rode into October — the opposite of what a new month is.

So every row carries `_month`, the sync rebuilds only that month and leaves
the rest of the list alone, and the three places that READ the list —
`renderRecords`, `payrollRowsFor` (the Worker Record and its PDF) and
`applyFieldRecords` — ask for the month too. `_recInMonth(r, m)` is the one
test, and it is EXACT.

Letting a row with no month answer yes to any month looked like the safe way
to carry the old data over. It was not: every old row then appeared in every
month, so October opened full of September — and the next sync would have
stamped them all October and lost September for good.
`stampRecordMonths()` runs before the first draw. **A row knows its own
month: the day the work was done.** A nursery whose rows are stamped one
month while a CLEAR MAJORITY of its dated rows fall in another is stamped
wrong, and the dates win — which also repairs the first version of this,
which stamped inside the sync and so turned September into October the moment
somebody opened October. A clear majority, not any majority, so one job done
late cannot drag a month with it; undated rows ride with their nursery. Once
the stamps agree with the dates nothing moves again.

**Anything new that reads `records` must ask the month.** A reader that does
not will quietly mix every month together.

It then happened a fourth time, in the other repository folder: the salary
claim's `maintTotals` in `npayroll/npayroll_script.js` filtered on `jenis` and
nursery and nothing else, so it summed every month at once. UNN 1 weeding read
**191,515** on the claim card against **183,996** on its own Worker Record —
one U18 row stamped `Aug 2026` that September has no business counting. It was
invisible for as long as no other month held a CHECKED row, and the moment one
did it walked onto the claim and was priced. `_maintInMonth` is that file's
copy of the test, EXACT for the same reason, and the rows it turns away are
counted: another month is normal and says nothing, while a row with **no**
month is on no claim at all and is named under the total.
`tests/claim_asks_the_month.cjs` holds it.

## A box that says "yours" about a figure nobody here typed

The office opened an OCTOBER record and read

    Linked value is 2,353 — your 2,353 overrides it

and asked, in one line: *"10月是新的月份 手打的2353是不是上个月的record？
每个月请直接刷新变成linked amount"*.

**IT WAS NOT SEPTEMBER'S, and that half was already right.** October's rows
are built fresh — `autoSyncRecords` generates every one with `qty:null` and
matches only rows stamped with the month on screen — so a figure keyed into
September cannot ride into October. `tests/records_are_per_month.cjs` has
driven exactly that across the boundary since the month rule was written, and
it is green. **The answer to a question like this is a test run, not a
reading**: the whole reason the office had to ask is that nothing on the
screen could say.

**WHAT WAS WRONG IS THE WORD "your".** Three different things put a figure in
that box, and the hint called all three the office's own:

- somebody KEYED it (`_qtyByHand`), which really is theirs;
- a maintenance record saved ON A PHONE filled the empty cell
  (`_fromFieldQty`) — the rule in the section below, working exactly as
  intended;
- it was saved before either mark existed, so **nothing knows**.

A screen telling somebody they typed a figure they never typed is what sent
them looking for last month. It now says which, and the third case says only
that the figure is saved rather than guessing at a person.

### "THE FIELD" IS NOT A PERSON, so the box names one

The first wording of the middle case read *"the field reported {y}"*, and the
office asked the only question it leaves: *"田间报上来的 — 这是谁 只有我可以
填"*.

**They are right about their own screen**, and that is the point. Nobody else
types into that box. What fills it without anybody typing is a maintenance
record saved on a PHONE — the FC Portal and the Worker Portal both write
`nops_maint_field_records` — and then VERIFIED by a Field Conductor;
`loadFieldRecords` reads the verified ones only, so until somebody presses
Verify it reaches no cell at all. Typing is not the only way a figure gets
there, and the screen had never said so in words anybody uses.

**The row already knew who.** `_fieldIds` are the records it was filled from,
set by `applyFieldRecords` and by nothing else, and each record carries
`reported_by`. `_fieldWho(row)` resolves them through `_maintWho` like every
other "by <person>" here. **A screen that can answer a question and instead
prints an abstraction is the screen that made somebody ask it.**

Three things in it:

- **It is a LIST.** One row can be three workers on one job, so three
  records; distinct, in id order.
- **A record the page cannot see falls back to the sentence with NO name**
  rather than to a dangling "by " — a month moved on, or a read that failed,
  and the id matches nothing in `fieldRecords`.
- **The word is PHONE, not "field".** Both portals write that table, so
  naming one of them would be wrong half the time, and *field* named nothing
  the office recognised.

**AND THE REPLY THAT PROMPTED IT WAS A GUESS.** The stored figure and the
link were the same number, and that coincidence was reported to the office as
"almost certainly" the phone-record case. It is not knowable from here — this
environment cannot reach Supabase, which is exactly why the check below
exists. Hand over the check; do not narrate a likely cause as a finding.

**The "being typed right now" test is `saveRec`'s own** — the box against
what is stored — so the sentence cannot say one thing while the save does
another. Typing over a field figure reads as yours the moment it is typed,
which is also when it becomes yours.

#### THE PHONE HAS NO QUANTITY BOX, AND IT SENDS A QUANTITY ALL THE SAME

The next question that same sentence left, asked over a P & D Spraying row
on N12 that nobody had keyed an amount into: *"他自动有了830，说是从工人手
机进来，是什么意思？工人手机并没有capacity这个概念"*.

**They are right about their own phone, and the figure is real.** What the
conductor does on the maintenance form is **TICK WHICH BATCHES** are
standing in the plot. The figure beside them is READ-ONLY and is added up —
`MaintenanceModule.jsx` has no input, no `onChange` and no setter for it,
and both save paths pass the same computed number. It is the **Main Nursery
Movement Report balance of exactly the batches ticked**
(`shared_plot_batch_balance`, which is the same view this page links off),
and the phone labels it *Quantity (seedlings) · from the batches ticked*.

So the hint now says what the figure IS as well as where it came from —
*"…from a verified phone record: the batches ticked on the phone, added
up"*. **A sentence naming only the SOURCE sends somebody looking for a box
that does not exist**, which is the same fault one turn further on from
"the field reported" naming nobody.

**AND THE TWO FIGURES ARE WORKED OUT BY DIFFERENT RULES**, which is the
half worth knowing before anybody calls one of them wrong:

| | |
|---|---|
| what the PHONE sent | the balance of the batches ticked, **as at the day the record was saved**. The 1st and 2nd cullings take no part in that report at all — `plotBatches.js` says so in its own words. |
| what this page LINKS | the same balance **as at the WORK DATE**, less the 2nd culling — for every job but Interrow Spraying, where it is deliberately left standing. |

Neither is wrong. On a plot with a 2nd culling they differ by exactly that
culling, and a record saved before a sale or a 3rd culling landed holds the
older figure — which is the point of `applyFieldRecords` filling only an
EMPTY cell and never writing over a full one.

`shared/CHECK_what_the_phone_sent_as_the_quantity.sql` prints the three
figures side by side on every record — what the phone sent, what is
standing now, the 2nd culling, and what this page would link — and says
which of those the gap is. **One thing it cannot reproduce**: the link is
cut off at the WORK DATE and that column is not, so a culling dated after
the work day is in the check and not in the cell. The row already says that
itself, in amber, naming the day (`cull2Later`).

**THE REFRESH IS A PRESS NOW.** *"每个月请直接刷新变成linked amount"* — and
the only way to put a row back on the link was to know that emptying the box
does it, which no screen says. **Use the linked amount** empties it, so there
is ONE rule and not two: the save then marks the cell as the office's own
answer, which is what stops the next field sync quietly refilling it. That
mark is the existing contract and not a new one — `_qtyByHand` has always
meant that an empty cell somebody emptied is their answer too.

It is offered only on a row that HAS an override. A button that would change
nothing is how a screen teaches people its buttons do nothing.

**And `numMY` pins the locale on that box.** The three figures in the hint
were bare `toLocaleString` calls — part of the 584 this file already says are
owed a sweep — and this one prints a plot of 6,515 as `6.515` on a handset,
which reads as six and a half. The sweep is still owed; these three are done
because they are the lines the change touched.

`shared/CHECK_which_rows_are_not_on_the_link.sql` answers the office's
question for EVERY month at once rather than one row at a time: every row
carrying a stored quantity, and which of the three put it there. A run of
*from the field* is the field doing its job; a run of *saved earlier* in a
recent month is what to open, because nothing recorded who keyed it.

`tests/the_linked_quantity_says_whose_it_is.cjs` drives the real modal over
the real `shared_plot_movement` with the office's own 2,353; five of its
eleven checks fail on the previous code, the first in their own terms.

#### AND THE ANSWER WAS TO TAKE THE FIGURE AWAY, not to word it better

Three wordings, each correct, each one turn further from the thing to do —
*"your 2,353"*, then *"the field reported it"*, then *"a phone record by
Akbar: the batches ticked, added up"*. The office ended it in one line:
*"link的capacity完全不要管手机送进来的，我要link这个summary report，一样
interrow spray要包括2nd cull amount"*.

**A SENTENCE EXPLAINING A FIGURE THAT SHOULD NOT BE THERE IS THE SCREEN
ARGUING FOR IT.** That is the lesson worth keeping, because the next person
will be tempted to word it a fourth time. Each wording was a true answer to
the question actually asked, and three turns went by without anybody asking
whether the figure belonged in the cell at all.

**IT DID NOT, FOR THREE REASONS, and the first is money.** The phone's
figure is `shared_plot_batch_balance`, which **counts neither culling**
(`plotBatches.js` says so in its own words), **as at the day the record was
SAVED** rather than the work date, and **nobody keyed it** — so a plot 2nd
culled read high against the one report the office reconciles with, a sale
in between left the cell holding a figure no screen agrees with, and for a
month this page called it the office's own answer.

So `applyFieldRecords` writes **no quantity**. The DATE and the BATCHES it
still writes, because those are what somebody standing in the plot
observed, and the batch cell is what the report is then asked about.
`_fieldWho` went with the sentence that was its only reader; `_fieldIds`
STAYS, because the Audit column finds a verdict by it.

**THE ONES ALREADY WRITTEN COME BACK OFF, and it is a RECORD rather than a
deletion** — `dropPhoneQty()`, run beside `stampRecordMonths()` before
anything draws. The figure moves to `_phoneQty`, which nothing reads and
nothing prices, so what the phone had put there can still be seen. Three
things in it:

- **It runs BEFORE the first sync**, because `applyFieldRecords` drops the
  MARK off a row whose field record stopped pairing while leaving the
  VALUE — so a repair run after it has nothing left to find the row by.
- **A CHECKED ROW IS NOT LEFT AS A FORMULA.** Taking the figure off and
  stopping there would put a settled row back on the live link, which is
  the one thing Checked exists to stop. `freezeCheckedRows` writes the
  report's figure into `qtyFrozen` once the ledger lands, so the row is a
  number again — the report's number this time. **Its outer guard had to
  be asked per FIELD**: "either mark is set, leave the row alone" skipped
  exactly the row this creates, one carrying a `batchFrozen` and no
  `qtyFrozen`.
- **WHAT IT COSTS: a checked row's figure MOVES**, to the Summary Report's
  own answer, which is what was asked for. The check below names every one.

**And the payroll claim reads the repaired rows only once the maintenance
page has run the repair** — it reads the same `nops_maint_records` and does
not repair it. One page load, self-healing, the same exposure
`stampRecordMonths` has always had.

#### A 2ND CULLING WAS BEING TAKEN OFF TWICE, and nothing could say so

The other half of that sentence, and the one that moved money. `liveCount`
deducted the 2nd culling unconditionally. **The Summary Report deducts it
only while the same plot and batch carries no EVIDENCED 3rd culling**,
because a 3rd culling already contains the seedlings 2nd culled on the way
to it — the rule `netOfRow`'s `superseded` already carried, and the Batch
Report's own words: cull2 *"is inside cull3"*.

So every plot 2nd culled and then 3rd culled read **LOW by exactly its 2nd
culling** — on the Work Maintenance list, on the Worker Record capacity
totals and on the payroll claim alike, because all three read `recQty`.
**Invisible by construction**, the same shape as *"It SUBTRACTED and could
not say so"* one section up: a figure with one loss taken off twice and a
figure with it taken off once are both just numbers.

Five things in it:

- **`cull2Superseded(evs)` is the one place that says it**, and
  `liveCount` skips the 2nd culling when it OR `keepCull2` holds. Two
  reasons, two unrelated causes, one skip.
- **ASKED PER PLOT AND BATCH**, which is the bucket the report asks it of
  (`e.place + SEP + e.batch` in `buildMovementSection`). A plot with one
  batch 3rd culled and one not has half its 2nd culling off and half
  standing, so `cull2Off` and `cull2Inside` are the two halves of `cull2`
  and add up to it.
- **AN UNEVIDENCED 3RD CULLING SUPERSEDES NOTHING.** It is a claim, and it
  never became an event at all (`_load` drops it), so this falls out rather
  than being a second condition — which is right, or keying an unflown 3rd
  culling would silently raise every maintenance figure on that plot.
- **INTERROW IS UNTOUCHED and the office reaffirmed it** — *"一样interrow
  spray要包括2nd cull amount"*. It keeps the whole culling standing for a
  reason of its own (the ground between the rows is the same walk), and
  that has to go on holding on a plot where both rules apply: on a batch
  3rd culled, interrow counts the 2nd culling in and `cull2Off` and
  `cull2Inside` are both nought, because neither sentence is the reason.
- **The row SAYS which** — `link.cull2Inside`, *"2nd culling of 273 is
  inside the 3rd culling of 6,000, so it is not taken off again"*. The
  whole argument for the rule above was that a silent figure cannot be told
  from a broken one.

`tests/the_link_is_the_summary_report.cjs` is the proof, and the one check
in it that cannot drift compares the shipped link against **`netOfRow` and
`MOVE_COLS` lifted out of the shipped `operation_reports.html`**, plot and
batch by plot and batch, over one ledger. A comment claiming the two agree
is not agreement — LOS's own comment made exactly that claim and was wrong.
**8 of its 12 checks fail on the previous code**, and the headline one
names the batches: *every plot and batch reads what the report reads → got
["U1|250","U2|260"]*. It also had to learn the house trap: the previous
build exports no `cull2Superseded`, so calling it bare took the harness
down and the report comparison underneath was never asked.

**`shared/CHECK_what_the_link_change_moves.sql` is what the office asked
for next** — *"link完了检查linked quantity和之前有什么不同 应该要是一模一样
的"*. It works out every record BOTH WAYS off the real ledger and prints
the ones that differ, with what each read before and reads now, plus every
row still carrying a phone figure. **"0 of them move" is a real possible
answer** and is the one they are expecting: it means no plot in the system
is both 2nd culled and 3rd culled on the same batch. Tested on the scratch
Postgres against the node test's own ledger, so the two agree figure for
figure, and against a database where neither thing moves — which draws the
*nothing to report* lines, because an empty section reads as a query that
did not run.

## The field fills an empty cell. It never writes over a full one.

A verified field record fills a row's date, batch and quantity. It used to
keep OWNERSHIP of what it had filled — `_fromFieldDate` on the row meant
"mine, I may write it again" — and the same mark let a sync BLANK the cell
when the record stopped pairing. Both of those changed figures nobody had
touched:

- the office corrected a worker's wrong date, and the next page load put the
  worker's back, every load, for ever;
- the round numbering changed, pairing moved, and rows the record left were
  emptied and then filled from whatever else matched.

So `applyFieldRecords` now fills only a cell that is EMPTY, and when a record
stops pairing it drops the LINKS (`_fieldIds`, `_fieldDates`, `_fieldTracks`,
the ticks) and leaves the VALUES alone. A worker's answer is the first
answer, not the last word.

The `_tarikhByHand` / `_batchByHand` / `_qtyByHand` marks stay, for the other
direction: a cell the office deliberately CLEARED is their answer too, and an
empty cell with the mark on it is not a question.

To take a corrected field record's date, clear the cell — then it is a
question again and the field answers it.

## The audit's plot and batch list IS the Main Nursery Movement Report

The office, over the two audit module cards: *"for the nursery audit's plot
condition audit and seedling height audit's plot and batch link to the summary
report (main nursery movement report). So if the plot shown in the report, it
will shown for audit too."*

**THE GATE WAS ALREADY THE REPORT AND THE ROSTER WAS NOT**, which is the whole
fault in one line. Both modules built their batch roster from the LIFE-STAGE
LOGS — `Planted` for a pre-nursery tray, `Transplanted*` for a main plot — and
then used `shared_plot_batch_balance` only to grey out a batch that had since
gone. That view IS the Movement Report: its own file opens by saying so, and it
is `MOVE_COLS.main` column for column.

So the two did not cover the same ground. **A batch that arrived by TRANSFER
has no `Transplanted` log at all** — it arrives as a `Cull3_Transfer`, which is
the report's *Transfer In* column — so it sat in the report, had a perfectly
good row in `balanceByPB`, and was on NO grid, because nothing had ever put it
in `plotBatches` for the gate to be asked about.

**THAT IS EVERY "-R" PLOT IN THE COMPANY.** A replant plot is made by a
3rd-culling transfer and is populated by nothing else, so the seedlings
standing in it could be read off the Summary Report and could not be audited.
The office could see the plot on the grid — `audit_plots.js` offers it — with
no batch under it and nothing saying why. **It only became visible the day the
plot list started carrying `-R` plots at all**, which is the section above:
before that the plot was missing too, and one absence hid the other.

`audit/audit_roster.js` is the rule and the view is a SOURCE now as well as the
gate. Four things in it:

- **IT IS PURELY ADDITIVE.** The logs and `audit_batches` are read exactly as
  before and merged FIRST, so every batch on a grid today is on it tomorrow,
  keeping its breed and its planted date — the view carries neither, and the
  order is what stops a report row blanking a log row.
- **`qty > 0`, never the report's own `closing !== 0`.** The report draws a row
  that closed at nought if it moved during the period, because it is a movement
  report and that row is the month's history. The audit asks a different
  question — is there something standing to look at — and nothing standing is
  nothing to audit, which is the judgement `isBatchNotRequired` has always
  made.
- **THE PRE NURSERY IS UNTOUCHED.** The view is the MAIN nursery movement and
  holds no PN row, which `RUN_ME_plot_batch_balance_fix.sql` says in its own
  words. PN keeps its `Planted` logs, the only thing that has ever placed a
  tray.
- **A PLOT THAT PLACES NOWHERE IS COUNTED, not dropped in silence.** A grid
  with four tabs cannot draw a plot under no nursery, so it is left out and
  `reportPlotsOnNoNursery` says how many — the shape this file keeps finding is
  a list that is quietly short.

**IT IS ONE FILE BECAUSE IT WAS ALREADY TWO COPIES.** The roster, the
transaction-type list and `isBatchNotRequired` were each written out once per
module and were already drifting — the two asked for different column sets —
and this fix would have been the eleventh thing written down twice. It is PURE:
rows in, rows out, no database and no screen, so the test drives the real one.
**It is a HARD DEPENDENCY** like `audit_plots.js` beside it — both module
scripts read `MJMAuditRoster` at their TOP LEVEL, so a page that cannot fetch
it half-EVALUATES rather than half-working — so `audit_sw.js` precaches it
(`VER` → `mjm-26111704`), both pages load it BEFORE the script that reads it,
and the test asserts the order.

**Nothing to run in the database.** Both versions of the view already carry
`Cull3_Transfer`, so whichever has been run, the report half was always right;
the whole of this is in the two modules.

`shared/CHECK_what_the_audit_could_not_see.sql` is what answers *what does this
actually move*: every standing plot and batch the audit could not see, per
nursery and then named, and which of them still place under no nursery.
**"nothing to report" is a real answer** and means every standing batch already
had a life-stage log. Tested on the scratch Postgres against the transfer
shape, against a database where the two already agreed, with no `shared_plots`
(where a `-R` plot correctly reads as placing nowhere, because nothing else can
place one), with no view at all, and twice in one session.

`tests/the_audit_roster_is_the_movement_report.cjs` is 44 checks and **36 fail
on the previous code**. It drives the SHIPPED `audit_roster.js` and both REAL
pages in a real browser. Three things it had to learn:

- **It names the missing file rather than dying on it.** The first run against
  the previous code went down on an ENOENT for a file that does not exist
  there — the house trap, met again — so `loadRoster()` answers null, that is
  ONE named failure, and the forty-three underneath are still asked.
- **`?admin=1` or the page leaves.** Both module pages bounce to the To Do list
  unless the address names a plot, says admin, or came from manage
  (`audit_script.js`'s own landing guard). Without it the section measures
  `audit_home.html`, which loads no roster and reads exactly like the file
  failing to evaluate.
- **The login-guard stub has to DEFINE `MJMAuditLogin`**, not be blanked:
  several module scripts reference it bare, so an absent one throws past
  whatever runs next.

## The Pre Nursery trays an auditor walks: 1 to 4 months old, still in the tray

`shared_plot_batch_balance` holds no PN row, so after it was narrowed to the
main nursery every PN batch read Not Required and the auditors had no PN work
from 22 Sep on. The office gave the rule: *"用batch来判断 先找出0个月到4个月的
batch 然后再找出他们在哪一个tray"*, then *"刚种下几天的不用"* and *"只剩几十棵零头
的tray不用"*. `MJMAuditRoster.pnStanding` in `audit/audit_roster.js` is it, put
into the same map the gate reads by `build()` (Plot Condition, Seedling
Height) and by `audit_pending.js` (the To Do board, which now loads the roster
file too):

- **1 to 4 whole months old**, off the batch's earliest `Planted` day. A batch
  sown days ago is 0 months and waits.
- **The tray still holds more than a fifth of what was sown into it.** A
  transplant names its source trays in the remark; one naming several comes
  off them IN ORDER, each up to what is left, the rest on the last. Only
  transplants dated on or before today count.
- **Logs with no quantity answer nothing**, so an old offline copy leaves the
  gate as it was. A key the main nursery view already answers is never
  overwritten.

Checked on the real ledger: on 22 Sep it names exactly what was measured in
September (270 P31 P32, 271 to 275), and in December 278 to 281. 282 (sown
1 Dec) joins on 1 Jan. `tests/the_pre_nursery_trays_owed_a_walk.cjs`.
Nothing to run in the database.

### And a PN HEIGHT is then measured BY BATCH, on the trays the batch is in

A tray can hold a batch two months old beside one sown three weeks ago
(P15 in Dec 2026: 279, 280, 282, 283), so one reading for the tray is a
reading of nobody in particular. The office: *"我要seedling height by batch
然后auditor 会看到有279 280 281 282要量 然后按进去279会看到有P15"*.

- **The auditor still works BY TRAY**, which the office asked for the
  same day after batch chips shipped for an hour: *"auditor看到的还是by
  tray ... 如果有两个batch才分开量 ... 人在P06的时候就可以一次过量完"*. The
  board lists trays; a tray with one batch owed opens one form with that
  batch filled in, a tray with two runs them one after another
  (`_openBatchQueue`, Save & Next, written together at the end). Each
  record carries its batch. `byPlot()` is false for PN now; the per-plot
  form is unused. `openBatch` (`?batch=`) is kept as a deep link only.
- **`_pendingBatchesOnPlot` asks THIS ROUND** (`isBatchAudited`), not
  "ever": a batch measured last round is owed again, and the old test
  left it on the list with nothing that would open it (MN too).
- **The report reads a batch's OWN reading** (`_plotHeightInRange(plot,
  rows, batch)`); a tray-level record (no batch, from before) stands in
  only where the batch has none, another batch's reading never does.
- **Plot Condition stays one record per TRAY.** Its PN records carry no
  batch, so `audit_pending.js` files them under the tray (`'*'`) and one
  answers every batch of that tray; before this the board could never see
  a PN plot condition as done.

`tests/a_pre_nursery_height_is_by_batch.cjs`. Nothing to run in the database.

**And on the Monthly Audit Report, Height by Batch is no longer a module
tick** (*"我要把height by batch 变成seedling height 的一部分 ... 如果是pre
nursery 的话 就可以选择 by tray or by batch 但是如果是mn的话 就照旧"*). The
PN Seedling Height block carries **By tray / By batch** (`setPnHeightView`,
hidden in print, the block name says which); MN has none. A report opens By
tray; the batch reading pages the ledger, so it is worked out on the first
press of By batch and kept with the report (`_lastReport.batchHeight`), and
the Excel carries its sheet only while By batch is on.
`buildBatchHeightSection` is kept for its tests and drawn by nothing.

## A batch's height is a join, because the form never asked for the batch

Seedling Height in the Pre-Nursery is audited **plot by plot** — the form has
no batch box on it at all, deliberately (`audit_script.js` says why: a PN plot
holds one lot, so the batch layer was a second tap for nothing). So "how tall
is batch 268" cannot be read off the height records. It is the ledger that
answers the first half.

`buildBatchHeight()` in `audit/audit_report.html` is that join, and three
things in it are easy to get wrong:

- **The batch tests are the Batch Record page's own**, not new ones. Age is
  anchored on the KEYED `transaction_date` of `Seeds_Received` and never on
  the row's insert time, and any of the three Transplanted types means the
  batch has gone out. Two pages answering "is this batch still in the
  Pre-Nursery" differently is how a batch ends up on one list and not the
  other. `operation_batch_record.html`'s `processBatchLogic` is the original.
- **Three plain means, one per level** — a plot is its readings on its LAST
  audit day, a batch is the mean of its plots, an age group is the mean of its
  batches. A batch standing in three plots is ONE batch in its group's figure.
  Averaging every reading instead quietly weights the group by how many plots
  each batch happens to sit in.
- **As at the month, not as at today.** A batch is however old it was at the
  end of the month being reported, and one transplanted afterwards was still
  standing in it — so September reads the same in December as it did in
  September. Same rule the As At date follows on Life of Seedlings.

`shared_plot_batch_balance` is no help here and must not be reached for: it is
the MAIN nursery movement, and its own file says Planted takes no part in it.
The PN plots come from the `Planted` logs.

A batch with no `Planted` log, or a plot nobody measured, is **shown saying
so** rather than dropped — a batch missing from the ledger is the thing
somebody needs to see, and the section counts how many have no reading
underneath the four averages. `tests/batch_height_by_age.cjs` holds all of it.

### A sample cannot read more than 250 cm, and the `max` is the PAINT

The office, over the Seedling Height Samples card: *"For 这个，最多只可以填到
250cm"*.

**IT IS A TYPO CATCH AND NOTHING ELSE.** A seedling this module measures is
read in tens of centimetres, so 1100 is 110 with a finger one key over, and
250 is well clear of anything standing in a nursery. It has to bite AT THE
BOX, because by the time the figure reaches the batch report it is an average
three readings deep — `buildBatchHeight` takes a plot as the mean of its
readings and a batch as the mean of its plots — so one mis-keyed sample lifts
an age group's average with nothing on any screen saying which reading did it.

**ONE NUMBER AND ONE TEST.** `HEIGHT_MAX_CM` and `heightsOver(st)` in
`audit/audit_height_script.js`, because that file has FOUR height forms — the
per-plot form, the single-batch form, the amend it opens with, and a
per-batch card path — and a limit written four times is four limits that
drift.

**THE `max` ON THE INPUT IS THE PAINT, NOT THE GATE.** It stops the stepper
and the number picker and does nothing whatever about typing or about a call,
so **both saves ask `heightsOver` as well** — the same lesson as the lock in
the stylesheet, one module along.

**NOTHING IS CLAMPED, and that is the decision rather than a detail of it.**
Rewriting 300 to 250 would store a reading NOBODY TOOK, dressed as one
somebody did, and the auditor would never see their own figure. So the box
keeps what was typed, goes red as it is typed (`.height-input.over`), and the
SAVE refuses. The test asserts the un-clamped value as hard as it asserts the
refusal.

**TWO RULES SIT ON THIS BOX, AND THE ORDER IS THE WHOLE OF HOW THEY GET ON.**
A parallel session shipped `capHeight` the same week, off a separate sentence
from the office — *a sample is keyed as at most three digits* — and the two
were merged rather than one replacing the other:

| | |
|---|---|
| **`capHeight`**, first | a KEYBOARD guard. No fourth digit, one decimal. It SHORTENS: 1417 reads 141, 99999 reads 999. |
| **`heightsOver`**, after | the CEILING. It REFUSES and never rewrites: 300 and 999 are three digits and still impossible. |

Neither alone answers the office. `capHeight` lets 999 through, which is far
over 250; the ceiling never sees a four-digit slip, because it has already
been shortened. **WHAT THAT COSTS, named rather than left to be discovered: a
four-digit slip IS silently shortened** — 1100 becomes 110 with nothing said,
which is right for that one and loses the decimal on 1417. That is the other
session's deliberate choice with the office and is not overruled here. The
test drives a THREE-digit over-value for exactly that reason, and asserts the
composition rather than leaving the next person to find it.

**THE MESSAGE NAMES THE SAMPLE** (`err_height_max`, `{max}` and `{n}`): three
boxes of one plot look alike on a phone, and *too tall* with no box named is a
refusal nobody can act on. A blank box is not over, so an unfinished card is
still refused for being unfinished.

**250 ITSELF IS ALLOWED** — 最多只可以填到 250 is at most 250, not under it.

**AN AMEND OPENS SHOWING THE FAULT.** `populateForm` and the plot form's fill
both call `markHeightOver`, so a reading keyed before this ceiling existed is
red the moment the form opens rather than only when Save is pressed.

**WHAT WAS FOUND WHILE DOING IT AND DELIBERATELY NOT TOUCHED: the per-batch
card path is DEAD CODE.** `saveAllBatches`, `onMultiHeightInput` and the card
renderer are called by nothing in any page, and `saveAllBatches` would throw
on its first line anyway — **`multiState` is not declared anywhere in the
file**; `_mfGet` is a stub returning `plotFormState`. A guard was written
there and taken back out: a limit enforced in code that cannot run is a limit
nobody can test, and its message would have read off the wrong state. The two
one-line changes that path did keep (`max` on its generated input,
`markHeightOver` in its handler) cost nothing and keep it consistent the day
somebody revives it. **Deleting it is its own change and nobody asked.**

**Nothing to run in the database.** `audit_height_records.sample_1..3` are
plain numeric columns and no stored row is rewritten.

`tests/a_height_cannot_be_more_than_250.cjs` is 21 checks and **14 fail on
the previous build**, the headline one in the office's own terms: *a sample of
1100 writes nothing → got ["audit_height_records:insert"]*. **Its CONTROL is
what makes the rest mean anything**: a save refused for a missing plot or a
missing photo also writes nothing, so each refusal is driven beside a GOOD
record that must go in — the first run of this file passed its refusal checks
over a form that was simply never fillable, because `openAddForm` had not been
called and the plot dropdown was empty.

The audit module is a machine-written MIRROR as well (see above), so the six
changed `?v=` numbers and `audit_sw.js`'s `VER` moved with it.

## A stock adjustment counts once it is APPROVED, and that was tried the other way

The approval step was taken out and put back inside one afternoon, and the
reason it came back is worth more than the rule itself.

Taking it out looked right: the person keying the correction is the person who
went and counted, so holding their answer behind a second signature only meant
a report known to be wrong went on being shown as right. All four readers
dropped the gate together — `syncAdjustmentBars` and `paintT3Adjustments` in
`operation_batch_detail.html`, `shared/shared_plot_movement.js` (the piece-rate
quantity), and `operation_reports.html` three times over.

Then the check that went with it came back: **206 of the ledger's 218
adjustments have no approval at all**, and between them they come to
**−196,777 seedlings**. They had been inert for as long as the gate stood.
Dropping it moved the Movement Report, Life of Seedlings and the piece-rate
quantity by that much, in one afternoon, with nothing on any screen saying so.
The office's answer, once they could see the size of it, was to put the gate
back.

So: **a figure moves when somebody approves it.** Four readers, one rule, and
they have to stay in step — a gate left out of one of them makes that reader
the only place in the system where an unapproved figure counts.

Two things from the attempt are worth keeping in mind before anyone tries
again:

- **The check is what made it decidable.** The rule change took an hour; the
  question "what does this actually move" took one query, and the answer
  reversed the decision. Hand over the check with the change, every time.
- **206 rows carry no `Report:` either**, and for an hour that was read as
  "not an adjustment anybody raised" and used to gate them. It is not true —
  the office confirmed them as real corrections. A `Stock_Calibration` row is
  an adjustment because of what it IS, not because of how its remark is
  worded. The label decides WHERE a figure lands on the batch tabs
  (`ADJUST_APPLIES_TO`), never whether it is real. Do not gate on it.

`shared/CHECK_adjustments_waiting_for_approval.sql` is the query that answered
it, and `shared/CHECK_what_wrote_these_adjustments.sql` groups those rows by
the wording of their remark.

## Naming the tray on a Transplanting adjustment says WHERE the seedlings are

Two corrections wear the same name. Both say the plot does not hold what the
transplant record claims; they differ in where the seedlings are NOW, and
only the person raising it knows:

- **It names a tray** — the count of what LEFT the tray was wrong. The batch
  still has them. The allocation BASE does not move; what is standing in the
  main plots does, and Pending closes by that much.
- **It names no tray** — they reached the plot and then went: stolen, dead,
  miscounted on the ground. The base moves too, both sides drop by the same
  amount, and Pending is unchanged. That is the batch 234 / 242 rule from
  before and it is still right.

`calcTransplanting` splits them: `plotLossT3` is all of them and goes on
`mainStanding`, `trayLossT3` is the tray-named subset, and only
`goneLossT3 = plotLossT3 − trayLossT3` reaches `allocBase`. The old sum put
every adjustment on BOTH sides, so a tray-named one cancelled itself out.

Batch 234 is what that looked like: Pending read **6** with a **+6**
adjustment sitting on the same screen. Six more had gone out of the tray than
the row said, the base carried the +6 as well, and the tab went on looking
for six seedlings that were already standing in the plot — so its ring could
never leave 99% and the stage could never be ticked off.

**`ADJUST_APPLIES_TO` does not change.** The 2nd and 3rd Culling still take
every Transplanting adjustment, tray-named or not: both are measuring what is
standing in the plot, and six more that arrived are six more to cull.

**And the form now says this out loud** (`_t7TrayTableHtml`), because naming a
tray stopped being record-keeping and started changing a figure. A rule
nobody is told about is a rule somebody trips over — and the tray column
became optional on the same day, so both answers are one click apart.

`tests/tray_named_adjustment_closes_pending.cjs` drives 234's own figures
through the real page: ten of its assertions fail on the previous code.

## The papan tanda is the report row, drawn

The board that gets nailed up at the plot when the seedlings arrive. The
office was making these by hand, one per plot, off the Transplanting Report
on the screen beside them — so it is drawn FROM that row, and **the figure
on the board is the figure on the report by construction**.

**ONE BOARD PER ROW, which is one per plot.** That is the whole reason it
lives on the report and not on the ledger: batch 270's B4 took **1,931 out
of P32 and 378 out of P33** on the same day, and the board says **2,309**,
because what goes up at the plot is how many are standing in it. The report
already merges a plot's rows for that day; this follows that rather than
adding a second rule.

Every field is the Batch Report's own answer. The one worth naming is
**TARIKH TANAM**: it is the batch's `Seeds_Received` **`transaction_date`**,
which is exactly what the Batch Record list shows as Planted Date — the date
keyed on Tab 1, never the row's insert time. Newest reception row wins, the
same rule the Seeds In form and the batch list already follow, because a
batch is meant to have one and some have ninety-five.

Three things about drawing it, each of which went wrong first:

- **The font has to be loaded before the first stroke.** A canvas asked for
  a font it does not have yet does not wait — it draws the fallback, and the
  board comes out in Times, which nobody would notice until it was on a post
  in a field. `document.fonts.load` is awaited for every weight used, and
  the test asks about the ORDER (nothing drawn while a load is pending)
  rather than about the glyphs, because a harness with no network for Google
  Fonts would otherwise only prove the sandbox has no Outfit.
- **The logo used to leave the fill white.** `_ptLogo` painted its own text,
  so ink set before it drew a white board on white. It is an image now and
  does not, and the ink is still set AFTER it, because the ink belongs with
  the type it is for.
- **A long name is shrunk, never wrapped or clipped.** The board is read
  from a distance and the end of a breed name is the part that tells two
  breeds apart. The PLOT line shrinks too, so a transfer plot does not run
  under the mark.
- **ONE WEIGHT for the whole block, and ONE CASE.** The breed was set at
  Outfit 700 where everything beside it was 900, and in its own mixed case
  where every other field — the dates included — is upper. At that size
  that does not read as one typeface in two weights, it reads as two fonts,
  which is exactly what the office saw and said. The test asks it of the
  weights the board asks for AND of the font on every stroke, because a
  weight drawn in without being preloaded is the same mistake twice. The
  ROW keeps the real spelling; it is only the board that shouts.

**The mark is the office's own file, and it is INLINED.** It was a drawn
imitation at first, for the reason below; the office then handed over the
real logo. The board carries **MJM NURSERY**, which is not the MJM GROUP
tile that was on it for a day — same house, different mark, and the office
asked for it the way they ask for everything here, by handing over a board
with it on. `shared/mjm_nursery_logo.png` is the canonical copy and
`_PT_LOGO_SRC` in the page is that file byte for byte as a data URI —
`tests/papan_tanda.cjs` decodes the one and compares it against the other,
so two copies of an image cannot quietly become two different images.
`shared/mjm_logo.png` is still there and is the GROUP mark; nothing draws
it now.

Inlining keeps every property the drawn mark had, which is why it is not
simply fetched: **no fetch, so nothing to 404** at the moment somebody
presses the button; no cross-origin, so the canvas is not tainted and
`toBlob` still works; and nothing to go stale in a cache.

**The nursery file is TRIMMED to the mark**, so the board draws the whole
of it and there is no crop. The GROUP tile needed one — it was a square
with a broad flat margin of green, and `_PT_LOGO_CROP` trimmed it in
fractions of the file. What survives that is the rule underneath it: **ONE
width is given and the height comes off the IMAGE**, so the mark cannot be
stretched, and the test compares the shape on the canvas against the
shape of the file rather than carrying a number that would go stale the
day the logo is re-exported.

**The nursery mark was lifted out of the board the office drew**, because
that is the only copy of it there has been — cropped to its own ink at
598 × 315, which is exactly the size the board draws it, so there is no
resolution to spare. Ask for the original file before anything wants it
bigger.

**And the office drew the board, so its numbers are the specification.**
The margins, the type sizes, where each line sits and where the mark goes
were measured off the board they handed over and are named constants at
the top of `_ptDraw`. `_PT_LINE_STEP` is the one the office asked for by
name: it used to be worked out from whatever room was left under the logo,
so a change to the mark quietly changed the spacing of the lines. The test
reads all of it back off the canvas — the rule lands on the pixel, the
mark within four (its outermost row is an antialiased serif edge that is
no longer either office green, so a colour test finds the box just inside
the one `drawImage` was given), and the line spacing within four because
the top of a type band carries a little of the font's own business (BATCH
sets digits where TARIKH sets capitals).

**THE LABELS ARE THE OFFICE'S OWN, spaces included.** They are not spaced
evenly and the colons do not line up — `BATCH    :` and `TARIKH TANAM  :`
are padded and `JENAMA:` is not — and that is how the board they drew
reads. A sign that is one word different from the one the office nails up
is a sign somebody has to ask about, so the strings are copied and not
tidied. **PLOT carries no colon** and **JUMLAH TANAM carries no POKOK**;
both were there and both went.

`tests/papan_tanda.cjs` drives the real page and batch 270's own figures,
down to the pixels on the canvas and the download that comes out of it.

**And the same board goes up three months earlier, off the Seed In
Report.** A pre-nursery tray stands for three months with nothing on it
saying what is in it, so the office asked for one when the seeds go IN.
It is the SAME drawing — `_ptDraw`, one board, two reports — because two
boards on two posts in one nursery that do not look alike are two boards
somebody has to compare. One board per TRAY per DAY, off the `Planted`
log, merged the way the transplant board merges a plot's rows for a day.

The one field that differs is **TARIKH PINDAH, which is a MONTH**. The
transplant board knows the day the seedlings moved because it is drawn
after they did; the seed board does not, so a date there would be a
promise the board cannot keep. It reads **DEC 2026** — short, because
every line is set as large as it will go and a month spelled out shrinks
the line it is on.

**Three months is not a rule this report invents.**
`audit/audit_papan_script.js` has drawn the auditor's papan tanda off
planted-plus-three since it was written, shown as a month and a year, and
the sign in the field reads that way. A second rule here would be two
answers on two boards a few metres apart. `_PT_PN_MONTHS` is this file's
copy, and it works in LOCAL time for the same reason the audit one does —
`new Date('YYYY-MM-DD')` parses as UTC midnight and drifts a day, which on
the 1st of a month moves the ANSWER by a whole month.

**And it is the MONTH plus three, never the DAY plus three months** —
which is three months in twelve, not pedantry. Adding months to a DATE
overflows when the month it lands in is shorter: 30 November plus three is
30 February, which JavaScript rolls into 2 March, so a tray sown on the
30th had a board reading MAR over seedlings due out in FEBRUARY. 31 January
read MAY for April and 31 March read JUL for June. The office said it in
the words that avoid all of it — *"the seed planted month + 3 months"* — so
`_ptMonthPlus` reads the year and the month off the date and leaves the day
out of it, and the first of a month cannot overflow. All three days are in
the test.

`_ptSeedRows` is kept apart from `_ptRows` on purpose: a board drawn off
whichever list was filled last is how the Transplanting Report comes to
hand out seed boards. `tests/papan_tanam_seed_in.cjs` holds it with the
office's own 277 / P1 / 2,560 / 29 Sep → DEC 2026, the October tray that
crosses the year end, and a batch received and not yet sown, which is
offered no button at all rather than one that answers nothing.

## An amendment is dated by the amendment, and it lands in the TOTAL

The Transplanting Report lists one line per transplant record. An approved
Stock Calibration against that report used to reach it only as a **dotted
underline on the row of the plot it corrected** — hoverable, and worth
nothing to the figure on screen.

Two things were wrong with that, and the second is the one worth keeping.

**A mark is not a figure.** Nobody hovers; the number on screen is the number
that gets written down.

**And it was dated by the wrong event.** The mark sat on the TRANSPLANT row,
so it lived in the month the seedlings went out. Batch 225 went out in March
and was amended in **December**, and a December range therefore showed one
record of 6,362 and no sign of the amendment at all — while the office
knew December had moved by 1. **The correction happened in December whatever
month the seedlings went out in**, so an amendment belongs to the range that
covers the CALIBRATION date, never the transplant date.

Where it lands was decided after two wrong answers, and both are instructive:

- **Added into the row** — then the row no longer says what was keyed on
  the day, and a record that reads differently from the paper it was keyed
  off is not a record.
- **A line of its own** — then an amendment looks like a transplant, and
  the record count on a report headed "1 RECORD" starts counting corrections.

So: **the rows are untouched, and the amendment goes into the TOTAL** —
the one figure on the page that claims to be how many went out. Where the
total carries one it is **dotted**, and the hover names the calibration date,
the batch, the plot and the amount of each. A total that is more than the rows
above it add up to is exactly the kind of figure that has to say why.

Two things fall out of it:

- **The same filters apply.** An amendment on a UNN 1 plot is out of a UNN 2
  report, and one of nought is not shown at all.
- **A range with an amendment and no transplant still prints a Total.** Only
  the rows were empty; the month really did move.

`tests/transplanting_report_qty.cjs` holds all of it, both office figures
included, and drives the real build rather than a copy.

`shared/CHECK_transplanting_report_qty.sql` names any amendment whose `Plot:`
text matches no transplant row — the report compares that text against
the plot on the transplant row **letter for letter**, with none of the key
normalising used everywhere else, so a stray space is enough to make an
approved amendment invisible. It was 0 of 8 the day this was written.

## Transplanting is not over-allocated by exactly its own adjustment

The other side of the same coin, and it reads worse on screen because the
engine says ERROR.

A report that balanced to the seedling BEFORE a tray-named adjustment reads
Over Allocated by exactly that adjustment after it, because the adjustment
moves what is standing in the plot and deliberately leaves the batch total
alone. Batch 225: 9,658 into its main plot, 815 first-culled, a base of
10,473 — and a **+1** on N19, "found 1 more seedling when processing the 2nd
culling", keyed against the tray it came out of. **Over Allocated by 1, ring
stuck at 99%**, with the +1 sitting in the Adjustment column of the same
screen. The one figure that accounted for the difference was the one being
called an error.

`rawPending` is the sum LESS the tray-named net, so **`rawPending ===
−trayLossT3` is the same statement as "it balances on its own figures"** —
there is nothing to compare, the test falls out of the arithmetic.
`calcTransplanting` floats a note when it holds, the match box reads
Satisfied, and `updateTransplantCompletion` takes `explained` so the ring may
reach 100 (the drone-map condition is untouched — a missing map still holds
it at 99 unless HQ has signed).

Exactly, never nearly, for the reason below. And a difference that is NOT the
adjustment still reads as an error: 51 out with a +1 adjustment is an
over-allocation of 51.

`tests/over_allocated_by_the_adjustment.cjs` holds it, including that the
same +1 naming NO tray needs no note at all — that one moves both sides of
the sum and the allocation never stopped balancing.

## 1st Culling is not wrong when Transplanting was adjusted after it

A plot can be over-allocated: the transplant record counts 1,053 into U3 and
only 1,000 went in. A Transplanting adjustment of −53 settles Transplanting.
**1st Culling does not settle, and must not** — a 1st culling happens in the
TRAY, before any of these seedlings go out, so taking the plot's loss off it
as well subtracts one loss twice. That is `ADJUST_APPLIES_TO`, and it is
right.

What it leaves is a report whose arithmetic is correct and whose status line
reads "Over Allocated by 53" for ever: the ring never fills, no tick can be
given, and a stage that can never be finished is one people stop looking at.

So where the difference is **EXACTLY** the batch's Transplanting adjustments,
`calcCulling` floats a note saying so and `updateCullCompletion` lets the ring
reach 100. Exactly, never nearly: a near-match is a coincidence, and a note
that guessed at one would teach people to wave real mistakes through — the
same reason the drone-map panel demanded an exact match.

`tests/cull1_explained_by_transplanting.cjs` holds both halves, including that
a difference which is NOT the adjustment still reads as over-allocated.

## Only verified data is counted, and it is counted LINE BY LINE

The office has narrowed this rule three times, and the third is the one the
code now obeys:

1. *"make it only verified data will float to life of seedling"* — an
   unverified figure came off the report.
2. *"no need to show which item not yet verify"* — the row stopped carrying
   a label saying which stage it was waiting on.
3. *"it is only calculate what data is verified first ... just show the
   number which verified until new data verified then update the report
   there."*

**The third is the first, asked one level down.** It used to be asked of a
whole STAGE, so one unsigned row took the whole column away and everything
derived from it with it: a Balance could not be read at all until the 3rd
Culling tab was signed, which is what the office was looking at when they
asked for it to be calculated. Asked of the LINE, a tab signed four rows out
of five shows those four, and the fifth joins the figure the day somebody
signs it.

So `_losLineSigned` is the one test, and the FIGURES are built out of the
lines it says yes to — inside `_losBuildAllRows`, not in the cells. Five
things fall out of that, and the last is what it costs:

- **Every derived figure is right by construction.** Variance, Total Culled,
  the Balance and both splits are arithmetic over figures that are already
  verified-only, so none of them has to know this rule exists. That is the
  whole reason the test lives in the builder.
- **Nothing is a dash any more.** A stage nobody has signed is nought. The
  dash existed to say "nobody has signed this" when the figure was withheld;
  nothing is withheld now, and what the cell says instead is in its hover —
  which stage is outstanding, how many rows, and what signing them would
  add.
- **The TOTAL is the plain sum of the rows.** It used to leave rows out to
  match a column of dashes; there are no dashes, so it agrees with the
  column above it line for line. The foot still says which totals are
  waiting on rows, because a reader needs to know which way a figure is
  going to move.
- **The record lists are untouched.** Every line is still in the drilldown,
  signed or not — that is what somebody needs in order to go and sign the
  rest off.
- **What it costs: a VARIANCE whose seed in is signed and whose planting is
  not reads as minus the whole delivery**, because Actual Planted is
  genuinely nought so far as anybody has signed. That was the argument for
  the dash, and the office chose this with it in front of them. Batch 097 in
  `tests/los_only_verified_links.cjs` pins it so nobody is surprised by it
  twice.

**The tally that explains a figure is built with the same call.** Two copies
of the test would be a figure disagreeing with the note underneath it.

**Only Life of Seedlings asks for it** — `_losBuildAllRows(asAt, {
verifiedOnly: true })`. The Seed In Report shares that builder and reads the
ledger as keyed: what arrived from the supplier is a different question.

And it still **fails OPEN**: if neither sign-off table can be read, every
line counts and the report says it could not tell.

`shared/CHECK_only_verified_floats.sql` is the size of it — every batch whose
figures move, what is signed of its transplanting and its 3rd culling, and
the Balance on the ledger against the Balance on the signed lines. Hand it
over with any change here: the question that decides whether a rule like this
is right is "what does it actually move", and that is the only thing that
answers it.

## An unverified figure does NOT float, and it is a dash and never a nought

Life of Seedlings is seventeen columns of live sums of the batch ledger, and
the ledger is filled in BEFORE anybody checks it. A figure keyed this morning
and one signed off last week looked exactly alike.

That was first fixed by SHOWING the unverified figure with a ⧗ beside it and
counting it in the totals, on the argument that hiding it leaves the report
answering a question nobody asked. **The office overruled that**, and batch
246 is why: its 3rd Culling tab read **0 of 4 Done** with every Culled Qty
box empty, and the report was showing **10,142 third culled** and a Balance
of **minus 7,659** off the back of it. *"If the batch report not yet filled
in the data, dont float the data to life of seedling"*, then *"make it only
verified data will float to life of seedling."* They are the ones who
reconcile against it; that is their call to make.

**What was right about the old rule is still right, and it is why a withheld
figure is a DASH.** Zeroing an unverified stage is a wrong number wearing a
right number's clothes — a batch with Seed Received in and Actual Planted
silently at nought reports a Variance of minus the whole delivery. So the
cell reads **—**, which is "nobody has signed this" and cannot be mistaken
for a count.

Five things follow, and each is a way this goes quietly wrong:

- **A DERIVED figure is withheld whenever ANY part of it is**, rather than
  being computed from the parts that survived. That is the same trap one
  level up. It falls out of each figure carrying every group it is made of —
  `LOS_BALANCE_GROUPS`, `LOS_CULLTOTAL_GROUPS` and the rest.
- **A withheld figure is OUT of its column total.** A column of dashes
  adding up to a number is the one shape of wrong that cannot be spotted:
  the total looks fine and no row disagrees with it. `LOS_GROUPS_OF_FIELD`
  is what the reducer asks, and it is the same answer `LOS_GROUPS_OF_KIND`
  gives per column — a field missing from it totals figures the rows are not
  showing.
- **The foot says which columns are short, and by how many rows.** "3
  batches are unverified" does not tell a reader which TOTAL is light, since
  a batch can be signed on its seed in and waiting on its 3rd culling.
- **A stage with no lines at all is not withheld.** There is nothing to
  verify about a stage a batch has not reached, so a true nought reads 0. A
  nought on an unsigned tab is still withheld, because "0 damaged" and "0 so
  far as anybody has keyed" are different claims.
- **It still fails OPEN.** If the sign-off tables cannot be READ, nothing is
  withheld and the report says so. A check that cannot run must not empty a
  report — same reason access fails open.

**Everything above is the history of this rule, not its current shape** —
see the section above it. The withholding was per STAGE and left a dash; it
is per LINE now and leaves a figure. What is still exactly true of it is the
reason it exists, the fail-open, the column-not-tab unit, the two routes a
sign-off comes by, and that a derived figure is only as checked as its
parts.

**The ROW does not say which stage it is waiting on.** A line under the
batch name read "⧗ 2nd culling, 3rd culling unverified", on the argument
that the markers scattered across a row are lost if a reader has to collect
them by eye. The office asked for it to go — *"no need to show which item
not yet verify, as long as it is not verify, then the data wont appear here,
while verified, then it will show here based on the date."* And they are
right: once an unverified figure stopped being shown and became a dash, the
table was already saying it, in the one column it applies to, which is more
than a line could say in the space it had. What stays is everything that
answers a question a dash in a row CANNOT: the note above the table (is
anything missing at all), the column-by-column note in the foot (which total
is light), and the verification filter (a question somebody asks on
purpose). `verStages` / `verPending` are still computed for those three.

Three things to know before touching `LOS_GROUP_OF_TYPE` in
`operation/operation_reports.html`:

- **The unit is the COLUMN, not the tab.** 3rd Culling and Transfer are both
  signed on Tab 6; Transplant Qty (both halves of its split) and premium
  care are figures on Tab 3, and 1st Culled is Tab 4. A tally kept per tab
  withholds figures somebody HAS signed. `LOS_STAGE_OF_GROUP` is the
  column→tab map that keeps the two apart.
- **A sign-off comes two ways** and either counts: one signature over a whole
  tab in `operation_batch_verifications`, or — on a tab verified row by row —
  a `Row_Verification` log per row, keyed `<stage>::<rowKey>`. The rowKey
  starts with the plot and only that part is matched, except a transfer card,
  which keeps its `|transfer`. `rowsAllSigned()` in
  `operation_batch_detail.html` draws the tab's tick by the same rule and
  `CHECK_which_batches_completed.sql` asks it of the record. Change one,
  change all three.
- **PART verified is not verified.** One of two transplant rows signed means
  the figure includes an unsigned row, so it is withheld like any other.

The As At date cuts the LINES off and never the signatures: a line dated
after it is in no figure on screen, while "has anybody checked this" is a
question about now.

`shared/CHECK_what_life_of_seedlings_holds_back.sql` is the size of it —
every batch with anything unsigned, which stages, and how many of each
stage's rows are signed. Hand it over with any change to this rule: the
figure that decides whether a rule like this is right is "what does it
actually move", and that is the only thing that answers it.

**The Status and Nursery filters still read the REAL figures**, not the
withheld ones. Whether a batch is standing in the main nursery is a question
about the batch, not about the paperwork, and a batch that vanished off
every filter the day somebody forgot to sign a tab would be a worse report
than the one this replaced. Completed is not a figure of this report's at
all any more — see the section on the one completion rule.

## The only thing that asked "can this login save" was the save

Twice in one week an auditor filled in a day of work and found out
afterwards that the database would not take it. The first time the audit
tables were gated on a module check the app had stopped asking for; the
second the sweep that empties the queue stalled on a photo. Both are
fixed. **Neither was found by the system** — both were found by an
auditor, days later, with seventy finished audits stranded on a phone and
nothing in the office saying a word.

That is the part that would have come back. A permission is checked at the
moment of the save, which is the moment AFTER the work, and a phone with
no answer looks exactly like a phone with a yes.

So the phone asks at sign in. `public.audit_can_i_save()`
(`shared/RUN_ME_audit_save_check.sql`) answers per table, and
`checkCanSave()` puts a red bar up before the first form is opened:
*"This login cannot save maintenance audits — tell the office BEFORE you
start."*

Four things in it:

- **It reads the REAL policy out of `pg_policy` rather than keeping a
  second copy of the rule.** A hand-written mirror of a policy is a thing
  that drifts, and the drift is invisible until somebody trusts it.
  Permissive policies are OR-ed and restrictive ones AND-ed, the way
  Postgres does it, and the GRANT and the table being there are asked
  separately — all three have failed on their own here, and the answer
  says which.
- **It was proved against a real insert, not against itself.** The scratch
  Postgres runs every login against every table twice — once through the
  function, once by actually inserting and rolling back — and compares.
  It agrees on all eighteen pairs on a healthy database, with a grant
  revoked, with a policy dropped, and with the module gate that caused the
  original incident put back.
- **It fails OPEN.** No answer is the function not being installed, or no
  signal, or a timeout — never a refusal. A check that cannot run must not
  take the module away from somebody who was working fine a minute ago,
  and it must not clear a warning it cannot disprove either. Only an
  explicit `ok=false` from the database raises the bar.
- **Its own check does not ask as the owner.** The SQL Editor runs as the
  database owner with no login attached, so every policy that asks who you
  are answers no — six red lines on a database where every auditor is
  fine. Row 1 asks as each auditor in turn and rows 3 onward count the
  logins per table. The file beside this one had already made that mistake
  once, reading "7 of 6 -- NOT OK" on a healthy database.

Diagnostics section 7 shows the same answer per table, and the red bar
taps through to it.

### And a proof of ONE table is not a proof

It came back. The phone now reads

    Not allowed to save to audit_plot_audits. Your login lacks database
    permission (RLS)

and `RUN_ME_auditor_can_save.sql` — the file written to settle exactly
this — answers **six green lines while it is happening**. Its proof ends by
inserting a row as each auditor and rolling it back, which is the right
idea; it inserts into ONE table, `audit_maintenance_audits`, the one that
was broken the day it was written. Reproduced on the scratch Postgres with
Plot Condition refusing every save, it prints *auditors who could actually
save just now: 4 of 4 -- OK*.

**A probe is only a proof of the table it probes.** That is the same
mistake the file itself was written to correct, moved one table along:
*"a previous file reported four green lines over a database that refused
every save."* `shared/RUN_ME_audit_save_every_table.sql` probes **all five
writable audit tables, as every non-customer account**, and a failure names
the auditor, the table and the SQLSTATE.

Two things bring this back, and neither is visible to a check of the
policies:

- **An auditor who signed up after the last repair.** The gate reads
  `shared_profiles`, so an account with no row there fails it — there is
  nothing to read. Backfilling is a repair of today and the fault returns
  the next time somebody is hired. The **signup trigger** is what closes
  it, so section 1 installs `on_auth_user_created` rather than only filling
  the gap it left.
- **A policy added by hand in the dashboard.** A RESTRICTIVE one narrows
  what every other policy allows, so one of them refuses every auditor
  whatever else is right. The old file drops a LIST OF NAMES IT KNOWS,
  which is how one survives every repair. The new one drops every policy on
  these tables that is not one of the four this system owns — and **names
  what it dropped** in the result, because a repair that quietly removes
  somebody's decision is a worse thing than the fault.

**And a fault no policy check can see at all** is a column added NOT NULL
that no form writes: 23502, every save refused, every gate correct. Only a
real insert finds it, which is the whole argument for probing rather than
inspecting.

One more thing, found while testing: the old file's last query names
`storage.buckets` inside a `CASE`, and a database without the storage
schema fails to **parse** it however well the branch is guarded. The answer
is worked out in a `DO` block into a session setting instead, so the final
query names no table that might not be there.

### The first version of the new file then did it a third time

It ran on the real database and printed

    9 | saves that went through just now: 196 of 245 -- OK

**196 of 245 is not OK.** Forty-nine saves — one table for every one of the
forty-nine accounts — were refused, and the row said OK, which is the exact
fault two files in a row have now been written to correct.

Two bugs, and the second is the one that matters:

- **A NULL wipes the line you are building up.** `shared_profiles.email` can
  be empty, concatenating NULL gives NULL, and `set_config(name, NULL,
  false)` BLANKS the setting. So the one account with no email erased every
  reason collected before it. Every piece of a `set_config` line is
  `COALESCE`d now, and an account with no email is named by its id.
- **OK was decided on whether a REASON had been collected**, not on the
  count. So wiping the reasons turned a failure into a pass. **OK is `pass =
  total` and nothing else.** A count that does not add up is the fault,
  whether or not anything managed to say why — and there is a per-table
  tally beside it, so the table that refuses is named even when the reasons
  are too long to print.

**And dropping every policy that is not ours was over-reach.** It took out
`nops_read_audit_verdicts`, which `RUN_ME_audit_column.sql` creates on
purpose so the Work Maintenance page can read the verdicts. A PERMISSIVE
policy cannot refuse anything — it is somebody opening a door — so only a
**RESTRICTIVE** one is dropped now, and the permissive ones are named and
LEFT ALONE. The file also puts `nops_read_audit_verdicts` back, so a run of
it cannot take that door away again.

### What it was, in the end — and a probe can accuse the wrong party

The second run answered it. `audit_plot_audits` read **49 of 49**: the
RESTRICTIVE policy the first run dropped was the whole of the fault the
phone was showing, and Plot Condition has saved ever since.

What was left read `audit_batches 0/49`, *23502 null value in column
`batch_id`* — and **that one was the probe being wrong, not the database.**
`audit_batches` takes a `batch_id` (`BTH-nursery-batch-plot`), the Papan
form writes it on both of its insert paths, and the probe row here did not,
because its column list was copied off the tail of that object literal
rather than the whole of it.

**A probe short of a column the FORM supplies accuses the database of the
probe's own mistake** — and it does it in a row headed NOT OK, which is
exactly how a real fault reads. So the result now carries **the columns
that MUST be filled** on every table it probes, read out of
`information_schema`: a 23502 names one of those, and that row is how you
tell "a column no form writes" from "a column this file forgot".

## An outbox is half of recording with no line. The LIST is the other half.

The queue has always worked: an audit saved with no signal goes into
IndexedDB and is sent when the line comes back. What nobody checked is
whether there is anything on screen to record AGAINST.

Plot Condition, Seedling Height and Papan Tanda each keep the PROCESSED
list in localStorage and serve it when `navigator.onLine` is false, so
with no signal the auditor still sees yesterday's plots and can work.
**Maintenance had none of that.** Its `loadAll` fires three reads and the
middle one, `audit_maintenance_audits`, carries no `.catch`, so one
failure throws past the whole function: `tasks` is never set,
`renderLists` never runs, and the screen reads "Failed to load" over an
empty list. With no line that is every single time. The auditor is
standing in the plot with the work in front of them and the app has
nothing to offer — and the outbox underneath it, working perfectly, has
nothing to put in it.

So Maintenance now carries `_saveOfflineCache` / `_loadOfflineCache` and
the same offline short-circuit, copied from `audit_script.js` rather than
invented: **Plot Condition is the one to copy, it is the steadiest of the
four.** Two things about the shape:

- **Cache the PROCESSED state**, the same shape the renderer already
  reads. Caching raw rows means re-deriving the plot placement on restore,
  which is a second copy of the rule and a second thing to get wrong.
- **A failed load WITH a line falls back to the cache too.** A flaky
  tower or a refusal used to leave the same empty screen as no signal at
  all. Yesterday's list is a better answer than nothing, and the toast
  says which day it is from, so nobody mistakes it for live.

`tests/every_audit_records_with_no_line.cjs` holds all four modules to the
three things the office actually asked for — it can record the work, it
can record with no line, it syncs when the line comes back — and reads the
SHIPPED files, because the whole fault was one of four drifting out of
step with the others and nothing saying so.

## A sweep with no timeout is a queue that stops for ever

Seventy finished maintenance audits sat on an auditor phone. The first round
was real: the audit tables were gated on a module check the app had stopped
asking for, so the database refused every row. That was repaired and PROVED —
the repair ends by inserting as each auditor and rolling it back, and it came
back 46 of 46.

The phone still would not empty. The banner read **69 pending (1 stuck)** and
did not move while it was watched, and the Sync pill said the last clean
sweep had been a minute earlier. Those two facts together say it: the sweep
is not FAILING, it is not FINISHING.

`smartSave` had always wrapped its photo upload and its insert in a timeout.
`syncNow` wrapped NEITHER. One stalled upload on a nursery signal held the
for-loop on item one for ever; `_syncing` stayed true, so the 30-second timer
and every tap after it answered "already syncing" and did nothing, and a
reload started the same stall again. The tell is in the data and nowhere else:
**none of the sixty-nine had been retried even once**, which is why none of
them had reached the five-try park.

Four rules, each the shape of a way a queue wedges:

- **Every call inside a sweep gets a timeout.** A call that never answers must
  end that ITEM, not the sweep. The item retries next time; the sweep carries
  on to the sixty-eight behind it.
- **The in-flight flag is released in a `finally`,** and a flag older than any
  sweep can be is taken over. Without the takeover, a phone holding the
  previous version of the file stays frozen until somebody clears site data —
  nothing on the phone can clear a flag set by code that never came back.
  Taking over is safe because an item is marked done only after the server has
  taken it, and a second insert of a row already there comes back 23505, which
  the loop already retires quietly.
- **A photo url is written into the QUEUE ROW the moment it exists,** before
  the photo is deleted from the phone and before the insert that may still
  refuse. It used to live only in a local variable: upload succeeded, photo
  deleted, insert refused, and the row went back to the queue still saying
  `__IMG__`. The next sweep found no photo, read null, and saved the audit
  photo-less — on a form that makes the photo compulsory.
- **A count that does not move is, on a phone, the same thing as a stop.**
  Sixty-nine audits with a photo each is minutes of work, so the badge counts
  "Sending 12 of 69" through the sweep. The previous version refreshed the
  badge once at each end and said the same number for the whole of it.

And the instrument, which matters more than any of them. The only thing on
screen about those seventy audits was a number in a green bar, so the question
"refused, or waiting, or going up right now and slow?" could only be answered
by sending a video of a number not moving. **`audit/audit_diagnostics.html`
now reads the outbox straight out of IndexedDB** — how many wait, how many the
server refused and the reason against each, which table, how old the oldest
is, and how many tries the waiting ones have had. All on nought is the
signature of a sweep that is not finishing, and the verdict says so in those
words. It reads with plain `indexedDB`, never through
`audit_dexie_offline.js`, for the same reason as the rest of that page: it has
to answer when the file it is reporting on is the broken one. Nothing had ever
linked to it, so the Administration row on `audit_admin.html` does, and the
stuck-badge dialog offers it before it offers the delete.

`tests/sync_cannot_wedge.cjs` holds all of it, through the real file in a real
browser — six of its checks fail on the previous code.

The audit module also joined `npayroll/` in carrying the three no-cache metas,
because this was the second fix in a week that had to actually reach a phone.
That is the condition the rule names: a module somebody wants current, not the
whole site.

### A TIMEOUT IS NOT A REFUSAL, and one press wrote seven audits

The office opened U03 on 04 Nov and found the same maintenance audit
listed over and over — same plot, same day, same task, same result, the
same remark — and handed over the seven photo files behind the copies:

    audit_maintenance_audits_photo_url_1793750892246_…jpeg
    audit_maintenance_audits_photo_url_1793750950196_…jpeg
    … about a minute apart

**A DIFFERENT FILE EACH TIME IS THE WHOLE DIAGNOSIS, and it is what ruled
out the obvious suspect.** A record the sweep sends again carries the link
it uploaded the first time — `_rememberPhotoUrl` writes it into the queue
row before the photo leaves the phone, which is the rule one section up —
so sweep retries share ONE file. Seven files means seven uploads, which
means the picture was uploaded and then uploaded again.

It was, and the fault is two lines long. `smartSave`'s online path copies
the payload into `clean` and uploads each photo INTO THAT COPY. **`clean`
was declared inside the `try`**, so when the insert failed the catch fell
through to the offline branch carrying `payload` — the original, still
holding the photo as a `data:` URL. The queued copy therefore uploaded the
same picture a second time under a new name.

**And the insert that "failed" had very often not failed at all.** It is
wrapped in an eight-second cap, and a nursery signal takes longer than
that while the row still lands. So one press wrote **two rows and two
files**, and the auditor was told *"Saved offline — will sync later"* over
a record that was already in the table.

**NOTHING IN ANY OF THESE TABLES HAS EVER BEEN UNIQUE**, which is the half
that let it run to seven. `syncNow` has retired a **23505** as *"already
present"* since the day it was written — that path had simply never had
anything to fire on. `audit_id` looks like the key and is not: it is the
number of audits the phone can see plus one, so two auditors saving at the
same moment both answer the same, and a unique index on it would refuse
the second person their work. `audit_script.js` says so in its own
comment.

So **`client_uid`** is the stamp — one id per press of Save, carried on
every retry of that press, with a partial unique index behind it
(`shared/RUN_ME_one_audit_per_save.sql`, on all four tables `smartSave`
writes). The repeat now comes back 23505 and the sweep retires it quietly.
Four things in it:

- **The column is ASKED ABOUT, once per table per session.** Naming a
  column a table has not got is not an empty cell in PostgREST, it is the
  whole insert refused — which on this screen is an auditor standing in a
  plot being told the save failed.
- **ONLY A REFUSAL THAT NAMES THE COLUMN IS AN ANSWER.** No signal, a
  policy, a dropped connection: none of those is the column being absent,
  and caching one as that would switch the guard off for the rest of the
  session over a bad moment. Those are not remembered, so the next save
  asks again.
- **An UPDATE is not stamped.** It names the row it changes, so it cannot
  land twice.
- **The index is PARTIAL** (`WHERE client_uid IS NOT NULL`). Every row
  already in these tables has no stamp, and a plain unique index would
  read all of them as one value and refuse the lot. **Nothing is
  backfilled**: a stamp invented by the SQL would be that file claiming
  two old rows were one press, which it cannot know. So the check's
  STAMPED line reads **0 of N on the first run and that is correct** — it
  climbs as phones pick up the new build.

**The index is the half that protects a phone still running the old
build**, and there are always some: the fix in the file reaches a handset
only when it next loads the page, and an outbox can hold a week.

**A PARALLEL SESSION FIXED THE DATABASE HALF THE SAME MORNING**, and the
two were merged rather than one replacing the other.
`shared/RUN_ME_remove_duplicate_audits.sql` removed the copies and put a
unique index on **`task_id`**. That is a STRONGER key than the stamp and
fires first on maintenance, and it was chosen against the real table —
188 disagreeing pairs, with a rule for which verdict survives, which is a
judgement no file written from here could make.

It is also a BLUNTER key: one audit per task **for ever**, so a second
audit of the same task — the **Re-audit** button on the detail screen — is
now refused by the database. That is worth knowing and is the office's
call, not this file's. So: that file owns the maintenance table and this
one does not de-duplicate it, because two repairs for one fault is how
they come to disagree; the stamp still goes on all four tables, since the
other three are written by the same function and were left unguarded, and
so that there is something underneath task_id the day it is reconsidered.

`shared/CHECK_duplicate_audits.sql` is what answers this from the data
rather than from a reading of the code — it names the worst-copied audits,
how far apart the copies landed, and **how many different photo files are
behind them**, which is the line that says which of the two faults you are
looking at: one file is the sweep sending a row again, a file each is this
one. `RUN_ME_one_audit_per_save.sql` then takes the copies off the record,
keeping the earliest of each set, comparing the WHOLE row through
`to_jsonb` less the id, the insert time, the photo and the running number
— so a column added later is compared too. **The photos stay in storage**:
this takes a row off the record, and a blob costs nothing where it sits.
Two audits of one plot on two different days differ on the date and are
both kept.

`tests/one_press_of_save_is_one_audit.cjs` drives the real `smartSave` and
the real `syncNow` in a real browser; **9 of its 15 checks fail on the
previous code**. One thing it had to learn, and it is the same shape as
the fault: **the second upload does not happen inside the save.** The
first version of the headline check counted uploads after `smartSave`
returned and passed on the broken code — the duplicate only appears when
the press is followed through the sweep as well, which is what the office
counted. A check that stops where the function stops passes over the very
thing being fixed.

**What was NOT changed, having no evidence for it:** the Save button has
no in-flight guard, but `#loading-overlay` is `position:fixed; inset:0` at
z-index 9998 while a save runs, so a second tap cannot reach it. Four
copies of that form exist and adding a guard to one of them is the
thinner-copy fault this file is full of. The shared `smartSave` is where
all four meet, and that is where this was fixed.

`audit_dexie_offline.js` is loaded with a `?v=` on **seven** pages, all
bumped together, and `audit_sw.js` precaches those pages so `VER` moved
with them — to `mjm-26110501`.

#### AND THE FILENAME WAS NEVER FIXED, so the stamp only did half the job

The office read the result of the repair and said it in one line: *"it
should queue the original and save the original only no matter how many
tries to upload the data."* They are right, and the fix above stopped
one press short of it in two places.

**THE PHOTO PATH WAS STILL THE CLOCK, TWICE OVER.** Look again at the
files they handed over —

    audit_maintenance_audits_photo_url_1793750892246_1793750892318.jpeg

— and read the two numbers rather than the gap between the files. That
is `Date.now()` called **twice**: once in `uploadPhoto` here, and again
inside `sb.uploadPhoto`, which appended its own. So the path of a photo
**could not help being different on every attempt**, and nothing about
sending the same picture twice could ever be recognised as sending the
same picture twice. The stamp fixed the ROW; the bucket went on
collecting a file per try, and the first fix only reduced the number of
tries rather than making a retry cost nothing.

**AND A SAVE WITH NO SIGNAL WAS NOT STAMPED AT ALL**, which is the
office's own path. The stamp was gated on `navigator.onLine && await
_tableTakesUid(table)` — a read of the database before the phone would
write an id of its own — so an audit keyed in a plot with no bars went
into the outbox carrying nothing, and when the sweep sent it hours later
and the insert timed out while landing, the second arrival was a second
row again. **The id needs no network.** It is made on the phone, and
asking permission to make it was the mistake.

So there is **ONE id per press of Save**, made locally every time, and it
does both halves:

- it is **`client_uid` on the row**, as before;
- it **NAMES THE PHOTO** — `<table>_<field>_<press>` — uploaded with the
  `x-upsert` that header was already sending, so a second upload of that
  press **writes the same object** instead of a new file beside it.

**THAT CLOSES RACES NOBODY HAS ENUMERATED, which is the argument for it
over counting uploads more carefully.** The 15-second cap on the photo
upload is a timeout too: an upload still in flight when it fires may well
have landed, and `clean` may still be holding the raw picture when the
catch queues it. The sweep then sends that picture again — and writes the
same object. The press owning its filename is what makes a race that
cannot be prevented cost nothing.

Five things in it:

- **`exact` on `sb.uploadPhoto` is what says the caller owns the path.**
  Without it the clock is appended, which every caller before the stamp
  relied on to avoid writing over somebody else. Removing the clock
  outright would have been a trap for the next caller.
- **THE WRITE IS WHAT SAYS WHETHER THE COLUMN IS THERE, not a read.** The
  guard was a SELECT of `client_uid` before stamping, and that is the
  wrong question: a read can be refused by a policy while the insert is
  perfectly allowed, and in this module the grant, the policy and the
  table itself have each failed on their own. A read that could not
  answer then left the press unstamped — the one outcome worth avoiding.
  Now the stamp goes on every insert and the ONE unambiguous answer takes
  it off: a **42703 that NAMES the column**, remembered for the session,
  with **the same row sent again at once** so the press is not lost over
  it. A refusal for any other reason is not an answer and does not
  disable anything.
- **The PHOTO does not depend on the column at all**, so one press is one
  file even on a database that has never had the SQL run.
- **An UPDATE is still not stamped on the row** — it names the row it
  changes and cannot land twice, and a fresh stamp written over an
  existing row would claim it came from a press it did not. It is still
  named after its press for the FILE, so one press of Edit is one file.
  `__press` rides in the queue row to carry that, and is read for both
  methods so there is one rule and not two.
- **An OLD QUEUE ROW keeps the clock.** A record queued before any of
  this has nothing to name itself after; one queued by the build that
  stamped the row and not the file falls back to its `client_uid`.

**Nothing to run in the database.** The column and its partial unique
index are already on all four tables, and the whole of this change is on
the phone.

`tests/one_press_of_save_is_one_audit.cjs` is 31 checks and **10 fail on
the previous code**, the first of them on the office's own path (*the
queued record carries a stamp all the same*). Its last section drives the
path expression **lifted out of the shipped `sb.uploadPhoto`** rather
than restating it, so a clock put back into the exact branch fails here —
and asks for the upsert header by name, because the same path without it
is a refused upload rather than a replacement.

Both files changed, so both `?v=` moved to **`20261105b`** across all
seven pages (`audit_supabase.js` is on nine), and `VER` went to
**`mjm-26110503`**.

## A to-do list that hides what is coming is a diary

The audit home page opens with TODAY selected — `selDay = day` — so the day
scope was not something the auditor chose, it was the default view, and the
day filter was the default filter. A Plot Condition, Papan Tanda or Seedling
Height round whose window opens on the 20th was therefore not on the list on
the 14th. The only way to see it was to tap today's chip a SECOND time to
clear the selection, and nothing on the screen says that. Three of the four
modules answered "what is next" with nothing.

Maintenance was already exempt, because its deadline is set by somebody
else's work and a row that exists is a row with work pending on it. The
other three were not, and the asymmetry read as the schedule being empty.

So on today every undone row of the month on screen shows. Two things keep
it from becoming a free-for-all:

- **Picking any OTHER day still answers literally** — what falls on that
  date, maintenance included. A day somebody chose is a question; the day
  the page opened on is not.
- **A row whose window has not opened arrives greyed and does not
  navigate.** That was already the treatment for `soon` and `upcoming`, and
  it is the right one: the audit form would have nothing yet to record. The
  row is there to be seen, not to be opened.

A row carried from an earlier month (`fromY` set) rides on today only while
it is overdue, which is the only reason `carriedOverdue()` hands one over.

`tests/todo_shows_what_is_coming.cjs` lifts `occStatus` and the day filter
straight out of the shipped `audit_home.html` and drives real rows through
them — the three the office named fail on the previous code.
## Three numbers wear the name Double Tone, and only one is a column

**`Transplanted` out of the DOUBLE-TONE tray** is the Life of Seedlings
column. It is the batch report's **Main Plot (D-Tone)** card: a main-plot
transplant whose SOURCE tray was the d-tone one, so a seedling that had the
treatment on its way out. Read off the `from tray [...]` in the remark, which
is where the save writes it.

**`DTone_Nursery_Qty`** is the box on the Transplanting tab headed *"Double
Tone Quantity in Nursery"*: an admin counts the double-tone seedlings
STANDING in the nursery and keys the number, and Tabs 3 and 4 add it to the
planted total to get their allocation base. One row per batch, newest wins
(`loadDtoneNurseryQty`). It is still read, still verified under its own row
key, and it is **not** a column.

**`Transplanted_DoubleTone`** is the batch pushing its own seedlings INTO the
d-tone tray. They leave it again later as ordinary `Transplanted` rows, which
is why counting it would count them twice.

The column has now been wrong twice, in opposite directions, and both are
worth keeping:

- It showed `Transplanted_DoubleTone`, so it read **0** against batches that
  had double tone standing in the field — the transplant into the tray is
  nought once everything has been forwarded out of it. The batch detail page
  had already hit exactly this on its own tile and says so in its comment:
  *"Without this the tile only saw qty routed INTO the D-Tone holding tray
  and stayed at 0 once everything was forwarded out."*
- It was then pointed at the KEYED box, which reads what is standing rather
  than what moved — so **batch 276 showed a Total Transplant Qty of 3** with
  nothing transplanted and its own batch report reading 100% pending.

It also has a share of the **1st culling**, because a 1st culling happens in
a tray and the d-tone tray is one of them —
`shared/CHECK_transplant_details.sql` puts every one of these numbers side by
side on each batch and counts the ones that were overstated.

## A total is READ off the split, never summed from two different things

This has now shaped two groups of columns, and it is one rule.

**Transplant Qty** and **1st Culled** are each ONE column carrying a split:
the total on top, and under a rule the two halves it is made of — *Normal*
out of an ordinary pre-nursery tray, *DT* out of the DOUBLE-TONE tray.
749 = 600 + 149 on batch 123.

They are the allocation engine's own cards, and the rule that makes them
coherent is that the last two are **DISJOINT halves of the first**, split by
the tray each main-plot transplant came out of — not two different things
stacked together. `calcTransplanting` in `operation_batch_detail.html` is the
original and says it in its own words: the two tiles are disjoint *"so the two
tiles add up to the total main-plot population (totalMain)"*.

That is why the total can be READ rather than ADDED. A total worked out by
summing two columns that are not halves of one thing is the fault batch 276
showed: a report claiming three seedlings transplanted out of a batch that had
transplanted none.

Three things that follow:

- **All three columns are one group for verification** (`transplanting`), and
  all three drilldowns are ONE list filtered by the same tray test. A nought
  is still marked when the stage is unsigned: "0 out of the D-Tone tray" and
  "0 so far as anybody has keyed" are different claims.
- **The Balance uses the TOTAL.** It is every main-plot transplant, which is
  what is standing in the field; one half of a split is not.
- **The tray is matched on letters and digits** (`_losTrayKey`), same rule as
  `nurseryKey`/`plotKey`, so a dash or a space cannot drop a row out of the
  half it belongs in. It is kept to ONE LINE on purpose — the test harnesses
  lift a named const by reading to the end of its line, so a one-liner is the
  real function under test rather than a copy that can drift. The SQL check
  cannot take a regular expression, so it matches three spellings instead,
  and the gap is not silent: a fourth spelling stops the halves adding up and
  the check counts it.

**The 1st culling splits by the tray it happened IN.** A 1st culling is done
in a tray, and the row is keyed against that tray — `plot_name` IS the tray,
and the DOUBLE-TONE tray is one of them (`saveCullingTab` draws a row for
every tray in `preNurseryTrayData` and gives the d-tone one its own icon).
Same question as the transplant one, asked of a different column, answered by
the same `_losTrayKey`.

**A SPLIT LIVES INSIDE ITS COLUMN.** Both of these were drawn as three
columns each to begin with, which took the table from seventeen columns to
**twenty-one** — and at twenty-one every figure in the report was reading in
a column too narrow for it. The detail had been bought with the legibility
of everything beside it. A split is not three adjacent figures, it is ONE
figure with its composition shown: the total keeps the column's size and
weight so a reader going across a row still lands on it, and the halves sit
small and muted underneath for the reader who stops. All three stay
clickable and open their own records. `_losSplitCell` is the one helper and
`_losSplitFoot` is its twin in the total row.

Two things in it worth keeping:

- **A split with nothing in one half is not drawn at all.** On a batch that
  has never used the d-tone tray the sub-line would say "all of it" and
  "none of it" — two lines of type for no information. Such a column reads
  as a plain figure.
- **The width the four columns gave back went to the ones that carry text.**
  Batch/breed, supplier and the received figure, which are what actually
  wrap.

**What must NOT move when a column is split is the arithmetic underneath it.**
Total Culled (1st + 3rd) goes on taking the WHOLE 1st culling, d-tone tray
included, and the Balance goes on taking the WHOLE transplant. Splitting a
column for the reader is not the same as changing what is counted, and the
tests assert the totals did not move as well as that the halves add up.

**And the headings say Culled, not Culling** — Culled Detail, 1st Culled, 2nd
Culled, 3rd Culled, Total Culled (1st + 3rd). The office asked for one word across the group, and the
test counts heading TEXT inside the Life of Seedlings thead so the
Transplanting Report further down the same file keeps its own name.

`tests/los_transplant_details.cjs` holds the transplant split, batch 276
included; `tests/los_second_culling_never_deducts.cjs` holds the culling one
with 123's own 749 / 600 / 149. `shared/CHECK_transplant_details.sql` prints
both splits on every batch and counts any row where the halves fail to add
up.

## The 2nd culling never deducts. Not even while no 3rd exists.

Three readers, and Life of Seedlings was the odd one out again — this time on
the column headed **"Total Culling (1st + 3rd)"**, which it was computing as
1st + **2nd** whenever no 3rd culling had been keyed yet. The heading said one
thing and the code did another.

The two it has to agree with both say so in their own words:

- `netOfRow()` — *"2nd Culled never deducts here, B/F included — 2nd Culling is
  Tab 6's own live snapshot as a batch works through 3rd Culling, not a
  separate loss on top of it."*
- the Batch Report's culling rate — `(cull1 + cull3) / (transplanted + cull1)`,
  with cull2 *"carried for reference only — it is inside cull3"*.

LOS's own comment claimed to be "the same rule as the Movement Report's
netOfRow()". It was not, and a comment asserting agreement is not agreement —
the test now compares the two formulas rather than restating either.

So every batch 2nd culled and not yet 3rd culled had its **Total Culling
overstated** and its **Balance understated**, by exactly its 2nd culling, on
the one report the office reconciles against.

The 2nd Culled **column stays**. It is worth seeing; it is simply not a loss
to add on top of the 3rd. `shared/CHECK_second_culling_in_total.sql` names
every batch that moves and by how much, and
`tests/los_second_culling_never_deducts.cjs` holds the rule against the Batch
Report's real formula, lifted out of its own file.

## The Balance is what is STANDING, and the 1st culling is already inside it

The office asked for one line: **Balance = transplant qty − 3rd culling −
total sales + approved stock calibration.** It is worth writing down why that
reads better than what was there, because the old formula was not wrong — it
was answering a different question.

    OLD   actual planted − total culling (1st + 3rd) − total sales
          + approved stock calibration

That is everything the batch has ANYWHERE, the tray included. The new one is
what is standing in the FIELD. On a batch allocated exactly, the two are the
same number, because `planted − 1st culling` IS the transplanting quantity.
On one that was over- or under-allocated they differ by the allocation gap —
and **the gap never closes**, so 224 read −416 and 226 read −560 with nothing
standing in either, for ever, on the one report the office reconciles
against.

**The 1st culling is not taken off, and that is the point.** It happens in
the TRAY, before any of those seedlings go out, so the transplant quantity
is ALREADY net of it; subtracting it again takes the same seedlings off
twice. Starting from planted was right for the old question and is
double-counting for this one. Same reason `ADJUST_APPLIES_TO` keeps a
Transplanting adjustment off 1st Culling.

Three things fall out of it, and each one is a place the figure could have
gone quietly wrong:

- **The approved stock calibration closes the last seedling.** It was left
  out of the first version, on three terms alone, and 224, 225 and 226 then
  read 1, −1 and 13 against calibrations of −1, +1 and −13 — so adding it
  takes all three to **exactly nought**. That is the argument for it: a
  correction somebody has approved is a correction, and a batch that is
  finished should not read as though a seedling were missing. An
  **unapproved** one still counts for nothing, same as everywhere else.
  `shared/CHECK_balance_is_what_is_standing.sql` shows old against new on
  every batch and says which settle.
- **But only the PLOT-side ones** — see the section below. A calibration
  reported against Seeds Received, Planting or a Seed Audit corrects the
  SEED count, and those seedlings never reached a field plot.
- **`mainBalance` does not inherit it.** The Balance takes TOTAL sales off,
  so a sale out of the TRAY is inside it: a batch sold 400 out of the tray
  and never transplanted reads minus 400. That is right for every batch the
  office reconciles, which all sell out of the field. It is not right for
  the Pre / Main filter, which would then list such a batch under a nursery
  it never reached — **a fault this report has already had once**. So the
  field side is counted on its own terms (field sales, field calibration),
  and `los_balance_split.cjs` checks the gap between the two is exactly the
  tray sales less the tray calibration instead of checking they are equal.
- **`completed` asks both halves.** The old Balance started from planted, so
  a batch with stock in the tray could not reach nought and the guard came
  free. Now it can, so the test is `mainBalance <= 0 && preBalance <= 0`.
  Nothing is finished while something of it is standing anywhere.

**And Transplant is three columns now**, grouped under *Transplant Details* —
see the section above for what each one is. The **Balance uses the TOTAL**,
which is every main-plot transplant: the two columns beside it are disjoint
halves of that total, and half of what is standing is not what is standing.

The office asked for the word **transplant**, not *transplanting*, on these
headings. It is the headings of THIS table only — the Transplanting Report
further down the same file is a different report and keeps its name, and so
does the batch detail page's Transplanting tab, which the Double Tone hover
still points at. The test checks the heading TEXT inside the Life of
Seedlings thead and nothing else, which is what lets both be true.

`tests/los_balance_is_what_is_standing.cjs` drives the real derived block
with the office's five batches and holds all of it, the header-span
arithmetic included — a thead that does not add up to seventeen draws every
column after the mistake in the wrong width.

## Is this batch finished? ONE rule, and both lists ask it

It used to be two, and they disagreed.

The **Batch Record** list asked whether every plot the batch used had been
3rd culled, proofed against its drone map and **signed off**. **Life of
Seedlings** asked whether its own arithmetic came to nought. Those are
different questions, so a batch could sit in Completed on one screen and
Active on the other with nothing saying which was wrong.

The office asked for them to agree, and the **Batch Record's rule wins**: it
is the question the nursery actually asks, it is what the 3rd Culling tab's
own ring is drawn from, and it does not move when a sale or a calibration is
keyed months later. `shared/shared_batch_completed.js` is the rule, written
out with the batches that taught us each part of it, and there is
deliberately nowhere else to change it.

Two things about the way Life of Seedlings asks it:

- **As at the report's date.** The LINES are cut at the As At and the
  SIGNATURES are not — the same split every other As At rule there follows,
  and what lets September go on reading as September did.
- **Not gated on verification** the way the figures are. A batch cannot be
  Completed without its 3rd culling being signed in the first place, so the
  question answers itself; and a withheld figure must not also take the
  batch off the Status filter.

**What moved, and in which direction.** A batch sold entirely out of the
tray, or culled entirely in it, reached no plot — so the Batch Record has
nothing to call finished, where Life of Seedlings used to say Completed.
That difference is the point of the change, not a casualty of it.

**A shared rule called with the wrong rows is two answers again**, and
nothing in either page says so. `tests/batch_completed_one_rule.cjs` holds
the RULE to its cases and checks both pages still call it;
`tests/both_lists_agree_on_completed.cjs` drives BOTH REAL PAGES against one
ledger in a real browser and compares what they show. Only the second one
could have caught what it did catch: Life of Seedlings was taking its row
sign-offs out of `logsRes`, the ledger query, which asks for the transaction
types the report draws FIGURES from — and `Row_Verification` is not one of
them. The list was always empty, so no batch could ever be completed by the
row-by-row route. Nothing on either page would have said a word.

## A calibration against the SEED count is not a loss from the field

The Balance is what is standing in the FIELD, so the calibration in it is
the **plot-side** ones only.

Batch 230 is why. Its calibration is **minus 1,000 reported against
Planting** — *"Sold out 1,000 Pre nursery seedlings (DO: 01605)"*, keyed
against tray P30. Those seedlings never reached a field plot. Taking them
off what is standing in one subtracts a loss from a figure that never
contained it: 230 balanced to **nought** on its own three terms
(11,619 − 2,452 − 9,167) and the report read **minus 1,000**.

**The side is the REPORT**, and the list is
`ADJUST_INITIAL_REPORTS` / `ADJUST_SIDE_OF` in
`operation_batch_detail.html`: *seeds received, planting, seed audit* are
the seed side, everything else is the plot side. `_LOS_CAL_SEED_REPORTS` is
the second copy and `tests/los_seed_side_calibration.cjs` asserts the two
have not drifted — a list that grows on one side only puts a correction
into the field balance that the batch report says belongs to the seed count.

Three things about it:

- **Never the "Side:" written in the remark.** The batch detail page says
  why in its own comment: rows written while the form still asked carry one,
  and a row somebody filed on the wrong side has to correct itself. It is
  derived, so it is one rule and not two.
- **Never the plot the row names either.** Where the plot is and which
  count was wrong are different questions. `calibrationPre` asks the first
  (and keeps carrying 230's row, because P30 is where those seedlings
  were); `calibrationSeed` asks the second.
- **`calibrationField` is counted on its own, not worked out by
  subtraction.** 230's row is BOTH seed-side and pre-nursery, so taking
  each off in turn would take it off twice.

The **Stock Calibration column still shows every approved one**, and the
drilldown still lists it. It is a real correction; it is only the field
Balance it does not belong in.

`shared/CHECK_seed_side_calibrations.sql` splits every batch's calibrations
three ways and says how much each Balance moves. It also counts rows filed
under a report wording that is on NEITHER list — those land on the plot side
by default, so a new wording quietly joins the Balance, and the count is
what says so.

## One batch, one reception — the newest row wins

A batch is meant to have exactly one `Seeds_Received` row. **Batch 224 had
ninety-five** — every one identical, same quantity, same remark, same
`created_at` to the microsecond. That is one bulk insert that ran ninety-five
times, not an edit somebody made twice. The other two known sources are the
Seeds In form saving twice before its duplicate guard existed (261 went in
seven times, 260 twice) and an update keyed on `created_at` rather than on the
row id, which damaged the **224-241** range; both are written up beside that
form's save in `operation_batch_detail.html`.

**Three readers of one ledger, and two of them already agreed.** The Seeds In
form loads the newest row with `.limit(1)`; the batch list de-dupes to the
newest per `batch_name`. Life of Seedlings **added them all up** — so batch
224 showed 997,500 seeds received against 9,920 planted, a Variance of minus
987,580, and dragged the report's own total down with it, while the form it
was keyed on read 10,500.

So the newest row now supplies LOS's figures, supplier, licence and date too.
What it does **not** do is hide the extra: `srRows` counts them, the Seed
Received cell says **⚠ 2 reception rows**, and the drilldown lists every one —
because a figure that silently drops a ledger row is how the row stays there
for ever. `shared/CHECK_duplicate_seeds_in.sql` names them on every batch and
says which one is being kept.

**The check gives ONE ROW PER BATCH, and that was learned the hard way:** the
first version printed one row per LEDGER ROW, so batch 224 alone answered with
ninety-five identical lines and the list could not be read at all. The
batch-wide one comes first and
`CHECK_duplicate_seeds_in_rows.sql` is the drill-down, for the only case that
needs one — a batch whose rows genuinely DIFFER, where somebody has to say
which is the real delivery.

`shared/RUN_ME_dedupe_seeds_in.sql` is the repair, and it only ever deletes a
row that is a COPY: two rows count as the same when every column matches
except the id, the `created_at` and the last-edited stamps — compared off the
whole row through `to_jsonb(l) - 'id' - …`, so a column added later is
compared too instead of being quietly ignored. A batch whose rows differ is
left alone and NAMED, counted off the same snapshot the DELETE runs against —
sound precisely because those are the rows it does not touch.

**It is ONE statement and creates nothing.** The first version built a TEMP
table, and the SQL Editor warned that a table was being created without Row
Level Security. That is a false alarm — a temp table lives in the session and
no anon or authenticated key can reach it — but a warning somebody has to
click past is a bad thing to hand over, and the table was never needed: the
count comes back from the DELETE through `RETURNING`.

`tests/los_one_reception_per_batch.cjs` is batch 224 and batch 225 side by
side: the one with a stale row and the one without.

## SEEDS IN AND PLANTED ARE TWO DAYS, and one column was showing the other

The office put two crops side by side — the Batch Record list's **PLANTED
DATE** column reading *30 Nov 2026*, and batch 282's own **Planting Date &
Damage Count** box reading *01/12/2026* — and said it in four words:
*"应该要link这里"*.

**THEY ARE RIGHT, AND THE COLUMN WAS NOT SHOWING A WRONG DATE SO MUCH AS THE
WRONG QUESTION'S DATE.** Seeds arrive and are sown into trays days later, so
a batch has two days and the ledger keeps them apart: `Seeds_Received`
carries the delivery (Tab 1) and every `Planted` / `Damaged_Seeds` row
carries the day somebody keyed into Tab 2's one date box. The column was
headed Planted Date and read the first of them.

**IT MOVES 45 OF THE 59 BATCHES, read off the real ledger before anything
was changed rather than guessed at** — the rule this file already has about
*what does this actually move*. 14 were sown the day the seeds came in and do
not move at all; 43 were sown 1 to 7 days later; and **two are far out —
265 at 46 days, and 229 at 562**, whose planting date is keyed 29 Jul 2026
against seeds in on 13 Jan 2025. That last one is a figure for the office to
go and look at, and this column is now the place it can be seen.

**THE AGE COLUMN BESIDE IT DOES NOT MOVE, and that is a decision rather than
an oversight.** Age is how old the SEEDLINGS are, which is asked from the
DELIVERY in four places pinned to that anchor — `processBatchLogic`'s own
maturing progress, the Monthly Maturity Allocation row, and the **10 months
and above** available-stock rule the Stock Analysis Dashboard and the AI
agent's `check_stock` share. **229 is what moving it would cost**: it would
read four months old instead of twenty-three, and walk onto the available
list. The office asked about the column they were looking at and named
nothing else.

Four things in it, and three are rules this file already has:

- **THE EARLIEST KEYED DAY, over `Planted` AND `Damaged_Seeds`.** Tab 2 has
  ONE date box and stamps it on every row of a save, so for an ordinary
  batch all of them carry it and the earliest IS the box. Asking the
  earliest rather than whichever row the database hands back first is what
  makes it stable: `loadSavedPlantingData` has **no ORDER BY**, so on a batch
  saved twice with two dates the TAB itself shows an arbitrary one, and a
  column that changed on a reload would be worse than the fault.
- **DAMAGE COUNTS AS A PLANTING RECORD.** A batch with damage keyed and no
  trays is still a Planting & Damage report — the list's own `filledStages`
  says so in as many words — so a date on that row is a date somebody keyed.
- **A BATCH WITH NO PLANTING REPORT READS A DASH, never the delivery day.**
  Falling back to the seeds-in date is the very fault being corrected, kept
  as a fallback and indistinguishable from a real answer; the dash says
  *nobody has keyed a planting date*, which is the one thing somebody can act
  on, and the Age column beside it still carries a date so the row is not
  blank. **No batch in the ledger needs it today** — 0 of 59 — so the choice
  is invisible until a batch is set up and its Tab 2 is still empty.
- **A `created_at` FALLBACK IS NOT TAKEN EITHER.** The save day is not the
  planting day.

**THE PAPAN TANDA WAS DELIBERATELY NOT MOVED WITH IT.** Its TARIKH TANAM is
still the `Seeds_Received` `transaction_date`, and the comment in
`operation_reports.html` that justified it by saying *"the Batch Record
list's Planted Date is this same field"* has been corrected rather than left
standing — a comment asserting a rule the code no longer has is the trap this
file keeps meeting. Whether the board should carry the sowing day instead is
the office's question and they have not been asked; on 45 batches the two now
read differently, so it is one line in `fetchAllRows` the day they say so.
`tests/papan_tanda.cjs`'s own header carried the same claim and is corrected
too.

**Nothing to run in the database.** Both dates have been in the ledger all
along; only which one the column reads has changed. `operation_batch_record
.html` carries every line of its own code inline, so the PAGE is the deploy
and there is no `?v=` to bump — and it still has no no-cache metas, which is
the exposure that section already names.

`tests/the_planted_date_is_the_one_keyed.cjs` is 16 checks over six batches,
each a shape the real ledger has, and **7 fail on the previous build** — the
headline one being the office's own pair, *282 reads the date keyed on Tab 2,
not the day the seeds came in*. The four AGE checks pass on BOTH builds,
which is the point of them: they are what says the thing that must not move
did not. It reads every cell **by its HEADING** and never by position, and
asks the day and the year while letting the page spell the month its own way
— `en-MY` abbreviates September as *Sept*, and a check pinned to *Sep* fails
over a spelling the page has always had.

## A row count is not a window

"Recent work is all a Field Conductor needs on a phone" was implemented as
`.limit(500)`. At a hundred records a day that is **five days**, and in a
quiet month it is two — nobody can tell which they are looking at, and
nothing on screen says the list has been cut. Worse, the cut MOVES: every
job saved pushes one off the end, so a record on the phone at breakfast is
gone by lunch, and the day it falls in the middle of is a different day each
morning. The office could see a job and the phone's History could not.

It could not simply be raised, because the read was `select('*')` and that
carries `gps_track` — every point walked, hundreds to a record. **That is
what the cap was really protecting.** The worker portal had already worked
this out: `worker_maint_records` lists its columns and says the track is
deliberately not among them, and `worker_maint_track` fetches the line for
the one record somebody opens.

So both doors now do the same thing: the list carries the GPS **summary**
(`gps_points`, `gps_distance_m`, start and end — stored beside the track for
exactly this), the window is **92 days** rather than a row count, and the
walk is fetched through `source.loadTrack(id)` when a map is opened. The row
cap that remains is a seatbelt, far above what three months comes to.

Two things that follow:

- **A card asks `gps_points`, never `gps_track`, whether a walk exists.** A
  record still in the outbox carries its own track and no id, so that one is
  used as it stands.
- **The offline cache has to hold the same window** (`MAX_RECORDS` in
  `offline.js`), or a conductor with no signal is back where he started. It
  strips the tracks, which is what makes a row small enough to.

`tests/history_is_a_window_not_a_count.cjs` guards all of it.

## A walk recorded with the screen off is not recorded at all

The same plot came back **2.63 km over 798 fixes** one day and **4 m over 2
fixes** the next, and the office could not tell what made the difference.

**A browser STOPS giving positions when the page is not on screen.** Not
throttles — stops. So a track walked from a web page lives or dies on whether
the screen stays awake, and the one lever for that is the screen wake lock.
There is no way round it; only a native app can walk a track with the screen
off.

**And the browser takes that lock back the moment the page is hidden, without
being asked and without saying so.** So `wakeLock.request()` called ONCE at
Start is a lock that is gone for good after the first notification, app switch
or glance away — and every metre after that moment is at the mercy of the
display timeout. The phone sleeps, the fixes stop, and the map goes on looking
exactly like a map that is recording.

The Worker Portal had the full treatment, including a comment saying in as
many words that asking once is asking for the first time only. **The FC
Portal's track map had the one-line version** — request, `.catch(() => {})`,
no reference, no listener. Two copies, one of them thinner, which is the shape
of nearly every fault in this file.

`src/lib/screenWake.js` is the one copy now and both call it. Two things in it
that were learned the hard way and must not be simplified back out:

- **The reference is forgotten on `hidden`**, not on the lock's own `release`
  event. Waiting for the event left the reference set, so the re-ask returned
  early and never asked at all.
- **Every part of it is best effort.** The API is not on every phone and it can
  refuse, and a walk must still record on one where it does.

**And the map now says when the line has stopped growing**, because none of
the above can make a fix arrive — what it can do is stop pretending one has.
`STALL_AFTER_S` is 45: the phone gives a position every second or two in the
open, so three quarters of a minute of nothing has never been the sky. The
band is red, above the figures, because the figures look perfectly healthy
while this is happening — they simply stop moving. The reason a fix was
DROPPED (too rough, too still, too far to believe) is shown the same way; the
Worker Portal has always shown it and the map never did.

`tests/the_screen_lock_is_asked_again.cjs` drives the real helper and holds
the previous version up beside it: asked once, never again after the first
time hidden, and nothing watching the page at all.

### Nothing keeps RECORDING through a locked phone. The metres already walked are a different question.

The office asked the obvious next thing: *"can make it able to record as long
as the browser did not close at the backend? like if they lock their phone,
glance at whatsapp but they didnt close the browser at backend."* **No, and no
amount of code changes that.** A browser STOPS calling back with positions
when the page is not on screen — there is no web API for background
geolocation, the wake lock only stops the screen turning ITSELF off, and a
service worker gets no positions either. Only a native app, or an Android
foreground service, can walk a track with the screen dark. `useWorkerTrack.js`
had already written that down.

What was being lost on top of that was avoidable, and it has been fixed. **The
FC Portal kept the walk in React state inside the map modal**, so closing the
map, a reload, or the browser reclaiming the tab — which a phone does the
moment it is locked for long enough — threw away every metre of it. The Worker
Portal had always parked its walk in `localStorage`; the map had nothing. Two
copies, one of them thinner, again.

`src/modules/maintenance/track/parked.js` is the one copy now and
`worker/taskTrack.js` reads through it. Four rules in it:

- **It comes back STOPPED, never running.** The phone was not being watched
  while the page was away, so those minutes have no fixes; carrying on
  silently draws a straight line across them and calls it walked. The person
  presses **Resume**, which keeps the SAME track and the original `startedAt`
  so `t` on every later point stays honest, and the gap in the line is the
  truth about what happened.
- **Resume is the button under the thumb, and Start again is the quiet one.**
  Start again throws the walk away; a red primary button that destroys what
  somebody just walked is a trap.
- **It is dropped after `PARKED_GOOD_FOR_H` — twelve hours.** A kill takes the
  FORM with it, so the walk comes back into a form that has to be keyed again
  and nothing in it says which job it was for. Within the shift that is
  obvious to the person standing there; a walk parked last Tuesday is not, and
  offering it against today's plot is how a line walked round N15 is filed
  against B04. Measured in BOTH directions, because a phone whose clock runs
  ahead parks in the future and a one-sided test drops the one walk the person
  is definitely still standing in.
- **Handing it to the record clears it.** A park left behind reappears on the
  NEXT job and reads as that one, which is worse than losing it.

Every read and write is wrapped: a phone with storage blocked must still be
able to walk a track, it just cannot survive being killed.

**What is still true and is not a bug:** the FC Portal records only while the
full-screen map is open. The walk is no longer lost when it is closed, but it
is not growing either. Running it from the record row the way the Worker
Portal does is worth doing the day somebody asks, and is a different change
from this one.

Section 7 and section 8 of `tests/the_screen_lock_is_asked_again.cjs` hold the
parking and the twelve hours.

### B10 is the proof that the app records, and nothing was changed

Kept because the next person will be shown the same screenshot. The office put
two pictures side by side — another app covering the whole plot in hundreds of
zigzags, and ours, **one straight red line corner to corner, 33 m** — and asked
why ours does not run. Then they said the thing that settles it: **只有B10的
正常.** B10 reads 1.63 km, 2.59 km, 2.07 km, 2.40 km, hundreds of fixes each,
off the SAME code on the SAME app.

**So the app records, and the code is not the fault.** What differs is the
walk: a 33 m straight line is two fixes minutes apart, which is the phone
asleep in a pocket. The section above is the whole of why that cannot be
fixed — a browser STOPS giving positions when the page is not on screen, the
wake lock only stops the screen turning ITSELF off, and only a native app can
walk a track with the screen dark.

**A warning WAS built and then taken back out at the office own request** —
`longestGapS` / `gapIsCertain` on the track, an amber band on the map once a
walk was over, a ⚠ gap mark on the record row, and a CHECK file. It said
nothing the office did not already know and it marked rows they are not going
to re-walk, so: *也是不要 全部维持*. The diagnosis is the part worth keeping;
the screens are as they were. Do not re-build it without being asked.

## A plot still on the same stage is an ANSWER, and it had no way to say so

The office, over the PALMS board: *"就算plot status一样， updater的名字也要
update， last update的日期也要"*.

**THE REASON IT COULD NOT IS WORTH READING TWICE, because nothing on the
screen says it.** The Current Status cell is a `<select>` with the running
stage drawn as `selected`, and **a native select fires NO change event when
the same option is picked again.** So the single commonest outcome of an
office round — *"I have looked at B11 and it really is still on Membesar"* —
reached no screen and no table. The board then read as neglect where there
was none, and the plots that genuinely have not been looked at are the ones
you can no longer pick out, which is the exact fault `plotLine`'s own
`lastDate` note was written to stop, one door along.

**WHAT IT WRITES IS A DAILY REPORT AND NEVER A SECOND LOG ENTRY**, and that is
the whole of the decision:

- a second OPEN entry on one `act_n` is the duplicate this file has a heading
  about — *one stage logged twice is not a plot doing it twice* — and
  `RUN_ME_upkeep_is_membersih.sql` exists to clear them;
- closing the old one and opening a new one **RESTARTS THE CLOCK**: a plot 57
  days into a 270-day Membesar would read as starting today.

The field app has had the right shape since it was written: a Field
Conductor's Save records every plot in the nursery, changed or not, one row
per unit per day in `fcportal_palms_history`. **An unchanged plot IS a plot
somebody looked at.** `MJMPalms.stampSave` is the office making that same
record about one plot, and it is the one writer both pages call.

Four things in it, and three are a way this goes quietly wrong:

- **ACTS IS EVERY OPEN STAGE, never the one a dropdown happened to show.**
  `palms_history_latest_wins` is a trigger on that table: an arriving report
  CLOSES every open entry that started before it and is **not** in its `acts`.
  PALMS allows two stages at once, so a row naming one of them would silently
  close the other. Naming them all closes nothing, which is the truth being
  recorded.
- **IT IS AN UPSERT**, because the table is `UNIQUE (unit_key, at_date)` and
  says why in its own words: saving a nursery twice is a correction, not a
  second report. A second look on the same day must not come back 23505.
- **IT ALSO RUNS AFTER A REAL CHANGE, and that is not belt and braces.**
  `pickBy` gives a tie on the day to the daily report, so an office
  correction made on an afternoon the conductor had already saved read as the
  **conductor's** work. Stamping the report under whoever acted makes the two
  agree by construction, rather than by changing `pickBy` under Plot Life as
  well.
- **IT SHIPPED AS A ✓ ON EVERY ROW, and the office took that off the next
  day** — see below. The dropdown route survives it.

**THE PANEL SAYS A DIFFERENT THING BECAUSE IT DOES A DIFFERENT THING**: no
After box, no due date, and the sentence names the one column that moves. A
panel promising a change over a save that makes none is how somebody comes to
distrust the ones that do.

### AND THE TICK CAME STRAIGHT BACK OFF: 不要打勾

The gesture was a **✓ on every row** of Last update, on the board and on Plot
Life, and the office answered it in three words the following day. **They are
right about the screen**: a tick on fifty-two rows is a column of small
targets over a cell nobody came to press, and the two pages had grown one
each for a thing that happens occasionally.

**WHAT IT COSTS IS NAMED RATHER THAN BURIED, because it undoes half of what
the same office asked for the day before.** A native `<select>` fires no
change event for the option already selected, so with the tick gone there is
**no reliable route left for an unchanged plot**. What survives:

- **the dropdown route is still wired** (`askChange` still takes `same`, the
  panel still has its check wording, `stampSave` is still called) and is still
  correct where a browser does fire that event — it is simply not something to
  promise, and nothing on screen promises it;
- **a real status CHANGE still stamps the day and the name**, which is the
  half that never had a button and which nobody objected to. That is also the
  half that fixes `pickBy`'s tie, so it is worth more than it looks.

**THE DAY THE OFFICE WANTS THE UNCHANGED HALF BACK, it belongs in the PLOT
POPUP** — one button on the plot somebody has opened, not a column of them.
That was not built, because they asked for a removal and not a move.

**Nothing to run in the database.** `fcportal_palms_history` has carried the
unique key since `create_palms_tables.sql`, and `migration_palms_rls.sql`
already grants INSERT and UPDATE on it through the same `palms_has_access()`
the plot-log writes use — which is what an upsert needs both of.

`tests/a_plot_still_on_the_same_stage_is_an_answer.cjs` drives the shipped
writer against a recording stub and then both real pages in a real browser.
Its first browser check is the office's own sentence, asked through the
DROPDOWN rather than through any button — which is what let the file survive
the tick being added and then removed without the write ever going unasked.
The check beside it is the ABSENCE: no `[data-seen]`, no `.seen-tick`, so a
half-removal that leaves the handler or the stylesheet behind is caught.
**2 of its 28 checks fail on the build that had the tick**, and 7 failed on
the build before the writer existed at all.

## PALMS is the three main nurseries, and it is two pages

Two sentences in one message, both removals, and the first was a list that
was only ever handed over to a login somebody had narrowed by hand.

### PN UNE不需要出现在这里

`MJMPlotMap` draws **one tab per row of `operation_nurseries`**, which holds
every place the company has — the Pre Nursery and the estate among them — and
it narrows that list only when the caller passes one. The PALMS board passed
one for a RESTRICTED login and not for an ordinary one:

    MAP_SCOPE = allowed ? { nurseries: visible, skipReplant: true }
                        : { skipReplant: true };

So the office opened the Plot Status Map and found **PN and UNE tabs** on it,
over maps with nothing drawn on them. The plot log is only ever keyed against
the three main nurseries — `KEYS` has said so since the board was written and
is what the table beside the map is scoped by — so those two tabs could never
have held anything.

**The list is always passed now**, and it is `visible` rather than `KEYS`:
the permission NARROWS the three and must not widen them, so a login cut down
to BNN still sees only BNN.

**Life of Plot is deliberately untouched.** It shares the same map component
and it is not PALMS — it is the history of every plot, `-R` plots included,
which is exactly why `skipReplant` is opt-in there too. The office said 这里,
and this is the board.

### Plot Motion Study也不需要存在

The page is **deleted, not hidden**. It wrote nothing — it read the plot log
and drew cycle times — so nothing of the record goes with it, which is what
made 不需要存在 safe to take literally.

**What has to go with a page is everything that pointed AT it**, and there
were three such things:

- its entry in `shared/shared_palms_nav.js`, which would otherwise be a 404
  on the one bar every PALMS page carries;
- its row on `nursery_ops_user_access.html`, because a tick for a page nobody
  can open is a permission that cannot be obeyed — the fault this file has a
  heading about;
- the two tests that read it, one of which lifted a line out of it.

**A tick already saved under `palms_motion` is left alone.** Nothing reads
it, and a file of SQL deleting somebody's saved answer is a worse thing than
a dead key. **`motion` — *Motion Study Settings* — is a DIFFERENT row** on
that screen and was left standing: it reads *standard timings used to plan
the work*, which is the stage list, and it was already read by nothing before
today. That is its own question.

**`shared_palms_nav.js` was loaded BARE on its three pages**, which is the
usual soft exposure — except here a browser holding yesterday's copy keeps a
link to a page that no longer exists, which is a 404 somebody meets rather
than a stale label. It carries a `?v=` now, and **Plot Life got the three
no-cache metas** it had never had, or the number could not arrive.

`tests/palms_is_the_three_nurseries.cjs` drives the real board against a
fixture holding **all five** nurseries — a fixture of three passes just as
green on a board that narrows nothing — and sweeps every page for anything
still reaching for the deleted one. **8 of its 10 checks fail on the previous
code**, the first in the office's own two names.

### CONTOH IS NOT A WORD THE BOARD INVENTS, and the repair had a precondition

The office, over a board row reading `B3 | Membesar | 18 Aug 2026 | 91D OVER
| 17 Aug 2026 · Contoh`: *"为什么这个还是contoh？"*

**IT IS THE REAL `recorded_by` OF A REAL ROW, and the row was GENERATED.** A
fresh install of the FC Portal seeds itself with a made-up plot log so there
is something on screen before anybody has recorded a day, and every seeded
entry is stamped Contoh. For such a row the honest answer to *who last
updated this plot* is NOBODY. **The second tell is on the line itself**: B3
is Membesar due the DAY AFTER it started, and Membesar is a 270-day stage —
`applyStages` reads a stage with no `ideal_days` as 1, and so does a row.

**NOTHING CAN SEND ONE ANY MORE, which was checked rather than assumed.**
`data.js` marks every seeded entry and every seeded daily report, and
`sync.js` refuses both — `if (e.uid && !e.demo)` for entries, a `!h.demo`
filter for reports. The flag arrived AFTER the first version that synced, so
a device that pushed before it carries its sample log on the server still.

**WHICH OF TWO TABLES IT SITS ON DECIDES HOW BAD IT IS**, because `plotLine`
builds Last update out of both and shows whichever happened later, a tie
going to the daily report. A sample DAILY REPORT spoils only that cell. A
sample LOG ENTRY means the stage, the due date and the days-over on that line
were generated too — which is B3.

**THE PRECONDITION IS THE WHOLE FIND, and the old file did not know about
it.** `migration_palms_no_takebacks.sql` puts an AFTER DELETE trigger on the
plot log that leaves the `client_uid` in `fcportal_palms_tombstones`, and a
tombstoned entry can never be inserted again by any phone, an old build
included. **Without it, sync pushes every local entry the server has not
got** — that migration was written for exactly this resurrection — so
deleting the sample rows would be a repair of today and the phones would put
them back within hours. So `RUN_ME_the_sample_log_is_not_a_record.sql`
**REFUSES** and names the file to run first, rather than deleting and looking
as though it worked.

**IT IS A DELETE AND NOT A MARK, which is the one place in this system where
that is right.** Everywhere else a decision is recorded rather than removed,
because a row is somebody saying something. These rows are not: nobody keyed
them, they say nothing about any plot, and there is nothing to keep a record
OF.

**WHAT IT COSTS: a plot whose ONLY entry is a sample one LEAVES THE BOARD.**
`boardLines` draws a plot from its log, so with no entry there is no line —
which is the truth, and it is the fault this board exists to stop only when
nothing says where the plot went. The result NAMES every one, so a plot going
quiet is expected rather than reported as the repair breaking the board. B3
is one of them. It comes back the moment somebody records a stage on it.

**What is NOT closed**: the daily report table carries no tombstone, so an
old build could in principle push a sample report again. Section 4 of
`CHECK_why_a_plot_still_reads_contoh.sql` is how you tell — a `created_at`
from the last few weeks means a device is still sending them, and clearing
that device sample data is the rest of the answer.

**`cleanup_palms_demo_rows.sql` is DELETED and its reasoning is carried into
both new files.** It could not be pasted: **five result sets**, so its own
LOOK FIRST section answered into the void; a trailing comment block after the
last semicolon; and a `BEGIN … SELECT … COMMIT` telling the reader to read
the counts before committing, which the SQL Editor cannot do because it runs
the whole paste. An unrunnable file beside a runnable one is how somebody
runs the wrong one. `check_what_i_have_run.sql` section 6 was repointed and
now names the precondition too.

Both files were driven on the scratch Postgres against the office own
shapes — a sample-only plot, a sample report over real work, a sample entry
with real work after it, and one that landed last week — with the trigger
absent (refuses, deletes nothing), present (deletes, proves nought left, the
real work untouched), a re-push of a tombstoned entry (`INSERT 0 0`), and
run twice.

## Which nursery a record is in: the PLOT decides

The plot is the thing that is somewhere. A maintenance record is wherever its
plot is, whatever the record's own `nursery_name` happens to say — which may
be empty, or spelt the way the office types it rather than the way
`shared_plots` does.

The office has always read it that way (`_rejNursery`). The phone's History
did not: it compared the record's stored `nursery_name` against the nursery
picked at the top, letter for letter. So a job the office could see — signed
off, with the walk drawn beside it — was not in History at all, and a job
that cannot be found is a job somebody does twice.

Every nursery comparison in either repository goes through
`nurseryKey`/`plotKey` (strip everything but letters and digits, uppercase).
That includes the User Access tick list: it is typed by hand and says "UNN1"
where `shared_plots` says "UNN 1". It cannot widen access — two names with
different letters or digits give different keys.

`Barcode_Counter`'s `recordNurseryKey` and this file's `_rejNursery` are the
two copies. `shared/CHECK_why_not_in_phone_history.sql` names any record
whose stored nursery disagrees with its plot's, on every plot.

## A row with NO DATE is not done, and not done is 0

The office, over a U7-R row with no date and nobody ticked reading 179:
*"没有日期的就是当作没做 没做=0"*. `linkedQty` stands a dateless row at TODAY
(the plot's standing count), so `recQty` now answers 0 for a row whose
`tarikh` does not parse, before the keyed and frozen figures. The screen
reads 0 and the Worker Record PDF a dash, and nothing is paid on it.

## Checked stops a figure being a formula

A linked quantity on the Work Maintenance list is a live sum of the batch
ledger — a sale, a 3rd culling, a stock adjustment on that plot all move it,
and they move it on rows settled months ago. A culling keyed a week late but
DATED before the work is the ordinary case, so a settled row's figure moves
after it was agreed.

So ticking Checked writes down what the row was reading (`qtyFrozen`, and
`batchFrozen` for the batch names the same ledger supplies), and unticking
throws it away and the link comes back. The order `recQty` answers in is:
a figure the office KEYED, then the frozen one, then the link.

It lives in `shared_plot_movement.js` because it is the piece-rate money as
well as the screen — the Worker Record capacity totals and the payroll salary
claim read the same function. A row checked before this existed is frozen
once, on the next load, at what it reads then: nothing recorded what it read
on the day, and that is the figure the office last saw.

### CHECKED LOCKS THE CAPACITY. IT DOES NOT LOCK WHO DID THE WORK.

For a month it locked both, and **the office never asked for that half** —
it was added here on 6 Oct, reasoning that a row's capacity is SHARED between
the workers ticked on it, so moving a tick moves what the others are paid
while the row's own figure does not budge; freeze one and leave the other
open and you have settled half of it. The office met the refusal on their own
October Manuring sheet and said what the rule is in one line: *"这边lock的只
有capacity 但是是哪一个工人做的 还是可以改"*.

**They are right about what the two things ARE, which is the part worth
keeping.** The QUANTITY is a live sum of the ledger that goes on moving after
the row is agreed — that is the whole reason Checked writes it down
(`qtyFrozen`), and that half is untouched. The CREW is a fact about a
morning, **recorded nowhere else in this system**, so a wrong name has
exactly one place to be put right; and the office, who read the claim and are
the ones who find it, were being told to unpick a settled row to correct a
spelling. A lock that makes the only record of something uncorrectable is not
protecting a figure, it is protecting a mistake.

**TWO WRITERS, AND THEY NO LONGER ANSWER THE SAME WAY.** That asymmetry is
deliberate and is the whole of what is left:

| | |
|---|---|
| `togglePayrollTick` — somebody presses the cell | **allowed**, checked or not |
| `syncTicks` in `applyFieldRecords`, on every page load | still **refused** on a checked row |

A person correcting a name is what was asked for. A page load re-writing an
agreed row is not a person: it moves the piece-rate split with nobody acting
and nothing on screen saying so — the same shape as *the field fills an empty
cell, it never writes over a full one*, one row along. `_recLocked` therefore
stays in `syncTicks` and is gone from the screen.

**The cell carries NO lock state at all**, rather than being greyed with a
handler that explains itself. A greyed cell over a gate that allows the press
is the worst kind of wrong, because it looks configured — and once the press
is allowed, an explanation is a sentence about a rule that no longer exists.

**The Loading Seedlings sheet had a 🔒 per DO, and the office took it off**
— *"不必一条一条lock. 反正DO是link的，其他tick untick可以改，unless我verify &
lock掉"*. No lock button, no 🔒 beside a DO number, no `lock_do` tick on
Module Assess Control: the sheet's own **Verify & lock** is the only thing
that shuts a tick there. A `worked_by_locked_at` already stored on a DO is
left in the database and read by nothing.
`tests/loading_seedlings_has_no_lock_per_do.cjs`.

**And the OPEN strip carries no wording** (*"不用show open"*): on every
Worker Activity sheet it is only the Verify & lock button, with no box round
it. The VERIFIED strip still names the job, the nursery, the month and who.

`tests/checked_locks_the_qty_not_the_crew.cjs` drives the real
`togglePayrollTick` and the real `syncTicks`; **9 of its 15 checks fail on
the previous code**, and the harness keeps the old `_denyPayrollLocked` in
scope on purpose so they fail by NAME rather than the file dying on an
undefined one. Its untick check is asked as a PAIR — was on, now off —
because on a page that refused the first press there is nothing to untick and
"it is absent now" passes for the wrong reason.

### AND THE SHEET ITSELF IS VERIFIED AND LOCKED, which is a different gate

The office asked for it in four words, standing on the P & D sheet for
UNN 2: *加一个verified and lock 按钮*.

**CHECKED IS PER ROW AND ABOUT THE CAPACITY. THIS IS PER SHEET AND SHUTS THE
LOT**, and the two must not be folded together — the section above is the
whole argument for the first one refusing nothing, and this one arriving
must not quietly make it look as though it does. A crew corrected on a
settled row is still what the office asked for; what they can now also do is
say *this sheet is finished* and have it stop moving.

**WHAT IT SIGNS IS THE RECORD, WHICH IS NOT WHAT THE CLAIM SIGNS.** The
payroll module has had a verify strip for months and it closes the CLAIM:
`maint` in its `LOCK_SHEETS` freezes what the claim shows
(`buildMaintSnapshot`) and says so in its own words — *"Worker Record stays
exactly as editable as it always was; this is the claim choosing to stop
listening to it."* So the money was protected and the record underneath it
was not: anybody could go on moving ticks under a signature, and nothing on
this screen said a word.

**SO IT IS ITS OWN SIGNATURE, UNDER ITS OWN KEY, and the two stay apart on
purpose.** They are two acts, usually in this order: the nursery agrees who
did the work, then the office agrees the money. A button here that wrote the
payroll's own `maint` row would write a THINNER one — that row carries a
snapshot this page has no rates and no adjustments to build — and two
buttons writing one row with different consequences is the fault this file
has a heading about.

`sheet = 'workrec:<job>'`, `scope = the NURSERY`, in the payroll module's own
`mjmnpayroll_verifications` through the SHARED
`shared/shared_npayroll_lock.js` rather than a second copy of the rules.
Both columns used for what they mean, and **the key is per JOB rather than
per nursery because the office signs the sheet in front of them**: a press on
P & D that also shut Transplanting would shut work they have not finished
keying.

**NOTHING TO RUN IN THE DATABASE.** `mjmnpayroll_verifications.sheet` is
plain TEXT with no CHECK constraint (`RUN_ME_npayroll_locks.sql`), so a new
sheet name needs nothing — the same thing that was true when `seedplant` was
added. Re-opening a month on Lock Controls still takes these rows with it,
because that screen deletes every verification of the month.

Six things in it, and four are rules this file already has:

- **IT READS ITS OWN VERIFICATION AND NEVER `isSheetLocked`.** The payroll
  MONTH lock auto-shuts on the **2nd of the following month**, so reading it
  here would have turned every October Worker Record sheet read-only the
  morning this shipped — a change nobody asked for, over a screen the office
  goes on correcting. The month lock is about the money being settled.
- **THE PAINT IS NOT THE GATE.** `.wr-shut` greys what can no longer be
  pressed; `wrAllows()` inside each of the fourteen handlers is what
  refuses, because a class stops neither the keyboard nor a call — the
  lock-in-the-stylesheet fault, met here before it could bite.
- **A MONTH IS A LABEL ON ONE SCREEN AND A KEY ON THE NEXT**, and this is
  the seam. Everything on this page works in the LABEL (`getMonth()` answers
  "Nov 2026", which is what `nops_maint_payroll.month` is keyed on) and the
  lock works in `YYYY-MM` throughout. The first version handed the label to
  the lock: it verified, said nothing, and the sheet stayed open, because
  the row it wrote was one the payroll module can never find. `workRecYm()`
  reads the hidden `#global-month`, which IS the key.
- **`fallbackTo:'worker_record'` IS WHAT KEEPS THE BUTTON ON THE DAY IT
  SHIPS.** `verify` and `unverify` are two new ticks, and `effectiveActions`
  reads a key absent from a SAVED row as OFF — so every person the office
  has already configured would have lost a button nobody took from them.
  What they ANSWERED is the Worker Record tick: until this existed, whoever
  could tick the sheet could change anything on it. Declared on the action
  in `nursery_ops_user_access.html` AND in `mayMaintAct()`, and section 0 of
  the test reads both out of the source.
- **The permission is asked AGAIN at the write**, because a button drawn
  before somebody's access changed is still sitting on the screen.
- **IT FAILS OPEN.** The lock module swallows its own read errors and
  answers "nothing verified", the strip then draws nothing at all
  (`.verify-bar:empty`), and every sheet stays editable. A load error must
  not take a nursery out of its own record.

**The strip is on EVERY one of the eight sheets**, drawn at the top of
`renderPayroll` before its four early returns, because a strip on one sheet
is a strip that lies about the other seven.

`tests/the_worker_record_is_verified_and_locked.cjs` drives the real page in
a real browser — the real Verify, the real Unlock, and a tick called
straight out of the console on a shut sheet, which is the only way to tell
the gate from the paint. **22 of its 36 checks fail on the previous code**,
each by name.

#### A WORD STANDING WHERE A NAME GOES, and the signature was never stored

It shipped saying *"was verified by somebody"* in three places, and the
office took it off in two words: *不要放somebody*. **They are right, and the
wording was the symptom.** The signature was going in as NULL on every
single row, so the strip had nothing to print — `verifyWorkRec` passed a
global `userEmail`, which **THIS PAGE HAS NEVER HAD**: it occurs three
times in the file and all three are a defensive `typeof` read, so it was
always undefined and the stand-in was reached every time.

`_wrSigner()` is the page's OWN answer — `window.currentUserEmail` then
`_signingAs()`, the two the Checked ticks already ask in that order, a few
hundred lines down. Nothing resolving stores **nothing**, never 'office' or
any other word: a second stand-in is the same fault spelled differently.

**AND THE SENTENCE SAYS WHAT IS KNOWN AND STOPS.** A row verified before
this carries no name and never will, so `_wrSignedBy(v)` answers *verified
by X on <day>*, *verified on <day>* or just *verified*, and the strip
**DROPS the cell** rather than filling it with a word or a dash. The NAME is
the one thing a signature carries that nothing else on that strip does, and
a word in its place reads as a person whose name nobody wrote down.

**THE NAME ON THE STRIP CARRIES ITS OWN "by"**, which was the next two
words out of the office once it had a name to read: *by Esther*. A name
standing on its own between the month and the date is a cell somebody has
to work out — the two other sentences had always said *verified by*, and
the strip, which is the one of the three nobody has to press anything to
see, said it the least. The word and the name sit in **ONE span**, or the
strip's 10px flex gap opens between them, and only the name is set heavy:
that is what the cell is being read for.

**One helper, because the sentence is said three times** — the refusal, the
strip and the Unlock confirm — and three wordings for one fact is how they
drift.

Section 7 of the test is the no-name row, and its source check **strips the
comments first**: this block explains in prose why the word is not there,
which a plain search reads as the word still being there. Same trap, fourth
time. **7 of its 44 checks fail on the previous code**, the first of them on
the cause rather than the wording — *the row carries WHO signed it*.

## A -R plot near culling: its rounds, and the balance it leaves behind

The office: non-collecting plots and collecting plots were right; a plot
with a -R and near its culling was not, for two reasons.

**A -R plot that appears mid-month takes its PARENT's rounds from that day
on** — *"u6-R在round 4 和round 3之间出现，那u6-R就默认要做round 4 pnd using
antracol，其他工作也一样"*. `seedReplantRounds(n, m)` runs at the top of
`autoSyncRecords` once the ledger is in: the day the -R plot appeared is its
first `Cull3_Transfer` in, and every round of every job whose week STARTS on
or after that day is ticked as the parent's is (a -R plot already there on
the 1st takes the whole month). A -R plot Seedling Stock files under the
nursery joins `NURSERY_PLOTS` here even with no capacity keyed, or there is
nowhere to seed. It is a DEFAULT: once per plot per month
(`replantSeeded`, saved with the schedule), a hand-ticked -R row is left
alone, and a parent with nothing ticked seeds nothing. It also carries the
PARENT's round NUMBER (`roundMaps`): N14-R joining in week 4 reads *Round 4:
Antracol*, not its own Round 1. It writes the draft
and does NOT publish — the green notice above the schedule says to press
Save Schedule.

**The balance left behind a transfer can be excluded, by the office, per
row** — *"include balance or exclude balance，如果我按exclude balance就代表
那个balance是culled balance"*. Only the office knows whether a round was done
before the culling or after, so it is a choice and never a rule: `exclBal`
on the record, offered in the record dialog only where a batch has a
`Cull3_Transfer` out of that plot by the work date, Include by default. The
rule is in `PlotMovement` (`qtyOpts` carries it, `linkedQty` returns
`culledBal` / `culledBatches`), so the Worker Record capacity and the salary
claim read the same figure. Only the transferred batches drop; other batches
on the plot are untouched. A keyed figure still wins, and Checked freezes
the excluded figure.

**BOTH START IN NOVEMBER 2026, AND OCTOBER IS LEFT EXACTLY AS IT WAS SIGNED.**
The office had Checked every October row before either rule existed and said
so in one line: *"10月的work record我已经checked了，所以不要有任何改动"*.
`REPLANT_RULE_FROM` / `_replantRuleOn(m)` is the gate, asked in three places:
`seedReplantRounds` (no -R plot is added to an earlier month's schedule), the
dialog (no Include / Exclude offered) and `saveRec` (no `exclBal` field written
onto an earlier row). In October N14 still carries the 657 keyed by hand,
which is 626 standing on N14 plus 31 on N14-R, a plot that had no row of its
own that month. That was the office's workaround and it stays.

**A -R plot already standing on the 1st takes the parent's rounds for the
WHOLE month**, the office's choice (A) when asked: N14-R appeared on 22 Oct,
so in November it does everything N14 does. A -R plot somebody has already
ticked by hand is still left alone.

`tests/a_replant_plot_takes_its_rounds.cjs` drives both through the shipped
files and the real dialog, October included. **Nothing to run in the database.**

### FINISHED CULLING IS NOT NEAR CULLING, and a finished batch is off the plot

The office, over an Interrow Spraying row on B14 still linking batches 234
and 262 and 3,541 of capacity: *"已经结束了3rd culling了的batch就不要再link了
除了plot-R 3rd culling后 main plot不会有那个batch了 最多只会去p-R"*.

**IT IS A FACT ABOUT THE GROUND AND NOT ABOUT THE ARITHMETIC.** A 3rd culling
is the batch LEAVING the main plot — the good seedlings go to the -R plot and
the rest are culled — so there is nothing of it standing there to spray,
manure or weed. Whatever balance the ledger still shows for it is a figure
and not seedlings, and the link was quoting it as CAPACITY, which is the
piece-rate money.

So `cull3Done` in `shared_plot_movement.js` is the rule, and a bucket it says
yes to contributes **nothing** — not to the quantity, and not to the batch
names beside it. It is dropped rather than counted at nought, because the
names had to stop being offered too: *就不要再link了*.

**THE OFFICE DREW THE LINE THEMSELVES, and it is the whole of why this is a
rule where the Include / Exclude balance choice above it is not:**

| | |
|---|---|
| a transfer out and **no 3rd culling keyed** | the batch is on its way out and what is left is about to be culled. Only the office knows whether a round was walked before the culling or after, so that stays a CHOICE on the row (`exclBal`) |
| an **evidenced 3rd culling** | it has happened. There is nothing left to decide, and no round walked after it treated that batch |

Five things in it, and three are rules this file already has:

- **THE -R EXCEPTION FALLS OUT rather than being a second condition**, which
  is why there is no -R test anywhere in that file. The question is asked of
  one PLOT AND BATCH: on a -R plot the batch arrived by `Cull3_Transfer_In`
  and carries no 3rd culling of its own, so it reads exactly as it always
  did. The day the -R plot is itself 3rd culled the batch really has gone
  from it too, and a written-out exemption would have gone on counting
  seedlings nobody kept.
- **AN UNFLOWN 3RD CULLING TAKES NOTHING OFF.** It never became an event at
  all (`_load`), so it can no more take a batch off a plot than it can deduct
  from one — the safe direction, and the same condition the report's own
  cull3 column carries.
- **IT IS CUT AT THE WORK DATE**, so a round dated BEFORE the culling counts
  the batch in full. The seedlings were standing when somebody sprayed them,
  and without this the rule would reach backwards over work already paid.
- **INTERROW DOES NOT KEEP IT EITHER, and the two rules point opposite ways
  on purpose.** Interrow keeps the 2nd culling in because the polybag is
  still sitting exactly where it was — same rows, same gaps, same walk. A 3rd
  culling takes the polybags AWAY, so there are no rows left to walk between.
  The office's own row was an interrow one, which is why they saw it first.
- **IT IS SAID ON THE ROW** (`goneBatches`, `goneQty`). A figure with a batch
  taken out of it and a figure that never had one read exactly alike, which
  is how the old one went unquestioned; the hover names the batch and the
  balance it is not counting, and a plot whose batches have ALL gone draws a
  dash that says so rather than one that reads as no answer.

**WHAT IT COSTS, and it is named rather than buried: the link stops being the
Summary Report on exactly these batches.** The report counts every batch a
plot has ever held; the capacity now counts the ones it still holds. That is
a deliberate second difference beside the interrow one, and
`tests/the_link_is_the_summary_report.cjs` holds it by asking the sweep of
BOTH halves — a standing bucket against `qty`, a gone one against `goneQty`
— which makes that check **stronger** than it was: the double-deduction it
was written for is still caught on a 3rd-culled batch, which is the only
kind of batch it could ever have happened on.

**NO MONTH GATE, which is a decision and not an oversight.** The
`REPLANT_RULE_FROM` gate beside it exists for two rules that were NEW
behaviour; this one is a CORRECTION, and what protects a settled month is
what has always protected one — a Checked row froze its figure the day it was
agreed (`qtyFrozen`) and a verified claim holds its own snapshot. Section 3
of the check below is what says so out loud.

`shared/CHECK_what_the_3rd_culling_rule_moves.sql` is the handover and
**reads it FIRST**: every work record that moves with the month it is in,
the plot and batch behind them, and — the line worth a second look on its
own account — **what the ledger still shows standing for a batch the office
says is gone**, which on a large figure is usually a transfer row nobody
keyed.

#### AND A BATCH WITH NOTHING STANDING IS NOT ON THE PLOT EITHER

The rule above took the 3rd-culled batches off and the office put two
screens side by side: the Work Record row for **B6-R on 6 Nov linked ten
batches** — *"B6-R 在6/11并没有225"* — and the Summary Report for the same
plot and the same day lists **five**, 228, 234, 242, 244, 247.

**A BUCKET WAS NAMED FOR HAVING AN EVENT, NOT FOR HAVING SEEDLINGS.**
`linkedQty` builds a bucket per batch the plot has ever had a movement for
and then asked ONE question of it — has it been 3rd culled — so a batch
that arrived, left again and closes at nought was named exactly like one
standing there. **On a -R plot that is most of them**, which is why the
office saw it here first: a replant plot is populated entirely by
`Cull3_Transfer_In` and emptied by transfers on, sales and approved
calibrations, so a bucket with no seedlings left is the ordinary case
rather than the odd one. 225 was corrected away by an approved
calibration, 227 was transferred on, 233 is a transfer somebody keyed at
nought — an event and never a seedling.

**NOUGHT COSTS THE FIGURE NOTHING AND A NEGATIVE DOES NOT**, which is the
one line to read before touching this. A bucket closing at nought
contributes nought, so those records only lose a NAME — and the names are
what the office reads the column for. A bucket closing BELOW nought was
**subtracting**, and `raw` is deliberately not floored, so dropping it
**RAISES the capacity by exactly that much** — which is the piece-rate
money. Section 0 of the check prints that figure and section 3 names every
record it moves; `NOUGHT of capacity moves` is the answer to hope for and
means no plot in the system carries a negative balance.

Five things in it, and three are rules this file already has:

- **NOUGHT OR BELOW, and the negative half was shipped the other way
  first.** It kept a negative balance and named it, on the argument that
  the Summary Report draws one and a plot reading below nought is a figure
  to go and look into — usually a transfer row nobody keyed, so hiding it
  turns the one visible symptom of a short ledger into silence. **The
  office overruled it in one line** — *"小过负数也不要出现 只要过了3rd cull
  统统不要出现"* — with the cost in front of them, and they are right about
  what the column IS: this is the CAPACITY somebody is paid off, and a plot
  that owes nothing has nothing to spray whatever the ledger says.
- **INTERROW ANSWERS DIFFERENTLY, and it FALLS OUT rather than being a
  second condition.** The test is `per[k].closing`, which is `liveCount`
  with that row's own `opts` — so a batch 2nd culled to nought is gone for
  every job and **standing for Interrow Spraying**, which sprays the
  ground between the rows and keeps the culling in. The same plot and
  batch therefore answers two ways on two rows of one day, which is the
  interrow rule working and not a disagreement; the check prints both
  lines side by side so nobody reports it as one.
- **A 3RD-CULLED BATCH IS STILL THE OTHER RULE'S.** `empty` is taken out
  of `here`, which is what the gone rule has already finished with, so a
  batch that went that way keeps its own sentence (`goneBatches`,
  `goneQty`) and the hover still names the balance it is not counting. Two
  rules, two reasons, two sentences.
- **A PLOT WHOSE BATCHES ARE ALL EMPTY SAYS SO** (`allEmpty`,
  `emptyBatches`). A bare dash there reads as *no answer* about a plot the
  batch report has a perfectly good answer for, so the cell names what the
  plot used to hold — the same choice `allGone` made one rule along. **It
  no longer says the report agrees**, because on a negative it does not:
  the report draws that row and this column does not.
- **ONE WAY IS LEFT for a batch to be named after a 3rd culling, and it is
  NOT closed here.** A culling keyed with no drone map never becomes an
  event at all, so it takes nothing off and cannot empty its own batch —
  which is why *统统* is not quite true. It was closed for a day and the
  check reversed it; the section below is the whole of why, and it is the
  one to read before anybody tries again.

**Nothing to run in the database.** The whole of it is in
`shared_plot_movement.js` and the batch cell.
`shared/CHECK_which_batches_leave_the_link.sql` is the handover: every
record that loses a name, the names, the plot and batch behind them, the
interrow half printed rather than merely absent, **every record whose
FIGURE moves with what it read and what it reads now**, and every 3rd
culling keyed with no map. **"nothing to report" is a real answer** and
means the list and the Summary Report already agree everywhere. Tested on
the scratch Postgres against B6-R's own shape, a negative beside a
positive, an unflown culling, nothing moving at all, and twice.

`tests/a_batch_with_nothing_standing_is_not_on_the_plot.cjs` drives the
shipped reader over the office's own B6-R and then the real page in a real
browser. **Its B12 is the fixture that earns its place**: a negative
BESIDE a positive is the only shape where dropping one can be seen to move
the figure, and a plot carrying only negatives reads nought either way and
would have passed over the whole of it. And its hover check asks what the
sentence is ABOUT rather than its exact spelling — pinned to the wording,
it failed the day the clause about the report agreeing had to come off,
which is a check breaking over a change it was never for.

#### 不要我讲一个改一个 — so the reasons were ENUMERATED instead

Three rows in three days, each answered on its own: the evidenced culling,
then the empty bucket, then the negative. The office sent a fourth — B4 on
4 Nov, `🔗 233, 259, 261, 264, 270` at 3,015 — and ended it: *"到底为什么
已经结束了的batch一直在？不要我讲一个改一个"*.

**THEY WERE RIGHT ABOUT THE METHOD, AND THE LIST IS SHORT ENOUGH TO HAVE
BEEN WRITTEN DOWN THE FIRST TIME.** A batch is named on a linked row when
three things are true of that plot and batch, and there is no fourth: no
3rd culling of it is keyed by the work day, something is standing on that
day, and the row has not been excluded. So the reasons a finished batch
can still be named are CLOSED, and they are:

| | |
|---|---|
| **keyed, NOT FLOWN** | no `MapQty:`, so the row never became an event at all. **Closed for a day and reversed by the check — see below.** |
| **dated AFTER the work day** | correctly left out — those seedlings were standing when somebody sprayed. Usually no Cull Date keyed, so `logDate` falls to `created_at` and the row lands on the day somebody pressed Save. **The office own to fix.** |
| **an EMPTY SHELL row** | no map and no figure. Nobody filled it in, so nothing acts on it. |
| **a transfer out and no culling** | near culling is not finished culling. The per-row Exclude balance choice, and only the office knows. |

**AND THE FOURTH REASON WAS CLOSED, AND THE CHECK REVERSED IT THE SAME
DAY.** This is the second time in this file that *"what does this actually
move"* has overturned a rule that read perfectly well on paper — the stock
adjustment approval gate is the first — and the shape is identical, so it
is worth keeping both.

**THE ARGUMENT FOR CLOSING IT WAS GOOD.** The drone map gates the FIGURE,
because until the plot is flown nobody knows how many were culled; the row
itself is the office saying the plot WAS culled, and those are different
questions — the third question off one fact, where `hasCull3`'s own comment
already named two. Left out, the unflown case was the WORST of the four: the
batch was named AND its whole pre-culling balance was counted as capacity.
It was built so as to be arithmetically harmless: the claim was kept APART
from `_events`, in `_claims`, so it was in no sum anywhere and `liveCount`,
`cull2Superseded` and the `netOfRow` comparison were all untouched.

**THEN THE CHECK RAN ON THE REAL LEDGER AND THE NUMBERS SETTLED IT:**

| | |
|---|---|
| **85 work records** moved | about **72,900 seedlings** of capacity |
| **44 of them to NOUGHT** | N2 4,962 → 0, N17 1,896 → 0, U9 916 → 0, U7-R 235 → 0 |
| B5 left its own **6,515** | the figure the office reconciles against, down to 5,706 |
| and it reached **Jul and Aug 2026** | unchecked rows in months already worked |

**THE CAUSE IS THE ORDER OF THE WORK, which the same run showed and nobody
had asked about: 74 plot-and-batch pairs carry a 3rd culling row with NO map
and NO figure.** So Tab 6 rows are routinely opened and keyed WELL BEFORE
the plot is flown. In that world an unflown culling is not an answer about
the ground — it is a row halfway through being filled in — and the rule
would have zeroed the capacity of a plot somebody really walked, for the
weeks in between. 44 records paying nothing is not a figure anybody would
have accepted to settle a naming question.

**AND IT ANSWERED NOTHING THE OFFICE ASKED.** Section 2 of that run names
B4's own row: **259, 261, 264 and 270 have no 3rd culling in the ledger at
all** — 270 still carrying the 2,309 off its own papan tanda. 233 had
already gone by the evidenced rule. So the real answer to *到底为什么已经
结束了的batch一直在* is that **nothing in the system says those four
finished**, and the repair is on Tab 6, not in this file. The rule moved
72,900 seedlings somewhere else and left their screen exactly as it was.

**WHAT TO DO INSTEAD, and it is the only thing that is both correct and
cheap: finish the Tab 6 row.** A figure, a Cull Date and a drone map, and
the batch leaves by the evidenced rule that has been there all along —
which also keeps the link agreeing with the Summary Report, which is what
the office reconciles with.

`shared/CHECK_why_a_finished_batch_is_still_linked.sql` is the handover and
the thing that earned its place: it answers *why is this batch still here*
for **every record in the system at once**, one reason per named batch, so
nobody has to report a fifth. Section 4 is where the work is — every record
whose culling is keyed with no map, and, in its last column, what that
record WOULD have read under the rejected rule, so the size of that decision
stays visible instead of becoming a sentence in a note. Section 1 is the
mis-dated cullings with the SAVE-DAY rows first, those being the only ones
sitting on a day nobody chose. **Its summary deliberately does not add up
and says so**: sections 1 and 4 count a record row, because that is the row
somebody opens, and sections 2 and 3 count a plot-and-batch pair, because
one batch standing on twenty work rows is one batch and a list of twenty is
a wall nobody works down. Tested on the scratch Postgres against B4's own
five batches, against a database where every culling is flown and dated
before the work (which draws all five *nothing to report* lines), against an
empty ledger and a records blob that is not an array, and twice.

`tests/every_way_a_finished_batch_survives.cjs` drives all four reasons over
one ledger. **Section 2 asserts the rejected rule is NOT there**, as hard as
the rest, so it cannot come back quietly; and **section 6 is what makes the
enumeration a check rather than a claim**: every batch of every plot has to
be in exactly ONE of `batches`, `goneBatches` and `emptyBatches`. A batch in
none of them has gone quiet with nothing saying where it went, which is the
fault these rules exist to stop, so a fifth way to drop one cannot be added
without failing there.

**AND TWO OF THE THREE SHIPPED RULES HAD NEVER REACHED THEIR SCREEN**, which
is part of why B4 still read five. The empty-batch rule and the negative rule
sat on a branch; only `cull3Done` was on `main`. Before diagnosing a report
like this from the code, check what is actually deployed — a rule written and
not merged reads exactly like a rule that does not work.

#### AND A FIFTH WAY, WHICH WAS NOT A BATCH STANDING AT ALL: A SALE THAT REACHED NO PLOT

The enumeration above is closed and still correct — it is the list of ways a
batch **the ledger says is standing** survives on a linked row. B14-R was a
different fault one level down: **the ledger said it was standing and it was
not**, because a sale never reached the plot.

The office put two screens side by side — the batch report Sales tile for
B14-R reading **2 delivery notes, 30 on DO 03357 and 5 on DO 03364, total
35** — against a linked row still reading 30: *"B14-R卖出去了不是吗？？"*

**44 of batch 232 came onto B14-R by transfer, 30 went on one note, 5 on the
other and 9 were transferred on. That is NOUGHT.** The link counted the 5 and
not the 30.

**THE TWO KEYS HAD DRIFTED, AND THE `real` SET SAYS IN ITS OWN WORDS THAT IT
EXISTS TO STOP EXACTLY THAT** — *"this has to agree with it or the two screens
quote different numbers for the same plot"*. DO 03357 had **`232 (B13)`**
typed into its batch field, the origin plot in brackets. The Summary Report
reads a batch by its **trailing digits** and places that on 232;
`shared_plot_movement.js` only dropped punctuation, so it read batch
`232B13`, matched nothing in the ledger, and **dropped the sale entirely**.

**AND `operation_reports.html` HAD ALREADY MET THIS, ON THIS VERY PLOT.**
`_mvBatchKey`'s own comment names it: *"which is exactly why B14-R's batch 232
sale wasn't matching: the DO line had `232 (B13)` typed into its batch
field."* That file was fixed and this one never was — the thinner-copy fault
this file is full of, with the thin copy being the one that prices the work.

So `plotKey` and `batchKey` are the report's rules now, in the report's own
ORDER. Four things in it:

- **THE NOTE IS SPLIT OFF FIRST, or `232 (B13)` reads as batch 13** — the
  trap `_mvBatchKey`'s comment is mostly about.
- **A LEADING `Plot:` COMES OFF BEFORE THE SPLIT**, or `PLOT: U15` reads as
  plot `PLOT`. The test caught that one; the first version split first.
- **IT IS STRICTLY MORE FORGIVING, NEVER LESS.** A name with no trailing
  digits — `24D` — is no batch at all to the report and matches nothing
  there. Here that would take a batch off every plot it matched yesterday,
  so it **falls back to the old key**. Nothing that matched before stops
  matching.
- **THE DASH IS STILL DROPPED**, so B14-R and B14 stay two plots.

**WHAT IT COSTS IS THE PIECE-RATE MONEY, IN THE DIRECTION THAT MATTERS: the
link was OVERSTATING.** A sale that reached no plot left the plot reading as
though the seedlings were still standing, so capacity was being paid on ground
the lorry had emptied. `shared/CHECK_which_sales_the_link_was_dropping.sql`
is what says how much: every live delivery line the old rule could not place
and the new one can, with the note number, and **section 2 is the capacity
that moves, per plot and batch**. A Checked row does not move — it froze its
figure the day it was agreed. Section 3 is the lines NEITHER rule can place,
which this change does not fix and `CHECK_do_lines_unmatched.sql` is for.

`tests/the_link_counts_the_same_sale_as_the_report.cjs` is the check that
cannot drift: it lifts the REAL `_mvBatchKey` and `_mvPlotKey` out of the
shipped `operation_reports.html` and drives them beside the SHIPPED
`PlotMovement.batchKey` and `.plotKey` over the same spellings, then drives
B14-R's own 44 / 30 / 5 / 9 through `linkedQty` and asserts it reads **0**.
**6 of its 14 checks fail on the previous code.** A comment claiming the two
agree is not agreement — LOS taught this file that once already.

**And the office asked the right question about the other half of it.** Told
that B11-R carried a batch spelled `229.` beside `229`, they answered *"有影
响吗 是一样的batch"* — and they are right: `batchKey` strips punctuation on
both sides, so the app has always read them as one. The two rows were **the
CHECK's fault**, not the app's: SQL `translate()` removes only the characters
it is handed, where the app drops every non-alphanumeric, so a spelling the
list did not name survived as a key of its own. A check that is blunter than
the code it is checking invents a fault.

### A keyed batch that agrees with the ledger carries the mark

*"如果FC填的batch/人为填的batch=本来用link的话的batch 那就show link的icon
这样的话我就只需要查没有link的icon的部分"* — and the reason is the sentence
after it. The office reads down that column for what to check, and a keyed
batch that matches the batch report is not a row anybody has to open.
Unmarked used to mean *somebody typed this*; it means **somebody typed this
AND it is not what the report says**, which is the only version of the column
worth reading down.

- **THE KEYED VALUE IS STILL WHAT IS SHOWN AND WHAT DECIDES.** Nothing is
  rewritten, the quantity is still counted over the batch somebody typed, and
  `agrees` only ever changes the mark on it.
- **Matched as a SET of batch keys** — letters and digits, like every other
  key here — so `234, 262`, `262,234` and `262 / 234` are one answer and a
  stray space cannot send the office to a row that is perfectly correct.
- **A CHECKED ROW IS NEVER RE-READ, not even for a mark.** Checked is what
  stops a figure being a formula, and a row that went green today and grew a
  🔗 next week because a batch moved is exactly what that rule exists to stop.
- **The QUANTITY cell is deliberately NOT in this.** A keyed quantity is the
  office's own override and is MEANT to differ; marking one that happens to
  agree would say nothing. One line the day they ask.

#### A CELL WITH NO MARK IS THE ONE TO GO AND CHECK

Three sentences from the office, and the first was misread — which is the
part worth keeping, because the build that came out of the misreading looked
perfectly reasonable on screen:

> *"这个链接的icon出来了 但是因为自己有打字 所以check的时候底下没有线
>   我要线"*
>
> *"如果图二我看到没虚线我还是要check"*
>
> *"打的batch不等于如果不打自动link的batch 那就不要虚线"*

**THE ABSENCE IS THE SIGNAL.** A marked cell is the batch report's own
answer — green and 🔗 while it is live, dark and solid once the row is
checked — and a cell wearing NOTHING is somebody's own answer that the
report does not agree with, which is the row they open. That is the whole
rule, and it is the other half of the 🔗 one section up: *"我就只需要查没有
link的icon的部分"*.

So the first sentence was never *mark every cell somebody typed into*. It
was about the ONE case where what they typed IS the report's answer, which
carried the 🔗 right up until the row was checked and then went bare.

**A BUILD THAT MARKED EVERY KEYED CELL SHIPPED IN BETWEEN**, with a
`.qty-keyed` class, a grey dotted line and a hover on the batch and the
quantity alike. It was wrong in the one way this screen cannot afford: a
mark on the wrong cell does not look like a bug, **it looks like a row that
has already been checked**, so the office would have stopped opening exactly
the rows this column exists to find. It is all taken back — the class, both
cell branches, and the `info` the rule was handing back to describe a
disagreeing answer with, because a field whose only reader has gone is
clutter. `tests/a_cell_with_no_mark_is_the_one_to_check.cjs` asserts the
ABSENCES as hard as the marks for that reason.

**The lesson is not "ask first".** It is that *"我要线"* was about a cell they
had just watched change state, and reading it as a rule about a KIND of cell
was the step too far. The screen could have answered it: rendering all the
states side by side is what found the real asymmetry and would have shown
that only one of them was the one being talked about.

##### AND A KEYED BATCH THAT WAS THE REPORT IS HELD LIKE ONE

That one case, which is what they actually asked for, in their own two
crops: *"人为打的=link的batch的话,checked了也要长这样图一,目前是图二"*.

**A BATCH SOMEBODY TYPED THAT IS THE REPORT'S OWN ANSWER IS THE REPORT'S OWN
ANSWER.** Once the row is settled there is nothing left about it to go
through, and it was reading muted and bare — which on this screen means
*come back to this one*. So it takes the HELD look, the same dark and the
same solid line as a batch the link filled in, because that is what it is.
The only thing that still says a person wrote it is the hover.

**IT CANNOT BE DECIDED AT DRAW TIME, and that is the whole shape of it.** A
checked row is never re-read — the rule one section up — so whether the two
agreed has to have been written down on the day. `batchFrozen` is that field
and always has been; what changed is that `freezeFor` writes it for a KEYED
batch as well, where the keyed answer matches the link. A keyed batch that
did NOT agree writes nothing and stays bare, which is the signal.

Three things in it:

- **`freezeFor` ASKS THE LINK, not `recBatches`.** That one short-circuits
  on a checked row by design, and `freezeCheckedRows` calls `freezeFor` over
  rows that are ALREADY checked — which is how a row checked before any of
  this is repaired on the next page load. A reader that returned early there
  could never repair one, and the repair would have looked like it was
  working.
- **MATCHED AS A SET**, through the same `batchesAgree` the 🔗 uses, so a
  different spelling of the same answer is the same answer.
- **WHAT IT COSTS: a row repaired today is matched against TODAY'S ledger**,
  not the day it was checked, because nothing recorded that. It is the trade
  `freezeCheckedRows` already names in its own comment, it happens once, and
  after it the row never moves again.

The QUANTITY is in none of this: a keyed quantity is the office's own
override and is MEANT to differ, so there is no agreeing case to mark and no
reason to mark the rest.

`tests/a_cell_with_no_mark_is_the_one_to_check.cjs` is 23 checks and **7
fail on the build the office is on**. Its section 1b drives the shipped
`freezeFor` directly, including over a row that is already checked, because
that is the one call the repair depends on and the only one a short-circuit
would hide. It finds a row by WHAT IT IS and never by the text in the cell —
three of its eight rows read `241` — because a map keyed on the text drops
half the states on the floor and answers *row not drawn* about a row that is
on the screen, which is the quietest way for a check like this to pass over
the thing it is for.

**And the check beside it in `a_batch_3rd_culled_is_off_the_plot.cjs` was
pinned to the wrong thing** — *the row left to check* asserted **no class at
all**, which was true of that build and is not what it was protecting. It
asks whether the cell wears the REPORT's mark now. A test that pins the
exact spelling of a line is a test that fails on a change which altered
nothing it was about, which this file already says one screen along — and
here it passed again by luck when the class was taken back out.

**Nothing to run in the database.** `batchFrozen` is an ordinary field of the
record and a row that has never carried one behaves exactly as it did.

##### AND THEN NO LINE AT ALL, UNDER ANY FIGURE: 我说三次了

*"为什么号码底下还有dotted line？？？？？？？？？？？我说三次了"*, with a crop of
one row — `U1 | 250, 252 | 4,636` — and a line under the figure.

**THEY HAD SAID IT, AND BOTH CELLS HAD GROWN ONE AGAIN.** The office's
earlier sentence settled this once for the batch cell (*"打的batch不等于如果
不打自动link的batch 那就不要虚线"*, two sub-sections up) and the shipped page
still carried **two** lines under a figure: a dotted amber one under a keyed
batch the report does not have (`.batch-differs`), and a solid one under a
quantity held by Checked (`.qty-frozen`). Each had an argument of its own in
the stylesheet — *it says there is something to hover*, *the dots say this
is still moving and this one has stopped* — and they are the same argument
this screen has already lost: **a line under a number, in the one column
people read down for the number, is the loudest thing in the cell, and it
is saying something nobody reads it as.**

So **no figure on this table draws a line**, and nothing else moved:

- **THE CLASSES STAY.** The COLOUR hangs off them and so does the hover, so
  a held quantity is still dark and still says *Held at 4,636 when this row
  was checked*, and a disagreeing batch is still amber and still says *check
  it*. A removal that took the class would have taken the sentence with it.
- **A CHECKED ROW ALREADY SAYS IT THREE OTHER WAYS** — the row is tinted,
  the Checked chip is on it, and the figure is a different colour. That is
  the page's own argument for dropping the padlock off this very cell, one
  branch along, applied to the line it left behind.
- **`.qty-linked` WENT ALTOGETHER.** Nothing has applied it since the marks
  were swapped, so it was a dotted line sitting in the stylesheet waiting
  for a caller — which is how this comes back.
- **THE DASH KEEPS ITS DOTS** (`.batch-gone`), and it is the one exception:
  it is not a number, and without them a deliberate empty cannot be told
  from a blank one.

**WHAT IT COSTS, named rather than buried: a held figure and a live one now
differ by COLOUR alone on a settled row.** That is thinner than it was, and
it is what the office asked for with the cost of the alternative — a fourth
message — in front of them.

`tests/a_cell_with_no_mark_is_the_one_to_check.cjs` is 22 checks and **7
fail on the build the office is on**, and its section 3 is written as
ABSENCES throughout: four named states, then **a sweep of every cell of
every row**, because the four named ones are what a later hand works around
and the sweep is what stops a fifth message. Its section 2 had been asserting
`qty-linked` on a linked batch — a design two sessions had already taken off
the page — so those checks had been red on `main` and were saying nothing;
they ask the current rule now.

###### AND IT WAS EIGHT MORE SUITES, every one of them pinned to something the office had taken off

That last sentence turned out to be about a FAMILY rather than one file.
A sweep of all 44 suites that drive `nursery_ops_maintenance.html` found
**eight red files carrying about eighteen red checks, every one of them red
on `main` before the sweep began** — so none was a page that had broken, and
**not one was a rule nobody is holding**: in each case the rule is asserted
either by the data checks in the same file, which were green all along, or by
a suite written for the current shape. What each was pinned to:

| | |
|---|---|
| `a_batch_3rd_culled_is_off_the_plot` (3), `a_batch_with_nothing_standing_is_not_on_the_plot` (2) | **a 🔗 and `.qty-linked` on the BATCH cell.** The marks were SWAPPED on the office's instruction and then every line came off a figure; `.qty-linked` is applied by nothing at all. |
| `interrow_keeps_cull2` (4) | the same mark, plus a reader that found a linked cell BY `.qty-linked`, so it answered "none" on every row and seven checks were saying nothing; plus the two sentences in the record dialog's hint, which the office took off in two words — *"太多废话"*. `refreshLinkedQty` works every one of them out and `void`s them, saying so in its own comment. |
| `checked_freezes_qty` (4) | the **🔒** on a held figure, which `_qtyCell` says in its own words it does not draw, AND a reader on the PENDING tab, where every row of its fixture is absent — they carry no `_src`, so `_recByHand` reads them as added by hand and `_recApproved` files them under Approved. It answered `[]` four times. |
| `maint_hand_keyed_cells` (2) | a fixture batch of `BATCH-B1`. **The batch is TICKED, never typed**, so the dialog writes the batch KEY back; on a plot the ledger has no movement for, every ticked batch is an "extra" and the cell is rebuilt from the keys, which is the shipped rule keeping an old record's batch rather than losing it. A real batch IS its own key, so this cost nothing on real data and everything on an invented name. |
| `a_replant_plot_takes_its_rounds` (2 + a crash) | the **Include / Exclude culled balance** radios, taken off 2 Dec. `_drawExclBal` hides the box and returns, with the drawing left unreachable behind it so the decision has one line to change. |
| `worker_record_pdf_follows_the_tab` (1) | the *"{n} row(s) are not Checked"* sentence beside **Held back** on the claim form, taken off 25 Nov at the office's request — *不要这些字* — screen and paper together. `pay.tpHeld` is read by nothing now. |
| `maintenance_access_has_four_sections` | **nothing at all. It was 56 green the moment a second server was up on 8779** — see the trap under *Testing without the database*, which this cost an interim report to find out. |

**WHAT EVERY ONE OF THE SEVEN REAL ONES HAS IN COMMON is the trap this file
already names**: a check pinned to the exact spelling of a line fails on a
change that altered nothing it was about. So each was rewritten to ask what
the cell or the box IS — the name and not the mark, the figure and not the
sentence, the state and not the emoji — and **the removals are asserted as
ABSENCES as hard as the content is asserted present**, because a later hand
drawing the words back is how every one of these comes round again.

**AND THE PDF's OWN COMMENT WAS THE OTHER HALF OF ONE OF THEM.** It still
read *"Held back is NAMED on the paper as on the screen"* over a cell drawing
`''`, where the screen's copy of the same comment had been corrected when the
sentence came off. A comment asserting a rule the code no longer has is the
trap this file keeps meeting, and it is what made that red look like a
regression for a quarter of an hour.

## A worker is the register ROW, not the name on it

The Worker Record keys its ticks by NAME, because a column header is a name:
`nops_maint_payroll.data` is `{ recordId: { "Andi Rosmini": 1 } }`. Correct a
name on the payroll register and every tick ever made under the old spelling
is orphaned — no column on the sheet, the capacity out of the totals, the
salary claim no longer paying it. Nothing is deleted and nothing says a word.

It has happened: **"Fauzan" was registered first and later corrected to
"Muhamad Fauzan"** — the same person, the same row, the same id, because the
office EDITED the row rather than making a second one. Every month before the
correction read as a worker who does not exist.

`mjmnpayroll_workers.id` is a BIGSERIAL and an edit keeps it, whatever is done
to the name, the PIN, the bank account or the role. **So the row remembers
what it has been called** — `previous_names`, appended by a database TRIGGER
rather than by a screen, because the register is edited from the office
module, the Worker Portal Manage page and by hand in Supabase, and a rule
living in one screen is a rule the other two do not obey.

`shared/shared_maint_workers.js` is the one resolver, read by the Work
Maintenance page AND by the claim that prices it — two copies disagreeing is
one plot divided among different numbers of people on the sheet and on the
claim. Four things in it:

- **Matching is on letters and digits, uppercase**, the same rule as
  `nurseryKey`/`plotKey`. It cannot merge two people: two names differing by a
  letter or digit give different keys.
- **A name claimed by two different ROWS resolves to neither.** Two people
  really can be "Ahmad" and "Ahmad Bin Ali", and picking one moves somebody's
  money to somebody else. It stays unresolved and shows as a name with no
  column, which is the thing the office needs to see.
- **A row ticked under BOTH names is ONE tick**, not two — two would divide
  the plot among one more worker than did the work and cut everybody else's
  share. Where a hand tick meets a field tick, the hand one wins.
- **It resolves on READ and writes nothing back**, so a register that failed
  to load cannot rewrite anything. The data heals the next time somebody ticks
  that sheet.

The trigger cannot know about renames from before it existed, because nothing
recorded them. `shared/CHECK_worker_names_with_no_column.sql` finds those —
every tick name the register cannot place, with the capacity that is not being
paid — and suggests a match only where exactly one register name carries the
orphan as a whole word. **That suggestion is never applied by anything.** The
office confirms, and `shared/RUN_ME_worker_name_was.sql` names its pairs.

`tests/worker_is_the_register_row.cjs` holds all of it.

**A KEYER ON NO REGISTER ROW IS A STAFF LOGIN, and its crewless record
credits nobody.** A record with no `worked_by` falls back to `reported_by`,
which is right for a worker phone (it signs with the register name) and
wrong for the FC Portal (it signs with the conductor). The page and the
claim both ask `_notAWorker` / `notAWorker`: a keyer that is not a general
worker, OR is on no register row under any name it has had, is not
credited and not warned about. An unread register answers no. **FC and
Assistant FC never do maintenance work** (the office, more than once), so a
conductor is never credited. Amri (six UNN 2 P & D records in Sep and Oct)
was the case, and Handan the same. **Amri and Amri 2 are two different
people**: Amri was a worker who has left, Amri 2 is an Assistant FC. A file
once linked the two (`RUN_ME_amri_was_amri_2.sql`); it was wrong, it was
deleted, and the link it made was taken back off Amri 2. Never link two
names on the register without the office saying they are one person.

### AND THE JOBS TICK WAS NOT ONE OF THE REASONS A NAME HAS NO COLUMN

The office sent back a Worker Record banner reading *"The field credited work
to these names and they have no column here, so their share of the plot is not
counted and the Nursery Payroll will not pay it: **Martini**"*.

**SHE IS ON THE REGISTER, ACTIVE, FILED UNDER UNN 1, ROLE GENERAL WORKER** —
so none of the five answers `_whyNoColumn` could give was the true one. What
has no column is her because **`maint_general` is false**: Jobs → Work
Maintenance unticked on her own Worker Namelist record, which is **rule 1 of
`isGeneralWorker`** and beats everything under it.

**BOTH ANSWERS IT REACHED INSTEAD WERE WRONG, in the two ways this file is
most careful about:**

| | |
|---|---|
| a crew keyed on the job | *"not in the worker list for this job — Settings, Worker List for Each Job"* — over a card where **UNN 1 · Workers was already dragged onto P & D**. A sentence sending somebody to a setting that cannot move it, because `shared_job_crew.js` resolves a group's people through `isGeneralWorker` as well, so that group does not carry somebody whose tick is off. |
| none keyed | *"is a General Worker on the register, so has no column on these sheets"* — **the screen contradicting itself**, since that is the one role which does get a column. |

So `pay.whyJobOff` is a sixth answer, and **it is asked before the crew and
before the role** — the ordering is the whole of the fix, and the test asserts
it on the SOURCE as well as on the answers, because a later hand moving the
crew test back above it puts the office exactly where they were.

Three things in it, and two are rules this file already has:

- **IT IS READ OFF THE ROW OF THIS NURSERY**, not any row of that name. A
  worker filed under another nursery is not asked about the tick at all —
  *filed under BNN* is what this sheet can act on, and it reads exactly as it
  did before.
- **IT DOES NOT TAKE THE INACTIVE ANSWER AWAY.** Somebody who has left with
  their tick off reads *"marked Inactive, last day 31 Oct"*, because ticking a
  box would not bring them back.
- **A TICK THAT IS ON IS NEVER A REASON**, and the same rule read the other
  way round: `maint_general: true` on a Field Conductor makes him a general
  worker by rule 1, so the ROLE answer is not given for him either.

**WHAT IT DOES NOT DO IS DECIDE THE TICK.** Whether Martini is on the
maintenance sheets is the office's own answer on the Worker Namelist, and the
banner's job is to say which screen to go to. Her two verified records (U13 on
8 Nov, U3 on 3 Oct) start counting again the moment it is ticked.

`tests/the_banner_names_the_jobs_tick.cjs` drives the SHIPPED `_whyNoColumn`
beside the SHIPPED `isGeneralWorker` and both shipped dictionaries — the whole
argument is that the tick is rule 1 of that function, so a restated copy of
either would prove nothing about the ordering. **9 of its 20 checks fail on the
previous build**, the two headline ones in the office's own terms.
**Nothing to run in the database.**

### AND A LEAVER WITH NOTHING IN THE COLUMN IS NOT A COLUMN

The office, over four worker columns of which three were empty top to bottom:
*"为什么murtini revi revii还在？？"*

**ALL THREE ARE REAL ROWS AND ALL THREE ARE EMPTY, which was read off the
register before anything was changed.** Murtini, revi and revii are UNN 1
General Workers switched off on the Worker Namelist — revi and revii on 25
Nov, Murtini on 3 Dec — and between them they have **0 transplant records, 0
maintenance records, 0 ticks and 0 added-job rows, in any month, on any
sheet.** Signups that came to nothing.

**WHAT KEPT THEM IS A RULE THAT IS RIGHT FOR SOMEBODY ELSE.** `workersForMonth`
keeps an inactive worker in every month up to the day they left, because
Asriawan was made Inactive on 3 December and his September work must not
vanish with him — the section above is that. **That rule asks WHEN somebody
left. A column asks whether there is anything in it**, and for a leaver those
are different questions: nobody is going to tick somebody who has gone, so an
empty column is the only thing it can ever be. No date rule could have dropped
these three either, which is worth knowing before anybody tries one — they
were switched off MID-MONTH, so they were on the register for most of
November however the question is asked.

So **a leaver keeps a column only where that sheet, that month, has work for
them.** `dropEmptyLeavers` is the rule and there are four readers of it, one
per kind of sheet, because what counts as work differs: a tick in the month's
store (`maintSheetWorkers`), a name on a DO's gang (`loadingSheetWorkers`), a
name on a record (`tpWorkerColumns`), a figure on a row
(`customJobSheetWorkers`).

Six things in it, and four are rules this file already has:

- **NO FIGURE MOVES, BY CONSTRUCTION, and that is what made this safe to do
  at all.** A plot is divided among the names TICKED on it (`cap /
  ticked.length`), so a column dropped for having nothing was dividing
  nothing. Section 6 of the test drives the shipped `payrollTotalsFor` with
  the leavers in the register and then out of it and asserts every share and
  the capacity total are identical.
- **THE PICKERS ARE NOT NARROWED**, which is the other half of that safety.
  `nurseryCrewUnion`, `_matchWorkerName` and the correction dialogs still
  offer the whole month's list, so a leaver can be put on a record or a row by
  hand — and the moment they are, they have work and the column is back. What
  narrows is only what is DRAWN.
- **A NAME SOMEBODY PICKED BY HAND IS SOMEBODY'S ANSWER.** The Pre Nursery
  sheet's names are keyed per month (`nops_seed_planting_names`) and are not a
  standing crew list, so they stay exactly as keyed. It is only the CREW —
  who COULD be ticked — that a leaver has no business being on, so the one
  thing narrowed there is the `_spHyCrew` fallback an untouched month falls
  back to.
- **THE SCREEN AND THE PDF CANNOT DRIFT**, because the PDF builders and the
  orientation arithmetic call the same four functions rather than
  `jobWorkers` — a sheet with eight columns and paper with five is the
  thinner-copy fault this file is full of. **Section 7 of the test is the
  sweep that holds it**: every `jobWorkers(` in the file must be inside a
  narrowing function or one of the three named pickers.
- **IT FAILS OPEN.** A register that could not be read has no leavers to find,
  so every column is drawn exactly as it was.
- **A DROPPED COLUMN WITH A TICK IN IT IS ALREADY LOUD**: the `payroll-offreg`
  banner names anybody ticked this month with no column, so this cannot take a
  worker's capacity out of the totals silently.

**THE CLAIM IS DELIBERATELY NOT NARROWED, and it is named rather than buried.**
`maintClaimNames` in `npayroll_script.js` has the same date rule
(`_rowsOnMonth`), so those three still draw an RM 0.00 line on the Work
Maintenance claim. The reason not to copy the fix there is that the claim pays
a second way the sheet does not: `maintFieldCredits` credits a verified field
record **where the Worker Record saved no tick**, so "has a tick" is not the
whole of "has work" on that page, and a record test written from the ticks
alone would take a leaver's pay. The cost of leaving it is a zero line, which
moves no money. The day the office points at it, the narrowing has to ask the
field credits as well, and `maintFieldCredits` is handed the very list it
would be narrowing — which is the knot to untie first.

**Nothing to run in the database.**
`tests/an_empty_leaver_is_not_a_column.cjs` is 33 checks and **27 fail on the
previous build**, the headline one in the office's own names. Every lifted
rule is installed as a stub that SAYS it is missing and every call goes
through `S()`, so the previous build fails 27 times by name rather than the
harness dying on the first absent function — the house trap, met and planned
for. **The six that pass on both builds are the controls**: the three figures
that must not move, the off-register extra, and the hand-picked Pre Nursery
names.

## Two lists, two people: what to DO and what to CHECK

The red list was called Amendment Needed and held one thing: a report tab HQ
sent back. It is the **To Do List** now, and it holds everything a batch is
waiting on somebody for — a rejected tab, and a question the report asked
ITSELF. Batch 241's 3rd Culling counted 500 against a drone map of 540, and
that gap already wrote its own `Review_Rejection` row on save; what it did
not do was take anybody to it.

**A list that names the report and does not open it has told somebody where
to go without taking them.** On a batch with one thing outstanding out of
eight tabs, finding it is most of the work. So each chip in the cell carries
the stage into the address — `?id=241&stage=cull_3` — and
`openRequestedStage()` on the batch page switches to that tab and scrolls to
the panel the answer goes in, with a two-second ring round it. The row's own
click goes to the first thing outstanding, so the cell is not a field of
small targets on a phone. `TAB_OF_STAGE` is `STAGE_BY_TAB` read the other
way round, plus Adjustments, which has no review banner and so is not in it.

**And the two lists hand work to each other.** Answer what the To Do List is
asking and the batch moves to the To Check List, because an answer is a new
claim nobody has checked yet. 3rd Culling reaches To Check by **that route
and no other**: a plot with a map mismatch AND a `MismatchNote:` against it.
A plot whose figures tally asked nothing; one still unexplained is on the To
Do List where it belongs. The ordinary rule — filled in and unsigned — is
still the five, and 2nd Culling is still out.

**The To Check List is the CHECKER'S.** It answers "what is waiting for me to
sign", which is a question only somebody who may sign has; for everybody else
it is a list of other people's work with nothing on it they can do. Gated on
`batch` / `review`, the same tick as Approve and Edit on Adjustments, hidden
rather than disabled, and a session left on the tab is moved off it. Access
fails OPEN as everywhere else, so an unconfigured login still sees it.

**One step failing must not take the ones after it down.** The bootstrap runs
`initDetail` → `syncBatchHeader` → `MJMReview.boot` → `openRequestedStage`
in an async callback with nothing catching it, so a throw anywhere in it is
an unhandled rejection: the page stops part-built and the console is the only
place that says so. That is exactly how the new link came to land on Tab 1 in
its first test — the banners threw and the step after them never ran. Each
trailing step carries its own try/catch now.

**And a gap is settled by an ADJUSTMENT, never by re-keying the cull.** The
office accepts the answer, raises a calibration for the difference, approves
it — and the 3rd Culling row in the ledger does not move: it still reads 500
against a MapQty of 540, for ever. Anything comparing those two alone goes on
calling it a gap, so the batch would never leave either list. The comparison
is culled **plus what has been approved against that plot**, and which
adjustments reach the 3rd Culling is `ADJUST_APPLIES_TO`'s rule — one filed
on the 3rd Culling, and one filed on Transplanting, because both measure what
is standing there. An unapproved one settles nothing, here as everywhere.

**A flag written by a save has to be readable without one.** `saveTab6`
writes the drone-map `Review_Rejection` row and clears it on the next save,
so an approval that settles the gap leaves it behind and the batch sits on
the To Do List over a question answered days ago. It is ignored once the
plots it names tally — only the automatic one, matched the same way the save
matches it. **A rejection a PERSON sent back stands until a person clears
it**, whatever the figures say.

`tests/todo_list_takes_you_there.cjs` and `tests/tocheck_list.cjs` hold both
halves, including a stage nobody recognises changing nothing, an adjustment
nobody has approved settling nothing, and the stale flag.

## A plot has as many drone maps as it took to fly it

It had one. `t6_plotDocs[rowId] = {…}` — so a plot flown in two passes, or
re-flown because the first run was cloudy, had the second picture REPLACE the
first, and the rest lived in a folder the report knows nothing about.

Two halves, and the second is the one that makes the first useful: the maps
are a **list**, added to rather than replaced, and each one carries its own
**remark**. *"North half, flown 21 Feb"* is what tells two pictures of one
plot apart, and it is not in a file name.

**The format keeps every older remark readable.** `DocList:` carries all of
them with every field percent-encoded — so neither separator, nor a space,
can turn up inside one and split a map into three — and the FIRST map is
still written as `DocUrl:` / `DocName:` exactly as it always was. A remark
written before this has no `DocList`, so the single `DocUrl` stands in for a
list of one, which is what it always was.

Four things in it:

- **`t6DocsOf()` is the one way to read it**, and it copes with the single
  object a page half-loaded from cache might still be holding. Nothing else
  indexes `t6_plotDocs` directly.
- **Adding is adding.** The picker takes `multiple`, a drop takes every file,
  and both push. Replace is the deliberate one — it swaps ONE map, takes one
  file even if several are picked, and **keeps the remark**, because that
  describes the plot and swapping a cloudy picture has not changed where it
  was flown.
- **The chip shows the COUNT where there is more than one.** A plot with four
  maps showing one thumbnail reads as a plot with one map, which is the whole
  thing this had to stop saying. Pressing it opens the panel — a list, not a
  carousel, because a remark is something you type in.
- **Each upload stands on its own.** One failure costs that picture and not
  the rest; the one that failed stays on screen with its remark to be saved
  again, and only the ones that reached storage are written into the remark.
  The path carries the index, so two maps attached in the same millisecond
  cannot land on one file.

A **locked row opens the panel read-only** — no Add, no Replace, no Remove,
and the remarks are not editable. Same view-stays-open, edit-does-not rule as
everywhere else on that tab, and the remark boxes are part of it.

`tests/a_plot_has_many_drone_maps.cjs` drives the real codec and holds the
wiring, the awkward shapes included: a remark with a semicolon and a pipe in
it, a map with no name, a pdf that must not be taken for a picture.

### A box with no way IN is a box nobody fills

The remark existed from the day the maps became a list, and the office asked
for it again all the same — *3rd culling upload 的 drone map 要可以放 remark*.
They were right, and the box was not the thing missing: **the panel it lives
in only ever opened on the CHIP, and the chip only opened it with a map
already behind it.** So on the first upload the picker closed, the chip went
green, and nothing anywhere offered a remark. The one route to the box was
knowing to press the chip a SECOND time, which is not a thing a screen says.

So a map that ARRIVES opens the panel and puts the cursor in its remark. The
moment to write *"north half, flown 21 Feb"* is the moment somebody is
holding the picture in their head, not a press they have to discover.

Four things in it:

- **`processT6Doc` ANSWERS WITH WHERE THE MAP LANDED.** It read a file and
  told nobody, so the caller had nothing to point at. It returns a promise of
  the index now — and `null` for a map that never landed, which is a locked
  row or a file the reader refused. **Nothing is offered for a map that is
  not there**, or the screen would be saying an upload worked.
- **Several files open on the FIRST of them.** The panel lists every one
  underneath, so the rest are a tab away, and scrolling to the last is the
  one that is never what you want. The readers finish in whatever order they
  finish, so it is the lowest index and not the last to resolve.
- **A REPLACE asks nothing.** It keeps the remark already written —
  deliberately, that describes the plot — so putting the cursor in it would
  invite overwriting a sentence somebody meant to keep.
- **The box is focused and NOT selected.** There is nothing in it to replace.

`tests/the_drone_map_asks_for_its_remark.cjs` drives the real page and the
real picker; six of its checks fail on the previous code. And the three
source patterns in `a_plot_has_many_drone_maps.cjs` moved with the refactor —
a test that pins the exact SPELLING of a line is a test that fails on a
change which altered nothing it was about.

### A panel OUTSIDE the tab is work the close guard cannot see

The office typed a remark, closed, and nothing asked — *我刚留了 remark 不小心
关掉 结果就直接关了 没有问我确定要不要 save.*

`_markTabDirty` listens on `input` and `change` across the document and asks
`el.closest('.tab-content')` which tab the element is in. **The maps panel is
a full-screen overlay declared at the top of the body, outside every tab
pane**, so the remark box answered no tab at all: 3rd Culling never went
dirty, the X left without a word, and the sentence went with it — it lives in
`t6_plotDocs` and nothing but `saveTab6` writes it.

**The MAP is the same fault wearing a file input.** `_markTabDirty` skips
those on purpose, and the reason given was that picking one changes nothing
until the row is saved. That is not true here and was not true of the seed
counts either, which is exactly why Seed Audit has a flag of its own.

So `_t6DocsDirty` is the third answer in `_dirtyTabIndices`, set wherever
`t6_plotDocs` MOVES — attached, replaced, removed, or a remark typed — and
never by the load that restores them, which has changed nothing anybody
keyed. It is cleared in the three places `_seedAuditDirty` is: beside it in
`_trackTabSave`'s `done()`, in `_leaveBatchRecord`, and it is asked by the
`beforeunload` guard, because a reload or a typed address never reaches the
page's own dialog.

**The lesson is the shape, not the flag.** Anything keyed into a dialog,
drawer or overlay drawn outside `.tab-content` is invisible to the one
listener that decides whether a batch can be closed. The screen looks
identical either way, and the only thing that says so is the work being gone.

Section 5 of `the_drone_map_asks_for_its_remark.cjs` holds it, LAST in the
file because the three things it drives change what is on the plot and a
section that moves the screen belongs after the ones that count it.

## `error` means one thing: what you keyed is not in the database

The batch page's X closed a morning's counting without a word, so closing now
watches for an error toast while each tab's save runs and refuses to leave a
tab that reported one. That is the right test — it is how every save on the
page reports a refusal — and it was being handed warnings.

A 3rd Culling whose drone map does not tally is **saved** and then says so,
because the plot goes on the To Do List until somebody explains it. That
sentence went out as `'error'`, so **the tab was left dirty by its own
success**: the office pressed X on batch 241 and got

    Not closing — 3rd Culling did not save. Nothing has been lost.

over a report that was in the database. Saving again said the same thing, for
as long as one plot was unexplained, so the only way out was **Don't save** —
which reads as throwing the day away. Three more wore the same shape: a drone
map that failed to upload while the row itself stored (Tabs 3, 5 and 6), the
To Do flag failing after the report, and reasons saved against a plot with no
3rd Culling record yet.

So there is a third toast, `'warn'` — amber, ⚠️, and not a failure — and
`'error'` is kept for the one thing it has to mean. Two things follow:

- **A warning must not look like a failure either.** Red with a ❌ beside work
  that is safely stored is the same lie the dirty flag was telling, and it is
  the one somebody acts on: they key it again.
- **The next one will be written the same way**, so the test holds the SHAPE
  rather than the sentences — no `showToast(…, 'error')` anywhere in the page
  may say something was saved. It found two the three known ones had not
  accounted for. A toast saying nothing WAS saved is a refusal and says so.

`tests/a_warning_is_not_a_failed_save.cjs` drives the real page and the real
`saveTab6` with the office's own 500 against a drone map of 540: ten of its
checks fail on the previous code, "it leaves" among them. It holds the other
direction too — a refused write is still an error, still leaves the tab
dirty, and still stops the close.

## One stage logged twice is not a plot doing it twice

The PALMS board read **"2 running: Membesar"** and the office asked the
obvious thing: why is this plot doing the same job twice. It is not. It has
two log entries OPEN on the same `act_n` — a phone pushing an entry back that
the office had closed (`sync.js` describes that route in its own comment), or
the same day saved from two devices.

`openActivities` in `shared/shared_palms.js` has deduped that since it was
written, and its comment names this exact sentence: *"read back as 'Membesar
+ Membesar', which is not a plot doing anything twice; it is one activity
counted twice."* **Both pages that draw the cell were using it for half the
answer**, which is the shape of nearly every fault in this file:

- the **board** named the activities (`ln.status`, deduped) and counted the
  **rows**, so one job came out as two;
- **Plot Life** did neither, so it printed the sentence the comment warns
  about, word for word.

So the count counts what the name names — both go through `openActivities`,
and `many`, the current stage and the label all come off it. Three things
fall out:

- **A plot on ONE stage keeps its dropdown.** `many` taken off the rows cost
  it the selected stage and the colour tint as well, over a duplicate.
- **No mark says a stage is open twice.** It had an amber `×2 open` beside
  the cell, on the argument that the plot carrying a duplicate is the one
  somebody has to tidy; the office asked for it gone — *"2 open 我也不要看到"*.
  The cell names each stage once and says nothing more, and picking a stage
  still closes every open row underneath, which is the tidying.
- **The confirm panel counts rows and names stages.** Every open row really
  is closed, so the count has to carry the duplicates — and the name must
  not, because "Membesar + Membesar" describes nothing.

**The board's "This round" table folds them into ONE row**, and so does its
days-left — *"这种情况请combine"*. `MJMPalms.mergeSpells` is the rule: two
entries of the same stage are one spell when the later starts while the
earlier is still open (N14, Pengambilan open twice) or within a day of it
ending (Membesar closed 16 Oct, opened again 16 Oct). The row runs from the
first start, is running if any part is, and carries the name of whoever
keyed it FIRST (*"如果都一样 就显示第一个key的人的名字"*) — and does NOT say how
many entries it was (*"不用写2 entry"*). `spellStart` makes `computeStatus` time a running stage from the
same first day — timed from the second part, a plot 57 days into a 270-day
Membesar read 258 days left instead of 213. A real gap is two spells and stays
two. The log is untouched; `tests/one_stage_in_two_parts_is_one_row.cjs`.

**The detail views still list every ROW** — the motion study and the plot
history — because that is where a duplicate is actually seen and dated.

**And the phone had it too.** `savedActs` in `Barcode_Counter`'s
`EntryTab.jsx` mapped the rows straight across, and the draft it seeds is
what `MAX_CONCURRENT` counts: a plot with a duplicate read as already running
the maximum two with ONE stage ticked, so the Field Conductor could not start
the second real one and nothing said why. It reads a Set now, which is what
`applyDailySelection` has always written. Change one, change the other.

`shared/RUN_ME_upkeep_is_membersih.sql` closes the rows underneath: an exact
copy (same plot, same stage, same start day, both open) is **deleted**,
keeping the lowest id, because it is the same entry twice; two open entries
on one stage with **different** start days are two statements, so the older
is **closed on the day the newer began** rather than thrown away. A plot
genuinely running two different stages is left alone — PALMS allows two and
that is not this.

**That file also answers what Up-keep is: Membersih.** The plot status report
of 31-Aug-2026 carried a stage that was not one of the eleven, and
`seed_palms_from_report_2026_08_31.sql` invented a twelfth as a placeholder,
saying in as many words that it was a guess. The office has now named it. The
repair repoints every plot log, every day of history and every daily status
row, then removes the placeholder — which moves nothing else, because it was
added at the END of the list on purpose so no other stage's `sort_order`
changes and no history is silently re-read. Repointing can itself collide
with a Membersih already open on that plot, so the duplicate sweep runs
after it, in the same block.

**And it found nothing, because Up-keep had already been taken off the list
BY HAND.** The board then drew those entries as **"Stage 12"** — a stage is
shown by its number only when the list has no stage of that number — and
phones still on the old list went on keying 12 into October. The office ran
`shared/CHECK_palms_stage_with_no_name.sql`, which prints the list and every
number a plot log uses that the list has not got: **11 entries on 7 plots**.
`shared/RUN_ME_stage_12_is_membersih.sql` moves them by NUMBER, and only while
no stage has the number 12. **Delete a stage from the list only after its
entries have been moved**, or they are left on a number nothing answers to.

Two things keep it from coming back, one per repository:

- **The phones refresh the stage list EVERY time the docks open**, not only
  when nothing is cached (`FloatingDock.jsx`, `PalmsDock.jsx` in the FC
  Portal). Asked only with no cache, a phone that had ever opened PALMS kept
  its old list for good — which is how Up-keep went on being offered.
- **`shared/RUN_ME_stage_12_stays_membersih.sql` files a 12 as Membersih on
  the way in**, on the plot log and the history, whatever app or version
  sent it — a phone with no signal can hold an Up-keep day in its outbox for
  days. It steps aside by itself the day a real stage 12 exists.

`tests/one_stage_logged_twice_is_not_two.cjs` drives the shipped
`shared_palms.js` and holds both pages to it — 26 of its checks fail on the
previous code.

## The photo IS the seed count, so the bag that agreed keeps it too

A bag whose AI count tallied had its photo thrown away on the spot —
`if (match) st.photoBase64 = null` — and the save wrote no `PhotoUrl` for
it either. The office pressed Count Seeds, the row went green, and the
picture the AI had just counted was gone before anybody could look at it.

**"✓ Checked · AI counted 250" with nothing behind it is a claim, not a
record**, and the bag somebody queries months later is exactly the one that
agreed at the time. Every photo is kept and uploaded now, tally or not.

It also closed a hole nobody had noticed: a row that tallied and was LATER
edited — a corrected supplier figure, a re-keyed audit count — became a
mismatch **with no photo**, because the photo had been dropped while it
still agreed. The one state where the picture is most wanted was the one
state that could not have it.

**A matched row offers the BUTTON and not the picture.** This list is read
by running down it for the row that disagrees, and a thumbnail against
every bag is what stops that working. The mismatch keeps its picture open
because it is the row to look at.

### Recount asks WHICH, and it counts the CLEAN frame

The button opened the camera, every time. So an AI count that came back
wrong — 300 against a bag of 250, with a perfectly good photo of it on
screen — could only be answered by walking back to the bag and laying the
seeds out again. **The picture was never the problem; the count was.**

Recount now offers *Count this photo again* or *Take a new photo*, and with
no photo yet it goes straight to the camera, there being nothing to choose
between. It is a dialog and not a `confirm` — two real options and a
cancel cannot be an OK/Cancel box, and a prompt somebody dismisses out of
habit is a cancel that looks like a save.

**What is shown, and what is stored as `PhotoUrl`, carries a red dot on
every seed the AI found.** Feeding that back would have it counting its own
marks and agreeing with itself for ever. So the untouched frame is kept
beside it — `sourceBase64`, uploaded as **`SrcUrl:`** — and that is what a
recount is given. Without the upload the choice would work only until the
page was reloaded. A row written before `SrcUrl` existed has none, and that
row simply offers the camera the way it always did.

`_uploadBagPhotos` is the ONE writer of both pictures, so the two cannot
come to be uploaded by different rules; the save is still the fallback for
one that failed on the day.

`tests/seed_count_roundtrip.cjs` drives all of it through the real handler
— the only stubs are the AI itself and the two canvas steps — and the one
that matters asserts the AI was handed the clean frame and not the dotted
one. **`seedAuditPhotoState` is a `const` at script scope and so is not on
`window`**, which is as it should be: everything is read off the row the
office is actually looking at.

### The picture says which bag it is, and the next one is one press away

*"当我view放大的时候 图片上面会写MJ23 然后我可以左右按上按下 按上就上一张
MJ22"*. Opened full screen, twenty bags of seeds all look alike — **nothing
in the picture said which bag it was**, and the only way to the next one was
to close the lightbox, find the row and press View again, twenty times.

So the lightbox carries the bag number at the top and an arrow each side,
and `_seedPhotoSeq()` is the sequence it pages along.

Five things in it, and three are rules this file already has:

- **THE SEQUENCE IS THE BAGS THAT HAVE A PHOTO**, in the order the rows are
  on screen, and a row with none is **SKIPPED rather than drawn empty**:
  there is nothing to show for it, and a blank frame headed MJ24 reads as a
  picture that went missing. The bag number is what makes that safe — a jump
  from MJ23 to MJ25 cannot be mistaken for anything else. Section 4 of the
  test is that one case, and it is the fixture that earns its place: a
  sequence built out of the ROWS passes every other check in the file.
- **IT DOES NOT WRAP.** A list that starts again reads as a list with more
  in it, the same reason the maintenance week stepper and the Verification
  Board both CLAMP.
- **AN ARROW AT THE END IS DIMMED, not taken away** — a button that comes
  and goes under the thumb is one nobody trusts — and with one photo there
  are no arrows at all, there being nowhere to go.
- **A STEP IS NOT A CLICK ON THE BACKDROP.** The whole sheet closes on a
  click, so an arrow that did not `stopPropagation` would page and shut in
  the same press.
- **左右 AND 上下 BOTH**, which is how the office asked for it and is right:
  a picture has no reading direction. Escape still closes.

**It opens on the DOTTED picture and PAGING KEEPS whichever of the two is on
screen.** That rule was always about OPENING, and somebody comparing seeds
under dots across three bags should not have to press Hide AI dots on each.
A bag with no clean frame falls back to the dotted one by itself, so paging
onto one is a picture and never a blank.

**Nothing to run in the database**, and no `?v=` to bump: the whole of it is
inline in `operation_batch_detail.html`, which carries the three no-cache
metas. `tests/the_bag_photo_names_its_bag.cjs` is 24 checks and **19 fail on
the previous page**, each by NAME — every reader is guarded and answers a
sentence where the element is not there, or the harness dies on the first
missing one and the rest go unasked. `SHOT=/path.png` draws it, a check
being unable to read a layout.

## The seed audit sheet prints, and it carries the damage

The office asked for a Print button: bag numbers, the supplier figure, the
audited figure, the totals and the variance — **and no photographs**, which
is right, a sheet of bag pictures is not what somebody adding up a delivery
wants in their hand.

A PDF already did almost all of it, so the one thing Print must not be is a
second drawing of the same report: two builders drift, and a printed sheet
that disagrees with the file beside it is a difference nobody can explain
afterwards. `_buildSeedAuditDoc()` is the document and the two buttons
differ only in what they do with it — Download saves it, Print calls
`autoPrint()` and loads the blob into a hidden iframe, because a popup
blocker eating a print is a button that does nothing.
`tests/the_seed_audit_sheet_prints.cjs` drives both and compares what each
one drew, line for line.

Three things that came out of it:

- **TWO variances, where there was one.** The Variance COLUMN adds up to
  audited − supplier; that figure was worked out and then never printed, so
  somebody adding the column down got a number appearing nowhere in the
  totals. It sits beside *vs expected*, which answers the other question.
- **Damage Control is Seed Planting's figure, on the Seed Audit sheet.**
  The audit says what arrived and the damage says how much of it was no
  good — same delivery, and reading them off two screens is how a count
  gets reconciled against the wrong thing. Every figure is `calcPlanting`'s
  own, off the same three inputs, so the sheet cannot say one thing while
  Tab 2 says another; the test asserts the two agree on the real numbers
  (327 of 10,500 is 3.11%, 65.40% of a 500-seed FOC).
- **The footer numbers EVERY page.** It was drawn once and said "Page 1 of
  1", true only while the report could not run over. The damage block can
  push it onto a second page, and a sheet whose second page has no footer
  while the first claims to be the only one is worse than no numbering.

**And the DAMAGED SEED PHOTOS are on it**, which the office asked for in the
same breath as "no photographs". There is no contradiction: a sheet of BAG
pictures is not what somebody adding up a delivery wants in their hand, and
the Operations Site Proof gallery is the evidence for the one figure on the
page that nothing else on it can check. Loading them made the builder
`async`, so both buttons await it. Two rules in the drawing: each photo is
sized from **its own shape**, never into a fixed box, because a damaged seed
count stretched out of proportion is a picture nobody can count anything in;
and one that will not load is **skipped and SAID**, because a sheet short of
a picture with nothing saying so reads as a count nobody photographed.
`_damagePhotosForPrint()` is the one accessor the sheet reads the gallery
through, rather than reaching into another tab's state.

**AND THE PICTURES FILL THE ROOM THEY ARE GIVEN.** Three across at a fixed
height meant two photos sat as thumbnails at the top of an otherwise empty
page while the page before them ended early — the office looked at it and
said *"不要一半一半 很丑"*. So the layout is CHOSEN rather than fixed: one,
two or three across, whichever fills the most of the room actually left.
A photo is only ever capped by the width of its column, so **fewer across
is a bigger picture**, and two photos on a page of their own come out a
half-page each instead of a pair of stamps.

Four things hold it together:

- **A layout taller than the room may be scaled down, but only to `MIN_K`.**
  Past that the grid is being bent to fill a page rather than laid out, and
  six photos would come back as one tall column of slivers.
- **The fallback scales the SHORTEST grid to the room**, never a taller one
  scaled further. The first version measured the fallback against ten times
  the room, which chose one-across and ran a 1,448pt block off the foot of
  an 842pt page.
- **The remark is measured BEFORE the pictures**, or filling the page with
  them pushes two lines of text onto a sheet of their own.
- **A row narrower than the page is centred**, so it reads as laid out
  rather than as pushed into the left margin.

**The test measures against the ROOM, never a pinned width.** A threshold on
the photo size passes or fails on how many bag rows the fixture happens to
carry, which is the one thing this layout exists to adapt to.

**And the heading goes with the pictures.** The break was measured for the
heading alone and then AGAIN, separately, for the first row of photos — so a
page with room for the words and not for a photo printed *DAMAGED SEED
PHOTOS* at the foot of one page and the pictures at the top of the next. **A
heading with nothing under it reads as a section somebody forgot to fill
in**, which on this sheet is the wrong thing to suggest. The rows are
measured BEFORE the heading is drawn and the break is taken ahead of the
pair — the same rule the Worker Record follows for a plot, where the break
goes before the run and never inside it. Which page they land on after that
is physics: a photo row is about 126pt tall, so a damage block ending within
that of the foot takes the whole section over. The lever is `MAX_H`.

### The footer owns the bottom of the page, and nothing above it knew

The office printed the sheet and said *"第一页的24被吃掉了"* — the 24 on page
one had been eaten. It is always the 24th, and that is the tell: everything
above the bag table is a fixed height, so the table always starts at 190 and
its rows are always 23.5 apart.

**`margin: { left, right }` leaves autoTable to pick the other two, and it
picks 40.** Which is `pageH - 40` — **the exact line the footer draws its
rule on**. So the table was entitled to fill page one down to 802, put its
24th row at 765.5–789, and the footer then drew its rule 12pt under it and
its line of type 23pt under that. On paper the tray trims that strip and the
row goes with it.

**The blocks AFTER the table were worse off, having no floor at all.** Only
the damage block ever checked. At 53 bags the totals box was drawn at 771 —
across the footer — and the analysis under it at **835 on an 842pt page**, so
the one figure on the sheet claiming to be the delivery and every percentage
beside it were simply not on it. Nothing said so, because the rows above
them were perfectly correct.

So there is **one floor** — `FOOT_H` is 60, `floorY` is `pageH - FOOT_H` —
and three things obey it:

- **The table is told all four margins**, `bottom: FOOT_H`. Page one now
  stops at 23 rows and the 24th opens page two.
- **`_need(h)` is asked before every block that follows**: the totals box,
  the analysis pair, the damage block (which had its own copy of this test
  and now shares the one) and the remark. It takes the next page WHOLE
  rather than drawing into the band, resuming at `margin + 20` — where the
  damage block has always resumed, so a continuation page starts in one
  place however it was reached.
- **The photo room is measured off `floorY`** instead of its own `pageH -
  60`, which was the same number written twice.

**A STUB THAT DOES NOT PAGINATE CANNOT SEE ANY OF THIS.** The test's
`autoTable` recorded the body and laid every row on one page, so a row in
the footer band — or a totals box off the foot of the sheet — passed without
comment. It paginates now, honouring the margin it is GIVEN and falling back
to 40 the way the real library does, at the real head and row heights (35
and 23.5, measured off jspdf-autotable 3.8.2). Six checks fail on the
previous code and the first of them names the office's own row:
`p1 #24 ends 789`.

And the measure is the **FLOOR, never the rule.** A check against the rule
at 802 passes over all of it — 789 is above 802 and still inside the band —
which is how the first version of this test came back green on the broken
code.

**The page now carries the three no-cache metas.** Every line of its code is
inline, so the PAGE is the deploy, and this was the second print fix in a row
that had to reach the office. One hard reload per machine.

### The panel and its pictures are ONE thing

*"这个移动去第三页 永远和照片在一起"* — the DAMAGE CONTROL panel printed on
one sheet and the trays it was counted off on the next.

The break was taken for the panel ALONE, and then the photos measured
themselves against whatever was left and moved if it was under `MIN_USEFUL`.
So a page with room for the panel and not for a picture split them: 3.11%
over here, and the evidence for it over the page. **That figure is the one
thing on the sheet nothing else on it can check** — which is why the
pictures are on the sheet at all — so the reader doing the joining up is the
whole value of the section gone.

So the ask carries the pair: `_need(DMG_H + 6 + HEAD_H + MIN_USEFUL + tailH)`,
and the photo section no longer moves itself. Same rule as the heading with
its pictures, and the Worker Record with a plot — **the break goes before the
run, never inside it**.

Two things it cost:

- **The photos are LOADED and measured before the panel is drawn**, because
  the panel cannot ask for room it does not yet know the size of. The
  `await`, the remark measurement and `_fitPhotos` all moved above it.
- **The photo room can no longer go under `MIN_USEFUL`** by construction, so
  the self-move is gone. A remark long enough to squeeze the pictures out
  gives its own space back instead and rides on its own `_need` — one line
  of text on a sheet by itself is a better fault than this one.

**THE FIXTURE IS 38 TO 43 BAGS AND NOTHING ELSE.** That is the only window
where the pair splits — few enough that the panel still fits at the foot of
page two, many enough that a picture does not. The first version of this
check used 44, which is one row past it, and passed over the broken page
exactly as green as over the fixed one. The test sweeps that window rather
than trusting the arithmetic.

### AN UPLOADED FILE BELONGS INSIDE THE BOX IT WAS DROPPED ON

The office, over the filled packing list on Seed Audit: *"upload的东西直接
进去该格子里 不然完全不知道谁是谁"*.

**THE FILE WAS DRAWN OUTSIDE THE BOX IT CAME FROM.** `#t8-filled-list` was a
SIBLING of `#t8-filled-zone`, so the chip hung under the amber dashed box,
hard left, in the gap between it and the GREEN AI-scan box above it — two
dashed boxes and a file aligned to neither. Which one it belonged to was not
answerable from the screen, and the one thing a file chip has to say is which
upload it came out of.

Three things in it, and the second is the one a later hand will undo:

- **IT IS THE SAME NODE, MOVED, never a second list.** A pre-281 batch that
  holds files has the box HIDDEN and the files shown all the same (a record is
  never hidden, only the prompt — `_t8FilledApplies`), so there is one screen
  where the chips cannot be inside it. `renderFilledPackingList` appends the
  one `#t8-filled-list` to the zone or to the wrap; a second list drawn in the
  wrap would be a second place for a file to be missing from.
- **THE BOX OPENS THE PICKER, so a chip inside it had to be guarded.** The
  whole zone carries `click → input.click()`, so once the chips moved in,
  pressing one opened the page AND the picker over the top of it, and pressing
  a cross took the file off and then asked for another. The handler ignores a
  click that landed inside `#t8-filled-list`. **A drop is NOT guarded** and
  must not be: dropping onto a chip is dropping onto the box.
- **The chips are centred in the box and the margin is toggled**, so an empty
  list leaves no gap under the hint.

**The Tab 3 census zone is deliberately NOT changed.** Its zone is a 45px cell
in a three-column grid with its own `Census` label and one card per plot per
day, so its list has nothing to be confused with and could not fit inside it
anyway.

**Nothing to run in the database.** `tests/the_filled_packing_list_is_kept
.cjs` is 32 checks and **4 fail on the previous page**.

## A lock in the stylesheet is a paint, not a gate

The office verified a Seed Audit report and said *"verified 了我还是可以
save and print"* — they could still save it.

A reviewed or verified tab takes `.mjm-locked`, and the CSS gives every
input and button on it `pointer-events:none`. That greys them, and that is
all it does. It does not stop the **keyboard** — a greyed button is still
focusable and still fires on Enter — and it cannot stop a **call**, which
is exactly what the close dialog makes: `confirmCloseBatchRecord` and
`saveOneUnsaved` reach `window[TAB_SAVE_FN[n]]()` directly. So verifying a
report, typing into it and pressing X then Leave **rewrote it**, with
nobody's signature moving.

**The refusal belongs where every route goes through**, which is
`_trackTabSave` — the one wrapper all seven tab saves already pass. Three
things in it:

- **The CLASS is the test, not a second reading of the banner.**
  `setTabLock` sets it for every reason a tab is not editable: reviewed,
  verified, and a login without the Fill in report tick. A second copy of
  that list is one more thing to get wrong.
- **It refuses as an ERROR**, which here means one thing — what you keyed
  is not in the database. So the close dialog goes on refusing to close and
  offers **Don't save**, which is the right answer for a change that must
  not be kept.
- **An explanation box is untouched.** It carries `.mjm-always-open` and
  its own Save, which is not one of the seven — the CSS above it says at
  length why that is deliberate.

**PRINT AND DOWNLOAD STAY LIVE, and that is the half the office may not
have meant.** They change nothing, and a verified sheet is the one most
worth having on paper: greying them means unverifying a report in order to
print it, which is the opposite of what the lock is for. They carry
`.mjm-review-allow` now so they work AND look like they work. If a printout
of a signed-off report is ever not wanted, that mark is the one line to
take off — but Save is the one that had to stop, and the stylesheet was
never going to be what stopped it.

`tests/unsaved_close_guard.cjs` drives the real dialog against a locked
tab: the save never runs, the tab stays unsaved, X and Leave does not
rewrite it, and both read-only buttons are still live.

### AND THE GATE THEN REFUSED THE ONE SAVE THAT HAD TO HAPPEN

The office amended a report, verified it themselves, pressed the X, and
sent the screen back: *"如果我自己amend 自己按verify 然后close 就会出现这个
按了save也save不到"*. Batch 257, the LEAVE NOW? dialog listing **Seed
Planting** with SAVE / DON'T SAVE and, in red, **DID NOT SAVE — NOTHING
LOST**.

**EVERY LINK OF THAT CHAIN WAS WORKING AS WRITTEN, which is why it took a
screenshot to find.** `verify()` writes the verification row and nothing
else — it runs no save and clears no dirty flag — then `renderBanner`
locks the tab. So the close guard saw a dirty tab, offered Save, and the
gate above refused it, exactly as that gate exists to do.

Three things were wrong at once and the sentence on screen was the
smallest of them:

- **THE REPORT WAS SIGNED OFF WITHOUT THE AMENDMENT.** The signature says
  somebody checked figures the report does not hold, and nothing anywhere
  says otherwise — which is the half that would still have been wrong if
  only the dialog had been fixed.
- **"Nothing lost" was FALSE.** The keying was on screen and nowhere else.
- **AND LEAVE COULD NOT CLOSE EITHER.** An untouched row defaults to being
  KEPT, so Leave ran the save, the save was refused, `stillDirty` held it
  and the page stayed. **Stay and Leave both did nothing** — the only way
  out was a Don't save nobody had a reason to press. The office did not
  mention that, because they never got past the Save.

**THE REFUSAL BELONGS AT THE SIGNATURE, which is the earlier act.** A
sign-off is about what is IN THE DATABASE, so `_denySignOffUnsaved` asks
`_unsavedOnTab` first and refuses, naming the tab and saying to save it.
**ONE RULE, THREE DOORS** — the tab's own Verify, a per-row Verify on tabs
3 to 6, and Mark as Reviewed; a rule living in one of them is a rule the
other two do not obey. A row tab stays UNLOCKED, so its save is never
refused, and the signature there is just as wrong.

**It does NOT save for them.** One press doing two things with different
consequences is the fault this file has a heading about — `saveTab6` can
answer with a warning and a To Do row, `saveSeedAudit` has refusals of its
own — and somebody may have keyed something they do not mean to commit.
Two presses, in the order the person already had in mind.

**And the dialog no longer offers a Save that cannot run.** The test is
`_tabSaveBlocked`, which is the SAVE's own test, so the row cannot say one
thing while the save does another: the row says it cannot be saved, says
WHY and how to get back in (`MJMReview.lockReason`, answered where the
three lock states live), and is decided as DROPPED, so Leave closes. The
refusal is in `saveOneUnsaved` as well, because a button that is absent is
a paint and not a gate.

**The state is still reachable** — a tab locked by HQ's review, or by a
login with no Fill in report tick, which the keyboard still reaches — so
that row is not dead code. A fourth case, the class on the tab with no
reason behind it, **names the banner rather than guessing**: that is the
one place on a tab that always says what state the report is in.

**NOTHING IN THE DATA RECORDS THE FAULT**, and that is worth knowing
before anybody goes looking: the verification row is ordinary and the
report simply holds the older figures, so a signature over a lost
amendment cannot be told from one over figures that were right.
`shared/CHECK_a_signature_over_an_empty_report.sql` answers the worst
outcome of it, which IS decidable — a stage signed off on a batch
carrying no ledger row for that stage at all, which is what you get when
the only keying there ever was never landed. **Nothing to run in the
database**: the whole of this change is in the page.

#### AND THE GUARD THEN FOUND THE TAB THAT COULD NEVER BE CLEAN

The office pressed Verify on 257 and sent back **nine stacked red toasts**,
every one of them *"Nothing verified — Seed Planting has changes on screen
that are not in the database"* — with the banner still reading PENDING
VERIFICATION. They had typed nothing. **`verify 不到`.**

The toast above them is the whole answer, and it is the page's own: *"**Planting
report saved** — but the figures do not tally and nobody has said why."*
257 is **7 seeds short** and the discrepancy box is empty, so every save of
that tab raises it — **as an `'error'`**.

**AND `error` MEANS ONE THING**, which the heading two above this says: what
you keyed is not in the database. So `_trackTabSave` never cleared
`_tabDirty[2]`, and **the tab could not stop being dirty by any route** —
its own success was what kept it dirty.

**IT HAD BEEN WRONG SINCE THE DAY IT WAS WRITTEN and only ever mis-worded
the X**, which is the part worth keeping: for months the cost was a close
dialog saying *"Seed Planting did not save. Nothing has been lost"* over a
report that was in the database, and an X that refused to close. **The
moment a sign-off started refusing a dirty tab, the same flag meant the
report could not be VERIFIED at all.** A gate does not create these; it
finds them.

The save's own comment says it in as many words — *"The save is not
blocked"* — so it is a **`'warn'`**: amber, ⚠️, not a failure. Nothing else
moved, and the report still does not read as complete until the reason is
written.

**THE SHAPE CHECK MISSED IT BECAUSE THE TYPE IS A TERNARY.**
`a_warning_is_not_a_failed_save.cjs` looked for the literal `'error')`, and
this call ends `needsFollowUp && !_gap.note ? 'error' : 'success')` — so the
pattern never matched, in the one file it was written to sweep. It matches
`showToast(… 'error' …)` anywhere in the call now, which takes the sweep
from the three known saves to this one as well, **and it strips the comments
first**, because this page explains at length why a warning is not an error.
Same trap, fifth time.

`tests/a_verify_does_not_sign_off_unsaved_keying.cjs` drives the real page
through the office's own path; **23 of its 39 checks fail on the code before
the guard, and 16 of its 42 on the code with the guard and not this** — the
second run being the office's dead end exactly: the save warns as an error,
the tab never clears, and the verify can never go through. Section 2 calls
the REAL `savePlantingTab` with the discrepancy box empty, because a stub
would have proved nothing about the one thing they were stuck on. Several of
those failures are a CASCADE — the save is refused because the verify locked
the tab underneath it — which is the fault reproducing itself, and
*Leave closes the batch rather than refusing for ever* fails there too,
which is the trap nobody had noticed. `unsaved_close_guard.cjs` asserted
that trap in as many words (*"and the dialog is still there"*) and was
corrected: what it was really protecting is that Leave does not REWRITE a
signed-off report, and it still holds that.

### AND A ROW SOMEBODY SIGNED WAS NOT SHUT AT ALL

The office, with a crop of two 1st Culling rows each carrying **✓ VERIFIED BY
ESTHER WONG SZE QI · 16 DEC 2026** over a date box and a Dead box still white
and live: *"如果我已经verify了 就不能直接改里面的号码 一定要unverify先"*.

**EVERYTHING ABOVE THIS LINE IS ABOUT THE TAB LOCK, AND THAT IS THE WHOLE
REASON THIS WAS MISSED.** `setTabLock` shuts a tab for the three reasons a TAB
is not editable — HQ review, the tab-level signature, a login with no Fill in
report tick — and tabs 3 to 6 verify **per ROW**, so `renderBanner` says in as
many words that they *"don't lock at tab level"*. A row sign-off therefore drew
a chip and locked nothing, and the next Save wrote whatever was in the box with
the signature still sitting on it.

**THE MACHINERY WAS ALREADY THERE AND HAD NEVER BEEN POINTED AT A SIGNATURE.**
The Month Lock Calendar has put `.mjm-locked` on a SINGLE ROW of those four
tabs since it was written — `rowLocked` in Tab 4's `addCullRow`, Tab 5's and
Tab 6's row builders and Tab 3's tray row — and the CSS greys every input,
select, textarea and button inside it. So this is the same class, applied by
`decorateRows` from the one place that already knows which rows are signed.

Six things in it, and four are rules this file already has:

- **TWO LOCKS, ONE ROW, ONE OWNER EACH.** The render sets the month lock and
  `_setRowVerLock` sets the signature lock, both as `.mjm-locked`, with
  `data-row-ver` marking the one that is OURS and `rowVerWas` remembering
  whether the row was ALREADY month-locked. So Unverify takes back only what it
  put on, and a row that is both does not spring open the moment its signature
  is withdrawn.
- **THE FIELDS ARE DISABLED, NOT ONLY GREYED.** `pointer-events:none` stops the
  mouse and does nothing whatever about the keyboard — a person tabbing through
  the form lands in a signed row's box and types, which is the path this is
  actually about. A disabled field leaves the tab order altogether and `.value`
  still reads, so the save writes the signed figure back exactly as it stood.
  **Only what we disabled is put back** (`data-rowver-off`), or Unverify would
  open a box something else had shut for a reason of its own.
- **A SHUT ROW IS STILL SAVED, NEVER SKIPPED.** `safeReplaceLogs` clears every
  row of the type on each save, so a row the save stepped over would be
  DELETED — which is the fault batch 249 already was, one tab along. Section 7
  of the test is that and nothing else.
- **A REJECTED ROW IS NOT LOCKED.** Amendment Required is the screen asking for
  the figure to be changed, so shutting it would be the one shape of wrong this
  must not have. The drawing has always given a rejection precedence over a
  signature and the lock follows it.
- **THE UNVERIFY BUTTON IS THE WAY OUT AND MUST STAY LIVE.** It is a `<button>`
  inside the row, so `.mjm-locked button:not(.mjm-review-allow)` would grey it —
  it carries `.mjm-review-allow` already, as every control on that strip does,
  and the test asks for it by name.
- **TAB 3 IS BUTTONS, NOT BOXES**, so greying is not enough there: a card is
  edited and DELETED through `toggleT3EditRow`, `saveT3EditRow` and
  `deleteT3Row`, and its census and drone maps through writers that asked
  `_t3CardLocked()` — which could only ever answer about the TAB, and tab 3's
  tab is never locked for a signed card. It takes the card index now. **The
  refusal names EVERY reason that applies**, because the month lock is on the
  TRAY ROW and the signature on the CARD and both can hold at once (batch 263's
  N4 is that shape); a message naming only the first one found sends somebody
  to clear it and straight into the second.

**WHAT IS NOT CLAIMED, named rather than buried: this is the same strength as
the lock beside it, not more.** The tab lock's own gate is
`tab.classList.contains('mjm-locked')` read inside the save, so a console call
that strips the class defeats either of them; what both stop is every path a
person has. The culling tabs' month lock has been paint ALONE since it was
written — no save of theirs has ever asked it — so a signed row is now shut
harder than a settled month is, which is the right way round and is where a
second pass would start.

**Nothing to run in the database**, and no `?v=` to bump: the page carries
every line of its own code inline and already has the three no-cache metas.

`tests/a_verified_row_is_shut.cjs` is 32 checks and **11 fail on the previous
build**, each by NAME — every reader is guarded, because a check that dies
takes the file with it and leaves the rest unasked. **Section 1 is the CONTROL
and the rest means nothing without it**: an unverified row must still be
keyable, or a lock that simply shut everything would pass every check below.
Two things it had to learn: the harness must call `MJMReview.boot()` ITSELF —
the stub resolves `getSession` in the tick the document is parsed, so the
page's own call lands before the review IIFE at the foot of the file has
evaluated and its try prints *MJMReview is not defined*, leaving every row
reading **Awaiting verification** with no buttons on it; and section 5 asks for
the FIELD rather than the class, since the month lock is CSS and nothing else,
so on a build where a signature locks nothing the class alone says nothing and
that section passes green over the very thing it is for.

#### AND THEN IT SHUT A BUTTON THAT ONLY LOOKS: verify了还是要可以按show

The office, over their own U7 Transfer Data card carrying ✓ VERIFIED BY
ESTHER WONG SZE QI · 14 NOV 2026, BALANCE 836, TOTAL TRANSFERRED 280, with
its **Show** button greyed: *"verify了还是要可以按show"*.

**THE LOCK DID EXACTLY WHAT IT WAS WRITTEN TO DO, and that is the lesson
rather than the fault.** `.mjm-locked` greys every `button` inside it that
does not carry `.mjm-review-allow`, and a Transfer Data card is verified in
its own right (`PLOT|transfer`) — so the signature shut the card, which is
right for **+ Another from U7**, and wrong for **Show**, which unfolds
movements that are already there and writes nothing anywhere.

**A VERIFIED CARD IS THE ONE MOST WORTH LOOKING INTO, which is why this
reads worse than it sounds.** The card folded says three things — the plot,
its balance, how much has gone — and the movements behind that 280 are
detail by design. Once signed, the one card whose figures somebody is
checking was the one card whose list could not be opened.

**IT IS THE RULE PRINT AND DOWNLOAD ALREADY WON**, one heading up: a
read-only control stays live under a lock, and the only question is which
controls those are. So the fix is one class on one button, and **the sweep
is what earned its place** — driven rather than reasoned about, by locking
the row and listing every greyed button with its handler. It found two
more:

| | |
|---|---|
| **Show** on the Transfer Data card | the office's own. `toggleT6TransferPanel` toggles `hidden` and remembers which cards are open, and that is all it does. |
| **🔍 View** on a Seed Audit bag | a verified Seed Audit locks the WHOLE tab, and **a bag that TALLIED shows the button and no thumbnail** — so the picture behind *AI counted 250* could not be looked at at all once anybody signed, on the one tab whose own heading says THE PHOTO IS THE SEED COUNT. |
| **👁** on a Tab 3 edit map | reachable in one way — somebody opens Edit and the card is signed from the strip under them — and in exactly that moment the map is what they were checking. |

**THREE THINGS WERE LEFT SHUT ON PURPOSE**, and each is a write wearing a
read-only-looking verb: `openActionLog` and `toggleT3AdjTray` both OPEN A
FORM that writes, and `toggleT3EditRow` is Edit, which the test already
holds to refusing by name. **A fold is not read-only because it is a fold**
— it is read-only when what it opens cannot change anything.

**AND `viewT6Doc` NEEDED NOTHING**, which was checked rather than assumed:
the maps panel is an overlay OUTSIDE the row, with a read-only state of its
own (`t6GalleryLocked` hides Add, Replace and Remove and keeps View), so no
row lock ever reaches it.

**WHAT THE TEST HAD TO LEARN, and both make a check pass over the thing it
is for:**

- **`el.click()` IS NOT A PRESS.** It runs the handler whatever the
  stylesheet says, so *pressing it opens the list* was green on the broken
  build — over a button `pointer-events:none` had made unreachable, which
  IS the fault. `elementFromPoint` at the button's centre is the honest
  question: if somebody put a finger there, what would they hit. A failure
  now prints what it hit, because an element OVER the button and a button
  with **no box at all** want opposite answers.
- **THE SUB-TAB HAS TO BE THE ONE THE OFFICE IS STANDING ON.** Tab 6 opens
  on Main Culling and the Transfer Data panel is `display:none` behind it,
  so the card has no box, `elementFromPoint` answers the modal backdrop,
  and the whole finger check is about something nobody can see.

**Nothing to run in the database**, and no `?v=` to bump: the page carries
every line of its own code inline. Sections 8 and 9 of
`tests/a_verified_row_is_shut.cjs` take it to 49 checks, **3 red on the
previous build**, the first in the office's own sentence. **Each section
opens with its own CONTROL and rests on it**: *+ Another from U7* and *🗑
Delete* going dead are what prove the lock landed at all, since Show and
View carry `.mjm-review-allow` and are live by construction — a section
without them would pass just as green on a build that locked nothing.

## A tray empties every way the seedlings leave, not two of them

Tray Status read **P3 · 230 (81)** over a batch with nothing standing in P3,
and the office checked it before saying so.

`shared/shared_tray_stock.js` knew two ways out of a tray: the 1st culling
and the transplant. Life of Seedlings has known four since it was written —

    preBalance = planted - cull1 - trans - salesPre + calibrationPre

— and **the two missing ones are not rare.** A batch SOLD out of the tray,
and a batch whose pre-nursery count was corrected by an approved
calibration, both went on standing in a tray here. Its own arithmetic was
then too big, so the cap below it took nothing off, and the phantom was
parked on whichever tray happened to survive the trim.

Batch 230 is the batch this file already names for exactly that: an approved
**minus 1,000 against tray P30**, *"Sold out 1,000 Pre nursery seedlings (DO:
01605)"*. Its standing read a thousand too high and the remainder had to land
somewhere — P3, which was the only other tray it had ever been in.

Three things in the fix:

- **The tray the row NAMES is moved, not only the batch total.** The trim is
  a fallback for a movement nothing can place, and its "largest tray first"
  is a guess by construction — the file says so in its own words. A
  calibration keyed against P30 is not a guess, so P30 gives its holes back
  and nothing has to be apportioned.
- **An unapproved calibration moves nothing**, here as everywhere, and a
  calibration against a FIELD plot is not a tray's business — those
  seedlings left as a transplant and taking them off again is one loss
  twice. The same split `calibrationPre` makes.
- **`salesLinesOf()` flattens a delivery order once.** Five lines per order
  and a cancelled-order test (`'Cancelled'` with the capital, or
  `[CANCELLED]` in the remark) are two rules that must not be written per
  caller.

**Both screens pass all four**, and the test reads the two call sites to say
so: a caller short of an input is the thinner copy all over again.

`shared/CHECK_what_is_standing_in_each_tray.sql` is the size of it — every
batch that moves, term by term, with what each of its trays is left holding.
A batch whose gap is NOT its sold plus its calibration is the interesting
one, and the term columns say which of them is doing it.

`tests/a_tray_loses_every_way_they_leave.cjs` drives the shipped file with
230's own figures and holds the before and the after side by side.

### And the keyed Double-Tone count is a way IN

Bird Eye View PN read **83,052** against the Summary Report's Pre Nursery
balance of **83,589**, and the whole 537 was two batches: 275 (323) and 276
(214), their keyed *Double Tone Quantity in Nursery* (`DTone_Nursery_Qty`).
The report fills DOUBLE-TONE with that figure (`dtoneNewest`), and Tabs 3 and
4 add it to the planted total, because those seedlings are EXTRA to what was
planted. The tray rule did not know it, so a transplant out of DOUBLE-TONE
took the batch 323 below what it has and the trim took that off P45.

`compute()` takes `dtone` (the `DTone_Nursery_Qty` rows, newest per batch
wins) and puts it into the tray whose letters read DOUBLETONE; a
`Transplanted_DoubleTone` arrival is not counted beside a keyed figure, the
report rule. **All three callers pass it** (batch report, batch list, Bird
Eye View), `?v=2` on all three. `shared/CHECK_bird_eye_pn_against_the_report.sql`
compares the two per batch: a TOTAL row and nothing under it is right (it
read 83,589 both sides after the fix). Nothing to run in the database.

## A typo must not lock the row that would fix it

A date box takes four digits for the year and somebody keyed two, so a 3rd
Culling came out dated **21/02/0026**. Every month of year 26 is two thousand
years past its auto-lock date, so `isDateLocked` said yes, the row took
`.mjm-locked` — and that disables every input on it, **including the date box
the wrong year is sitting in**.

There was no way out from the screen either. The Month Lock Calendar can
force a month open, but it lists real years and nobody is going to scroll to
year 26. The only route left was a hand-written UPDATE against the ledger,
for a slip of the keyboard.

**The calendar exists to stop somebody changing a month that has been settled
and paid.** Year 26 was never settled and never paid, so locking it protects
nothing and strands the error on screen for good. `isKeyedWrong()` in
`shared/shared_month_lock.js` is the escape: a date outside **2000–2100** is
not treated as a date at all, the row stays open, and the person who keyed it
puts it right.

The band is **deliberately wide**. This is not a validity check and must not
start refusing dates somebody meant — it is only the span outside which a
year is certainly a slip. A year INSIDE it is the calendar's business alone,
and the test says so by comparing against `isMonthLocked` rather than
restating it.

Two things beside it:

- **The boxes name the range they accept** (`min`/`max` on the culling date
  inputs), so the picker will not hand one back, and a row already carrying
  one says **⚠ Check the year** on its face rather than looking ordinary.
- **`shared_month_lock.js` was loaded with no `?v=` on all four pages.** It
  carries one now, so the next change to it is deliverable instead of
  depending on a hard reload per machine.

`shared/CHECK_dates_with_an_impossible_year.sql` sweeps every batch for the
rest of them — `transaction_date`, `CullDate:` and `Date:` each on their own
line, since a row can be wrong in one and right in another. It suggests the
obvious repair for a two-digit year and names anything else for a person to
decide; **nothing applies the suggestion**, because correcting it on the tab
is what rewrites the rest of the remark correctly at the same time.

`tests/a_typo_year_does_not_lock_itself.cjs` holds it.
## An overdue round is cleared by the work, never by the calendar

A to-do row on the auditor portal asked one question: was this plot
audited INSIDE the window? For a window still open that is right. For one
that has CLOSED it is unanswerable for ever — *"audit B01 between 1 and 5
August"* cannot be satisfied in October.

So an auditor who walked the plot **had done the work and the row stayed**,
listing every plot, reading "lewat 68 hari", and nothing they could do
would ever clear it. Every overdue row on the board was in that state, and
the office found it the way anybody would: by auditing the plots and
watching the list not move.

**A CLOSED window takes the batch's LATEST audit, whenever it was done** —
the range opens at the beginning of time and runs to today.

The lower bound used to stay on the window, on the argument that an audit
from before it opened belonged to the round before this one and must not
close two. **The office overruled that**, and N02 is what the old bound
looked like on screen: batch 244 walked 30 Sep, inside September round 3,
cleared; batch 253 walked **22 Sep** — round 2's slot — so round 3 stayed
red over a plot somebody had walked eight days earlier, and nothing 253
could ever be given would close a window that shut on 30 September. Their
words: *"latest audit clears every overdue round (if is not audit on time).
but as long as not yet audit, it will still showing there."*

Three things hold it together, and the first two are the price of the third:

- **An OPEN window is unchanged**, and must stay so. Letting an old audit
  answer a round nobody has walked yet would mark work done before anybody
  had the chance, which is the one direction this board must never be wrong
  in. `tests/late_work_clears_the_backlog.cjs` asks `missedRounds()` of
  **next month** to tell the two apart: widen the lower bound everywhere and
  it reports three missed rounds before the month has begun.
- **A batch with NO audit at all is untouched** and stays on the board. That
  is the second half of the office's sentence, and it is the only thing the
  rule still refuses.
- **What this costs.** A batch audited once and never again now clears every
  overdue round it accrues, so it shows on the board only while a round is
  actually OPEN — one day a month on the MN plot schedule. What keeps it
  visible is the missed-round record: every one of those rounds is filed in
  Audit History under the month that owed it, so a plot nobody walks does not
  go quiet, it accumulates a missed round every round. That is the trade the
  office chose with the consequence in front of them.

**The board and the plot page no longer answer the same question, and that
is now deliberate.** They were put in step on purpose — a green card and a
quiet to-do row saying one thing — and this rule separates them: the board
asks *"is anything on my list"*, where an overdue round cleared late is off
it, while the card asks *"has this batch been walked in the round now due"*,
which an audit from last month does not answer. So N02 can be absent from
the board and still read **⟳ Round 1 due · last audited 22 Sep**. The card
keeps the safe direction — it shows the auditor the last reading before they
take the next one — and `currentWindow()` is untouched.

The office's rule for the rest of it, in their own words — *"if auditor was
late and do the latest one, then the old records will be clear too but
recorded as missed audit. As it is no meaningful to audit back also."* So:

- **The row goes.** A list of work nobody can do is a list nobody reads.
- **The fact stays.** `missedRounds()` runs the two tests side by side —
  strict, the real window, and the extended one that clears the row — and a
  nursery that passes only the second is a missed round. It is filed in
  **Audit History under the month that OWED it**, never under the month the
  late work happened: a missed August round is a fact about August. A month
  whose only entry is a missed round still opens on the arrows, or the one
  month somebody needs to see would be the one they cannot reach.

Three things to know before touching this:

- **Three callers, one range.** `nurseryState` (does the row stay),
  `_plotsHtml` (which circles under it) and `plotsOwed` (the count and the
  progress bar) each worked the two dates out for themselves. They all go
  through `winRange(o, y, m, strict)` now — a row that clears while its
  circles remain, or a count that disagrees with the list under it, is
  worse than the bug was.
- **The date-loop fallback had to move too.** It runs when the batch roster
  cannot be read — offline, or an RLS refusal — and leaving it on the
  window alone meant the one screen least able to explain itself showed a
  backlog nothing could clear.
- **Maintenance is not in it.** A maintenance row exists because a deadline
  has pending work on it, so there is no window to be outside of.

`tests/late_work_clears_the_backlog.cjs` drives the real page in a real
browser and holds all of it — a plot walked late drops off, a plot nobody
walked stays on, an audit from before the window opened clears it and is
recorded as missed, and nothing clears a window that has not closed yet.

## An alert is per BATCH, because a Plot Condition audit is

The back office alert board showed nothing but Papan Tanda, and the
office asked why Plot Condition had gone quiet. It was not a clean month.
Every reading but one was being thrown away before any filter ran.

`latestPerPlot()` keeps the newest row per thing, which is right — only
the latest reading of a thing is its current state. **The trap is what
"a thing" means, and it is not the same for both tables.**
`audit_script.js` says it in its own words: *"The main nursery tracks
work batch by batch: a plot holds several, each with its own age and its
own audit. Pre Nursery does not work that way."* So:

- **Papan Tanda** is one sign per PLOT. The plot is the unit.
- **Plot Condition** in the main nursery is one row per plot per BATCH.

Collapsing plot condition on the plot alone kept ONE row of the seven a
plot might carry, so a rat found on batch 253 in B01 vanished the moment
batch 268 was saved and came back clean. **And it was not even the latest
reading**: a plot's batches go up in ONE insert — the batch queue holds
them until the last one — so `created_at` differs by milliseconds and
whichever sorted highest is the one that survived. Which alert you got
was effectively arbitrary.

**Papan Tanda was unaffected, and that is exactly why it was the only
thing left on the board.** Pre Nursery's plot condition was unaffected
too, being audited plot by plot — it simply happened to be clean, which
is why the fault read as "only papan tanda works" rather than "only the
main nursery is broken".

Four things in the fix:

- **`keyOf` is PASSED, never guessed.** The next table to use this has to
  say what its unit is, rather than inheriting an assumption that was
  only ever true of one of them.
- **The query has to ask for what the key reads.** `batch` was not in the
  select at all, so keying on it without that would have made every key
  end in an empty string and changed nothing — the quietest possible way
  for this fix to look applied and do nothing.
- **The card counts PLOTS and the pill names the BATCH.** "2 plots
  affected" is what somebody walks to; the batch is what the reading was
  taken of, and a plot flagged on one batch and clean on the next is not
  a flagged plot.
- **The notification fingerprint carries the batch**, or a second flagged
  batch on an already-flagged plot raises nothing.

`tests/an_alert_is_per_batch.cjs` lifts the shipped `latestPerPlot` out
of the page and drives the office's own case — three batches on B01, the
rat on 253, all saved in one insert. Eight of its checks fail on the
previous code, and two of them drive the OLD behaviour directly to show
what it cost.

**`audit_sw.js` precaches `audit_admin.html`**, so `VER` is bumped in the
same commit or the board reaches nobody.

### And the thing the auditors were actually finding was on no test at all

The per-batch fix was right and changed nothing the office could see, so
they asked again. Three checks, in the order the house rule says: the
current month (`CHECK_why_no_plot_condition_alert.sql`) came back **107
readings, 0 flagged**; every month ever (`CHECK_the_alert_board_every_month
.sql`) came back **142 readings, 0 flagged, 0 hidden** — the board had
never raised a Plot Condition card in its life, so the collapse fault had
simply never bitten. Then the census
(`CHECK_has_a_plot_ever_read_anything_but_clean.sql`) answered it:
**140 of the 142 readings are not clean, and not one of them was on the
board.**

**The form asks four things and the board tested three.** The module card
above it has always promised *"Pest, animal damage, disease and leaf
colour"*, and `disease` was on no test and **not even in the select**. So
**76 readings of Banyak bintik and 40 of Sedikit** — 116 of 142 — were
walked to, tapped in, and shown to nobody. Rats and pests really are
`Tidak Ada` everywhere and leaf colour never reaches 4, so disease was the
*only* thing the auditors were finding, which is why an empty board looked
exactly like a clean nursery.

Three things in the fix:

- **BANYAK ONLY, the same threshold as its sibling pest**, and the count is
  the argument: Sedikit as well is 116 plots, which is the whole nursery,
  and a board listing every plot is a board nobody reads. Sedikit is one
  string away the day the office asks.
- **The exact equality is what keeps the sentinel out.** A declined audit
  stamps the whole `No Audit Required — Culling Plot` string into all four
  columns, and that is not a reading of a disease. An `indexOf`, a `LIKE`
  or a truthiness test would put five culling plots on the board as
  diseased. **The first version of the census had exactly that bug** and
  printed those five as the worst rows on the page — `declined` is counted
  on its own now.
- **The check and the board have to agree.** The census marks a value with
  what the board does about it, so a threshold changed in one and not the
  other is a check that lies about the screen. Section 6 of
  `tests/an_alert_is_per_batch.cjs` holds the select, the test and the
  sentinel.

**And the select is now asserted by the BATCH alone, not by the whole
column list.** Adding `disease` broke that check for the wrong reason —
a column list typed out in a test is a list that will be wrong, which this
file already says of a column list typed out in a row.

## A round that has passed is not carried. Only maintenance is.

The board used to rescue every overdue round from the last three months
onto today's list. For a plot somebody simply had not got to yet that is
right. For a plot nobody has EVER walked it stacks: N15 had never had a
Seedling Height audit, so the board drew **AUG R-1, AUG R-2 and SEP R-1**
one above the other, three rows asking the same question, above October's.
The office said it in one line — *"remove all aug and sep audit to do"* —
and the shape of that sentence is exactly what they had said of papan's
two rows before: *"this 2 already passed, no need to show."*

So `carriedOverdue()` carries **maintenance and nothing else**. Papan
already left for a reason of its own — a two-month roster asks about
September in October's row, so carrying September listed the same plots
twice — and Plot Condition and Seedling Height now follow it on the plain
judgement rather than on the window.

**MAINTENANCE IS NOT A ROUND**, which is why it stays and why that is not
an inconsistency. Its row exists because a deadline has pending work on
it, so there is no window to be outside of, and dropping one would hide a
task the maintenance module can still see. The one thing that retires it
is an audit against its `task_id`, or an admin closing it with the ×,
which writes a record carrying a name, a date and how overdue it was. An
automatic drop would take that record away. The office was asked and said
so: leave the × to do it. `MAINT_OCCURRENCES` also depends on this —
`loadMaintTimeline` appends past-month buckets precisely so
`carriedOverdue()` can bring an older deadline forward, and its own
comment says that.

**WHAT IT COSTS, and the office chose it with this in front of them.** A
round nobody walks shows only while its window is actually OPEN — one day
a month on the MN plot schedule. A plot never audited at all, N15 being
the live one, is on no row between rounds, where before it stacked. That
is the same trade already made for the late-work rule one section up, and
it rests on the same thing: **the FACT is not lost.** `missedRounds()`
walks the months itself and does not read `carriedOverdue()`, so every
missed round is still filed in Audit History under the month that owed
it. **That is now the only place a plot nobody walks accumulates**, which
makes the monthly report the thing to read rather than the board.

Two things to know before touching it:

- **It is ONE line** — `if (o.mod !== 'maint') return;` — and the test
  asserts that line, because a rule half-applied across three modules is
  how one of them quietly goes on stacking.
- **`audit_sw.js` precaches `audit_home.html`**, so a change to the board
  reaches nobody until `VER` is bumped. It is a date plus a counter
  (`mjm-26102301`); somebody may have bumped it already today, so take the
  next one above everything in use.

`tests/papan_list_spans_two_months.cjs` holds both halves: no round module
carries a past month, and `carriedOverdue` says so in one line.

## Papan tanda is two months wide, because a sign goes up after the plot does

The papan roster was the current calendar month: the plots the ledger
says were transplanted (or, in the Pre-Nursery, planted) since the 1st.
One month is too narrow for the walking. A plot transplanted on the
**28th** gets its sign nailed up days later, and on the **1st** it fell
out of the list entirely — audited or not, with nothing saying it had
gone. The office asked for both months on one screen: *"so i can see sep
transplanting plot and oct transplanting plot. So our auditor just based
on this to audit plot needed."*

So the window opens on the **first of the PREVIOUS month**, and it is
written twice:

- `_papanWindowStartISO()` in `audit_papan_script.js`, which is what the
  module page queries the ledger with (`transaction_date.gte.`);
- `_papanWindowStartISO()` in `audit_pending.js`, which is what the home
  board's to-do row and its plot chips are built from.

**Change one, change the other.** A plot inside one window and outside
the other is a to-do row with no card to open, or a card nothing ever
asked for. `tests/papan_sees_both_months.cjs` runs BOTH shipped copies
over the same days and compares, the January-reaches-into-December case
included.

**AND IT IS TWO MONTHS AS AT THE ROW, NOT AS AT TODAY.** The office
put the rule plainly: *"oct audit papan tanda then it will appear the
plot that transplant on Sep and Oct; nov audit papan tanda then it will
appear the plot that transplant on oct and nov."* The window therefore
has to be anchored on the month the row is ABOUT. The first version
anchored it on today, and the board carries an unfinished round forward,
so in October it drew **three** Papan Tanda rows — AUG 2026 overdue, SEP
2026 overdue and October due now — each listing the **same six plots**,
every one of them tagged SEP 26. A round that closed on 20 August cannot
be owed a sign that went up in September: that row was asking about
plots which did not exist when it was due, so nothing an auditor did
would ever clear it and it never left the board.

So `plots()` and `papanPlacedOn()` take an **`asOfISO`** — the row's own
month — and `_papanWindowStartISO` / `_papanWindowEndISO` move with it.
Two things in that:

- **The UPPER bound was missing altogether.** Without it a September row
  lists October's plots as well, which is the same fault pointing the
  other way.
- **Three callers, one month**, the same rule `winRange` already
  follows: `nurseryState` decides whether the row stays, `_plotsHtml`
  draws the circles under it and `plotsOwed` counts them. They share
  `_asOfMonthISO(y, m)`, because a row that clears while its circles
  remain is worse than the bug was.

A month that owed nothing now comes back empty and the row leaves the
board on its own. Only papan reads `asOfISO`; the other three modules'
rosters do not move with the calendar, and the module page omits it
because it only ever shows now.

**AND A PAPAN ROUND IS NOT CARRIED FORWARD.** Every other module's
round asks about ONE window, so a round nobody walked has to be carried
onto the current board or the work disappears. Papan's roster is two
months wide by itself, so October's row **already asks about every plot
transplanted in September** — carrying September's row asks the same
question twice, and August's a third time where the windows overlap. The
office saw B03, B06, N08 and U04 under an AUG 2026 row and again under a
SEP 2026 one, above October's, and said of both: *"this 2 already
passed, no need to show."* The two-month window IS the catching up,
which is what it was asked for.

`carriedOverdue()` skipped `papan` **and nothing else** when this was
written. It now carries MAINTENANCE and nothing else — see the section
below, where the office extended papan's outcome to the other two rounds
on a reason of their own. **What it costs:** a plot placed two months
back or more and never audited is on no row at all, because it is
outside the current window and there is nothing left on the board that
could ask for it. A round done LATE is still filed in Audit History as a
missed one: `missedRounds()` walks the months itself and does not read
that list.

**And the strip has to SAY which month.** Two months of plots drawn as
one run of identical circles answers a question nobody asked — the
office wanted to tell September's from October's. The circles are
ordered newest month first with a small tag above each run, and
`MJMAuditPending.papanPlacedOn(nursery, plot)` is what supplies the
date. It is an accessor of its own rather than a field on `plots()`: the
other three modules want a list of codes, and widening the one function
they share to carry something only papan reads is how a shared function
becomes four. A plot the roster cannot date is tagged as undated and put
LAST, never dropped and never filed under a month nobody checked.

**Which page the auditor is actually on matters here.** The papan module
has no landing list of its own — `init()` redirects to `audit_home.html`
unless the address names a plot — so the strip on the To Do card IS the
papan plot list. The module page's own grouped list is reached by
`?admin=1` or `?from=manage` and is kept in step with it rather than
being the thing people see.

**The window change is what forced papan into the round rule.** That
rule — "A batch is not audited for ever because it was audited once",
below — deliberately left papan out, and the note said why: its roster
was *this month's* placements, so the roster was already round-shaped
and "ever audited" could not disagree with "audited this round". Two
months breaks that. A plot transplanted and audited in September now
rides into October's roster, and the old test would have drawn it green
while the home board, which asks about the round's own dates, went on
listing it as owed. So `getAuditForBatch` asks
`MJMAuditSettings.currentWindow` like the other two, `_papanRoundFor` /
`_papanInRound` / `_papanRoundSuffix` are the third copies of
`_roundNow` / `_inRound` / `_roundSuffix`, and the count pill says which
round it is counting. `getLastAuditForBatch` is the other half: the card
and the chip still show the last reading, because an auditor wants it in
front of them before they take the next one, and Batch Info keeps the
EVER question because it is a register and not a to-do list.

`tests/papan_list_spans_two_months.cjs` drives the real board and the
real module page in a real browser — one plot per month, so a row
reaching outside its own window is caught by NAME rather than by a
count.

## A batch is not audited for ever because it was audited once

The other half of the backlog, and the one the office actually saw: N02
sat on the to-do list owing Plot Condition round 3, and the plot page
showed three cards — batch 244 green, 253 green, 230 Not Required. Every
one looked finished. *"I saw got audit done but still show in the to do
list. You see is done."*

**The to-do list was right.** 253 had last been audited in round 2. The
plot page was the one not saying enough:

    const audit = records.find(... batch matches ...);
    const done  = !!audit;

ANY audit, EVER. So a batch audited once was green in every round after
it, for ever — and the only screen that knew otherwise was the board,
which names a PLOT and not a batch. An auditor who opens the plot, sees
green and walks away is how a round stays open for months.

The grid above the cards asked the same way, so `isBatchAudited` /
`isPlotAudited`, the corner badge, the plot cell and the "N / M audited"
count were all saying done as well.

Both ask about the round that is currently owed now —
`MJMAuditSettings.currentWindow(scope, mod, todayISO)`, the latest window
whose first day has arrived, extended to today once it closes. **Same
range the board asks on**, which is what makes a green card and a quiet
to-do row the same statement.

Four things in it:

- **The record is not hidden.** A lapsed batch keeps its card, its photo,
  its chips and its edit button, and reads *"⟳ Round 3 due · last audited
  22 Sep"*. It is the auditor's work and the last reading is what they
  want before taking the next one; it has simply stopped being an answer
  to the question this round is asking. Tapping it opens a NEW audit —
  editing September does not answer October.
- **The card shows `date`, not `created_at`.** It printed the insert
  timestamp, while every list that decides anything reads `date`. Two
  screens quoting different days about one record is how somebody comes
  to trust the wrong one.
- **It fails back to the old question.** No settings module, or a module
  with no rounds, and `done` is "ever audited" again. Showing too much is
  the safe direction: re-walking a done batch costs an hour, a batch
  silently marked done costs a month.
- **`_localISO()`, not `todayISO()`.** `toISOString()` is the day before
  in Malaysia for the whole of the early morning — harmless for stamping
  a save, an off-by-one round on the day a window opens.

Plot Condition and Seedling Height are two copies of this card and two
copies of the grid test. Change one, change the other. **Papan is in it
now too** — it was left out while its roster was one month, which made
its own rule round-shaped by accident; the two-month window took that
away. See the section above for what moved.

`shared/CHECK_which_batch_still_owes_the_round.sql` names every batch
behind its own plot, on every plot and both modules — the plot was
audited more recently on a different batch, so somebody walked it and
this one was not done. It also counts audits filed against a plot the
ledger has nothing standing on, which are invisible to every list in the
system.

**And the grid count has to SAY which round it is counting.** The first
thing the office asked after this shipped was why the work was done and
the outside said not yet: B01 read *"0 / 7 Diaudit"* over seven cards
each showing an audit from the 1st. Both screens were right — those
audits closed the round they fell in, and October round 1 had opened on
the 10th since — but a bare `0 / 7` reads as *the work has vanished*. It
now reads **"0 / 7 audited · Round 1 · due 10 Oct 2026"**, deadline
included, because "Round 1" alone does not tell anybody whether they are
late. `_roundSuffix()`, one in each of the two module scripts.

**A record dated 1 October is not an October audit.** The round open on
the 1st was September round 3 — still open, because an overdue round is
cleared by the work and not by the calendar. The office said it in one
line: *"it should be 30th Sep audit, just the auditor late audit."* So
the record is saved under its own date, it answers the 30 Sep round, and
the plot reopens for the next one — three facts that were all true and
none of which the card said. It reads

    ⟳ Round 1 due · last audited 01 Oct 2026 · late for the 30 Sep round

`MJMAuditSettings.roundOf(scope, mod, dateISO)` is `currentWindow` asked
on the DAY OF THE AUDIT rather than on today, so there is one rule and
not two, and `late` is the audit landing after that window closed. Said
only where it WAS late: on a record inside its own window the date
already says everything, and a tag on every row is a tag nobody reads.
Audit History carries the same line, because that is where somebody goes
to see what was done and when it was owed.

`tests/a_round_is_not_audited_for_ever.cjs` drives the real plot page
with the office's own three batches and the 1 Oct record; five of its
sixteen checks fail on the previous code.

## Closing a plot nobody is ever going to audit, and never by deleting

A maintenance deadline overdue by two months is not work anybody is
going to do. The job it was raised against was finished in August, there
is nothing left in the plot to look at, and the row sits on the board
for ever — because the ONE thing that retires a maintenance row is an
audit against its `task_id`.

So an admin may close one from the board: an **×** on each plot chip,
**and one on each work-type section header**, and the office's own words
for what it means — *"it's long overdue and missed audit closed by
admin."*

**The section is the unit the decision is actually made in.** Closing
eighteen cold weeding plots one cross at a time is eighteen confirms for
one decision, and the decision was never per-plot: the job finished in
August and there is nothing left in ANY of those plots to look at. So
*"i close maintenance weeding, then it help me close all cases plot
under this section"* — one confirm naming the job and the count, and the
rows go up in **ONE insert**. Eighteen round trips on a nursery signal is
eighteen chances to half-finish, and a section half closed is worse than
one not closed at all.

**The reason is no longer asked for — it is written.** The second step
used to be a `prompt`, and the office's answer to it was *"no need
this"*: an admin closing a cold plot types the same sentence every time,
and a prompt somebody dismisses out of habit is a cancel that looks like
a save. So the remark is composed — the job, the day the work was done,
and *long overdue* — and where a whole section went at once it says so
and how many plots were in it.

**What it writes is a record, not a deletion.** An ordinary
`audit_maintenance_audits` row against the same task, with `result` =
**`Closed by admin`** and the reason in `remarks`. So it goes through the
one door everything else goes through, it leaves the board for the one
reason anything leaves it, and it lands in Audit History with a name and
a date on it like any other record. **The work record in
`nops_maint_field_records` is untouched** — the field did that work and
said so, and no audit decision gets to unsay it. The test asserts no
DELETE and no PATCH is ever sent.

Nine things in it:

- **The id has to ride on the item.** A chip knew which plot it was and
  not which record. `bucket.items` carries `id` now, and so does
  `pushLoose` — which is a second list feeding the same chips, and
  missing it showed up as the × appearing on the overdue row and not on
  the one beside it.
- **`isAuditAdmin()` decides, and it is asked AGAIN at the write.** A
  button drawn before a permission changed is still sitting on the
  screen. A plain auditor sees the chips exactly as they always were, and
  no section × at all.
- **ONE writer, two buttons.** `_closePlots(items, confirmText)` takes a
  list — the chip hands it one item, the header hands it the whole group,
  and nothing else differs: same row shape, same confirm, same rebuild.
  Two code paths writing the same record two ways is how they come to
  disagree, and the per-chip path had already drifted into writing a
  remark the section one did not.
- **The section closes the group as it was DRAWN**, out of
  `_closeGroups`, not re-derived when the button is pressed. Somebody
  pressing it has just read a count beside the job name, and the plots
  they close must be the plots that count was of — a second walk of the
  data could quietly have one more in it.
- **The confirm names what it is about to do.** The chip's names the
  nursery, the plot, the job and the day the work was done; the section's
  names the job, the row and **how many plots**. Cancelling writes
  nothing.
- **The × is OUTSIDE the anchor.** Inside it, every tap on the cross
  would also follow the link to the audit form. The section's is outside
  `.tl-wt-head` for the harder version of the same reason: that header IS
  a `<button>`, and a button inside a button is not a thing a browser
  will draw. It sits beside it in a `.tl-wt-bar`, and the test counts
  `.tl-wt-head .tl-wt-close` to make sure it stays there.
- **It rebuilds from the database, not from the screen.** The board is
  what somebody is about to act on, and a screen that agrees with itself
  and not with the table is worse than one that takes a second.
- **`MAINT_CLOSED_RESULT` is spelled in two files** —
  `audit_home.html` writes it, `audit_maintenance_script.js` colours it
  grey so a closed task does not read as the amber that means *waiting*.
  Change one, change the other, and never change the string itself: a
  row written before would keep the old wording. In `audit_home.html` it
  sits at **script scope and not inside `loadAuditTodo`**, because both
  halves of that page need it — the board writes the row and Audit
  History has to recognise it.
- **`audit_id` is NOT NULL and has no default**, and leaving it out is
  not an empty column, it is a refused insert — *23502, null value in
  column audit_id violates not-null constraint*, which is what the first
  version of this close got back and the office read off an alert box.
  Every row in that table carries a readable id the FORM writes itself.
  The closure writes `MTA-CL<task_id>` rather than copying the module's
  `nextAuditID()`: that one is `audits.length + 1`, which two people
  saving at once both answer the same way (`audit_script.js` says so in
  its own comment) and a section close writes a dozen rows in one go.
  Keyed on the task it is unique by construction, and it says at a
  glance which rows in the table are closures rather than audits.
- **The test stub is STRICT about what the table will take**, for the
  same reason the jsPDF stub had to be: one that accepts anything signs
  off a write the database refuses. Every check in
  `admin_can_close_a_dead_plot.cjs` passed on the version that could not
  insert a single row. `NOT_NULL` there is the column set
  `saveAudit()` supplies — the one proof of the real table's shape
  available from an environment that cannot reach Supabase — and a row
  missing one comes back 400 the way PostgREST sends it. Fifteen checks
  fail on the broken version now.
- **Audit History says which rows are closures.** A closure is an
  ordinary record, which is the point of it; but a row sitting in this
  month's list with nothing on it to say otherwise reads as work that was
  DONE. So the history row carries an amber **Closed by admin** tag and
  the job it closed, and a section closed at once is a run of them on one
  day. Where the thin PLAIN fallback is used the tag is simply absent,
  which is the safe direction.
- **And it says what the task was DUE, not only when it was closed.**
  The date on the right of a history row is the day somebody pressed the
  button, so a run of closures reads as this month's work and the whole
  justification for them — that they were old and nobody was ever going
  to walk them — is nowhere on screen. The office put it exactly:
  *"it feels like closing that month case but not the old and unaudited
  case."* The line now ends **was due 8 Aug 2026 · 65 days overdue**, in
  red beside the amber tag.

  Where that comes from is the part to keep. **The deadline is nowhere in
  `audit_maintenance_audits`** and cannot be recomputed from a closure
  row. The one thing that knows it is `push()` inside
  `loadMaintTimeline` — work date plus `MJMAuditSettings.maintDays(wt)` —
  and it used to throw the answer away for any task already audited,
  which is every task by the time it reaches the history. So `push()`
  now records `MAINT_DUE[task_id] = { due, on }` for **every** task it
  walks, BEFORE the audited test, and the history reads that. One rule,
  not a second copy, and no schema change. Two things follow:

  - **The deadline is read before the audited test**, so a row with no
    work date now counts as `skippedNoDate` in the diagnostics where it
    used to count as `skippedAudited`. That is the only visible effect.
  - **`loadMaintTimeline` redraws the history when it finishes**, in the
    finally position. The two load in parallel, so whichever lands first
    has to tell the other; without it the deadline appears on a closure
    only the second time the page is opened.

  It is written into the **remark** as well — `Due 2026-08-08, 65 days
  overdue. Closed without an audit, work done 2026-08-05.` — because the
  remark is the only part of the row that travels into an export. And
  `remarks` is now in the maint summary spec and shown as a field: it had
  always been written and was on no screen anywhere, so the one field
  saying WHY a task was unsatisfied, or closed without an audit, could
  only be read out of the database.

`shared/CHECK_audits_closed_by_admin.sql` is the register — who closed
what, when, and how many days it had been waiting. A long list under one
name, or a lot on one day, is the thing to look at: closing is the
exception for work that has gone cold, not a way of clearing a board.

`tests/admin_can_close_a_dead_plot.cjs` drives the real board in a real
browser, as an admin and as a plain auditor, closing one chip and closing
a whole section — and it asserts the section went up as **one** insert
carrying **both** task ids, that every NOT NULL column is filled, and
that no `prompt` is ever raised. **It blocks the service
worker** (`serviceWorkers: 'block'`), because `page.route` does not reach
a fetch the WORKER makes: once it activates it answers its own synthetic
503 and the board reloads empty, which is the worker doing its offline
job correctly against a network that is not there. An hour went into
that before it was the obvious thing.

### And then the Monthly Audit Report could not tell the two apart

A closure is an ordinary row of `audit_maintenance_audits`, which is the
whole point of it — it goes through the one door everything goes through
and lands in the report like any other record. What the report had no way
to say is that a maintenance table holds **two different acts**: an
auditor who walked the plot and answered Satisfied or Unsatisfied, and an
admin who closed a cold task without one. The office asked for the
difference — *"help to add a filter for maintenance cases, case done by
who. Cuz we want to filter to see the cases closed by auditor, now it can
view the cases closed by admin also."*

**Maintenance — Done By** is two ticks on the filter panel, and
`MOD_COLS.maint` grew the column that answers the same question on the
row. Five things in it:

- **BOTH START TICKED.** That is exactly what the report has always
  drawn, so nothing moves for anybody until somebody unticks one. It is
  the opposite of the Nursery and Module rows, which start empty because
  an empty tick there is *forgot to pick*; this one narrows a report
  already asked for. Neither ticked hides every maintenance row rather
  than showing every one — somebody did that on purpose.
- **THE RESULT DECIDES, NEVER `auditor_name`.** Both kinds carry a name
  and a closure carries the ADMIN who pressed the button, so a name test
  answers backwards on every closure — and backwards both ways for an
  auditor who is also an admin. `maintDoneBy()` asks the saved `result`
  against `MAINT_CLOSED_RESULT`, EXACTLY: a `LIKE`, an `indexOf` or a
  lower-cased compare would start catching wording nobody wrote.
- **`MAINT_CLOSED_RESULT` is in THREE files now** — `audit_home.html`
  writes it, `audit_maintenance_script.js` colours it, `audit_report.html`
  filters on it. Change one, change all three, and never the string
  itself: a row written before keeps the old wording and falls on the
  wrong side of the filter for ever. Section 0 of the test reads all
  three out of the source and compares.
- **It is applied in the ONE place the Plot search is applied**, before
  anything downstream sees the rows — the summary card, the section
  total, the records badge and the table are all counted off `data.maint`,
  so a filter applied anywhere else leaves one of them disagreeing with
  the rest.
- **A NARROWED TABLE SAYS SO.** This sheet prints, and a maintenance
  table cut to one kind reads exactly like a month that only had that
  kind in it. The note sits on the block head and names how many rows are
  hidden; it is drawn only where something WAS taken out, because a note
  on a report nothing was removed from is a note nobody reads.

**And `auditor_name` had been in the select since the table was written
and in none of its columns**, so the one question the office actually asks
of a maintenance record — who did this — could only be answered out of the
database. It is the `Done By` column now, with a small grey **admin** tag
on a closure.

The head is `space-between`, so a name, a badge and a note would stand the
badge in the MIDDLE of the row. `.mod-block-name` takes `margin-right:auto`
instead — the auto margin eats the free space, the name stays left and the
badge keeps its note beside it, and with two children it changes nothing.

`shared/CHECK_the_report_reads_the_auditors_records.sql` is the other half
of what the office asked, and it is the one that answers *"is the report
data linked with the case audited by auditor?"* — **yes, and here is the
proof**: the report reads the auditor tables themselves, with no second
copy and no sync, so a record is on it as soon as it reaches the database.
What it then does is CUT, twice and silently: the **date** must be inside
the month, and the **nursery** must be exactly `PN`, `BNN`, `UNN1` or
`UNN2`, letter for letter (`filterByNursery` uses `includes`, not
`nurseryKey`). The check counts the rows each module saved against the rows
the report draws, names every one it leaves out and why, and splits the
maintenance records by who did them. The four modules all normalise the
nursery before saving — the maintenance one through `_nurseryOfPlot`,
which already matches on letters and digits — so the gap should read
NOUGHT on every line; a row that reads `UNN 1` is the shape to look for.

`tests/the_report_says_who_did_the_maintenance.cjs` drives the real page
in a real browser, and asks for the filter as a CHECK rather than waiting
on it: waited on, a page without it fails with a timeout, which says
nothing about what is wrong.

### And the check it was handed over with found the report had been CUT

The linkage check came back *agrees record for record* on all four
modules, which is what it was written to say. The line underneath it is
what mattered: **October, 1,783 maintenance audits**, against a report
the office had screenshotted reading **1,000**.

**PostgREST answers at most `db-max-rows` rows and Supabase sets that to
1,000.** There is no error and no flag on the body — the read simply
ends. `sb.select` in `audit_supabase.js` sent no Range and no limit, so
every audit screen in the module has been taking the first thousand rows
of anything bigger and calling it the month. 783 October records were on
no report, and every figure derived from them — the summary card, the
section total, the records badge — was short by the same amount, with
nothing anywhere saying so.

**A ROUND NUMBER ON A SCREEN IS THE WHOLE TELL**, and it is worth knowing
because nothing else is: a truncated read and a quiet month are the same
list. 1,000 maintenance over 1,154 total audits is the shape to look at
twice.

`sbSelectAll` pages through the Range header. Three things in it:

- **A SHORT page is the end and a FULL one is not.** A table holding
  exactly 2,000 rows answers page two full, so the loop has to ask a
  third time and get nothing — stopping on a full page loses a round
  number of rows, which is the same fault one page along.
- **Rows repeated across pages are DROPPED, on `id`.**
  `order=created_at.desc` leaves rows written in the same millisecond in
  no defined order, and a phone pushes a plot batch by batch in ONE
  insert, so the same row really can answer on two pages while another is
  skipped. The skip cannot be repaired from here; the double can, and it
  is the one that would inflate the very figure this exists to correct.
- **It stops at 50 pages and logs it.** A loop with no ceiling on a read
  that keeps answering full is a page that hangs for ever.

**The office pages are NOT swept and have their own clients** — this is
`audit_supabase.js` only. Any office read of more than a thousand rows has
the same silent cut, and that is its own sweep.

`tests/a_read_over_a_thousand_rows_is_not_cut.cjs` drives the real `sb`
against a fake PostgREST that caps at 1,000 the way Supabase does; **8 of
its 9 checks fail on the previous reader**, the first in the office's own
figures. It **blocks the service worker**, for the reason the board test
already names: `page.route` does not reach a fetch the WORKER makes, so
`audit_sw.js` answers its own synthetic 503 partway through and the whole
thing reads as a broken pager.

### Three rows the same is usually three TASKS, and the report showed neither id

*"is there duplicated cases? it feels like same case duplicated in the
report"* — over three rows reading 22 Oct, B05, Interrow Spray,
Unsatisfactory, Main Nursery Auditor.

Two quite different things produce that, and **the report cannot tell them
apart because it shows neither `task_id` nor `audit_id`**:

- **A TRUE DUPLICATE** — two rows against the SAME `task_id`. One task is
  meant to have one audit, so every row past the first is a record of
  nothing: a save that went in twice, a phone that retried after the row
  was already there, the same task walked on two devices.
- **SEPARATE TASKS THAT LOOK ALIKE** — different `task_id`, same plot,
  same job, same day, and **all of them belong on the report**. A
  maintenance task comes from one work record, so a plot sprayed by three
  workers, or over three batches, is three tasks and three audits. The
  audit is dated the day it was SAVED (`date: todayISO()`), so a backlog
  walked in one sitting lands on one date and stacks up.

`shared/CHECK_is_the_same_case_audited_twice.sql` counts both and names
them, so the question is answered off the data rather than off the look of
the screen. **Do not answer this one by reading the page.**

#### It was 472 of them, and the READING CAP is what made every one

The count settled it: **2,037 audit rows over 1,565 tasks, 472 rows past the
first on 468 tasks**, and 1,748 look-alike rows beside them. So the office
was right that something was duplicated and the rows they were looking at
were not it — the three B05 rows are three tasks, and the real duplicates
are elsewhere on the same report.

**THE CAUSE IS THE 1,000-ROW READ, one section up.** `loadAll` reads the
WHOLE audit table with no filter, so once it passed a thousand the OLDEST
audits fell out of what the module could see — the read is newest first —
and `getAuditForTask` answered *not yet audited* for a task whose audit had
fallen out. The board offered the plot again, the auditor walked it again,
and `saveAudit` took the **insert** branch rather than the edit one, because
`isEdit` is false when nothing on screen knows an audit already exists. The
dates say it in the data: a first walk on 12 Oct and a second on the 21st,
22nd or 23rd, which is the day the table went past the cap.

**THE FIRST ANSWER WAS TO WRITE NO REPAIR, and the office overruled it in
one line** — *"remove all the duplicate cases. and never did this again."*
The reasoning for holding back was that both rows record a real walk, so
deleting either throws away something somebody did and which of a
disagreeing pair stands is the office's call. That is still true of exactly
two tasks. It was wrong about the other 466, and the drill-down is what
showed why.

#### 188 DISAGREEMENTS, AND ONLY TWO ARE TWO AUDITORS

Read the second section of the drill-down before reaching for a rule. Of
the 188 pairs whose results differ, all but **two** pair an **admin
CLOSURE** with a **real audit** — *first Closed by admin on 2026-10-12 by
Ruth Wong, then Unsatisfactory on 2026-10-22 by Main Nursery Auditor*, over
and over. Only tasks **1443** and **1791441167950** are one auditor
disagreeing with another, and both go Satisfactory then Unsatisfactory.

So the pile that looked like 188 verdicts needing arbitration was 2, and
the rest answer to a rule: **a closure says nobody is ever going to walk
this plot, and an auditor walked it.** The audit is the better record.

**AND THOSE PAIRS NAME A SECOND FAULT IN THE SAME CAP**, which is the part
worth keeping. It runs in BOTH directions:

- a closure written on 12 Oct did not stop the board offering the task on
  the 18th to the 23rd, so auditors walked plots the office had already
  written off;
- and five Interrow Spray tasks read *first Unsatisfactory on 13 Oct by the
  auditor, then Closed by admin on 23 Oct* — the × was offered over work
  already done.

**Both are one fault**: the board asks whether a task is audited by looking
in a list that had been cut at a thousand rows, so it could see neither the
closures nor the audits that had fallen out. The pager closes both.

#### THE REPAIR, AND THE ORDER IS THE WHOLE DECISION

`shared/RUN_ME_remove_duplicate_audits.sql`. One row survives per task:

1. **A REAL AUDIT BEATS A CLOSURE**, in both date orders.
2. **Among audits, the NEWEST**, by the audit date then the day it was
   saved — the rule the whole board already follows, that the latest audit
   is the state of the plot. On both genuine disagreements that keeps the
   **Unsatisfactory**, which is the safe direction: a problem stays visible.
3. **Among closures, the newest likewise**, so one decision is recorded
   once.

A task with ONE audit is untouched, a row with no task at all is untouched,
and `nops_maint_field_records` is neither read nor written — the field did
that work and said so, and no audit decision gets to unsay it.

**WHAT IT COSTS is NAMED rather than buried.** Section 2 prints every task
whose verdict moved, with what it read before and reads now and which of
the three kinds of pair it was. An October figure also moves wherever the
row that went was dated in October and the row that stays is not.

#### THE INDEX IS THE "NEVER AGAIN", BECAUSE THE APP IS NOT THE ONLY WRITER

A fixed reader stops the board re-offering a task. It does nothing about a
phone holding an older build, a retry out of an outbox, or a hand edit in
the dashboard. So the repair ends by putting a **UNIQUE index on
`task_id`** (`audit_maint_one_per_task`, partial, so the rows with no task
are unaffected), and a second insert on one task now cannot land at all.

Three things in it:

- **The index is only added once the table really holds one row per task.**
  A run that could not finish the clearing leaves it off and SAYS so,
  rather than failing the whole paste.
- **It creates no TEMP table.** The first version did, and the SQL Editor
  warns that a table was made without row level security — a warning
  somebody has to click past is a bad thing to hand over. Everything the
  report needs is collected in ONE pass before the delete, because
  afterwards the rows are gone, and every `set_config` piece is
  `COALESCE`d for the reason the save-probe file already learned.
- **A SECOND RUN RAISES NO NOTICE.** `CREATE UNIQUE INDEX IF NOT EXISTS`
  prints *relation already exists, skipping*, which is one more line
  somebody has to read past, so the guard is `to_regclass` instead.

#### WHAT IT ACTUALLY MOVED, which is the figure that settles it

Run on 4 Nov 2026. **472 rows deleted, and the table went from 2,037 rows
over 1,565 tasks to 1,565 over 1,565** -- one audit per task exactly, with
the index INSTALLED and nought duplicates left. The 472 split:

| | |
|---|---|
| 188 | a second audit SAYING THE SAME THING -- nothing was ever in doubt |
| 187 | a CLOSURE that gave way to a real audit |
| 95 | a second closure on one task |
| 2 | two real audits that DISAGREED |

**So the bulk of Ruth Wong 12 Oct closure is undone**, and that is correct
rather than a casualty: those plots were walked. The register
(`CHECK_audits_closed_by_admin.sql`) therefore reads far shorter for
October than it did, and the Monthly Audit Report loses its 12 Oct closure
rows while keeping the 18 to 23 Oct audits that replaced them. Three tasks
whose only surviving row is dated 4 Nov leave October altogether.

**The two genuine disagreements both now read Unsatisfactory** -- U11
Manuring (task 1443) and U16 Manuring (task 1791441167950), each
Satisfactory on the first walk and Unsatisfactory on the second. Those are
the two plots to go and look at.

**ONE THING THE INDEX CHANGED THAT NOBODY ASKED FOR, and it is worth
knowing before somebody reports it as a fault.** The section × on the audit
board writes its closures as ONE insert, deliberately, so a section is
never half closed. PostgREST rejects the WHOLE insert on a single
constraint violation, so a section where one plot already carries an audit
now closes NONE of them and alerts with the constraint name. It should not
arise -- the paged board no longer offers an audited task -- and it is loud
rather than silent when it does. The fix, the day somebody meets it, is to
send that insert as an upsert that ignores duplicates, so the section
closes what needs closing and skips what is already audited.

**AND TWO DIFFERENT THINGS NOW COME BACK 23505.** The outbox has always
retired a duplicate key quietly, on the correct reasoning that the row
reached the table and only the acknowledgement was lost. The index makes a
second meaning reachable: the task already carries an audit somebody else
keyed. *"Already saved (duplicate record)"* sends that auditor looking for
their own record, which is not what is in the table, so `describeSbError`
tells the two apart on the constraint name.

`shared/CHECK_what_the_duplicate_audits_say.sql` is the drill-down that
makes it decidable: the 468 split into same-result, **DISAGREE** and
three-or-more, every disagreeing pair named with what each walk said, when
and by whom, and a tally by month. **"Both walks found the same result" is
the answer that needs nobody** — the only cost there is the report counting
the task twice.

The pager stops new pairs being made this way. **What it also moves is every
figure on the report**: October reads 1,783 maintenance audits where it read
1,000, so a count that had been quietly short for weeks jumps the first time
somebody hard-reloads.

#### AND THE OFFICE SAID IT STILL LOOKS DUPLICATE, which was the SCREEN

They opened the report after the repair and sent a screenshot: B01, two
Weeding rows on 14 Oct, then three more on the 21st, two Interrow Spray and
two Manuring. *"still looks duplicate"*.

**They were right about the screen and the data was right.** Those are the
1,748 LOOK-ALIKES -- separate cases, same plot, same job, same day -- and
the first answer given was the SENTENCE explaining that. Saying it again
would have been the fourth wording of *"your 2,353"*: a true answer to the
question asked, three turns from the thing to do. **The report shows neither
`task_id` nor `audit_id`**, which this file had already written down as the
fault, and then the fix went into the database and not onto the screen.

So `MOD_COLS.maint` carries a **Case** column. Four things in it:

- **IT IS A PROOF, NOT A LABEL.** The unique index means two rows cannot
  share a case any more, so three different numbers ARE three different
  cases, by construction. Nothing on the page has to argue it.
- **No sentence underneath.** A note saying *these are separate cases* is
  the screen arguing for a figure; the column simply shows it.
- **MONO AND FULL LENGTH.** The ids differ only in their last digits
  (…487117, …487131, …487134), so they are set in a monospace face: equal
  length plus fixed advance means the differing digits line up in a column
  and the eye lands on them. **Truncating to a readable tail is the one
  thing not to do** -- two cases sharing a tail would read as a duplicate
  again, which is the fault this column exists to end.
- **THE SELECT HAD TO LEARN IT.** `task_id` was not in the maintenance
  query, so the column would have printed *no case* on every row -- the
  alert board lost a whole fix that way once. The test reads the SHIPPED
  select and fails if it stops asking.

**A case is one maintenance work record**, and there are two sources: a
record saved on a phone (`nops_maint_field_records`, a small serial id) and
a row of the office schedule (`nops_maint_records`, a `Date.now()` id near
1.79e12). The office screenshot carries the second kind. Do not write a
check that joins a case to one table only.

`tests/the_report_says_who_did_the_maintenance.cjs` grew the office own
three rows as a fixture and asks the thing they asked: three rows alike in
every other cell, each naming a different case. **5 of its 32 checks fail
on the previous page**, and `SHOT=/path.png` draws the block as they see it
-- a column added to a table that PRINTS is a width question as much as a
content one, and a check cannot read a layout.

#### AND SEPTEMBER CAME BACK, because paging a non-unique order loses rows

The office looked at the auditor board and asked *"why sep work
maintenance come back again?"* over four **Maintenance SEP 2026 Overdue**
cards — due 6 to 9 Sep, sixty days gone, Weeding and Manuring plot chips
under each.

**THE DUPLICATE REMOVAL DID NOT DO IT, and that is provable rather than
reassuring.** The board retires a maintenance chip on one test —
`audited.has(String(id))`, a Set of `task_id` read off
`audit_maintenance_audits` — and the repair only ever deleted rows from a
task that had two or more, keeping one. So every task that was answered
before is answered now; its own run says so, 2,037 rows over 1,565 tasks
becoming 1,565 over 1,565. **Set membership did not move, so no chip could
come back by that route.** Answering a question like this by reading the
repair is how an afternoon goes; the arithmetic settles it in a line.

**WHAT DID IT IS THE PAGER, one section up, and the fault is in the ORDER
and not in the paging.** `sb.select` reads `&order=created_at.desc` and
asks for 1,000 rows at a time through the Range header. Those are TWO
SEPARATE REQUESTS, and `created_at` is not unique — a phone pushes a plot
batch by batch in ONE insert and the board's own section close writes a
dozen rows in one go, so runs of rows sharing a timestamp to the
microsecond are the ordinary case. **The database is free to answer such a
run one way for page one and the other way for page two**, which is not a
fault of its own: it is what an unstable sort IS. A row then comes back
TWICE, which the de-dupe catches, and another row is **SKIPPED**, which
nothing catches.

A skipped audit row is not a cosmetic loss on this screen. The board asks
that table one question — is this task audited — so **a task id that falls
through the page boundary reads as NOT AUDITED**, and its plot is drawn
onto the To Do list over work somebody walked in September or an admin
closed on 12 October. It is intermittent by construction, which is exactly
what *came back again* describes.

So the order carries a UNIQUE tiebreaker, `created_at.desc,id.desc`.
Newest-first is untouched; what changes is that the sequence is TOTAL,
which is the only thing that makes a page boundary mean anything. Three
things in it:

- **A LADDER, not two ifs.** Some audit tables were made by hand and have
  no `created_at`; a view may have no `id`. PostgREST rejects the WHOLE
  read with a 400 on the order clause, which reaches the screen as an
  empty list — indistinguishable from "no records" — so each absent column
  is dropped, remembered in `localStorage` the way `_noCreatedAt` already
  was, and asked for again. The third ask carries no order at all and so
  cannot fail on one.
- **The de-dupe STAYS**, as a belt. With a total order it cannot fire.
- **ONE STALE CHIP MUST NOT COST THE SECTION.** `audit_maint_one_per_task`
  is a UNIQUE index, and the section × sends its closures as ONE insert, so
  a single task that already carries a row made PostgREST refuse the whole
  insert: the section closed NONE of its plots and the alert read as a
  constraint name. That is the consequence this file had already named and
  left for whoever met it — and it composes with the skip exactly into the
  office's sentence, because the stale chip is the one the office presses ×
  on. On a 23505 the rows are now re-read against the table, the ones
  already answered are dropped and NAMED, and the rest go up as one insert.

`shared/CHECK_why_a_september_maintenance_row_is_back.sql` is what makes
it decidable off the data rather than off the screen: every maintenance
task from BOTH sources (a phone record, and a row of the office schedule
with its `dd-mm-yyyy` tarikh), its deadline worked out from the windows
keyed in `audit_settings`, and which of two things it is —

| | |
|---|---|
| **owed** | the task carries NO row. Nobody audited it and nobody closed it. The board is right and the work is real. |
| **ALREADY ANSWERED** | the task carries a row. **None of these belongs on the board**, so a plot on a September card that is in this list is the READ and not the record. |

Three things about it: it answers for **every** deadline month and not the
one on screen; it keeps `audit_settings` out of the query entirely, in a
`DO` block into session settings, because that table is optional and a
query naming it would fail to PARSE on the databases this most needs to
answer on — the same trick the save probe uses for `storage.buckets`; and
its first row says whether the unique index is installed and whether any
task still carries two rows, because a task with two rows is a different
fault and has to be cleared first.

**And the version check could not see any of this.** `?v=` on the audit
module carries a revision LETTER — `20261105a` — and
`tests/asset_version_bumped.cjs` matched `?v=(\d+)`, so **every reference
in that module matched nothing at all** and the whole module sat outside
the one check that says a changed file got a new number, looking exactly as
covered as the rest. This file already warned about a digits-only pattern
against these numbers, one test along. It matches `[0-9a-z]+` now, which
took the check from 43 references to 112.

Sections 5 and 6 of `tests/a_read_over_a_thousand_rows_is_not_cut.cjs` are
the proof, through a fake PostgREST that answers a tie REVERSED on every
page after the first — the cheapest arrangement that makes one row answer
twice and another never answer at all. **4 of its 16 checks fail on the
previous reader**, and the headline one names the rows: *1,003 to 1,007
went missing*.

#### AND THE CHIPS WERE CLAIMS, not verified work

Same board, next question, over a Maintenance card carrying **77 weeding
chips** on one day with B06 three times and U02 seven: *"and where is all
these link from? it should be shown here after FC verified the job"*.

**WHERE THEY COME FROM IS TWO TABLES AND NOTHING ELSE**, and it is worth
writing down because the chips look alike:

| | |
|---|---|
| a **phone record** | `nops_maint_field_records`, one row per worker per plot per job, written by the FC Portal or the Worker Portal. A small serial id. |
| an **office schedule row** | one element of the single `nops_maint_records.records` JSONB list, drawn by the Work Maintenance schedule. A `Date.now()` id near 1.79e12. |

Each row becomes ONE task, its deadline is the work date plus that job own
window out of `audit_settings`, and the one thing that retires it is a row
in `audit_maintenance_audits` carrying its `task_id`. So **a plot worked by
seven people is seven chips** -- the look-alike lesson again, one screen
along.

**AND THE OFFICE WAS RIGHT ABOUT THE GATE, WHICH WAS SIMPLY NOT THERE.** A
phone record is a CLAIM until a Field Conductor presses Verify, and the
conductor can also SEND IT BACK. `loadMaintTimeline` asked for neither
column, so it raised a task for all three states at once:

- a record nobody has looked at yet, which the conductor has still to
  accept;
- a record the conductor REJECTED -- and `add_maint_field_reject.sql` says
  in its own words that such a record goes back on the week as still
  outstanding, so **the auditor was being sent to audit a record the
  conductor had explicitly refused**;
- and then the record the worker keyed AGAIN to replace it, which is how
  one morning on one plot comes to wear two chips.

The office own Work Maintenance page has read the verified ones only since
that column existed (`_verifiedOnly` in `plot_maintenance_script.js`).
`_readMaintFieldRecords` is that rule asked one screen along, and it is
applied ONCE to the row list so the strict walk, the fallback walk and the
diagnostics all see the same records -- two filters is two answers.

**IT FAILS OPEN.** A database that predates those columns refuses the WHOLE
read over a column it has not got, which would take every maintenance row
off the board rather than show one too many. The columns are asked for by
name, a refusal that names them drops them, and that database behaves
exactly as this page did before the gate. `diag.fGate` says which of the
two it is, beside `fRaw`, `fUnverified` and `fRejected`, so `?debug=1`
answers *what did the gate take off* without a query.

**THE OFFICE SCHEDULE HALF IS DELIBERATELY UNTOUCHED, and that is the open
question rather than an oversight.** It has no Verify of its own -- a row
there carries a date because the office keyed one, or because
`applyFieldRecords` filled an empty cell from a record a conductor HAD
verified. Gating it on a column that does not exist would be inventing a
decision, so the office was asked, with the size of it in front of them:
in their own run, October own 145 unanswered deadlines are **every one of
them an office schedule row**, so that half is most of what they are
looking at.

**THEY CHOSE TO LEAVE IT RAISING AUDITS**, and the reason is sound: the
office keying a date IS the office saying the work was done, so the row
stands on its own and the auditor still walks it. Two consequences to know
before anybody "finishes" this:

- **A plot can still wear two chips for one morning** -- once as the phone
  record, once as the schedule row that record filled -- and that is now a
  decision rather than a fault. The pair is derivable (`_fieldIds` on the
  schedule row names the records it was filled from) the day somebody asks
  for it.
- **The gate only ever moves the PHONE half**, so a month whose work came
  in off the schedule reads the same before and after. September is the
  month that moves.

`tests/a_phone_record_waits_for_the_conductor.cjs` drives the real board
through all three states and the fail-open; **3 of its 6 checks fail on the
previous board**, and `admin_can_close_a_dead_plot.cjs` grew a third
fixture row that is unverified, so a gate applied backwards is caught
there too. **Nothing to run in the database** -- both columns have existed
since `add_maint_field_verify.sql` and `add_maint_field_reject.sql`.

#### AND THE SEPTEMBER CASES CAME OFF, with the cross rather than a delete

*"remove all the sep maintenance cases in the to do list"*, and the second
half of the same message: *"check if auditor audited and saved the x plot,
the x plot will no more shown in to do list right"*.

**THE ANSWER TO THE SECOND IS YES, AND IT IS DRIVEN RATHER THAN ASSERTED.**
There is exactly one thing that takes a maintenance row off that board -- a
row in `audit_maintenance_audits` carrying its `task_id` -- and it does not
care which kind: an ordinary audit an auditor walked and saved, and a
closure an admin pressed the cross on, both retire the chip. Section 2 of
`tests/a_phone_record_waits_for_the_conductor.cjs` drives both through the
real board, **with the unanswered plot as the control**, because without it
the two checks pass just as green on a board that drew nothing at all.

**AND THE FIRST IS THAT SAME CROSS, IN BULK.**
`shared/RUN_ME_close_september_maintenance.sql` writes the row the cross
writes -- `MTA-CL<task_id>`, `Closed by admin`, the remark naming the
deadline and how far past it had gone -- for every September 2026 deadline
carrying nothing, from BOTH sources. Nothing is deleted: the work records
are never written and the closures land in Audit History with a date on
them, where `CHECK_audits_closed_by_admin.sql` is the register of them.

Five things in it, and three are faults it had first:

- **THE PROOF CANNOT BE A DATA-MODIFYING CTE.** Written as one
  `WITH written AS (INSERT ...)` the final SELECT reads the snapshot from
  BEFORE the statement, so the check at the foot counted every row it had
  just closed as still on the board and reported **6 where it should read
  nought**. The insert is a `DO` block now and the proof is read inside it,
  after the write. A verification has to be its own statement to be a
  verification at all -- and it is what caught this.
- **`sum(x.n)`, never `count(*)`.** The subquery behind the by-nursery
  lines is ONE ROW PER NURSERY, so a plain count printed *3 closed* above
  a list adding to 6.
- **THE RULE IS WRITTEN ONCE, as a VIEW that does not outlive the run.**
  It has to be read twice -- once to insert, once to prove -- and a second
  copy of the plot-to-nursery arithmetic is a second thing to get wrong.
  It is DROPPED before the block ends, so the project is not left carrying
  an object the Supabase linter warns about: the same reason this file
  creates no temp table.
- **THE NURSERY IS THE BOARD OWN ORDER** -- `nops_maint_custom_plots`
  first, then the fixed ranges P01-P52, B01-B14, U01-U18, N01-N20, then
  the record own `nursery_name`. That third step is not decoration: a plot
  outside every range still places when the phone record names a nursery,
  and a transfer plot like U12-R places only off the custom list.
- **A PLOT THAT PLACES NOWHERE IS NAMED, never closed quietly.** It was on
  no board to begin with, so closing it would be writing a decision about
  something nobody could see.

October, November and P & D (whose window is 0, so it raises no audit at
all) are untouched, a task already carrying an audit or a closure is
untouched, and a second run closes 0 and reads nought again. Tested on the
scratch Postgres against the office own September shapes, against a
database with no `audit_settings` table, and against a plot nothing can
place.

**WHAT IT COSTS, and it is worth saying before the next report is read:**
the closures are dated TODAY, so they land in this month Monthly Audit
Report as a run of maintenance records done by an admin. The Done By
filter is what separates them from an auditor work, and the remark on each
says what it was due and how overdue.

**WHAT IT ACTUALLY MOVED.** Run on 5 Nov 2026: **214 September cases
closed** -- 64 BNN, 125 UNN 1, 25 UNN 2 -- which is exactly the 214 the
check had said carried nothing, and the proof read **nought left on the
board**. No plot went unplaced, so the nursery arithmetic above answered
for every one of them. The register
(`CHECK_audits_closed_by_admin.sql`) therefore carries 214 rows under
*Office bulk close* dated 5 Nov, and November Monthly Audit Report counts
them as maintenance records done by an admin.

#### AND AN AUDITED OCTOBER PLOT WAS STILL THERE: one morning, seven cases

*"and why Oct cases that audited and saved still shown in to do list?"*

**THE AUDIT HAD WORKED, AND THE FIRST ANSWER WAS THE SENTENCE EXPLAINING
WHY.** A chip is retired by one thing only -- a row in
`audit_maintenance_audits` carrying its `task_id` -- so a plot that is
still there has a case nobody answered, and
`CHECK_the_same_morning_on_two_cases.sql` was written to prove that off
the data rather than off a reading of the code. What it found is that the
chips left behind are **a DIFFERENT CASE FOR THE SAME MORNING**: 2,037
rows over 1,565 tasks earlier in this file is the same shape one screen
along, and the November card they had sent over said it in the open -- B06
three times, U02 seven, U13 nine, on one day, under one job.

**Explaining that a fourth time would have been "your 2,353" again.** The
office ended it in one line: *"as long as is the same work, no matter
submitted by how many workers, it should consider as 1 time only."*

**A MAINTENANCE TASK HAS ALWAYS BEEN ONE WORK RECORD, and one morning is
several of them** -- one phone record per worker (`nops_maint_field_records`),
plus the office schedule row for the same morning
(`nops_maint_records.records`). Seven people weeding U02 on the 18th is
seven records and was seven cases. The auditor walks that plot ONCE,
saves ONCE, answers ONE task id, and the other six go on asking for ever.

So **the unit is the MORNING**: nursery, plot, the job, and the day the
work was done. The key is the office own sentence and nothing else in it
-- **not the batch** (two workers on one plot may well tick different
ones, and that is still one morning), not the worker, not which of the two
tables it came from.

Seven things in it, and four are rules this file already has:

- **THE GROUP IS A VIEW AND NEVER A ROW.** Every record is still its own
  row in both tables, still carries its own deadline into `MAINT_DUE`
  (which Audit History reads), and nothing is deleted or rewritten. What
  is one is the QUESTION the board asks. Same rule as the Tab 3 card.
- **ANY ANSWER ON ANY OF ITS RECORDS ANSWERS THE WHOLE CASE.** That is the
  half that takes the audited October plot off the board, and it treats an
  auditor own audit and an admin closure identically, because both have
  always been a row in the same table.
- **TWO SCREENS, ONE RULE.** The board groups the chips
  (`audit_home.html`) and the module page groups the cards
  (`audit_maintenance_script.js`), because the chip deep-links into that
  page -- a chip that cleared over three cards still waiting is two
  answers again. The spellings differ (one labels the work type, the other
  canonicalises it) so what has to agree is the PARTITION, and
  `tests/one_morning_is_one_case.cjs` drives both real pages over one
  ledger and compares the cases they name.
- **THE NARROWER DEDUPE ON THE MODULE PAGE HAD TO GO**, and it is the
  instructive one. It dropped an office row matching a field record on
  (nursery, plot, **batch**, work type, work date) -- narrower in one
  direction, since two workers ticking different batches were two cards,
  and worse, it dropped the office row **ID** before anything could ask
  whether THAT id carried the answer. The board never dropped it, so a
  morning the admin had closed under the office id read as answered there
  and as still waiting here.
- **THE CASE IS NAMED AFTER ITS LOWEST ID**, so it is the same chip and
  the same card on every load whatever order the read came back in -- and
  that is a phone record rather than an office schedule row, a BIGSERIAL
  id being small where a `Date.now()` one is near 1.79e12. Every id rides
  on `ids`.
- **ONE DECISION, ONE ROW.** The admin cross writes ONE closure for the
  case and not one per worker: three identical rows for one walk is the
  *"still looks duplicate"* screenshot all over again, this time
  deservedly. It is safe because the retire test is ANY -- and the 23505
  second pass is still there for a chip whose answer was not visible when
  the board was drawn.
- **A CASE OF SEVERAL RECORDS SAYS SO**, on the card: *8 records, one
  job*, with every worker named rather than one of the seven. A card that
  quietly stood for eight records would be the screen deciding something
  on its own.

**WHAT IT DOES NOT MERGE**, and both are in the test: the same plot and
job on **two mornings** is two cases, because that is two walks of work;
and **two jobs on one morning** is a case each, because the chips sit
under their own job and the windows differ.

**WHAT IT COSTS on the DIAGNOSTICS, which is the only thing that moved
besides the screens:** the audited test is applied to the group rather
than to the record, so `skippedNoPlot` and `skippedOutOfScope` now count
every record walked rather than only the unanswered ones, and
`skippedAudited` is counted at the grouping. The unplaceable COUNT still
asks per record, because that figure drives a sentence calling those
records pending.

`shared/CHECK_one_morning_is_one_case.sql` is the measure, and the figure
the office is owed: every record carrying a past deadline, the cases they
group into, how many the board draws now and **how many chips it drew
before**, with the worst folds named -- a morning with one answer and
seven records is seven chips becoming nought. Tested on the scratch
Postgres against their own U02 and B06 shapes, against a database with no
`audit_settings`, with no office blob, and with nothing past its deadline
at all, which draws the *nothing to report* lines because an empty section
reads as a query that did not run.

**Nothing to run in the database.** The whole of this change is on the
screens. **7 of the test own 19 checks fail on the previous code**, the
first of them in the office own figures: *the plot seven people weeded
wears ONE chip in a row -> got 8*.

### The report is the DATES somebody picked, and one record is one VISIT

Three asks in one message, and the last two are the same sentence about
two different keys:

> *"change the month and year to 'from date' to 'to date'. so the report
> generated based on date selected."*
>
> *"for the plot condition, group same plot same audit date as 1 record
> although different batch. but here still need to show the batches"*
>
> *"maintenance do the same. group same task same plot same audit date as
> 1 record although diff case number"*

**THE PERIOD WAS A MONTH SELECT AND A YEAR SELECT**, so a fortnight, a
single day, or a run that crosses the 1st could not be asked for at all.
It is a From date and a To date now, **both ends inclusive**, which is what
"from the 5th to the 9th" means to anybody reading it. It still OPENS on
the current month, first day to last, so somebody who ticks a module and
presses Generate gets exactly the report this page has always given them —
and `MONTHS` went with the change rather than being left behind as a list
nothing reads.

**A ROW IS WHAT THE DATABASE HOLDS, AND ON TWO OF THESE MODULES THAT IS
FINER THAN THE THING THE OFFICE COUNTS.** Plot Condition in the main
nursery is one row per plot per BATCH — `audit_script.js` says why, and the
alert board already has a heading in this file about it — so one walk round
B01 with three batches standing in it read as three audits. Maintenance is
one row per CASE, and a case is one work record, so a plot sprayed by three
workers on one morning read as three. **The office asked twice whether the
report was counting one thing three times.** It was not, and the Case
column was built to prove it; what the column could not do is say that the
three are one morning's work.

So a RECORD is the **visit**: the same plot on the same day whatever the
batch, the same plot and the same task on the same day whatever the case.
`MOD_RECORD_KEY` is the one place that says it, matched on letters and
digits like every other plot comparison here, so a stray space cannot split
a visit in two.

**AND A PARALLEL SESSION REACHED THE SAME UNIT ON THE BOARD THE SAME
MORNING**, from the office's other sentence — *"as long as is the same
work, no matter submitted by how many workers, it should consider as 1
time only"* — which is the section immediately above this one. That one
groups the CHIPS on nursery, plot, job and the day the work was done; this
one groups the REPORT ROWS on plot, task and the day of the audit. They are
the same morning counted once, arrived at from two directions and two
screens, which is why the two sections sit together. **They are not one
rule in two files**, and must not be merged into one: the board asks which
work is still owed and keys on the day the WORK was done, while the report
asks what was audited and keys on the day the AUDIT was saved, and a
backlog walked in one sitting lands those on different days on purpose.

**AND THE BATCHES AND THE CASES ARE STILL THERE, each on its own line** —
the other half of what was asked, and the only safe way to do it. **A
plot's readings are PER BATCH**: the rat on 253 with nothing on 268 is the
whole reason the alert board is per batch, so folding four readings into
one cell could hide the one worth walking to. Only the record number, the
day, the plot (and for maintenance the task) are merged over the lines;
everything that can differ stays per line, Result included — a closure and
a real audit on one plot, task and day are two cases saying different
things, which is the pair the duplicate repair had to arbitrate 188 of.

Six things in it, and four are rules this file already has:

- **THE MERGE IS THE PAGE'S OWN MECHANISM, not a second one.** `group` on a
  column has drawn one cell over a run of rows since the plot average was
  added. It is asked of three more columns now, and of four on maintenance.
- **A RUN HAS TO BE CONSECUTIVE, which the SORT is what makes.** The task
  had to join the sort for that reason: B01 weeded and manured on the 21st
  is two records, and sorted on plot and day alone their cases interleave —
  which draws each record as two broken blocks with the other one's line in
  the middle. The fixture puts the manuring case BETWEEN the interrow ones
  on purpose, because a fixture in tidy order proves nothing about a sort.
- **EVERY FIGURE ON THE PAGE GOES THROUGH `recordCount`** — the summary
  card, the section total, the records badge and the table's own foot. The
  Done By filter already states the reason in its own comment: one of them
  counted differently is one of them disagreeing with the rest.
- **THE FOOT SAYS BOTH FIGURES** — *"Total: 3 records · 6 batches"*.
  Somebody who knew that table as six rows has to be able to see where the
  six went; printing only the smaller number is how a count that was
  deliberately changed reads as work that vanished. **`noun+'s'` gives "6
  batchs"**, which nobody notices in code and everybody notices on a printed
  sheet, so both spellings are written out.
- **ON A PHONE A ROWSPAN MEANS NOTHING.** Below 720px each row folds into
  its own card, so the cards after the first would open on a batch with no
  plot and no day on them. A continuation line carries `.rec-cont` and the
  sentence it is a continuation OF — *same plot · same day*, and for
  maintenance *same plot · same task · same day*. The table is unchanged on
  a desk and on paper, where the merge says it by itself.
- **PAPAN TANDA AND SEEDLING HEIGHT ARE NOT GROUPED.** One sign per plot and
  one measurement per plot: neither has a row the office reads as a repeat,
  so neither has a record key and both go on counting rows.

**WHAT IS DELIBERATELY NOT CHANGED is the NAME.** The heading still reads
*Monthly Audit Report* over a range that need not be a month, because that
is what the office calls this screen — the same reason System Setting's
keys did not move with its labels. It is one line to change the day they
ask.

`tests/one_record_is_one_visit.cjs` holds all three asks — **32 of its 41
checks fail on the previous page**, each by NAME, because every reader is
guarded: a test that dies on the first throw leaves everything under it
unasked. `SHOT=/path.png` draws it as the office sees it, and the phone
card view was looked at as well, a check being unable to read a layout.
`the_report_says_who_did_the_maintenance.cjs` had to learn the merged shape
— it read cells by POSITION, which a rowspan breaks on every line but the
first, so it now expands the spans into a grid and reads that. **Nothing to
run in the database.**

#### AND IT COMES DOWN AS A SPREADSHEET, which is a different document

*"and it also able to download in excel"*, said in the next breath. The
sheet this page PRINTS is read by somebody adding up and signing; a
spreadsheet is read by somebody who wants to SORT, FILTER and PIVOT. They
are two documents, and nearly every decision below falls out of that one
sentence rather than out of a file format.

**IT IS A REAL .xlsx, WRITTEN IN THE PAGE — no library and no fetch.** Two
reasons, and the first rules CSV out on its own:

- **A CASE ID IS THIRTEEN DIGITS.** Excel reads a bare `1791248487117` in a
  CSV as a number and shows it as **1.79125E+12**, so the one column the
  office asked for twice would arrive destroyed. An xlsx cell declares its
  own type, so the case goes in as TEXT and reads back digit for digit.
- **Nothing to 404 at the moment somebody presses the button** — the same
  argument the papan tanda logo is inlined for. A spreadsheet that needs a
  CDN is a button that fails on the day the office is behind a captive
  portal. The zip is STORED rather than deflated for the same reason: the
  alternative is a library or `CompressionStream`, a second thing that can
  be absent, and a month of audits is a megabyte.

**THE SHAPE IS NOT THE PAGE'S, and that is the point:**

- **ONE SHEET PER MODULE, with a NURSERY COLUMN**, where the page draws a
  Pre Nursery section and a Main Nursery one. A filter on that column is
  the two sections back, and a file split across sheets by something that
  could have been a column is one somebody has to glue together before they
  can total it.
- **EVERY LINE CARRIES ITS OWN PLOT, DAY AND TASK.** The table merges them
  down the side of a record because that is how a visit reads on paper —
  and **a merged cell breaks sorting and filtering, which is what the file
  is FOR**. The **Record number** is what keeps the grouping: the same
  number down three lines is one visit, and it sorts and it pivots.
- **A FIGURE IS A NUMBER, AN ID IS NOT, AND A DATE IS A DATE.** All three
  come off the column's own flags — `num`, which `MOD_COLS` already carries
  to decide alignment, and `xlDate`, added beside it. A second list saying
  which column is which is a second thing to get wrong.
- **THE TABLE'S EM DASH IS AN EMPTY CELL.** On paper `—` says "nothing
  here" in a column that has to stay aligned. In a spreadsheet it is a
  VALUE: it sorts after every number, it turns up in the filter list as
  something to tick, and it stops a column of figures being one.
- **THE FIRST SHEET IS THE CONTEXT** — the range, the nurseries, the plot
  search, the per-module counts. A spreadsheet that has left the screen
  with no idea which dates it covers is a column of figures nobody can
  check. It is the one sheet with no filter and no frozen row, being a list
  rather than a table.

**THE SHEETS ARE THE ROWS THAT WERE DRAWN.** `_lastReport` is written at
the end of `generateReport` carrying rows already narrowed by plot, by Done
By and by nursery exactly as the tables above them are — so a figure in the
spreadsheet cannot disagree with the card it was read off. A second read
scoped its own way is how the two come to differ.

**ONE CELL BUILDER (`_xlCell`), because there are two tables to turn into
sheets** — the four module ones and Height by Batch, which is not a
`MOD_COLS` table. Two copies would be two answers to "is this column a
date", and the second copy is exactly how Height by Batch shipped its
`Seeds In` and `Audited` as text for an afternoon.

**AND A WORKBOOK EXCEL REFUSES OPENS TO NOTHING AND SAYS NOTHING**, which
on this screen is the office pressing a button that does not work. So the
checks do not read the file with the code that wrote it:
`tests/the_report_downloads_an_excel.cjs` pulls the real download out of a
real browser and reads it back with **python's own `zipfile`** — whose
`testzip()` recomputes every CRC and length — and `ElementTree`, with a
further section through **openpyxl** where it is installed, which resolves
numFmt 14 itself and so says a date cell is a date without having been told.
**6 of its 57 checks fail on the previous page**, and the rest are not asked
because they are about the contents of a file that does not exist; the test
says that in one line rather than printing fifty of them.

**Nothing to run in the database**, and no `?v=` to move: every line of this
is inside `audit_report.html`, which already carries the three no-cache
metas and which `audit_sw.js` serves network-first and does not precache.
#### And a HEIGHT is read in cm or in m, whichever the office picks

Asked over the one column they had on screen: *plot avg 我要可以选择cm or
换算m*.

**IT IS EVERY HEIGHT ON THE SHEET, which is the only version of it that is
not worse than no choice at all.** A row reading 141.7 · 161.1 · 120 ·
**1.417** is four centimetres and one metre side by side; and this report
has **TWO columns headed Plot Avg** — the Seedling Height table and Height
by Batch — so moving the one in the screenshot would have been two answers
on one page. The three samples, both averages, the batch average and the
four age cards move together.

**THE HEADING IS WHAT CARRIES THE CHOICE ONTO PAPER.** The control is in
the toolbar and `.toolbar` is `display:none` in print, so the heading is
the only thing a printed sheet can say the unit with — which is why every
figure that moves sits under one reading `(cm)` or `(m)`, the block head
over the age cards included (those four carry no unit of their own).
`hgtHead()` is the one spelling of it.

**PRECISION DOES NOT MOVE, and that is the whole of the rounding rule.** A
reading is keyed to a tenth of a centimetre, which is a millimetre, and
**three** decimals of a metre is the same millimetre: 141.7 cm is 1.417 m.
Two decimals reads 1.42 and has thrown a measurement away, and the test
asserts that cell is NOT 1.42.

**cm MOVES NOTHING.** `hgtKeyed` prints a stored reading exactly as stored
while cm is chosen, rather than re-rounding it, so the sheet the office
already reconciles against is the sheet it was until somebody presses m.
`hgtMean` is its twin for a figure this page WORKED OUT — a mean has as
many decimals as the division left it, so that one is rounded to the
unit's own precision. `fmt1` is gone: every one of its callers was a
height.

**IT IS NOT A FILTER, so it reads nothing.** The batch half of this report
pages the whole inventory ledger, and pressing m must not go near it. So
`generateReport` was split: it fetches, then calls **`drawReport(rep)`**,
and `_lastReport` is what a unit change redraws from. Three things in that:

- **`mods` is PASSED and never read off the panel.** The sheet can be
  redrawn after it was generated and the ticks may have been moved in
  between, so a section built off the live panel would draw a module the
  report was never generated for. `buildNurserySection` takes the list.
- **`at` rides in the payload**, because *Generated:* is when the report
  was generated — reading it in another unit a minute later has not
  generated anything.
- **`_maintNarrowed` is restored from the payload** rather than left
  standing, so a redraw says exactly what the generate said.

**A HEADING MAY NOW BE A FUNCTION** (`colHead` / `colLabel` in
`buildTable`), asked at draw time, so the heading and the figures under it
come out of one choice in one pass and cannot disagree. The phone card's
`data-label` is that same heading, so it carries the unit too.

**The control is offered only where the report HAS a height on it** — the
rule the Done By row already follows — and it is **two chips rather than
one toggling button**: a segmented pair says both answers exist and which
is on, where *Show in m* makes somebody read the label to work out where
they are.

**It is NOT remembered between page loads**, deliberately. This sheet gets
printed and passed round, and a unit that is whatever somebody last picked
on one machine is how two copies of one report come to disagree. The
heading names it either way, so the predictable default is worth more; one
line of localStorage the day the office asks.

**AND THE SPREADSHEET COMES DOWN IN THE UNIT ON SCREEN**, which is where
this met the Excel export above — the two were written in parallel
sessions on the same page and merged rather than one replacing the other.
It falls out rather than being a second rule: `_xlSheetOf` asks the same
columns for the same `colHead` and the same `v()` the draw just used, so
one object serves both. Two things had to move for that:

- **`_lastReport` IS ONE OBJECT, not two.** Both halves had reached for
  that name, and two would have been the same report answering in two
  units. It is built at the END of `drawReport` — where the figures it
  quotes are — so a unit change re-makes it identically, and the sheet
  keeps `sheetData` (nursery-filtered, what the Excel is of) apart from
  `data` (what each section filters for itself).
- **The Excel walks `R.mods`**, not the live panel, for the reason the
  sections do.

A spreadsheet headed `(cm)` over a column of metres is the worst of the
three places this could go wrong, because the file outlives the screen.
The figure still goes in as a NUMBER — `_xlCell` reads it back off the
text and `c.num` — so a column of 1.417 sorts and sums.

`tests/a_height_is_read_in_cm_or_m.cjs` drives the real page with the
office's own 141.7 / 161.1 / 120 / 48.9. **20 of its 32 checks fail on the
previous page** — and the twelve that pass are exactly the *cm moves
nothing* ones, which is the point. `SHOT=/path.png` draws **both** units,
a check being unable to read a layout. **Nothing to run in the database**,
and nothing to bump: `audit_report.html` is not in `audit_sw.js`'s
precache list and that worker is network-first for HTML.

## Turning a signup down is a RECORD, and the cross is a SIBLING

The Worker System board opens with a yellow queue — Waiting to be allocated
— which is everybody on the register with no section. It was written so a
worker who had just signed up was on some screen rather than only in the
table. What it had no answer for was a name nobody is ever going to file:
the office does not want this person, and the one thing that empties the
queue is giving somebody a nursery. So four rejected applicants sat in a
queue of work to be done, for ever.

The ✕ on a chip rejects the registration, and it is the admin-close of a
dead plot again, which is where every rule in it comes from:

- **It is a record and never a deletion.** `removeWorker()` was taken off
  this screen on purpose — a worker row is what the work entries hang off,
  and the register is the one place that says a person ever applied. So the
  rejection marks them inactive and writes `rejected_at` / `rejected_by`,
  and nothing is removed. Tick Show inactive to find them again; setting
  them Active on their own record undoes it, which **clears both columns**,
  the same way Active clears the last day.
- **The two columns, never the remark.** The remark is free text the office
  edits, and a rejection that can be undone by somebody tidying a sentence
  is not a record of anything. `isRejected(w)` reads the column, and a table
  without it answers no for every row — which is the safe way round: the
  signup stays in the queue somebody is working through rather than
  disappearing out of it with nothing to say where it went.
- **The cross is a SIBLING of the chip and never a child.** The chip opens
  the worker on a click and carries a drag on a grab, so a cross inside it
  fires both — the office would reject somebody and get their record opened
  over the top of it. `.pend-item` holds the two side by side. Same rule the
  audit board's × follows, for the harder reason there (a button inside a
  button is not a thing a browser will draw).
- **The permission is asked AGAIN at the write.** A cross drawn before
  somebody's access changed is still sitting on the screen.
- **The confirm names the person**, because the crosses are a row of small
  identical targets and the one under the thumb is not necessarily the one
  that was aimed at. No `prompt` for a reason: the office said of the plot
  closures that an admin types the same sentence every time, and a prompt
  somebody dismisses out of habit is a cancel that looks like a save.
- **It rebuilds from the database, not from the screen.**
- **A rejected signup is drawn UNDER the queue, not in it**, so the count
  above is the work actually left to do. Both lists are cut from `shown`, so
  neither is on screen unless Show inactive is ticked — which is how a
  rejection leaves the board at all.

`shared/RUN_ME_worker_rejected.sql` adds the two columns and backfills
nothing: a worker already on the board is not a rejected signup, and a
backfill that guessed at one would be inventing a decision nobody made.
Until it is run the page shows its own orange warning, the ✕ still works,
and the write carries neither column — writing one the table has not got
fails the whole save, which is why `loadWorkers` probes for it the way it
already probes for the PIN, the photo and the two dates.

`tests/a_rejected_signup_leaves_the_queue.cjs` drives the real board in a
real browser, as an admin and as a plain auditor, and asserts no DELETE is
ever sent and that no `prompt` is ever raised.

**The page carries nearly every line of its own code inline**, so the PAGE
is mostly the deploy: the shared files it loads carry a `?v=`, and
everything else in it does not. It was written up here with no no-cache
metas and the note said to add the three the day somebody needed a fix in a
hurry — **that day came**, and it carries them now. One hard reload per
machine to pick them up, and it stays fresh by itself after that.

### A row for every role, and Others is the one column that is not a place

The board drew four rows — FC, Assistant FC, Water Pump Operator, Workers —
and swept everybody else into **Other**. Driver and Gardener were real roles
on the register the whole time, so four people sat under a heading that
means *a role nobody recognises* over roles the list names. And Other is the
one row that **cannot be added to** — adding there would have to invent a
role — so a Driver could not be put on the board at all, which is the
question the office actually asked.

So the rows are Estate Manager, Admin, FC, Assistant FC, Water Pump
Operator, Workers, Gardener, Driver, and then Other. Three things in it:

- **`ROLES` and `BOARD_ROLES` are one list in two shapes**, and the test
  asserts every board row is a role the form can set: a row nobody can be
  given is a row nobody can be added to.
- **The dropdown reads in the order the board draws its rows**, so somebody
  who has just read the board finds the role where they expect it.
- **Neither new role is general nursery work.** `isKnownRole` answers yes
  for them, which is what keeps them off the Work Maintenance tick sheets —
  and `ROLES` has a SECOND COPY in `FC-Portal/src/modules/maintenance/
  helpers.js` that the same rule reads. Change one, change the other.

**And the column they stand in is OTHERS, which was ADMIN for a day.** The
section below this one is the whole story of that column — a place with no
plots in it, `maint: false`, offered by the Location card, last on the
board. It shipped carrying the word **Admin**, and the rows above took that
word away from it: a column headed Admin beside a ROW headed Admin is one
word answering two questions, *where* and *what*. Admin is the job. The
place is simply not-a-nursery, so it is **Others**, and it is the only
column on the board that is not somewhere on the ground.

`shared/RUN_ME_worker_section_others.sql` moves the two people who were
filed under the old code, and is the only thing that puts a worker there.
It deliberately **does not touch anybody's role**: both are keyed Field
Conductor, and whether that is right is a question about those two people,
answered on their own record. A file of SQL deciding somebody's job title
is the one thing that repair must not do.

Nothing else in either system was keyed on the old code — it is not a
maintenance nursery, so neither the tick sheets nor the salary claim have
ever counted it.

**AN EMPTY ROW AND AN EMPTY ORPHAN COLUMN ARE NOT DRAWN**, and both follow
from the rows above rather than being a tidy-up. Once every role the list
offers has a row, **Other** holds one thing — a role typed before the list
existed — so on a register nobody has keyed free text into it is a row of
empty cells carrying a 0 under a heading that means *a role nobody
recognises*: a question about nothing. It comes back the day one turns up,
and it is still the row that offers no Add.

The same sentence about a COLUMN, one word different. `addOrphanSections`
draws one for a section the nursery list does not hold, and **nobody can
ever be added to one** — so an empty one is a heading reading *"ADMIN — not
in the nursery list"* over nothing at all, which is what the office was
looking at after the SQL moved the last two people out of it. The company's
own sections keep their column standing empty, because that is where
somebody IS added, and the orphans carry an `orphan: true` mark so the
board can tell the two apart without a second copy of the section list. A
worker hidden by Show inactive takes the column with them and brings it
back, because the one standing there is still somebody to be moved.

**AND THE NAME SHOUTS, while the RECORD keeps its spelling.** The register
is keyed by whoever keyed it, so Wisnu, Lalu Aenal Mashuri and ROUSELL WAYNE
sat in one column in three different cases and the grid read as three fonts
rather than one board — *"the font not standardize, looks messy"*. It is one
line of CSS on the chip name (`text-transform:uppercase`) and deliberately
NOT a rewrite of the name: a stored name shouted once is shouted for ever,
the next save writes it that way, and `previous_names` fills with a
correction nobody made. Same rule the papan tanda already follows — the row
keeps the real spelling, it is only the board that shouts.

Two things fall out:

- **The form still opens on what was keyed.** `#wf-name` is an input and the
  transform is on the chip, so correcting a name is correcting the name and
  not undoing a paint.
- **`innerText` IS the transform** — the trap this file already names — so
  every check about a name reads `textContent`, and section 6 of the test is
  the one place that wants `innerText`, because what the office is looking at
  is exactly what it asks about.

`tests/every_role_has_its_own_row.cjs` drives the real board; 12 of its 17
checks fail on the previous page.

### The Worker Namelist EDITS, and the Worker System is an organisation chart

The office: *"是不是在这一页做能改比较好， 然后进入worker system就不能改， 只能看他们
是在那个岗位（就像organisation chart那种感觉）"*, and the drag was to go.
So `scan/scan_workers.html` is ONE page with two views, and it is one page
so there is ONE worker form and one set of rules:

- **The namelist** (the default, any hash but `#chart`) is the only place
  anything is written: **+ Add Worker**, an Edit on every row, **Waiting to
  be allocated** at the top (active signups with no section) with Edit and
  a cross that rejects the registration (`rejectWorker`, still a record,
  never a deletion), and **Manage Roles**. Every act has its own Save.
- **The chart** (`#chart`, the Worker System button) only shows: no Edit,
  no drag, no Add, no cross, no role buttons. A name opens its record
  read-only. Its back icon returns to the namelist (`showView`); the
  namelist's goes to the 555 Team page.
- **`editHere()` is the gate** (`VIEW === 'list'` and the `workers.manage`
  permission), asked by `openWorker`, `saveWorker`, `rejectWorker`,
  `openManageRoles` and `saveRoles`, because a hidden button is a paint and
  each of them is reachable from a console.
- **The location is a box on the form now**, with **Not allocated yet** as
  a real choice, so editing a pending signup never files them under the
  first nursery by accident.
- **Manage Roles is a window with its own Save** (`roleDraft`): Cancel
  throws away what was added or removed in it. An added role is stored in
  `nops_maint_config`, key `worker_roles`, and appended to `ROLES` /
  `BOARD_ROLES` in place (`applyCustomRoles`), so it is a row on the chart
  and a choice on the form. An added role is a KNOWN role, so not general
  nursery work; the record's own tick decides the sheets, which `saveWorker`
  writes for every nursery worker (the phone's copy of `ROLES` and
  `shared_job_crew.js` do not know an added role). A role somebody holds,
  active or not, cannot be removed; the eight built in cannot be.
- **The Work Maintenance box is on Add and Edit alike.** It used to hide
  for a worker filed under no nursery, so Add Worker (which opens on Not
  allocated yet) had no box and Edit did. It is always shown, switched off
  with a sentence saying why until a nursery is picked. The "Filed under"
  line shows only on a read-only record; on an editable form the location
  box says it. (A "+ New role" in the Role box was tried and taken back:
  roles stay on Manage Roles.)
- **The setup warnings sit above both views**, so the namelist says which
  SQL file is missing too.
- `scan/scan_worker_list.html` only forwards to `scan_workers.html`, for
  old links; the Worker Namelist tile opens `scan_workers.html`.

Nothing to run in the database.
`tests/the_namelist_edits_and_the_chart_shows.cjs` holds it.


### JOBS on the worker form decide who opens Siram Go and Mata Malam

The Work Maintenance box became **Jobs**, three ticks: Work Maintenance
(the `maint_general` column, as before, needs a nursery location), **Siram
Go** and **Mata Malam**, stored in the worker row `portal.modules.siram_go`
/ `.mata_malam`, beside the Maintenance and Settings switches the Worker
Portal Settings screen keeps there (the save MERGES into `portal`, never
replaces it).

- **Absent is ON**, which is what every worker had before the ticks, so
  nothing moved until somebody unticks a person. An existing record opens
  showing that. A NEW worker is ticked from the role until somebody touches
  the boxes: Water Pump Operator does Siram Go, a Mata Malam / Night
  Watchman / Penjaga Malam role does Mata Malam.
- **The namelist's location filter is the SECTION** (PN, BNN, UNN1, UNN2,
  UNE, Others, then Not allocated), the same list the form's Location box
  offers, because Main Nursery is three places. The table's Location column
  still shows the place with the section under it. Section 10 of the test.
- **The page borrows `npayroll/npayroll_styles.css`**, which pads BODY for
  the payroll side bar whenever `#main` is shown. This page has no side bar,
  so its own style sets that padding back to 0, or the whole page sits right
  of centre. Section 9 of the test measures it.
- **The Jobs row is drawn only for a General Worker or a Water Pump
  Operator** (`roleHasJobs`), and before a role is chosen it is hidden. For
  any other role Save writes `maint_general` NULL (the sheets follow the
  role) and leaves `portal` alone, so Siram Go and Mata Malam stay as they
  were.
- **`shared/RUN_ME_worker_jobs.sql` is the gate**: `worker_portal` hands the
  two keys to the phone, `mata_malam_access` answers OFF for an untick (the
  app then says it is not open for the account), and `mata_malam_submit`
  refuses that worker a check-in. The Worker Portal M coin
  (`FloatingDock pinWorker.modules`, FC-Portal) hides an untick.
- **A staff login is not a register row**, so the app-wide coin on a phone
  with a staff account still follows the portal column alone. Siram Go is
  an outside page with no login, so the coin is the only lever there.

`tests/the_namelist_edits_and_the_chart_shows.cjs` section 5c, and section 7
of `FC-Portal/tests/the_dock_obeys_its_portal_column.cjs`.

### The chart shows ACTIVE workers only, and has no Show inactive

Inactive workers (left, or a rejected signup) were drawn in a grey card
under the board when Show inactive was ticked. The office took it off:
*"不需要show inactive的人， 因为在第一页就已经有inactive的人record了"*. So
the chart (`workerShown`) is the active register only, with no tick and no
card, and the Worker Namelist is where an inactive person is found and set
Active again. The Worker System button is teal. 
`tests/inactive_workers_sit_under_the_board.cjs`.


## The Worker Record reads the conductor's transplanting, and writes ONE column

The Field Conductor records the four transplanting jobs on his own portal:
the plot, which job, the day, and the crew. They land in
`nops_transplant_field_records`, the salary claim prices them — and until
now the office had **no screen that showed them at all**. The one place the
work appeared was a figure on a claim.

So Worker Record has a fifth tab. It is DATE · PLOT · WORK · QTY and a
column per worker, the same shape as the four beside it.

**THE CREW WAS READ-ONLY HERE, AND THE OFFICE ASKED FOR IT OPEN** — *"每一个
员工是用打勾的形式 打勾的下面才是数量 所以如果FC tick错人/填错号码 我们都可以改
所以后面的check还要加一个edit选项"*. Every worker cell is a TICK with that
worker's share under it, and **Edit** beside Check opens ONE row: tick or
untick a name, and on the split job (polybag filling) key the figure under
it; on the other three the figure divides by itself, off `tpShare` on the
draft. That makes the office a second writer of the crew, and what keeps it
safe is rules this file already has:

- **A CHECKED ROW IS NOT EDITED.** No Edit until somebody Unchecks it —
  changing what was agreed starts with taking the agreement back. The
  trigger would clear the tick anyway; a tick vanishing under somebody is
  worse than a button they cannot press yet.
- **A job recorded as NOT DONE is not edited here** — turning that answer
  into a crew is a different decision from correcting one.
- **`wrAllows` is asked at Edit AND at Save**, so a verified sheet refuses
  in JavaScript.
- **ONE write, only the crew**: `workers`, plus `total_qty` where the job
  splits — the same two the phone writes. A crew of nobody is refused.
- **The existing `Authenticated write` policy already allows it**, so
  nothing to run in the database.

`tests/the_office_corrects_a_transplant_crew.cjs` drives the real page with
an `update` that LANDS (`SHOT=/path.png` draws an open row).

**The office also writes CHECKED** — see the section below.

**The Transplanting banner names only a name the REGISTER cannot place**
(`_tpOffRegister`, `pay.tpNotOnRegister`). Martini, on the register with Work
Maintenance unticked, read *"has no column here and the Nursery Payroll will
not pay it"* on Transplanting, which was false twice: an off-list name still
gets a column on this sheet, and `transplantFieldLines` pays a crew by name.
The Jobs tick is about the Work Maintenance sheets, not this one.
**And a register name is an ordinary column whatever its state today.** The
record is the work done that month, so Asriawan made Inactive in December
still has September, and a record naming an OLD name (`Fauzan`, now
`Muhamad Fauzan` through `previous_names`) is read under the new one
(`_tpRegName`), on the sheet and on the claim (`transplantFieldLines`).
**Inactive with no last day keyed was read as gone from EVERY month**, so
Asriawan, made Inactive on 3 Dec, vanished from September. Two halves: the
Worker Namelist now writes TODAY as the last day when Inactive is saved with
the box empty, and the month readers (`workersForMonth` here,
`_rowsOnMonth` in `npayroll_script.js`) take `updated_at` as the last day
where none was keyed. Change one, change the other.
**The Transplanting PDF shares plots out evenly** (*"U6 U17 一页 U19 U21 一页
... 空白太大了"*): `tpBalancedPages` takes the fewest pages a plot-at-a-time
fill needs and splits the plots over them so the fullest page is least full,
never splitting a plot (a plot longer than a page falls back to
`payrollPlotPages`). A landscape sheet starts and ends 12 mm from the edge,
the floor reserves only the total and the held / not-done lines that exist,
and **the paper drops a worker with no share in the month**
(`tpPdfColumns`, also what picks portrait or landscape). The screen keeps
the job list. `tests/transplant_pdf_pages_are_balanced.cjs`.
**The Transplanting PDF is ALWAYS landscape** (*永远都是横的*), whatever the crew: a month with no record left no worker column and came out portrait. `tpPdfColumns` still decides the columns. **And on the SCREEN an inactive worker with nothing in the month has no
column** (*"他们不是inactive了嘛"*), in `tpWorkerColumns`: the month rule keeps
them on the list for the month they left in, which is right only where they
worked it. An inactive worker who DID work the month keeps the column.

**In view mode a job divided EQUALLY is the tick alone and the split job is
the figure** (*平除的部分用tick 没有的就用号码*): Blanket Spray, Lining and
Transplanting show a tick, Polybag Filling the number keyed, somebody not
on the crew a blank cell; the share of an equal job is in **Capacity per
Worker** (the row divided by the crew; a dash on the split job). An added
job shared equally has the same column. Edit shows boxes and figures. **A checked Seed Planting & Hyplug row reads the same way**
(*我要向transplanting的format*): the figures bold and centred
(`.sp-cell-ro`), no greyed input boxes; a row that can still be keyed
keeps its boxes.

**The share is the CLAIM's rule, and a test holds the two together.** One
worker's figure is the quantity keyed against their name where the job
splits (polybag filling), and the plot's `source_qty` divided equally among
the crew otherwise. `tpShare()` here and the two lines inside
`transplantFieldLines()` in `npayroll_script.js` are the two copies; change
one, change the other. A sheet that divides a plot one way and a claim that
divides it another is one worker paid for work the sheet credits to somebody
else, and this codebase has that fault often enough to have its own heading.
`tests/the_worker_record_shares_like_the_claim.cjs` lifts BOTH out of the
shipped files and drives them over the same records.

Three smaller things:

- **Asked by `schedule_month`**, the same key the claim asks on. The record's
  own month decides which claim pays it; a second rule here would put a row
  on this sheet that the claim does not pay.
- **The PLOT decides the nursery**, the house rule — the record's
  `nursery_name` is whatever the FC Portal had on screen, and the plot is the
  thing that is somewhere.
- **A name the register cannot place still gets a COLUMN**, after the
  register's own, and the sheet says so underneath (`pay.fieldNoColumn`).
  Every other tab here is a tick sheet where the office decides who may be
  ticked; this one is a record of a decision already made in the field, so a
  name with no column would be a worker's share leaving the sheet with
  nothing saying it had gone.

**THE DATE COLUMN IS THE BATCH REPORT DAY**, not the day the job was keyed
— *"这边的日期 要跟着batch report的日期"*. The conductor keys the four jobs
whenever he reaches the sheet, so a plot of rows all read 28/10. The column
shows the `transaction_date` of the plot `Transplanted` row (Tab 3), matched
on the plot and the record own batches as sets, the latest day where it
names several; a record nothing matches keeps its keyed date and the hover
says which. **Display only**: `schedule_month`, which decides the claim that
pays it, does not move. `tests/transplant_date_is_the_batch_report.cjs`.

`TP_JOBS` is the **third copy** of the job list — FC-Portal's
`transplantData.js` and `npayroll_script.js` have the other two. Only the key
and the label are needed here; the matching and the rates stay where they
are.

## The transplanting claim is paid on a row the OFFICE has checked

The four jobs are keyed by the Field Conductor and used to reach the salary
claim straight from there. `loadTransplantField` said why in its own words:
*keying it IS the signature, and there is no second person to wait for.*

What that left out is that the office has to AGREE a figure before it prices
it — a quantity the report is still moving, a crew somebody is about to
correct, a plot keyed against the wrong month. There was no way to hold one,
so **the first anybody saw of a figure was the money.** It is the same
Checked tick the other four Worker Record tabs have carried for months,
asked of the fifth, and the claim quotes the same sentence as the sheet:
*ONLY A CHECKED ROW REACHES THE CLAIM.*

Five things in it, and four of them are faults this file has had before:

- **Held work is COUNTED AND NAMED.** A claim short of work reads exactly
  like a quiet month, which is the thing this system is most careful about.
  The claim prints the money (`transplantHeldLines()` prices the held rows at
  their real piece rate), the rows, the plots and where the tick is; the
  Worker Record foot carries a **Held back** line under the total; and the
  by-plot table — which counts what the claim pays, so it agrees with the
  cards above it — says which plot it left out.
- **A month entirely held is NOT a month nothing was recorded in.** Both
  empty sentences had to learn the sixth answer. "No transplanting was
  recorded" over a month the conductor spent keying is the office telling him
  his work never arrived, which is the whole argument of
  `transplantEmptyLead`.
- **IT FAILS OPEN.** A database that has not had the SQL run refuses the
  whole select over a column it has not got — and the error it sends back
  ("could not find the column") is matched by the quiet branch that turns a
  missing TABLE into an empty list, so the sheet would have read EMPTY over a
  month of work. Both readers fall back to the columns that have always been
  there, every row is paid the way it was before the tick existed, and both
  SAY SO: red on the claim, orange on the tab. A gate that cannot be read
  must not take a month off a claim — same reason access fails open. And a
  gate that is missing is said LOUDER than being short, because a claim
  paying work nobody agreed while the office believes it is gated is worse
  than one that is light.
- **The tick is cleared by a TRIGGER, not by a screen.** Three things write
  that table — the FC Portal sheet, this page, and somebody in the Supabase
  dashboard — and a conductor who corrects a crew after the office agreed the
  row has changed what is being paid. A rule living in one screen is a rule
  the other two do not obey; same reasoning as `previous_names` on the worker
  register. Only the fields that decide the MONEY clear it (the day, the
  plot, the job, the month, the quantity, the crew) — a corrected remark or
  batch name leaves the agreement standing — and a write that corrects a
  figure AND agrees it in one go is left alone, or the tick could never be
  set.
- **Nothing is backfilled.** A tick nobody made is not a signature, and
  seeding one would be the SQL deciding a month the office has not looked at.
  So the first claim after it is run is NOUGHT and names everything it is
  holding. That is the office being asked the question for the first time,
  and `shared/CHECK_transplant_held_back.sql` is the size of it — every
  nursery-month, how many rows are agreed, and the capacity on no claim.
  Hand it over with any change here.

### Which of the six reasons an empty sheet is, and how to read it off the screen

The office asked why BNN and UNN1 had no transplanting in October, and the
answer is in the sentence the screen was already printing. **The by-plot
table has two empty sentences and they mean different things**, which is the
whole point of `renderTransplantByPlot` carrying both: *"N plots … are
waiting to be Checked"* is work recorded and not agreed, and the bare
*"Nothing transplanted in UNN1 for October 2026"* is drawn only when the
section has no row in `transplantField` **AND** none in `transplantHeld` —
which between them are every row the read returned. So that sentence means
exactly one thing: **no record came back for `schedule_month = 'Oct 2026'`
whose `nursery_name` normalises to `UNN1`.** Reading it the other way round
and going looking for an unticked row is an afternoon spent on the one
branch the screen had already ruled out.

What is left is four causes, and `shared/CHECK_transplant_not_on_claim.sql`
separates them in one paste. It was rewritten for this:

- **It answers for EVERY section**, not the one circle somebody edits into
  line 1 — the office asked about two nurseries and the old file would have
  been run twice. One batch is the example, never the scope.
- **It knows about the Checked gate**, which it predated. `checked_at` is
  read as `to_jsonb(t) ->> 'checked_at'` rather than named as a column, so
  the file still parses on a database that has not had
  `RUN_ME_transplant_checked.sql` run — the same trick as the `DO` block
  that keeps `storage.buckets` out of a `CASE`. An absent column and an
  unticked row both read NULL, so the **first row of the result says whether
  the gate is installed at all** and the held counts mean nothing until it
  does.
- **NOBODY NAMED is asked before the Checked test.** Both can be true of one
  section, and a record with an empty crew pays nothing even once somebody
  ticks it, so that is the answer somebody can act on.

**And the fifth cause is invisible to any query.** `loadTransplantField`
turns ANY read error into an empty list — the branch exists so a database
without the table goes on working — so an RLS refusal or a dropped
connection draws a month with nothing in it and nothing anywhere saying so.
Only the `checked_at` error is told apart and said in red. If the check
below says the work is there and on the claim, that is what is left.

**A MONTH THE OFFICE HAS VERIFIED IS ALREADY AGREED**, and more strongly
than a tick. The Transplanting sheet keeps no snapshot the way Work
Maintenance does — `verifyCurrentSheet` builds one for `maint` and `null`
for everything else — so it is always read live. Without this exception,
deploying the gate would take every settled month to NOUGHT, and the office
could not even put it right: ticking a row in a locked month is not a thing
this system lets anybody do. `_tpVerifiedMonth` asks `MJMPayrollLock` for
the row's own section, and `splitTransplantField` RE-SPLITS on every read
rather than once at load, because the lock module loads in parallel with the
rows and a verified month would otherwise look unverified for the first
draw.

The Worker Record tab **cannot** ask that question — `nursery_ops` loads no
payroll-lock module and has no business growing one — so its Held back line
states the rule and NAMES the exception in a clause rather than deciding it.
A second copy of a verification rule, in a page with none of the data, is
the thinner-copy fault this file is full of.

A pill is still offered for a nursery whose ONLY transplanting is held
(`transplantExtraSections` asks the held lines too), or the one sentence
saying it is being held could not be reached.

`shared/RUN_ME_transplant_checked.sql` is the two columns and the trigger.
`tests/the_transplant_claim_asks_the_office.cjs` drives the real loader
through all three cases, and `tests/transplant_claim_empty.cjs` holds the two
new empty sentences against the real page in a real browser.

### A job NOBODY DID is on neither list, and it is an answer

A blanket spray is not always needed, so the Field Conductor can answer a
job with *"nobody did this"* — `shared/RUN_ME_transplant_not_done.sql`, and
the FC Portal's own `CLAUDE.md` says why the plot needed a way to say it.
It is an ordinary record of the table with an **EMPTY CREW** and `not_done`
set, so `transplantFieldLines` has always dropped it: the money needed no
change at all. What needed changing is every screen that reads a crew of
nobody as a crew somebody FORGOT.

**IT IS NOT HELD WORK.** Held means the office has still to agree a figure,
and there is no figure here to agree. Left in `transplantHeld` the claim
would read *"RM 0.00 is NOT on this claim — 1 row has not been Checked"*
and send somebody to tick a row that can never pay anybody. So
`splitTransplantField` takes these rows out FIRST, before the tick is asked
about, and they are in NEITHER list — `transplantNotDone` is the third.

Five things follow, and four of them are sentences this file already has a
heading about:

- **A month whose records all say "not done" is not an empty month.** Both
  empty sentences and the by-plot table learned a seventh answer. "No
  transplanting was recorded" over a conductor who answered every question
  put to him is the same wrong sentence as telling him his work never
  arrived, which is the whole argument of `transplantEmptyLead`.
- **It is COUNTED AND NAMED**, with the plot and the job, in the claim's
  notes, in the by-plot note and under the Worker Record total — in SLATE
  rather than amber, because held work is a question waiting for the office
  and this is an answer already given.
- **The Worker Record offers no tick on one.** A Check button would offer a
  tick that moves no money, and a ticked row that pays nobody is what
  somebody later reads as a fault. Its Qty cell says *Nobody did it* rather
  than quoting the plot's figure — that figure is what the job WOULD have
  been, and printing it reads as capacity somebody worked.
- **TWO OPTIONAL COLUMNS, AND POSTGREST NAMES ONLY THE FIRST IT CANNOT
  FIND**, so both readers' fallbacks became LADDERS rather than two ifs:
  each refusal drops the column it names and asks again. A missing
  `not_done` needs no warning, unlike a missing `checked_at` — a not-done
  record cannot exist on a database without the column, so every row reads
  as an ordinary one, which is the truth.
- **The flag decides, not the crew left on the row.** `_tpNotDone` is
  asked in `transplantFieldLines` and in `tpShare` as well as in the split,
  because a row hand-edited in the Supabase dashboard could carry both.

**One trigger function in TWO files**, word for word: both
`RUN_ME_transplant_checked.sql` and `RUN_ME_transplant_not_done.sql` create
`nops_transplant_clear_check`, so whichever is run last is the one the
database keeps and a condition added to one and not the other is a tick
surviving a change it should not. `not_done` is compared THROUGH `to_jsonb`
in both — never named as a column — which is what makes the body parse on a
database where only one of the two has been run, so the order does not
matter. Section 10 of `tests/the_transplant_claim_asks_the_office.cjs`
compares the two bodies with their comments stripped.

`shared/CHECK_transplant_not_on_claim.sql` asks NOT DONE **before** NOBODY
NAMED, for the reason above: such a record has an empty crew as well, and
"go and add who did the work" is the wrong instruction for work nobody did.

## User Access is one block per PORTAL, and two of them were on no screen

The screen was five flat doors in no particular order — the back office, the
two phone apps, the worker register and the screen itself — with the FC
Portal the only one carrying anything inside it. The office asked for it to
read the way the company is arranged: a block per portal, and under each the
things that portal offers.

Two things fell out of that, and the second is what was actually broken.

**Worker System and User Access Setting are not siblings of the back office.
They live inside it.** Nothing about the ticks changed — the same two
`scan_areas` keys, the same fallback — only where they are drawn. Which is
exactly why the SEEDING had to learn about them: `openRow` walked the top
level and recorded what each door was drawing, so a nested door it no longer
walked would be saved as nothing and read as a no the next time. `ALL_AREAS`
is the flat list, and every rule about a tick — the fallback, the seeding,
the save — is about the TICK and not about where it sits.

**The Admin Portal and the Auditor Portal were on no access screen at all.**
`scan_areas.admin_portal` and `scan_areas.audit_portal` have gated their two
doors on the 555 MJM Team page since they moved there, and were written by
nothing — so the only way anybody held either was the fallback.
`scan_user_access.html`'s own copy of `canScanArea` had neither case, which
did not matter while they were ungrantable and mattered the moment they were
not: `default: false` read every Admin Portal person as holding nothing, so
their block drew closed and nothing inside it could be reached. **A screen
that keeps its own copy of a gate has to conclude exactly what the gate
concludes**, which that file already said in its own words about the other
five.

What is inside them is stored where each module ALREADY reads it, because
two screens writing one answer is fine and two answers is not:

- **Admin Portal** — `mobile_actions.<page>.view`, mirrored to
  `mobile_pages`, which is the shape `shared_module_access.js` has written
  for every module with its own User Access screen and the one
  `MJMAccess.canDo('mobile', page, 'view')` reads back.
- **Auditor Portal** — `audit_actions` / `audit_pages`, **the same keys
  `audit/audit_user_access.html` already writes**. Two doors onto one answer.
  `tests/user_access_reads_portal_by_portal.cjs` lifts that file's page keys
  out of it and compares, so the two cannot drift.

Four more things, each a way this goes quietly wrong:

- **LOOKING IS NOT DECIDING**, and the two new blocks could most easily have
  broken it. Writing today's effective answer into every row somebody merely
  OPENED turns "nobody has been asked" into a decision, and the module level
  stops answering for people it used to answer for. So a store is settled on
  FIRST TOUCH (`settleStore`) and not on open: press a tick in it and the
  whole block becomes explicit, the way that module's own screen writes it;
  press nothing and the row carries no entry at all.
- **Seal Management is the portal's OWN screen, and not the hub module of the
  same name.** The Admin Portal grew a `seal.html` of its own, so the tick is
  an ordinary `mobile` page like the three above it — the seals are received
  and scanned in the field, which is where that screen is.
  `seal/seal_dashboard.html` is a different screen at a desk with a module of
  its own (`modules.seal`), granted on the main User Access as it always was,
  and this row does not touch it. The test asserts that separation, because
  two screens sharing a name is exactly how one tick comes to close both.
- **The Worker Portal's Maintenance is a line, not a tick.** A worker signs in
  with a PIN, so the modules on their phone hang off THEIR row of the payroll
  register — nothing here could ever read a tick on an e-mail account. The
  row says where the answer lives (System Setting → Portal View & Function
  for the company, Worker Portal → Settings for the worker) and carries no
  checkbox.
- **The people list is three modules now, not one.** It filtered on
  `modules.scan`, from when this screen governed the FC Portal and the back
  office — so an Admin Portal person with no scan access of their own, which
  `scan_admin.html` says in its own words is an ordinary thing to be, was
  missing from the one screen that grants them anything.

**And the Admin Portal now OBEYS its ticks**, in the other repository.
`hasOpsAccess()` let anybody holding any staff-grade module into every one of
its screens, so the office could have ticked whatever it liked and the phone
would have opened the door anyway. `canOpenAdminPage()` in `Mobile`'s
`src/lib/auth.js` is the read, `AuthGate` takes a `page`, and the dashboard
filters its tiles on the same call — a tile drawn over a page that would
refuse is a trap, and a page open with no tile is access nobody can see.
Absent is a yes, as everywhere. A refused page goes back to the DASHBOARD and
not to `auth.html`, which is the Pending Access notice and means something
else entirely. `Mobile/tests/the_tiles_obey_the_office.cjs` holds it.

**`scan_user_access.html` now carries the three no-cache metas.** It keeps
every line of its own code inline, so the page IS the deploy — and a
permission screen is the worst place in the system for a browser to be
showing yesterday's rules while the office believes it has changed them.

### Module Assess Control is laid out on the office's eleven points

Only the DRAWING of `scan/scan_user_access.html` moved; every tick reads and
writes the keys it always did, and `user_access_reads_portal_by_portal.cjs`
still holds the keys.

- **Every block opens FOLDED** with a summary in its header (`3/5 on`,
  `Off`). `openBlocks` keeps a block unfolded across `render()`, so a tick
  never snaps it shut. The portal tick is OUTSIDE the label now: the name
  unfolds, only the box opens the door.
- **The Auditor Portal is one matrix** (`auditMatrixHtml`): an audit per row,
  Open / Record / Edit / Delete across, explained once above. Same
  `data-mpage` / `data-mact` inputs. A card per audit on a phone.
- **`danger:true`** marks a tick that cannot be taken back — Maintenance
  Delete (moved LAST in its list) and the audit Delete. It is red and asks
  before it is ticked; unticking never asks.
- **Presets** (`applyPreset`): Admin = only the Admin Portal; Field Conductor
  = only the FC Portal, every page and action but Delete; Auditor = only the
  Auditor Portal, Record and Edit; Worker = only the 555 Worker Portal; plus
  Select all (asks, it opens Delete) and Clear all. A preset settles a store
  before moving it, and raises that portal's module from None to Normal
  (never lowers one), because `canDo` refuses before it reads a tick. Custom
  lights when the open doors match no preset.
- **Save lights only on a change, and counts it.** `snapshot()` flattens what
  the draft effectively answers and `changeCount()` compares it with the
  snapshot taken at `openRow`, so settling a store (which writes what was
  already showing) counts as nothing. So pressing Save on an untouched row is
  no longer possible at all, which is the strongest form of *looking is not
  deciding*.
- **The register job title** (`mjmnpayroll_workers.role`, matched by name on
  letters and digits) is a tag beside the name, with the e-mail under it. A
  name the register does not carry gets no tag rather than a guess; two
  accounts sharing a name share its tags, and the e-mail is what tells them
  apart.
- **The Admin Portal is drawn once.** `mobile` left `OTHER_MODULES`; its
  level is the select in the Admin Portal block's header, writing the same
  `modules.mobile`. `PORTAL_MODULES` still lists `mobile`.

**And the Admin Portal carries NO level select at all** — it sat in the
header for a day after the merge and the office asked for it off. Ticking
the Admin, Auditor or FC Portal open raises its module (`mobile`, `audit`,
`scan`) from None to Normal, never lowers one, because `canDo` refuses
before it reads a page tick. **The way back is an ICON** on this page, on
System Setting and on the Worker System board: a round arrow, its words
(*Back to Nursery 555 Team*) kept as the tooltip and `aria-label`. And on
`scan_admin.html` the **Audit Portal door opens a new tab** like the FC,
Admin and Worker doors beside it.

`tests/module_assess_control_layout.cjs` — 44 checks, **37 fail on the
previous page**, each by name. Nothing to run in the database.

### Worker System has its own ADD & EDIT tick, because opening it was not editing it

A user was given Worker System on Module Assess Control and could change
nothing on the board: `scan_workers.html` gated every write on the Nursery
Payroll module (`npayroll_actions.workers.manage`), which that screen never
shows. A tick saved and not obeyed, again. **Worker System — add & edit
workers** (`scan_areas.workers_edit`) is that answer now, nested under
Worker Portal Manage. Absent is nobody asked, and the Payroll rule still
answers (`canScanArea('workers_edit')` in `shared_access.js`, and
`workersEditAnswer()` read straight off the row in the page, so a cached
shared file cannot take it away). Section 10 of
`tests/the_board_is_read_only_until_edit.cjs`. Nothing to run.

### More than one portal opens the DOORS, whoever holds them

YM Chai was ticked for the FC, Worker, Admin and Auditor Portals with Worker
Portal Manage left off, and saw only the FC Portal. The hub's Nursery 555
Team tile asked ONE question, *is this person a scan admin*, and anybody
who was not went straight to the FC Portal app, where the other three
portals are nowhere. A tick saved and not reachable, the fault this file
keeps finding.

So the tile asks which portals the person HOLDS: Manage, or more than one
portal, or the Admin or Auditor Portal opens `scan/scan_admin.html` (the
page of doors); exactly one phone portal goes straight there, the Worker
Portal to `#/worker`. `scan_admin.html` lets in anybody holding two
portals, not only Manage, Admin or Auditor. **The hub does not load
`shared_access.js`, so `portalsHeld()` in `index.html` is a COPY of
`canScanArea()`'s fallbacks**, and section 4 of
`tests/a_person_with_many_portals_sees_the_doors.cjs` compares the two.
5 of its 12 checks fail on the previous pages. Nothing to run in the
database.

### And then the Auditor Portal's two actions were read for the first time

Putting the block on the screen is what made it worth asking whether anything
obeyed it, and **Record a new audit and Edit & delete past audits were read by
nothing.** Unticking Edit saved cleanly, showed as set on both screens that
offer it, and that auditor went on editing and deleting. It is the same fault
the `view` half of `audit_supabase.js` was written to correct, one level down,
and that file says so in its own comment: *"audit_user_access.html has always
written `audit_actions.<page>` … but nothing in the audit module ever read
them."* The `view` half was fixed then. The actions were not.

`canAuditAction(action, page)` is the read and `requireAuditAction` is the
click-time guard. Four things in it:

- **IT IS ASKED BEFORE THE WORK, NOT AFTER IT.** A permission tested when
  Save is pressed is tested at the end of an audit somebody has walked a plot
  to fill in — the same mistake as the save that was the only thing asking
  whether a login could save at all. So the FORM refuses to open, and the
  save asks **again**, because a form opened before a permission changed is
  still sitting on the screen. `editMode` is what decides which of the two
  ticks a save needs.
- **Delete is its OWN tick**, and it was half of Edit for a day. Correcting a
  figure somebody keyed and removing the morning it was recorded for are
  different acts with different consequences — the same argument that gave
  `delete` its own box on the FC Portal's Maintenance — and the office asked
  for the two apart. It is asked **beside** the admin test rather than
  instead of it, in both the confirm and the modal's own Delete button, which
  is reachable on its own. On Papan Tanda, deleting a BATCH takes its linked
  audit with it, so that one asks `delete` too; editing a batch row asks
  nothing, because a batch record is not an audit.

  **A ROW SAVED BEFORE THE SPLIT ANSWERED THE OLD TICK.** It carries `edit`
  and no `delete`, and there are only three things that can mean: read the
  absent key as OFF and a deletion is taken from somebody nobody closed; read
  it as ON and one the office deliberately closed comes back; read the OLD
  key and you have what they actually answered. Only the third is true, and
  it holds until somebody saves that row again on either screen.
  `fallbackTo:'edit'` on the action is the declaration, and **three readers
  honour it** — `canAuditAction` on the phone, `modPage` in
  `scan_user_access.html`, and `effectiveActions` in
  `shared_module_access.js`, which is the audit module's own screen. A screen
  drawing `delete` unticked over a gate that allows it is the worst kind of
  wrong, because it looks configured; section 8 of the test drives two of
  the three against each other on the same saved rows and asserts the third
  still carries the line.
- **It fails open.** No entry for the page is nobody having been asked, an
  absent action key is the same, and only an explicit `false` is a no. A page
  the office has closed closes every action inside it, there being nothing
  left to do on it.
- **The refusal names the screen that would switch it back on**, in both
  languages — a button that does nothing is reported as a broken app.

Two traps found doing it, both worth keeping:

- **`openForm` and `saveAudit` in `audit_maintenance_script.js` declare
  `const t = tasks.find(…)`**, which SHADOWS the translation function `t()`
  for the whole of their scope — so a `t('…')` before that line is a
  `ReferenceError` and not a message. `_mtSay()` is said from file scope,
  where `t` means what it means everywhere else.
- **`audit.mjmnursery.com` is a machine-written MIRROR** of `audit/` and its
  own README says so: edit here, bump `VER` in `audit_sw.js`, and the mirror
  follows. Every page's `?v=` on the six changed files moved with it, or a
  gate written today reaches a phone next month.

`tests/the_audit_ticks_are_obeyed.cjs` drives the rule through the SHIPPED
`audit_supabase.js` and holds all four modules to the same five places.

**And the `?v=` on this module carries a revision LETTER** — `20261012e`,
`20261022a` — which a digits-only `(\d+)` reads as `20261012`, so two
different versions compare equal and a check passes over a page asking for
yesterday's file. The test matches `[0-9a-z]+`. Worth knowing before writing
any other check against these numbers: **somebody else may have bumped them
the same day**, so the next letter is the one above everything in use and
not simply `a`.

## The Work list belongs to the system RAISING the case

The office set "Request Transplanting Signboard" up under **FC Portal** on
Case Routing, with a rule reading *solved by Admin Portal · Admin 2*. Then
they opened the Nelos dock **on the FC Portal**, chose to give the case to
Admin — and the title was nowhere in the Work list.

Both raise forms filled Work from the **destination**: pick Admin and you
were offered ADMIN's own titles. So a title filed under the system that
raises it could not be raised from that system at all, and the one list that
did contain it was the list for the system it was being sent to. The screen
that files titles under the system that raises them, and a form that asked
it the other way round, were two answers to one question.

**And it was worse than a list in the wrong order.** Both forms write
`assigned_module` themselves, and `nelos_route_case()` returns early on a
case that already names its queue — so **every rule on Case Routing was dead
for anything raised from a form**, which is nearly everything. The rules only
ever reached the cases a module raises in code. A setting saved and not
obeyed, in the one screen whose whole job is to say where work goes.

So:

- **The list is the raising system's** (`workList()` / `mine` in the Mobile
  copy), falling back to the destination's only where the raising system has
  no titles of its own — which keeps the hub working, since a case raised
  from `index.html` has Nelos itself as its source.
- **The destination falls OUT of the work.** Choosing it reads the rule the
  way `nelos_route_case()` reads it — the category's own first, then the
  section default — and fills in the system and the PIC. Changing either
  afterwards still overrides it for that one case, which is the whole reason
  those two selects are still there and not a line of text.
- **WORK is asked first**, because the destination now follows from it.
  Asked after, the form would move an answer the person had just given.
- **The rule is applied on EVERY change of work**, not only the first:
  picking the work is the later act, so it wins, and picking a different one
  moves the destination again.

**TWO COPIES, ONE DECISION** — `shared/shared_nelos_dock.js` and the Admin
Portal's own `Mobile/src/components/NelosNewCase.jsx`. The dock already said
so in its own comment ("one form on every surface, so keep the two in step")
and the two had drifted into the same fault rather than apart, which is the
only reason this was one fix. `tests/the_work_list_is_the_raising_system.cjs`
lifts the real `routeFor` out of the shipped dock and holds both files to it.

**The dock is loaded with no `?v=` on 49 pages**, the same exposure
`shared_cf_select.js` has: a browser holding yesterday's copy keeps it until
one hard reload.

### An ANSWER left standing where a QUESTION goes reads as a second question

The rule was right and the form said it in the wrong order. The office
opened Add New Case on the FC Portal and described the screen: an **Assign
to** box standing open, already reading *FC*, above a Work list full of
jobs the FC Portal does not solve. *"it seems like confusing, cuz there is
'assigned to' when we open case."*

Both halves of what they were looking at are correct — the Work list is the
RAISING system's titles and the destination is the RULE's answer — and
putting the answer on screen **before the question it follows from** turns
one question into two, with the top one contradicting the list underneath
it. Nothing was broken; nothing on the screen said which box was waiting
for them.

So **the destination row is not drawn until it has an answer**, and
`showDest()` is the one test. Three things count as an answer, and the
third is the one that is easy to drop:

- a **WORK** has been chosen, so the rule has had its say. Both selects
  stay editable, because overriding the rule for one case is the whole
  reason they are not a line of text;
- an existing case is being **EDITED**, where the destination is a fact
  about that case rather than a question;
- there is **no work list to derive from** — a system with no case titles
  falls back to a typed line, nothing derives a destination from a sentence
  somebody typed, and the person has to say where it goes. Hidden there the
  form could not be filled in at all.

Three things fall out, and each is a way the hiding alone would have been
worse than the standing box:

- **A WORK WITH NO RULE FALLS BACK TO THE SYSTEM THAT RAISED IT** — what
  Case Routing promises at the foot of every block in those words, and what
  `nelos_route_case()` does with a case naming no queue. `onWork` used to
  return early and leave both alone, which was invisible while the row was
  always on screen and is not now: the row would come back carrying
  whatever the LAST work put there, which is nobody's answer reading as if
  it were one. **Nelos itself is the exception**, exactly as in the
  dashboard's `routedTo()` — the case log is not a queue anybody works, so
  there is nothing to fall back to and the row asks. **An unreadable
  `nelos_routes` still leaves both alone**, the fail-open every other gate
  here follows.
- **THE REFUSAL HAS TO NAME SOMETHING ON SCREEN.** `submitCase` asked
  `assignTo` first, so pressing Create on a blank form answered *"Choose
  who this is for"* over a box that is not on the page. The work is asked
  first now, which is also the order the form asks them in.
- **The phone copy had never been put in step on the ORDER.** The list
  source and the rule were fixed in both; `NelosNewCase.jsx` kept **Assign
  to → Work → PIC**, which is the layout the fix was about. It is Work
  first, with the pair behind one `showDest`, in both.

**The NELOS dashboard's own drawer is deliberately NOT in this**, and the
reason is in its `routedTo()`: a case raised there has Nelos as its source,
and Nelos has no queue to fall back to, so the destination is a real
question on that screen. Three raise forms, and only the two raising from a
real module can answer it for the person.

`tests/the_destination_follows_the_work.cjs` drives the REAL dock in a real
browser — it serves the repository itself, so nothing has to be started
first — and 11 of its 25 checks fail on the previous code. Two things it
had to learn, both of which make a browser test wait for nothing:

- **`window.NelosDock` exists before the dock does.** The handle is
  assigned as the file evaluates; `dock` is built at the end of `boot()`,
  after four awaited reads, and `newCase()` answers **false** until then
  and draws nothing. Waiting on the handle is waiting for nothing, and what
  fails afterwards is whatever check comes next.
- **The typed Work line ships with no `hidden` attribute**, so "the typed
  line is showing" is true of the blank markup. That condition passed over
  the four sections where the dropdown comes up anyway and timed out on the
  one case it was written for. `#nd-f-to` having its options is the signal,
  because `populateForm` is the only thing that fills it.

And one about asserting absence: `!!row && !row.hidden` read a **missing**
element as "not shown", so the first section passed over the very page it
was written about — the previous markup had no id on that row at all. It
answers `'no such row'` now, which is a different thing from `false`.

### And then Case Routing turned over: the TITLE names the queue, not the page

Everything above this line is the history of one rule, and the office
restarted it in a sentence: *"the nelos case routing setting change to case
category, from system, PIC. meaning the case category under that system is
the type of case that portal PIC need to solve."*

So the screen turned over. The block used to be the system that RAISES a
title, with a *Solve by* half on the right:

    FC Portal                      <- raises
      # | Case Category | System | PIC
      1 | Request Transplanting Signboard | Admin Portal | Admin 2

It is now the system that **SOLVES** it, and the titles under a portal are
that portal's work:

    Admin Portal                   <- solves
      # | Case Category | From System | PIC
      1 | Request Transplanting Signboard | FC Portal | Admin 2

**`nelos_categories.module_key` MEANS THE OPPOSITE OF WHAT IT MEANT**, which
is the one thing to know before reading any of the code around it.
`migration_nelos_category_system.sql` made it the system that raises a
title; `shared/RUN_ME_nelos_routing_is_the_category.sql` makes it the system
that solves one. Who may raise it is **`raise_modules`**, the From System
tick list, and the PIC rides on the title as `pic_seat_no` / `pic_user_id`.

**THE PAGE SOMEBODY IS STANDING ON NOW DECIDES NOTHING, and that is the
whole gain.** A rule was keyed on `(source_module, category)` and the source
is the PAGE — and the dock is on 49 pages. So Akbar picking *Request
Transplanting Signboard* from Seedling Stock matched no rule, and the case
**stayed with Seedling Stock** instead of going to Admin. The solver rides
on the title, so it lands in the right queue wherever it was raised.
`tests/the_destination_follows_the_work.cjs` drives that title from three
different pages and gets Admin seat 2 every time.

**`to_module` DISAPPEARED.** It IS the block. One less thing to set and one
less thing to disagree with itself.

**`raise_modules` HAS THREE STATES AND ALL THREE ARE USED**, and folding any
two of them together breaks something:

| | |
|---|---|
| **NULL** | nobody has been asked. Only possible before the SQL runs, which is what makes the flip safe to re-run — it looks for exactly this. Every reader treats it as *any system*, because an absent answer is not a no anywhere here. |
| **`{*}`** | any system. What a newly ADDED title gets, because a title nobody can raise is on no Work list, which is invisible and reads as broken. |
| **`{}`** | nobody raises it by hand. What an **automatic** title wants, and why the empty case must never be read as the absent one: fold them and either every automatic title turns up in every Work list, or every Work list empties itself over a column. |
| **`{scan,operation}`** | those systems, and no others. |

The star is a sentinel inside the array rather than a column of its own,
because **four** readers ask this question and one array is one thing for
each of them to read.

**THE FALLBACK IN BOTH RAISE FORMS COULD GO, and its absence is the measure
of the change.** A system with no titles of its own used to borrow the
DESTINATION's list — a crutch for the hub, where the source is Nelos and
Nelos owns nothing. A title left open to any system is in every Work list
including that one, so the exception is answered by the rule.

**THE SEAT HAD NEVER ONCE REACHED A CASE.** `nelos_route_case()` returns
early on a case that already names its queue — *routing is the default, not
a rule* — and both raise forms always name one, so a PIC set as **Admin 2**
on Case Routing was dead for everything raised from a form. Both forms write
`assigned_seat_no` now, and `isMine()` has read it all along. Two rules in
it: the box asks for a PERSON and the setting is a SEAT, so `seatHolder()`
resolves one to the other; and **the seat does not travel to an overridden
destination**, because that number is a different person in another system,
or nobody.

**FOUR SCREENS READ THE COLUMN, and the two that were nearly missed are the
instructive ones.** The two raise forms are the obvious pair — `shared/
shared_nelos_dock.js` and `Mobile/src/components/NelosNewCase.jsx`, the
same-decision-twice this file keeps finding. The other two:

- **The hub drawer** (`nelos_dashboard.html`) was deliberately left out of
  the previous change, and could not be left out of this one: its
  `routedTo()` and its category list both read `module_key`, so one case
  opened from the hub and the identical case opened from a module would go
  to two different queues. It also defaulted the PIC to the **#1** of the
  destination while both raise forms honoured the office's seat.
- **Automate Cases** (`nelos_automation.html`) wrote its *Open case action*
  into a `nelos_routes` row, which is now inert — a setting saved and
  obeyed by nothing, which this file has a heading about. It writes the
  TITLE now, so the two screens stay two views of one row. Its cards are
  the QUEUE a case lands in rather than the system that raises it, because
  the old pair was the same word twice as often as not.

**WHAT IS LEFT OF `nelos_routes` is the SECTION DEFAULT** (`category IS
NULL`) — the catch-all for a title no screen has heard of, which is a line
somebody typed. The per-category rows are **deliberately not deleted**: they
are the record of what was set, and the check at the foot of the SQL reads
every one of them back and says **AGREES** or **MOVED**, which is how you
know the flip carried the office's own settings rather than guessing at
them. Nothing on any screen reads them any more.

**NOTHING HAD TO BE RE-DECIDED.** The flip reads off the rules already set:
the new block is the old *Solve by*, the From System is the old block, the
PIC does not move, and a title with no rule stays where it is. Tested on the
scratch Postgres against the state production is actually in, then run twice
more — the guard is `raise_modules IS NULL`, so a second run moves nothing.

**TWO TITLES SPELLED THE SAME UNDER TWO SOLVERS IS THE ONE THING THAT MAKES
ROUTING A GUESS**, and the flip creates them: *Repair Maintenance Work*
raised from the FC Portal and from Seedling Stock, both solved by Admin, are
one title with two doors in. PART 3 of the SQL **merges** them — the keeper
takes both doors and fills its blanks from the copies — and the unique index
is dropped for the length of the flip, because Postgres checks it row by row
and no order of updates avoids the collision. The check names any that a
later hand edit creates, the trigger breaks the tie the same way every time,
and Automate Cases reports a 23505 in those words rather than as a code.

**The one gesture deliberately NOT built is moving a title between
solvers** from Case Routing. The block is the solver, so a move is a retire
and an add under the other portal — which keeps its own From list and PIC
where the office left it, and is a rare act. Automate Cases can move an
automatic one, because its action column was already that control.

`tests/the_work_list_is_the_raising_system.cjs` keeps its name — the Work
list IS still the raising system's — and was rewritten to the column that
now answers it: 37 checks over all four screens plus the trigger order, **27
of them failing on the previous code**.
`tests/the_destination_follows_the_work.cjs` is 39, **17 of them red before
this**, and it drives the three states of `raise_modules` over the REAL
function out of both forms. Three things they had to learn:

- **The browser half has to FAIL rather than die.** Against the new fixture
  the previous dock leaves the Work dropdown hidden, so `selectOption` times
  out and the harness stops at the first throw with every check underneath
  never asked — the trap this file already names. `pickWork` catches it and
  records one named failure instead, which is why the 17 above is a count of
  checks rather than a stack trace.

- **The sentinel is handed INTO the lifted function**, as the literal both
  files declare, so a file that changes the spelling fails here instead of
  quietly reading `undefined`.
- **A fixture whose titles are open to any system cannot test the typed-line
  fallback**, because then no system has an empty Work list. Every title in
  that fixture is raisable from the FC Portal and nowhere else, and the
  three states are driven as a unit instead.

And one about searching a page for a column that went: `/Solve by/` was
still true of `nelos_user_setting.html`, because the page **explains at
length** what that column was and why it went — in prose, in the stylesheet
and the script, which share comment delimiters. The comments come out
first. Same trap, third time.

`nelos_automation.html` gained the three no-cache metas: every line of its
code is inline, so the page IS the deploy, and it is the page being changed.

### Automate Cases is MERGED into Case Routing

The office, told the two pages were two views of one row: *"合成一页吧"*.
So an automatic title is an ordinary row of Case Routing marked **AUTO**,
its `auto_condition` under its name, and its From System cell is a dropdown
of the system it LANDS WITH (`moveAuto`, written at once, clearing the
PIC, a 23505 said in words). Its PIC is the seat select like any row; a
title Automate Cases pointed at a PERSON (`pic_user_id`) shows the seat
that person holds, and saving the row writes the seat and clears the
name (`saveRule`), so a case never lands on two people.

- **The Automation door is gone** from the NELOS dashboard, and so is the
  `automation` tick on Module Assess Control. A saved `nelos_actions.
  automation` is left in the database and read by nothing.
- **`nelos_automation.html` only forwards** to `nelos_user_setting.html
  #routing`, which opens the Case Routing tab. Its parked *Work that comes
  round* schedule screen is in git history; `nelos_run_automations()`
  still raises any schedule with or without a screen.
- **Adding a new automatic condition** was never built (the + only said
  so) and is not offered; it is a line of module code plus a title.

Section 7 of `tests/a_case_category_can_be_retired.cjs`. Nothing to run in
the database.

### A Case Handler may sit in MORE THAN ONE system

*"Case Handler can select multiple."* A person was one row of
`nelos_handlers` (one system, one seat), so picking somebody into another
system MOVED them, and Seedling Stock's PIC read *Nobody tagged* because
nobody could sit there without leaving home.

- **The HOME stays on `nelos_handlers`** (`primary_module`, `seat_no`,
  and every right). Every OTHER seat is a row of **`nelos_handler_seats`**
  (`shared/RUN_ME_nelos_handler_many_systems.sql`), one per person per
  system. Two triggers keep a seat number to ONE person in a system across
  both tables, and making a system somebody's home removes the extra seat
  they had there.
- **Case Handlers**: picking somebody whose home is elsewhere ADDS a seat
  (the option reads *— also Admin Portal 1*); emptying a slot takes only
  that seat. `peopleIn(key)` returns an extra seat as a copy with that
  `seat_no` and `_extra`, so every reader (the PIC list included) reads the
  right number; `writeSeats` writes each seat to its own table, and a
  reorder is two passes (null, then the new number) because a swap across
  the two tables would meet itself.
- **Scope**: `nelos_my_scope()` and `nelos_people()` carry `extra_seats`;
  a case in a system where somebody holds an extra seat is theirs on the
  same seat rule as home. Four copies: `shared_nelos.js`,
  `shared_nelos_dock.js`, Mobile `NelosBlock.jsx`, FC-Portal `lib/nelos.js`.
- **The raise forms read the view `nelos_seat_holders`** (every seat, in
  `nelos_handlers`' columns) and fall back to `nelos_handlers` where the
  SQL has not run. Before the SQL, picking somebody still MOVES them.

`tests/a_handler_sits_in_many_systems.cjs` (8 of 17 fail on the previous
page).

### There is NO PIC: a case goes to the SYSTEM, and every handler there sees it

The office, Dec 2026: *"PIC remove. Just 1 person will do"*, then asked
which of three readings they meant, and chose **keep several handlers per
system, drop the PIC choice**. So no screen asks who solves a case:

- **Case Routing** has no PIC column (`#, Case Category, From System, ×`).
  Saving a row writes `pic_seat_no` NULL, and moving an automatic title no
  longer says to choose one.
- **All four raise forms** (the dock, the hub drawer, Mobile and FC-Portal
  `NelosNewCase.jsx`) have no PIC box and send no `assignee_*` and no
  `assigned_seat_no`. An EDIT sends neither, so an older case keeps whoever
  it names.
- **A case view shows a PIC only where an older case names one.** The hub
  list column reads *Assigned to* (the system, then a name only if there is
  one); nothing says *Unassigned* or *no PIC yet* any more.
- **`inScope` needed nothing**: a case with no `assigned_seat_no` was
  already *anyone in the system may take it*.
- **`shared/RUN_ME_nelos_no_pic.sql`** clears the PICs already stored
  (6 category seats and 9 section-default seats were live), because
  `nelos_route_case()` still copies `pic_seat_no` / `to_seat_no` onto a
  new case. It also takes the seat off the open cases pinned to one (2).
  The 169 open cases that NAME a person keep the name; they are visible to
  everybody in that system all the same.

The columns are left in the tables, read by nothing. Multi-seat (above) is
untouched: a person may still sit in several systems.

**An HQ or admin account still owns the cases routed to its seats.** The
office dock treated *sees every case* as *nothing is personally mine*, so
with no PIC on a case an HQ handler (Joyce: home seat in Operation, an extra
seat in Nursery Operation) read *Nothing pending for you* over NLS-0310,
routed to Nursery Operation. `loadScope` in `shared_nelos_dock.js` now reads
the seats for everybody; only somebody holding no seat anywhere owns
nothing. The phone apps use `sees_all` only for what may be SEEN, so they
were not affected. `tests/an_hq_handler_dock_lists_their_seats.cjs`.

### The case list was refined, and NOT recoloured

The office asked for the NELOS dashboard refined while keeping its palette
(white, blush borders, the magenta New Case, charcoal type). It is ONE
override layer at the end of the page style (`REFINEMENT LAYER`): ONE
family, Inter, for everything on the page, the ribbon included (case
numbers, dates and counts take `tabular-nums`, never a second typeface;
`--nl-mono` is kept as a name and now holds the Inter stack); weights 400
to 700, never 800 or 900; line-height 1.5; New Case moved into the list
head beside the search; a crisper front status tab; uniform 56px
thumbnails; 30px actions; the cards under the list on one grid. **The
pager is always drawn** (records shown of total, Prev / numbers / Next,
Page x of y, Rows 10 / 20 / 50 kept per machine in `nelos_per_page`).
A "·" value in a table row is split one figure to a line, the way the
case view does (`valueHtml(c, k, v, true)`), but only where a part is a
label and a figure: "Akbar · 28 Nov 2026" stays one line. The case page
and Setting use Inter too. Nothing about what a row or a button does moved.

## A case category is retired, never deleted — and adding it back revives it

The office asked for a cross on each row of Case Routing: *"i want to delete
request transplanting signboard category, i click x then this case category
gone."* It is gone from everywhere it was offered — both raise forms ask
`active=true` — and the row is marked **inactive**, never removed.

**A case keeps its category as TEXT.** `nelos_cases.category` is the NAME and
not a key, so retiring a title cannot orphan or rewrite one case ever raised
under it. A DELETE would say the same thing to those cases and a different
thing to the register, which is the one place recording that the title
existed at all. Same rule as the rejected signup and the admin-closed plot.

Four things in it:

- **The confirm says what it MOVES.** It counts the cases already raised
  under the title and says they are kept. A count that cannot be read says
  so rather than reading as nought — "no case has ever been raised under it"
  over a category with forty is the one sentence that would make this the
  wrong decision.
- **A category the SYSTEM raises by itself cannot go from here.** The words
  on Automate Cases are the module code's and are read, never set, so taking
  the row off this screen would not stop the case arriving — it would hide
  the category it arrives under. The cross is disabled and its tooltip names
  the condition. `auto_condition` is what says so, and a database that has
  not run `migration_nelos_auto_conditions.sql` answers empty, which leaves
  every cross live: the safe way round for a page whose job is to be edited.
- **The routing rule is LEFT ALONE.** A rule for a category nobody can raise
  matches nothing, so it costs nothing where it sits — and the day the title
  comes back, its rule is still set the way the office left it.
- **The permission is asked AGAIN at the write**, because a cross drawn
  before somebody's access changed is still sitting on the screen.

**And ADDING the same title brings it back.** The unique index is
`(module_key, lower(name))` and takes no notice of `active`, so an insert
over a retired row comes back 23505 — and the page cannot see the clash
coming, because it only ever loads the ACTIVE ones. So the Add box looks for
a retired row first and switches it back on, which also returns its old
routing rule rather than leaving the office with a rule they cannot see and
did not set today. It comes back under the spelling it FIRST had, not the one
somebody happened to type the second time.

Two things the test had to learn, both of which make a stub lie:

- **`esc` on that page IS `MJMNelos.esc`.** A stub of `shared_nelos.js`
  without it takes the whole render down with *esc is not a function* —
  caught by the boot's own try, which then bounces to the portal, so the
  symptom is a blank page and not an error. A thinner stub than the thing it
  stands in for is the fault this file has a heading about.
- **The eqs arrive AFTER the patch.** The page writes
  `.update({…}).eq('name', …)`, so a stub that applies the write inside
  `update()` has no idea which row it is for. It applies at read time — and
  it has to apply at all, or a revive and a second insert read the same.

`tests/a_case_category_can_be_retired.cjs` drives the real page and asserts
no DELETE is ever sent. **`nelos_user_setting.html` now carries the three
no-cache metas**, for the reason every settings page that is being changed
needs them.

### Nursery Maintenance access is FOUR SECTIONS, and Edit is apart from Approve

The office: *"divide into ... Work Record, Work Schedule, Worker Activity &
Setting ... separate the approval and edit part"*, then *"split publish, one
check per section, delete just go with edit"*. On User Access the
maintenance card is four blocks, each with an **Open** tick, then **Edit**,
then **Approve, lock & verify** (`section` and `kind` on every action in
`nursery_ops_user_access.html`; `pageCardHtml` in
`shared/shared_module_access.js` draws the blocks for any page whose actions
carry a `section`, and greys a block whose Open is off).

- **Work Record**: open_record; edit add_record, edit_submission, merge_record;
  approve check_record, approve.
- **Work Schedule**: open_schedule; edit tick_schedule (save a DRAFT);
  approve publish_schedule (send to the phones). Without Publish, Save & Sync
  reads **Save draft** and `syncCurrentWork` never calls `saveSchedule`.
- **Worker Activity**: open_activity; edit worker_record, tp_crew,
  seed_planting, cull_edit, custom_rows; approve check_activity,
  verify, unverify. (`lock_do` went with the per-DO lock.)
- **Setting** (admin-only): setting; edit set_plots, set_chemicals,
  set_job_scope, set_add_job, set_tp_date, set_crew; approve set_cull_rule.
- **Delete is part of edit**: there is no delete tick.

**`MAINT_ACT_RULE` in `plot_maintenance_script.js` is the page copy of that
list** (`sec`, `fb`, `admin`), and `mayDo(key)` reads it: page closed refuses
all, a closed section refuses its ticks, an absent key follows its
`fallbackTo` CHAIN, and no saved row is the module level (admin for an
`adminOnly` one). `effectiveActions` follows the same chain, so a row saved
before the split answers exactly as the old seven keys did.
`tests/maintenance_access_has_four_sections.cjs` compares the two lists key
for key and the two readers over saved rows. Change one, change the other.

**THE GATE IS AT THE WRITE, AND THE PAINT COMES OFF THE SAME TABLE.**
`FN_NEED` maps every writer function to its tick; `guardEveryWriter` wraps
each so a press, a key or a console call is refused with the tick named
(`needDo`), and `applyNopsAdminUI` greys every `[onclick^="fn("]` the person
may not use. A closed section's tab is hidden and `switchTab` refuses it
(`TAB_NEED`). A new writer belongs in `FN_NEED`.

**Three of the old ticks were read by NOTHING before this** -- Add & edit,
Tick the schedule and Worker Record were saved, shown as set, and obeyed by
no screen. They are obeyed now, so a person the office had unticked on one
of them is stopped for the first time. Nothing to run in the database.

### The fourth time: Open Setting was written, shown as set, and read by nothing

A normal-level user was granted **Open Setting (piece rates, plots,
workers)** on the Nursery Maintenance module. It saved, it drew as ticked
on User Access afterwards, and she opened the page to find no Setting tab
at all. *"Why i allow this user to access the open setting but this user
still didnt see anything from her side?"*

Because the Setting tab asked ONE question — `isAdminOf('nursery_ops')`,
the module LEVEL — in all four of its gates: the tab button, `switchTab`,
and the two piece-rate writes. A tick that is not a module level could
never move any of them, so `nursery_ops_actions.maintenance.setting` was
written by the access screen and read by nothing at all.

`maySetting()` in `plot_maintenance_script.js` is the read now, and the
rule it obeys is the SCREEN's own — `effectiveActions()` in
`shared_module_access.js`:

- **A saved row is authoritative**, and for an admin too. An admin the
  office has deliberately unticked is a decision, not an oversight, and a
  screen drawing a tick off over a gate that allows it is the worst kind of
  wrong, because it looks configured.
- **No saved row is nobody having been asked**, so the module level decides
  — what governed this before the tick existed. **That is the case a plain
  `canDo()` gets wrong**: absent means yes to every action there, so
  switching the gate to it would have handed the piece rates to every
  normal user nobody has configured. `adminOnly:true` on the action in
  `nursery_ops_user_access.html` is the other half of that sentence.
- **It does NOT fail open.** Failing open is right for a door somebody
  already held; this is the money side of the module, and unreadable
  permissions fall back to the module level — which is false when the
  access load failed, the same safe default the tab has always had.

**`isNopsAdmin` answers two OTHER questions and both were left alone** —
overriding a locked DO, and handing out culling incentive. Widening the
flag instead of adding a function would have given those away to anybody
ticked for piece rates, which is not what the tick says.

`tests/the_open_setting_tick_is_obeyed.cjs` drives the same six saved rows
through BOTH readers, lifted out of the shipped files, and fails where they
disagree. On the previous code it says it in the office's own terms: *the
screen draws true and the page opens false*. It also runs against a version
that has no `maySetting` at all rather than throwing — what the previous
code DID is the whole argument for the change.

### And then the office opened the tab and said 我没看到

Obeying the tick is what made the LABEL worth reading, and the label was
wrong on two of its three words. It said *Open Setting (piece rates, plots,
workers)*, which is what the tab held when it was written. The tab holds
**three sections and nothing else** — Plot Capacity, the Chemical List and
the Fertiliser List — because:

- **the PIECE RATES moved to Payroll → Settings → Piece Rate**, on that
  screen's own `rates` permission, and
- **the WORKERS come off the payroll register** through the Worker System
  board; `_localWorkers` on this page is only a fallback and its remove
  button is on Worker Record.

So the office ticked it expecting rates, opened the tab, found capacity and
two chemical lists, and went looking for a fault that was not there. **A
label naming two screens a tab does not open is a permission that lies in
the other direction** — the gate obeys it perfectly and the person is still
sent to the wrong place. It now reads *Open Setting (plot capacity,
chemicals, fertilisers)* and its description says where the rates are.

**And two of the four gates repointed above are DEAD CODE.**
`renderRateActions` draws into `#setting-rate-actions`, which occurs
**nowhere** in `nursery_ops_maintenance.html`, and its only caller
`onRateInput` is called by nothing — so `savePieceRates` and
`unlockPieceRates` are unreachable from that page. The fix still worked,
because the tab button and `switchTab` are the live two. What it means for
the paragraph above is one correction: *"this is the money side of the
module"* is no longer the reason the gate fails CLOSED. The reason that
stands is that the tab sets the plot capacity and the chemical lists, which
is what every dosage on the schedule is worked out from — wrong in a way
nobody keyed.

Worth knowing before touching the test: its section 5 used to allow 900
characters between `key:'maintenance'` and `key:'setting'`, and the comment
explaining all of the above pushed them apart — **a check about the KEY
failed on a change that altered nothing it was about**, which is the
pin-the-spelling trap this file already names. It slices the page's own
block out and asks whether the key is inside it.

### The case list is a list of CARDS, and every NELOS icon is ONE drawn set

The office found the Nursery Cases rows crowded. Each case is now its own
card in `#list` (rounded, a hairline border, an 8px gap, every second card
a soft tint, overdue a red edge on the left), on the same five-column grid
as the heading, which is padded by the list padding plus the card padding
so the columns line up. The title is bold, labels and remarks smaller and
lighter, actions right-aligned. Only the `CASE LIST AS CARDS` CSS block in
`nelos_dashboard.html` moved; the markup and every handler are the same.

**`nelos/nelos_icons.js` is the icon set** (`NelosIcons.svg(name, size)`,
or `<span data-nli="gear">`): duotone line drawings in currentColor, so a
green Solve and a red Delete keep their colours. Every emoji and glyph on
the four NELOS pages goes through it; a module's own icon stored in data
(`m.icon`) is left as keyed. **The way back is a round icon** on every NELOS
page; its words stay on the title and aria-label. **The ribbon's Portal
pill keeps its words** (*Back to Portal*): it was a round icon for a day and
the office asked for the wording back. **The systems on Case Control wear
the set too** (`NelosIcons.moduleSvg(key)`: sprout, leaf, phone, folder,
clipboard, tag); the emoji in `nelos_modules.icon` stays in the database
and is no longer drawn.
`shared_module_access.js` takes `back.icon` / `back.cls` and `deniedIcon`
for that, opt-in, so the other modules' screens are unchanged (`?v=9`).
Nothing to run in the database.

### A case opened to READ is three cards, each signed bottom right

The view dialog (the magnifier on a row) is **Case details**, **How it was
solved** and **Closed**, one card each, shown as far as the case has got.
Every card ends with its signature on the right in one shape, `byLineHtml`:
*Created by / Solved by / Closed by* **name** · date. A value written with
middle dots ("Baki 3,000 (12%) · Pilihan pokok inang 400 · Baki akhir
2,600") is drawn one figure to a line, label left and figure right
(`valueHtml`); a part that is not a label and a figure (a name, a date) is
its own line. Location is never split. Colours unchanged.
`tests/nelos_case_detail_cards.cjs`. Nothing to run in the database.

## NELOS Setting is Case Handlers and Case Control, and who may do what is on Module Assess Control

The office: Case Automate belongs in the same section as Case Routing, User
Setting is called **Setting**, and the per-person access inside it moves out
to Module Assess Control, listed tick by tick like Operation.

- **`nelos_user_setting.html` is two tabs**: Case Handlers, and **Case
  Control** with Case Routing above and Case Automate below
  (`#cc-routing`, `#cc-automate`, one `renderRouteList(host, kind)`, an open
  row kept per kind so both blocks can be open). The old `#routing` hash
  still opens Case Control.
- **Each section has its own tick** on the NELOS card of Module Assess
  Control: `handlers`, `routing`, `automate`, each `fallbackTo:'manage'`
  and `adminOnly`, so a row saved before the split answers exactly as the
  old Manage tick did. `maySection` hides a tab and `needSection` refuses
  the write, because a hidden tab is a paint.
- **A person's case rights and systems are edited on Module Assess Control**
  through `cfg.extra` in `shared/shared_module_access.js` (`NL_EXTRA` in
  `nelos/nelos_user_access.html`): a block drawn in the person's drawer,
  loaded with the page and saved after the access row (`saveExtra`). A save
  of the access that lands while the extra block fails says so rather than
  reading as done. Any other module page can use the same hook.

Nothing to run in the database. `tests/nelos_has_module_assess_control.cjs`
and `tests/a_case_category_can_be_retired.cjs`.

## Closing many Solved cases is ONE write, and only of what is still Solved

*"我要可以一次过close 多多case"*. On the Nelos **Solved** tab, for a login
that may close, each row carries a box in its Created cell (not a column of
its own, so the grid of the other tabs does not move), Select all takes
every case the filtered list shows across its pages, and one dialog —
never a `confirm()` — names the cases and takes ONE remark for them all.

- **One update, `.in('id', …).eq('status','resolved')`**, and the count is
  what came BACK. A case somebody reopened or closed since the list was
  drawn is theirs and is left alone, and the toast says how many.
- **A tick only stands for a row the list can show.** Leaving the tab, or a
  filter taking a row off, drops it, so Close cannot reach a case nobody
  can see ticked.
- Same `close_remark` fallback as closing one case.

`tests/close_many_cases_at_once.cjs`.

### The same shape on the SENT-BACK list, plus the scheduled rows

*"加一个select all button，可以一次过删掉"*, said over twelve rejected
records in UNN 2 whose reasons are one sentence written twelve times
("kerja belum di buat", "pekerja salah tekan"). Twelve confirms for one
decision, and the decision was never per-record — the same argument the
audit board's section × already won.

Everything above is repeated here and is not worth restating: the box rides
in the **date cell** (this table already runs off the side of the screen at
ten columns, and an eleventh would push the buttons further out of reach of
the thing it is for), Select all takes the **filtered** list, a tick only
stands for a row the list can show, and it is ONE write whose count is what
came BACK — `.in('id', …)` **and `.not('rejected_at','is',null)`**, so a
record somebody approved between the draw and the press is theirs and is
left alone.

**WHAT IS THIS SCREEN'S OWN IS THE SCHEDULED ROWS.** A single Del already
takes the office row its record was paired to, because a record deleted is a
job that is not happening and the row left behind puts it on next month's
list as outstanding work. A bulk delete that forgot that would leave twelve
of them. Three things in it:

- **The pairing is asked ONCE, per record, BEFORE the write**
  (`pairOf`). `_submissionScheduleRow` pairs the field record against
  `records`, so after the delete there is nothing left to pair against and
  the schedule would survive every time — and a second walk of the rule
  after the fact is a second answer to one question.
- **Only the schedule of what ACTUALLY went.** A row the database refused
  still has its work outstanding, so `pairOf` is read against the ids that
  came back and not the ids that were sent.
- **It still refuses to guess.** Where the rule cannot pick out exactly one
  row the confirm says how many are in that state and deletes only the
  worker's record — deleting the wrong round's row is not something a
  confirm box can take back.

**It is a `confirm()` and not a dialog**, which is the one place this
differs from the Nelos close: that one takes a REMARK, and a box somebody
has to type into cannot be an OK/Cancel. This takes nothing, and the single
Del beside it has always been a confirm — two shapes for one act on one
screen is worse than the plainer of them.

**`applyI18n` writes `textContent`**, so the `data-i18n` sits on the SPAN
beside the Select all box and never on the `<th>` that holds it, or every
language switch wipes the box out. The test asks that by name.

`tests/many_sent_back_records_go_at_once.cjs` drives the real page with
UNN 2's own rows; **29 of its 41 checks fail on the previous code**. Three
things it had to learn, each of which makes a browser test lie:

- **A data row is counted without asking for its box.** Counting rows by
  their checkbox reads the previous page's whole list as empty, and then
  "every row is ticked" is true of nothing.
- **The filter select is HIDDEN by `shared_cf_select.js`**, so Playwright
  cannot act on it; the value is set and `change` dispatched the way the
  skin's own button does it. Same for the presses, which go through
  `el.click()` in the page — a control that is missing must fail the check
  underneath by NAME and not time out for thirty seconds.
- **The stub honours both halves of the write and both call shapes.** One
  that applied `.in` and ignored `.not` would sign off a delete that takes
  an approved record with it, which is the one thing that guard exists to
  stop; and the single Del writes `.eq('id', …)`, so a stub reading only
  `.in` reads a working button as a dead one.

## Both modules read on a phone, and one file says how

Seedling Stock Management (`operation/`) and the Nursery Reporting System
(`reporting/`, `npayroll/`) were desk screens: on a 390px phone the Stock &
Sales tabs ran 127px off the side, every form was three fields across, and
the labels were 8 to 10px. **`shared/shared_responsive.css` is the phone
baseline**, linked with a `?v=` from every page of both modules, and it
changes nothing at 768px and up.

- **IT WINS BY SPECIFICITY, NEVER BY ORDER.** The Tailwind CDN appends its
  sheet after ours, so a one-class rule here loses the tie — the trap
  `operation_batch_detail.html` documents twice. Every rule is one step
  heavier than the utility it changes (`.grid-cols-3:not(.keep-cols)`).
  The test appends a stand-in for Tailwind AFTER the file for that reason.
- **Below 768px `grid-cols-2..6` stack to one column.** `.keep-cols` opts a
  grid out where the columns ARE the meaning: the back · title · spacer
  header, the Plot / Balance / Total Transferred labels that sit over their
  figures (stacked, the labels read as a list and the figures as another),
  and the month-lock tiles. `grid-cols-12` is never stacked; the only one
  is a bar chart. **A new grid of labels over values needs `keep-cols`.**
- **Pictures scale by WIDTH only**, so a Tailwind `h-8` on a logo still
  wins. SVG and canvas are left alone.
- **Type is raised a step, not made big**: 9–10px to 11, 11 to 12. Text
  boxes are 16px, the size under which iOS zooms the page on focus, and
  buttons are at least 36px tall.
- **Small type a page sets in its OWN CSS cannot be reached from a shared
  file**, so each page carries a `PHONE TYPE FLOOR` block at the end of its
  style raising those rules to 11px. A page that adds a 9px rule without
  adding it there fails `tests/the_two_modules_fit_a_phone.cjs`, which
  reads every rule. Map tiles, the heat map and the bar chart are exempt:
  their size is the size of the box they sit in.
- **Wide tables keep their `min-width`** and scroll inside their frame. A
  table squeezed to 390px is one nobody can read.

The eleven pages with no no-cache metas got them, because a cached page
goes on asking for no stylesheet at all. One hard reload per machine.

## A card on the Stock & Sales page is ONE shape, and the next one too

The office, over the Customer pane: *"Make my Customer order management
outer box same with Order Monitoring Dashboard or This Week's Scheduled
Collection. It has a colour outer line ... Future new card added,
standardise the UI as current."*

So a card on `operation/operation_stock_sales.html` is:

- **`metric-card border-l-4 border-<colour>-500 relative`** — the colour
  line is the card's identity, so **each card has its own colour**:
  Order Monitoring Dashboard is emerald, This Week's Scheduled Collection
  blue, Customer Order Management violet. Pick an unused one for the next.
- **The icon-tile header**: `px-4 pt-4 pb-3 border-b border-slate-100`,
  a `w-7 h-7 bg-<colour>-100 text-<colour>-600` tile with an icon, and the
  title as `text-[11px] font-black uppercase tracking-widest`. Controls
  for the card (a filter, a week stepper) sit on the right of that row.
- **Tables inside it sit in a plain bordered frame**
  (`rounded-xl border border-slate-200`), never a second `.dash-card` —
  a shadowed card inside a card reads as two things.
- **`overflow-hidden` only if nothing hangs out of the card.** Customer
  Order Management does without it because its All Orders dropdown hangs
  below its button and would be clipped.

`tests/every_customer_card_has_its_colour_line.cjs` holds every top-level
card on the Customer pane to all of it, so a card added without the line,
the header or its own colour fails by name.

## A module's mark is on EVERY tab of it, or it is not a mark

The office had the PALMS board open and said it twice, over a crop of the
badge and then over the browser tab itself: *删掉*, then *icon改掉*.

What they were looking at was **NO** — a teal square carrying the
nursery-operations initials, which is the house favicon pattern every
module wears (`AI` on 73 pages, then `NL`, `FC`, `SL`, `NP`, `SI`) — and it
was on that screen TWICE: in the tab, and again in the right cell of the
page's own ribbon.

**WHAT MADE IT WORTH SAYING IS THAT THE MODULE HAD TWO MARKS BY THEN.** A
leaf had gone onto `nursery_ops_maintenance.html` that morning and onto
nothing else, so one nursery-ops tab read as a leaf and the other nine read
NO. **A mark is the one thing on a tab that says which system this is**, so
half of it changed is worse than either answer: the set stops reading as a
set, which is the whole of what it is for.

So the leaf went onto all ten, **lifted out of the page that already had it**
rather than typed again — and `tests/the_nursery_module_wears_one_mark.cjs`
compares the shipped pages against each other rather than against a data URI
written into the test, because a second copy of the mark is the fault it is
checking for. It also fails a page that declares TWO `rel="icon"` links,
which is the browser picking rather than anybody deciding.

### And then the office asked for the PALMS one, so the PLATE is the module

*"PALMS 的icon我要一个地图板块感 里面有蓝黄红绿板块"*, and a minute later
*"不规则形状的 整体形状要和bnn boundry一样"* — a map of parcels, blue, yellow,
red and green, irregular, shaped like the BNN boundary.

**THAT IS THE RULE ABOVE OVERRULED, and it is worth writing down WHY rather
than deleting it.** The argument for ten identical marks was that a mark is
what says which system this is, and the office is not disputing it — they
are saying the mark has two jobs on a bar of ten tabs, and only the first
was being done. So the rule splits in two, and the test splits with it:

- **the PLATE is the MODULE.** Every nursery_ops page still carries the house
  rounded square in `#1b4332`, so the set still reads as one system, and an
  icon invented from scratch fails the test even if it is pretty.
- **the MARK on it is the PAGE**, and only where the office has asked for one.

**TWO PAGES HAVE BEEN NAMED, AND A PARALLEL SESSION NAMED THE SECOND ONE THE
SAME MORNING** — `nursery_ops_maintenance.html` got a **spanner** while this
was being written, which is the best evidence there is that the split rule is
the right one rather than a concession about PALMS. So the groups are: the
three pages whose own name begins `nursery_ops_palms_` (the plot map),
Maintenance (the spanner), and **everything else, which wears the leaf**.
There is deliberately no fourth: an eleventh page arriving with a bespoke icon
fails the test until somebody writes down that the office asked for it.

**THE PALMS HALF IS NAMED BY FILENAME**, not by a list somebody maintains, so
a PALMS page written next year arrives wearing the right mark.
**`nursery_ops_plot_life.html` is deliberately not in it**: it reads the same
plot log and draws the same map component, but it is not a PALMS screen and
the office did not name it. That is a judgement and the next person may be
asked to change it.

**THE SPANNER WAS DRAWN ON A PLATE OF ITS OWN SPELLING** — `viewBox='0 0 24
24'` with `rx='5'` — which is the same plate to the eye (0.208 against 0.219)
and a second spelling of it in the file, so the two would drift the day
somebody changed one. It is re-expressed on the 64 plate with its proportions
kept exactly (inset 15%, the mark 70% of the plate), so the mark is untouched
and there is **one plate written one way**. That is what the test can then
hold, and it is why it asks for the plate separately from the mark.

**THE PARCELS ARE NOT RECTS, which is the whole of 不规则形状的.** The first
version was four rounded rectangles in a 2×2 and read as an app-launcher grid.
A rect cannot satisfy that ask at all, so nothing on the plate but the plate
is square to the page.

**AND THE SHAPE IS THE OFFICE'S OWN DRAWING, because it could not be read from
here.** *"整体形状要和bnn boundry一样"* names something that lives in
`shared_plots.map_top`, in a database this environment cannot reach, with no
copy in either repository — so drawing a BNN-ish outline would have been
inventing a shape and calling it BNN's. The answer was to say so and ask, and
the office **handed over a picture**: a ring of plot segments round a centre,
two blue, one red, three green, four yellow, clockwise from the top.

**THEIR NUMBERS ARE THE SPECIFICATION**, the same rule the papan tanda already
follows — the office drew that board, so its margins and type sizes are named
constants rather than taste. Ten segments is what they drew and ten is what is
on the plate, even though eight reads a shade cleaner at 16px; a mark one
segment different from the one they handed over is a mark somebody has to ask
about. The test asks it as the COUNT PER COLOUR and the order round the ring,
because that is what the picture says: a segment moved one place is the same
drawing, a colour that lost one is not.

**A RING AND NOT A PIE.** The segments stand off a centre, which is what makes
it read as plots round a nursery rather than as a chart — each one is bounded
by two arcs, the outer edge and the inner, and the test asks for both.

**AND THE REAL BNN OUTLINE IS NOT OWED. The office was offered it and said
no** — *不用了* — when told that one screenshot of the Plot Status Map would
let the outline be traced exactly. So the ring is the ANSWER and not a stand-in
for one, which is the whole reason this paragraph exists: a note saying a
better version is still coming is a note the next person acts on, and they
would be undoing a decision rather than finishing a job. **Do not trace the
BNN boundary onto this mark without being asked.**

**6 of the test own 24 checks fail on the previous pages**, the first of them
being *every one of them is the house plate* — which is the two plate
spellings, caught by a check written for a fault nobody had met yet.

**THE RIBBON'S RIGHT CELL IS EMPTY NOW, and that is safe HERE and would not
be on the left.** The bar is `1fr auto 1fr`, so both outer tracks are sized
by the free space rather than by what is in them and the module name holds
the real centre with the third cell empty. Deleting the BACK pill would not
be the same thing at all: the name would become the first grid item and
slide left, which is the fault `audit_admin.html` keeps a `.fcr-spacer` for.
Section 4 measures the rendered centre rather than trusting that paragraph.

**And the measurement needed Tailwind, which the harness cannot fetch** —
without it the ribbon is a plain block and the name sits hard left, so a
centring check fails over nothing. The three declarations those classes
stand for are served in the CDN's place, written out exactly as
`nursery_ops_maintenance.html` has them inline; **that page is the control**,
measured in the same section with no stand-in at all.

## A permission that is saved but not obeyed is worse than no permission

It has happened four times in this codebase now. A screen writes a setting, the
thing it governs never reads it, and the screen goes on showing it as set. It
looks configured. Nobody finds out until somebody trusts it.

Two rules that would have caught all three:

1. **`normalize()` in `shared/shared_access.js` drops every key it does not
   name.** If you add a permission key, add it there, or it will not survive
   the trip into any office page. Keys ending `_pages`, `_actions`, `_areas`
   and `_nurseries` are carried by pattern; anything else needs naming.
2. **Test the whole path, not the two ends.** Comparing the screen's rule to
   the gate's rule proves nothing if the thing between them throws the data
   away. Send a saved row through it.

## Access fails OPEN, and that is deliberate

`canScan()` and `canScanArea()` answer "yes" for anybody nobody has configured,
falling back to whatever governed that door before the tick existed. It is what
stops a deploy taking access away from people who never asked for a change.

Which means: **an absent answer is not "no", it is "nobody has been asked"** —
and code that writes today's default into somebody's row turns an unasked
question into a decision. Do not seed defaults into saved rows.

## A customer is never let in, and an unread profile is never full access

The owner, in one line: *"all staff system. customer only can see sales web
and customer portal."* A Sales Web customer is an ordinary Supabase login
whose `shared_profiles.user_type` is `'customer'` — same project, same
password box — so nothing stopped one signing in here, and several doors
then failed OPEN on top of it: the hub drew every tile for a profile it
could not read or that had no row, `shared_access.js` skipped its gate when
the read failed and nothing was cached, and the audit sign-in wrote
`mjm_user` for anybody the password box accepted.

`shared/shared_staff_gate.js` is the ONE rule, asked on sign-in and on every
load with a session, and every door calls it rather than keeping a copy:

- **customer** (read OK) → signed out, this device forgets them, and the
  page shows only the refusal. A sessionStorage flag carries the refusal
  across the redirects a sign out sets off.
- **no row, or no staff access** (read OK) → the door's own Pending
  behaviour. `hasStaffAccess(null)` is **false** now.
- **read failed** — a returned `{error}` counts exactly like a throw → the
  last profile THIS DEVICE was given for THIS USER ID; with none, "could not
  check" and a Retry, **session kept**. Offline use still works for anybody
  who has signed in on that device before.

This is different from "access fails open" above: that is about a STAFF
member nobody has configured a tick for. An unknown PERSON is not staff.

Every page that loads `shared_access.js` loads the gate file just before it;
the hub, `mobile/` and `audit/audit_index.html` load it themselves, and
`audit_login_guard.js` / `refreshAuditPermissions()` refuse a cached or
freshly-read customer. `tests/customers_cannot_enter_the_staff_system.cjs`
drives the real pages. Row-level security is still what actually protects
the data; this is the screen agreeing with it.

## The three layers of a Maintenance permission

Getting these confused is the single easiest mistake here.

| Where | Question | Rule |
|---|---|---|
| System Setting → Portal View & Function | does the company do this at all | off vetoes everyone; on raises the default |
| Setting → a person → Edit Access | may this person do it | their answer beats the company's |
| Worker Portal → Settings → a worker | may this worker do it | same |

Off beats on. A company switch decides for the people nobody has decided
about, and never overrules the ones somebody has.

## `RETURN QUERY` compares types exactly, and will not convert

A `RETURNS TABLE` function whose select list has INTEGER where the promise
says NUMERIC does not convert it. It raises

    structure of query does not match function result type

the first time somebody opens the screen, and takes the WHOLE call down —
which in the worker portal means the whole board, over one column. It cost a
day: `nops_maint_field_records.qty` is INTEGER, `week_no` is SMALLINT,
`shared_plot_batch_balance.qty` is BIGINT, and all three were promised as
something else.

So **cast every column in a `RETURN QUERY` to the type the `RETURNS TABLE`
list names** — `r.qty::NUMERIC`, `wk.full_name::TEXT`. Do not instead change
the promise to match today's column; the cast keeps working when somebody
widens the column later.

Two more things about these functions:

- **Postgres will not `CREATE OR REPLACE` a function whose OUT columns
  changed.** `DROP FUNCTION IF EXISTS` first — and the drop takes the grants
  with it, so re-`GRANT EXECUTE ... TO anon, authenticated` after, or the
  portal is shut.
- `NOTIFY pgrst, 'reload schema';` at the end, or PostgREST goes on serving
  the old picture.

## Testing without the database

There is a scratch PostgreSQL 16 for exactly this:

```
su postgres -c 'export PATH=/usr/lib/postgresql/16/bin:$PATH; \
  pg_ctl -D /var/lib/postgresql/wp -o "-p 5599 -k /tmp" -l /tmp/pg.log start'
psql -h /tmp -p 5599 -U postgres -d postgres
```

Stub the tables the SQL touches, install the PREVIOUS version of whatever you
are changing, then run the new file over it. That is the state production is
actually in, and it is where the interesting failures are.

For the phone app, Playwright and Chromium are at `/opt/pw-browsers/chromium`.
Two things that will cost an hour each if nobody tells you:

- **Routes match in REVERSE registration order.** Register the catch-all FIRST.
- **`page.goto()` with an identical hash is a no-op.** Use `reload()`.
- **`innerText` returns CSS-transformed text**, so `includes('This Week')`
  fails against `THIS WEEK`.
- **SOME SUITES WANT A SECOND SERVER ON 8779, and the symptom of not having
  one is a page that looks broken.** Every browser suite here needs
  `python3 -m http.server 8777` from the repository root, and
  `maintenance_access_has_four_sections.cjs` and
  `module_assess_control_layout.cjs` reach a User Access page on **8779** as
  well — both say so in their own headers. Their `goto` carries a
  `.catch(() => {})`, so a refused navigation is SWALLOWED: the page is
  blank, the first click waits the full 30 seconds and the run dies with a
  `TimeoutError` naming a selector that is perfectly present in the shipped
  file. **That is what a missing server reads like, and it is not a red
  check** — both suites are green (56 and 44) the moment 8779 is up. Read a
  suite's header before concluding anything from its crash.

## A month is a LABEL on one screen and a KEY on the next

`monthLabel()` gives "Sep 2026" and `monthLabelFull()` gives "September
2026", and the difference is not a matter of taste. The maintenance module
**stores** its month in the short shape — `nops_transplant_field_records.
schedule_month`, and `loadTransplantField` looks a record up with
`.eq('schedule_month', monthLabel(...))`. So the short one is a KEY.

The office asked for the month to be written out on the printed forms, which
is right: a month on something somebody signs is "September 2026", and the
short form is for a column heading with no room. Every DISPLAY now takes the
full one — the Transplanting claim, the Monthly Payroll, the by-plot table,
the keyed table, the empty-sheet message. **`monthLabel()` itself does not
move**, and a reader that compares against a stored month must go on asking
for the short one.

The fixture in `tests/transplant_claim_empty.cjs` had ONE constant doing both
jobs, and changing it broke twenty-one assertions at once — which is the
cheap version of what the same mistake does in the page. It carries
`MONTH_KEY` and `MONTH_LABEL` now, and says why.

## A printed form is read by somebody adding up

Seven things were wrong with the payroll PDFs at once, and every one of them
was invisible on screen. Four of them are rules rather than fixes:

- **Money is turned into text in ONE place.** `money()` has grouped the
  digits since it was written; the PDFs were building `'RM ' + x.toFixed(2)`
  of their own, so a claim read **RM2117.74** on paper and RM 2,117.74 on the
  screen it was produced from. `tests/payroll_pdf_layout.cjs` fails on any
  `"RM " +` … `toFixed(` left in the file, because the next one will be
  written the same way.
- **A figure on the screen belongs on the paper.** The four cards the
  Transplanting sheet opens with — the whole job's capacity and what it
  prices at — were nowhere on the form; the figure was stamped inside each
  column's header instead, among the column labels. Work Maintenance already
  had the band (`drawCapRibbon`), and taking the line out of the headers paid
  for the band's own height.
- **`doc.addPage()` inherits the document's orientation.** The drone maps
  followed the claim onto a landscape page for that reason alone. A map is a
  picture of a plot and is read standing in it, so it wants the tall page;
  the claim is a wide table and keeps the wide one. A page that wants its own
  shape has to **name** it.
- **A DRONE MAP PAGE CARRIES TWO MAPS AND NEVER MORE**, and the office asked
  for that as a standing rule rather than as a fix to one month: *"太小了
  地图一页只可以有两张 请永远记得"*. Half an A4 is the smallest a drone map is
  worth printing at, because the reason to print one is to stand in the plot
  and compare it with what is there — a thumbnail answers nothing about the
  ground. **It had been written down once and undone**: two-to-a-page shipped
  first, a later pass made the pages ONE PER NURSERY on the argument that
  five maps over three pages split a nursery in the middle of nowhere in
  particular, and that put UNN 1's seven flights on a single sheet at a
  seventh of the room each — with the source comment still claiming two to a
  page the whole time. So the count is **driven** now (section *SEVEN MAPS
  ARE FOUR PAGES* in `tests/transplant_by_plot.cjs`) as well as read out of
  the file, and the two asks were never in conflict: a nursery is still one
  RUN of pages, it is simply more than one page long. Three things fall out,
  each a way this goes quietly wrong:
  - **The heading is on EVERY page**, the rule the Seed Planting claim
    already follows. A second sheet of pictures under no heading is a sheet
    nobody can place, and these are evidence.
  - **Every card is the same size, which is why the height is worked out off
    the COUNT PER PAGE and never off how many are left.** A last page holding
    one card could have it at full height, and that is the wrong answer:
    these pictures are read against each other and against the ground, so one
    map printed at twice the scale of the one before it is a comparison
    nobody can make. A lone last card sits at the top of its page and leaves
    the rest blank, which is honest.
  - **The room the title leaves is MEASURED off `pdfTitle`, never written
    down.** A card laid out against a guessed number is how the first pass
    came to put 305mm of cards on a page 297 tall.
  - **The margins are 15mm and not 25.** Width is the other half of *too
    small*: at 160mm a 16:9 map is held by its WIDTH and leaves white above
    and below, so widening the card widens the picture and nothing else.
- **Reserve what the foot actually needs, never a round number.** The
  Transplanting claim kept a flat 40mm on top of a 25mm margin, so rows
  stopped 65mm above the foot of a page 210 tall: eight workers broke onto a
  second page with a third of the first one blank under them, and the plot
  summary then took a third. The total row, the signature and the footer note
  are a sum — `downloadMaintPDF` already worked it out that way. Three pages
  became two.

And the one that is about reading rather than fitting: **a plot is not broken
across two pages.** Worker Record rows are sorted by plot then by day, so a
plot is a RUN; a break inside one leaves half of N15 at the foot of a page
and the rest overleaf, for somebody carrying a running total across the turn
— which is the adding up a printed sheet exists to save. The break is taken
BEFORE a run. A run too tall for any page still splits at the page edge,
which is the only honest place and also what stops it looking for ever for a
page it would fit on. `payrollPlotPages` is pure — rows in, page numbers out
— so the rule is driven directly instead of being inferred from a PDF.

## A drone map POPS OUT, and the tab it printed from goes with it

The thumbnail on the Transplanting by-plot table used to open the picture as
a whole page of its own, and the office asked for the lighter thing: *"我按
的时候pop out就好 不用整页"*. They are right about what the press is for —
looking at a map there is a GLANCE (which plot is this, does it match the
record), and a page of its own turns a glance into somewhere to leave and
come back from.

**WHAT THE NEW TAB WAS REALLY FOR IS THE EASY HALF TO LOSE.** The tab was
never only a bigger view: it is where the browser PRINTS, and the reason to
want a drone map at all is to stand in the plot holding it. The old comment
in `mapCellHtml` said exactly that and it is still true, so:

- **The pop-out carries Open in a new tab**, which is the printing door.
- **The thumbnail is still a real `<a href>`** with its `target`. A
  ctrl-click or a middle-click opens the file as it always did, `openMapBox`
  steps aside for a modified click, and on a page where the script never ran
  the press itself still reaches the map. The pop-out is an enhancement over
  a link that works, not a replacement for one.

**A PDF MAP IS NOT POPPED OUT.** The browser has a reader for one, with its
own print and page controls, and a PDF handed to an `<img>` shows nothing at
all. It keeps the tab and wears the document glyph it always wore, so the
two do not look alike while behaving differently.

Three smaller things, each a way this goes quietly wrong:

- **It is sized to the WINDOW, not to `.modal`.** That class is 540px wide
  because it is a form width, and a map in a column of form controls is the
  thumbnail again only bigger. The picture is `contain` and never `cover`:
  the edge of a plot is the part somebody is comparing against what is in
  front of them, and a crop takes exactly that away.
- **The picture is dropped as it CLOSES, and that is done in `closeModal`**
  rather than in the handler — there are three ways out (the cross, the
  backdrop, Esc) and a picture left behind on one of them flashes up under
  the next plot somebody opens, for as long as the new one takes to arrive.
- **Esc closes the MAP and nothing else.** It is the one dialog on that page
  holding no keying, so shutting it costs a press to reopen; Esc over a half
  filled form is the work gone. The other four are deliberately not on that
  listener.

`tests/transplant_by_plot.cjs` drives the real page, and the check the
office actually asked for is **the absence of a tab**: it clicks the map and
WAITS on `popup` the way the PDF check does. The first version gave it 120ms
and passed over the previous page, which opens one every time — the PDF's
own tab takes up to a second and a half to arrive, so a short look proves
only that nothing was quick. Five of its checks fail on the previous page.

**And the fixture's `MAP_PNG` is 8 × 8**, which is right for a test about
attributes and wrong for looking at the thing: a screenshot taken against it
shows a dot in a collapsed band and reads as a broken layout. Swap it for a
real-sized picture before judging the sizing by eye — and remember the route
rule while doing it, because `files.test` is already routed further down
`boot` and **routes match in REVERSE registration order**, so a second one
added above it never fires.

## A column list typed out in a row is a list that will be wrong

The Work Maintenance claim form laid itself out with eleven numbers:

    const COL = [11, 47, 17, 23, 17, 23, 17, 23, 17, 23, 29];

No, Worker, **four** pairs of Capacity and Total, Subtotal — correct for
exactly as long as there were four jobs. **Loading Seedlings made five.** The
fifth pair asked for `COL[11]` on a list of eleven, `X[11]` came back
undefined, and jsPDF answered *Invalid arguments passed to jsPDF.rect*.

So the download button did **nothing at all**, and had done nothing since the
day that job was added. Everything else about the sheet worked — the screen,
the totals, the verification — and the one thing that produced the paper
somebody signs was dead, silently, for however long it took the office to
need a printout.

Three things, each the shape of why it lasted:

- **Count the columns off the list.** The fixed columns keep their widths and
  the jobs divide what is left, in the 17:23 the pair has always been drawn
  in — which gives the old eleven numbers back exactly when there are four
  of them, so the fix is a fix and not a redesign. `MAINT_TYPES.length` and
  `TRANSPLANT_JOBS.length` decide, and the bands above them divide by the
  same count.
- **An onclick that throws does nothing and says nothing.** Every builder is
  wrapped now (`pdfGuard`): the console still gets the stack, the person gets
  a message they can read down the phone. That message — copied out of the
  dialog by the office — is what found this in one round instead of five.
  `pdfDoc` also says its own piece when jsPDF has not loaded, which otherwise
  reads as a broken form rather than a file that did not arrive.
- **A stub that accepts anything will sign off a form that cannot be drawn.**
  The harness jsPDF took every argument without looking, so every test passed
  on a claim form that threw the moment a real one saw it. It is strict now:
  a co-ordinate that is not a finite number is refused the way the real
  library refuses it. `tests/claim_form_fits_its_jobs.cjs` drives both claim
  forms with the office's five jobs, adds a sixth at run time, and on the old
  code fails with the office's own words — *argument 3 is NaN*.

**And a snapshot is whatever shape the version that verified it wrote.**
`maintViewFromSnapshot` guarded `s.capAll` but read `s.cap[w]` bare, so a
claim signed off before a field existed takes the whole form down over a
month that is never going to be re-verified. Guard every field, not just the
ones added last.

## A page that caches cannot deliver a fix

Every script on an office page is cache-busted with a `?v=` that lives **in
that page**. So the page is the one thing that must never be served from
cache: a stale copy goes on asking for the OLD script for ever, and a deploy
reaches nobody.

That is not theory. A PDF fix was written, tested, committed and pushed, and
`origin/main` had it — and the office still downloaded the old form. The code
was never the problem. `index.html` has carried

    <meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate"/>
    <meta http-equiv="Pragma" content="no-cache"/>
    <meta http-equiv="Expires" content="0"/>

since it was written. **The module pages had not**, and that was the whole of
it — 13 of the 19 pages that version a script were missing them.

The site is GitHub Pages with a CNAME and no build step, so there is nowhere
to set a real HTTP header — these metas are the only lever, and bumping a
`?v=` is useless without them.

**Only the payroll module carries them**, because that is the module somebody
asked to be current. The other 12 pages do not, and that is a decision rather
than an oversight: these metas change how a live page is fetched on every
load, so they go on a module when somebody wants a fix in that module to
arrive — not across the site because a test would be tidier.
**`nursery_ops_maintenance.html` now carries them**, and the day it was
written up as the one to remember is the day it needed them: the office asked
for the dosage box and the Save button on the Setting tab, and without the
metas that page would have gone on asking for the old `?v=` for ever.
**`nursery_ops_user_access.html` now carries them too**, for the same reason
one page along: the tick list lives in that page, so a cached copy goes on
offering yesterday's labels — and the label on *Open Setting* was the thing
being corrected. **Three pages are still unguarded** — the two PALMS pages
and Life of Plot — and the test prints them every
run, so do not trust the list in this paragraph over the one the test gives
you. It said five until `operation_delivery.html` was guarded, which is the
whole reason for that sentence.

**Any new page that loads a script with `?v=` needs all three** to be
deliverable. `tests/pages_do_not_go_stale.cjs` fails if a payroll page is
missing one, catches a `?v=` left without a number, and PRINTS THE UNGUARDED
PAGES every run so the next person sees the same trap still set.

**And the metas were never the whole lever.** They make the PAGE fresh
enough to ask for a new number; somebody still has to put a new number
there. It has now happened a second time, with the metas in place the whole
while: seven changes to `npayroll_script.js` went up behind `?v=68`, the
office opened the claim form and got the old one, and nothing anywhere said
so — the page was being re-read on every load and faithfully asking for the
file the browser already had.

So the number is now tied to the file. `tests/asset_version_bumped.cjs`
hashes every versioned asset and records the hash beside the version it was
published under; an asset whose contents moved while its `?v=` stood still
fails, and the failure names the page to edit and the number to write. The
manifest is updated by a separate `--write` run on purpose, so the check
cannot be silenced by the same keystroke that broke it.

**Bump the `?v=` in the same commit as the script.** A commit that changes a
versioned file and not its number is a commit that reaches nobody.

Still worth knowing: a browser that already holds a stale copy needs one hard
reload (Ctrl/Cmd + Shift + R) to pick up the metas in the first place. After
that it stays fresh by itself.

## The audit module has two halves, and they were one door

`audit_home.html` is the **auditor portal**: a to-do list built for a phone
held in a nursery, overdue rounds on it and nothing else.

`audit_admin.html` is the **back office**: what is scheduled this month and
how far through it each nursery is, the cross-nursery alerts, the four module
cards, the monthly report and Settings. A desk screen.

One door led to both and **which one you got depended on who you were**. An
audit admin pressing *Audit Portal* on the 555 MJM Team page — a door whose
own label reads *"Plot audits & sign-off"* — landed on the desk screen, and
had to navigate out of it to reach their own list. Signing in at the auditor
login did the same thing. A door that means two things is a door half the
people who press it are wrong about.

So the back office **moved out** and became a hub module of its own,
**Nursery Audit System**, in the Nursery Sector. Each door means one thing
now:

| door | goes to |
|---|---|
| hub tile *Nursery Audit System* | `audit_admin.html` — the back office |
| 555 MJM Team → *Audit Portal* | `audit_home.html` — the to-do list |
| auditor sign-in (`audit_index.html`) | `audit_home.html`, for everybody |

Four things about the move, and the first is the only one that could have
hurt anybody:

- **Nobody lost a route.** The tile is gated on the SAME `audit` module the
  portal has always used, so everyone who used to be sent to the back office
  still reaches it. `audit_admin.html` asks only for a signed-in audit
  session — deliberately, its own comment says why: the four module cards
  live there and a plain auditor needs them — so the tile is a door and not
  a wall, and a plain auditor sees it too.
- **Hidden until granted.** No `data-module-open` on this card, because it
  opens a back office: an unset answer closes it, where an unset answer on a
  long-standing harmless tile would take it away from everybody. The
  `data-card` is **`auditsys`**, not `audit` — the old `555 Audit Portal`
  card was `audit` and `mjm_team_portal.cjs` asserts it has not come back.
  They are different halves of one module and must not be confused.
- **`auditLanding()` stopped reading the module level.** It used to send an
  admin to `audit_admin.html`; it returns `audit_home.html` for everybody
  now. `applyLandingScope()` still runs for everybody — that one is about
  WHICH NURSERY, not which page.
- **`scan_admin.html` had no no-cache metas** and carries every line of its
  own code inline, so the page IS the deploy and a cached copy is the old
  routing for ever. The routing was the first thing that changed in it. It
  has the three now. One hard reload per machine.
- **"Visit 555 Auditor Portal" came off the back office**, and the office
  asked for it in the same breath. It was the way ACROSS, from when this
  page was the back door OF the portal and an admin landed here by signing
  in; once the portal has doors of its own, a button pointing at it from the
  back office is the one thing still saying the two are one place. The note
  under the module cards lost its "…and can open the auditor portal" for the
  same reason, and `.portal-btn` / `.pb-home` / `.pb-out` went with it —
  a style nothing wears is a style the next person spends five minutes
  looking for a use of. The ribbon's **Portal** link stays: it reaches the
  hub, which is where both doors are, and a back office with no way out is
  a room and not a page.

`tests/the_audit_system_is_its_own_module.cjs` drives the real hub and the
real MJM Team page. Two things it had to learn, both of which make a gate
test pass for the wrong reason:

- **Tailwind comes from a CDN the harness refuses**, so every card measures
  0×0 and `isVisible()` answers false for all of them — a hidden-tile check
  that passes whatever the gate did. It reads the inline `display` the gate
  WRITES instead.
- **The hub reads its profile with `.maybeSingle()`** and gates inside the
  `onAuthStateChange` callback. A mock without `maybeSingle`, or one whose
  subscription never fires, leaves `perms` null — and the hub fails OPEN, so
  every tile shows and no gate assertion can fail. A login holding `none`
  everywhere is refused the hub altogether and never reaches the gating at
  all, so that fixture has to hold some other module.

And one more, about asserting a removal: **a page that explains what it
removed will contain the words.** The comment where the Visit button stood
names the button and the three rules, which is exactly what that comment is
for — and a plain text search read it as the button still being there. The
test strips the comments first and asks about the markup the browser gets.

### And then the portal gave up its door too

The back office lost its way across first. The portal kept its ribbon back
arrow — out to the MJM AI hub, or to `audit_admin.html` for an admin, aimed
at run time by `aimBack()` — and the office asked for that to go as well:
*"remove the back button in auditor portal. so the auditor portal will
become an individual webpage. It only link the data back to auditor portal
manage webpage."*

So **neither page now carries a door into the other**, and that is the whole
shape of it. What joins them is the DATA: every audit saved on the portal
lands in the back office — its history, its alert board, its monthly report
— and that is the half that matters. A link was only ever the thing still
saying the two are one place.

Three things in it:

- **THE LEFT CELL STAYS, as `.fcr-spacer`.** The ribbon is
  `grid-template-columns:1fr auto 1fr` with the brand `justify-self:center`
  in the middle cell, so the empty cell is what balances the right-hand
  cluster and keeps the wordmark on the bar's real centre line. Delete the
  anchor outright and the brand becomes the first grid item and slides
  left; `display:none` collapses the cell and does the same. **This was not
  invented** — `audit_admin.html` has carried exactly that span since it
  was written, with a comment saying why, and the mobile rule
  `.fcr-spacer{grid-area:1/1}` already existed. Copy the page that already
  solved it.
- **WHAT IT COSTS.** An admin standing on the portal reaches the manage
  page through the hub tile *Nursery Audit System*, not from here. One door
  per page is the point of it, and it is the same trade the back office
  already made.
- **`aimBack()` is now a no-op on everything that renders.** It guards on a
  missing anchor and returns, and the only markup left is on
  `audit_nursery_select.html`, which redirects in its own head and never
  draws. It stays because that forwarder could be un-cancelled — but its
  comment now SAYS it is dead, because a comment asserting a live rule over
  code that cannot run is how the next person spends an hour.

`tests/the_portal_is_a_page_of_its_own.cjs` holds all of it and strips the
comments first, for the reason the section above names — the comment where
the arrow stood quotes the office's own sentence, which a plain text search
reads as the arrow still being there. Four of its checks fail on the
previous code. It also asks that **no other anchor** on the page leaves for
the hub or the back office: an arrow removed while a pill elsewhere still
leaves is not a page of its own, which is the thinner-copy fault this file
is full of.

**`audit_sw.js` precaches `audit_home.html`** — `VER` moved to
`mjm-26102801` — and `audit_ribbon.js` changed, so its `?v=` moved on all
**four** pages that load it, not only the one being edited. Two of them
were still on `20260824b`, which would have gone on serving the old file.

## System Setting governs BOTH portals, and it was filed under one of them

Location, Portal View & Function and Boundary decide what the **555 FC
Portal and the 555 Worker Portal each offer** — the switch table has a
column for each, side by side, which is the whole point of it.

It sat two doors down all the same:

    555 MJM Team → Settings → FC Portal Setting → System Setting

so the page that decides what a WORKER sees was filed under the conductor's
own Setting, and nothing on either screen said why. The office handed over
the outline of it and asked for it on the MJM Team settings — *"actually is
previous fc portal and worker portal's system settings, moving out from
there"* — and then, seeing it as a section among four others, asked for the
presses in between to go as well: *"remove all this and remain the system
setting only. make it straight view the system setting webpage when i
clicked setting, no need click the button like this."*

**So the Settings tile opens the page itself**, and the two pages that stood
between them were deleted. **Neither held anything of its own**, which is
what made that safe and is the reason the stack existed at all —
`scan_settings_hub.html` was five sections of doors to doors:

| hub section | led to | already on the Team page |
|---|---|---|
| FC Portal Setting | `scan_setting.html`, whose only tile was User Access | **User Access**, its own tile |
| Worker Portal Setting | the phone app's own settings | the **Worker Portal** door |
| Admin Portal Setting | mobile.mjmnursery.com | the **Admin Portal** door |
| Auditor Portal Setting | `audit_admin.html` + `audit_user_access.html` | the **Nursery Audit System** hub tile, which reaches both |

**Check what a page holds before deleting it, and check who links IN.**
`scan_user_access.html` carried TWO Back links to `scan_setting.html` — one
on the page and one on its Access Denied card — so removing it without those
would have put a 404 on the way OUT, which is the worst place for one. They
go to `scan_admin.html` now, which is where User Access is opened from.

Four things in it:

- **The labels are the office's own**, off their outline: **Scan Barcode
  Counter** and **Issue Collection DO**, not Scan and Delivery Order. A row
  headed one word in the office and another on the screen that governs it is
  a row somebody has to ask about. `CANNOT_YET` carries the same two names,
  or the hover disagrees with the row it is on.
- **THE KEYS DID NOT MOVE.** `scan` and `do` are what is stored, and a label
  that took its key with it would read every tick the office has ever set as
  unset. The test asks for the key set by name and not only for the labels.
- **Settings is still in the Worker column**, though it is not on the
  outline — that outline is the FC PORTAL column, and absent from one column
  is not the same as gone.
- **The Settings TILE hides for a non-admin.** `scan_system_setting.html`
  asks for scan ADMIN and bounces anybody else to the phone app, so a login
  holding only the `setting` area saw a tile that threw it somewhere else. It
  hides on the same test its destination applies, asked one step earlier.
  That check first lived on the hub; the hub is gone, **the check is not**.
  Nobody gains anything: the page still decides.

**And the way out follows the way in**, every time one of these moves. The
back link on `scan_system_setting.html` has now been repointed twice — off
`scan_setting.html` when it moved to the hub, off the hub when the tile
started opening it directly. A back link left on the old parent drops
somebody on a page they did not come through, and once that parent is
deleted it drops them on a 404.

`tests/system_setting_is_not_the_fc_portals.cjs` drives the real pages. Three
things it had to learn:

- **`innerText` returns CSS-transformed text** — the trap this file already
  names — so `SYSTEM SETTING` came back where `System Setting` was written
  and four correct checks failed. It reads `textContent`.
- The function cell carries the stored KEY beside the label, so the list of
  names is read off `.pt-name` and not off the cell.
- **A hidden-tile check passes for free on a page that never drew.** The
  non-admin fixture was bounced off `scan_admin.html` entirely, so "the
  Settings tile is not shown" was true of a blank screen. The fixture holds
  `manage` to get IN and `scan: normal` to not be an admin, and the test
  asserts another tile IS drawn before asserting this one is not.

## A search takes you to the batch

Batch Info splits its list in two: Active, and Completed. The search box sat
INSIDE that split, so typing 235 on the Active tab answered **"No batches
matching 235"** while 235 sat one tab over, finished, the whole time.

Typing a batch number is not asking "is 235 on this tab". It is asking WHERE
235 is, and the answer must not depend on which tab happened to be open when
it was typed. **A batch that cannot be found is a batch somebody keys again.**

The first version of this showed the Completed batch on the Active tab with a
line explaining itself, which answers the question and leaves somebody on a
tab that is lying about what it holds. **So the page GOES THERE**: it opens
the tab the batch is on, shows it, and the line says it moved and where from.

**It moves only off an EMPTY answer.** A query that matches something on this
tab stays put — being carried off a screen with the thing you were looking at
on it is worse than not being carried at all — and the line then says how
many more are in the other half, so the rest is one click away. A query that
matches nothing anywhere stays put too, and says *in Active or in Completed*,
so a miss reads as a miss rather than as the wrong tab.

**The To Do List and To Check do NOT move, and that is the half worth
remembering.** Those tabs are not halves of the batch list, they are
questions — which report to go and fix, which one to go and check — and a row
with nothing to fix is not an answer to either of them. Tray Status is a
different shape again and searches trays. `splitTab` in `renderLedgerTable`
is the one place that decides, and only Active and Completed are in it.

`switchListTab` calls straight back into `renderLedgerTable`, so the move is
behind a `_jumpingTabs` flag. The tab it lands on has the matches, so it
cannot bounce — the flag says so rather than trusting it to.

The tab is called **Completed**. It said "Completed / In-Active", which named
the same thing twice.

`tests/search_finds_a_batch_in_either_tab.cjs` holds all of it, through the
real page.

**The red tab is called To Do List**, which was landing on `main` from
another branch while this was being written. It looked for an hour like
evidence that the office page was being served stale — a tab name that was
nowhere in the git log — and it was not: the branch simply had not been
merged yet. Worth remembering before reaching for the cache explanation
again. A name that is not in YOUR history may just be in somebody else.

The page still has no no-cache metas, and it carries every line of its own
code inline, so the PAGE is the deploy. That is a real exposure, and it is
not an emergency: deploys to it demonstrably arrive. Add the three the day
somebody needs a fix there in a hurry.

### ‹ BATCH: 283 › — and STEPPING IS LEAVING

The office, on the report's own title: *"在batch: xxx 的左右两边加上 < batch:
xxx > 我可以左右切换batch 不需要一直关掉"*.

**WHAT IT IS REALLY ABOUT IS THE UNSAVED GUARD, which is why this is three
lines of navigation and a page of reasoning.** This report is eight tabs
deep and every one of them can be half keyed; the X already names each dirty
tab and lets it be kept or dropped on its own. An arrow that set
`window.location` would throw a morning's counting away without a word — the
one thing this page has a dialog for. So ‹ › go through the **SAME
`closeBatchRecord`**, and Leave then goes to the next batch rather than out
to the list.

**THE DESTINATION IS A VARIABLE AND NOT AN ARGUMENT**, and that is the one
thing to understand before touching it. The dialog's own Leave comes back
through `closeBatchRecord()` **with no arguments** to redraw the list of tabs
after a failed save, so a destination carried as an argument is lost exactly
there and the arrow quietly closes to the list. `_leaveTo` is set only when
`closeBatchRecord` is called WITH an argument, so the redraw keeps it — and
**the X passes `null` explicitly**, because a step that was offered and then
cancelled must not be left standing as the way out. Section 5 of the test is
that trap and nothing else.

**THE ORDER IS THE LIST'S OWN, HANDED OVER, never worked out again here.**
`openBatchDetail` writes it into `mjm_batchlist_state` beside the tab, page
and scroll it already remembered; `listOrder` is set by `renderLedgerTable`
and by nothing else. Deriving it on the report would be a second copy of the
tab filter, the search and the sort, and the one symptom of their drifting
is an arrow that skips a batch or offers one the list does not show.

Five things in it, and four are rules this file already has:

- **IT IS THE WHOLE FILTERED LIST, NOT THE PAGE.** A page boundary is a fact
  about the list screen and not about the batches; stopping at the fifteenth
  would be closing the report, turning the page and opening it again, which
  is the thing the office asked to stop doing. **The remembered page moves
  with the step** so coming back still lands on the batch, and the
  remembered scroll is dropped only where the page actually changed.
- **IT CLAMPS, never wraps** — the last batch rolling round to the first
  reads as a list that has started again, and somebody working down a deck
  of forty loses their place. Same choice the maintenance week stepper, the
  Verification Board and the bag photo lightbox all made.
- **AT THE END THE ARROW IS DIMMED, not taken away**, and says which end it
  is; a button that comes and goes under the thumb is one nobody trusts.
  With no order at all — a bookmark, a deep link — there are **no arrows**,
  there being nowhere to go.
- **THE PAINT IS NOT THE GATE.** `disabled` greys it; `stepBatch` refuses
  the step. The test calls it straight out of the console on the last batch.
- **THEY ARE DRAWN BEFORE ANYTHING IS READ**, in a try of their own at the
  top of `initDetail`: the arrows need only the address and sessionStorage,
  so a report still loading — or one whose load failed — still has a way ON
  rather than only a way out.

**THERE IS NO KEYBOARD SHORTCUT, deliberately.** The bag photo lightbox has
← → because it holds nothing; this page is a form eight tabs deep, and an
arrow key inside a date box or a figure belongs to the box.

#### AND THE STAGE WAS BEING DROPPED, which nobody had noticed

Found while doing it, on live `main`. `openBatchDetail(batchName)` took ONE
argument and every To Do / To Check row passes the first thing outstanding
as a SECOND one — `openBatchDetail('241', 'cull_3')` — so **every one of
those rows landed on Tab 1**. That is the whole of *"a list that names the
report and does not open it has told somebody where to go without taking
them"*, two sections up, working for nobody since the day the signature
changed. The 2nd cull list writes its own `<a href>` and was never affected,
which is why the fault was invisible: the one list that did deep-link worked.

#### AND THE TRANSITION BETWEEN THEM WAS A NEW BLANK RECORD

The office, over a screenshot of the report mid-load: *"我要丝滑切换 为什么一
直有一个[图一]转场"* — a 转场, a scene change, between every batch.

**THE PAGE'S OWN MARKUP WAS THE TRANSITION.** A step is a page load, and for
the second or two the nine queries behind `initDetail` take, the report was
showing what it ships with: the title **NEW BATCH RECORD**, the lifecycle
**AWAITING ENTRY**, every box blank, *Loading breeds…*. So between every two
batches the office watched a new empty record open and then fill itself in.

Two things, and the first is the one that could not be done later:

- **THE TITLE IS SET FROM THE URL, IN AN INLINE SCRIPT IN THE MARKUP**, not
  in `initDetail`. The form is parsed before the page's own script block runs
  thousands of lines down, so anything switched on there is one frame late —
  and one frame of NEW BATCH RECORD is the whole of what was reported. For
  the same reason **the veil ships SHOWING** and that script takes it away
  for a new batch, which is the one case where the empty form IS the page.
- **A STEP IS NOT A WINDOW OPENING.** `.modal-window` pops in on every load;
  on a stepped-to report that reads as a new window each time. `stepBatch`
  leaves a flag the inline script reads ONCE and clears, so a step is still
  and a reload still pops.

**THE VEIL COVERS THE WHOLE CARD AND THE HEADER PAINTS OVER IT** — the header
is `sticky z-40` and the veil `z-30`, so the title and the arrows stay
visible AND LIVE while the rest is covered. That is what lets the next press
happen while a batch is still coming, and it is why the top is not measured:
a number taken off the header's height is wrong the day the header grows a
line. **The form stays in the flow underneath** (the veil is absolute over
it, never `display:none`), so nothing that measures a box during load reads
zero.

#### AND ‹ IS PRESSED MANY TIMES IN A ROW: the presses ADD UP

*"我要丝滑到我可以连续按很多次左边去其他batch"*.

**ONE PRESS CANNOT BE ONE PAGE LOAD, and that is why this is not simply a
faster veil.** Each load is a second or two, and a second press landing
inside it is a press against the batch that is leaving — so four presses went
one batch back, four times over, and whichever load won decided where you
ended up.

So `_stepPending` is how far from here the office has pressed their way to,
and **the reading only starts once they have stopped** (`_STEP_QUIET_MS`,
320). Four things in it:

- **THE ANSWER IS INSTANT AND THE LOAD IS NOT.** The title, the veil's
  sentence and both arrows follow the keystroke, so the screen names the
  batch being pressed to before anything is read — and the arrows read from
  THERE, so pressing ‹ to the first batch greys ‹ without a page load.
- **NOTHING ON SCREEN IS EVER A FIGURE ABOUT A BATCH THE TITLE DOES NOT
  NAME.** That is the whole risk of showing an answer before it is read, and
  the veil is what answers it: the moment the title changes, the batch being
  left is covered.
- **IT STILL CLAMPS while they add up.** Four presses with two batches left
  stop at the first.
- **STAY PUTS THE PRESSES BACK.** The dialog is raised when the load fires,
  not on the first press, so the presses are never interrupted —
  `closeUnsavedModal` calls `_cancelStep`, which redraws the batch the page
  actually holds. Harmless on the Leave route, which calls it and then
  navigates. `_leaveBatchRecord` clears the timer, so a step counting down
  cannot fire after the X has won.

##### AND THE LOADING SCREEN WAS THE WHOLE LEDGER, READ AGAIN

The office, looking at it: *"为什么需要loading？"*

**BECAUSE NOT ONE OF THE NINE QUERIES `initDetail` OPENS WITH IS ABOUT THE
BATCH.** They are every breed, every batch name, every tray, every plot,
every `Planted` row, every `Transplanted*` row, every `1st_Culling`, every
`Stock_Calibration` and every delivery order — identical on batch 271 and
272, and all of it downloaded again on every step. That was the loading
screen.

So a WALK between batches carries them (`_walkCache`). Four rules, and three
are about never showing a stale ledger on the page that writes one:

- **ONLY ON A STEP.** A fresh open from the list, a reload, a typed address
  — all read the database. The copy exists for the walk and nothing else, so
  **F5 is always the way to a fresh page**, which is a rule somebody can
  hold in their head.
- **IT EXPIRES** (45s), measured in BOTH directions like the parked walk on
  the phone: a clock running ahead caches in the future, and a one-sided
  test keeps exactly the copy it should drop.
- **ANY SAVE DROPS IT**, in `_trackTabSave` — the one wrapper all seven
  saves go through, rather than in each of them.
- **A READ THAT FAILED IS NEVER STORED**, or an empty ledger rides onto the
  next batch and reads as a nursery with nothing in it. The month lock is
  not in it either: that is a module reading its own rows in, not an answer
  that can be carried, so it is always asked.

**IT COSTS NOTHING WHEN IT CANNOT BE STORED.** sessionStorage holds a few
megabytes and a large ledger may not fit; the write is wrapped, a failure
leaves no copy, and the next step reads the database exactly as before.

Section 7b counts the reads through the stub rather than describing them: a
cold open makes 43, a step makes 34. **At least eight fewer, and not
exactly nine on purpose** — the per-batch loaders further down the page
differ a little between a cold open and a stepped one, so pinning the number
would pin the fixture rather than the rule.

###### AND THE LOADING THAT WAS LEFT WAS A CHAIN OF AWAITS, which counting could not see

**ON ITS OWN AGAIN, Dec 2026.** dc303a04 took the page back to the version
with no loading screen and no step arrows, and `_preBatch` went with them.
The office then asked why every batch sat on *Awaiting entry* for so long
and asked for **this part back alone**: `_preBatch` and the `_read…`
functions are in again, with the height read added, and there is NO veil,
NO arrows and NO walk cache. At 300ms a read the full load measured
**2,227ms before and 716ms after**.


The office, a third time: *"能够顺滑嘛 不要一直load"*.

**CARRYING THE LEDGER TOOK THE BIGGEST READS OFF AND BARELY MOVED THE CLOCK,
and the reason is the opposite of what the figures above suggest.** The nine
shared reads were ONE `Promise.all` — nine questions and **one** round trip,
however many rows came back — so the thing section 7b measured was never the
thing the office was feeling. What was left was a **CHAIN**: the seeds row,
the month lock, the planting report, the empty holes, the seed audit, the
double-tone figure and the transplant check, each `await`ed before the next
was asked. **So the page waited for the nursery signal eight times in a row**,
with nothing between the questions but the asking of them.

**A COUNT IS NOT A WAIT, and that is the lesson rather than the fix.** Seven
questions asked one after another and seven asked together are the same
seven reads; 7b was green on both and could not have said otherwise. **At
120ms a read the chain measured 976ms and one round trip measures 240ms**,
which on a bar of signal is two and a half seconds against a half.

**NOT ONE OF THE SEVEN NEEDS AN ANSWER FROM ANY OTHER.** Every one is keyed
on the batch number out of the ADDRESS, so `_preBatch` asks all of them at
once, beside the shared walk rather than behind it.

Six things in it, and three are rules this file already has:

- **THE READ MOVES AND THE APPLY DOES NOT**, which is the whole of why this
  is safe on the page that writes the ledger. Each loader is still CALLED
  where it was called before and still writes to the screen in the same
  order — it simply no longer waits for the network. *"A tab's sync must
  never run twice at once"* is the scar this file carries from running these
  concurrently, and nothing here runs twice or out of turn: `loadEmptyHoles`
  is still strictly after `loadSavedPlantingData`, which is the one ordering
  that was ever written down.
- **THE QUERY IS WRITTEN ONCE**, in a `_read…` of its own, and the loader
  reads it. A prefetch that restated the query would be the thinner copy
  this file is full of — two questions that come to differ, with the
  loader's being the one nobody reads.
- **A DROPPED LINE IS STILL TOLD APART FROM A REFUSAL.** `_tolerant` has to
  catch, or a promise nobody awaits goes unhandled — a batch whose seeds row
  is missing alerts and leaves with the other six never read. What it must
  not do is flatten the two, because the old code treated them differently
  **on purpose**: a REJECTION propagated out of these loaders, and a resolved
  `{ error }` was ignored by several of them. So a caught rejection is marked
  `_threw` and `_raiseIfThrew` re-raises exactly that. Read as "no rows"
  instead, a dropped line would say a batch had no planting report — which
  `loadEmptyHoles` says in its own words is a different claim.
- **A PREFETCHED ANSWER IS FOR THE BATCH THE ADDRESS NAMES**, so
  `loadEmptyHoles` and `loadDtoneNurseryQty` — which both fall back to the
  form's own batch field — take it only while that is still the batch.
- **NOTHING IS CACHED.** These are the one batch's own rows and must be the
  database's answer about THIS batch every time; only the moment the question
  leaves has moved. **Prefetching the NEXT batch was considered and refused**
  for the same reason the walk cache refuses to carry a failed read: it is a
  ledger nobody opened, on the page that writes one.
- **A NEW BATCH HAS NO `_pre`** and asks exactly as it always did.

**AND IT COST ONE TEST ITS LUCK, which is worth reading before anybody
reports it as a regression.** `cull2_not_doubled.cjs` slept a fixed
`DELAY * 10` and then saved; with the chain gone that sleep lands INSIDE a
sync rather than after it, and `saveTab5` reads `t5_plotData` — which a run
CLEARS before its two reads and assigns only at the end — so it read empty
and the save wrote **`?` for every plot** with the figures correct. The old
pass was luck: the hazard is older than this change and does not depend on
it. It **waits on `_tabSyncChain[5]` now**, which is the queue `syncOnce`
keeps, so the check is about the doubling and not about the clock, and it is
green on both builds. The DEAD-box checks are untouched and did not need it
— they read the SCREEN, which only changes when a run renders, so a sleep
landing mid-run merely reads the render before it.

**AND THE HAZARD IT SURFACED THEN HAPPENED, ON THE TAB NOBODY ASKED
ABOUT.** This paragraph read *"it has never happened"* for a month, and it
was true of the tab it was looking at: **nought `2nd_Culling` rows carry
`?` or an empty plot**, ever. **Tab 6 was never asked**, and on 16 Dec 2026
it fired there — twelve rows of batch 249, every plot `?`. It is closed now,
on BOTH tabs; the section below is the whole of it.

**A SWEEP IS ONLY AS WIDE AS THE QUESTION IT ASKS**, which is the lesson
rather than the fault: the check was run against `2nd_Culling` because that
is the save the test had surfaced, and the identical `|| '?'` eleven
thousand lines down was left to be found by the office. The types that
genuinely carry no plot are batch-level by construction (`Damaged_Seeds`,
the three `Seed_Audit_*` notes), and those are what the repair file leaves
alone.

**Section 7c is the only check in the file that measures TIME**, and it is
the only honest way to ask the office's question: every read is given 300ms,
**two rounds is the limit and one is the answer**, and the veil is timed from
the new document's own navigation start so the 320ms the presses are
deliberately given is out of it. Measured, the page draws in one read plus
about 105ms of parsing. **Both of its checks fail on the previous build**,
naming the figure.

**WHAT WAS DELIBERATELY NOT DONE is swapping the batch IN PLACE**, which is
what 丝滑 would mean taken to its end. This page is eight tabs, ~19,000 lines
and a dozen module-level stores (`t3_plotDocs`, `rowMaps`, the dirty flags,
`syncOnce`'s own queue); a swap that left one of them holding the last
batch's rows would put one batch's figures under another batch's name, on the
page that writes the ledger. The load is what guarantees that cannot happen,
and the presses adding up is what makes the load cheap enough.

**Nothing to run in the database**, and no `?v=` to bump: both pages carry
every line of their own code inline, so the PAGE is the deploy. Neither has
the three no-cache metas, which is the exposure the section above already
names.

`tests/the_batch_report_steps_to_the_next_batch.cjs` is 52 checks over ten
sections. **25 failed on the build before the arrows**, **13 on the build
that had the arrows and not the smoothness**, **2 on the build before
the ledger was carried** and **2 on the build before the chain was undone**,
every section asked each time. It drives the REAL `renderLedgerTable` over
TWENTY batches — more than one page of 15 — because the one thing a fixture
of five cannot see is whether the arrows stop at the page boundary, which is
the thing they must not do. Four things it had to learn, and each made it
pass or die for the wrong reason:

- **A SEEDS ROW FOR EVERY BATCH ON THE LIST.** With only the one being
  opened, the very next report finds nothing, alerts *Batch record not
  found* and bounces to the list — so a step that had worked perfectly read
  as a step that went to the list.
- **A BUILD WITH NO `stepBatch` MUST STILL BE ASKED THE REST OF THE FILE.**
  Waiting for it bare is a thirty-second throw that took the harness down
  and left sections 4, 5 and 6 unasked — the house trap, met again. Every
  reader goes through `guard` for the same reason: on a build where a press
  navigates at once, an unguarded read dies on *Execution context was
  destroyed* and takes the run with it.
- **SECTION 8 NEEDS A SLOW READ.** The stub answers in a millisecond, so the
  veil has lifted before anything can look at it and the check passed for
  the wrong reason. That one navigation gets a 1.5s stub, which is what a
  real read is — and is the whole of what the office was watching.
- **AND SECTION 7c NEEDS THE SIGNAL PUT BACK, which is the same lesson one
  turn further on.** A stub with no latency cannot see a chain at all: seven
  questions in a row and seven at once both take nought milliseconds. So
  `__READ_MS` gives every read 300ms, **`maybeSingle` included** — three of
  the seed audit's four reads come back that way, and a chain with three free
  links is not the chain. The moment the veil lifts is stamped from INSIDE
  the page, at document start, because with the chain undone it can be gone
  before an `evaluate` from the test even lands.

## `select.className = '...'` is how a row grows a second dropdown

`shared/shared_cf_select.js` skins every `<select>` in the system: it draws a
button, and hides the browser's own dropdown. It used to hide it with a CLASS,
`cf-native-hidden`.

An assignment to `.className` REPLACES the class list. So a page that colours a
select by its state the blunt way —

    sel.className = 'lvl-select lvl-admin';            // User Access drawer
    select.className = 'input-style t3-dest-plot';     // Tab 3 destination

threw that class away, the native dropdown came back BESIDE the button, and
Module Access showed a green ADMIN pill with a plain "Admin" box under it.
**Both were live and nothing said which one the save reads** — it reads the
select, so the pill was the real one and the thing most people would press was
not.

The hide is an inline `display:none` now, which a className assignment cannot
reach, plus one observer on `class` and `style` that puts it back if a page
rewrites those wholesale. **A page should not have to know this skin exists** —
that was the whole bargain of rolling it out as one script tag.

Two things that follow:

- **Colour the BUTTON, not the select.** The select is invisible, so a rule on
  it paints nothing. `user_access.html` hangs its three level colours off
  `.cf-wrap:has(> select.lvl-admin) > .cf-btn` — the select keeps `lvl-*` as
  the state it always was, and the CSS follows it out to what is on screen.
  Any page with a colour-by-state select has the same thing to do; only this
  one has had it done.
- **The script is loaded with no `?v=` on all 53 pages**, so a browser holding
  yesterday's copy keeps it. One hard reload per machine.

`tests/cf_select_hides_the_native_one.cjs` holds it, proves the previous
version fails the same check, and prints every page that writes a whole
className onto a select. It needs `npm install jsdom` and says so if it is
missing.

### And the skin is what sits in the row now, so it is what has to be SIZED

The second way that bargain comes due. A rule written for a bare `<select>`
goes on being read, matches the hidden element, and paints nothing — while
the thing the person is looking at is sized by something else entirely.

The Setting tab's **dosage cell** holds two controls in 112px: the number and
the unit it is in. That was right while the unit was a bare select about 50px
wide. The skin's wrapper carries **`width:100%` INLINE** — it says in its own
comment why it has to be inline — with an ordinary shrink factor, and the
number box is `flex:1`, which is **basis 0 and therefore never the one that
shrinks first**. So the wrapper took 86 of the 112 and **the number box was
left at 22px: its padding, its borders, and no room for a digit at all.** It
overflowed the cell as well and clipped the left edge of Covers beside it, so
the office screenshot showed a preset of 800 reading **300**.

Three things to take from it:

- **An inline width is beaten by `!important` and by nothing else.** The
  first attempt set `flex` alone, reasoning that a flex-basis overrides
  `width` inside a flex container. That is true, and the office looked at the
  same sliver afterwards and said *"still the same"* — so the reasoning is
  not worth the risk of being subtly wrong twice about which of two
  declarations wins. Both are pinned now
  (`flex:0 0 52px !important; width:52px !important`) and the row cannot be
  argued out of its shape. **The number box also carries its own
  `min-width`**, so it can never collapse again whatever shares the cell
  with it.
- **The office asked for it as a RELATIONSHIP** — bigger number, smaller
  unit — so the test holds it as one, beside the pixel floors. A rule phrased
  only in pixels invites the next person to shave the number column for
  something else with both numbers still passing.
- **`.lst-dose select { … }` is not dead, and must not be deleted.** It is
  what the row falls back to if the skin fails to load.
- **The skin's button is 39px where the inputs are 37.** Two pixels, in every
  row of both lists, which reads as one control out of line. `.lst-row
  .cf-btn` sizes it to its neighbours.

**Any page with a select sharing a cell with something else has this**, and
only this one has had it done.

### A disabled button that looks enabled is a button somebody presses again

The other half of the same report, and the more instructive one. The office
said *"the save button not functioning well. I need to click many times only
then it saved."*

It was not dropping clicks — one press has always called `saveChemEdit` once,
and the real page proves it. The fault was that **a press changed nothing on
screen.** Save disables itself and Cancel for the length of the write, and
there was **no `.btn:disabled` rule in the whole stylesheet**: same green,
same shadow, same pointer. Behind it the write was **one round trip per row**,
in a `for` loop with an `await` in it — eight chemicals is eight, end to end,
plus a delete, an insert, the preset and a read-back. Seconds of a screen that
looks exactly as it did before the press is indistinguishable from a dead
button, and the person does the only thing left: press it again.

Three parts to the fix, and the first is the one that matters:

- **Say it.** `.btn:disabled` greys and takes the pointer away, and
  `holdSaveButtons()` puts **Saving…** on the primary button, restoring the
  label when it lets go. A button that reports its own state cannot be
  mistaken for a broken one.
- **Send the rows together.** They are independent rows keyed by id with no
  order between them, so `Promise.all` turns eight round trips into one wave.
  That made `columnFallback`'s retry **concurrency-unsafe**: it kept ONE
  `dropped` set and read a column already in it as "I stripped that and it
  still failed", which is right in a queue and wrong the moment two calls
  meet the same missing column at once — the second would report an error
  over a database that is merely behind. What has been tried is now kept
  **per call**; `dropped` stays for the sentence at the end naming what the
  database would not take.
- **`try { … } finally { done() }`.** The body was unguarded, so a throw
  anywhere in it left Save AND Cancel dead with nothing saying why, and the
  only way out was a reload, which loses the edit.

`tests/the_dose_box_fits_a_number.cjs` drives the real page and holds all of
it — 12 of its checks fail on the previous code, and the dosage one fails
with the office's own number: **0 pixels of room for a digit.**

### A menu that opens past the foot of the window is a list with no bottom

The third way that bargain comes due, and the worst of them: the office
opened Source Tray on a draft card near the bottom of the screen and said
**看不到full** — four trays of thirteen, and nothing they did brought the
rest up.

**`.cf-menu` is `position:absolute` under its button, so every scroller
above it can cut it off — and a FIXED one cuts it off for good.**
`operation_batch_detail.html` scrolls inside `.modal-backdrop`, which is
`position:fixed; inset:0; overflow-y:auto`. So the tail of the menu hung
below the window and there was no way to reach it: **scrolling moves the
BUTTON by exactly the same amount**, so the menu rides down with it and
never comes up the screen, and at the end of the document it cannot move
at all. Measured on the real page, the menu ran to **1,335 on a window of
1,200**.

The flat `max-height:260px` could not help and was never the cause — **the
cut is below the window, not inside the menu.** It also meant a dropdown
on a 1,200px screen showed six rows while 900px of room sat under it.

So `placeMenu()` measures the room when the menu OPENS, and four things in
it are each the shape of a way this comes back:

- **The clip is every ancestor that clips, not just the window**
  (`clipBand`). A menu inside a scrolling panel is cut at the PANEL, and a
  height measured off the window alone would hang out of it exactly as
  before. **BODY and HTML are skipped**: a page whose scroller is a fixed
  overlay leaves the body at zero height, which would read as no room at
  all and collapse every menu on the page.
- **It opens UPWARDS where there is more room above** (`.cf-up`), which is
  the only answer for a row at the very bottom — there is no height that
  fits under it. Thirteen trays now draw in full, 490px of them, above the
  button.
- **It is re-measured while it is OPEN**, on a captured `scroll` and on
  `resize`. The menu moves with its button, so a height worked out once
  goes stale the moment anybody scrolls — and stale in the one direction
  that puts it back off the foot of the window.
- **A button scrolled out of sight CLOSES it.** The menu is anchored to
  that button, so it otherwise goes on hanging where the button now is:
  off the screen, or floating over a part of the page with nothing saying
  what it belongs to.

Two smaller things:

- **The 260px stays in the stylesheet as a fallback**, for a menu drawn
  before any of this runs. It is not a second copy of the rule.
- **`.cf-menu` sets its own `box-sizing:border-box`.** Tailwind's preflight
  was the only thing setting it, so on a page whose CDN had not answered
  the max-height meant the CONTENT box and the menu stood 10px taller than
  the room it was given — which is exactly the margin this rule is about.

`tests/the_tray_list_is_not_cut_off.cjs` drives the real page with the
office's own thirteen trays; **11 of its 26 checks fail on the previous
skin**, and section 2 drives the old flat 260px directly to show what it
cost.

**And this is the one page of the 53 where the skin carries a `?v=`.** It
is loaded bare everywhere else, so a browser holding yesterday's copy keeps
it until a hard reload — and this fix had to reach the office on the page
they were looking at. That page has the three no-cache metas, so asking for
a new number there is enough. Bump it in the same commit as the file.

## One card per plot per day, and two people fill it in

Tab 3 was one flat row per TRAY. Two trays into N15 on the 17th therefore
read as two unrelated records with the plot and the date repeated down the
side of both — and the one figure the screen never showed was the one the
office needed: *"一个 plot 只会有一个 drone map，里面的 drone count 是 total
要 check 对不对还要自己 manual 加起来 … N15 的 drone map 是 1057 但是我看不到
N15 总数."*

So a card is **one plot on one day**, the total is on it, and the drone count
sits beside that total.

**THE CARD IS A VIEW, NEVER A ROW.** Every tray keeps its own ledger row,
because the tray is what the D-Tone split, the tray stock and every
adjustment read. The office set the bar for the whole change in one sentence
— *"完全不要影响其他 link 者的东西如何去 read data"* — and the cards obey it
by construction: the grouping is in the renderer, and the form's tray lines
are still `.action-row.transplant-row` carrying `.t3-date`, `.t3-dest-type`,
`.t3-dest-plot`, `.t3-source-tray` and `.t3-qty`, mirrored in from the card's
head as hidden inputs. The save, the allocation engine, the over-draw check
and the silent rows a sync rebuilds all read exactly what they always read.

**The DRONE COUNT and the MAP are the checker's, on the card.** Two people
fill this in — *"一个负责填所有资料，一个负责算 drone count，和 system tally
了 upload 图并且 verify"* — so the form asks neither, and the card asks both.
The count lives in the REMARK of a `Transplant_Card` row with
`quantity_change` at nought: the column may be NOT NULL, so a card with no
count yet could not be written at all, and a figure in `quantity_change` is
a figure some future reader sums — this one is what a drone saw, not
seedlings that moved.

**VERIFY IS NEVER LOCKED.** A count that does not tally is shown, signed and
does NOT go on the To Do List — 可以签 不用丢 todo. Saying so is the point of
the card; refusing the signature would make the figure unsayable.

### A card from before the rule reads as tallying, and it is SHOWN, never stored

An old card has the drone PICTURE and no NUMBER — the count only ever lived
inside the map, and nobody ever typed it. Left alone every record the nursery
has ever made would read "not counted yet", which is a prompt nobody can act
on against work that was checked at the time. The office settled it: *旧卡的
DRONE CHECK 就 = total transplant 就好.*

**It is shown and never written.** A default written into a saved row turns a
question nobody was asked into an answer, and it would make a figure the page
invented indistinguishable, for ever, from one somebody read off a picture.
`T3_DRONE_FROM` is the line, and it is the INSERT time rather than the day
the work was done: the question is whether this record existed before the
rule.

### A card is signed when EVERY one of its trays is

A sign-off used to be keyed on the tray — `transplanting::N15|main|P24|2026-10-17`
— and a card is keyed `transplanting::N15|2026-10-17`. Life of Seedlings cuts
that key at its first bar and has always read one tray's signature as the
whole plot being signed, so reading it the same way here looked right.

**It is the right reading of the REPORT and the wrong one here, because it
moves a TICK.** Tab 3 was one row per tray and the tab tick only went green
when every one of them was signed. The ledger was swept rather than argued
about — `CHECK_does_a_card_turn_a_tick_green.sql` — and the answer was **ONE
card in 213**: batch 263, N4 on 22 July, five trays with four signed. The
office had set the bar in a sentence: *以前上面圈圈已经绿色打勾现在也要是绿色
的，如果你弄到变掉那就错了.*

So `_t3TraySig` asks for ALL of a card's trays and answers with the NEWEST,
which is the one the chip should name. `_rowSig` is the ONE way any reader
asks whether a row is signed, `rowsAllSigned` included — a card read as
signed by the tick and unsigned by the strip is worse than either. A
VERIFICATION is not aliased at load; a REJECTION is, because one tray sent
back is a question about the card and surfacing it is the safe direction.

### The census is the recorder's, and only for what is keyed from now on

*"填资料的人在 part 1 要 upload census，检查的人在外面鼠标滑到 total
transplanted 那里 census 就会浮现，按的话就会出现 census，这个 census 可以被
download."* So the census hangs off the TOTAL and nowhere else: the checker is
looking at that figure, comparing it against a drone count, and the census is
the paper behind it. Photo or PDF, more than one file.

**THE CENSUS IS OPTIONAL NOW.** It was *no census, no save* — *"c 一定要有
才可以 save"* — and the office then took the refusal off: *"现在没有census也可
以save"*. The box stays (labelled Census, no asterisk) and a census picked
still goes up with the save; a record with none simply has none, and Add
Census on its card is the door later. What follows is how the census is
carried when there is one.

**IT REACHES ONLY WHAT IS KEYED NOW.** 以前填的就不需要 — every existing
record, any batch, 271's N15 included, and a card already on the list whether
or not anybody has verified it. The test is not a date and not a batch: it is
whether the tray line sits inside a **draft card**. A line a sync rebuilt from
the ledger is in no card, so the rule cannot reach back over it — and it
cannot be got round either, since the only way to key a new line is to open a
card. Zero backfill, by construction.

Five things in it:

- **Refused BEFORE anything is written.** A save that stored the rows and then
  complained would leave the record in the ledger with no census and nothing
  asking for one again.
- **Uploaded AFTER the rows are stored.** Uploading first leaves files in
  storage for a save that then refused, with nothing in the ledger naming
  them.
- **A failure at that point is a WARNING, never an error.** The report IS in
  the database by then, and `error` on this page means one thing — what you
  keyed is not in the database. Red over stored work is what leaves a tab
  dirty by its own success, and the office keys the morning again. The warning
  names the plot and the door: Add Census on that card.
- **The codec is tab 6's own.** `CensusList:` is written with `t6EncodeDocs`,
  so every field is percent-encoded and neither separator — nor a space, nor
  the colon out of `MapUrl:` — can turn up inside one and split a file into
  three. Two codecs for one job is two things to get subtly different.
- **A card with no census says so and offers one.** `uploadT3CardCensus` is
  the same door a record from before the rule uses, and the list is ADDED to,
  never replaced: a second day keyed against the same plot brings its own.

#### And a panel you can only READ is a record you cannot correct

The office attached the same page twice and found there was no way back:
*添加了的 census 无法被删除 要删除全部才重新 upload.* Two faults in one
sentence, and the second is the one that made the first unanswerable —
**Add Census was on the EMPTY panel only**, so a record whose census was
short of a page, or carried one too many, could be put right only by
clearing it and starting again.

So each file carries a **✕**, and a panel that already has files offers Add
as well. Four things in it, three of them rules this file already has:

- **The cross is a SIBLING of the file, never a child.** The file opens on a
  click, so a cross inside it fires both — the office would remove a census
  and get it opened over the top of the panel. Same rule the rejected signup
  and the audit board's × follow, and a button inside a button is not a thing
  a browser will draw anyway.
- **It is removed BY URL, never by position.** `censusDrop` names the file;
  `_t3WriteCard` re-reads the list before it writes, so an index taken off
  the screen a moment ago can point at a different file by the time it
  arrives — somebody else attaching one in between is all it takes.
- **THE FILE IS LEFT IN STORAGE.** This takes it off the RECORD, which is the
  decision somebody is making. The blob costs nothing where it is, and a
  delete that cannot be undone over a mis-press is the worse failure — the
  rejected signup and the admin-closed plot again.
- **A signed-off report refuses both, in JavaScript.** `.mjm-locked` greys a
  button and takes its pointer away; it does not stop the keyboard and it
  cannot stop a call, which is what an `onclick` is — the lock-in-the-
  stylesheet fault, one screen along. The census writers are not among the
  seven tab saves `_trackTabSave` guards, so `_t3CardLocked()` asks the CLASS,
  which `setTabLock` sets for every reason a tab is not editable. The cross
  deliberately carries no `.mjm-review-allow`, so the paint and the gate agree.

**The stub had to start APPLYING an update** before any of this could be
tested. It recorded them and left the row as it was, so a census removed
redrew exactly as it had before and every screen assertion would have passed
over a page that changed nothing.

**And the map rule had to learn about the card.** `updateTransplantCompletion`
asked each ROW for its map, which was the only place a map could be; it is the
plot's now and the checker attaches it to the card. Asking the row alone would
hold the ring under 100 for ever on everything keyed since, with the map on
screen. `t3CardMaps` is rebuilt by every sync and only ever ADDS — a row
carrying its own `MapUrl:` answered yes before and still does.

### A card has as many drone maps as it took to fly it, each with a remark

*"transplant map 我要可以upload多张 和 写remark"*. The card stored ONE map
(`MapUrl:`), so a second picture replaced the first. It is a LIST now:
`MapList:` on the `Transplant_Card` remark, written with tab 6 own codec
(`t6EncodeDocs`), and `MapUrl:` stays the FIRST map, so the ring, Life of
Plot and every older reader go on working. A card from before (a `MapUrl:`
only, or a map on a tray row) reads as a list of one and is seeded into the
list the first time it is written (`mapSeed`), so the old picture is kept.

- **The chip opens a panel** (`openT3CardMaps`): every map, each opening in
  the viewer, each with its own remark box and a cross beside it (a SIBLING,
  never inside). The chip counts them, `Maps · 3`.
- **Maps are ADDED, never replaced**, several at a time; each uploads on its
  own and only those that reached storage are written. The panel then opens
  with the cursor in the first new map remark.
- **Remarks have their own Save** (`saveT3CardMapNotes`), lit only once one
  is typed, and closing over an unsaved remark asks. The panel is outside
  the tab, so it is not the tab dirty flag that guards it.
- **Removed by URL, the file left in storage**, like the census.
- **A signed-off report opens it read only** and every writer refuses in
  code (`_t3CardLocked`).

`tests/a_transplant_card_has_many_maps.cjs`. Nothing to run in the database.

### A heading that moved INTO the card left the foot wordless

The office read the bottom of the tab and asked — *这三个是什么 - 1057 1057*.
It said

    TOTAL TRANSPLANTED   2 RECORDS   —   1,057   1,057

which is the Adjustment, the Qty and the Final Qty, in that order, with no
word on any of them. **None of them ever needed one**: while the saved list
was a grid they sat on its tracks, under the tab's own column headings, and
the comment in the markup says why they came off it — *"a total laid out on
their tracks would be lining up with nothing"*, which is right. What that
missed is that the headings went down INTO each card, so the one row still
laid out flat was left with the figures and nothing above them.

So each figure carries its own label, and two things about them:

- **The words are the card's, letter for letter** — Qty, Adjustment, Final
  Qty — because that is what each one totals. A foot that words a column
  differently from the column is a figure somebody has to place.
- **And in the card's ORDER**, which the old row was not: it printed the
  adjustment first, so the two green figures beside each other read as a
  pair and the red one read as a label for them.

The phone row was never in this — it has always said *Total Transplanted*
and *After adjustments* in words, having no columns to inherit.

Five checks at the end of `tests/t3_row_adjustments.cjs` hold it, and all
five fail on the previous markup.

### Three faults the cards left behind, and none was on a test

Each was found by running a test that had never covered the thing it broke,
which is the argument for running the neighbours rather than the ones you
wrote:

- **Fix Tray opened on the ADJUSTMENT.** It read `children[2]`, which was the
  tray while every row carried the plot and the day as well; the cards took
  those up onto the card head, so the third cell became the Adjustment and the
  picker offered **"+140"** as the answer to "which tray". It asks for
  `.t3-tray-cell` by name now, and the test forbids indexing a cell by
  position — after stripping the comments, because the function explains in
  prose what it used to read.
- **The MONTH LOCK on edit and delete answered no every time.** Both handlers
  asked `querySelectorAll('.t3-saved-row')[idx]` whether the record is in a
  locked month. That class is the CARD now and a card never wears
  `.mjm-locked`, so a settled month could be edited and deleted without a
  word. Both read the lock off the tray row the id names.
- **`addTransplantRow`'s drone-map handlers went dead with the field.** Four
  functions nothing called any more — the half-removal this file has a rule
  about. `rowMaps` STAYS and is not dead: a sync restores every existing row's
  `MapUrl:` into it and the save writes it back out, which is the only thing
  that stops a save dropping the map off every record keyed before the card
  had one.

`tests/one_card_per_plot_per_day.cjs` holds the grouping, the old-card tally,
the all-trays signature (batch 263's shape) and the month lock;
`tests/add_record_asks_for_the_census.cjs` holds the form, the census and the
map rule. Two things that make these tests lie if they are written the easy
way:

- **A stub that swallows a write signs off whatever the page sent it.** The
  card test's `insert` resolved silently, so "drawing the old cards wrote
  nothing" would have passed over a page writing on every load. Every write is
  recorded now.
- **`_uploadBatchDoc` hands a URL back unchanged and that is not an upload.**
  A save re-sends the drone map of every existing row, already a storage url,
  so a stub that re-uploads it counts three uploads for two census files and
  hands a plot a map it never had.

**Nothing to run in the database.** `Transplant_Card` is an ordinary
`shared_inventory_logs` row — there is no CHECK constraint on
`transaction_type`, which was measured and not assumed — and the census files
go into the `documents` bucket the drone maps already use, under
`transplant_census/`.

## A seal is checked in the database, never only on the phone

Seal stickers ("0009297") go through four states — **in stock** (received at
UNN 1 on the Mobile Seal page), **pending collection** (allocated by a
consent: the start and end of each range are scanned on Mobile Consent),
**scanned** (each seal scanned at collection in the FC Portal) and
**collected** (on a DO). `shared/RUN_ME_seal_management.sql` is all of it.

**The rules live in triggers**, because the phones work offline and a check
that only runs on a phone with signal is a check that sometimes does not run.
A phone WITH signal asks `seal_check_range()` and warns or blocks first; any
record that reaches the database, from any app or any old version, passes the
triggers on `mobile_consent_records`, `seal_receipts`, `fcportal_scan_records`
and `shared_do_records`. A problem is **never a refused row** — what the
customer signed is kept — it is a `seal_problems` row and a NELOS case put in
the HQ queue (`sees_all_cases`) with nobody assigned, so every HQ handler sees
it. One open case per AL and kind; a second problem is a comment on it.

Three things worth knowing:

- **Seals are compared as numbers and shown at their width.** 0009297 and 9297
  are one seal. `sealRanges.js` is the rule and lives in mobile, fc-portal and
  the Sales Web as the same file — change all of them. **The office page
  shows a seal at no fewer than six digits** (`SEAL_MIN_WIDTH`), so 1101 keyed
  without its zeros reads 001101; only the showing pads, the number decides.
  The phone copies of `sealRanges.js` do not pad yet.
- **A DO says which seals it carried** (`shared_do_records.seal_ranges`), the
  ones scanned on that card since its last DO, so a consent collected over
  three trips gives three DOs with three different lists.
- **`enforce_stock` is OFF** until the seals already at UNN 1 are keyed as
  opening stock. Turned on before that, every consent is a "never received"
  case.

**Seals come to HQ first** (`shared/RUN_ME_seal_hq_delivery.sql`): HQ
orders, HQ receives (`seal_hq_receipts`), HQ packs a delivery to site
(`seal_deliveries`: packed, then delivered to the site office), and site
keys the start and end AGAIN — on Receive Seals or on the office page —
which is an ordinary `seal_receipts` row naming the delivery. The trigger
closes the delivery and compares the two both ways round; a difference is a
problem and a case, never a refused receipt. The confirm is not filled in
from the delivery on purpose: the point is that somebody counted what
arrived. `seal_raise_case` is in BOTH SQL files, word for word, so running
either leaves the same titles — the test compares them.

The office page is two pages, **Seal at MJM Nursery** (first: in stock at
the nursery, then every customer order) and **Seal at HQ**, and the ribbon's
[← Portal] is the only way back — no User Access button either, Settings is
enough. Seal at HQ is three blocks, each opening a window: **Last seal
number** with a + that orders a RANGE (`seal_orders.start_code/end_code`,
the start filled in after the last seal anywhere, the qty worked out by a
trigger from the two codes); **Pending receive**, the orders opened up in
rows of 1,000 cut from each order's own first seal, each row received on its
own — so a box of 10,000 is checked a thousand at a time; and **Delivering to
site** with a + that packs a delivery. Below them is every seal at HQ, In HQ
or Delivering to site; a seal leaves it when site receives it.

The second and third are now **Seal pending receive** (one row per order:
date, range, by whom, `>`) and **Seals delivery to MJM Nursery** (+ New
delivery on the right). `>` opens the order's own *receiving check list*:
tick the first row and the last and every row between is ticked, and
Receive ticked writes ONE receipt with the running numbers joined. Neither
list carries a show-received tick — a **History** button switches the same
window to what HQ, or the nursery, has received, and a window opened from
another carries a Back to it.

**Then simpler again.** The tabs are tabs (Seal at MJM Nursery, Seal at HQ,
NELOS, and Settings as a small gear). On Seal at HQ the three blocks are
SELECTORS — Seal in HQ Cabinet (the last seal and where the next order
starts are a small line under it), Seal pending receive, Seals delivery to
MJM Nursery — and the list of whichever is pressed is shown in ONE view
under them, check list and History included. **Only a + opens a window**,
and the window is the form for adding: an order or a delivery.

**Problems became NELOS.** The tab lists every case the seal checks opened,
whoever it is assigned to, through `seal_nelos_cases()` — NELOS shows a case
only to somebody who holds NELOS, and the people on this page may not. And
a seal problem is settled where its case is: `seal_follow_case` on
`nelos_cases` resolves the problems filed on a case when HQ resolves or
closes it, and reopens them if the case is reopened, so the warning on a
customer cannot outlive the case it came from. A list joins
running numbers into one start and end wherever nothing breaks the run.

**A delivery can only take what is in the HQ cabinet.** The page checks
each keyed range against `seal_hq_stock` (received, on no other delivery)
and refuses one that is not in it or is keyed backwards. Save checks it
again, because the check waits for typing to stop and a quick Save can
arrive before it, or carry an answer about what was keyed before. Fill was
taken out: the office keys the first and last seal off the roll in hand. A
New Seal Order whose start is not the last order + 1 is WARNED and still
allowed, because a supplier may skip a run. `table.t .text-right` is set in
the page itself, because `table.t th` said left for every heading and beat
the Tailwind class, so Qty sat left over figures on the right.

**Seal at MJM Nursery is three blocks the same way**: Seal with Customer
(a consent signed and not yet on a DO -- pending or scanned), Seal in MJM
Nursery Cabinet (in stock), and Seal used (on a DO, with the customer, the
DO number and the DO date, which is read off `shared_do_records.
delivery_date` because the seal does not carry it). The block totals are
everything at the nursery; the search narrows only the list under them.
The blocks carry a title and a figure and nothing else, and nothing sits
beside the search bar -- the office asked for both lines to go. Every list
is ONE list in seal-number order whoever the seals went to, and the Seal
range heading turns it round. Seal with Customer joins a customer run
across pending and scanned, so a range part-scanned still reads as one
start and end, and its View consent opens the `mobile_consent_records`
row (`select *`, so a column a database lacks cannot refuse the read).

**A search shows EVERY match, whichever block it is in** (*"Seal Manage不能有少的，如果Search就是看到全部。然后Sum up qty"*): it used to be narrowed to the block pressed, so a seal on Seal used read "nothing here" from Seal with Customer. With a search the list is one section per block that has a match, each with its own Total row, and the search total above them (`renderList` / `renderView`). Every list, searched or not, ends in a Total of its Qty. Pressing a block clears the search. The block figures stay unsearched.

**Seal used says how each seal went out** (`loadUsedScans`, `usedCell`):
the scan rows are read by DO number, and each run shows how many were
scanned, keyed by hand (`keyed_by_hand`, `RUN_ME_scan_keyed_by_hand.sql`)
and not scanned at all (on the DO with no scan row, settled by Key DO), with
View consent like Seal with Customer. That SQL was run on 15 Dec 2026
(46,167 scan rows, none marked); a seal typed before then reads as scanned,
because nothing recorded which it was.

**A used seal is edited or deleted on Seal used, and only there** (the
Admin Portal consent history is View and Download only now). The pencil
and bin on a Seal used row call `seal_used_change(al, from, to, new_from,
reason)` (`shared/RUN_ME_seal_used_edit_delete.sql`), which changes the
consent `seal_ranges`, the FC scan log, the DO `seal_ranges` and any
`seal_settled_scans` together, and logs `seal_consent_changes` (kind
`edit` or `delete`). Delete takes the seal off the consent and drops its
qty by one per seal, so the number is free to be keyed again. Edit keeps
the count and refuses a new number already on any consent, scan or
settled record. Gated on `maySettleSeal()` and staff in the database.

**Report is every number from the first to the latest**, each run with
where it is now, built in the page from what the other tabs already read.
A seal is where its LATEST step put it, so the layers are laid in that
order and each keeps only what no later one claimed: used, with a customer,
nursery cabinet, delivering, HQ cabinet, ordered and not received. A gap
between numbers is a **No record** row, never skipped -- a seal nobody has
a record of is the thing to look at. Nothing in the database was added for
it. **All** is the first chip and the default; From seal / To seal cut the
list to the numbers keyed, a range across either end cut at it, and the chip
figures count what is left after the cut. The Seal range heading sorts it.

**The Report filter is a tick list on the Status heading**, not a row of
chips: All, or any mix of statuses, each with its figure, and a line above
the table saying what is shown with a cross on each. It is drawn OUTSIDE the
table (`position:fixed` off the heading) because the table scrolls sideways
and would clip it.

### A seal number is SIX digits, keyed and stored

The office: every seal number written down must be exactly six digits or it
is not saved, and every record carries six. Keyed, it is REFUSED rather
than padded -- the person reading the roll keys 004187, not 4187:
`isSealCode` on this page (an order, a delivery, a site confirm, Key DO),
`SEAL_DIGITS` in the Admin Portal SealRangeInput (consent form and Receive
Seals), and `MANUAL_SEAL_DIGITS` on the FC Portal Add. The FC Portal also
refuses a camera or gun reading that is not six digits: those were product
barcodes counted as seals.

Stored, it is NORMALISED, never refused: `shared/RUN_ME_seal_numbers_are_six_digits.sql`
puts an `a_seal_six` BEFORE trigger on all thirteen tables holding a seal
number (a consent the customer signed must not be lost over the width of a
number) and rewrites what is there, with the sync triggers switched off for
the rewrite so no case is raised. A code with more than six significant
digits is not a seal and is left as it is and counted by its check.

### A seal that went out unscanned is SETTLED, never re-scanned

The FC Portal scans every seal as it goes out, and the DO names the scanned
ones. A seal that went out unscanned stays Pending collection for ever, with
the seals either side already on a DO -- which is how the office found them.
`shared/RUN_ME_seal_missed_scan.sql` is the whole of it:

- **Found by the database**: `seal_find_missed` is a pending run of one
  customer with a collected seal immediately before AND after it. A DO save
  runs `seal_flag_missed` (trigger `seal_sync_do_missed`, named to sort AFTER
  `seal_sync_do` so the scans already carry the DO), which raises a
  `missed_scan` problem and NELOS case per gap, once, and resolves the ones
  that stopped being a gap.
- **Settled by the office**, Key DO on the NELOS tab or on any Seal with
  Customer row -- the standard way, gap or not. `seal_settle_scan` checks
  everything (range, this customer, nothing scanned, nothing settled twice,
  a DO of THIS customer) and the page only says what it answers. It writes
  `seal_settled_scans` (read-only to everybody; the function is the one
  writer), adds the range to that DO `seal_ranges` marked `settled`, and
  resolves the problem and its case. **The problem is resolved BEFORE the DO
  is updated**: the DO update sets off the gap check, which would otherwise
  resolve it first in the system name.
- **Read everywhere for free**: `seal_segments` counts a delivered settled
  seal as scanned on its DO, so the nursery tab, the Report and the customer
  portal all say Used. Not delivered leaves the seals Pending and never a gap
  again.

`seal_raise_case` is in THREE files now and `seal_segments` in two, word for
word; the test compares them. With two different DOs either side, nothing is
chosen for the office -- both are offered, marked before and after.

`tests/seal_dashboard.cjs` holds the office page.

### NELOS for seals starts at 050001, and Seal with Customer opens newest first

The office: remove the NELOS cases for seal 050000 or before, and raise
nothing for those numbers again. `shared/RUN_ME_seal_nelos_starts_at_050001.sql`
is `seal_settings.nelos_from_no` (50001) and ONE BEFORE INSERT trigger on
`seal_problems`, `b_seal_nelos_from`, which drops a problem whose HIGHEST seal
is under it. Every check files through that insert, so it covers every check
in every file, the gap check on each DO save included. A range reaching
050001 is kept whole; a problem naming no seal is kept. The old problems and
every case holding nothing else were DELETED, comments with them; the seals,
consents, scans and DOs were not touched.

Seal with Customer opens NEWEST FIRST (`nurserySortOf`); the cabinet and Seal
used still rise, and each list keeps its own direction. A customer run is
still joined by `mergeRuns` wherever the numbers are consecutive.

## A Seal Scan Record is the customer copy of what was scanned

Seal Manage → Signed consent carries a download ICON (no words; the
tooltip and `aria-label` say Download Seal Scan Record). It saves a PDF
for the customer, proof of which seals were scanned on their order: the
customer, AL, signed date, seedlings, seals given, four tiles (given,
scanned, keyed by hand, not scanned), one line per DO (date, count, seal
runs) and every seal given as a box: GREEN for any seal with a scan record,
keyed by hand included, and GREY for one with none (the office: keyed by
hand is for the system only, so the PDF says Scanned and Not scanned while
the Seal log on screen still shows keyed by hand apart). It is built off `sealScanMap`, the SAME match the Seal log on
screen uses (`sealLogHtml` reads it too), so paper and screen cannot
differ. Read only, nothing stored; jsPDF 2.5.1 loads from cdnjs on the
first press. `tests/the_seal_scan_record_downloads.cjs` (needs
`JSPDF=` an installed jspdf). Nothing to run in the database.

## A consent downloads as a PDF, built from the saved row

The Admin Portal's Customer Consent history carries a **PDF** button on every
record (`Mobile/src/pages/Consent.jsx`, `buildConsentPdf` in
`Mobile/src/lib/pdf.js`): the DO's letterhead, customer, AL, order, consent
qty, AI count, every seal range, the sticker photo, the signature, the terms
in BOTH languages (the row does not record which one was on screen) and the
seal receipt photo.

**No file is stored.** The row already holds everything the paper says, so a
PDF kept beside it would be a second copy that a corrected seal range leaves
behind; built on demand it is always the record as it is now, and every
consent ever signed has one. The terms are read off the form's own
`CONSENT_STRINGS`. A photo that will not load is named in its box rather than
failing the download. `Mobile/tests/a_consent_downloads_as_a_pdf.cjs` drives
the real jsPDF and reads the file back with `pdftotext`. Nothing to run in
the database.

## The consent is the office's eleven terms, in three languages

From 12 Dec 2026 the Admin Portal sign form (`Mobile/src/pages/Consent.jsx`)
carries the office's *Customer Consent Manual*: eleven terms, then the
declaration, shown in 中文 / EN / BM (Chinese first). There is ONE tick, on
the Customer Declaration (the office: one tick means agree to all above); the
customer cannot sign until it is ticked. Nothing is in red. The words live ONCE in
`Mobile/src/lib/consentTerms.js`, read by the form and the PDF.

- **The PDF prints all three languages in one table**, the office's own
  layout: No. | title and the Chinese, English and Malay paragraphs (no tick
  column), then the green declaration box carrying the one ticked box. The table opens on its own page, a row is
  never split, every title one size, and the last term goes over with the
  declaration.
- **jsPDF has no Chinese**, so `consentFont.js` embeds WenQuanYi Zen Hei cut to
  the characters the terms use (`scripts/cut_consent_font.py`). A Chinese term
  reworded needs the font cut again; the test fails on a missing character.
  Both are loaded only when a PDF is made.
- **A record signed before 12 Dec 2026 MYT still prints the old five terms**
  (`CONSENT_V2_FROM`, `consentUsesNewTerms`): the row does not store which
  terms were shown, so the day decides. Nothing is stored per tick.
- **The Sales Web's Customer Collection Policy tab shows the same 11 terms
  and the declaration, in English only** (the office's choice),
  `MJMNursery-Sales-Web/src/pages/shop/consentTerms.js` is a word-for-word
  copy of the Mobile file; change one, change the other
  (`tests/the_collection_policy_is_the_consent.cjs` there compares them).
- Nothing to run in the database. `Mobile/tests/the_consent_is_the_eleven_terms.cjs`.

## Coming back to the portal is not signing in again

`index.html` shows the sign-in screen until `onAuthStateChange` has read the
profile, and that read goes over the network — so every module's [← Portal]
put the login up for a second or two over somebody signed in the whole time,
and the office read it as being thrown out. A device holding a session and
the last profile this account was given (`mjm_perm_last__`) now opens on the
hub straight away; the handler still reads the profile and redraws it, and
still shows the sign-in when the session has gone. A session with nothing
remembered shows neither screen rather than the login.
`tests/portal_back_is_not_a_sign_in.cjs` holds it against a database that
never answers.

## A Nelos case can carry a LOCATION, and it is optional

The office: *"help me add location coordinate in nelos case form. and this
is optional. make it can auto detect the location, and can manual key in
location."* A plot is a hectare, and "the broken pipe in N12" is a walk
round it.

It is ONE box that takes `latitude, longitude` and a **Detect** button that
fills it from the device, on all four raise forms: the dock
(`shared/shared_nelos_dock.js`, 52 pages), the hub drawer
(`nelos/nelos_dashboard.html`), and `NelosNewCase.jsx` in the FC Portal and
the Admin Portal. The dock detail, the case page and the hub list show it
as a link that opens the map. `shared/RUN_ME_nelos_case_location.sql` adds
`nelos_cases.location_lat` / `location_lng`.

- **EMPTY IS ALLOWED, A WRONG ONE IS NOT.** `parseLatLng` answers three
  ways and all three are used: `null` is an empty box, `false` is something
  typed that is not two numbers in range (refused before anything is
  uploaded, by name), an object is a position. A coordinate saved wrong is
  a pin in the sea that reads exactly like a real one.
- **THE BOX IS NOT DRAWN UNTIL THE DATABASE HAS THE COLUMNS**, the rule the
  document picker already follows: naming a column a table has not got is
  the whole insert refused, so the case would be lost over its location.
  The columns are named on a write only when there is a location.
- **DETECT IS A PRESS, never something the form does on opening.** Asking
  for a position puts a permission prompt on the screen, and this form is
  on 52 office pages where most cases are raised from a desk, whose
  position is the office and not where the problem is.
- **A detected reading is still the person's to correct**, and every
  failure (no permission, weak signal, no GPS) says the same thing: key it
  in.
- **THE DATABASE HOLDS THE RULE TOO** (`nelos_cases_location_whole`): both
  numbers or neither, both in range. **Both `IS NOT NULL` tests are spelled
  out**, because a comparison against an empty value answers unknown and a
  CHECK lets unknown through. The first version accepted a latitude with no
  longitude, and it was the scratch Postgres that said so.
- **`parseLatLng` IS FOUR COPIES in three repositories**: the dock (loaded
  bare, depends on nothing), `MJMNelos.parseLatLng`, and `src/lib/latLng.js`
  in `Barcode_Counter` and `Mobile`, word for word. Change one, change the
  others.
- **`shared_nelos.js` carries a `?v=` on the hub and the case page now**,
  and the case page gained the three no-cache metas. Both pages call
  `MJMNelos.fmtLatLng`, so a new page over a cached old script would throw
  on every case. It is still loaded bare on the other two Nelos pages,
  which do not call it.

**AND IT OPENS IN GAIA GPS**, which the office asked for next: *"if i saw
the case and click the location, can it bring me to there by gaia?"* Every
screen that shows a location offers **Gaia** and **Maps** side by side: the
dock detail, the case page, the hub sheet, and the case view on both phone
apps (`NelosWindow.jsx`, `NelosCase.jsx`), which had not been showing the
location at all. `gaiaHref` is the rule, in the same four files as
`parseLatLng`.

- **TWO DOORS, NEVER ONE.** On a phone the link is the app's own
  (`gaiagps://map?lat=…&lng=…&z=17`), which does NOTHING where Gaia GPS is
  not installed, so Maps is never replaced by it.
- **On a desk it is the Gaia web map**, whose address is zoom / LONGITUDE /
  latitude. The order is the thing to get wrong.
- **No `target` on the app link**: opened in a new tab it leaves an empty
  tab behind.
- **It CENTRES the map and drops no waypoint**, the link having no word for
  one. **Neither link could be tried against a real Gaia install from
  here**, so the first press on a phone is the proof.

**THE COORDINATE ITSELF IS THE GAIA LINK NOW**, which the office asked for
next: *"i click the location (the latitude, longtitude) then it will
directly bring me to gaia"* with a marked location. Gaia documents no link
that drops a pin or runs its search, so the press also COPIES the
coordinate (best effort): pasted into Gaia search it becomes a Marked
Location. **And no buttons at all** — *"dont do it button. direct click
the location"*: the Gaia and Maps buttons came off every case view, so the
two numbers are the ONE door, to Gaia, on all five screens (`#c-loc-link`
on the case page, `.s-loc-gaia` on the hub sheet, `.nd-d-gaia` in the dock,
and the phone case views). The "two doors" rule above is what it replaced;
a phone without Gaia GPS gets nothing from the press, which the office
chose.

**AND THE LINK IS THE GAIA WEB MAP ON A PHONE TOO.** The app link
(`gaiagps://map?lat=…&lng=…`) only centred the map, with no pin, and Gaia
documents nothing better, so the office tapped ten candidates on an iPhone
and number 7 showed the Marked Location:
`https://www.gaiagps.com/map/?loc=17/<lng>/<lat>`. The phone hands that
address to the installed app. So `gaiaHref` is ONE link everywhere, in all
four copies, with no user-agent test. A phone with no Gaia opens the web map
instead of doing nothing. **And it is a link in the hub LIST ROW too**, not
only inside the opened case (*"direct click location from the outside"*):
`locLinkHtml` draws the Location value for both the row and the sheet.

`tests/a_case_can_carry_a_location.cjs` drives the real dock with a mocked
geolocation and runs all four parsers over the same inputs; **31 of its 43
checks fail on the previous code**, each by name.

### On the hub, the SYSTEM is chosen first and only then the Case Category

The office, Dec 2026: *"Nelos add new case, you must select the system
first, only come out the case category for selection."* On the hub drawer
(`nelos_dashboard.html`, Add New Case) the Case category step is not drawn
until a system is chosen under Assigned To (`syncProblemStep`); emptying
the system hides it again, and every open starts with no system. The list
is then what that system solves (`hubSolverOf` reads the system whether or
not it was picked by hand). An edit fills the system before the category
list, so an existing case keeps its category. The FC Portal and Admin
Portal raise forms and the dock are NOT changed: they ask the work first
and work the system out from it. `tests/nelos_new_case_asks_the_system_first.cjs`
(3 of 8 fail on the previous page). Nothing to run in the database.

## Planting Discrepancy is not an automatic case any more

Case Control listed it as raised by the system when a planting report did
not tally. Nothing had raised one (0 cases; only the retired
`legacy/operation_batch_detail.html` had the code), and the office asked
for it removed. `shared/RUN_ME_no_auto_planting_discrepancy.sql` clears its
`auto_condition` and retires the title; nothing is deleted, and Add on Case
Routing brings it back as an ordinary title. `migration_nelos_auto_conditions.sql`
no longer puts the condition back on a re-run.

## Seal checks open NO NELOS case, for now

The office, Dec 2026: *"seal auto 开 Case的逻辑先清除。之后有更好的方法再执行。"*
`shared/RUN_ME_seal_no_auto_case.sql` adds `seal_settings.nelos_cases`
(OFF) and `seal_raise_case` returns at once while it is off. Every seal
check still writes its `seal_problems` row, so Seal Manage still shows the
problem; only the case is not opened. The Seal title lost its
`auto_condition`, and `RUN_ME_seal_case_category.sql` no longer puts it
back. Absent reads as off, so re-running an older seal file cannot switch
it on. The guard is in all four copies of `seal_raise_case`. To turn it
back on: `UPDATE seal_settings SET nelos_cases = true WHERE id = 1`.

## Case Automate: each automatic title is Active or Inactive

*"Case automate那边能够不能够做一个Activate / inactivate, 只要关掉，这个Function就不会Works了"*.
Every title on Case Control, Case Automate carries a switch
(`nelos_categories.auto_on`, `shared/RUN_ME_nelos_auto_on_off.sql`), written at
once by `switchAuto` in `nelos/nelos_user_setting.html` (gated on the Case
Automate tick, asked again at the write). Absent is Active.

- **The DATABASE is the gate**: `a_nelos_auto_gate`, BEFORE INSERT on
  `nelos_cases`, named to fire first. A case under an Inactive automatic title
  raised by the system itself (`raised_by` ending `(system)`: the 2nd cull
  cases, the seal check) is quietly not written, so the work that raised it
  goes on. A case a person presses a button for (the Culling Calculator) is
  REFUSED with `NELOS_AUTO_OFF`, so the phone says it did not go.
- **Seal is back on Case Automate, Inactive**, and its row IS
  `seal_settings.nelos_cases`: `nelos_auto_seal_sync` writes the seal switch
  when the Seal row is flipped, so there is one answer.
- **A 2nd cull month switched off is skipped for good**: its
  `nops_2nd_cull_fc_case` row is written with no case, so switching back on
  opens the next month, not that one.
- **The FC Portal greys a switched-off culling button and says why**
  (`cullingSwitches.js`, failing open, last answer kept for no signal).
- Cases already opened are never touched.

## The lifecycle ring could never reach its last stop

The office, over batch 226: *"然后这个lifecycle status都不动"*. **Two faults
on one card, and the second is why the first was never obvious.**

**`updateTracker` IS ONLY EVER CALLED WITH 0, 1 OR 2.** Nothing anywhere
called it with 3, and the line where it would have said so read *"NOTE:
Ready for Sale (stage 3) will be triggered by the Audit module (future)"*.
So every batch ever transplanted has sat on MAIN NURSERY for good — the ring
was not slow, it had no last step.

**AND THE DATE UNDER IT WAS THE DAY SOMEBODY PRESSED SAVE.** The load path
read `data.created_at` while the SAVE beside it (`updateTracker(1)`, seven
thousand lines down) writes the day somebody KEYED on Tab 1 — so saving
showed one day and reloading showed another, and nothing on the card said
which. On 226 that is **02 Jan 2025 against 12 Jul 2026**, eighteen months,
so the card called a **23-month-old** batch five months old. Read off the
live ledger rather than reasoned about: **22 of the 61 batches** have a keyed
date that differs from the save day, and **nought** have no keyed date at
all. The Batch Record list and `processBatchLogic` have anchored on the keyed
date all along — *"SEEDS IN AND PLANTED ARE TWO DAYS"*, above — and this card
was the one that had not.

**WHAT LIGHTS THE LAST NODE IS THE COMPANY'S OWN RULE, READ AND NEVER
COPIED.** `shared_stock_analysis.js` already answers *is this ready to sell*
for the Stock Analysis Dashboard and for the boss's AI agent, in the office's
own sentence — **10 months old OR 1.5 m tall**. The page loads that file and
`_readyForSale` asks `readyDate`, `latestHeights` and `HEIGHT_CM` off it, so
the ring cannot come to disagree with the figure those two quote. A second
rule written here would be the fault this file keeps finding.

Five things in it, and three are rules this file already has:

- **THE LABEL MOVED WITH IT.** The node read **">1.5m / 12mo"** — a leftover
  from before the office said *"available stock must show 10 months and
  above"* — so the ring would have lit over a label saying it is not ready.
  It reads `>1.5m / 10mo`, and the test asserts the 12 is GONE as hard as it
  asserts the 10 is there.
- **THE HEIGHT IS ONE READ, BY BATCH.** `audit_height_records` carries a
  `batch` column, which is what makes a batch-level answer a plain read
  rather than the plot join `buildBatchHeight` needs. It is asked only once
  the batch has a transplant, so a Pre-Nursery batch asks nothing.
- **A HEIGHT THAT CANNOT BE READ LEAVES THE AGE HALF STANDING.** The ring is
  a PICTURE and not a gate, so a login that may not read the audit table, or
  a dropped line, must not take the card down — it has a try of its own. The
  worst that then happens is a tall young batch reading Main Nursery: the
  ring LAGGING the dashboard, never claiming more than it.
- **IT IS ASKED OF THE WHOLE BATCH, where `classify` asks per plot and
  batch.** The ring is one batch, so any plot of it at 1.5 m is ready; the
  dashboard sums the rows. Two readings of one rule, each right for its own
  unit.
- **WHAT IT MOVES: 33 of the 61 batches light up today**, 15 of them still
  carrying a plot balance.

**Nothing to run in the database.** `audit_height_records` has been there all
along and this module already reads it on the Inventory Map, and the page
carries every line of its own code inline, so there is no `?v=` to bump.

`tests/the_lifecycle_reaches_ready_for_sale.cjs` is 14 checks and **9 fail on
the previous page**, each by NAME — every reader is guarded, so a build with
no `_readyForSale` answers a sentence rather than taking the harness down.
**The 5 that pass on both are the controls**, and section 4 is what makes the
rest mean anything: a young batch nobody has measured, a batch never
transplanted however old, and a refused height read. Without them every check
above would pass just as green on a ring that is simply always on.

### AND THE TRACK WAS NOT SYMMETRIC, because the two sides were in two units

The office, over the same ring: *"超出received的线 和 超出ready for sales的线
不一样长"* — the stub of line sticking out past Received and the stub past
Ready for Sale are different lengths.

**THE ROW IS SYMMETRIC AND THE TRACK WAS NOT.** The four nodes are `flex: 1`
with a basis of nought, so they come out EQUAL at every width and the first
and last centres sit the same distance in from the two edges. The track over
them read `left-[10%]` against `right-[5.5rem] md:right-[6rem]` — **a
percentage on one side and a fixed length on the other** — so the two
diverged the moment the window was not the one it was eyeballed at.

**IT WAS MEASURED RATHER THAN REASONED ABOUT**, which is this file's own rule
for a layout, and the measurement is what showed it is worse than the office
reported:

| | | |
|---|---|---|
| **1400px** | left 40.4 | right 34.0 |
| **1024px** | left 39.5 | right 29.5 |
| **820px** | left 34.4 | right **4.0** |
| **700px** | left 31.4 | right **−3.0** |

**A NEGATIVE RIGHT STUB IS THE TRACK ENDING BEFORE THE LAST NODE'S CENTRE**,
so under about 840px the line visibly detached from the Ready for Sale circle
— a fault nobody had reported, on the half of the ring the office was not
pointing at.

**Measuring it needed the REAL Tailwind**, which the harness serves as an
empty body because the CDN is unreachable from here. It was built locally out
of the page itself with `node_modules/.bin/tailwindcss` from the phone
repository — **the same 3.4.19 the CDN ships** — so what was measured is the
page's own stylesheet and not a hand-written stand-in of it. That is a
throwaway step and nothing of it is committed; see below for what is.

**The fix is one value on both sides** (`left-[10%] right-[10%]`), and it
costs nothing: the LEFT stub, which the office was happy with, is unchanged
to the tenth of a pixel at every width, and the right one comes up to meet
it. 0.0 difference at 1400, 1200, 1024, 820 and 700.

**AND `w-32 md:w-36` ON THE LAST NODE WAS DEAD**, which the same measurement
proved (212/212/212/212 at 1400px, 122 each at 700): a flex basis of nought
ignores width. It is gone — and it is **what the old comment there worked its
arithmetic from**, claiming *"the line stops at the centre of the Ready for
Sale icon … so it never runs past it"* over a track that ran 34px past it.
A comment asserting a rule the code does not have, the trap this file keeps
meeting.

**Section 7 of the test is a SOURCE check and says so in its own words**, with
the measured figures written into it: there is no Tailwind in that harness, so
the track is not positioned and there is nothing to measure. It holds the
three things the symmetry rests on — one left offset, a right offset that is
the same value in the same unit, and four node containers drawn alike over a
`flex: 1` — and **2 of its 4 checks fail on the previous markup**, printing
`["5.5rem","md:6rem"]` against `["10%"]`.

**Nothing to run in the database**, and no `?v=` to bump: the page carries
every line of its own code inline and already has the three no-cache metas.

## The 2nd cull case lists work that is NOT done, and a date cannot know

From the 7th, one Nelos case per nursery names the plots and batches due
their 2nd cull, and when all three are Resolved or Closed the database opens
the drone case by itself (`shared/RUN_ME_2nd_cull_fc_cases.sql`). The due
rule is a DATE — the fourth month after a batch was first transplanted into
a plot — and the office found what a date cannot know: *"U13 虽然schedule上
是12月的2nd cull, 但实际上我11月已经提早做了, 你看日期 我是填11月12日 … 所以
当你开case的时候 加一个条件 如果该月的list里面有batch in a plot 已经verify了
就要remove"*.

**THE RECORD IS ASKED, at the moment the case is opened.** A batch in a plot
carrying a `2nd_Culling` row is work that is DONE, and the case is a list of
work that is not. December's own fifteen rows bear the shape out: U13's 256
was culled on **12 Nov**, before the case opened on the 7th; the other nine
were culled on the **14th**, which is the FC answering the case. Only the
first should ever have been left off.

**IT IS THE SAME TEST THE LIST BESIDE IT CALLS "VERIFIED"**, which is the
test on the office's own screen when they say 已经verify了 — `r.logged`, a
`2nd_Culling` row for that batch and plot. Reading the `Row_Verification`
sign-off instead would put back a plot whose figure is saved and whose
verification write failed, which `saveCull2Row` warns about in a toast: that
is somebody walking a plot for work already recorded. Checked against the
live ledger before choosing, and the two have never differed — every one of
the fifteen reads 1 and 1, or 0 and 0.

**THE UNIT IS THE OFFICE'S OWN WORDS, "batch in a plot".** A plot with one
batch culled and one not keeps its row, carrying only the batch still owed.
A nursery left with nothing falls into the path that already existed for a
nursery with nothing due: the row is written with no case, so the month is
still whole and the drone trigger still fires.

**IT IS FILTERED IN THE CASE OPENER, NEVER IN `c2DueFor`.** That function is
shared with the office's own 2nd cull LIST, which must go on showing a done
plot — read-only and marked Verified — because *"some plots are done early
(B4 259) and the office must be able to see at a glance that they are
filled"*, which that file has said since it was written. The control in the
test is exactly this: it comes off the CASE and stays on the LIST.

**A READ THAT FAILED OPENS NOTHING, and that is the one place this does not
fail open.** The case opens ONCE a month and `nops_2nd_cull_open_fc` returns
early ever after, so a list that could not be checked is a list that is wrong
for the month with no way back. Throwing leaves the month unopened; the
five-minute sweep and the next page load ask again.

**BOTH WRITERS NEEDED IT.** The office page and the FC Portal both call
`nops_2nd_cull_open_fc`, and whichever runs first is the one that stands —
`secondCull.js` already says so in its own words. The phone's half is
`culledKeys` / `withoutCulled` there, pure, and `SecondCullCard.jsx` reads
the rows. **It reads EVERY 2nd cull row rather than scoping by an `in` on the
due batches**: the key rule is `batchKey`/`plotKey`, so a scoped read matches
the column only while every `batch_name` happens to be plain alphanumeric —
true of all 658 transplant and cull rows today, and luck rather than a rule.
It is one cull per batch per plot, about fifteen a month, and the read is
paged. The office page scopes by batch because its own key does not
normalise, so it is internally consistent; the two sides are checked against
each other by nothing but these notes, as always.

**Nothing to run in the database**, and nothing to repair for December:
NLS-0316 is already **resolved**, so the flight has happened and rewriting a
settled case would be rewriting history. The rule takes effect from January.

`tests/second_cull_opens_a_case_per_nursery.cjs` is 21 checks and **4 fail on
the previous page**; `Barcode_Counter/tests/second_cull_shows_from_the_7th
.cjs` is 24 and **10 fail**, each by NAME, every reader guarded. The first
file's two CONTROLS pass on both builds, which is what they are for.

### THE STRIP IS ABOUT THE MONTH ON THE STEPPER, and a step changes the ROWS

Two sentences about the same screen — To Check List → 2nd Cull on
`operation_batch_record.html` — and the second arrived as a video of the
office pressing ›.

> *"我如果换Jan 2027 上面也要换 然后写 not yet complete"*
>
> *"不要按下一个就跳"*, then *"只需要底下data变就好 不需要整个页面重新
> loading"*

**THE STRIP READ `sc2Month(now)` AND THE LIST READ THE STEPPER**, so it said
**2ND CULL · DECEMBER 2026 · COMPLETED** over a January list: December's
answer under January's label, which is the fault this file keeps finding.
The month, the CASES and the status all follow `cull2Month` now, and a month
already read is not read again (`sc2Cache`).

**THE PILL IS ALWAYS DRAWN AND IT HAS THREE ANSWERS**, which is why *not yet
complete* could not simply be the other half of a boolean: **a month with
NOTHING DUE has nothing to complete**, and telling the office it is not yet
complete sends them looking for work that does not exist. While the list is
being read it says NOTHING rather than carrying the month before's answer
over — the pill flickering between Completed and the drone case on every
press is half of what they filmed — and its slot keeps its height so the
strip cannot move under the press. Completed still drops the case cells, as
on the screen they approved; the other two keep them.

**AND THE PAGE JUMPED BECAUSE FIFTEEN ROWS BECAME ONE.** The loading row
replaced the list, the document lost several hundred pixels, the browser
clamped the scroll and the view went to the top of the page; the rows then
landed, the page grew back, and the table was below the fold again.
**Measured on the previous build: 3,053px to 2,264px, and the scroll with
it, 2,353 to 1,564.** A height reserved on the loading row was built first
and then taken back out — the office's second sentence is a better rule than
holding a space: **the rows ON SCREEN ARE KEPT** until the new month's land,
so nothing is removed and there is no height to reserve.

**WHAT THAT COSTS, and the dim is what pays it:** for a moment the rows are
the month before's while the stepper already reads the new one. They are
dimmed, `pointer-events:none`, and the bar beside the › says which month is
being read — said where the press happened, not in the table, because the
table is the thing that must not move. Said only once the read is SLOW
enough to be worth saying (`C2_SLOW_MS`, 180ms), or every press would blink.

**THE LEDGER IS READ ONCE, NOT ONCE A MONTH, and that is what makes the dim
rare.** Every step read the WHOLE transplant ledger again (paged, a thousand
rows at a time) and then read **the same rows a second time** for their
quantity and breed — the same answer every month, and the seconds the office
was watching. `c2TransplantRows` reads it once with the columns both passes
need and the second read is gone; the five-minute sweep drops it, which is
what bounds how stale a step's answer can be. The month's own `2nd_Culling`
rows are still read fresh every time, because that is the read a save on
this very screen changes. **Six steps went from 15 ledger reads to 1.**

**Nothing to run in the database**, and no `?v=` to bump: the page carries
every line of its own code inline, so the PAGE is the deploy, and it still
has no no-cache metas — the exposure that section already names.

`tests/the_2nd_cull_month_step_changes_the_rows.cjs` is 31 checks and **23
fail on the previous build**, each by NAME: every reader is guarded, so a
build with no `#sc2-status` answers a sentence rather than taking the file
down. **Section 1 is the CONTROL** — December must still read Completed, or
a strip that simply said *not yet complete* about everything would pass the
rest. Three things it had to learn: `cull2Loading` is a script-scope `let`
and so is **not on `window`**, where reading it answers `undefined` and the
control passes for the wrong reason; the batch list makes its own read of
the same three transplant types, so the 2nd cull's is told apart by the
COLUMNS it asks for; and `nops_2nd_cull_status` is asked for December by
`sc2OpenCases` as well, which is about today and not about the stepper, so
the cache is asked of **January**, the month visited twice.

#### AND THE TAB BAR DOES NOT MOVE EITHER: 全部换tab会出现跳的地方

The office took the month step and asked for the rest of it: *"可以了 请apply
去全部换tab会出现跳的地方 现在2nd cull切换月份不跳了 但是其他的例如说 2nd cull
切换 batches to check 或 to check list 切换 to do list 都还是跳"*.

**THE FIX ABOVE WAS ABOUT THE *DURING*, AND THIS IS ABOUT THE *AFTER* — one
cause, and MEASURING is what told the two symptoms apart.** Every tab draws a
different number of rows into the same table, so the page changes height under
a scroll position that was fine a moment ago, and the browser then does one of
two opposite things. Driven on the shipped page, parked where the office's own
crop is (the tab bar 40px down the window):

| | |
|---|---|
| **the new tab is SHORTER** | the document cannot hold the scroll any more and the browser **CLAMPS** it. To Check → To Do, 15 rows to 3: the page lost 804px and the tab bar moved **149px**. |
| **the new tab is TALLER** | Chrome's **scroll anchoring** picks a node BELOW the table and scrolls to keep THAT still, which moves everything above it. To Do → Active: **147px** the other way. |

**NEITHER IS THE LIST BEING WRONG**, which is why no amount of reading the
render would have found it: the rows are right both times. What is wrong is
that **the thing somebody just pressed walks off under their finger.** So the
rule is the plainest one there is — `keepTabsStill(fn)` measures `#list-tabs`
before the switch and puts the scroll back after it.

**AND THE RESTORE ALONE IS HALF A FIX, which is the part that cannot be
skipped.** It cures the anchoring direction and does nothing whatever about
the clamp: a three-row tab has nowhere to put the scroll, so the page must not
be allowed to shrink in the first place. `sizeListFrame()` gives `#ledger-frame`
a `min-height` that reaches the **foot of the window**, measured from the gap
between the tab bar and the frame — which is what the sub-bar and the 2nd cull
panel change, so it is measured on every switch and never written down. It is
set BEFORE the scroll is put back, in that order, or there is nothing to put it
back into.

Six things in it, and four are rules this file already has:

- **IT IS NOT A SCROLL TO THE TOP, and that was the other candidate.** A tab
  switch is a new question, so landing at the top of the new list is
  defensible — and it would have been the screen deciding for them. From where
  the office actually works, with the tab bar parked near the top, *nothing
  moves* and *go to the top* are the same thing, and only one of them is also
  right when they are further down.
- **A FULL PAGE IS NOT PADDED.** The floor only bites on a list shorter than a
  windowful, which is exactly where the jump comes from — so the 2nd cull
  screen the office had just approved reads precisely as it did.
- **THE MONTH STEP IS THE SECOND PLACE IT HAPPENS**, and it is anchored inside
  `loadCull2Month`'s `finally` rather than at the press: the read takes a
  moment, the rows on screen are the month before's, and **a scroll somebody
  made while waiting is theirs.** The office would have met this the day a
  month with fifteen rows was stepped to one with three.
- **PAGINATION IS DELIBERATELY NOT IN IT.** `changeLedgerPage` already calls
  `scrollIntoView` with a comment saying why — *so the user sees the new page
  from the top* — which is somebody's decision and not this fault.
- **WHAT IT COSTS, named rather than buried: scrolled DEEP into a long list, a
  three-row tab still moves.** It has nowhere to be at that depth. It now
  lands with the tab bar **at the top of the window** — the new list read from
  its start — instead of at 187px, wherever the clamp happened to fall. A
  predictable place rather than an arbitrary one.
- **`switchListTab` SPLIT IN TWO** so the guard wraps the whole body:
  `switchListTab` is the gate that refuses a tab somebody may not open, and
  `_switchListTab` is the work. The refusals stay OUTSIDE the wrap, since
  rewriting `tabName` moves nothing on screen.

**Nothing to run in the database**, and no `?v=` to bump: the page carries
every line of its own code inline.

`tests/a_tab_switch_does_not_move_the_page.cjs` is 29 checks and **14 fail on
the build the office is on**, the two headline ones in their own words —
*2nd Cull → Batches to check* at 147px and *To Check List → To Do List* at
−147px. **Section 1 is the CONTROL**: each tab must still draw its own rows
and its own columns, or a page that drew nothing would pass the whole file.

**ITS FIXTURE TOOK THREE GOES, and that is the lesson in it: every pair the
office named has to differ in length IN THE DIRECTION THEY PRESS.** The first
draft gave 2nd Cull and To Check fifteen rows each, so their own first example
came back **0px on the unfixed page** and proved nothing; the second gave 2nd
Cull six, which GROWS into To Check and does not clamp. It is a full page
against three now — the shape their data has, since about fifteen plots are
due a 2nd cull in a month and only a report nobody has signed is waiting to be
checked. **To make To Check short, EVERY one of its six stages has to be
signed** and not merely `seeds_in`: a batch with a transplant row has its
transplanting stage filled too, and one unsigned stage keeps the batch on the
list.

## Seal Manage reads the scan split in ONE request

Seal used shows how each seal went out (scanned, keyed by hand, not
scanned). `loadUsedScans` worked that out by paging EVERY scan row of every
DO, about 37,000 rows, 1,000 a request, one request after another, on a
column with no index: that was the slow load the office saw every time.
`seal_used_runs()` (`shared/RUN_ME_seal_used_runs.sql`) answers it in one
request, grouped into runs (a DO, first and last seal, keyed or not), about
1,100 rows in 120 ms, and `usedSplit` adds up the overlap. The DO dates and
the split are asked at the same time. A database without the function falls
back to the old path, with no setup banner, so nothing breaks before the
SQL is run. The index on `fcportal_scan_records.do_number` is in the same
file. `tests/seal_dashboard.cjs` holds both paths.

### A consent with no allocation is on no tab of Seal Manage

DO-2FD8C501 was in the database, scanned, and missing from Seal Manage:
its consent carried seals and had NO row in `seal_allocations`, which is
what `seal_segments` builds every list from. Four consents were like that,
all test orders (2FD8C5, EA-DFF001, 539046, ABWST0). The trigger is on and
correct and nothing records why the rows went, most likely a hand clean-up
of test data. `shared/RUN_ME_rebuild_missing_seal_allocations.sql` sweeps
every such consent and sets its ranges to empty and back, so the trigger
writes the allocation the ordinary way (run 16 Dec 2026). A clash it finds
is a seal problem like any other, below 050001 it is dropped.

### Every seal really scanned is on a list, consent or no consent

*"search order name or seal number but it doesn't appear even it really been
scanned"*. `seal_segments` built every list from `seal_allocations`, so a scan
was shown only inside the range its consent names. The sweep found **5,237
seals on 63 orders** (scanned Aug to Nov 2026) whose consent has `seal_ranges`
NULL (signed before seals were keyed on the consent), plus 14 scans outside
their consent range: on no tab, and no search found them.

`shared/RUN_ME_every_scanned_seal_is_listed.sql`:
- **`seal_segments` lists such a scan on its own row, `allocation_id` NULL**,
  collected when the scan carries a DO, scanned when not. Customer and consent
  are the latest consent of that AL (else its allocation). Six-digit numbers
  only: more than 999999 is a product barcode, not a seal.
- **`seal_find_missed` skips those rows**, so they never make a false gap.
- **A scan of that kind with no DO is linked to the first DO of its AL issued
  at or after the scan** (cancelled ones skipped; median 24 minutes later).
  An AL with no DO is left alone and stays Seal with Customer.
- The page offers no Edit, Delete or Key DO on such a row (`onNoConsent`,
  `allocation_id === null`), because those work through the consent; it reads
  *Not on consent*. `seal_segments` is still word for word in
  `RUN_ME_seal_management.sql` and `RUN_ME_seal_missed_scan.sql`.

## The seal case title is Check Seal

The office asked for it on Case Automate: the title reads **Check Seal**, not
Seal. `shared/RUN_ME_seal_title_is_check_seal.sql` renames the
`nelos_categories` row (same id, system, condition and switch), refiles the
cases under the old name, and makes `seal_raise_case` write Check Seal.
`nelos_auto_seal_sync` and `seal_nelos_cases` accept BOTH names, and every
older seal SQL file was changed the same way, so re-running one cannot put
the old name back. A case carries its category by value: a fifth copy of the
name anywhere must be changed with the rest.

## A category nothing raises is a feature somebody stopped halfway

Automate Cases lists exactly the `nelos_categories` rows carrying an
`auto_condition`. The office asked why **"From Culling Calculator - Request
HQ Verification"** was not on it, and the answer was that at that moment
**nothing raised it**: the category and its route to HQ Operation had been in
the database since `RUN_ME_culling_inang.sql` was run, the table that rule
needs was created with them, and the code had never been written. One case
had ever been filed under it, by hand, from the hub. The phone has the rule
now — see below — and the row carries what raises it.

`shared/CHECK_which_cases_the_system_raises.sql` is what answers this in one
paste — every title, which system raises it, by hand or by itself, where its
rule sends it, and how many cases carry that exact wording. **Run it before
adding a condition to anything**: a condition on a title nothing raises puts
a promise on that page the system does not keep, which is the same fault one
level along.

It found a second one in the same run. The **Seal** title read `(no system)`
— `RUN_ME_seal_management.sql` inserted it with neither a `module_key` nor an
`auto_condition`, so the busiest automatic title in the database was on
neither screen: both raise forms scope the Work list on the module, and
Automate Cases needs the condition. `seal_raise_case()` opens a case by
itself on six conditions. `RUN_ME_seal_case_category.sql` repairs it and that
file now sets both. **Where a seal case goes still needs no rule** — the
function names the queue on the case itself, so `nelos_route_case()` steps
aside, and the blank in the routing column is correct.

### Still over the limit after a SECOND selection is HQ, not the auditor again

The phone had already learned it by the time the condition went on the row,
and the shape of it is in `Barcode_Counter/src/modules/palms/cullingInang.js`
and `cullingActions.js`. Worth knowing from this side, because the SQL is
what makes any of it work:

**The round is a fact about the GROUND, not about the phone.** The second
round is usually keyed by somebody else, often on a different phone, so no
phone can answer how many a block has had. It is a row per block of ground in
`fcportal_culling_inang` — `attempt` is the round, one row updated each round
rather than one per round, because the figure that matters is the one standing
now. `shared/RUN_ME_culling_inang.sql` is the table and the route, and
**without its unique index on (plot, batch) every save after the first round
is a refused insert**, the upsert naming those two columns as its conflict
target.

Four things in the rule, each the shape of a way it goes quietly wrong:

- **HQ is NOT a band, so it is kept out of `CULLING_ACTIONS`.** The other two
  answers are decided by where the figure lands; this one is decided by how
  many times the plot has been round the loop. `HQ_ACTION` stands on its own
  and the screen offers it as its own button.
- **A figure loaded off the last round is not a new selection.** `sent_qty`
  records what the figure was WHEN THE LAST ROUND WENT, beside the live one —
  so still over with the SAME number is somebody looking at it again, and
  still over with a different one is a second selection. Compared against the
  live saved figure instead it would answer no every time, because the draft
  is written as it is keyed, and the HQ button would never light.
- **A DRAFT IS NOT A ROUND.** Every keystroke settles into the same row
  within the second, so a walk is not lost to a flat battery — and that write
  deliberately leaves `attempt` and `sent_qty` alone. Counting a draft as a
  round would light the HQ button over a number nobody has sent anywhere.
- **The clear only ever runs against a SERVER list.** A plot leaves the
  calculator when its collecting status closes, and its selection goes with
  it or next season starts at round two. Pruned against the list a phone
  serves with no signal it would wipe the selections of every plot opened
  since — the same rule `closeCollectingStatus` follows for the same reason.

**The category is spelled in three places** — the `nelos_categories` row, the
`nelos_routes` rule, and `cullingActions.js` — because a case carries its
category BY VALUE and the routing matches on that string. One letter out and
every HQ verification falls back to the Field Conductor who raised it.

`shared/RUN_ME_culling_hq_is_automatic.sql` is the condition, with the table
and the route re-asserted so it stands on its own, and it **seeds no
selection**: a round nobody counted is not a round, so every block starts
where it stands and the first to be counted twice after it is the first that
can reach HQ. `Barcode_Counter/tests/the_plot_decides_not_one_batch.cjs` holds
the phone half.

**And this was built twice, in two sessions, on the same afternoon.** The
second copy was thinner — one button changing wording instead of three, the
selection written only when the button was pressed, the round read as a
single number with no way to tell a second look from a second selection — and
it was dropped rather than merged beside the first. Two copies of one rule is
the fault this file has a heading about. What was genuinely missing was on the
office side and is above: the condition on the row.

## 4.4 kg on the office screen and 4,4 kg on the phone

The office read a dose off their own schedule and the Field Conductor read
the same dose off his phone, in the same week, and the two did not match.
Nothing was wrong with the arithmetic — `weekUsage` on the phone and
`calcMaxChem` in the office agree to the millilitre, which is why that file
is written twice and says so.

**`n.toLocaleString()` with no locale reads the DEVICE's.** On a desk in the
office that is English; on a handset set to a language that writes decimals
with a comma it is 4,4. So the figure was correct and the separator was the
reader's, and there is nothing on either screen that could say so.

**A dose is the harmless end of it, and that is the part worth keeping.**
The separator swaps BOTH ways: on that same phone a plot of 6,515 seedlings
prints **6.515**, which somebody running down a column reads as six and a
half. Every figure in the phone app went through that call — 51 of them.
The dose was simply the one with a decimal in it, so it was the only one
anybody could see was wrong.

So the pin is **`en-MY`**, in both repositories and under the same name,
because one rule in two repositories under two spellings is the drift this
file keeps finding. It was already the spelling `moneyFig` uses on the
salary claim — the one figure in this system that was always written
deliberately.

- **The phone has ONE formatter**, `src/lib/numberText.js`, and nothing else
  formats a figure: `numText(n, opts)`, with a value that is not a finite
  number coming back EMPTY rather than as `NaN`, because "NaN kg" on a dose
  line reads as an amount.
- **A DATE IS NOT A FIGURE** and must not be swept with them. A timestamp in
  a console table, or the Sync pill's "last synced", SHOULD read in the
  language of whoever is looking at it. The seven of those are deliberately
  left on the device locale, and the test asserts they are still there —
  a sweep that takes the dates with it is the easy way to do this wrong, and
  the first attempt here did exactly that (`new numText(Date(x), loc)`,
  which does not even parse).
- **Four office formatters carried the same fault**: `fmtUsage` and the
  fertiliser kg line in `plot_maintenance_script.js` (the dose itself),
  `fmtMoney` in `operation_reports.html` and `capFmt` in
  `npayroll_script.js`. Money was already safe, `moneyFig` having named its
  locale from the start.

**The office side is only half swept**, and the half that is left is the
bare integers: **584 `toLocaleString()` calls** across the office pages that
still read the machine's locale. They have never bitten, because the office
machines are English — but every one of them prints a plot of 6,515 as
6.515 on a phone, and these pages are opened on phones. That is its own
sweep and it is owed.

`Barcode_Counter/tests/a_figure_reads_the_same_on_every_phone.cjs` holds the
phone half, reading the SHIPPED files so a file added later is in the check
without anybody listing it: no figure left on the device locale, no second
pin anywhere, every caller importing the one formatter, and the dates
untouched. On the previous code it names all 51 sites.

## Others is a column on the Team Board, and a section is THREE files

The office asked for a column on the Worker System board for the people who
work for the company rather than at a nursery. A column is a SECTION, and a
section is not one thing in one file:

| | |
|---|---|
| `scan/scan_workers.html` | draws the column |
| `scan/scan_system_setting.html` | the Location card offers it |
| `npayroll/npayroll_script.js` | decides whether work is done there |

Two of those had their own copy of what a section is, and the copies are
the whole of what made this more than one line.

**The Location card kept the word UNE written down separately.** Both
screens get the nurseries from `operation_nurseries`; what is left is the
sections that are NOT nurseries, which the table will never hand over, so
each screen added its own. A section added to the board alone would have
drawn a column that the card reported as **"Not in a location"** — set up
on one screen and a fault on the next. `OFF_NURSERY` in
`shared/shared_worker_locations.js` is that list now, and both read it.

**And the payroll asked "is this location not the estate".** That was
right for exactly as long as the estate was the only place in the company
with no plots in it. This column is the second, and on that test the office
staff arrive as a nursery to be sprayed: a maintenance sheet, a column of
plots and a claim. A location carries **`maint: true/false`** now and
`isMaintSection()` asks the flag, so a third non-field location added next
year does not quietly become a nursery. Section 4 of the test drives the
old rule beside the new one, because a flag-versus-name argument is only
settled by what it actually moves.

Three smaller things:

- **A code in NO location still answers NO** to `isMaintSection`, which is
  what the payroll has always done and is deliberately kept: the claim
  offers a nursery to be ticked and signed, and one nothing can place is a
  sheet nobody can reconcile. It shows on the Location card under "Not in a
  location", where somebody can see it. The first version of the shared
  helper answered YES there and would have moved a claim nobody asked to
  move.
- **Others comes last**, after the nurseries and the estate — the board
  reads left to right from the seedlings outwards.
- **It is called OTHERS and not ADMIN**, and the rename is the rule, not a
  wording preference: the day the board grew a row per role, Admin became a
  JOB, and a place cannot wear the same word. See the section above.
- **It arrives as a LOCATION, not through the fallback.** `boardColumns()`
  gives any unrecognised section a column of its own, which would have
  drawn the heading too — but that fallback is a safety net for a nursery
  read that went wrong, and leaning on it for a section the company decided
  to have is how the board and the card come to disagree again. The test
  asserts the column count matches the locations.

**The shared file was loaded with no `?v=` on all four pages**, and two of
them had no no-cache metas either — so this change lived entirely in a file
every browser was entitled to keep. Both are fixed; one hard reload per
machine picks up the metas, and after that those pages stay fresh.

`tests/others_is_a_column_and_not_a_nursery.cjs` holds all of it and ends by
driving the REAL board in a REAL browser with somebody filed under OTHERS —
a column that is right in `boardColumns()` and missing on the board is the
exact shape this file exists to catch. Its band check compares the headings
as WRITTEN, because they are uppercased in CSS and `innerText` hands back
what the stylesheet did.

## A loading DO belongs to the GANG that carried it, not to the plot

`worked_by_by_nursery` is keyed by the GANG. A UNN 1 gang loading off a
UNN 2 plot is ticked under UNN1, and the sheet and the claim used to ask
only the plot nursery, so such a DO sat on the UNN 2 sheet with nobody
ticked and was paid to nobody (Oct 2026: DO-NPGCE401 400, DO-0HVUL302 300).
`MJMMaintPlots.doLoaderQty` is the rule, read by the Loading Seedlings sheet
and the claim: the plot nursery gang if ticked, else the gangs that are,
divided so a line is never paid twice.

**The office chose the consequence:** a nursery total is what its GANG
loaded, so October reads UNN1 10,400 / UNN2 11,341 where their own payroll
PDF (which files by plot) reads 9,700 / 12,041. Same 21,741, same pay per
person. Do not "fix" the totals back to the plot without asking.
`tests/a_do_is_paid_to_the_gang_that_loaded_it.cjs`.
**And the plot's OWN gang does not keep a line others were ticked on
beside it** (Dec 2026, DO-HJBX2401: 1,200 off N17, 6 UNN 2 and 5 BNN ticked,
read 200 a head to UNN 2 and nought to BNN; the office: capacity per worker
was wrong). Every gang ticked on a DO shares each line by headcount, so it is
1,200 / 11 = 109.09 each, on the sheet and the claim. A DO with only its own
gang ticked moves nothing. `doLoaderQty`, and
`tests/a_do_is_paid_to_the_gang_that_loaded_it.cjs` section 2.
**`tests/every_ticked_loader_gets_the_same_share.cjs` is the guard** (*"make sure no error like this in
future"*): 400 made-up DOs (1 to 5 lines, any plots, any gangs and headcounts) through all three readers,
doLoaderQty, the sheet (`loadingSeedlingsRows` + `_loadingShare`) and the claim (`loadingCapSplit`),
asserting every ticked worker gets DO / headcount, the shares add to the DO and nobody unticked is paid.
It asks what a DO must come to, not what one rule gives; `PREV=<old shared_maint_plots.js>` shows the
old rule failing on 117 of them. Run it after any change to loading pay.
**A VERIFIED claim does not move, and says when Operation has** (*"不应该直接更改我已经lock的Data"*).
Verify stores `maintSnapshotOf(g, ym)`: the pay snapshot plus the Loading Seedlings split per nursery
(`loadSplit`), so the cards, the nursery columns and Not claimed read off the verification too (they
were live). `maintDrift` compares the live data with it once the batch ledger is in, and
`renderDriftNotice` puts ONE amber line under the Work Maintenance and Loading Seedlings strips
(*make it simple*): how many figures moved, the list on its hover only, with **Re-verify** (`reverifyMaint`: Unlock + Verify in one press, needs both
ticks). Nothing is written by the notice. A snapshot from before `loadSplit` keeps the split live.
`tests/a_verified_claim_says_when_operation_changed.cjs`; nothing to run in the database.
**EVERY PAYROLL RECORD HOLDS WHAT WAS SIGNED** (*"Nursery Reporting System 里面都需要有这个 … 全部的payroll Record"*).
Seed Planting, Transplanting, the Operation Payroll Summary and the Loading Seedlings Incentive store a
snapshot at Verify (`sheetSnapshotOf`) and draw from it while verified: Seed Planting keeps its records
and rates (`seedPlantView`), Transplanting its records with each row's rate stamped as `_rate`
(`withFrozenTranspl` swaps them in for the render and the PDF), the Summary its own rows
(`monthlyView`). `snapshot.pay` (who is paid what) is compared with the live figures once they are in
(`sheetLiveReady`, `sheetDrift`), and the same amber box with **Re-verify** (`reverifySheet`) appears
under the sheet's strip. A Transplanting snapshot is worked out AS IF verified (`_tpAssume`), because
verifying is what agrees a held row. Culling Monitoring and added jobs on Transplanting still read
live (each has its own Checked freeze). A verification from before this carries no snapshot and reads
live as it did. `tests/every_payroll_record_holds_what_was_signed.cjs`; nothing to run in the database.

**MONTHLY PAYROLL IS NOW THE OPERATION PAYROLL SUMMARY** (the key stays `monthly`): every active worker,
a column for every Payroll Record (Work Maintenance, Seed Planting, Soil Filling to Hyplug,
Transplanting, Culling Monitoring, Loading Seedlings, Loading Seedlings Incentive, and each added job by
its own name; `SUMMARY_COLS`, `monthlyRows(sec, { summary: true })` into `cols` / `all`). Laid out as
the office asked "what reads clearest": a **By nursery** overview, then ONE TABLE PER NURSERY carrying
only the columns that nursery has money in, so an incentive column shows only where somebody earns one.
The PDF is the same shape, landscape. `maint` / `transpl` / `seedling` on each row keep their old
meaning for the Dashboard trend, which cannot read the Pre Nursery or the incentive for other months.
**It is now just PAYROLL SUMMARY, and it has NO VERIFY** (*"这个Summary是link上面Payroll Record的"*):
`monthly` left `LOCK_SHEETS`, the strip, the Approval row and the PDF's verified line; `monthlyView` is
always live, each figure frozen only where its own Payroll Record is signed. A verification saved under
`monthly` before is read by nothing. Each part (MJM Nursery, the overview, then one per section) is titled OUTSIDE its
table and opens and closes on that title (`summarySecHtml`, `_sumShut`, per page load). The sections
follow the Worker System (`summarySectionRank` / `summarySectionName` off shared_worker_locations.js):
Pre Nursery — PN, Main Nursery — BNN / UNN1 / UNN2, Estate — UNE, Others. A heading is two lines
(`summaryHeadHtml`): an added job is its name over its DESCRIPTION, any other split at its middle.
**Every part is 18px under the one above it**, Pre Nursery included: the 4px first-on-page rule is `#monthly-overview > .sum-sec:first-child`, since a plain `.sum-sec:first-child` also caught the first GROUP. The test measures every gap.
**The PDF is the same shape** (`_downloadMonthlyPDF`): each part's title is
drawn ABOVE its table with its workers and money to the right, the overview
is headed Section, and every heading is the screen's own lines
(`summaryHeadLines`, which `summaryHeadHtml` also reads; `pdfCell` takes an
array of lines, and `sub` sets the description smaller and plain).
**A name is looked up through `workerByName`**, which prefers the ACTIVE row
with a section: Muhamad Azhar has a second register row, a signup the office
rejected (inactive, no section), and whichever row came last used to win, so
his money sat under "No section" on the summary.

**A line loaded by several OTHER gangs is divided by HEADCOUNT**, not equally
between the gangs (the office: *"100 / 83.33 ... 是不对的算法"*): 1,000 loaded
by 5 BNN and 6 UNN 2 workers is 1,000 / 11 = 90.91 each, on the sheet and on
the claim. Where the plot's own gang is ticked it still keeps the line.

**Each nursery capacity column (BNN / UNN 1 / UNN 2) carries a − / +**,
the Total none (*"calibrate at BNN / UNN1 / UNN2 capacity column"*).
`loadColStep` moves TWO rows of `mjmnpayroll_earn_adjustments`: `cap:<job>`,
the worker total the Work Maintenance stepper writes (so pay and that claim
follow), and `capcol:<job>:<nursery>`, which column the hundredth sits in
(`capColDelta`). A total calibration with no column still lands in the
worker own nursery. Nothing to run in the database.

**The payroll's Loading Seedlings claim is ONE sheet for the three
nurseries** (the office: *"不要分Nursery，No 后就有一个Location"*): No. /
Location / Worker, a capacity column per nursery, one Total (RM). Location is
the worker's own nursery, whose Work Maintenance claim pays them and whose
verification and adjustments the row is filed under (`withMaintScope`,
`lockAllowsAt`). The capacity is shown under the nursery the DO's PLOT is in
(`loadingCapSplit`, the same doLoaderQty arithmetic the pay uses); a
calibration has no plot and sits in the worker's own column, so the columns
add up to what is paid. `loadingClaimData` feeds the screen AND the PDF. No
money moved, and verification is still per nursery on Work Maintenance.
The upper cards are **BNN, UNN 1, UNN 2 and Total** (`renderLoadingGlance(D)`;
a nursery card is what its gang loaded, its Work Maintenance figure). The sheet
has **ONE Verify & lock and ONE Unlock** (`renderLoadingVerifyLine`,
`verifyLoadingAll`, `unverifyLoadingAll`): Verify locks every nursery still
open under its 'maint' scope (so Work Maintenance for it too, which the confirm
says), Unlock takes back every one verified. The headings are `Capacity` over
`(BNN)`, one width each, and every nursery column and the Total open with a
line (`jg-start`), the way each job does on Work Maintenance.
The claim's NAMES are the Loading Seedlings sheet's: that nursery's loading
crew (`maintJobNames(g, ym, 'loading_seedlings')`), an inactive worker left
out unless they have loading or an adjustment that month (the sheet's own
dropEmptyLeavers rule). A crew list that cannot be read narrows nothing.

**On Worker Activity the Loading Seedlings sheet is one SECTION per nursery**
(`_loadingGroups`): this nursery first, then BNN / UNN1 / UNN2, each under a
heading that folds it (`toggleLoadingGang`, kept per machine in
`mjm_loading_sections_shut`). A folded section is one narrow column counting
its ticks on each row; the shares are still worked out over every worker.
No nursery code sits under a name any more.
**Every nursery's crew is offered on every tab** (`loadingSheetWorkers`,
`LS_LOADING_GANGS`; the office: *"要Show out全部的Worker"*): the whole BNN,
UNN1 and UNN2 loading lists, ticked or not, so any gang can be ticked on any
DO. The PDF still prints only the workers ticked that month.
**The heading is frozen on screen** (*"Freeze this title"*): `_freezeLoadingHead`
turns the sheet's wrapper into a scroll box capped at the window
(`.tbl-wrap.ls-freeze`) and pins every heading cell at the measured height of
the rows above it. Only this sheet; `_renderPayrollBody` takes the class off. The **left columns are frozen too** (*"I cant see the left"*): Date,
Customer and DO Number on a desk, Date alone under 700px wide. The box is as
tall as the window under the page header (measured, and again on resize), the
Total row is pinned to its foot, and the title and each section label stay in
the visible part of their band rather than scrolling off with it.
**The box ends at the window foot** (`_lsSizeBox`, again on every page
scroll): from its top on screen, or from under the ribbon once it has
reached it, to the bottom of the window, never under 300px, so the headings,
the total and the sideways scrollbar are on screen together. It was the
window less the ribbon wherever it started, so its foot sat below the
window. **A scroll down over it moves the PAGE first** (`_lsPageFirst`,
wheel and touch, a sideways swipe left to the table) until the table
reaches the ribbon, then the rows. The scrollbar is drawn as a real 12px
bar. `tests/loading_seedlings_keeps_its_foot_on_screen.cjs`.

**The PDF has the same sections** (`loadingLayout` returns `groups` and
`grpH`): a band naming each nursery over its names, every section printed
whatever is folded on screen, and a worker column wide enough that the band
fits.

**The claim's foot reconciles with the cards** (the office: *"grand total和上
面的total是不一样的"*): `Grand Total` (what the workers are paid) `+ Not
claimed (no worker ticked)` `= Total loaded`, and Total loaded is the four
cards figure for figure. A nursery card is everything loaded off that
nursery's PLOTS (`capBy`: the column's Grand Total plus `unc`, the loading
`loadingCapSplit` found nobody on a list ticked for), priced at that
nursery's rate. The Not claimed RM is the card total less the Grand Total, so
an adjustment lands there too. On the PDF as well.

**AND THEN THE CARDS WENT BACK TO THE GANG, with a Sub Total per nursery**
(the office: *"我要一个Sub Total就是By nursery的 … Grand Total 28,939 … BNN的
Collection是2K多 … Ribbon放BNN真正的Collection"*). Nov 2026 is why: off BNN
PLOTS 1,574 was loaded, but the BNN GANG loaded **2,223** (it also loads off
UNN plots), and the office means the second. So the claim rows are GROUPED BY
LOCATION, each nursery ends in a light green **Sub Total** row (`ls-sub`,
`D.sub[g]`), a **Total Capacity** column sits before Total (RM) on every row,
and the **Grand Total**'s Total Capacity is the month (28,939). A nursery card
is `D.collect[g]`: that Sub Total's Total Capacity plus what that gang loaded
with nobody on its list ticked (`gangUnc`), and its RM the Sub Total money plus
that priced. The Total card is still every DO loaded. **Not claimed / Total
loaded are drawn only where something was loaded with nobody ticked**
(`D.anyUnc`). Screen and PDF alike.

**The claim PDF is the Work Maintenance claim's form** (the office: *"refer
the maintenance one, make it similar"*): landscape, 25mm margins, the four
cards (BNN, UNN 1, UNN 2, Total, off `D.collect`) as a band under the title,
the job and its rate over the capacity columns, **Subtotal (RM)** on the
right in bold with its RM, grouped rows and Sub Totals as on screen. The
verified line is the Work Maintenance claim's own (*"just use verified by
Joyce Yii on ... will do"*): *Verified by X on <stamp>* off the newest of the
three signatures, or *Not yet verified.*; a nursery still open is named in
brackets only when some are verified and some are not.

**The Worker Activity printout tells the nursery sections apart by taking
turns**: the sheet's own green (`HEAD_FILL`), then a lighter green
(`LS_PDF_LIGHT`), then the green again, band and names alike. Blue / amber /
green was tried for a day and the office asked for the green back. The screen
is unchanged.

**AND THEN THE SHEET WENT BACK TO THE PLOT, and the office asked for it**
(Dec 2026: *"BNN = BNN DO only"*). A Loading Seedlings TAB lists the DOs
whose plots are in that nursery (`loadingSeedlingsRows`); a DO another gang
loaded stays on the plot tab, and that gang's ticked workers are columns
there too, headed `Yuyak (BNN)` (`loadingSheetWorkers` returns `{g, w}`).
Each worker's share is still `doLoaderQty` over that tab's lines, so the
CLAIM and every person's pay are unchanged; only where the row is drawn,
and so each tab's Total Capacity, moved. A tick on a visiting column is
stored under that gang's key. `tests/loading_seedlings_files_a_do_by_its_plot.cjs`.
A visiting worker's heading is the name on ONE line with the gang's short
code (BNN / UNN1 / UNN2) small under it (`_loadingColHtml`). **The PDF is one
A4 page per nursery, fitted to width and height** (`loadingLayout`,
`loadingOrient`): every DO a row and every worker a column of one table, the
rows sharing the page's height and the type shrinking with them, in whichever
orientation fits it larger.
**The headings are the office's words, the bracket on the second line**:
Date, Customer Name, DO Number, Location, Qty (Palms), the workers, Capacity
per worker (Palms) (`loadingHeads`, `ls.pdf.*` in both languages). **ONE
font size for the whole table** (`loadingLayout` returns `size`): each column
is measured for the widest thing in it at that size, so a customer is on one
line and every figure, the totals included, sits inside its cell; spare width
goes to the text columns, never to Capacity per worker. **At most 50 rows a
page** (`LOADING_PER_PAGE`); the rest go overleaf under the same title and
headings, and the size is worked out for the fullest page. **The rows share the
page**: a page of 50 fills it to the foot (a row no taller than 9 mm,
`LOADING_ROW_MAX`) and page 2 keeps page 1's spacing. A heading is one line
and its bracket the next, never wrapped word by word; DO Number is left
aligned; Location is as wide as Qty; every worker column is one width. **A
worker nobody ticked that month is not on the paper** (the screen keeps the
column, being where a tick is made); no share moves. The PDF tick
(`drawTick`, every sheet) is a FILLED check shape (`TICK_SHAPE`, `doc.lines`).

## Nursery Payroll is a SIDE BAR, and the paper comes off the Report

Dashboard · Payroll Record (Work Maintenance, Seed Planting, Transplanting,
Loading Seedlings, Monthly Payroll) · Approval · Report · Settings.

- **The sheet buttons are still `.subtab[data-sub]` and the other four
  `.tab[data-tab]`**, because `switchSub` / `activeSub` / `applyPageAccess`
  find them that way. `body[data-tab]` says which page is open, so a sheet
  is lit only on the Payroll Record. A sheet pressed from any page goes to
  the Payroll Record.
- **Seed Planting is the LABEL; `seedplant` is still the key** it is
  verified and permitted under.
- **The sheets print nothing.** Every form leaves through `pdfOut(doc,
  file)`; the Report sets `_pdfHow` to print or save for one press, sets
  the sheet's own picker to the row's nursery, calls the SAME builder, and
  puts both back. A second builder would be paper that disagrees with the
  screen.
- **Approval is the strips read together** (`approvalRows`): one row per
  sheet per nursery off each sheet's own picker. Verify and Unlock stay on
  the strip on the sheet; Approval only says what is signed and opens it.
- **Others came off** with its sheet and its Monthly column: not one entry
  had ever been keyed in `mjmnpayroll_work_entries`, so no pay moved.

- **Top and foot stand still, the middle scrolls.** Overview (Dashboard)
  is the top; Payroll Record and Sign-off & Output are the middle, each
  under a small heading, groups 18px apart against 2px between rows; the
  foot is the Settings group (Lock Controls, Piece Rate) and the
  signed-in name, under the one faint divider. Settings has no pill menu of
  its own any more: `openSettings(which)` opens the page on a section, and
  `#settings-tab-lock` / `#settings-tab-rate` kept their ids so the
  permissions and the lit state work as they always did.
  `sideShowActive` scrolls the open entry into view inside the bar.
- **No Help and no Upgrade entry**: the module has neither screen, and a
  button to nowhere is not added because a layout asked for the slot.

`tests/nursery_payroll_has_a_side_bar.cjs` (`SHOT=/dir` draws the three
new pages).

### And the bar FOLDS to icons, like Life of Plot

236px open, 65px folded (`html.np-collapsed` sets `--side-w`), with a round
toggle on its edge (`#np-side-toggle`, a sibling of the bar, never inside it).
BODY's padding follows the variable with a transition, so the page moves over
and the bar never scrolls with it. The choice is kept per machine
(`mjm_np_side_collapsed`); with none saved it folds under 1200px, set by a
script in the HEAD before the first paint. Folded, each entry is its icon with
its label on the tooltip (`title`, filled from the button's own text, which
stays the label every reader relies on); the group headings, the brand words
and the account line hide. A resize is fired after the fold so the tables
measure their room again. Under 900px the bar is in the flow and does not fold.

### The bar is FIXED to the window, and the Dashboard is charts over a table

- **Flush left, top to bottom, square.** `.side-nav` is `position:fixed;
  left:0; top:0; height:100vh` with no radius and no margin; the ribbon, the
  month bar and the page sit to its right because BODY takes
  `padding-left: var(--side-w)` — asked as `body:has(#main:not(.hidden))`, so
  the sign-in check and Access Denied are not pushed sideways by a bar that
  is not drawn. Under 900px it goes back into the flow as before.
- **The Dashboard is KPI cards (month status, approval with a meter, total
  payroll, the two big sheets), then By nursery and Trend, then the
  by-section table.** Every figure is `monthlyRows()`'s, the Monthly
  Payroll's own, so the dashboard cannot disagree with the sheet it sums.
- **THE TREND PRICES MONTHS THAT ARE NOT OPEN, and that is the dangerous
  part.** `monthTotals(ym)` fetches that month's four per-month reads
  (`fetchEntries`, `fetchEarnAdj`, `fetchTransplantRows`, the cull overrides
  and checks) WITHOUT touching a global, then in ONE synchronous pass swaps
  them in under `_monthOverride`, calls `monthlyRows('')`, and restores
  everything in a `finally`. Nothing awaits while another month is in the
  globals, so no render can read it. The `load*` functions are thin wrappers
  over those `fetch*` reads now — one read, two callers. The test asks that
  each past month comes out at its own figure AND that the open month is
  exactly what it was afterwards.
- **What the trend does NOT redo per month:** the culling incentive RULE
  (`loadRule` mutates one shared rule, so the one already loaded prices
  every month; it is dated and rarely moves). Months are cached and the
  cache is cleared when the batch ledger lands, because a month priced
  before it had no maintenance capacity.
- **Hours are not recorded anywhere in this module**, so the trend offers
  Payroll and Workers paid and nothing invented. Monthly is the twelve
  months ending the open one; Yearly is last year and this year to date.
- **Pure SVG, no chart library** — nothing to fetch, nothing to 404, and the
  harness (which refuses CDNs) can measure it. The three series colours were
  run through the dataviz validator; the legend, the tooltip and the table
  carry identity as well as colour.

`tests/the_payroll_dashboard_has_charts.cjs` — 23 of its 27 fail on the
previous page, by name.

## Nursery Dashboard reads the batch report and writes nothing

`reporting/nursery_dashboard.html`, a door on the Nursery Reporting System
(same `npayroll` module, its own page tick `dashboard` on Module Assess
Control). It opens on **All reports**, a grid of report CARDS (each with the
latest year's headline figures); every report is a card there, a tab beside
All reports and a `<section data-view>`. **Seed Received Summary** is the first.

**It was redesigned as one enterprise dashboard** (tokens on `:root`: green
#246B4A, page #F4F6F8, ink #253247, line #DCE3E8; Inter; 12px radius, 40px
controls, one 1440px content width). On SCREEN: header, tabs, the filter
card (Print on the right), four equal summary cards, the Seed Comparison
chart, the Seed Damage cards and chart, then ONE **Batch Details** table
carrying every column the two old tables had — sticky header, zebra rows,
figures right and text left, dates as 02 Sep 2026, and PAGES (10/20/50/100)
whose foot still totals every row, not just the page.

- **Every figure is in full with commas, never 10k** — cards, axes, labels,
  tooltips, table and paper. Both charts title BOTH axes (Batch Number /
  Seed Quantity (Seeds) / Seed Damage (%)); the X title follows Show by.
- **One axis per chart.** The office sheet put Variance on a second axis;
  here it is a label above each batch, and the expected figure is ONE
  stepped orange dashed line across the columns.

**PRINT ASKS WHICH: chart + table, chart only, or table only**, and EVERY
choice carries the signature box (Prepared and Verified by, whoever pressed
Print, that day) on its last page. **Chart + table is exactly two A4
portrait pages**: page 1 a compact header (MEGA JUTAMAS SDN BHD, the title,
Supplier Name, Breed, Period — **no filter line**), the comparison (summary
strip + chart) on the top half and the damage (summary strip + chart) on the
bottom half; page 2 the batch table, then the signature. **Chart only is ONE
page**: header, both charts, the signature under them. **Table only is ONE
page**: header, the table, the signature — page 2 on its own. It is ONE
report whatever the filters (the header says *All suppliers (n)* where the
rows span several). The dialog was taken out for a day in the name of
"always two pages" and the office asked for it back. **Ctrl/Cmd + P
rebuilds the LAST option chosen** (`_lastMode`, chart + table before any):
`beforeprint` fires on every print, the PDF run included, and rebuilding as
chart + table there turned a one-page chart-only print into two. How it
holds:

- **Each page is a fixed box** — `#print-area .pp`, 190 x 276mm (one short
  of the 277 a page holds, or it rounds over into a blank third page),
  `overflow:hidden`, a `break-before:page` between them. A third page cannot
  happen.
- **Nothing is cut because everything is FITTED**, off-screen at the press
  (`fitPrint`): each chart is drawn to the height its half of page 1 really
  has, and the table's TYPE and padding shrink (`--pz`) until page 2 holds
  it with the signature. It was a CSS `zoom` at first; the zoomed table
  measured as fitting and ran under the signature on paper, and so did the
  first version of this, because the table section could SHRINK — the table
  then spilled under the signature INSIDE the page, where a page-overflow
  test sees nothing. The section is `flex:0 0 auto` now and the test asks
  that the signature starts below the table. 74 batches print at about
  three quarters size. Measured, never trusted: render the PDF and look.
- **Nothing but the report is printed**: `body > *:not(#print-area)` is
  hidden on paper. The NELOS dock is `#nelos-dock`, and a rule naming
  `#nelos-dock-root` (which does not exist) printed it over the signature.
  `.p-fit` keeps 1px on its right so the table's right-hand line is not
  clipped by the page box.
- **The printed charts are their own drawing** (`drawPrintChart`), not the
  screen's: actual received INSIDE the bar near its base (white), expected
  inside at the top left marked **E** (peach), variance small above; damage
  % near the base with the seeds damaged as a smaller line above it. A label
  turns upright in a narrow bar, goes above a bar too short to hold it, and
  the type shrinks with the column (down to 6px; a column thinner than 7px
  carries none — the table has every figure).
- **Every print rule is under `#print-area`.** The phone floor test skips
  selectors containing *print*, and that matters: a portrait page is 718px
  wide, so the page's own `max-width:767.98px` rules APPLY on paper.

**The dashboard's navigation is a SIDEBAR drawn from a menu**, never written
into the page. `reporting/report_menu.js` is the menu and nothing else —
Dashboard, then six categories in the office's order (Seed Procurement &
Receiving, Sales & Marketing, Nursery Operations, Audit & Compliance,
Inventory & Stock Control, Nursery Performance & Analytics), with **Seed
Summary** the one report, under the first. `reporting/report_sidebar.js` is
the component: it draws whatever the menu holds and knows no report.

- **A report is ONE line in the menu.** An item with `view` is a view of the
  dashboard page (`#seed`, handed to the page's `showView` without a
  reload); one with `href` is a page of its own. A category with NO items is
  drawn with its icon and *Coming soon*, and is DISABLED — no dummy page and
  no dummy route; the test asserts the only links are Dashboard, Seed
  Summary and the way back.
- **The page heading is read off the menu** (crumb = the category, title =
  the item), so a report is named in one place.
- One category open at a time; the one holding the active report opens by
  itself. Collapsed (72px) is kept per device in localStorage and defaults to
  collapsed under 1200px; a collapsed category press opens the sidebar.
  Tooltips are one fixed element (an `::after` inside the scrolling nav would
  be clipped). Under 768px it is a drawer behind the header's menu button,
  closed after a pick, on the scrim and on Esc.
- **The width animates, so the component fires `resize` once it settles** —
  the charts are drawn to their host width and would otherwise keep the old
  one. The sidebar is not printed.
- The sidebar is mounted only once access is granted, so the loading and
  refusal screens have no menu. The sheet's Delivery Note Quantity row has no
ledger field and is not drawn.

Every figure is `calcPlanting`'s own, off the same ledger rows: Expected is
the `Seeds_Received` row (newest per batch wins), Actual is the batch's
`Planted` rows plus its `Damaged_Seeds`, Variance is (Actual − Expected) ÷
Expected and Damage % is Damaged ÷ Expected against a 5% maximum. Grouped
by month, year, breed or supplier, the percentages are worked on the SUMS,
never averaged. A batch with no Seed Planting saved is left out and NAMED
(its variance would read −100%), with a tick to show it. The read is paged,
because PostgREST stops at 1,000 rows and a batch is a row per tray.
`tests/the_seed_received_summary.cjs` holds it. Nothing to run in the
database.

## The Pre-Nursery movement is the batch report's own trays

The Nursery Report and the Summary Report share one Pre-Nursery section,
and the office said what it must read: Planting & Damage, Transplanting
(the Transplanted Out) and the 1st culled. It did, except at the two
HOLDING trays. A transplant out of PREMIUM CARE or DOUBLE-TONE was sent
back to the batch home tray, so a seedling moved into Premium Care came off
its numbered tray TWICE and Premium Care never emptied.

`srcTrayOf` now names the tray the remark names, letter for letter, which
is how `calcTransplanting` on Tab 3 reads it: Premium Care is filled by
`Transplanted_Premium` and emptied by the transplants and 1st cullings
naming it; Double-Tone is filled by the keyed `DTone_Nursery_Qty` (newest
row per batch) and a `Transplanted_DoubleTone` fill counts only where no
figure is keyed. Seed Damage is still shown on the home tray and moves no
balance. The Main Nursery section is untouched.

**A source naming several trays is those trays.** The Tab 3 box is free
text, so transplants were saved `from tray [P1, P2]`, `[P11-P13]`,
`[P32, P33. P34]`, and each drew as a tray of its own reading minus the
whole transplant while the real trays were never reduced. The record does
not say how many came from each, so it is taken off the named trays IN
ORDER, each up to what that batch has standing there, the rest on the last;
the batch total is exact, only the split is worked out. A list naming no
tray the batch was planted into is left as it was.
`tests/the_pre_nursery_follows_the_batch_report.cjs`; nothing to run in
the database.

### A HOLDING TRAY BELOW NOUGHT is the ledger OR the dates, never anything else

The office, over the Summary Report: *"summary report里面为什么premium care是
负数？"*

**NOTHING IN THE PAGE CAN MAKE IT NEGATIVE, which is why this has one answer
and not a list of them.** Premium Care is a holding tray — nothing is planted
into it, seedlings ARRIVE from a numbered tray and leave again — so its
Balance is `trIn + planted − cull1 − transOut`, counted cumulatively up to
the As At date. Every movement column is `Math.abs`, Seed Damage carries
`sign: 0`, and only B/F and Balance can go below nought at all. So below
nought means exactly one thing: **the ledger says more seedlings left that
tray than ever entered it.**

**AND THERE ARE TWO WAYS FOR THAT TO BE TRUE, with different repairs.** They
are told apart by the RUNNING BALANCE in date order, which is what
`CHECK_why_premium_care_is_negative.sql` works out:

- **THE LEDGER IS SHORT.** Added over all time the tray is still below
  nought. A figure is wrong — the arrival too small, a transplant out too
  big, the 1st culling too big, or **a transplant naming `PREMIUM CARE` when
  the seedlings came out of a numbered tray**, which is the commonest of the
  four because the source box offers that name at the top of its own group.
- **THE DATES ARE OUT OF ORDER.** Over all time it adds up, and a departure
  is DATED BEFORE the arrival that supplied it. Nothing is missing and no
  quantity is wrong; a DATE has to move. **The B/F column is where this
  shows**, being everything strictly before the month started, so the office
  can be looking at a negative in a month whose Balance is perfectly right.

**IT IS ASKED BY DAY AND NEVER BY ROW.** The report is cut at a DATE, so an
arrival and a departure on the same day are both inside the figure whatever
order they were keyed in. A running balance worked out row by row reports a
dip no reading of the report can ever show — the fixture keys the departure
first on purpose, and it must not be named.

**DOUBLE-TONE HAS A THIRD WAY, and it is not shared with Premium Care.** A
keyed *Double Tone Quantity in Nursery* **REPLACES** the arrivals rather than
adding to them (`dtoneNewest`, the rule `calcTransplanting` follows), so a
figure keyed smaller than what has already left that tray takes the tray
below nought on its own and no transplant is at fault. The check names that
case in its own words rather than blaming a transplant.

**The one thing the check cannot date as exactly as the report** is a row
with no `transaction_date`: `_logDate` reads a `Date:` out of the remark as
its middle rung and the SQL Editor cannot be handed a regular expression, so
those rows are NAMED in a section of their own instead of being parsed.
`CHECK_trays_that_went_negative.sql` is the drill-down for the numbered trays
of a batch this one names, and it is the LEDGER half only — it has no As At
date, so it cannot see the second cause at all, which is the whole reason
this file exists beside it.

**Nothing to run in the database and nothing in the page changed.** The
figure the report shows is the figure the ledger holds.

## Collection time slots are a SYSTEM SETTING

Seedling Stock Management -> System Settings -> **Collection Time Slot**
sets the hours a collection can be booked in (Monday to Friday, Saturday;
Sunday stays closed) and the two load figures (seedlings one booking loads
in an hour, and the most one hour slot may take). It is the one row of
`shared_collection_slot_settings` (`shared/RUN_ME_collection_slot_settings.sql`)
and `shared/shared_collection_slots.js` is the one rule.

- **The defaults are the hours the page had written in** (8-5, Sat 8-12,
  350, 600), so a database without the table books exactly as before.
- **A date override still wins**: Close / Open / Fully Booked on one date
  keeps its own hours. The setting is the default for every other day.
- **LUNCH is one break for every open day**, two hours both empty until
  somebody sets them (`lunch_start` / `lunch_end`, NULL meaning no break,
  never 0). Its hours are taken out of `hours(dow)`, drawn as a Lunch break
  row nobody can pick, and `crossesLunch` refuses a booking that would run
  INTO it, because one booking is one lorry loaded straight through. A day
  opened by hand on the calendar still breaks for it. A database without
  the two columns still saves the hours while no lunch is set.
- `operation_collection_booking.html` fills `HOURS_WEEKDAY` / `HOURS_SAT`
  IN PLACE (`applySlotSettings`) so every reader of them follows it.
- **The customer booking page (`CollectionTimeBooking/index.html`) and the
  Sales Web change-booking window (`_BE_*` in `src/pages/shop/main.js`)
  read the row too**, each through a small COPY of this rule (another site
  cannot be imported). Change one, change all three.
- **The Admin Portal booking (`Mobile/src/pages/Booking.jsx`) reads it
  through `Mobile/src/lib/collectionSlots.js`**, a fourth copy; it also
  refuses a booking that runs past closing.
- **NOT YET FOLLOWING IT:** `mobile/mobile_booking.html` here, with its own
  8-5 and no lunch.

`tests/the_collection_slots_are_the_setting.cjs` drives the real booking
page and the real settings card.

**A day cell on the booking calendar shows PENDING bookings first.** Only
two pills fit, so `pendingFirst()` puts the pending ones ahead of the rest
(stable, each keeping its own order) before the cut to two; two pending
means both pills are pending. The day board is unchanged (by time).
`tests/pending_bookings_show_first.cjs`.
## Mata Malam is set in the office, and the app only follows

Mata Malam (the night check-in app, repository `MataMalam`) keeps its data
in this database: a guard enters with the payroll PIN, the same session as
the Worker Portal, and everything goes through the `mata_malam_*` functions
in `shared/RUN_ME_mata_malam.sql`.

**Its settings are a card on System Setting**, after Portal View &
Function: the task timing, each location and its own check-in times, and
where each location is pinned on a map. The office asked for the whole of
the app's Settings moved there, because a guard only does the check-ins.

- **ONE ROW, ONE WRITER.** `mata_malam_settings` id 1 holds
  `{ locations: { CODE: { active, slots } }, timing, pins }`, written by
  that card as a signed in staff account under the same policy as the
  portal switches. The app has no Settings screen, and
  `mata_malam_save_settings` (what the app used to save with) refuses
  everybody, so a phone on an older copy cannot write over the office.
- **The locations are `operation_nurseries`**, the register the Location
  card lists. BNN and UNN are on unless switched off; anything else is off
  until switched on.
- **Times are two lists, hour and minute, never a time box.** A time box is
  drawn in the machine's own clock format, and the app is 24-hour only.
- **A location has as many pins as it has places to check**, and it had one
  for a day. `pins` is a LIST, `[{ name, location, lat, lng }]`: each click
  on the map adds one to the location selected, a pin is dragged to move
  it, and renamed or removed in the list under the map. The app shows the
  distance to the NEAREST of a location's pins, by name. The one-pin shape
  (`{ BNN: [lat, lng] }`) is still read by both sides.
- **The pin map draws the stored boundaries behind the pins**, not
  interactive, so a click inside one still places the pin.
- **Nothing saved is nobody having been asked**: until the first Save the
  phones keep the times they have, and the card says so.

**ONE TASK A CHECK-IN TIME, AND ITS PINS ARE INSIDE IT.** It was a task per
pin for a day and the office asked for it back: the To-Do List shows ONE
task for a location at each time, and opening it (the round sheet,
`openRoundSheet` in the app) shows a map with the location boundary and
every pin, the pins to visit, and Check In on each, which takes one photo
for that pin and comes back. The RECORD is still one per pin, carrying the
pin name as `point` (a column on `mata_malam_logs`), so the office sees
which pins were visited. A location with no pin has one check-in a time and
no point, as before. A record with no point answers every pin of its
location and time (`logCoversPoint`), so nothing old is marked missed. A pin
is told apart by its NAME, so the card refuses two pins of one location
sharing one, and a pin renamed is a new pin from that night on.
**A pin still wearing its automatic name is renumbered** (`mmRenumber`): removing
or adding a pin numbers that location automatic pins 1, 2, 3 in list order; a
name somebody typed is left alone and its number skipped.

**AND ONE ROAD TRACK FOR THE TASK**, started and stopped on that screen,
running while every pin is checked in. It is stored on the task's first
check-in made on that phone (`attachRoundRoute`); a track stopped before
any check-in waits for the first one. The task stays in the To-Do List
while its track is still recording, so Stop can always be reached.

**What each person may USE is on Portal View & Function**, a Mata Malam
row under Maintenance with four switches: `home` (main task), `photo`
(capture photo), `gps` (GPS track record), `history`. **The Report left the
app** (see *Monthly Night Watchman Record* below), and a `report` key saved
before is read by nothing. It is ONE
app and two columns: a Field Conductor, Assistant Field Conductor, Admin or
Estate Manager reads the FC Portal column, everybody else the Worker Portal
column. `mata_malam_access(w)` in the SQL file decides which and
`mata_malam_state` hands the answer over as `access`; `can(fn)` in the
app obeys it. The keys are spelled in `MATA_MALAM_FUNCTIONS` here and
`ACCESS_FUNCTIONS` in the app. Absent is on, and a phone with no answer
keeps the last one it had. Photo off is a check-in with no picture; gps
off is no road track, the check-in still records where it was made.

**Two distances are on the card too**, under General (the box was headed Task timing), stored in
`timing`: **Capture photo within** (`pinRangeMeters`, 1 to 100, default 3) is
how close a guard must stand to a pin before its camera opens, and **Shortest
road track** (`minTrackMeters`, 0 = no minimum) is the shortest track that may
be stopped or submitted. Absent is what the phones did before (3 m, no
minimum); `getPinRangeMeters` / `getMinTrackMeters` in the app read them.
**History shows** (`historyDays`, 1 to 35, default 7) is how many nights the
phone History lists; `getHistoryDays` in the app reads it. 35 is the most
because `mata_malam_state` hands the phone 35 days of check-ins.

**The history can be cleared**, once, by `shared/RUN_ME_clear_mata_malam_history.sql`:
it deletes every `mata_malam_logs` row (settings, pins and times untouched, photos
left in storage) and stamps `mata_malam_settings.logs_cleared_at`, which
`mata_malam_state` hands to the phones. Each phone keeps its own copy of the
history, so `applyLogsCleared` in the app (2026-11-30a) takes off every record
made before the stamp on its next sync and moves the tracking start to it, so the
nights before do not come back as missed. Running the file again clears again.
**THE LIVE DATABASE HAS NEVER HAD `RUN_ME_mata_malam_staff.sql` RUN** (no
`mata_malam_who`, checked 30 Nov 2026). The first clear file copied the staff
body, so `mata_malam_state` failed on every sync: the phones kept their old
history, and a phone coming in from the Worker Portal lost its own location
(`startSession` writes a session with no `myLocations`, and the sync that
fills it failed) and showed every location.
`shared/RUN_ME_mata_malam_sync_again.sql` is the repair, and both files now
ask `to_regprocedure('public.mata_malam_who(uuid)')` and fall back to
`worker_from_token`, so they work with or without the staff file. **Before
copying a function body out of a RUN_ME file, check that file was run.**
`RUN_ME_mata_malam_staff.sql` does not carry the stamp; run after these, it
takes the field off `mata_malam_state`, which costs nothing for phones that
already synced.

**A worker sees only the location the Worker Namelist files them under.**
`mata_malam_my_locations(w)` (`shared/RUN_ME_mata_malam_own_location.sql`)
answers the worker `section` when it is a row of `operation_nurseries`
(letters and digits, so UNN1 is UNN 1), and NULL, meaning every location,
for Others or no location. `mata_malam_state` hands it to the phone as
`my_locations`, the app keeps only those locations on the To-Do List,
History and Report (`isMyLocation`), and `mata_malam_submit` refuses a
check-in at any other location. A worker filed under UNE, which Mata Malam
does not patrol, has nothing to do.

**THE FC PORTAL OPENS IT AS THE STAFF ACCOUNT** (`shared/RUN_ME_mata_malam_staff.sql`).
The office: *"不管是FC portal还是worker portal ... 只要能看到什么内容，是base on
system setting"*. Most staff accounts have no Worker Namelist row and none has a
PIN, so a name match was no answer. The FC Portal coin calls
`mata_malam_staff_session()` signed in as the account (refused for a customer)
and hands that token over in `#wt=`. Every `mata_malam_*` function asks
`mata_malam_who(token)`: a worker PIN token is the worker, a staff token is the
account shaped as a register row with a NEGATIVE id (`mata_malam_staff.id`), no
section (every location), and it reads the **FC Portal column** whatever its
job (`mata_malam_access`, `w.id < 0`). The app asks `mata_malam_whoami` and
falls back to `worker_whoami` on an older database; a staff session's back
arrow goes to the FC Portal. A worker PIN sign-in is untouched, and the Worker
Portal coin still hands the worker token over.

`tests/mata_malam_is_set_in_the_office.cjs` drives the card. It needs a
`leaflet/dist` folder (`LEAFLET_DIST`) for the map half and says so rather
than passing without it.

## Two repositories, one system

- `mjm-ai-system` — the office, ai.mjmnursery.com. Static; served from the
  repository as-is, no build.
- `Barcode_Counter` — the phones, scan.mjmnursery.com. Vite; CI builds and
  commits the output back to the repository root.

Rules that live in both — the general-worker filter, the maintenance function
keys, nursery-name matching — carry a comment in each copy saying so. Change
one, change the other.

## A tick is a SIGNATURE, so it says who — and the paper says it twice

Two sentences, a minute apart, and the second is what makes the first worth
having: *"在这里 checked改成check的人的名字"*, then *"所以每次print出来 就
可以显示check by谁 verify by 谁"*.

**THE BADGE WAS THE SAME WORD ON EVERY ROW OF EVERY MONTH.** `✓ CHECKED`
beside a green tick says what the green tick says. WHO went through the plot
and agreed it is the one thing that cell can carry which is nowhere else on
the screen — and it was in the database the whole time, in `checked_by`,
read by nothing but a hover.

**IT IS STORED AS AN EMAIL AND MUST NOT BE SHOWN AS ONE.** Every "by
<person>" in this system is an account, because that is what identifies one;
a Checked badge reading `esther.wong@mjmnursery.com` is harder to read than
one reading `Esther Wong`, and it puts a working address on a screen the
office shares and prints. `shared/shared_people.js` is the one resolver and
the payroll module has read it through `whoName()` since it was written —
**this page simply never loaded it**, which is why three badges showed the
raw address. `_maintWho` / `_maintWhen` are its two display helpers here.

- **It FAILS OPEN**, which is what lets it be leaned on: a profile table
  that cannot be read hands back what it was given, so the badge says the
  address rather than saying nothing. An empty green pill reads as a fault.
- **THE STORED ROW NEVER CHANGES.** Only the display. The test reads the
  written row straight out of the database beside the badge, so a resolver
  that started rewriting what it resolves would be caught.
- **The badge must not WRAP** (`white-space:nowrap`). A pill broken over two
  lines round "Esther Wong Sze Qi" reads as a fault rather than a signature;
  the cell widens instead, which the table can afford.
- **Three badges, one rule** — Culling Monitoring, Transplanting, and the
  Seed Planting Check button, which had been printing the email since it was
  written. Change one, change the others.

**Everything above is the history of this cell, not its current shape** — the
name came back OFF a month later, and the section below is why. What is still
exactly true of it is the resolver, the fail-open, that the stored row never
moves, that the chip must not wrap, and that one rule serves every sheet.

#### AND THE NAME CAME OFF THE ROW: 我要和work record一样

The office sent a crop of the **Work Records** chip — a small mint `✓ CHECKED`
— beside the Transplanting and Pre Nursery columns, and ended it in two
messages: *"我要和work record一样"*, then *"我讲多少次了"*.

**THEY ARE RIGHT, AND THE REASON THE NAME STOPPED BEING RIGHT IS A FACT ABOUT
WHO PRESSES IT: one person checks.** Every row of Nov 2026 on both sheets
reads `checked_by = Esther Wong Sze Qi` — the figure was read off the database
before anything was changed, because a badge showing the wrong person would
have been a real fault and not a look. So the name was the same down a whole
column, answering nothing per row, while being the loudest thing on the sheet:
13px, weight 900, uppercase, about 215px of pill, which is the right size for
the word CHECKED and the wrong one for *Esther Wong Sze Qi*. **The one question
that column is read for is WHICH ROWS ARE CHECKED**, and a green chip answers
it — the same sentence as *"default的全部不要"*, where eighteen identical chips
made an untouched table look full.

**THE NAME IS NOT LOST, and that is what makes this safe.** It is in the hover,
and the claim form still SIGNS with it (`pdfCheckedNote`), which is where
somebody adding up and signing needs it — *the paper says it twice* is still
the rule, it is only the screen that stopped saying it fifty times.

**AND IT WAS FIVE LOOKS, NOT ONE.** `_checkedChipHtml` was shared by
Transplanting, Culling Monitoring and the added jobs; **Work Records restated
it** (the word, in its own markup, with a `_recCheckedTip` of its own) and
**Seed Planting had a button of its own** carrying the name AND the date, which
is the longest of them and the sheet the office cropped. The CSS said the same
thing twice over, the Work Records table overriding the base pill down to the
quiet chip in two places, one of which was already dead. All five go through
`_checkedChipHtml` now and the quiet chip is the BASE rule rather than an
override, so there is nothing left to drift.

Three smaller things:

- **`extra` WAS a sentence appended to the HOVER**, for a sheet whose Checked
  means something of its own — Seed Planting's *this row is on the Seed
  Planting payroll. Press to uncheck and correct it.* It was kept on the
  argument that a removal which loses a sentence costs something; see the
  sub-section below, which is the office reading the two hovers side by side.
- **The DATE left the face with the name.** It was only ever on the Seed
  Planting one; the hover has carried it on all the others since the chip was
  written.
- **`_recCheckedTip` is GONE**, not left standing — it was the restatement.
  `.sp-checked` and both `#recview-list` badge overrides went with it.

**Nothing to run in the database.** The stored `checked_by` is untouched, and
the test reads it out of the database beside the chip for exactly that reason.
`tests/culling_incentive.cjs` and `tests/the_transplant_claim_asks_the_office
.cjs` drive the real chip; the second one had been **dying** at that cell —
it lifted `_tpCheckCell` and never lifted `_checkedChipHtml`, so seven checks
under it had gone unasked, the house trap again.

##### AND THE HOVER SAYS THE SAME THING ON ALL FIVE: 图二是什么废话

The office put the two hovers side by side — an ordinary one reading *Checked
by Esther Wong Sze Qi · 04/12/2026 15:36*, and Seed Planting's, which carried
a third line under it — and answered in one message: *"图一是我要的，图二是什
么废话"*.

**THE SENTENCE WAS TRUE AND IT WAS STILL THE WRONG THING TO SAY.** A hover is
there to carry the one thing the chip cannot show, which is the PERSON and the
DAY; *this row is on the Seed Planting payroll, press to uncheck and correct
it* is what the green chip everybody presses already does, explained in the
one place somebody has to hover to read it. The face of the chip was made the
same on all five sheets a day earlier and the hovers had not been — so the
same cell still said two different lengths of thing depending which sheet it
was on, which is the drift that whole change was about.

**`extra` IS GONE RATHER THAN LEFT UNUSED**, with `pay.spUncheckTip` in both
languages: a hook for a third line is a third line somebody adds back.
`_checkedChipHtml(by, at, onclick)` is the whole signature now, and
`the_transplant_claim_asks_the_office.cjs` lifts it by that signature, so a
fourth argument put back fails there by name.

**Nothing to run in the database.**

### Checked and Verified are TWO signatures, and the claim carried one

`pdfVerifiedNote` has said *"Verified by X on <when>"* at the foot of every
claim form since it was written. Nothing said who CHECKED it — and Checked
is the signature that decides whether a row is on the claim AT ALL, where
Verified is the office signing the sheet afterwards. So the person who
actually went through the rows was nowhere on the paper they are being asked
to trust. `pdfCheckedNote` is its twin, drawn immediately above it.

- **IT IS A LINE AND NEVER A COLUMN.** The office has already settled that
  once, about this exact table: *"我只要看到 CULLING INCENTIVE 其他废话都不
  用. 表格里面我只要看到人名 plot 和价钱"*. A checker against every row is
  the dates-and-days table they took off; the line says the same thing where
  a signature belongs.
- **It takes the RECORDS the form printed**, never a second read of its own.
  The Transplanting claim passes its `lines` (which is why `checked_by` and
  `checked_at` now ride on a line) concatenated with the Culling Monitoring
  plots' own checks — two screens, two possible checkers, one list. A second
  walk scoped its own way is how a signature comes to name somebody whose
  work is not on the page.
- **Several checkers are all named**, and the stamp is then said as the LAST
  one rather than pinned to a name it does not belong to. One checker keeps
  the plain "on <when>".
- **Nothing checked draws nothing**, y handed back untouched, so a form with
  no Checked gate is the form it always was.

**AND A SECOND LINE NEEDED 6mm NOBODY HAD RESERVED.** `drawCullIncentive`'s
page floor is a SUM of what goes under the table — the TOTAL row, the notes,
the footer — and it was written when there was one note. Left at one, the
worst case puts the footer at **212 on a page 210 tall**: the file looks
perfect and the printer trims the signature off. The check that found it
SWEEPS the plot count 1 to 40 rather than driving one fixture, because only
one count in that range lands the TOTAL row hard against the floor and a
single fixture passes over it by luck — the same lesson the Seed Audit
sheet's 38-to-43-bag window already taught.

**And the test's own page filter was the second half of it.** Every check on
that table filtered to the heading's page; widening the reserve broke the
table onto a second page sooner, and two correct checks started reading a
short table as a complete one. It takes everything from the heading ON,
across pages, now.

## Culling Monitoring is timed by PALMS and asked by the ledger

**IT WAS CALLED THE CULLING INCENTIVE, AND THE KEYS DID NOT MOVE WITH THE
NAME** — *"culling incentive 的名字换成culling monitoring"*. Only what a
person READS changed: the tab in both languages (`Pemantauan Culling`), the
payroll heading, the claim form's `CULLING MONITORING`, every message and
every link that names the screen. What is STORED or ADDRESSED kept its
spelling, because a label that takes its key with it reads every tick the
office ever set as unset — the rule System Setting already follows:
`cull_incentive` (the sub-tab id and the `?view=`), `cullIncentive` (the
i18n KEY, its value is what moved), `MJMCullIncentive`, `cull-inc-*`,
`shared_cull_incentive.js`, `nops_cull_incentive_checks` and
`mjmnpayroll_cull_incentive_overrides`. **Nothing to run in the database.**

Two wordings deliberately did NOT move and are worth knowing before anybody
"finishes" the rename: the money column still reads **Incentive (RM)** and
the claim's foot still reads **TOTAL INCENTIVE**, because the section is
Culling Monitoring and what it pays is still an incentive. And the office's
own quotes in these notes keep their original words — a quote that is
edited is not a quote.

A plot whose LATEST Saringan Anak Bibit → Transplanting run in PALMS took
**15 days or fewer** earns **RM 20 a plot** to Rousell Wayne and to
Florence, whatever the nursery, and **RM 50 a plot** to that nursery's own
Field Conductor (Lalu Aenal BNN, Akbar UNN 1, Azhar UNN 2).

**It is gone through on Work Maintenance and PAID on the payroll.** The
office moved it: *"把culling incentive全部搬到这里 under worker activity，
这里只会显示plot，duration，日期，谁拿到 after check，然后payroll那边要link
这里 然后在payroll才会有钱"*. So:

- **Worker Activity → Culling Incentive** (`renderCullIncentivePayroll` in
  `nursery_ops/plot_maintenance_script.js`) shows the plot, the two dates,
  the duration and who earns it — **no RM**, on purpose — and carries
  **Check, Remove and Add by hand**. A plot PALMS does not qualify is listed
  under the ones that do, saying why, with **no button that pays it anyway**:
  *"count it 不用 只需要check / removed"*, and Count it stays off.
- **The payroll Transplanting sheet pays the CHECKED plots and nothing
  else**, links back (`?view=cull_incentive` opens the tab), and names the
  plots that qualify and are still waiting to be Checked. It writes nothing.
- **`shared/shared_cull_incentive.js` is the rule**, read by both pages —
  `RULE` is who earns what, `plots()` times them. The payroll's own copy was
  taken out the day this moved. Do not re-implement it in a page.

What the rule asks, and must keep asking:

- **Which plots** is the ledger's answer — `Transplanted` rows dated in the
  month, the Transplanting Report's date rule. **How long** is PALMS's, timed
  exactly as the Motion Study times its incentive runs (`cyclesOf`,
  `diffDays`, `TARGET_DAYS`). Two pages timing one run two ways is how a plot
  is fast on one and slow on the other.
- **The latest run whose Saringan began by the end of the month**, so a month
  already paid keeps its answer when the plot starts its next intake. A split
  plot is timed as one: its areas' earliest Saringan to their last
  Transplanting.
- A plot with no complete run is SHOWN and not paid, saying why.
- **Checked writes down what the row read** — the dates, the days, the
  nursery — into `nops_cull_incentive_checks`, one record per plot per month
  (`shared/RUN_ME_cull_incentive_checked.sql`). A PALMS correction after the
  office signed does not move money already agreed: same rule as `qtyFrozen`.
  Uncheck clears all of it and the live answer comes back.
- **A Checked plot cannot be added or removed by hand** until it is
  unchecked — changing what was agreed starts with taking the agreement back.
- **By hand is plot by plot**, never person by person, so one decision moves
  all five people's money together. `mjmnpayroll_cull_incentive_overrides`
  holds ONE record per plot per month: `remove` leaves one out and `add`
  counts one. Every one carries a reason, who and when, shown on the row.
  Gated on admin of Work Maintenance or Adjust Pay on Transplanting, asked
  again at the write. A dialog, never a `prompt`.
- **REMOVE IS ON EVERY ROW, earning it or not, and it is ONE PRESS** — no
  dialog, no reason. Two sentences from the office, a day apart: *"底下 B3
  B11 我可以remove"*, then *"我一按remove 就remove了 不要存在 也不用写
  remark"*. The first version kept the removed row in the NOT-earning list
  reading *"Taken out by hand"*, which is the row they had just said they
  did not want to see, behind a form asking why.

  **What makes one press safe is the Checked rule beside it.** Nothing is
  paid until a plot is Checked, and a Checked plot REFUSES Remove until
  somebody unchecks it — the one refusal left. So no press here can move
  anybody's money; the worst it can do is take a row off a list.

  **It is still a RECORD and never a deletion**, and that record IS the way
  back: one line under the table says *"2 taken off this month: B3 · Put
  back  B11 · Put back"*. That line is the house rule's last foothold here
  — the rows are gone because the office asked twice, but a mis-press must
  not need the Supabase dashboard to undo.
- **ADD RECORD SUPPLIES THE RUN; IT DOES NOT WAIVE THE RULE**, and that is
  the whole of what keeps it from being the Count it button the office took
  off a day earlier. PALMS is where a run is timed and a plot can be missing
  one for reasons that are nothing to do with the ground — a Saringan never
  opened, a Transplanting never closed, a phone pushing an entry back. So the
  button — **+ Add record**, the office named it — opens a dialog asking for
  the **two days**, times them with `MJMPalms.diffDays` (never a second day
  count), shows the duration as it is keyed, and **refuses a run over
  `TARGET_DAYS`, naming the figure**. A -R plot is refused outright, and the
  reason is optional like the Remove beside it. The row it makes is an
  ordinary one: marked *Added by hand*, and **paid only once somebody Checks
  it**, like every other plot.

  **NAMING THE PLOT FILLS THE TWO DAYS IN**, off the same `runOf` the list
  itself is timed with — asked of one plot, so what lands in the boxes is
  what the row would have read. The office could not key a date into a
  dd/mm/yyyy box without a fight (*"日期我怎么打不到21号"*), and the days
  were in PALMS the whole time; where PALMS has the Saringan and no closed
  Transplanting — most of why a plot needs this dialog at all — only the
  second day is left to key, and the line under the box says so. Three
  things that cost an hour between them:

  - **A day the dialog filled BELONGS TO THE PLOT IT WAS FILLED FOR.**
    Keying one plot and then changing your mind left the first plot's days
    under the second one's name — a record that reads perfectly and is about
    the wrong ground. Each box carries `dataset.auto`, dropped the moment
    the plot changes; a day somebody TYPED clears that mark and is never
    thrown away, because correcting PALMS is half the point.
  - **A LINE THAT APPEARS ON BLUR MOVES THE BUTTON OUT FROM UNDER THE
    POINTER.** Blur fires on mousedown, so the panel grew between the press
    and the release: the dialog shut on the click meant to open the date
    picker and everything keyed went with it. Both self-filling lines
    reserve their room (`min-height`) so the layout cannot move at all.
  - **The backdrop closes on a click that BEGAN on the backdrop**, which is
    the seatbelt for the same thing and for a drag out of a text selection.
- **THE CLAIM FORM IS ONE TABLE: the plot, the name, the money.** It was
  two — every plot with its Saringan, its Transplanting, the days and who
  checked it, then a second headed *"CULLING INCENTIVE — WHO IT PAYS"* with
  a No. and a Rule column — and the office read the printout and said
  *"我只要看到 CULLING INCENTIVE 其他废话都不用. 表格里面我只要看到人名
  plot 和价钱"*. The dates, the days and the checker are how the office
  DECIDED, and they are all on Worker Activity → Culling Incentive, which
  is where the deciding happens; a claim form is read by somebody adding up
  money and signing it. A name the register cannot place keeps its *(NOT ON
  REGISTER)* mark — that is money this claim does not pay, and it is the
  one fault the table can carry.

  **THE PLOT IS THE KEY, AND IT IS MERGED** — *"我要plot 在前面 merge起来
  中间人名 后面价钱"*. That is not a reordering of three columns, it is the
  right unit: the incentive is earned ONE PLOT AT A TIME, RM 20 to each of
  the two and RM 50 to that nursery's own Field Conductor, so the plot is
  the thing and the people are lines under it. Two things fall out, and
  both are better rather than merely different:

  - **The money column ADDS UP to the TOTAL.** Each figure is what that
    plot paid that person, so somebody running down it reaches the total —
    where a column of per-person sums over a list of plots never said what
    any one plot was worth. **BNN alone cannot prove this**, because a
    person with one plot has the same figure either way; the test drives
    All Sections, where Rousell's RM 40 over two nurseries has to read
    RM 20 on each line.
  - **A person with no plot is not a row.** It read *"none · RM 0.00"*
    before, which is a row of nothing on a form about money. The nought is
    still in the total, where it changes nothing.

  **The break goes BEFORE a run, never inside one** — the Worker Record's
  rule for a plot, and here a break inside a run would cut the merged cell
  in half. A run too tall for a page splits at the page edge and names the
  plot again; at three people to a plot it never comes up.

  **And the merge is asked of the GEOMETRY.** A list of the strings drawn
  cannot tell one cell three rows tall from three cells carrying the same
  word, so the harness records every `rect` and every `text` with its x, y
  and page. **Counted by WHERE they are, not by how many calls there
  were**: `pdfCell` draws a fill and then a border, so a striped block
  records the same cell twice and a plain count reads two plots.
- **AND THE SCREEN IS ONE TABLE TOO, the same six columns.** It was two
  stacked cards — the plots with their dates, then who they paid — and the
  office read them and asked for the same merge: *"这里合起来 不需要分两个
  plot, started date, ended date, days, person, RM"*. On the screen the
  plot's four facts (its two days and its duration) ride in the merged
  `rowspan` cell with it, which is what the second table could never show
  beside a name. `cull-inc-pay` is GONE from the markup, not left empty.

  Four columns came off, and each went somewhere rather than being lost:

  - **Rule** (*"Every nursery · RM 20.00 / plot"*) — the figure on the
    line IS that rate, one plot at a time, so it was the same answer in
    words.
  - **Checked plots** — that is the merged Plot cell now.
  - **Checked** (who agreed it, when) — the claim form had already settled
    this one: it is how the office DECIDED, and Worker Activity → Culling
    Incentive carries it, one button away at the top of this section.
  - **Nursery** — the heading names it whenever a nursery is picked, so a
    column would be the same answer twice. It comes back as a muted line
    under the plot for **All Sections** only, which is the one case the
    heading cannot answer.

  **A plot that paid NOBODY still keeps its row**, reading *"Nobody — on
  no claim line"*. It is Checked and on no claim, which is exactly the
  thing to see; dropping it would be the quiet month this file keeps
  guarding against.

  The screen half is asked of the **`rowspan`** for the same reason the
  paper half is asked of the geometry: four cells of three, and three body
  rows, is the only way to tell a merged cell from the plot written out
  three times.

  **AND THE WIDTHS ARE PER CENT, where every other table on this page uses
  pixels.** Left unpinned, the slack all went to the two DATES — auto
  layout hands the most room to the widest content, and their HEADINGS are
  the longest words on the row — so a 90px date sat in 400px beside a plot
  squeezed into 131, and the office said *"alignment 不对 有些太大有些太
  小"*. **Pinning only the dates MOVES the fault**: the surplus then lands
  on Person, 548px for a name, which is the same picture the other way
  round. Six short values cannot fill a table told to be 100% wide, so the
  surplus has to go somewhere, and per cent is what spreads it over all
  six. Measured at 1,450px and again at 1,100 before choosing — the shape
  holds at both, which neither pixel plan did.

  **Auto layout, never `table-layout:fixed`.** The headings are `nowrap`,
  so a fixed column narrower than its own heading runs the words out of
  the cell on a laptop; auto grows and `.tbl-wrap` scrolls.

  The test asks the RENDERED widths, and asks the office's own picture:
  **a date is never the widest column on the row** — the widest should be
  the one carrying the longest VALUE, never the longest heading. A looser
  form of that ("nothing takes a third of the table") passed over the
  broken layout at 28% and proved nothing.

  **A design note NEVER goes inside the template literal.** A comment
  there is shipped markup, and one backtick in it ends the literal — which
  is what happened writing the note above, and the page died with
  `renderCullIncentive` never defined and nothing on screen saying why.
- It goes into the Monthly Payroll's Transplanting column, under each
  person's register section, and onto the claim PDF — Checked plots only.

### The rule is the OFFICE'S, and it is DATED

Who is paid and how much moved out of the code into two tables keyed on
Settings (`shared/RUN_ME_cull_monitoring_rule_dated.sql`). The office drew
the shape: a price on the BLOCK, a list of names under it with a remove on
each, an Add, and the Field Conductor rows carrying a nursery — more than
one per nursery where there is more than one.

**A PRICE CHANGED TODAY DOES NOT MOVE LAST MONTH**, and that is the whole
design rather than a detail of it — *"我什么时候改的价钱 是不会影响以前的
月份的 例如我10月改RM50变40 9月份的还是RM50"*. So the rule is not one row
saying what it is NOW, it is a rule with a HISTORY:

- **the price** — the NEWEST rate row for that kind whose `from_month` is
  not after the month being asked about;
- **the people** — every row whose `from_month` is not after the month and
  whose `until_month` is empty or AFTER it.

`loadRule(supa, ym)` takes the month, and **both callers pass their own**:
the claim passes `monthValue()`, the tab passes its `ym`. A reader that
forgot would price September off October's rule.

**REMOVE IS AN END DATE, and this is the one place the code does not do
what the office literally asked for.** They said *"Remove直接删除就可以了
错的话 我可以add回来"*, and on screen it IS a delete — the row goes, and Add
puts it back. But a row deleted outright would take the person off
SEPTEMBER too, which is the very thing the sentence above forbids. The one
row that really is deleted is somebody added and removed in the SAME month:
that row was never in force anywhere, so there is nothing to keep.

**A NAME SWAPPED IS AN END AND A START**, for the same reason — editing it
in place would rewrite the months that already paid the old one. A row that
STARTED this month is corrected in place instead, having never been in
force earlier; `wasName` / `wasNursery` / `from` ride on the draft so the
save can tell which of the two it is looking at.

**Months are `YYYY-MM`**, which is what both screens already use and what
lets a plain text comparison answer which came first.

**The first version of this file was NOT dated and the office ran it**, so
the dated file is a MIGRATION as well as a create: it adds the columns, it
gives the rate table an id where it was keyed on `kind` alone, and it turns
the first version's marked removals into end dates at the month they were
marked in. All guarded, so it does nothing on a database that starts here.
Tested on the scratch Postgres against the shape the office actually had,
not a fresh one — then run twice more to prove an edit survives.

### What moves it is on SETTINGS, because none of it was on a screen

The office asked for it in one line — *"在setting里面讲可能影响culling
incentive的东西加进去"* — and the reason it is worth having is that **not one
of these was visible anywhere**: the target of 15 days, the two names paid
on every nursery, and the three Field Conductors paid on their own. The
office could not see that Florence is paid RM 20.

#### THE ONE SCREEN THE RULE IS KEYED ON WAS THE ONE SCREEN THAT NEVER READ IT

*"为什么改不到"*. They had run the SQL, the rule was in the database, and the
Settings card drew the list compiled into the FILE — the short names,
Florence and Akbar, not the register's own spelling — put a red banner over
it telling them to run a file they had already run, and offered **NO EDIT
BUTTON**.

`loadRule` was called in exactly one place: `_loadCullIncentive`, which runs
when the Culling Monitoring sub-tab of Worker Activity is opened. Somebody
who went straight to Settings had a card drawn over a rule nobody had
fetched, and `ruleSource()` answered `built-in` — **which is what that
answer means: nobody asked.** Not "there is nothing keyed".

So **the read belongs with the draw**. `renderCullMonitoringSetting` draws
at once off whatever is in hand, asks the database, and draws again — two
draws rather than a blank card while it waits, because a space where a rate
belongs reads as a rate of nothing. `_cmRuleAsked` is per month so it does
not ask on every tab switch, is cleared on a save (which re-reads anyway),
and **is NOT set by a failed read** — a card that gave up for good over one
refusal stays wrong until somebody reloads the page. The read is skipped
entirely while `cmDraft` is set: an answer landing under a half-keyed draft
would redraw the card and throw away what somebody had typed.

**EVERY CHECK IN THE FILE WAS BLIND TO IT, and that is the lesson.** They
all booted through `?view=cull_incentive`, which opens the tab that reads
the rule — so the fixture always had it in hand before the card was drawn.
**A test that always walks in through the other door cannot see a door that
does not open.** `tests/culling_incentive.cjs` now has a `'setting'`
landing that goes to the plain page and touches nothing else; eight of its
checks fail on the previous code, the first of them in the office's own
terms (`built-in`, and no Edit button).

**IT IS THE KEYING AND NOTHING ELSE, and the six rows that went are the
instructive part.** The card opened as a REFERENCE panel: under the two
blocks it carried a six-row table — which plots are asked about (the
ledger), which nursery a plot is in (Seedling Stock), how long it took
(PALMS), a -R plot, added or removed by hand, Checked — each saying where
it is decided. The office read it and said *"这里不用show"*, and they are
right twice over. **None of the six is a lever anybody keys**, so they were
six rows to read past sitting above the two boxes that ARE keyed; and every
one of them is a rule with a heading of its own in this file, which is
where an explanation belongs.

**The heading was cut back twice behind it**, and the second cut is the
one worth keeping. It read *"Culling Monitoring — what moves it"* over
the table; with the table gone it became *"— the rule"*, because a heading
promising a list the card no longer carries is a heading somebody has to
ask about. Then the office took that off as well (*"删掉"*), and they are
right: **a qualifier distinguishes this card from another one, and there
is no other one.** It tells a reader which of the two Culling Monitoring
cards they are looking at on a page that has one. The NAME is the heading.

**The DATED line is drawn only while EDITING.** It says what Save will
actually do, so it belongs beside the Save button; a paragraph that is only
true of an edit has no business on a screen with no edit on it. That is why
the test asks for it in BOTH directions — absent in the view, present once
`cmEdit()` has run — rather than only checking it is gone.

**THE PROSE WENT NEXT, AND THE TARGET HAD TO KEEP A HOME.** What was left
above the blocks was a sentence — *"A plot that went from Saringan Anak
Bibit to the end of Transplanting in [15] days or fewer earns this. Nothing
is paid until the plot is Checked on Worker Activity."* — and the office
asked for it off (*"删掉"*), along with the four-line banner and the corner
link. **The 15 was keyed inside that sentence**, so deleting it outright
would have taken the box with it and the target would have stopped being
keyable. It moves into the shape the card already had: a bar with the
heading on the left and the figure on the right, beside the two prices.
**Three bars, three things keyed, no prose.** The Motion Study line rides
in that bar in EDIT only — somebody about to change the target is the one
person who has to know it is the same number.

**The BANNER survives as one line and only where it is true**, which after
the read is fixed is almost never. It had been four lines naming
`RUN_ME_cull_monitoring_rule.sql` — the superseded undated half — over a
rule the office had already keyed, which is the whole reason it read as
废话. And **the two cases it covers are not the same**: a read that FAILED
is a database that could not answer, a read that came back EMPTY is a rule
nobody has keyed, and only the second names a file. `ruleError()` tells
them apart — `loadRule` leaves it set on the first and null on the second.

**The corner link is gone, and EDIT took its place.** It read *"Open
Culling Monitoring →"*: this card is the RULE, the tab is the month's
plots, and that is a different job reached from Worker Activity where the
rest of that work is. Then the office asked for Edit up there off the foot
(*"edit 移动到右上角"*), which is where every other card on the page puts
its corner control, so `.cm-set-open` was never the LINK — it is the
pattern, and it outlived the door it was written for.

Three things in that move:

- **`#cm-set-corner` is an EMPTY SLOT the renderer fills**, never a button
  written into the markup. Whether Edit may be offered at all depends on
  the rule having been READ, so the one function that knows that has to be
  the one that draws it — a button sitting in the page is on screen before
  the answer is in, over a list nothing can save, and `cmEdit` refusing it
  with an alert is a button that looks live and is not.
- **The corner is empty while EDITING.** Cancel and Save are a pair that
  commits what was keyed and they belong under the last thing keyed; an
  Edit still in the corner over an open form is a third button for a state
  with no third thing to do. So the foot is empty in the view state and the
  corner is empty in the edit state, which is the whole shape of it.
- **On a phone it goes back into the flow** (`position:static` under
  560px), where `.lst-top` is a centred column — a control pinned to a
  corner narrower than the heading lands on top of the words.

The test asks for Edit in `.lst-top` **and asserts it is NOT in the body**:
a check that only looked for the word anywhere on the card would pass just
as green with it still at the foot.

**And the standing sentence on the TAB went with it** — *"A plot whose
Saringan Anak Bibit to Transplanting took 15 days or fewer earns the
incentive. Tick Checked once you have been through a plot…"*. The table
says both: the plots are listed BECAUSE they made the target, and the Check
button is on every row with the rule in its title. `#payroll-hint` is
CLEARED rather than left alone — it is shared with the four other sheets on
that tab, and a renderer that merely stopped writing would leave another
sheet's sentence sitting over these plots.

- **It reads the LIVE rule** (`MJMCullIncentive.RULE` / `TARGET_DAYS`),
  never a second copy. A card restating RM 20 and 15 days is a card that
  goes on saying so the day somebody changes them, and the test moves the
  rule at run time and asserts the card moved with it.
- **The TARGET is keyed here too, and it is ONE number.** It used to be a
  const in `shared_palms.js`, and this file read a COPY of it at load —
  `(global.MJMPalms && …TARGET_DAYS) || 15` — which quietly made the load
  ORDER decide the answer: a page that read the rule before PALMS timed
  every plot against a fallback 15 while the Motion Study beside it used
  whatever PALMS said. This card used to print a red line warning about
  exactly that.

  **PALMS owns it, everything reads it LIVE, and the warning is gone
  because nothing can drift any more.** `MJMPalms.TARGET_DAYS` is a GETTER
  on the export, `setTargetDays` is the one writer, and
  `MJMPalms.loadTarget(supa, ym)` brings in the office's. `loadRule` hands
  it straight to PALMS, and the Motion Study — which loads PALMS and
  nothing else — awaits `loadTarget` itself before it draws the label, or
  it would print one number and measure against another.

  It rides in the SAME dated table as the prices, as a third `kind`, so a
  target changed in October leaves September timing against the one it
  had. **Its unit is DAYS and not ringgit**, which the SQL says in as many
  words and the check at the end prints as `target 15 days` — a line that
  called it RM would be the one thing on that result somebody could act on
  wrongly. A target under a day is refused: it is every plot off the
  incentive at once, and nobody means to key it.

  `CULL_TARGET_DAYS` in `npayroll_script.js` was a capture of it at script
  load and was read by NOTHING — removed rather than made live.
- **A card that cannot read the rule SAYS SO** and keeps nothing stale.
  Stale rates on a card whose whole claim is that it shows the live ones is
  worse than an empty card, because it looks answered.
- **It cannot take Settings down with it.** It is a rule set once and the
  three blocks above it are the day's own work, so it renders inside its
  own try — the batch page's rule for its trailing steps.
- **The corner control uses `.cm-set-open`, not `.lst-edit`.** `.lst-top`
  is `position:relative` with its heading centred, so a control that does
  not take itself out of the flow drops onto a second line under the title
  — which is what this one did first. `.sched-dl` is the same pattern, and
  `.lst-edit` is left meaning the Edit button on the other cards.

`tests/culling_incentive.cjs` drives BOTH pages: the Check on Work
Maintenance, then the payroll fed exactly what those writes left behind —
and the Settings card, including the rename and that the keys did not move.

## A -R plot is on no PALMS screen

A -R plot is a REPLANT plot — ground a 3rd-culling transfer moved seedlings
onto — and PALMS has nothing to say about one. The office: *"plot-R
不需要出现在palms 完全不需要"*.

`isReplantPlot` is the rule, written twice: `shared/shared_palms.js` here and
`src/modules/palms/data.js` in the FC Portal (the Culling Calculator imports
that one rather than keeping its own). Change one, change the other. B4-R and
B4-R2 both go; a split area is judged by its plot.

- **ONLY THE PALMS PAGES, never the shared log.** The first version dropped
  them in `logsFromRows`, which every reader of the log shares — so Life of
  Plot and the payroll culling incentive lost their -R plots too, and the
  office said it straight away: *"不要乱改 只有关系到palms而已的不用显示"*.
  The log stays whole; the Plot Status Map and the Motion Study each read it
  through `MJMPalms.withoutReplant(...)`, and the test asserts Life of Plot
  does NOT.
- **The culling incentive leaves them out as well** — *"culling incentive也
  不会有r plot"* — by asking `MJMPalms.isReplantPlot` on the ledger's plots
  and refusing one added by hand. It still reads the WHOLE log, because what
  it leaves out is a plot to pay, and that is decided where the plots are.
- **The board's map is OPT-IN** (`skipReplant` on `MJMPlotMap.load`), because
  Life of Plot shares that map and a -R plot is real ground with maintenance
  on it there.
- **The FC Portal filters in `plotsOf` as well as where the list is built**,
  because a phone can be holding a list cached before this.

`tests/no_replant_plot_on_palms.cjs` runs both copies over the same names.
**`isReplantPlot` MOVED out of `palms/data.js`** the day a worker boundary
had to carry a replant — see below — into
`src/modules/maintenance/plotBatches.js`, which imports nothing where
`palms/data.js` pulls in supabase, so it is the only place in that repository
a plot-name rule can live without dragging a module in behind it. `data.js`
re-exports **the same function object**, which is what the PALMS screens have
always read, and the test asserts the identity rather than that the two agree
today. Its lift had to follow; and doing that **surfaced a stale check nobody
could see** — *"the PALMS board asks for it on every load"* pinned the exact
spelling of a line the office's own *"PN UNE不需要出现在这里"* had since
rewritten, and the test had been dying on a missing path before it ever got
there. It asks the PROPERTY now: every non-empty `MAP_SCOPE` carries
`skipReplant`.

### A WORKER BOUNDED TO A PLOT IS BOUNDED TO ITS REPLANT

The office, and the second sentence is the whole of why it matters: *"如果
worker做工的那天某plot-R有在 要show出来 … 月头 没有B3-R 结果15号那天B3-R出现
所以worker那边要live update B3-R 出现 如果有做B3-R就按B3-R 如果两边都有做
B3 和 B3-R都要按 是为了避免可能B3已经没有苗了 要cull了 但是B3-R没出现 他们就
会按B3 结果B3的balance其实是要被cull的"*.

**A -R PLOT IS MADE MID-MONTH, so a boundary cannot name it.** A
3rd-culling transfer lands on ground that was not a plot the day before, and
the boundary was keyed on the 1st — so the office would have to re-key every
bounded worker the morning one appears. Both key rules make this exact: the
phone's `plotKey` **keeps the dash** (deliberately — B3 and B3-R are two
plots with two balances) and the database's `worker_key` strips it, so `B3`
and `B3R` are two keys either way and **the replant sat outside the boundary
for ever**.

**WHAT THAT COST IS THE OFFICE'S OWN SENTENCE.** The replant is where the
seedlings now are; the parent is the ground about to be culled. A worker
handed only the parent ticks the parent, and the morning is recorded against
a balance on its way out — which is the figure the claim then prices.

**THE DATABASE IS THE HALF THAT DECIDES, and the screen fix alone would have
been worse than nothing.** `worker_plots()` is the single gate: the phone
lists what it returns and `worker_submit_maint` refuses a save against
anything it does not, raising 42501. Its own comment says why — *a boundary
enforced only by what the screen draws is not a boundary* — so a release
with only `workerPlotFilter` changed would show the plot and then refuse the
save, **after the walk**. `shared/RUN_ME_worker_boundary_carries_the_replant
.sql` is that half and `create_worker_portal.sql` carries the same body.

Five things in it, and three are rules this file already has:

- **IT TRAVELS ONE WAY ONLY.** A boundary naming B3 opens B3-R, because the
  replant IS the parent's own ground moved and whoever was trusted with B3 is
  who the -R plot was made out of. A boundary naming B3-R does **not** open
  B3: the office put that worker on the replant, and the parent is other
  seedlings and somebody else's morning.
- **THE ROW KEEPS THE REPLANT'S OWN SPELLING**, which is the whole point of
  the ask. `worker_submit_maint` takes the plot name back from
  `worker_plots` rather than keeping what the phone sent, so a morning on
  B3-R is filed under **B3-R** and never under B3 — the office's per-plot
  figures stay apart, and that is what lets them see the parent is empty.
- **THE NURSERY BOUNDARY STILL WINS.** A worker narrowed to UNN 2 and named
  U7 does not gain U7-R, because U7-R is in UNN 1. That is the office's own
  scoping working, and it is the line somebody would otherwise report as
  this change failing, so the check **names it as its own reason** rather
  than lumping it in with a replant nobody's parent covers.
- **An EMPTY plot list still means nobody** and **no plot list is still no
  filter**, by construction — no key matches either way, and `NULL IN (...)`
  is never TRUE, so an ordinary plot simply does not match the new branch.
  A worker with no list is most of them and is untouched.
- **The boundary is a LIST OF NAMES, not a join.** A worker bounded to `B14`
  gains `B14-R` even though Seedling Stock has no `B14` row at all. That
  fell out rather than being decided, and it is right: the office keyed the
  parent, so the replant of it is theirs.

**`worker_replant_parent` carries NO regular expression**, unlike
`worker_key` beside it, because this file is pasted into the SQL Editor —
`split_part`, `position` and `translate` do the same work.

**WHAT IS NOT CLAIMED, and it is named rather than buried: the two copies
disagree on a plot name with a SPACE in it.** `plotKey` splits on
whitespace, being also the reader for a delivery order's plot (`U15 (UPB
PREMIER HYBRID)`), so it reads `U 7-R` as `U` where `worker_key` reads it as
`U7`. Unreachable unless the office keys a space inside a plot name, and for
such a name **the boundary already mismatched before any of this** —
`plotKey('U 7')` is `U` and `plotKey('U7')` is `U7`. Closing it means moving
`plotKey`, which moves the movement-report agreement everything here rests
on. Left, and left said; the test asserts the shape instead of pretending.

**TWO THINGS OUTSIDE ALL OF THIS HAVE TO BE TRUE** before B3-R reaches any
worker, and neither is code: **`shared_plots` must carry the B3-R row**
(Seedling Stock → System Settings → Add Plot, the one door), and the office
must press **Save Schedule** after `seedReplantRounds` seeds the -R rounds,
because that function writes a DRAFT and does not publish. Without either
there is no B3-R task for anybody to tick, and the boundary is not what is
wrong.

`tests/no_replant_plot_on_palms.cjs` keeps the shared-rule half;
`Barcode_Counter/tests/a_boundary_carries_the_replant.cjs` is the phone half
and **7 of its 33 checks fail on the previous code**, the headline one in the
office's own terms (*and B3-R, which appeared on the 15th → got false*). It
**lifts `workerPlotFilter` out of the shipped file** rather than importing
it, because that module pulls in supabase and the outbox and stubbing a dozen
modules to reach one pure function is a thicker fixture than the function.
Its section 4 reads the SQL, so a release that ships one half fails here.

#### AND THE BOUNDARY WAS THE WRONG LAYER: there was no ROW to tick

The office answered the above with **不对** and their own November, and they
were right — the boundary is still owed, and it opened a door into a room
with nothing in it. **The worker's list IS the office schedule**
(`periodTasks` is `mergeWeekTasks` and nothing else), so a plot the office
could not name on the 1st has no row on the 15th whatever the database now
accepts. The phone half is written up in `Barcode_Counter/CLAUDE.md`; what
matters from THIS side is the three office facts it rests on, each checked
before anything was built:

- **`seedReplantRounds` pushes a -R plot into `NURSERY_PLOTS` off the
  LEDGER**, at the top of `autoSyncRecords`, with nobody pressing Save — so
  `applyFieldRecords`' `if (!plots.includes(r.plot)) return;` does not drop a
  B3-R record.
- **The Worker Record tick is keyed on the FIELD RECORD'S OWN id**
  (`store[rec.id]`), not on a schedule row, so the capacity is counted even
  with no planned round to pair against. Without that this would have been
  *"a plot the salary claim does not know pays nobody"* again.
- **An unpaired record is NAMED**, in `_fieldUnpaired` — *verified work that
  reached the office and attached to nothing*. So the gap between the phone
  offering a round and the office planning one is visible, and pressing Save
  Schedule closes it.

**AND THE PHONE IS DELIBERATELY LOOSER THAN `seedReplantRounds`.** That rule
seeds the rounds whose week STARTS on or after the transfer day; the phone
offers the replant as soon as something is standing in it, because the office
asked for the 15th and asked for it live. The schedule PLANS what is owed and
the phone OFFERS what a worker may record — two questions — and an offered
row nobody ticks costs nothing. Do not "fix" one to the other without asking.

**Nothing to run in the database.** `worker_plot_batches` already answers
`qty > 0` joined to `worker_plots`, so the replant's seedlings were in the
phone's hand the moment the boundary carried the plot.

## The overlay is pinned to a WRAPPER, so the wrapper has to be the photo

The office opened B11 on the PALMS board and said four words:
*PALMS的地图跑掉了*. The blue boundary sat up in the trees, well above the
plot it is drawn round.

**EVERY MAP IN THIS SYSTEM IS BUILT THE SAME WAY**, and it is the only way
the percentages in `shared_plots.map_top` can be drawn at all:

    .wrap   position:relative, SHRINKS TO THE PHOTO
      img   the nursery photo, at its own aspect
      svg   position:absolute; inset:0 — a 0..100 box over the wrapper

So the whole thing rests on one fact: **the wrapper box IS the photo box.**

**IT STOPS BEING TRUE THE MOMENT THE PHOTO IS CAPPED WITH A PER CENT.** A
percentage height against a parent whose own height is AUTO resolves to
`none` (CSS 2.1 §10.7) — so the photo renders at its NATURAL height and
overflows, quietly clipped by the frame, while the wrapper stays clamped by
whatever clamps it and takes the overlay down with it. `.pv-img` on the
plot modal carried `max-height:100%` and `.pv-inner` above it carried
`max-height:100%` as well, which is the pair that does it: one of them
resolved and the other did not.

Measured on the shipped modal: a 1600×900 aerial in a 920×396 panel came
out **509px tall with a 380px overlay**, so every polygon was drawn at
**75% of its height** — about an eighth of the nursery too high — and the
bottom eighth of the photo was cut off. That is the picture the office sent.

**THE ONE SHAPE IT GOT RIGHT IS A PHOTO WIDER THAN THE FRAME**, where
`max-width` binds first and the height follows the ratio. That is
presumably the picture it was built against, and it is why a fixture of one
photo proves nothing here: the test sweeps five aspects and the letterbox
one passes on the broken code.

`calc(var(--pv-h) - 16px)` resolves, so the photo fits, the wrapper shrinks
to it and the overlay lands on it. **The frame height is a VARIABLE** —
`--pv-h` on `.pv-map` — because the cap has to be in the same units as the
frame and a second copy of that `clamp` is how the two come to disagree.
16px is the frame's 8px of padding, top and bottom.

**THE THREE OTHER MAPS WERE ALREADY RIGHT, and they are where this answer
comes from**: `shared_plot_map.js` caps its img at `calc(<height> - 16px)`,
`operation_inventory_all.html` at `388px` and `operation_inventory_map.html`
at `calc(90vh - 266px)`. All three are real units. **The modal was the only
per cent in the system.**

**AND THE EDITOR — THE ONE THAT WRITES — WAS NEVER WRONG**, which is the
half worth knowing before anybody goes looking for bad data. A polygon
dragged over a misplaced overlay would be STORED wrong and no screen
afterwards could tell, so it was measured first: `.pd-inner` carries no
`max-height` at all, so the wrapper, the photo and the overlay move
together on every aspect. **Nothing in `shared_plots.map_top` needs
repairing.** What the editor does have is SPILL — a photo taller than about
4:5 overflows the stage and is clipped, 785px of it on a portrait — which
is a photo you cannot scroll to the bottom of while drawing, not a boundary
in the wrong place. The aerials are landscape, the office has not asked,
and the test PRINTS the number rather than failing on it, so it is a known
quantity and not a surprise.

`tests/the_boundary_sits_on_the_photo.cjs` puts five photo shapes through
the REAL modal, the REAL board map and the REAL editor and compares the two
boxes; **5 of its 16 checks fail on the previous code**, the headline one in
the office's own numbers (*photo 904×509, overlay 904×380*). Its last
section carries the rule to the two Seedling Stock maps, which are built
the same way and are not booted there. **It needs Tailwind's two wrapper
classes and its preflight `img{max-width:100%}` served in the CDN's place**,
or the board map reads as this very fault and is not — the modal and the
editor are styled by their own `<style>` and need none of it.

## Where each job is done is KEYED, and the circles are what say it

The office asked for a Setting splitting the jobs between the **Pre Nursery**
and the **Main Nursery (BNN, UNN1, UNN2)** as rows, dragged between them the
way the Team Board moves a worker, with the side bar following it — and then
narrowed it twice, and the narrowing is the whole shape of what was built:

> *"main page 不会跟着pre 和 main 分了 所以如果两边都有 当我按那个工作的时候
> 上面的圈圈就会show PN BNN UNN1 UNN2"*

> *"上面nursery的圈圈就会跟着side tab show，例如我按pnd，而后面的setting pnd
> 是drag去main nursery，上面的圈圈只会show BNN UNN1 UNN2"*

**SO THE SIDE BAR STOPPED BEING THE THING THAT SAYS IT.** It was two groups
under a Main Nursery and a Pre Nursery heading (the section below this one is
how that came to be) and both headings are gone: it is ONE list of eight jobs,
alphabetical, with every job in it whatever row it sits in. What says where a
job is done is the **nursery circles**, which can say it about the job
somebody actually has open — and a heading saying it again over a list is the
same answer twice, in the place with the least room for it.

**TWO ROWS WERE ASKED FOR AND THERE ARE THREE**, and the office's own next
sentence is why: *如果两边都有*. A chip that lives in exactly one cell is
right for a WORKER — a person works at one nursery — and wrong for a JOB,
since one job really is done in both places; two rows could not hold a state
the office had already described. So **Both** is a row of its own, which keeps
the gesture to the one thing they asked for (a drag, nothing else) and makes
every state reachable. It stands empty rather than hiding, for the same reason
the Team Board keeps a company section's column standing empty: it is where
something IS dragged.

**THE SCOPE IS STORED, NEVER THE NURSERY LIST.** `main` means whatever the
main nursery is, so a fifth nursery added next year is picked up by every job
scoped to it without anybody re-keying eight rows. `scopeNurseries` derives
the four from `MAINT_NURSERIES`, so there is no second copy of which of them
is the pre nursery, and `MAINT_NURSERIES` is also what fixes the ORDER the
circles are drawn in.

**NOTHING TO RUN IN THE DATABASE.** It is one `nops_maint_config` row per job,
`job_scope:<job>` in `key` and `pre` / `main` / `both` in `txt_value` — the
table that was made, in its own file's words, *"in a shape that will hold the
next such setting without another migration"*, and this is that setting. A
database old enough to lack `txt_value` refuses the whole select, which the
fallback turns into no rows, so every job reads its default; and the SAVE
**refuses** rather than dropping the column and writing eight rows that say
nothing, naming `shared/RUN_ME_nops_maint_config.sql`.

Six things in it, four of which are rules this file already has:

- **AN ABSENT ANSWER IS NOBODY HAVING BEEN ASKED.** `JOB_SCOPE_WAS` is
  exactly where each job has always been — Seed Planting & Hyplug in the Pre
  Nursery, the other seven in the Main Nursery — so an unkeyed database, an
  unreadable one and one with no `txt_value` all behave identically to the
  page before this existed. Section 1 and section 6 of the test are that.
- **SAVE WRITES ALL EIGHT, defaults included**, which is not seeding a
  default into an unasked row: pressing Save IS being asked. A board half
  keyed and half falling through to the code is two rules for one screen.
- **A DRAFT WRITES NOTHING.** Eight round trips, one per chip somebody tried,
  is a board that fights back — and a move stored before Save cannot be
  cancelled. Same Edit / Cancel / Save shape as the three blocks above it.
- **A NURSERY SOMEBODY CHOSE IS NOT WALKED AWAY FROM THEM.** The scope moves
  the picked nursery when the job open does not have it, so without
  `_nurseryChosen` opening Seed Planting from UNN 1 and going back to P & D
  would land on BNN. A nursery the scope FORCED is deliberately not recorded
  as a choice.
- **THE SIDE BAR IS ORDERED AT RUN TIME**, by `orderJobSubnav()`, because the
  labels are translated: P & D sorts before Transplanting in English and
  Pemindahan before Racun in Malay, so `applyLang` re-orders it. The order in
  the markup is only what shows before the script runs.
- **THE BOX IS FOUND THROUGH A JOB BUTTON, never by `.pn-sub`.** There are
  TWO of those bars — Work Record's list/chart is the other — so
  `querySelector('.pn-sub')` answers with the one that is not this, the
  reorder finds none of its own buttons in it, and the side bar silently goes
  on in the order it was written. That is exactly what the first version did,
  and the test caught it. `_syncSubNav` names the same trap in its own
  comment, which is why it takes the exact set of ids it owns.

**WHAT IT COSTS, and it is the one honest gap: the Seed Planting sheet does
not read the nursery at all.** Its rows are keyed on the batch and the job and
on nothing else, so it reads the same whichever circle is on — which is true
while the Pre Nursery is its only circle, and a lie the moment somebody drags
it onto a row offering three more. The line over the sheet therefore names the
nursery that is PICKED once the scope is wider than the pre nursery, rather
than going on saying Pre Nursery over BNN circles. **What the nursery will
then DECIDE is the name list**, which is the half the office asked for next:
*"seed planting那边就会show workers (show by nursery first)"*.

`shared/CHECK_which_nurseries_each_job_is_on.sql` prints every job, what is
keyed against it, which circles that draws, and whether anything is stored
under a job or a value the page does not read.
`tests/where_each_job_is_done.cjs` drives the real page and the REAL drag —
a `DragEvent` dispatched at the chip and the row, which fires the inline
handlers exactly as a mouse does, because a drag simulated by setting the
draft would prove nothing about the board. **22 of its 40 checks fail on the
previous code**, each by name: every reader is guarded, since a test that dies
on the previous code proves nothing about it.

### Who is on each job is KEYED too, and a group is a cell of the Team Board

The office: *"I drag the BNN-Worker to PxD part. So the worker activity for
pxd worker name list will show all BNN worker name."* The worker columns on
Worker Activity used to be ONE answer per nursery — its general workers off
the payroll register — for P & D, Manuring, Weeding, Interrow, Loading and
Transplanting alike. **Settings → Worker List for Each Job** is a table of
those six jobs down the side and the four nurseries across, with the Team
Board's groups above it (*BNN · Workers 12*, *BNN · FC 1*, *UNE · Workers
5*). Drag a group onto a cell and every person in it is a column on that
job's sheet for that nursery.

- **A GROUP IS A SECTION AND A ROLE**, `BNN|General Worker`, which is a cell
  of the Team Board. **Only groups are stored, never names**, so somebody
  moved on the board moves here with nothing re-keyed, and a worker hired
  next month is on every job their group is on.
- **"Workers" is the page's OWN general-worker rule**, handed into
  `shared/shared_job_crew.js` rather than restated, so *BNN · Workers* is
  exactly the list BNN's sheet showed before (the per-worker switch and the
  unlabelled-nursery fallback included). Every other role is matched exactly.
- **ONE GROUP GOES ONTO AS MANY CELLS AS IT IS DRAGGED ONTO** — a crew can
  do several jobs — and the × takes it off. A cell greyed `—` is a job Where
  Each Job Is Done says is not done there. **A drop onto an EMPTY cell gives
  that cell exactly what was dropped**; see the sub-section on the defaults
  coming off, which is where that changed and why.
- **NOTHING KEYED IS THE OLD LIST**, and the cell is EMPTY — it was drawn as
  the nursery's own Workers marked *default* until the office took the
  eighteen of them off. Save writes a cell nobody dragged into as
  **`default`** (read as no row at all), so a nursery whose register is empty
  keeps the old `nops_maint_workers` fallback. An emptied cell is saved as
  `''`, which is an answer: nobody.
- **THE CLAIM PAYS THE SAME LIST.** `jobWorkers(n, job)` on the page and
  `maintJobNames(n, ym, code)` in `npayroll_script.js` both ask the shared
  file; a tick under a name a job's list does not hold has no column on the
  sheet and is not paid on the claim. The claim gives a line to everybody on
  ANY job of the nursery (`maintClaimNames`). The Worker Record PDF draws
  each job with its own columns.
- **It fails open**: a register that cannot be read leaves every job on the
  old list.

Storage is `nops_maint_config`, one row per nursery per job, key
`job_crew:<NURSERY>:<job>`, groups in `txt_value`. **Nothing to run in the
database.**
`ROLES` in the shared file is the third copy of the Team Board's
`BOARD_ROLES` — change one, change the others.

#### THE JOBS THAT TAKE NO GROUP ARE ON THE CARD, SAYING SO

Seed Planting and Culling Monitoring were left off, which was right at the
time, and the card did not say it — so the office counted the sheets on
Worker Activity against the rows here and asked: *"这一部分少了culling和
seed planting 吧"*. **A LIST THAT IS QUIETLY SHORT READS AS A LIST WITH A
BUG IN IT**, the shape this file keeps finding, and somebody having to ask
is the proof it cost something.

**SEED PLANTING HAS SINCE JOINED THE DRAGGABLE ROWS** — the section below
is that, and it is why the reason given for leaving it off was only half
right. **Culling Monitoring is the one that cannot**: it pays NAMED PEOPLE
AT THEIR OWN RATES — RM 20 to each of two on every nursery and RM 50 to
that nursery's own Field Conductor — and a group carries no price, so this
card could not hold the rule even if it held the names. It is set on the
**Culling Monitoring** card above.

Three things in it:

- **IT IS DERIVED**, never a second hand-written list: whatever Worker
  Activity has and `MJMJobCrew.JOBS` does not (`_jcElsewhere`). A ninth sheet
  added next year turns up here by itself rather than going quiet again, and
  section 5 of the test asks it as *every sheet is on the card* rather than
  naming the two — a check that named them would be short in exactly the same
  way the card was.
- **THE DROP IS THE THING THAT MUST NOT WORK.** A row that merely LOOKS
  different while still taking a group would write a crew nothing reads,
  which is worse than the silence it replaced. The row carries no
  `data-cell` and no drop handler, and the test asserts both and that Save
  writes no row for either job.
- **ONE cell across the nurseries**, because the answer is not per nursery:
  neither is set here at all. Four columns repeating one sentence is noise,
  and the row beside it on Where Each Job Is Done — which has always listed
  all eight — says which nurseries the job is done in.

**Nothing to run in the database.** Section 5 is 10 checks and **5 fail on
the previous card**, the first in the office's own count: six rows against
eight sheets. Its sheet list is read off the side bar **through one of its
own buttons** (`#pn-subtab-pd`.closest), never by `.pn-sub` — there are two
of those bars and the other is Work Records, which answered the first run
with *Monthly Watering Record* on it. `PAYROLL_VIEW_KEYS` is no use to it
either: a script-scope `const` is not on `window`.

#### AND CULLING MONITORING IS EDITED ON THIS CARD TOO, by dragging people onto it

*"culling monitoring也要在这里改"*, then *"我drag admin and FC过去culling
monitoring 这里就会出现他们的名字"*. The row no longer only points at the card
above: it shows the two lists, **ADMIN** (paid on every nursery) and **FIELD
CONDUCTOR** (paid on their own nursery), and in Edit it takes a drop.

- **A GROUP DROPPED HERE IS ITS PEOPLE, BY NAME** (`jcCullDrop`). The rule
  pays named people at their own rates, so the group is not stored: who is
  in it today is added to the draft, exactly as + Add would. An FC group
  goes on the Field Conductor list for its own nursery; any other group
  (Admin) on the every-nursery list. A name already on that list is not
  added twice, asked through the claim own `resolveName` because the rule
  spells names short.
- **ONE DRAFT, ONE WRITER.** The row edits `cmDraft`, the same draft the
  Culling Monitoring card edits, and `jcSave` hands it to `cmSave` FIRST, so
  a change made here is DATED like one made there (starts this month, a
  removal is an end date) and a refusal keeps both drafts on screen.
  `viaJc` on the draft says which card edits it; the card above reads it as
  its saved self until Save, so there are never two Save buttons over one
  change.
- **IT IS GROUP CHIPS, LIKE EVERY ROW ABOVE, AND ONLY WHAT WAS DRAGGED**
  (*"要跟上面的一样"*, *"不要自带名字"*, *"不要preset"*). It shipped for an hour
  as name pickers and then as name chips; the office took both off. The row
  shows the Team Board groups dragged onto it (`OTHERS · Admin`, `UNN 1 ·
  FC`), stored as ONE `nops_maint_config` row, `cull_monitoring_groups`, and
  nothing until somebody drags. The NAMES are on the Culling Monitoring card
  above (*"上面的culling monitoring setting那边才会需要show 名字"*), which shows
  the draft live as groups are dropped. A cross takes the group off the row
  and its people off the rule. People already on the rule before anybody
  dragged stay paid and are on the card above, not chips here.
- **THE GROUP IS FOLLOWED, BOTH WAYS, AND IT IS DATED** (*"这个东西是live的
  但是不影响前面的月份"*, *"什么月份改就影响什么月份 但是在那个月份里的所有
  变动都是live的"*). On each load of the Setting page, `_cullFollowGroups`
  makes the rule the people standing in the dragged groups: somebody new in
  a group is ADDED from this month, and somebody no longer in any dragged
  group of their kind is ENDED at this month (a row that started this month
  is deleted, it was never in force anywhere). Earlier months are fixed.
  Asked per KIND: the FC list is followed only once an FC group is dragged,
  the every-nursery list only once another group is, so a list nobody has
  dragged for is left as it stands. **What it costs:** a person on the rule
  whose group is not dragged here comes off from this month; dragging their
  group back on puts them back for the whole month.
- **THE CULLING MONITORING CARD EDITS PRICES AND THE TARGET ONLY**
  (*"为什么可以drop down? 已经跟着底下的逻辑了"*). Its names are shown, never
  picked: no dropdown, no Add, no Remove, which were a second writer of the
  list.

Section 7 of `tests/each_job_has_its_own_worker_list.cjs`. Nothing to run in
the database.

#### AND SEED PLANTING TAKES A DRAG, which is NOT what the other seven do

Told that dragging a group onto Seed Planting would first need PN workers
registered on the Team Board, the office corrected the premise rather than
the answer:

> *"pre nursery 是没有工人的 是由别的职位轮流去做 但是有些职位不能做 所以
>   要drag"*
>
> *"drag了后 当admin要选这个月轮到谁做的时候 可以在seed planting那边drag
>   down这个月是谁做"*
>
> *"例如我drag BNN worker UNN1 worker UNN2 worker 过去seed planting, admin
>   drag down 可以看到这三个职位，她可以选这个月是谁"*
>
> *"选了后 名单就会出来 admin就可以tick 人"*

**THE PRE NURSERY HAS NO CREW OF ITS OWN AND NEVER WILL.** The Team Board
bears it out — PN carries one Field Conductor and no Workers — so the
earlier note was wrong to read that as *there is no group to drag*. Other
positions **TAKE TURNS**, and not every position may, which is a question
the Team Board can answer perfectly well: it just is not answered by the
section a person is filed under.

**SO THE GROUPS SAY WHO MAY BE PICKED, AND THE MONTH LIST IS STILL THE
COLUMNS**, and that split is the whole of the design rather than a detail
of it. On the other seven jobs the groups ARE the columns. Here they narrow
the sheet's own **Add worker** dropdown, and the office goes on picking this
month's people exactly as they asked to in the first place (*"这个月的工人
名字需要manual key"*). **轮流 is why**: making every eligible person a column
would put forty names on a sheet that already scrolls sideways at eight, and
the figures would say who actually did it anyway. Two writers of the columns
was the fault the old note feared; there is still only one.

Five things in it:

- **THE OPTGROUP IS THE GROUP** — *"可以看到这三个职位"*. Narrowed, the
  dropdown is grouped as the office dragged it (`BNN · Workers`), not by the
  raw register section; unnarrowed it is the section, exactly as before. So
  what they read there is what they put there.
- **THE DEFAULT IS NOT A GROUP, and it could not be.** Every other job falls
  back to its own nursery's General Workers; `PN · Workers` stands for
  nobody. So the cell draws *Everybody on the register — drag a group to
  narrow it* — **the one cell in the table that says its own fallback**,
  because it is the only one the line under the table does not cover, and a
  blank cell there reads as a job nobody can be picked for. **An EMPTIED
  cell here saves as DEFAULT**, deliberately NOT the other seven's answer,
  where an emptied cell is `''` meaning nobody: nobody here is a dropdown
  with nothing in it, which is a sheet that cannot be used, and the office
  drags to NARROW rather than to close.
- **`onReg` IS THE WHOLE REGISTER EITHER WAY.** It is what keeps a name out
  of the *Last month* band, so narrowing it would hand back under that
  heading exactly the people the office had just excluded.
- **A PERSON IN TWO GROUPS IS OFFERED ONCE**, under the first that holds
  them — the rule `crewRows` already follows for a column.
- **IT FAILS OPEN.** No keyed groups is nobody having been asked, and an
  unreadable register has no groups to resolve; both offer everybody, which
  is what this dropdown did before the drag existed.

**Nothing to run in the database.** It is one more `nops_maint_config` row,
`job_crew:PN:seed_planting`, in the shape the other seven already use.

`tests/each_job_has_its_own_worker_list.cjs` drives the real card and the
real drag, opens the sheet and reads its columns, and lifts the claim's
`maintJobNames` out of the shipped file; **11 of its 47 checks fail on the
previous code**. Section 6 is the office's own example, and the check that
earns its place is **`eligible is not the same as on the sheet`**: two
people are made eligible and the sheet shows NEITHER until one is picked.
Without it every check would pass just as green on a build that made the
groups the columns, which is the one reading this is not.
**Its picker had to learn to WAIT** — the sheet loads its month
asynchronously, so the first open has no dropdown while every later one
reads a cached month and answers at once, and a check that did not wait
would be reading the race rather than the rule.

#### THE DEFAULT CHIPS CAME OFF, and taking the PAINT off is not taking the RULE off

The card opened with a dashed `BNN · Workers DEFAULT` chip in every cell
nobody had keyed — what that cell answers today, said on the cell. The
office counted eighteen of them and took the lot off in one line:
*"default的全部不要 我自己drag"*.

**THEY ARE RIGHT ABOUT THE SCREEN.** The one question this table is read
for is WHICH CELLS HAVE BEEN SET, and eighteen identical chips make a table
nobody has ever touched look completely full — the cells that ARE set have
to be picked out of a wall of cells that only look set. An empty cell
answers it at a glance.

**WHAT MUST NOT CHANGE IS WHAT AN UNTOUCHED CELL DOES**, and that is a
different sentence from what it DRAWS. An absent answer is nobody having
been asked: `jobWorkers` falls back to that nursery's own list for a cell
with no row, exactly as every sheet did before this card existed. Reading
the removal as *unkeyed means nobody* would empty six jobs in three
nurseries, and the claim with them, between the deploy and the office
finishing eighteen drags. So this is the paint and not the rule.

Two things did move, and both fall out of the chip being gone rather than
being a second decision:

- **A DROP ONTO AN EMPTY CELL GIVES WHAT WAS DROPPED.** It used to be added
  to the default, which was honest while the default was a chip sitting in
  the cell and is a lie once the cell is blank. **What it costs:** dragging
  UNE onto BNN P & D now REPLACES BNN's own workers rather than standing
  beside them, and keeping both is two drags. It is also the office's own
  first sentence working as written — drag BNN Workers onto P & D and the
  sheet shows exactly BNN's workers.
- **A CELL DRAGGED TO EXACTLY ITS OWN NURSERY'S WORKERS IS STORED
  LITERALLY**, where `isDef` used to serialise it as DEFAULT. That was
  invisible while the default was drawn as a chip; with the chip gone it
  would read as the drag being thrown away on the next load.

**THREE EMPTY STATES, THREE APPEARANCES**, because two of them are opposite
answers and one blank cell cannot stand for both: nothing dragged (the
sheet is unchanged — blank in view, a faint *Drag a group here* slot in
edit), every chip taken off (**Nobody**), and a job whose default is
everybody (its own sentence, above).

**SAID ONCE, NOT EIGHTEEN TIMES.** The chips were one sentence written into
every cell; it still has to be said somewhere, because an empty cell and a
cell reading Nobody look near enough alike and one of them pays nobody. One
muted line under the table: *A cell with nothing in it is unchanged — that
job keeps the list its sheet has always used. A cell reading Nobody is an
answer.*

**AND THE PEOPLE-COUNT CAME OFF THE PALETTE CHIPS** — *"名字后面的人数也不
用"*, the same pass. It read `BNN · Workers 9`, which is how many that group
stands for TODAY: a figure that moves with the register, is not what
somebody dragging is choosing between, and put a second number on every one
of nineteen chips. **The names are still on the hover**, which is where a
question about who is in a group is actually answered, so nothing was lost
but the badge. `.jc-n` went with it rather than being left in the
stylesheet.

##### AND THE NURSERY COLUMNS WENT, because the CHIP is the nursery

The table was a column per nursery and a cell per (nursery, job). The office
took the columns off in one line: *"我上面已经有PN BNN UNN1 UNN2的分类了
底下不需要再分"*.

**THEY ARE RIGHT, AND IT WAS THE SAME ANSWER TWICE.** The palette above is
already laid out section by section, and every chip is SPELLED with its
section — `BNN · Workers`. So a BNN column holding a chip that says BNN told
a reader nothing they did not already have, and it cost **thirty-two cells**,
nearly all of them empty, to tell them. It is `Job | Who does it` now, one
cell a row.

**SO THE DROP WORKS THE NURSERY OUT OF THE GROUP** (`_jcTargets`).
`BNN · Workers` dropped on P & D is keyed against BNN and nowhere else —
exactly what dropping it in the BNN column did. **A group whose section is
not one of that job's own nurseries** — UNE or OTHERS, or any of the three
on a Pre Nursery job — has no sheet of its own to land on, so it goes on
EVERY nursery the job is done in. That is the crew that comes over to help,
and it is also what already makes Seed Planting work: BNN, UNN 1 and UNN 2
Workers dropped on a PN-only job all land on PN. Dropping such a chip on
NOTHING would be a chip sitting on the card doing nothing.

**THE STORAGE DID NOT MOVE.** It is still one `nops_maint_config` row per
nursery per job, so `jobWorkers`, `maintJobNames`, the claim and every answer
the office has already saved are exactly as they were — only the card's
drawing and its drag changed. The test's section 4 keeps `BNN:pd` as its
fixture key and says so, because that one IS the storage and not a cell.

Three things fall out:

- **THE ROW SHOWS THE UNION** (`_jcRowGroups`), each group named once
  however many of the job's nurseries hold it — and `keyed` beside it is
  what still tells an untouched row from one somebody emptied, the two
  being the same empty cell and only one of them paying nobody.
- **THE × TAKES THE GROUP OFF EVERY NURSERY IT IS ON.** Clearing one of
  them would leave a chip on screen that looks removed and sheets that
  still have those people.
- **WHAT IT COSTS, named rather than buried:** the column used to let the
  office put UNE on BNN's P & D and on neither of the other two. One cell
  cannot say that, so UNE now goes on all three. An offered column nobody
  ticks is paid nothing — the ticks are what the claim reads — which is
  what makes the looser answer safe. The day they want it narrowed, the
  answer is a nursery on the CHIP and not a column back on the table.

The note under the table says the rule, because the columns were what used
to say it. **60 checks and 26 fail on the previous card**; the headline ones
are *the table has no nursery columns* and *UNE, which is on no P & D
nursery, was keyed against all three*. **Nothing to run in the database.**

**Nothing to run in the database.** The whole of it is on the card.
`tests/each_job_has_its_own_worker_list.cjs` is 56 checks and **10 fail on
the previous card**. Section 2b is the pair that says the rule survived the
paint: **Save with nothing dragged writes DEFAULT everywhere and moves no
sheet**, and a drag of the nursery's own Workers comes back as a chip
rather than vanishing. Its *a drop before Edit does nothing* check had to
start asking for the DRAFT as well — an empty cell before and an empty cell
after is true whatever the gate did.

### Worker Activity was two parts, and Seed Planting is the Pre Nursery one

**The two headings this section is about are GONE** — see above. Everything
else in it stands, and it is why the Pre Nursery sheet is one entry.

The office asked for Worker Activity to read as two parts: **Main Nursery**
(the seven sheets that were there) and **Pre Nursery**, which has one,
**Seed Planting**. The two headings were `.pn-subgroup` lines inside the
existing `.pn-sub` list, and they are headings, not buttons.

**The rows are the batch report's, ONE PER BATCH.** Seed Planting on the
batch page writes one `Planted` row per tray, dated with the day keyed on
that tab. This sheet adds a batch's trays together and shows the TOTAL
planted, against the batch's planted date. The office was explicit:
*tray完全不用管 跟着batch 就可以了 直接show total planted qty*. The first
version had a row per tray per day, and its table (`nops_seed_planting_workers`)
is kept but no longer read. The date rule is the Transplanting Report's:
`transaction_date`, else a `Date:` in the remark, else `created_at`.
`seedPlantingRows()` is the rule and it is pure, so the test drives it
directly.

**A batch can be ADDED TO A LATER MONTH by hand.** Seedlings sown on the
last days of a month come too late for that month's payroll. 277 was sown on
28 Sep and is October's work. `nops_seed_planting_batch_month` holds one
month per batch, and `seedPlantingMonthOf` sends the batch there and ONLY
there: it leaves the month its date would have put it in, and that month
says where it went (*Moved out of this month: 277 → Oct 2026*). A batch on
two sheets would be counted twice. Figures are kept by BATCH, so whatever
was keyed goes with it. Taking the batch off deletes the move and nothing
else.

**The NAMES are one list per month**, in `nops_seed_planting_names`, picked
from a DROPDOWN (*add worker & add batch 用drop down的方式*): everybody active
on the payroll register, by section — the Pre Nursery crew is filed under
whichever nursery they belong to, so the PN section alone came back empty —
then last month's names the register cannot place, then an Other that opens
a box. Add batch is a dropdown of the batches planted in the two months
before this one, newest first. A month with no list offers last month's
in one press. A name with figures against it cannot be removed until those
figures are cleared, because its column would only come back as a name off
the list. A figure saved under a name that is no longer on the list still
gets a column, marked ⚠.

**THE ADD WORKER DROPDOWN IS THE POSITIONS, and picking one draws its people
as TICKS** — *"我在setting里面放了BNN UNN1 UNN2 worker 所以这里的选项也只有三
个"*, *"选了后 就出现namelist去tick它"*. The groups are the ones dragged onto
Seed Planting on Worker List for Each Job (by register section where none
are), then Last month; Add takes every name ticked. It was one dropdown of
people under optgroups, and the skinned select draws no optgroup, so the
office saw a flat wall of names. `_spBands` is what was drawn.
**And it is FLEXI** (*"选了BNN worker然后就不能选UNN1 worker了 我要flexi的"*):
a group picked stays OPEN under the dropdown, the dropdown goes back to its
prompt and stops offering the open ones, ticks ride across groups and
redraws (`_spPick`), and one Add takes them all. The *Use last month names*
button came off (*删掉*); last month is a group in the dropdown instead.
**And there is no standing Add button on either bar** (*"add worker add batch
不用 直到选的时候 按confirm就直接下去"*): Confirm appears once a position is
open, Other is picked, or a batch is chosen, and it does what Add did.

**Each worker keys their own figure**, as the office chose (*每人填自己种的数量*).
The figures go into `nops_seed_planting_batch_workers`, one record per
batch (`shared/RUN_ME_seed_planting_workers.sql`), with the ledger figure
saved beside them. The ledger is only read. The last column but one says
whether what was keyed adds up to the batch.

Three things in it:

- **It always reads the Pre Nursery**, whatever nursery is picked at the
  top. Seed planting is only done there.
- **CHECKED IS WHAT PAYS IT, and the money is on the PAYROLL only.** *"图一只
  show qty, after checked, 这份表格会flow 去图二, 新加一个tab - seed
  planting"*, then *"tab里面才会有价钱"*. Work Maintenance shows quantities
  and a Check per batch; a checked batch is shut (boxes disabled, and the
  save refuses too). The Nursery Payroll's **Seed Planting** tab
  (`renderSeedPlanting`, `seedPlantingClaim`) prices the CHECKED batches,
  each worker's own seeds times the rate, and NAMES the batches keyed and not
  checked. The rate is the Piece Rate row with Used For *Seed Planting*
  (`category = 'seed_planting'`), seeded at **RM 0.02 a seed** by the SQL only
  where none exists; with none at all the tab uses 0.02 and says it is the
  default. A trigger (`nops_seed_planting_clear_check`) takes the tick off a
  batch whose figures change after it was checked, from any screen.
  **It is not on the Monthly Payroll yet**: the names are hand-picked, not
  register rows, so nothing yet joins them to a person's month.

  **A WORKER IS A ROW AND A BATCH IS A COLUMN, AND IT WAS TURNED OVER FOR A
  DAY.** The office asked for the turn and the two buttons in one line —
  *"这里也要有verified button 和 print button，我要横向的 batch是row 工人是
  column"* — so the claim was redrawn with a batch down the side. They looked
  at it and asked for it back in the plainest words there are: *"算了做回之前
  的 batch和人名交换"*. They are the ones reading it; that is their call to
  make, and the buttons were not retracted.

  **The one thing kept from the turn is the planted DAY**, which moved up
  into the batch's own HEADING. The columns are in date order and the day is
  what says why — a fact about a whole column, in the place a fact about a
  whole column belongs.

  **`seedPlantingClaim` returns BOTH shapes** — `people` is the rows and
  `rows` is the per-batch figures behind the columns (the heading's day, the
  foot's total). Built in the one function rather than one being worked out
  again on the page: a screen and a PDF deriving the same thing separately is
  two chances to get it wrong, which is the whole reason the turn and its
  reversal were each one edit.

  **ONE BUILDER, TWO BUTTONS** — `_seedPlantingPDF('save'|'print')`, the Seed
  Audit sheet's rule, because two drawings of one report drift. Print is what
  the office asked for and goes through a hidden iframe (a popup blocker eats
  a new tab); the download icon is what the three claim sheets beside this
  one carry.

  **THE SHEET GROWS DOWN NOW, SO THE HEAD IS REPEATED.** A planter is a row
  and a month can be worked by thirty of them; a second page of figures under
  no column headings is a page of numbers nobody can place. `drawHead()` is
  called on every page, the rule the Work Maintenance and Transplanting
  claims already follow, and **nothing is drawn into the footer band** — the
  fault the Seed Audit sheet had to be corrected for after the office found a
  row eaten off the foot of page one. It reads identically on paper: the row
  is in the file and the printer trims it. It still widens SIDEWAYS if it has
  to, a dozen batches being a column narrower than its own heading —
  `pdfDoc` takes a `format`, defaulting to A4 so every other caller is
  untouched.

  **AND IT HAS THE VERIFY STRIP**, `seedplant` in `LOCK_SHEETS` with an
  EMPTY scope: seed planting is only ever done in the Pre Nursery, so there
  is no section to read, and `scopeLabel` says *the Pre Nursery* rather than
  *all sections* — a strip offering a choice that does not exist is a
  question. **Nothing to run in the database**:
  `mjmnpayroll_verifications.sheet` is plain TEXT with no CHECK constraint,
  so a new sheet name needs nothing. **What verifying here does NOT do** is
  freeze the claim: this page writes nothing, the figures are Checked on
  Work Maintenance where this lock does not reach, so a batch unchecked
  there after signing still moves it. `maint` solves that with a snapshot
  and this does not — the day a signed claim is found to have moved is the
  day to add one.

  **The test's jsPDF stub was `class { constructor() {} }`**, which takes
  anything — and a stub that takes anything signs off a form that cannot be
  drawn, which is exactly how the Work Maintenance claim stayed unprintable.
  It is the strict one from `claim_form_fits_its_jobs.cjs` now. 14 checks
  fail on the previous code.
- **No "added by hand" tag** on a moved batch, nor the "Added by hand"
  line and remark on Culling Incentive: *"不用show added by hand,包括 culling
  incentive那里的remark"*. The records still carry them. **It took a second
  pass to finish**: the line came off the Work Maintenance tab and was left
  on the NURSERY PAYROLL's Culling Monitoring table, where the office found
  it and said 删掉 again. Same judgement in both places — that table is what
  is being PAID, a plot added by hand is paid exactly like every other, and
  how it came to be on the list is the DECIDING, which lives on Worker
  Activity with the record, the remark, who made it and the button that
  undoes it. The nursery line stays: that is which nursery the money comes
  out of, which is a question about the claim.
- **Before the SQL is run, the rows still show** with every box disabled,
  and the hint names the file to run. A sheet that went empty over a
  missing table would read as a month nobody planted.

`tests/seed_planting_is_pre_nursery.cjs` holds the sidebar, the date rule,
the sheet, the Check, the dropdowns, the PDF and the no-table state;
`tests/seed_planting_is_paid_when_checked.cjs` holds the payroll tab.

### The Pre Nursery has TWO jobs, and they are ONE sheet divided top and bottom

It had one, tanam biji benih, and the office added a second: *"这个工作是
tanam biji benih 现在我要加多一个工作是Mengisi tanah ke hyplug RM0.027 per
biji"* — filling the hyplug trays with soil, which happens BEFORE the seeds
go in and is paid by the same unit, a biji.

**WHERE THE SECOND JOB GOES WAS ASKED, ANSWERED ONE WAY, AND REVERSED** —
the third layout in this module the office has turned round (*"算了做回之前
的"* was the last), which is the argument for asking rather than the argument
against. It was built as its OWN SHEET beside Seed Planting under Pre
Nursery, on the reasoning that their screenshot already scrolls sideways at
eight workers so a second group of eight would be sixteen columns nobody
reads across. The office looked at the two side bar entries and said it in
one line: *"不要分开 放一起 分上下两部分就好 flow进去payroll system的时候也
是一样 分上下就好 不要分开"*.

**They are right, and the reason the sideways argument failed is that it was
about the wrong axis.** Two jobs side by side would be sixteen columns; two
jobs ONE UNDER THE OTHER are the same eight columns twice, which costs
height — and a sheet already scrolls down. What the switch bought was never
room, it was a second place to be, and the two jobs are keyed in one sitting
by one person off one tray of batches.

So, on BOTH screens:

- **Work Maintenance: ONE sub-tab under Pre Nursery**, labelled *Seed
  Planting & Hyplug*, drawing one table whose tbody carries a band per job —
  `.sp-job-row` naming the job, `.sp-head` its own quantity heading, the
  rows, then `.sp-sub-row` with that job's own total.
- **Nursery Payroll: ONE claim**, both jobs on one sheet of paper under one
  signature, each at its own rate with a grand total under them. That half
  was already this shape and did not move.

**THE KEY DID NOT MOVE.** `seed_planting` is still what the view is
addressed by (`SP_VIEWS`), so a link or a bookmark carrying it opens the
sheet; only the label changed. Same rule as System Setting, for the same
reason — a label that takes its key with it reads every tick the office ever
set as unset. `hyplug_soil` was a view of its own for a day and is now in
`PAYROLL_VIEW_KEYS` nowhere.

**WHAT THE TWO SECTIONS SHARE IS EVERYTHING EXCEPT THE FIGURES**: the same
batch rows off the ledger, the same month moves, and the SAME NAME LIST —
the crew that fills the trays is the crew that sows them, and a second list
would be the same names keyed twice and drifting apart. What differs is the
figures, the Check and the rate.

**SO THE COLUMNS HAVE TO LINE UP, and that is what stacking actually costs.**
`spWorkerColumns` is asked about BOTH jobs rather than the one being drawn,
so a name keyed against the soil filling and not the sowing still has a
column in both bands. Without it the lower section would be one column
narrower than the upper and the two would read as two tables sharing a
scrollbar, which is the thing the office asked to be rid of.

**EACH TOTAL NAMES ITS JOB.** Two `Total (Capacity)` rows of the same weight,
one above the other, is how somebody signs for the wrong one — the rule the
nursery payroll's own two figures already follow. The PDF goes further and
starts each job on its OWN PAGE: a band mid-sheet is a heading somebody reads
past, where a page turn is not.

**`SP_JOBS` is the list and `_spJob()` is gone.** There is no job on screen
to read any more — the renderer walks the two and every handler takes the job
as its first argument (`setSeedPlantingQty(job, ri, wi, v)`,
`toggleSeedPlantingCheck(job, ri)`), so a cell cannot be keyed against
whichever band happened to be open.

**THE JOB IS A COLUMN, NOT A SECOND TABLE.** A table of the same shape
beside the first is two readers, two writers, two triggers and two sets of
policies — the thinner-copy fault this file is full of. So the key moved
from `(batch_name)` to `(batch_name, job)`, and `_spKey(batch, job)` is how
a row's figures are looked up on either screen. Keyed on the batch alone the
second job would write over the first's figures and a crew would be paid for
the wrong work. **That half was decided before the stacking and survived it
untouched**, which is the whole value of it: the layout turned round and not
one stored row or one write moved.

Six things in it, and four are rules this file already has:

- **`job` IS SENT ONLY BY CODE THAT KNOWS ABOUT IT.** Naming a column a
  table has not got is not an empty cell, it is the whole row refused —
  so `_spRow` / `_spConflict` omit it on a database still waiting on the
  SQL, the Seed Planting band writes exactly the row it always wrote, and
  the Hyplug band below it is the one that says to run the file — shut, with
  the sentence on it, while the band above goes on taking figures. Same
  rule, same reason, as the not-done flag on the FC Portal's transplanting
  record.
- **A READ CANNOT FIND OUT WHETHER THE COLUMN IS THERE.** `select('*')` is
  perfectly happy on a table without it, so the page asks for `job` BY NAME
  once per month read. Without that probe the Hyplug band would take figures
  all morning and store none of them, which is the one shape this must not
  have.
- **A record written before the column reads as `seed`**, which is what it
  is — that was the only job there was. `pnJobOf` is the one place that
  says so, or a month of old records lands on neither half of the claim.
- **Removing a name asks BOTH jobs.** The list is shared, so a name with no
  sowing against it and a morning of filling would otherwise come off from
  the upper band and its figures reappear in the lower one as a column
  nobody can place.
- **`preNurseryClaim` CALLS `seedPlantingClaim` once per job** rather than
  summing the records itself. Two jobs priced by two walks of the same rows
  is two chances to divide a batch differently. One piece of arithmetic;
  this only collects what it answered, and adds a per-person total ACROSS
  both jobs, which is what somebody signing a claim adds up.
- **A job with nothing keyed is not drawn; a job entirely HELD is.** An
  empty table under a heading is a section somebody reads past, and a claim
  short of work reads exactly like a quiet month. The held note names the
  JOB as well as the batch, because the two are Checked in two different
  bands of the sheet and "go and tick it" is no use without saying which
  one.

**The claim tab is called Pre Nursery now, and THE KEY DID NOT MOVE.**
`seedplant` is what the verification, the permission and every saved row are
filed under; only the word somebody reads changed. Same rule as System
Setting, and the reason is the same: a label that takes its key with it
reads every tick the office ever set as unset.

**And `seed_planting` was on no `CAT_LABEL`**, so that Piece Rate row has
been printing its raw key since `RUN_ME_seed_planting_workers.sql` wrote it.
Named now, with its neighbour. The Used For dropdown offers `hyplug_soil`,
or the RM 0.027 could not be set anywhere and the claim would be stuck on
the figure in the code.

#### THE LABEL IS ENGLISH BECAUSE THE PAGE IS

The job shipped under the office's own Malay — *Mengisi Tanah ke Hyplug* —
sitting directly under *Seed Planting* on an English sheet, and they asked
for it in one line: *"是马来文 但是这个页面是英文 换成 Soil filling to
hyplug"*. It is **Soil Filling to Hyplug** now, in Title Case like every
label beside it.

**THE KEY DID NOT MOVE**, which is the rule System Setting and the
`seedplant` tab already follow for the same reason: `hyplug_soil` is what
every record, every rate row, every saved crew and every permission is filed
under, and a label that took its key with it would read all of them as
unset. Five places say the word and all five moved together — `PN_JOBS` and
`CAT_LABEL` in `npayroll_script.js`, the Used For option in
`npayroll_dashboard.html`, and `pay.jobHyplug` / `tab.hyplugSoil` (plus the
two run-this-file sentences) in the **English** dictionary of
`plot_maintenance_script.js`. **The BM dictionary keeps the Malay**, which
is the whole point: the complaint is Malay on the English page, not Malay.

**AND THE FALLBACK UNIT WENT WITH IT.** `unit: 'biji'` was the other Malay
word on that sheet. It is only ever shown where no Piece Rate row exists —
the office's own row says *Hole*, and `pnJobRate` has always preferred it —
so the fallback now reads `hole`, which is what the office would see on a
database where the rate has not been keyed.

**THE REST OF THE SWEEP CAME BACK CLEAN**, which is worth writing down so
the next person does not run it again. `jenis` and `aka` on `MAINT_TYPES`
and `TRANSPLANT_JOBS` are Malay and must stay — they are the office's own
keyed work-type strings, matched against the database — and every `label`
beside them was already English (*Polybag Filling 15" x 18"*, *Interrow
Spray*). The Malay headings written into `nursery_ops_maintenance.html`
(*Tarikh*, *Racun / Chemical*) are the markup default that `applyI18n`
rewrites, and the English dictionary answers *Date* and *Chemical*. The only
Malay left on an English page was this job.

**Nothing to run in the database.**

#### THE RATE THE OFFICE ALREADY KEYED IS RE-FILED, NEVER DUPLICATED

The first version of the SQL inserted its own rate row, and the office sent
a screenshot of their Piece Rate list that stopped it: **Hy Plug Soil
Filling, RM 0.027 a Hole, already there** and filed under Other — along with
TWO rows reading Seed Planting, which is what they were asking about:
*"为什么有两个 seed planting 我要remove哪一个"*.

Inserting a second Hy Plug row would have been that same question again, a
week later, caused by the file meant to help. **So the row the office keyed
is MOVED onto the new Used For** — their wording, their unit, their figure —
and a new one is made only where there is none at all. Matched on the job
description with the spaces out and the case dropped, so *Hy Plug Soil
Filling* and *Mengisi Tanah ke Hyplug* both answer, and with no regular
expression because the SQL Editor has choked on one.

**The claim prints the office's UNIT, not a word of its own.** They filed
the job as RM 0.027 a **Hole**; a form that said *biji* would be the paper
disagreeing with the setting it was priced from. `pnJobRate` hands the unit
back off the rate row and the figure in the code is only the fallback.

**And the check LISTS every Pre Nursery rate**, marking the one each claim
actually prices off. That is what answers the office's question rather than
a sentence from here: the row marked *PRICES THIS JOB* is the one to keep,
and a job showing twice is one somebody keyed before its Used For existed.
**Nothing removes it** — a rate filed under Other is a job option on the
Other sheet, so taking it off is the office's decision and not a repair.

**AND "MENTIONS HYPLUG" WAS TOO LOOSE A RULE, which their own list proved.**
It also carries *Transplanting (from Hy Plug to polybag 15" x 18")* at
RM 0.25 — the tray named, and the OPPOSITE job: seedlings coming out of it.
The first matcher picked that row up and would have priced the soil filling
at **RM 0.25 a Bag**. Their run was never at risk, because that row is filed
under `transplanting` and the move only ever considers Other — but that is
luck and not a rule, so a candidate now has to name the tray AND the
filling, and must not be a transplanting job.

**TWO CANDIDATES MOVE NEITHER.** Picking one of them would file somebody
else's job under this rate, so both are named and the choice is left where
it belongs — the same answer the worker register gives a tick name claimed
by two rows.

**No TEMP table**, because the SQL Editor warns that one is made without row
level security and a warning somebody has to click past is a bad thing to
hand over. One query answers how many could be it, which one, and what they
are called.

Tested on the scratch Postgres against their own five rows, against the same
list with the transplanting row moved to Other, against a database with
none, and against two genuine candidates. The list came back the length it
started both times it should have, and running it again changes nothing.

##### AND THE SEED PLANTING RATE HAD ALREADY DONE IT, which is how the rule above was earned

The office found it themselves two months later — *"payroll那边有两个seed
planting也是 你看看什么问题"* — and it is the fault this whole sub-section was
written to avoid, one file earlier.

`RUN_ME_seed_planting_workers.sql` asked ONE question: is there a row whose
Used For is `seed_planting`. There was not, so it inserted one. **It never
looked for the row the office had keyed themselves**, which was sitting under
Used For **Other** at the same RM 0.02, so the list came to carry two rows
reading Seed Planting. The Hy Plug file above was written six weeks later and
re-files instead; that block now has the same shape, so a fresh database
cannot make the pair again.

**NO MONEY EVER MOVED, and that was CHECKED rather than assumed**: both rows
read RM 0.02, and **neither had ever been named by a work entry**
(`mjmnpayroll_work_entries.rate_id`). The claim prices off the row whose Used
For is Seed Planting and ignores the other entirely, so the second row was
doing nothing but sitting in a list.

`shared/RUN_ME_one_seed_planting_rate.sql` is the repair, and the direction
matters: **the OFFICE's row is the one kept**, moved onto Used For Seed
Planting with their own wording, their unit and their name on it, and the row
the file made is deleted — which is exactly what a fresh run of the corrected
file now does, so the live list and a new database end up the same. Four
things it refuses: a row named by a work entry is never deleted, two
candidates move neither, the file-made row is deleted only when the file is
what made it, and nothing happens at all unless there really are two. Tested
on the scratch Postgres against the office's own five rows, against a work
entry naming one of them, against two candidates, against a list already
correct, and twice.

**WHAT IT MOVED:** two rows to one. The surviving row is theirs, RM 0.02 a
Seed.

**The section head cannot be a `<thead>`** — there are two of them — so
`.pn-job-row`, `.pn-head` and `.pn-sub-row` carry the look `thead th` gives
every other table, and the job total deliberately does NOT wear the foot's
weight: two figures of the same colour one above the other is how somebody
signs for the wrong one.

`shared/RUN_ME_hyplug_soil.sql` is the column, the key and the rate, and its
proof writes BOTH jobs against one batch — which is exactly what the old key
refused, so that row is what says the change took. Tested on the scratch
Postgres against the state production is actually in: the previous file run
first, a month of real records keyed, then this one, three times over.

`tests/the_pre_nursery_pays_two_jobs.cjs` drives the shipped claim
arithmetic and both real pages, and `tests/seed_planting_is_pre_nursery.cjs`
drives the stacked sheet itself: **14 of the first one's 48 checks and 17 of
the second's 44 fail on the code before the stacking.** Both had to learn
the same thing to say that: a page drawing ONE section is read as
`sections[1]` undefined and `#sp-hyplug-1-1` missing, so every reader and
every interaction is guarded and the failure arrives as a NAMED check.
**A test that dies on the previous code proves nothing about it** — the
harness stops at the first throw and the twelve checks underneath are never
asked.

#### The summary at the top is a card per BATCH, because the columns are batches

*"Payroll那里的seed planting我要像transplanting那样，上边有summary 有batch，
amount， total workdone"*. **The words name the slots of a card this system
already draws**: `.pt-card` is a label, a figure and `Total Workdone (RM) :`,
which is batch, amount and total workdone exactly. So the ribbon is the
Transplanting sheet's own `.pt-glance`, reused rather than copied — one
office reads both claims, and a summary answering the same question in a
different shape is a shape somebody has to learn twice.

**WHAT DIFFERED WAS THE UNIT, and the office has since put it back.** This
ribbon shipped as a card per BATCH, on the reasoning that this sheet's
COLUMNS are batches; it is a card per JOB now, with the batches inside it,
which is Transplanting's own shape after all. The sub-section below is that
and the whole of why.

Four things in it:

- **IT IS COLLECTED, NEVER RECOMPUTED.** `preNurseryClaim` builds `byBatch`
  off `j.claim.rows` — the very figures `seedPlantingClaim` already worked
  out for the column feet. A card that disagreed with the column under it
  would be the worse of the two faults, because the card is what somebody
  reads first, and two walks of the same records is the fault this file has
  a heading about. The test asserts the cards add up to exactly `c.qty` and
  `c.amount`.
- **THE COMPOSITION IS `.pt-sub`, muted and small**, because it is for the
  reader who stops where the total is for the one going across. It carried
  the JOB split inside a batch card; it carries the BATCHES inside a job
  card now, which is the same rule one unit along.
- **A HELD BATCH IS ON NO CARD, and a job with nothing Checked draws no
  card at all.** 279 is keyed and not Checked, so it pays nothing; a summary that counted it would be the one figure on the page
  claiming money the claim underneath does not pay. The note still names it.
- **The ribbon is CLEARED on both early returns.** Left standing over
  *Loading…* it is last month's figures on this month, which is the one kind
  of wrong a summary must not be.

**AND IT IS ON THE PAPER**, because a figure on the screen belongs on the
paper — the rule this module learned when Transplanting's own four cards
were nowhere on its form. Same drawing, same figures, same rounding, and
**said ONCE on page one**, exactly as Transplanting says it: these are the
month's totals and not this page of them, so a second copy overleaf invites
somebody to add the two pages together. **It WRAPS, which Transplanting's
does not have to** — `CARD_MIN` decides how many fit a row, so the row count
follows the paper rather than a number typed here, and a third Pre Nursery
job is a third tile and nothing else. The card is as TALL as the batches
inside it, one height for every card in the band or it comes out ragged.

Section 5 of `tests/the_pre_nursery_pays_two_jobs.cjs` holds it — the
arithmetic off the lifted `preNurseryClaim`, the cards off the REAL page,
and the band off the real claim form. Every reader is guarded with `|| []`
and the screen read answers `'no #seedplant-glance on the page'` rather than
throwing, so a failure arrives by NAME. `SHOT=/path.png` draws the tab as
the office sees it, which is how the ribbon was judged — a check cannot
read a layout.

**One thing seen while doing it and NOT changed**: a job band with fewer
batches than the widest ends short of the table's right edge, because
`jobTable` draws that job's own columns and only the grand total spans the
widest. It is how the stacked sheet has always drawn and the office has not
mentioned it; padding each band to the widest would move the upper table's
column widths as well, which is a change nobody asked for. **That is the
paragraph the section below takes back**, and the office is the one who
asked for it.

##### A TILE IS ONE JOB ON ONE BATCH, and the TOTAL ROW is where the two are added

Two sentences about one screen, and read together they are not the
contradiction they look like.

> *"把seed planting和mengisi tanah分开 不要10326 x 2 会看不懂哪里来的"*
>
> *"pre nursery total 那里 也要有Batch 280 两个工作的total batch 281 的total"*

**THE SAME SEEDLINGS ARE WORKED TWICE.** 10,326 seeds were planted into
batch 280 and the same 10,326 holes were filled with soil, so **20,652 is
not a count of anything standing anywhere** — it is one lot of seedlings
counted twice because two jobs were done on them. MONEY is additive
(RM 206.52 + RM 278.80 really is the RM 485.32 the month pays) and QUANTITY
is not, and the card carried one of each under one heading with no way to
say which was which.

**THE MUTED SPLIT LINE WAS THE SCREEN ARGUING FOR A FIGURE THAT SHOULD NOT
HAVE BEEN THERE**, which is the fault this file has a heading about one
screen along. It said `Seed Planting: 10,326` and `Mengisi Tanah ke Hyplug:
10,326` under a headline of 20,652, which reads as a batch of 20,652
seedlings whose halves happen to be equal. The office read it and asked
what the number was.

**SO A CARD IS ONE JOB ON ONE BATCH** (`cards`, beside `byBatch`), ordered
by JOB and then by batch — the same order as the two bands underneath,
which the office asked for in those words (*"分上下两部分就好"*). The batch
is the top line because the cards run job by job: the job is the same word
down a whole run and the batch is what varies.

**IT WENT THE OTHER WAY FOR AN AFTERNOON AND CAME BACK, and the reversal
is the part worth keeping.** It shipped as ONE TILE A JOB with the batches
as a muted line inside it — *"seed planting 一个， hyplug一个 batch就放在
tile里面"* — which is Transplanting's own ribbon exactly and reads
perfectly well on paper. The office saw it and answered in one line:
*"还是上一个版本比较好 有四个tile的"*.

**THEY ARE RIGHT ABOUT WHAT A TILE IS FOR.** It is read at a glance, and
the figure somebody wants at a glance is one batch of one job — which is
the figure the column under it carries, so the eye travels in a straight
line from the ribbon to the sheet. A tile reading 20,534 is a total of two
batches: one more number to take apart before it says anything, with the
parts set small underneath it in the place with the least room for them.
The argument FOR one tile a job was that it matches Transplanting; the
argument against is that this sheet's columns are batches and that one's
are not.

Four things in it:

- **NOTHING ON A CARD IS SUMMED ACROSS THE JOBS**, which is the office's
  own first sentence, and the test asks it of their own number: 7,760 must
  be on no tile.
- **THE CARDS ADD UP TO EXACTLY WHAT THE MONTH PAYS**, which the test
  asserts rather than trusting — the card is read first and a ribbon that
  disagreed with the sheet under it is the worse of the two faults.
- **THE CARDS ARE IN `jobs`' OWN ORDER**, which is the order the bands are
  drawn in, so the ribbon and the sheet read top to bottom the same way.
- **A HELD BATCH IS ON NO CARD** — 279 is keyed and not Checked, so it pays
  nothing, and a summary that counted it would be the one figure on the
  page claiming money the claim underneath does not pay.

**AND THEN THE OPPOSITE, ON THE ROW BELOW, AND IT IS NOT A CONTRADICTION:
THE DIFFERENCE IS WHERE THE SUM IS READ.** The PRE NURSERY TOTAL row's
batch cells were a blank `colspan`, so the one row that adds the two jobs
up said nothing about where its 41,068 came from. It carries 20,652 and
20,416 now — the very figure the card may not show — because **here the two
band feet are stacked directly above it, each reading 10,326**, so the sum
is one glance from both the figures that make it. On a card 20,652 stands
alone and has to be taken on trust. A total nobody can derive is the fault;
a total you can watch being made is a total.

**THAT TOOK THE SHARED COLUMNS, which is the paragraph above being taken
back.** The foot can only carry a figure per batch if the column it sits in
means the same batch in both bands — and each band drew its OWN batches, so
where the two jobs differ (a batch Checked on one of them and not the other)
the lower band's first column was a different batch from the upper band's,
and the band ended short of the table's right edge. **`cols` is
`c.byBatch`** — every batch EITHER job was Checked on, in the sheet's own
day-then-batch order — and every band, the foot and the PDF all draw it.
A job with nothing on a batch draws a DASH there, which is the truth about
it. The cost the old paragraph feared (the upper band's column widths
moving) is real and is what was bought.

**AND A COLUMN OF NOTHING BUT DASHES HAD TO LEARN IT IS FIGURES.**
`tidyTable` types a column by what it holds, and its all-dashes rule reads
a heading naming *batch* as words — right for a column of batch NAMES on
another sheet, wrong for `Batch 278 · 05 Oct`, which is one batch's own
figures. So the lower band's empty batch columns typed as TEXT and drifted
LEFT while the same batch sat RIGHT in the band above — the one thing
shared columns exist to stop. **A heading carrying a number of its own is
about ONE thing and never a column OF that thing**, so the word list does
not apply to it. That is one line in `tidyTable`, it moves no table in
`every_payroll_table_lines_up.cjs` or `every_payroll_tab_reads_the_same
.cjs`, and the test asks the RENDERED alignment of both bands rather than
the class.

**AND THE TWO FEET ARE NAMED Subtotal AND GRAND TOTAL** — *"Seed Planting
total 改去 Subtotal （颜色浅绿色） … PRE NURSERY TOTAL 改去 Grand Total
(颜色保持）"*.

**THAT OVERTURNS "EACH TOTAL NAMES ITS JOB", and the office is right about
why.** The band heading sits DIRECTLY above its own foot with the job and
its rate on it, so the row was saying the same thing twice in the place
with the least room for it. What the name was really protecting — two
figures of the same colour one above the other, which is how somebody signs
for the wrong one — is now done by the COLOUR: the subtotal is this
palette's light green (`--ink-light`, #edf4f0) and the foot is its dark one
(`--tbl-total-bg`, #1b4332). One hue at two weights says which is which
without a word, which is what let the rows be named at all.

- **SCOPED TO THIS SHEET.** `--tbl-sub-bg` is the token every subtotal in
  the module reads and the office asked about this one, so the rule is on
  `.pn-sub-row`. The day they want the rest, the change is that token and
  every tab is re-judged.
- **ON PAPER ONLY THE WORDS MOVED.** The claim form's fills are the
  module's indigo throughout (`HF`/`TF`/`JF`) and the two rows have always
  shared `TF`; recolouring one of them green would be half a palette. The
  words still tell them apart, the band heading is redrawn above its foot
  after every page break, and the office is reading the screen.
- **BOTH SAY IT THE SAME WAY**, because one claim with two wordings is two
  wordings that drift.

**And the labels SURVIVED the tiles going back**, which is why the revert
was done hunk by hunk rather than as a `git revert`: the office asked for
Subtotal and Grand Total in a message of their own and has not retracted
either, and the commit that carried them also carried a parallel session's
work on three other files.

**Nothing to run in the database.** `tests/the_pre_nursery_pays_two_jobs
.cjs` is 70 checks and **17 of them failed on the build before the total
row carried its batches**, each by NAME — every reader is guarded and the
screen reads answer `'no #seedplant-table on the page'` rather than
throwing. Its section 6 is the total row and the shared columns; the PDF
half is COUNTED rather than read by position, because the jsPDF stub
records lines and not cells: 7,760 is on no tile, so its one appearance IS
the grand total, and the em dash is drawn ten times where it was four,
which is the shared columns filling the Hyplug band in. `SHOT=/path.png`
draws the tab as the office sees it, which is how every one of these
layouts was judged — a check cannot read a layout.

## Project Monitoring System signs nobody in: it reads the portal's login

`pms/` is the company's project tracker (tasks, board, timeline, task
requests, value analysis), brought in from a stand-alone page that had its
own Supabase project and **no login at all**: a "Signed in as" dropdown
where anybody picked any name, and until somebody was made Admin everybody
was one. The office asked for it as a module with *"the login user same
with the ai mjm system. the shared profiles in supabase"*.

So there are two layers, and they are the house pattern:

| Where | Question |
|---|---|
| hub → User Access → Project Monitoring System (`modules.pms`) | may this person open it at all, and their level: Admin on every tab, or Normal — view only on the six working tabs, **Settings hidden** |
| the module → Settings → User access | one tab opened or closed differently for one person |

- **THERE IS NO TEAM LIST, and there was one for a day.** It was a list of
  names each linked to a login by hand, and the office asked for it out:
  *"remove the team as the assignee will be the user who get accessed for
  this module"*. The people ARE the staff accounts holding the module
  (`pms_people()`, a SECURITY DEFINER function because not every login may
  read every profile; the page falls back to reading `shared_profiles`
  where it is not installed, and always adds the login itself). They are
  the assignee tick list and the rows of Settings → User access. To add or
  remove a person, change their module level on User Access.
- **ONLY THE DIFFERENCE IS STORED.** `pms_settings.team` kept its name and
  now holds `[{email, access:{tab: level}}]` for the tabs that differ from
  a person's module level, and nothing for anybody who follows it — so a
  person raised or lowered on User Access moves here without anybody
  re-keying seven tabs. A row with no e-mail is from the old list, ties to
  no login, and is dropped on the next save; `pms_team_access_of` leaves
  such rows out of its comparison, or that save would be refused to a
  Value analysis Admin who changed nothing about anybody.
- **AN OVERRIDE IS FOUND BY E-MAIL, NEVER BY NAME.** A profile's
  `full_name` is the one thing its owner can edit, so matching on it would
  let anybody take a colleague's access by renaming themselves. The
  database compares the e-mail **on the session** (`auth.jwt()`).
- **A NORMAL LOGIN DOES NOT SEE SETTINGS**, which it did for a day as a
  greyed-out tab. The office asked for it gone: *"can make it normal user
  cannot view settings?"*. It is the DEFAULT (`defAccess`, and the last
  lines of `pms_tab_level`), so it can still be opened for one person
  under User access like any other tab.
- **THE TABS ARE A SIDE BAR**, grouped by what somebody came to do:
  Overview (Dashboard, Board, Timeline), Task (Task list, Task requests,
  Value analysis), and Settings pinned at the foot. **← Portal is in the
  TOP part**, above the name, so it is always on screen: it was at the
  foot for a day and the office asked for it up. The top and the foot stay put and the middle scrolls. The
  nav is still `nav.tabs` and every entry still a `button[data-view]`,
  because that is how `pms_app.js` finds them; the stored keys
  (`overview`, `list`) did not move with the labels. A group whose
  entries are all closed for a login is not drawn. Under 860px it lies
  along the top as one row that scrolls sideways. **There is no upgrade
  entry**: the request named one and the module has none, so none was
  invented.
- **+ REQUEST A TASK OPENS A WINDOW, AND TASK REQUEST STATUS IS THE LIST.**
  It took four shapes in two days and this is the one the office settled
  on: *"make the task request form a window pop out. then move the task
  request to Task Request Status (put the task request under task
  section)"*. The bright button at the top of the bar opens the form in a
  centred window over whichever tab is open (`openRequestWindow`); it is
  NOT a tab and carries no `data-view`, which is why every tab selector in
  `pms_app.js` is `nav.tabs button[data-view]` — matched as a tab it would
  call `setView(undefined)`. The list of requests is an ordinary entry
  under Task, **Task Request Status**, still keyed `requests`.
  **What is half typed is kept when the window is shut** (`reqDraft`), so
  the scrim and Esc cost nothing; Clear and a request that went throw it
  away.
- **A SENT REQUEST FLIES THERE**, which the office asked for by name: a
  paper aeroplane leaves the Submit button and lands on Task Request
  Status (`flyToRequestStatus`). It is decoration over a write that has
  ALREADY succeeded, so nothing waits on it; it is skipped under
  `prefers-reduced-motion`, and where the entry is not on screen to land
  on. The curve is SAMPLED and the nose follows its tangent with the angle
  unwrapped — three hand-written keyframes had it flying backwards for
  half the trip, and only a screenshot of a frame showed it.
- **THE TASK LIST FITS THE SCREEN.** Every cell was on one line, so a long
  project path and three assignees pushed Done and Days off the right edge.
  The project cell (`td.proj`) and the people (`td.who`) wrap; each person
  is a span of their own, so a break falls BETWEEN names and never through
  one. Under 1500px the padding and the date type tighten. The test asks it
  at 1280 wide: no sideways scroll.
- **THE BOARD WRAPS AND THE TIMELINE SCROLLS IN ITS OWN FRAME.** The board
  was six fixed columns that scrolled sideways; they share the width now
  (`auto-fit`) and drop to a second row, then to one column on a phone.
  The timeline chart (`.tl`) is shorter than the window and scrolls both
  ways INSIDE itself, the dates pinned along the top and the names down
  the left, so the page still scrolls round it. The name column narrows
  with the window (`tlLabelWidth`, handed to the CSS as `--tl-lw`), and
  because the chart is laid out in pixels a resize draws it again.
- **TASK REQUEST STATUS IS A LIST ON A DESK AND CARDS ON A PHONE.** It was
  cards at every width for a day and the office asked for a list on the
  website view. Over 700px each request is one LINE under column headings
  (Status, Request, Details, Requested, Decision), and the approve form
  opens under its own line; under 1180px Details and Requested go under
  the request, leaving three columns. Under 700px it is the cards: status
  tabs the full width (three over two under 480px), Approve and Reject
  42px tall, the approve form one column. **The pieces are the same
  elements either way** (`.r-st`, `.r-main`, `.r-info`, `.r-who`,
  `.r-end`); the stylesheet places them, so there is one renderer.
- **EVERY WORKING TAB USES THE SAME WIDTH.** The Dashboard and Task Request
  Status were held to 1240px while the other four ran to 1680px, so on a
  wide screen they sat in a column with space either side. One rule names
  all six (`body[data-view=…] .wrap`); Settings keeps 1240px, being forms.
- **THE TASK LIST WAS EMPTIED ON REQUEST**, with
  `shared/RUN_ME_pms_clear_tasks.sql`: every row of `pms_tasks`, nothing
  else. It keeps no copy, so it is not a file to run again by habit.
- **A MODULE ADMIN ALWAYS KEEPS SETTINGS.** Any other tab can be closed on
  one; Settings is the tab that hands out the rest, so closing it on the
  last Admin would leave nobody able to open anything again. Asked in both
  copies of the rule and the select is disabled in the sheet.
- **A TASK NAMES ITS ASSIGNEES AS TEXT**, the profile's full name. A person
  renamed on their profile keeps their old name on their old tasks —
  nothing carries a rename over any more, because nothing here knows one
  happened. An assignee who no longer holds the module stays visible on
  the task.
- **THE DATABASE DECIDES IT TOO.** `pms_tab_level(tab)` in
  `shared/RUN_ME_project_monitoring.sql` is `accessFor()` in
  `pms/pms_app.js`, asked by the policies. Change one, change the other.
  The settings row is saved WHOLE by two tabs (Settings and Value
  analysis), so a trigger (`pms_guard_team`) refuses a save that moves an
  override unless the saver is Admin on Settings.
- **`PMS_READY` is the seam.** The page resolves it only for staff holding
  the module; `pms_app.js` awaits it and draws nothing before, and
  `body[data-boot]` keeps the shell hidden meanwhile.
- **The tables are `pms_tasks`, `pms_settings`, `pms_task_requests`** in
  the portal's own project. The app still speaks of `tasks` / `settings` /
  `task_requests`; `TBL` is the one map.
- **NOTHING IS PRESET IN CODE.** The first version carried the old
  tracker's projects, team and lists in a `pms_data.js` and its 54 tasks in
  the SQL, and the office asked for both out: *"the details in settings and
  tasks should not be preset in code"*. So there is no data file, the app
  starts from `applySettings(null)`, and the SQL makes tables and rules and
  writes no row. **What was already seeded stayed where it is** — the 54
  tasks and the settings row were in the database by then, and taking a
  preset out of the code deletes nothing. A database with no settings row
  is an empty tracker that the Settings tab fills. Statuses are the one
  list still in code, because the board columns and the overdue rules are
  written against them.

`tests/project_monitoring_uses_the_portal_login.cjs` drives the real page.
Its stub **fires `onAuthStateChange`**, because the hub gates its tiles
inside that callback and fails open without it — the trap this file already
names.

## A DO number is handed out by the DATABASE, so it is never handed out twice

A customer collects in the morning (DO-MUGJB901), comes back for more the
same day, and the second DO must be DO-MUGJB902. On 5 Nov both came out 901
(qty 13 at 06:31, qty 47 at 06:33), and both are real collections.

**Every app worked the next number out the same way**: read the highest
number of that order, add one, insert. A read and a write in two separate
steps, in four apps (FC Portal `generateDONumber`, Admin Portal
`doAttach.js`, the office's `mjmGenerateDONumber`, the old
`mobile_do_signing.html`) plus every phone still on an older version. So no
app fix could close it. `shared/RUN_ME_do_number_never_repeats.sql` does:

- **A BEFORE INSERT trigger** takes an advisory lock on the order and, if
  the number is already used or is an OFF placeholder, gives the row the
  next free number of that order. Two DOs saved at the same second queue on
  the lock. SECURITY DEFINER, so the check sees every row whatever the
  saver may read.
- **Only the generated series is touched**: `DO-` + the AL number + a
  running number. A number off a paper DO book (03783) is the paper's, and
  is never changed.
- **The number on the form is a PREVIEW.** Every writer reads the row back
  (`.select().single()`) and the PDF, the customer portal and the toast use
  the row's number.
- **A retry is recognised by `client_uid`**, one id per press of Save, with
  a partial unique index: a save that landed and lost its answer comes back
  23505 and the row is fetched, rather than made again under a new number.
  **Never by the number**: the Admin Portal's `sendDO` asked "is this
  do_number already there" and on yes RETURNED WITHOUT INSERTING, so a
  genuine second DO handed the same preview number was silently dropped.
- **A database without the column still takes a DO**: a refusal naming
  `client_uid` is remembered and the row sent again without it.

The two pairs already sharing a number (DO-MUGJB901, 03783) are left as
they are: the customer signed paper with that number on it.

`FC-Portal/tests/a_do_is_numbered_at_save.cjs` (sections 5 to 7) and
`Mobile/tests/a_second_do_the_same_day_is_its_own_do.cjs` hold it.

## The Work Maintenance claim is four colour blocks, and the look moves no figure

The office asked for the Nursery Payroll to stop being eleven columns of
look-alike figures in bright indigo. The module is now **forest green on warm
grey** (`--ink` is `#1b4332`; the variable NAMES did not move, so every rule
reading them followed) in **Plus Jakarta Sans**, with tabular figures on every
table. On the Work Maintenance claim each job is its own soft colour — P & D
sage, Manuring amber, Weeding sky, Interrow teal — carried from its card down
into its heading and its cells; a heavy line opens each job and a faint dashed
one splits Capacity from Total; a dash is faint; the RM in a money cell is
**not in the cell at all** — the headings say (RM), every Capacity and Total
figure is right-aligned so the decimal points stand in one column, and the
Grand Total is one forest-green band from end to end with no job tints; a
hovered row turns mint; and No., Worker and Subtotal stay
pinned while the four jobs scroll on a narrow screen.

**`decorateMaintTable()` only adds classes and takes the `RM ` off the money
cells.** It runs after `renderMaint()` rather than inside `capCell` /
`earnedCell`, because those draw the other sheets too, which keep their RM —
and no FIGURE moves: the first check in
`tests/the_maint_claim_reads_in_four_colour_blocks.cjs` reads every cell before
it asks anything about colour. The hover bolds with a text
stroke, not a font weight, so columns do not shift width under the pointer.
The colour table is in the stylesheet beside the rules that use it. The PDF is
not part of this and still draws its own colours.

### And then every tab took the same rules

The office asked for the whole module in one visual system, so the claim's
rules are no longer the claim's. **`tidyTable()` runs over every table in
`#main` each time its contents are replaced**, off one MutationObserver
rather than thirty render functions remembering to call it, so a table added
next month is tidied without anybody knowing it exists. It takes a leading
`RM ` off a cell ONLY where the cell is an amount (*RM 5 bonus agreed* is a
sentence and is left), adds `(RM)` once to the heading over a column it
stripped, marks a column of figures `.num` (right-aligned, heading included)
and a dash `.nil`. The base `thead` / `tbody` / `tfoot` rules carry the rest:
11px headings, 13.5px body, a mint hover, and **every tfoot one forest-green
band**.

**`decorateJobTable(tbl, codes, cats)`** is the claim-form layer, shared by
Work Maintenance, Transplanting (its four jobs take cat-1 to cat-4 in order)
and Loading Seedlings (cat-4, teal). The colours are SLOTS, `cat-1`..`cat-4`,
so a sheet with jobs of its own gets the same four; the Monthly Payroll's
three pay columns wear cat-1, cat-2 and cat-4 to match the sheets they come
from. A job table is skipped by the observer, because its decorator tidies
it on the spot.

Tests that read a table cell expecting `RM …` were corrected to the bare
figure; the PDF checks were not, because the paper still prints RM.
`tests/every_payroll_tab_reads_the_same.cjs` walks all ten tabs and asks the
same questions of every table on each, then draws a table the module has
never seen and checks it was tidied.

### And then ONE design system, and the colour blocks came back out

The office asked for the whole module redesigned as one enterprise system —
*"the table should NOT look like an Excel spreadsheet"*, a slim header, one
sidebar, one page header, one table, one card. So the four colour blocks two
sections up are GONE, by the office's own later ask: what is left of a job's
colour is a DOT before its name on the group heading and on its card.

- **Tokens first.** `:root` in `npayroll_styles.css` carries the semantic
  colours (success / warning / error / info, each with a bg and a border),
  the line colours, a type scale (`--fs-xs` … `--fs-xl`), a 4px spacing scale,
  one control height (`--h-ctl` 36px) and the table tokens. The COMPONENTS
  layer at the end of the file is the last word and reads only those. A new
  page that uses `.bar` / `.card` / `.btn` / a plain `<table>` looks like the
  rest without anybody remembering how.
- **The global header is the shared ribbon, flattened, one 56px row**: the
  system name left; the month, the account, Portal and Sign Out right. The
  ribbon's own markup is untouched (`data-brand=""`, `data-logo="off"`, and
  overrides carrying `!important` because it writes its sizing inline).
  **The month picker is MOVED into it** by `slimHead()` in the page, after
  the ribbon mounts on DOMContentLoaded — moved, never copied, so every
  reader of `#global-month` reads the same input. If the ribbon fails the
  second row stays where it was.
- **The sidebar brand is the COMPANY** (MJM Nursery · Nursery Reporting
  System), its block the header's height, because the header already says
  NURSERY PAYROLL and the same name twice on one row is what was taken out.
  Every entry carries an inline SVG icon (`.side-ic`) BEFORE its label, so
  `textContent` is still the label — two tests that read the label with a
  regex were widened to allow the icon.
- **The table**: neutral heading, white rows, ONE faint horizontal line,
  no vertical line except where a job group opens, no tinted column.
  Alignment is decided by `tidyTable()`: figures `.num` right, a serial
  heading (No. / #) `.c` centred and never `.num`, a column of nothing but
  buttons `.r` right, everything else LEFT, which is now the default. A
  sub-total is a neutral band; the Grand Total is the one green band.
- **Cards** have no coloured bar along the top; the nursery picker is a
  segmented control at control height, not 52px circles; page titles are
  20px/700 with no emoji; a heading inside a page is `.sec-label`.
- **Nothing moved underneath it.** No figure, no calculation, no stored
  key, no permission. `_compactRM` (the dashboard axis) was rewritten off
  `'RM ' + toFixed` because `payroll_pdf_layout.cjs` forbids that shape.

`tests/every_payroll_tab_reads_the_same.cjs` holds the system on all ten
tabs — the header, the brand, the icons, no vertical lines, one title size,
no card bars, one control height, a centred serial — and **27 of its 146
fail on the previous page**, by name.

### And every table is ONE STANDARD TABLE, typed by what its columns hold

The office found alignment different from tab to tab and asked for one rule
across the whole module. The rule lives in two places and nowhere else:
`tidyTable()` in `npayroll_script.js`, which every table goes through
(the MutationObserver runs it on every redraw, so a table added next month
obeys it), and the **THE STANDARD TABLE** block at the end of
`npayroll_styles.css`, which is the last word on alignment.

`tidyTable` gives each column a TYPE, off its heading and what its cells
hold, and the type decides everything:

| type | how it is told | alignment |
|---|---|---|
| serial | heading No. / # | centre, 56px (`.col-ser`) |
| status | heading names a status | centre, no wrap (`.col-st`) |
| action | blank heading, nothing but buttons | centre, shrink to its buttons (`.col-act`) |
| media | a picture or a drone-map thumb, caption or not | centre |
| number | figures, money, or a figure and its unit ("3,000 Bag") | right, tabular |
| text | anything else | left |

A heading that spans several columns gets `.grp` and is centred over
exactly them; the job tables' name, rate and note rows are centred too, and
a long job name WRAPS instead of widening the table — sideways scroll had
put the Transplanting group under the pinned Subtotal.

Four things the audit found that the old rule got wrong:

- **Seed Planting had every figure on the LEFT.** Its headings are rows
  of `<th>` inside the BODY, one band per job, and the old pass read them
  as text, so no column could be figures. A table like that is now tidied
  **band by band** — column three of one job is not column three of the
  next — and the foot is laid on the widest band.
- **The pencil on an adjustable total made it text**, so no column under
  one could be right-aligned by type. The pencil is `.pen` now, skipped
  when a cell is read, and it hangs in the cell's padding so the figure
  lines up with the total under it.
- **Actions were on the RIGHT and Status on the left**; both are centred,
  which is what the office asked for by name.
- **A unit is not a month.** "3,000 Bag" is a quantity; "03 Nov" is a day.
  `_isFigure` refuses a unit that is a month abbreviation.

`tests/every_payroll_table_lines_up.cjs` loads all ten tabs with real-shaped
data and asks every table, cell by cell with the spans expanded, for the
computed alignment its type demands, that every row spans the heading's
width, that a heading's edges are the column's edges, that a grouped
heading is centred, and that figures are tabular. **11 of its tables fail
on the previous code**, each by name. `AUDIT=1` prints every table's grid,
`SHOT=/dir` draws each tab and `VW=400` draws them at phone width.

### And every column is a WIDTH by its type, not by its content

The office, over Loading Seedlings: one job, so four columns stretched over a
desk screen, a Worker column half the table wide and the figures adrift. They
asked for fixed, proportionally consistent widths, aligned and symmetrical, at
every screen size, as a standard and not for one table.

`sizeColumns()` in `npayroll_script.js` runs at the end of `tidyTable()`, so
every table in the module gets it through the same MutationObserver,
including a table added next month. It writes a `<colgroup data-sized>` and
`table-layout:fixed`:

- **Each column has a floor by its TYPE** (the type `tidyTable` already
  decides for alignment): serial 56, number 104, status 110, media 100,
  date as wide as the date, text 140 to 240, action as wide as its buttons.
  A floor is raised to the column's own heading and figures, because a
  heading cut off is worse than a table that scrolls.
- **Every figure column of a table is ONE width**, and every status column
  one, so Capacity and Total read as a pair. Where that would not fit the
  card (Work Maintenance's nine figure columns at the widest of them), the
  unequal floors are kept instead (`_colRaw`).
- **The room left over is shared EQUALLY** among text, number, status and
  media columns. Serial, action and date never grow: a date is one length,
  and the office had already said a date must never be the widest column.
- **A few pixels too wide, a text column gives back what it took over its
  own heading** and the table fits. Further short than that (a phone), the
  table keeps every floor and `.tbl-wrap` scrolls: the same table, never a
  squeezed one.
- **A column of nothing but dashes is figures** unless its heading names
  words, so a quiet month's Capacity is still right-aligned and sized as a
  figure.
- **It is measured**, so a table drawn on a hidden tab is measured again
  when shown (a `ResizeObserver` on its wrapper, which also re-spreads the
  room on a resize). A table with an authored `<colgroup>` is left alone,
  and so is the calendar board (`.bd`).
- **The observer ignores `<colgroup>`/`<col>` mutations.** Measuring takes
  the widths off the cols rather than removing the colgroup; removing and
  re-adding it is two mutations, and the observer that tidies a table on
  every mutation went round for ever on the first try.

**The last column sits IN from the card edge** — *"this total too right"*:
`.inset-last` gives it 34px of right padding, set by `_applyColumnWidths`
only where the table has 20px or more to spare, so a table with no room
(Work Maintenance on a laptop) keeps the ordinary padding instead of
overflowing its card and putting the pinned Subtotal over the last Total.
Two faults found doing it, both in the measuring: a heading's width is
read off its CONTENTS (a Range), never the cell, which in a max-content
table is as wide as the widest figure, so no text column could ever give
room back; and **every sized table is measured again once the web fonts
are in** (`document.fonts`), because one measured in the fallback font had
every figure wider than its column once Plus Jakarta Sans arrived.

**This is the Nursery Reporting System's payroll module only.** The other
modules build their tables their own way and are not yet on this rule.

Section 7 of `tests/every_payroll_table_lines_up.cjs` asks it of every table
on all ten tabs: run it with `VW=1500`, `1100`, `900` and `400`. 14 of its
34 checks fail on the previous code. `MINS=1` prints each table's types and
floors.

## Work Records is one clean page, and the dashboard is GONE

The office asked for the Work Records page redesigned: *"MINIMIZE THE
DASHBOARD. MAXIMIZE THE WORKING AREA."* MJM green stays the one brand
colour; everything else is white, a light grey and colour only where it says
something.

- **The three summary cards became ONE strip, and the strip then came off
  the page**, which is the same sentence taken one step further. Nothing is
  counted differently by it going: `renderRecords` still works out the four
  figures (done = verified field record or the old Gaia tick; a repair case
  = an Unsatisfactory audit) and the plot line and the tab counts are drawn
  from them. **What it cost was paid late and is the thing to learn from
  it**: the removal took the markup and the call and left `_recProgressHtml`
  defined and called by nothing, thirteen rules of CSS, FOURTEEN i18n keys
  in both languages, and seven red checks in
  `work_records_is_one_clean_page.cjs` — so for a week the next person could
  not tell their own red from somebody else's. All of it is swept now, and
  sections 1 and 2 of that test hold the ABSENCE by name, every piece of it,
  which is what this file already says a removal is owed: *a half-removal
  that leaves the handler or the stylesheet behind is caught*. `rec.actions`
  shared those i18n lines and is LIVE — the Actions heading, by `data-i18n`
  in the page — so the test asks for it to still be there.
- **Check / Edit / Del are icon buttons** (`_recIconBtn`), on the approved
  list and the sent-back list alike. **Each carries its old WORD as hidden
  text** (`.sr-only`) as well as a tooltip and an `aria-label`, so a screen
  reader, a test or anybody reading the button still reads "✓ Check", "Edit",
  "Del" — and the `onclick` is the very handler the word button had. Delete
  still confirms; a checked row still offers Uncheck and nothing else.
- **Every column sits by type**, heading and cell together: Plot, Track,
  Audit, Nelos, Repair and Actions centred, Quantity right, the rest left.
  The cells carry classes (`rc-plot`, `rc-qty`, …) instead of inline styles,
  so one rule says it.
- **The chemical label is neutral** on this table only — `pillCls` still
  colours it elsewhere — because the work type is the column beside it and
  a red outline on every P & D row said nothing.
- **One control height (34px), one radius, one hairline border** across the
  head, the toolbar and the table, from `--wr-*` tokens in the last block of
  `plot_maintenance_styles.css`. The head (nursery pills, month stepper) is
  shared by every panel, so it changed on all of them, deliberately.

`tests/work_records_is_one_clean_page.cjs` drives the real page: the strip's
figures against the rows, the strip moving when a row is added, every
heading and cell alignment, the icons against their handlers, and a Delete
that still confirms. **23 of its 25 checks fail on the previous page**, each
by name. `SHOT=/dir` draws it, `VW=400` at phone width. **Nothing to run in
the database.**

### Work Records has FOUR entries, and two of them are entries ONLY

The office: *"help me add Monthly Night Watchman Record and Monthly Watering
Record under Work records there. and change the monthly records name to
Monthly Maintenance Record"* -- and Monthly Performance became **Monthly
Maintenance Performance** once asked, the message having given both the same
name.

- **THE KEYS DID NOT MOVE.** `list` / `chart`, `pn-subtab-list` /
  `pn-subtab-chart`, `tab.maintList` / `tab.chart`: only the words changed,
  in both languages, so every handler and test that names them still works.
- **Night Watchman and Watering hold NOTHING yet, on purpose.** What a row
  of each should carry was asked and the answer was *"Menu entry only for
  now"*. So `recview-watchman` / `recview-watering` say the record is not
  set up and draw no table, no box and no button: a sheet of invented
  columns is a record somebody would start keying into. Nothing is read or
  stored for either, and **nothing in the system records night watchman or
  watering work** -- there is no table to link. The columns are the next
  question to put to the office, not something to guess.
- **Both are in `RECORD_VIEW_KEYS`**, because `_syncSubNav` only touches the
  ids it is handed: a view missing from that list stays lit for ever once
  pressed.

**AND MONTHLY NIGHT WATCHMAN RECORD IS THE MATA MALAM REPORT**, moved off
the phone: *"把Mata Malam的report整个搬去 ... Monthly Night Watchman Record"*.
`nursery_ops/watchman_report.js` draws it into `#recview-watchman` for the
nursery circle and the month picked at the top: one row per night, each
check-in time with a tick or a cross, done / total, Completed / Not
Completed / In Progress, the guards, a summary and Print. **The rules are
the app own, copied** (`dailyWork` in MataMalam app.js, now deleted there):
the shift day runs past midnight, a time is done when every pin of the
location was checked in, the times and pins are what System Setting > Mata
Malam holds NOW, and nothing before the first check-in anybody made is a
missed night. It READS `mata_malam_settings` and `mata_malam_logs` as the
staff account and writes nothing; staff reading the logs needs
`shared/RUN_ME_mata_malam_report_in_office.sql`, and until it is run the
view says so. The app lost its Report button and page, and Portal View &
Function lost its Report switch.

`tests/work_records_has_four_entries.cjs` serves the repository itself;
**18 of its 26 checks fail on the previous page**, each by name. Nothing to
run in the database.

### Pending shows no Track, Remark, Audit or Nelos, and Done Repair is gone

*"pending部分 图二都不需要"*, then *"done repair in approved也是removed"*.
On Pending the four are only dashes (they are about approved, audited
work), so the cells are drawn and hidden by `.rec-pending-view .rc-ph`,
one renderer for both tabs; every colspan follows `recCols` (7 or 11).
Done Repair is off both tabs; `r.repaired` is still stored and read by
nothing on this table. Track Record is 136px so a picture and `1.63 km`
fit. Section 9 of `the_records_list_is_three_parts.cjs`.

**AND A FOURTH TAB WENT IN FRONT OF THEM AND LIT NOTHING.** An **All** tab
showing Pending and Approved together was added later, first in the bar —
and the `active` class lived in the MARKUP, on Pending, so inserting a
button in front of it took the class off and gave it to nobody. For a week
the list opened with **four tabs and none of them lit**, over rows that
really were Pending. **That is worse than lighting the wrong one**: there
is no answer at all to which list is on screen, and the only way to find
out where you already were is to press a tab.

**SO IT IS READ OFF `_recSection` AND NEVER WRITTEN INTO THE MARKUP.**
`_recTabCounts` does it, because that function is already the paint read off
the data (the two badges), it runs on every draw including the first, and a
fifth tab picks it up by itself. `switchRecSection` still lights the button
it was handed, so the press answers before the redraw.

**And nothing in either test is asked by POSITION any more**, which is how
this stayed quiet: `the_records_list_is_three_parts.cjs` asked `tb[0].on`
for *opens on Pending* and `tb[2].text` for Rejected, so the day All went in
the first reported the real fault and the second reported Approved as a
missing Rejected tab — a check failing over a change it was never about.
Each tab is found by its own id now, and *exactly one tab is lit* is its own
check. `maint_sent_back.cjs` reads the same bar and expects the four.

**And its section 9 reseeds**, which is the other thing that was wrong with
it: the section above empties the month to read the two empty sentences, so
the column checks ran over a table with no DATA row — and passed, because
the empty-state row is one cell whose colspan is exactly 7 on Pending and
11 on Approved. Three green checks about columns that were not drawn, and
the only honest one was the Track cell saying it could not find one.
`data > 0` is asserted beside them for the same reason.

**AND SEVERAL WALKS ON ONE ROW GO STRAIGHT DOWN** — *"不要跟我玩tetris 我要
一行下来"*, over a cell holding seven. A job worked by several people is
several records and several walks, all in the one cell, and they were
`inline-flex`: two short ones shared a line, and **every thumbnail sat at a
different x**, because the distance beside it is a different width on every
row. **The rule four hundred lines up has said *"they stack rather than
squeezing onto one line"* since the day it was written** — `display:block;
width:100%` — and the thumbnail that was added later overrode it to
`inline-flex` twice over, so the comment went on asserting a rule the code
had stopped obeying.

Two things, and the second is the half that still reads ragged once they
stack: the button is a **block-level flex** again (`display:flex;
width:100%`), and the distance is **one width** (`flex:0 0 46px`,
left-aligned) so the pictures above and below sit in one column. Left to
size itself, the text pushes its own thumbnail sideways and *3 m* and
*119 m* start in different places. 46px holds `1.63 km`, which is the
longest this column can draw, and the whole button then measures 116 of the
cell's 128.

**What the test proves is the STAGGER**, and that is the check that fails on
the previous rule. The two-to-a-line half cannot be reproduced at 136px,
which is one button wide whatever the rule says — the office saw it because
their Track column had grown — so the line count is asserted to stop
`inline-flex` coming back rather than as a reproduction. Section 4 of
`work_records_is_one_clean_page.cjs`, which is where the cell is drawn; the
`1.63 km` check in `the_records_list_is_three_parts.cjs` **was passing over a
page that drew no Track cell at all** (an empty overflow list reads the same
as no cell) and says which it is now.

#### AND IT WAS FIXED IN THE OVERRIDE ONLY, so every other sheet stayed ragged

*"图不整齐的问题讲了很多次"*, over a column of ten walks: 117 m, 1.51 km, 72 m,
a 0 m with no line drawn in it, 2.04 km. **Both halves above were written into
`#recview-list .rec-table .trk-far` and only there** — the Work Records
override — so the BASE `.trk-btn` went on `justify-content:center` with a
distance of no width at all, and every other table on the page (Transplanting,
the added-job sheets) staggered exactly as before: *1.51 km* is wider than
*72 m*, so centring put its picture further left than the picture above it.
**The comment beside the base rule already claimed "a distance of one width",
which is how it survived a reading** — the same shape as the `inline-flex` one
it replaced, a comment asserting a rule the code does not have.

**CENTRED IS KEPT AND IS NOT WHAT WAS WRONG.** Once every button's contents
are the same width (92 + 7 + 52), centring and left-aligning put the
thumbnails in the same column, and centred is what that cell has always
looked like. 52px holds `2.04 km`, which is the longest this ever draws.

Section 4 of `work_records_is_one_clean_page.cjs` now asks it **twice**: once
of the Work Records cell, and once of a run built OUTSIDE `#recview-list` on
the same page, so it is the real stylesheet answering for the other sheets and
not a copy of it. **3 of its checks fail on the previous rule**, the last
naming the office's own two: *0 m and 2.04 km alike*.

The Actions heading carries a Checked filter, a funnel ICON and a small
menu, never a dropdown (*"加这样的icon就可以了 不要drop down"*); the value is
the hidden `rf-filter-check`, on the APPROVED tab only (All,
Checked, Unchecked; *"action要可以filter check / uncheck"*). It is applied
after the tab split, never to `filtered`, so the tab counts and the plot
line still count the whole month; Checked leaves the loose rows off. The
label sits in its own `<span data-i18n>`, or `applyI18n` would wipe the
select. Section 10 of the same test.

### The Records list is THREE parts, and one of them had no reader at all

The office, over the *Approved | Rejected 1* tabs: *"我要把这一部分 分成3个
部分，rejected保留，approved 分成 pending & approved, tick了的schedule全部会在
这里出现+worker做了的工 但是还没被approved也会在这里出现，approved的就是FC
approved了的。"*

**TWO OF THE THREE SENTENCES WERE A FILTER THE PAGE ALREADY HAD AS A COUNT,
AND THE THIRD HAD NO READER ANYWHERE.** That is the whole shape of this
change, and it is worth separating before reading any of the code:

| | |
|---|---|
| *tick了的schedule全部会在这里出现* | every ticked schedule row. Already drawn — it is the list. |
| *approved的就是FC approved了的* | already computed, as the DONE count in the strip, written out inline and read by nothing else. |
| *worker做了的工 但是还没被approved* | **nothing read it.** `loadFieldRecords` is `_verifiedOnly` and `loadRejectedFieldRecords` is `_rejectedOnly`, so a record a worker had sent up and nobody had looked at yet was on NO screen in the office — not under Approved, which it is not, and not under Rejected, which it is not either. |

That third row is the one this is really about. A worker records a morning,
the conductor has not got to it, and the office had no way to see that it
had arrived — so *"did my work reach you"* could only be answered out of the
database. **The silence was by construction**, the shape this file keeps
finding: two readers each asked a narrow question and the gap between them
was nobody's.

- **`_recApproved` IS ONE SENTENCE IN ONE PLACE.** A row is approved when
  the field did it and the conductor signed it off — `_fieldIds` is only
  ever set from the verified-only reader, and the old Gaia tick still counts
  where somebody set it, that having been the only way to say "done" before
  the portal existed. It was written out inline for the DONE count and
  nowhere else; it decides which of two TABS a row lands in now, so a second
  copy would be a tab disagreeing with the row on it.
- **AND A CHECKED ROW IS APPROVED, which the first version missed.** The
  office found two of their own under Pending — U13, 07 Nov, both wearing
  ✓ CHECKED — and said where they belong: *"现在在pending 这两行是当初我在
  approved那边手动加的 要进去approved而不是pending"*. They were KEYED BY
  HAND, so there is no field record behind them and nobody ever set Gaia,
  and on the two tests above they read as not approved — **with nothing
  anybody could ever do to move them**, there being no submission to
  approve. That is the one thing a to-do list must not hold.
  **Checked is a signature, and the strongest one on this page**: only
  `toggleChecked` sets it, by a deliberate press; it writes `qtyFrozen` so
  the figure stops being a formula, `syncTicks` refuses the row afterwards,
  and it is what puts the row on the payroll claim. A row the office has
  settled and is being PAID on cannot be waiting for a conductor. It also
  closes a way an approved row could fall BACK into Pending on its own —
  `applyFieldRecords` drops `_fieldIds` when a record stops pairing and
  leaves the values, so a row that really was verified would have
  reappeared under Pending with nothing saying why.
  **WHAT IT COSTS, and it is a visible change rather than a detail:
  pressing Check MOVES the row off Pending.** That is what Checked now
  means — the office agreeing it is exactly what Pending says the row is
  waiting for — so the row leaving IS the answer, the same way an answered
  chip leaves the audit board, and the two counts move with it. Uncheck is
  then one TAB along rather than one press.
  **A hand-keyed row that is NOT checked stays in Pending**, deliberately:
  that is the office's own first sentence, *"tick了的schedule全部会在这里出
  现"*, and reading every hand-keyed row as approved would leave Pending
  holding nothing but unmatched phone submissions.
- **ONE TABLE, ONE BODY, ONE RENDERER.** Pending and Approved are the same
  twelve columns over the same rows asked a different question, so they
  SHARE the pane and the tab is a `filter` in `renderRecords` and nothing
  more. A pane each would be two copies of a wide table, two tbody ids and
  two renderers, which is how two screens come to disagree about a row.
  Rejected keeps its own pane, as it always had.
- **THE PLOT LINE COUNTS THE MONTH, NEVER THE TAB.** *"Task : 2/3"* is how
  far through a plot the work is, which is a fact about the PLOT and not
  about which tab is open. Asked of the tab's own slice it can say nothing
  at all — every Pending group reads 0/N and every Approved one N/N, by
  construction, because that is what the two tabs ARE. It is counted off the
  filtered month, so B1 reads 2 of 3 whether you are looking at the two that
  are done or the one that is not. It asks `_recApproved` as well, rather
  than restating it. **The first version got this wrong** and the neighbour
  test caught it.
- **A WAITING SUBMISSION IS NAMED ON THE ROW IT BELONGS TO** — an amber chip
  in the date cell carrying the day, with the sentence and the name in its
  tooltip, paired through `_submissionScheduleRow`, which is the rule Delete
  already uses. **THE CHIP IS THE DAY BECAUSE THE TABLE IS
  `table-layout:fixed`**: the date column is 103px whatever is put in it, so
  the first version — *Waiting for approval · 12 Nov 2026 · Siti*, 260px —
  ran 159px clear of its own cell and over the Work Type column of the row
  BENEATH, making two rows unreadable instead of one. The day is what earns
  that space: a pending row has no date of its own (the office keyed none,
  and the field fills none until it is verified), so the cell is otherwise a
  dash and the one useful thing it can say is that a worker claims the 12th.
  Block, `width:fit-content`, so it sits on its own line under the dash. The
  loose rows at the foot keep the whole sentence, their cell being a
  `colspan` with room to spare. The test measures the cell. The
  counts behind it are built on EVERY tab and only the DRAWING is gated,
  because a count that moved with the tab is a count nobody can trust; the
  first version gated the lot and Pending read 2 where it should read 3
  while Approved was open.
- **AND THE CHIP IS DELIBERATELY NOT GATED TO PENDING, where the loose rows
  are.** A row the conductor approved off one record can still have a second
  waiting on it, and a chip hidden on Approved would be a submission
  invisible on BOTH tabs — which is the exact silence this split exists to
  end.
- **WORK NO SCHEDULE ROW CLAIMS SITS UNDER ITS OWN PLOT**, and on Pending
  only — see the sub-section below, which is the office overruling the block
  this bullet used to describe. On the Approved tab it would be the one thing
  that tab promises not to hold.
- **AN EMPTY TAB SAYS WHICH TAB IS EMPTY.** *"No records found"* over Pending
  means everything is approved, which is good news; over Approved it means
  nothing has been signed off yet, which is not. One sentence for both is the
  screen declining to answer the only question somebody has.
- **The reader fails back twice.** `loadPendingFieldRecords` names
  `rejected_at` and `verified_at`, and a database without either refuses the
  WHOLE select over a column it has not got — so each refusal drops the
  column it names and asks again, the ladder `loadFieldRecords` already uses.

**Nothing to run in the database.** Both columns have existed since
`add_maint_field_verify.sql` and `add_maint_field_reject.sql`; the whole of
this is on the screen.

`tests/the_records_list_is_three_parts.cjs` is 25 checks and **18 fail on the
previous page**. Three neighbours had to learn the split, and two of them
were already lying about something else:

- **`maint_sent_back.cjs` was dying halfway**, with its approve and delete
  sections never asked — its `MJMAccess` stub returned `{}` from
  `permissions()` under a comment reading *"it answers yes to everything"*,
  which is the opposite of what that does: `mayMaintAct` falls back to the
  MODULE LEVEL, and an empty object is no level, so every action gate
  answered NO. It reads `{modules:{nursery_ops:'admin'}}` now and the file
  runs to the end, 96 checks. **Its stub also ignored `.is(col, null)`**,
  which is blunter than the database and is why a REFUSED record came back
  as one waiting — a stub that accepts anything signs off work the database
  refuses. And the check under the approve asked for the QUANTITY to flow in
  from the phone, which the office had removed months ago (*"link的capacity
  完全不要管手机送进来的"*); unreachable, it never said so.
- **`work_records_is_one_clean_page.cjs`** reads the APPROVED table, so it
  presses that tab — the checked row only exists there, Check being what
  makes a row approved — and its tab check asks whichever tab is ACTIVE
  rather than Approved by name.

#### AND THE BLOCK CAME DOWN INTO THE PLOTS: 放下去楼下

The unclaimed submissions were a block of their own ABOVE the plots, under
*"RECORDED ON A PHONE, ON NO SCHEDULED ROW"*, on the argument written out in
the bullet above: these are not rows the office planned, and folded in among
the plots they would read as planned work. The office looked at two U7
records sitting up there and overruled it in one line: *"放下去楼下 就是U7
interrow 14.11就放去U7那边"*.

**THEY ARE RIGHT ABOUT HOW THE LIST IS READ, and the argument for the block
was about the DATA rather than about the reading.** Somebody going through a
month works down it PLOT BY PLOT, so a block at the top is a second place to
look for U7 — U7's own work was in two parts of one screen and the part up
there was the part nobody was looking for. A fact about a record does not
have to be said by WHERE the record is put.

So it is said on the row instead: the row keeps its amber *Waiting for
approval* chip, keeps its tint, and wears a slate tag reading **No scheduled
round** whose hover carries the sentence that used to be the block's
subtitle. Four things in it:

- **IT IS SORTED IN, not appended to its plot.** The loose record is given
  the four fields `_recRowOrder` reads — a shim and never a record, every
  cell of the row it draws coming off the submission itself — so it lands on
  the day and the job it belongs to rather than at the bottom of the plot.
- **A PLOT THE SCHEDULE HAS NOTHING FOR STILL GETS ITS GROUP**, or the
  record would be on no screen at all, which is the whole fault the block
  was raised for. `sortedPlots` is the union of the plots with rows and the
  plots with loose records.
- **ITS GROUP LINE DOES NOT READ "Task : 0/0".** Nought of nought is not
  progress, and on the one plot that is here only because a worker recorded
  something it reads as work that went missing. It says *Nothing on the
  schedule this month*.
- **THE TAG IS SLATE AND THE CHIP IS AMBER.** The chip is the state the row
  is in — somebody has answered and nobody has agreed — and the tag is a
  fact about the schedule. Two amber pills side by side would read as one
  sentence broken in half.

Section 4 of `tests/the_records_list_is_three_parts.cjs` is this, and **6 of
its 35 checks fail on the previous page**. Its fixture had to grow a second
loose record, on **B1, which carries two scheduled rounds** — the office's
own U7 shape. B5, the only loose record there was, is on a plot the schedule
has nothing for, so every check about it passes just as green on a page that
draws the block: a fixture whose every loose record is on a plot with
nothing else on it cannot see where the records were put. The check is
written as **which group the row falls under**, not as a position in the
list, because what the office asked for is where it is FILED.

##### AND IT CARRIES THE SAME THREE BUTTONS AS THE ROWS ABOVE IT

*"也要和上面有一样的选项 edit approved delete"*, then *"我说要有delete edit
approve button"*. The loose row had the tag and nothing to press — so **the one row on the list that is a QUESTION was
the one row nobody could answer from here.** The office had to go looking
for the same record on the sent-back tab, which by definition does not hold
it, or leave it where it was.

**THEY ARE THE SUBMISSION HANDLERS, AND THAT IS WHY THIS IS THREE LINES
RATHER THAN A SCREEN.** A loose row IS a `nops_maint_field_records` row —
the same thing the sent-back list edits — so `approveSubmission`,
`editSubmission` and `deleteSubmission` already fit it exactly: they ask the
permission, they name what they are about to do, they re-read afterwards,
and `deleteSubmission` already takes the paired schedule row with it where
the rule can pick out exactly one. Three new handlers written here would be
the thinner copy this file is full of, and the test asks for the CALL rather
than the icon so a build that grew them fails.

Four things in it, and three are rules this file already has:

- **`_submissionById` LOOKS IN BOTH POOLS, and that is the whole of the
  wiring.** It read `rejectedFieldRecords` only, so every one of those three
  handlers returned having silently done nothing on a pending id — a button
  that is drawn and does not work, which is worse than no button. Sent back
  is asked FIRST, so an id in that list answers exactly as it always did and
  nothing that worked before can change.
- **THE MODAL MUST NOT CLAIM A REJECTION.** It is `Edit Sent-Back Record`
  with a red *⛔ No reason was given* over it, which on a record nobody has
  looked at yet reads as a refusal somebody forgot to explain — and sends
  the office hunting for a conductor who never pressed anything. The title
  and the banner follow `rejected_at`, and the waiting wording says the
  other thing that has to be said: **saving a correction here does NOT
  approve it.**
- **THE PAINT COMES FREE.** `applyNopsAdminUI` greys by `[onclick^="fn("]`
  and `FN_NEED` already carries all three, so a login without the tick gets
  the same greyed buttons it gets everywhere else, and `guardEveryWriter`
  refuses at the write wherever the button is drawn.
- **THAT CELL MAY WRAP, which no other action cell may.** It carries a pill
  AND three icons, and `white-space:nowrap` on the pair makes the narrowest
  column on the row the widest and pushes the quantities off the screen.
  `.rc-act-loose` is the one exception, and the pill sits on its own line
  above the buttons — which is also the order it reads in: what the row is,
  then what can be done about it.

**A PARALLEL SESSION BUILT THE SAME THREE BUTTONS**, and the two were merged
rather than one replacing the other: its `.rec-loose-act` wrapper is what
lays the icons out under the tag, and this half is the `_submissionById`
widening, the delete tooltip in both languages and the slate note above. The
one place they differed is the modal, and it is the instructive one: the
other copy HID the banner on a waiting record, which is honest and says
nothing, where the slate note says the thing somebody is about to get wrong.

Section 4b of `tests/the_records_list_is_three_parts.cjs` is 10 checks and
**9 fail on the previous page.** **Nothing to run in the database.**

#### AND IT IS DRAGGED ONTO THE ROUND IT BELONGS TO

*"在这里我要可以drag 例如我把这个21 Nov 2026 可以drag去他的下一个上面 drag的
话 代表它就是on schedule 是同一个工"*.

**WHY A RECORD IS LOOSE AT ALL IS ALMOST ALWAYS THE ROUND, and that is the
whole of the fix.** The pairing keys on (job, plot, ROUND), and the round a
record carries is `week_no` — which the phone works out from the day the
work was done. A worker who ticked round 2 and walked the plot on the 21st
sends week 3, the office scheduled round 2, and the two never meet. The
work is real, the row is real, and nothing joins them.

**SO THE DRAG WRITES `week_no` AND NOTHING ELSE.** It is the one field that
says which round; the phone only ever DERIVED it; and this page already
corrects it on exactly that reasoning — the sent-back edit modal rewrites it
whenever the office moves a date, because *"a record dated the 3rd of
September cannot belong to the August sheet"*. What the worker reported —
the day, the plot, the job, the batches, who did it — is untouched.

**ONE FACT IN ONE PLACE, which is why this is a write and not a mark on the
office's own row.** The pairing is read by this screen, by
`applyFieldRecords` (which has its own copy of the loop) and by
`maintFieldCredits` in the payroll module, all keyed on the week. A pin
stored beside the schedule would have to be taught to all three — and a rule
living in one of them is a rule the other two do not obey, which on this one
is a crew paid for a round nothing credits them with.

Six things in it, and four are rules this file already has:

- **`recPinRefusal` IS THE ONE RULE, ASKED THREE TIMES** — to decide which
  rows light up, at the drop, and again at the write, because a row drawn
  before the month moved is still on the screen. It refuses another plot
  (that is another plot's capacity paid for work nobody did there), another
  job (*是同一个工*, the office's own words), a CHECKED row (settled, and
  the claim is paying on it — Uncheck first), a row carrying no round, and
  **a round another row of that plot and job already shares**: two rows on
  one round is the ambiguity the pairing refuses to answer, and a drag that
  wrote it would leave the record looking filed and still loose.
- **THE GESTURE IS OFFERED ONLY WHERE IT CAN LAND.** A loose row is
  `draggable` only where `recPinTargets` finds a row, and where it finds
  none the tag's own hover says so rather than leaving somebody tugging at a
  row that will never do anything.
- **THE WAY BACK IS DERIVED, never remembered.** Nothing records which
  records this page filed, so the × on a waiting chip is offered on a record
  whose round is not the week its own day falls in — which is every record
  the drag moved, and no record that matched by itself, since for those the
  two numbers are the same and the button would change nothing. A phone can
  legitimately send such a record too, so the confirm names BOTH numbers and
  lets the office judge rather than claiming to undo something it cannot
  know it did.
- **IT IS A GATE AND NOT A PAINT.** `mayMaintAct('approve','view')` decides
  whether the row may be picked up AND whether the write goes through, and
  section 7 of the test calls the writer straight out of the console on a
  page that drew no handle — the only way to tell the two apart.
- **THE TINT IS IN THE WORK RECORDS BLOCK, not beside the markup rules.**
  `#recview-list .rec-table tbody td` carries an ID and sets white, so a
  class rule cannot reach it however many times it is repeated — the first
  version wrote the loose tint and both drop tints four hundred lines up,
  where they looked right in the source and did nothing on the screen. That
  is also why the loose row's own cream had never shown since the Work
  Records redesign.
- **Nothing to run in the database.** `week_no` has been a column since
  `add_maint_field_batch.sql`, and this page already writes it.

`tests/a_record_is_dragged_onto_its_round.cjs` is 30 checks and **15 fail on
the previous page**. It fires REAL `DragEvent`s at the real rows, because a
drag simulated by calling the writer proves nothing about the screen, and it
asks for the **computed background** of both lit rows as well as the class —
which is what caught the ID-specificity fault, and what a class check passes
straight over. Two things its fixture had to learn: the three refusals each
have to sit on the row they are being refused FOR (`recPinRefusal` asks the
plot first, so a weeding row on another plot is refused for the plot and the
job test is never reached), and the checked row has to be a round the record
does NOT fall in, or it pairs with it and is never loose to begin with.

##### AND THE DROP IS A MERGE: take the side that HAS it, ask where they differ

The office, over a drag in progress: *"现在我要drag去下面一个 每一次merge 你
要看有什么部分不一样 有的就跟着有的 例如下面的没有工人 上的有工人那就跟着上
的 上的有日期下的没有 就跟有日期的 但是chemical部分会不一样 如果不一样 你要
让我选哪一个是对的 还是两个都不对 我可以manual改"*.

**THE TWO ROWS BECOME ONE, AND THE ONE THAT STAYS IS THE SCHEDULE ROW.**
That is the row the office checks, the row the claim pays and the row that
carries the round; the record becomes its waiting submission, which is what
writing `week_no` already did. So the drag did not change — what it opens
did.

**THREE STATES PER FIELD, and the office named all three.** A field only one
side has, or one both sides agree on, is **STATED and never asked**: a choice
with one answer is a question nobody has to read, and a dialog of them is a
dialog people click through. A disagreement is asked, with **neither, key
it** as a third answer, because *两个都不对* is a real outcome and a pair of
wrong options is a dialog somebody has to cancel out of.

**TWO FIELDS ARE NOT MERGED, AND THE WORKER IS ONE OF THEM** — which is the
office's own FIRST example (*下面的没有工人 上的有工人*), so it cannot simply
be absent: a dialog silent about the field somebody named reads as the dialog
ignoring them. It has a row of its own, shown and not asked:

| | |
|---|---|
| **the CREW** | a tick is MONEY, written when the Field Conductor APPROVES (`syncTicks`). Copying a name here would either credit somebody for work nobody signed off, or — written as a remark — put a sentence on the row that LOOKS like a credit and pays nobody. The row says when it lands instead. |
| **the QUANTITY** | the office settled this one themselves — *"link的capacity完全不要管手机送进来的，我要link这个summary report"*. The phone sends the balance of the batches ticked as at the day it was SAVED, counting neither culling, which is not the figure the claim is reconciled against. It is not a field of the dialog at all. |

**THE OFFICE'S OWN EXAMPLE PAIR AGREES, and that is the reading they may want
to correct.** Their screenshot pointed at the chemical as the thing that
differs: *Antracol 50gm + Bond 15mL* on the record against *Round 3: Antracol
50gm + Bond 15mL* on the row. Compared on the pairing's own `chemKey`, which
strips `^Round N:`, those are ONE chemical wearing a round label — so nothing
is asked, and only a genuinely different chemical raises the question.
Section 1 of the test asserts it, so a change to that reading fails here.

Five more things, and three are rules this file already has:

- **THE BATCH IS A SET and the DATE is a DAY.** `255, 271` against
  `271, 255` is one answer, matched through `PlotMovement.batchList` like
  every other batch comparison here; `21/11/2026` against `2026-11-21` is
  one day. Compared as strings either would be a question with one answer.
- **A VALUE THE OFFICE KEYED IS MARKED AS THEIRS** (`_tarikhByHand` /
  `_batchByHand`), which is exactly what that mark has always meant, so the
  field sync does not answer a question they have answered. A value taken
  off the RECORD carries no mark: it is the field's own first answer, and
  `applyFieldRecords` fills only an empty cell anyway.
- **THE ROUND LABEL IS PUT BACK ON A CHEMICAL** (`_recKeepRound`). `rowWeek`
  reads the week off the slot where a row has one and off `Round N:` where
  it does not, so a bare chemical written over a hand-keyed row would move
  it to another round with nothing saying so.
- **THE ROUND GOES TO THE DATABASE FIRST.** A merge that wrote the office
  row and then failed on the record would leave a row carrying a worker's
  day with nothing waiting on it.
- **ASKED AGAIN AT THE APPLY**, both the permission and `recPinRefusal`: the
  dialog has been on screen, and the row may have been Checked under it.
- **IT IS STYLED OFF THE PAGE ROOT TOKENS AND NEVER `--wr-*`.** Those are
  declared on `#tab-record` and the dialog is drawn at body level, so a
  `var(--wr-muted)` in there resolves to nothing at all — the same shape as
  the tint fault one section up, one selector along.

`tests/a_merge_takes_the_side_that_has_it.cjs` is 42 checks and **30 fail on
the previous page**. `recMergeRows` is pure — states in, states out — so
section 1 drives the real rule rather than reading the dialog back. Two
things its fixture had to learn, both of which make the whole file pass over
what it is for: **no row may be the record's own round**, or the record pairs
and there is no loose row to drag (the first version wrote one as Round 3
against a week-3 record and every drag check read *no draggable loose row*);
and **only ONE side may carry the remark**, or the *one side has it* rule —
the office's own first sentence — is tested nowhere.

**Nothing to run in the database.** The whole of it is on the screen.

##### AND THE DRAG DID NOTHING, because LAST MONTH'S ROWS were deciding

The office pressed OK on the confirm and sent the screen back: *"我按ok了无事
发生"*. An N2 record dated **21 Nov**, P & D, dropped on **N2 Round 3** — and
nothing moved.

**BOTH HALVES OF THAT ARE ONE LINE, and the first one is the real fault: the
record was never off the schedule at all.** 21 Nov is week 3 and the row is
Round 3, so the two match perfectly — and `_submissionScheduleRow` was
reading `records.filter(plot match)`, **every month of it**. `fieldKey` is
(job, plot, ROUND) and carries NO MONTH, and the schedule draws the same
rounds every month, so one record matched November's round 3, October's and
September's alike. `ids.length !== 1` is *more than one row matches, refuse
to answer* — which is right where it is a real ambiguity and catastrophic
here, because the ambiguity was invented by the reader.

**THEN THE DRAG COULD NOT FIX IT, which is the half the office saw.** The
write sets `week_no` to the row's own round, the row is Round 3 and the
record already carried week 3 — so it wrote the value that was there, the
re-read found the same three rows, and the screen did not move. A gesture
that writes what is already written and reports nothing is indistinguishable
from a dead button.

**AND IT RUNS THE OTHER WAY TOO, which is worse and was invisible.** Where
this month has NO row of that round and another month does, the record was
placed on the OTHER MONTH'S row — so it carried no chip anywhere (that row is
never drawn here) and was not loose either. **A record on no screen at all**,
which is the fault this board exists to stop, arriving through the very
function written to stop it.

**The pool is the record's own month** (`_recInMonth`, the page's own EXACT
test). That narrows nothing real: every other reader of `records` — the
table itself, `payrollRowsFor`, `applyFieldRecords` — is already month-
scoped, so a row this rejects is a row that is not on screen in that month
anyway, and pairing a chip to one was pairing it to something nobody can see.

**IT WAS PROVED BEFORE IT WAS FIXED**, by driving the shipped `index` and
`pair` over one record and the same row repeated per month: *November alone →
1 row, PLACED; November and October → 2 rows, LOOSE; Nov, Oct and September →
3 rows, LOOSE.*

Section 8 of `tests/a_record_is_dragged_onto_its_round.cjs` holds it and **all
3 of its checks fail on the previous code**, the last naming the record that
had gone quiet. The fixture needed last month's rows in it, which is the
point: **a fixture of one month cannot see a rule that reads every month**,
and the twenty-five checks above it passed over this the whole time.

**Nothing to run in the database.**

##### AND THE CHIP WAS A PILL, so the DATE was the part it threw away

Two messages, and the second is what the first was really about. *"直接放日期
啊 干嘛这样"* over a chip reading **`21 Nov 2...`**, then *"这什么意思"* over
an N20-R row reading **`10 Nov 2026`** with that same clipped chip under it.

**A PILL IS ITS BORDER, ITS PADDING AND ITS RADIUS — 19px of chrome round an
eleven-character date, in a column that is 103px whatever is put in it.** So
`21 Nov 2026` did not fit and `text-overflow:ellipsis` trimmed it, and what
it trimmed was the one thing the cell was there to say. No chrome now, and
**`white-space:normal`**: a long one WRAPS, because two short lines say the
day and an ellipsis does not.

**AND THE CHECK THAT SHOULD HAVE CAUGHT IT PASSED, which is the part worth
keeping.** *"the chip stays INSIDE its own cell"* was green the whole time —
**a pill with an ellipsis always fits its cell; it fits by throwing the
content away.** Its own comment even said *"a chip that fits by having lost
the information is not a fix"* and then measured only the box. The check is
`scrollWidth > clientWidth` now, beside asking for the day in full.

**THE SECOND MESSAGE IS WHY THIS IS NOT SIMPLY A BARE AMBER DATE.** A row can
carry a day of its OWN and a submission claiming another — the office's N20-R
exactly — and two dates one above the other with nothing between them is a
question. The answer was **one glyph in the width of a space** (`⏳`), with
the sentence and the name in the hover. **That lasted a day — see below.**

The fixture grew B4 for it: **the dash case cannot test this**, because a
cell with one date in it reads the same whatever the other line is marked
with.

**Nothing to run in the database.**

##### AND THE GLYPH WAS AN ABSTRACTION TOO: 我不知道这是什么意思

The office opened U12 and read **`⏳ 25 Nov 2026 +1`** under a dash, and
said the plainest thing there is: *"我不知道这是什么意思"*.

**THEY HAD BEEN TOLD, IN CHAT, THE DAY BEFORE, AND THAT IS THE PART TO
LEARN FROM.** A glyph means nothing to somebody who has not been told what
it stands for, and a sentence said in a message is said ONCE, to ONE
person, on ONE day. This file already had the rule two screens along —
*a screen that can answer a question and instead prints an abstraction is
the screen that made somebody ask it* — and the cell had **three** of
them: the hourglass, the `+1`, and a bare date standing under a dash with
nothing saying whose day it was.

**SO THE SENTENCE IS IN THE CELL**, on every chip, and the count is in
words (`rec.waitingN`, *2 records*). The hover keeps the worker NAMES,
which are the one thing there is genuinely no room for.

**IT IS THE SAME SENTENCE ON TWENTY ROWS AND THAT IS THE POINT.** The
argument against was noise, and it is wrong here: this is the Pending tab,
where every chip means the same thing, and repeating it is what makes the
tab readable. The office has now asked what it means twice.

Four things in it, and the last is what it cost:

- **ONE FACT TO A LINE** — the sentence, the day, the count. The column is
  the narrowest on the row and the sentence is the longest thing on the
  page, so the two cannot share a line at any width this table can afford.
- **THE SENTENCE MAY WRAP AND THE DAY MAY NOT.** *WAITING FOR* over
  *APPROVAL* reads perfectly well; `21 Nov` over `2026` does not, and a
  date in two pieces is most of the way back to `21 Nov 2...`. So the day
  has a line to itself with `nowrap`, and **the date column is given a
  width of its own** — `table-layout:fixed` with no widths shares the
  minimum equally, about 94px, of which the cell's padding leaves under
  75. The other eleven give up about 3px apiece, and all eleven are short
  or already wrap.
- **NO ELLIPSIS ANYWHERE IN THE CHIP.** That is what let the date go the
  first time, and a rule that trims is a rule that will trim the one thing
  the cell is for.
- **IT IS THE SAME WORDS AS THE LOOSE ROWS**, which have carried
  `rec.waiting` in their colspan cell all along. Two wordings for one
  state is how they drift.

**The sentence has to earn its own test.** *"no bare +n is left"* and *"no
glyph is left standing in for the sentence"* are asserted as ABSENCES, as
hard as the words are asserted present, or the next person adds a glyph
back beside them and every check stays green.

`tests/the_records_list_is_three_parts.cjs` is 48 checks and **7 fail on
the previous page**. Its fixture grew a SECOND worker on B2's round —
*"one waiting record per row cannot test a count at all"*, and `+1` was
half of what the office could not read. The one-line checks are **measured
against the rendered line-height**, because a width in the stylesheet
proves nothing about the font that renders it; and the probe finds a
SCHEDULED row's chip, since the loose rows write the sentence as plain
text, carry none of the chip's spans, and come first in the list.

**Nothing to run in the database.**

##### AND THE ORANGE CAME OFF APPROVED, because the fault it warned about went

The office looked for the Approved-tab chip twice and could not find one —
*"我没看到"* — then ruled on it in one line, *"Approved tab 的橙色 完全不需要
这个功能"*, and in the next breath said what it had really been for:
*"只是我看到我即将check的行有没有工人的记录还没进来"*.

**THAT IS A WARNING, AND IT WAS WARNING ABOUT A REAL FAULT ONE LAYER DOWN.**
`applyFieldRecords` opened with `if (!plots.includes(r.plot) || r.checked)
return;`, so a record the conductor VERIFIED after the office had Checked
the row reached nothing at all: no tick, no walk, no link for the Audit
column, and the group was then counted as unpaired. **That worker's share
of the plot was simply gone, with the row still looking complete.** The
orange was the office's one chance to notice before pressing Check.

**SO THE FIX IS THE FAULT AND NOT THE WARNING** — *"如果我check了 还有工人的
工作没被approved FC approved了 所有资料一模一样 除了地图 和 员工 就给他进来
就对了"*. A checked row now takes exactly two things, which are the two the
office named, and the orange on that tab goes because there is nothing left
to be warned about.

Six things in it, and four are rules this file already has:

- **IT ADDS AND IT NEVER TAKES AWAY.** The old refusal was right about half
  of itself: a PAGE LOAD must not move the piece-rate split under a row the
  office agreed, with nobody acting and nothing saying so. That is true of a
  REMOVAL — a settled row must not lose a worker to a record being deleted,
  unverified again or paired elsewhere — and `syncTicks` merges into what is
  there rather than replacing it. An UNCHECKED row still follows its group
  both ways.
- **WHAT IT COSTS, and the office had it in front of them: the other workers
  drop a share.** The plot is divided among the people ticked, so a fourth
  name takes the other three down. That is the RIGHT figure — it was
  overstated while he was missing — but it moves a row the office had
  settled, which is why it is written down here rather than left as a
  pleasant surprise.
- **A ROW CORRECTED BY HAND IS LEFT ALONE**, checked or not. `byHand` was
  already the guard and it is asked before any of this.
- **THE ROUND ROUTE ONLY, never the chemical fallback.** That one is guarded
  by `usedKeys` and is first come, so a checked row joining the queue would
  take a group an unchecked row has been taking since the day it was
  written. A ROUND key cannot steal from anybody — `idx[key]` is a plain
  lookup — so adding it to `usedKeys` only stops the group being reported as
  unpaired, which is now the truth about it.
- **NO DATE AND NO BATCH.** A checked row has both and the field only ever
  fills an EMPTY cell, so refusing them changes nothing today. It is written
  out rather than left to that guard because the office asked for the worker
  and the map and named nothing else, and the test asserts the branch
  mentions neither. **It is unconditional, which is worth knowing because
  the office assumed otherwise** — *"本来就是同一个日期 所以才不动"*. True of
  their case and not the reason: the branch never writes the date, so a
  record claiming another day could not move it either.
- **AND THE CHEMICAL IS ASKED, which the round key does not do.** The office
  found it in a question — *"同一个工种 同一种药水 对吗"* — and the answer was
  no: the key is (job, plot, ROUND), and **their own U1 carries `Round 1:
  Antracol 50gm + Bond 15mL` AND `Round 1: Cyper 60mL + Bond 15mL`**, two P &
  D rows of one plot in one week, so one field group answers for both. On an
  UNCHECKED row that is what it has always done and is left alone — both
  rows are open and a tick on the wrong one is the office's to move. On a
  CHECKED row nobody is looking, so `_chemMatched` narrows the group to the
  records whose chemical agrees. **Strictly a narrowing:** a record with no
  chemical has nothing to be matched on and keeps the round as its only
  route, a row with no chemical asks nothing, and the comparison is
  `chemKey`, so the `Round N:` label off the front is not a difference.
- **NOTHING IS STRIPPED.** No group found is not a reason to take a settled
  row's links, ticks or track away: those belong to the records it was
  agreed with.

**WHAT THE REMOVAL COSTS, named rather than buried:** a record still waiting
on an approved row is now on NO tab of this page. It is in no count either,
so no number promises a row nobody can find, and it is not lost — it is
sitting in the Field Conductor's Verify Hub, which is where it is waiting,
and the moment he presses Verify it lands on the row by itself. That last
clause is only true because of the change above; before it, removing the
orange would have been hiding the one visible symptom of work going unpaid.

**THE ALL TAB OBEYS THE SAME RULE**: it drew the chip on every row, so a
checked row read WAITING FOR APPROVAL there and not on Approved, and the
office saw it on another machine. On All an approved row carries no chip.

**THE SENTENCE HAS ONE CASE LEFT** and the office kept it: a PENDING row
carrying a day of its own — their own N20-R, `10 Nov 2026` with a claim for
the 21st under it. Two dates one above the other with nothing between them
is a question whatever else is true.

Section 2 of `tests/checked_locks_the_qty_not_the_crew.cjs` is the rule,
driving the SHIPPED `syncTicks`, and its fixture **seeds the sheet** because
a group that grew and a group that shrank answer identically on a row with
nothing on it — the removal half would be tested nowhere. Section 3 asserts
the wholesale `|| r.checked) return;` is gone and that the branch replacing
it reaches the worker and the walk and nothing else. **Nothing to run in the
database.**

##### AND A CHECK DOES NOT HIDE WHO IS STILL WAITING

Two screenshots side by side, and the office's own reading of them: *"现在的
意思是 在FC portal还没被approved的case居然出现在approved那边并且被checked了"*.

**BOTH SCREENS WERE RIGHT AND THE PAGE WAS HIDING THE DIFFERENCE, which is
the fault and not the row.** The office had keyed that row by hand and
Checked it, so it is approved — the section above is why, and that half is
correct. What was wrong is what the Check then did to the WORKER'S OWN
record: `_coveredByChecked` left a waiting submission off the Pending list
whenever a CHECKED office row covered the same morning, so pressing Check
took the worker's record off the one screen that was asking about it.

**THE ROW LEAVING PENDING AND THE RECORD LEAVING PENDING ARE TWO DIFFERENT
STATEMENTS, and only the first is true.** The office agreeing a quantity says
nothing whatever about whether the Field Conductor has verified the morning —
and until he does, `syncTicks` reaches that row with nothing (the ADD-ONLY
branch one section up is what finally lets a late verification land). So the
screen was reporting a crew as settled while the name behind it had still not
arrived, with the FC Portal card sitting there and the office unable to see
why the two did not add up.

**IT WAS INVISIBLE BOTH WAYS, which is why it took a screenshot.** The row
reads complete on Approved, the record is gone from Pending, and the FC card
is on a different phone — three screens, none of them saying a word.

Four things in it, and three are rules this file already has:

- **`_coveredByChecked` IS DELETED, not narrowed.** The one thing it did was
  hide work, and the whole argument of the Pending tab is that an arrived
  submission nobody has looked at belongs on a screen. `_checkedRoundKeys`
  stays, with one reader left (`_fieldUnpaired`) and a doc comment saying so,
  because a group a checked row is pairing with is not *verified work that
  reached the office and attached to nothing*.
- **THE REMOVAL ALONE CHANGES NO PIXEL, and that is the near-miss worth
  keeping.** The waiting chip is drawn on PENDING ONLY — the office took the
  Approved-tab orange off themselves (*"Approved tab 的橙色 完全不需要这个功
  能"*) — and the row they were looking at is approved, so deleting the hide
  puts nothing back on their screen. Shipping that as *the fix* would have
  been a true change that answered nothing they had asked.
- **SO THE CHECK ASKS, at the moment of the press.** `_waitingOnRow(r)` is
  `_submissionScheduleRow` asked the other way round, and `toggleChecked`
  names the worker, the day and the count before it writes, and says plainly
  that nothing on the Approved tab will mention it again. **Asked only on the
  way IN**: an untick is the office taking the agreement back, which is the
  safe direction and already has a confirm of its own.
- **IT DOES NOT REFUSE.** The office may well mean to agree the figure ahead
  of the conductor — that is their screen and their decision — and a gate
  here would be this page overruling them. The press is answered, not blocked.

`tests/a_check_does_not_hide_who_is_waiting.cjs` drives the real page: **24
checks, 17 of them failing on the previous build**, the headline one in the
office's own terms — *the waiting record is still on Pending after the row is
Checked*. **Nothing to run in the database.**

##### AND THE CHEMICAL NAME IS NOT EVIDENCE, EXCEPT ON P & D

The office, over an Interrow card for Muhamad Azhar on N1 whose chemical read
differently from the office row: *"现在的做法是对的 只要日期 工人 round 对
就可以进去 chemical就跟着operation那边的"*, then *"chemical那行 对round 1
round 2这样 后面的药水名字不用一致 因为可能会被改"*.

**THEY OVERRULED THE OBVIOUS FIX TWICE, and the reason is a fact about their
own data: the chemical on a row GETS EDITED.** A round is a fact about the
work; the chemical beside it is a label the office changes. So a phone sending
`Acosta 120mL` against an office row reading `Round 2: Acosta 120mL` — or
against `Round 2: Monex` after somebody corrected it — is the SAME morning,
and `_coveredByVerifiedMorning` comparing the day, the plot, the job and the
worker and nothing else is right.

**AND THEN ONE EXCEPTION, in three words: `PxD要看药水`.** P & D really does
run two different chemicals on one plot in one week — their own U1 carries
`Round 1: Antracol 50gm + Bond 15mL` and `Round 1: Cyper 60mL + Bond 15mL` —
so there the chemical is the only thing that tells two mornings apart.

**IT IS ASKED ONLY WHERE THE ROUND CANNOT ANSWER.** `_chemMatched(row, list,
ambiguous)` takes a third argument, and `ambiguous` is **two or more office
rows sharing one `_fieldKey`** (job, plot, round) — counted once into
`roundRows` before the loop. On every ordinary row the chemical is not
consulted at all, so nothing the office said is overruled; on the one shape
where the round is not an answer, the group is narrowed to the records whose
`_chemKey` agrees. **Strictly a narrowing**: a record with no chemical, or a
row with none, keeps the round as its only route.

**THE CHECK IS WHAT STOPPED TWO MORE CHANGES.** The same reading suggested
adding the ROUND to `_coveredByVerifiedMorning` (two rounds of one job on one
morning read as one) and the chemical beside it.
`shared/CHECK_a_second_round_the_same_morning.sql` is read-only and answers it
off the real data; the office ran it and it came back **22 waiting, 0 hidden
by this rule, 0 of them on a DIFFERENT round** — so neither change moved
anything at all, and both were dropped. *"What does this actually move"*
reversing a decision that reads perfectly well on paper, for the third time in
this file.

Section 1 of `tests/checked_locks_the_qty_not_the_crew.cjs` lifts the shipped
`_chemMatched` and drives it both ways round, and its wrapper passes
`ambiguous` TRUE on purpose: that section is about the narrowing, and lifted
with the flag false every check in it would pass over the rule.

#### AND A ROW THE OFFICE NEVER PLANNED IS ADDED BY THE FIELD CONDUCTOR

The office: *"如果worker那边没有的schedule 我想要FC可以帮忙加 加了以后工人才
开始做就有track record了"*.

**THE PHONE IS WHERE THE WHOLE OF IT LIVES, and this section is here for the
two halves that are the office's.** The worker's to-do list IS
`nops_maint_state` read through `worker_schedules` and nothing else, so a plot
the office could not name on the 1st has no row to tick on the 15th — and it
is the WALK the office is after, which only the person in the plot can
record. The conductor could already key such a job himself; what he could not
do was put it in front of the person who walks it.
`Barcode_Counter/CLAUDE.md` has the rules.

**IT IS NOT WRITTEN INTO `nops_maint_state`, and that is the one thing to
know before changing anything here.** `saveSchedule` writes that payload
WHOLE on every press, so a row a phone put inside it is a row the next office
save drops silently — possibly while a worker is standing in the plot. The
extra rows therefore live in **`nops_maint_extra_tasks`** beside the plan and
are merged on the phone, the same way a replant plot is offered without being
keyed. The office's own Work Maintenance page reads neither and is untouched.

**THERE WAS NO WAY TO DO THIS WITHOUT SQL.** A worker signed in with a PIN is
`anon` and cannot read any table directly, so the rows reach the phone through
`worker_extra_tasks(p_token)` like everything else on that portal.
`shared/RUN_ME_fc_adds_a_row_for_the_worker.sql` is the table, the function
and the grants. Three things in it:

- **IT IS SCOPED BY PLOT, not merely by nursery** as `worker_schedules` is.
  `worker_submit_maint` refuses a save against a plot `worker_plots` does not
  return and raises 42501, so a row offered outside the boundary is a plot
  somebody walks and is only then refused for — AFTER the walk. The phone
  filters as well; this is the half that cannot be got round.
- **A REMOVAL IS A RECORD AND NEVER A DELETE**, and the unique index is
  PARTIAL on `removed_at` so the same plot can be added again. Same choice
  the rejected signup and the admin-closed plot made: a conductor who added
  the wrong plot must not need the dashboard to put it right.
- **A DATABASE WITHOUT THE TABLE ANSWERS NOTHING RATHER THAN RAISING**
  (`to_regclass`), so the function can be installed before or after the
  table and neither order breaks a board.

**WHAT THE OFFICE SEES IS NOTHING UNTIL THE WORK IS DONE**, which is their own
answer to the question (*"工人做了才出现"*). The record arrives, the conductor
verifies it, and the row then appears under its plot on the Records list,
because a verified record matching no planned round is already drawn there —
*"WORK NO SCHEDULE ROW CLAIMS SITS UNDER ITS OWN PLOT"*, one screen along. So
no office screen was added for this, and the two changes meet without either
knowing about the other.

**AND THE `pay.unpaired` BANNER IS WHERE THIS LANDS ON THE SCHEDULE SIDE.**
Such a record pairs with no planned row, so it is named there — *verified work
that reached the office and attached to nothing* — and its one remedy, *add
the row to the schedule for this month, then Sync from Schedule*, is now
exactly right for it where it is only one of three causes for the others. That
sentence is owed a second look the day anybody touches it.

Tested on the scratch Postgres against the state production is actually in:
run fresh, run twice, a duplicate add refused by the index even in another
letter case, a bounded worker seeing only his own plot while a worker with no
boundary sees every one, a removal hiding the row, a re-add after a removal,
and a bad token raising *not signed in*.

## Worker Activity downloads ONE job, for the nurseries ticked

The office: *"Work Activity 全部应该要有一个Download button for 不同的工作，如果
少人可以是 Portrait 的，如果人多就是 print Landscape的。我要一次可以download
1个/2个/3个 nursery。记得要有title ... Download button用Icon就可以了。"*

- **The button is an icon** (`#wr-dl-btn`) and opens a window
  (`openWrDownload`) naming the job on screen and the month, with a tick per
  nursery that job is done in (`wrDownloadNurseries`: the job scope; Culling
  Monitoring its own three; Seed Planting the Pre Nursery only).
- **The file is the job on screen and nothing else.** It used to print all
  four maintenance sheets whichever was open. `downloadPayrollPDF({ job,
  nurseries })` draws one section per nursery, each starting its own page;
  called bare it prints the job and nursery on screen, as before.
- **Portrait or landscape is decided per nursery** (`orientFor`): portrait
  while that crew's worker columns fit across the tall page without
  splitting, landscape otherwise. Every later page goes through `newPage()`,
  because a bare `addPage()` takes the FIRST page's shape.
- **The title says the job** (`WORKER RECORD — LOADING SEEDLINGS`) and so does
  the file name, with every nursery in it.
- **Loading Seedlings and Culling Monitoring had no paper at all**;
  `drawLoadingSheet` and `drawCullSheet` are theirs, off the same rows the
  tabs draw (`loadingSeedlingsRows`, `cullIncentiveRows`).
- `wrDownloadGo` reads the data a nursery not on screen needs (transplanting,
  DOs, culling) BEFORE the file is made.

**There is no Print beside the page heading** (*"Batu Niah Nursery — Nov
2026"*): it printed the four maintenance jobs and the office took it off
(*删掉旁边的print button*). The download icon on Worker Activity is the way
to the paper; `printMaintAll` and its CSS went with the button.

**On P & D, Weeding, Manuring and Interrow the download window is By Work
and By Nursery, nested** -- *"tick PxD, 旁边要出现选项 BNN UNN1 UNN2; tick BNN,
旁边要出现4个工作 可以untick"*. Ticking a job opens BNN / UNN1 / UNN2 beside it,
ticking a nursery opens the four jobs beside it, all ticked and untickable;
nothing starts ticked. What is drawn is every (job, nursery) pair ticked in
EITHER list, once (`wrDownloadPairs`), ONE file, a section per nursery per job
(`downloadPayrollPDF({ pairs })`). The other jobs keep the By Nursery list.

`tests/every_job_downloads_by_nursery.cjs` serves the repository itself;
23 checks, all failing on the previous page. Nothing to run in the database.

## The Sales Web publishes what the Monthly Maturity Allocation says is left

February 2027 read **29,042** After Deduct Reserve on Stock & Sales →
Monthly Maturity Allocation, and the Sales Web's Publish to Sales Web
dialog read a raw maturity of 35,027, a customer allocation of **0** and
*"only 2,938 is currently available"*. The dialog had its own rule, and
it was different in three places:

- **The date.** It dated a transplant off the remark, then `created_at`,
  and never `transaction_date`, so a row keyed against the wrong save day
  matured into the wrong month.
- **A DO came off the PLOT, whatever the batch.** Every sale ever made out
  of U3, last year's crop included, came off February's U3. That is the
  2,938. The office matches a DO line on the batch AND the plot.
- **The reservation was a column nothing writes.** It read
  `shared_plot_allocations.reserved_qty`. The customers are the chips in
  `shared_batch_customer_allocations`, each capped at what its order still
  owes (AL quantity less the DOs against that AL; nought for a cancelled or
  closed AL; a spent order reserves nothing).

`shared/shared_month_maturity.js` is the office rule written down, pure,
and **`public/month-maturity.js` in MJMNursery-Sales-Web is its copy, word
for word**. The stock, the allocation, the suitable-for-sales figure and
Sync from Batches all read it there, so a month's product stock IS After
Deduct Reserve (less what was moved to another product, plus what was moved
in), and the dialog's *After deducting customer allocation* is that figure.

**The office page does not read the shared file.** Its own code in
`operation_stock_sales.js` stays the original, and
`tests/the_sales_web_reads_the_maturity_table.cjs` is what keeps them
together: one ledger carrying all three traps, the REAL office page's Feb
2027 foot, the shared file, and the REAL Sales Web `computeProductStock` /
`computeCustomerAllocation`, all compared, plus the two copies compared.
**3 of its checks fail on the previous Sales Web code**, in the shape the
office saw: raw low, allocation 0, available a fraction. A change to the
office table's arithmetic is a change to this file and to its copy.

Not copied, deliberately: Plot-R rows (the web sells by month), the
location filter (it cuts the list, never the totals) and the flow-back of
chips that no longer fit (the office page deletes those itself, so the
database already holds the result). **Nothing to run in the database.**

## Review AL Details names every DO, and hands the customer a statement

On the AL page (`operation_booking.html`) the DO history read "-" for the
date and the plot and breed on every row, because its read of
`shared_do_records` asked for seven columns and none of them was a date or
a plot. The Delivery and BA pages carry the same modal and always asked.
The read asks for them now, and a DO with no `delivery_date` (one raised on
a phone) shows the day it was saved (`doDayOf`).

**Download** on that section is a PDF for the customer
(`downloadALStatement`): the customer, order number, AL, order date, order
quantity, every collection with its plots and breeds (no quantity per plot, on screen or paper; the same on the Delivery and BA pages), the running balance
and the total. A cancelled DO is no collection and is left off; nothing
internal (BA form, remark) is printed. It is built from the rows the
modal already drew, so the paper cannot disagree with the screen.
`tests/an_al_shows_its_collections.cjs`; its stub projects a read to the
columns asked for, which is the only way the fault shows. Nothing to run.

## An AL balance is worked out from its DOs, and the DATABASE stores it

`shared_al_orders.balance_quantity` was written by six screens, each as the
old stored figure minus this DO, or as ordered minus what that page had
loaded. A stale read anywhere won: on 25 Nov 2026 **82 of 429 ALs** were
wrong, **81 too high**, and the phone Consent and DO Signing pages showed it.

**The rule is the office Booking page own** (`fetchData` in
`operation/operation_booking.html`): ordered less the `total_qty` of every DO
on that AL that is not `Cancelled` and has no `[CANCELLED]` in its remark.
Three copies, change all three:

- `shared/RUN_ME_al_balance_is_the_dos.sql`: `al_delivered_qty`, a BEFORE
  trigger on `shared_al_orders` that REPLACES whatever balance a screen sent,
  and an AFTER trigger on `shared_do_records` that works the AL out again
  when a DO is added, edited, cancelled, moved or deleted. So a stale write
  from any app, any version, lands as the right figure.
- `Mobile/src/lib/alBalance.js`: Consent and DO Signing work it out from the
  DOs, paged past 1,000, and fall back to the stored figure with no line.
- the office Booking page itself.

**It was written on 25 Nov and NOT run until 18 Dec 2026**, so for three
weeks every screen went on writing its own figure: 107 of 466 ALs were wrong
by then (103 too high, ZQXDV3 at 500 with 500 out, GWVRZ1 786 for 200). Run
on 18 Dec: triggers 2 of 2, 107 repaired, 0 disagreeing, both probes yes.
**A RUN_ME file on main is not a file that has been run**: check the
trigger is in `pg_trigger` before blaming a screen.

**No screen writes the balance any more** in the office (Booking edit,
Delivery add and delete, `mobile/mobile_do_signing.html`) or in the Admin
Portal send. The FC Portal and the Sales Web still send one; the trigger
replaces it. `Mobile/tests/the_al_balance_is_the_booking_figure.cjs`.

## A closed AL can be reopened

Review AL Details on `operation_booking.html`: a Closed AL shows **Reopen
AL** (`reopenAL`, the same `al_manage` tick as Close AL) where Close was.
It sets the AL back to Unverified and writes the remark `[REOPENED by X on
<when>] Was closed: <reason>`, so the close stays on record (Close had
replaced the whole remark with `[CLOSED] reason`). The linked Sales Web
order, if it reads Closed, goes back to the last status before Closed on
its own `salesweb_order_timeline`, with a timeline line saying why; with no
earlier status it is left Closed and the alert says so.
`tests/a_closed_al_can_be_reopened.cjs`. Nothing to run in the database.

## A maturity row says how old its seedlings are

Under each Maturity Date on Monthly Maturity Allocation, small and muted:
**(10 Months)** — the batch's age AS AT TODAY, off its seed-in date. The
anchor is the Batch Record's own (`processBatchLogic`): the KEYED
`transaction_date` of `Seeds_Received`, `created_at` only where nothing was
keyed, newest reception row wins, whole months as days / 30.44. A batch
with no seed-in row shows no age rather than a guess.
`tests/maturity_shows_the_seedling_age.cjs`.

## The boss's AI agent reaches the system through ONE Edge Function

`supabase/functions/mjm-mcp` is the MJM AI System as an MCP server (Streamable
HTTP, JSON responses, no session), added to Claude as a custom connector. Five
tools and nothing more: **check_stock**, **list_products**, **create_quotation**,
**find_quotations**, **confirm_order**.

- **THE LINK IS THE KEY.** A Claude connector takes a URL and nothing else, so
  the secret rides in the path: `…/functions/v1/mjm-mcp/<MCP_SECRET>`. A wrong
  or missing key is a plain 404. Changing `MCP_SECRET` switches the old link off.
  It is deployed with `--no-verify-jwt` because Claude sends no Supabase login.
- **IT RUNS AS THE SERVICE ROLE**, so row level security does not stand behind
  it — the tools ARE the permission. It writes to `shared_quotations` and to
  nothing else, and never deletes; the test asserts both off every request.
- **check_stock IS THE DASHBOARD, BY CONSTRUCTION.** The Stock Analysis rule is
  `shared/shared_stock_analysis.js`, read by the page (`classify`) and by the
  function (`buildStockRows`, `orderBalances`, `openOrders`). The function
  bundles only what is under `supabase/functions`, so
  `supabase/functions/_shared/stock_analysis.js` is the SAME FILE, byte for
  byte. Change one, copy it to the other — the test fails on a single byte.
  `buildStockRows` is `loadMaturity()` written down; change one, change the other.
- **A quotation is a DRAFT** numbered QOPS<n>/MM/YY the way the Quotation page
  numbers them, and a number taken a moment ago (23505) moves to the next.
  Only a PUBLISHED Sales Web product can be quoted at its price.
- **confirm_order marks a quotation ACCEPTED and nothing else** — no Sales Web
  order, no AL; the office raises those as today. That was the boss's choice
  and is the safe first step.
- **Dates are Malaysian.** The Edge runtime is UTC, which is the day before for
  eight hours of every day; `myNow` / `myLocalDay` in `tools.mjs` are why.

`tests/the_mcp_reads_the_dashboard.cjs` runs the REAL `index.ts` in Deno against
a fake of Supabase's REST API serving the dashboard test's own ledger: 5,200
available and 7,000 owed on both. It needs Deno (`npm install deno` anywhere and
point `DENO=` at it); run it with `--node-modules-dir=none` semantics already
built in, because the repository's `package.json` otherwise sends Deno looking
for a local `node_modules`. It kills its function by PROCESS GROUP — the npm
wrapper starts the real binary as a child, and killing the wrapper alone left a
stale function answering on port 8000 for the next run.

## A scan point is a phone, and a reset clears only its own seals

The FC Portal lets two places scan one order at once and reset their own
part. `shared/RUN_ME_scan_points.sql` is the database half: the
`scan_point` columns on `fcportal_scan_records`, the ONE deleting function
`fcportal_reset_scans` (by point id; never a row already on a DO; the
rows naming no point only when asked), the per-AL cap trigger `fcportal_scan_cap`, a one-off clear of Imbok BB0RS8, a `fcportal_scan_resets` log of who
reset what, and the DO press-id index again. Its check names suspected
twin DOs. The rules are in `FC-Portal/CLAUDE.md`.

### On the hub, the Case Category list follows the system picked

The hub drawer raises with Nelos as its source, and Nelos is on no From
System list, so it only ever offered titles left open to Any system. The
office picked FC Portal and found nothing but Other. Once a system is
chosen under Assigned To, the list is what THAT system solves
(`mayOffer` / `hubSolverOf` in `nelos_dashboard.html`); a title with an
EMPTY From list is still left out, being one the system opens by itself.
Before a system is chosen, and on a deep link naming a real raising system,
the From System rule stands. The drawer also re-reads the titles each time
it opens. The two raise forms on real modules are untouched.
`tests/the_hub_category_list_follows_the_system.cjs`. Nothing to run.

## A maturity row can be LOCKED, and the waiting list sits under it

Seedling Sales Control → Stock Allocation, in the office's order: the
Monthly Maturity Allocation table, then **Waiting List & PO**, then the
Capacity Heatmap (the heatmap was on top; they asked for the two swapped).

- **A locked row keeps its customers** (`locked`, `locked_by`, `locked_at`
  on `shared_plot_allocations`, `shared/RUN_ME_maturity_lock_and_waiting_list.sql`).
  The 🔓 Lock button is in the Customers cell. Locked: the chips lose their
  grip and ×, no card or chip lands on the row, and the page-load flow-back
  leaves it alone (it reads red instead). **The paint is not the gate**:
  `removeAllocation`, `moveAllocationToBatch`, `allocateOrderToBatch`, the
  drag start and the drop (`matRowLocked`) each refuse in code. A culled or
  closed-out row is offered no lock. A database without the columns reads
  every row unlocked, and pressing Lock names the SQL file.
- **Month tabs draw open / pending on top and Sold Out, Culled and Closed
  under a divider** (`MAT_DONE_STATUSES`). The status is `buildRow`'s own,
  the split is stable, and every row is still in the totals. Plot-R keeps
  its History toggle.
- **Waiting List & PO** (`shared_stock_waiting_list`) is demand with no AL
  yet: day, customer, PO, breed, qty, wanted month, remark, status (Waiting
  / Allocated / Cancelled). It writes nothing else. The month strip totals
  what is waiting per wanted month, and the month open on the table above is
  lit there and on its rows. A missing table is SAID, never an empty list.
- **The Allocate Orders button can be dragged** anywhere; a press that moved
  it is not a click, and the place is kept per machine
  (`mjm_alloc_fab_pos`), clamped inside the window.
- **Inventory Map: Filter by Height** (≥100 / ≥120 / ≥150 cm or a typed
  figure). A batch passes on its LATEST height audit (`_buildInvmapHeights`);
  a batch never measured is left out while a filter is on. The sidebar shows
  each batch's height and audit date, and the map label the tallest batch.

- **The lock is a Material Design icon BEFORE the Maturity Date**
  (`matLockIconHtml`, lock / lock_open paths), its hover naming who and
  when; a locked row is orange end to end (`tr.mat-row-locked`), so
  everybody sees the plot cannot be given to anybody else.
- **The table fits the screen**: no minimum width, column widths in PER
  CENT (`MAT_COL_W`), tighter padding. **Under 900px it is 1080px wide and scrolls
  sideways inside `.mat-scroll`** (the office, on a phone: every column was
  a few letters wide). The test measures no sideways
  overflow at 1280 and 1440 wide.
- **The waiting list has four statuses**: Waiting, Contacted, Confirmed,
  Cancelled (`shared/RUN_ME_waiting_list_four_statuses.sql`). A row saved
  as Allocated reads as Confirmed (`_waitSt`), and the SQL moves it. The
  month strip counts everything not Cancelled as open.
- **The Inventory Map** tabs are PN, BNN, UNN 1, UNN 2 in that order and
  no UNE (`invmapNurseryTabs`); a plot label carries no % collected, a
  height under 100 cm reads `<100 cm` (`invmapMapHeight`), and a
  COLLECTION PLOT (something already out on a DO and balance still left)
  has an orange lorry driving in from the foot of the map and back, on a
  loop (`.invmap-lorry`, parked still under reduced motion).

- **A full-width row spans the columns SHOWN** (`matColCount()`: 11 on
  Plot-R, which hides After 10% Culling, 12 elsewhere). A `colspan="12"` on
  Plot-R made the fixed table grow an EMPTY twelfth column, which squeezed
  Customers and left a blank band right of Plot Balance. On Plot-R the
  hidden column width goes to Breed. The DROP CARD HERE box is a faint
  outline that lights only on hover and while a card is dragged.

`tests/maturity_lock_waiting_list_and_height.cjs` drives all of it.

- **The Inventory Map's batches ARE the Summary Report's**
  (`shared_plot_batch_balance`, qty > 0): which batches stand in a plot and
  how many is the report's answer, so the map cannot read "No batch" over a
  plot the report has seedlings in. It was its own rule for two days and
  broke twice -- N1 / 255 (a 3rd Culling row keyed with Culled 0) and then
  N2 / 253 (Culled 4,952 keyed with NO drone map) -- and the sweep found 26
  plot/batch pairs across every nursery hidden that way. An UNEVIDENCED 3rd
  culling takes nothing off, here as in the report. If the view cannot be
  read the map falls back to the ledger, where only a culling with `MapQty:`
  takes a batch off. Holding trays (Premium Care, Double-Tone) are never on
  it. A -R plot has no boundary of its own, so it is shown on its parent's
  label and in the parent's window (`invmapReplantsOf`). With no filter the
  side list runs in plot sequence (`invmapPlotCmp`).
  `tests/invmap_n1_and_replant.cjs`.


## Available stock is 10 MONTHS and above, or 1.5 m and above

The Stock Analysis Dashboard's rule (`classify` in
`shared/shared_stock_analysis.js`, the AI agent's copy under
`supabase/functions/_shared/` byte for byte) was "matured by the end of
this month" (transplant + 9 months). The office: *"available stock must
show 10 months and above seedlings and also 1.5 m or above plot qty"*.

- **Age is off the batch SEED-IN date**, days / 30.44 as the Batch Record
  counts it, as at TODAY: a row is available from the day it turns 10
  months (`readyDate`, seed-in + 305 days). A row with no seed-in date
  falls back to the old Maturity Date rule rather than vanishing.
- **Rows not yet available are filed by the month they turn 10 months**
  (`upcoming`), and the **Collection forecast is three months**: this
  month (stock on hand plus what turns 10 months later this month), then
  the next two, each carrying what the month before left. `_saForecast`
  takes an order month by month and never more than its balance.
- `tests/stock_analysis_dashboard.cjs` and
  `tests/the_mcp_reads_the_dashboard.cjs` share a ledger where U7 is
  matured by the old rule and only 9 months old, so it is NOT available.
  **The Edge Function must be redeployed** for the agent to answer by it.

## The M coin follows Portal View & Function, per portal

Every action on the phone dock (PALMS, Culling Calculator, NELOS, Pending
Verification, Mata Malam, Siram Go) is a row of System Setting → Portal View
& Function, and the dock reads the column of the portal it is drawn over:
the Worker Portal column on `/worker`, the FC Portal column elsewhere. NELOS
and Pending Verification are new rows (`nelos`, `verify`); absent is ticked,
so nothing moved until somebody unticks one. The keys are `DOCK_ACTION_KEY`
in Barcode_Counter `src/lib/portalSettings.js` too. Nothing to run in the
database.

## A job the office adds is decided in the Add job window, and it is a section of its own

Work Maintenance -> Settings -> Where Each Job Is Done -> Edit -> **+ Add job**.
The office: *"全部东西要在pop out里面决定"*. The window asks the name, a
description, where it is done (Pre / Main / Both), the side bar (its own entry,
or under an existing job, which is always a SEPARATE section under that
sheet; a "together in the same table" option was shown as coming soon and the
office took it off, and the chip carries no "under ..." wording either), where the rows come from
(Transplanting one row per nursery with every plot added up, Transplanting one
row per plot, or rows added by hand), which columns it shows (date, plot,
batch, remark; quantity always) and how a row is shared (equally among those
ticked, or each worker keys their own). The job is one entry in
`nops_maint_config.custom_jobs`; its price is set on Piece Rate, where it waits
as Pending.

- **Its work is `nops_custom_job_rows`** (`shared/RUN_ME_custom_jobs.sql`),
  keyed (job_key, month, nursery, row_key). Until that is run the section
  draws, names the file, and shuts every box.
- **A Transplanting row is read off the office Transplanting sheet**
  (`transplantingRows`), each plot once at its own figure; nothing reaches the
  FC Portal or a worker phone.
- **Shared equally is the tick alone** (*平除的 不需要号码*): the cell carries no
  figure; the share is in a **Capacity per Worker** column after the workers
  (*平除的话加这个*), and each worker total in the foot.
- **Checked writes the figure read into `qty`**, so a linked row stops being a
  formula once agreed; Uncheck lets it go.
- **Under a sheet it is drawn into `#cj-sections`** after the sheet's own
  render (`renderPayroll` wraps `_renderPayrollBody`); its own entry draws a
  side bar button (`syncCustomSubnav`) and the page is the job.
- **The claim pays CHECKED rows** (`customJobLines` in
  `npayroll_script.js`), priced off the Piece Rate whose Used For is the job.
  With no rate the job is still listed on its sheet, the money blank and a
  line saying the price waits under Pending; nothing is paid until it is set.
  Which sheet follows where it was put: under a Work Maintenance job on Work
  Maintenance, under Seed Planting or Loading Seedlings on those, everything
  else (Transplanting, Culling Monitoring, its own entry) on Transplanting.
  The Monthly Payroll files it in that column. The dashboard trend does not
  count it yet.

`tests/an_added_job_is_a_section_of_its_own.cjs`.

## Life of Plot is now NURSERY OVERVIEW, and Life of Seedlings lives in it

The office renamed the page and regrouped its side bar (Dec 2026). The file is
still `operation/operation_life_of_plot.html` and its page tick is still
`lifeplot` (labelled Nursery Overview on Operation User Access): a label may
move, a key must not. **Every group, and every entry in it, runs A to Z**:

| Bird Eye View | PN, BNN, UNN 1, UNN 2 (`bev-*`, the office order, not A to Z); one panel named for the location, content still to be set up with the office |
|---|---|
| Life of Plot (Main Nursery) | Annual Transplanting Records (`record`), PALMS (`palms-board`, full title *Plot Activity Log Monitoring System (PALMS)* on its tooltip and under the heading), Plot & Cycle Records (`plots`), Sales & Transplanting Performance (`rotation`) |
| Life of Seedlings | `los` |
| Settings | at the foot, as before |

The view keys did not move, so every old `#view=` link still opens.

**The side bar top reads Nursery Overview** (in place of the MJM Nursery logo),
and **the page heading is the VIEW open** (*"里面就是直接是Title就好"*):
Plot & Cycle Records (the plot and nursery under it), Annual Transplanting
Records (the year under it), PALMS (its full title under it), Sales &
Transplanting Performance, Life of Seedlings, Bird Eye View (the location
under it), Settings.

**Inside Nursery Overview, Life of Seedlings has its filters as a bar at the
TOP** (*"Search可以直接在Tab那边，不要在里面"*), not the hover menu off the
left edge, and wears Nursery Overview's green and white. It is CSS only, all
under `html.rp-los-only` in `operation_reports.html`; the filters are the same
elements with the same ids, and Operation Reports itself is unchanged.

**Bird Eye View is the nursery map, and pointing at a plot shows what stands
in it** (*"里面要放苗圃地图，然后里面有batch/ breed/ qty/matured month and year/
average高度/多少month"*, then *"要直接看在Map里面，或者就是指着就会出所有的Info。
要整齐。不要Table在下面的。所以Map要Cover整个页面"*). The shared map
(`shared_plot_map.js`, one location, its tabs, title bar and key hidden) is the
height of the window less the page head; a plot is green with its total on the
label when anything stands in it, grey and Empty when not, and a -R plot is
counted on its parent shape. **There is no table**: pointing at a plot floats a
card (`bevTipHtml`) with every batch, breed, qty, matured, average height and
age, a tap pins it (a phone has no pointing) and Esc or a tap elsewhere closes
it. The location totals sit under the page heading.

`shared/shared_bird_eye.js` builds the lines, and every figure is another
screen own answer: qty is `shared_plot_batch_balance` (the Summary Report,
qty > 0) and for PN the Tray Status rule (`shared_tray_stock.js`); **Matured
and Age ARE the Monthly Maturity Allocation figures** (*"Matured month和Age就是
Follow Monthly Maturity Allocation的资料"*): its `loadMaturity` rule written out
in `build()` (a month row is the earliest Transplanted log of that batch and
plot, `setMonth(+9)`; a Plot-R row the batch earliest month-row maturity, else
the day it arrived; breed off the row, else the reception; seed-in the last
reception row in id order, `transaction_date` else `created_at`; age
`seedlingAgeMonths`). The test lifts `seedlingAgeMonths` out of
`operation_stock_sales.js` and compares: change one, change the other. **A PN
tray matures the MONTH it was sown plus three** (*"Pre Nursery 的 Matured就是从
Planting算到3个月"*, `plus3Month`, the papan tanda month rule, so the 30th
cannot overflow). **Breed is written AAR, UPB, IOI** (`breedShort`, the full
name on its hover). Average height is the latest audit day averaged (the
Inventory Map rule; PN trays are audited with no batch). A missing figure is a
dash, never a guess.

**PN is the office Pre Nursery plan, not a map** (*"PN的Bird Eye view方向要这样。
然后我们可以drag了自己转的"*, with their Google Sheet): a card per tray
(`operation_trays`), its name then a cell per batch (batch / breed, qty, the
day sown, Matures, age as "10m", coloured by months). A card lies UPRIGHT (name on top) or
ACROSS (name on the left); the turn changes the layout and never rotates the
text. Where each card sits is one `nops_maint_config` row, `bev_pn_layout`,
JSON `{byTray:{P1:{x,y,o}}}`, written by Edit layout and Save (an Operation
admin, `lpMayEditSettings`): drag a card, press its turn button. A tray with no
saved place takes the sheet own (`pnDefault`): P1 to P8 across down the left,
P9 to P30 upright along the top, P31 to P52 under them, the numbered trays
1, 2 ... in a row under those, Premium Care and Double-Tone across under P8,
anything else below; Reset to the sheet puts every card back. **The trays ARE
Pre-Nursery Settings, Manage Trays** (`operation_trays`, *"Plot号码，就跟着
Pre-Nursery Settings"*): one added there appears, one deleted there goes. **A
card has a cell per batch standing and no empty cells** (*"有的话才出现，不然就
不需要有空格"*): an empty tray is its name alone. **The plan has no scrollbars** (*"我不要用scroll的，直接抓了往
left就去Left的那种"*): it is grabbed and dragged (`pnPan`, a translate on the
canvas, kept from leaving the screen); in Edit layout a card is moved instead. Nothing to run in the database.

**PN AGE COUNTS FROM THE PLANTING DATE** (*"PN的Age从Planting date算"*): the tray earliest Planted log, so the cell, the summary buckets and the details table all read it; BNN / UNN still count from seed in (the Monthly Maturity Allocation rule). **HEIGHT IS BY BATCH** (*"高度是by batch的，有一个Data就全部都是"*): a row with no audit of its own takes the latest audit of that batch in any plot or tray (end of `build()` in `shared_bird_eye.js`), and a batch never measured reads `–`, never `? cm`. **In a PN cell the height sits ABOVE the Age** (*"高度下面才是Age"*), and the details table has Height before Age.
**A PN CELL HAS THE BREED DOWN ITS LEFT EDGE** (the office drew it: A / A / R
stacked), and the right reads `Batch 270`, Qty, Planting date, height, Age. **The
summary cards lead with SEEDLINGS** (*"重点不是Show几个Batch，是要Show total
seedlings"*): a Total seedlings card first, then 0m to > 3m, each the seedlings big and
the batch count small; the group rows in the details read the same way. **Edit layout:
a card dropped ON another card swaps places with it** (*"drag去隔壁，隔壁的就要往前交换
位置"*), the other one lit orange while it is under; dropped on empty floor it stays
where it is let go. Nothing to run in the database.

**A PN BATCH CAN BE MARKED PENDING CULLING** (*"Default就是Active，如果Pending Culled，Dashboard会直接扣除，但是Table里面还是会有"*):
the Details table carries a Status per tray and batch, Active or Pending Culling (a select for an Operation admin, a pill
for everybody else). Pending Culling comes off the age cards and the Total seedlings card, which say how many were left out;
the table keeps the row and its group total. One `nops_maint_config` row, key `bev_pn_status`, `{byRow:{"P3|230":{s,by,at}}}`,
read again before each write, and a tray and batch no longer standing is dropped from it (it is not drawn anyway). Nothing to
run in the database.
**Any Operation user who can open Nursery Overview may change the Status** (`lpMayPnStatus`: Operation admin or the `lifeplot` page tick), asked again at the write; the `nops_maint_config` write policy is `_mjm_ops_staff()`, so no SQL. Edit layout and Settings stay admin only.
**The Status is BY BATCH** (*"Status是要by Batch的，除了在Double tone和 Premium Care"*): one answer covers a batch in every numbered tray (key `B|230`), while Premium Care and Double-Tone keep their own per tray (`PREMIUMCARE|230`). `pnStNorm` reads an old per-tray key (`P3|230`) as the batch, so nothing saved is lost. The Details table is eight equal columns, every cell centred (`table-layout:fixed`). **Nursery Overview's Back goes to the Nursery Operation Management home** (`nursery_ops/nursery_ops_dashboard.html`), where its tile is.

**THE PN AGE CARDS ARE PRESSED TO SEE THE DETAILS** (*"我要能Click这些Card，然后下面才看到details"*):
the Details table is not drawn until a card is pressed (`PN_SUM_PICK`); Total shows every age group,
an age card shows its own group, an empty group says so, and pressing the open card again closes it.
The pick survives the once-a-minute LIVE redraw. Nothing to run in the database.

**A PN CELL IS `Batch : Breed`, Qty, Planting date, Age, cm** (the office own list;
Matures came off the card). The height is the tray latest audit day averaged, `? cm`
where the tray was never measured. **Under the plan sits a summary by age**, 0m, 1m,
2m, 3m and `> 3m` (batches and seedlings each; a batch with no seed-in date is a
`No age` card of its own, never dropped), **then the details table** grouped the same
way, youngest first (`renderPnSummary`, `#lp-bev-pnsum`, PN only).

**EVERY BIRD EYE VIEW MAP SAYS LIVE** (*"每个Map上面有一个Live的闪闪闪的东西"*): a
pulsing red dot, LIVE and the time the figures were read (`.lp-live`, `bevLiveStamp`),
top left on the BNN / UNN map and beside the Pre Nursery plan title. To make the word
true, the figures are read again once a minute has gone by while a Bird Eye View is on
screen (a 15s timer checks `BEV_AT`), skipped while a card is pinned, the PN layout is
being edited, or the tab is hidden. Still under reduced motion.

**A ZOOM IS KEPT** (*"Zoom到多少%, 那个%一直都Remain"*): the BNN / UNN map, the
PN plan and the PALMS board map open at the zoom and pan last left on them, after
another tab, leaving the page or a reload. It is per machine, in localStorage
(`mjm_lp_bev_view` and `mjm_palms_board_view` per nursery through the shared
map's `keepView` option; `mjm_lp_pn_view` for the PN plan). A caller with no
`keepView` keeps nothing, as before. Section 4 of
`tests/life_of_plot_reads_by_cycle.cjs`.

**Life of Seedlings is MOVED, not copied.** It is still built by Operation
Reports, because its builder is shared with the Seed In Report: Nursery
Overview frames `operation_reports.html?view=los`, which shows that one report
with no page header and no tab bar (`LOS_ONLY`, `rp-los-only`), and the
ordinary Operation Reports no longer offers it (`reportsShown()`); it opens on
Nursery Report. A login holding Nursery Overview but not Operation Reports sees
the frame refuse, which is that page's own gate. Tests that open Life of
Seedlings use `?view=los`. On a phone the side bar is a bottom bar that scrolls
sideways. Nothing to run in the database.

## Operation Reports has no Life of Plot report any more

The office took it off (Dec 2026): Life of Plot is its own page
(`operation/operation_life_of_plot.html`) and that is where a plot is read.
The report tab, `runLifeOfPlot`, its unfold rows, its Supplier filter
(`#f-los-supplier`, which only that report read) and every `isLifePlot`
branch of `syncFilterVisibility` are gone. A browser that last had it open
reopens on Life of Seedling (the remembered tab is only kept when it is still
in `REPORTS`). The Life of Plot PAGE is untouched. Nothing to run.

## Life of Plot reads a plot by CYCLE, and carries the Transplant Record by year

`operation/operation_life_of_plot.html`. A plot is filled, grown and 3rd
culled, then filled again, and each of those is a CYCLE. Its capacity is what
was transplanted in that cycle, never the plot's whole history added up.
**The office can set a plot cycles BY HAND** (*我可以自己加cycle 然后drag来drag去*):
Edit cycles over the plot (Operation admin) turns the cycle CARDS themselves into
the editor (*我按了edit 我就可以drag整条batch 从current cycle去previous cycle*): each
batch row is picked up whole and dropped on another card, the cards worked out
again on each drop; + Add cycle adds an empty card to drop on, Save; Automatic hands the plot back to the rule. One row
of `nops_maint_config`, key `life_of_plot_cycles`, `{plotKey: [[batch, ...]]}`,
read again before each save so another plot is not overwritten.
`lpCyclesByHand`: a batch the saved cycles do not name (transplanted since)
joins the latest cycle started by its day; an empty cycle is dropped. **A batch the plot never had a
transplant row for** (233 on B4, only a 2nd culling) is placed by its 2nd
culling day, then its 3rd (`lpBatchDay`): it sorted LAST before, so a cycle of
it read as the newest and CURRENT (*你应该auto区分哪一个才是最新的cycle*). Without
one, `lpCycles` is the rule: batches in transplant-date order, and a batch
transplanted AFTER the FIRST real 3rd culling (a Cull Date or a drone map) of
the cycle before it starts a new one. It was the LAST culling, and B1 read as
one cycle: 234 culled 1 Jun 2026, 252 in on 14 Jun, 237 and 241 culled 2 Aug. A plot opens as one card per cycle, newest first, each card with its own
dates, days and total. The office's Census & Drone Counting sheet lays B11 out
the same way: 228 + 229 = 12,121, then 263 to 271 = 12,275. The map colours
and the list read the CURRENT cycle. **A cycle is Complete when EVERY batch in it has its 3rd culling**,
wherever it sits, (shown as **Completed**), else **On going**: two cycles can run at once, and a batch
not yet 3rd culled moved by hand into an older cycle reopens it (B1: 261 into
cycle 1). **Completed is what the card SHOWS** (`lpCycleDone`): a batch whose 3rd culling still reads Est. (a Tab 6 row saved before any sale, 255 on N1) keeps its cycle On going. **Hide completed cycles** above the cards starts
TICKED on every plot and is asked **PER PLOT**. It was one flag for the whole
page, and the office found what that means: *"当我unhide B14的时候 我发现其他
plot也被unhide了 我不要"* — opening a completed cycle on B14 is a question
about B14, so the next plot opened read as unticked over cycles nobody had
asked to see. `_lpShowDone` is a Set of the plots somebody has opened, keyed
with `lpPlotKey` like the hand-set cycles, and a plot that is NOT in it is
hidden: that one rule is both the default and what a reload goes back to.
Kept in memory only, so moving between side bar entries keeps what was chosen
and a reload starts hidden again. **The fixture needs a SECOND plot with a
completed cycle** — a plot with none draws no tick at all, so every check
would pass just as green on a page that leaks; section 12 of
`tests/life_of_plot_reads_by_cycle.cjs` gives B13 one, and exactly one of its
checks fails on the previous page, in the office's own words.

The side bar's **Transplant record by year** (`buildTransplantYear`) is the
office's *Transplant Record 2026* sheet: a row for every plot Seedling Stock
holds, a column per month, a total per nursery, and the year with the one
before it on top. The figure is the transplant record PLUS the approved
calibration, which lands in the batch's transplant month. That is how the
sheet reads B11 in July 2026: 8,972 = 1,646 + 7,453 - 127.

`tests/life_of_plot_builds_the_sheet.cjs` (builder) and
`tests/life_of_plot_reads_by_cycle.cjs` (the real page) hold it. Nothing to
run in the database.

**PALMS opens inside Life of Plot.** Its side bar carries **PALMS** (the Plot
Status Map) as an ordinary entry under Life of Plot, and **Settings** (the
stage list, for the whole of Life of Plot) at the foot; each opens the REAL
PALMS page in a frame under the same side bar (`PALMS_PAGES`, `#view=palms-board`), ONE FRAME EACH and kept, the board loaded in the background once the page is up, so opening PALMS never loads it again (*为什么每次开palms都要load*: they shared one frame and Settings replaced the board). The PALMS
pages stay their own: they check their own access and write their own
records. With `?embed=1`, `shared_palms_nav.js` hides their ribbon, their
own side bar and the NELOS dock, so only one side bar is on screen; opened
on their own they are exactly as before. Embedded, they also wear Life of
Plot colours (*PALMS的颜色跟着大主题走*): `retheme()` swaps their teal and slate
for its cream, brown and green, and `THEME_CSS` does the Tailwind classes. The
stage MAP colours are data and are not touched. Section 3 of
`tests/life_of_plot_reads_by_cycle.cjs`.

**The nursery is chosen ONCE, top right** (`#lp-head-nur`), on Plots & cycles
and on PALMS; the year record and Settings show none. The map panel draws no
tabs and the Nursery chip row is hidden while a map exists; the Plot chip row
stays (the office asked for it back). Embedded PALMS hides its own `.pm-tabs`,
and `syncPalmsNursery` presses the matching one inside the frame, retrying
while the PALMS map loads.

The P.A.L.M.S tile on the Nursery Operation dashboard was taken off for the
same reason: PALMS is reached from Life of Plot now.

**The header and the plot choice are ONE card** (Dec 2026, the office asked for a
segmented layout): the view title on the left with the open nursery and plot on
the right (`BNN · B1`, it read `B1 · BNN`), the nursery tabs (`#lp-head-nur`) as
a full-width segmented control, then the plot row (`#lp-pick`, moved out of the
plots view into the header and hidden on every other view by `setView`). The ids
and handlers did not move. The plot row never wraps: it scrolls sideways inside
the card on a phone. The card is a flex COLUMN with `flex-wrap:nowrap`; a
wrapping column sizes its line to the widest child, which pushed the card off a
phone. `tests/life_of_plot_reads_by_cycle.cjs` holds it (SHOT draws
`lop_head_*.png`). Nothing to run in the database.

**On every view but Plot & Cycle Records the nursery sits RIGHT of the title**
(Dec 2026, the office: *"the BNN / UNN1 & UNN2 same with Palms as previous. and
beside the location got a dropdown to select the year"*): `.lp-head-inline`,
set by `setView`, puts `#lp-head-nur` as a compact segmented control on the
title row, with a **Year dropdown** (`#lp-head-year`, `fillHeadYear`) beside it
on Annual Transplanting Records and Sales & Transplanting Performance. The old
year chip rows (`#lp-year-row`, `#lp-rot-year`) are still filled and hidden.
**Annual Transplanting Records shows ONE nursery or All**: an **All** button
first in its tabs (`REC_ALL`, record view only, kept while the page is open)
puts every nursery back on the record; a nursery button shows that one (its
summary rows too), where it showed every nursery; with no nursery map there are
no tabs and it shows every nursery as before. Plot & Cycle Records keeps the
full-width card. Nothing to run in the database.

**The Year dropdown wears the Customer Order Documentation skin** (the office
asked for it to match): the page loads `shared_cf_select.js?v=3`, the year select
is the only select on it, and the header card is `overflow:visible` with a
z-index, or the menu opens under the card edge and is cut off (`overflow:hidden`
was clipping it, and the test opens the menu and asks what is on top).

**The heading was ALWAYS Life of Plot (it is the view open now, see Nursery Overview above)**; which plot
goes on the line under it. Back sits ABOVE the heading panel, the panel holds
the title and nothing else, and the nursery tabs sit BELOW it, right-aligned.
**Life of Plot must not change the batch report** (the office, firmly): a
Plot Cycle box on Tab 3 was built and taken back out unshipped.

**The Plots & cycles map paints FOUR STAGES, and PALMS decides them** (the
office: *empty就是PALMS那边是图一 / growing就是membesar / collecting in 1 month
就是transplant后的第8个月 / Collecting就是PALMS的status变成collecting*). The
furthest stage OPEN in PALMS for the plot (`ensurePalms`, read through
`MJMPalms.loadLogs`, matched by NAME in `lpPalmsStage`): Membersih, Meracun
secara selingan, Angkat tanah, Isi polibeg, Lining, Transplanting (and the
three before them) are Empty; Membesar is Growing, and Collecting in 1 month
from the 8th month after transplant (`LP_SOON_MONTHS` 7, off the ledger cycle
start, else the Membesar start); Pengambilan is Collecting. A plot PALMS has
nothing open for falls back to the ledger rule (`mapStateOf`): no current
cycle or 3rd culled Empty, a batch of the cycle on a delivery order
Collecting, else by age. Section 7 of `tests/life_of_plot_reads_by_cycle.cjs`.
The labels are Empty, Growing, Collecting in 1 month, Collecting; the key
carries no explanation lines. Each plot carries the office OWN MJM CATS, moving
(`operation/lifeplot/cat_*.png`, cut out of the sheet they handed over).
**The cats are part of the MAP, never of the label** (`lpCats` into
`#lp-cats`, under the labels): sized off the plot and scattered over its
shape (`lpCatSpots`, inside the polygon, the label spot left clear), so they
shrink when the map is zoomed out and are big enough to see what they are
doing when it is zoomed in (the office: *缩小的时候猫猫也要跟着缩小 放大才看到他们
在干嘛*). **The movement is the office own Canva animation** (their Oil Palm
Seedling video, cut cat by cat into `lifeplot/cat_*.webp`, 6 frames a second;
the `.png` beside each is its still first frame, shown under reduced motion).
Growing is three cats, one per job (watering, fertiliser, weeding); Empty two
digging, three on a plot at or above the nursery median size; Collecting in 1
month one big cat; Collecting the lorry. The labels keep their size at any
zoom and carry the PLOT NAME only (*cycle 2 xxx不用 只需要看plot名字*); the cycle
is on the shape hover; the key shows the colour, the cat and the stage name and nothing more.
The Plot chip row has no All plots chip (*all plot 不需要存在*), and the cycle
table is drawn calm (*看了眼睛很痛*): ordinary-case muted headings,
regular-weight figures, a faint tint per section, a soft stripe, no colour under the pointer except in Edit cycles (*除非我按edit*), dashes
greyed. The Transplant record by year is drawn as a clear GRID (*格子要分明一点*):
every cell lined, the month row AND the plot column frozen (*freeze住*: the table scrolls in its own frame, `.lp-rec-wrap`), so a figure hover lists the batches only, no plot or month, plot rows striped, the hovered row lit, the plot and Total
columns set apart; only the PLOT NAME opens the plot, a figure does nothing
(*我按plot名字才带我去plot*). Hovering a figure floats the batches it is made of
(`#lp-tip`, off `who` in `buildTransplantYear`). **There is no list of every plot**: the plots view opens straight on
the first plot of the nursery chosen (B1 / U1 / N1) and the Plot chips move
between plots (*不用show这个了 我们都没有all plot了*). **No explanation lines anywhere on the page** (*我再说一次 我不要看到
废话*): the line under the title is only the plot and its nursery, or the
view name; no notes under the tables or the grids. The delivery orders are read once
(`ensureRot`) and the map is coloured again when they land.

**Pusingan Jualan over 100 percent**: the cumulative run starts after the
latest earlier transplant month, so a plot holding two rounds at once (old
batches still being sold while new ones go in) adds both against one
capacity. `shared/CHECK_why_collection_goes_over_100.sql` lists every plot and
month over 100, with the window, what was filled, and the batches sold.

**The figures are the BATCH REPORT own readings** (the office: "life of plot
里面的资料请去batch report拿 transplant 2nd cull 3rd cull 日期 quantity"), and
each cycle card is three parts the way the batch report has them —
Transplanting, 2nd Culling, 3rd Culling, each with its dates, quantities and %.

- **Transplant date** is Tab 3 own (`lpTransplantDay`): the `Date:` in the
  remark, else `transaction_date`, else the save day. It was
  `transaction_date` first, which disagreed wherever the two differ.
- **A culling is ONE saved figure per plot and destination, the NEWEST**
  (`lpCullFigure`), the way Tabs 5 and 6 load it; destinations add up. It
  was a SUM of every row, so a plot saved twice read double. Rows with no
  `DestType` (older saves) are taken one per transplant row, oldest first,
  as the tabs hand them out.
- **Cull date is the `CullDate:` in the remark.** Tab 5 falls back to the
  save day; Tab 6 shows none, so neither does this page — `c3Sort` (last
  CullSessions day, else the save day) only splits the cycles.
- **Alive is worked out live**, transplanted after calibration less dead, the
  way Tab 5 shows it, never the `Alive:` saved in the remark: that is the day
  of the save and goes stale once a calibration is approved (the office: a
  row read 2,285 alive + 17 dead over 2,296, *2523不对吧*).
- **2nd culled %** is over the transplant after approved calibration (Tab 5),
  **3rd culled %** over the transplant (Tab 6); totals are weighted.
- **What it does NOT copy**: Tab 6 shows 3rd Culled LIVE (2nd culled +
  what is left after sales, transfers and adjustments). This page shows the
  figure that was SAVED, which is that same sum on the day of the save, so the
  two part only where a sale or transfer was keyed after the culling was saved.

Section 6 of `tests/life_of_plot_builds_the_sheet.cjs`. Nothing to run.

**And each cycle is laid out as the office PLOT SHEET** (their workbook, Sheet13
and the B11 tab), checked figure for figure against B11:

- **Transplanting**: Map Date, Batch, Census, Total Drone Count, Variance. One
  group per DAY, because a drone count belongs to the Tab 3 card (one plot on
  one day, `DroneQty:` on the `Transplant_Card` row, newest save wins). A card
  saved before `LP_DRONE_FROM` (2026-10-23, the batch report T3_DRONE_FROM)
  with no count reads as tallying, shown and never stored. A newer one with
  no count shows a dash. Census is the transplant after approved calibration,
  the calibration sitting on the first day of its batch.
- **2nd Culling (the office sheet: 7th Month, 4th month in MN)**: Date, Batch, Alive (`Alive:`
  in the Tab 5 remark), Dead, Total, Variance, Culling rate, Plot culling rate.
  A batch not yet culled reads all alive and 0.00%, as the sheet does.
- **3rd Culling**: Map Date, Batch, Total, Pending culling (the culled figure),
  Drone Count (`MapQty:`), Variance drone with pending, both rates, Plot
  culling rate.
- **Left off, having no data in the system**: the sheet Nurseries, Plot, Drone
  Area (Ha) and SIN columns.
- **And then cut down to what the office reads** (*transplanting只需要日期和种下去的qty
  2nd cull只需要活的和死的和culling rate, 3rd只需要pending cull, drone count, variance
  和 culling rate*): Transplanting is Date and Transplanted; 2nd Culling is Alive,
  Dead, Culling rate; 3rd Culling is Pending culling, Drone Count, Variance (drone
  less pending) and Culling rate (pending over transplanted). The Tab 3 drone
  count and the 2nd culling variance came off. Both cullings keep their Date
  (*2nd cull and 3rd cull都要date*).
- **The 3rd culling opens only once that batch has started SELLING out of the
  plot** (the office: *3rd cull开不开取决于开始sale了没有*), off the delivery
  orders (`c3On` in `cycleHtml`). Tab 6 saves 3rd Culled as 2nd culled + what
  is left, so a row saved before any sale reads the whole balance (250 on U1:
  447) or nought (255): not a culling, so it shows the estimate. The plot redraws
  once the delivery orders are read; unreadable, it shows what was saved.
- **A 3rd culling Variance that is not nought floats the batch report own
  explanation** (Tab 6 `MismatchNote:`, dotted, `lpVarCell`), or says none was
  written; the plot total lists every batch reason.
- **Rows next to each other due in the same month share ONE estimate cell**
  (`rowspan`; the office: *一样的日期可以merge起来*).
- **A culling not keyed yet is ONE blank cell saying when it is due**
  (`lpEst`): the 2nd culling the 4th month after the batch transplant (the
  office: transplanted Nov 2026, Est. Mar 2027), the 3rd the 9th. Where no
  batch of the cycle has that culling, its total cells are one blank too.

**A batch that went in on more than one day shows each delivery** (the office,
over B1 237: 475 on 19 Sep 2025 and 707 on 8 Dec 2025, which the Pusingan target
already reads month by month): its Transplanting Date and Transplanted cells
carry one line a day (`tDays`), centred, and NO total line (*"1182 不需要写"*: the
2nd culling Alive + Dead under it already says it). **Batches culled on the
same day share ONE 2nd or 3rd culling Date cell** (rowspan; *"2nd 3rd cull
可以merge起来"*), the way the estimates already did.

**And it is ONE table read across, not three stacked** (the office: "改成横着
的吧 … batch就不用写那么多次"): a row per batch, the batch written once, then
the Transplanting, 2nd Culling and 3rd Culling column groups side by side, and
a `Total · plot` row carrying the plot culling rates. Batches sharing a first
transplant day share one drone-count cell (`rowspan`). The second header row
wraps so the table fits the card.

**The Transplant record by year and the Site Audit Pusingan Jualan / Pusingan
Transplant read the SAME record** (the office: "pusingan jualan and transplant
将会从这个record去pull"). Per plot per month it is the census of the cycle
cards: the Transplanted rows on the Tab 3 day, plus an approved Transplanting
calibration on the first day of its batch. `saTransplants` / `saDay` in
`reporting/nursery_dashboard.html` are the copy (another page, no shared file
yet); `the_site_audit_dashboard.cjs` lifts Life of Plot builder and compares
the two plot by plot and month by month. Before, the Site Audit dated a
transplant by `transaction_date` first and left the calibration out.

**Life of Plot carries the two grids too**, as a side bar entry, Pusingan
Jualan & Transplant (`#view=rotation`): `lpRotation` in the builder block is
the Site Audit `buildRotation` over this page own record, delivery orders and
Work Maintenance capacity read the first time the view opens. The nursery is
the tabs top right (its own chip row only with no nursery map), with a year
row. `the_site_audit_dashboard.cjs` asserts the two answer cell for cell.

**The collection is CUMULATIVE over the CURRENT ROUND only** (the office:
"我要cumulative上去的", "数字也要cumulative", then "cumulative的部分也要考虑cycle
例如225 和 242 247 是两个cycle" and "不要真的全部cumulative"). The round at a
month is the batches transplanted into the plot from the same month a year
before up to it; the cell shows what those batches have sold so far
and that over the capacity. A month whose sales are only of an older batch
is NOT DRAWN: the grid shows the plan and this round, cumulative, and nothing
else (the office: *只需要show plan和cumulative的*; it named the batch for a day);
the plot cell carries the plot name only, no capacity line. Batches match on the batch number
(`saBatchKey` / `lpBatchKey`, the batch report own key: `232 (B13)` is 232).
`saRound` / `lpRound`, the same rule twice; the site audit test asserts them
cell for cell. The check that found it: before this, every plot over 100
percent carried the August CAL-BNN / CAL-UNN delivery orders of batches
224 to 233, the round before (`shared/CHECK_why_collection_goes_over_100.sql`).

**The Pusingan grid carries no icon and ONE sales colour** (the office: *"把icon
removed 然后在表格右上角 加标注 什么颜色代表什么"*, *"sales我也不要浅到深 固定一个颜色
就好"*). A figure is the % alone; the colour says which: Sales target amber text,
Transplant target green text (both in a dashed cell), Actual sales amber fill
(`.ln.s1`, no light-to-dark shades), Actual transplanted green fill. `lpRotLegendHtml`
draws that key top right of the grid on Life of Plot and the Site Audit alike.
Each figure is a right-aligned box as wide as "100%" (`.ln b`), so the % signs of
the two lines in one cell sit one above the other (*"我要%and%是对齐的"*); that
box is put on only where a cell holds TWO figures (`.two`), and a lone figure is
centred (*"如果格子里只有单独的号码 就放中间"*). The Target dash is 2px. The band is
spanned by COUNT, never to -1: Life of Plot strip runs past the twelve explicit
columns. The Site Audit title names the month.
Every second plot sits on a BAND (`.lp-rot-band`, `--lp-rot-band`: white on Life
of Plot purple panel, #f8f2f9 on the white Site Audit card) behind
its two rows, the cells staying white (*"背景就原本紫色 下一行 更浅一点的紫色"*; tinting
the cells themselves was tried and taken back). For the band every grid item is
placed by `grid-area`, and the bands are appended LAST so the cells keep their
order for any reader walking the children. A Target cell has a heavier, darker
dash than the solid Actual one so the two read apart.
Plot maximum capacity carries a **Total** under each nursery, live while keying
(`lpMcTotal`). The Site Audit has **no tiles**, the nurseries are three buttons
(`#sa-nur`, over the hidden `#sa-nursery`), Year and **Month** are up-down
steppers (`.sa-step`, over hidden selects), and the Month cuts the Pusingan
**Actual** row there while the Target runs on to December (`opt.actualTo` on
`lpRotationGridHtml`; Life of Plot passes none and is unchanged).
**Seedling Height reads the month AFTER the one picked**, and the page opens on
LAST month: the report made in December is November for Pusingan, while the
height is measured in December (*"选 11 月时 Pusingan 显示到 11 月 Seedling Height
显示 12 月"*). December reads the next January.
The height TITLE names the month picked; only its figures are the month after
(*"我选了11月这里就要11月 但是seedling height拿12月的资料"*). The Site Audit grid is
ONE YEAR, all twelve months sharing the card width (*"dec被遮住 我要一个页面show
12个月"*); the Year stepper moves between years and nothing scrolls sideways. It
carries the Life of Plot **Cycles per plot** charts under it (`lpCycleChartsHtml`
and its CSS now live in the shared builder), and a **Print** button beside the Site
Audit heading prints exactly the three cards, Pusingan, Cycles per plot and Seedling
Height, Jan to Dec, on PORTRAIT A4 (*"我要直的 不要横的"*; `saBuildPrint`, also run on Ctrl+P while the
Site Audit is open). On paper the grid is a TABLE: the month row is its `<thead>`, so it is
printed again on every page, and each plot is one row drawn as a grid of its own and never
split across a page (*"印一半一半的要解决"*). It opens with the office own heading, centred
serif: MEGA JUTAMAS SDN BHD / MJM NURSERY / Audit Tapak Semaian (<month picked>). A chart
drawn at a fixed size is given a viewBox on paper, or shrinking it crops it.
**The printout is NINE SECTIONS, all three nurseries whichever is picked**, in the
office own order and words: STATUS PUSINGAN JUALAN DAN PENANAMAN BIBIT (BNN / UNN1 /
UNN2), then PUSINGAN JUALAN DI <nursery> (TAHUNAN) (the Sales cycle chart only), then
KETINGGIAN BIBIT (<nursery>), and the signatures last: Disediakan oleh Esther Wong,
Joyce Yii; Disahkan Oleh Coco Lau, Goh Poh Jee, Ryan Lau, Pui Yuh Tzer. Each nursery
is drawn by the screen own `saRender` and its pieces taken, then the nursery picked
is put back. **A grace box cut by the edge of the year names where it runs**
(*"grace period是在下一年 需要标识好到哪一个月"*): `→ Feb 2027` in its corner when it
goes past December, `from Oct 2026` when it began the year before.

**A TESTING DO is no sale** (*"detect 到testing的就ignore"*): a DO whose remark
says test (`lpIsTestDO` in the shared builder, `/test/i` on the remark; the four
"Testing 123" DOs of 2 to 4 Dec 2026) is left out of Pusingan Jualan on Life of
Plot and the Site Audit, beside the cancelled ones. The DOs are not touched.

**The Pusingan grid has NO hover** (*"hover出现的太慢了"*, *"我不要hover了"*): a
figure with more to say LIFTS under the mouse so it reads as a button, and a
CLICK opens what the hover used to say in one card (`#lp-rtip`, one document
listener, `lpRotBindTips`, installed by `lpRotEnsureCss` on both pages); a click
elsewhere or Esc closes it. The texts move from `title` to `data-rtip`;
`opt.hover` on `lpRotationGridHtml` keeps the old titles for a caller that asks.
**The two cycle charts sit LEFT and RIGHT** (*"不要上下 要变成左右"*), on screen
and on paper; a screen under 900px stacks them. **The Transplant record by year
scrolls INSIDE its rounded panel** (`.lp-rec-panel` > `.lp-rec-wrap`), so the
corners no longer eat the table and the scrollbar (*"上下角落被吃掉"*).

**The Pusingan Printed Version is the LAST panel of Pusingan Jualan &
Transplant** (`#lp-rotp`; *"把这个printed version拉进去 pusingan jualan and
transplant 的最底下"*): the two cycle charts sit under the grid, and it has NO
Print button (the office: *print removed*); browser Print still prints that panel
alone, the print CSS is kept. It had a side bar
entry of its own; an old `#view=rotprint` link opens the grid view.

**Settings (the side bar foot) is where the office changes these rules
themselves** (*下次我需要改东西我不要叫你了 我在setting里面改*), above the
PALMS stage list: the 2nd and 3rd culling estimate months, the four map stage
names and colours, Collecting in 1 month from which month (on that stage own row, *不要重复*), which map stage
each PALMS stage is filed under, the collection plan (% and *based on planting age … months after planting*) and
the transplanting plan (*based on planting age … months after planting*; every age reads in months). ONE row of `nops_maint_config`, key
`life_of_plot_settings`, JSON (`lpApplySet`); absent or unreadable is the
built-in values. Edit and Save need Operation admin. EACH SECTION IS LOCKED until its Edit is
pressed (*default是lock的 加一个edit 按钮*), then shows Cancel and a small Save, and
locks again after either. EACH SECTION HAS ITS OWN Save
(*每个section都要有自己的save*): it writes its own fields and every other field as
SAVED, so an unsaved edit in another section is neither written nor lost. A
stage colour is picked by pressing its swatch; no PALMS stage dropdowns (taken
off, *这边不用*), the PALMS stages map by the built-in rule. The Nursery Dashboard
Site Audit is the PRINTED COPY of the Pusingan grids and reads the same row
(`SA.plan`), so the two plans cannot differ. Every month is recomputed with
the setting as it stands; nothing is dated. Nothing to run in the database.

**The transplant TARGET is read as the office reads it** (*"transplant部分
sasaran永远是100%，或者25% 75% 50% 30% ... 少过多少%不需要show出来 within多少
算100%"*). Settings → Pusingan Jualan & Transplant carries three more fields,
in the same `life_of_plot_settings` row: **do not show under** (`trHideUnder`,
a 5% replanting needs no target), **count as 100% within** (`trFullWithin`, 95%
is 100%) and **round to every ＿ %** (`trStep`, 5 gives 25, 30, 35 ...; it
was a typed list of plot splits for a day and the office asked for a step
instead, *"我不想手动key 每5%跳一个挡位"*). `lpTrTargetPct` in the shared builder
is the rule and rides on each month as `trTarget`; only the % SHOWN moves,
`trPlan` (the seedlings) and the hover's real % do not. All three empty or 0
is the plain % as before. The Site Audit draws through the same builder and
reads the same row. `tests/the_transplant_target_reads_as_the_office.cjs`.

**The Pusingan % is over the plot HISTORICAL maximum, never the live
capacity** (*"只影响 Pusingan，不要动work maintenance … 我现在要做的是历史最大容量"*).
Settings → **Plot maximum capacity** lists every plot down the page in two
columns, Plot and Maximum capacity (*"我要直的 auto不需要出现"*). The box holds
the automatic figure, the largest cycle transplant after calibration
(`lpMaxCapAuto`, the best `tAdj` of `p.cycles`), until somebody keys another,
stored in the same `life_of_plot_settings` row as `maxCap: {plotKey: n}`. A box
saved empty or at the automatic figure stores nothing and follows it.
`lpMaxCaps(model, nursery, overrides, fallback)` in the shared builder is the
one rule, read by Life of Plot and by the Site Audit (`saCapsOf`): keyed,
else Auto, else the Work Maintenance capacity (`nops_maint_plot_qty`) for a
plot with no cycle yet. Work Maintenance, the payroll and the claim still
read their own live capacity and are untouched.
**A keyed figure is replaced by a bigger cycle AFTER it** (*"如果未来（after my
last update) max capacity 有超过就继续auto replace"*): `maxCapAt` stores the day
each figure was keyed, and `lpMaxCapOf` uses any cycle that took seedlings after
that day and came to more. A bigger cycle from before the day does not replace
it (keying lower was the office answer to it); a figure saved with no day is
overtaken by nothing. Nothing to run in the
database. `tests/the_transplant_target_reads_as_the_office.cjs` holds it.

**ONE "full" figure, and a cycle is ALWAYS 100** (the office: *"进档后保证100%
… 反正不管怎样就是要等于100"*). Settings → Pusingan Transplant is five rows:
Transplant target, ~~Full if within~~ (`trCycleWithin`, which now also decides
when a month reads 100%; `trFullWithin` is no longer read; it is PRESET at 5,
`LP_FULL_WITHIN`, and no longer on Settings; the Site Audit forces the same 5), **Small month under**
(`trHideUnder`) and **Show small months** (`trShowSmall`); Round target to every
(`trStep`) is PRESET OFF (0) and no longer on Settings, Site Audit included. On a cycle on its own total, `lpCycleTrPct` hands back `tgt`:
the target rounded to whole steps by largest remainder, every month at least one
step, the rest of 100 on the largest, so it adds to exactly 100 (33 + 33 + 34 at
5 reads 35 + 30 + 35). Small months are ALWAYS in the 100; Show small months Off only takes them off
the screen, and the others keep their own share (98% + a hidden 2% reads 98%).
**AND SMALL MONTHS ARE NOW ALWAYS SHOWN** (*"这个我以后会永远show 所以remove她"*):
Small month under and Show small months came off Settings, `trShowSmall` is
preset true on Life of Plot (`lpApplySet`) and the Site Audit (`SA.plan`), and a
saved `trHideUnder` is read by nothing. The builder keeps the hide path for a
caller that passes it.

**A cycle's transplant adds up to 100%** (*"同一个cycle里的transplant加起来要等于
100"*, *"transplant永远都是用自己的总数（前提是和max capacity差不到5%）,和总数差太多
就可以代表有两个区域in 1 plot"*). `lpCycleTrPct` in the shared builder: while a
cycle total is within **trCycleWithin** % (Settings → Pusingan Transplant, default
5) of the Plot maximum capacity, each month is its share of the CYCLE OWN TOTAL,
rounded by largest remainder so the months add to exactly 100; further off the
plot is two areas and the month stays a share of the capacity. **That
capacity test is GONE**: a cycle is ALWAYS its own 100, each month the share of
the cycle its batches took (the office, over B2 225, the one batch of its cycle,
2,970 against a bigger capacity, reading 93% / 84%: *"那就是100% (jualan 90%)
我们是跟着那个plot里那个batch占了多少来定义 target"*). **Only the ACTUAL transplanted
row is read against the plot maximum capacity** (*"跟 max capacity 比的只有actual
transplant"*: `trPct` is the month over the capacity). It is ROUNDED (3,168 of 12,275 is 26, never 25), and **92% or more reads 100%** (*"actual transplant 92%以上都算满 都show 100% 我们主要是看有没有on time"*; `trActualFull`, not on Settings). The Actual
transplant row (`trPct`) and the Target row (`lpTrTargetPct`'s fourth argument)
both read it. Sales % is untouched (*"只影响transplant 不要动到jualan"*).
A month under **trHideUnder** (Transplant: do not show under, now for the
Actual row as well as the Target) is not shown, and the months left in its
cycle share the 100 (*"这个1%等同于没有"*): B11 8,972 + 3,168 + 135 reads 74% +
26%. Its seedlings are still in the sales target months later. **Show the
months under it** (`trShowSmall`, a switch beside it, Off by default) puts such
a month back on screen with its own small % while the rest still add to 100.
**A SMALL TRANSPLANT NEXT TO A BIG ONE IS ONE TARGET** (the office, over B11:
8,972 Jul, 3,168 Sep, 135 Oct -- *"如果他们距离在4个月以内 / 如果被分开的数量少于
6% 他们在下一次的transplanting target要被合在一起"*). In `lpCycleTrPct`, a month
under `trMergeUnder` % (6) of its cycle, within `trMergeWithin` months (4) of a
month that is not small itself, folds its TARGET into the nearest such month (a
tie to the bigger): `into` says where, `tgtMonths` in `lpRotation` adds the
seedlings and batches to that month and draws none on its own. B11 reads 73% and
27%. **The SALES target folds the same way but only into a NEIGHBOURING month**
(*"sales target 也合并 如果小于6%并且是相邻的两个月"*): `intoS`,
`trMergeSalesWithin` 1, read by `colMonthsOf`; B11 reads 66% and 24%. The actual
stays in its own month. None of these figures is on Settings.

**The SALES target adds up to the collection % the same way** (*"jualan 的
target 一个cycle 加起来也是要90%"*): `lpCycleTrPct` hands back `col`, the cycle
split of `colPct` by the same weights, so B11 reads 67% + 23% = 90, and the
month `colMonths` later shows it (`colTarget`). Off the capacity it is the
month share of the capacity times colPct; a month under the floor is hidden on
the sales target too, unless the Show switch is on. The seedling figure
(`colPlan`) and the sales ACTUAL are untouched.

**The collection Actual is read BY BATCH, not a 12-month window** (the office:
*"要用batch来看"*). B11's 228 + 229 went in May 2025 and were still selling in
Jul and Aug 2026; the old window (batches transplanted in the last 12 months)
dropped them, so B11 read 2% for ever. `lpRound` / `saRound` (word for word, the
Site Audit compares them) group the plot batches into rounds: a batch starts a
new round when it went in after the round before began selling, or six months or
more after that round first took seedlings. A month reads the round that sold
the most in it, cumulative over all its sales so far; another round sold the same
month is `older`. B11 now reads 256 (May), 1,259 (Jul), 7,712 / 63% (Aug).

**The Actual hover is by batch, off Plots & cycles.** One line a batch of the round
(sold so far / went in), then the balance: `sales on going` until EVERY batch has
reached its own 3rd culling date on the card, then `Balance: 171 (culled 7.27%),
1,919 (sold 81.59%), 262 (transferred 11.14%)`, the culling and rate being the
card own and the three adding to 100. Transfers are `Cull3_Transfer` rows, filed
under the -R plot they went TO and laid on the source batch off `From: [B1|` in
the remark (`xferByMonth`); a transfer, and a sale dated after the batch was 3rd
culled (the CAL-BNN catch-up DOs of Aug 2026), both count in the CULLED month.
**The Actual SALES % is over what THIS ROUND put in**, not the max capacity (the office, over U1 230: 1,693 of 2,080 is 81%, it read 36% of a 4,648 capacity). **The balance %s and the cell are a share of the PART of its cycle the round is** (`colPart`: the sales targets of the months it went in over colPct): 100 for a cycle sold in one go, 59 and 41 for one sold in two parts (the office: *"一个要等于59和41（除9x10）"*). The Target hover is one line a batch with its quantity under each target.

**Every transplant month is early or late, not only the first of a cycle** (the
office: Aug 75% should read *"2months earlier"*). In `lpRotation` each cycle keeps
its transplant months in order (`trMonths`, a small month not shown left out), and
the n-th is set against the n-th of the cycle before: Jun 25% against Sep 26% is 1
month early, Aug 75% against Dec 74% is 2. A month with no partner carries no tag.
The sales lag still tags only the first sale of a cycle.

**Settings is three sections plus the plot list** (the office: *"把pusingan jualan
和 pusingan transplant 分开"*): Plots & cycles, **Pusingan Jualan** (`sales`:
colPct, colMonths), **Pusingan Transplant** (`transplant`: trMonths and the three
target fields) and Plot maximum capacity, each with its own Edit and Save. The
**Map** section (Collect soon from N months) came off Settings (*"可以remove了"*):
`soonMonth` is still read from the saved row, default 8, and nothing sets it.

**PALMS and the cycles were merged into one Plot Map for a day and taken back
out** (the office: "太乱了 我要之前的版本"). One map with a PALMS / cycle
colour switch, labels carrying both, PALMS columns on the list and a stage
strip on every cycle card was too much on one screen. Plots & cycles and
PALMS stay two entries; do not merge them again without being asked.

**And then the cycle MAP went and its cats moved onto PALMS** (the office:
*"empty就是saringan到lining growing是membesar pengambilan是collection 只有一个
collection soon没有 所以我想要保留palms的map remove cycle的map 但是在palms上面
加上猫猫"*). Plots & cycles draws no map now (the plot row and the cycle cards
only); PALMS keeps its own map, colours and key, and Life of Plot draws its cats
ON it: `MJMPlotMap` takes a `decorate(unit, pts, status, everyPts)` layer
(`.pm-deco`, under the labels, no clicks) set with `setDecorate`, the board hands
its map out as `window.palmsMap()` and adds the stage NAME and start to its
status, and `lpInstallCats` in Life of Plot sets `lpDecorate` once the frame is
up. The stage is `lpPalmsStage` off the PALMS stage (Membesar turns Collect soon
from the month Settings says, off the ledger cycle start, else the Membesar
start); a shape PALMS has nothing open for reads the ledger (`mapStateOf`). Cat
pictures are absolute URLs and their CSS (`LP_CAT_CSS`) is put into the frame.
Opened on its own, the PALMS board has no cats. Settings → Map is one row (Collect
soon from N months); the stage colours and names went with the map. The
paragraphs above about the four-stage map, its key and zoom describe what was.
Sections 6 and 7 of `tests/life_of_plot_reads_by_cycle.cjs` read the cats off
the real PALMS board in the frame.

## Life of Plot wears MJM green, with a FIXED sidebar that folds to icons

The office asked for Life of Plot redrawn as a clean MJM green and white
dashboard, the sidebar fixed and collapsible, the table easier to read, and
nothing about what it does changed. It is ONE override block at the end of the
page style (`MJM GREEN REDESIGN`) plus the sidebar markup; no builder, figure,
setting or saved row moved.

- **The sidebar is `position:fixed`, outside `.lp-shell`**, 220px open and 65px
  folded (`--sb`), and `body.lp-app` is padded by that width with a transition,
  so the page moves over and the sidebar never scrolls with it, either way. The
  toggle sits on its edge; the choice is kept per machine
  (`mjm_lp_side_collapsed`), and with no choice saved it folds under 1200px. An
  inline script in the HEAD sets `lp-collapsed` before paint, so a reload does
  not open and then fold. Folded, every entry is its icon with the label on its
  tooltip; the labels stay the LAST TEXT NODE of each button, which a test reads.
- **Every view shares it**, the embedded PALMS board and Settings included,
  because they open in frames under the same sidebar. Other modules have their
  own sidebars and were not changed.
- **Under 768px it is a bottom bar** of icons with a short word each
  (`data-short`), and the page carries no sideways scroll.
- **The cycle table scrolls inside its card** (`max-height: 100vh - 140px`), so
  both header rows stay pinned while scrolling down and the sideways scrollbar is
  always on screen; the Batch column is pinned on the left. Grouped headers,
  dates centred, figures right, a faint stripe, estimates centred in their
  merged cells, the total row light green and bold. **No row hover colour**
  (the office rule, outside Edit cycles).
- **The rotation strip is set to EXACTLY twelve months wide**
  (`lpRotSize`). The column width is a floor of the room, and once the card
  changed size the slack (9px) was wider than the gap, so a sliver of a
  thirteenth month showed at the right edge. The strip now takes the width it
  uses and no more.

`tests/life_of_plot_reads_by_cycle.cjs` is 168/168; its sidebar check reads the
computed display, since a fixed element has no `offsetParent`. Nothing to run
in the database.

## Storage writes belong to the app that owns the bucket

`shared/RUN_ME_security_before_handover.sql` (audit items C3, H11, H12, H9,
H8, H10, M8, M10) closed the holes a shop customer could use: every bucket
is written only by that app's people (`_mjm_ops_staff()`, `_watering_member()`,
`nelos_has_access()`, Sales Web staff for product images), a customer writes
only `payment-proofs/<own order id>/` in order-attachments, and the
`documents` file list is no longer public. **The test is the app, never the
account type**: watering workers and some auditors are `user_type =
'customer'` logins, so `user_type` cannot tell a shop customer from staff.
Viewing by public link is unchanged; making `documents` and
`order-attachments` private is still owed and needs every reader switched to
signed links first. The watering delete hook reads its key from Vault
(`watering_photo_hook_key`), so a rotated service key goes there.

## The API keys are the new ones, and a key is never a Bearer token

Every page and app holds the default **publishable** key
(`sb_publishable_...`); the legacy anon JWT is gone from all of them. A
publishable or secret key is not a JWT, so it goes on the `apikey` header
ONLY. `Authorization: Bearer` carries a signed-in user session and nothing
else; with nobody signed in the header is left off (the gateway then acts
as anon). Hand-rolled fetches that used to send `Bearer <key>` were changed
for this (`audit_supabase.js`, the shop `sbFetch`, Mata Malam).

Edge Functions read `SUPABASE_SECRET_KEYS` / `SUPABASE_PUBLISHABLE_KEYS`
(JSON, `default`) with the legacy env keys as fallback (`_shared/keys.ts`
in the Sales Web). Every function was redeployed with `verify_jwt` off,
because the platform check only understands the legacy keys; each one
checks its caller itself. The legacy service_role key in a function env is
NOT byte-identical to the one in the dashboard, so a function that must
accept "a secret key" from outside (delete-watering-photos) verifies it
with an admin-only Auth call rather than an exact string match.

The watering photo hook reads its key from Vault (`watering_photo_hook_key`)
and sends it on `apikey` (plus Bearer only while it is still a legacy
JWT), so swapping the Vault value to the new secret key needs no code.

## Preview on a DO OPENS it; the download icon SAVES it

Review DO Details (`operation/operation_delivery.html`): **Preview** (a page-and-magnifier icon, it read Print PDF) opens
the DO in a new tab to look at and print from (*"click in just direct to view
the docs first"*), and the **download icon** beside it saves the file.
`printCurrentDO('view' | 'download')` is the one builder for both, so the two
cannot disagree; the signed-original-from-the-bucket rule is the same either
way. The tab is opened INSIDE the click, before any await, or a popup blocker
eats it, and a blocked tab falls back to a download rather than to nothing.
`tests/a_signed_do_downloads_signed.cjs` section 5. Headless Chromium has no
PDF viewer, so there the tab turns the PDF into a download of ITS OWN, which
the test reads as the tab having got the PDF. Nothing to run in the database.

## An audit with no round in a nursery is not offered there, on any page

*"why i remove round for papan tanda audit in PN, but the auditor still can
view and do the audit?"* System Setting saves an EMPTY round list and
`audit_settings.js` has always read that as *not asked for here*, but only
the To Do board obeyed it. The three module pages offered every nursery in
the login scope whatever the schedule said, and the Papan Tanda page did not
even load the settings. So PN Papan Tanda could still be opened and recorded
from its own page.

- **`MJMAuditSettings.asked(nursery, mod)` is the one test** and
  `hideUnaskedTabs(mod, selector)` hides the tab of every nursery whose scope
  has no round. Papan, Plot Condition and Seedling Height all call it once
  the settings land, move off a hidden tab, and ask `asked` again where a
  new audit is opened (and Papan where it is saved), because a hidden tab is
  a paint and not a gate. Editing an old audit is not refused.
- **A settings read that FAILS keeps the copy this phone last read** and
  never writes the defaults over it. It used to, so one bad signal put an
  audit the office had switched off back on the auditor list, defaults
  being Papan PN 1 to 31.

`audit_settings.js?v=5` on every page, the three scripts bumped, `VER` to
`mjm-26120201`. It is live on ai.mjmnursery.com/audit/ once pushed.
`tests/a_removed_round_is_not_offered.cjs` (11 of 16 fail on the previous
code). Nothing to run in the database.

## A refresh stays on the tab, and a highlight is not a click

The office: *"for all pages, if refresh it should stay on that page. If
highlight do not pop out anything ... if highlight just remain highlight, if
click in only click in."* `shared/shared_page_memory.js` is loaded in the head
of EVERY office page (63 of them) and does both, depending on nothing:

- **A RELOAD presses the tab buttons again**, in the order last pressed. It
  remembers presses per browser tab in sessionStorage
  (`mjm_page_memory:<path>`), replays ONLY when the navigation is a reload,
  and clears the memory on a fresh open, so a link still lands where it
  always did. It replays a PRESS (`el.click()`), never a function call, so
  each page's own handler switches exactly as for a person.
- **Only tab-like buttons are remembered**: an onclick starting with a tab
  switcher (`switchTab`, `switchSub`, `switchPayrollView`, `selectTab`,
  `setView`, `openSettings`, ...) or a BUTTON / A / LI carrying `data-tab`,
  `data-view`, `data-sub` or `role="tab"`. A Save, a dialog or a link to
  another page is never pressed again. One entry per group (a later press of
  the same kind replaces the earlier), and a press that hides other
  remembered tabs forgets them, so a sub-tab of the old main tab cannot pull
  the page back. A tab drawn late is waited for, about nine seconds.
- **A drag that leaves text selected stops the click** under it, in the
  capture phase, before any page handler: moved 5px or more AND a non-empty
  selection. A plain click opens as before; inputs, textareas, selects and
  editable text are never touched; HTML5 drag and drop fires no click and is
  unaffected.
- **A WINDOW THAT WAS OPEN STAYS OPEN** (*"如果Hover已经click了出来，refresh应该要remain"*).
  A trusted press after which a FIXED layer covering at least 6% of the
  screen appears at the centre (or 70% across, or 30% down) is remembered
  as a popup entry (by onclick, id, or a child path from the nearest id plus
  its text, so a row drawn by a listener is found again) and pressed again
  AFTER the tabs on a reload. A press with no window afterwards, or Esc,
  forgets it. A press whose button reads as a write (`WRITES`: save,
  delete, verify, check, close, print ...) is never remembered.
- **"Highlight" was read as selecting text, NOT as hover.** Hover pop-outs
  (the census on Tab 3, the batch list on Life of Plot) are things the
  office asked for, so they are untouched.

A new office page needs the script tag in its head; section 4 of
`tests/a_refresh_stays_where_you_were.cjs` fails a page without it. That test
drives the shared file on `tests/fixtures/page_memory.html` and the real
Nursery Maintenance page through a reload. `audit_sw.js` VER moved with it.
Nothing to run in the database.

**The Pusingan grid, standardised** (the office, Dec 2026): a Target figure is
an OUTLINED figure (`paint-order:stroke fill` with a 4px `-webkit-text-stroke`):
black on an orange (#DDA04B) outline for sales, black on a #94c000 outline (it was white; the office asked for black) for
transplant. **Every transplant green in the grid is #94c000** (the office's own
colour), the Actual transplanted fill included, with dark text on it. **Every ACTUAL
cell is one size and two slots** (a Target cell is FLATTER, 54px, tall enough for both figures, its figures centred, no slots: the office, "target不用分上下两部分") (`.slot.top` / `.slot.bot`): sales always in
the top half, transplant always in the bottom, each with its early/late tag,
whether or not anything is in it, each bar at the TOP of its half so bars line up across a row with a tag hanging under. **The Transplant record by year fits the
screen** (`table-layout:fixed`, width 100%, type and padding by `clamp()` on
the window; only under 720px does it scroll sideways); the plot column wraps.
Section 2 of `tests/life_of_plot_reads_by_cycle.cjs` checks 1280 to 1920 wide.

**THE TRANSPLANT TARGET IS OPTION 3** (the office, Dec 2026, after seeing the
boss). Sales always follow the ACTUAL (actual + colMonths). The NEXT transplant
target follows the actual when the plot was transplanted EARLY or on time
(actual + trMonths), and stays FIXED when it was LATE (the target + trMonths):
then the late batch own sales land on that fixed month, so the target is a
WINDOW from the fixed month to actual + trMonths, the grace period, drawn as ONE box spanning those months (`.lp-rot-gbox`, the office: "不要两个框框 只要一个") in
the transplant green #94c000, the transplant target centred across it and the sales figure at the top of its own month (`.lp-rot-cc.tgt.grace` goes clear, `trGrace` on the month, a legend swatch).
Early is before the window opens, late after it closes, inside it on time
(`trLag` carries `dueS` / `dueE`). The n-th transplant of a cycle is set against
the n-th of the cycle before (`tDisp` / `tEnd` in `lpRotation`); the first cycle
known starts the chain on its own actual. Only the transplant TARGET month and
the early/late tag moved; the seedling figures, the % and the sales are as they
were. The Site Audit draws through the same builder. Nothing to run in the
database. The last block of `tests/the_transplant_target_reads_as_the_office.cjs`
holds it (4 of its checks fail on the previous code).
## Loading Seedlings Incentive: three nurseries, and its people are dragged

Under the Loading Seedlings sheet on Worker Activity (`#li-section`,
`renderLoadingIncentive`, drawn on that sheet only). The office: *"Qty always
link the sum of 3 nursery in that month ... drag the relevant person in
charge"*.

- **The qty is never keyed**: `loadingSeedlingsRows` for BNN, UNN1 and UNN2
  added (`loadingIncentiveQty`), so it is the three sheets' Total Capacity and
  cannot disagree with them. A DO sits on ONE gang's sheet (doLoaderQty), so
  no DO counts twice. The Pre Nursery is not in it. The other two nurseries'
  DOs are read when the section draws.
- **The people are Team Board groups**, dragged onto the **Loading Seedlings
  Incentive** row of Settings → Worker List for Each Job (`jcLiDrop`,
  `jcLiRemove`), saved by the same Save as ONE `nops_maint_config` row,
  `loading_incentive_groups`. Who is in a group is read off the register on
  every draw. Each person in charge is listed against the month total.
- **The person table is two columns** (the office): Person in charge on
  the left, Qty on the right over its figures, no Group column, and a
  Total row (each person's qty added up).
- **Nothing is priced or claimed yet**; the payroll does not read it.
  Nothing to run in the database. `tests/loading_seedlings_incentive.cjs`.

**No figure in the Pusingan grid may sit on another** (*"不要讲一个改一个"*, over a
90% printed on top of a grace box 100%). A sales figure in ANY month of a grace
window sends the transplant line to the foot of the box (it asked only the first
month), and a window that began the year before carries its transplant % in this
year part too (`trGraceAt`). Section 17 of `tests/life_of_plot_reads_by_cycle.cjs`
draws every grace shape on the REAL page at 1100 to 1920 wide and fails on any
two figures overlapping, a figure outside its cell, or a grace box with no %.
Run it after any change to the grid.

**A Target figure is written EXACTLY as the Actual one** (the office, with a
drawing): the same bar and type, its orange or green at 30% behind black
text, in a cell with a 3px dashed line (#a8896a); a thick dotted brown line was
tried and taken back as too heavy. The
outlined-text look above is gone. In a grace box the bar is one month wide
(`--n` on the box), centred.

**The grace period box is LIGHT BLUE** (border #6fb1e6, fill #eaf4fd; the office: *grace period换成浅蓝色*), it was the transplant green. The bars inside keep their own colours.

**The Actual sales click card is a small table** (the office laid it out): a row a
batch, Sold / Transplant, a rule, then **Total** carrying the cell own %, then **Where
they went** (Sold, Culled, Transferred to -R, each with a coloured dot, figure and
%) once every batch is 3rd culled, else one line *Balance N (sales on going)*. The
tip text keeps &#9; between cells and &#10; between lines; `lpRtipHtml` draws it.
The batch table is a GRID, every cell lined (*这里做成格子 对齐*), with Transplant a
column of its own (no slash), and the column the Total % sits in is ONE merged
cell over the heading and the batch rows reading *Sold percentage* (a `{span}`
heading cell in the tip text). Where they went ends in a **Total** row: the three
added and worked out over the transplant, never written as 100, so a seedling
nobody accounted for shows (4,647 of 4,648 reads 99.98%).

**The grace period is called ACCEPTED WINDOW on screen** (on its hover, and it is NOT in the legend: the office took it off;
the code still says grace). Hovering the box lifts it but keeps it at
z-index 1, under the month cells, or it covered the sales % drawn in them.

## Rates is three tabs, and the Loading Seedlings incentive is a % of the DO value

Nursery Payroll → Settings → **Rates** (it read Piece Rate) is three tabs
(`switchRateTab`): **Piece Rate** (Main Nursery and Pre Nursery; the
Machinery group is gone, and a row saved under a code no tab knows is shown
as *Not grouped yet* rather than hidden), **Daily & Monthly Rate** (group
codes `Daily` / `Monthly`, a fixed RM per day or per month per job, typed),
and **Incentive** (the Culling Monitoring prices, moved off Main Nursery,
and the Loading Seedlings Incentive).

- **A piece rate's job is PICKED off the Operation job list, never typed**
  (`operationJobs()`: the Work Maintenance jobs, the four transplanting jobs,
  the Pre Nursery jobs, the jobs added on Work Maintenance), and its Used For
  follows the pick, so both sides stay linked. A saved row matching nothing
  keeps its own wording (`__keep`).
- **Loading Seedlings — Incentive is under the Loading Seedlings claim**
  (`renderLoadingIncentivePay`): every DO of the month BNN, UNN 1 and UNN 2
  loaded (`doLoaderQty`, the claim's own figure), its AL's
  `price_per_unit`, the value, then each person in charge (the groups
  dragged onto Loading Seedlings Incentive on Work Maintenance) paid value ×
  their %. A DO whose AL has no price is out of the value and counted.
- **The % is per person**: keyed, else the tenure table's off the years
  keyed beside the name and the role (0-2 FC 0.15 / AFC 0.08, 3-5 0.25 /
  0.13, >5 0.35 / 0.18, editable). One `nops_maint_config` row,
  `loading_incentive_rule`, `{versions:[{from:'YYYY-MM', tiers, people}]}`,
  DATED: a save is filed from the month on screen and an earlier month keeps
  its rule. Tenure is keyed because `joined_on` is empty on the register.
- **It is NOT in the Grand Total, the Monthly Payroll or the PDF yet.**
- **The DO table carries a Location before Qty (Palms)**: the nurseries the
  DO's plots are in. **The unit price is the AL `price_per_unit` read
  straight off the order**, never worked back out of a value; value is qty
  × that price.
- **A small remark under it says this is NOT the total sales** (only what
  the BNN, UNN 1 and UNN 2 gangs loaded) and gives the month's total sales:
  every DO delivered that month that is not cancelled and not a CAL- DO,
  Pre Nursery included, at its `total_qty`, and its RM at AL prices (a DO
  with no AL price is counted in palms and named, not in the RM).

**It is a section of its own, titled like the claim** (`#li-bar`, a `.bar`
with *Loading Seedlings — Incentive* and *BNN, UNN 1 and UNN 2 · <month>*),
**and its own paper**: the Report page has a row `loadinc` beside the Salary
Claim row `loading`, so either is viewed, printed or saved alone
(`downloadLoadingIncentivePDF`: the DO table, the total-sales remark and the
person table, off the same `liClaim` as the screen). Its status reads the
Work Maintenance verification, like the claim's.

`tests/loading_seedlings_incentive_is_paid.cjs`. Nothing to run in the
database.
**The incentive has its OWN LOCK and is laid out summary first** (Dec 2026):
- **No total-sales remark** any more, on screen or on paper (the office took
  it off); `liClaim` no longer works total sales out.
- **`loadinc` in `LOCK_SHEETS`**, one sheet for BNN, UNN 1 and UNN 2, no
  scope, its Verify / Unlock ticks the Work Maintenance page's (`page:'maint'`,
  read through `lockPage(sheet)` in `renderVerifyBar` / `verifySheet` /
  `unverifySheet`). It is apart from the Salary Claim, which is still signed
  on each nursery's Work Maintenance. **Verifying freezes it**:
  `liSnapshotOf` writes the DOs and the people into the verification, and
  `liView` shows that snapshot for a verified month, so a later AL price or %
  does not move a signed incentive. It is a row on the Approval page and the
  Report row reads its own verification.
- **The screen**: title bar, its lock bar (`#vb-loadinc`), the **Summary
  Claim** (the person table) and then the DO value table FOLDED in a
  `<details id="li-do-details">` whose summary line gives the DO count, palms
  and RM; it opens on a click and stays open across redraws (`_liDosOpen`).
- **The paper**: page one is the title, the Summary Claim and *Verified by X
  on <stamp>* (`pdfVerifiedNote(.., 'loadinc', '')`); the DO list starts on
  page two, **35 rows a page** (`LI_PDF_ROWS`), the heading repeated.
`tests/loading_seedlings_incentive_is_paid.cjs`. Nothing to run in the
database: `mjmnpayroll_verifications.sheet` is plain TEXT.

## The Loading Seedlings claim form is one nursery to a page

The office: *"一个nursery show 一页，到Sub total for that nursery。结尾的verify
Details，就和UNN2的一起。Title Row size 要一样。Title的Font size也要一样。"*
`_downloadLoadingPDF` starts each nursery after the first on a page of its
own (title and cards again) and ends it at its Sub Total; the Grand Total, the
Not claimed lines and the verified line follow the LAST nursery (UNN 2) on its
page, never a page by themselves. The table head is three rows of one height
(7mm each) and every title in it one size (`HS`, 7.5), the rate row included.
**Only the LAST nursery's page keeps room for the Grand Total and the
verified line**; the others keep a 12mm margin (`PAGE_FLOOR`). Keeping 30mm on
every page is what pushed BNN's Sub Total onto a page of its own (*"为什么BNN的
Subtotal在第二页"*). A nursery whose rows still do not fit is drawn with
shorter rows, down to `SQUEEZE_MIN` (0.68) of a row, so it ends at its own Sub
Total; only past that does it break at the page edge with the head again.
`tests/loading_claim_one_nursery_a_page.cjs` (BNN with twelve workers; 7 of 11
fail on the previous code). Nothing to run in the database.

## Nursery Payroll Report: View, Print, Download are three icons

Every row of the Report page carries three square icon buttons (`REP_ICON_BTN`):
**View** (an eye) opens the form in a new tab, **Print** (a printer) prints it,
**Download** (an arrow, the green one) saves it. Each keeps its word as a
tooltip, `aria-label` and hidden text. All three go through `runReport`, so
they are one builder. View opens its tab INSIDE the click, before any await,
or a popup blocker eats it; `pdfOut` points that tab at the form, closes it if
no form was made, and downloads instead if the tab was blocked.
`.rep-actions` does not wrap. Section 5 of
`tests/nursery_payroll_has_a_side_bar.cjs`.

**Download asks which nurseries** (*"Download button click, able to select
different nursery and download selected"*): on a Report row with a picker
(Work Maintenance, Transplanting, Monthly Payroll) the Download icon opens a
tick list of that sheet's options, the row's own choice ticked, with Tick all
and Clear; Download saves one file per tick through `runReport`, the same
builder as a single press, and puts the row's choice back
(`openReportDownload`, `repDlGo`). A row with nothing to choose (Loading
Seedlings, Seed Planting) downloads at once. View and Print are unchanged.

## A Return Note puts returned seedlings back into stock, and the DO stands

Customer Order Monitoring → **Return Note**, the tab after AL beside DO and
BA (`operation/operation_return_note.html`), is where a note is added and
decided. Seedling Sales Control → Customer Order Monitoring → Return Note
draws the SAME list read only (*"那边就show record就好"*): no +, no Decide,
no Delete, and the writers refuse in code there too. `#rn-host` on the page
is what lets `operation/operation_return_notes.js` write; rules in
`shared/shared_return_notes.js`, table and view in
`shared/RUN_ME_return_notes.sql`.

- **One DO, one Return Note**, numbered `RN-` + the DO number
  (`RN-DO-2FD8C502`); a unique index refuses a second. The office keys how
  many came back per DO line, the date, a reason and photos, and may name the
  Order Issue case it belongs to.
- **Stock comes back at once, onto a holding area**: `Return_In` rows on
  `RETURN-<nursery>` (RETURN-BNN, RETURN-UNN1 ...), batch as spelled on the DO
  line. Counted, on no plot. No approval step (the office's choice).
- **Then decided, in parts**: **Proceed Culling** writes `Return_Culled`
  (3rd Culled column on the Summary Report, and under 3rd Culling on the batch
  report's Tab 6); **To Plot Reserved** writes `Return_Transfer` into a -R
  plot of that nursery (Transfer Out / In, the Plot-R tab, the maintenance
  link, and under Transfer Data on Tab 6). Its remark is `From: [RETURN-BNN|return]
  To: [B3-R]`, the shape every transfer reader already parses.
- **Sales, the DO and the AL balance are NOT touched** (the office: keep sales
  as is). The Summary Report shows the return in its own **Returned** column.
- **Never a Cull3_Transfer.** Tab 6 replaces every Cull3_Transfer of a batch on
  each save (`safeReplaceLogs`), so a return stored as one would be deleted by
  the next save. Tab 6 shows returns READ ONLY (`renderT6Returns`).
- **A note can be deleted only while nothing is decided**; its Return_In rows
  go with it.
- **The view `shared_plot_batch_balance` was rewritten with no regex** so the
  file pastes; it was compared row for row with the live view (124 rows, 0
  differences) before the three return branches were added.
- **Not yet reading returns**: Life of Seedlings, Life of Plot cycles, and
  Tab 6's P-R Culling rows (a -R plot that only a return reached is not
  offered there for culling).
- **EA numbering** for an approved Order Issue is already `EA-` + the order /
  AL number, DOs `DO-EA-<order>01`... (`RUN_ME_ea_al_is_the_order_al.sql`,
  live). A second exchange on the same order takes a letter: EA-2FD8C5B.

`tests/a_return_note_puts_stock_back.cjs` drives the real tab.

## The five office modules fit every screen, and the fix is LAYOUT ONLY

The office asked for Seedling Stock (`operation/`), Operation (`nursery_ops/`),
Case Log (`nelos/`), Reporting (`reporting/`, `npayroll/`) and Seal Manage
(`seal/`) to fit desktop, tablet and phone, portrait and landscape, with the
design untouched; 555 Team (`scan/`), the Audit System (`audit/`) and the
Sales Web were NOT to change. All 38 pages were measured at 1440, 1024x768,
768x1024, 844x390 and 390x844 (document scrollWidth against the window).
Nearly all already fit. Five faults, each fixed with a media query or a
change that draws nothing at desktop:

- **Life of Plot** went to 2,779px on a phone: `.lp-shell` was `1fr` below
  900px, which lets a wide table size the column. `minmax(0,1fr)` and
  `.lp-main{min-width:0}`; the tables scroll inside their own frames.
- **PALMS stages**: 468px of fixed grid columns; narrowed under 560px.
- **Nursery Maintenance** was 1,118px wide on a phone, and nothing visible
  overflowed: the `.sr-only` word on each Work Records icon button is
  `position:absolute`, and with no positioned ancestor inside the table's
  scroll frame it escaped the frame. `button:has(> .sr-only){position:relative}`.
  **An absolute element is clipped only by an overflow box it is positioned
  inside**; the same trap will turn up wherever a hidden label sits in a
  scrolling table.
- **The NELOS to-do strip is GONE** from the Seedling Stock, Operation and
  Stock dashboards (the office: *Remove this*). The floating NELOS dock is
  how a case is seen and raised there now. The Audit back office keeps its
  own Auditor NELOS list.
- **Collection Time Slot lunch row** on Seedling Stock Settings: `flex-wrap`.

`the_two_modules_fit_a_phone.cjs` still fails on Life of Plot not linking
`shared_responsive.css`: deliberately left, since that file raises type
sizes and the office asked for the design unchanged. **Nothing to run in the
database.**

**Seal Manage is 1600px wide on a desk**, not 1180 (*left and right is too
empty*): `max-w-[1600px]` on `#main` and `#loading` in
`seal/seal_dashboard.html`. The Settings cards stay 640 (forms). Layout only.

## The Mata Malam alert (the clock): the database decides who rings

A guard holds the clock on Mata Malam for 2 seconds (`mmRaise` in MataMalam
`app.js`). `shared/RUN_ME_mata_malam_alert.sql` is the whole rule (run Dec
2026): `mm_alerts` and `mm_push_subs`, and `mm_alert_due` is the one place
that says who is told. Minute 0 is that nursery's active workers, the FC /
Assistant FC accounts set for it and the office list; after
`escalateMinutes` (3) every nursery; once a minute until an FC or AFC
presses OK (`mm_alert_ack`, refused for anybody else); it stops at
`maxMinutes` (10); an answered or ended alert sends ONE "done" push.
`mm_alert_reaches` is the same rule read by `mm_alert_current`, so a portal
opened early shows exactly what its phone is about to be told.

- **The settings are `mata_malam_settings.settings.alert`**, written by the
  Alert section of the Mata Malam card on System Setting. That card writes the
  row WHOLE, so it now carries every key it does not draw (`mmSavedRaw`).
- **The push is sent by the Edge Function `mm-alert`** (`verify_jwt` off),
  called by the database through pg_net at the press and by pg_cron
  (`mm-alert-tick`) every minute while anything is open. The database proves
  itself with the Vault key `mm_alert_hook_key`; the private push key is the
  Vault secret `mm_vapid_private`, read with that key. The public half is in
  the function and in FC-Portal `src/lib/mmPush.js`. Change both together.
- **A worker is identified by PIN token, an office or FC account by its
  login** (`mm_alert_viewer`). Staff accounts cannot be matched to the
  register by name, so the FC/AFC/office people are picked on the card.

## Seeds Control is Seed Order Planning and the Seed Delivery Schedule

Nursery Operation → Seeds Control (`nursery_ops/nursery_ops_seeds.html`) is
three tabs: **Seed Order Planning**, **Seed Delivery Schedule**, Calculators.
The rules are `nursery_ops/seed_plan.js` (pure, `MJMSeedPlan`); the tables are
`shared/RUN_ME_seed_order_planning.sql`. The old Scheduled Seeds In and its
Record Actual Receive are gone: their two tables (`nops_seed_schedules`,
`nops_seed_receipts`) were never used, 0 rows, and are left in the database.

- **WHAT ARRIVED IS NEVER KEYED HERE.** It is Tab 1 Seeds In
  (`Seeds_Received`, newest row per batch), matched to a delivery by itself:
  same supplier (letters and digits, one holding the other), the breed where
  both name one, within 45 days of the due day, onto a delivery still short,
  nearest due day first. A batch received before the first order is history
  and is not asked. A cancelled order takes nothing.
- **A hand link wins** (`nops_seed_delivery_links`): a batch linked to a
  delivery is that delivery; one linked to nothing (`delivery_id` null) is set
  aside as on no order, and Undo deletes the link so the rule matches it again.
- **Quantities are seeds PAID FOR**: the `DO_Qty` in the reception remark, FOC
  not counted; a reception with no `DO_Qty` counts all of it.
- **An order is a head and its deliveries** (`nops_seed_orders`,
  `nops_seed_deliveries`); the order total is the sum of its deliveries, never
  a second figure. Cancel is a record (`cancelled_at`, `cancelled_by`); Delete
  is admin only.
- **The suggestion is Life of Plot own transplant target** (`lpRotation`,
  `trPlan`, summed over BNN, UNN 1, UNN 2 per transplant month, the call the
  Site Audit makes), and the seed-in month is that month less the Pre Nursery
  months. Seeds = seedlings ÷ (1 − damage %) ÷ (1 − 1st culling %) × (1 +
  buffer %), rounded up. Settings in `nops_maint_config`, key
  `seed_plan_settings`, admin only (defaults 3 months, 3%, 10%, 5%, 100).
- **A planned figure keyed for a month wins** (`nops_seed_plan_months`), with
  who keyed it; emptying the box deletes the row and the month goes back on
  the suggestion.

`tests/seed_order_planning.cjs` (48 checks; `TWCSS=` a Tailwind build and
`SHOT=/dir` draw it).

### Both tabs are laid out as the office Google Sheets

The office pointed at their two sheets, *Seeds Order Planning* and *Oil Palm
Seeds Delivery Schedule*, and asked for the page to read like them: what the
system knows filled in, what only they know keyed by hand.

- **Seed Order Planning is a month grid, months across** (`MJMSeedPlan.planGrid`,
  pure). Main Nursery: Full matured MN seedling = the transplant of
  `matureMonths` (9) before (the batch report where that month has gone, the
  Life of Plot target where not), after `mnCullPct`, and Allocated / estimate
  (KEYED). Pre Nursery: Propose new seed in (the old suggestion and its
  `nops_seed_plan_months` override, unchanged), Scheduled seed in by family
  AAR / IOI / UP (`breedGroup`, off the order breed, else its supplier),
  Actual seed in, 1 month / 2 months / 3 months and over (a month that has
  come counts the ACTUAL Seeds In, a future one the SCHEDULED, else the
  proposed), PN total, PN matured seedlings at (1 - damage)(1 - cull), the
  same rate the proposal uses. Then Sales collection (delivery orders, else
  the Life of Plot sales target), Transplanting (actual, else target) and
  Vacant, each KEYED over, and PN remaining = matured less transplanting,
  carried on from a year before.
- **A keyed cell is ONE `nops_maint_config` row, `seed_plan_grid`**,
  `{ alloc|sales|trans|vacant: { YYYY-MM: n } }`, read again before each
  write. A purple box is keyed; emptying it goes back to the system figure.
- **The top is the sheet top**: capacity per main nursery (Life of Plot
  maximum capacity) and current outstanding (open AL balance, status
  Verified). The foot is seeds purchased against seedlings sold by year.
- **The Delivery Schedule is the sheet table** (`scheduleYear`): per order
  five rows, Batch / Delivery date / IP / Ordered / Received, a column per
  month, Total, % delivered, Outstanding, Remarks (Edit, Cancel, Delete). A
  batch is shown in the month it ARRIVED. The foot is Monthly order and
  Actual received. Above it the summary: KPIs, a bar chart and a month table
  (Ordered, Actual received, All Seeds In on an order or not). The year
  stepper is on both tabs now.
- **IP: each delivery carries `ip_applied_on`**
  (`shared/RUN_ME_seed_delivery_ip.sql`), keyed in the order form or by
  pressing the IP cell. It is good for `ipMonths` (3) calendar months
  (`addMonths`, 30 Nov is 28 Feb). `ipState`: Not applied, Applied, Runs out
  first (expires before the due day), Expired, Received. The column is probed;
  without it the IP cannot be keyed and the banner names the file.
- **An order through an agent matches on the breed**: the sheet orders AAR
  seeds through Kimia Utama where Tab 1 names Applied Agricultural, so a
  delivery takes a batch whose breed family is the same even when the
  suppliers differ.

`tests/seed_order_planning.cjs` is 84 checks.

**A delivery row is Month, Year and Seeds, nothing else** (Dec 2026, the office: *"Delivery我想直接有 Month 和 Year 然后多少Seed就好"*). The two selects store the LAST DAY of that month (`dlDue`); a day already saved inside that month is kept. The IP date and the delivery remark left the row: the IP is keyed by pressing the IP cell on the schedule, and Save writes only `due_date` and `qty`, so a saved IP or remark is never wiped. Delivery dates read as a month everywhere (`fmtMonth`). The explanation lines under each tab heading and in the order form were taken off at the same time (*去除不需要的Description*).

**The 2026 orders came off the office sheet** (`shared/RUN_ME_seed_orders_2026.sql`, run Dec 2026): the four orders of the Delivery Schedule tab 2026, one delivery per delivery date (406,000 seeds). The Kimia Aug and Sep shortfalls are deliveries of their own marked not supplied, and the Tunas December 30,000 with no date is due 31 Dec. Batches 246 to 250 arrived against the 2025 orders, which are not in the sheet, so they are set aside (on no order); otherwise 246 took Pamol's Dec 2025 delivery from 251. The match then reads exactly as the sheet: Kimia 130,000 of 150,000, Pamol 30,000, IOI 36,000 of 46,000, Tunas 150,000 of 180,000. The 2027 tab is not imported yet.

**A seed order can be READ off its PO** (*"我只要Upload PO，然后你就用OCR来Read里面的内容"*). **Upload PO** beside + New Order on the Seed Delivery Schedule takes a PDF or photos and reads them with FREE OCR in the browser (`nursery_ops/po_ocr.js`, `MJMPoOcr`): pdf.js for a PDF with text in it (exact), Tesseract for a photo or a scanned page (can misread, and the banner says so), both from jsdelivr and loaded only on the first press. No key and no server: the office asked for free OCR after the project turned out to have no `ANTHROPIC_API_KEY` (so `supabase/functions/scan-seed-po`, still deployed, is called by nothing). `parse()` is pure and rule based: the PO number off a PO No / Purchase Order label, the order date off a Date line that is not a delivery date, supplier and breed matched against the spellings already in use (never MJM itself), every MONTH and YEAR paired with its seeds (a line with a month and seeds; several pairs on one line; months across one line and the seeds under them; `Apr-26`, `04/2026`, `30K`; a month with no year takes the year written above it, else the order year, the next year for a month before the order month), stored as the last day of the month; seeds are whole numbers of 500 or more, money, references and postcodes are not, an FOC line left out and named in the remark, and an item line carrying the whole order dropped when a schedule under it adds up to the total. The banner offers the text that was read. It writes NOTHING: the ordinary order form opens filled in (PO number, date, supplier, breed, one row per delivery with FOC left out of the seeds, remark) under a blue box saying what to check, what could not be read and whether that PO number is already on the schedule, and the order is stored only by Save, through the same save and the same refusals as a typed order. The supplier and breed spellings already in use are sent as hints, so the match to Seeds In keeps working. **The PO file is KEPT with the order** (*"PO文件也要保存在订单里, 可以View"*): on Save every new file is uploaded to `documents/seed_po/<year>/` and listed in `nops_seed_orders.po_files` (`{url, path, name, at, by}`, `shared/RUN_ME_seed_order_po_files.sql`); the order form lists them with View, + Attach PO adds more, × takes one off the order and leaves the file in storage; the schedule PO cell carries View PO. Without the column the PO is still read but not kept, and the form says which file to run. A file that fails to upload still saves the order and says so. Section 3 of `tests/seed_order_planning.cjs`.
