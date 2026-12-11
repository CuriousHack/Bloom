import React, { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Wallet, Search, Filter, Calendar as CalendarIcon, Users } from 'lucide-react';
import api from '../api/axios';
import EditTransactionModal from '../components/EditTransactionModal';

const Transactions = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [allPayments, setAllPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedTx, setSelectedTx] = useState(null);
  
  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(() => searchParams.get('month') || 'All');
  const [selectedGroupName, setSelectedGroupName] = useState("All");

  useEffect(() => {
    setSelectedMonth(searchParams.get('month') || 'All');
  }, [searchParams]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        // If groupId is 'all', we hit a new endpoint (or fetch all groups)
        const endpoint = groupId === 'all' ? '/contributions' : `/contributions/${groupId}`;
        const res = await api.get(endpoint);
        setAllPayments(res.data);
      } catch (err) {
        console.log(err);
        console.error("Error fetching transactions");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [groupId]);

  // 🧪 The Powerful Filter Logic
  const filteredPayments = useMemo(() => {
    return allPayments.filter(p => {
      const dateObj = new Date(p.date);
      const month = dateObj.toLocaleString('default', { month: 'long' });
      const year = dateObj.getFullYear().toString();
      const monthYear = `${month} ${year}`;
      const groupName = p.cooperative?.name || "General";

      const matchesSearch = 
        p.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.amount.toString().includes(searchTerm) ||
        groupName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        dateObj.toLocaleDateString().includes(searchTerm);

      const matchesMonth = selectedMonth === "All" || monthYear === selectedMonth;
      const matchesGroup = selectedGroupName === "All" || groupName === selectedGroupName;

      return matchesSearch && matchesMonth && matchesGroup;
    });
  }, [allPayments, searchTerm, selectedMonth, selectedGroupName]);

  // Get unique months and groups for the filter dropdowns
  const uniqueMonths = ["All", ...new Set(allPayments.map(p => 
    new Date(p.date).toLocaleString('default', { month: 'long', year: 'numeric' })
  ))];
  
  const uniqueGroups = ["All", ...new Set(allPayments.map(p => p.cooperative?.name || "General"))];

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

      {/* --- TRANSACTION LIST --- */}
      <main className="px-6 space-y-4">
        {filteredPayments.length > 0 ? (
          filteredPayments.map((p) => (
            <div key={p._id} className="bg-white p-5 rounded-[2rem] shadow-soft border border-bloom-brown/5 flex justify-between items-center animate-in fade-in slide-in-from-bottom-2">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-bloom-sand/20 rounded-xl flex items-center justify-center text-bloom-brown">
                  <Wallet size={20} />
                </div>
                <div key={p._id} 
                  onClick={() => setSelectedTx(p)}
                  className="active:scale-95 transition-transform cursor-pointer ...">
                  <p className="font-bold text-bloom-brown-dark text-sm">{new Date(p.date).toLocaleDateString()}</p>
                  <p className="text-[10px] text-bloom-brown/60 uppercase font-bold tracking-widest">
                    {p.cooperative?.name || 'Bloom'} • {p.description || 'Contribution'}
                  </p>
                  <p className="text-[10px] text-bloom-brown/50 mt-1">Tap to edit payment</p>
                  {p.lastUpdatedAt && <p className="text-[10px] text-bloom-brown/65 mt-1">
                    Updated {new Date(p.lastUpdatedAt).toLocaleString()} · {Object.keys(p.changeHistory?.at(-1)?.changes || {}).map((field) => ({ amount: 'amount', description: 'description', date: 'payment date' }[field] || field)).join(', ')} changed
                  </p>}
                </div>
              </div>
              <p className="font-bold text-bloom-brown">₦{p.amount.toLocaleString()}</p>
            </div>
          ))
        ) : (
          <div className="bg-white/70 border border-bloom-brown/5 rounded-3xl text-center px-6 py-12">
            <p className="font-bold text-bloom-brown-dark">No payments found</p>
            <p className="text-sm text-bloom-brown/60 mt-2">Try changing your search or filters.</p>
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
