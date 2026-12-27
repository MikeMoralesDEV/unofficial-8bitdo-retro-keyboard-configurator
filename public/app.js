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
const PHYSICAL_NAMES = {
  0x04: "A", 0x05: "B", 0x06: "C", 0x07: "D", 0x08: "E", 0x09: "F",
  0x0a: "G", 0x0b: "H", 0x0c: "I", 0x0d: "J", 0x0e: "K", 0x0f: "L",
  0x10: "M", 0x11: "N", 0x12: "O", 0x13: "P", 0x14: "Q", 0x15: "R",
  0x16: "S", 0x17: "T", 0x18: "U", 0x19: "V", 0x1a: "W", 0x1b: "X",
  0x1c: "Y", 0x1d: "Z",
  0x1e: "1", 0x1f: "2", 0x20: "3", 0x21: "4", 0x22: "5", 0x23: "6",
  0x24: "7", 0x25: "8", 0x26: "9", 0x27: "0",
  0x28: "Enter", 0x29: "Esc", 0x2a: "Backspace", 0x2b: "Tab", 0x2c: "Space",
  0x2d: "-", 0x2e: "=", 0x2f: "[", 0x30: "]", 0x31: "\\", 0x32: "Non-US #",
  0x33: ";", 0x34: "'", 0x35: "`", 0x36: ",", 0x37: ".", 0x38: "/",
  0x39: "Bloq Mayús", 0x3a: "F1", 0x3b: "F2", 0x3c: "F3", 0x3d: "F4",
  0x3e: "F5", 0x3f: "F6", 0x40: "F7", 0x41: "F8", 0x42: "F9", 0x43: "F10",
  0x44: "F11", 0x45: "F12", 0x46: "Print Screen", 0x47: "Scroll Lock",
  0x48: "Pause", 0x49: "Insert", 0x4a: "Home", 0x4b: "Page Up",
  0x4c: "Delete", 0x4d: "End", 0x4e: "Page Down", 0x4f: "Flecha derecha",
  0x50: "Flecha izquierda", 0x51: "Flecha abajo", 0x52: "Flecha arriba",
  0x53: "Num Lock", 0x54: "Numpad /", 0x55: "Numpad *", 0x56: "Numpad -",
  0x57: "Numpad +", 0x58: "Numpad Enter", 0x59: "Numpad 1", 0x5a: "Numpad 2",
  0x5b: "Numpad 3", 0x5c: "Numpad 4", 0x5d: "Numpad 5", 0x5e: "Numpad 6",
  0x5f: "Numpad 7", 0x60: "Numpad 8", 0x61: "Numpad 9", 0x62: "Numpad 0",
  0x63: "Numpad .", 0x64: "Non-US \\", 0x65: "Application", 0x66: "Power",
  0x67: "Numpad =", 0x68: "F13", 0x69: "F14", 0x6a: "F15", 0x6b: "F16"
};
const PHYSICAL = [
  ["B / custom 2", "6c"],
  ["A / custom 1", "6d"]
];
for (let i = 0x04; i <= 0x73; i++) {
  if (i === 0x6c || i === 0x6d) continue;
  const code = i.toString(16).padStart(2, "0");
  PHYSICAL.push([PHYSICAL_NAMES[i] ? `${PHYSICAL_NAMES[i]} (0x${code})` : `Especial sin confirmar (0x${code})`, code]);
}

