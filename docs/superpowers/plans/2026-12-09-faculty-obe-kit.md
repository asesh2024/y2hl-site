# Faculty OBE Kit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a per-course "For teachers" page to y2hl.in where a teacher maps Y2HL topics to their own course outcomes, loads students' marks CSVs, sees CO attainment, and downloads an attainment spreadsheet and a CO-tagged question bank: all in the browser.

**Architecture:** `build.py` writes `/courses/<c>/faculty.html` (and a `/faculty/` index) for courses with `"faculty_kit": true`, embedding course data as JSON. All logic is client-side: pure functions in `static/js/faculty-core.js` (tested with `node --test`), DOM wiring in `static/js/faculty.js`, a shared CSV check code in `static/js/marks-check.js`, spreadsheets via vendored SheetJS.

**Tech Stack:** Python 3.10+ / Jinja2 / Markdown (existing build), plain browser JavaScript (ES5 style like `quiz.js`), Node 18+ built-in test runner for JS tests, Python `unittest` for build tests, SheetJS community build 0.20.x.

**Spec:** `docs/superpowers/specs/2026-12-09-faculty-obe-kit-design.md`

## Global Constraints

- No server, no accounts; student data never leaves the browser. Page text says files are read locally and never uploaded.
- Do not change existing columns/rows of the student marks CSV; only append a final `Check,<code>` row.
- No new Python dependencies (`requirements.txt` stays `markdown`, `Jinja2`). JS tests use Node's built-in runner only; no `package.json` dependencies.
- SheetJS loads only on faculty pages, from `static/js/vendor/xlsx.full.min.js`.
- Default targets: student reaches a CO at ≥ course `pass_percent` (60 for TOC); Level 3 ≥ 70% of students, Level 2 ≥ 60%, Level 1 ≥ 50%, else 0. All editable on the page.
- Score per student per teacher CO = Σ best ÷ Σ out-of over **topic quizzes** mapped to that CO; unattempted mapped quizzes count 0; GATE rows and `COx test` rows ignored.
- Out-of values come from the page's course data, not the CSV.
- CSV rows matched to topics by the number in `Topic N:`; `Course` header must equal the course title.
- First release enables only TOC (`content/courses/toc/course.json`).
- Copy style: plain British-leaning English as on the rest of the site ("Analyse", "minimisation").

## Review Focus

1. **CSV re-saved in Excel/LibreOffice** (CRLF→LF, BOM gone, fields re-quoted): still parses, flagged "edited after download", never crashes. → Task 2 test `parses a CSV re-saved with LF and no BOM`.
2. **Topic title containing a comma** (Topic 25 "Chomsky hierarchy, universal TM and the halting problem" is written quoted): parsed as one field. → Task 2 test `handles quoted titles with commas`.
3. **Teacher COs pasted in odd formats** (`CO 1 - …`, `1. …`, `CO1) …`, blank lines, trailing spaces): each becomes one outcome with a clean id. → Task 3 test `parses loose CO formats`.
4. **A teacher CO with no mapped topics:** shown as "not covered" (null), not 0% / Level 0. → Task 4 test `unmapped CO is null, not zero`.
5. **Same student loaded twice / blank Student ID:** first kept, duplicate reported; blank ID kept and warned. → Task 4 test `reports duplicate student IDs`.

---

### Task 0: Local clone and branch

**Files:** none changed.

- [ ] **Step 1:** Clone to a short path chosen with Asesh (proposed `C:\code\y2hl-site`; the session folder path is too long for git on Windows): `gh repo clone asesh2024/y2hl-site C:\code\y2hl-site`
- [ ] **Step 2:** Create branch `feature/faculty-obe-kit` from `main`.
- [ ] **Step 3:** Copy this plan and the spec into `docs/superpowers/plans/` and `docs/superpowers/specs/` of the clone.
- [ ] **Step 4:** Baseline: `pip install -r requirements.txt`, `python build.py`, `python tools/check_links.py`. Expected: both succeed.
- [ ] **Step 5:** Commit: `git add docs && git commit -m "docs: faculty OBE kit design and plan"`

