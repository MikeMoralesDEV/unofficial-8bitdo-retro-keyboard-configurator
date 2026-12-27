#!/usr/bin/env python3
"""Local server and native HID bridge for the 8BitDo custom configurator."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import threading
import time

import hid


ROOT = Path(__file__).resolve().parent
PORT = int(os.environ.get("PORT", "80"))
VENDOR_ID = 0x2DC8
PRODUCT_IDS = {0x5200, 0x5201, 0x5209}
CONFIG_USAGE_PAGE = 0x8C
hid_lock = threading.Lock()
hid_device = None
hid_info = None


def _pad(payload):
    return list(payload)[:32] + [0] * max(0, 32 - len(payload))


def _read_response():
    deadline = time.monotonic() + 1.5
    while time.monotonic() < deadline:
        response = hid_device.read(33, 200)
        if response and response[0] in (0x54, 0xB1):
            return bytes(response[1:])
    raise TimeoutError("El teclado no respondió al informe HID")


def _command(payload):
    hid_device.write([0x52] + _pad(payload))
    return _read_response()


def _attention():
    _command([0x76, 0xFF])
    time.sleep(0.005)


def _decode_utf16_be(data, offset):
    raw = bytes(data[offset:])
    return raw.split(b"\x00\x00", 1)[0].decode("utf-16-be", errors="replace")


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


def _remap(physical, usage):
    _require_device()
    usage_bytes = bytes.fromhex(usage)
    if len(usage_bytes) != 3:
        raise ValueError("El uso HID debe contener exactamente 3 bytes")
    with hid_lock:
        for _ in range(2):
            _attention()
            response = _command([0xFA, 0x03, 0x0C, 0x00, 0xAA, 0x09, 0x71, physical, *usage_bytes])
            if len(response) > 2 and response[2] == 0x08:
                break
        else:
            raise RuntimeError(f"El teclado no confirmó el remapeo: {response.hex()}")
        response = _command([0x76, 0xA5])
        if len(response) < 3 or response[0:3] != b"\x54\xe4\x08":
            raise RuntimeError(f"El teclado no confirmó la finalización: {response.hex()}")


def _write_macro(slot, key, name, steps, cycles):
    _require_device()
    encoded = []
    for step in steps:
        encoded.extend((int(step["type"]), int(step["value"]) & 0xFF, (int(step["value"]) >> 8) & 0xFF))
    if len(encoded) > 600:
        raise ValueError("La macro supera el límite seguro de 200 pasos")
    name_bytes = b"".join(ord(character).to_bytes(2, "big") for character in name[:30])
    with hid_lock:
        _attention()
        _command([0x74, key, min(30, len(name)), *name_bytes[:60]])
        if len(encoded) <= 21:
            _command([0x76, key, 0, 0, 0, 0x1A, 0x01, cycles, 0, len(steps), *encoded])
        else:
            _command([0x76, key, 0, 0, 0, 0x19, 0x01, cycles, 0, len(steps), *encoded[:20]])
            offset = 20
            while offset < len(encoded):
                chunk = encoded[offset:offset + 24]
                _command([0x76, 0x01, (offset + 4) & 0xFF, (offset + 4) >> 8, 0x18, *chunk])
                offset += len(chunk)
        response = _command([0x76, 0xA5])
        if len(response) < 3 or response[0:3] != b"\x54\xe4\x08":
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
        if self.path == "/api/state":
            try:
                _json_response(self, 200, _read_state())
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
                _remap(int(payload["physical"], 16), payload["usage"])
                _json_response(self, 200, {"ok": True})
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
    print("El acceso HID se realiza desde Chrome/Edge mediante WebHID.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
