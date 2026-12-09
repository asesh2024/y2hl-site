const test = require("node:test");
const assert = require("node:assert");
const { checkCode, appendCheck, verify } = require("../../static/js/marks-check.js");

test("checkCode is deterministic and 8 hex chars", () => {
  assert.strictEqual(checkCode("a"), checkCode("a"));
  assert.match(checkCode("a"), /^[0-9a-f]{8}$/);
  assert.notStrictEqual(checkCode("a"), checkCode("b"));
});

test("appendCheck then verify is ok", () => {
  assert.strictEqual(verify(appendCheck("Course,X\r\nName,A")), "ok");
});

test("edited body is detected", () => {
  const edited = appendCheck("Course,X\r\nName,A").replace("Name,A", "Name,B");
  assert.strictEqual(verify(edited), "edited");
});

test("no check row is none", () => {
  assert.strictEqual(verify("Course,X\r\nName,A"), "none");
});

test("BOM is ignored", () => {
  assert.strictEqual(verify("﻿" + appendCheck("Course,X")), "ok");
});

test("LF re-save is edited, not a crash", () => {
  const resaved = appendCheck("Course,X\r\nName,A").replace(/\r\n/g, "\n");
  assert.strictEqual(verify(resaved), "edited");
});
