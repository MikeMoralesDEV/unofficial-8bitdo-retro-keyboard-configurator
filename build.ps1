$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

python -m pip install -r .\requirements.txt -r .\requirements-build.txt
python -m PyInstaller `
    --noconfirm `
    --clean `
    --onefile `
    --name "8BitDoConfigurator" `
    --add-data "public;public" `
    .\app.py
if ($LASTEXITCODE -ne 0) {
    throw "PyInstaller no pudo generar el ejecutable."
}

Write-Host ""
Write-Host "Ejecutable generado en:"
Write-Host (Join-Path $root "dist\8BitDoConfigurator.exe")
