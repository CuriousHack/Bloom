import React, { useState } from 'react';
import { Wallet, X, Banknote, Calendar as CalIcon } from 'lucide-react';
import api from '../api/axios';
import toast from 'react-hot-toast';

const AddPaymentModal = ({ isOpen, onClose, selectedGroup, onPaymentSuccess }) => {
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!amount || amount <= 0) return toast.error("Enter a valid amount");

    setIsSubmitting(true);
    const loadingToast = toast.loading("Recording your contribution...");

    try {
      const res = await api.post('/contributions', {
        cooperativeId: selectedGroup._id,
        amount: Number(amount),
        description: description || `Monthly contribution to ${selectedGroup.name}`,
        date: date || new Date().toISOString()
      });

      toast.success(res.data.approvalStatus === 'pending' ? 'Contribution submitted for admin approval.' : 'Payment recorded! 💰', { id: loadingToast });
      
      // Trigger refresh in the parent Dashboard
      onPaymentSuccess(res.data); 
      
      // Reset and close
      setAmount("");
      setDescription("");
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || "Payment failed", { id: loadingToast });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-bloom-brown-dark/60 backdrop-blur-sm animate-in fade-in duration-300"
        onClick={onClose}
      />
      
      {/* Slide-up Sheet */}
      <div className="relative bg-white w-full max-w-lg rounded-t-[3.5rem] p-10 pb-[calc(env(safe-area-inset-bottom)+2rem)] animate-in slide-in-from-bottom duration-500 shadow-2xl">
        <div className="w-12 h-1.5 bg-bloom-sand/50 rounded-full mx-auto mb-8" />
        
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 bg-green-100 rounded-xl text-green-700">
            <Wallet size={20} />
          </div>
          <h3 className="text-2xl font-bold text-bloom-brown-dark">Add Payment</h3>
        </div>
        
        <p className="text-sm text-bloom-brown/65 mb-6 font-medium">
          Contributing to <span className="text-bloom-brown font-bold">{selectedGroup?.name}</span>
        </p>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Amount Input */}
          <label className="block text-xs font-bold text-bloom-brown/70 mb-2">Amount</label>
          <div className="bg-bloom-cream/50 px-4 py-5 rounded-2xl border border-bloom-brown/15 focus-within:border-bloom-brown/50 flex items-center gap-3">
            <span className="text-xl font-bold text-bloom-brown/60" aria-hidden="true">₦</span>
            <input 
              type="number"
              required
              min="0.01"
              step="0.01"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="bg-transparent w-full outline-none text-bloom-brown-dark font-semibold text-xl placeholder:text-bloom-brown/45"
              placeholder="0.00"
              aria-label="Payment amount in naira"
              disabled={isSubmitting}
            />
          </div>

        {/* Date input  */}
          <label className="block text-xs font-bold text-bloom-brown/70 mb-2">Payment date</label>
          <div className="bg-bloom-cream/20 p-4 rounded-2xl border border-bloom-brown/15 flex items-center gap-3">
            <CalIcon size={18} className="text-bloom-brown/30" />
            <input 
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="bg-transparent w-full outline-none text-bloom-brown-dark font-semibold text-sm"
              disabled={isSubmitting}
            />
          </div>

          {/* Description Input */}
          <div className="bg-bloom-cream/20 p-4 rounded-2xl border border-bloom-brown/15 flex items-center gap-3 focus-within:border-bloom-brown/50">
            <Banknote size={18} className="text-bloom-brown/30" />
            <input 
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="bg-transparent w-full outline-none text-bloom-brown-dark font-bold text-sm"
              placeholder="Optional note"
              disabled={isSubmitting}
            />
          </div>
          
          <button 
            type="submit" 
            disabled={isSubmitting || !amount}
            className="w-full bg-bloom-brown text-white py-5 rounded-[2rem] font-bold shadow-xl active:scale-95 disabled:bg-bloom-brown/25 disabled:shadow-none transition-all mt-4"
          >
            {isSubmitting ? "Processing..." : "Confirm Payment"}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AddPaymentModal;
