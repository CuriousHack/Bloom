import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Users } from 'lucide-react';
import api from '../api/axios';
import toast from 'react-hot-toast';

const JoinGroup = () => {
  const { code } = useParams();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [manualCode, setManualCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [requesting, setRequesting] = useState(false);
  const [requested, setRequested] = useState(false);

  useEffect(() => {
    if (!code) {
      setLoading(false);
      return;
    }
    api.get(`/cooperatives/join/${code}`)
      .then((res) => setGroup(res.data))
      .catch((err) => setError(err.response?.data?.message || 'This group link is invalid or unavailable.'))
      .finally(() => setLoading(false));
  }, [code]);

  const requestToJoin = async () => {
    setRequesting(true);
    setError('');
    try {
      const res = await api.post(`/cooperatives/join/${code}`);
      setRequested(true);
      toast.success(res.data.message);
    } catch (err) {
      const message = err.response?.data?.message || 'Could not request to join. Please try again.';
      setError(message);
      if (err.response?.status === 409 && message.includes('already a member')) toast(message);
    } finally {
      setRequesting(false);
    }
  };

  const submitCode = (event) => {
    event.preventDefault();
    if (manualCode.trim()) navigate(`/join/${manualCode.trim()}`);
  };

  return (
    <main className="min-h-[100svh] bg-bloom-cream px-5 py-8 flex justify-center">
      <section className="w-full max-w-md self-center bg-white rounded-[2rem] p-6 sm:p-8 shadow-soft border border-bloom-brown/5">
        <button onClick={() => navigate('/dashboard')} className="flex items-center gap-2 text-sm text-bloom-brown font-semibold mb-8"><ArrowLeft size={18} />Back to Bloom</button>
        {!code ? <>
          <div className="w-12 h-12 rounded-2xl bg-bloom-sand/40 text-bloom-brown grid place-items-center"><Users size={23} /></div>
          <h1 className="text-2xl font-bold text-bloom-brown-dark mt-4">Join with a group code</h1>
          <p className="text-sm text-bloom-brown/65 mt-2">Enter the code shared by the group admin.</p>
          <form onSubmit={submitCode} className="mt-5 space-y-3">
            <input required value={manualCode} onChange={(event) => setManualCode(event.target.value)} className="w-full rounded-xl border border-bloom-brown/15 px-4 py-3 outline-none focus:ring-2 focus:ring-bloom-brown/20" placeholder="Group code" aria-label="Group code" />
            <button type="submit" className="w-full rounded-2xl bg-bloom-brown text-white py-4 font-bold">Continue</button>
          </form>
        </> : loading ? <p role="status" className="text-center py-8 text-bloom-brown/70">Loading group…</p> : error && !group ? <div role="alert" className="text-center py-6">
          <h1 className="text-xl font-bold text-bloom-brown-dark">Group link unavailable</h1>
          <p className="text-sm text-bloom-brown/65 mt-2">{error}</p>
        </div> : group && <>
          <div className="w-12 h-12 rounded-2xl bg-bloom-sand/40 text-bloom-brown grid place-items-center"><Users size={23} /></div>
          <h1 className="text-2xl font-bold text-bloom-brown-dark mt-4">Join {group.name}</h1>
          <p className="text-sm text-bloom-brown/65 mt-2">{group.planType === 'ajo' ? 'Ajo rotating pot' : 'Managed savings group'} · {group.memberCount}{group.participantCount ? ` of ${group.participantCount} participants` : ' members'}</p>
          {group.planType === 'ajo' && <p className="text-xs text-bloom-brown/60 mt-1">Group admin {group.adminParticipates ? 'is participating in' : 'is managing outside'} the rotation.</p>}
          {group.admin && <div className="mt-5 rounded-2xl bg-bloom-cream/70 p-4">
            <p className="text-xs uppercase tracking-wide text-bloom-brown/60 font-bold">Group admin</p>
            <p className="font-semibold text-bloom-brown-dark mt-1">{group.admin.fullName}</p>
            <a className="text-sm text-bloom-brown underline" href={`mailto:${group.admin.email}`}>{group.admin.email}</a>
          </div>}
          {group.status === 'pending' && <p className="mt-4 text-sm text-bloom-brown/70">This group is not active yet. You can request to join while it is being set up.</p>}
          {requested ? <div role="status" className="mt-6 rounded-2xl bg-green-50 border border-green-200 p-4 text-sm text-green-900">Your request was sent. The group admin must approve it before you become a member.</div> : <button onClick={requestToJoin} disabled={requesting || (group.participantCount && group.memberCount >= group.participantCount)} className="mt-6 w-full rounded-2xl bg-bloom-brown text-white py-4 font-bold disabled:opacity-60">
            {requesting ? 'Sending request…' : group.participantCount && group.memberCount >= group.participantCount ? 'Group is full' : 'Request to join'}
          </button>}
          {error && group && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
        </>}
      </section>
    </main>
  );
};

export default JoinGroup;
