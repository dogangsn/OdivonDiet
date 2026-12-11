import { describe, expect, it } from 'vitest';
import {
  buildClients,
  guessMapping,
  parseDate,
  parseDelimited,
  parseNumber,
  readXlsx,
  templateCsv,
} from './client-import';

/** Builds a minimal .xlsx (zip) with deflated entries, like Excel writes. */
async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Response(bytes as BodyInit).body!.pipeThrough(
    new CompressionStream('deflate-raw'),
  );
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function zip(files: Record<string, string>): Promise<ArrayBuffer> {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBytes = enc.encode(name);
    const data = await deflateRaw(enc.encode(content));
    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, 8, true);
    lv.setUint32(18, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(20, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const cdSize = centrals.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, centrals.length, true);
  ev.setUint16(10, centrals.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);
  const all = new Uint8Array(offset + cdSize + 22);
  let p = 0;
  for (const part of [...locals, ...centrals, end]) {
    all.set(part, p);
    p += part.length;
  }
  return all.buffer;
}

describe('client import', () => {
  it('parses Turkish Excel CSV (semicolons, BOM, quotes) and tab-separated paste', () => {
    expect(parseDelimited('﻿Ad Soyad;Kilo\r\n"Yılmaz; Ayşe";78,5\r\n')).toEqual([
      ['Ad Soyad', 'Kilo'],
      ['Yılmaz; Ayşe', '78,5'],
    ]);
    expect(parseDelimited('Ad\tTelefon\nAli Kaya\t0532 111 22 33\n\n')).toEqual([
      ['Ad', 'Telefon'],
      ['Ali Kaya', '0532 111 22 33'],
    ]);
  });

  it('recognises Turkish column titles', () => {
    const m = guessMapping([
      'Adı Soyadı',
      'Cep Telefonu',
      'E-Posta',
      'Doğum Tarihi',
      'Boy',
      'Kilo',
      'Hedef Kilo',
    ]);
    expect(m).toEqual({
      fullName: 0,
      phone: 1,
      email: 2,
      birthDate: 3,
      heightCm: 4,
      startWeightKg: 5,
      targetWeightKg: 6,
    });
    expect(guessMapping(['İsim', 'Soyisim'])).toEqual({ firstName: 0, lastName: 1 });
  });

  it('reads numbers and dates in Turkish and Excel formats', () => {
    expect(parseNumber('78,5 kg')).toBe(78.5);
    expect(parseNumber('1.234,5')).toBe(1234.5);
    expect(parseNumber('')).toBeNull();
    expect(parseDate('15.03.1990')).toBe('1990-03-15');
    expect(parseDate('1990-3-5')).toBe('1990-03-05');
    expect(parseDate('32947')).toBe('1990-03-15');
    expect(parseDate('abc')).toBe('');
  });

  it('builds clients, splits full names and skips duplicates and empty names', () => {
    const rows = [
      ['Ayşe Nur Yılmaz', '+90 532 123 45 67', '1,65', '78,5', ''],
      ['', '0533', '', '', ''],
      ['Mehmet Kaya', '0544 000 00 00', '180', '95', '85'],
      ['Ayşe Nur Yılmaz', '', '', '', ''],
    ];
    const r = buildClients(
      rows,
      { fullName: 0, phone: 1, heightCm: 2, startWeightKg: 3, targetWeightKg: 4 },
      [{ firstName: 'Mehmet', lastName: 'Kaya', phone: '05440000000', email: '' }],
    );
    expect(r.drafts).toHaveLength(1);
    expect(r.drafts[0]).toMatchObject({
      firstName: 'Ayşe Nur',
      lastName: 'Yılmaz',
      phone: '05321234567',
      heightCm: 165,
      startWeightKg: 78.5,
      targetWeightKg: 78.5,
      status: 'active',
    });
    expect(r.skipped).toEqual([
      { row: 3, reason: 'Ad yok' },
      { row: 4, reason: 'Zaten kayıtlı' },
      { row: 5, reason: 'Zaten kayıtlı' },
    ]);
  });

  it('reads the first sheet of an .xlsx file', async () => {
    const buffer = await zip({
      'xl/workbook.xml':
        '<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Danışanlar" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels':
        '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/sharedStrings.xml':
        '<sst><si><t>Ad Soyad</t></si><si><t>Kilo</t></si><si><r><t>Ayşe </t></r><r><t>Yılmaz</t></r></si></sst>',
      'xl/worksheets/sheet1.xml':
        '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="s"><v>1</v></c></row><row r="2"><c r="A2" t="s"><v>2</v></c><c r="C2"><v>78.5</v></c></row></sheetData></worksheet>',
    });
    expect(await readXlsx(buffer)).toEqual([
      ['Ad Soyad', '', 'Kilo'],
      ['Ayşe Yılmaz', '', '78.5'],
    ]);
  });

  it('offers a template that maps itself', () => {
    const sheet = parseDelimited(templateCsv());
    const r = buildClients(sheet.slice(1), guessMapping(sheet[0]), []);
    expect(r.drafts[0]).toMatchObject({
      firstName: 'Ayşe',
      lastName: 'Yılmaz',
      sex: 'female',
      birthDate: '1990-03-15',
      heightCm: 165,
      startWeightKg: 78.5,
      targetWeightKg: 65,
      conditions: ['İnsülin direnci'],
      allergies: ['Laktoz'],
      clinicalNotes: 'Haftada 2 spor',
    });
  });
});