### Task 1: Check code on student CSVs

**Files:**
- Create: `static/js/marks-check.js`
- Modify: `static/js/quiz.js` (`Marks.prototype.csv`), `templates/marks.html` (load `marks-check.js` before `quiz.js`)
- Test: `tests/js/marks-check.test.js`

**Interfaces:**
- Produces (global `window.Y2HLCheck`, and `module.exports` under Node):
  - `checkCode(body: string) -> string`: 8-char lowercase hex, FNV-1a 32-bit over `"y2hl-marks-v1|" + body`.
  - `appendCheck(csv: string) -> string`: returns `csv + "\r\nCheck," + checkCode(csv)`.
  - `verify(text: string) -> "ok" | "edited" | "none"`: strips a leading BOM; if the last non-empty line starts with `Check,`, recompute over everything before that line (joined exactly as in the file) → `"ok"`/`"edited"`; no Check line → `"none"`.

- [ ] **Step 1: Write failing tests** in `tests/js/marks-check.test.js` (`node:test`, `node:assert`, `require("../../static/js/marks-check.js")`):
  - `checkCode is deterministic and 8 hex chars`: `checkCode("a") === checkCode("a")`, matches `/^[0-9a-f]{8}$/`, `checkCode("a") !== checkCode("b")`.
  - `appendCheck then verify is ok`: `verify(appendCheck("Course,X\r\nName,A")) === "ok"`.
  - `edited body is detected`: change `A`→`B` after `appendCheck` → `"edited"`.
  - `no check row is none`: `verify("Course,X\r\nName,A") === "none"`.
  - `BOM is ignored`: `verify("\uFEFF" + appendCheck("Course,X")) === "ok"`.
  - `LF re-save is edited, not a crash`: `appendCheck(...)` with `\r\n` replaced by `\n` → `"edited"`.
