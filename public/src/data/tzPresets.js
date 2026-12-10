export const TZ_PRESETS = {
  stroydormash: {
    id: 'stroydormash',
    fileName: 'Тех.задание_АО_Стройдормаш.docx',
    clientName: 'АО «Стройдормаш»',
    objectLabel: 'Машиностроительный завод · г. Алапаевск, ул. Серова, 1',
    industry: 'factory',
    legalEntity: 'ooo',
    workDaysPerWeek: 5,
    zones: [
      { id: 'z1', name: 'Цех сборки машин и ОТК', type: 'Производственные и АБК', area: 1213.0, frequency: 'daily5' },
      { id: 'z2', name: 'Цех металлоконструкций (лист + сварка)', type: 'Производственные', area: 695.0, frequency: 'daily5' },
      { id: 'z3', name: 'Участок штамповки (кузница)', type: 'Производственные', area: 112.0, frequency: 'weekly' },
      { id: 'z4', name: 'Механический цех (термообработка, пилы, бытовые)', type: 'Производственные и бытовые', area: 3146.5, frequency: 'daily5' },
      { id: 'z5', name: 'Цех буров (бытовые помещения)', type: 'Бытовые', area: 12.0, frequency: 'twiceWeek' },
      { id: 'z6', name: 'Цех покрытия (малярный + гальванический)', type: 'Производственные и АБК', area: 848.35, frequency: 'daily5' },
      { id: 'z7', name: 'Заводоуправление (5 этажей, коридоры, лестницы)', type: 'Административные', area: 4620.0, frequency: 'daily5' },
      { id: 'z8', name: 'АБК, душевые, раздевалки и комнаты приёма пищи', type: 'Санитарно-бытовые', area: 3280.1, frequency: 'daily5' },
      { id: 'z9', name: 'Склады, химлаборатория, проходная и служба сервиса', type: 'Служебные и складские', area: 2446.0, frequency: 'twiceWeek' },
    ],
    requirements: [
      { id: 'r1', text: 'Работают только граждане РФ (п. 2.7 ТЗ) → отключить миграционное сопровождение в КП', flag: 'noMigration', checked: true },
      { id: 'r2', text: 'Пропускной режим на предприятии (п. 2.4 ТЗ) → вместо «2 часа» писать «местный резерв»', flag: 'noFast2h', checked: true },
      { id: 'r3', text: 'Вводный инструктаж по охране труда и ПБ в службе охраны труда завода', flag: null, checked: true },
      { id: 'r4', text: 'Оплата 15 банковских дней после подписания акта, требуется ООО с НДС 22%', flag: 'oooNds', checked: true },
      { id: 'r5', text: 'Машинная или ручная мойка пола; дезэффект в санузлах, душевых и комнатах приёма пищи', flag: null, checked: true },
    ],
  },
  sok: {
    id: 'sok',
    fileName: 'Запрос_Коворкинг_SOK_Декабристов69.pdf',
    clientName: 'Коворкинг SOK',
    objectLabel: 'Смарт-офис и коворкинг · г. Екатеринбург, ул. Декабристов, 69',
    industry: 'office',
    legalEntity: 'ip',
    workDaysPerWeek: 7,
    zones: [
      { id: 's1', name: 'Опенспейс и рабочие зоны резидентов', type: 'Офисные', area: 920, frequency: 'daily7' },
      { id: 's2', name: 'Переговорные комнаты и стеклянные перегородки', type: 'Переговорные', area: 340, frequency: 'daily7' },
      { id: 's3', name: 'Кофе-пойнты и лаунж-зоны (обслуживание кофе-леди)', type: 'Сервисные', area: 210, frequency: 'daily7' },
      { id: 's4', name: 'Санузлы и входная группа', type: 'Санитарные', area: 190, frequency: 'daily7' },
      { id: 's5', name: 'Технические и подсобные зоны', type: 'Подсобные', area: 190, frequency: 'twiceWeek' },
    ],
    requirements: [
      { id: 'sr1', text: 'Ежедневные смены по 12 ч: 1 специалист внутренней уборки + 1 кофе-леди', flag: null, checked: true },
      { id: 'sr2', text: 'Регулярная обработка контактных поверхностей (столы, ручки, сантехника)', flag: null, checked: true },
      { id: 'sr3', text: 'Клиенту не нужен НДС → выставляем от ИП без НДС, показываем суммы по статьям', flag: 'ipNoNds', checked: true },
      { id: 'sr4', text: 'Важно объяснить честную ставку 300 ₽/ч → оставить лист 7 «Почему не экономим на ФОТ»', flag: 'keepPayPage', checked: true },
    ],
  },
};

