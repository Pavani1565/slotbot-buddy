// =============================================
// Utility: Download a timetable grid as CSV
// Used by both TimetablePage (section view) and
// TeacherDashboard (my schedule view).
// =============================================

import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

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

const safeFilename = (value: string) => value.replace(/[^a-z0-9-_]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');

async function captureElement(element: HTMLElement) {
  // Temporarily expand the element so html2canvas captures the full grid
  // instead of clipping content hidden by `overflow-x-auto`. Without this,
  // the rightmost columns get sliced in half in the downloaded image.
  const prevOverflow = element.style.overflow;
  const prevWidth = element.style.width;
  const prevMaxWidth = element.style.maxWidth;
  element.style.overflow = 'visible';
  element.style.width = `${element.scrollWidth}px`;
  element.style.maxWidth = 'none';
  try {
    return await html2canvas(element, {
      backgroundColor: getComputedStyle(document.body).backgroundColor || '#ffffff',
      scale: 2,
      useCORS: true,
      width: element.scrollWidth,
      height: element.scrollHeight,
      windowWidth: element.scrollWidth,
      windowHeight: element.scrollHeight,
    });
  } finally {
    element.style.overflow = prevOverflow;
    element.style.width = prevWidth;
    element.style.maxWidth = prevMaxWidth;
  }
}

/** Download the rendered timetable exactly as shown on screen as a PNG image. */
export async function downloadElementAsPNG(element: HTMLElement, filename: string): Promise<void> {
  const canvas = await captureElement(element);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeFilename(filename)}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Download the rendered timetable exactly as shown on screen as a PDF. */
export async function downloadElementAsPDF(element: HTMLElement, filename: string): Promise<void> {
  const canvas = await captureElement(element);
  const orientation = canvas.width >= canvas.height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({
    orientation,
    unit: 'pt',
    format: [canvas.width, canvas.height],
    compress: true,
  });
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, canvas.width, canvas.height);
  pdf.save(`${safeFilename(filename)}.pdf`);
}