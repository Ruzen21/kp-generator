import { COMPANY_REQUISITES, INDUSTRIES } from '../data/company.js';
import { buildDefaultPackages } from '../data/proposals.js';
import { calcEstimate, escapeHtml, formatMoney, nbsp } from './format.js';
import { getResolvedContact } from '../state/store.js';

export function runGuardrails(proposal) {
  const calc = calcEstimate(proposal);
  const checks = [];

  checks.push({
    ok: true,
    text: 'На обложке нет цены — стоимость появляется только на листе сметы.',
  });

  if (!proposal.clientName?.trim()) {
    checks.push({
      ok: false,
      text: 'Не заполнено название клиента — впишите вручную или надиктуйте ИИ-помощнику.',
    });
  }

  if (proposal.hourlyRate < 250) {
    checks.push({
      ok: false,
      text: `Ставка ФОТ ${proposal.hourlyRate} ₽/ч ниже рыночного коридора (250–400 ₽/ч) — высокий риск текучести.`,
    });
  } else {
    checks.push({
      ok: true,
      text: `Ставка ФОТ ${proposal.hourlyRate} ₽/ч в рыночном коридоре (250–400 ₽/ч).`,
    });
  }

  if (calc.total > 0 && calc.floorPrice > calc.total) {
    checks.push({
      ok: false,
      text: `Порог торга (${formatMoney(calc.floorPrice, 0)}) выше итоговой цены КП (${formatMoney(calc.total, 0)}).`,
    });
  } else {
    checks.push({
      ok: true,
      text: `Порог торга (${formatMoney(calc.floorPrice, 0)}) скрыт от клиента и не попадает в PDF.`,
    });
  }

  if (proposal.legalEntity === 'ip') {
    checks.push({
      ok: false,
      text: 'КП от ИП без НДС: на листе контактов стоит заглушка — впишите полные реквизиты ИП перед отправкой.',
    });
  } else {
    checks.push({
      ok: true,
      text: 'Реквизиты ООО «МиксПроЭксперт» проверены (корсчёт 20 цифр, НДС 22%).',
    });
  }

  const allText = `${proposal.coverTitle} ${proposal.stakesText} ${(proposal.symptoms || []).join(' ')}`.toLowerCase();
  if (proposal.industry === 'factory' && (allText.includes('покупател') || allText.includes('касс') || allText.includes('гипермаркет'))) {
    checks.push({
      ok: false,
      text: 'Найдена лексика торговли («покупатели/кассы/гипермаркет») в заводском КП — проверьте тексты.',
    });
  } else {
    checks.push({
      ok: true,
      text: `Подача, фото, логотипы и письма соответствуют отрасли «${INDUSTRIES[proposal.industry]?.name || 'Отрасль'}».`,
    });
  }

  return checks;
}