// Простой локальный парсер загруженного текстового/табличного файла (.txt, .md, .csv)
export function parseUploadedTextFile(fileName, content) {
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const zones = [];
  const regex = /([А-Яа-яA-Za-z0-9«»"().,\-\s]{4,60})[\t|;:—–-]+(\d+(?:[.,]\d+)?)\s*(?:м2|м²|кв\.?\s*м)?/i;

  lines.forEach((line, idx) => {
    const m = line.match(regex);
    if (m) {
      const area = parseFloat(m[2].replace(',', '.'));
      if (area > 5 && area < 500000) {
        const lower = line.toLowerCase();
        let frequency = 'daily5';
        if (lower.includes('раз в неделю') || lower.includes('1/нед')) frequency = 'weekly';
        else if (lower.includes('2 раза в неделю') || lower.includes('2/нед')) frequency = 'twiceWeek';
        else if (lower.includes('раз в месяц') || lower.includes('1/мес')) frequency = 'monthly';
        else if (lower.includes('ежедневно') && lower.includes('7')) frequency = 'daily7';

        zones.push({
          id: `u-${idx}`,
          name: m[1].trim().replace(/^[\d.)\s|]+/, ''),
          type: lower.includes('цех') ? 'Производственные' : lower.includes('сануз') ? 'Санитарные' : 'Общие помещения',
          area,
          frequency,
        });
      }
    }
  });

  const lowerAll = content.toLowerCase();
  const isFactory = lowerAll.includes('цех') || lowerAll.includes('завод') || lowerAll.includes('производств');
  const isOffice = lowerAll.includes('офис') || lowerAll.includes('коворкинг') || lowerAll.includes('бц');
  const detectedIndustry = isFactory ? 'factory' : isOffice ? 'office' : 'retail';

  const requirements = [];
  if (lowerAll.includes('граждан') && lowerAll.includes('рф')) {
    requirements.push({ id: 'ar1', text: 'В тексте найдено требование «только граждане РФ» → отключить миграционное сопровождение', flag: 'noMigration', checked: true });
  }
  if (lowerAll.includes('пропуск')) {
    requirements.push({ id: 'ar2', text: 'Упомянут пропускной режим → не обещать замену за 2 часа без согласования', flag: 'noFast2h', checked: true });
  }
  if (lowerAll.includes('ндс')) {
    requirements.push({ id: 'ar3', text: 'В ТЗ упоминается НДС → выставить КП от ООО «МиксПроЭксперт» (НДС 22%)', flag: 'oooNds', checked: true });
  }
  if (!requirements.length) {
    requirements.push({ id: 'ar0', text: 'Специфических стоп-условий не найдено — проверьте график, режим доступа и НДС перед расчётом', flag: null, checked: true });
  }

  return {
    id: `upload-${Date.now()}`,
    fileName,
    clientName: fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
    objectLabel: 'Объект из загруженного ТЗ',
    industry: detectedIndustry,
    legalEntity: lowerAll.includes('без ндс') ? 'ip' : 'ooo',
    workDaysPerWeek: 5,
    zones: zones.length ? zones.slice(0, 20) : [
      { id: 'fb1', name: 'Основные помещения (уточните площадь из файла)', type: 'Основные', area: 1500, frequency: 'daily5' },
      { id: 'fb2', name: 'Санитарно-бытовые зоны', type: 'Санитарные', area: 240, frequency: 'daily5' },
    ],
    requirements,
  };
}
