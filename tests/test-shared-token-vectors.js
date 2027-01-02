#!/usr/bin/env node
"use strict";

// Runs the cross-engine token-accounting vectors against the browser engine's `web` expectations.
// The identical file lives at conformance/vectors/token-accounting-vectors.json in roy-tong/Verovo
// and drives the CLI expectations there (byte-identity guarded in CI).

var assert = require("assert");
var crypto = require("crypto");
var fs = require("fs");
var path = require("path");

var rootDir = path.resolve(__dirname, "..");
var vectorPath = path.join(rootDir, "tests/vectors/token-accounting-vectors.json");
var raw = fs.readFileSync(vectorPath);
var sha256 = crypto.createHash("sha256").update(raw).digest("hex");
assert.strictEqual(sha256, "2d2333b916137bd11a28455b7cc75acf810358b71021ffa57ee7fcd023b7fde5",
  "shared vector file sha256 must match the canonical cross-repo vector set");

require(path.join(rootDir, "assets/bill-checkup.js"));
var engine = globalThis.VerovoBillCheckup;
assert(engine, "engine attached to globalThis.VerovoBillCheckup");

var doc = JSON.parse(raw.toString("utf8"));
assert(Array.isArray(doc.vectors) && doc.vectors.length > 0, "vectors array present");

doc.vectors.forEach(function (vec) {
  assert(vec.web && typeof vec.web === "object", vec.id + " has web expectations");
  var stats = engine.analyzeLogs([vec.input]);
  Object.keys(vec.web).forEach(function (key) {
    var expected = vec.web[key];
    if (key === "costUsd") {
      assert(Math.abs(stats.reconciledCostUsd - expected) < 1e-9,
        vec.id + " costUsd: got " + stats.reconciledCostUsd + ", expected " + expected + " (tol 1e-9)");
      return;
    }
    assert(Object.prototype.hasOwnProperty.call(stats, key), vec.id + " stats exposes key " + key);
    assert.strictEqual(stats[key], expected,
      vec.id + " " + key + ": got " + JSON.stringify(stats[key]) + ", expected " + JSON.stringify(expected));
  });
  console.log("ok - " + vec.id + " (" + Object.keys(vec.web).length + " fields)");
});

console.log("\nAll " + doc.vectors.length + " shared token-accounting vectors passed against web expectations (sha256 " + sha256 + ").");
