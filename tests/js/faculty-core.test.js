const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const F = require("../../static/js/faculty-core.js");

const TOC = "Theory of Computation";
const fixture = (name) => fs.readFileSync(path.join(__dirname, "..", "fixtures", "marks", name), "utf8");

// ---- Task 2: parsing student marks files ----

test("parses a normal file", () => {
  const r = F.parseMarksFile(fixture("ok-s1.csv"), TOC);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.id, "S1");
  assert.strictEqual(r.name, "Asha Rao");
  assert.strictEqual(r.check, "ok");
  assert.strictEqual(r.best[1], 8);
  assert.strictEqual(r.best[25], 5);
  assert.ok(!(3 in r.best), "blank Best is not present");
});

test("handles quoted titles with commas", () => {
  assert.deepStrictEqual(F.parseCsv('a,"b, c",d'), [["a", "b, c", "d"]]);
  assert.deepStrictEqual(F.parseCsv('x,"say ""hi"""\r\ny,z'), [["x", 'say "hi"'], ["y", "z"]]);
});

test("ignores GATE and CO test rows", () => {
  const r = F.parseMarksFile(fixture("ok-s1.csv"), TOC);
  assert.notStrictEqual(r.best[1], 99, "GATE row leaked into topic 1");
  assert.deepStrictEqual(Object.keys(r.best).sort(), ["1", "2", "25"]);
});

test("rejects wrong course", () => {
  const r = F.parseMarksFile(fixture("wrong-course.csv"), TOC);
  assert.strictEqual(r.ok, false);
  assert.match(r.error, /Machine Learning Fundamentals/);
  assert.match(r.error, /Theory of Computation/);
});

test("rejects a file that is not a marks file", () => {
  const r = F.parseMarksFile("name,score\r\nA,5", TOC);
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.error, "Not a Y2HL marks file.");
});

test("old file has no check", () => {
  const r = F.parseMarksFile(fixture("old-no-check.csv"), TOC);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.check, "none");
});

test("edited file is flagged", () => {
  const r = F.parseMarksFile(fixture("edited.csv"), TOC);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.check, "edited");
  assert.strictEqual(r.best[1], 10);
});

test("parses a CSV re-saved with LF and no BOM", () => {
  const r = F.parseMarksFile(fixture("lf-resaved.csv"), TOC);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.id, "S5");
  assert.strictEqual(r.best[1], 7);
  assert.strictEqual(r.check, "edited");
});

// ---- Task 3: teacher outcomes and suggested mapping ----

const TOPICS = [
  { num: 1, title: "Deterministic finite automata (DFA)", co: "CO1" },
  { num: 2, title: "NFA and DFA–NFA equivalence", co: "CO1" },
  { num: 3, title: "Regular expressions and finite automata", co: "CO1" },
  { num: 14, title: "Pushdown automata", co: "CO3" },
  { num: 21, title: "Turing machines: model and notation", co: "CO4" },
];

test("parses loose CO formats", () => {
  const out = F.parseOutcomes("CO 1 - Design finite automata\n\n2. Build grammars  \nCO3) Pushdown automata\nTuring machines");
  assert.deepStrictEqual(out.map((o) => o.id), ["CO1", "CO2", "CO3", "CO4"]);
  assert.deepStrictEqual(out.map((o) => o.text), ["Design finite automata", "Build grammars", "Pushdown automata", "Turing machines"]);
});

test("parses CO1: style and keeps text that starts with a number", () => {
  const out = F.parseOutcomes("CO1: Apply DFA\r\nco2 Analyse 2D grids");
  assert.deepStrictEqual(out, [{ id: "CO1", text: "Apply DFA" }, { id: "CO2", text: "Analyse 2D grids" }]);
});

test("suggests by shared words", () => {
  const m = F.suggestMapping(F.parseOutcomes("CO1: Design finite automata and regular expressions\nCO2: Pushdown automata"), TOPICS);
  assert.deepStrictEqual(m.CO1, [1, 2, 3]);
  assert.deepStrictEqual(m.CO2, [14]);
});

