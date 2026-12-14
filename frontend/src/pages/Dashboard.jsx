import React, { useState, useEffect } from 'react';
import { Plus, ChevronRight, Calendar, Users, ListTree, ArrowLeft, User, Home, PieChart, Check, X, Trash2, ArrowUp, ArrowDown, Save, RefreshCw, Layers3 } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import toast from 'react-hot-toast';
import CreateGroupModal from '../components/CreateGroupModal';
import AddPaymentModal from '../components/AddPaymentModal';
import EditGroupTypeModal from '../components/EditGroupTypeModal';
import './Dashboard.css';


const formatCompactNumber = (number) => {
  if (number < 1000) return `₦${number}`;
  
  const formatter = Intl.NumberFormat('en-US', {
    notation: "compact",
    compactDisplay: "short",
    maximumFractionDigits: 1
  });
  
  // We manually add the Naira symbol back because 'compact' notation 
  // sometimes struggles with non-standard currency symbols in certain browsers
  return `₦${formatter.format(number).replace('T', 'K')}`; 
};

const localDateInputValue = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const Dashboard = () => {
  const [groups, setGroups] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState(null); // The "Drill Down" state
  const [contributions, setContributions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [groupsError, setGroupsError] = useState('');
  const [contributionsLoading, setContributionsLoading] = useState(false);
  const [contributionsError, setContributionsError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [isGroupTypeModalOpen, setIsGroupTypeModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isActivatingGroup, setIsActivatingGroup] = useState(false);
  const [isDeletingGroup, setIsDeletingGroup] = useState(false);
  const [memberEmail, setMemberEmail] = useState('');
  const [isAddingMember, setIsAddingMember] = useState(false);
  const [joinRequests, setJoinRequests] = useState([]);
  const [joinRequestsError, setJoinRequestsError] = useState('');
  const [reviewingRequestId, setReviewingRequestId] = useState('');
  const [contributionReviews, setContributionReviews] = useState([]);
  const [contributionReviewError, setContributionReviewError] = useState('');
  const [reviewingContributionId, setReviewingContributionId] = useState('');
  const [ajoRounds, setAjoRounds] = useState(null);
  const [showAjoRounds, setShowAjoRounds] = useState(false);
  const [ajoRoundsError, setAjoRoundsError] = useState('');
  const [isSavingRotation, setIsSavingRotation] = useState(false);
  const [payoutEntryRound, setPayoutEntryRound] = useState(null);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutDate, setPayoutDate] = useState(localDateInputValue());
  const [isSavingPayout, setIsSavingPayout] = useState(false);
  const [personalRoundSelection, setPersonalRoundSelection] = useState('');
  const [isSavingPersonalRound, setIsSavingPersonalRound] = useState(false);
  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  })();
  const currentUserId = currentUser.id || currentUser._id || null;
  const firstName = (currentUser.fullName || currentUser.firstName || currentUser.name || '').trim().split(/\s+/)[0];
  const currentHour = new Date().getHours();
  const timeGreeting = currentHour < 12 ? 'Good morning' : currentHour < 17 ? 'Good afternoon' : 'Good evening';

  // Fetch all groups on mount
  useEffect(() => {
    fetchGroups();
  }, []);

  useEffect(() => {
    const requestedGroup = location.state?.selectedGroupId;
    if (requestedGroup && groups.length) {
      const group = groups.find((item) => String(item._id) === String(requestedGroup));
      if (group) {
        setSelectedGroup(group);
        navigate('/dashboard', { replace: true, state: null });
      }
    }
  }, [groups, location.state, navigate]);

  // Fetch contributions whenever a specific group is selected
  useEffect(() => {
    if (selectedGroup) {
      fetchContributions(selectedGroup._id);
    }
  }, [selectedGroup]);

  useEffect(() => {
    setJoinRequests([]);
    setJoinRequestsError('');
    setContributionReviews([]);
    setContributionReviewError('');
    const creatorId = selectedGroup?.creator?._id || selectedGroup?.creator;
    if (selectedGroup?.mode === 'managed' && String(creatorId) === String(currentUserId)) {
      fetchJoinRequests(selectedGroup._id);
      fetchContributionReviews(selectedGroup._id);
    }
  }, [selectedGroup?._id, selectedGroup?.mode, selectedGroup?.creator, currentUserId]);

  useEffect(() => {
    setAjoRounds(null);
    setShowAjoRounds(false);
    setPayoutEntryRound(null);
    setPayoutAmount('');
    setPayoutDate(localDateInputValue());
    setAjoRoundsError('');
    if (selectedGroup?.planType === 'ajo') fetchAjoRounds(selectedGroup._id);
  }, [selectedGroup?._id, selectedGroup?.planType, selectedGroup?.members?.length, selectedGroup?.ajo?.rotationOrder?.length, selectedGroup?.ajo?.personalRound]);

  useEffect(() => {
    setPersonalRoundSelection(selectedGroup?.mode === 'personal' && selectedGroup?.ajo?.personalRound ? String(selectedGroup.ajo.personalRound) : '');
  }, [selectedGroup?._id, selectedGroup?.mode, selectedGroup?.ajo?.personalRound]);

  useEffect(() => {
    if (ajoRounds?.personalRound) setPersonalRoundSelection(String(ajoRounds.personalRound));
  }, [ajoRounds?.personalRound]);

  const fetchGroups = async () => {
    setLoading(true);
    setGroupsError('');
    try {
      const res = await api.get('/cooperatives');
      setGroups(res.data);
    } catch {
      setGroupsError('We couldn’t load your societies. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const fetchAjoRounds = async (groupId) => {
    try {
      const res = await api.get(`/cooperatives/${groupId}/ajo/rounds`);
      setAjoRounds(res.data);
      setAjoRoundsError('');
    } catch (err) {
      setAjoRoundsError(err.response?.data?.message || 'Could not load the Ajo schedule.');
    }
  };

  const moveRotationMember = (fromIndex, toIndex) => {
    if (!ajoRounds || toIndex < 0 || toIndex >= ajoRounds.rotationOrder.length) return;
    const rotationOrder = [...ajoRounds.rotationOrder];
    [rotationOrder[fromIndex], rotationOrder[toIndex]] = [rotationOrder[toIndex], rotationOrder[fromIndex]];
    setAjoRounds((current) => ({ ...current, rotationOrder }));
  };

  const saveRotationOrder = async () => {
    if (!selectedGroup || !ajoRounds || isSavingRotation) return;
    setIsSavingRotation(true);
    try {
      const res = await api.put(`/cooperatives/${selectedGroup._id}/ajo/rotation`, { memberIds: ajoRounds.rotationOrder });
      setAjoRounds(res.data);
      toast.success('Pot collection order saved.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save the collection order.');
      fetchAjoRounds(selectedGroup._id);
    } finally {
      setIsSavingRotation(false);
    }
  };

  const handleRecordPayout = async (event) => {
    event.preventDefault();
    if (!selectedGroup || !payoutEntryRound || isSavingPayout) return;
    setIsSavingPayout(true);
    try {
      await api.post(`/cooperatives/${selectedGroup._id}/ajo/payouts`, {
        roundNumber: payoutEntryRound,
        amount: Number(payoutAmount),
        paidAt: payoutDate
      });
      await fetchAjoRounds(selectedGroup._id);
      setPayoutEntryRound(null);
      setPayoutAmount('');
      toast.success('Payout recorded.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not record this payout.');
    } finally {
      setIsSavingPayout(false);
    }
  };

  const handleSavePersonalRound = async (event) => {
    event.preventDefault();
    if (!selectedGroup || !personalRoundSelection || isSavingPersonalRound) return;
    setIsSavingPersonalRound(true);
    try {
      const res = await api.put(`/cooperatives/${selectedGroup._id}/ajo/personal-round`, { personalRound: Number(personalRoundSelection) });
      setSelectedGroup((previous) => ({ ...previous, ajo: { ...previous.ajo, personalRound: res.data.personalRound } }));
      toast.success('Collection round updated.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update your collection round.');
      if (selectedGroup?.planType === 'ajo') fetchAjoRounds(selectedGroup._id);
    } finally {
      setIsSavingPersonalRound(false);
    }
  };

  const fetchContributions = async (groupId) => {
    setContributionsLoading(true);
    setContributionsError('');
    setContributions([]);
    try {
      const res = await api.get(`/contributions/${groupId}`);
      setContributions(res.data);
    } catch {
      setContributionsError('We couldn’t load this society’s payment history. Try again.');
    } finally {
      setContributionsLoading(false);
    }
  };

  const fetchJoinRequests = async (groupId) => {
    try {
      const res = await api.get(`/cooperatives/${groupId}/join-requests`);
      setJoinRequests(res.data);
    } catch (err) {
      setJoinRequestsError(err.response?.data?.message || 'Could not load join requests.');
    }
  };

  const fetchContributionReviews = async (groupId) => {
    try {
      const res = await api.get('/contributions/review');
      setContributionReviews(res.data.filter((item) => String(item.cooperative?._id || item.cooperative) === String(groupId)));
      setContributionReviewError('');
    } catch (err) {
      setContributionReviewError(err.response?.data?.message || 'Could not load contribution reviews.');
    }
  };

  const handleReviewContribution = async (contributionId, decision) => {
    setReviewingContributionId(contributionId);
    try {
      await api.put(`/contributions/${contributionId}/review`, { decision });
      await fetchContributionReviews(selectedGroup._id);
      await fetchContributions(selectedGroup._id);
      if (selectedGroup.planType === 'ajo') await fetchAjoRounds(selectedGroup._id);
      const updatedGroups = await api.get('/cooperatives');
      setGroups(updatedGroups.data);
      const current = updatedGroups.data.find((group) => group._id === selectedGroup._id);
      if (current) setSelectedGroup(current);
      toast.success(decision === 'approve' ? 'Contribution approved.' : 'Contribution rejected.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not review this contribution.');
    } finally {
      setReviewingContributionId('');
    }
  };

  const handleAddMember = async (event) => {
    event.preventDefault();
    if (!memberEmail.trim() || !selectedGroup) return;
    setIsAddingMember(true);
    try {
      const res = await api.post(`/cooperatives/${selectedGroup._id}/members`, { email: memberEmail.trim() });
      const groupsRes = await api.get('/cooperatives');
      setGroups(groupsRes.data);
      const refreshedGroup = groupsRes.data.find((group) => group._id === res.data.group._id) || res.data.group;
      setSelectedGroup(refreshedGroup);
      setMemberEmail('');
      toast.success(`${res.data.member.fullName} added to the group.`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add this member.');
    } finally {
      setIsAddingMember(false);
    }
  };

  const handleShareJoinLink = async () => {
    if (!selectedGroup?.joinCode) return;
    const link = `${window.location.origin}/join/${selectedGroup.joinCode}`;
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Join link copied.');
    } catch {
      toast.error(`Copy this join link: ${link}`);
    }
  };

  const handleReviewJoinRequest = async (requestId, decision) => {
    setReviewingRequestId(requestId);
    try {
      await api.put(`/cooperatives/${selectedGroup._id}/join-requests/${requestId}`, { decision });
      await fetchJoinRequests(selectedGroup._id);
      const updatedGroups = await api.get('/cooperatives');
      setGroups(updatedGroups.data);
      const current = updatedGroups.data.find((group) => group._id === selectedGroup._id);
      if (current) setSelectedGroup(current);
      toast.success(decision === 'approve' ? 'Join request approved.' : 'Join request rejected.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not review this request.');
    } finally {
      setReviewingRequestId('');
    }
  };

  const handleNewGroupSuccess = (newGroup) => {
    setGroups(prev => [...prev, { ...newGroup, hasContributions: false }]);
  };

  const handleActivateGroup = async () => {
    if (!selectedGroup || isActivatingGroup) return;
    setIsActivatingGroup(true);
    try {
      const res = await api.put(`/cooperatives/${selectedGroup._id}/activate`);
      setGroups((previous) => previous.map((group) => group._id === res.data._id ? { ...group, ...res.data } : group));
      setSelectedGroup((previous) => ({ ...previous, ...res.data }));
      toast.success('Managed group activated. It can now accept contributions.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not activate this group.');
    } finally {
      setIsActivatingGroup(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!selectedGroup || isDeletingGroup || selectedGroup.hasContributions !== false) return;
    const confirmed = window.confirm(`Delete “${selectedGroup.name}” for all members? This cannot be undone.`);
    if (!confirmed) return;
    setIsDeletingGroup(true);
    try {
      await api.delete(`/cooperatives/${selectedGroup._id}`);
      setGroups((previous) => previous.filter((group) => group._id !== selectedGroup._id));
      setSelectedGroup(null);
      setContributions([]);
      setJoinRequests([]);
      setContributionReviews([]);
      toast.success('Group deleted for all members.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete this group.');
      if (err.response?.status === 409) fetchGroups();
    } finally {
      setIsDeletingGroup(false);
    }
  };

  const handleGroupTypeUpdated = async (updatedGroup) => {
    if (!selectedGroup || !updatedGroup) return;
    try {
      const response = await api.get('/cooperatives');
      setGroups(response.data);
      const refreshedGroup = response.data.find((group) => String(group._id) === String(selectedGroup._id));
      if (refreshedGroup) setSelectedGroup(refreshedGroup);
    } catch {
      // The update has succeeded; keep the single-group view usable if refreshing fails.
      const changedFields = { mode: updatedGroup.mode, planType: updatedGroup.planType, ajo: updatedGroup.ajo, status: updatedGroup.status, joinCode: updatedGroup.joinCode };
      setGroups((current) => current.map((group) => String(group._id) === String(updatedGroup._id) ? { ...group, ...changedFields } : group));
      setSelectedGroup((current) => current && String(current._id) === String(updatedGroup._id) ? { ...current, ...changedFields } : current);
    }
  };

  const handlePaymentSuccess = (newPayment) => {
    // Update the local contributions list
    setContributions(prev => [newPayment, ...prev]);
    if (selectedGroup.planType === 'ajo') fetchAjoRounds(selectedGroup._id);
    setGroups((previous) => previous.map((group) => group._id === selectedGroup._id ? { ...group, hasContributions: true } : group));

    if (newPayment.approvalStatus === 'pending') {
      fetchContributionReviews(selectedGroup._id);
      return;
    }
    
    // Update the balance of the current group in the groups list
    setGroups(prevGroups => prevGroups.map(g => 
      g._id === selectedGroup._id 
        ? { ...g, balance: (g.balance || 0) + newPayment.amount }
        : g
    ));

    // Also update the selectedGroup state itself so the Header reflects the change
    setSelectedGroup(prev => ({
      ...prev,
      balance: (prev.balance || 0) + newPayment.amount,
      hasContributions: true
    }));
  };

  const totalGlobalBalance = groups.reduce((acc, curr) => acc + (curr.balance || 0), 0);
  const activeGroupCount = groups.filter((group) => group.status !== 'pending').length;
  const adminExcludedFromRotation = selectedGroup?.mode === 'managed' && selectedGroup?.planType === 'ajo' &&
    selectedGroup?.ajo?.adminParticipates === false &&
    String(selectedGroup.creator?._id || selectedGroup.creator) === String(currentUserId);
  const paymentDisabled = Boolean(selectedGroup?.status === 'pending' || adminExcludedFromRotation);
  const isSelectedGroupAdmin = String(selectedGroup?.creator?._id || selectedGroup?.creator) === String(currentUserId);

  if (loading) return <div role="status" className="dashboard-loading h-screen flex items-center justify-center bg-bloom-cream text-bloom-brown font-bold">Loading your groups…</div>;


  const groupByMonth = (data) => {
    return data.filter((contribution) => !contribution.approvalStatus || contribution.approvalStatus === 'approved').reduce((acc, contribution) => {
      const date = new Date(contribution.date);
      const monthYear = date.toLocaleString('default', { month: 'long', year: 'numeric' });
      
      if (!acc[monthYear]) {
        acc[monthYear] = {
          monthYear,
          total: 0,
          count: 0,
          payments: []
        };
      }
      
      acc[monthYear].total += contribution.amount;
      acc[monthYear].count += 1;
      acc[monthYear].payments.push(contribution);
      return acc;
    }, {});
  };

  const monthlyData = selectedGroup ? Object.values(groupByMonth(contributions)) : [];
  const currentDisplayBalance = selectedGroup ? (selectedGroup.balance || 0) : totalGlobalBalance;

// We use compact formatting only for very large numbers (e.g., > 10M) 
// to keep the header readable on small screens.
const formattedBalance = currentDisplayBalance > 9999999 
  ? formatCompactNumber(currentDisplayBalance) 
  : currentDisplayBalance.toLocaleString();
  const personalCollectionRound = selectedGroup?.mode === 'personal'
    ? selectedGroup.ajo?.personalRound || ajoRounds?.rounds?.find((round) => round.isPersonalCollectionRound)?.roundNumber
    : null;
  const personalPayout = personalCollectionRound && ajoRounds?.payouts?.find((payout) => payout.roundNumber === personalCollectionRound);
  const postCollectionRounds = personalCollectionRound && ajoRounds?.rounds
    ? ajoRounds.rounds.filter((round) => round.roundNumber > personalCollectionRound)
    : [];
  const isApprovedPersonalContribution = (round) => round.contributions?.some((contribution) =>
    String(contribution.user?._id || contribution.user) === String(currentUserId) && contribution.approvalStatus !== 'pending' && contribution.approvalStatus !== 'rejected'
  );
  const completedPostCollectionRounds = postCollectionRounds.filter(isApprovedPersonalContribution).length;
  const pendingPostCollectionRounds = postCollectionRounds.filter((round) => round.contributions?.some((contribution) =>
    String(contribution.user?._id || contribution.user) === String(currentUserId) && contribution.approvalStatus === 'pending'
  )).length;
  const remainingPostCollectionRounds = Math.max(0, postCollectionRounds.length - completedPostCollectionRounds);
  const outstandingPostCollectionAmount = remainingPostCollectionRounds * Number(selectedGroup?.ajo?.contributionAmount || 0);
  const selectedGroupHasCategory = ['personal', 'managed'].includes(selectedGroup?.mode) && ['flexible', 'ajo'].includes(selectedGroup?.planType);
  return (
    <div className="dashboard-shell min-h-screen pb-32">
      <header className="dashboard-hero relative z-10 px-5 pt-[calc(env(safe-area-inset-top)+1.5rem)] pb-6 sm:px-8 sm:pt-8 sm:pb-8">
        <div className="dashboard-hero-inner mx-auto max-w-5xl">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              {selectedGroup ? <button onClick={() => setSelectedGroup(null)} className="dashboard-back-button mb-4 inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold text-white/85"><ArrowLeft size={16}/> All groups</button> : <p className="dashboard-brand mb-5 inline-flex items-center gap-2 text-xs font-bold"><span className="dashboard-brand-mark">b</span> bloom</p>}
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">{selectedGroup ? !selectedGroupHasCategory ? 'Group category needed' : `${selectedGroup.mode === 'managed' ? 'Managed group' : 'Personal group'} · ${selectedGroup.planType === 'ajo' ? 'Ajo rotation' : 'Flexible savings'}` : 'Your savings at a glance'}</p>
              <h1 className={`dashboard-heading mt-1 font-bold tracking-tight text-white ${selectedGroup ? 'truncate' : 'is-greeting'}`}>{selectedGroup ? selectedGroup.name : `${timeGreeting}${firstName ? `, ${firstName}` : ''}!`}</h1>
            </div>
            <button aria-label="View all transactions" onClick={() => navigate('/transactions/all')} className="dashboard-history-button mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white"><ListTree size={19} /></button>
          </div>

          <div className="dashboard-balance-card mt-6 flex items-end justify-between gap-4 rounded-3xl p-5 sm:p-6">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/60">{selectedGroup ? 'Saved in this group' : 'Total savings'}</p>
              <p className="dashboard-total mt-2 flex min-w-0 items-baseline gap-1 text-white"><span className="font-medium text-white/55">₦</span><span className="truncate font-bold tracking-tight">{formattedBalance}</span></p>
              {!selectedGroup && <p className="mt-2 text-xs text-white/65">Across {groups.length} {groups.length === 1 ? 'group' : 'groups'} · {activeGroupCount} active</p>}
            </div>
            <div className="shrink-0 text-right text-xs text-white/65">
              {selectedGroup ? <span className={`dashboard-status-pill inline-flex rounded-full px-3 py-1 font-semibold ${selectedGroup.status === 'pending' ? 'is-pending' : ''}`}>{selectedGroup.status === 'pending' ? 'Setup pending' : 'Active'}</span> : <span className="dashboard-sparkle" aria-hidden="true">✳</span>}
            </div>
          </div>
        </div>
      </header>

      {/* --- MAIN CONTENT --- */}
      <main className="dashboard-main relative z-20 mx-auto max-w-5xl px-4 pt-6 sm:px-8 sm:pt-8">
        {!selectedGroup ? (
          /* VIEW 1: ALL GROUPS DIRECTORY */
          <div className="dashboard-overview space-y-5">
            <div className="flex justify-between items-center gap-3">
              <div><h3 className="text-bloom-brown-dark font-bold text-lg tracking-tight">Your circles</h3><p className="mt-1 text-xs text-bloom-brown/60">Choose a space to see your groups.</p></div>
              <button onClick={() => navigate('/join')} className="dashboard-secondary-button text-xs font-bold">Join with code</button>
            </div>
            {groupsError ? <div role="alert" className="bg-white p-6 rounded-3xl border border-red-200 text-center">
              <p className="font-bold text-bloom-brown-dark">Couldn’t load your groups</p>
              <p className="text-sm text-bloom-brown/65 mt-2">{groupsError}</p>
              <button onClick={fetchGroups} className="mt-4 px-5 py-3 bg-bloom-brown text-white rounded-xl font-bold">Retry</button>
            </div> : groups.length === 0 ? <div className="bg-white/80 p-8 rounded-3xl border border-bloom-brown/5 text-center">
              <p className="font-bold text-bloom-brown-dark">Your savings journey starts here</p>
              <p className="text-sm text-bloom-brown/65 mt-2">Create a group to start tracking your contributions.</p>
              <button onClick={() => setIsGroupModalOpen(true)} className="mt-4 px-5 py-3 bg-bloom-brown text-white rounded-xl font-bold">Create a group</button>
            </div> : <div className="dashboard-category-grid">
              {[
                { key: 'personal-flexible', mode: 'personal', planType: 'flexible', title: 'Personal savings', subtitle: 'Flexible tracking', icon: <User size={18} />, tone: 'personal' },
                { key: 'personal-ajo', mode: 'personal', planType: 'ajo', title: 'Personal Ajo', subtitle: 'Your rotation tracker', icon: <RefreshCw size={18} />, tone: 'ajo' },
                { key: 'managed-flexible', mode: 'managed', planType: 'flexible', title: 'Managed savings', subtitle: 'Groups you coordinate', icon: <Users size={18} />, tone: 'managed' },
                { key: 'managed-ajo', mode: 'managed', planType: 'ajo', title: 'Managed Ajo', subtitle: 'Shared contribution rounds', icon: <Layers3 size={18} />, tone: 'managed-ajo' }
              ].map((category) => {
                const categoryGroups = groups.filter((group) => group.mode === category.mode && (group.planType || 'flexible') === category.planType);
                const categoryBalance = categoryGroups.reduce((sum, group) => sum + Number(group.balance || 0), 0);
                return <button key={category.key} onClick={() => navigate(`/groups/${category.key}`)} className={`dashboard-category-card is-${category.tone}`}>
                  <span className="dashboard-category-icon">{category.icon}</span>
                  <span className="dashboard-category-count">{categoryGroups.length}</span>
                  <span className="dashboard-category-title">{category.title}</span>
                  <span className="dashboard-category-subtitle">{category.subtitle}</span>
                  <span className="dashboard-category-balance">₦{categoryBalance.toLocaleString()}</span>
                  <ChevronRight className="dashboard-category-arrow" size={17} />
                </button>;
              })}
            </div>}
          </div>
        ) : (
          /* VIEW 2: GROUP HISTORY DRILL-DOWN */
          <div className="dashboard-group-content space-y-5 animate-in slide-in-from-right-10 duration-300">
              {isSelectedGroupAdmin && <section className={`rounded-3xl border p-5 ${selectedGroupHasCategory ? 'border-bloom-brown/10 bg-white' : 'border-amber-200 bg-amber-50/80'}`}>
                <div className="flex items-start justify-between gap-3">
                  <div><h3 className="font-bold text-bloom-brown-dark">Group category</h3>
                    <p className="mt-1 text-sm text-bloom-brown/70">{selectedGroupHasCategory ? `${selectedGroup.mode === 'managed' ? 'Managed' : 'Personal'} · ${selectedGroup.planType === 'ajo' ? 'Ajo rotation' : 'Flexible savings'}` : 'This older group hasn’t been categorized yet. Choose its type to place it under the right dashboard card.'}</p>
                  </div>
                  <Layers3 size={19} className="mt-1 shrink-0 text-bloom-brown/50" />
                </div>
                <button type="button" onClick={() => setIsGroupTypeModalOpen(true)} className="mt-4 w-full rounded-xl bg-bloom-brown px-4 py-3 text-sm font-bold text-white">{selectedGroupHasCategory ? 'Change group type' : 'Set group category'}</button>
              </section>}
              {selectedGroup.status === 'pending' && <section className="rounded-3xl bg-white border border-bloom-brown/10 p-5">
                <p className="font-bold text-bloom-brown-dark">Managed group pending activation</p>
                <p className="text-sm text-bloom-brown/65 mt-2">Contributions are paused until the group admin activates this group.</p>
                {String(selectedGroup.creator?._id || selectedGroup.creator) === String(currentUserId) && <button onClick={handleActivateGroup} disabled={isActivatingGroup} className="mt-4 w-full bg-bloom-brown text-white rounded-xl px-4 py-3 font-bold disabled:opacity-60">
                  {isActivatingGroup ? 'Activating…' : 'Activate group'}
                </button>}
              </section>}
              {isSelectedGroupAdmin && <section className="rounded-3xl bg-white border border-bloom-brown/10 p-5">
                <h3 className="font-bold text-bloom-brown-dark">Delete group</h3>
                {selectedGroup.hasContributions === true ? <p className="text-sm text-bloom-brown/65 mt-2">This group has contribution records, so it can no longer be deleted.</p> : selectedGroup.hasContributions === false ? <>
                  <p className="text-sm text-bloom-brown/65 mt-2">Deleting removes this group and its pending join requests for all members. Groups with contribution records cannot be deleted.</p>
                  <button onClick={handleDeleteGroup} disabled={isDeletingGroup} className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 font-bold text-red-800 disabled:opacity-60"><Trash2 size={17}/>{isDeletingGroup ? 'Deleting…' : 'Delete group for all members'}</button>
                </> : <p role="status" className="text-sm text-bloom-brown/65 mt-2">Checking group history before enabling deletion…</p>}
              </section>}
              {selectedGroup.planType === 'ajo' && <section className="rounded-3xl bg-white border border-bloom-brown/10 p-5 space-y-4">
                <div>
                  <h3 className="font-bold text-bloom-brown-dark">Ajo rounds</h3>
                  <p className="text-xs text-bloom-brown/60 mt-1">Each pot date is one day after its contribution due date.</p>
                </div>
                {ajoRoundsError ? <div role="alert" className="text-sm text-red-800"><p>{ajoRoundsError}</p><button onClick={() => fetchAjoRounds(selectedGroup._id)} className="mt-2 underline">Retry</button></div> : !ajoRounds ? <p role="status" className="text-sm text-bloom-brown/60">Loading the round schedule…</p> : <>
                  {ajoRounds.rounds.length > 0 && <p className="rounded-xl bg-bloom-cream/60 p-3 text-xs text-bloom-brown/70">{ajoRounds.currentParticipantCount} of {ajoRounds.participantCount} planned contributors · Estimated completion {new Date(ajoRounds.rounds[ajoRounds.rounds.length - 1].potDate).toLocaleDateString()}</p>}
                  {selectedGroup.mode === 'personal' && <form onSubmit={handleSavePersonalRound} className="rounded-2xl border border-bloom-brown/10 p-4">
                    <label className="block text-sm font-semibold text-bloom-brown-dark">Your collection round
                      <select required value={personalRoundSelection} onChange={(event) => setPersonalRoundSelection(event.target.value)} disabled={ajoRounds.payouts.length > 0 || isSavingPersonalRound} className="mt-2 w-full rounded-xl border border-bloom-brown/15 bg-white px-3 py-3 outline-none disabled:bg-bloom-cream/60">
                        <option value="">Choose your round</option>
                        {Array.from({ length: Number(ajoRounds.participantCount || 0) }, (_, index) => <option key={index + 1} value={index + 1}>Round {index + 1}</option>)}
                      </select>
                    </label>
                    {ajoRounds.payouts.length > 0 ? <p className="mt-2 text-xs text-bloom-brown/60">This round is locked because a payout has been recorded.</p> : <button type="submit" disabled={!personalRoundSelection || isSavingPersonalRound || Number(personalRoundSelection) === Number(ajoRounds.personalRound)} className="mt-3 w-full rounded-xl bg-bloom-brown px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{isSavingPersonalRound ? 'Saving…' : 'Save collection round'}</button>}
                  </form>}
                  {selectedGroup.mode === 'personal' && <div className="rounded-2xl border border-bloom-brown/10 bg-bloom-cream/50 p-4">
                    <h4 className="font-semibold text-bloom-brown-dark">After your collection</h4>
                    {!personalCollectionRound ? <p className="mt-2 text-sm text-bloom-brown/65">Choose your collection round when recording your payout to start tracking contributions into later pots.</p> : !personalPayout ? <p className="mt-2 text-sm text-bloom-brown/65">Your collection is Round {personalCollectionRound}. Once you record that payout, Bloom will track the contributions still due for later pots.</p> : <>
                      <p className="mt-2 text-sm text-bloom-brown/70">Payout recorded for Round {personalCollectionRound} on {new Date(personalPayout.paidAt).toLocaleDateString()}.</p>
                      <p className="mt-3 text-sm font-semibold text-bloom-brown-dark">{completedPostCollectionRounds} of {postCollectionRounds.length} later-round contributions confirmed</p>
                      <p className="mt-1 text-xl font-bold text-bloom-brown-dark">₦{outstandingPostCollectionAmount.toLocaleString()} remaining</p>
                      {pendingPostCollectionRounds > 0 && <p className="mt-1 text-xs text-amber-800">{pendingPostCollectionRounds} {pendingPostCollectionRounds === 1 ? 'contribution is' : 'contributions are'} awaiting admin approval and will count once approved.</p>}
                      <p className="mt-3 text-xs font-semibold text-bloom-brown">{remainingPostCollectionRounds > 0 ? `You're going strong — ${remainingPostCollectionRounds} more ${remainingPostCollectionRounds === 1 ? 'pot' : 'pots'} to go.` : 'All contribution rounds after your collection are covered.'}</p>
                    </>}
                  </div>}
                  {selectedGroup.mode === 'managed' && isSelectedGroupAdmin && <div className="border-b border-bloom-brown/10 pb-4">
                    <h4 className="text-sm font-semibold text-bloom-brown-dark">Pot collection order</h4>
                    {ajoRounds.rotationOrder.length === 0 ? <p className="text-xs text-bloom-brown/60 mt-2">Add contributors to set the collection order.</p> : <ol className="mt-2 space-y-2">{ajoRounds.rotationOrder.map((memberId, index) => {
                      const member = (selectedGroup.members || []).find((candidate) => String(candidate._id || candidate) === String(memberId));
                      return <li key={memberId} className="flex items-center gap-2 rounded-xl bg-bloom-cream/60 p-2">
                        <span className="flex-1 text-sm font-medium">{index + 1}. {member?.fullName || (String(memberId) === String(selectedGroup.creator?._id || selectedGroup.creator) ? 'Group admin' : 'Member')}</span>
                        <button aria-label={`Move ${member?.fullName || 'member'} up`} onClick={() => moveRotationMember(index, index - 1)} disabled={index === 0} className="rounded-lg p-2 text-bloom-brown disabled:opacity-30"><ArrowUp size={16}/></button>
                        <button aria-label={`Move ${member?.fullName || 'member'} down`} onClick={() => moveRotationMember(index, index + 1)} disabled={index === ajoRounds.rotationOrder.length - 1} className="rounded-lg p-2 text-bloom-brown disabled:opacity-30"><ArrowDown size={16}/></button>
                      </li>;
                    })}</ol>}
                    {ajoRounds.rotationOrder.length > 0 && <button onClick={saveRotationOrder} disabled={isSavingRotation} className="mt-3 w-full flex items-center justify-center gap-2 rounded-xl bg-bloom-brown px-4 py-3 text-sm font-bold text-white disabled:opacity-60"><Save size={16}/>{isSavingRotation ? 'Saving…' : 'Save collection order'}</button>}
                  </div>}
                  <button type="button" aria-expanded={showAjoRounds} aria-controls="ajo-round-schedule" onClick={() => setShowAjoRounds((visible) => !visible)} className="w-full flex items-center justify-between rounded-xl border border-bloom-brown/10 px-4 py-3 text-sm font-semibold text-bloom-brown-dark">
                    <span>{showAjoRounds ? 'Hide' : 'Show'} collection rounds ({ajoRounds.rounds.length})</span>
                    <ChevronRight size={18} className={`transition-transform ${showAjoRounds ? 'rotate-90' : ''}`} />
                  </button>
                  {showAjoRounds && <div id="ajo-round-schedule" className="max-h-[50vh] space-y-2 overflow-y-auto overscroll-contain pr-1">
                    {ajoRounds.rounds.map((round) => {
                      const recipientId = round.recipient?._id || round.recipient;
                      const recipient = (selectedGroup.members || []).find((member) => String(member._id || member) === String(recipientId));
                      const recipientName = round.isPersonalCollectionRound ? 'Your collection turn' : recipient ? `${recipient.fullName || 'Member'} collects` : selectedGroup.mode === 'managed' ? 'Collection order not assigned' : `Round ${round.roundNumber}`;
                      const payout = (ajoRounds.payouts || []).find((item) => item.roundNumber === round.roundNumber);
                      const expectedContributorIds = selectedGroup.mode === 'managed' ? ajoRounds.rotationOrder : [currentUserId];
                      const roundMembers = expectedContributorIds.map((memberId) => {
                        const member = (selectedGroup.members || []).find((candidate) => String(candidate._id || candidate) === String(memberId));
                        const entry = (round.contributions || []).find((contribution) => String(contribution.user?._id || contribution.user) === String(memberId));
                        const status = !entry ? 'Not recorded' : entry.approvalStatus === 'pending' ? 'Awaiting approval' : entry.approvalStatus === 'rejected' ? 'Rejected' : 'Contributed';
                        return { id: memberId, name: member?.fullName || (String(memberId) === String(currentUserId) ? 'You' : 'Member'), status };
                      });
                      const contributedCount = roundMembers.filter((member) => member.status === 'Contributed').length;
                      const awaitingCount = roundMembers.filter((member) => member.status === 'Awaiting approval').length;
                      const expectedCount = selectedGroup.mode === 'managed' ? ajoRounds.participantCount : 1;
                      const personalRoundIsSet = Boolean(selectedGroup.ajo?.personalRound || ajoRounds.rounds.some((scheduledRound) => scheduledRound.isPersonalCollectionRound));
                      const canRecordPayout = (selectedGroup.mode === 'managed' ? isSelectedGroupAdmin && selectedGroup.status === 'active' : !personalRoundIsSet || round.isPersonalCollectionRound);
                      const potDateValue = new Date(round.potDate);
                      const potDateInput = `${potDateValue.getFullYear()}-${String(potDateValue.getMonth() + 1).padStart(2, '0')}-${String(potDateValue.getDate()).padStart(2, '0')}`;
                      const isMatured = localDateInputValue() >= potDateInput;
                      return <div key={round.roundNumber} className="rounded-xl bg-bloom-cream/50 p-3">
                        <div className="flex items-center gap-3">
                          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-xs font-bold text-bloom-brown">{round.roundNumber}</div>
                          <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-bloom-brown-dark">{recipientName}</p><p className="text-xs text-bloom-brown/60">Contribute {new Date(round.dueDate).toLocaleDateString()} · Pot {new Date(round.potDate).toLocaleDateString()}</p></div>
                        </div>
                        {roundMembers.length > 0 && <details className="mt-2 border-t border-bloom-brown/10 pt-2">
                          <summary className="cursor-pointer text-xs font-semibold text-bloom-brown/75">Contributions: {contributedCount} / {expectedCount} confirmed{awaitingCount ? ` · ${awaitingCount} awaiting approval` : ''}</summary>
                          <ul className="mt-2 space-y-1">{roundMembers.map((member) => <li key={member.id} className="flex justify-between gap-2 text-xs"><span>{member.name}</span><span className={member.status === 'Contributed' ? 'text-green-800' : member.status === 'Awaiting approval' ? 'text-amber-800' : member.status === 'Rejected' ? 'text-red-800' : 'text-bloom-brown/55'}>{member.status}</span></li>)}</ul>
                        </details>}
                        {payout ? <p className="mt-2 border-t border-bloom-brown/10 pt-2 text-xs font-semibold text-green-800">Payout recorded: ₦{Number(payout.amount).toLocaleString()} · {new Date(payout.paidAt).toLocaleDateString()}{payout.recipient?.fullName ? ` · ${payout.recipient.fullName}` : ''}{payout.recordedBy?.fullName ? ` · logged by ${payout.recordedBy.fullName}` : ''}</p> : canRecordPayout && isMatured && <button type="button" onClick={() => { setPayoutEntryRound(round.roundNumber); setPayoutAmount(''); setPayoutDate(localDateInputValue()); }} className="mt-2 border-t border-bloom-brown/10 pt-2 text-xs font-bold text-bloom-brown">Record payout</button>}
                        {!payout && canRecordPayout && !isMatured && <p className="mt-2 border-t border-bloom-brown/10 pt-2 text-xs text-bloom-brown/60">Payout can be recorded from {potDateValue.toLocaleDateString()}.</p>}
                        {!payout && payoutEntryRound === round.roundNumber && <form onSubmit={handleRecordPayout} className="mt-3 space-y-2 border-t border-bloom-brown/10 pt-3">
                          <label className="block text-xs font-semibold">Payout amount (₦)<input required type="number" min="0.01" step="0.01" value={payoutAmount} onChange={(event) => setPayoutAmount(event.target.value)} className="mt-1 w-full rounded-lg border border-bloom-brown/15 bg-white px-3 py-2 text-sm" disabled={isSavingPayout}/></label>
                          <label className="block text-xs font-semibold">Date paid<input required type="date" min={potDateInput} max={localDateInputValue()} value={payoutDate} onChange={(event) => setPayoutDate(event.target.value)} className="mt-1 w-full rounded-lg border border-bloom-brown/15 bg-white px-3 py-2 text-sm" disabled={isSavingPayout}/></label>
                          <div className="flex gap-2"><button type="submit" disabled={isSavingPayout || !payoutAmount || !payoutDate} className="flex-1 rounded-lg bg-bloom-brown px-3 py-2 text-xs font-bold text-white disabled:opacity-60">{isSavingPayout ? 'Saving…' : 'Save payout'}</button><button type="button" onClick={() => setPayoutEntryRound(null)} disabled={isSavingPayout} className="rounded-lg border border-bloom-brown/20 px-3 py-2 text-xs font-semibold">Cancel</button></div>
                        </form>}
                      </div>;
                    })}
                  </div>}
                </>}
              </section>}
              {selectedGroup.mode === 'managed' && <section className="rounded-3xl bg-white border border-bloom-brown/10 p-5 space-y-5">
                <div>
                  <h3 className="font-bold text-bloom-brown-dark">Group membership</h3>
                  <p className="text-xs text-bloom-brown/60 mt-1">Members can see names. Only the admin’s contact details are shown.</p>
                  {selectedGroup.creator?.fullName && <p className="text-sm mt-3"><span className="font-semibold">Admin:</span> {selectedGroup.creator.fullName}{selectedGroup.creator.email ? ` · ${selectedGroup.creator.email}` : ''}</p>}
                  <ul className="mt-3 space-y-1 text-sm text-bloom-brown-dark">
                    {(selectedGroup.members || []).map((member, index) => <li key={member._id || member || index}>{member.fullName || 'Member'}</li>)}
                  </ul>
                </div>
                <button onClick={handleShareJoinLink} disabled={!selectedGroup.joinCode} className="w-full border border-bloom-brown/20 rounded-xl px-4 py-3 font-bold text-bloom-brown disabled:opacity-50">
                  {selectedGroup.joinCode ? 'Copy join link' : 'Join link unavailable'}
                </button>
                {String(selectedGroup.creator?._id || selectedGroup.creator) === String(currentUserId) && <>
                  <form onSubmit={handleAddMember} className="border-t border-bloom-brown/10 pt-4">
                    <label className="block text-sm font-semibold text-bloom-brown-dark">Add a Bloom member by email
                      <input type="email" required value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} placeholder="friend@example.com" className="mt-2 w-full rounded-xl border border-bloom-brown/15 px-3 py-3 outline-none focus:ring-2 focus:ring-bloom-brown/20" disabled={isAddingMember} />
                    </label>
                    <button type="submit" disabled={isAddingMember} className="mt-3 w-full bg-bloom-brown text-white rounded-xl px-4 py-3 font-bold disabled:opacity-60">{isAddingMember ? 'Adding…' : 'Add member'}</button>
                  </form>
                  <div className="border-t border-bloom-brown/10 pt-4">
                    <h4 className="font-semibold text-bloom-brown-dark">Join requests</h4>
                    {joinRequestsError ? <p role="alert" className="text-sm text-red-800 mt-2">{joinRequestsError}</p> : joinRequests.length === 0 ? <p className="text-sm text-bloom-brown/60 mt-2">No pending requests.</p> : <ul className="mt-3 space-y-3">
                      {joinRequests.map((request) => <li key={request._id} className="rounded-xl bg-bloom-cream/60 p-3 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-sm font-semibold text-bloom-brown-dark">{request.user?.fullName || 'Bloom member'}</span>
                        <div className="flex gap-2">
                          <button onClick={() => handleReviewJoinRequest(request._id, 'approve')} disabled={reviewingRequestId === request._id} className="rounded-lg bg-bloom-brown text-white px-3 py-2 text-xs font-bold">Approve</button>
                          <button onClick={() => handleReviewJoinRequest(request._id, 'reject')} disabled={reviewingRequestId === request._id} className="rounded-lg border border-bloom-brown/20 text-bloom-brown px-3 py-2 text-xs font-bold">Reject</button>
                        </div>
                      </li>)}
                    </ul>}
                  </div>
                  <div className="border-t border-bloom-brown/10 pt-4">
                    <h4 className="font-semibold text-bloom-brown-dark">Contribution approvals</h4>
                    {contributionReviewError ? <div role="alert" className="mt-2 text-sm text-red-800"><p>{contributionReviewError}</p><button onClick={() => fetchContributionReviews(selectedGroup._id)} className="mt-2 underline">Retry</button></div> : contributionReviews.length === 0 ? <p className="text-sm text-bloom-brown/60 mt-2">No contributions waiting for review.</p> : <ul className="mt-3 space-y-3">
                      {contributionReviews.map((item) => {
                        const changes = item.pendingUpdate?.changes;
                        const isUpdate = Boolean(changes);
                        const shownAmount = isUpdate ? (changes.amount?.to ?? item.amount) : item.amount;
                        return <li key={item._id} className="rounded-xl bg-bloom-cream/60 p-3 space-y-2">
                          <div className="flex justify-between gap-3 text-sm">
                            <div><p className="font-semibold text-bloom-brown-dark">{item.user?.fullName || 'Member'} · {isUpdate ? 'Edit request' : 'New contribution'}</p><p className="text-xs text-bloom-brown/65 mt-1">{new Date(item.date).toLocaleDateString()}{item.roundNumber ? ` · Round ${item.roundNumber}` : ''}</p></div>
                            <p className="font-bold text-bloom-brown">₦{Number(shownAmount).toLocaleString()}</p>
                          </div>
                          {isUpdate && <ul className="text-xs text-bloom-brown/70 space-y-1">{Object.entries(changes).map(([field, value]) => <li key={field}>{({amount:'Amount',description:'Note',date:'Date'}[field] || field)}: {field === 'amount' ? `₦${Number(value.from).toLocaleString()} → ₦${Number(value.to).toLocaleString()}` : field === 'date' ? `${new Date(value.from).toLocaleDateString()} → ${new Date(value.to).toLocaleDateString()}` : `${value.from || '(empty)'} → ${value.to || '(empty)'}`}</li>)}</ul>}
                          {!isUpdate && item.description && <p className="text-xs text-bloom-brown/65">{item.description}</p>}
                          <div className="flex gap-2 pt-1">
                            <button onClick={() => handleReviewContribution(item._id, 'approve')} disabled={reviewingContributionId === item._id} className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-bloom-brown text-white px-3 py-2 text-xs font-bold disabled:opacity-60"><Check size={14}/> Approve</button>
                            <button onClick={() => handleReviewContribution(item._id, 'reject')} disabled={reviewingContributionId === item._id} className="flex-1 flex items-center justify-center gap-1 rounded-lg border border-bloom-brown/20 text-bloom-brown px-3 py-2 text-xs font-bold disabled:opacity-60"><X size={14}/> Reject</button>
                          </div>
                        </li>;
                      })}
                    </ul>}
                  </div>
                </>}
              </section>}
              {contributions.some((item) => item.approvalStatus === 'pending') && <section className="rounded-3xl border border-amber-200 bg-amber-50/80 p-5">
                <h4 className="font-bold text-bloom-brown-dark">Awaiting admin approval</h4>
                <ul className="mt-3 space-y-2">{contributions.filter((item) => item.approvalStatus === 'pending').map((item) => <li key={item._id} className="flex justify-between gap-3 text-sm"><span>{new Date(item.date).toLocaleDateString()} · {item.description || 'Contribution'}</span><span className="shrink-0 font-bold">₦{Number(item.amount).toLocaleString()}</span></li>)}</ul>
                <p className="mt-2 text-xs text-bloom-brown/65">These amounts are not included in your saved balance until approved.</p>
              </section>}
              {contributions.some((item) => item.pendingUpdate?.changes) && <section className="rounded-3xl border border-amber-200 bg-amber-50/80 p-5">
                <h4 className="font-bold text-bloom-brown-dark">Edits awaiting admin approval</h4>
                <p className="mt-2 text-sm text-bloom-brown/70">Your requested changes are pending review. Existing saved values remain in your balance until the admin approves them.</p>
              </section>}
              <div className="flex justify-between items-center px-2">
                <h3 className="text-bloom-brown-dark font-bold text-sm uppercase tracking-widest">History</h3>
                <button 
                  onClick={() => navigate(`/transactions/${selectedGroup._id}`)}
                  className="text-bloom-brown text-xs font-bold underline"
                >
                  View All
                </button>
              </div>
              
              {contributionsLoading ? <p role="status" className="text-sm text-bloom-brown/65 py-8 text-center">Loading payment history…</p> : contributionsError ? <div role="alert" className="bg-white/70 border border-red-200 rounded-3xl text-center px-6 py-8">
                <p className="font-bold text-bloom-brown-dark">History unavailable</p>
                <p className="text-sm text-bloom-brown/65 mt-2">{contributionsError}</p>
                <button onClick={() => fetchContributions(selectedGroup._id)} className="mt-4 px-5 py-3 bg-bloom-brown text-white rounded-xl font-bold">Retry</button>
              </div> : monthlyData.length > 0 ? (
                monthlyData.map((item) => (
                  <button 
                    key={item.monthYear}
                    onClick={() => navigate(`/transactions/${selectedGroup._id}?month=${item.monthYear}`)}
                    className="dashboard-history-card w-full bg-white/80 p-5 sm:p-6 rounded-3xl border border-bloom-brown/5 flex justify-between items-center active:scale-[.99] transition-all shadow-sm"
                  >
                    <div className="flex items-center gap-4 text-left">
                      <div className="w-12 h-12 bg-bloom-sand/20 rounded-2xl flex items-center justify-center text-bloom-brown">
                        <Calendar size={24} />
                      </div>
                      <div>
                        <p className="font-bold text-bloom-brown-dark text-base leading-tight">{item.monthYear}</p>
                        <p className="text-[10px] text-bloom-brown/40 uppercase font-bold tracking-widest">
                          {item.count} {item.count === 1 ? 'payment' : 'payments'} · Monthly total
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-right">
                      <p className="font-bold text-bloom-brown text-base">₦{item.total.toLocaleString()}</p>
                      <ChevronRight size={18} className="text-bloom-brown/20" />
                    </div>
                  </button>
                ))
              ) : (
                <div className="bg-white/70 border border-bloom-brown/5 rounded-3xl text-center px-6 py-12">
                  <p className="font-bold text-bloom-brown-dark">No payments yet</p>
                  <p className="text-sm text-bloom-brown/60 mt-2">Add the first contribution to start this group’s history.</p>
                </div>
              )}
            </div>
        )}
      </main>

      {/* --- FLOATING ACTION BUTTON --- */}
      <button 
        disabled={paymentDisabled}
        className="dashboard-fab fixed bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] bg-bloom-brown-dark text-white w-14 h-14 rounded-2xl shadow-2xl flex items-center justify-center active:scale-95 transition-transform z-40 disabled:opacity-60 disabled:cursor-not-allowed"
        onClick={() => {
          if (paymentDisabled) return;
          if (selectedGroup) {
            setIsPaymentModalOpen(true); // Open payment modal if inside a group
          } else {
            setIsGroupModalOpen(true);   // Open group modal if in overview
          }
        }}
      >
        <Plus size={27} strokeWidth={2.5} />
        
        {/* Dynamic Floating Label */}
        <span className="dashboard-fab-label absolute -top-9 right-0 whitespace-nowrap bg-bloom-brown text-white text-[10px] px-3 py-1.5 rounded-full font-bold shadow-lg">
          {selectedGroup?.status === 'pending' ? 'Pending activation' : adminExcludedFromRotation ? 'Not in rotation' : selectedGroup ? "Add Payment" : "New Group"}
        </span>
      </button>

      <EditGroupTypeModal
        group={selectedGroup}
        isOpen={isGroupTypeModalOpen}
        onClose={() => setIsGroupTypeModalOpen(false)}
        onUpdated={handleGroupTypeUpdated}
      />

        <CreateGroupModal 
        isOpen={isGroupModalOpen} 
        onClose={() => setIsGroupModalOpen(false)} 
        onGroupCreated={handleNewGroupSuccess}
      />

      <AddPaymentModal 
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        selectedGroup={selectedGroup}
        onPaymentSuccess={handlePaymentSuccess}
        existingContributions={contributions}
      />

      {/* --- ADAPTIVE BOTTOM NAVIGATION --- */}

      <nav className="dashboard-bottom-nav fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-2xl border-t border-bloom-brown/5 px-8 pt-3 pb-[calc(env(safe-area-inset-bottom)+.75rem)] flex justify-between items-center z-50">
          <Link to="/dashboard">
            <NavIcon icon={<Home size={24} />} label="Home" active={!selectedGroup} />
          </Link>
          
          <Link to="/stats">
            <NavIcon icon={<PieChart size={24} />} label="Stats" active={location.pathname === '/stats'} />
          </Link>

          <Link to="/profile">
            <NavIcon icon={<User size={24} />} label="Profile" active={false} />
          </Link>
        </nav>
    </div>
  );
};

const NavIcon = ({ icon, label, active }) => (
  <div className={`flex flex-col items-center gap-1 transition-all ${active ? 'text-bloom-brown scale-110' : 'text-bloom-brown/30'}`}>
    {icon}
    <span className="text-[9px] font-bold uppercase tracking-widest">{label}</span>
  </div>
);

export default Dashboard;
