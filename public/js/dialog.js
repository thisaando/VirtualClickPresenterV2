/**
 * VirtualClicker - Unified Custom Dialog & Toast Engine
 * Replaces native browser alert(), confirm(), and prompt() with
 * an elegant, warm-toned modal matching VirtualClicker design aesthetics.
 */

(function () {
  // Guard otomatis: jika user membuka lewat VS Code Live Server (port 5500) atau file://,
  // arahkan otomatis ke server Express VirtualClicker (http://localhost:3000) bila aktif.
  (function redirectFromStaticLiveServer() {
    const proto = window.location.protocol;
    const port = window.location.port;
    const path = window.location.pathname || '/';
    const isLiveServer = port === '5500' || proto === 'file:' || (port && port !== '3000' && path.indexOf('/public/') !== -1);
    if (!isLiveServer) return;

    let cleanPath = path.replace(/^.*\/public(?=\/)/i, '');
    if (!cleanPath || cleanPath === '/') cleanPath = '/index.html';
    const targetHost = (window.location.hostname && window.location.hostname !== '127.0.0.1' && proto !== 'file:')
      ? window.location.hostname
      : 'localhost';
    const targetUrl = `http://${targetHost}:3000${cleanPath}${window.location.search || ''}`;

    fetch(`http://${targetHost}:3000/api/info`)
      .then((r) => {
        if (r.ok) window.location.replace(targetUrl);
      })
      .catch(() => {});
  })();

  let dialogOverlay = null;
  let dialogCard = null;
  let iconWrapper = null;
  let titleEl = null;
  let messageEl = null;
  let calloutEl = null;
  let inputWrap = null;
  let inputEl = null;
  let btnCancel = null;
  let btnConfirm = null;
  let toastContainer = null;

  let currentResolver = null;

  const ICONS = {
    danger: `
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 6h18m-2 0v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6m3 0V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
        <line x1="10" y1="11" x2="10" y2="17"/>
        <line x1="14" y1="11" x2="14" y2="17"/>
      </svg>
    `,
    warning: `
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
        <line x1="12" y1="9" x2="12" y2="13"/>
        <line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
    `,
    success: `
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
        <polyline points="22 4 12 14.01 9 11.01"/>
      </svg>
    `,
    info: `
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <line x1="12" y1="16" x2="12" y2="12"/>
        <line x1="12" y1="8" x2="12.01" y2="8"/>
      </svg>
    `,
    question: `
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"/>
        <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/>
        <line x1="12" y1="17" x2="12.01" y2="17"/>
      </svg>
    `
  };

  function initDialogDOM() {
    if (dialogOverlay) return;

    dialogOverlay = document.createElement('div');
    dialogOverlay.className = 'vc-dialog-overlay';
    dialogOverlay.id = 'vc-dialog-overlay';

    dialogOverlay.innerHTML = `
      <div class="vc-dialog-card" id="vc-dialog-card" role="dialog" aria-modal="true">
        <div class="vc-dialog-icon-wrapper">
          <div class="vc-dialog-icon-bubble" id="vc-dialog-icon"></div>
        </div>
        <div class="vc-dialog-content">
          <h3 class="vc-dialog-title" id="vc-dialog-title"></h3>
          <p class="vc-dialog-message" id="vc-dialog-message"></p>
          <div class="vc-dialog-callout" id="vc-dialog-callout" style="display: none;"></div>
          <div class="vc-dialog-input-wrap" id="vc-dialog-input-wrap" style="display: none;">
            <input type="text" class="vc-dialog-input" id="vc-dialog-input" />
          </div>
        </div>
        <div class="vc-dialog-actions" id="vc-dialog-actions">
          <button type="button" class="vc-dialog-btn vc-dialog-btn-cancel" id="vc-dialog-btn-cancel">Batal</button>
          <button type="button" class="vc-dialog-btn vc-dialog-btn-confirm" id="vc-dialog-btn-confirm">Konfirmasi</button>
        </div>
      </div>
    `;

    document.body.appendChild(dialogOverlay);

    dialogCard = document.getElementById('vc-dialog-card');
    iconWrapper = document.getElementById('vc-dialog-icon');
    titleEl = document.getElementById('vc-dialog-title');
    messageEl = document.getElementById('vc-dialog-message');
    calloutEl = document.getElementById('vc-dialog-callout');
    inputWrap = document.getElementById('vc-dialog-input-wrap');
    inputEl = document.getElementById('vc-dialog-input');
    btnCancel = document.getElementById('vc-dialog-btn-cancel');
    btnConfirm = document.getElementById('vc-dialog-btn-confirm');

    // Backdrop Click to Cancel
    dialogOverlay.addEventListener('click', (e) => {
      if (e.target === dialogOverlay && btnCancel.style.display !== 'none') {
        closeWith(false);
      }
    });

    // Button Listeners
    btnCancel.addEventListener('click', () => closeWith(false));
    btnConfirm.addEventListener('click', () => {
      if (inputWrap.style.display !== 'none') {
        closeWith(inputEl.value);
      } else {
        closeWith(true);
      }
    });

    // Enter / Escape Keyboard Navigation
    window.addEventListener('keydown', (e) => {
      if (!dialogOverlay.classList.contains('active')) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (btnCancel.style.display !== 'none') {
          closeWith(false);
        } else {
          closeWith(true);
        }
      } else if (e.key === 'Enter') {
        if (document.activeElement === btnCancel) return;
        e.preventDefault();
        if (inputWrap.style.display !== 'none') {
          closeWith(inputEl.value);
        } else {
          closeWith(true);
        }
      }
    });
  }

  function closeWith(result) {
    if (!dialogOverlay) return;
    dialogOverlay.classList.remove('active');
    setTimeout(() => {
      if (currentResolver) {
        const resolve = currentResolver;
        currentResolver = null;
        resolve(result);
      }
    }, 200);
  }

  function resetDialogClasses() {
    dialogCard.className = 'vc-dialog-card';
    btnConfirm.className = 'vc-dialog-btn vc-dialog-btn-confirm';
  }

  /**
   * Konfirmasi Aksi (Pengganti confirm())
   * @param {Object} opts
   * @param {string} opts.title
   * @param {string} opts.message
   * @param {string} [opts.detail]
   * @param {string} [opts.confirmText='Konfirmasi']
   * @param {string} [opts.cancelText='Batal']
   * @param {'danger'|'warning'|'success'|'info'|'question'} [opts.type='question']
   * @returns {Promise<boolean>}
   */
  window.showConfirmDialog = function (opts = {}) {
    initDialogDOM();
    resetDialogClasses();

    const type = opts.type || 'question';
    dialogCard.classList.add(`type-${type}`);

    // Icon
    iconWrapper.innerHTML = ICONS[type] || ICONS.question;

    // Content
    titleEl.textContent = opts.title || 'Konfirmasi Tindakan';
    messageEl.innerHTML = opts.message || 'Apakah Anda yakin ingin melanjutkan?';

    if (opts.detail) {
      calloutEl.innerHTML = opts.detail;
      calloutEl.style.display = 'flex';
    } else {
      calloutEl.style.display = 'none';
    }

    inputWrap.style.display = 'none';

    // Buttons
    btnCancel.style.display = 'inline-flex';
    btnCancel.textContent = opts.cancelText || 'Batal';

    btnConfirm.textContent = opts.confirmText || 'Konfirmasi';
    if (type === 'danger') {
      btnConfirm.classList.add('vc-dialog-btn-danger');
    } else if (type === 'warning') {
      btnConfirm.classList.add('vc-dialog-btn-warning');
    } else if (type === 'success') {
      btnConfirm.classList.add('vc-dialog-btn-success');
    } else {
      btnConfirm.classList.add('vc-dialog-btn-primary');
    }

    document.getElementById('vc-dialog-actions').classList.remove('single-action');

    dialogOverlay.classList.add('active');
    btnConfirm.focus();

    return new Promise((resolve) => {
      currentResolver = resolve;
    });
  };

  /**
   * Peringatan / Info (Pengganti alert())
   * @param {Object|string} opts
   * @returns {Promise<void>}
   */
  window.showAlertDialog = function (opts) {
    initDialogDOM();
    resetDialogClasses();

    if (typeof opts === 'string') {
      opts = { message: opts };
    }

    const type = opts.type || 'info';
    dialogCard.classList.add(`type-${type}`);

    // Icon
    iconWrapper.innerHTML = ICONS[type] || ICONS.info;

    // Content
    titleEl.textContent = opts.title || (type === 'danger' ? 'Terjadi Kesalahan' : (type === 'success' ? 'Berhasil' : 'Pemberitahuan'));
    messageEl.innerHTML = opts.message || '';

    if (opts.detail) {
      calloutEl.innerHTML = opts.detail;
      calloutEl.style.display = 'flex';
    } else {
      calloutEl.style.display = 'none';
    }

    inputWrap.style.display = 'none';

    // Buttons: Sembunyikan Batal, Tampilkan Tutup
    btnCancel.style.display = 'none';
    btnConfirm.textContent = opts.confirmText || 'Mengerti';
    
    if (type === 'danger') {
      btnConfirm.classList.add('vc-dialog-btn-danger');
    } else if (type === 'success') {
      btnConfirm.classList.add('vc-dialog-btn-success');
    } else if (type === 'warning') {
      btnConfirm.classList.add('vc-dialog-btn-warning');
    } else {
      btnConfirm.classList.add('vc-dialog-btn-primary');
    }

    document.getElementById('vc-dialog-actions').classList.add('single-action');

    dialogOverlay.classList.add('active');
    btnConfirm.focus();

    return new Promise((resolve) => {
      currentResolver = () => resolve();
    });
  };

  /**
   * Input Nilai (Pengganti prompt())
   * @param {Object} opts
   * @returns {Promise<string|null>}
   */
  window.showPromptDialog = function (opts = {}) {
    initDialogDOM();
    resetDialogClasses();

    const type = opts.type || 'info';
    dialogCard.classList.add(`type-${type}`);

    iconWrapper.innerHTML = ICONS[type] || ICONS.info;
    titleEl.textContent = opts.title || 'Masukkan Data';
    messageEl.innerHTML = opts.message || '';

    if (opts.detail) {
      calloutEl.innerHTML = opts.detail;
      calloutEl.style.display = 'flex';
    } else {
      calloutEl.style.display = 'none';
    }

    // Tampilkan Input
    inputWrap.style.display = 'block';
    inputEl.placeholder = opts.placeholder || '';
    inputEl.value = opts.defaultValue || '';

    btnCancel.style.display = 'inline-flex';
    btnCancel.textContent = opts.cancelText || 'Batal';

    btnConfirm.textContent = opts.confirmText || 'Simpan';
    btnConfirm.classList.add('vc-dialog-btn-primary');

    document.getElementById('vc-dialog-actions').classList.remove('single-action');

    dialogOverlay.classList.add('active');
    setTimeout(() => {
      inputEl.focus();
      inputEl.select();
    }, 100);

    return new Promise((resolve) => {
      currentResolver = (val) => {
        resolve(val === false ? null : val);
      };
    });
  };

  /**
   * Floating Toast Notifikasi
   * @param {string} msg
   * @param {'info'|'success'|'warning'|'danger'} [type='info']
   * @param {number} [duration=3500]
   */
  window.showCustomToast = function (msg, type = 'info', duration = 3500) {
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.className = 'vc-toast-container';
      document.body.appendChild(toastContainer);
    }

    const toast = document.createElement('div');
    toast.className = `vc-toast vc-toast-${type}`;

    let iconSymbol = '✨';
    if (type === 'success') iconSymbol = '✅';
    if (type === 'danger') iconSymbol = '⚠️';
    if (type === 'warning') iconSymbol = '⏱️';

    toast.innerHTML = `
      <span style="font-size: 1.15rem;">${iconSymbol}</span>
      <span style="flex: 1;">${msg}</span>
    `;

    toastContainer.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add('show');
    });

    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 300);
    }, duration);
  };

})();
