import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Trash2, Plus } from 'lucide-react';
import { toast } from '@/hooks/use-toast';

interface Room {
  id: string;
  name: string;
  capacity: number;
  type: string;
  building: string;
  floor: number;
}

const RoomsPage = ({ roomType }: { roomType: 'classroom' | 'lab' }) => {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(roomType === 'lab' ? '30' : '60');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('1');

  const fetchRooms = async () => {
    const { data } = await supabase.from('rooms').select('*').eq('type', roomType).order('name');
    if (data) setRooms(data);
  };

  useEffect(() => { fetchRooms(); }, [roomType]);

  const handleAdd = async () => {
    if (!name.trim() || !building.trim()) return;
    const { error } = await supabase.from('rooms').insert({
      name: name.trim(),
      capacity: parseInt(capacity) || 30,
      type: roomType,
      building: building.trim(),
      floor: parseInt(floor) || 1,
    });
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    setName(''); setCapacity(roomType === 'lab' ? '30' : '60'); setBuilding(''); setFloor('1');
    fetchRooms();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('rooms').delete().eq('id', id);
    if (error) { toast({ title: 'Error', description: error.message, variant: 'destructive' }); return; }
    fetchRooms();
  };

  const isLab = roomType === 'lab';

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader title={isLab ? 'Lab Management' : 'Classroom Management'} subtitle={isLab ? 'Configure lab facilities and capacity' : 'Configure classroom details'} backTo="/dashboard" />

        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold text-foreground mb-4">Add {isLab ? 'Lab' : 'Classroom'}</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <Input placeholder={isLab ? 'Lab Name' : 'Room Name'} value={name} onChange={e => setName(e.target.value)} />
            <Input placeholder="Capacity" type="number" value={capacity} onChange={e => setCapacity(e.target.value)} />
            <Input placeholder="Building / Block" value={building} onChange={e => setBuilding(e.target.value)} />
            <Input placeholder="Floor" type="number" value={floor} onChange={e => setFloor(e.target.value)} />
          </div>
          <Button onClick={handleAdd} className="gap-2"><Plus className="w-4 h-4" /> Add {isLab ? 'Lab' : 'Classroom'}</Button>
          {!isLab && (
            <p className="text-xs text-muted-foreground mt-3">
              💡 Tip: After adding classrooms, go to <strong>Branches & Classes</strong> to assign each section its <strong>home classroom</strong>. The timetable generator will use it for that section's theory periods.
            </p>
          )}
        </div>

        <div className="space-y-3">
          {rooms.map(r => (
            <div key={r.id} className="bg-card rounded-xl p-4 card-shadow flex items-center justify-between">
              <div>
                <p className="font-semibold text-card-foreground">{r.name}</p>
                <p className="text-sm text-muted-foreground">Capacity: {r.capacity} · {r.building || 'No block'}, Floor {r.floor ?? '?'}</p>
              </div>
              <button onClick={() => handleDelete(r.id)} className="text-destructive hover:text-destructive/80"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
          {rooms.length === 0 && <p className="text-muted-foreground text-center py-8">No {isLab ? 'labs' : 'classrooms'} added yet.</p>}
        </div>
      </div>
    </div>
  );
};

export default RoomsPage;
