// Short quizzes on notes pages: each question is marked as soon as the reader taps an answer.
(function () {
  function count(path, title) {
    if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: path, title: title, event: true });
  }

  document.querySelectorAll(".mini-quiz").forEach(function (quiz) {
    var name = quiz.dataset.name;
    var slug = location.pathname.replace(/\W+/g, "");
    var questions = [].slice.call(quiz.querySelectorAll(".quiz-q"));
    var result = quiz.querySelector(".mini-result");
    var answered = 0, right = 0, started = false;

    function finish() {
      var total = questions.length;
      result.querySelector(".quiz-score b").textContent = right + " / " + total;
      result.querySelector(".mini-message").textContent =
        right === total ? "Perfect. You're ready for these questions."
          : right >= total - 2 ? "Good. Read the explanations for the ones you missed."
            : "Not yet, and that's fine. Go through the notes again, then try once more.";
      var link = quiz.dataset.share + "?utm_source=whatsapp&utm_medium=share&utm_campaign=quiz-" + slug + "#quiz";
      result.querySelector(".mini-share").href = "https://wa.me/?text=" +
        encodeURIComponent("I scored " + right + "/" + total + " in the " + name + ". Can you beat me? " + link);
      result.hidden = false;
      result.scrollIntoView({ behavior: "smooth", block: "nearest" });
      count("quiz-" + slug + "-finished", "Finished the " + name);
    }

    questions.forEach(function (q) {
      var options = [].slice.call(q.querySelectorAll(".quiz-opt"));
      var answer = +q.dataset.answer;
      options.forEach(function (option, i) {
        option.addEventListener("click", function () {
          if (!started) { started = true; count("quiz-" + slug + "-started", "Started the " + name); }
          var ok = i === answer;
          q.classList.add(ok ? "is-right" : "is-wrong");
          options[answer].classList.add("is-answer");
          if (!ok) option.classList.add("is-chosen-wrong");
          options.forEach(function (o) { o.disabled = true; });
          q.querySelector(".mini-verdict").textContent = ok ? "✓ Correct." : "✗ Not quite.";
          answered += 1;
          if (ok) right += 1;
          if (answered === questions.length) finish();
        });
      });
    });

    quiz.querySelector(".mini-share").addEventListener("click", function () { count("quiz-" + slug + "-shared", "Shared the " + name); });
    quiz.querySelector(".mini-again").addEventListener("click", function () {
      answered = right = 0;
      result.hidden = true;
      questions.forEach(function (q) {
        q.classList.remove("is-right", "is-wrong");
        q.querySelector(".mini-verdict").textContent = "";
        q.querySelectorAll(".quiz-opt").forEach(function (o) { o.disabled = false; o.classList.remove("is-answer", "is-chosen-wrong"); });
      });
      quiz.scrollIntoView({ behavior: "smooth" });
    });
  });
})();
