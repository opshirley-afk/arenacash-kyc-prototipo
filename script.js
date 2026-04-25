'use strict';

/* ══════════════════════════════════════════════════════════
   ArenaCash KYC Prototype — script.js
   ══════════════════════════════════════════════════════════ */

// ── Analytics ─────────────────────────────────────────────
function track(eventName, props = {}) {
  console.log('[ArenaCash Analytics]', eventName, {
    user_id: 'usr_demo_001',
    plan_type: 'free',
    ...props,
    timestamp: new Date().toISOString(),
  });
}

const SCREEN_EVENTS = {
  1: { name: 'kyc_documents_screen',  props: { kyc_step: 'documents' } },
  2: { name: 'kyc_processing_screen', props: { kyc_step: 'processing', document_type: () => S.docType, kyc_progress_pct: () => Math.round(S.progress), current_kyc_step: 'verificando' } },
  3: { name: 'kyc_approved_screen',   props: { kyc_step: 'approved', document_type: () => S.docType } },
};

// ── State ─────────────────────────────────────────────────
const S = {
  screen:        1,
  history:       [1],
  docType:       'CNH',
  uploads:       { frente: true, verso: false, selfie: false },
  progress:      42,
  progressTimer: null,
  toastTimer:    null,
};

const CLOCK = { 1: '09:41', 2: '10:07', 3: '13:23' };
const UPLOAD_FILENAMES = {
  frente: () => S.docType.toLowerCase() + '_frente.jpg',
  verso:  () => S.docType.toLowerCase() + '_verso.jpg',
  selfie: () => 'selfie.jpg',
};
const UPLOAD_PLACEHOLDERS = {
  frente: 'Toque para adicionar',
  verso:  'Toque para adicionar',
  selfie: 'Rosto e documento visíveis na mesma foto',
};
const UPLOAD_LABELS = {
  frente: 'Frente',
  verso:  'Verso',
  selfie: 'Selfie segurando o documento',
  selfie_done: 'Selfie enviada',
};

// ── Navigation ────────────────────────────────────────────
function navigate(to) {
  if (to === S.screen) return;

  const fromEl = document.getElementById('screen-' + S.screen);
  const toEl   = document.getElementById('screen-' + to);
  if (!fromEl || !toEl) return;

  const forward = to > S.screen;

  if (forward) {
    S.history.push(to);
    // exit: slide left
    fromEl.classList.add('exit');
    fromEl.classList.remove('active');
    toEl.classList.add('active');
    setTimeout(() => fromEl.classList.remove('exit'), 340);
  } else {
    // back: current slides right, previous comes from left
    fromEl.classList.remove('active');
    fromEl.style.transition = 'transform 300ms cubic-bezier(0.2,0.6,0.2,1)';
    fromEl.style.transform  = 'translateX(100%)';

    toEl.style.transition = 'none';
    toEl.style.transform  = 'translateX(-30%)';
    toEl.classList.add('active');

    requestAnimationFrame(() => requestAnimationFrame(() => {
      toEl.style.transition = 'transform 300ms cubic-bezier(0.2,0.6,0.2,1)';
      toEl.style.transform  = '';
    }));

    setTimeout(() => {
      fromEl.classList.remove('active');
      fromEl.style.transition = '';
      fromEl.style.transform  = '';
    }, 320);
  }

  S.screen = to;
  onScreenEnter(to);
}

function goBack() {
  if (S.history.length <= 1) return;
  S.history.pop();
  navigate(S.history[S.history.length - 1]);
}

function onScreenEnter(n) {
  updateClock(n);
  if (n === 2) startProgress();
  if (n === 3) animateSuccessEntry();

  const ev = SCREEN_EVENTS[n];
  if (ev) {
    const resolved = Object.fromEntries(
      Object.entries(ev.props).map(([k, v]) => [k, typeof v === 'function' ? v() : v])
    );
    track(ev.name, resolved);
  }
}

