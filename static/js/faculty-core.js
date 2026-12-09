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

  // ---- Teacher outcomes and mapping --------------------------------------------------------------

  var CO_LINE = /^\s*(?:co\s*(\d+)\s*[.):\-–]?|(\d+)\s*[.):\-–])\s*(.*)$/i;

  function parseOutcomes(text) {
    var out = [];
    String(text).split(/\r?\n/).forEach(function (line) {
      if (!line.trim()) return;
      var m = CO_LINE.exec(line), n = out.length + 1, body = line;
      if (m) { n = +(m[1] || m[2]); body = m[3]; }
      out.push({ id: "CO" + n, text: body.replace(/^[\s.):\-–]+/, "").trim() });
    });
    return out;
  }

  var STOP = ("the and for with using given their its into from able will apply analyse analyze design compare " +
    "understand explain construct prove use learn student students problems problem various concepts concept basic " +
    "automata automaton").split(" ").reduce(function (o, w) { o[w] = 1; return o; }, {});
  // Common abbreviations that stand for a longer topic word.
  var ABBR = { dfa: "finite", nfa: "finite", pda: "pushdown", tm: "turing", cfg: "grammar", cfl: "context", re: "regular" };

  function words(text) {
    var out = {};
    String(text || "").toLowerCase().split(/[^a-z]+/).forEach(function (w) {
      if (ABBR[w]) w = ABBR[w];
      if (w.length < 3 || STOP[w]) return;
      out[w.replace(/s$/, "")] = 1;
    });
    return out;
  }

  function suggestMapping(outcomes, topics) {
    var tw = topics.map(function (t) { return { num: t.num, w: words(t.title + " " + (t.keywords || "")) }; });
    var map = {};
    outcomes.forEach(function (o) {
      var ow = words(o.text);
      map[o.id] = tw.filter(function (t) {
        for (var w in t.w) if (ow[w]) return true;
        return false;
      }).map(function (t) { return t.num; }).sort(function (a, b) { return a - b; });
    });
    return map;
  }

  function defaultMapping(topics) {
    var map = {};
    topics.forEach(function (t) { (map[t.co] = map[t.co] || []).push(t.num); });
    return map;
  }

  // ---- Attainment ---------------------------------------------------------------------------------

  function round1(x) { return Math.round(x * 10) / 10; }

  // levels = thresholds (% of students reaching target) for Level 3, 2 and 1.
  function levelFor(pct, levels) {
    if (pct >= levels[0]) return 3;
    if (pct >= levels[1]) return 2;
    if (pct >= levels[2]) return 1;
    return 0;
  }

  function attainment(students, outcomes, mapping, totals, opts) {
    var problems = [], seen = {}, rows = [];
    students.forEach(function (s) {
      if (s.id) {
        if (seen[s.id]) {
          problems.push("Student ID " + s.id + " appears more than once; only the first file is used.");
          return;
        }
        seen[s.id] = 1;
      } else {
        problems.push((s.name || "A file") + " has no Student ID.");
      }
      var scores = {}, reached = {};
      outcomes.forEach(function (o) {
        var topics = mapping[o.id] || [];
        var max = topics.reduce(function (a, n) { return a + (totals[n] || 0); }, 0);
        if (!topics.length || !max) { scores[o.id] = null; reached[o.id] = null; return; }
        var got = topics.reduce(function (a, n) { return a + (s.best[n] || 0); }, 0);
        scores[o.id] = round1(100 * got / max);
        reached[o.id] = scores[o.id] >= opts.target;
      });
      rows.push({ id: s.id, name: s.name, check: s.check, scores: scores, reached: reached });
    });
    var counted = Math.max(rows.length, +opts.classStrength || 0), summary = {};
    outcomes.forEach(function (o) {
      var mapped = (mapping[o.id] || []).length;
      var covered = (mapping[o.id] || []).some(function (n) { return totals[n] > 0; });
      var reached = rows.filter(function (r) { return r.reached[o.id] === true; }).length;
      var pct = covered && counted ? round1(100 * reached / counted) : null;
      summary[o.id] = { mapped: mapped, reached: reached, counted: counted, pct: pct,
        level: pct === null ? null : levelFor(pct, opts.levels) };
    });
    return { rows: rows, summary: summary, problems: problems };
  }

  var api = { parseCsv: parseCsv, parseMarksFile: parseMarksFile, parseOutcomes: parseOutcomes,
    suggestMapping: suggestMapping, defaultMapping: defaultMapping, levelFor: levelFor, attainment: attainment };
  if (typeof window !== "undefined") window.Y2HLFaculty = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
