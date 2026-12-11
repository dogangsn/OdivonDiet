import { Client, Sex } from '../../domain/diet.models';

/** Spreadsheet as rows of cell text; the first row holds the column titles. */
export type Sheet = string[][];

export type ImportField =
  | 'fullName'
  | 'firstName'
  | 'lastName'
  | 'phone'
  | 'email'
  | 'birthDate'
  | 'sex'
  | 'heightCm'
  | 'startWeightKg'
  | 'targetWeightKg'
  | 'conditions'
  | 'allergies'
  | 'notes';

export const IMPORT_FIELDS: readonly {
  id: ImportField;
  label: string;
  aliases: readonly string[];
}[] = [
  {
    id: 'fullName',
    label: 'Ad soyad',
    aliases: [
      'adsoyad',
      'adisoyadi',
      'isimsoyisim',
      'adsoyadi',
      'danisan',
      'danisanadi',
      'hasta',
      'hastaadi',
      'musteri',
      'name',
      'fullname',
    ],
  },
  { id: 'firstName', label: 'Ad', aliases: ['ad', 'adi', 'isim', 'firstname'] },
  {
    id: 'lastName',
    label: 'Soyad',
    aliases: ['soyad', 'soyadi', 'soyisim', 'lastname', 'surname'],
  },
  {
    id: 'phone',
    label: 'Telefon',
    aliases: [
      'telefon',
      'tel',
      'telno',
      'telefonno',
      'telefonnumarasi',
      'cep',
      'ceptelefonu',
      'gsm',
      'phone',
      'mobile',
    ],
  },
  {
    id: 'email',
    label: 'E-posta',
    aliases: ['eposta', 'email', 'mail', 'epostaadresi', 'emailadresi'],
  },
  {
    id: 'birthDate',
    label: 'Doğum tarihi',
    aliases: ['dogumtarihi', 'dogum', 'dtarihi', 'birthdate', 'birthday'],
  },
  { id: 'sex', label: 'Cinsiyet', aliases: ['cinsiyet', 'cinsiyeti', 'sex', 'gender'] },
  { id: 'heightCm', label: 'Boy (cm)', aliases: ['boy', 'boycm', 'boyu', 'height'] },
  {
    id: 'startWeightKg',
    label: 'Kilo (kg)',
    aliases: [
      'kilo',
      'kilokg',
      'agirlik',
      'baslangickilo',
      'baslangickilosu',
      'ilkkilo',
      'guncelkilo',
      'weight',
    ],
  },
  {
    id: 'targetWeightKg',
    label: 'Hedef kilo (kg)',
    aliases: ['hedefkilo', 'hedef', 'hedefkilokg', 'idealkilo', 'targetweight'],
  },
  {
    id: 'conditions',
    label: 'Hastalıklar',
    aliases: ['hastalik', 'hastaliklar', 'kronikhastalik', 'saglikdurumu', 'tani', 'conditions'],
  },
  {
    id: 'allergies',
    label: 'Alerjiler',
    aliases: ['alerji', 'alerjiler', 'intolerans', 'allergies'],
  },
  { id: 'notes', label: 'Not', aliases: ['not', 'notlar', 'aciklama', 'notes', 'klinik not'] },
];

export type Mapping = Partial<Record<ImportField, number>>;

/** Lower-case ASCII key for matching Turkish column titles ("Doğum Tarihi" → "dogumtarihi"). */
export function headerKey(text: string): string {
  return text
    .toLocaleLowerCase('tr')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/[^a-z0-9]/g, '');
}

export function guessMapping(headers: readonly string[]): Mapping {
  const mapping: Mapping = {};
  const keys = headers.map(headerKey);
  for (const field of IMPORT_FIELDS) {
    const aliases = field.aliases.map(headerKey);
    let index = keys.findIndex((k) => aliases.includes(k));
    if (index < 0)
      index = keys.findIndex((k) => k && aliases.some((a) => a.length > 3 && k.startsWith(a)));
    if (index >= 0 && !Object.values(mapping).includes(index)) mapping[field.id] = index;
  }
  // A single "Ad Soyad" column wins over a loosely matched "Ad".
  if (mapping.fullName !== undefined && mapping.lastName === undefined) delete mapping.firstName;
  return mapping;
}

