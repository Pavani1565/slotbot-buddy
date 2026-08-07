import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Plus, Pencil, Trash2, ChevronDown, ChevronRight, FolderPlus, Building2, KeyRound } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';

interface College {
  id: string;
  name: string;
  code: string;
}

interface Branch {
  id: string;
  name: string;
  code: string;
  college_id?: string | null;
}

interface Section {
  id: string;
  name: string;
  branch_id: string;
  home_room_id?: string | null;
}

interface Room {
  id: string;
  name: string;
  type: string;
  building: string;
  floor: number;
}

const BranchesPage = () => {
  const { collegeId } = useAuth();
  const [colleges, setColleges] = useState<College[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);

  // College form
  const [collegeName, setCollegeName] = useState('');
  const [collegeCode, setCollegeCode] = useState('');
  const [collegePassword, setCollegePassword] = useState('');

  // Branch form
  const [showForm, setShowForm] = useState(false);
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [branchCollegeId, setBranchCollegeId] = useState('');

  // Section form per branch
  const [expandedBranch, setExpandedBranch] = useState<string | null>(null);
  const [newSectionName, setNewSectionName] = useState('');
  const [editingSection, setEditingSection] = useState<Section | null>(null);
  const [editSectionName, setEditSectionName] = useState('');

  const fetchData = async () => {
    setLoading(true);
    const [collegeRes, branchRes, sectionRes, roomRes] = await Promise.all([
      supabase.from('colleges' as any).select('*').order('name'),
      supabase.from('branches').select('*').order('name'),
      supabase.from('sections').select('*').order('name'),
      supabase.from('rooms').select('id, name, type, building, floor').eq('type', 'classroom').order('name'),
    ]);
    if (collegeRes.data) setColleges(collegeRes.data as any);
    if (branchRes.data) setBranches(branchRes.data);
    if (sectionRes.data) setSections(sectionRes.data as Section[]);
    if (roomRes.data) setRooms(roomRes.data as Room[]);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleAddCollege = async () => {
    if (!collegeName.trim() || !collegeCode.trim() || !collegePassword.trim()) {
      toast({ title: 'Error', description: 'College name, code and password are required', variant: 'destructive' });
      return;
    }
    const { data, error } = await supabase.from('colleges' as any).insert({ name: collegeName.trim(), code: collegeCode.trim() }).select('id').single();
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    // Password is hashed server-side; it is never stored in readable form.
    const { error: pwError } = await (supabase as any).rpc('set_college_password', { _college_id: (data as any).id, _password: collegePassword.trim() });
    if (pwError) {
      toast({ title: 'College added, but password failed', description: pwError.message, variant: 'destructive' });
    } else {
      toast({ title: 'College added' });
    }
    setCollegeName('');
    setCollegeCode('');
    setCollegePassword('');
    fetchData();
  };

  const handleResetCollegePassword = async (id: string, name: string) => {
    const pw = window.prompt(`Set a new college password for ${name}:`);
    if (!pw || !pw.trim()) return;
    const { error } = await (supabase as any).rpc('set_college_password', { _college_id: id, _password: pw.trim() });
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'College password updated' });
  };

  const handleDeleteCollege = async (id: string) => {
    if (branches.some(b => b.college_id === id)) {
      toast({ title: 'Cannot delete', description: 'Unassign this college from its branches first', variant: 'destructive' });
      return;
    }
    const { error } = await supabase.from('colleges' as any).delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'College deleted' });
    fetchData();
  };

  const handleSaveBranch = async () => {
    if (!branchName.trim() || !branchCode.trim()) {
      toast({ title: 'Error', description: 'Name and code are required', variant: 'destructive' });
      return;
    }

    if (editingBranch) {
      const { error } = await supabase.from('branches').update({ name: branchName, code: branchCode, college_id: collegeId || branchCollegeId || null } as any).eq('id', editingBranch.id);
      if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
      toast({ title: 'Branch updated' });
    } else {
      const { error } = await supabase.from('branches').insert({ name: branchName, code: branchCode, college_id: collegeId || branchCollegeId || null } as any);
      if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
      toast({ title: 'Branch created' });
    }

    setBranchName('');
    setBranchCode('');
    setBranchCollegeId('');
    setEditingBranch(null);
    setShowForm(false);
    fetchData();
  };

  const handleDeleteBranch = async (id: string) => {
    const branchSections = sections.filter(s => s.branch_id === id);
    if (branchSections.length > 0) {
      toast({ title: 'Cannot delete', description: 'Remove all sections in this branch first', variant: 'destructive' });
      return;
    }
    const { error } = await supabase.from('branches').delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Branch deleted' });
    fetchData();
  };

  const handleAddSection = async (branchId: string) => {
    if (!newSectionName.trim()) return;
    const { error } = await supabase.from('sections').insert({ name: newSectionName, branch_id: branchId });
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Section added' });
    setNewSectionName('');
    fetchData();
  };

  const handleUpdateSection = async () => {
    if (!editingSection || !editSectionName.trim()) return;
    const { error } = await supabase.from('sections').update({ name: editSectionName }).eq('id', editingSection.id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Section updated' });
    setEditingSection(null);
    setEditSectionName('');
    fetchData();
  };

  const handleDeleteSection = async (id: string) => {
    const { error } = await supabase.from('sections').delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Section deleted' });
    fetchData();
  };

  const handleSetHomeRoom = async (sectionId: string, roomId: string | null) => {
    const { error } = await (supabase as any).from('sections').update({ home_room_id: roomId }).eq('id', sectionId);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Home classroom updated' });
    fetchData();
  };

  const startEditBranch = (branch: Branch) => {
    setEditingBranch(branch);
    setBranchName(branch.name);
    setBranchCode(branch.code);
    setBranchCollegeId(branch.college_id || '');
    setShowForm(true);
  };

  const getCollegeName = (collegeId?: string | null) => {
    if (!collegeId) return null;
    return colleges.find(c => c.id === collegeId)?.name || null;
  };

  // Users who joined a college only see and manage their own college's data.
  const visibleColleges = collegeId ? colleges.filter(c => c.id === collegeId) : colleges;
  const visibleBranches = collegeId ? branches.filter(b => b.college_id === collegeId) : branches;
  const visibleSections = sections.filter(s => visibleBranches.some(b => b.id === s.branch_id));

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-4xl mx-auto">
        <PageHeader title="Branches & Classes" subtitle={`${visibleBranches.length} branches, ${visibleSections.length} sections`} backTo="/dashboard" />

        {/* Add/Edit branch form */}
        {showForm ? (
          <div className="bg-card rounded-xl p-6 card-shadow mb-6">
            <h3 className="font-display font-semibold text-foreground mb-4">
              {editingBranch ? 'Edit Branch' : 'New Branch'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="text-sm text-muted-foreground mb-1 block">Branch Name</label>
                <Input value={branchName} onChange={e => setBranchName(e.target.value)} placeholder="e.g. Computer Science" />
              </div>
              <div>
                <label className="text-sm text-muted-foreground mb-1 block">Code</label>
                <Input value={branchCode} onChange={e => setBranchCode(e.target.value)} placeholder="e.g. CSE" />
              </div>
              {!collegeId && colleges.length > 0 && (
                <div>
                  <label className="text-sm text-muted-foreground mb-1 block">College</label>
                  <select value={branchCollegeId} onChange={e => setBranchCollegeId(e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                    <option value="">No college</option>
                    {colleges.map(c => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}
                  </select>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <Button onClick={handleSaveBranch}>{editingBranch ? 'Update' : 'Create'}</Button>
              <Button variant="outline" onClick={() => { setShowForm(false); setEditingBranch(null); setBranchName(''); setBranchCode(''); setBranchCollegeId(''); }}>Cancel</Button>
            </div>
          </div>
        ) : (
          <Button className="mb-6 gap-2" onClick={() => setShowForm(true)}>
            <Plus className="w-4 h-4" /> Add Branch
          </Button>
        )}

        {/* Colleges — lightweight separation so each college only sees its own branches */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="flex items-center gap-2 mb-2">
            <Building2 className="w-5 h-5 text-primary" />
            <h3 className="font-display font-semibold text-foreground">Colleges</h3>
          </div>
          <p className="text-xs text-muted-foreground mb-4">
            Group branches under a college. Timetable and generation pages can then be filtered so one
            college only views its own branches and sections.
          </p>
          {!collegeId && (
            <div className="flex flex-col sm:flex-row gap-2 mb-3">
              <Input value={collegeName} onChange={e => setCollegeName(e.target.value)} placeholder="College name" className="flex-1" />
              <Input value={collegeCode} onChange={e => setCollegeCode(e.target.value)} placeholder="Code" className="sm:w-28" />
              <Input value={collegePassword} onChange={e => setCollegePassword(e.target.value)} placeholder="College password" type="password" className="sm:w-40" />
              <Button variant="outline" onClick={handleAddCollege} className="gap-1"><Plus className="w-4 h-4" /> Add</Button>
            </div>
          )}
          <div className="space-y-2">
            {visibleColleges.map(c => (
              <div key={c.id} className="flex items-center justify-between border border-border rounded-lg px-3 py-2">
                <p className="text-sm text-card-foreground">
                  <span className="font-medium">{c.name}</span>
                  <span className="ml-2 text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded">{c.code}</span>
                  <span className="ml-2 text-xs text-muted-foreground">
                    {branches.filter(b => b.college_id === c.id).length} branch(es)
                  </span>
                </p>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleResetCollegePassword(c.id, c.name)} className="text-muted-foreground hover:text-foreground" title="Reset college password">
                    <KeyRound className="w-4 h-4" />
                  </button>
                  {!collegeId && (
                    <button onClick={() => handleDeleteCollege(c.id)} className="text-destructive hover:text-destructive/80">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {visibleColleges.length === 0 && <p className="text-xs text-muted-foreground italic">No colleges yet — optional for single-college setups.</p>}
          </div>
        </div>

        {loading ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">Loading...</p>
          </div>
        ) : visibleBranches.length === 0 ? (
          <div className="bg-card rounded-xl p-12 card-shadow text-center">
            <p className="text-muted-foreground">No branches yet. Create one to get started.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleBranches.map(branch => {
              const branchSections = sections.filter(s => s.branch_id === branch.id);
              const isExpanded = expandedBranch === branch.id;

              return (
                <div key={branch.id} className="bg-card rounded-xl card-shadow overflow-hidden">
                  {/* Branch header */}
                  <div className="flex items-center gap-3 p-4 cursor-pointer hover:bg-muted/50 transition-colors"
                    onClick={() => setExpandedBranch(isExpanded ? null : branch.id)}>
                    {isExpanded ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                    <div className="flex-1">
                      <span className="font-semibold text-foreground">{branch.name}</span>
                      <span className="ml-2 text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded">{branch.code}</span>
                      {getCollegeName(branch.college_id) && (
                        <span className="ml-2 text-xs text-primary bg-primary/10 px-2 py-0.5 rounded">{getCollegeName(branch.college_id)}</span>
                      )}
                      <span className="ml-2 text-xs text-muted-foreground">{branchSections.length} section{branchSections.length !== 1 ? 's' : ''}</span>
                    </div>
                    <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => startEditBranch(branch)}>
                        <Pencil className="w-3.5 h-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDeleteBranch(branch.id)}>
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Sections list */}
                  {isExpanded && (
                    <div className="border-t border-border px-4 py-3 bg-muted/30">
                      {branchSections.length === 0 && (
                        <p className="text-sm text-muted-foreground mb-3">No sections yet.</p>
                      )}
                      {branchSections.map(section => (
                        <div key={section.id} className="flex items-center gap-2 py-1.5">
                          {editingSection?.id === section.id ? (
                            <>
                              <Input value={editSectionName} onChange={e => setEditSectionName(e.target.value)} className="h-8 text-sm flex-1" />
                              <Button size="sm" variant="outline" className="h-8" onClick={handleUpdateSection}>Save</Button>
                              <Button size="sm" variant="ghost" className="h-8" onClick={() => setEditingSection(null)}>Cancel</Button>
                            </>
                          ) : (
                            <>
                              <span className="text-sm text-foreground flex-1 pl-2">{section.name}</span>
                              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setEditingSection(section); setEditSectionName(section.name); }}>
                                <Pencil className="w-3 h-3" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => handleDeleteSection(section.id)}>
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </>
                          )}
                        </div>
                      ))}
                      <p className="text-xs text-muted-foreground mt-2 px-2">
                        💡 Add classrooms in <strong>Add Classrooms</strong> and link them to this branch/section there.
                      </p>

                      {/* Add section inline */}
                      <div className="flex items-center gap-2 mt-2 pt-2 border-t border-border">
                        <FolderPlus className="w-4 h-4 text-muted-foreground" />
                        <Input
                          value={newSectionName}
                          onChange={e => setNewSectionName(e.target.value)}
                          placeholder="New section name (e.g. Section A)"
                          className="h-8 text-sm flex-1"
                          onKeyDown={e => { if (e.key === 'Enter') handleAddSection(branch.id); }}
                        />
                        <Button size="sm" variant="outline" className="h-8" onClick={() => handleAddSection(branch.id)}>Add</Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default BranchesPage;
