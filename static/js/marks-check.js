// A short check code on the marks CSV, so a teacher can see whether a file was edited after it was
// downloaded. The salt is public, so this only deters casual editing; it is not a security measure.
(function () {
  var SALT = "y2hl-marks-v1|";

  function checkCode(body) {
    var s = SALT + body, h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ("0000000" + h.toString(16)).slice(-8);
  }

  function appendCheck(csv) {
    return csv + "\r\nCheck," + checkCode(csv);
  }

  function verify(text) {
    text = String(text).replace(/^﻿/, "");
    var m = /(\r?\n)Check,([^\r\n]*)[\r\n]*$/.exec(text);
    if (!m) return "none";
    var body = text.slice(0, m.index);
    return checkCode(body) === m[2].trim() ? "ok" : "edited";
  }

  var api = { checkCode: checkCode, appendCheck: appendCheck, verify: verify };
  if (typeof window !== "undefined") window.Y2HLCheck = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