/** Parses CSV / text pasted from Excel. Detects tab, semicolon or comma separators and quotes. */
export function parseDelimited(text: string): Sheet {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string) => firstLine.split(c).length - 1;
  const sep = count('\t') > 0 ? '\t' : count(';') >= count(',') && count(';') > 0 ? ';' : ',';
  const rows: Sheet = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some((c) => c !== ''));
}

/* ---------- .xlsx (a zip of XML files), read without any library ---------- */

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Response(data as BodyInit).body!.pipeThrough(
    new DecompressionStream('deflate-raw'),
  );
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzip(
  buffer: ArrayBuffer,
  wanted: (name: string) => boolean,
): Promise<Map<string, string>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('Dosya okunamadı: geçerli bir .xlsx değil.');
  const entries = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const out = new Map<string, string>();
  const decoder = new TextDecoder();
  for (let n = 0; n < entries; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!wanted(name)) continue;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + compSize);
    out.set(name, decoder.decode(method === 0 ? raw : await inflateRaw(raw)));
  }
  return out;
}

function columnIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Reads the first worksheet of an .xlsx file. Dates come back as Excel serial numbers. */
export async function readXlsx(buffer: ArrayBuffer): Promise<Sheet> {
  const files = await unzip(
    buffer,
    (n) =>
      n === 'xl/sharedStrings.xml' ||
      n === 'xl/workbook.xml' ||
      n === 'xl/_rels/workbook.xml.rels' ||
      /^xl\/worksheets\/sheet\d+\.xml$/.test(n),
  );
  const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');
  const shared = files.has('xl/sharedStrings.xml')
    ? Array.from(parse(files.get('xl/sharedStrings.xml')!).getElementsByTagName('si')).map((si) =>
        Array.from(si.getElementsByTagName('t'))
          .map((t) => t.textContent ?? '')
          .join(''),
      )
    : [];
  // First sheet in workbook order, falling back to the lowest sheet number.
  let sheetPath = '';
  const wb = files.get('xl/workbook.xml');
  const rels = files.get('xl/_rels/workbook.xml.rels');
  if (wb && rels) {
    const first = parse(wb).getElementsByTagName('sheet')[0];
    const rid =
      first?.getAttribute('r:id') ??
      first?.getAttributeNS(
        'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
        'id',
      );
    const target = Array.from(parse(rels).getElementsByTagName('Relationship'))
      .find((r) => r.getAttribute('Id') === rid)
      ?.getAttribute('Target');
    if (target) sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
  }
  if (!files.has(sheetPath)) {
    sheetPath =
      [...files.keys()]
        .filter((k) => k.startsWith('xl/worksheets/'))
        .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0] ?? '';
  }
  const xml = files.get(sheetPath);
  if (!xml) throw new Error('Dosyada çalışma sayfası bulunamadı.');
  const rows: Sheet = [];
  for (const r of Array.from(parse(xml).getElementsByTagName('row'))) {
    const row: string[] = [];
    for (const c of Array.from(r.getElementsByTagName('c'))) {
      const ref = c.getAttribute('r');
      const col = ref ? columnIndex(ref) : row.length;
      const type = c.getAttribute('t');
      const v = c.getElementsByTagName('v')[0]?.textContent ?? '';
      let text = v;
      if (type === 's') text = shared[Number(v)] ?? '';
      else if (type === 'inlineStr')
        text = Array.from(c.getElementsByTagName('t'))
          .map((t) => t.textContent ?? '')
          .join('');
      else if (type === 'b') text = v === '1' ? 'DOĞRU' : 'YANLIŞ';
      while (row.length < col) row.push('');
      row[col] = text.trim();
    }
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c !== ''));
}

/* ---------- turning rows into clients ---------- */

