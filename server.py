#!/usr/bin/env python3
"""Local server and native HID bridge for the 8BitDo custom configurator."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import sys
import threading
import time

import hid


ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))
PORT = int(os.environ.get("PORT", "80"))
VENDOR_ID = 0x2DC8
PRODUCT_IDS = {0x5200, 0x5201, 0x5209}
CONFIG_USAGE_PAGE = 0x8C
hid_lock = threading.Lock()
hid_device = None
hid_info = None


def _pad(payload):
    return list(payload)[:32] + [0] * max(0, 32 - len(payload))


def _read_response(expected=None):
    deadline = time.monotonic() + 1.5
    while time.monotonic() < deadline:
        response = hid_device.read(33, 200)
        if response and response[0] in (0x54, 0xB1):
            payload = bytes(response[1:])
            if expected is None or payload[0] in expected:
                return payload
    raise TimeoutError("El teclado no respondió al informe HID")


def _command(payload):
    hid_device.write([0x52] + _pad(payload))
    expected = {
        0x74: {0xE4},
        0x76: {0xE4},
        0x77: {0x8A, 0xE4},
        0x80: {0x80},
        0x81: {0x81},
        0x82: {0x82},
        0x83: {0x83},
        0x84: {0x84, 0xE4},
        0x86: {0x86, 0xE4},
    }.get(payload[0])
    return _read_response(expected)


def _attention():
    _command([0x76, 0xFF])
    time.sleep(0.005)


def _decode_utf16_be(data, offset):
    raw = bytes(data[offset:])
    return raw.split(b"\x00\x00", 1)[0].decode("utf-16-be", errors="replace")


def _decode_utf16_le(data, offset):
    raw = bytes(data[offset:])
    end = len(raw)
    for index in range(0, len(raw) - 1, 2):
        if raw[index:index + 2] == b"\x00\x00":
            end = index
            break
    return raw[:end].decode("utf-16-le", errors="replace")


def _require_device():
    if hid_device is None:
        raise RuntimeError("No hay un teclado conectado al puente HID nativo")


def _connect():
    global hid_device, hid_info
    if hid_device is not None:
        return hid_info
    candidates = [
        item for item in hid.enumerate(VENDOR_ID)
        if item.get("product_id") in PRODUCT_IDS
        and item.get("usage_page") == CONFIG_USAGE_PAGE
    ]
    if not candidates:
        raise RuntimeError(
            "No se encontró la interfaz HID de configuración. "
            "Conecta el teclado por USB y pon el selector inalámbrico en OFF."
        )
    # Prefer the directly connected keyboard over the wireless receiver.
    candidates.sort(key=lambda item: 0 if item["product_id"] in (0x5200, 0x5209) else 1)
    selected = candidates[0]
    device = hid.device()
    device.open_path(selected["path"])
    device.set_nonblocking(False)
    hid_device = device
    hid_info = {
        "productName": selected.get("product_string") or "8BitDo Keyboard",
        "vendorId": selected["vendor_id"],
        "productId": selected["product_id"],
        "usagePage": selected["usage_page"],
        "path": str(selected["path"]),
    }
    return hid_info


def _disconnect():
    global hid_device, hid_info
    if hid_device is not None:
        hid_device.close()
    hid_device = None
    hid_info = None


def _read_state():
    _require_device()
    with hid_lock:
        _attention()
        profile_response = _command([0x80])
        profile = "" if profile_response[1:3] == b"\x00\x00" else _decode_utf16_be(profile_response, 3)

        _attention()
        mapped_keys = []
        response = _command([0x81])
        for _ in range(16):
            body = response[1:-1]
            for index in range(0, len(body) - 1, 2):
                key, marker = body[index], body[index + 1]
                if key == 0:
                    break
                if marker in (0x07, 0x01):
                    mapped_keys.append(key)
            if response[-1] != 0x01:
                break
            response = _command([0x81])

        mappings = {}
        for key in sorted(set(mapped_keys)):
            _attention()
            mapping = _command([0x83, key])
            mappings[f"{key:02x}"] = bytes(mapping[2:5]).hex()
        return {"profile": profile, "mappings": mappings, "macros": []}


def _read_macros():
    _require_device()
    with hid_lock:
        _attention()
        listing = _command([0x82])
        macros = []
        for index in range(1, min(len(listing), 9), 4):
            key = listing[index]
            if not key:
                continue
            slot = (index - 1) // 4
            _attention()
            name_response = _command([0x84, slot])
            _attention()
            value_response = _command([0x86, slot])
            steps = []
            for offset in range(2, len(value_response) - 2, 3):
                if value_response[offset] == 0:
                    break
                steps.append({
                    "type": value_response[offset],
                    "value": value_response[offset + 1] | (value_response[offset + 2] << 8),
                })
            name = _decode_utf16_le(name_response, 4)
            macros.append({
                "slot": slot,
                "key": key if 0x04 <= key <= 0x73 else None,
                "name": name,
                "steps": steps,
            })
        return macros


def _validate_usage(usage):
    if not isinstance(usage, str) or len(usage) != 6:
        raise ValueError("El uso HID debe contener exactamente 3 bytes hexadecimales")
    try:
        bytes.fromhex(usage)
    except ValueError as error:
        raise ValueError("El uso HID debe contener exactamente 3 bytes hexadecimales") from error


def _validate_macro(slot, key, name, steps, cycles):
    if not 0 <= int(slot) < 8:
        raise ValueError("La ranura de macro debe estar entre 0 y 7")
    if not 0x04 <= int(key) <= 0x73:
        raise ValueError("La tecla disparadora no es una posición física válida")
    if not isinstance(name, str) or len(name) > 14:
        raise ValueError("El nombre de macro admite como máximo 14 caracteres")
    cycles = int(cycles)
    if not 0 <= cycles <= 255:
        raise ValueError("Las repeticiones deben estar entre 0 y 255")
    if not isinstance(steps, list) or len(steps) > 200:
        raise ValueError("La macro debe contener entre 0 y 200 pasos")
    allowed_types = {0x01, 0x03, 0x0F, 0x81, 0x83}
    for step in steps:
        if not isinstance(step, dict):
            raise ValueError("Cada paso de macro debe ser un objeto")
        step_type = int(step["type"])
        value = int(step["value"])
        if step_type not in allowed_types:
            raise ValueError(f"Tipo de paso no permitido: 0x{step_type:02x}")
        if not 0 <= value <= 0xFFFF:
            raise ValueError("El valor de un paso debe estar entre 0 y 65535")


def _remap(physical, usage):
    _require_device()
    physical = int(physical)
    if not 0x04 <= physical <= 0x73:
        raise ValueError("La posición física debe estar entre 0x04 y 0x73")
    _validate_usage(usage)
    usage_bytes = bytes.fromhex(usage)
    with hid_lock:
        for _ in range(2):
            _attention()
            response = _command([0xFA, 0x03, 0x0C, 0x00, 0xAA, 0x09, 0x71, physical, *usage_bytes])
            if len(response) > 1 and response[1] == 0x08:
                break
        else:
            raise RuntimeError(f"El teclado no confirmó el remapeo: {response.hex()}")
        response = _command([0x76, 0xA5])
        if len(response) < 2 or response[0:2] != b"\xe4\x08":
            raise RuntimeError(f"El teclado no confirmó la finalización: {response.hex()}")
        _attention()
        verified = _command([0x83, physical])
        actual = bytes(verified[2:5]).hex()
        if actual != usage.lower():
            raise RuntimeError(
                f"El teclado confirmó la escritura, pero devolvió {actual} en vez de {usage.lower()}"
            )
        return actual


def _write_macro(slot, key, name, steps, cycles):
    _require_device()
    _validate_macro(slot, key, name, steps, cycles)
    if not name and not steps:
        with hid_lock:
            _attention()
            response = _command([0x77, key])
            if len(response) < 2 or (
                response[0:2] != b"\xe4\x08"
                and response[0:2] != bytes((0x8A, key))
            ):
                raise RuntimeError(f"El teclado no confirmó el borrado de la macro: {response.hex()}")
            _attention()
            response = _command([0x76, 0xA5])
            if len(response) < 2 or response[0:2] != b"\xe4\x08":
                raise RuntimeError(f"El teclado no confirmó la finalización: {response.hex()}")
        return
    cycles = int(cycles)
    if cycles == 0:
        cycles = 0xFF
    if not 1 <= cycles <= 0xFF:
        raise ValueError("Las repeticiones deben estar entre 0 y 255")
    encoded = []
    for step in steps:
        encoded.extend((int(step["type"]), int(step["value"]) & 0xFF, (int(step["value"]) >> 8) & 0xFF))
    if len(encoded) > 600:
        raise ValueError("La macro supera el límite seguro de 200 pasos")
    name_bytes = b"".join(ord(character).to_bytes(2, "big") for character in name[:14])
    with hid_lock:
        _attention()
        _command([0x74, key, len(name_bytes), *name_bytes])
        time.sleep(0.05)
        if len(encoded) <= 21:
            _command([0x76, key, 0, 0, 0, 0x1A, 0x01, cycles, 0, len(steps), *encoded])
        else:
            _command([0x76, key, 0, 0, 0, 0x19, 0x01, cycles, 0, len(steps), *encoded[:20]])
            offset = 20
            while offset < len(encoded):
                chunk = encoded[offset:offset + 24]
                _command([0x76, 0x01, (offset + 4) & 0xFF, (offset + 4) >> 8, 0x18, *chunk])
                offset += len(chunk)
        time.sleep(0.05)
        response = _command([0x76, 0xA5])
        if len(response) < 2 or response[0:2] != b"\xe4\x08":
            raise RuntimeError(f"El teclado no confirmó la macro: {response.hex()}")


def _json_response(handler, status, value):
    body = json.dumps(value, ensure_ascii=False).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "public"), **kwargs)

    def log_message(self, format, *args):
        print("%s - %s" % (self.address_string(), format % args))

    def _body(self):
        length = int(self.headers.get("Content-Length", "0"))
        return json.loads(self.rfile.read(length) or b"{}")

    def do_GET(self):
        if self.path == "/api/devices":
            devices = [
                {
                    "productName": item.get("product_string"),
                    "vendorId": item.get("vendor_id"),
                    "productId": item.get("product_id"),
                    "usagePage": item.get("usage_page"),
                }
                for item in hid.enumerate(VENDOR_ID)
                if item.get("product_id") in PRODUCT_IDS
                and item.get("usage_page") == CONFIG_USAGE_PAGE
            ]
            _json_response(self, 200, devices)
            return
        if self.path == "/api/diagnostics":
            with hid_lock:
                _json_response(self, 200, {
                    "connected": hid_device is not None,
                    "device": hid_info,
                    "vendorId": VENDOR_ID,
                    "supportedProductIds": sorted(PRODUCT_IDS),
                    "configurationUsagePage": CONFIG_USAGE_PAGE,
                    "outputReport": 0x52,
                    "inputReport": 0x54,
                    "transport": "hidapi nativo",
                })
            return
        if self.path == "/api/state":
            try:
                _json_response(self, 200, _read_state())
            except Exception as error:
                _json_response(self, 500, {"error": str(error)})
            return
        if self.path == "/api/macros":
            try:
                _json_response(self, 200, {"macros": _read_macros()})
            except Exception as error:
                _json_response(self, 500, {"error": str(error)})
            return
        super().do_GET()

    def do_POST(self):
        try:
            payload = self._body()
            if self.path == "/api/connect":
                with hid_lock:
                    _json_response(self, 200, _connect())
                return
            if self.path == "/api/disconnect":
                with hid_lock:
                    _disconnect()
                _json_response(self, 200, {"ok": True})
                return
            if self.path == "/api/remap":
                actual = _remap(int(payload["physical"], 16), payload["usage"])
                _json_response(self, 200, {"ok": True, "usage": actual})
                return
            if self.path == "/api/macro":
                _write_macro(
                    int(payload["slot"]),
                    int(payload["key"], 16),
                    payload.get("name", ""),
                    payload.get("steps", []),
                    int(payload.get("cycles", 1)),
                )
                _json_response(self, 200, {"ok": True})
                return
            _json_response(self, 404, {"error": "Ruta no encontrada"})
        except Exception as error:
            _json_response(self, 500, {"error": str(error)})


def main():
    server = ThreadingHTTPServer(("0.0.0.0", PORT), AppHandler)
    print("8BitDo Custom Software: http://localhost:%d" % PORT)
    print("El acceso HID se realiza mediante el puente nativo hidapi.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
