// "Read in your language": drives Google's in-page translator from our own picker.
// Nothing is requested from Google until a reader picks a language.
(function () {
  var box = document.querySelector(".translate");
  if (!box) return;
  var picker = box.querySelector("select");
  var note = box.querySelector(".translate-note");
  var codes = [].map.call(picker.options, function (o) { return o.value; }).filter(function (c) { return c !== "en"; });
  var loading = false;
  var turn = 0;   // a newer choice cancels the wait for an older one
  box.hidden = false;
  picker.value = "en";   // browsers may restore the old choice on reload, but the page is in English again

  function load() {
    if (loading) return;
    loading = true;
    window.y2hlTranslateReady = function () {
      new window.google.translate.TranslateElement(
        { pageLanguage: "en", includedLanguages: codes.join(","), autoDisplay: false }, "google-translate-host");
    };
    var s = document.createElement("script");
    s.src = "https://translate.google.com/translate_a/element.js?cb=y2hlTranslateReady";
    s.onerror = function () { loading = false; };
    document.head.appendChild(s);
  }

  function translated() { return /\btranslated-(ltr|rtl)\b/.test(document.documentElement.className); }

  function translateTo(code, name) {
    var mine = ++turn;
    var tries = 0;
    note.textContent = "Translating…";
    load();
    (function step() {
      if (mine !== turn) return;
      var google = document.querySelector(".goog-te-combo");
      var ready = google && [].some.call(google.options, function (o) { return o.value === code; });
      if (ready && google.value === code && translated()) {
        note.textContent = "Translated by Google into " + name + ", so some wording may be wrong. The code stays in English.";
        return;
      }
      if (ready && tries % 4 === 0) {   // the first request is sometimes ignored while Google's script settles
        google.value = code;
        google.dispatchEvent(new Event("change"));
      }
      if (++tries > 40) {
        note.textContent = "The translation didn't load. Check your connection, then pick the language again.";
        picker.value = "en";
        return;
      }
      setTimeout(step, 400);
    })();
  }

  function backToEnglish() {
    turn++;
    var host = location.hostname;
    ["", "; domain=" + host, "; domain=." + host, "; domain=." + host.replace(/^www\./, "")].forEach(function (d) {
      document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/" + d;
    });
    if (translated()) location.reload(); else note.textContent = "";
  }

  picker.addEventListener("change", function () {
    if (picker.value === "en") return backToEnglish();
    var name = picker.options[picker.selectedIndex].text.replace(/^.*\((.*)\)$/, "$1");
    if (window.goatcounter && window.goatcounter.count) {
      window.goatcounter.count({ path: "translate-" + picker.value, title: "Translated to " + name, event: true });
    }
    translateTo(picker.value, name);
  });
})();
