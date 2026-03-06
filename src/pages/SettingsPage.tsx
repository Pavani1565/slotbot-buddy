import { useState, useEffect } from 'react';
import { getSchoolConfig, setSchoolConfig, regenerateSlots, generateSlotsFromConfig } from '@/lib/store';
import { SchoolConfig, ALL_DAYS, Break } from '@/lib/types';
import PageHeader from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Save, Plus, Trash2, Clock, Calendar, Coffee, FlaskConical } from 'lucide-react';
import { toast } from 'sonner';

const SettingsPage = () => {
  const [config, setConfig] = useState<SchoolConfig>(getSchoolConfig());
  const [preview, setPreview] = useState<{ start: string; end: string }[]>([]);

  useEffect(() => {
    setPreview(generateSlotsFromConfig(config));
  }, [config]);

  const toggleDay = (day: string) => {
    setConfig(prev => ({
      ...prev,
      workingDays: prev.workingDays.includes(day)
        ? prev.workingDays.filter(d => d !== day)
        : [...prev.workingDays, day],
    }));
  };

  const addBreak = () => {
    setConfig(prev => ({
      ...prev,
      otherBreaks: [...prev.otherBreaks, { name: 'Break', afterSlot: 2, durationMinutes: 10 }],
    }));
  };

  const updateBreak = (idx: number, field: keyof Break, value: string | number) => {
    setConfig(prev => {
      const breaks = [...prev.otherBreaks];
      breaks[idx] = { ...breaks[idx], [field]: value };
      return { ...prev, otherBreaks: breaks };
    });
  };

  const removeBreak = (idx: number) => {
    setConfig(prev => ({
      ...prev,
      otherBreaks: prev.otherBreaks.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = () => {
    setSchoolConfig(config);
    regenerateSlots();
    toast.success('School settings saved! Time slots regenerated.');
  };

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="max-w-3xl mx-auto">
        <PageHeader title="School Settings" subtitle="Configure working days, hours, and breaks" />

        {/* Working Days */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="w-5 h-5 text-primary" />
            <h3 className="font-display font-semibold text-foreground">Working Days</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {ALL_DAYS.map(day => (
              <button
                key={day}
                onClick={() => toggleDay(day)}
                className={`px-4 py-2 rounded-lg text-sm transition-colors border ${
                  config.workingDays.includes(day)
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-muted text-muted-foreground border-border hover:bg-muted/80'
                }`}
              >
                {day}
              </button>
            ))}
          </div>
        </div>

        {/* Working Hours & Slot Duration */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-primary" />
            <h3 className="font-display font-semibold text-foreground">Working Hours</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="text-sm font-medium text-foreground mb-1 block">Start Time</label>
              <Input
                type="time"
                value={config.startTime}
                onChange={e => setConfig(prev => ({ ...prev, startTime: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1 block">End Time</label>
              <Input
                type="time"
                value={config.endTime}
                onChange={e => setConfig(prev => ({ ...prev, endTime: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1 block">Slot Duration (min)</label>
              <Input
                type="number"
                min={15}
                max={120}
                value={config.slotDurationMinutes}
                onChange={e => setConfig(prev => ({ ...prev, slotDurationMinutes: Number(e.target.value) }))}
              />
            </div>
          </div>
        </div>

        {/* Continuous Lab Periods */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FlaskConical className="w-5 h-5 text-accent" />
              <div>
                <h3 className="font-display font-semibold text-foreground">Continuous Lab Periods</h3>
                <p className="text-sm text-muted-foreground">
                  When enabled, lab subjects will be scheduled in consecutive time slots on the same day.
                </p>
              </div>
            </div>
            <Switch
              checked={config.continuousLab ?? true}
              onCheckedChange={checked => setConfig(prev => ({ ...prev, continuousLab: checked }))}
            />
          </div>
        </div>

        {/* Lunch Break */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Coffee className="w-5 h-5 text-primary" />
            <h3 className="font-display font-semibold text-foreground">Lunch Break</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium text-foreground mb-1 block">After Slot #</label>
              <Input
                type="number"
                min={1}
                max={10}
                value={config.lunchAfterSlot}
                onChange={e => setConfig(prev => ({ ...prev, lunchAfterSlot: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="text-sm font-medium text-foreground mb-1 block">Duration (min)</label>
              <Input
                type="number"
                min={10}
                max={90}
                value={config.lunchDurationMinutes}
                onChange={e => setConfig(prev => ({ ...prev, lunchDurationMinutes: Number(e.target.value) }))}
              />
            </div>
          </div>
        </div>

        {/* Other Breaks */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Coffee className="w-5 h-5 text-secondary" />
              <h3 className="font-display font-semibold text-foreground">Other Breaks</h3>
            </div>
            <Button variant="outline" size="sm" onClick={addBreak} className="gap-1">
              <Plus className="w-3 h-3" /> Add Break
            </Button>
          </div>
          {config.otherBreaks.length === 0 && (
            <p className="text-sm text-muted-foreground italic">No additional breaks configured.</p>
          )}
          <div className="space-y-3">
            {config.otherBreaks.map((brk, i) => (
              <div key={i} className="flex items-end gap-3 bg-muted/50 rounded-lg p-3">
                <div className="flex-1">
                  <label className="text-xs font-medium text-foreground mb-1 block">Name</label>
                  <Input
                    value={brk.name}
                    onChange={e => updateBreak(i, 'name', e.target.value)}
                    className="h-8 text-sm"
                  />
                </div>
                <div className="w-24">
                  <label className="text-xs font-medium text-foreground mb-1 block">After Slot</label>
                  <Input
                    type="number"
                    min={1}
                    max={10}
                    value={brk.afterSlot}
                    onChange={e => updateBreak(i, 'afterSlot', Number(e.target.value))}
                    className="h-8 text-sm"
                  />
                </div>
                <div className="w-24">
                  <label className="text-xs font-medium text-foreground mb-1 block">Minutes</label>
                  <Input
                    type="number"
                    min={5}
                    max={30}
                    value={brk.durationMinutes}
                    onChange={e => updateBreak(i, 'durationMinutes', Number(e.target.value))}
                    className="h-8 text-sm"
                  />
                </div>
                <button onClick={() => removeBreak(i)} className="text-destructive hover:text-destructive/80 pb-1">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Slot Preview */}
        <div className="bg-card rounded-xl p-6 card-shadow mb-6">
          <h3 className="font-display font-semibold text-foreground mb-3">Slot Preview</h3>
          <div className="flex flex-wrap gap-2">
            {preview.map((s, i) => (
              <span key={i} className="px-3 py-1.5 rounded-lg bg-muted text-muted-foreground text-sm border border-border">
                {s.start} – {s.end}
              </span>
            ))}
          </div>
          {preview.length === 0 && (
            <p className="text-sm text-muted-foreground italic">No slots generated. Check your time settings.</p>
          )}
        </div>

        <Button onClick={handleSave} className="gap-2">
          <Save className="w-4 h-4" /> Save Settings & Regenerate Slots
        </Button>
      </div>
    </div>
  );
};

export default SettingsPage;
