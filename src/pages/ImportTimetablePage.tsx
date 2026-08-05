// =============================================
// Import Timetable — upload an existing timetable
// (Excel, CSV or PDF), review/edit the extracted rows,
// and save them as real timetable entries. Imported
// entries behave exactly like generated ones: the
// generator avoids faculty/room clashes with them.
// =============================================

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { getSchoolConfig } from '@/lib/store';
import { addMinutesToTime } from '@/lib/timetableDisplay';
import { ALL_DAYS } from '@/lib/types';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Upload, Trash2, Plus, Eye, FileSpreadsheet, AlertTriangle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import * as XLSX from 'xlsx';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parseSheetRows, parsePdfItems, ParsedImportRow, PdfTextItem } from '@/lib/timetableImport';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface Branch { id: string; name: string; code: string }
interface Section { id: string; name: string; branch_id: string }
interface SubjectOpt { id: string; name: string; code: string }
interface FacultyOpt { id: string; name: string }
interface RoomOpt { id: string; name: string; type: string }
interface ImportRecord {
  id: string;
  section_id: string;
  name: string;
  file_name: string;
  entry_count: number;
  created_at: string;
}

interface PreviewRow {
  include: boolean;
  day: string;
  start: string;
  end: string;
  subjectId: string;
  facultyId: string;
  roomId: string;
  raw: string;
}

const slotDuration = getSchoolConfig().slotDurationMinutes;

