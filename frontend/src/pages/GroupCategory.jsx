import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, Users, User, RefreshCw, Layers3, Pencil } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/axios';
import EditGroupTypeModal from '../components/EditGroupTypeModal';
import './Dashboard.css';

const categoryCopy = {
  'personal-flexible': {
    title: 'Personal savings',
    description: 'Flexible contributions and personal savings tracking.',
    mode: 'personal',
    planType: 'flexible',
    icon: <User size={19} />
  },
  'personal-ajo': {
    title: 'Personal Ajo',
    description: 'Your tracker for rotating Ajo contributions and collections.',
    mode: 'personal',
    planType: 'ajo',
    icon: <RefreshCw size={19} />
  },
  'managed-flexible': {
    title: 'Managed savings',
    description: 'Flexible groups you coordinate or belong to.',
    mode: 'managed',
    planType: 'flexible',
    icon: <Users size={19} />
  },
  'managed-ajo': {
    title: 'Managed Ajo',
    description: 'Shared rotations with scheduled contributions and collection rounds.',
    mode: 'managed',
    planType: 'ajo',
    icon: <Layers3 size={19} />
  }
};

const getMemberLabel = (group) => {
  const memberCount = group.members?.length || 0;
  if (group.planType === 'ajo' && group.mode === 'managed' && group.ajo?.participantCount) {
    const adminId = String(group.creator?._id || group.creator);
    const adminParticipates = group.ajo.adminParticipates !== false;
    const count = adminParticipates ? memberCount : group.members?.filter((member) => String(member._id || member) !== adminId).length || 0;
    return `${count} of ${group.ajo.participantCount} contributors`;
  }
  return `${memberCount} ${memberCount === 1 ? 'member' : 'members'}`;
};

const GroupCategory = () => {
  const { category } = useParams();
  const navigate = useNavigate();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingGroup, setEditingGroup] = useState(null);
  const copy = categoryCopy[category];
  const currentUserId = (() => {
    try {
      const user = JSON.parse(localStorage.getItem('user') || '{}');
      return String(user.id || user._id || '');
    } catch {
      return '';
    }
  })();

  const fetchGroups = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/cooperatives');
      setGroups(response.data);
    } catch {
      setError('We couldn’t load these groups. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  useEffect(() => {
    if (!copy) navigate('/dashboard', { replace: true });
  }, [copy, navigate]);

  const categoryGroups = useMemo(() => groups.filter((group) => group.mode === copy?.mode && (group.planType || 'flexible') === copy?.planType), [groups, copy]);

  if (!copy) {
    return null;
  }

  return <div className="dashboard-shell category-page min-h-screen pb-10">
    <header className="dashboard-hero category-hero px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-7">
      <div className="dashboard-hero-inner">
        <button onClick={() => navigate('/dashboard')} className="dashboard-back-button mb-5 inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold text-white/85">
          <ArrowLeft size={16} /> Dashboard
        </button>
        <div className="flex items-center gap-3">
          <span className="category-heading-icon">{copy.icon}</span>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">Your groups</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">{copy.title}</h1>
          </div>
        </div>
        <p className="mt-3 max-w-xs text-sm leading-5 text-white/70">{copy.description}</p>
      </div>
    </header>

    <main className="category-main px-4 pt-6">
      <div className="mb-4 flex items-end justify-between">
        <div><h2 className="text-lg font-bold tracking-tight text-bloom-brown-dark">{copy.title} groups</h2>
          {!loading && <p className="mt-1 text-xs text-bloom-brown/60">{categoryGroups.length} {categoryGroups.length === 1 ? 'group' : 'groups'}</p>}
        </div>
        <button aria-label="Refresh groups" onClick={fetchGroups} disabled={loading} className="category-refresh"><RefreshCw size={16} className={loading ? 'animate-spin' : ''} /></button>
      </div>

      {loading ? <div role="status" className="category-state">Loading your groups…</div> : error ? <div role="alert" className="category-state">
        <p className="font-semibold text-bloom-brown-dark">Groups unavailable</p>
        <p className="mt-1 text-sm text-bloom-brown/65">{error}</p>
        <button onClick={fetchGroups} className="mt-4 rounded-xl bg-bloom-brown px-4 py-2.5 text-sm font-bold text-white">Try again</button>
      </div> : categoryGroups.length === 0 ? <div className="category-state">
        <span className="category-empty-icon">{copy.icon}</span>
        <p className="mt-3 font-bold text-bloom-brown-dark">No {copy.title.toLowerCase()} groups yet</p>
        <p className="mt-1 text-sm text-bloom-brown/65">They’ll show up here when you create or join one.</p>
        <button onClick={() => navigate('/dashboard')} className="mt-4 rounded-xl bg-bloom-brown px-4 py-2.5 text-sm font-bold text-white">Back to dashboard</button>
      </div> : <div className="category-group-list">
        {categoryGroups.map((group) => <div key={group._id} className="category-group-row">
          <button onClick={() => navigate('/dashboard', { state: { selectedGroupId: group._id } })} className="dashboard-group-card w-full bg-white border border-bloom-brown/5 flex items-center justify-between text-left">
          <span className={`dashboard-group-icon grid place-items-center ${group.planType === 'ajo' ? 'is-ajo' : ''}`}><Users size={18} /></span>
          <span className="min-w-0 flex-1 pl-3">
            <span className="block truncate text-sm font-bold text-bloom-brown-dark">{group.name}</span>
            <span className="mt-1 block text-[11px] font-medium text-bloom-brown/60">{group.status === 'pending' ? 'Setup pending' : copy.title}</span>
            <span className="mt-1 block text-[10px] font-semibold uppercase tracking-wide text-bloom-brown/45">{getMemberLabel(group)}</span>
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1 pl-2">
            <span className="text-sm font-bold text-bloom-brown">₦{Number(group.balance || 0).toLocaleString()}</span>
            <span className="text-[9px] font-semibold uppercase tracking-wide text-bloom-brown/45">saved</span>
            <ChevronRight size={15} className="text-bloom-brown/35" />
          </span>
          </button>
          {String(group.creator?._id || group.creator) === currentUserId && <button type="button" aria-label={`Change type for ${group.name}`} title="Change group type" onClick={() => setEditingGroup(group)} className="category-edit-type"><Pencil size={16} /></button>}
        </div>)}
      </div>}
    </main>
    <EditGroupTypeModal group={editingGroup} isOpen={Boolean(editingGroup)} onClose={() => setEditingGroup(null)} onUpdated={fetchGroups} />
  </div>;
};

export default GroupCategory;
