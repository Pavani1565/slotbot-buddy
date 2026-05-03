import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Trash2, Plus } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

interface Room {
  id: string;
  name: string;
  capacity: number;
  type: string;
  building: string;
  floor: number;
  branch_id: string | null;
  section_id: string | null;
}
interface Branch { id: string; name: string; code: string; }
interface Section { id: string; name: string; branch_id: string; }

const RoomsPage = ({ roomType }: { roomType: 'classroom' | 'lab' }) => {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [sections, setSections] = useState<Section[]>([]);

  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(roomType === 'lab' ? '30' : '60');
  const [floor, setFloor] = useState('1');
  const [branchId, setBranchId] = useState<string>('');
  const [sectionId, setSectionId] = useState<string>('');

  const fetchAll = async () => {
    const [r, b, s] = await Promise.all([
      supabase.from('rooms').select('*').eq('type', roomType).order('name'),
      supabase.from('branches').select('*').order('code'),
      supabase.from('sections').select('*').order('name'),
    ]);
    if (r.data) setRooms(r.data as Room[]);
    if (b.data) setBranches(b.data);
    if (s.data) setSections(s.data);
  };

  useEffect(() => { fetchAll(); }, [roomType]);

  const filteredSections = sections.filter(s => !branchId || s.branch_id === branchId);
  const branchById = (id: string | null) => branches.find(b => b.id === id);
  const sectionById = (id: string | null) => sections.find(s => s.id === id);

  const handleAdd = async () => {
    if (!name.trim()) {
      toast({ title: 'Missing name', description: `Enter a ${roomType === 'lab' ? 'lab' : 'classroom'} name.`, variant: 'destructive' });
      return;
    }
    const { error } = await supabase.from('rooms').insert({
      name: name.trim(),
      capacity: parseInt(capacity) || 30,
      type: roomType,
      // Store the branch code as `building` so existing proximity logic (same building = nearer) still works.
      building: branchId ? (branchById(branchId)?.code || '') : '',
      floor: parseInt(floor) || 1,
      branch_id: branchId || null,
      section_id: sectionId || null,
    } as any);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    setName(''); setCapacity(roomType === 'lab' ? '30' : '60'); setFloor('1');
    setBranchId(''); setSectionId('');
    fetchAll();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('rooms').delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    fetchAll();
  };

  const isLab = roomType === 'lab';

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader
          title={isLab ? 'Lab Management' : 'Classroom Management'}
          subtitle={isLab ? 'Configure lab facilities and capacity' : 'Configure classroom details'}
          backTo="/dashboard"
        />

        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold text-foreground mb-4">Add {isLab ? 'Lab' : 'Classroom'}</h3>

          {/* Branch + Section selection (replaces the old free-text "Building" field) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Branch</label>
              <Select value={branchId} onValueChange={v => { setBranchId(v); setSectionId(''); }}>
                <SelectTrigger><SelectValue placeholder="Select branch" /></SelectTrigger>
                <SelectContent>
                  {branches.map(b => <SelectItem key={b.id} value={b.id}>{b.name} ({b.code})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Section (optional)</label>
              <Select value={sectionId} onValueChange={setSectionId} disabled={!branchId}>
                <SelectTrigger><SelectValue placeholder={branchId ? 'Select section' : 'Pick branch first'} /></SelectTrigger>
                <SelectContent>
                  {filteredSections.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
            <div className="sm:col-span-1">
              <label className="text-xs text-muted-foreground mb-1 block">{isLab ? 'Lab name' : 'Room name'}</label>
              <Input placeholder={isLab ? 'e.g. Purple Lab' : 'e.g. Room 101'} value={name} onChange={e => setName(e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Capacity</label>
              <Input placeholder="Capacity" type="number" value={capacity} onChange={e => setCapacity(e.target.value)} />
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Floor</label>
              <Input placeholder="Floor" type="number" value={floor} onChange={e => setFloor(e.target.value)} />
            </div>
          </div>

          <Button onClick={handleAdd} className="gap-2">
            <Plus className="w-4 h-4" /> Add {isLab ? 'Lab' : 'Classroom'}
          </Button>
          <p className="text-xs text-muted-foreground mt-3">
            Linking a {isLab ? 'lab' : 'classroom'} to a branch/section helps the timetable generator pick the closest room for that class.
          </p>
        </div>

        <div className="space-y-3">
          {rooms.map(r => {
            const br = branchById(r.branch_id);
            const sc = sectionById(r.section_id);
            return (
              <div key={r.id} className="bg-card rounded-xl p-4 card-shadow flex items-center justify-between">
                <div>
                  <p className="font-semibold text-card-foreground">{r.name}</p>
                  <p className="text-sm text-muted-foreground">
                    Capacity: {r.capacity} · Floor {r.floor ?? '?'}
                    {br && <> · {br.code}{sc ? ` – ${sc.name}` : ''}</>}
                    {!br && r.building && <> · {r.building}</>}
                  </p>
                </div>
                <button onClick={() => handleDelete(r.id)} className="text-destructive hover:text-destructive/80">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
          {rooms.length === 0 && (
            <p className="text-muted-foreground text-center py-8">No {isLab ? 'labs' : 'classrooms'} added yet.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default RoomsPage;
