import zlib from 'node:zlib';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

/**
 * Нативный ZIP-ридер для DOCX и XLSX без сторонних npm-пакетов.
 * Поддерживает методы сжатия 0 (store) и 8 (deflate).
 */
function extractZipEntries(buf) {
  const entries = new Map();
  // Ищем End of Central Directory (EOCD) с конца файла
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('Файл не является корректным ZIP/DOCX/XLSX архивом');
  }

  const cdCount = buf.readUInt16LE(eocdOffset + 10);
  let cdOffset = buf.readUInt32LE(eocdOffset + 16);

  for (let i = 0; i < cdCount; i++) {
    if (cdOffset + 46 > buf.length || buf.readUInt32LE(cdOffset) !== 0x02014b50) break;
    const compression = buf.readUInt16LE(cdOffset + 10);
    const compSize = buf.readUInt32LE(cdOffset + 20);
    const nameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buf.readUInt32LE(cdOffset + 42);
    const name = buf.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString('utf8');

    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/')) continue;
    if (localHeaderOffset + 30 > buf.length || buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;
    const lhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const compData = buf.subarray(dataStart, dataStart + compSize);

    try {
      let data;
      if (compression === 0) {
        data = compData;
      } else if (compression === 8) {
        data = zlib.inflateRawSync(compData);
      } else {
        continue;
      }
      entries.set(name, data);
    } catch {
      // Пропускаем повреждённый элемент
    }
  }
  return entries;
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function extractTextFromDocx(buf) {
  const entries = extractZipEntries(buf);
  const docXml = entries.get('word/document.xml')?.toString('utf8');
  if (!docXml) throw new Error('Внутри DOCX не найден word/document.xml');

  const lines = [];
  // Извлекаем строки таблиц и параграфы в порядке следования
  const cleaned = docXml
    .replace(/<w:tab\b[^>]*\/>/g, '\t')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<\/w:tc>/g, ' | ')
    .replace(/<\/w:tr>/g, '\n')
    .replace(/<\/w:p>/g, '\n');

  const textOnly = decodeXmlEntities(cleaned.replace(/<[^>]+>/g, ''));
  for (const raw of textOnly.split('\n')) {
    const line = raw.replace(/\s+/g, ' ').replace(/\s*\|\s*$/, '').trim();
    if (line) lines.push(line);
  }
  return lines.join('\n');
}

