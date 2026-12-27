#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$root"

python -m pip install -r requirements.txt -r requirements-build.txt
python -m PyInstaller \
  --noconfirm \
  --clean \
  --windowed \
  --name "8BitDoConfigurator" \
  --add-data "public:public" \
  app.py
