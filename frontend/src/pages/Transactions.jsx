import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Wallet, Search, Calendar as CalendarIcon, Users, FolderOpen } from 'lucide-react';
import api from '../api/axios';
import EditTransactionModal from '../components/EditTransactionModal';
import AssignContributionModal from '../components/AssignContributionModal';

const isUnassignedPayment = (payment) => !payment.cooperative || !payment.cooperative.name;

const Transactions = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [allPayments, setAllPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedTx, setSelectedTx] = useState(null);
  const [assignmentTx, setAssignmentTx] = useState(null);
  const [personalGroups, setPersonalGroups] = useState([]);
  const [personalGroupsLoading, setPersonalGroupsLoading] = useState(false);
  const [personalGroupsError, setPersonalGroupsError] = useState('');
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  
  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(() => searchParams.get('month') || 'All');
  const [selectedGroupName, setSelectedGroupName] = useState("All");

  useEffect(() => {
    setSelectedMonth(searchParams.get('month') || 'All');
  }, [searchParams]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const endpoint = groupId === 'all' ? '/contributions' : `/contributions/${groupId}`;
      const res = await api.get(endpoint);
      setAllPayments(res.data);
    } catch {
      setLoadError('We couldn’t load your payments. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const fetchPersonalGroups = useCallback(async () => {
    setPersonalGroupsLoading(true);
    setPersonalGroupsError('');
    try {
      const response = await api.get('/cooperatives');
      setPersonalGroups(response.data.filter((group) => group.mode === 'personal'));
    } catch {
      setPersonalGroupsError('Could not load your personal groups.');
    } finally {
      setPersonalGroupsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (groupId === 'all') fetchPersonalGroups();
  }, [groupId, fetchPersonalGroups]);

  const unassignedCount = allPayments.filter(isUnassignedPayment).length;

  // 🧪 The Powerful Filter Logic
  const filteredPayments = useMemo(() => {
    return allPayments.filter(p => {
      const dateObj = new Date(p.date);
      const month = dateObj.toLocaleString('default', { month: 'long' });
      const year = dateObj.getFullYear().toString();
      const monthYear = `${month} ${year}`;
      const groupName = p.cooperative?.name || 'Unassigned';

      const matchesSearch = 
        p.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.amount.toString().includes(searchTerm) ||
        groupName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        dateObj.toLocaleDateString().includes(searchTerm);

      const matchesMonth = selectedMonth === "All" || monthYear === selectedMonth;
      const matchesGroup = selectedGroupName === "All" || groupName === selectedGroupName;
      const matchesAssignment = !onlyUnassigned || isUnassignedPayment(p);

      return matchesSearch && matchesMonth && matchesGroup && matchesAssignment;
    });
  }, [allPayments, searchTerm, selectedMonth, selectedGroupName, onlyUnassigned]);

  // Get unique months and groups for the filter dropdowns
  const uniqueMonths = ["All", ...new Set(allPayments.map(p => 
    new Date(p.date).toLocaleString('default', { month: 'long', year: 'numeric' })
  ))];
  
  const uniqueGroups = ["All", ...new Set(allPayments.map(p => p.cooperative?.name || 'Unassigned'))];

  return (
    <div className="min-h-screen bg-bloom-cream pb-12">
      {/* --- STICKY SEARCH HEADER --- */}
      <header className="bg-bloom-brown pt-[calc(env(safe-area-inset-top)+1rem)] pb-6 px-6 sticky top-0 z-50 rounded-b-[2.5rem] shadow-xl">
        <div className="flex items-center gap-4 mb-6">
          <button onClick={() => navigate(-1)} className="p-2 bg-white/10 rounded-full text-white">
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-xl font-bold text-white">
            {groupId === 'all' ? 'Transactions' : 'Transactions'}
          </h1>
        </div>

        {/* Search Bar */}
        <label className="bg-white/10 backdrop-blur-md flex items-center px-4 py-3 rounded-2xl border border-white/20 focus-within:border-white/50">
          <Search size={18} className="text-bloom-cream/40 mr-3" />
          <input 
            type="text" 
            placeholder="Search amount, group, or date..."
            className="bg-transparent w-full outline-none text-white placeholder:text-bloom-cream/30 font-medium"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Search transactions"
          />
        </label>
      </header>

      {/* --- FILTERS --- */}
      <div className="px-6 py-4 flex gap-2 overflow-x-auto no-scrollbar" aria-label="Transaction filters">
        <FilterSelect 
          icon={<CalendarIcon size={14}/>} 
          options={uniqueMonths} 
          value={selectedMonth} 
          onChange={setSelectedMonth} 
        />
        {groupId === 'all' && (
          <FilterSelect 
            icon={<Users size={14}/>} 
            options={uniqueGroups} 
            value={selectedGroupName} 
            onChange={setSelectedGroupName} 
          />
        )}
      </div>

      {groupId === 'all' && unassignedCount > 0 && <div className="px-6 -mt-1 pb-4">
        <button type="button" aria-pressed={onlyUnassigned} onClick={() => { setOnlyUnassigned((current) => !current); setSelectedGroupName('All'); }} className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition-colors ${onlyUnassigned ? 'border-bloom-brown bg-bloom-brown text-white' : 'border-bloom-brown/10 bg-white text-bloom-brown-dark'}`}>
          <FolderOpen size={14} /> {onlyUnassigned ? 'Showing unassigned' : 'Unassigned'} <span className="rounded-full bg-bloom-sand/70 px-2 py-0.5 text-bloom-brown-dark">{unassignedCount}</span>
        </button>
      </div>}

      {/* --- TRANSACTION LIST --- */}
      <main className="px-6 space-y-4">
        {loading ? <p role="status" className="bg-white/70 rounded-3xl px-6 py-12 text-center font-semibold text-bloom-brown/70">Loading payments…</p> : loadError ? <div role="alert" className="bg-white/70 border border-red-200 rounded-3xl text-center px-6 py-10">
          <p className="font-bold text-bloom-brown-dark">Payments unavailable</p>
          <p className="text-sm text-bloom-brown/65 mt-2">{loadError}</p>
          <button onClick={fetchData} className="mt-4 px-5 py-3 bg-bloom-brown text-white rounded-xl font-bold">Retry</button>
        </div> : allPayments.length === 0 ? <div className="bg-white/70 border border-bloom-brown/5 rounded-3xl text-center px-6 py-12">
          <p className="font-bold text-bloom-brown-dark">No payments yet</p>
          <p className="text-sm text-bloom-brown/60 mt-2">Payments you add will appear here.</p>
        </div> : filteredPayments.length > 0 ? (
          filteredPayments.map((p) => (
            <div key={p._id} className="bg-white p-4 sm:p-5 rounded-[1.5rem] shadow-soft border border-bloom-brown/5 flex justify-between items-center gap-3 animate-in fade-in slide-in-from-bottom-2">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="w-10 h-10 bg-bloom-sand/20 rounded-xl flex items-center justify-center text-bloom-brown">
                  <Wallet size={20} />
                </div>
                <button type="button" onClick={() => setSelectedTx(p)} className="min-w-0 flex-1 text-left active:scale-[.99] transition-transform">
                  <p className="font-bold text-bloom-brown-dark text-sm">{new Date(p.date).toLocaleDateString()}</p>
                  <p className="truncate text-[10px] text-bloom-brown/60 uppercase font-bold tracking-widest">
                    {p.cooperative?.name || 'Unassigned'} • {p.roundNumber ? `Round ${p.roundNumber}` : p.description || 'Contribution'}
                  </p>
                  {(p.approvalStatus === 'pending' || p.approvalStatus === 'rejected' || p.pendingUpdate?.changes) && <span className={`mt-1 inline-flex rounded-full px-2 py-1 text-[9px] font-bold uppercase tracking-wide ${p.approvalStatus === 'rejected' ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'}`}>
                    {p.pendingUpdate?.changes ? 'Edit awaiting approval' : p.approvalStatus === 'pending' ? 'Awaiting approval' : 'Rejected'}
                  </span>}
                  <p className="text-[10px] text-bloom-brown/50 mt-1">Tap to edit payment</p>
                  {p.lastUpdatedAt && <p className="text-[10px] text-bloom-brown/65 mt-1">
                    Updated {new Date(p.lastUpdatedAt).toLocaleString()} · {Object.keys(p.changeHistory?.at(-1)?.changes || {}).map((field) => ({ amount: 'amount', description: 'description', date: 'payment date' }[field] || field)).join(', ')} changed
                  </p>}
                </button>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <p className="text-right text-sm font-bold text-bloom-brown">₦{Number(p.amount).toLocaleString()}</p>
                {groupId === 'all' && isUnassignedPayment(p) && <button type="button" onClick={() => setAssignmentTx(p)} className="rounded-lg bg-bloom-sand/60 px-2.5 py-2 text-[10px] font-bold leading-tight text-bloom-brown-dark">Assign group</button>}
              </div>
            </div>
          ))
        ) : (
          <div className="bg-white/70 border border-bloom-brown/5 rounded-3xl text-center px-6 py-12">
            <p className="font-bold text-bloom-brown-dark">No matching payments</p>
            <p className="text-sm text-bloom-brown/60 mt-2">Try a different search or clear your filters.</p>
            <button onClick={() => { setSearchTerm(''); setSelectedMonth('All'); setSelectedGroupName('All'); }} className="mt-4 px-5 py-3 bg-bloom-brown text-white rounded-xl font-bold">Clear filters</button>
          </div>
        )}

        <EditTransactionModal 
          isOpen={!!selectedTx} 
          transaction={selectedTx}
          onClose={() => setSelectedTx(null)}
          onUpdateSuccess={(updated) => {
            setAllPayments(prev => prev.map(p => p._id === updated._id ? { ...p, ...updated } : p));
          }}
        />
        <AssignContributionModal
          contribution={assignmentTx}
          groups={personalGroups}
          groupsLoading={personalGroupsLoading}
          groupsError={personalGroupsError}
          allPayments={allPayments}
          onRetryGroups={fetchPersonalGroups}
          onClose={() => setAssignmentTx(null)}
          onAssigned={(assigned) => setAllPayments((previous) => previous.map((payment) => payment._id === assigned._id ? { ...payment, ...assigned } : payment))}
        />
        </main>
    </div>
  );
};

const FilterSelect = ({ icon, options, value, onChange }) => (
  <div className="flex items-center gap-2 bg-white px-4 py-2 rounded-full border border-bloom-brown/5 shadow-sm shrink-0">
    <span className="text-bloom-brown/40">{icon}</span>
    <select 
      className="bg-transparent outline-none text-xs font-bold text-bloom-brown-dark appearance-none"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
    </select>
  </div>

  
);

{/* --- EDIT TRANSACTION MODAL --- */}


export default Transactions;
