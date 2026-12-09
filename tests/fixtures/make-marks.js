// Writes the sample student marks CSVs in tests/fixtures/marks/, in the exact format that
// static/js/quiz.js (Marks.prototype.csv) downloads. Run: node tests/fixtures/make-marks.js
const fs = require("fs");
const path = require("path");
const { appendCheck } = require("../../static/js/marks-check.js");

const TOC = "Theory of Computation";
const HEAD = ["Quiz", "CO", "Best", "Last", "Out of", "Attempts", "Passed", "Last tried"];

function csvCell(v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }

// rows: [label, co, best, outOf]
function marks(course, name, id, rows) {
  const lines = [["Course", course], ["Name", name], ["Student ID", id], [], HEAD];
  rows.forEach(([label, co, best, out]) =>
    lines.push([label, co, best, best === "" ? "" : best, out, best === "" ? 0 : 1, best === "" ? "" : "yes", best === "" ? "" : "2026-12-01"]));
  return lines.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

const T25 = "Topic 25: Chomsky hierarchy, universal TM and the halting problem";
const files = {
  "ok-s1.csv": appendCheck(marks(TOC, "Asha Rao", "S1", [
    ["Topic 1: Deterministic finite automata (DFA)", "CO1", 8, 10],
    ["Topic 1: GATE-style practice", "CO1", 99, 99],
    ["Topic 2: NFA and DFA–NFA equivalence", "CO1", 6, 10],
    ["Topic 3: Regular expressions and finite automata", "CO1", "", 10],
    [T25, "CO4", 5, 10],
    ["CO1 test", "CO1", 77, 77],
  ])),
  "ok-s2.csv": appendCheck(marks(TOC, "Ravi Kumar", "S2", [
    ["Topic 1: Deterministic finite automata (DFA)", "CO1", 6, 10],
    ["Topic 2: NFA and DFA–NFA equivalence", "CO1", 7, 10],
  ])),
  "edited.csv": appendCheck(marks(TOC, "Meena Das", "S3", [
    ["Topic 1: Deterministic finite automata (DFA)", "CO1", 3, 10],
  ])).replace(",3,3,10,", ",10,10,10,"),
  "old-no-check.csv": marks(TOC, "Kiran Patra", "S4", [
    ["Topic 1: Deterministic finite automata (DFA)", "CO1", 9, 10],
  ]),
  "wrong-course.csv": appendCheck(marks("Machine Learning Fundamentals", "Asha Rao", "S1", [
    ["Topic 1: Decision trees", "CO1", 8, 10],
  ])),
  "dup-s1.csv": appendCheck(marks(TOC, "Asha Rao (second file)", "S1", [
    ["Topic 1: Deterministic finite automata (DFA)", "CO1", 10, 10],
  ])),
  "lf-resaved.csv": appendCheck(marks(TOC, "Sunil Nayak", "S5", [
    ["Topic 1: Deterministic finite automata (DFA)", "CO1", 7, 10],
  ])).replace(/\r\n/g, "\n"),
};

const dir = path.join(__dirname, "marks");
fs.mkdirSync(dir, { recursive: true });
for (const [name, text] of Object.entries(files)) {
  // Downloads start with a BOM; the LF re-saved file has lost it, like a spreadsheet re-save.
  fs.writeFileSync(path.join(dir, name), (name === "lf-resaved.csv" ? "" : "﻿") + text, "utf8");
}
console.log("wrote " + Object.keys(files).length + " files to " + dir);
