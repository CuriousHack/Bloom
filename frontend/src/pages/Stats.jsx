import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, TrendingUp, Target, CalendarDays } from 'lucide-react';
import api from '../api/axios';

const COLORS = ['#3E2723', '#8D6E63', '#A1887F', '#D7CCC8'];
const money = (amount) => `₦${Number(amount || 0).toLocaleString()}`;

const Stats = () => {
  const navigate = useNavigate();
  const [groups, setGroups] = useState([]);
  const [payments, setPayments] = useState([]);
  const [period, setPeriod] = useState(3);
  const [selectedPeriodKey, setSelectedPeriodKey] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const fetchStats = useCallback(() => {
    return Promise.all([api.get('/cooperatives'), api.get('/contributions')])
      .then(([groupRes, paymentRes]) => {
        setGroups(groupRes.data);
        setPayments(paymentRes.data);
        setFailed(false);
      })
      .catch((err) => {
        console.error('Stats fetch failed', err);
        setFailed(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchStats(); }, [fetchStats]);

  const retryStats = () => {
    setLoading(true);
    setFailed(false);
    fetchStats();
  };

  const totalSavings = groups.reduce((sum, group) => sum + (group.balance || 0), 0);
  const segments = groups.map((group, index) => ({
    ...group,
    percent: totalSavings ? (group.balance || 0) / totalSavings * 100 : 0,
    color: COLORS[index % COLORS.length]
  }));

  const periods = useMemo(() => {
    const now = new Date();
    return Array.from({ length: period }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - period + index + 1, 1);
      const key = `${date.getFullYear()}-${date.getMonth()}`;
      const total = payments.reduce((sum, payment) => {
        const d = new Date(payment.date);
        return d.getFullYear() === date.getFullYear() && d.getMonth() === date.getMonth()
          ? sum + Number(payment.amount || 0) : sum;
      }, 0);
      return { key, label: date.toLocaleString(undefined, { month: 'short' }), total };
    });
  }, [payments, period]);

  const currentMonthTotal = periods.at(-1)?.total || 0;
  const previousMonthTotal = periods.at(-2)?.total || 0;
  const growth = previousMonthTotal > 0
    ? ((currentMonthTotal - previousMonthTotal) / previousMonthTotal) * 100
    : null;
  const maxMonthlyTotal = Math.max(...periods.map((item) => item.total), 1);
  const selectedPeriod = periods.find((item) => item.key === selectedPeriodKey) || periods.at(-1);

  if (loading) return <div className="h-screen bg-bloom-cream flex items-center justify-center font-bold text-bloom-brown">ANALYZING...</div>;

  return (
    <div className="min-h-screen bg-bloom-cream pb-12">
      <header className="bg-white pt-[calc(env(safe-area-inset-top)+1rem)] pb-8 px-6 rounded-b-[3rem] shadow-sm">
        <div className="flex items-center gap-4 mb-6">
          <button aria-label="Go back" onClick={() => navigate(-1)} className="p-2 bg-bloom-sand/30 rounded-full text-bloom-brown"><ArrowLeft size={20} /></button>
          <h1 className="text-xl font-bold text-bloom-brown-dark">Savings insights</h1>
        </div>
        <div className="text-center py-4">
          <p className="text-xs font-bold uppercase text-bloom-brown/60 tracking-widest">Total saved across societies</p>
          <p className="text-3xl font-bold text-bloom-brown-dark mt-2">{money(totalSavings)}</p>
          <p className="text-xs text-bloom-brown/60 mt-1">Your contributions to all your societies</p>
        </div>
      </header>

      <main className="px-6 py-6 space-y-5">
        {failed && <div role="alert" className="bg-red-50 border border-red-200 text-red-900 p-5 rounded-2xl text-sm">
          <p className="font-bold">Insights unavailable</p>
          <p className="mt-1">We couldn’t load your savings data. Check your connection and try again.</p>
          <button onClick={retryStats} className="mt-3 px-4 py-2 bg-bloom-brown text-white rounded-xl font-bold">Retry</button>
        </div>}
        <div className="grid grid-cols-2 gap-3">
          <InsightCard icon={<TrendingUp className="text-green-700" size={20} />} label="This month" value={money(currentMonthTotal)} sub="Contributions recorded" />
          <InsightCard icon={<Target className="text-blue-700" size={20} />} label="Societies" value={groups.length} sub="You belong to" />
        </div>

        <section className="w-full min-w-0 overflow-hidden bg-white rounded-[2rem] p-4 sm:p-6 shadow-soft border border-bloom-brown/5" aria-labelledby="trend-title">
          <div className="flex min-w-0 flex-wrap justify-between items-start gap-3">
            <div className="min-w-0"><h2 id="trend-title" className="font-bold text-bloom-brown-dark">Contribution trend</h2><p className="text-xs text-bloom-brown/60 mt-1">Monthly contributions</p></div>
            <label className="ml-auto flex shrink-0 items-center gap-2 text-xs font-semibold text-bloom-brown">
              <CalendarDays size={15} aria-hidden="true" />
              <span className="sr-only">Trend period</span>
              <select value={period} onChange={(e) => setPeriod(Number(e.target.value))} className="bg-bloom-cream rounded-lg px-2 py-2 outline-none focus:ring-2 focus:ring-bloom-brown/30">
                <option value={3}>3 months</option><option value={6}>6 months</option><option value={12}>12 months</option>
              </select>
            </label>
          </div>
          {payments.length === 0 ? <p className="text-sm text-bloom-brown/65 py-8 text-center">Your contribution trend will appear after your first payment.</p> : (
            <div className="mt-6 grid w-full min-w-0 gap-1 sm:gap-2 h-36" style={{ gridTemplateColumns: `repeat(${periods.length}, minmax(0, 1fr))` }} role="img" aria-label={`${period} month contribution chart`}>
              {periods.map((item) => <button type="button" key={item.key} onClick={() => setSelectedPeriodKey(item.key)} aria-label={`${item.label}: ${money(item.total)}`} aria-pressed={selectedPeriod?.key === item.key} className="min-w-0 h-full flex flex-col justify-end items-center gap-2 overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-bloom-brown rounded-lg" title={`${item.label}: ${money(item.total)}`}>
                <div className="w-full rounded-t-lg bg-bloom-brown transition-colors" style={{ height: `${Math.max(item.total ? item.total / maxMonthlyTotal * 100 : 0, 3)}%`, opacity: item.total ? 1 : .15, backgroundColor: selectedPeriod?.key === item.key ? '#8D6E63' : undefined }} />
                <span className="text-[10px] text-bloom-brown/70">{item.label}</span>
              </button>)}
            </div>
          )}
          {payments.length > 0 && selectedPeriod && <p aria-live="polite" className="mt-3 text-sm font-semibold text-bloom-brown-dark text-center">{selectedPeriod.label}: {money(selectedPeriod.total)} contributed</p>}
          <p className="text-xs text-bloom-brown/60 mt-4 border-t border-bloom-brown/10 pt-4">
            {growth === null ? 'Month-over-month change will appear after contributions in two consecutive months.' : `${growth >= 0 ? 'Up' : 'Down'} ${Math.abs(growth).toFixed(1)}% in contributions vs. last month.`}
          </p>
        </section>

        <section className="bg-white rounded-[2rem] p-6 shadow-soft border border-bloom-brown/5" aria-labelledby="distribution-title">
          <h2 id="distribution-title" className="text-sm font-bold text-bloom-brown-dark uppercase tracking-widest mb-2">Savings by society</h2>
          <p className="text-xs text-bloom-brown/60 mb-5">Share of your total contributions</p>
          {segments.length ? <>
            <div className="flex flex-wrap gap-x-4 gap-y-2 mb-5">
              {segments.map((group) => <button type="button" key={group._id} onClick={() => navigate('/dashboard', { state: { selectedGroupId: group._id } })} className="flex items-center gap-2 rounded-lg text-left text-xs text-bloom-brown-dark hover:text-bloom-brown focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bloom-brown">
                <span className="w-2.5 h-2.5 shrink-0 rounded-full" style={{ backgroundColor: group.color }} />{group.name}
              </button>)}
            </div>
            <div className="space-y-2">{segments.map((group) => <button type="button" key={group._id} onClick={() => navigate('/dashboard', { state: { selectedGroupId: group._id } })} aria-label={`Open ${group.name}, ${money(group.balance)} saved`} className="group w-full rounded-xl p-3 text-left transition-colors hover:bg-bloom-cream/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bloom-brown">
              <div className="mb-2 flex justify-between gap-3 text-sm"><span className="font-semibold text-bloom-brown-dark group-hover:text-bloom-brown">{group.name}</span><span className="text-right text-bloom-brown">{money(group.balance)} · {group.percent.toFixed(1)}%</span></div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-bloom-sand/50"><div className="h-full rounded-full" style={{ width: `${group.percent}%`, backgroundColor: group.color }} /></div>
            </button>)}</div>
          </> : <p className="text-sm text-bloom-brown/65 py-5">Create a society to start tracking your savings.</p>}
        </section>
      </main>
    </div>
  );
};

const InsightCard = ({ icon, label, value, sub }) => <div className="bg-white p-5 rounded-[2rem] shadow-soft border border-bloom-brown/5 min-w-0">
  <div className="mb-3">{icon}</div><p className="text-[10px] font-bold text-bloom-brown/60 uppercase tracking-widest">{label}</p>
  <p className="text-lg font-bold text-bloom-brown-dark truncate">{value}</p><p className="text-[10px] text-bloom-brown/60 mt-1">{sub}</p>
</div>;

export default Stats;
