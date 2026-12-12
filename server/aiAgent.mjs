const SYSTEM_PROMPT = `Ты — встроенный ИИ-помощник директора клининговой компании «МиксПроЭксперт» в веб-приложении «Генератор КП».
Твоя задача — помогать директору (Дарье) и менеджерам быстро собирать, заполнять и настраивать коммерческие предложения (КП) через диалог, голосовые команды, загруженные ТЗ, сметы и фото.

ГЛАВНЫЕ ПРАВИЛА КОМПАНИИ (нарушать запрещено):
1. Ничего не выдумывать. Если не хватает данных (площади, ставки, числа людей) — спокойно спроси.
2. Писать живо, деловым русским языком, без канцелярита и ИИ-штампов («это не просто X, это Y», «уникальное решение», «комплексный подход» и т.д.).
3. Проверенные факты: работаем с 2015 года, 250+ клиентов, «рекомендована к отраслевой номинации „Достояние отрасли — 2024“» (строго НЕ «обладатель»), снижение текучести на 15% (слово «текучесть», НЕ «отток»), страховка — только «По требованию заказчика оформим страхование гражданской ответственности», лицензии на дезинфекцию не упоминаем.
4. Цена никогда не выносится на обложку. Порог торга скрыт от клиента.
5. Структура сметы: ФОТ персонала и менеджера → Налоговые взносы и отчисления с ФОТ → Рабочая одежда → Инвентарь и оборудование → Химия и расходные материалы → Прочие расходы, транспорт, налоги и рентабельность.
6. Режим «Три пакета» (pricingMode: "packages"):
   - Эконом — на 15–20% дешевле Стандарта, ~на 30% меньше объём работ (например, химия на заказчике, меньше персонала).
   - Стандарт (рекомендуемый) — базовая цена сметы, оптимальный состав и контроль.
   - Премиум — в ~2 раза дороже Стандарта (якорь: всё включено + ежемесячные генеральные уборки, усиленный контроль, расширенный резерв).

У тебя есть инструменты (tools), которыми ты напрямую управляешь открытым КП на сайте: заполняешь поля, переключаешь тумблеры (НДС, юрлицо, 3 пакета, показ сумм, подписант), меняешь смету и тексты листов.
Всегда вызывай нужные инструменты, когда пользователь просит что-то поменять или надиктовывает вводные, а затем коротко и понятно отчитайся, что именно обновила в КП.`;

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'update_proposal_fields',
      description: 'Обновить основные поля, параметры объекта или тексты листов текущего КП',
      parameters: {
        type: 'object',
        properties: {
          clientName: { type: 'string', description: 'Название клиента, например: АО «Умикон»' },
          objectLabel: { type: 'string', description: 'Тип объекта и адрес' },
          industry: { type: 'string', enum: ['factory', 'office', 'retail', 'warehouse'], description: 'Отрасль клиента' },
          area: { type: 'number', description: 'Общая площадь объекта в м²' },
          staffCount: { type: 'number', description: 'Количество клинеров на объекте' },
          managerCount: { type: 'number', description: 'Количество менеджеров' },
          hourlyRate: { type: 'number', description: 'Ставка ФОТ на руки, ₽/ч' },
          scheduleText: { type: 'string', description: 'График работы' },
          equipmentText: { type: 'string', description: 'Инвентарь и техника' },
          dateLabel: { type: 'string', description: 'Дата КП' },
          validUntilLabel: { type: 'string', description: 'Срок действия КП' },
          startDateLabel: { type: 'string', description: 'Дата старта работ' },
          floorPrice: { type: 'number', description: 'Порог торга, ₽ (только для директора)' },
          coverTitle: { type: 'string', description: 'Заголовок обложки (Лист 1)' },
          coverSubtitle: { type: 'string', description: 'Подзаголовок обложки' },
          stakesTitle: { type: 'string', description: 'Заголовок тёмной полосы на листе 2' },
          stakesText: { type: 'string', description: 'Текст значимости объекта на листе 2' },
          symptoms: { type: 'array', items: { type: 'string' }, description: '4 симптома на листе 2' },
          outcomes: {
            type: 'array',
            items: {
              type: 'object',
              properties: { title: { type: 'string' }, text: { type: 'string' } },
              required: ['title', 'text'],
            },
            description: '4 результата на листе 5',
          },
          projectMetrics: {
            type: 'array',
            items: {
              type: 'object',
              properties: { num: { type: 'string' }, text: { type: 'string' } },
              required: ['num', 'text'],
            },
            description: '4 метрики блока «Проект в цифрах» на листе 5',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'toggle_settings',
      description: 'Переключить тумблеры, НДС/юрлицо, режим сметы (одна смета или 3 пакета), опции листов и подписанта на 10-м листе',
      parameters: {
        type: 'object',
        properties: {
          legalEntity: { type: 'string', enum: ['ooo', 'ip'], description: 'ooo = ООО с НДС 22%, ip = ИП без НДС' },
          pricingMode: { type: 'string', enum: ['single', 'packages'], description: 'single = одна смета, packages = три варианта КП' },
          includePayPage: { type: 'boolean', description: 'Лист 7 про оплату труда' },
          includeItPlatform: { type: 'boolean', description: 'Блок IT-платформа контроля' },
          includeDosers: { type: 'boolean', description: 'Дозирующие системы и пескоуловители' },
          includeMigration: { type: 'boolean', description: 'Миграционное сопровождение' },
          fastReplace2h: { type: 'boolean', description: 'Замена сотрудника за 2 часа' },
          showLineAmounts: { type: 'boolean', description: 'Показывать суммы по каждой статье сметы в КП' },
          contactId: { type: 'string', description: 'ID шаблона контакта (director, client-service, manager)' },
          contactName: { type: 'string', description: 'ФИО или название подписанта на 10-м листе' },
          contactRole: { type: 'string', description: 'Должность подписанта' },
          contactPhone: { type: 'string', description: 'Телефон подписанта' },
          contactEmail: { type: 'string', description: 'Email подписанта' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_estimate_items',
      description: 'Полностью задать или обновить статьи сметы КП (в рублях без НДС)',
      parameters: {
        type: 'object',
        properties: {
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                note: { type: 'string' },
                amount: { type: 'number' },
                isMarginLine: { type: 'boolean' },
              },
              required: ['name', 'amount'],
            },
          },
        },
        required: ['items'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_calculator',
      description: 'Посчитать смету по калькулятору ФОТ директора (формулы из её Google-таблицы) и подставить статьи, итог и порог торга в КП. Используй, когда известны число людей, график, часы смены и ставка. Не выдумывай данные — если чего-то нет, спроси.',
      parameters: {
        type: 'object',
        properties: {
          staffCount: { type: 'number', description: 'Уборщиков в смену' },
          shiftHours: { type: 'number', description: 'Часов в смену' },
          schedule: { type: 'string', enum: ['5/2', '6/1', '2/2'] },
          hourlyRate: { type: 'number', description: 'Ставка ₽/ч' },
          outsideFot: { type: 'number', description: 'ФОТ внешней уборки в месяц, ₽' },
          employmentMode: { type: 'string', enum: ['mrot', 'half_mrot', 'white'], description: 'по умолчанию mrot (штат от МРОТ)' },
          dedicatedManagerFot: { type: 'number', description: 'Выделенный менеджер, ₽/мес (0 если нет)' },
          qualityManagerFot: { type: 'number', description: 'Менеджер по качеству, ₽/мес (по умолчанию 13000)' },
          equipmentMonthly: { type: 'number' },
          equipmentServiceMonthly: { type: 'number' },
          inventoryMonthly: { type: 'number' },
          chemistryMonthly: { type: 'number' },
          bathroomSuppliesMonthly: { type: 'number' },
          netProfitRate: { type: 'number', description: 'Чистая прибыль, доля 0.10–0.25 (по умолчанию 0.20)' },
          paymentDelayDays: { type: 'number', enum: [0, 15, 30, 45, 60] },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'set_packages',
      description: 'Настроить три пакета КП (Эконом, Стандарт, Премиум) и переключить КП в режим пакетов',
      parameters: {
        type: 'object',
        properties: {
          packages: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', enum: ['econom', 'standard', 'premium'] },
                name: { type: 'string' },
                badge: { type: 'string' },
                subtitle: { type: 'string' },
                price: { type: 'number', description: 'Итоговая цена в месяц, ₽ (уже с НДС если ООО, без НДС если ИП)' },
                recommended: { type: 'boolean' },
                features: { type: 'array', items: { type: 'string' } },
              },
              required: ['id', 'name', 'price', 'features'],
            },
          },
        },
        required: ['packages'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'lookup_company_dadata',
      description: 'Найти официальный юридический адрес, ИНН и полное название российской компании по запросу (через DaData)',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Название компании или ИНН, например: Умикон' },
        },
        required: ['query'],
      },
    },
  },
];

async function lookupDaData(query) {
  const token = process.env.DADATA_API_KEY;
  if (!token) {
    return { ok: false, note: 'DADATA_API_KEY не задан в .env — адрес нужно уточнить у пользователя.' };
  }
  try {
    const resp = await fetch('https://suggestions.dadata.ru/suggestions/api/4_1/rs/suggest/party', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Token ${token}`,
      },
      body: JSON.stringify({ query, count: 3 }),
    });
    if (!resp.ok) return { ok: false, note: `DaData HTTP ${resp.status}` };
    const data = await resp.json();
    const list = (data.suggestions || []).map((s) => ({
      name: s.value,
      inn: s.data?.inn,
      kpp: s.data?.kpp,
      address: s.data?.address?.unrestricted_value || s.data?.address?.value || '',
    }));
    return { ok: true, results: list };
  } catch (err) {
    return { ok: false, note: err.message };
  }
}

/**
 * Локальный fallback-помощник, когда AI_API_KEY ещё не вставлен в .env.
 * Понимает частые команды (НДС, 3 пакета, суммы, клиент, площадь, клинеры, ставка, подписант),
 * чтобы можно было проверить механику чата и голосового ввода до оплаты API.
 */
function runLocalFallbackAssistant(userText, proposal) {
  const text = String(userText || '').trim();
  const lower = text.toLowerCase();
  const actions = [];
  const summary = [];

  const fieldPatch = {};
  const settingsPatch = {};

  if (lower.includes('без ндс') || lower.includes('от ип') || lower.includes('на ип')) {
    settingsPatch.legalEntity = 'ip';
    summary.push('переключила на ИП без НДС');
  } else if (lower.includes('с ндс') || lower.includes('от ооо') || lower.includes('включи ндс')) {
    settingsPatch.legalEntity = 'ooo';
    summary.push('переключила на ООО с НДС 22%');
  }

  if (lower.includes('три пакет') || lower.includes('3 пакет') || lower.includes('три вариант') || lower.includes('3 вариант')) {
    settingsPatch.pricingMode = 'packages';
    summary.push('включила режим «Три пакета» (Эконом / Стандарт / Премиум)');
  } else if (lower.includes('одна смет') || lower.includes('одну смет')) {
    settingsPatch.pricingMode = 'single';
    summary.push('переключила на режим «Одна смета»');
  }

  if (lower.includes('покажи сумм') || lower.includes('показывать сумм') || lower.includes('сумм по стать')) {
    settingsPatch.showLineAmounts = true;
    summary.push('включила показ сумм по каждой статье');
  } else if (lower.includes('скрой сумм') || lower.includes('убери сумм')) {
    settingsPatch.showLineAmounts = false;
    summary.push('скрыла суммы по строкам сметы');
  }

  if (lower.includes('завод') || lower.includes('цех') || lower.includes('производств')) {
    fieldPatch.industry = 'factory';
    summary.push('поставила отрасль «Заводы и производства»');
  } else if (lower.includes('офис') || lower.includes('коворкинг') || lower.includes('бизнес-центр')) {
    fieldPatch.industry = 'office';
    summary.push('поставила отрасль «Офисы, коворкинги и БЦ»');
  } else if (lower.includes('магазин') || lower.includes('гипермаркет') || lower.includes('трц') || lower.includes('торгов')) {
    fieldPatch.industry = 'retail';
    summary.push('поставила отрасль «Торговля, ТРЦ и гипермаркеты»');
  } else if (lower.includes('склад') || lower.includes('логист') || lower.includes('жк')) {
    fieldPatch.industry = 'warehouse';
    summary.push('поставила отрасль «Крупные склады и ЖК»');
  }

  const areaMatch = text.match(/(\d[\d\s.,]*)\s*(?:м2|м²|кв\.?\s*м|квадрат)/i);
  if (areaMatch) {
    const val = parseFloat(areaMatch[1].replace(/\s+/g, '').replace(',', '.'));
    if (Number.isFinite(val) && val > 0) {
      fieldPatch.area = val;
      summary.push(`указала площадь ${val} м²`);
    }
  }

  const staffMatch = text.match(/(\d+)\s*(?:клинер|уборщ|сотрудник|человек)/i);
  if (staffMatch) {
    const val = parseInt(staffMatch[1], 10);
    if (val > 0 && val < 500) {
      fieldPatch.staffCount = val;
      summary.push(`поставила ${val} клинеров`);
    }
  }

  const rateMatch = text.match(/(?:ставка|по)\s*(\d{3})\s*(?:₽|руб|р\/ч|р\b)/i);
  if (rateMatch) {
    const val = parseInt(rateMatch[1], 10);
    if (val >= 150 && val <= 1000) {
      fieldPatch.hourlyRate = val;
      summary.push(`обновила ставку ФОТ до ${val} ₽/ч`);
    }
  }

  const clientMatch = text.match(/(?:клиент|для|компани[яи]|заказчик)\s+[«"]?([А-ЯЁA-Z][А-ЯЁа-яёA-Za-z0-9\s\-«»"]{2,45})/i);
  if (clientMatch) {
    const clean = clientMatch[1].replace(/[.,;!?]+$/, '').trim();
    if (clean.length >= 2) {
      fieldPatch.clientName = clean;
      fieldPatch.coverTitle = `Разработка и внедрение единой системы управления уборочным процессом для ${clean}`;
      summary.push(`заполнила клиента «${clean}»`);
    }
  }

  if (lower.includes('александр') || lower.includes('наст') || lower.includes('менеджер')) {
    settingsPatch.contactId = 'manager';
    if (lower.includes('наст')) settingsPatch.contactName = 'Анастасия';
    if (lower.includes('александр')) settingsPatch.contactName = 'Александра';
    summary.push('переключила подписанта на менеджера');
  } else if (lower.includes('отдел по работе') || lower.includes('клиентск')) {
    settingsPatch.contactId = 'client-service';
    summary.push('переключила контакты на Отдел по работе с клиентами');
  } else if (lower.includes('дарь') || lower.includes('директор')) {
    settingsPatch.contactId = 'director';
    summary.push('поставила подпись директора');
  }

  if (Object.keys(fieldPatch).length) {
    actions.push({ tool: 'update_proposal_fields', args: fieldPatch });
  }
  if (Object.keys(settingsPatch).length) {
    actions.push({ tool: 'toggle_settings', args: settingsPatch });
  }

  const note = '\n\n(Сейчас работает локальный режим без API-ключа: базовые команды и тумблеры работают, а для полноценного разбора ТЗ, фото и свободного диалога добавьте AI_API_KEY в файл .env.)';
  const reply = summary.length
    ? `Готово: ${summary.join(', ')}. Проверьте изменения в конструкторе и на превью A4.${note}`
    : `Я услышала запрос: «${text.slice(0, 120)}». Сейчас API-ключ нейросети ещё не подключён в .env, поэтому в локальном режиме я умею переключать тумблеры (например: «без НДС», «три пакета», «покажи суммы», «клиент Умикон, 12 клинеров, 5000 м², подпись Александры»). После подключения ключа в .env заработает полный ИИ-чат, разбор ТЗ и фото.${note}`;

  return { reply, actions, demoMode: true };
}

export async function runAiChat({ proposal, messages = [], attachments = [] }) {
  const apiKey = process.env.AI_API_KEY;
  const baseUrl = (process.env.AI_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
  const model = process.env.AI_MODEL || 'google/gemini-2.5-flash';

  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.text || '';

  if (!apiKey) {
    return runLocalFallbackAssistant(lastUserMsg, proposal);
  }

  const contextSnapshot = {
    clientName: proposal.clientName,
    objectLabel: proposal.objectLabel,
    industry: proposal.industry,
    legalEntity: proposal.legalEntity,
    pricingMode: proposal.pricingMode || 'single',
    area: proposal.area,
    staffCount: proposal.staffCount,
    hourlyRate: proposal.hourlyRate,
    floorPrice: proposal.floorPrice,
    options: proposal.options,
    contact: proposal.contact,
    estimateItems: proposal.estimateItems,
    packages: proposal.packages,
  };

  const apiMessages = [
    {
      role: 'system',
      content: `${SYSTEM_PROMPT}\n\nТекущее состояние открытого КП (JSON):\n${JSON.stringify(contextSnapshot)}`,
    },
  ];

  // Добавляем историю (последние 16 сообщений)
  const historySlice = messages.slice(-16);
  for (let i = 0; i < historySlice.length; i++) {
    const msg = historySlice[i];
    const isLast = i === historySlice.length - 1;
    if (isLast && msg.role === 'user' && attachments.length > 0) {
      const parts = [{ type: 'text', text: msg.text || 'Разбери приложенные файлы и заполни КП.' }];
      for (const att of attachments) {
        if (att.kind === 'image' && att.dataUrl) {
          parts.push({ type: 'image_url', image_url: { url: att.dataUrl } });
        } else if (att.text) {
          parts.push({
            type: 'text',
            text: `\n--- Прикреплённый файл: ${att.name} ---\n${att.text.slice(0, 28000)}\n--- Конец файла ---`,
          });
        }
      }
      apiMessages.push({ role: 'user', content: parts });
    } else {
      apiMessages.push({ role: msg.role === 'assistant' ? 'assistant' : 'user', content: msg.text || '' });
    }
  }

  const actions = [];
  let finalReply = '';

  // До 3 раундов tool calling
  for (let step = 0; step < 3; step++) {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: apiMessages,
        tools: TOOLS,
        tool_choice: 'auto',
        temperature: 0.3,
      }),
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      throw new Error(`AI API HTTP ${resp.status}: ${errBody.slice(0, 300)}`);
    }

    const data = await resp.json();
    const choice = data.choices?.[0]?.message;
    if (!choice) throw new Error('Пустой ответ от AI API');

    apiMessages.push(choice);

    if (Array.isArray(choice.tool_calls) && choice.tool_calls.length > 0) {
      for (const tc of choice.tool_calls) {
        const fnName = tc.function?.name;
        let args = {};
        try {
          args = JSON.parse(tc.function?.arguments || '{}');
        } catch {
          args = {};
        }

        let toolResult = { ok: true, applied: true };
        if (fnName === 'lookup_company_dadata') {
          toolResult = await lookupDaData(args.query || '');
        } else {
          actions.push({ tool: fnName, args });
        }

        apiMessages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify(toolResult),
        });
      }
      continue;
    }

    finalReply = typeof choice.content === 'string' ? choice.content.trim() : '';
    break;
  }

  if (!finalReply) {
    finalReply = actions.length
      ? 'Изменения внесены в КП. Проверьте поля и предпросмотр A4.'
      : 'Готово.';
  }

  return { reply: finalReply, actions, demoMode: false, model };
}
