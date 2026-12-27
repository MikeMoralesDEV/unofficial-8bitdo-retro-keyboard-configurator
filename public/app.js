/* WebHID client for the documented 8BitDo Retro keyboard profile protocol. */
const VID = 0x2dc8;
const PIDS = new Set([0x5200, 0x5201, 0x5209]);
const OUT_REPORT = 0x52;
const IN_REPORT = 0x54;
const HID_KEYS = [
  ["Esc", "070029"], ["Tab", "07002b"], ["Caps Lock", "070039"], ["Enter", "070028"],
  ["Backspace", "07002a"], ["Space", "07002c"], ["A", "070004"], ["B", "070005"],
  ["C", "070006"], ["D", "070007"], ["E", "070008"], ["F", "070009"], ["G", "07000a"],
  ["H", "07000b"], ["I", "07000c"], ["J", "07000d"], ["K", "07000e"], ["L", "07000f"],
  ["M", "070010"], ["N", "070011"], ["O", "070012"], ["P", "070013"], ["Q", "070014"],
  ["R", "070015"], ["S", "070016"], ["T", "070017"], ["U", "070018"], ["V", "070019"],
  ["W", "07001a"], ["X", "07001b"], ["Y", "07001c"], ["Z", "07001d"],
  ["F1", "07003a"], ["F2", "07003b"], ["F3", "07003c"], ["F4", "07003d"],
  ["F5", "07003e"], ["F6", "07003f"], ["F7", "070040"], ["F8", "070041"],
  ["F9", "070042"], ["F10", "070043"], ["F11", "070044"], ["F12", "070045"],
  ["Print Screen", "070046"], ["Scroll Lock", "070047"], ["Pause", "070048"],
  ["Insert", "070049"], ["Home", "07004a"], ["Page Up", "07004b"], ["Delete", "07004c"],
  ["End", "07004d"], ["Page Down", "07004e"], ["Right", "07004f"], ["Left", "070050"],
  ["Down", "070051"], ["Up", "070052"], ["Num Lock", "070053"], ["Mute", "0ce200"],
  ["Volume Up", "0ce900"], ["Volume Down", "0cea00"], ["Previous Song", "0cb600"],
  ["Next Song", "0cb500"], ["Play/Pause", "0ccd00"], ["Left Ctrl", "07e000"],
  ["Left Shift", "07e100"], ["Left Alt", "07e200"], ["Left Win", "07e300"],
  ["Right Ctrl", "07e400"], ["Right Shift", "07e500"], ["Right Alt", "07e600"],
  ["Right Win", "07e700"], ["Desactivar", "070000"]
];
const PHYSICAL = [["B / custom 1", "6c"], ["A / custom 2", "6d"]];
for (let i = 0x04; i <= 0x73; i++) PHYSICAL.push([`Matriz 0x${i.toString(16).padStart(2, "0")}`, i.toString(16).padStart(2, "0")]);

let device = null;
let pending = null;
let state = { profile: "", mappings: {}, macros: [] };
const $ = (id) => document.getElementById(id);
const log = (message) => { $("log").textContent = `${new Date().toLocaleTimeString()} ${message}\n` + $("log").textContent; };
const bytes = (values) => new Uint8Array([...values, ...Array(32 - values.length).fill(0)]);
const hex = (data) => [...data].map((n) => n.toString(16).padStart(2, "0")).join("");
const fromHex = (value) => Uint8Array.from((value.match(/.{1,2}/g) || []).map((x) => parseInt(x, 16)));
async function api(path, options = {}) {
  const response = await fetch(path, { headers: { "Content-Type": "application/json" }, ...options });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

function setNotice(message, error = false) {
  $("notice").textContent = message;
  $("notice").style.borderColor = error ? "#a63c4b" : "#46648a";
}

function waitForReport(timeout = 1500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending = null; reject(new Error("Tiempo de espera agotado esperando respuesta HID")); }, timeout);
    pending = (event) => { clearTimeout(timer); pending = null; resolve(new Uint8Array(event.data.buffer)); };
  });
}

async function command(payload, expected = null) {
  if (!device?.opened) throw new Error("El teclado no está conectado");
  const response = waitForReport();
  await device.sendReport(OUT_REPORT, bytes(payload));
  const data = await response;
  if (expected !== null && data[0] !== expected) throw new Error(`Respuesta inesperada: ${hex(data)}`);
  return data;
}

async function attention() {
  await command([0x76, 0xff]);
  await new Promise((r) => setTimeout(r, 5));
}

function decodeUtf16(data, offset = 4) {
  let text = "";
  for (let i = offset; i + 1 < data.length; i += 2) {
    if (data[i] === 0 && data[i + 1] === 0) break;
    text += String.fromCharCode((data[i] << 8) | data[i + 1]);
  }
  return text;
}

