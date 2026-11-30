/**
 * 간단한 서식 지원 XLSX 작성기 (외부 의존 없음).
 *  - 굵게·배경색·테두리·숫자 서식(#,##0)·가로 병합·열 너비·A4 인쇄 설정 지원
 *  - 사용: XlsxWrite.download('파일명.xlsx', [{ name: '시트', cols: [14, 30], rows: [[cell, ...], ...] }])
 *    cell: 문자열/숫자, 또는 { v: 값, s: 스타일명, span: 가로 병합 칸 수 }
 */
const XlsxWrite = (() => {
  // ---- ZIP (무압축) ----
  const CRC = new Int32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); CRC[i] = c; }
  function crc32(u8) { let c = -1; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ -1) >>> 0; }
  const enc = new TextEncoder();
  function zip(files) {
    const parts = []; const central = []; let offset = 0;
    const u16 = n => [n & 0xFF, (n >>> 8) & 0xFF]; const u32 = n => [n & 0xFF, (n >>> 8) & 0xFF, (n >>> 16) & 0xFF, (n >>> 24) & 0xFF];
    const now = new Date(); const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1); const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    files.forEach(f => {
      const name = enc.encode(f.name); const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data; const crc = crc32(data);
      const local = new Uint8Array([0x50, 0x4B, 3, 4, ...u16(20), ...u16(0x800), ...u16(0), ...u16(dosTime), ...u16(dosDate), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...name]);
      parts.push(local, data);
      central.push(new Uint8Array([0x50, 0x4B, 1, 2, ...u16(20), ...u16(20), ...u16(0x800), ...u16(0), ...u16(dosTime), ...u16(dosDate), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name]));
      offset += local.length + data.length;
    });
    const cdSize = central.reduce((a, c) => a + c.length, 0);
    const end = new Uint8Array([0x50, 0x4B, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cdSize), ...u32(offset), ...u16(0)]);
    return new Blob([...parts, ...central, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ---- 스타일 ----
  const FONTS = [
    '<font><sz val="11"/><name val="맑은 고딕"/></font>',
    '<font><b/><sz val="11"/><name val="맑은 고딕"/></font>',
    '<font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/></font>',
    '<font><sz val="11"/><color rgb="FF0000FF"/><name val="맑은 고딕"/></font>',
    '<font><sz val="11"/><color rgb="FFC00000"/><name val="맑은 고딕"/></font>',
    '<font><b/><sz val="16"/><name val="맑은 고딕"/></font>',
    '<font><b/><sz val="11"/><color rgb="FFC00000"/><name val="맑은 고딕"/></font>',
    '<font><sz val="9"/><color rgb="FF808080"/><name val="맑은 고딕"/></font>'
  ];
  const FILLS = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']
    .concat(['FFF0F0F0', 'FF5B9BD5', 'FFC00000', 'FFED7D31', 'FF8497B0', 'FFFFFF00', 'FFE2EFDA'].map(c => `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>`));
  const BORDERS = ['<border><left/><right/><top/><bottom/><diagonal/></border>', '<border><left style="thin"><color auto="1"/></left><right style="thin"><color auto="1"/></right><top style="thin"><color auto="1"/></top><bottom style="thin"><color auto="1"/></bottom><diagonal/></border>'];
  const NUM = 164; // #,##0
  const STYLE_DEFS = {
    none: { font: 0 }, title: { font: 5, align: 'center' }, note: { font: 7, align: 'right' },
    secIncome: { font: 2, fill: 3, border: 1, align: 'center' }, secExpense: { font: 2, fill: 4, border: 1, align: 'center' },
    secSub: { font: 2, fill: 5, border: 1, align: 'center' }, secTotal: { font: 2, fill: 6, border: 1, align: 'center' },
    th: { font: 1, fill: 2, border: 1, align: 'center' }, text: { font: 0, border: 1, align: 'center' }, left: { font: 0, border: 1, align: 'left' },
    num: { font: 0, border: 1, fmt: NUM, align: 'right' }, numBlue: { font: 3, border: 1, fmt: NUM, align: 'right' }, numRed: { font: 4, border: 1, fmt: NUM, align: 'right' },
    textBlue: { font: 3, border: 1, align: 'center' },
    sub: { font: 1, fill: 7, border: 1, align: 'right' }, subNum: { font: 1, fill: 7, border: 1, fmt: NUM, align: 'right' },
    bal: { font: 1, fill: 8, border: 1, fmt: NUM, align: 'right' }, neg: { font: 6, border: 1, fmt: NUM, align: 'right' }
  };
  const STYLE_NAMES = Object.keys(STYLE_DEFS);
  const styleIndex = name => Math.max(0, STYLE_NAMES.indexOf(name || 'none'));
  function stylesXml() {
    const xfs = STYLE_NAMES.map(n => { const d = STYLE_DEFS[n]; return `<xf numFmtId="${d.fmt || 0}" fontId="${d.font || 0}" fillId="${d.fill || 0}" borderId="${d.border || 0}" xfId="0"${d.fmt ? ' applyNumberFormat="1"' : ''}${d.font ? ' applyFont="1"' : ''}${d.fill ? ' applyFill="1"' : ''}${d.border ? ' applyBorder="1"' : ''} applyAlignment="1"><alignment horizontal="${d.align || 'general'}" vertical="center" wrapText="1"/></xf>`; });
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="${NUM}" formatCode="#,##0"/></numFmts><fonts count="${FONTS.length}">${FONTS.join('')}</fonts><fills count="${FILLS.length}">${FILLS.join('')}</fills><borders count="${BORDERS.length}">${BORDERS.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  }

  // ---- 시트 ----
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colName = i => { let s = ''; i += 1; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  function sheetXml(sheet) {
    const merges = []; const rowsXml = [];
    (sheet.rows || []).forEach((row, ri) => {
      const cells = []; let ci = 0;
      (row || []).forEach(cell => {
        const c = cell && typeof cell === 'object' ? cell : { v: cell };
        const ref = colName(ci) + (ri + 1); const s = styleIndex(c.s);
        if (c.v == null || c.v === '') cells.push(`<c r="${ref}" s="${s}"/>`);
        else if (typeof c.v === 'number' && isFinite(c.v)) cells.push(`<c r="${ref}" s="${s}"><v>${c.v}</v></c>`);
        else cells.push(`<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(c.v)}</t></is></c>`);
        const span = Math.max(1, c.span | 0);
        for (let k = 1; k < span; k++) cells.push(`<c r="${colName(ci + k)}${ri + 1}" s="${s}"/>`);
        if (span > 1) merges.push(`${ref}:${colName(ci + span - 1)}${ri + 1}`);
        ci += span;
      });
      const h = sheet.heights && sheet.heights[ri];
      rowsXml.push(`<row r="${ri + 1}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cells.join('')}</row>`);
    });
    const cols = (sheet.cols || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${rowsXml.join('')}</sheetData>${merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sheet.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  }

  function build(sheets) {
    const files = [];
    files.push({ name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` });
    files.push({ name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` });
    files.push({ name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${esc(String(s.name || 'Sheet' + (i + 1)).replace(/[\\/*?:[\]]/g, ' ').slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` });
    files.push({ name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` });
    files.push({ name: 'xl/styles.xml', data: stylesXml() });
    sheets.forEach((s, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s) }));
    return zip(files);
  }

  function download(filename, sheets) {
    const blob = build(sheets);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  return { build, download, STYLE_NAMES };
})();
if (typeof module === 'object' && module.exports) module.exports = XlsxWrite;