let device = null;
let pending = null;
let state = { profile: "", mappings: {}, macros: [] };
let loadedProfile = null;
let currentLanguage = "es";
const $ = (id) => document.getElementById(id);
const log = (message) => { $("log").textContent = `${new Date().toLocaleTimeString()} ${message}\n` + $("log").textContent; };
const TRANSLATIONS = {
  es: {
    title: "Configurador no oficial de 8BitDo Retro Keyboard",
    subtitle: "Configurador local para Retro Mechanical Keyboard 87",
    language: "Idioma", device: "Dispositivo:", vidPid: "VID/PID:", reports: "Informes salida:", profile: "Perfil:",
    connect: "Conectar teclado", disconnect: "Desconectar",
    initialNotice: "Conecta el teclado por USB con el interruptor inalámbrico en OFF.",
    readState: "Leer estado", diagnostics: "Diagnóstico", diagnosticsTitle: "Diagnóstico",
    exportJson: "Exportar JSON", loadJson: "Cargar copia JSON", mappingsTitle: "Remapeos del perfil",
    customKeys: "Las dos teclas custom del teclado 87 son B = <code>0x6c</code> y A = <code>0x6d</code>.",
    physicalKey: "Tecla física", destination: "Destino", hidUsage: "Uso HID hexadecimal",
    applyRemap: "Aplicar remapeo", restoreLoaded: "Restaurar copia cargada", disableKey: "Desactivar tecla",
    macrosTitle: "Macros del perfil", macroFormat: "Formato: <code>CTRL+C, delay:100, CTRL+V</code>. Para repetir una tecla usa <code>DOWN:Z, UP:Z</code>.",
    slot: "Ranura", triggerKey: "Tecla que dispara", name: "Nombre", repetitions: "Repeticiones (0 = infinito)",
    steps: "PASOS", character: "CARÁCTER", configureStep: "Configurar paso", key: "Tecla", seconds: "Segundos", add: "Añadir",
    advancedEditing: "Edición manual avanzada", advancedExamples: "Ejemplos: <code>CTRL+C, delay:100, CTRL+V</code> o <code>DOWN:Z, UP:Z</code>.",
    stepsPlaceholder: "Añade pasos arriba o escribe la secuencia manualmente",
    saveMacro: "Guardar macro", clearSlot: "Borrar ranura",
    logTitle: "Registro", restoreTitle: "Restaurar perfil", noMappings: "No hay remapeos guardados.",
    noMacros: "No hay macros cargadas en esta sesión.", reading: "Leyendo configuración...",
    stateRead: "Estado leído. Exporta una copia antes de escribir.",
    mustRead: "Lee el estado antes de escribir.", invalidUsage: "El uso HID debe tener 6 caracteres hexadecimales.",
    delayError: "El retardo debe ser un número de segundos igual o mayor que cero.",
    loaded: "Copia cargada. Puedes restaurar sus asignaciones con el botón correspondiente.",
    restoreSame: "El teclado ya coincide con la copia cargada.", restored: "Perfil restaurado desde la copia cargada.",
    macroSaved: "Macro guardada. Activa el modo macro con el botón del corazón en la parte superior del teclado.",
    macroCleared: "Ranura de macro limpiada y verificada mediante una nueva lectura.",
    clearConfirm: "¿Borrar la macro seleccionada? Esta acción no se puede deshacer automáticamente.",
    noActiveProfile: "(sin perfil activo)", loadFirst: "Carga primero una copia JSON.",
    macroSavedLog: "Macro guardada en el perfil. Activa el modo macro con el botón del corazón.",
    keyboardTitle: "Teclado interactivo", keyboardHelp: "Selecciona una tecla para remapearla o asignarle una macro.",
    keyboardLayout: "Distribución", legendMapped: "Remapeada", legendMacro: "Con macro", legendDisabled: "Desactivada",
    selectedKey: "Tecla seleccionada", selectKeyHint: "Haz clic en una tecla para seleccionarla.",
    restoreMessage: "Esta acción sobrescribirá todas las asignaciones actuales del perfil. Se descargará una copia de seguridad antes de continuar. Las macros no se modificarán.",
    cancel: "Cancelar", restoreProfile: "Restaurar perfil"
  },
  en: {
    title: "Unofficial 8BitDo Retro Keyboard Configurator",
    subtitle: "Local configurator for Retro Mechanical Keyboard 87",
    language: "Language", device: "Device:", vidPid: "VID/PID:", reports: "Output reports:", profile: "Profile:",
    connect: "Connect keyboard", disconnect: "Disconnect",
    initialNotice: "Connect the keyboard by USB with the wireless switch OFF.",
    readState: "Read state", diagnostics: "Diagnostics", diagnosticsTitle: "Diagnostics",
    exportJson: "Export JSON", loadJson: "Load JSON backup", mappingsTitle: "Profile remappings",
    customKeys: "The Retro Keyboard 87 custom keys are B = <code>0x6c</code> and A = <code>0x6d</code>.",
    physicalKey: "Physical key", destination: "Destination", hidUsage: "HID usage hexadecimal",
    applyRemap: "Apply remapping", restoreLoaded: "Restore loaded copy", disableKey: "Disable key",
    macrosTitle: "Profile macros", macroFormat: "Format: <code>CTRL+C, delay:100, CTRL+V</code>. To repeat a key use <code>DOWN:Z, UP:Z</code>.",
    slot: "Slot", triggerKey: "Trigger key", name: "Name", repetitions: "Repetitions (0 = infinite)",
    steps: "STEPS", character: "CHARACTER", configureStep: "Configure step", key: "Key", seconds: "Seconds", add: "Add",
    advancedEditing: "Advanced manual editing", advancedExamples: "Examples: <code>CTRL+C, delay:100, CTRL+V</code> or <code>DOWN:Z, UP:Z</code>.",
    stepsPlaceholder: "Add steps above or type the sequence manually",
    saveMacro: "Save macro", clearSlot: "Clear slot",
    logTitle: "Log", restoreTitle: "Restore profile", noMappings: "No saved remappings.",
    noMacros: "No macros loaded in this session.", reading: "Reading configuration...",
    stateRead: "State read. Export a copy before writing.",
    mustRead: "Read the state before writing.", invalidUsage: "The HID usage must contain 6 hexadecimal characters.",
    delayError: "The delay must be a number of seconds greater than or equal to zero.",
    loaded: "Copy loaded. You can restore its assignments with the corresponding button.",
    restoreSame: "The keyboard already matches the loaded copy.", restored: "Profile restored from the loaded copy.",
    macroSaved: "Macro saved. Activate macro mode with the heart button on top of the keyboard.",
    macroCleared: "Macro slot cleared and checked with a new read.",
    clearConfirm: "Delete the selected macro? This action cannot be undone automatically.",
    noActiveProfile: "(no active profile)", loadFirst: "Load a JSON copy first.",
    macroSavedLog: "Macro saved to the profile. Activate macro mode with the heart button.",
    keyboardTitle: "Interactive keyboard", keyboardHelp: "Select a key to remap it or assign a macro.",
    keyboardLayout: "Layout", legendMapped: "Remapped", legendMacro: "With macro", legendDisabled: "Disabled",
    selectedKey: "Selected key", selectKeyHint: "Click a key to select it.",
    restoreMessage: "This will overwrite all current profile assignments. A backup will be downloaded before continuing. Macros will not be changed.",
    cancel: "Cancel", restoreProfile: "Restore profile"
  }
};
function applyLanguage(language) {
  const selected = TRANSLATIONS[language] ? language : "es";
  currentLanguage = selected;
  document.documentElement.lang = selected;
  $("language").value = selected;
  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = TRANSLATIONS[selected][element.dataset.i18n];
  }
  for (const element of document.querySelectorAll("[data-i18n-html]")) {
    element.innerHTML = TRANSLATIONS[selected][element.dataset.i18nHtml];
  }
  for (const element of document.querySelectorAll("[data-i18n-placeholder]")) {
    element.placeholder = TRANSLATIONS[selected][element.dataset.i18nPlaceholder];
  }
  localStorage.setItem("configurator-language", selected);
}
function t(key) {
  return TRANSLATIONS[currentLanguage][key] || TRANSLATIONS.es[key] || key;
}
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
  $("profile-name").textContent = state.profile || t("noActiveProfile");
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
  if (!entries.length) { $("mappings").textContent = t("noMappings"); return; }
  for (const [key, usage] of entries) {
    const item = document.createElement("div");
    item.className = "mapping-item";
    item.textContent = `0x${key} -> ${hidName(usage)} (${usage})`;
    $("mappings").appendChild(item);
  }
  renderVisualKeyboard();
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
  if (!state.macros.length) { $("macros").textContent = t("noMacros"); return; }
  for (const macro of state.macros) {
    const item = document.createElement("div"); item.className = "macro-item";
    const trigger = macro.key === undefined ? "" : ` · 0x${macro.key.toString(16)}`;
    item.textContent = `#${macro.slot + 1} ${macro.name || "(sin nombre)"}${trigger} - ${macro.steps.length} pasos`;
    $("macros").appendChild(item);
  }
  renderVisualKeyboard();
}

