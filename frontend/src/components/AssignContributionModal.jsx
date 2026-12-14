import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, X } from 'lucide-react';
import api from '../api/axios';
import toast from 'react-hot-toast';

const AssignContributionModal = ({ contribution, groups, groupsLoading, groupsError, allPayments = [], onRetryGroups, onClose, onAssigned }) => {
  const [groupId, setGroupId] = useState('');
  const [roundNumber, setRoundNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const personalGroups = useMemo(() => groups.filter((group) => group.mode === 'personal'), [groups]);
  const selectedGroup = personalGroups.find((group) => group._id === groupId);
  const isAjo = selectedGroup?.planType === 'ajo';

  useEffect(() => {
    setGroupId('');
    setRoundNumber('');
  }, [contribution?._id]);

  if (!contribution) return null;

  const submit = async (event) => {
    event.preventDefault();
    if (!selectedGroup) return;
    setSaving(true);
    try {
      const response = await api.put(`/contributions/${contribution._id}/assign-group`, {
        cooperativeId: selectedGroup._id,
        ...(isAjo ? { roundNumber: Number(roundNumber) } : {})
      });
      onAssigned(response.data);
      toast.success(`Contribution added to ${selectedGroup.name}.`);
      onClose();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Could not assign this contribution.');
    } finally {
      setSaving(false);
    }
  };

  return <div className="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:px-4">
    <button type="button" aria-label="Close assignment" onClick={onClose} className="absolute inset-0 bg-bloom-brown-dark/60 backdrop-blur-sm" />
    <section role="dialog" aria-modal="true" aria-labelledby="assign-contribution-title" className="relative w-full max-w-lg rounded-t-[2rem] bg-white px-5 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-5 shadow-2xl sm:rounded-[2rem]">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-bloom-sand/50 text-bloom-brown"><ArrowRightLeft size={19} /></span>
          <div><h2 id="assign-contribution-title" className="text-lg font-bold text-bloom-brown-dark">Add to a personal group</h2><p className="mt-1 text-xs text-bloom-brown/60">This keeps the existing contribution and its date.</p></div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-bloom-brown/60 hover:bg-bloom-cream"><X size={19} /></button>
      </div>

      <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-bloom-cream/70 p-4">
        <div><p className="text-xs font-semibold text-bloom-brown/60">{new Date(contribution.date).toLocaleDateString()}</p><p className="mt-1 text-sm font-bold text-bloom-brown-dark">{contribution.description || 'Contribution'}</p></div>
        <p className="shrink-0 text-sm font-bold text-bloom-brown">₦{Number(contribution.amount).toLocaleString()}</p>
      </div>

      {groupsLoading ? <p role="status" className="rounded-xl bg-bloom-cream/70 p-4 text-sm text-bloom-brown/70">Loading your personal groups…</p> : groupsError ? <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900"><p>{groupsError}</p><button type="button" onClick={onRetryGroups} className="mt-2 font-bold underline">Retry</button></div> : personalGroups.length === 0 ? <div className="rounded-xl bg-bloom-cream/70 p-4 text-sm text-bloom-brown/70">You don’t have a personal group yet. Create one first, then assign this contribution.</div> : <form onSubmit={submit} className="space-y-4">
        <label className="block text-sm font-semibold text-bloom-brown-dark">Personal group
          <select required value={groupId} onChange={(event) => { setGroupId(event.target.value); setRoundNumber(''); }} className="mt-2 min-h-12 w-full rounded-xl border border-bloom-brown/15 bg-white px-3 py-3 text-base outline-none focus:ring-2 focus:ring-bloom-brown/20" disabled={saving}>
            <option value="">Choose a group</option>
            {personalGroups.map((group) => <option key={group._id} value={group._id}>{group.name} · {group.planType === 'ajo' ? 'Ajo' : 'Flexible'}</option>)}
          </select>
        </label>
        {isAjo && <label className="block text-sm font-semibold text-bloom-brown-dark">Ajo round
          <select required value={roundNumber} onChange={(event) => setRoundNumber(event.target.value)} className="mt-2 min-h-12 w-full rounded-xl border border-bloom-brown/15 bg-white px-3 py-3 text-base outline-none focus:ring-2 focus:ring-bloom-brown/20" disabled={saving}>
            <option value="">Choose a round</option>
            {Array.from({ length: Number(selectedGroup.ajo?.participantCount || 0) }, (_, index) => {
              const round = index + 1;
              const alreadyAssigned = allPayments.some((payment) => payment._id !== contribution._id && payment.cooperative?._id === selectedGroup._id && Number(payment.roundNumber) === round);
              return <option key={round} value={round} disabled={alreadyAssigned}>Round {round}{alreadyAssigned ? ' · already recorded' : ''}</option>;
            })}
          </select>
          <span className="mt-2 block text-xs font-normal text-bloom-brown/60">The amount must match ₦{Number(selectedGroup.ajo?.contributionAmount || 0).toLocaleString()} for this Ajo plan. Already-recorded rounds will be rejected.</span>
        </label>}
        <button type="submit" disabled={saving || !selectedGroup || (isAjo && !roundNumber)} className="w-full rounded-xl bg-bloom-brown px-4 py-3.5 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Assigning…' : 'Assign contribution'}</button>
      </form>}
      <button type="button" onClick={onClose} disabled={saving} className="mt-3 w-full rounded-xl border border-bloom-brown/15 px-4 py-3 text-sm font-semibold text-bloom-brown">Cancel</button>
    </section>
  </div>;
};

export default AssignContributionModal;