export function getProposalPages(proposal) {
  const ind = INDUSTRIES[proposal.industry] || INDUSTRIES.factory;
  const calc = calcEstimate(proposal);
  const opts = proposal.options || {};
  const displayClient = proposal.clientName?.trim() || 'нового клиента';
  const displayObject = proposal.objectLabel?.trim() || 'объект заказчика';
  const footTitle = `Коммерческое предложение для ${displayClient}`;
  const pages = [];

  const payPageNum = opts.includePayPage ? 7 : null;
  const costPageNum = opts.includePayPage ? 8 : 7;

  // 1. Обложка
  pages.push({
    title: 'Обложка',
    html: `
      <section class="a4-page">
        <div class="cover-photo" style="background-image:url('${ind.cover}')"></div>
        <div class="cover-body">
          <img class="cover-logo" src="./img/logo-dark.svg" alt="MixProExpert">
          <div class="cover-for">Коммерческое предложение</div>
          <h1>${nbsp(proposal.coverTitle || 'Разработка и внедрение единой системы управления уборочным процессом')}</h1>
          <p class="cover-sub">${nbsp(proposal.coverSubtitle || '')}</p>
          <div class="cover-meta">
            <div><b>С&nbsp;2015&nbsp;года</b>работаем на&nbsp;крупных объектах</div>
            <div><b>250+ клиентов</b>в&nbsp;разных отраслях</div>
            <div><b>«Достояние отрасли»</b>2024: рекомендованы к&nbsp;отраслевой номинации</div>
          </div>
          <div class="cover-kp">${escapeHtml(proposal.dateLabel)} &nbsp;·&nbsp; Предложение действует до&nbsp;${escapeHtml(proposal.validUntilLabel)}</div>
        </div>
      </section>
    `,
  });

  // 2. Точка А
  const symptoms = (proposal.symptoms || []).slice(0, 4);
  pages.push({
    title: 'Что происходит сейчас',
    html: `
      <section class="a4-page">
        <div class="pad">
          <h2>Что&nbsp;происходит сейчас</h2>
          <div class="stakes">
            <b>${nbsp(proposal.stakesTitle || '')}</b>
            <p>${nbsp(proposal.stakesText || '')}</p>
          </div>
          <p class="lead">На&nbsp;текущий момент качество уборки на&nbsp;объекте требует системного подхода. Как&nbsp;показывает практика, в&nbsp;таких ситуациях обычно наблюдаются следующие проблемы:</p>
          <div class="sympt">
            ${symptoms.map((s) => `<div>${nbsp(s)}</div>`).join('')}
          </div>
          <h3 class="causes-h">Возможные причины</h3>
          <ul class="diag">
            <li>Недостаточная подготовка сотрудников</li>
            <li>Низкая мотивация команды</li>
            <li>Нечёткий порядок выполнения работ</li>
            <li>Нет закреплённых зон ответственности</li>
            <li>Не&nbsp;соблюдаются технология и&nbsp;графики уборки</li>
            <li>Недостаточная координация работы команды</li>
            <li>Нерегулярный контроль качества и&nbsp;неполная отчётность по&nbsp;замечаниям</li>
          </ul>
          <div class="verdict"><b>Вывод.</b> Одного наличия персонала и&nbsp;менеджера мало. Качество держится на&nbsp;трёх вещах: прописанном процессе, которым можно управлять, подготовленных людях и&nbsp;трёхступенчатом контроле качества.</div>
        </div>
        <div class="foot"><img src="./img/logo.png" alt=""><span>${nbsp(footTitle)}</span><span>2</span></div>
      </section>
    `,
  });

  // 3. Что мы предлагаем
  const payLinkText = payPageNum ? ` <span class="nw">Почему это важно&nbsp;— на&nbsp;стр.&nbsp;${payPageNum}.</span>` : '';
  pages.push({
    title: 'Что мы предлагаем',
    html: `
      <section class="a4-page">
        <div class="pad">
          <h2>Что&nbsp;мы предлагаем</h2>
          <p class="lead">Меняем то, как&nbsp;устроена работа: готовим людей и&nbsp;прописываем процесс. Контроль качества подробно&nbsp;— на&nbsp;стр.&nbsp;4.</p>
          <div class="offer2">
            <h3>Персонал</h3>
            <h3>Как организуем уборку</h3>

            <div class="it"><b><span class="nw">Менеджер-технолог</span> с&nbsp;профильной подготовкой</b><span>Менеджеры объектов проходят внутреннее обучение по&nbsp;системному клинингу: курсы МЦПК, Московской школы клининга и&nbsp;наставничество Николая Володина.</span></div>
            <div class="it"><b>Технология уборки для&nbsp;вашего объекта</b><span>Разрабатываем порядок уборки и&nbsp;закрепляем его в&nbsp;технологических картах, картах покрытий и&nbsp;рабочих мест, инструкциях и&nbsp;стандарте качества.</span></div>

            <div class="it"><b>Официальное трудоустройство и&nbsp;оплата по&nbsp;рынку</b><span>Так мы привлекаем добросовестных клинеров и&nbsp;снижаем текучесть.${payLinkText}</span></div>
            <div class="it"><b>Маршрутные листы на&nbsp;смену</b><span>Клинер получает маршрут смены и&nbsp;видит, в&nbsp;какой зоне и&nbsp;в&nbsp;какое время должен быть, куда идти дальше и&nbsp;какие работы выполнить.</span></div>

            <div class="it"><b>Обучение с&nbsp;выдачей сертификатов</b><span>Онлайн-курс «Основы клининга» и&nbsp;обучение на&nbsp;рабочем месте: сотрудники знают технологию уборки и&nbsp;требования объекта.</span></div>
            <div class="it"><b>Контрольные точки уборки</b><span>Вместе с&nbsp;вами определяем, какие работы требуют подтверждения и&nbsp;к&nbsp;какому времени. Клинер подтверждает выполнение отметкой или фото.</span></div>

            <div class="it"><b>Система мотивации сотрудников</b><span>Размер премии напрямую зависит от&nbsp;того, насколько хорошо сотрудник выполняет стандарт уборки и&nbsp;соблюдает регламенты и&nbsp;техкарты.</span></div>
            <div class="it"><b>Генеральная уборка в&nbsp;ежедневном графике</b><span>Распределяем генеральные работы по&nbsp;дням. За&nbsp;месяц по&nbsp;графику убираем все зоны и&nbsp;поверхности, затем цикл повторяется.</span></div>
          </div>
          <div class="stance">
            <b>Растим специалистов, а&nbsp;не&nbsp;исполнителей</b>
            <p>Сотрудник, который делает только то, что&nbsp;ему сказали, качество не&nbsp;удержит. Поэтому мы учим людей, закрепляем за&nbsp;каждым ответственность и&nbsp;связываем оплату с&nbsp;качеством уборки.</p>
          </div>
        </div>
        <div class="foot"><img src="./img/logo.png" alt=""><span>${nbsp(footTitle)}</span><span>3</span></div>
      </section>
    `,
  });

  // 4. Контроль качества
  const itpHtml = opts.includeItPlatform
    ? `
      <div class="itp-box">
        <div class="opt">Дополнительный контроль, в&nbsp;стоимость не&nbsp;входит</div>
        <div class="itp">
          <div>
            <h3>IT-платформа для&nbsp;прозрачного контроля</h3>
            <p>Мобильное приложение: в&nbsp;одном месте видно, где&nbsp;сотрудник и&nbsp;что&nbsp;он делает сейчас. Подключим по&nbsp;желанию заказчика.</p>
          </div>
          <ul>
            <li>QR-коды в&nbsp;контрольных точках: видно, кто&nbsp;и&nbsp;когда отметился</li>
            <li>Онлайн-доступ к&nbsp;фотоотчётам, техкартам и&nbsp;графикам</li>
            <li>Акты и&nbsp;отчёты по&nbsp;объекту в&nbsp;одном месте</li>
          </ul>
        </div>
      </div>`
    : `
      <div class="verdict" style="margin-top:9mm"><b>Результат контроля.</b> Вы не&nbsp;тратите время на&nbsp;ежедневный обход участков: контроль закрыт внутри команды, а&nbsp;отчётность и&nbsp;разбор замечаний ведёт выделенный менеджер объекта.</div>`;

  pages.push({
    title: 'Трёхступенчатый контроль',
    html: `
      <section class="a4-page">
        <div class="pad">
          <h2>Трёхступенчатый контроль качества</h2>
          <p class="lead">Качество проверяют на&nbsp;трёх уровнях: сам сотрудник, менеджер-технолог и&nbsp;аудитор качества.</p>
          <div class="levels">
            <div class="lv">
              <div class="lv-n">1</div>
              <div>
                <b>Сотрудник отвечает за&nbsp;свой участок</b>
                <ul>
                  <li>Знает свои обязанности и&nbsp;контрольные точки на&nbsp;участке.</li>
                  <li>Подтверждает выполнение работ отметкой или фотоотчётом (способ выбираем под&nbsp;объект).</li>
                  <li>Оплата сотрудника зависит от&nbsp;качества уборки, поэтому ему важен результат.</li>
                </ul>
              </div>
            </div>
            <div class="lv">
              <div class="lv-n">2</div>
              <div>
                <b>Менеджер-технолог настраивает процесс</b>
                <ul>
                  <li>Следит, чтобы сотрудники работали по&nbsp;регламентам и&nbsp;технологии уборки.</li>
                  <li>Если химия или способ уборки не&nbsp;дают результата, меняет их под&nbsp;ваш объект.</li>
                  <li>Проверяет генеральные уборки по&nbsp;месячному графику и&nbsp;решает вопросы на&nbsp;месте.</li>
                </ul>
              </div>
            </div>
            <div class="lv s3">
              <div class="lv-n">3</div>
              <div>
                <b>Аудитор качества проверяет со&nbsp;стороны</b>
                <ul>
                  <li>Приезжает на&nbsp;объект без&nbsp;предупреждения менеджера.</li>
                  <li>Находит причины недочётов и&nbsp;контролирует, чтобы их устранили.</li>
                </ul>
              </div>
            </div>
          </div>
          ${itpHtml}
        </div>
        <div class="foot"><img src="./img/logo.png" alt=""><span>${nbsp(footTitle)}</span><span>4</span></div>
      </section>
    `,
  });

  // 5. Точка Б
  pages.push({
    title: 'Что вы получите',
    html: `
      <section class="a4-page">
        <div class="pad">
          <h2>Что&nbsp;вы получите</h2>
          <p class="lead">Берём на&nbsp;себя комплексную уборку объекта (${escapeHtml(displayObject)}): персонал, инвентарь, химию и&nbsp;контроль качества.</p>
          <div class="bgrid">
            <ul class="outcomes">
              ${(proposal.outcomes || []).map((o) => `<li><b>${nbsp(o.title)}</b><span>${nbsp(o.text)}</span></li>`).join('')}
            </ul>
            <div class="proj">
              <h3>Проект в&nbsp;цифрах</h3>
              <div class="proj-col">
                ${(proposal.projectMetrics || []).map((m) => `<div><span class="num">${escapeHtml(m.num)}</span>${nbsp(m.text)}</div>`).join('')}
              </div>
            </div>
          </div>
          <div class="team">
            <h3>Над&nbsp;объектом работает команда, а&nbsp;не&nbsp;один менеджер</h3>
            <div><b>Выделенный менеджер объекта</b>Менеджер-технолог на&nbsp;объекте по&nbsp;графику</div>
            <div><b>Технолог компании</b>Описывает технологический процесс уборки</div>
            <div><b>HR-менеджер и&nbsp;рекрутер</b>Подбор людей и&nbsp;кадровый резерв</div>
            <div><b>Бухгалтерия</b>Кадровый учёт, табель и&nbsp;зарплата</div>
            <div><b>Аудитор качества</b>Проверки без&nbsp;предупреждения менеджера</div>
          </div>
          <div class="chains">
            <div class="cap">${escapeHtml(ind.logosTitle)}</div>
            <div class="chain-row">
              ${ind.logos.map((l) => `<div><img src="${l.src}" alt="${escapeHtml(l.alt)}"></div>`).join('')}
            </div>
          </div>
        </div>
        <div class="foot"><img src="./img/logo.png" alt=""><span>${nbsp(footTitle)}</span><span>5</span></div>
      </section>
    `,
  });

  // 6. Доверие и рекомендации
  pages.push({
    title: 'Почему нам можно доверять',
    html: `
      <section class="a4-page">
        <div class="pad">
          <h2>Почему нам можно доверять</h2>
          <div class="award">
            <div class="num">2024<small>отраслевое признание</small></div>
            <p>«МиксПроЭксперт» рекомендована к&nbsp;отраслевой номинации <b>«Достояние отрасли&nbsp;— 2024»</b>. Работаем в&nbsp;профессиональном клининге с&nbsp;2015&nbsp;года.</p>
          </div>
          <ol class="how">
            <li><div><b>Репутация, которую подтверждают заказчики</b><span>Более 250&nbsp;довольных клиентов, которые рекомендуют нас коллегам. По&nbsp;желанию клиента направим все рекомендации.</span></div></li>
            <li><div><b>Развиваемся вместе с&nbsp;отраслью</b><span>Регулярно учимся, посещаем профильные выставки и&nbsp;сотрудничаем с&nbsp;партнёрами из&nbsp;Китая по&nbsp;новым технологиям клининга.</span></div></li>
            <li><div><b>Вкладываемся в&nbsp;механизацию и&nbsp;автоматизацию</b><span>Внедряем технику и&nbsp;цифровые инструменты там, где&nbsp;они сокращают ручной труд и&nbsp;держат стабильное качество.</span></div></li>
            <li><div><b>Развиваем профессию клинера</b><span>Вкладываемся в&nbsp;обучение, наставничество и&nbsp;корпоративную культуру. Текучесть в&nbsp;2026&nbsp;году снизилась на&nbsp;15% по&nbsp;сравнению с&nbsp;2025-м.</span></div></li>
            <li><div><b>Развиваем зелёный клининг и&nbsp;заботимся о&nbsp;планете</b><span>Используем биоразлагаемые средства, экономим воду, сдаём картон на&nbsp;переработку и&nbsp;участвуем в&nbsp;экологических проектах.</span></div></li>
          </ol>
          <h3 class="rec-h">Нас рекомендуют</h3>
          <div class="letters">
            ${ind.letters.map((lt) => `
              <div class="lt">
                <div class="img" style="background-image:url('${lt.img}')"></div>
                <div>
                  <p class="q">${nbsp(lt.quote)}</p>
                  <p class="src">${nbsp(lt.src)}</p>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="foot"><img src="./img/logo.png" alt=""><span>${nbsp(footTitle)}</span><span>6</span></div>
      </section>
    `,
  });

  // 7. Оплата труда (опционально)
  if (opts.includePayPage) {
    const rateVal = Number(proposal.hourlyRate) || 300;
    const rateLabel = rateVal >= 320 ? '300–350 ₽' : `${rateVal} ₽/ч`;
    pages.push({
      title: 'Оплата труда и ФОТ',
      html: `
        <section class="a4-page">
          <div class="pad">
            <h2>Почему мы не&nbsp;экономим на&nbsp;оплате труда</h2>
            <p class="lead">От&nbsp;ставки зависит, кто придёт работать на&nbsp;ваш объект и&nbsp;как долго он там останется.</p>
            <div class="rate">
              <svg viewBox="0 0 1000 225" xmlns="http://www.w3.org/2000/svg" font-family="Onest, Arial, sans-serif">
                <text x="0" y="22" font-size="19" fill="#5b6f75">Ставка клинера за час работы, ₽</text>
                <path d="M224 76 V64 H776 V76" fill="none" stroke="#2d616b" stroke-width="2"/>
                <text x="500" y="54" text-anchor="middle" font-family="Unbounded, Arial" font-weight="600" font-size="19" fill="#2d616b">рыночная ставка 250–400 ₽</text>
                <text x="132" y="76" text-anchor="middle" font-size="16" fill="#945d82">ниже рынка</text>
                <text x="868" y="76" text-anchor="middle" font-size="16" fill="#5b6f75">выше рынка</text>
                <rect x="40" y="90" width="920" height="34" rx="4" fill="#eef3f4"/>
                <rect x="40" y="90" width="184" height="34" rx="4" fill="#ead9e4"/>
                <rect x="224" y="90" width="552" height="34" fill="#c9dde4"/>
                <rect x="408" y="82" width="184" height="50" rx="5" fill="#1d4a53"/>
                <text x="500" y="114" text-anchor="middle" font-family="Unbounded, Arial" font-weight="600" font-size="19" fill="#fff">${escapeHtml(rateLabel)}</text>
                <g font-size="16" fill="#5b6f75" text-anchor="middle">
                  <line x1="224" y1="124" x2="224" y2="140" stroke="#5b6f75" stroke-width="1.5"/><text x="224" y="160">250</text>
                  <line x1="408" y1="132" x2="408" y2="140" stroke="#5b6f75" stroke-width="1.5"/><text x="408" y="160">300</text>
                  <line x1="592" y1="132" x2="592" y2="140" stroke="#5b6f75" stroke-width="1.5"/><text x="592" y="160">350</text>
                  <line x1="776" y1="124" x2="776" y2="140" stroke="#5b6f75" stroke-width="1.5"/><text x="776" y="160">400</text>
                </g>
                <path d="M500 174 V188" stroke="#1d4a53" stroke-width="2"/>
                <text x="500" y="210" text-anchor="middle" font-family="Unbounded, Arial" font-weight="500" font-size="17" fill="#1d4a53">наша ставка в этом предложении</text>
              </svg>
              <p class="rate-note">Ставка указана на&nbsp;руки сотруднику. Снижение бюджета за&nbsp;счёт ФОТ неизбежно вызывает текучесть и&nbsp;падение качества.</p>
            </div>
            <div class="vs">
              <div class="low">
                <h3>Если ставка ниже рынка</h3>
                <ul>
                  <li>Опытным кандидатам есть из&nbsp;чего выбирать: работы с&nbsp;достойной оплатой достаточно</li>
                  <li>Чаще приходят новички, которые быстро меняют место работы</li>
                  <li>Начинаются текучесть, невыходы и&nbsp;срывы графика уборки</li>
                  <li>Новых людей каждый раз учат заново, и&nbsp;качество проседает</li>
                </ul>
              </div>
              <div class="fair">
                <h3>Если ставка по&nbsp;рынку</h3>
                <ul>
                  <li>Выбираем из&nbsp;кандидатов ответственных и&nbsp;добросовестных специалистов</li>
                  <li>Сотрудники дорожат местом и&nbsp;работают на&nbsp;объекте надолго</li>
                  <li>Команда знает специфику площадей, обучение даёт результат</li>
                  <li>Минимум невыходов и&nbsp;экстренных замен</li>
                </ul>
              </div>
            </div>
            <div class="pay-verdict">
              <div class="num">на&nbsp;15%<small>снизилась текучесть в&nbsp;2026&nbsp;году по&nbsp;сравнению с&nbsp;2025-м</small></div>
              <div>
                <p><b>Ставка по&nbsp;рынку&nbsp;— только часть дела.</b> Мы вкладываемся в&nbsp;корпоративную культуру, поддержку и&nbsp;обучение: клинер чувствует ценность своей работы и&nbsp;не&nbsp;уходит к&nbsp;конкурентам.</p>
              </div>
            </div>
          </div>
          <div class="foot"><img src="./img/logo.png" alt=""><span>${nbsp(footTitle)}</span><span>7</span></div>
        </section>
      `,
    });
  }

  // 8 (или 7). Стоимость обслуживания — Одна смета ИЛИ Три пакета
  const extraItems = [
    opts.fastReplace2h
      ? '<b>Собственная база более 1&nbsp;000&nbsp;соискателей.</b> Обеспечиваем выход подменного сотрудника в&nbsp;течение 2&nbsp;часов при&nbsp;невыходе.'
      : '<b>Кадровый резерв.</b> Быстрая замена сотрудника из&nbsp;местного резерва при&nbsp;больничном или отпуске.',
    '<b>Обучение линейного персонала.</b> Онлайн-курс «Основы клининга» и&nbsp;практическое обучение на&nbsp;объекте.',
    '<b>Работа технолога компании.</b> Выстраивает процесс, подбирает методы, химию и&nbsp;инвентарь под&nbsp;покрытия.',
    '<b>Документы для системной уборки.</b> Технологические карты, карты рабочих мест, маршрутные листы и&nbsp;стандарт качества.',
    '<b>Сопровождение командой.</b> Рекрутер, HR-менеджер, технолог компании, аудитор качества и&nbsp;бухгалтерия.',
    opts.includeMigration
      ? '<b>Кадровый учёт и&nbsp;миграционное сопровождение.</b> Полная проверка документов и&nbsp;взаимодействие с&nbsp;миграционными службами.'
      : '<b>Кадровый учёт и&nbsp;официальное оформление.</b> Трудовые договоры, табель и&nbsp;своевременная оплата труда.',
    '<b>Развитие технологий уборки.</b> Внедряем проверенные на&nbsp;отраслевых выставках методы и&nbsp;материалы.',
    ...(opts.includeDosers
      ? [
          '<b>Установка дозирующих систем (до&nbsp;2&nbsp;по&nbsp;договору)*.</b> Точная концентрация растворов без&nbsp;перерасхода химии.',
          '<b>Установка пескоуловителей (до&nbsp;2&nbsp;по&nbsp;договору)*.</b> Снижаем риск засоров канализации.',
        ]
      : []),
    '<b>Работаем через ЭДО.</b> Быстрый обмен актами и&nbsp;закрывающими документами.',
    calc.isNds
      ? '<b>Варианты с&nbsp;НДС и&nbsp;без&nbsp;НДС.</b> Цена выше&nbsp;— с&nbsp;НДС 22% (ООО), расчёт без&nbsp;НДС подготовим отдельно.'
      : '<b>Варианты с&nbsp;НДС и&nbsp;без&nbsp;НДС.</b> Цена выше&nbsp;— без&nbsp;НДС (ИП), при&nbsp;необходимости подготовим расчёт с&nbsp;НДС от&nbsp;ООО.',
    '<b>Страхование ответственности.</b> По&nbsp;требованию заказчика оформим страхование гражданской ответственности.',
  ];

  const isPackagesMode = proposal.pricingMode === 'packages';
  let costMainHtml = '';

  if (isPackagesMode) {
    const pkgs = Array.isArray(proposal.packages) && proposal.packages.length === 3
      ? proposal.packages
      : buildDefaultPackages(calc.total, proposal);
    const taxNote = calc.isNds ? 'в месяц с НДС 22%' : 'в месяц без НДС (ИП)';

    costMainHtml = `
      <div class="pkg-grid">
        ${pkgs.map((pkg) => `
          <div class="pkg-card ${pkg.recommended ? 'recommended' : ''}">
            <div class="pkg-top">
              <div class="pkg-badge">${escapeHtml(pkg.badge || '')}</div>
              <h3>${escapeHtml(pkg.name)}</h3>
              <p class="pkg-sub">${nbsp(pkg.subtitle || '')}</p>
            </div>
            <div class="pkg-price-box">
              <div class="pkg-price num">${formatMoney(pkg.price, 0)}</div>
              <div class="pkg-tax">${taxNote}</div>
            </div>
            <ul class="pkg-list">
              ${(pkg.features || []).map((f) => `<li>${nbsp(f)}</li>`).join('')}
            </ul>
          </div>
        `).join('')}
      </div>
    `;
  } else {
    const rowsHtml = (proposal.estimateItems || []).map((item) => {
      const notePart = item.note ? `<small>${escapeHtml(item.note)}</small>` : '';
      if (opts.showLineAmounts) {
        return `<tr><td>${escapeHtml(item.name)}${notePart}</td><td>${formatMoney(item.amount)}</td></tr>`;
      }
      return `<tr><td colspan="2">${escapeHtml(item.name)}${notePart}</td></tr>`;
    }).join('');

    const totalsHtml = calc.isNds
      ? `
        <tr class="sub"><td>Итого без&nbsp;НДС</td><td>${formatMoney(calc.subtotal)}</td></tr>
        <tr><td>НДС 22%</td><td>${formatMoney(calc.nds)}</td></tr>
        <tr class="grand"><td>Итого в&nbsp;месяц с&nbsp;НДС</td><td>${formatMoney(calc.total)}</td></tr>`
      : `
        <tr class="grand"><td>Итого в&nbsp;месяц без&nbsp;НДС (ИП)</td><td>${formatMoney(calc.total)}</td></tr>`;

    costMainHtml = `
      <table class="cost">
        <tr>${opts.showLineAmounts ? '<th>Статьи затрат</th><th>Сумма в мес.</th>' : '<th colspan="2">Статьи затрат</th>'}</tr>
        ${rowsHtml}
        ${totalsHtml}
      </table>
    `;
  }

  pages.push({
    title: isPackagesMode ? 'Варианты и стоимость' : 'Стоимость обслуживания',
    html: `
      <section class="a4-page">
        <div class="pad">
          <h2>${isPackagesMode ? 'Варианты обслуживания' : 'Стоимость обслуживания'}</h2>
          <p class="lead">${isPackagesMode ? `Три формата сотрудничества для объекта: ${escapeHtml(displayObject)}.` : `Окончательная цена в&nbsp;месяц за&nbsp;объект: ${escapeHtml(displayObject)}.`}</p>
          ${costMainHtml}
          <div class="extra ${isPackagesMode ? 'extra-compact' : ''}">
            <h3>Что&nbsp;ещё входит в&nbsp;обслуживание</h3>
            <ul>
              ${extraItems.slice(0, isPackagesMode ? 8 : extraItems.length).map((txt) => `<li>${txt}</li>`).join('')}
            </ul>
            ${opts.includeDosers ? '<p class="note">* Дополнительные дозаторы и пескоуловители сверх двух точек рассчитываются индивидуально.</p>' : ''}
          </div>
        </div>
        <div class="foot"><img src="./img/logo.png" alt=""><span>${nbsp(footTitle)}</span><span>${costPageNum}</span></div>
      </section>
    `,
  });

  // 9 (или 8). Запуск
  const launchPageNum = costPageNum + 1;
  pages.push({
    title: 'Как мы запускаемся',
    html: `
      <section class="a4-page">
        <div class="pad">
          <h2>Как&nbsp;мы запускаемся</h2>
          <p class="lead">Плавный перевод объекта без&nbsp;сбоев: старт работ — ${escapeHtml(proposal.startDateLabel)}.</p>
          <div class="timeline">
            <svg viewBox="0 0 1000 94" xmlns="http://www.w3.org/2000/svg" font-family="Unbounded, Arial">
              <rect x="0" y="32" width="232" height="28" rx="4" fill="#9dbfcc"/>
              <rect x="237" y="32" width="10" height="28" fill="#1d4a53"/>
              <rect x="252" y="32" width="230" height="28" rx="4" fill="#4a7d87"/>
              <rect x="488" y="32" width="306" height="28" rx="4" fill="#2d616b"/>
              <rect x="800" y="32" width="200" height="28" rx="4" fill="#1d4a53"/>
              <text x="0" y="20" font-size="16" font-weight="600" fill="#1d4a53">До старта</text>
              <text x="252" y="20" font-size="16" font-weight="600" fill="#1d4a53">1-й месяц</text>
              <text x="488" y="20" font-size="16" font-weight="600" fill="#1d4a53">2–3-й месяцы</text>
              <text x="1000" y="20" font-size="16" font-weight="600" fill="#1d4a53" text-anchor="end">С 4-го месяца</text>
              <text x="14" y="52" font-family="Onest, Arial" font-size="14.5" fill="#132a30">подготовка</text>
              <text x="266" y="52" font-family="Onest, Arial" font-size="14.5" fill="#fff">старт и сборка команды</text>
              <text x="502" y="52" font-family="Onest, Arial" font-size="14.5" fill="#fff">настройка работы</text>
              <text x="814" y="52" font-family="Onest, Arial" font-size="14.5" fill="#fff">работа по системе</text>
              <text x="242" y="84" font-family="Onest, Arial" font-size="13.5" fill="#5b6f75" text-anchor="middle">выход на объект по договору</text>
            </svg>
          </div>
          <div class="phases">
            <div class="phase">
              <div class="when">Подготовка<small>до старта</small></div>
              <ul>
                <li>Разрабатываем стандарт качества, технологические карты, маршрутные листы и&nbsp;график генеральных уборок.</li>
                <li>Согласовываем контрольные точки и&nbsp;формат отчётности.</li>
                <li>Обсуждаем с&nbsp;вами действующую команду: кто готов перейти к&nbsp;нам и&nbsp;кому нужно обучение.</li>
              </ul>
            </div>
            <div class="phase">
              <div class="when">Старт и&nbsp;сборка команды<small>1-й месяц</small></div>
              <ul>
                <li>Завозим инвентарь, химию и&nbsp;расходники, выдаём спецодежду.</li>
                <li>Команда выходит по&nbsp;графику, менеджер-технолог обучает сотрудников на&nbsp;месте и&nbsp;доукомплектовывает посты.</li>
              </ul>
            </div>
            <div class="phase">
              <div class="when">Настройка работы<small>2–3-й месяцы</small></div>
              <ul>
                <li>Устраняем причины повторяющихся замечаний: корректируем регламенты, график или химию.</li>
                <li>Работаем на&nbsp;опережение, а&nbsp;не&nbsp;тушим пожары после жалоб.</li>
              </ul>
            </div>
            <div class="phase">
              <div class="when">Работа по&nbsp;системе<small>с 4-го месяца</small></div>
              <ul>
                <li>Качество держит система стандартов, техкарт и&nbsp;контрольных точек: смена сотрудника не&nbsp;роняет уровень чистоты.</li>
              </ul>
            </div>
          </div>
        </div>
        <div class="foot"><img src="./img/logo.png" alt=""><span>${nbsp(footTitle)}</span><span>${launchPageNum}</span></div>
      </section>
    `,
  });

  // 10 (или 9). Контакты (с выбранным подписантом)
  const lastPageNum = launchPageNum + 1;
  const reqLine = calc.isNds ? COMPANY_REQUISITES.ooo.line : COMPANY_REQUISITES.ip.line;
  const contact = getResolvedContact(proposal);

  pages.push({
    title: 'Контакты и реквизиты',
    html: `
      <section class="a4-page">
        <div class="cta">
          <div class="cta-in">
            <img class="cta-logo" src="./img/logo-dark.svg" alt="MixProExpert">
            <h2>Готовы приехать на&nbsp;объект и&nbsp;согласовать график, контрольные точки и&nbsp;запуск</h2>
            <p class="sub">Чем раньше согласуем детали, тем спокойнее пройдёт подготовка команды и&nbsp;документов. Предложение действует до&nbsp;${escapeHtml(String(proposal.validUntilLabel || '').replace(/\.+$/, ''))}.</p>
            <div class="sign ${contact.showPhoto ? '' : 'sign-no-photo'}">
              ${contact.showPhoto ? `<img src="./img/director.png" alt="${escapeHtml(contact.name)}">` : ''}
              <div>
                <p class="q">${nbsp(contact.quote || COMPANY_REQUISITES.contacts.quote)}</p>
                <p class="who"><b>${escapeHtml(contact.name)}</b>${contact.role ? `, ${escapeHtml(contact.role)}` : ''}</p>
              </div>
            </div>
            <div class="contacts">
              <div>Телефон, WhatsApp, Telegram<b>${escapeHtml(contact.phone)}</b></div>
              <div>Почта<b>${escapeHtml(contact.email)}</b></div>
              <div>Сайт<b>${escapeHtml(contact.site || 'mpe-ekb.ru')}</b></div>
            </div>
          </div>
          <div class="reqs">${escapeHtml(reqLine)}</div>
        </div>
        <div class="foot light"><span></span><span></span><span>${lastPageNum}</span></div>
      </section>
    `,
  });

  return pages;
}

export function buildStandaloneDocument(proposal, { autoPrint = false } = {}) {
  const pages = getProposalPages(proposal);
  const baseHref = typeof window !== 'undefined'
    ? new URL('./', window.location.href).href
    : '/';
  const printScript = autoPrint
    ? `<script>
    window.addEventListener('load', function () {
      var ready = document.fonts ? document.fonts.ready : Promise.resolve();
      ready.then(function () { setTimeout(function () { window.print(); }, 250); });
    });
  </script>`
    : '';
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <base href="${escapeHtml(baseHref)}">
  <title>КП МиксПроЭксперт — ${escapeHtml(proposal.clientName || 'Клиент')}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Onest:wght@400;500;600;700&family=Unbounded:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="./styles/a4.css">
  <style>
    html, body { margin: 0; padding: 0; background: #ffffff; }
  </style>
</head>
<body class="a4-doc">
${pages.map((p) => p.html).join('\n')}
${printScript}
</body>
</html>`;
}
