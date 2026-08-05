// =============================================
// Timetable import parsing utilities.
// Supports two layouts:
//   1. Grid layout  — days as columns, time slots as rows (typical timetable)
//   2. Column layout — header row: Day | Start | End | Subject | Faculty | Room
// Plus a best-effort PDF text parser (positions -> grid layout).
// All parsing is best-effort: the admin reviews & fixes rows in an editable
// preview grid before anything is saved.
// =============================================

export interface ParsedImportRow {
  day: string;          // full day name, e.g. "Monday" ('' if unknown)
  start: string;        // "HH:MM" 24h ('' if unknown)
  end: string;          // "HH:MM" 24h ('' if unknown)
  subjectText: string;  // raw cell text used to match a subject
  facultyText: string;
  roomText: string;
}

const DAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

/** Normalize "mon", "Monday", "MONDAY" -> "Monday". Returns '' if no match. */
export const normalizeDay = (text: string): string => {
  const t = (text || '').trim().toLowerCase();
  if (t.length < 3) return '';
  const idx = DAY_NAMES.findIndex(d => d.startsWith(t.slice(0, 3)));
  if (idx < 0) return '';
  const name = DAY_NAMES[idx];
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** Normalize "9:00", "09.00", "1:15 PM" -> "09:00" / "13:15". Returns '' if no match. */
export const normalizeTime = (text: string): string => {
  const m = (text || '').match(/(\d{1,2})\s*[:.]\s*(\d{2})\s*([aApP]\.?[mM]\.?)?/);
  if (!m) return '';
  let h = parseInt(m[1], 10);
  const minutes = m[2];
  const ampm = (m[3] || '').toLowerCase();
  if (ampm.startsWith('p') && h < 12) h += 12;
  if (ampm.startsWith('a') && h === 12) h = 0;
  if (h > 23 || parseInt(minutes, 10) > 59) return '';
  return `${String(h).padStart(2, '0')}:${minutes}`;
};

const isBreakText = (t: string) => /break|lunch|recess|interval|free/i.test(t);

/** Parse a matrix-style sheet: a header row of day names, first column = time. */
export function parseGridRows(rows: any[][]): ParsedImportRow[] {
  const clean = rows.map(r => (Array.isArray(r) ? r : []).map(c => (c ?? '').toString().trim()));
  let headerIdx = -1;
  let dayCols: { col: number; day: string }[] = [];

  for (let i = 0; i < Math.min(clean.length, 10); i++) {
    const cols: { col: number; day: string }[] = [];
    clean[i].forEach((cell, col) => {
      const d = normalizeDay(cell);
      if (d && cell.length <= 12) cols.push({ col, day: d });
    });
    if (cols.length >= 2) { headerIdx = i; dayCols = cols; break; }
  }
  if (headerIdx < 0) return [];

  const out: ParsedImportRow[] = [];
  for (let r = headerIdx + 1; r < clean.length; r++) {
    const row = clean[r];
    // Find a time value in the first couple of cells
    let timeCell = '';
    for (let c = 0; c < Math.min(2, row.length); c++) {
      if (normalizeTime(row[c])) { timeCell = row[c]; break; }
    }
    if (!timeCell) continue;

    // The time cell may hold a range like "09:00 - 10:00"
    const parts = timeCell.split(/[-–—]/).map(normalizeTime).filter(Boolean);
    const start = parts[0] || '';
    const end = parts[1] || '';
    if (!start) continue;

    dayCols.forEach(({ col, day }) => {
      const text = (row[col] || '').trim();
      if (!text || isBreakText(text)) return;
      out.push({ day, start, end, subjectText: text, facultyText: '', roomText: '' });
    });
  }
  return out;
}

/** Parse a column-style sheet with a header row (Day, Start, End, Subject, ...). */
export function parseColumnRows(rows: any[][]): ParsedImportRow[] {
  const clean = rows.map(r => (Array.isArray(r) ? r : []).map(c => (c ?? '').toString().trim()));
  if (clean.length < 2) return [];
  const header = clean[0].map(h => h.toLowerCase());
  const findCol = (...keys: string[]) => header.findIndex(h => keys.some(k => h.includes(k)));

  const dayCol = findCol('day');
  const startCol = findCol('start');
  const endCol = findCol('end');
  const subCol = findCol('subject', 'course', 'code');
  const facCol = findCol('faculty', 'teacher', 'staff');
  const roomCol = findCol('room', 'classroom', 'hall');
  if (dayCol < 0 || subCol < 0) return [];

  const out: ParsedImportRow[] = [];
  for (let r = 1; r < clean.length; r++) {
    const row = clean[r];
    const day = normalizeDay(row[dayCol] || '');
    const subjectText = row[subCol] || '';
    if (!day || !subjectText || isBreakText(subjectText)) continue;
    out.push({
      day,
      start: startCol >= 0 ? normalizeTime(row[startCol] || '') : '',
      end: endCol >= 0 ? normalizeTime(row[endCol] || '') : '',
      subjectText,
      facultyText: facCol >= 0 ? row[facCol] || '' : '',
      roomText: roomCol >= 0 ? row[roomCol] || '' : '',
    });
  }
  return out;
}

/** Auto-detect layout and parse rows from an Excel/CSV sheet. */
export function parseSheetRows(rows: any[][]): ParsedImportRow[] {
  const grid = parseGridRows(rows);
  if (grid.length > 0) return grid;
  return parseColumnRows(rows);
}

export interface PdfTextItem { str: string; x: number; y: number }

/**
 * Best-effort PDF grid parser. Groups text items into visual lines, finds the
 * day-header line, then assigns each later line's tokens to the nearest day
 * column by x position.
 */
export function parsePdfItems(items: PdfTextItem[]): ParsedImportRow[] {
  const lines: { y: number; items: PdfTextItem[] }[] = [];
  [...items].sort((a, b) => b.y - a.y).forEach(it => {
    if (!it.str.trim()) return;
    const line = lines.find(l => Math.abs(l.y - it.y) <= 3);
    if (line) line.items.push(it);
    else lines.push({ y: it.y, items: [it] });
  });
  lines.forEach(l => l.items.sort((a, b) => a.x - b.x));
  lines.sort((a, b) => b.y - a.y);

  for (const line of lines) {
    const dayAnchors: { x: number; day: string }[] = [];
    line.items.forEach(it => {
      const d = normalizeDay(it.str);
      if (d) dayAnchors.push({ x: it.x, day: d });
    });
    if (dayAnchors.length < 2) continue;

    const out: ParsedImportRow[] = [];
    for (const l2 of lines) {
      if (l2.y >= line.y - 1) continue;
      const timeItem = l2.items.find(it => normalizeTime(it.str));
      if (!timeItem) continue;
      const start = normalizeTime(timeItem.str);

      const cells: Record<string, string[]> = {};
      l2.items.forEach(it => {
        if (it === timeItem) return;
        let best: { x: number; day: string } | null = null;
        dayAnchors.forEach(a => {
          if (!best || Math.abs(a.x - it.x) < Math.abs(best.x - it.x)) best = a;
        });
        if (best) {
          const key = (best as { x: number; day: string }).day;
          cells[key] = cells[key] || [];
          cells[key].push(it.str);
        }
      });
      Object.entries(cells).forEach(([day, parts]) => {
        const text = parts.join(' ').trim();
        if (!text || isBreakText(text)) return;
        out.push({ day, start, end: '', subjectText: text, facultyText: '', roomText: '' });
      });
    }
    if (out.length > 0) return out;
  }
  return [];
}