function extractTextFromXlsx(buf) {
  const entries = extractZipEntries(buf);
  const sharedStrings = [];
  const ssXml = entries.get('xl/sharedStrings.xml')?.toString('utf8');
  if (ssXml) {
    const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
    let m;
    while ((m = siRegex.exec(ssXml)) !== null) {
      const t = decodeXmlEntities(m[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
      sharedStrings.push(t);
    }
  }

  const sheetNames = [...entries.keys()]
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort();

  const out = [];
  for (const sName of sheetNames) {
    const xml = entries.get(sName)?.toString('utf8') || '';
    const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
    let rm;
    while ((rm = rowRegex.exec(xml)) !== null) {
      const cells = [];
      const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
      let cm;
      while ((cm = cellRegex.exec(rm[1])) !== null) {
        const attrs = cm[1];
        const body = cm[2];
        const typeMatch = attrs.match(/\bt="([^"]+)"/);
        const cellType = typeMatch ? typeMatch[1] : '';
        const vMatch = body.match(/<v>([\s\S]*?)<\/v>/);
        const isMatch = body.match(/<is>([\s\S]*?)<\/is>/);
        let val = '';
        if (cellType === 's' && vMatch) {
          val = sharedStrings[Number(vMatch[1])] ?? '';
        } else if (cellType === 'inlineStr' && isMatch) {
          val = decodeXmlEntities(isMatch[1].replace(/<[^>]+>/g, '')).trim();
        } else if (vMatch) {
          val = decodeXmlEntities(vMatch[1]).trim();
        }
        if (val) cells.push(val);
      }
      if (cells.length) out.push(cells.join(' | '));
    }
  }
  return out.join('\n');
}

async function extractTextFromPdf(buf) {
  // Пробуем через python + pypdf (если установлен в окружении)
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kp-tz-pdf-'));
  const pdfPath = path.join(tmpDir, 'input.pdf');
  try {
    await fs.writeFile(pdfPath, buf);
    const pyScript = `
import sys
try:
    from pypdf import PdfReader
except ImportError:
    try:
        from PyPDF2 import PdfReader
    except ImportError:
        sys.exit(2)
reader = PdfReader(sys.argv[1])
parts = []
for page in reader.pages:
    txt = page.extract_text() or ""
    if txt.strip():
        parts.append(txt.strip())
sys.stdout.buffer.write("\\n\\n".join(parts).encode("utf-8"))
`;
    const pyCmd = process.platform === 'win32' ? 'python' : 'python3';
    const text = await new Promise((resolve, reject) => {
      const child = spawn(pyCmd, ['-c', pyScript, pdfPath], { windowsHide: true });
      const chunks = [];
      let errText = '';
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error('PDF parse timeout'));
      }, 20000);
      child.stdout.on('data', (d) => chunks.push(d));
      child.stderr.on('data', (d) => { errText += d.toString('utf8'); });
      child.on('error', (err) => { clearTimeout(timer); reject(err); });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve(Buffer.concat(chunks).toString('utf8'));
        else reject(new Error(errText || `exit ${code}`));
      });
    });
    if (text && text.trim()) return text.trim();
  } catch {
    // Fallback ниже
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }

  // Простой fallback для несжатых текстовых PDF-блоков
  const latin = buf.toString('latin1');
  const matches = latin.match(/\(([^()]{3,200})\)\s*Tj/g) || [];
  if (matches.length) {
    return matches.map((m) => m.replace(/^\(|\)\s*Tj$/g, '')).join('\n');
  }
  return '';
}