function hidName(usage) {
  const found = HID_KEYS.find(([, value]) => value.toLowerCase() === usage.toLowerCase());
  return found ? found[0] : `HID ${usage}`;
}

async function readProfile() {
  await attention();
  const response = await command([0x80]);
  state.profile = (response[2] === 0x10 || response[2] === 0x0a) ? decodeUtf16(response) : "";
  $("profile-name").textContent = state.profile || "(sin perfil activo)";
}

async function readMappings() {
  state.mappings = {};
  await attention();
  const list = [];
  let response = await command([0x81]);
  for (let guard = 0; guard < 16; guard++) {
    for (let i = 1; i + 1 < response.length; i += 2) {
      if (response[i] === 0 && response[i + 1] === 0) break;
      if (response[i + 1] === 0x07 || response[i + 1] === 0x01) list.push(response[i]);
    }
    if (response[response.length - 1] !== 0x01) break;
    response = await command([0x81]);
  }
  for (const key of [...new Set(list)]) {
    await attention();
    const mapping = await command([0x83, key]);
    const usage = hex(mapping.slice(3, 6));
    state.mappings[key.toString(16).padStart(2, "0")] = usage;
  }
  renderMappings();
}

function renderMappings() {
  $("mappings").innerHTML = "";
  const entries = Object.entries(state.mappings);
  if (!entries.length) { $("mappings").textContent = "No hay remapeos guardados."; return; }
  for (const [key, usage] of entries) {
    const item = document.createElement("div");
    item.className = "mapping-item";
    item.textContent = `0x${key} -> ${hidName(usage)} (${usage})`;
    $("mappings").appendChild(item);
  }
}

function parseMacroSteps(text) {
  const result = [];
  const names = Object.fromEntries(HID_KEYS.map(([name, usage]) => [name.toUpperCase(), parseInt(usage.slice(2, 4), 16)]));
  for (const raw of text.split(",").map((x) => x.trim()).filter(Boolean)) {
    const delay = raw.match(/^delay\s*:\s*(\d+)$/i);
    if (delay) { result.push({ type: 0x0f, value: Math.min(65535, Number(delay[1])) }); continue; }
    const direct = raw.match(/^(DOWN|UP)\s*:\s*(.+)$/i);
    const token = (direct ? direct[2] : raw).toUpperCase();
    const usage = names[token] ?? (token.match(/^0X([0-9A-F]{2})$/) ? parseInt(token.slice(2), 16) : null);
    if (usage === null) throw new Error(`Paso no reconocido: ${raw}`);
    const down = !direct || direct[1].toUpperCase() === "DOWN";
    const modifier = usage >= 0xe0 && usage <= 0xe7;
    result.push({ type: down ? (modifier ? 0x83 : 0x81) : (modifier ? 0x03 : 0x01), value: usage });
    if (!direct) result.push({ type: modifier ? 0x03 : 0x01, value: usage });
  }
  return result;
}

function encodeMacroSteps(steps) {
  const output = [];
  for (const step of steps) {
    output.push(step.type, step.value & 0xff, (step.value >> 8) & 0xff);
  }
  return output;
}

async function readMacros() {
  state.macros = [];
  await attention();
  const list = await command([0x82]);
  const slots = [];
  for (let i = 1; i < list.length; i++) if (list[i] && !slots.includes(i - 1)) slots.push(i - 1);
  for (const slot of slots.slice(0, 8)) {
    await attention(); const nameResponse = await command([0x84, slot]);
    await attention(); const valueResponse = await command([0x86, slot]);
    const steps = [];
    for (let i = 2; i + 2 < valueResponse.length; i += 3) {
      if (valueResponse[i] === 0) break;
      steps.push({ type: valueResponse[i], value: valueResponse[i + 1] | (valueResponse[i + 2] << 8) });
    }
    state.macros.push({ slot, name: decodeUtf16(nameResponse, 2), steps });
  }
  renderMacros();
}

function renderMacros() {
  $("macros").innerHTML = "";
  if (!state.macros.length) { $("macros").textContent = "No hay macros leídas."; return; }
  for (const macro of state.macros) {
    const item = document.createElement("div"); item.className = "macro-item";
    item.textContent = `#${macro.slot + 1} ${macro.name || "(sin nombre)"} - ${macro.steps.length} pasos`;
    $("macros").appendChild(item);
  }
}

async function remap(physical, usage) {
  await api("/api/remap", {
    method: "POST",
    body: JSON.stringify({ physical: physical.toString(16), usage })
  });
}