export function parseNumber(text: string): number | null {
  const t = text.replace(/[^\d.,-]/g, '');
  if (!t) return null;
  // "1.234,5" (Turkish) and "1234.5" both work.
  const normalized = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Accepts 15.03.1990, 15/03/1990, 1990-03-15 and Excel serial numbers. Returns YYYY-MM-DD or ''. */
export function parseDate(text: string): string {
  const t = text.trim();
  if (!t) return '';
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/.exec(t);
  if (m) {
    const year =
      m[3].length === 2 ? (Number(m[3]) > 30 ? 1900 : 2000) + Number(m[3]) : Number(m[3]);
    return `${year}-${pad(+m[2])}-${pad(+m[1])}`;
  }
  if (/^\d{4,5}(\.\d+)?$/.test(t)) {
    const serial = Math.floor(Number(t));
    if (serial > 365 && serial < 80000) {
      const d = new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
      return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    }
  }
  if (/^\d{4}$/.test(t)) return `${t}-01-01`;
  return '';
}

export function parseSex(text: string): Sex {
  const k = headerKey(text);
  return ['e', 'erkek', 'bay', 'm', 'male', 'man'].includes(k) ? 'male' : 'female';
}

function splitList(text: string): string[] {
  return text
    .split(/[,;/\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function normalizePhone(text: string): string {
  const digits = text.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('90')) return `0${digits.slice(2)}`;
  if (digits.length === 10 && digits.startsWith('5')) return `0${digits}`;
  return digits ? digits : '';
}

export type ClientDraft = Omit<Client, 'id' | 'createdAt'>;

export interface ImportResult {
  readonly drafts: ClientDraft[];
  readonly skipped: { readonly row: number; readonly reason: string }[];
}

/** Builds clients from data rows (header excluded). Rows matching an existing client are skipped. */
export function buildClients(
  rows: Sheet,
  mapping: Mapping,
  existing: readonly Pick<Client, 'firstName' | 'lastName' | 'phone' | 'email'>[],
  firstRowNumber = 2,
): ImportResult {
  const cell = (row: string[], f: ImportField) => {
    const i = mapping[f];
    return i === undefined ? '' : (row[i] ?? '').trim();
  };
  const seenPhones = new Set(existing.map((c) => normalizePhone(c.phone)).filter(Boolean));
  const seenEmails = new Set(existing.map((c) => c.email.trim().toLowerCase()).filter(Boolean));
  const seenNames = new Set(existing.map((c) => headerKey(`${c.firstName}${c.lastName}`)));
  const drafts: ClientDraft[] = [];
  const skipped: { row: number; reason: string }[] = [];

  rows.forEach((row, i) => {
    const rowNumber = firstRowNumber + i;
    let first = cell(row, 'firstName');
    let last = cell(row, 'lastName');
    const full = cell(row, 'fullName');
    if (!first && full) {
      const parts = full.split(/\s+/);
      last = last || (parts.length > 1 ? parts.pop()! : '');
      first = parts.join(' ');
    }
    if (!first && !last) {
      skipped.push({ row: rowNumber, reason: 'Ad yok' });
      return;
    }
    const phone = normalizePhone(cell(row, 'phone'));
    const email = cell(row, 'email').toLowerCase();
    const nameKey = headerKey(`${first}${last}`);
    if (
      (phone && seenPhones.has(phone)) ||
      (email && seenEmails.has(email)) ||
      seenNames.has(nameKey)
    ) {
      skipped.push({ row: rowNumber, reason: 'Zaten kayıtlı' });
      return;
    }
    if (phone) seenPhones.add(phone);
    if (email) seenEmails.add(email);
    seenNames.add(nameKey);

    const height = parseNumber(cell(row, 'heightCm'));
    const weight = parseNumber(cell(row, 'startWeightKg'));
    const target = parseNumber(cell(row, 'targetWeightKg'));
    const notes = cell(row, 'notes');
    drafts.push({
      firstName: first,
      lastName: last,
      email,
      phone,
      birthDate: parseDate(cell(row, 'birthDate')),
      sex: parseSex(cell(row, 'sex')),
      // Height in metres ("1,65") is converted to centimetres.
      heightCm: height ? (height < 3 ? Math.round(height * 100) : Math.round(height)) : 0,
      startWeightKg: weight ?? 0,
      targetWeightKg: target ?? weight ?? 0,
      activity: 'light',
      program: 'weight_loss',
      conditions: splitList(cell(row, 'conditions')),
      allergies: splitList(cell(row, 'allergies')),
      consentAt: null,
      status: 'active',
      ...(notes ? { clinicalNotes: notes } : {}),
    });
  });
  return { drafts, skipped };
}

/** A ready-to-fill template; semicolons so Turkish Excel opens it in columns. */
export function templateCsv(): string {
  return (
    '﻿' +
    [
      'Ad Soyad;Telefon;E-posta;Doğum Tarihi;Cinsiyet;Boy;Kilo;Hedef Kilo;Hastalıklar;Alerjiler;Not',
      'Ayşe Yılmaz;0532 123 45 67;ayse@ornek.com;15.03.1990;Kadın;165;78,5;65;İnsülin direnci;Laktoz;Haftada 2 spor',
    ].join('\r\n')
  );
}