export function analyzeTzText(fileName, rawText) {
  const text = String(rawText || '').trim();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const zones = [];

  for (const line of lines) {
    // Ищем строки вида "Цех №1 | 1250,5 м²" или "Офисы — 450 м2"
    const m = line.match(/(.+?)\s*[—–\-|;:\t]\s*([\d\s]+[.,]?\d*)\s*(?:м2|м²|кв\.?\s*м|m2)?\b/i);
    if (!m) continue;
    const rawName = m[1].replace(/^[\d.)\-\s•]+/, '').trim();
    const rawNum = m[2].replace(/\s+/g, '').replace(',', '.');
    const area = parseFloat(rawNum);
    if (!rawName || rawName.length < 2 || rawName.length > 110) continue;
    if (!Number.isFinite(area) || area < 5 || area > 500000) continue;
    if (/^(итого|всего|total|площадь\s+общая)$/i.test(rawName)) continue;

    const lower = line.toLowerCase();
    let frequency = 'daily5';
    if (lower.includes('7/0') || lower.includes('без выходн') || lower.includes('ежедневно 7')) frequency = 'daily7';
    else if (lower.includes('6/1')) frequency = 'daily6';
    else if (lower.includes('2 раза в нед') || lower.includes('дважды в нед')) frequency = 'twiceWeek';
    else if (lower.includes('раз в нед') || lower.includes('еженед')) frequency = 'weekly';
    else if (lower.includes('2 раза в мес')) frequency = 'twiceMonth';
    else if (lower.includes('раз в мес') || lower.includes('ежемес')) frequency = 'monthly';

    zones.push({
      id: `tz-${zones.length + 1}`,
      name: rawName,
      type: lower.includes('цех') || lower.includes('произв') ? 'Производство'
        : lower.includes('офис') || lower.includes('кабин') ? 'Офис / АБК'
          : lower.includes('склад') ? 'Склад'
            : lower.includes('сануз') || lower.includes('душев') ? 'Санузлы'
              : 'Помещения',
      area,
      frequency,
    });
    if (zones.length >= 40) break;
  }

  const lowerAll = text.toLowerCase();
  const industry = lowerAll.includes('цех') || lowerAll.includes('завод') || lowerAll.includes('производств')
    ? 'factory'
    : lowerAll.includes('коворкинг') || lowerAll.includes('бизнес-центр') || lowerAll.includes('офис')
      ? 'office'
      : lowerAll.includes('гипермаркет') || lowerAll.includes('торгов') || lowerAll.includes('трц')
        ? 'retail'
        : lowerAll.includes('склад') || lowerAll.includes('логист') || lowerAll.includes('жк')
          ? 'warehouse'
          : 'factory';

  const noNds = lowerAll.includes('без ндс') || lowerAll.includes('усн');
  const onlyRf = lowerAll.includes('граждан рф') || lowerAll.includes('гражданство рф') || lowerAll.includes('только рф');
  const passMode = lowerAll.includes('пропускн') || lowerAll.includes('кпп') || lowerAll.includes('режимн');

  const requirements = [];
  if (onlyRf) requirements.push({ text: 'По ТЗ работают только граждане РФ (отключить миграционное сопровождение)', flag: 'noMigration', checked: true });
  if (passMode) requirements.push({ text: 'Пропускной режим на объекте (убрать обещание замены за 2 часа)', flag: 'noFast2h', checked: true });
  if (noNds) requirements.push({ text: 'Указан расчёт без НДС (ИП)', flag: 'ipNoNds', checked: true });
  else requirements.push({ text: 'Расчёт с НДС 22% (ООО «МиксПроЭксперт»)', flag: 'oooNds', checked: industry === 'factory' });

  // Пробуем вытащить заказчика из первых строк
  let clientName = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const clientMatch = text.match(/(?:заказчик|клиент|организация)\s*[:—–-]\s*([^\n]{3,80})/i);
  if (clientMatch) clientName = clientMatch[1].trim();

  let objectLabel = 'Объект по загруженному ТЗ';
  const addrMatch = text.match(/(?:адрес(?:\s+объекта)?|место\s+оказания\s+услуг)\s*[:—–-]\s*([^\n]{5,120})/i);
  if (addrMatch) objectLabel = addrMatch[1].trim();

  if (!zones.length) {
    // Попробуем найти хотя бы общую площадь
    const areaMatch = text.match(/([\d\s]+[.,]?\d*)\s*(?:м2|м²|кв\.?\s*м)/i);
    const fallbackArea = areaMatch ? parseFloat(areaMatch[1].replace(/\s+/g, '').replace(',', '.')) : 1000;
    zones.push({
      id: 'tz-1',
      name: 'Основная площадь по ТЗ (проверьте или разбейте через ИИ-чат)',
      type: 'Общие',
      area: Number.isFinite(fallbackArea) && fallbackArea > 0 ? fallbackArea : 1000,
      frequency: 'daily5',
    });
  }

  return {
    id: `up-${Date.now()}`,
    fileName,
    clientName,
    objectLabel,
    industry,
    legalEntity: noNds ? 'ip' : 'ooo',
    workDaysPerWeek: lowerAll.includes('7/0') ? 7 : lowerAll.includes('6/1') ? 6 : 5,
    zones,
    requirements,
    rawText: text.slice(0, 45000),
    extractedChars: text.length,
  };
}

export async function parseUploadedTzFile(fileName, buffer) {
  const ext = path.extname(fileName || '').toLowerCase();
  let rawText = '';

  if (['.txt', '.md', '.csv'].includes(ext)) {
    rawText = buffer.toString('utf8');
  } else if (ext === '.docx') {
    rawText = extractTextFromDocx(buffer);
  } else if (ext === '.xlsx') {
    rawText = extractTextFromXlsx(buffer);
  } else if (ext === '.pdf') {
    rawText = await extractTextFromPdf(buffer);
  } else {
    rawText = buffer.toString('utf8');
  }

  return analyzeTzText(fileName, rawText);
}
