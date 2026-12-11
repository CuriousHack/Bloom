import React, { useState } from 'react';
import { Users, Sparkles } from 'lucide-react';
import api from '../api/axios';
import toast from 'react-hot-toast';

const localToday = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

const initialForm = () => ({
  name: '',
  mode: 'personal',
  planType: 'flexible',
  startDate: localToday(),
  contributionAmount: '',
  participantCount: '2',
  adminParticipates: false,
  personalRound: '',
  frequency: 'weekly',
  every: '1',
  weekday: '3',
  firstMonthlyDay: '1',
  secondMonthlyDay: '15',
  dayOfMonth: '1'
});

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const CreateGroupModal = ({ isOpen, onClose, onGroupCreated }) => {
  const [form, setForm] = useState(initialForm);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) return;

    const payload = {
      name: form.name.trim(),
      mode: form.mode,
      planType: form.planType,
      startDate: form.startDate
    };

    if (form.planType === 'ajo') {
      payload.ajo = {
        contributionAmount: Number(form.contributionAmount),
        participantCount: Number(form.participantCount),
        ...(form.mode === 'managed' ? { adminParticipates: form.adminParticipates } : {}),
        ...(form.mode === 'personal' && form.personalRound ? { personalRound: Number(form.personalRound) } : {}),
        schedule: {
          frequency: form.frequency,
          ...(form.frequency === 'weekly' ? { every: Number(form.every), weekday: Number(form.weekday) } : {}),
          ...(form.frequency === 'twiceMonthly' ? { daysOfMonth: [Number(form.firstMonthlyDay), Number(form.secondMonthlyDay)] } : {}),
          ...(form.frequency === 'monthly' ? { dayOfMonth: Number(form.dayOfMonth) } : {})
        }
      };
    }

    setIsSubmitting(true);
    const loadingToast = toast.loading('Setting up your savings group...');
    try {
      const res = await api.post('/cooperatives', payload);
      onGroupCreated(res.data);
      toast.success(form.mode === 'managed' ? 'Managed group created and awaiting activation.' : `${form.name} is ready!`, { id: loadingToast });
      setForm(initialForm());
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create group. Please try again.', { id: loadingToast });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center">
      <button aria-label="Close group setup" className="absolute inset-0 bg-bloom-brown-dark/60 backdrop-blur-sm" onClick={onClose} />
      <section role="dialog" aria-modal="true" aria-labelledby="create-group-title" className="relative bg-white w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-[3rem] p-6 sm:p-8 pb-[calc(env(safe-area-inset-bottom)+2rem)] shadow-2xl">
        <div className="w-12 h-1.5 bg-bloom-sand/50 rounded-full mx-auto mb-6" />
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-bloom-sand/30 rounded-xl text-bloom-brown"><Users size={20} /></div>
          <h3 id="create-group-title" className="text-2xl font-bold text-bloom-brown-dark">New savings group</h3>
        </div>
        <p className="text-sm text-bloom-brown/65 mb-6">Track flexible contributions or set up an Ajo rotation.</p>

        <form onSubmit={handleSubmit} className="space-y-5">
          <Field label="Group name">
            <input required value={form.name} onChange={(event) => update('name', event.target.value)} className={inputClass} placeholder="e.g. December Cooperative" disabled={isSubmitting} />
          </Field>

          <Field label="How will you use this group?">
            <select value={form.mode} onChange={(event) => update('mode', event.target.value)} className={inputClass} disabled={isSubmitting}>
              <option value="personal">Personal tracking</option>
              <option value="managed">Managed group</option>
            </select>
            <p className="text-xs text-bloom-brown/60 mt-2">{form.mode === 'personal' ? 'Private tracking for your own savings and contributions.' : 'Created as pending. The admin will activate it when setup is ready.'}</p>
          </Field>

          <Field label="Savings arrangement">
            <select value={form.planType} onChange={(event) => update('planType', event.target.value)} className={inputClass} disabled={isSubmitting}>
              <option value="flexible">Flexible contributions</option>
              <option value="ajo">Ajo / rotating pot</option>
            </select>
          </Field>

          <Field label="Start date" hint="For personal groups, use the date you began so earlier savings can be included.">
            <input required type="date" value={form.startDate} onChange={(event) => update('startDate', event.target.value)} className={inputClass} disabled={isSubmitting} />
          </Field>

          {form.planType === 'ajo' && <div className="rounded-2xl bg-bloom-cream/70 border border-bloom-brown/10 p-4 space-y-4">
            <h4 className="font-bold text-bloom-brown-dark">Ajo rotation details</h4>
            <Field label="Contribution per round">
              <div className="flex items-center gap-2"><span className="font-bold text-bloom-brown">₦</span><input required type="number" min="0.01" step="0.01" value={form.contributionAmount} onChange={(event) => update('contributionAmount', event.target.value)} className={inputClass} placeholder="Amount" disabled={isSubmitting} /></div>
            </Field>
            <Field label="Total contributors in rotation">
              <input required type="number" min="2" step="1" value={form.participantCount} onChange={(event) => update('participantCount', event.target.value)} className={inputClass} disabled={isSubmitting} />
              <p className="text-xs text-bloom-brown/60 mt-2">Set the number of people who will take turns receiving the pot.</p>
            </Field>
            {form.mode === 'managed' && <label className="flex items-start gap-3 rounded-xl border border-bloom-brown/10 bg-white p-3 text-sm text-bloom-brown-dark">
              <input type="checkbox" checked={form.adminParticipates} onChange={(event) => update('adminParticipates', event.target.checked)} className="mt-1 accent-bloom-brown" disabled={isSubmitting} />
              <span><span className="font-semibold">Include me as a contributor</span><span className="block text-xs text-bloom-brown/60 mt-1">When selected, you count toward the rotation and can contribute like other members. Leave unchecked to manage without joining the rotation.</span></span>
            </label>}
            {form.mode === 'personal' && <Field label="Your collection round (optional)" hint="You can add this later if you do not know it yet.">
              <input type="number" min="1" max={form.participantCount || undefined} step="1" value={form.personalRound} onChange={(event) => update('personalRound', event.target.value)} className={inputClass} placeholder="Round number" disabled={isSubmitting} />
            </Field>}

            <Field label="Contribution schedule">
              <select value={form.frequency} onChange={(event) => update('frequency', event.target.value)} className={inputClass} disabled={isSubmitting}>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly / every few weeks</option>
                <option value="twiceMonthly">Twice a month</option>
                <option value="monthly">Monthly</option>
              </select>
            </Field>

            {form.frequency === 'weekly' && <div className="grid grid-cols-2 gap-3">
              <Field label="Repeat every">
                <select value={form.every} onChange={(event) => update('every', event.target.value)} className={inputClass} disabled={isSubmitting}>
                  {[1, 2, 3, 4].map((count) => <option key={count} value={count}>{count} {count === 1 ? 'week' : 'weeks'}</option>)}
                </select>
              </Field>
              <Field label="On this day">
                <select value={form.weekday} onChange={(event) => update('weekday', event.target.value)} className={inputClass} disabled={isSubmitting}>
                  {WEEKDAYS.map((day, index) => <option key={day} value={index}>{day}</option>)}
                </select>
              </Field>
            </div>}

            {form.frequency === 'twiceMonthly' && <div className="grid grid-cols-2 gap-3">
              {[['firstMonthlyDay', 'First day'], ['secondMonthlyDay', 'Second day']].map(([field, label]) => <Field key={field} label={label}>
                <input required type="number" min="1" max="31" step="1" value={form[field]} onChange={(event) => update(field, event.target.value)} className={inputClass} />
              </Field>)}
            </div>}

            {form.frequency === 'monthly' && <Field label="Day of each month">
              <input required type="number" min="1" max="31" step="1" value={form.dayOfMonth} onChange={(event) => update('dayOfMonth', event.target.value)} className={inputClass} />
              <p className="text-xs text-bloom-brown/60 mt-2">For shorter months, the date will need a consistent fallback rule.</p>
            </Field>}

            <p className="text-xs text-bloom-brown/70 border-t border-bloom-brown/10 pt-3">The pot date is one day after each contribution date to allow for late payments.</p>
          </div>}

          <button type="submit" disabled={isSubmitting} className="w-full bg-bloom-brown text-white py-4 rounded-2xl font-bold shadow-lg disabled:opacity-60 flex items-center justify-center gap-2">
            <Sparkles size={18} />{isSubmitting ? 'Creating…' : 'Create group'}
          </button>
          <button type="button" onClick={onClose} disabled={isSubmitting} className="w-full text-sm text-bloom-brown/65 font-semibold py-2">Cancel</button>
        </form>
      </section>
    </div>
  );
};

const inputClass = 'w-full min-w-0 bg-white border border-bloom-brown/15 rounded-xl px-3 py-3 outline-none focus:ring-2 focus:ring-bloom-brown/20';

function Field({ label, hint, children }) {
  return <label className="block text-sm font-semibold text-bloom-brown-dark">
    {label}
    <div className="mt-2">{children}</div>
    {hint && <span className="block text-xs font-normal text-bloom-brown/60 mt-2">{hint}</span>}
  </label>;
}

export default CreateGroupModal;
