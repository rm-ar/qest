/* QEst — Lógica de la app alumno */
(function () {
  'use strict';

  // === Constants ===
  var STORAGE_KEY = 'qest.user';
  var TIME_API_URL = 'https://worldtimeapi.org/api/ip';
  var TIME_TOLERANCE_MIN = 5;     // tolerancia de hora (minutos)
  var REFRESH_INTERVAL_MS = 1000; // tick cada 1s para la barra de progreso
  var QR_TYPE_NUMBER = 0;          // 0 = auto-detect
  var QR_ERROR_CORRECTION = 'M';   // nivel medio de corrección
  var QR_CELL_SIZE = 6;            // px por celda
  var QR_MARGIN = 2;               // módulos de quiet zone

  // === State ===
  var user = null;             // { name: string, dni: string }
  var refreshTimerId = null;
  var lastQRMinute = -1;
  var wakeLock = null;
  var deferredInstallPrompt = null;

  // === DOM refs ===
  var screenForm = document.getElementById('screen-form');
  var screenQR = document.getElementById('screen-qr');
  var formUser = document.getElementById('form-user');
  var inputName = document.getElementById('input-name');
  var inputDni = document.getElementById('input-dni');
  var displayName = document.getElementById('display-name');
  var displayDni = document.getElementById('display-dni');
  var qrContainer = document.getElementById('qr-container');
  var refreshFill = document.getElementById('refresh-fill');
  var refreshText = document.getElementById('refresh-text');
  var timeWarning = document.getElementById('time-warning');

  var btnEdit = document.getElementById('btn-edit');
  var btnUpdate = document.getElementById('btn-update');

  var modalEdit = document.getElementById('modal-edit');
  var formEdit = document.getElementById('form-edit');
  var editName = document.getElementById('edit-name');
  var editDni = document.getElementById('edit-dni');
  var btnCancelEdit = document.getElementById('btn-cancel-edit');

  var modalUpdate = document.getElementById('modal-update');
  var updateStatus = document.getElementById('update-status');
  var btnCloseUpdate = document.getElementById('btn-close-update');

  var installBanner = document.getElementById('install-banner');
  var installText = document.getElementById('install-text');
  var btnDismissInstall = document.getElementById('btn-dismiss-install');

  // === Utilities ===
  function sanitizeDni(value) {
    return String(value || '').replace(/\D/g, '').slice(0, 8);
  }

  function padDNI(dni) {
    return sanitizeDni(dni).padStart(8, '0');
  }

  function formatDNI(dni) {
    // 12345678 → "12.345.678"
    var s = padDNI(dni);
    return s.slice(0, 2) + '.' + s.slice(2, 5) + '.' + s.slice(5, 8);
  }

  function formatTimePayload(date) {
    // DDMMHHMM (8 dígitos)
    var dd = String(date.getDate()).padStart(2, '0');
    var mm = String(date.getMonth() + 1).padStart(2, '0');
    var hh = String(date.getHours()).padStart(2, '0');
    var mi = String(date.getMinutes()).padStart(2, '0');
    return dd + mm + hh + mi;
  }

  function getQRPayload() {
    if (!user) return '';
    return padDNI(user.dni) + formatTimePayload(new Date());
  }

  function loadUser() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.name || !parsed.dni) return null;
      return parsed;
    } catch (e) {
      return null;
    }
  }

  function saveUser(u) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(u));
    } catch (e) {
      // storage puede fallar en modo privado; seguimos igual
    }
  }

  // === Screen switching ===
  function showFormScreen() {
    screenQR.classList.add('hidden');
    screenForm.classList.remove('hidden');
    if (refreshTimerId) {
      clearInterval(refreshTimerId);
      refreshTimerId = null;
    }
    releaseWakeLock();
  }

  function showQRScreen() {
    screenForm.classList.add('hidden');
    screenQR.classList.remove('hidden');
    displayName.textContent = user.name;
    displayDni.textContent = formatDNI(user.dni);
    timeWarning.classList.add('hidden');
    lastQRMinute = -1; // forzar render inicial
    startQRLoop();
    requestWakeLock();
  }

  // === QR generation ===
  function renderQR(payload) {
    qrContainer.innerHTML = '';
    try {
      var qr = qrcode(QR_TYPE_NUMBER, QR_ERROR_CORRECTION);
      qr.addData(payload);
      qr.make();
      // createImgTag(cellSize, margin) → <img src="data:image/gif;base64,...">
      var imgTag = qr.createImgTag(QR_CELL_SIZE, QR_MARGIN);
      qrContainer.innerHTML = imgTag;
    } catch (e) {
      qrContainer.textContent = 'No se pudo generar el QR.';
    }
  }

  function startQRLoop() {
    if (refreshTimerId) clearInterval(refreshTimerId);
    refreshTimerId = setInterval(tick, REFRESH_INTERVAL_MS);
    tick();
  }

  function tick() {
    var now = new Date();
    var currentMinute = now.getMinutes();
    if (currentMinute !== lastQRMinute) {
      lastQRMinute = currentMinute;
      renderQR(getQRPayload());
    }
    updateProgressBar(now);
  }

  function updateProgressBar(now) {
    var seconds = now.getSeconds();
    var remaining = 60 - seconds;
    var pct = (remaining / 60) * 100;
    refreshFill.style.width = pct + '%';
    refreshText.textContent = 'Se renueva en 0:' + String(remaining).padStart(2, '0');
  }

  // === Form handling ===
  function validateUser(name, dniRaw) {
    var name_ = (name || '').trim();
    var dni = sanitizeDni(dniRaw);
    if (!name_) return 'Ingresá tu nombre.';
    if (!/^\d{7,8}$/.test(dni)) return 'El DNI debe tener 7 u 8 dígitos.';
    return null;
  }

  formUser.addEventListener('submit', function (e) {
    e.preventDefault();
    var err = validateUser(inputName.value, inputDni.value);
    if (err) { alert(err); return; }
    user = {
      name: inputName.value.trim(),
      dni: sanitizeDni(inputDni.value)
    };
    saveUser(user);
    showQRScreen();
  });

  // === Edit modal ===
  btnEdit.addEventListener('click', function () {
    if (!user) return;
    editName.value = user.name;
    editDni.value = user.dni;
    modalEdit.classList.remove('hidden');
  });

  btnCancelEdit.addEventListener('click', function () {
    modalEdit.classList.add('hidden');
  });

  formEdit.addEventListener('submit', function (e) {
    e.preventDefault();
    var err = validateUser(editName.value, editDni.value);
    if (err) { alert(err); return; }
    user = {
      name: editName.value.trim(),
      dni: sanitizeDni(editDni.value)
    };
    saveUser(user);
    modalEdit.classList.add('hidden');
    displayName.textContent = user.name;
    displayDni.textContent = formatDNI(user.dni);
    lastQRMinute = -1;
    tick();
  });

  // Cerrar modal al tocar afuera
  modalEdit.addEventListener('click', function (e) {
    if (e.target === modalEdit) modalEdit.classList.add('hidden');
  });
  modalUpdate.addEventListener('click', function (e) {
    if (e.target === modalUpdate) modalUpdate.classList.add('hidden');
  });

  // === Update check (PWA) ===
  btnUpdate.addEventListener('click', function () {
    modalUpdate.classList.remove('hidden');
    updateStatus.textContent = 'Buscando actualizaciones…';
    checkForUpdates();
  });

  btnCloseUpdate.addEventListener('click', function () {
    modalUpdate.classList.add('hidden');
  });

  function checkForUpdates() {
    if (!('serviceWorker' in navigator)) {
      updateStatus.textContent = 'Este navegador no soporta actualizaciones automáticas.';
      return;
    }
    navigator.serviceWorker.getRegistration().then(function (reg) {
      if (!reg) {
        updateStatus.textContent = 'No hay service worker registrado. Recargá la app e intentá de nuevo.';
        return;
      }
      var resolved = false;
      var onUpdateFound = function () {
        var installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', function () {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            resolved = true;
            updateStatus.innerHTML = 'Actualización lista. ' +
              '<button id="btn-reload" type="button">Recargar ahora</button>';
            var btnReload = document.getElementById('btn-reload');
            if (btnReload) {
              btnReload.addEventListener('click', function () {
                if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                else window.location.reload();
              });
            }
          }
        });
      };
      reg.addEventListener('updatefound', onUpdateFound);
      reg.update().then(function () {
        // Si pasados 3s no se disparó updatefound, asumimos "última versión"
        setTimeout(function () {
          if (!resolved && !reg.waiting && !reg.installing) {
            updateStatus.textContent = 'Ya tenés la última versión de QEst.';
          }
        }, 3000);
      }).catch(function () {
        updateStatus.textContent = 'No se pudo buscar actualizaciones. Probá más tarde.';
      });
    }).catch(function () {
      updateStatus.textContent = 'No se pudo buscar actualizaciones. Probá más tarde.';
    });
  }

  // Recargar automáticamente cuando el nuevo SW toma control
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      window.location.reload();
    });
  }

  // === Wake Lock ===
  function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      navigator.wakeLock.request('screen').then(function (wl) {
        wakeLock = wl;
        if (wl && wl.addEventListener) {
          wl.addEventListener('release', function () { wakeLock = null; });
        }
      }).catch(function () { /* sin permiso o no disponible */ });
    } catch (e) { /* ignore */ }
  }

  function releaseWakeLock() {
    if (wakeLock && wakeLock.release) {
      wakeLock.release().then(function () { wakeLock = null; }).catch(function () {});
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && user) {
      requestWakeLock();
      // al volver a la app, forzar refresh del QR
      lastQRMinute = -1;
      if (refreshTimerId) tick();
    } else {
      releaseWakeLock();
    }
  });

  // === Time validation ===
  function checkTime() {
    fetch(TIME_API_URL, { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('net'); return r.json(); })
      .then(function (data) {
        if (!data || !data.datetime) return;
        var remote = new Date(data.datetime);
        var local = new Date();
        var offsetMin = Math.abs((remote - local) / 60000);
        var sameDay = remote.toDateString() === local.toDateString();
        if (!sameDay) {
          showTimeWarning('La fecha del teléfono parece estar mal (' +
            local.toLocaleDateString('es-AR') + '). Revisala antes de usar el QR.');
        } else if (offsetMin > TIME_TOLERANCE_MIN) {
          showTimeWarning('La hora del teléfono difiere más de ' + TIME_TOLERANCE_MIN +
            ' minutos de la hora real. Revisala antes de usar el QR.');
        }
        // si está todo bien → silencioso
      })
      .catch(function () {
        // sin internet o API caída → silencioso
      });
  }

  function showTimeWarning(msg) {
    timeWarning.textContent = msg;
    timeWarning.classList.remove('hidden');
  }

  // === Install prompt ===
  function detectAndShowInstall() {
    var standalone = window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    if (standalone) return;

    var ua = navigator.userAgent || '';
    var isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
    if (isIOS) {
      // En iOS el beforeinstallprompt no se dispara; mostramos instrucciones manuales.
      installText.textContent = 'Para instalar QEst: tocá Compartir y después "Agregar a inicio".';
      installBanner.classList.remove('hidden');
    }
    // Android: escuchamos beforeinstallprompt abajo.
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredInstallPrompt = e;
    installText.textContent = '¿Instalar QEst en tu teléfono?';
    installBanner.classList.remove('hidden');
  });

  installBanner.addEventListener('click', function () {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      deferredInstallPrompt.userChoice.then(function () {
        deferredInstallPrompt = null;
        installBanner.classList.add('hidden');
      });
    }
  });

  btnDismissInstall.addEventListener('click', function (e) {
    e.stopPropagation();
    installBanner.classList.add('hidden');
  });

  // === Input sanitization ===
  inputDni.addEventListener('input', function () {
    inputDni.value = sanitizeDni(inputDni.value);
  });
  editDni.addEventListener('input', function () {
    editDni.value = sanitizeDni(editDni.value);
  });

  // === Init ===
  function init() {
    user = loadUser();
    if (user) {
      showQRScreen();
    } else {
      showFormScreen();
    }
    checkTime();
    detectAndShowInstall();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('service-worker.js').catch(function () {});
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
