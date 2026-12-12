import { INDUSTRIES } from '../data/company.js';
import { TZ_PRESETS, parseUploadedTextFile } from '../data/tzPresets.js';
import { calcReducedArea, escapeHtml, formatArea } from '../render/format.js';
import { icons } from '../render/icons.js';
import { createNewProposal, notify, showToast, state } from '../state/store.js';

const FREQ_LABELS = {
  daily5: 'Ежедневно 5/2 (22/мес)',
  daily6: 'Ежедневно 6/1 (26/мес)',
  daily7: 'Ежедневно 7/0 (30/мес)',
  twiceWeek: '2 раза в неделю (8,6/мес)',
  weekly: '1 раз в неделю (4,3/мес)',
  twiceMonth: '2 раза в месяц',
  monthly: '1 раз в месяц',
};

export function renderTzParserView(container) {
  const tz = state.tz;
  const calc = calcReducedArea(tz.zones, tz.workDaysPerWeek);
  const ind = INDUSTRIES[tz.industry] || INDUSTRIES.factory;

  container.innerHTML = `
    <header class="topbar">
      <div class="topbar-left">
        <h1 class="page-title">Разбор ТЗ и приведённая площадь</h1>
        <span class="badge badge-info">${escapeHtml(tz.fileName)}</span>
      </div>
      <div class="topbar-actions">
        <button class="btn btn-primary" id="tz-create-kp">${icons.arrowRight} Создать КП из этого ТЗ</button>
      </div>
    </header>

    <div class="view-scroll">
      <div class="dropzone" id="tz-dropzone">
        <div class="dropzone-info">
          <div class="dropzone-icon">${icons.upload}</div>
          <div>
            <div class="dropzone-title">Перетащите файл ТЗ сюда или выберите готовый пример</div>
            <div class="dropzone-sub">Поддерживаются DOCX, PDF, XLSX, TXT, MD, CSV — серверный разбор таблиц и площадей + перенос в КП</div>
          </div>
        </div>
        <div class="preset-row">
          <input type="file" id="tz-file-input" accept=".txt,.md,.csv,.pdf,.docx,.xlsx" hidden>
          <button class="btn" id="tz-browse-btn">${icons.upload} Загрузить файл</button>
          <button class="btn btn-subtle ${tz.id === 'stroydormash' ? 'active' : ''}" data-preset="stroydormash">ТЗ «Стройдормаш»</button>
          <button class="btn btn-subtle ${tz.id === 'sok' ? 'active' : ''}" data-preset="sok">ТЗ «Коворкинг SOK»</button>
        </div>
      </div>

      <div class="kpi-grid kpi-grid-4">
        <div class="kpi-card">
          <div class="kpi-head"><span>Общая площадь по ТЗ</span>${icons.building}</div>
          <div class="kpi-value tabular">${formatArea(calc.totalArea)}</div>
          <div class="kpi-sub">${tz.zones.length} зон и подразделений</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span>Приведённая площадь / день</span>${icons.list}</div>
          <div class="kpi-value tabular">${formatArea(calc.dailyReduced)}</div>
          <div class="kpi-sub">При графике ${tz.workDaysPerWeek} раб. дней в неделю</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span>Ориентир персонала</span>${icons.check}</div>
          <div class="kpi-value tabular">${calc.estCleaners4h} чел.</div>
          <div class="kpi-sub">На 4-часовую смену (или ${calc.estCleaners8h} чел. по 8 ч)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-head"><span>Определена отрасль</span>${icons.shield}</div>
          <div class="kpi-value" style="font-size:16px">${escapeHtml(ind.short)}</div>
          <div class="kpi-sub">${tz.legalEntity === 'ooo' ? 'Рекомендовано: ООО с НДС 22%' : 'Рекомендовано: ИП без НДС'}</div>
        </div>
      </div>

      <div class="tz-grid">
        <div class="panel-card">
          <div style="padding:14px 16px; border-bottom:1px solid var(--line); display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
            <div>
              <div style="font-weight:600; font-size:14.5px;">Ведомость помещений и площадей</div>
              <div style="font-size:12px; color:var(--muted);">Любую площадь или периодичность можно поправить прямо в таблице — приведённая площадь пересчитается сама</div>
            </div>
            <div style="display:flex; align-items:center; gap:8px;">
              <div class="segmented" id="tz-days-switch">
                <button type="button" data-days="5" class="${tz.workDaysPerWeek === 5 ? 'active' : ''}">5 дн/нед</button>
                <button type="button" data-days="6" class="${tz.workDaysPerWeek === 6 ? 'active' : ''}">6 дн/нед</button>
                <button type="button" data-days="7" class="${tz.workDaysPerWeek === 7 ? 'active' : ''}">7 дн/нед</button>
              </div>
              <button class="btn btn-sm btn-subtle" id="tz-add-zone">${icons.plus} Зона</button>
            </div>
          </div>

          <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Подразделение / зона</th>
                <th style="width:112px" class="num">Площадь, м²</th>
                <th style="width:176px">Периодичность</th>
                <th style="width:116px" class="num">Приведённая</th>
                <th style="width:42px"></th>
              </tr>
            </thead>
            <tbody>
              ${calc.rows.map((row, idx) => `
                <tr>
                  <td>
                    <input class="input" style="height:32px; font-size:13px;" data-z-name="${idx}" value="${escapeHtml(row.name)}">
                  </td>
                  <td>
                    <input class="input input-num" style="height:32px; font-size:13px;" type="number" step="0.1" data-z-area="${idx}" value="${row.area}">
                  </td>
                  <td>
                    <select class="select" style="height:32px; font-size:12.5px;" data-z-freq="${idx}">
                      ${Object.entries(FREQ_LABELS).map(([fk, fl]) => `
                        <option value="${fk}" ${row.frequency === fk ? 'selected' : ''}>${fl}</option>
                      `).join('')}
                    </select>
                  </td>
                  <td class="num"><strong>${formatArea(row.reducedDay)}</strong></td>
                  <td class="num">
                    <button class="btn btn-sm btn-icon" title="Удалить зону" data-z-del="${idx}">${icons.trash}</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          </div>
        </div>

        <div class="panel-card" style="padding:16px 18px;">
          <div style="font-weight:600; font-size:14.5px; color:var(--deep);">Извлечённые требования и риски ТЗ</div>
          <div style="font-size:12.5px; color:var(--muted); margin-top:3px;">Отмеченные пункты автоматически настроят опции при создании КП</div>

          <div class="form-grid" style="grid-template-columns:1fr; margin-top:12px;">
            <div class="field">
              <label for="tz-client-name">Заказчик</label>
              <input class="input" id="tz-client-name" value="${escapeHtml(tz.clientName)}">
            </div>
            <div class="field">
              <label for="tz-object-label">Адрес / объект</label>
              <input class="input" id="tz-object-label" value="${escapeHtml(tz.objectLabel)}">
            </div>
          </div>

          <div class="tz-req-list">
            ${tz.requirements.map((req, idx) => `
              <label class="tz-req-item">
                <input type="checkbox" data-req-idx="${idx}" ${req.checked ? 'checked' : ''}>
                <span>${escapeHtml(req.text)}</span>
              </label>
            `).join('')}
          </div>

          <button class="btn btn-primary" id="tz-create-kp-bottom" style="width:100%; margin-top:16px;">
            ${icons.arrowRight} Перенести в Конструктор КП
          </button>
        </div>
      </div>
    </div>
  `;

  bindTzEvents(container, calc);
}

function bindTzEvents(container, calc) {
  const dropzone = container.querySelector('#tz-dropzone');
  const fileInput = container.querySelector('#tz-file-input');

  const handleFile = (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (state.serverOnline) {
      const reader = new FileReader();
      reader.onload = async () => {
        const res = String(reader.result || '');
        const base64 = res.includes(',') ? res.split(',')[1] : '';
        try {
          const resp = await fetch('./api/parse-tz', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fileName: file.name, contentBase64: base64 }),
          });
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || 'Ошибка парсинга');
          state.tz = data.tz;
          showToast(`Файл «${file.name}» разобран на сервере (${data.tz.zones?.length || 0} зон)`);
          notify();
        } catch (err) {
          showToast(`Ошибка разбора: ${err.message}`, 'warn');
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    if (['txt', 'md', 'csv'].includes(ext)) {
      const reader = new FileReader();
      reader.onload = () => {
        state.tz = parseUploadedTextFile(file.name, String(reader.result || ''));
        showToast(`Файл «${file.name}» разобран локально`);
        notify();
      };
      reader.readAsText(file, 'utf-8');
    } else {
      const preset = file.name.toLowerCase().includes('sok') ? TZ_PRESETS.sok : TZ_PRESETS.stroydormash;
      state.tz = { ...structuredClone(preset), id: `up-${Date.now()}`, fileName: file.name };
      showToast(`Файл «${file.name}» загружен (полный разбор DOCX/PDF доступен при запущенном сервере)`);
      notify();
    }
  };

  container.querySelector('#tz-browse-btn')?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', (e) => handleFile(e.target.files?.[0]));

  dropzone?.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('drag-over'); });
  dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
  dropzone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    handleFile(e.dataTransfer?.files?.[0]);
  });

  container.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.preset;
      state.tz = structuredClone(TZ_PRESETS[key]);
      notify();
    });
  });

  container.querySelectorAll('#tz-days-switch button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.tz.workDaysPerWeek = Number(btn.dataset.days);
      notify();
    });
  });

  container.querySelector('#tz-add-zone')?.addEventListener('click', () => {
    state.tz.zones.push({ id: `z-${Date.now()}`, name: 'Новая зона', type: 'Общие', area: 350, frequency: 'daily5' });
    notify();
  });

  container.querySelectorAll('[data-z-name]').forEach((el) => {
    el.addEventListener('change', (e) => {
      state.tz.zones[Number(e.target.dataset.zName)].name = e.target.value;
    });
  });

  container.querySelectorAll('[data-z-area]').forEach((el) => {
    el.addEventListener('change', (e) => {
      state.tz.zones[Number(e.target.dataset.zArea)].area = Number(e.target.value) || 0;
      notify();
    });
  });

  container.querySelectorAll('[data-z-freq]').forEach((el) => {
    el.addEventListener('change', (e) => {
      state.tz.zones[Number(e.target.dataset.zFreq)].frequency = e.target.value;
      notify();
    });
  });

  container.querySelectorAll('[data-z-del]').forEach((el) => {
    el.addEventListener('click', () => {
      state.tz.zones.splice(Number(el.dataset.zDel), 1);
      notify();
    });
  });

  container.querySelector('#tz-client-name')?.addEventListener('input', (e) => {
    state.tz.clientName = e.target.value;
  });
  container.querySelector('#tz-object-label')?.addEventListener('input', (e) => {
    state.tz.objectLabel = e.target.value;
  });

  container.querySelectorAll('[data-req-idx]').forEach((el) => {
    el.addEventListener('change', (e) => {
      state.tz.requirements[Number(e.target.dataset.reqIdx)].checked = e.target.checked;
    });
  });

  const transferToBuilder = () => {
    const tz = state.tz;
    const activeFlags = new Set(tz.requirements.filter((r) => r.checked && r.flag).map((r) => r.flag));
    const options = {};
    if (activeFlags.has('noMigration')) options.includeMigration = false;
    if (activeFlags.has('noFast2h')) options.fastReplace2h = false;
    if (activeFlags.has('keepPayPage')) options.includePayPage = true;

    const legalEntity = activeFlags.has('ipNoNds') ? 'ip' : activeFlags.has('oooNds') ? 'ooo' : tz.legalEntity;

    createNewProposal({
      clientName: tz.clientName || 'Новый клиент из ТЗ',
      objectLabel: tz.objectLabel,
      industry: tz.industry,
      legalEntity,
      area: calc.totalArea,
      staffCount: calc.estCleaners4h,
      options,
    });
    showToast(`КП для «${tz.clientName}» создано на основе ТЗ`);
  };

  container.querySelector('#tz-create-kp')?.addEventListener('click', transferToBuilder);
  container.querySelector('#tz-create-kp-bottom')?.addEventListener('click', transferToBuilder);
}