const IMAGE_KEY_ZONES = [
  ["Esc", "29", 3.5, 25.8, 5.2, 8.4], ["F1", "3a", 13.8, 26.0, 4.5, 8.2], ["F2", "3b", 18.6, 26.0, 4.5, 8.2],
  ["F3", "3c", 23.3, 26.0, 4.5, 8.2], ["F4", "3d", 28.0, 26.0, 4.5, 8.2], ["F5", "3e", 36.9, 26.0, 4.5, 8.2],
  ["F6", "3f", 41.6, 26.0, 4.5, 8.2], ["F7", "40", 46.2, 26.0, 4.5, 8.2], ["F8", "41", 50.9, 26.0, 4.5, 8.2],
  ["F9", "42", 61.0, 26.0, 4.5, 8.2], ["F10", "43", 65.7, 26.0, 4.5, 8.2], ["F11", "44", 70.3, 26.0, 4.5, 8.2],
  ["F12", "45", 75.0, 26.0, 4.5, 8.2], ["PrtSc", "46", 81.0, 26.0, 5.1, 8.2], ["ScrLk", "47", 87.0, 26.0, 5.1, 8.2],
  ["Pause", "48", 93.0, 26.0, 5.1, 8.2],
  ["`", "35", 3.5, 38.0, 4.7, 8.1], ["1", "1e", 8.3, 38.0, 4.7, 8.1], ["2", "1f", 13.1, 38.0, 4.7, 8.1],
  ["3", "20", 17.9, 38.0, 4.7, 8.1], ["4", "21", 22.7, 38.0, 4.7, 8.1], ["5", "22", 27.5, 38.0, 4.7, 8.1],
  ["6", "23", 32.3, 38.0, 4.7, 8.1], ["7", "24", 37.1, 38.0, 4.7, 8.1], ["8", "25", 41.9, 38.0, 4.7, 8.1],
  ["9", "26", 46.7, 38.0, 4.7, 8.1], ["0", "27", 51.5, 38.0, 4.7, 8.1], ["-", "2d", 56.3, 38.0, 4.7, 8.1],
  ["=", "2e", 61.1, 38.0, 4.7, 8.1], ["Backspace", "2a", 66.0, 38.0, 13.0, 8.1],
  ["Tab", "2b", 3.5, 48.4, 7.4, 8.1], ["Q", "14", 11.1, 48.4, 4.7, 8.1], ["W", "1a", 15.9, 48.4, 4.7, 8.1],
  ["E", "08", 20.7, 48.4, 4.7, 8.1], ["R", "15", 25.5, 48.4, 4.7, 8.1], ["T", "17", 30.3, 48.4, 4.7, 8.1],
  ["Y", "1c", 35.1, 48.4, 4.7, 8.1], ["U", "18", 39.9, 48.4, 4.7, 8.1], ["I", "0c", 44.7, 48.4, 4.7, 8.1],
  ["O", "12", 49.5, 48.4, 4.7, 8.1], ["P", "13", 54.3, 48.4, 4.7, 8.1], ["[", "2f", 59.1, 48.4, 4.7, 8.1],
  ["]", "30", 63.9, 48.4, 4.7, 8.1], ["\\", "31", 68.7, 48.4, 9.2, 8.1],
  ["Caps", "39", 3.5, 58.8, 9.8, 8.1], ["A", "04", 13.5, 58.8, 4.7, 8.1], ["S", "16", 18.3, 58.8, 4.7, 8.1],
  ["D", "07", 23.1, 58.8, 4.7, 8.1], ["F", "09", 27.9, 58.8, 4.7, 8.1], ["G", "0a", 32.7, 58.8, 4.7, 8.1],
  ["H", "0b", 37.5, 58.8, 4.7, 8.1], ["J", "0d", 42.3, 58.8, 4.7, 8.1], ["K", "0e", 47.1, 58.8, 4.7, 8.1],
  ["L", "0f", 51.9, 58.8, 4.7, 8.1], ["Ñ", "31", 56.7, 58.8, 4.7, 8.1], [";", "33", 61.5, 58.8, 4.7, 8.1],
  ["'", "34", 66.3, 58.8, 4.7, 8.1], ["Enter", "28", 71.2, 58.8, 13.8, 8.1],
  ["Shift", "e1", 3.5, 69.2, 13.2, 8.1], ["Z", "1d", 16.9, 69.2, 4.7, 8.1], ["X", "1b", 21.7, 69.2, 4.7, 8.1],
  ["C", "06", 26.5, 69.2, 4.7, 8.1], ["V", "19", 31.3, 69.2, 4.7, 8.1], ["B", "05", 36.1, 69.2, 4.7, 8.1],
  ["N", "11", 40.9, 69.2, 4.7, 8.1], ["M", "10", 45.7, 69.2, 4.7, 8.1], [",", "36", 50.5, 69.2, 4.7, 8.1],
  [".", "37", 55.3, 69.2, 4.7, 8.1], ["/", "38", 60.1, 69.2, 4.7, 8.1], ["Shift", "e5", 64.9, 69.2, 18.0, 8.1],
  ["Ctrl", "e0", 3.5, 79.6, 6.2, 8.1], ["Win", "e3", 10.3, 79.6, 5.3, 8.1], ["Alt", "e2", 16.2, 79.6, 5.5, 8.1],
  ["Space", "2c", 22.2, 79.6, 31.4, 8.1], ["Alt", "e6", 54.9, 79.6, 5.2, 8.1],
  ["B", "6c", 60.7, 79.6, 5.6, 8.1], ["A", "6d", 66.9, 79.6, 5.6, 8.1], ["Ctrl", "e4", 73.4, 79.6, 5.5, 8.1],
  ["←", "50", 80.0, 79.6, 5.5, 8.1], ["↓", "51", 86.0, 79.6, 5.5, 8.1], ["→", "4f", 92.0, 79.6, 5.5, 8.1],
  ["↑", "52", 86.0, 66.0, 5.5, 8.1]
];
let selectedPhysicalKey = null;
function visualKeyStatus(key) {
  const mapping = state.mappings[key];
  const macro = state.macros.some((item) => item.key === parseInt(key, 16));
  if (mapping === "070000") return "disabled";
  if (macro) return "macro";
  if (mapping) return "mapped";
  return "";
}
function selectVisualKey(key) {
  selectedPhysicalKey = key;
  $("physical-key").value = key;
  $("macro-key").value = key;
  const label = PHYSICAL.find(([, value]) => value === key)?.[0] || `0x${key}`;
  $("keyboard-status").textContent = `${t("selectedKey")}: ${label} (0x${key})`;
  document.querySelectorAll(".keyboard-hotspot.selected").forEach((item) => item.classList.remove("selected"));
  document.querySelector(`.keyboard-hotspot[data-key="${key}"]`)?.classList.add("selected");
}
function renderVisualKeyboard() {
  const root = $("visual-keyboard");
  if (!root) return;
  const hotspots = root.querySelector(".keyboard-hotspots");
  hotspots.innerHTML = "";
  for (const [label, key, left, top, width, height] of IMAGE_KEY_ZONES) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `keyboard-hotspot ${key === "6c" || key === "6d" ? "custom-key" : ""} ${visualKeyStatus(key)}`.trim();
    button.dataset.key = key;
    button.setAttribute("aria-label", `${label} · 0x${key}`);
    button.title = `${label} · 0x${key}`;
    button.style.left = `${left}%`;
    button.style.top = `${top}%`;
    button.style.width = `${width}%`;
    button.style.height = `${height}%`;
    button.onclick = () => selectVisualKey(key);
    hotspots.appendChild(button);
  }
  if (selectedPhysicalKey) selectVisualKey(selectedPhysicalKey);
}