- [ ] **Step 2:** Run `node --test tests/js/`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement `marks-check.js` as an IIFE that assigns to `window.Y2HLCheck` when `window` exists and to `module.exports` when `module` exists.
- [ ] **Step 4:** In `Marks.prototype.csv`, build `text` as now, then `text = Y2HLCheck.appendCheck(text)` before creating the Blob. Add a `<script>` tag for `static/js/marks-check.js` before the `quiz.js` tag in `templates/marks.html` (follow that template's existing script-path pattern).
- [ ] **Step 5:** Run `node --test tests/js/` → PASS. Run `python build.py --serve`, open `/courses/toc/marks.html`, take one quiz, Download CSV. Expected: last line `Check,<8 hex>`, all earlier lines unchanged.
- [ ] **Step 6:** Commit `feat: add tamper check row to marks CSV`.

### Task 2: Parse student marks CSVs

**Files:**
- Create: `static/js/faculty-core.js`
- Test: `tests/js/faculty-core.test.js`, fixtures in `tests/fixtures/marks/` (`ok-s1.csv`, `ok-s2.csv`, `edited.csv`, `old-no-check.csv`, `wrong-course.csv`, `dup-s1.csv`, `lf-resaved.csv`), written in the exact format of `Marks.prototype.csv` (check codes produced with `appendCheck`).

**Interfaces:**
- Consumes: `Y2HLCheck.verify` (Task 1). Under Node, `faculty-core.js` does `require("./marks-check.js")`; in the browser it reads `window.Y2HLCheck`.
- Produces (global `window.Y2HLFaculty`, `module.exports` under Node):
  - `parseCsv(text: string) -> string[][]`: RFC-4180 rows; handles quotes, `""`, CRLF and LF, leading BOM.
  - `parseMarksFile(text: string, courseTitle: string) -> { ok: boolean, error?: string, name: string, id: string, check: "ok"|"edited"|"none", best: { [topicNum: number]: number } }`: reads `Course`/`Name`/`Student ID` header rows; takes rows whose `Quiz` cell matches `/^Topic (\d+): (?!GATE-style practice$)/`; `best` = numeric `Best` (blank → not present). `ok:false` with `error` "This file is for <X>, not <courseTitle>." on course mismatch, or "Not a Y2HL marks file." when the header table is missing.

- [ ] **Step 1: Write failing tests:**
  - `parses a normal file`: `ok-s1.csv` → `ok === true`, `id === "S1"`, `check === "ok"`, `best[1] === 8`, `best[25]` read from the quoted title row.
  - `handles quoted titles with commas`: `parseCsv('a,"b, c",d')` deep-equals `[["a","b, c","d"]]`.
  - `ignores GATE and CO test rows`: `best` has no key from `Topic 1: GATE-style practice` or `CO1 test` (fixture row values differ so a leak would show).
  - `rejects wrong course`: `wrong-course.csv` → `ok === false`, error mentions both titles.
  - `old file has no check`: `old-no-check.csv` → `ok === true`, `check === "none"`.
  - `parses a CSV re-saved with LF and no BOM`: `lf-resaved.csv` → `ok === true`, `check === "edited"`.
- [ ] **Step 2:** `node --test tests/js/` → FAIL.
- [ ] **Step 3:** Implement `parseCsv` and `parseMarksFile`.
- [ ] **Step 4:** `node --test tests/js/` → PASS.
- [ ] **Step 5:** Commit `feat: parse student marks CSVs for faculty kit`.

### Task 3: Teacher outcomes and suggested mapping

**Files:** Modify `static/js/faculty-core.js`; Test `tests/js/faculty-core.test.js`.

**Interfaces:**
- Produces:
  - `parseOutcomes(text: string) -> { id: string, text: string }[]`: one per non-blank line. Leading id patterns `CO1`, `CO 1`, `co1`, `1.`, `1)`, `CO1)`, `CO1 -`, `CO1:` → id `CO<n>`; lines with no id get `CO<k>` by position. Text trimmed of separators.
  - `suggestMapping(outcomes, topics: { num: number, title: string, keywords?: string }[]) -> { [coId: string]: number[] }`: lower-case, split on non-letters, drop words < 3 letters and a fixed stop-word list (`the, and, for, with, using, given, their, its, into, from, able, will, apply, analyse, analyze, design, compare, understand, explain, construct, prove, use, learn, student, students, problems, problem, various, concepts, concept, basic`), strip trailing `s`; a topic is suggested for a CO when they share ≥ 1 remaining word. Return sorted topic numbers.
  - `defaultMapping(topics: {num, co}[]) -> { [coId]: number[] }`: Y2HL's own CO → its topics.

- [ ] **Step 1: Write failing tests:**
  - `parses loose CO formats`: input `"CO 1 - Design finite automata\n\n2. Build grammars  \nCO3) Pushdown automata\nTuring machines"` → ids `["CO1","CO2","CO3","CO4"]`, texts `["Design finite automata","Build grammars","Pushdown automata","Turing machines"]`.
  - `suggests by shared words`: with TOC topics 1–3, 14, 21 (titles from `toc/course.json`), outcome `CO1: Design finite automata and regular expressions` → includes `1, 2, 3`, excludes `14, 21`; outcome `CO2: Pushdown automata` → includes `14`.
  - `no overlap gives empty list`: outcome `CO9: Professional ethics` → `[]`.
  - `default mapping mirrors Y2HL COs`: `defaultMapping([{num:1,co:"CO1"},{num:8,co:"CO2"}])` deep-equals `{CO1:[1],CO2:[8]}`.
- [ ] **Step 2:** `node --test tests/js/` → FAIL.
- [ ] **Step 3:** Implement the three functions.
- [ ] **Step 4:** `node --test tests/js/` → PASS.
- [ ] **Step 5:** Commit `feat: teacher outcomes and suggested topic mapping`.

### Task 4: Attainment calculation

**Files:** Modify `static/js/faculty-core.js`; Test `tests/js/faculty-core.test.js`.

**Interfaces:**
- Consumes: `parseMarksFile` results (Task 2), mapping shape (Task 3).
- Produces:
  - `levelFor(pctStudents: number, levels: [number, number, number]) -> 0|1|2|3`: levels are thresholds for 3, 2, 1 (default `[70, 60, 50]`), inclusive.
  - `attainment(students, outcomes, mapping, totals: {[topicNum]: number}, opts: { target: number, levels: [n,n,n], classStrength?: number }) -> { rows: { id, name, check, scores: {[coId]: number|null}, reached: {[coId]: boolean|null} }[], summary: {[coId]: { mapped: number, reached: number, counted: number, pct: number|null, level: 0|1|2|3|null }}, problems: string[] }`
    - `students` = successful `parseMarksFile` results. Duplicate non-blank `id`: keep first, add problem `"Student ID <id> appears more than once; only the first file is used."`. Blank id: keep, add problem `"<name or 'A file'> has no Student ID."`.
    - score = 100 × Σ best ÷ Σ totals over mapped topics, rounded to 1 decimal (missing best → 0); CO with no mapped topics → `null`.
    - `counted` = number of rows, or `classStrength` if given and larger. `pct` = 100 × reached ÷ counted (1 decimal); `level = levelFor(pct)`; both `null` for an unmapped CO.

- [ ] **Step 1: Write failing tests** (totals `{1:10, 2:10, 3:10}`, target 60, levels `[70,60,50]`):
  - `level thresholds are inclusive`: `levelFor(70,[70,60,50])===3`, `69.9→2`, `60→2`, `50→1`, `49.9→0`.
  - `scores sum mapped quizzes`: student best `{1:8,2:4}`, mapping `{CO1:[1,2]}` → score `60`, reached `true`.
  - `unattempted mapped quiz counts zero`: mapping `{CO1:[1,2,3]}`, best `{1:9,2:9}` → score `60`.
  - `unmapped CO is null, not zero`: mapping `{CO1:[1], CO2:[]}` → `scores.CO2 === null`, `summary.CO2.level === null`.
  - `class strength lowers the percentage`: 2 students both reach CO1, `classStrength: 4` → `summary.CO1.pct === 50`, `level === 1`.
  - `reports duplicate student IDs`: two students id `"S1"` → `rows.length === 1`, one problem containing `S1`; a blank-id student is kept with a problem.
- [ ] **Step 2:** `node --test tests/js/` → FAIL.
- [ ] **Step 3:** Implement `levelFor` and `attainment`.
- [ ] **Step 4:** `node --test tests/js/` → PASS.
- [ ] **Step 5:** Commit `feat: CO attainment calculation`.

### Task 5: Spreadsheet and question-bank data

**Files:** Modify `static/js/faculty-core.js`; Test `tests/js/faculty-core.test.js`.

**Interfaces:**
- Produces (plain arrays-of-arrays; a formula cell is `{ f: "<formula without =>" }`, SheetJS's cell-object convention, so Task 7 passes them straight through):
  - `attainmentSheets(result, outcomes, opts) -> { y2hl: any[][], attainment: any[][] }`
    - `y2hl`: header `["Student ID","Name","Check", ...outcome ids]`, one row per student with scores (blank for null), a blank row, then `["Reached target","","", ...counts]`, `["% of students","","", ...]`, `["Level","","", ...]`.
    - `attainment`: row 1 `["CO attainment"]`; row 3 `["Weight","",1,"","","",""]` (weights C3:G3; Y2HL weight 1, others blank); row 5 header `["CO","Outcome","Y2HL quizzes (level)","Mid-sem (level)","End-sem (level)","Lab (level)","Skill / other (level)","Final attainment"]`; from row 6 one row per outcome with C = Y2HL level (blank if null), D–G blank, H = `{ f: "IFERROR(SUMPRODUCT(C6:G6,$C$3:$G$3)/SUMPRODUCT(--(C6:G6<>\"\"),$C$3:$G$3),\"\")" }` with the row number of each line. A note row after the last outcome: `"Enter each component's level (0–3) and its weight in row 3. Final attainment is the weighted average of the levels you fill in."`
  - `questionBankRows(questions, mapping, outcomeLevels) -> any[][]`: header `["Topic","Y2HL CO","Your CO(s)","Bloom level","Kind","Type","Question","Options","Answer","Explanation"]`; `questions` items are `{ topic, co, kind: "quiz"|"gate", q, type, options?, answer, explain }` (page data, Task 6). HTML stripped (tags removed; `&lt; &gt; &amp; &quot; &#39;` decoded); options joined `" | "`; answer as option text(s) for single/multi (joined `" | "`), `True`/`False` for tf, the number for nat; "Your CO(s)" = ids whose mapping includes the topic, joined `", "`.

- [ ] **Step 1: Write failing tests:**
  - `attainment sheet has weighted formula`: two outcomes → `attainment[5][7].f` contains `C6:G6` and `$C$3:$G$3`; `attainment[6][7].f` contains `C7:G7`; `attainment[2][2] === 1`.
  - `y2hl sheet lists students then summary`: header row equals expected; last row starts with `"Level"`.
  - `question bank strips html and maps COs`: `q: "<strong>not</strong> a part"`, `type: "multi"`, options `["<code>01</code>","10"]`, `answer: [0]`, topic 1, mapping `{CO1:[1],CO3:[1,2]}` → Question `"not a part"`, Answer `"01"`, Your CO(s) `"CO1, CO3"`.
  - `tf and nat answers render`: tf answer `1` → `"False"`; nat answer `3.5` → `"3.5"`.
- [ ] **Step 2:** `node --test tests/js/` → FAIL.
- [ ] **Step 3:** Implement both functions.
- [ ] **Step 4:** `node --test tests/js/` → PASS.
- [ ] **Step 5:** Commit `feat: attainment spreadsheet and question bank data`.

### Task 6: Build the faculty pages

**Files:**
- Modify: `build.py` (course loop after the marks page; one new index write), `content/courses/toc/course.json`, the template that renders the course page navigation (`templates/_course_nav.html`): add "For teachers" when `course.faculty_kit`.
- Create: `templates/faculty.html`, `templates/faculty_index.html`
- Test: `tests/test_build_faculty.py` (stdlib `unittest`)

**Interfaces:**
- Produces: `faculty_data(course: dict) -> dict` in `build.py` returning `{ "course": title, "short": short, "pass_percent": int, "outcomes": {...}, "outcome_levels": {...}, "topics": [{ "num", "title", "co", "keywords", "total" }], "questions": [{ "topic", "co", "kind", "q", "type", "options", "answer", "explain" }] }` (`type` defaults to `"single"`; `options` omitted for tf/nat). Embedded in `faculty.html` as `<script type="application/json" id="faculty-data">` via the existing `quiz_json` helper. Output: `site/courses/<c>/faculty.html`, `site/faculty/index.html`.
- TOC `course.json` adds `"faculty_kit": true` and `"outcome_levels": {"CO1": "Apply", "CO2": "Analyse", "CO3": "Analyse", "CO4": "Analyse"}`.

- [ ] **Step 1: Write failing tests** in `tests/test_build_faculty.py` (calls `build.build()` once in `setUpClass`, reads `site/`):
  - `test_toc_faculty_page_exists`: `site/courses/toc/faculty.html` exists.
  - `test_faculty_data_embedded`: JSON in `#faculty-data` → `course == "Theory of Computation"`, `len(topics) == 26`, `outcome_levels["CO1"] == "Apply"`, every topic `total > 0`, every question's `topic` in 1..26, at least one question present.
  - `test_no_kit_for_other_courses`: `site/courses/aads/faculty.html` does not exist.
  - `test_index_lists_toc`: `site/faculty/index.html` contains `courses/toc/faculty.html`.
  - `test_course_nav_links_teachers`: `site/courses/toc/index.html` contains `faculty.html`.
- [ ] **Step 2:** `python -m unittest discover -s tests -p "test_*.py"` → FAIL.
- [ ] **Step 3:** Implement `faculty_data`, the two `write(...)` calls, the nav link and both templates. `faculty.html` extends `base.html`; sections (a)–(e) per spec with containers `data-fk-outcomes`, `data-fk-grid`, `data-fk-targets`, `data-fk-files`, `data-fk-results`, `data-fk-downloads`; loads `marks-check.js`, `faculty-core.js`, `vendor/xlsx.full.min.js`, `faculty.js`. Section (a) copy states: marks are self-reported by students; the kit covers the theory/tutorial part only; files are read in your browser and never uploaded. `faculty_index.html` lists every course with `faculty_kit`, with a two-line explanation.
- [ ] **Step 4:** Tests → PASS; `python tools/check_links.py` → PASS.
- [ ] **Step 5:** Commit `feat: generate faculty kit pages for TOC`.

### Task 7: Page behaviour

**Files:**
- Create: `static/js/faculty.js`, `static/js/vendor/xlsx.full.min.js` (SheetJS 0.20.x community build from `https://cdn.sheetjs.com/`, license noted in the file header; **ask Asesh before downloading**)
- Modify: `static/css/site.css` (grid, results table, print rules)

**Interfaces:**
- Consumes: `window.Y2HLFaculty` (Tasks 2–5), `window.Y2HLCheck`, `window.XLSX`, `#faculty-data`.
- Storage key `y2hl-facultymap:<course short>` → `{ outcomesText: string, mapping: {...}, targets: { target, levels, classStrength } }`.

- [ ] **Step 1:** Outcomes box pre-filled from the page's `outcomes`, mapping from `defaultMapping`; **Suggest mapping** fills the grid from `suggestMapping`; grid checkboxes edit the mapping; every change saves to storage; **Download mapping** / **Load mapping** use a JSON file of the storage object.
- [ ] **Step 2:** Targets inputs (target %, three level thresholds, class strength) bound to storage; defaults from Global Constraints.
- [ ] **Step 3:** File picker + drop zone (`multiple`, `.csv`); read each with `FileReader.readAsText`; `parseMarksFile`; list rejected files with their error; run `attainment`; render the students × COs table (%, ✓, check status "edited after download" / "no check (older file)"), summary rows, and `problems`. Re-render when mapping or targets change.
- [ ] **Step 4:** **Print / save as PDF** (`window.print()`; print CSS shows results only). **Download attainment spreadsheet** → `XLSX.utils.aoa_to_sheet` on both arrays from `attainmentSheets`, sheets `Y2HL` and `Attainment`, file `CO-attainment-<short>.xlsx`. **Download question bank** → `questionBankRows` → `question-bank-<short>.xlsx`. **Print question bank** renders the same rows as a printable list grouped by "Your CO(s)" and calls `window.print()`.
- [ ] **Step 5: Manual verification** with `python build.py --serve` at `/courses/toc/faculty.html`: paste 5 own COs → Suggest → adjust; load every fixture in `tests/fixtures/marks/` → wrong course rejected, duplicate reported, edited and no-check flagged, numbers match the Task 4 hand calculations; both .xlsx files open in Excel and LibreOffice, and typing levels/weights in the Attainment sheet updates Final attainment; reload → mapping and targets persist.
- [ ] **Step 6:** Commit `feat: faculty kit page behaviour and spreadsheet downloads`.

### Task 8: CI and docs

**Files:** Modify `.github/workflows/deploy.yml`, `README.md`.

- [ ] **Step 1:** Add `actions/setup-node` (Node 20) and steps `node --test tests/js/` and `python -m unittest discover -s tests -p "test_*.py"` before `python build.py`.
- [ ] **Step 2:** README section "Faculty kit": enabling it for a course (`"faculty_kit": true`, `"outcome_levels"`), what teachers do, and how to run the tests.
- [ ] **Step 3:** Run both test commands, `python build.py`, `python tools/check_links.py` → all pass.
- [ ] **Step 4:** Commit `chore: run faculty kit tests in CI; document the kit`.
