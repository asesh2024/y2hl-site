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