function renderMacroStepList() {
  const list = $("macro-step-list");
  list.innerHTML = "";
  const steps = $("macro-steps").value.split(",").map((step) => step.trim()).filter(Boolean);
  for (const step of steps) {
    const item = document.createElement("span");
    item.className = "macro-step";
    item.textContent = step;
    list.appendChild(item);
  }
}

async function remap(physical, usage) {
  return api("/api/remap", {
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
  for (const [label, value] of PHYSICAL) $("macro-key").add(new Option(label, value));
  $("macro-key").value = "6c";
  for (const [label, value] of HID_KEYS) $("target-key").add(new Option(label, value));
  for (const [label] of HID_KEYS.filter(([label]) => label !== "Desactivar")) {
    $("macro-step-key").add(new Option(label, label));
  }
  for (let i = 0; i < 8; i++) $("macro-slot").add(new Option(`Ranura ${i + 1}`, i));
}

async function readAll() {
  setNotice(t("reading"));
  const remoteState = await api("/api/state");
  state = { ...state, profile: remoteState.profile, mappings: remoteState.mappings };
  $("profile-name").textContent = state.profile || t("noActiveProfile");
  renderMappings();
  renderMacros();
  state.readAt = Date.now();
  setNotice(t("stateRead"));
  log(`Perfil "${state.profile}", ${Object.keys(state.mappings).length} remapeos, ${state.macros.length} macros.`);
}

function backup() {
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), ...state }, null, 2)], { type: "application/json" });
  const link = document.createElement("a"); link.href = URL.createObjectURL(blob); link.download = "8bitdo-backup.json"; link.click();
}

