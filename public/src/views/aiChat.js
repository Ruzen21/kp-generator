import { escapeHtml } from '../render/format.js';
import { icons } from '../render/icons.js';
import {
  applyAiActions,
  getActiveProposal,
  notify,
  scheduleServerSave,
  showToast,
  state,
} from '../state/store.js';

let activeRecognition = null;
let isRecording = false;

export function renderAiDrawer(rootEl) {
  if (!rootEl) return;
  if (!state.aiOpen) {
    rootEl.innerHTML = '';
    return;
  }

  const proposal = getActiveProposal();
  const history = Array.isArray(proposal?.chatHistory) ? proposal.chatHistory : [];
  const speechSupported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  rootEl.innerHTML = `
    <div class="ai-drawer" role="complementary" aria-label="ИИ-помощник по КП">
      <div class="ai-drawer-head">
        <div class="ai-head-title">
          <div class="ai-head-icon">${icons.bot}</div>
          <div>
            <div style="font-weight:600; font-size:14px; color:var(--deep);">ИИ-помощник по КП</div>
            <div style="font-size:11.5px; color:var(--muted);">
              ${state.aiConfigured
                ? `Подключена модель: ${escapeHtml(state.aiModel || 'AI API')}`
                : 'Локальный режим команд (вставьте AI_API_KEY в .env для полного ИИ)'}
            </div>
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-icon" id="ai-close" title="Скрыть чат">${icons.close}</button>
      </div>

      <div class="ai-messages" id="ai-messages">
        ${history.length === 0 ? `
          <div class="ai-empty">
            <div class="ai-empty-title">Надиктуйте или напишите задачу для этого КП</div>
            <p>Можно скинуть ТЗ (DOCX, PDF, XLSX), смету или фото, а также управлять сайтом голосом — нейронка сама заполнит поля и переключит тумблеры.</p>
            <div class="ai-chips">
              <button type="button" class="ai-chip" data-chip="Клиент Умикон, завод, 5000 м², 10 клинеров, ставка 320 ₽/ч, с НДС">Заполнить завод Умикон</button>
              <button type="button" class="ai-chip" data-chip="Переключи на ИП без НДС и покажи суммы по каждой статье">Без НДС + суммы по статьям</button>
              <button type="button" class="ai-chip" data-chip="Сделай три пакета КП: Эконом, Стандарт и Премиум">Сделать 3 пакета КП</button>
              <button type="button" class="ai-chip" data-chip="Поставь в контакты менеджера Александру">Контакт менеджера</button>
            </div>
          </div>
        ` : history.map((m) => `
          <div class="ai-msg ${m.role === 'user' ? 'user' : 'assistant'}">
            <div class="ai-bubble">${escapeHtml(m.text).replace(/\n/g, '<br>')}</div>
            ${Array.isArray(m.files) && m.files.length ? `
              <div class="ai-msg-files">${m.files.map((f) => `<span class="badge badge-info">${escapeHtml(f)}</span>`).join('')}</div>
            ` : ''}
            ${Array.isArray(m.applied) && m.applied.length ? `
              <div class="ai-msg-applied">
                ${icons.check} Обновлено в КП: ${m.applied.map((a) => escapeHtml(a)).join(', ')}
              </div>
            ` : ''}
          </div>
        `).join('')}
        ${state.aiSending ? `
          <div class="ai-msg assistant">
            <div class="ai-bubble ai-typing">Думаю и обновляю КП…</div>
          </div>
        ` : ''}
      </div>

      ${state.aiAttachments.length ? `
        <div class="ai-attach-bar">
          ${state.aiAttachments.map((att, idx) => `
            <span class="ai-attach-pill">
              ${escapeHtml(att.name)}
              <button type="button" data-rm-att="${idx}" title="Убрать">×</button>
            </span>
          `).join('')}
        </div>
      ` : ''}

      <div class="ai-input-wrap">
        <input type="file" id="ai-file-input" accept=".docx,.pdf,.xlsx,.txt,.md,.csv,image/*" multiple hidden>
        <div class="ai-input-tools">
          <button type="button" class="btn btn-sm btn-icon" id="ai-attach-btn" title="Прикрепить ТЗ (DOCX, PDF, XLSX) или фото">
            ${icons.paperclip}
          </button>
          <button type="button" class="btn btn-sm btn-icon ${isRecording ? 'recording' : ''}" id="ai-mic-btn" title="${speechSupported ? 'Надиктовать голосом (RU)' : 'Голосовой ввод поддерживается в Chrome / Edge'}" ${speechSupported ? '' : 'disabled'}>
            ${icons.mic}
          </button>
        </div>
        <textarea class="ai-textarea" id="ai-input" rows="2" placeholder="Напишите или нажмите микрофон и надиктуйте…">${escapeHtml(state.aiDraft)}</textarea>
        <button type="button" class="btn btn-primary btn-sm ai-send-btn" id="ai-send-btn" ${state.aiSending ? 'disabled' : ''}>
          ${icons.send}
        </button>
      </div>
    </div>
  `;

  const msgBox = rootEl.querySelector('#ai-messages');
  if (msgBox) msgBox.scrollTop = msgBox.scrollHeight;

  bindAiEvents(rootEl);
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      resolve({ dataUrl: res, base64: comma >= 0 ? res.slice(comma + 1) : res });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function handleAttachmentsUpload(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;

  for (const file of files) {
    try {
      if (file.type.startsWith('image/')) {
        const { dataUrl } = await fileToBase64(file);
        state.aiAttachments.push({ name: file.name, kind: 'image', dataUrl });
        showToast(`Фото «${file.name}» прикреплено`);
      } else if (state.serverOnline) {
        const { base64 } = await fileToBase64(file);
        const resp = await fetch('./api/parse-tz', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: file.name, contentBase64: base64 }),
        });
        if (!resp.ok) throw new Error('Не удалось прочитать файл');
        const data = await resp.json();
        const text = data.tz?.rawText || JSON.stringify(data.tz?.zones || []);
        state.aiAttachments.push({ name: file.name, kind: 'doc', text });
        showToast(`Документ «${file.name}» распознан (${data.tz?.extractedChars || text.length} симв.)`);
      } else {
        const text = await file.text();
        state.aiAttachments.push({ name: file.name, kind: 'doc', text: text.slice(0, 25000) });
        showToast(`Файл «${file.name}» прикреплён`);
      }
    } catch (err) {
      showToast(`Ошибка чтения ${file.name}: ${err.message}`, 'warn');
    }
  }
  notify();
}

