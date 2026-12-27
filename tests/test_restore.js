const assert = require("node:assert/strict");
const { mappingChanges } = require("../public/restore.js");

assert.deepEqual(
  mappingChanges({ "04": "070004", "05": "070005" }, {
    "04": "070004",
    "05": "070006",
    "06": "000000",
  }),
  [["05", "070006"]]
);
assert.deepEqual(mappingChanges({}, {}), []);
console.log("restore tests passed");