function backupBeforeRestore() {
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), ...state }, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "8bitdo-before-restore.json";
  link.click();
}

function showRestoreDialog() {
  return new Promise((resolve) => {
    const dialog = $("restore-dialog");
    $("restore-progress").value = 0;
    $("restore-progress").max = 1;
    $("restore-progress-label").textContent = "";
    const finish = (confirmed) => {
      dialog.close();
      resolve(confirmed);
    };
    $("restore-dialog-cancel").onclick = () => finish(false);
    $("restore-dialog-confirm").onclick = () => finish(true);
    dialog.oncancel = () => finish(false);
    dialog.showModal();
  });
}

async function connect() {
  device = await api("/api/connect", { method: "POST", body: "{}" });
  $("device-name").textContent = device.productName || "8BitDo";
  $("device-id").textContent = `0x${VID.toString(16)} / 0x${device.productId.toString(16)}`;
  $("device-card").classList.remove("hidden"); $("workspace").classList.remove("hidden");
  $("connect").disabled = true; $("disconnect").disabled = false;
  $("device-reports").textContent = currentLanguage === "en" ? "Native HID / page 0x8c" : "HID nativo / página 0x8c";
  await readAll();
}

$("connect").onclick = () => connect().catch((e) => {
  setNotice(e.message, true); log(`ERROR: ${e.message}`);
});
$("disconnect").onclick = async () => { await api("/api/disconnect", { method: "POST", body: "{}" }); device = null; $("connect").disabled = false; $("disconnect").disabled = true; $("device-card").classList.add("hidden"); $("workspace").classList.add("hidden"); };
$("refresh").onclick = () => readAll().catch((e) => { setNotice(e.message, true); log(`ERROR: ${e.message}`); });
$("backup").onclick = backup;
$("target-key").onchange = () => $("target-usage").value = $("target-key").value;
let selectedMacroStep = null;
$("macro-steps-toggle").onclick = () => $("macro-step-palette").classList.toggle("hidden");
for (const button of document.querySelectorAll("[data-step-action]")) {
  button.onclick = () => {
    selectedMacroStep = button.dataset.stepAction;
    $("macro-dialog-title").textContent = `Configurar ${button.textContent}`;
    const isDelay = selectedMacroStep === "delay";
    $("macro-dialog-key-label").classList.toggle("hidden", isDelay);
    $("macro-dialog-delay-label").classList.toggle("hidden", !isDelay);
    $("macro-step-dialog").showModal();
  };
}
$("macro-dialog-cancel").onclick = () => $("macro-step-dialog").close();
$("macro-dialog-add").onclick = () => {
  const type = selectedMacroStep;
  if (!type) return;
  let tokens;
  if (type === "delay") {
    const seconds = Number($("macro-step-delay").value);
    if (!Number.isFinite(seconds) || seconds < 0) {
      setNotice(t("delayError"), true);
      return;
    }
    tokens = [`delay:${Math.min(65535, Math.round(seconds * 1000))}`];
  } else {
    const key = $("macro-step-key").value;
    tokens = type === "character" ? [`DOWN:${key}`, `UP:${key}`] : [`${type.toUpperCase()}:${key}`];
  }
  const current = $("macro-steps").value.trim();
  $("macro-steps").value = current ? `${current}, ${tokens.join(", ")}` : tokens.join(", ");
  renderMacroStepList();
  $("macro-step-dialog").close();
};
$("macro-steps").oninput = renderMacroStepList;
$("apply-remap").onclick = async () => {
  try {
    if (!state.readAt) throw new Error(t("mustRead"));
    const physical = parseInt($("physical-key").value, 16);
    const usage = $("target-usage").value.replace(/\s/g, "").toLowerCase();
    if (!/^[0-9a-f]{6}$/.test(usage)) throw new Error(t("invalidUsage"));
    await remap(physical, usage); await readAll(); log(`Remapeo aplicado a 0x${physical.toString(16)}.`);
  } catch (e) { setNotice(e.message, true); log(`ERROR: ${e.message}`); }
};
async function restoreLoadedProfile() {
  if (!state.readAt) throw new Error(t("mustRead"));
  if (!loadedProfile) throw new Error(t("loadFirst"));
  const mappings = Object.entries(loadedProfile.mappings || {});
  if (!mappings.length) throw new Error("La copia cargada no contiene asignaciones.");
  const changes = mappingChanges(state.mappings, loadedProfile.mappings);
  if (!changes.length) {
    setNotice(t("restoreSame"));
    log("Restauración omitida: no hay diferencias.");
    return;
  }
  const confirmed = await showRestoreDialog();
  if (!confirmed) return;
  const button = $("reset-key");
  button.disabled = true;
  $("restore-progress").max = changes.length;
  try {
    backupBeforeRestore();
    for (const [index, [physical, usage]] of changes.entries()) {
      if (!/^[0-9a-f]{6}$/i.test(usage)) throw new Error(`Uso HID inválido para 0x${physical}.`);
      const result = await remap(parseInt(physical, 16), usage);
      if (result.usage !== usage) throw new Error(`Verificación fallida para 0x${physical}.`);
      $("restore-progress").value = index + 1;
      $("restore-progress-label").textContent = `${index + 1} / ${changes.length}`;
    }
    await readAll();
    setNotice(t("restored"));
    log(`Perfil restaurado: ${changes.length} cambios aplicados y verificados. Copia descargada.`);
  } finally {
    button.disabled = !loadedProfile;
  }
}
$("reset-key").onclick = () => {
  restoreLoadedProfile().catch((e) => { setNotice(e.message, true); log(`ERROR: ${e.message}`); });
};
$("disable-key").onclick = () => { $("target-usage").value = "070000"; $("apply-remap").click(); };
$("save-macro").onclick = async () => {
  try {
    if (!state.readAt) throw new Error("Lee el estado antes de escribir.");
    const steps = parseMacroSteps($("macro-steps").value, HID_KEYS);
    const slot = Number($("macro-slot").value);
    const key = parseInt($("macro-key").value, 16);
    const name = $("macro-name").value;
    await saveMacro(slot, key, name, steps, Number($("macro-cycles").value));
    state.macros = [...state.macros.filter((macro) => macro.slot !== slot), { slot, key, name, steps }];
    renderMacros();
    await readAll();
    setNotice(t("macroSaved"));
    log(t("macroSavedLog"));
  } catch (e) { setNotice(e.message, true); log(`ERROR: ${e.message}`); }
};
$("clear-macro").onclick = async () => {
  try {
    if (!window.confirm(t("clearConfirm"))) return;
    const slot = Number($("macro-slot").value);
    const key = parseInt($("macro-key").value, 16);
    await saveMacro(slot, key, "", [], 1);
    state.macros = state.macros.filter((macro) => macro.slot !== slot);
    renderMacros();
    await readAll();
    log(t("macroCleared"));
  }
  catch (e) { setNotice(e.message, true); log(`ERROR: ${e.message}`); }
};
$("diagnostics").onclick = async () => {
  try {
    const info = await api("/api/diagnostics");
    const deviceInfo = info.device ? `${info.device.productName} · PID 0x${info.device.productId.toString(16)}` : "No conectado";
    $("diagnostics-output").innerHTML = [
      `Transporte: ${info.transport}`,
      `Estado: ${info.connected ? "conectado" : "desconectado"}`,
      `Dispositivo: ${deviceInfo}`,
      `VID: 0x${info.vendorId.toString(16)} · PIDs: ${info.supportedProductIds.map((id) => `0x${id.toString(16)}`).join(", ")}`,
      `Página de configuración: 0x${info.configurationUsagePage.toString(16)}`,
      `Informes: salida 0x${info.outputReport.toString(16)} · entrada 0x${info.inputReport.toString(16)}`
    ].map((line) => `<div>${line}</div>`).join("");
    $("diagnostics-card").classList.remove("hidden");
  } catch (e) { setNotice(e.message, true); log(`ERROR: ${e.message}`); }
};
$("restore").onchange = async (event) => {
  try {
    const file = event.target.files[0];
    if (!file) return;
    const imported = JSON.parse(await file.text());
    if (!imported.mappings && !imported.macros) throw new Error("JSON no válido.");
    loadedProfile = imported;
    $("reset-key").disabled = !imported.mappings || !Object.keys(imported.mappings).length;
    if (imported.mappings) state.mappings = imported.mappings;
    renderMappings();
    log(t("loaded"));
  } catch (e) { setNotice(e.message, true); log(`ERROR: ${e.message}`); }
};
fillSelects();
renderVisualKeyboard();
applyLanguage(localStorage.getItem("configurator-language") || "es");
$("language").onchange = () => {
  applyLanguage($("language").value);
  if (device) $("device-reports").textContent = currentLanguage === "en" ? "Native HID / page 0x8c" : "HID nativo / página 0x8c";
};
