// =============================================
// Utility: Download a timetable grid as CSV
// Used by both TimetablePage (section view) and
// TeacherDashboard (my schedule view).
// =============================================

export interface DownloadSlotDef { start: string; end: string }

export interface DownloadCellContent {
  lines: string[]; // up to ~3 lines per cell (subject, faculty/section, room)
}

export interface DownloadTimetableOptions {
  filename: string;             // e.g. "timetable-CSE-A.csv"
  title?: string;               // optional first row title
  days: string[];               // working days (rows)
  slots: DownloadSlotDef[];     // time slots (columns)
  getCell: (day: string, slotStart: string) => DownloadCellContent | null;
}

// Escape a CSV cell value safely
function csvEscape(value: string): string {
  if (value == null) return '';
  const needsQuotes = /[",\n]/.test(value);
  const escaped = value.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

/** Build a CSV string from the timetable grid and trigger a browser download. */
export function downloadTimetableCSV(opts: DownloadTimetableOptions): void {
  const rows: string[] = [];

  if (opts.title) {
    rows.push(csvEscape(opts.title));
    rows.push('');
  }

  // Header row: Day, then each slot's "start - end"
  const header = ['Day', ...opts.slots.map(s => `${s.start} - ${s.end}`)];
  rows.push(header.map(csvEscape).join(','));

  // Body rows: one per day
  opts.days.forEach(day => {
    const cells: string[] = [day];
    opts.slots.forEach(slot => {
      const cell = opts.getCell(day, slot.start);
      if (!cell) cells.push('');
      else cells.push(cell.lines.filter(Boolean).join(' | '));
    });
    rows.push(cells.map(csvEscape).join(','));
  });

  const csv = rows.join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = opts.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}