// ── Upload interaction ────────────────────────────────────
function toggleUpload(id, side) {
  const zone = document.getElementById(id);
  if (!zone) return;

  const nowUploaded = !zone.classList.contains('uploaded');

  if (side === 'selfie') {
    track('selfie_click', {
      document_type: S.docType.toLowerCase(),
      photos_completed_count: Object.values(S.uploads).filter(Boolean).length,
    });
  } else {
    track('document_photo_click', {
      photo_side: side,
      document_type: S.docType.toLowerCase(),
      already_has_photo: S.uploads[side],
    });
  }

  zone.classList.toggle('uploaded', nowUploaded);
  S.uploads[side] = nowUploaded;

  if (nowUploaded) {
    track('document_photo_uploaded', {
      photo_side: side,
      document_type: S.docType.toLowerCase(),
      file_name: UPLOAD_FILENAMES[side](),
      attempt_count: 1,
    });
  }

  const iconContainer = zone.querySelector('.upload-icon') || zone.querySelector('.upload-icon-lg');
  const iconEl        = iconContainer ? iconContainer.querySelector('svg') : null;
  const titleEl       = zone.querySelector('.upload-title');
  const hintEl        = zone.querySelector('.upload-hint');

  if (nowUploaded) {
    if (iconEl) setSvg(iconEl, 'check');
    if (titleEl) titleEl.textContent = side === 'selfie' ? UPLOAD_LABELS.selfie_done : UPLOAD_LABELS[side];
    if (hintEl)  hintEl.textContent  = UPLOAD_FILENAMES[side]();
  } else {
    if (iconEl) setSvg(iconEl, side === 'selfie' ? 'camera' : 'plus');
    if (titleEl) titleEl.textContent = UPLOAD_LABELS[side] || '';
    if (hintEl)  hintEl.textContent  = UPLOAD_PLACEHOLDERS[side] || '';
  }

  // clear error border if it was set
  zone.style.borderColor = '';
  updateSendBtn();
}

const SVG_PATHS = {
  check:  '<polyline points="20 6 9 17 4 12"/>',
  plus:   '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  camera: '<circle cx="12" cy="10" r="3"/><path d="M7 22v-1a5 5 0 0 1 10 0v1"/><path d="M5 8a2 2 0 0 1 2-2h1l1-2h6l1 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/>',
};

function setSvg(el, type) {
  el.setAttribute('viewBox', '0 0 24 24');
  el.innerHTML = SVG_PATHS[type] || '';
}

function updateSendBtn() {
  const btn = document.getElementById('btn-send');
  if (!btn) return;

  const done = S.uploads.frente && S.uploads.verso && S.uploads.selfie;
  btn.disabled = !done;

  const missing = [S.uploads.frente, S.uploads.verso, S.uploads.selfie].filter(v => !v).length;
  if (done) {
    btn.innerHTML = `
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="white" stroke-width="2">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
        <polyline points="17 8 12 3 7 8"/>
        <line x1="12" y1="3" x2="12" y2="15"/>
      </svg>
      Enviar documentos`;
  } else {
    btn.innerHTML = `Adicione mais ${missing} ${missing === 1 ? 'foto' : 'fotos'}`;
  }
}

// ── Doc type selector ─────────────────────────────────────
function selectDoc(btn) {
  const previous = S.docType;
  document.querySelectorAll('#doc-types .doc-opt')
    .forEach(b => b.classList.remove('selected'));
  btn.classList.add('selected');
  S.docType = btn.textContent.trim();

  track('document_type_selected', {
    document_type: S.docType.toLowerCase(),
    previous_type: previous.toLowerCase(),
  });

  // Update filenames for already-uploaded zones
  if (S.uploads.frente) {
    const h = document.querySelector('#up-frente .upload-hint');
    if (h) h.textContent = UPLOAD_FILENAMES.frente();
  }
  if (S.uploads.verso) {
    const h = document.querySelector('#up-verso .upload-hint');
    if (h) h.textContent = UPLOAD_FILENAMES.verso();
  }
}

// ── Confirmation modal (bottom sheet) ────────────────────
function sendDocs() {
  const allDone = S.uploads.frente && S.uploads.verso && S.uploads.selfie;
  if (!allDone) {
    showToast('Adicione todos os documentos antes de continuar.');
    flashMissing();
    return;
  }
  openModal();
}

