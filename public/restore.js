function mappingChanges(current, target) {
  return Object.entries(target || {})
    .map(([physical, usage]) => [physical.toLowerCase(), usage.toLowerCase()])
    .filter(([physical, usage]) => (current[physical] || "000000") !== usage);
}

if (typeof module !== "undefined") module.exports = { mappingChanges };
