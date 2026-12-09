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

// ---- Task 5: spreadsheet and question bank data ----

const O2 = [{ id: "CO1", text: "Finite automata" }, { id: "CO2", text: "Grammars" }];

test("attainment sheet has weighted formula", () => {
  const res = F.attainment([stu("S1", { 1: 8 })], O2, { CO1: [1], CO2: [] }, TOTALS, OPTS);
  const { attainment: a } = F.attainmentSheets(res, O2, OPTS);
  assert.strictEqual(a[0][0], "CO attainment");
  assert.strictEqual(a[2][0], "Weight");
  assert.strictEqual(a[2][2], 1);
  assert.deepStrictEqual(a[4], ["CO", "Outcome", "Y2HL quizzes (level)", "Mid-sem (level)", "End-sem (level)", "Lab (level)", "Skill / other (level)", "Final attainment"]);
  assert.deepStrictEqual(a[5].slice(0, 3), ["CO1", "Finite automata", 3]);
  assert.match(a[5][7].f, /C6:G6/);
  assert.match(a[5][7].f, /\$C\$3:\$G\$3/);
  assert.match(a[6][7].f, /C7:G7/);
  assert.strictEqual(a[6][2], "", "unmapped CO has a blank Y2HL level");
  assert.strictEqual(a[5][7].v, 3, "formula carries a cached value so viewers that do not recalculate show it");
  assert.strictEqual(a[6][7].v, "");
  assert.match(a[a.length - 1][0], /weighted average/);
});

test("y2hl sheet lists students then summary", () => {
  const res = F.attainment([stu("S1", { 1: 8 }), Object.assign(stu("S2", { 1: 2 }), { check: "edited" })], O2, { CO1: [1], CO2: [] }, TOTALS, OPTS);
  const { y2hl } = F.attainmentSheets(res, O2, OPTS);
  assert.deepStrictEqual(y2hl[0], ["Student ID", "Name", "Check", "CO1", "CO2"]);
  assert.deepStrictEqual(y2hl[1], ["S1", "Student S1", "ok", 80, ""]);
  assert.strictEqual(y2hl[2][2], "edited after download");
  assert.deepStrictEqual(y2hl[y2hl.length - 3], ["Reached target", "", "", 1, ""]);
  assert.deepStrictEqual(y2hl[y2hl.length - 2], ["% of students", "", "", 50, ""]);
  assert.deepStrictEqual(y2hl[y2hl.length - 1], ["Level", "", "", 1, ""]);
});

test("question bank strips html and maps COs", () => {
  const rows = F.questionBankRows([{ topic: 1, co: "CO1", kind: "quiz", q: "<strong>not</strong> a part &amp; more", type: "multi",
    options: ["<code>01</code>", "10"], answer: [0], explain: "<p>Because</p>" }], { CO1: [1], CO3: [1, 2] }, { CO1: "Apply" });
  assert.deepStrictEqual(rows[0], ["Topic", "Y2HL CO", "Your CO(s)", "Bloom level", "Kind", "Type", "Question", "Options", "Answer", "Explanation"]);
  assert.deepStrictEqual(rows[1], [1, "CO1", "CO1, CO3", "Apply", "quiz", "multi", "not a part & more", "01 | 10", "01", "Because"]);
});

test("tf and nat answers render", () => {
  const rows = F.questionBankRows([
    { topic: 2, co: "CO1", kind: "quiz", q: "T?", type: "tf", answer: 1, explain: "e" },
    { topic: 2, co: "CO1", kind: "gate", q: "N?", type: "nat", answer: 3.5, explain: "e" },
    { topic: 2, co: "CO1", kind: "quiz", q: "S?", options: ["a", "b"], answer: 1, explain: "e" },
  ], {}, {});
  assert.strictEqual(rows[1][8], "False");
  assert.strictEqual(rows[2][8], "3.5");
  assert.strictEqual(rows[3][8], "b");
  assert.strictEqual(rows[3][5], "single", "type defaults to single");
  assert.strictEqual(rows[1][2], "", "unmapped topic has no teacher CO");
});

test("generic words like language and machine do not drive suggestions", () => {
  const topics = [
    { num: 6, title: "Moore machines", keywords: "" },
    { num: 9, title: "Pumping lemma for regular languages", keywords: "" },
    { num: 12, title: "Simplification of CFGs", keywords: "" },
    { num: 21, title: "Turing machines: model and notation", keywords: "tm" },
    { num: 24, title: "Recursive and recursively enumerable languages", keywords: "re" },
  ];
  const m = F.suggestMapping(F.parseOutcomes("CO1: Build Turing machines\nCO2: Regular expressions for a language\nCO3: Simplify context-free grammars"), topics);
  assert.deepStrictEqual(m.CO1, [21], "Moore machines is not a Turing machine topic");
  assert.deepStrictEqual(m.CO2, [9], "'re' (recursively enumerable) is not 'regular'");
  assert.deepStrictEqual(m.CO3, [12], "plural abbreviation CFGs means grammar");
});