function flashMissing() {
  const map = { frente: 'up-frente', verso: 'up-verso', selfie: 'up-selfie' };
  Object.entries(S.uploads).forEach(([side, uploaded]) => {
    if (!uploaded) {
      const zone = document.getElementById(map[side]);
      if (!zone) return;
      zone.style.borderColor = 'var(--error)';
      zone.style.borderStyle = 'solid';
      setTimeout(() => { zone.style.borderColor = ''; zone.style.borderStyle = ''; }, 1600);
    }
  });
}

function openModal() {
  const overlay = document.getElementById('modal-overlay');
  if (!overlay) return;

  track('kyc_confirm_modal_view', { document_type: S.docType.toLowerCase() });

  // Populate checklist
  document.getElementById('modal-doctype').textContent  = S.docType;
  document.getElementById('modal-frente').textContent   = UPLOAD_FILENAMES.frente();
  document.getElementById('modal-verso').textContent    = UPLOAD_FILENAMES.verso();
  document.getElementById('modal-selfie').textContent   = UPLOAD_FILENAMES.selfie();

  overlay.classList.add('show');
}

function closeModal() {
  const overlay = document.getElementById('modal-overlay');
  if (overlay) overlay.classList.remove('show');
}

function confirmSend() {
  track('kyc_submitted', {
    document_type: S.docType.toLowerCase(),
    has_selfie: S.uploads.selfie,
    attempt_number: 1,
  });
  closeModal();
  const btn = document.getElementById('btn-send');
  if (btn) {
    btn.innerHTML = `
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="white" stroke-width="2">
        <circle cx="12" cy="12" r="10" stroke-dasharray="60" stroke-dashoffset="60"
          style="animation:spin 0.8s linear infinite;transform-origin:center"/>
      </svg>
      Enviando...`;
    btn.disabled = true;
  }
  setTimeout(() => navigate(2), 900);
}

// ── Progress bar (screen 2) ───────────────────────────────
function startProgress() {
  if (S.progressTimer) return;
  S.progressTimer = setInterval(() => {
    if (S.progress >= 88) return;
    S.progress = Math.min(S.progress + Math.random() * 3.5, 88);
    const pct = Math.round(S.progress);
    const bar = document.getElementById('ap-bar');
    const lbl = document.getElementById('ap-pct');
    if (bar) bar.style.width = pct + '%';
    if (lbl) lbl.textContent = pct + '%';
  }, 1800);
}

// ── Screen 3: success entry animation ────────────────────
function animateSuccessEntry() {
  const check = document.querySelector('.success-check');
  if (check) {
    check.style.animation = 'none';
    void check.offsetWidth; // reflow
    check.style.animation = '';
  }
}

// ── Toast ─────────────────────────────────────────────────
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('show');
  void t.offsetWidth;
  t.classList.add('show');
  clearTimeout(S.toastTimer);
  S.toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

// ── Clock ─────────────────────────────────────────────────
function updateClock(n) {
  const el = document.getElementById('clock-' + n);
  if (el) el.textContent = CLOCK[n] || liveTime();
}
function liveTime() {
  const d = new Date();
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

// ── Init ──────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Restore initial upload state (frente pre-uploaded as demo)
  const frenteZone = document.getElementById('up-frente');
  if (frenteZone && frenteZone.classList.contains('uploaded')) {
    S.uploads.frente = true;
  }

  updateSendBtn();
  updateClock(1);

  // Close modal on overlay background click
  const overlay = document.getElementById('modal-overlay');
  if (overlay) {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) {
        track('kyc_modal_close', { document_type: S.docType.toLowerCase(), close_method: 'background' });
        closeModal();
      }
    });
  }

  // Keyboard: Escape closes modal
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      track('kyc_modal_close', { document_type: S.docType.toLowerCase(), close_method: 'keyboard_esc' });
      closeModal();
    }
  });

  // ── Modal: X button e Revisar ────────────────────────────
  document.querySelector('.modal-close')?.addEventListener('click', () => {
    track('kyc_modal_close', { document_type: S.docType.toLowerCase(), close_method: 'x_button' });
  });
  document.querySelector('.btn-secondary')?.addEventListener('click', () => {
    track('kyc_review_click', { document_type: S.docType.toLowerCase() });
  });

  // ── Tela 1: Back + Enviar mais tarde ────────────────────
  document.querySelector('#screen-1 .back-btn')?.addEventListener('click', () => {
    track('back_btn_click', { from_screen: 'kyc_documents_screen', kyc_step: 'documents' });
  });
  document.querySelector('#screen-1 .btn-tertiary')?.addEventListener('click', () => {
    track('kyc_skip_click', {
      kyc_step: 'documents',
      document_type: S.docType.toLowerCase(),
      photos_uploaded_count: Object.values(S.uploads).filter(Boolean).length,
    });
  });

  // ── Tela 1: Nav bar ──────────────────────────────────────
  const nav1 = document.querySelectorAll('#screen-1 .nav-item');
  const NAV_LABELS_1 = ['home', 'investir', 'carteira', 'perfil'];
  nav1.forEach((el, i) => {
    el.addEventListener('click', () => {
      track('nav_' + NAV_LABELS_1[i] + '_click', { from_screen: 'kyc_documents_screen', kyc_step: 'documents' });
    });
  });

  // ── Tela 2: Back + CTAs + cards ─────────────────────────
  document.querySelector('#screen-2 .back-btn')?.addEventListener('click', () => {
    track('back_btn_click', { from_screen: 'kyc_processing_screen', kyc_step: 'processing' });
  });
  document.querySelector('#screen-2 .btn-primary')?.addEventListener('click', () => {
    track('kyc_simulate_approval_click', {
      current_kyc_step: 'verificando',
      kyc_progress_pct: Math.round(S.progress),
    });
  });
  document.querySelector('#screen-2 .btn-tertiary')?.addEventListener('click', () => {
    track('kyc_notifications_click', {
      document_type: S.docType.toLowerCase(),
      current_kyc_step: 'verificando',
      kyc_progress_pct: Math.round(S.progress),
    });
  });

  const exploreCards = document.querySelectorAll('#screen-2 .explore-card');
  const EXPLORE_TYPES = ['simulador_rendimentos', 'guia_produtos'];
  exploreCards.forEach((card, i) => {
    card.addEventListener('click', () => {
      track('explore_card_click', {
        content_type: EXPLORE_TYPES[i],
        from_screen: 'kyc_processing_screen',
      });
    });
  });

  const nav2 = document.querySelectorAll('#screen-2 .nav-item');
  const NAV_LABELS_2 = ['home', 'investir', 'carteira', 'perfil'];
  nav2.forEach((el, i) => {
    el.addEventListener('click', () => {
      track('nav_' + NAV_LABELS_2[i] + '_click', { from_screen: 'kyc_processing_screen' });
    });
  });

  // ── Tela 3: Produtos + CTAs + nav ───────────────────────
  const productCards = document.querySelectorAll('#screen-3 .product-card');
  const PRODUCTS = [
    { asset_type: 'cdb',           asset_name: 'CDB Banco XP',      asset_rate: '13.2%', rate_label: '103% CDI' },
    { asset_type: 'lci',           asset_name: 'LCI Itaú',           asset_rate: '11.8%', rate_label: '92% CDI'  },
    { asset_type: 'tesouro_direto', asset_name: 'Tesouro Selic 2029', asset_rate: '12.9%', rate_label: 'Selic+0.14%' },
  ];
  productCards.forEach((card, i) => {
    card.addEventListener('click', () => {
      track('product_card_click', {
        ...PRODUCTS[i],
        position_in_list: i + 1,
        entry_point: 'kyc_approved_screen',
      });
    });
  });

  document.querySelector('#screen-3 .btn-primary')?.addEventListener('click', () => {
    track('first_investment_click', { entry_point: 'kyc_approved_screen', plan_type: 'free' });
  });
  document.querySelector('#screen-3 .btn-tertiary')?.addEventListener('click', () => {
    track('product_catalog_click', { entry_point: 'kyc_approved_screen' });
  });

  const nav3 = document.querySelectorAll('#screen-3 .nav-item');
  const NAV_LABELS_3 = ['home', 'investir', 'carteira', 'perfil'];
  nav3.forEach((el, i) => {
    el.addEventListener('click', () => {
      track('nav_' + NAV_LABELS_3[i] + '_click', { from_screen: 'kyc_approved_screen' });
    });
  });

  // ── Screen view inicial ──────────────────────────────────
  track('kyc_documents_screen', { kyc_step: 'documents', document_type_preselected: S.docType.toLowerCase() });
});
