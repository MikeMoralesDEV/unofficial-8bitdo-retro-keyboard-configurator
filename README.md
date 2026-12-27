# Unofficial 8BitDo Retro Keyboard Configurator

> Independent community software. Not affiliated with, endorsed by, sponsored
> by, or approved by 8BitDo. 8BitDo is a trademark of its respective owner.

Configurador local para **8BitDo Retro Mechanical Keyboard 87/108**. La
interfaz web local usa un puente HID nativo (`hidapi`) para acceder también a
la colección de configuración que Windows no expone correctamente mediante
WebHID.

## Inicio

1. Conecta el teclado por USB, pon el interruptor inalámbrico en `OFF` y cierra
   Ultimate Software.
2. Ejecuta `launch.ps1` con PowerShell. El script solicita elevación porque el
   puerto 80 normalmente requiere permisos de administrador.
3. Abre `http://localhost` en Chrome/Edge y pulsa **Conectar teclado**.
4. Lee y guarda una copia de seguridad antes de modificar nada.

El servidor se puede iniciar sin elevación en otro puerto:

```powershell
$env:PORT = "8080"
python .\server.py
```

Si falta la dependencia nativa:

```powershell
python -m pip install -r .\requirements.txt
```

El receptor inalámbrico aparece como PID `0x5201`; para modificar perfiles
conecta el teclado directamente por USB y pon el selector en `OFF`.

## Soporte actual

- Detección de VID `0x2dc8` y PIDs `0x5200` (Retro 87) y `0x5209`
  (Retro 108).
- Lectura del perfil activo y de mapeos.
- Remapeo, restauración de tecla y desactivación (`0x0000`).
- Lectura y escritura de hasta 8 macros del perfil, con teclas, modificadores,
  repeticiones y retardos.
- Exportación/importación JSON de configuraciones.
- Protección contra escribir si no se ha leído previamente el estado.

## Qué permite este proyecto

Además de ofrecer una interfaz local y transparente para el teclado, el
proyecto permite trabajar con usos HID y macros de forma explícita:

- Convertir `B / custom 1` en `Caps Lock`, una tecla de función o cualquier uso
  HID de tres bytes.
- Convertir `A / custom 2` en una tecla multimedia, desactivarla con
  `070000` o restaurar su valor original documentado.
- Crear una macro como `CTRL+C, delay:100, CTRL+V`, o controlar pulsación y
  liberación por separado con `DOWN:A, delay:50, UP:A`.
- Exportar la configuración a JSON antes de experimentar y conservar una
  copia reproducible del perfil.

Estas capacidades están pensadas para diagnóstico, recuperación y
personalización técnica; no sustituyen las funciones oficiales de actualización
de firmware.

## Tutorial de uso

### 1. Preparar el teclado

Conecta el teclado directamente por USB, coloca el selector inalámbrico en
`OFF` y cierra Ultimate Software. El receptor inalámbrico permite escribir,
pero la configuración fiable se realiza sobre la interfaz USB de configuración.

Ejecuta `launch.ps1` como administrador y abre `http://localhost`. Pulsa
**Conectar teclado**. La versión actual usa `hidapi` desde el servidor local,
por lo que no necesita permisos WebHID en el navegador.

![Estado y conexión](docs/capturas/01-estado.svg)

### 2. Leer y guardar una copia

Cuando aparezcan el dispositivo, el PID y el perfil, pulsa **Leer estado**.
Antes de realizar cambios pulsa **Exportar JSON** y conserva el archivo. El
JSON contiene el perfil detectado y los remapeos conocidos.

### 3. Remapear B o A

En **Remapeos del perfil**:

1. Selecciona `B / custom 1` (`0x6c`) o `A / custom 2` (`0x6d`).
2. Selecciona un destino, por ejemplo `Caps Lock`, o escribe directamente el
   uso HID de seis dígitos.
3. Pulsa **Aplicar remapeo**.
4. Activa el perfil con la tecla logo de 8BitDo y prueba la tecla.

**Restaurar original** solo tiene valores documentados para B y A. **Desactivar
tecla** escribe `070000`. Tras cada escritura la aplicación vuelve a leer el
estado.

![Remapeo de teclas](docs/capturas/02-remapeo.svg)

### 4. Crear una macro

En **Macros del perfil**, elige la ranura, indica la tecla disparadora y escribe
los pasos separados por comas:

```text
CTRL+C, delay:100, CTRL+V
```

También puedes usar eventos explícitos:

```text
DOWN:A, delay:50, UP:A
```

Los retardos están expresados en milisegundos. Pulsa **Guardar macro** y activa
el perfil con la tecla logo de 8BitDo. Las macros se escriben en el almacén del
perfil de software; la capa `★` es independiente.

![Configuración de macros](docs/capturas/03-macro.svg)

### 5. Recuperación

Si una prueba no produce el resultado esperado, vuelve a conectar por USB,
lee el estado y restaura manualmente las entradas del JSON exportado. No
desconectes el cable durante una escritura. Si el programa pierde la conexión,
reinicia `launch.ps1` y vuelve a pulsar **Conectar teclado**.

La capa de configuración documentada solo actúa sobre el **perfil de software**.
El perfil debe activarse con la tecla de logo de 8BitDo. La capa de estrella
(`★`) y las macros grabadas en esa capa son un almacén independiente aún no
documentado de forma segura; el programa no las sobrescribe.

## Base técnica

El canal de configuración es una colección HID de página de uso `0x008c`, con
informes de 32 bytes: salida `0x52`, entrada `0x54`, y comandos de perfil
`0x80/0x81/0x83`, macro `0x82/0x84/0x86`. El protocolo es no oficial y
dependiente del firmware. La implementación espera confirmaciones y vuelve a
leer el dispositivo después de cada escritura.

Fuentes de referencia:

- https://github.com/goncalor/8bitdo-kbd-mapper
- https://github.com/paulocezarvjr/8bitdo-linux
- https://github.com/paulguy/8-retro-kbd-ctl
- https://www.8bitdo.com/retro-mechanical-keyboard/
- https://www.8bitdo.com/retro-108-mechanical-keyboard/

## Licencias

- Código: [MIT](LICENSE).
- Documentación y diagramas: [CC BY 4.0](LICENSE-DOCS).
- Marcas y estado del proyecto: [TRADEMARKS.md](TRADEMARKS.md).

## Limitaciones conocidas

WebHID requiere Chrome/Edge y permiso explícito del usuario. El firmware puede
rechazar comandos si el teclado no está conectado por USB, si el interruptor
está encendido o si el perfil no está activo. Se recomienda probar primero con
una tecla no crítica y conservar el JSON exportado.

Los botones externos que estén conectados eléctricamente en paralelo a A o B
no aparecen como dispositivos HID independientes: el teclado los interpreta
como la misma entrada. Por tanto, cualquier remapeo o macro asignado a A/B
también se ejecutará desde su botón externo correspondiente, pero no se pueden
configurar por separado mediante software. Para independizarlos hace falta un
controlador USB/HID separado (por ejemplo, un encoder de botones arcade o un
microcontrolador) que envíe códigos distintos; después habría que añadir el
soporte de ese dispositivo a la aplicación.
