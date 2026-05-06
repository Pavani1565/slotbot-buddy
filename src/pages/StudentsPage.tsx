import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/hooks/use-toast';
import { Plus, Trash2, Users, Link2, Link2Off, Eye, Share2, Upload, FileText } from 'lucide-react';

interface Branch { id: string; code: string; name: string; }
interface Section { id: string; name: string; branch_id: string; show_attendance: boolean; show_marks: boolean; }
interface Student {
  id: string;
  section_id: string;
  roll_no: string;
  name: string;
  user_id: string | null;
}
interface AuthUser { user_id: string; email: string | null; }

const StudentsPage = () => {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [authUsers, setAuthUsers] = useState<AuthUser[]>([]);
  const [selectedBranch, setSelectedBranch] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [name, setName] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchAll = async () => {
    const [b, s, st, au] = await Promise.all([
      supabase.from('branches').select('*').order('code'),
      supabase.from('sections').select('*').order('name'),
      supabase.from('students').select('*').order('roll_no'),
      (supabase as any).from('auth_users_basic').select('user_id, email'),
    ]);
    if (b.data) setBranches(b.data);
    if (s.data) setSections(s.data);
    if (st.data) setStudents(st.data as Student[]);
    if (au.data) setAuthUsers(au.data as unknown as AuthUser[]);
  };

  useEffect(() => { fetchAll(); }, []);

  const filteredSections = sections.filter(s => !selectedBranch || s.branch_id === selectedBranch);
  const filteredStudents = students.filter(s => !selectedSection || s.section_id === selectedSection);
  const currentSection = sections.find(s => s.id === selectedSection);

  const handleAdd = async () => {
    if (!selectedSection || !rollNo.trim() || !name.trim()) {
      toast({ title: 'Missing fields', description: 'Select section, roll number, and name.', variant: 'destructive' });
      return;
    }
    const { error } = await supabase.from('students').insert({
      section_id: selectedSection,
      roll_no: rollNo.trim(),
      name: name.trim(),
    });
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      return;
    }
    setRollNo(''); setName('');
    toast({ title: 'Student added' });
    fetchAll();
  };

  /**
   * Bulk-upload students from a CSV file.
   * Expected columns (header row required): roll_no, name
   * All students go into the section currently selected in the UI.
   */
  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!selectedSection) {
      toast({ title: 'Pick a section first', description: 'Select branch + section above before uploading.', variant: 'destructive' });
      e.target.value = '';
      return;
    }
    setUploading(true);
    try {
      const text = await file.text();
      // Split on any newline, drop empty lines
      const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        toast({ title: 'Empty file', description: 'CSV needs a header row and at least one student.', variant: 'destructive' });
        setUploading(false); e.target.value = ''; return;
      }
      // Parse header to find column indexes (case-insensitive)
      const header = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/^"|"$/g, ''));
      const rollIdx = header.findIndex(h => h === 'roll_no' || h === 'rollno' || h === 'roll');
      const nameIdx = header.findIndex(h => h === 'name' || h === 'student_name' || h === 'student');
      if (rollIdx === -1 || nameIdx === -1) {
        toast({ title: 'Missing columns', description: 'CSV must contain "roll_no" and "name" columns.', variant: 'destructive' });
        setUploading(false); e.target.value = ''; return;
      }
      const rows = lines.slice(1).map(line => {
        const cols = line.split(',').map(c => c.trim().replace(/^"|"$/g, ''));
        return {
          section_id: selectedSection,
          roll_no: cols[rollIdx] || '',
          name: cols[nameIdx] || '',
        };
      }).filter(r => r.roll_no && r.name);

      if (rows.length === 0) {
        toast({ title: 'No valid rows', description: 'Check that roll_no and name are filled in.', variant: 'destructive' });
        setUploading(false); e.target.value = ''; return;
      }

      const { error } = await supabase.from('students').insert(rows);
      if (error) {
        toast({ title: 'Upload failed', description: error.message, variant: 'destructive' });
      } else {
        toast({ title: `${rows.length} students added` });
        fetchAll();
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' });
    }
    setUploading(false);
    e.target.value = '';
  };

  const downloadCsvTemplate = () => {
    const csv = 'roll_no,name,email,phone\n21CS001,Aarav Sharma,aarav@example.com,9876543210\n21CS002,Priya Patel,priya@example.com,9876543211\n';
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'students_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (id: string) => {
    await supabase.from('students').delete().eq('id', id);
    fetchAll();
  };

  const updateStudent = async (id: string, patch: Partial<Pick<Student, 'user_id'>>) => {
    const { error } = await supabase.from('students').update(patch).eq('id', id);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      return;
    }
    fetchAll();
  };

  const updateSectionVisibility = async (
    sectionId: string,
    patch: { show_attendance?: boolean; show_marks?: boolean },
  ) => {
    const { error } = await (supabase as any).from('sections').update(patch).eq('id', sectionId);
    if (error) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      return;
    }
    toast({ title: 'Visibility updated' });
    fetchAll();
  };

  const copyShareLink = async () => {
    if (!currentSection) return;
    const url = `${window.location.origin}/timetable/share/${currentSection.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Link copied!', description: 'Share this with students — no login needed to view.' });
    } catch {
      toast({ title: 'Copy failed', description: url, variant: 'destructive' });
    }
  };

  // Build a set of user_ids already linked, so the dropdown can hide them from other rows
  const linkedUserIds = new Set(students.filter(s => s.user_id).map(s => s.user_id as string));

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-4xl mx-auto">
        <PageHeader title="Students Roster" subtitle="Manage students per section" backTo="/dashboard" />

        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold mb-4 text-foreground flex items-center gap-2">
            <Plus className="w-4 h-4" /> Add Student
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Select value={selectedBranch} onValueChange={v => { setSelectedBranch(v); setSelectedSection(''); }}>
              <SelectTrigger><SelectValue placeholder="Branch" /></SelectTrigger>
              <SelectContent>
                {branches.map(b => <SelectItem key={b.id} value={b.id}>{b.code}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={selectedSection} onValueChange={setSelectedSection} disabled={!selectedBranch}>
              <SelectTrigger><SelectValue placeholder="Section" /></SelectTrigger>
              <SelectContent>
                {filteredSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input placeholder="Roll No" value={rollNo} onChange={e => setRollNo(e.target.value)} maxLength={20} />
            <Input placeholder="Student Name" value={name} onChange={e => setName(e.target.value)} maxLength={100} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button onClick={handleAdd} className="gap-2">
              <Plus className="w-4 h-4" /> Add
            </Button>
            <div className="h-6 border-l border-border mx-1" />
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvUpload}
              className="hidden"
            />
            <Button
              variant="outline"
              className="gap-2"
              disabled={uploading || !selectedSection}
              onClick={() => fileInputRef.current?.click()}
              title={!selectedSection ? 'Pick a section first' : 'Upload CSV (roll_no, name)'}
            >
              <Upload className="w-4 h-4" /> {uploading ? 'Uploading…' : 'Upload CSV'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-xs"
              onClick={downloadCsvTemplate}
              title="Download a sample CSV file showing the exact format. Open it in Excel, fill in your students, save as CSV, then use Upload CSV."
            >
              <FileText className="w-3.5 h-3.5" /> Download sample CSV
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            <strong>How bulk upload works:</strong> Your CSV must have a header row with at least <code>roll_no</code> and <code>name</code> columns.
            <strong> Extra columns are allowed</strong> (e.g. email, phone, gender, dob, parent_name) — they are simply ignored and only
            roll number + name are imported. Column order doesn't matter. All rows go into the section selected above.
          </p>
        </div>

        <div className="bg-card rounded-xl p-6 card-shadow">
          <h3 className="font-display font-semibold mb-4 text-foreground flex items-center gap-2">
            <Users className="w-4 h-4" /> Roster ({filteredStudents.length})
          </h3>

          {currentSection && (
            <div className="mb-4 p-3 rounded-lg border border-primary/20 bg-primary/5">
              <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-primary" />
                  <p className="text-sm font-semibold text-foreground">
                    Student view permissions for section "{currentSection.name}"
                  </p>
                </div>
                <Button size="sm" variant="outline" className="gap-1.5 h-8" onClick={copyShareLink}>
                  <Share2 className="w-3.5 h-3.5" /> Copy share link
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mb-3">
                Share link opens a public, read-only timetable for this section (no login required). Toggles below control whether linked students see their own attendance & marks.
              </p>
              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <Switch
                    checked={currentSection.show_attendance}
                    onCheckedChange={v => updateSectionVisibility(currentSection.id, { show_attendance: v })}
                  />
                  Allow students to view Attendance
                </label>
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <Switch
                    checked={currentSection.show_marks}
                    onCheckedChange={v => updateSectionVisibility(currentSection.id, { show_marks: v })}
                  />
                  Allow students to view Marks
                </label>
              </div>
            </div>
          )}

          {filteredStudents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No students. Pick a section above and add some.</p>
          ) : (
            <div className="space-y-2">
              {filteredStudents.map(s => {
                const linkedEmail = authUsers.find(u => u.user_id === s.user_id)?.email;
                return (
                  <div key={s.id} className="p-3 bg-muted/30 rounded-lg space-y-3">
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="min-w-[160px]">
                        <p className="text-sm font-medium text-foreground">{s.roll_no} — {s.name}</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          {s.user_id ? (
                            <><Link2 className="w-3 h-3" /> {linkedEmail || 'Linked account'}</>
                          ) : (
                            <><Link2Off className="w-3 h-3" /> Not linked</>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 flex-wrap">
                        <Select
                          value={s.user_id ?? 'none'}
                          onValueChange={v => updateStudent(s.id, { user_id: v === 'none' ? null : v })}
                        >
                          <SelectTrigger className="w-[220px] h-8 text-xs">
                            <SelectValue placeholder="Link account…" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">— Not linked —</SelectItem>
                            {authUsers
                              .filter(u => u.user_id === s.user_id || !linkedUserIds.has(u.user_id))
                              .map(u => (
                                <SelectItem key={u.user_id} value={u.user_id}>
                                  {u.email || u.user_id.slice(0, 8)}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(s.id)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StudentsPage;