async function sendAiMessage(customText = null) {
  const proposal = getActiveProposal();
  if (!proposal || state.aiSending) return;

  const text = (customText !== null ? customText : state.aiDraft).trim();
  const attachments = [...state.aiAttachments];
  if (!text && !attachments.length) return;

  if (!Array.isArray(proposal.chatHistory)) proposal.chatHistory = [];
  proposal.chatHistory.push({
    role: 'user',
    text: text || 'Разбери приложенные файлы и заполни КП.',
    files: attachments.map((a) => a.name),
    ts: Date.now(),
  });

  state.aiDraft = '';
  state.aiAttachments = [];
  state.aiSending = true;
  scheduleServerSave(proposal);
  notify();

  try {
    const resp = await fetch('./api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        proposal,
        messages: proposal.chatHistory,
        attachments,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.error || `HTTP ${resp.status}`);

    const applied = applyAiActions(data.actions || []);
    const freshProp = getActiveProposal();
    if (!Array.isArray(freshProp.chatHistory)) freshProp.chatHistory = [];
    freshProp.chatHistory.push({
      role: 'assistant',
      text: data.reply || 'Готово.',
      applied,
      ts: Date.now(),
    });
    scheduleServerSave(freshProp);
  } catch (err) {
    const freshProp = getActiveProposal();
    if (!Array.isArray(freshProp.chatHistory)) freshProp.chatHistory = [];
    freshProp.chatHistory.push({
      role: 'assistant',
      text: state.serverOnline
        ? `Не удалось получить ответ ИИ: ${err.message}`
        : 'ИИ-чат работает при запущенном сервере (node server.mjs или Timeweb).',
      ts: Date.now(),
    });
  } finally {
    state.aiSending = false;
    notify();
  }
}

function toggleVoiceInput(rootEl) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showToast('Голосовой ввод работает в Chrome и Edge', 'warn');
    return;
  }

  if (isRecording && activeRecognition) {
    activeRecognition.stop();
    isRecording = false;
    renderAiDrawer(rootEl);
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = 'ru-RU';
  recognition.continuous = true;
  recognition.interimResults = true;

  const baseDraft = state.aiDraft ? `${state.aiDraft.trim()} ` : '';
  let finalChunk = '';

  recognition.onresult = (event) => {
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const tr = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalChunk += `${tr} `;
      else interim += tr;
    }
    state.aiDraft = (baseDraft + finalChunk + interim).trim();
    const ta = rootEl.querySelector('#ai-input');
    if (ta) ta.value = state.aiDraft;
  };

  recognition.onerror = () => {
    isRecording = false;
    activeRecognition = null;
    renderAiDrawer(rootEl);
  };

  recognition.onend = () => {
    isRecording = false;
    activeRecognition = null;
    renderAiDrawer(rootEl);
  };

  activeRecognition = recognition;
  isRecording = true;
  recognition.start();
  showToast('Слушаю… Нажмите микрофон ещё раз, чтобы остановить');
  renderAiDrawer(rootEl);
}

function bindAiEvents(rootEl) {
  rootEl.querySelector('#ai-close')?.addEventListener('click', () => {
    if (isRecording && activeRecognition) activeRecognition.stop();
    notify({ aiOpen: false });
  });

  const input = rootEl.querySelector('#ai-input');
  input?.addEventListener('input', (e) => {
    state.aiDraft = e.target.value;
  });
  input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendAiMessage();
    }
  });

  rootEl.querySelector('#ai-send-btn')?.addEventListener('click', () => sendAiMessage());
  rootEl.querySelector('#ai-mic-btn')?.addEventListener('click', () => toggleVoiceInput(rootEl));

  const fileInput = rootEl.querySelector('#ai-file-input');
  rootEl.querySelector('#ai-attach-btn')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', (e) => handleAttachmentsUpload(e.target.files));

  rootEl.querySelectorAll('[data-rm-att]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.aiAttachments.splice(Number(btn.dataset.rmAtt), 1);
      notify();
    });
  });

  rootEl.querySelectorAll('[data-chip]').forEach((btn) => {
    btn.addEventListener('click', () => sendAiMessage(btn.dataset.chip));
  });
}
