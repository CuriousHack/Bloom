import React, { useState } from 'react';
import { Lock, Mail, Eye, EyeOff } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import toast from 'react-hot-toast';

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');


  const handleSubmit = async (e) => {
  e.preventDefault();
  setLoading(true);
  setError('');
  try {
    const res = await api.post('/auth/login', formData);
    toast.success(`Welcome back, ${res.data.user.fullName}!`); // Friendly toast
    localStorage.setItem('token', res.data.token);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    const returnTo = location.state?.from;
    navigate(returnTo ? `${returnTo.pathname}${returnTo.search || ''}${returnTo.hash || ''}` : '/dashboard', { replace: true });
  } catch (err) {
    const message = err.response?.data?.message || "Login failed";
    setError(message);
    toast.error(message);
  } finally {
    setLoading(false);
  }
};
  return (
    <div className="min-h-[100svh] bg-bloom-cream flex flex-col items-center justify-center px-6 py-8 sm:py-12">
      {/* Logo Section */}
      <div className="mb-10 text-center">
        <div className="w-20 h-20 bg-bloom-brown rounded-3xl mx-auto flex items-center justify-center shadow-lg mb-4">
          <span className="text-bloom-cream text-4xl font-serif italic font-bold">B</span>
        </div>
        <h1 className="text-3xl font-bold text-bloom-brown-dark tracking-tight">Welcome Back</h1>
        <p className="text-bloom-brown/60 mt-1 font-medium">Secure access to Bloom</p>
      </div>

      {/* Login Card */}
      <div className="w-full max-w-md bg-bloom-sand/50 backdrop-blur-sm p-8 rounded-[2.5rem] border border-bloom-brown/5 shadow-soft">
        <form onSubmit={handleSubmit} className="space-y-6" noValidate={false}>
          
          {/* Email Input */}
          <div className="space-y-2">
            <label htmlFor="login-email" className="text-sm font-bold text-bloom-brown-dark ml-1">Email address</label>
            <div className="relative group">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-bloom-brown/40 group-focus-within:text-bloom-brown transition-colors" size={20} />
              <input 
                id="login-email"
                type="email" 
                autoComplete="email"
                value={formData.email}
                placeholder="name@email.com"
                className="w-full bg-white border-none py-4 pl-12 pr-4 rounded-2xl shadow-sm focus:ring-2 focus:ring-bloom-brown/20 outline-none transition-all placeholder:text-bloom-brown/30"
                onChange={(e) => setFormData({...formData, email: e.target.value})}
                required
              />
            </div>
          </div>

          {/* Password Input */}
          <div className="space-y-2">
            <label htmlFor="login-password" className="text-sm font-bold text-bloom-brown-dark ml-1">Password</label>
            <div className="relative group">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-bloom-brown/40 group-focus-within:text-bloom-brown transition-colors" size={20} />
              <input 
                id="login-password"
                type={showPassword ? "text" : "password"} 
                autoComplete="current-password"
                value={formData.password}
                placeholder="••••••••"
                className="w-full bg-white border-none py-4 pl-12 pr-12 rounded-2xl shadow-sm focus:ring-2 focus:ring-bloom-brown/20 outline-none transition-all placeholder:text-bloom-brown/30"
                onChange={(e) => setFormData({...formData, password: e.target.value})}
                required
              />
              <button 
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-11 min-h-11 flex items-center justify-center rounded-xl text-bloom-brown/60 hover:text-bloom-brown focus-visible:outline focus-visible:outline-2 focus-visible:outline-bloom-brown"
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          {error && (
              <div role="alert" className="bg-red-50 text-red-800 text-sm p-3 rounded-xl border border-red-200 mb-4 text-center font-semibold">
                {error}
              </div>
            )}

          {/* Action Button */}
          <button 
            type="submit"
            disabled={loading}
            className="w-full bg-bloom-brown hover:bg-bloom-brown-dark text-white py-4 rounded-2xl font-bold shadow-lg shadow-bloom-brown/20 active:scale-[0.98] transition-all mt-4 disabled:opacity-70 disabled:cursor-wait"
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <div className="mt-8 text-center">
          <p className="text-bloom-brown/60 text-sm">
            New to Bloom? <button type="button" onClick={() => navigate('/register')} 
            className="text-bloom-brown font-bold hover:underline">Register</button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
