"""Packaged entry point for the desktop launcher."""

import os
import threading
import webbrowser


os.environ.setdefault("PORT", "8080")

import server


def main():
    url = f"http://localhost:{server.PORT}"
    threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    server.main()


if __name__ == "__main__":
    main()
