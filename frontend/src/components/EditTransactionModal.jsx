import React, { useState, useEffect } from 'react';
import { Lock } from 'lucide-react';
import api from '../api/axios';
import toast from 'react-hot-toast';

const PERSONAL_EDIT_WINDOW_MS = 12 * 60 * 60 * 1000;
const MANAGED_EDIT_WINDOW_MS = 60 * 60 * 1000;
const formatDateTime = (value) => value ? new Date(value).toLocaleString() : 'Unknown time';
const formatField = (field) => ({ amount: 'Amount', description: 'Description', date: 'Payment date' }[field] || field);
const formatValue = (field, value) => {
  if (field === 'amount') return `₦${Number(value || 0).toLocaleString()}`;
  if (field === 'date') return new Date(value).toLocaleDateString();
  return value || '(empty)';
};

function getCreatedAt(transaction) {
  if (transaction?.createdAt) return new Date(transaction.createdAt);
  const timestamp = transaction?._id?.slice(0, 8);
  return timestamp ? new Date(parseInt(timestamp, 16) * 1000) : null;
}

const EditTransactionModal = ({ isOpen, onClose, transaction, onUpdateSuccess }) => {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (transaction) {
      setAmount(transaction.amount);
      setDescription(transaction.description || '');
      setDate(new Date(transaction.date).toISOString().split('T')[0]);
    }
  }, [transaction]);

  const createdAt = getCreatedAt(transaction);
  const isManaged = transaction?.cooperative?.mode === 'managed';
  // Legacy flexible contributions may remain in a group after it is converted to Ajo.
  // A recorded round number distinguishes actual Ajo contributions from that older history.
  const isAjo = transaction?.cooperative?.planType === 'ajo' && Boolean(transaction?.roundNumber);
  const editWindowHours = isManaged ? 1 : 12;
  const editWindowStart = isManaged
    ? new Date(transaction?.approvalStatus === 'rejected' ? transaction?.reviewedAt || transaction?.submittedAt || createdAt : transaction?.submittedAt || createdAt)
    : createdAt;
  const lockExpiresAt = editWindowStart ? new Date(editWindowStart.getTime() + (isManaged ? MANAGED_EDIT_WINDOW_MS : PERSONAL_EDIT_WINDOW_MS)) : null;
  const isEditable = Boolean(lockExpiresAt && Date.now() < lockExpiresAt.getTime());
  const latestChange = transaction?.changeHistory?.at(-1);

  const handleUpdate = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await api.put(`/contributions/${transaction._id}`, { amount, description, date });
      onUpdateSuccess(res.data);
      onClose();
      toast.success(transaction.approvalStatus === 'rejected' ? 'Contribution resubmitted for admin approval.' : (res.data.updatePending || res.data.pendingUpdate?.changes) ? 'Edit submitted for admin approval.' : 'Payment updated');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || !transaction) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center">
      <button aria-label="Close payment details" className="absolute inset-0 bg-bloom-brown-dark/60 backdrop-blur-sm" onClick={onClose} />
      <section role="dialog" aria-modal="true" aria-labelledby="edit-payment-title" className="relative bg-white w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-[3rem] p-6 sm:p-8 pb-[calc(env(safe-area-inset-bottom)+2rem)] animate-in slide-in-from-bottom duration-300">
        <div className="w-12 h-1.5 bg-bloom-sand/50 rounded-full mx-auto mb-6" />
        <h3 id="edit-payment-title" className="text-xl font-bold text-bloom-brown-dark">{isEditable ? 'Edit payment' : 'Payment details'}</h3>
        <p className="text-xs text-bloom-brown/65 mt-2">Created {formatDateTime(createdAt)}</p>

        {transaction.approvalStatus === 'pending' && <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-bloom-brown-dark">This contribution is waiting for admin approval.</div>}
        {transaction.approvalStatus === 'rejected' && <div className="mt-4 rounded-2xl bg-red-50 p-4 text-sm text-red-900">This contribution was rejected. Correct its details or save again to resubmit it for admin approval within the edit window.</div>}
        {transaction.pendingUpdate?.changes && <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-bloom-brown-dark">Your latest edit is waiting for admin approval. The saved values remain unchanged until it is approved.</div>}

        {!isEditable && <div className="mt-4 flex gap-3 rounded-2xl bg-bloom-sand/40 p-4 text-sm text-bloom-brown-dark">
          <Lock size={18} className="shrink-0 mt-0.5" />
          <p>This payment is locked. Changes are allowed only within {editWindowHours} hour{editWindowHours === 1 ? '' : 's'} of {isManaged ? transaction.approvalStatus === 'rejected' ? 'the latest admin decision' : 'the latest submission' : 'creation'}.</p>
        </div>}

        {isEditable ? <form onSubmit={handleUpdate} className="mt-5 space-y-4">
          <label className="block text-sm font-semibold text-bloom-brown-dark">Amount
            <input type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-2 w-full bg-bloom-cream/50 p-4 rounded-2xl font-bold text-xl outline-none focus:ring-2 focus:ring-bloom-brown/30 read-only:opacity-70" readOnly={isAjo} disabled={isSaving} />
          </label>
          {isAjo && <p className="-mt-3 text-xs text-bloom-brown/60">Ajo contributions use the fixed amount set for each round.</p>}
          <label className="block text-sm font-semibold text-bloom-brown-dark">Description
            <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} className="mt-2 w-full bg-bloom-cream/30 p-4 rounded-2xl outline-none focus:ring-2 focus:ring-bloom-brown/30" disabled={isSaving} />
          </label>
          <label className="block text-sm font-semibold text-bloom-brown-dark">Payment date
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="mt-2 w-full bg-bloom-cream/30 p-4 rounded-2xl outline-none focus:ring-2 focus:ring-bloom-brown/30" disabled={isSaving} />
          </label>
          <button type="submit" disabled={isSaving} className="w-full bg-bloom-brown text-white py-4 rounded-2xl font-bold shadow-xl disabled:opacity-60">{isSaving ? 'Saving…' : transaction.approvalStatus === 'rejected' ? 'Resubmit for approval' : 'Save changes'}</button>
        </form> : <div className="mt-5 space-y-3 text-sm">
          <p><span className="font-semibold">Amount:</span> ₦{Number(transaction.amount).toLocaleString()}</p>
          <p><span className="font-semibold">Description:</span> {transaction.description || 'Contribution'}</p>
          <p><span className="font-semibold">Payment date:</span> {new Date(transaction.date).toLocaleDateString()}</p>
        </div>}

        <section className="mt-6 border-t border-bloom-brown/10 pt-5" aria-labelledby="change-history-title">
          <h4 id="change-history-title" className="font-bold text-bloom-brown-dark">Change history</h4>
          {latestChange ? <ol className="mt-3 space-y-4">{[...transaction.changeHistory].reverse().map((entry, index) => (
            <li key={`${entry.changedAt}-${index}`} className="rounded-2xl bg-bloom-cream/50 p-4">
              <p className="text-xs font-semibold text-bloom-brown/70">{Object.keys(entry.changes || {}).length ? 'Changed' : entry.status === 'pending' ? 'Resubmitted' : entry.status ? 'Review recorded' : 'Updated'} {formatDateTime(entry.changedAt)}{entry.status ? ` · ${entry.status === 'pending' ? 'awaiting review' : entry.status}` : ''}{entry.reviewedAt ? ` · reviewed ${formatDateTime(entry.reviewedAt)}` : ''}</p>
              <ul className="mt-2 space-y-1 text-sm">{Object.entries(entry.changes || {}).map(([field, values]) => <li key={field}>
                <span className="font-semibold">{formatField(field)}:</span> {formatValue(field, values.from)} → {formatValue(field, values.to)}
              </li>)}</ul>
            </li>
          ))}</ol> : <p className="mt-2 text-sm text-bloom-brown/65">No changes recorded.</p>}
          {transaction.lastUpdatedAt && <p className="mt-3 text-xs text-bloom-brown/65">Last updated {formatDateTime(transaction.lastUpdatedAt)}</p>}
          {isEditable && lockExpiresAt && <p className="mt-3 text-xs text-bloom-brown/65">Editing closes {formatDateTime(lockExpiresAt)}. {isManaged && transaction.approvalStatus !== 'pending' ? 'Edits need admin approval.' : ''}</p>}
        </section>

        {!isEditable && <button type="button" onClick={onClose} className="mt-6 w-full rounded-2xl border border-bloom-brown/15 py-4 font-semibold text-bloom-brown">Close</button>}
      </section>
    </div>
  );
};

export default EditTransactionModal;
