const assert = require("node:assert/strict");
const { parseMacroSteps } = require("../public/macro-parser.js");

const keys = [
  ["C", "070006"],
  ["V", "070019"],
  ["Z", "07001d"],
  ["LEFT CTRL", "07e000"],
  ["LEFT SHIFT", "07e100"],
];

assert.deepEqual(parseMacroSteps("DOWN:Z, UP:Z, delay:100", keys), [
  { type: 0x81, value: 0x1d },
  { type: 0x01, value: 0x1d },
  { type: 0x0f, value: 100 },
]);
assert.deepEqual(parseMacroSteps("CTRL+C", [["LEFT CTRL", "07e000"], ["C", "070006"]]), [
  { type: 0x83, value: 0xe0 },
  { type: 0x81, value: 0x06 },
  { type: 0x01, value: 0x06 },
  { type: 0x03, value: 0xe0 },
]);
assert.throws(() => parseMacroSteps("ALT+Z", keys), /Paso no reconocido/);
assert.throws(() => parseMacroSteps("C+Z", keys), /Modificador no válido/);
console.log("macro parser tests passed");