const ImportTimetablePage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [subjects, setSubjects] = useState<SubjectOpt[]>([]);
  const [faculty, setFaculty] = useState<FacultyOpt[]>([]);
  const [rooms, setRooms] = useState<RoomOpt[]>([]);
  const [imports, setImports] = useState<ImportRecord[]>([]);
  const [existingSlots, setExistingSlots] = useState<Set<string>>(new Set());

  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [importName, setImportName] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchMeta = async () => {
      const [bRes, sRes, subRes, facRes, roomRes] = await Promise.all([
        supabase.from('branches').select('*').order('name'),
        supabase.from('sections').select('*').order('name'),
        supabase.from('subjects').select('id, name, code').order('name'),
        supabase.from('faculty').select('id, name').order('name'),
        supabase.from('rooms').select('id, name, type').order('name'),
      ]);
      if (bRes.data) setBranches(bRes.data);
      if (sRes.data) setSections(sRes.data);
      if (subRes.data) setSubjects(subRes.data);
      if (facRes.data) setFaculty(facRes.data);
      if (roomRes.data) setRooms(roomRes.data as RoomOpt[]);
    };
    fetchMeta();
    fetchImports();
  }, []);

  const fetchImports = async () => {
    const { data } = await supabase.from('timetable_imports').select('*').order('created_at', { ascending: false });
    if (data) setImports(data as ImportRecord[]);
  };

  // Load this section's occupied slots so we can flag conflicts in the preview
  useEffect(() => {
    setExistingSlots(new Set());
    if (!selectedSection) return;
    (async () => {
      const { data } = await supabase
        .from('timetable_entries')
        .select('day, start_time')
        .eq('section_id', selectedSection);
      setExistingSlots(new Set((data || []).map(e => `${e.day}|${e.start_time}`)));
    })();
  }, [selectedSection]);

  // ---- Matching helpers -------------------------------------------------
  const matchSubject = (text: string): string => {
    const t = (text || '').toLowerCase();
    if (!t) return '';
    // Longest code first so "OS&CD" wins over "OS"
    const byCode = [...subjects]
      .sort((a, b) => b.code.length - a.code.length)
      .find(s => s.code && t.includes(s.code.toLowerCase()));
    if (byCode) return byCode.id;
    return subjects.find(s => s.name && t.includes(s.name.toLowerCase()))?.id || '';
  };
  const matchFaculty = (text: string): string => {
    const t = (text || '').toLowerCase();
    if (!t) return '';
    return faculty.find(f => f.name && t.includes(f.name.toLowerCase()))?.id || '';
  };
  const matchRoom = (text: string): string => {
    const t = (text || '').toLowerCase();
    if (!t) return '';
    return rooms.find(r => r.name && t.includes(r.name.toLowerCase()))?.id || '';
  };

  const toPreviewRow = (r: ParsedImportRow): PreviewRow => ({
    include: true,
    day: r.day,
    start: r.start,
    end: r.end || (r.start ? addMinutesToTime(r.start, slotDuration) : ''),
    subjectId: matchSubject(r.subjectText),
    facultyId: matchFaculty(r.facultyText || r.subjectText),
    roomId: matchRoom(r.roomText || r.subjectText),
    raw: [r.subjectText, r.facultyText, r.roomText].filter(Boolean).join(' | '),
  });

  // ---- File parsing ------------------------------------------------------
  const handleFile = async (file: File) => {
    setParsing(true);
    try {
      let parsed: ParsedImportRow[] = [];
      const ext = file.name.toLowerCase().split('.').pop() || '';
      if (ext === 'pdf') {
        const buf = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        const items: PdfTextItem[] = [];
        for (let p = 1; p <= Math.min(pdf.numPages, 5); p++) {
          const page = await pdf.getPage(p);
          const tc = await page.getTextContent();
          (tc.items as any[]).forEach(it => {
            if (it.str) items.push({ str: it.str, x: it.transform[4], y: it.transform[5] });
          });
        }
        parsed = parsePdfItems(items);
      } else {
        const wb = XLSX.read(await file.arrayBuffer());
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false }) as any[][];
        parsed = parseSheetRows(rows);
      }
      if (parsed.length === 0) {
        toast({
          title: 'No timetable rows detected',
          description: 'Try the Excel template format — or add rows manually below.',
          variant: 'destructive',
        });
      } else {
        toast({ title: `${parsed.length} classes extracted`, description: 'Review and correct them below before saving.' });
      }
      setFileName(file.name);
      setPreview(parsed.map(toPreviewRow));
    } catch (e) {
      toast({ title: 'Could not read file', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    }
    setParsing(false);
  };

  const downloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Day', 'Start', 'End', 'Subject', 'Faculty', 'Room'],
      ['Monday', '09:00', '10:00', 'DBMS', 'Dr. Sharma', 'C-101'],
      ['Monday', '10:00', '11:00', 'OS&CD', 'Rajender', 'C-101'],
      ['Tuesday', '11:15', '12:15', 'DBMS LAB', 'Dr. Sharma', 'Lab-1'],
    ]);
    ws['!cols'] = [{ wch: 12 }, { wch: 8 }, { wch: 8 }, { wch: 20 }, { wch: 20 }, { wch: 12 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Timetable');
    XLSX.writeFile(wb, 'timetable-import-template.xlsx');
  };

  // ---- Preview editing ----------------------------------------------------
  const updateRow = (idx: number, patch: Partial<PreviewRow>) => {
    setPreview(prev => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };
  const addRow = () => {
    setPreview(prev => [...prev, { include: true, day: '', start: '', end: '', subjectId: '', facultyId: '', roomId: '', raw: '' }]);
  };
  const removeRow = (idx: number) => setPreview(prev => prev.filter((_, i) => i !== idx));

  // ---- Save ---------------------------------------------------------------
  const handleSave = async () => {
    if (!selectedSection) {
      toast({ title: 'Select a section', description: 'Choose the branch & section this timetable belongs to', variant: 'destructive' });
      return;
    }
    const rows = preview.filter(r => r.include);
    if (rows.length === 0) {
      toast({ title: 'Nothing to save', description: 'Upload a file or add rows manually', variant: 'destructive' });
      return;
    }
    const invalid = rows.filter(r => !r.day || !r.start || !r.subjectId || !r.facultyId || !r.roomId);
    if (invalid.length > 0) {
      toast({
        title: `${invalid.length} row(s) incomplete`,
        description: 'Every included row needs a day, start time, subject, faculty and room.',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);
    try {
      if (replaceExisting) {
        await supabase.from('timetable_entries').delete().eq('section_id', selectedSection);
      }
      const { data: imp, error: impErr } = await supabase
        .from('timetable_imports')
        .insert({
          section_id: selectedSection,
          name: importName.trim() || fileName || 'Imported timetable',
          file_name: fileName,
          entry_count: rows.length,
          created_by: user?.id || null,
        })
        .select('id')
        .single();
      if (impErr) throw impErr;

      const { error: entErr } = await supabase.from('timetable_entries').insert(
        rows.map(r => ({
          section_id: selectedSection,
          day: r.day,
          start_time: r.start,
          end_time: r.end || addMinutesToTime(r.start, slotDuration),
          subject_id: r.subjectId,
          faculty_id: r.facultyId,
          room_id: r.roomId,
          import_id: imp.id,
        })),
      );
      if (entErr) throw entErr;

      toast({ title: 'Timetable imported', description: `${rows.length} classes saved. The generator will now avoid clashing with them.` });
      setPreview([]);
      setFileName('');
      setImportName('');
      setReplaceExisting(false);
      fetchImports();
    } catch (e) {
      toast({ title: 'Import failed', description: e instanceof Error ? e.message : 'Unknown error', variant: 'destructive' });
    }
    setSaving(false);
  };

  const handleDeleteImport = async (id: string) => {
    const { error } = await supabase.from('timetable_imports').delete().eq('id', id);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Import deleted', description: 'Its timetable entries were removed too.' });
    fetchImports();
  };

  const filteredSections = sections.filter(s => s.branch_id === selectedBranch);
  const sectionLabel = (sectionId: string) => {
    const sec = sections.find(s => s.id === sectionId);
    const branch = sec ? branches.find(b => b.id === sec.branch_id) : null;
    return sec ? `${branch?.code || '?'} – ${sec.name}` : '?';
  };
  const selectCls = 'w-full rounded-md border border-input bg-background px-2 py-1.5 text-xs';

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-5xl mx-auto">
        <PageHeader title="Import Timetable" subtitle="Upload an existing Excel / CSV / PDF timetable" backTo="/dashboard" />

        {/* Step 1: target section */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold text-foreground mb-4">1. Which section does this timetable belong to?</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={selectedBranch}
              onChange={e => { setSelectedBranch(e.target.value); setSelectedSection(''); }}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm">
              <option value="">Select branch...</option>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
            </select>
            <select value={selectedSection}
              onChange={e => setSelectedSection(e.target.value)}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm"
              disabled={!selectedBranch}>
              <option value="">Select section...</option>
              {filteredSections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <Input placeholder="Import name (optional)" value={importName} onChange={e => setImportName(e.target.value)} />
          </div>
          {selectedSection && existingSlots.size > 0 && (
            <label className="flex items-start gap-2 mt-3 text-sm cursor-pointer">
              <input type="checkbox" checked={replaceExisting} onChange={e => setReplaceExisting(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary" />
              <span className="text-muted-foreground">
                Replace this section's current timetable ({existingSlots.size} existing classes will be removed)
              </span>
            </label>
          )}
        </div>

        {/* Step 2: upload */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
            <h3 className="font-display font-semibold text-foreground">2. Upload the timetable file</h3>
            <Button variant="outline" size="sm" onClick={downloadTemplate} className="gap-1">
              <FileSpreadsheet className="w-4 h-4" /> Excel template
            </Button>
          </div>
          <label className="flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl p-8 cursor-pointer hover:border-primary/50 transition-colors">
            <Upload className="w-8 h-8 text-muted-foreground mb-2" />
            <p className="text-sm text-foreground font-medium">
              {parsing ? 'Reading file...' : fileName || 'Click to choose a file'}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Excel (.xlsx, .xls), CSV or PDF — grid layout (days as columns) or the template columns both work
            </p>
            <input type="file" accept=".xlsx,.xls,.csv,.pdf" className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ''; }} />
          </label>
          <p className="text-[11px] text-muted-foreground mt-2">
            Cells are matched automatically: subject by code/name, faculty and room by name. Anything unmatched is highlighted below for you to fix.
          </p>
        </div>

        {/* Step 3: review & edit */}
        {preview.length > 0 && (
          <div className="bg-card rounded-xl p-6 card-shadow mb-6">
            <div className="flex items-center justify-between flex-wrap gap-2 mb-4">
              <h3 className="font-display font-semibold text-foreground">3. Review & edit before saving</h3>
              <Button variant="outline" size="sm" onClick={addRow} className="gap-1">
                <Plus className="w-4 h-4" /> Add row
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="p-2 w-8"></th>
                    <th className="p-2">Day</th>
                    <th className="p-2">Start</th>
                    <th className="p-2">End</th>
                    <th className="p-2">Subject</th>
                    <th className="p-2">Faculty</th>
                    <th className="p-2">Room</th>
                    <th className="p-2 w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row, idx) => {
                    const missing = !row.day || !row.start || !row.subjectId || !row.facultyId || !row.roomId;
                    const conflict = row.day && row.start && existingSlots.has(`${row.day}|${row.start}`) && !replaceExisting;
                    return (
                      <tr key={idx} className={`border-b border-border ${!row.include ? 'opacity-40' : ''} ${missing ? 'bg-destructive/5' : ''}`}>
                        <td className="p-2">
                          <input type="checkbox" checked={row.include}
                            onChange={e => updateRow(idx, { include: e.target.checked })}
                            className="h-4 w-4 accent-primary" />
                        </td>
                        <td className="p-2">
                          <select value={row.day} onChange={e => updateRow(idx, { day: e.target.value })} className={selectCls}>
                            <option value="">—</option>
                            {ALL_DAYS.map(d => <option key={d} value={d}>{d.slice(0, 3)}</option>)}
                          </select>
                        </td>
                        <td className="p-2">
                          <Input value={row.start} onChange={e => updateRow(idx, { start: e.target.value })}
                            placeholder="09:00" className="h-8 w-20 text-xs" />
                        </td>
                        <td className="p-2">
                          <Input value={row.end} onChange={e => updateRow(idx, { end: e.target.value })}
                            placeholder="10:00" className="h-8 w-20 text-xs" />
                        </td>
                        <td className="p-2">
                          <select value={row.subjectId} onChange={e => updateRow(idx, { subjectId: e.target.value })} className={selectCls}>
                            <option value="">— pick —</option>
                            {subjects.map(s => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
                          </select>
                          {row.raw && <p className="text-[10px] text-muted-foreground mt-0.5 truncate max-w-[160px]" title={row.raw}>{row.raw}</p>}
                        </td>
                        <td className="p-2">
                          <select value={row.facultyId} onChange={e => updateRow(idx, { facultyId: e.target.value })} className={selectCls}>
                            <option value="">— pick —</option>
                            {faculty.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                          </select>
                        </td>
                        <td className="p-2">
                          <select value={row.roomId} onChange={e => updateRow(idx, { roomId: e.target.value })} className={selectCls}>
                            <option value="">— pick —</option>
                            {rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                          </select>
                        </td>
                        <td className="p-2">
                          <div className="flex items-center gap-1">
                            {conflict && <span title="This section already has a class at this slot"><AlertTriangle className="w-4 h-4 text-destructive" /></span>}
                            <button onClick={() => removeRow(idx)} className="text-destructive hover:text-destructive/80">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between flex-wrap gap-2 mt-4">
              <p className="text-xs text-muted-foreground">
                {preview.filter(r => r.include).length} of {preview.length} rows will be saved
              </p>
              <Button onClick={handleSave} disabled={saving} className="gap-2">
                {saving ? 'Saving...' : 'Save Imported Timetable'}
              </Button>
            </div>
          </div>
        )}

        {/* Existing imports */}
        <div className="bg-card rounded-xl p-6 card-shadow">
          <h3 className="font-display font-semibold text-foreground mb-4">Imported Timetables</h3>
          {imports.length === 0 ? (
            <p className="text-sm text-muted-foreground">No imported timetables yet.</p>
          ) : (
            <div className="space-y-2">
              {imports.map(imp => (
                <div key={imp.id} className="border border-border rounded-lg p-3 flex items-center justify-between gap-2">
                  <div className="text-sm">
                    <p className="font-semibold text-card-foreground">{imp.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {sectionLabel(imp.section_id)} • {imp.entry_count} classes
                      {imp.file_name ? ` • ${imp.file_name}` : ''} • {new Date(imp.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => navigate('/timetable')}>
                      <Eye className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDeleteImport(imp.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImportTimetablePage;