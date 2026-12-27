function parseMacroSteps(text, hidKeys) {
  const result = [];
  const names = Object.fromEntries(hidKeys.map(([name, usage]) => [name.toUpperCase(), usage]));
  const aliases = {
    CTRL: "LEFT CTRL",
    CONTROL: "LEFT CTRL",
    SHIFT: "LEFT SHIFT",
    ALT: "LEFT ALT",
    WIN: "LEFT WIN",
    META: "LEFT WIN",
  };
  const resolve = (token) => {
    const normalized = token.trim().toUpperCase();
    const name = aliases[normalized] || normalized;
    const usage = names[name];
    if (usage) {
      const bytes = Uint8Array.from((usage.match(/.{1,2}/g) || []).map((part) => parseInt(part, 16)));
      const code = bytes[0] === 0x07 && bytes[1] === 0 ? bytes[2] : bytes[1];
      return { code, modifier: code >= 0xe0 && code <= 0xe7 };
    }
    const direct = normalized.match(/^0X([0-9A-F]{2})$/);
    if (direct) {
      const code = parseInt(direct[1], 16);
      return { code, modifier: code >= 0xe0 && code <= 0xe7 };
    }
    throw new Error(`Paso no reconocido: ${token}`);
  };
  const append = (item, down) => {
    result.push({
      type: down
        ? (item.modifier ? 0x83 : 0x81)
        : (item.modifier ? 0x03 : 0x01),
      value: item.code,
    });
  };

  for (const raw of text.split(",").map((item) => item.trim()).filter(Boolean)) {
    const delay = raw.match(/^delay\s*:\s*(\d+)$/i);
    if (delay) {
      result.push({ type: 0x0f, value: Math.min(65535, Number(delay[1])) });
      continue;
    }
    const direct = raw.match(/^(DOWN|UP)\s*:\s*(.+)$/i);
    if (direct) {
      append(resolve(direct[2]), direct[1].toUpperCase() === "DOWN");
      continue;
    }
    const parts = raw.split("+").map((part) => resolve(part));
    if (parts.length > 1) {
      const modifiers = parts.slice(0, -1);
      if (modifiers.some((item) => !item.modifier)) throw new Error(`Modificador no válido: ${raw}`);
      modifiers.forEach((item) => append(item, true));
      append(parts[parts.length - 1], true);
      append(parts[parts.length - 1], false);
      modifiers.reverse().forEach((item) => append(item, false));
    } else {
      append(parts[0], true);
      append(parts[0], false);
    }
  }
  return result;
}

if (typeof module !== "undefined") module.exports = { parseMacroSteps };
