// VirtualClicker - Unobtrusive Contextual AI Mascot & Logical Chatbot ("Vee")
(function () {
  if (window.__vcAiAssistantLoaded) return;
  window.__vcAiAssistantLoaded = true;

  const AUTO_EXPLAIN_KEY = 'vc_ai_auto_explain';
  const DOCKED_KEY = 'vc_ai_docked_edge';
  const TOKEN_KEY = 'virtualclicker_auth_token';

  const PAGE_CONTEXT_GUIDES = {
    'mobile:auth': {
      title: 'Portal Login & Daftar Akun HP',
      text: 'Masuk dengan akun Anda, atau daftar menggunakan Kode Akses kelas dari Admin/Dosen. Lupa sandi? Pakai menu reset 6 digit email.'
    },
    'mobile:home': {
      title: 'Menu Utama Mobile',
      text: 'Pilih tombol persegi sesuai kebutuhan: kelola Profil & foto, Scan QR untuk masuk presentasi, Upload Berkas, atau menu khusus role akun Anda.'
    },
    'mobile:profile': {
      title: 'Menu Profil & Keamanan Akun',
      text: 'Lihat info akun & tanggal dibuat, ganti foto profil dari kamera/galeri, perbarui email atau nama lengkap, dan ubah kata sandi Anda.'
    },
    'mobile:files': {
      title: 'Menu Upload Berkas',
      text: 'Unggah PDF, PPTX, DOCX, atau XLSX dari HP (maks 60MB, disimpan 3 hari) agar siap dipanggil saat presentasi berlangsung.'
    },
    'mobile:scan': {
      title: 'Menu Mulai Presentasi (Scan QR)',
      text: 'Arahkan kamera ke QR di layar laptop, pilih foto QR dari galeri, atau ketik kode room 4 huruf untuk mulai mengendalikan slide.'
    },
    'mobile:admin-rooms': {
      title: 'Monitor Room (Admin)',
      text: 'Pantau seluruh room kelas kampus yang sedang aktif dan ketuk Observer untuk masuk memantau kelas secara langsung.'
    },
    'mobile:admin-codes': {
      title: 'Kode Akses Kelas (Admin)',
      text: 'Buat kode undangan kelas baru beserta kuota pendaftarannya, dan pantau sisa kuota setiap kode.'
    },
    'mobile:admin-logs': {
      title: 'Log Aktivitas (Admin)',
      text: 'Lihat riwayat login, upload berkas, pembuatan room, dan perubahan profil terbaru secara real-time.'
    },
    'mobile:dosen-create': {
      title: 'Buat Room Kelas (Dosen)',
      text: 'Isi nama mata kuliah dan kelas untuk menghasilkan kode akses unik 6 karakter beserta QR kelas bagi mahasiswa.'
    },
    'mobile:dosen-rooms': {
      title: 'Daftar Kelas & Kuis (Dosen)',
      text: 'Pilih salah satu room untuk mengelola materi, menyinkronkan slide, meluncurkan kuis live, dan mengekspor rekap CSV.'
    },
    'mobile:mhs-join': {
      title: 'Gabung Kelas (Mahasiswa)',
      text: 'Masukkan kode akses dari Dosen untuk masuk ke ruang kelas sekaligus mencatat kehadiran Anda otomatis.'
    },
    'mobile:mhs-rooms': {
      title: 'Kelas Saya (Mahasiswa)',
      text: 'Buka kembali kelas yang sudah Anda ikuti untuk melihat slide sinkron, menjawab kuis, bertanya, atau mencetak sertifikat.'
    },
    'host:picker': {
      title: 'Pemilihan Peran Perangkat',
      text: 'Pilih Host (Laptop) untuk menampilkan proyektor & QR Code, atau buka Portal HP untuk menggunakan remote & menu mobile.'
    },
    'host:auth': {
      title: 'Masuk Sesi Layar Host',
      text: 'Login akun Anda terlebih dahulu agar sesi presentasi laptop terlindungi dan tersimpan riwayatnya.'
    },
    'host:stage': {
      title: 'Layar Proyektor Host',
      text: 'Scan QR dari HP untuk kendali nirkabel. Gunakan toolbar bawah untuk buka file (PDF/PPTX/Word/Excel), Anotasi (A), Subtitle, Export PNG/PDF, atau Zen Mode (H).'
    },
    'host:myfiles': {
      title: 'Penyimpanan Berkas Tugas Host',
      text: 'Unggah atau buka berkas PDF/PPTX/DOCX/XLSX tersimpan (otomatis terhapus 3 hari) langsung ke layar proyektor.'
    },
    'controller:gyro': {
      title: 'Controller: Air Pointer (Gyro)',
      text: 'Tahan tombol bidik lalu arahkan HP ke layar proyektor seperti laser pointer. Tekan Recenter jika titik tengah bergeser.'
    },
    'controller:trackpad': {
      title: 'Controller: Layar Slide & Coret',
      text: 'Lihat mirror slide asli dari laptop! Zoom 1x–4x, arahkan laser secara presisi, atau coret Pena/Stabilo. Catatan pembicara di bawah hanya tampil di HP.'
    },
    'controller:files': {
      title: 'Buka File Presentasi dari HP',
      text: 'Pilih buka file yang sudah diunggah di website atau memicu jendela pilih file lokal langsung di laptop Host.'
    },
    'campus:lobby': {
      title: 'Portal Kelas Kampus RBAC',
      text: 'Kelola room kelas sesuai peran akun: Dosen dapat membuat room baru & kode QR, sedangkan Mahasiswa bisa bergabung dengan kode akses.'
    },
    'campus:room': {
      title: 'Ruang Kelas Live Sinkron',
      text: 'Pantau perpindahan slide & coretan secara real-time, unggah materi/tugas, ikuti kuis & Q&A, serta ekspor rekap atau sertifikat digital.'
    },
    'admin:dashboard': {
      title: 'Dashboard Kontrol Admin',
      text: 'Kelola kode akses kuota, manajemen akun (buat/edit/reset sandi), pantau room aktif, audit file, dan buka Live Spectator.'
    },
    'admin:spectator': {
      title: 'Mode Live Spectator (Admin)',
      text: 'Pantau slide presenter secara langsung, sorot Laser Emas Admin, beri koreksi pena, atau kirim reaksi ke layar proyektor.'
    }
  };

  function getCurrentPageFile() {
    const p = (window.location.pathname || '/').toLowerCase();
    if (p.endsWith('mobile.html')) return 'mobile.html';
    if (p.endsWith('controller.html')) return 'controller.html';
    if (p.endsWith('campus.html')) return 'campus.html';
    if (p.endsWith('admin.html')) return 'admin.html';
    return 'index.html';
  }

  function decodeUserRoleFromToken() {
    try {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) return 'guest';
      const parts = token.split('.');
      if (parts.length < 2) return 'guest';
      const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const json = JSON.parse(decodeURIComponent(escape(atob(b64))));
      return (json && json.role) ? String(json.role).toLowerCase() : 'guest';
    } catch (e) {
      return 'guest';
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatBotMarkdown(text) {
    const lines = String(text || '').split('\n');
    let html = '';
    let listType = null;

    const closeList = () => {
      if (listType === 'ul') html += '</ul>';
      else if (listType === 'ol') html += '</ol>';
      listType = null;
    };

    const inlineFormat = (s) => {
      let out = escapeHtml(s);
      out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      out = out.replace(/\*(.+?)\*/g, '<em>$1</em>');
      out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
      return out;
    };

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        closeList();
        continue;
      }
      if (line === '---') {
        closeList();
        html += '<hr class="vc-chat-divider">';
        continue;
      }
      const ulMatch = line.match(/^[-•]\s+(.+)/);
      if (ulMatch) {
        if (listType !== 'ul') {
          closeList();
          html += '<ul>';
          listType = 'ul';
        }
        html += `<li>${inlineFormat(ulMatch[1])}</li>`;
        continue;
      }
      const olMatch = line.match(/^\d+\.\s+(.+)/);
      if (olMatch) {
        if (listType !== 'ol') {
          closeList();
          html += '<ol>';
          listType = 'ol';
        }
        html += `<li>${inlineFormat(olMatch[1])}</li>`;
        continue;
      }
      closeList();
      html += `<p style="margin:0 0 0.35rem;">${inlineFormat(line)}</p>`;
    }
    closeList();
    return html;
  }

  function mascotSvgMarkup() {
    return `
      <svg class="vc-mascot-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <line x1="32" y1="7" x2="32" y2="14" stroke="#FBF9F5" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="32" cy="6" r="3.4" fill="#FACC15"/>
        <rect x="8" y="25" width="6" height="14" rx="3" fill="#D8CFC4"/>
        <rect x="50" y="25" width="6" height="14" rx="3" fill="#D8CFC4"/>
        <rect x="13" y="14" width="38" height="34" rx="15" fill="#FBF9F5" stroke="#273021" stroke-width="2.2"/>
        <rect x="18" y="21" width="28" height="18" rx="9" fill="#21271C"/>
        <g class="vc-mascot-eyes">
          <circle cx="26.5" cy="29.5" r="3.1" fill="#4ADE80"/>
          <circle cx="37.5" cy="29.5" r="3.1" fill="#4ADE80"/>
          <circle cx="27.4" cy="28.5" r="1" fill="#FFFFFF"/>
          <circle cx="38.4" cy="28.5" r="1" fill="#FFFFFF"/>
        </g>
        <path d="M27.5 34.5 Q32 37.5 36.5 34.5" stroke="#D8CFC4" stroke-width="1.8" stroke-linecap="round" fill="none"/>
        <path class="vc-mascot-hand" d="M51 42 C56 39, 59 44, 54 49" stroke="#FACC15" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M21 48 H43 C46 48 48 51 48 54 V56 H16 V54 C16 51 18 48 21 48Z" fill="#434D38"/>
        <circle cx="32" cy="52" r="2.2" fill="#4ADE80"/>
      </svg>
    `;
  }

  function initAssistant() {
    if (!document.body) return;

    const pageFile = getCurrentPageFile();
    let currentContextKey = '';
    let autoExplainEnabled = true;
    let isDocked = false;
    try {
      autoExplainEnabled = localStorage.getItem(AUTO_EXPLAIN_KEY) !== '0';
      isDocked = localStorage.getItem(DOCKED_KEY) === '1';
    } catch (e) {}

    const chatHistory = [];
    let pillDismissTimer = null;
    let lastExplainedKey = '';
    let lastExplainAt = 0;

    // 1. Mount Widget DOM
    const widget = document.createElement('div');
    widget.id = 'vc-ai-widget';
    const pageClass = pageFile === 'mobile.html'
      ? 'page-mobile'
      : (pageFile === 'controller.html'
          ? 'page-controller'
          : (pageFile === 'index.html' ? 'page-host' : 'page-desktop'));
    widget.className = `vc-ai-widget ${pageClass}${isDocked ? ' is-docked' : ''}`;

    widget.innerHTML = `
      <div class="vc-ai-context-pill hidden" id="vc-ai-context-pill" role="status" aria-live="polite">
        <div class="vc-ai-pill-top">
          <span class="vc-ai-pill-title" id="vc-ai-pill-title">Panduan Menu</span>
          <div class="vc-ai-pill-top-btns">
            <button type="button" class="vc-ai-pill-mini-btn" id="vc-ai-pill-mute" title="Matikan panduan otomatis saat pindah menu">Senyap</button>
            <button type="button" class="vc-ai-pill-mini-btn" id="vc-ai-pill-close" aria-label="Tutup">✕</button>
          </div>
        </div>
        <div class="vc-ai-pill-text" id="vc-ai-pill-text"></div>
        <div class="vc-ai-pill-footer">
          <button type="button" class="vc-ai-pill-ask" id="vc-ai-pill-ask">💬 Tanya Detail</button>
          <div class="vc-ai-pill-timer-bar"><div class="vc-ai-pill-timer-fill" id="vc-ai-pill-timer-fill"></div></div>
        </div>
      </div>

      <div class="vc-ai-fab-row">
        <button type="button" class="vc-ai-fab" id="vc-ai-fab" aria-label="Buka Chatbot Asisten AI VirtualClicker" title="Vee • Tanya Asisten AI VirtualClicker">
          ${mascotSvgMarkup()}
          <span class="vc-ai-fab-badge" aria-hidden="true"></span>
        </button>
      </div>

      <button type="button" class="vc-ai-dock-tab" id="vc-ai-dock-tab" title="Tampilkan Asisten AI Vee">
        <span>🤖</span><span>Vee</span>
      </button>
    `;

    // 2. Mount Chatbot Modal
    const modal = document.createElement('div');
    modal.id = 'vc-ai-modal';
    modal.className = 'vc-ai-modal hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'vc-ai-modal-title');
    modal.innerHTML = `
      <div class="vc-ai-sheet">
        <div class="vc-ai-header">
          <div class="vc-ai-header-id">
            <div class="vc-ai-header-avatar">${mascotSvgMarkup()}</div>
            <div>
              <div class="vc-ai-header-title" id="vc-ai-modal-title">Vee • Asisten Chatbot AI</div>
              <div class="vc-ai-header-sub">Siap menjawab pertanyaan &amp; menjelaskan tiap menu</div>
            </div>
          </div>
          <div class="vc-ai-header-actions">
            <button type="button" class="vc-ai-hdr-btn" id="vc-ai-btn-dock" title="Sembunyikan ikon ke tepi layar agar tidak menghalangi">Tepi</button>
            <button type="button" class="vc-ai-hdr-close" id="vc-ai-btn-close" aria-label="Tutup Chatbot">✕</button>
          </div>
        </div>

        <div class="vc-ai-prefs-bar">
          <label class="vc-ai-toggle-label">
            <input type="checkbox" id="vc-ai-chk-auto" ${autoExplainEnabled ? 'checked' : ''}>
            <span>Auto-jelaskan saat masuk menu</span>
          </label>
          <span class="vc-ai-ctx-badge" id="vc-ai-ctx-badge">Aktif</span>
        </div>

        <div class="vc-ai-feed" id="vc-ai-feed"></div>

        <form class="vc-ai-form" id="vc-ai-form">
          <input type="text" id="vc-ai-input" class="vc-ai-input" placeholder="Tanya apa saja soal VirtualClicker..." autocomplete="off" maxlength="1000">
          <button type="submit" class="vc-ai-send" aria-label="Kirim pesan">➔</button>
        </form>
      </div>
    `;

    document.body.appendChild(widget);
    document.body.appendChild(modal);

    // References
    const pill = document.getElementById('vc-ai-context-pill');
    const pillTitle = document.getElementById('vc-ai-pill-title');
    const pillText = document.getElementById('vc-ai-pill-text');
    const pillTimerFill = document.getElementById('vc-ai-pill-timer-fill');
    const pillMuteBtn = document.getElementById('vc-ai-pill-mute');
    const pillCloseBtn = document.getElementById('vc-ai-pill-close');
    const pillAskBtn = document.getElementById('vc-ai-pill-ask');
    const fabBtn = document.getElementById('vc-ai-fab');
    const dockTabBtn = document.getElementById('vc-ai-dock-tab');
    const btnCloseModal = document.getElementById('vc-ai-btn-close');
    const btnDockEdge = document.getElementById('vc-ai-btn-dock');
    const chkAuto = document.getElementById('vc-ai-chk-auto');
    const ctxBadge = document.getElementById('vc-ai-ctx-badge');
    const chatFeed = document.getElementById('vc-ai-feed');
    const chatForm = document.getElementById('vc-ai-form');
    const chatInput = document.getElementById('vc-ai-input');

    function hideContextPill() {
      clearTimeout(pillDismissTimer);
      pillDismissTimer = null;
      if (pill) pill.classList.add('hidden');
    }

    function setDockedState(nextDocked) {
      isDocked = Boolean(nextDocked);
      try { localStorage.setItem(DOCKED_KEY, isDocked ? '1' : '0'); } catch (e) {}
      widget.classList.toggle('is-docked', isDocked);
      if (isDocked) hideContextPill();
    }

    function setAutoExplain(nextVal) {
      autoExplainEnabled = Boolean(nextVal);
      try { localStorage.setItem(AUTO_EXPLAIN_KEY, autoExplainEnabled ? '1' : '0'); } catch (e) {}
      if (chkAuto) chkAuto.checked = autoExplainEnabled;
      if (!autoExplainEnabled) hideContextPill();
    }

    function showContextPill(contextKey, customTitle, customText) {
      if (!autoExplainEnabled || isDocked || !modal.classList.contains('hidden')) return;
      if (widget.classList.contains('vc-ai-stealth')) return;

      const guide = PAGE_CONTEXT_GUIDES[contextKey] || null;
      const title = customTitle || (guide && guide.title) || 'Panduan Halaman';
      const text = customText || (guide && guide.text) || '';
      if (!text) return;

      const now = Date.now();
      if (contextKey === lastExplainedKey && (now - lastExplainAt) < 12000) return;
      lastExplainedKey = contextKey;
      lastExplainAt = now;

      pillTitle.textContent = `🤖 ${title}`;
      pillText.textContent = text;
      pill.classList.remove('hidden');

      pillTimerFill.classList.remove('running');
      void pillTimerFill.offsetWidth;
      pillTimerFill.classList.add('running');

      clearTimeout(pillDismissTimer);
      pillDismissTimer = setTimeout(() => {
        hideContextPill();
      }, 5500);
    }

    function updateContextBadge(contextKey) {
      currentContextKey = contextKey || currentContextKey;
      if (!ctxBadge) return;
      const guide = PAGE_CONTEXT_GUIDES[currentContextKey];
      ctxBadge.textContent = guide ? guide.title : pageFile;
    }

    function appendChatMessage(role, content, extra = {}) {
      const row = document.createElement('div');
      row.className = `vc-chat-row ${role === 'user' ? 'is-user' : 'is-bot'}`;

      const bubble = document.createElement('div');
      bubble.className = 'vc-chat-bubble';
      if (role === 'user') {
        bubble.textContent = content;
      } else {
        bubble.innerHTML = formatBotMarkdown(content);
      }
      row.appendChild(bubble);

      if (role === 'bot' && Array.isArray(extra.actions) && extra.actions.length > 0) {
        const actWrap = document.createElement('div');
        actWrap.className = 'vc-chat-actions';
        extra.actions.forEach(act => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'vc-chat-action-btn';
          btn.textContent = act.label;
          btn.addEventListener('click', () => {
            closeModal();
            if (act.page === 'mobile.html' && pageFile === 'mobile.html' && act.view && typeof window.__vcMobileSwitchView === 'function') {
              window.__vcMobileSwitchView(act.view);
            } else if (act.page) {
              window.location.href = act.page + (act.view ? `#${act.view}` : '');
            }
          });
          actWrap.appendChild(btn);
        });
        row.appendChild(actWrap);
      }

      if (role === 'bot' && Array.isArray(extra.suggestions) && extra.suggestions.length > 0) {
        const sugWrap = document.createElement('div');
        sugWrap.className = 'vc-chat-suggestions';
        extra.suggestions.forEach(sug => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'vc-chat-suggest-btn';
          btn.textContent = sug;
          btn.addEventListener('click', () => sendChatQuestion(sug));
          sugWrap.appendChild(btn);
        });
        row.appendChild(sugWrap);
      }

      chatFeed.appendChild(row);
      requestAnimationFrame(() => {
        if (role === 'user') {
          chatFeed.scrollTop = chatFeed.scrollHeight;
        } else {
          chatFeed.scrollTop = Math.max(0, row.offsetTop - 14);
        }
      });
      return row;
    }

    function appendTypingIndicator() {
      const row = document.createElement('div');
      row.className = 'vc-chat-row is-bot';
      row.innerHTML = `<div class="vc-chat-bubble"><div class="vc-typing-dots"><span></span><span></span><span></span></div></div>`;
      chatFeed.appendChild(row);
      chatFeed.scrollTop = chatFeed.scrollHeight;
      return row;
    }

    function localClientFallbackReply(question) {
      const guide = PAGE_CONTEXT_GUIDES[currentContextKey];
      const ctxIntro = guide ? `Saat ini Anda berada di **${guide.title}**: ${guide.text}` : '';
      return {
        reply: `${ctxIntro}\n\nPertanyaan Anda: *"${question}"*. Pastikan koneksi server aktif agar saya dapat memberikan jawaban lengkap untuk fitur Scan QR, Gyroscope/Trackpad, Anotasi, Export PNG/PDF, Kuis, dan RBAC 3 Role.`,
        suggestions: ['Jelaskan halaman ini', 'Cara mulai presentasi', 'Apa saja semua fitur?'],
        actions: []
      };
    }

    async function sendChatQuestion(rawText) {
      const text = String(rawText || '').trim();
      if (!text) return;

      appendChatMessage('user', text);
      chatHistory.push({ role: 'user', text });
      if (chatHistory.length > 14) chatHistory.shift();

      const typingRow = appendTypingIndicator();
      const token = (() => {
        try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
      })();
      const userRole = decodeUserRoleFromToken();

      try {
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            message: text,
            currentPage: pageFile,
            currentMenu: currentContextKey,
            role: userRole,
            history: chatHistory.slice(-8)
          })
        });
        const data = await res.json();
        typingRow.remove();

        if (data && data.success && data.reply) {
          chatHistory.push({ role: 'assistant', text: data.reply });
          appendChatMessage('bot', data.reply, {
            suggestions: data.suggestions || [],
            actions: data.actions || []
          });
        } else {
          const fb = localClientFallbackReply(text);
          appendChatMessage('bot', fb.reply, fb);
        }
      } catch (err) {
        typingRow.remove();
        const fb = localClientFallbackReply(text);
        appendChatMessage('bot', fb.reply, fb);
      }
    }

    function openModal(initialQuestion = '') {
      hideContextPill();
      modal.classList.remove('hidden');

      if (!chatFeed.children.length) {
        const guide = PAGE_CONTEXT_GUIDES[currentContextKey];
        const roleName = decodeUserRoleFromToken().toUpperCase();
        const roleHint = roleName !== 'GUEST' ? ` (Role aktif: **${roleName}**)` : '';
        const intro = guide
          ? `Halo! Saya **Vee**, asisten chatbot AI VirtualClicker${roleHint}.\n\n**${guide.title}:** ${guide.text}\n\nSilakan ketik pertanyaan apa saja mengenai cara penggunaan, fitur, atau kendala di website ini!`
          : `Halo! Saya **Vee**, asisten chatbot AI VirtualClicker${roleHint}. Tanyakan apa saja tentang fitur website ini!`;

        appendChatMessage('bot', intro, {
          suggestions: [
            'Jelaskan semua fitur website',
            'Bagaimana cara mulai presentasi?',
            'Apa beda Admin, Dosen, dan Mahasiswa?'
          ]
        });
      }

      if (initialQuestion) {
        sendChatQuestion(initialQuestion);
      }
    }

    function closeModal() {
      modal.classList.add('hidden');
    }

    // Event bindings
    fabBtn.addEventListener('click', () => openModal());
    dockTabBtn.addEventListener('click', () => {
      setDockedState(false);
      openModal();
    });
    btnCloseModal.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
    btnDockEdge.addEventListener('click', () => {
      closeModal();
      setDockedState(true);
    });
    chkAuto.addEventListener('change', () => setAutoExplain(chkAuto.checked));
    pillCloseBtn.addEventListener('click', hideContextPill);
    pillMuteBtn.addEventListener('click', () => {
      setAutoExplain(false);
    });
    pillAskBtn.addEventListener('click', () => {
      const guide = PAGE_CONTEXT_GUIDES[currentContextKey];
      openModal(guide ? `Jelaskan detail menu ${guide.title}` : 'Jelaskan halaman ini');
    });

    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = chatInput.value.trim();
      if (!val) return;
      chatInput.value = '';
      sendChatQuestion(val);
    });

    // Tutup pill otomatis jika user mulai berinteraksi atau scroll agar tidak pernah menghalangi
    document.addEventListener('pointerdown', (e) => {
      if (!pill.classList.contains('hidden') && !widget.contains(e.target)) {
        hideContextPill();
      }
    }, { passive: true });
    window.addEventListener('scroll', hideContextPill, { passive: true });

    // ==========================================
    // AUTO-DETECTOR HALAMAN & PERPINDAHAN MENU
    // ==========================================
    function detectInitialAndObserve() {
      if (pageFile === 'controller.html') {
        const appRoot = document.getElementById('controller-app');
        const tabGyro = document.getElementById('tab-gyro');
        const tabTrackpad = document.getElementById('tab-trackpad');
        const cloudBtn = document.getElementById('btn-action-cloud-files');
        const modalJoin = document.getElementById('modal-join');
        const aimBtn = document.getElementById('air-aim-button');
        const padArea = document.getElementById('trackpad-area');

        const syncStealth = () => {
          const isExpanded = Boolean(appRoot && appRoot.classList.contains('mirror-expanded'));
          const isJoinOpen = Boolean(modalJoin && !modalJoin.classList.contains('hidden'));
          widget.classList.toggle('vc-ai-stealth', isExpanded || isJoinOpen);
        };
        if (appRoot && typeof MutationObserver !== 'undefined') {
          new MutationObserver(syncStealth).observe(appRoot, { attributes: true, attributeFilter: ['class'] });
        }
        if (modalJoin && typeof MutationObserver !== 'undefined') {
          new MutationObserver(syncStealth).observe(modalJoin, { attributes: true, attributeFilter: ['class'] });
        }
        syncStealth();

        const setTouchStealth = (active) => widget.classList.toggle('vc-ai-stealth', active);
        [aimBtn, padArea].forEach(el => {
          if (!el) return;
          el.addEventListener('touchstart', () => setTouchStealth(true), { passive: true });
          el.addEventListener('touchend', () => setTimeout(() => setTouchStealth(false), 350), { passive: true });
        });

        if (tabGyro) tabGyro.addEventListener('click', () => explainContext('controller:gyro'));
        if (tabTrackpad) tabTrackpad.addEventListener('click', () => explainContext('controller:trackpad'));
        if (cloudBtn) cloudBtn.addEventListener('click', () => explainContext('controller:files'));

        setTimeout(() => {
          const activeTrackpad = tabTrackpad && tabTrackpad.classList.contains('active');
          explainContext(activeTrackpad ? 'controller:trackpad' : 'controller:gyro');
        }, 650);
      } else if (pageFile === 'campus.html') {
        const activeRoomView = document.getElementById('active-room-view');
        const detectCampus = () => {
          const inRoom = activeRoomView && !activeRoomView.classList.contains('hidden');
          explainContext(inRoom ? 'campus:room' : 'campus:lobby');
        };
        if (activeRoomView && typeof MutationObserver !== 'undefined') {
          new MutationObserver(detectCampus).observe(activeRoomView, { attributes: true, attributeFilter: ['class'] });
        }
        setTimeout(detectCampus, 700);
      } else if (pageFile === 'admin.html') {
        const specModal = document.getElementById('modal-spectator');
        const detectAdmin = () => {
          const inSpec = specModal && !specModal.classList.contains('hidden');
          explainContext(inSpec ? 'admin:spectator' : 'admin:dashboard');
        };
        if (specModal && typeof MutationObserver !== 'undefined') {
          new MutationObserver(detectAdmin).observe(specModal, { attributes: true, attributeFilter: ['class'] });
        }
        setTimeout(detectAdmin, 700);
      } else if (pageFile === 'index.html') {
        const modalPicker = document.getElementById('modal-role-picker');
        const modalAuth = document.getElementById('modal-auth');
        const modalFiles = document.getElementById('modal-my-files');
        const blackScreen = document.getElementById('black-screen');

        const syncHostState = () => {
          const isFs = Boolean(document.fullscreenElement);
          const isBlack = Boolean(blackScreen && blackScreen.classList.contains('active'));
          widget.classList.toggle('vc-ai-stealth', isFs || isBlack);
        };
        document.addEventListener('fullscreenchange', syncHostState);
        if (blackScreen && typeof MutationObserver !== 'undefined') {
          new MutationObserver(syncHostState).observe(blackScreen, { attributes: true, attributeFilter: ['class'] });
        }

        const detectHost = () => {
          if (modalFiles && !modalFiles.classList.contains('hidden')) {
            explainContext('host:myfiles');
          } else if (modalPicker && !modalPicker.classList.contains('hidden')) {
            explainContext('host:picker');
          } else if (modalAuth && !modalAuth.classList.contains('hidden')) {
            explainContext('host:auth');
          } else {
            explainContext('host:stage');
          }
        };

        [modalPicker, modalAuth, modalFiles].forEach(el => {
          if (el && typeof MutationObserver !== 'undefined') {
            new MutationObserver(detectHost).observe(el, { attributes: true, attributeFilter: ['class'] });
          }
        });
        setTimeout(detectHost, 1750);
      }
    }

    function explainContext(contextKey, opts = {}) {
      updateContextBadge(contextKey);
      if (opts.silent) return;
      showContextPill(contextKey, opts.title, opts.text);
    }

    window.vcAiAssistant = {
      explainContext,
      openChat: (q) => openModal(q || ''),
      ask: (q) => openModal(q),
      setAutoExplain
    };

    detectInitialAndObserve();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAssistant);
  } else {
    initAssistant();
  }
})();