test("suggests from front-matter keywords too", () => {
  const m = F.suggestMapping([{ id: "CO1", text: "String matching with KMP" }], [{ num: 9, title: "Pattern search", keywords: "kmp" }]);
  assert.deepStrictEqual(m.CO1, [9]);
});

test("no overlap gives empty list", () => {
  assert.deepStrictEqual(F.suggestMapping([{ id: "CO9", text: "Professional ethics" }], TOPICS), { CO9: [] });
});

test("default mapping mirrors Y2HL COs", () => {
  assert.deepStrictEqual(F.defaultMapping([{ num: 1, co: "CO1" }, { num: 8, co: "CO2" }]), { CO1: [1], CO2: [8] });
});

// ---- Task 4: attainment ----

const TOTALS = { 1: 10, 2: 10, 3: 10 };
const OPTS = { target: 60, levels: [70, 60, 50] };
const stu = (id, best, name) => ({ ok: true, id, name: name || "Student " + id, check: "ok", best });
const O1 = [{ id: "CO1", text: "x" }];

test("level thresholds are inclusive", () => {
  const L = [70, 60, 50];
  assert.strictEqual(F.levelFor(70, L), 3);
  assert.strictEqual(F.levelFor(69.9, L), 2);
  assert.strictEqual(F.levelFor(60, L), 2);
  assert.strictEqual(F.levelFor(50, L), 1);
  assert.strictEqual(F.levelFor(49.9, L), 0);
});

test("scores sum mapped quizzes", () => {
  const r = F.attainment([stu("S1", { 1: 8, 2: 4 })], O1, { CO1: [1, 2] }, TOTALS, OPTS);
  assert.strictEqual(r.rows[0].scores.CO1, 60);
  assert.strictEqual(r.rows[0].reached.CO1, true);
  assert.deepStrictEqual(r.summary.CO1, { mapped: 2, reached: 1, counted: 1, pct: 100, level: 3 });
});

test("unattempted mapped quiz counts zero", () => {
  const r = F.attainment([stu("S1", { 1: 9, 2: 9 })], O1, { CO1: [1, 2, 3] }, TOTALS, OPTS);
  assert.strictEqual(r.rows[0].scores.CO1, 60);
});

test("score rounds to one decimal", () => {
  const r = F.attainment([stu("S1", { 1: 2 })], O1, { CO1: [1, 2, 3] }, TOTALS, OPTS);
  assert.strictEqual(r.rows[0].scores.CO1, 6.7);
  assert.strictEqual(r.rows[0].reached.CO1, false);
});

test("unmapped CO is null, not zero", () => {
  const r = F.attainment([stu("S1", { 1: 9 })], [{ id: "CO1", text: "x" }, { id: "CO2", text: "y" }], { CO1: [1], CO2: [] }, TOTALS, OPTS);
  assert.strictEqual(r.rows[0].scores.CO2, null);
  assert.strictEqual(r.rows[0].reached.CO2, null);
  assert.strictEqual(r.summary.CO2.pct, null);
  assert.strictEqual(r.summary.CO2.level, null);
});

test("class strength lowers the percentage", () => {
  const r = F.attainment([stu("S1", { 1: 9 }), stu("S2", { 1: 7 })], O1, { CO1: [1] }, TOTALS, Object.assign({ classStrength: 4 }, OPTS));
  assert.strictEqual(r.summary.CO1.counted, 4);
  assert.strictEqual(r.summary.CO1.pct, 50);
  assert.strictEqual(r.summary.CO1.level, 1);
});

test("reports duplicate student IDs", () => {
  const r = F.attainment([stu("S1", { 1: 9 }), stu("S1", { 1: 1 }), stu("", { 1: 5 }, "Nobody")], O1, { CO1: [1] }, TOTALS, OPTS);
  assert.strictEqual(r.rows.length, 2);
  assert.strictEqual(r.rows[0].scores.CO1, 90, "first S1 file is kept");
  assert.ok(r.problems.some((p) => p.includes("S1") && p.includes("more than once")));
  assert.ok(r.problems.some((p) => p.includes("Nobody") && p.includes("no Student ID")));
});
