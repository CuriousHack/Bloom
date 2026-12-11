import React, { useState } from 'react';
import { Lock, Mail, User, Eye, EyeOff } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api from '../api/axios';

const getPasswordRules = (password) => ({
  length: password.length >= 8,
  uppercase: /[A-Z]/.test(password),
  number: /\d/.test(password),
  special: /[^A-Za-z0-9\s]/.test(password)
});

const Register = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({ 
    fullName: '', 
    email: '', 
    password: '',
    confirmPassword: '' 
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const passwordRules = getPasswordRules(formData.password);
  const passwordIsValid = Object.values(passwordRules).every(Boolean);
  const passwordsMatch = !formData.confirmPassword || formData.password === formData.confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!passwordsMatch || !passwordIsValid) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/auth/register', {
        fullName: formData.fullName,
        email: formData.email,
        password: formData.password
      });
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      toast.success(`Welcome to Bloom, ${res.data.user.fullName}! 🌱`);
      const returnTo = location.state?.from;
      navigate(returnTo ? `${returnTo.pathname}${returnTo.search || ''}${returnTo.hash || ''}` : '/dashboard', { replace: true });
    } catch (err) {
      const message = err.response?.data?.message || 'Registration failed. Try again.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100svh] bg-bloom-cream flex flex-col items-center justify-center px-6 py-8 sm:py-10">
      

      {/* Header */}
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-bold text-bloom-brown-dark tracking-tight">Join Bloom</h1>
        <p className="text-bloom-brown/60 mt-1 font-medium">Start tracking your contributions</p>
      </div>

      {/* Registration Card */}
      <div className="w-full max-w-md bg-bloom-sand/40 backdrop-blur-md p-8 rounded-[2.5rem] border border-bloom-brown/5 shadow-soft">
        <form onSubmit={handleSubmit} className="space-y-5">
          
          {/* Full Name */}
          <div className="space-y-1">
            <label htmlFor="register-name" className="text-xs font-bold tracking-wider text-bloom-brown-dark ml-1">Full name</label>
            <div className="relative">
              <User className="absolute left-4 top-1/2 -translate-y-1/2 text-bloom-brown/40" size={18} />
              <input 
                id="register-name"
                type="text" 
                autoComplete="name"
                value={formData.fullName}
                placeholder="John Doe"
                className="w-full bg-white py-4 pl-12 pr-4 rounded-2xl shadow-sm focus:ring-2 focus:ring-bloom-brown/20 outline-none transition-all"
                onChange={(e) => setFormData({...formData, fullName: e.target.value})}
                required
              />
            </div>
          </div>

          {/* Email */}
          <div className="space-y-1">
            <label htmlFor="register-email" className="text-xs font-bold tracking-wider text-bloom-brown-dark ml-1">Email address</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-bloom-brown/40" size={18} />
              <input 
                id="register-email"
                type="email" 
                autoComplete="email"
                value={formData.email}
                placeholder="name@email.com"
                className="w-full bg-white py-4 pl-12 pr-4 rounded-2xl shadow-sm focus:ring-2 focus:ring-bloom-brown/20 outline-none transition-all"
                onChange={(e) => setFormData({...formData, email: e.target.value})}
                required
              />
            </div>
          </div>

          {/* Password */}
          <div className="space-y-1">
            <label htmlFor="register-password" className="text-xs font-bold tracking-wider text-bloom-brown-dark ml-1">Create password</label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-bloom-brown/40" size={18} />
              <input 
                id="register-password"
                type={showPassword ? "text" : "password"} 
                autoComplete="new-password"
                value={formData.password}
                placeholder="••••••••"
                className="w-full bg-white py-4 pl-12 pr-12 rounded-2xl shadow-sm focus:ring-2 focus:ring-bloom-brown/20 outline-none transition-all"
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
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          <PasswordRequirements rules={passwordRules} />

          {/* Confirm Password */}
          <div className="space-y-1">
            <label htmlFor="confirm-password" className="text-xs font-bold tracking-wider text-bloom-brown-dark ml-1">Confirm password</label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-bloom-brown/40" size={18} />
              <input 
                id="confirm-password"
                type={showPassword ? "text" : "password"} 
                autoComplete="new-password"
                value={formData.confirmPassword}
                aria-invalid={!passwordsMatch}
                aria-describedby={!passwordsMatch ? 'password-match-error' : undefined}
                placeholder="••••••••"
                className="w-full bg-white py-4 pl-12 pr-4 rounded-2xl shadow-sm focus:ring-2 focus:ring-bloom-brown/20 outline-none transition-all"
                onChange={(e) => setFormData({...formData, confirmPassword: e.target.value})}
                required
              />
            </div>
          </div>

          {!passwordsMatch && <p id="password-match-error" role="alert" className="text-sm text-red-800 font-medium">Passwords don’t match yet.</p>}

          {error && (
              <div role="alert" className="bg-red-50 text-red-800 text-sm p-3 rounded-xl border border-red-200 mb-4 text-center font-semibold">
                {error}
              </div>
            )}

          {/* Action Button */}
          <button 
            type="submit"
            disabled={loading || !passwordsMatch || !passwordIsValid}
            className="w-full bg-bloom-brown hover:bg-bloom-brown-dark text-white py-4 rounded-2xl font-bold shadow-lg shadow-bloom-brown/20 active:scale-[0.98] transition-all mt-4 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? 'Creating account…' : 'Create Account'}
          </button>
        </form>

        <div className="mt-8 text-center">
          <p className="text-bloom-brown/60 text-sm">
            Already have an account? <button type="button" onClick={() => navigate('/')} className="text-bloom-brown font-bold hover:underline">Sign In</button>
          </p>
        </div>
      </div>
    </div>
  );
};

const PasswordRequirements = ({ rules }) => (
  <ul aria-label="Password requirements" className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-bloom-brown/70">
    {[
      ['length', '8 or more characters'],
      ['uppercase', '1 uppercase letter'],
      ['number', '1 number'],
      ['special', '1 special character']
    ].map(([key, label]) => <li key={key} className={rules[key] ? 'text-green-800 font-semibold' : ''}>
      <span aria-hidden="true">{rules[key] ? '✓' : '•'}</span> {label}
    </li>)}
  </ul>
);

export default Register;
