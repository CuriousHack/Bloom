import React, { useEffect, useState } from 'react';
import { Layers3, X } from 'lucide-react';
import api from '../api/axios';
import toast from 'react-hot-toast';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const inputClass = 'mt-1 w-full rounded-xl border border-bloom-brown/15 bg-white px-3 py-3 text-base outline-none focus:ring-2 focus:ring-bloom-brown/20 disabled:opacity-60';

const fromGroup = (group) => ({
  mode: group.mode || '',
  planType: group.planType || '',
  contributionAmount: group.ajo?.contributionAmount ?? '',
  participantCount: group.ajo?.participantCount ?? 2,
  adminParticipates: group.ajo?.adminParticipates !== false,
  personalRound: group.ajo?.personalRound ?? '',
  frequency: group.ajo?.schedule?.frequency || 'weekly',
  every: group.ajo?.schedule?.every || 1,
  weekday: group.ajo?.schedule?.weekday ?? 3,
  firstDay: group.ajo?.schedule?.daysOfMonth?.[0] || 1,
  secondDay: group.ajo?.schedule?.daysOfMonth?.[1] || 15,
  dayOfMonth: group.ajo?.schedule?.dayOfMonth || 1
});

const EditGroupTypeModal = ({ group, isOpen, onClose, onUpdated }) => {
  const [form, setForm] = useState(() => group ? fromGroup(group) : null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (group && isOpen) setForm(fromGroup(group));
  }, [group, isOpen]);

  if (!group || !form || !isOpen) return null;
  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    const payload = { mode: form.mode, planType: form.planType };
    if (form.planType === 'ajo') {
      payload.ajo = {
        contributionAmount: Number(form.contributionAmount),
        participantCount: Number(form.participantCount),
        ...(form.mode === 'managed' ? { adminParticipates: form.adminParticipates } : {}),
        ...(form.mode === 'personal' && form.personalRound ? { personalRound: Number(form.personalRound) } : {}),
        schedule: {
          frequency: form.frequency,
          ...(form.frequency === 'weekly' ? { every: Number(form.every), weekday: Number(form.weekday) } : {}),
          ...(form.frequency === 'twiceMonthly' ? { daysOfMonth: [Number(form.firstDay), Number(form.secondDay)] } : {}),
          ...(form.frequency === 'monthly' ? { dayOfMonth: Number(form.dayOfMonth) } : {})
        }
      };
    }

    try {
      const response = await api.put(`/cooperatives/${group._id}/type`, payload);
      toast.success('Group type updated. Its existing contributions remain in its history.');
      await onUpdated(response.data);
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not update this group type.');
    } finally {
      setSaving(false);
    }
  };

  return <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:px-4">
    <button type="button" aria-label="Close group type editor" className="absolute inset-0 bg-bloom-brown-dark/60 backdrop-blur-sm" onClick={onClose} />
    <section role="dialog" aria-modal="true" aria-labelledby="edit-group-type-title" className="relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-5 shadow-2xl sm:rounded-[2rem]">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-bloom-sand/50 text-bloom-brown"><Layers3 size={20} /></span>
          <div><h2 id="edit-group-type-title" className="text-lg font-bold text-bloom-brown-dark">Change group type</h2><p className="mt-0.5 max-w-[16rem] truncate text-xs text-bloom-brown/60">{group.name}</p></div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-bloom-brown/60 hover:bg-bloom-cream"><X size={19} /></button>
      </div>

      <div className="mb-5 rounded-2xl border border-bloom-brown/10 bg-bloom-cream/70 p-3 text-xs leading-5 text-bloom-brown/75">
        Existing contributions stay attached to this group. If you switch to Ajo, earlier flexible contributions remain in history and are not assigned to Ajo rounds.
      </div>

      <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-semibold text-bloom-brown-dark">Group mode
          <select required className={inputClass} value={form.mode} onChange={(event) => update('mode', event.target.value)} disabled={saving}>
            <option value="">Choose a category</option>
            <option value="personal">Personal</option><option value="managed">Managed</option>
          </select>
        </label>
        <label className="block text-sm font-semibold text-bloom-brown-dark">Savings plan
          <select required className={inputClass} value={form.planType} onChange={(event) => update('planType', event.target.value)} disabled={saving}>
            <option value="">Choose a plan</option>
            <option value="flexible">Flexible savings</option><option value="ajo">Ajo rotation</option>
          </select>
        </label>

        {form.planType === 'ajo' && <div className="space-y-4 rounded-2xl border border-bloom-brown/10 bg-bloom-cream/50 p-4">
          <p className="text-sm font-bold text-bloom-brown-dark">Ajo setup</p>
          <label className="block text-sm font-semibold text-bloom-brown-dark">Contribution per round (₦)
            <input required type="number" min="0.01" step="0.01" className={inputClass} value={form.contributionAmount} onChange={(event) => update('contributionAmount', event.target.value)} disabled={saving} />
          </label>
          <label className="block text-sm font-semibold text-bloom-brown-dark">Number of contributors
            <input required type="number" min="2" step="1" className={inputClass} value={form.participantCount} onChange={(event) => update('participantCount', event.target.value)} disabled={saving} />
          </label>
          {form.mode === 'managed' ? <label className="flex items-start gap-3 rounded-xl border border-bloom-brown/10 bg-white p-3 text-sm text-bloom-brown-dark">
            <input type="checkbox" checked={form.adminParticipates} onChange={(event) => update('adminParticipates', event.target.checked)} className="mt-1 accent-bloom-brown" disabled={saving} />
            <span><span className="font-semibold">Include admin in the rotation</span><span className="mt-1 block text-xs font-normal text-bloom-brown/60">When off, the admin coordinates the group but does not collect a pot.</span></span>
          </label> : <label className="block text-sm font-semibold text-bloom-brown-dark">Your collection round (optional)
            <input type="number" min="1" max={Number(form.participantCount) || undefined} step="1" className={inputClass} value={form.personalRound} onChange={(event) => update('personalRound', event.target.value)} disabled={saving} />
          </label>}
          <label className="block text-sm font-semibold text-bloom-brown-dark">Contribution schedule
            <select className={inputClass} value={form.frequency} onChange={(event) => update('frequency', event.target.value)} disabled={saving}>
              <option value="daily">Daily</option><option value="weekly">Weekly / every few weeks</option><option value="twiceMonthly">Twice a month</option><option value="monthly">Monthly</option>
            </select>
          </label>
          {form.frequency === 'weekly' && <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold text-bloom-brown-dark">Repeat every
              <select className={inputClass} value={form.every} onChange={(event) => update('every', event.target.value)} disabled={saving}>{[1, 2, 3, 4].map((count) => <option key={count} value={count}>{count} {count === 1 ? 'week' : 'weeks'}</option>)}</select>
            </label>
            <label className="block text-sm font-semibold text-bloom-brown-dark">On this day
              <select className={inputClass} value={form.weekday} onChange={(event) => update('weekday', event.target.value)} disabled={saving}>{weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}</select>
            </label>
          </div>}
          {form.frequency === 'twiceMonthly' && <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-semibold text-bloom-brown-dark">First day<input required type="number" min="1" max="31" className={inputClass} value={form.firstDay} onChange={(event) => update('firstDay', event.target.value)} disabled={saving} /></label>
            <label className="block text-sm font-semibold text-bloom-brown-dark">Second day<input required type="number" min="1" max="31" className={inputClass} value={form.secondDay} onChange={(event) => update('secondDay', event.target.value)} disabled={saving} /></label>
          </div>}
          {form.frequency === 'monthly' && <label className="block text-sm font-semibold text-bloom-brown-dark">Day of each month<input required type="number" min="1" max="31" className={inputClass} value={form.dayOfMonth} onChange={(event) => update('dayOfMonth', event.target.value)} disabled={saving} /></label>}
          <p className="text-xs leading-5 text-bloom-brown/65">Earlier contributions stay in group history. Only contributions recorded with round numbers appear in the round schedule.</p>
        </div>}

        {form.mode !== group.mode && <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">Changing the mode changes how future contributions are handled. A new Managed group will need admin activation before members can contribute.</p>}
        <div className="flex gap-3 pt-1">
          <button type="button" onClick={onClose} disabled={saving} className="flex-1 rounded-xl border border-bloom-brown/15 px-4 py-3 text-sm font-semibold text-bloom-brown">Cancel</button>
          <button type="submit" disabled={saving} className="flex-1 rounded-xl bg-bloom-brown px-4 py-3 text-sm font-bold text-white disabled:opacity-60">{saving ? 'Saving…' : 'Save group type'}</button>
        </div>
      </form>
    </section>
  </div>;
};

export default EditGroupTypeModal;
