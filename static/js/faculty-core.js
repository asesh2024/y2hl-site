// Faculty kit: pure functions (no DOM). Used by static/js/faculty.js in the browser and by the
// tests in tests/js/ under Node.
(function () {
  var Check = typeof window !== "undefined" && window.Y2HLCheck ? window.Y2HLCheck
    : (typeof require === "function" ? require("./marks-check.js") : null);

  // ---- CSV ----------------------------------------------------------------------------------------

  function parseCsv(text) {
    text = String(text).replace(/^﻿/, "");
    var rows = [], row = [], cell = "", i = 0, q = false, c;
    for (; i < text.length; i++) {
      c = text[i];
      if (q) {
        if (c === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
        } else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = "";
      } else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  var TOPIC_ROW = /^Topic (\d+): (?!GATE-style practice$)/;

  function parseMarksFile(text, courseTitle) {
    var rows = parseCsv(text), head = {}, start = -1;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r[0] === "Quiz" && r[2] === "Best" && r[4] === "Out of") { start = i; break; }
      if (r.length >= 2) head[r[0]] = r[1];
    }
    if (start < 0 || !("Course" in head)) return { ok: false, error: "Not a Y2HL marks file." };
    if (head.Course !== courseTitle) {
      return { ok: false, error: "This file is for " + head.Course + ", not " + courseTitle + "." };
    }
    var best = {};
    for (var j = start + 1; j < rows.length; j++) {
      var m = TOPIC_ROW.exec(rows[j][0] || "");
      if (!m) continue;
      var b = (rows[j][2] || "").trim();
      if (b !== "" && !isNaN(+b)) best[+m[1]] = +b;
    }
    return {
      ok: true, name: (head.Name || "").trim(), id: (head["Student ID"] || "").trim(),
      check: Check ? Check.verify(text) : "none", best: best
    };
  }

  var api = { parseCsv: parseCsv, parseMarksFile: parseMarksFile };
  if (typeof window !== "undefined") window.Y2HLFaculty = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
