// Faculty kit page: teacher's outcomes and mapping, targets, loading student marks files,
// the attainment table, and spreadsheet / print downloads. The calculations live in faculty-core.js.
// Everything happens in this browser; no file is uploaded anywhere.
(function () {
  var root = document.querySelector("[data-faculty]");
  var dataEl = document.getElementById("faculty-data");
  if (!root || !dataEl || !window.Y2HLFaculty) return;
  var F = window.Y2HLFaculty;
  var data = JSON.parse(dataEl.textContent);
  var KEY = "y2hl-facultymap:" + data.short;
  var totals = {};
  data.topics.forEach(function (t) { totals[t.num] = t.total; });

  // ---- State ---------------------------------------------------------------------------------------

  function courseOutcomesText() {
    return Object.keys(data.outcomes).map(function (id) { return id + ": " + data.outcomes[id]; }).join("\n");
  }

  function defaults() {
    return { outcomesText: courseOutcomesText(), mapping: F.defaultMapping(data.topics),
      targets: { target: data.pass_percent || 60, levels: [70, 60, 50], classStrength: "" } };
  }

  function valid(s) {
    return s && typeof s.outcomesText === "string" && s.mapping && typeof s.mapping === "object" &&
      s.targets && Array.isArray(s.targets.levels) && s.targets.levels.length === 3;
  }

  var state = defaults();
  try {
    var saved = JSON.parse(localStorage.getItem(KEY));
    if (valid(saved)) state = saved;
  } catch (e) { /* no saved mapping, or storage blocked */ }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode: works for this visit only */ }
  }

  var students = [], rejected = [];

  function outcomes() {
    var out = F.parseOutcomes(state.outcomesText);
    out.forEach(function (o) {
      if (!Array.isArray(state.mapping[o.id])) state.mapping[o.id] = [];
    });
    return out;
  }

  function mappingFor(outs) {
    var m = {};
    outs.forEach(function (o) { m[o.id] = state.mapping[o.id] || []; });
    return m;
  }

  function opts() {
    var t = state.targets;
    return { target: +t.target, levels: t.levels.map(Number), classStrength: +t.classStrength || 0 };
  }

  // ---- Small DOM helpers ---------------------------------------------------------------------------

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "class") n.className = attrs[k];
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }

  function slot(name) { return root.querySelector("[data-fk-" + name + "]"); }

  function fill(name, kids) {
    var s = slot(name);
    s.textContent = "";
    kids.forEach(function (k) { if (k) s.appendChild(k); });
  }

  function download(name, blob) {
    var a = el("a", { href: URL.createObjectURL(blob), download: name });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function readText(file) {
    return new Promise(function (resolve) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result)); };
      r.onerror = function () { resolve(null); };
      r.readAsText(file);
    });
  }

  // ---- 1. Outcomes and mapping -----------------------------------------------------------------------

  function renderOutcomes() {
    var box = el("textarea", { class: "fk-outcomes", rows: "6", spellcheck: "false", "aria-label": "Your course outcomes" });
    box.value = state.outcomesText;
    box.addEventListener("input", function () {
      state.outcomesText = box.value;
      save();
      renderGrid();
      renderResults();
    });
    var loader = el("input", { type: "file", accept: ".json,application/json", hidden: "" });
    loader.addEventListener("change", function () {
      if (!loader.files[0]) return;
      readText(loader.files[0]).then(function (text) {
        var s = null;
        try { s = JSON.parse(text); } catch (e) { /* reported below */ }
        if (!valid(s)) { alert("That file is not a mapping saved from this page."); return; }
        state = s;
        save();
        renderAll();
      });
      loader.value = "";
    });
    fill("outcomes", [box, el("div", { class: "fk-buttons" }, [
      el("button", { type: "button", class: "btn primary", text: "Suggest mapping", onclick: function () {
        state.mapping = F.suggestMapping(outcomes(), data.topics);
        save(); renderGrid(); renderResults();
      } }),
      el("button", { type: "button", class: "btn", text: "Use this course's own outcomes", onclick: function () {
        if (!confirm("Replace your outcomes and mapping with this course's own?")) return;
        var d = defaults();
        state.outcomesText = d.outcomesText;
        state.mapping = d.mapping;
        save(); renderAll();
      } }),
      el("button", { type: "button", class: "btn", text: "Download mapping", onclick: function () {
        download("mapping-" + data.short + ".json", new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
      } }),
      el("button", { type: "button", class: "btn", text: "Load mapping", onclick: function () { loader.click(); } }),
      loader
    ])]);
  }

  function renderGrid() {
    var outs = outcomes();
    if (!outs.length) { fill("grid", [el("p", { class: "muted", text: "Paste at least one course outcome above." })]); return; }
    var head = el("tr", null, [el("th", { text: "Topic" })].concat(outs.map(function (o) {
      return el("th", { title: o.text, text: o.id });
    })));
    var body = data.topics.map(function (t) {
      return el("tr", null, [el("td", null, [el("span", { class: "wk", text: String(t.num) }), " " + t.title])].concat(outs.map(function (o) {
        var box = el("input", { type: "checkbox", "aria-label": "Topic " + t.num + " counts towards " + o.id });
        box.checked = state.mapping[o.id].indexOf(t.num) >= 0;
        box.addEventListener("change", function () {
          var list = state.mapping[o.id].filter(function (n) { return n !== t.num; });
          if (box.checked) list.push(t.num);
          state.mapping[o.id] = list.sort(function (a, b) { return a - b; });
          save();
          renderResults();
        });
        return el("td", { class: "fk-cell" }, [box]);
      })));
    });
    var empty = outs.filter(function (o) { return !state.mapping[o.id].length; }).map(function (o) { return o.id; });
    fill("grid", [
      el("p", { class: "muted", text: "Tick the topics whose quizzes count towards each of your outcomes. A topic can count towards more than one." }),
      el("div", { class: "table-wrap" }, [el("table", { class: "fk-grid" }, [el("thead", null, [head]), el("tbody", null, body)])]),
      empty.length ? el("p", { class: "notice", text: empty.join(", ") + (empty.length > 1 ? " have" : " has") +
        " no topics ticked, so the quizzes cannot measure " + (empty.length > 1 ? "them" : "it") + ". Use your other assessments for it." }) : null
    ]);
  }

  // ---- 2. Targets ------------------------------------------------------------------------------------

  function numberInput(label, value, onchange, help, noMax) {
    var input = el("input", { type: "number", min: "0", step: "1", value: String(value) });
    if (!noMax) input.max = "100";
    input.addEventListener("input", function () { onchange(input.value); save(); renderResults(); });
    return el("label", null, [label, input, help ? el("small", { class: "muted", text: help }) : null]);
  }

  function renderTargets() {
    var t = state.targets;
    fill("targets", [el("div", { class: "fk-targets" }, [
      numberInput("Target score (%)", t.target, function (v) { t.target = v; }, "A student reaches a CO at or above this."),
      numberInput("Level 3 at (% of students)", t.levels[0], function (v) { t.levels[0] = v; }),
      numberInput("Level 2 at (% of students)", t.levels[1], function (v) { t.levels[1] = v; }),
      numberInput("Level 1 at (% of students)", t.levels[2], function (v) { t.levels[2] = v; }),
      numberInput("Class strength", t.classStrength, function (v) { t.classStrength = v; },
        "Optional. Students with no file count as not reaching the target.", true)
    ])]);
  }

  // ---- 3. Files and results ---------------------------------------------------------------------------

  function addFiles(list) {
    // Every file is read and checked, so a wrong file (say, a marks file re-saved as .xlsx) is listed
    // under "Not used" instead of silently skipped.
    var files = Array.prototype.slice.call(list);
    Promise.all(files.map(function (f) {
      return readText(f).then(function (text) {
        var r = text === null ? { ok: false, error: "Could not read the file." } : F.parseMarksFile(text, data.course);
        r.file = f.name;
        return r;
      });
    })).then(function (results) {
      results.forEach(function (r) { (r.ok ? students : rejected).push(r); });
      renderFiles();
      renderResults();
    });
  }

  function renderFiles() {
    var picker = el("input", { type: "file", accept: ".csv,text/csv", multiple: "", hidden: "" });
    picker.addEventListener("change", function () { addFiles(picker.files); picker.value = ""; });
    var zone = el("div", { class: "fk-drop", tabindex: "0", role: "button", "aria-label": "Choose students' marks files" }, [
      el("strong", { text: "Drop students' marks CSV files here" }), el("span", { text: " or click to choose them" })
    ]);
    zone.addEventListener("click", function () { picker.click(); });
    zone.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); picker.click(); } });
    zone.addEventListener("dragover", function (e) { e.preventDefault(); zone.classList.add("over"); });
    zone.addEventListener("dragleave", function () { zone.classList.remove("over"); });
    zone.addEventListener("drop", function (e) { e.preventDefault(); zone.classList.remove("over"); addFiles(e.dataTransfer.files); });
    fill("files", [zone, picker,
      students.length || rejected.length ? el("p", { class: "fk-buttons" }, [
        el("span", { class: "muted", text: students.length + " file(s) loaded. " }),
        el("button", { type: "button", class: "btn", text: "Clear files", onclick: function () {
          students = []; rejected = []; renderFiles(); renderResults();
        } })
      ]) : null,
      rejected.length ? el("div", { class: "notice" }, [el("strong", { text: "Not used:" }), el("ul", null, rejected.map(function (r) {
        return el("li", { text: r.file + ": " + r.error });
      }))]) : null
    ]);
  }

  var CHECK = { ok: "", edited: "edited after download", none: "no check (older file)" };

  function renderResults() {
    if (!students.length) { fill("results", []); return; }
    var outs = outcomes(), o = opts();
    var res = F.attainment(students, outs, mappingFor(outs), totals, o);
    var ids = outs.map(function (x) { return x.id; });
    var head = el("tr", null, [el("th", { text: "Student ID" }), el("th", { text: "Name" }), el("th", { text: "File check" })]
      .concat(ids.map(function (id) { return el("th", { text: id }); })));
    var rows = res.rows.map(function (r) {
      return el("tr", null, [el("td", { text: r.id }), el("td", { text: r.name }),
        el("td", { class: r.check === "ok" ? "" : "fk-flag", text: CHECK[r.check] })]
        .concat(ids.map(function (id) {
          var s = r.scores[id];
          return el("td", { class: "fk-num" + (r.reached[id] ? " fk-reached" : "") }, [s === null ? "–" : s + "%" + (r.reached[id] ? " ✓" : "")]);
        })));
    });
    function summaryRow(label, pick) {
      return el("tr", { class: "fk-summary" }, [el("th", { colspan: "3", text: label })].concat(ids.map(function (id) {
        var s = res.summary[id];
        return el("td", { class: "fk-num", text: s.pct === null ? "–" : pick(s) });
      })));
    }
    fill("results", [
      el("div", { class: "table-wrap" }, [el("table", { class: "fk-results" }, [
        el("thead", null, [head]), el("tbody", null, rows),
        el("tfoot", null, [
          summaryRow("Reached the " + o.target + "% target", function (s) { return s.reached + " of " + s.counted; }),
          summaryRow("% of students", function (s) { return s.pct + "%"; }),
          summaryRow("Attainment level (0–3)", function (s) { return String(s.level); })
        ])
      ])]),
      res.problems.length ? el("div", { class: "notice" }, [el("ul", null, res.problems.map(function (p) { return el("li", { text: p }); }))]) : null,
      el("p", { class: "fk-buttons no-print" }, [el("button", { type: "button", class: "btn", text: "Print / save as PDF", onclick: function () {
        printMode("results");
      } })])
    ]);
  }

  // ---- 4. Downloads -----------------------------------------------------------------------------------

  function needXlsx() {
    if (window.XLSX) return true;
    alert("The spreadsheet library did not load. Check your connection and reload the page.");
    return false;
  }

  function sheet(rows) {
    var ws = XLSX.utils.aoa_to_sheet(rows);
    rows.forEach(function (row, r) {
      row.forEach(function (v, c) {
        var addr = XLSX.utils.encode_cell({ r: r, c: c });
        if (v && typeof v === "object" && v.f) ws[addr] = typeof v.v === "number" ? { t: "n", v: v.v, f: v.f } : { t: "s", v: "", f: v.f };
        else if (v === "") delete ws[addr];
      });
    });
    return ws;
  }

  function saveBook(name, sheets) {
    var wb = XLSX.utils.book_new();
    sheets.forEach(function (s) { XLSX.utils.book_append_sheet(wb, sheet(s[1]), s[0]); });
    XLSX.writeFile(wb, name);
  }

  function bankRows() {
    var outs = outcomes();
    return F.questionBankRows(data.questions, mappingFor(outs), data.outcome_levels);
  }

  function renderDownloads() {
    fill("downloads", [el("div", { class: "fk-buttons" }, [
      el("button", { type: "button", class: "btn primary", text: "Download attainment spreadsheet", onclick: function () {
        if (!needXlsx()) return;
        var outs = outcomes();
        var res = F.attainment(students, outs, mappingFor(outs), totals, opts());
        var s = F.attainmentSheets(res, outs);
        saveBook("CO-attainment-" + data.short + ".xlsx", [["Y2HL", s.y2hl], ["Attainment", s.attainment]]);
      } }),
      el("button", { type: "button", class: "btn", text: "Download question bank", onclick: function () {
        if (!needXlsx()) return;
        saveBook("question-bank-" + data.short + ".xlsx", [["Questions", bankRows()]]);
      } }),
      el("button", { type: "button", class: "btn", text: "Print question bank", onclick: printBank })
    ]), el("p", { class: "muted", text: "The attainment spreadsheet has a sheet for your other assessments: enter each one's level (0–3) and weight, and Final attainment updates." })]);
  }

  function printBank() {
    var rows = bankRows(), groups = {};
    rows.slice(1).forEach(function (r) {
      var key = r[2] || "Not mapped to your outcomes";
      (groups[key] = groups[key] || []).push(r);
    });
    var holder = el("div", { class: "fk-bank-sheet" }, [el("h1", { text: "Question bank: " + data.course })]);
    Object.keys(groups).sort().forEach(function (key) {
      holder.appendChild(el("h2", { text: key }));
      holder.appendChild(el("ol", null, groups[key].map(function (r) {
        return el("li", null, [
          el("p", { text: r[6] }),
          r[7] ? el("p", { class: "muted", text: "Options: " + r[7] }) : null,
          el("p", { text: "Answer: " + r[8] }),
          el("p", { class: "muted", text: "Topic " + r[0] + " · " + r[1] + (r[3] ? " · " + r[3] : "") + " · " + r[4] })
        ]);
      })));
    });
    document.body.appendChild(holder);
    printMode("bank", function () { holder.remove(); });
  }

  function printMode(kind, done) {
    document.body.classList.add("fk-print-" + kind);
    var finish = function () {
      document.body.classList.remove("fk-print-" + kind);
      window.removeEventListener("afterprint", finish);
      if (done) done();
    };
    window.addEventListener("afterprint", finish);
    window.print();
  }

  function renderAll() {
    renderOutcomes();
    renderGrid();
    renderTargets();
    renderFiles();
    renderResults();
    renderDownloads();
  }

  renderAll();
})();
