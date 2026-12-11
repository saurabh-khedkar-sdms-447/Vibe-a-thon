import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValidPhone, normalizePhone } from "./phone";

describe("isValidPhone", () => {
  it("accepts a 10-digit Indian mobile", () => {
    assert.equal(isValidPhone("9876543210"), true);
    assert.equal(isValidPhone("+91 98765 43210"), true);
    assert.equal(isValidPhone("91-98765-43210"), true);
  });

  it("rejects short, landline-like, and empty values", () => {
    assert.equal(isValidPhone("12345"), false);
    assert.equal(isValidPhone("0876543210"), false);
    assert.equal(isValidPhone("+91 0876543210"), false);
    assert.equal(isValidPhone(""), false);
  });
});

describe("normalizePhone", () => {
  it("stores every accepted format as the same 10 digits", () => {
    for (const input of ["9876511111", "98765 11111", "+91 98765 11111", "+919876511111", "91-98765-11111"]) {
      assert.equal(normalizePhone(input), "9876511111", input);
    }
  });
});