async function saveMacro(slot, key, name, steps, cycles) {
  await api("/api/macro", {
    method: "POST",
    body: JSON.stringify({ slot, key: `0x${key.toString(16)}`, name, steps, cycles })
  });
}

function fillSelects() {
  for (const [label, value] of PHYSICAL) $("physical-key").add(new Option(label, value));
  for (const [label, value] of HID_KEYS) $("target-key").add(new Option(label, value));
  for (let i = 0; i < 8; i++) $("macro-slot").add(new Option(`Ranura ${i + 1}`, i));
}

async function readAll() {
  setNotice("Leyendo configuración...");
  const remoteState = await api("/api/state");
  state = { ...state, ...remoteState };
  $("profile-name").textContent = state.profile || "(sin perfil activo)";
  renderMappings();
  renderMacros();
  state.readAt = Date.now();
  setNotice("Estado leído. Exporta una copia antes de escribir.");
  log(`Perfil "${state.profile}", ${Object.keys(state.mappings).length} remapeos, ${state.macros.length} macros.`);
}

function backup() {
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), ...state }, null, 2)], { type: "application/json" });
  const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "8bitdo-backup.json"; link.click();
}

async function connect() {
  device = await api("/api/connect", { method: "POST", body: "{}" });
  $("device-name").textContent = device.productName || "8BitDo";
  $("device-id").textContent = `0x${VID.toString(16)} / 0x${device.productId.toString(16)}`;
  $("device-card").classList.remove("hidden"); $("workspace").classList.remove("hidden");
  $("connect").disabled = true; $("disconnect").disabled = false;
  $("device-reports").textContent = "HID nativo / página 0x8c";
  await readAll();
}

$("connect").onclick = () => connect().catch((e) => {
  setNotice(e.message, true); log(`ERROR: ${e.message}`);
});
$("disconnect").onclick = async () => { await api("/api/disconnect", { method: "POST", body: "{}" }); device = null; $("connect").disabled = false; $("disconnect").disabled = true; $("device-card").classList.add("hidden"); $("workspace").classList.add("hidden"); };
$("refresh").onclick = () => readAll().catch((e) => { setNotice(e.message, true); log(`ERROR: ${e.message}`); });
$("backup").onclick = backup;
$("target-key").onchange = () => $("target-usage").value = $("target-key").value;
$("apply-remap").onclick = async () => {
  try {
    if (!state.readAt) throw new Error("Lee el estado antes de escribir.");
    const physical = parseInt($("physical-key").value, 16);
    const usage = $("target-usage").value.replace(/\s/g, "").toLowerCase();
    if (!/^[0-9a-f]{6}$/.test(usage)) throw new Error("El uso HID debe tener 6 caracteres hexadecimales.");
    await remap(physical, usage); await readAll(); log(`Remapeo aplicado a 0x${physical.toString(16)}.`);
  } catch (e) { setNotice(e.message, true); log(`ERROR: ${e.message}`); }
};
$("reset-key").onclick = () => {
  const defaults = { "6c": "07e700", "6d": "070065" };
  const physical = $("physical-key").value;
  $("target-usage").value = defaults[physical] || "";
  if (!$("target-usage").value) {
    setNotice("No hay un valor original documentado para esta matriz; usa un uso HID explícito.", true);
    return;
  }
  $("apply-remap").click();
};
$("disable-key").onclick = () => { $("target-usage").value = "070000"; $("apply-remap").click(); };
$("save-macro").onclick = async () => {
  try {
    if (!state.readAt) throw new Error("Lee el estado antes de escribir.");
    const steps = parseMacroSteps($("macro-steps").value);
    await saveMacro(Number($("macro-slot").value), parseInt($("macro-key").value, 16), $("macro-name").value, steps, Number($("macro-cycles").value));
    await readAll(); log("Macro guardada en el perfil.");
  } catch (e) { setNotice(e.message, true); log(`ERROR: ${e.message}`); }
};
$("clear-macro").onclick = async () => {
  try { await saveMacro(Number($("macro-slot").value), parseInt($("macro-key").value, 16), "", [], 1); await readAll(); log("Ranura de macro limpiada."); }
  catch (e) { setNotice(e.message, true); log(`ERROR: ${e.message}`); }
};
$("restore").onchange = async (event) => {
  try {
    const imported = JSON.parse(await event.target.files[0].text());
    if (!imported.mappings && !imported.macros) throw new Error("JSON no válido.");
    log("Copia cargada en memoria. La restauración física requiere aplicar cada entrada explícitamente.");
    if (imported.mappings) state.mappings = imported.mappings;
    renderMappings();
  } catch (e) { setNotice(e.message, true); log(`ERROR: ${e.message}`); }
};
fillSelects();
