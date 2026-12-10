# QEst

**QEst** es la app del alumno: genera un código QR que el docente escanea para registrar presencia.

El QR contiene **16 dígitos**: DNI (8 dígitos, con ceros a la izquierda) + fecha/hora en formato `DDMMHHMM`. Se renueva cada minuto y muestra una barra de progreso con el tiempo restante.

## Cómo funciona

- Primer uso: el alumno ingresa **Nombre** y **DNI** (7 u 8 dígitos).
- Uso diario: abre la app, ve el QR del minuto actual, lo muestra al docente.
- El QR se regenera automáticamente al cambiar el minuto, con barra de progreso visible.
- Al iniciar, valida fecha y hora contra `worldtimeapi.org` (si hay internet). Si la fecha u hora del teléfono difieren de la real, muestra un aviso; si no hay internet, continúa en silencio.
- Wake Lock: mantiene la pantalla encendida mientras la app está visible.
- Botón **Editar** (lápiz): cambia nombre y DNI.
- Botón **Buscar actualizaciones** (flecha circular): revisa si hay una versión más nueva del service worker y ofrece recargar.
- Detecta si estás en iOS y muestra cómo agregar la app a la pantalla de inicio. En Android Chrome aparece el prompt nativo de instalación.

## Requisitos

- Android con Chrome (o cualquier navegador compatible con PWA + File System Access no es necesario acá, solo service worker y wake lock).
- Para desarrollo / pruebas locales: Python 3 (para servidor estático).

## Estructura del proyecto

```
qest/
├── index.html              # Estructura de la pantalla
├── style.css               # Estilos (Paleta A: azul + verde)
├── app.js                  # Lógica: form inicial, QR, refresco, modales, wake lock, time check, install
├── manifest.json           # Manifest PWA
├── service-worker.js       # Cache offline + update flow
├── vendor/
│   └── qrcode.min.js       # Librería generadora de QR (qrcode-generator v1.4.4, MIT)
├── icons/
│   ├── icon-192.png        # Ícono 192×192
│   ├── icon-512.png        # Ícono 512×512
│   └── icon-maskable-512.png  # Ícono maskable para Android
└── README.md
```

## Probar localmente

```bash
cd qest
python3 -m http.server 8080
```

Abrí en el navegador (Chrome recomendado): <http://localhost:8080>

> Importante: el service worker y el manifest requieren servirse por HTTP(S), no con `file://`. Por eso el servidor local.

## Deploy a GitHub Pages

1. Creá un repositorio en GitHub, por ejemplo `qest`.
2. Subí todos los archivos de esta carpeta a la rama `main` (podés arrastrarlos desde la interfaz web de GitHub: *Add file → Upload files*).
3. En el repo: **Settings → Pages**.
4. En *Build and deployment → Source*, elegí **Deploy from a branch**.
5. En *Branch*, elegí `main` y carpeta `/root`. **Save**.
6. Esperá 1-2 minutos. La app queda publicada en:
   `https://TU-USUARIO.github.io/qest/`

### Actualizar la app

Cada vez que subas archivos nuevos al repo (`git push` o upload web), GitHub Pages republica en segundos. Cuando un alumno abra la app y toque **Buscar actualizaciones**, detectará la nueva versión y ofrecerá recargar.

## Formato del QR

```
Posiciones 1-8:   DNI (con ceros a la izquierda, ej: 00123456)
Posiciones 9-16:  DD MM HH MM  (ej: 10121435 → día 10, mes 12, 14:35)
```

Ejemplo completo: `12345678` + `10121435` → `1234567810121435` (16 dígitos).

El docente (app QProf) decodifica estos 16 dígitos para identificar al alumno y registrar la presencia en la clase actual.

## Privacidad

- Nombre y DNI se guardan **solo en el teléfono del alumno** (localStorage).
- La validación de hora hace un request a `worldtimeapi.org/api/ip` que envía tu IP pública. La API no almacena datos personales. Si no hay internet, la app igual funciona.
- No hay backend, no hay cuenta, no hay tracking.

## Stack técnico

- HTML + CSS + JavaScript vainilla (sin frameworks ni build).
- PWA con service worker (cache offline + update flow).
- Librería QR: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) v1.4.4 (MIT).
- Wake Lock API, Web Manifest, `beforeinstallprompt`.
