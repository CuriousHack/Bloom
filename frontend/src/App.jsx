import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import toast from 'react-hot-toast';

// Pages
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import GroupCategory from './pages/GroupCategory';
import Profile from './pages/Profile';
import Transactions from './pages/Transactions';
import Stats from './pages/Stats';
import JoinGroup from './pages/JoinGroup';

// Components
import UpdatePrompt from './components/UpdatePrompt';
import ProtectedRoute from './components/ProtectedRoute';
import api from './api/axios';

function App() {
  useEffect(() => {
    api.get('/health').catch(() => {
      // The API may still be waking up; the first user action can retry it.
    });
  }, []);

  return (
    <Router>
      <SessionExpiryHandler />
      {/* GLOBAL UI ELEMENTS */}
      {/* Toaster is positioned to avoid the notch/punch hole */}
      <Toaster 
        position="top-center"
        containerStyle={{
          top: 'calc(env(safe-area-inset-top) + 8px)',
        }}
        toastOptions={{
          duration: 3000,
          style: {
            background: '#3E2723', // bloom-brown-dark
            color: '#FDFDF5',      // bloom-cream
            borderRadius: '1.5rem',
            fontSize: '14px',
            fontWeight: '600',
            border: '1px solid rgba(255,255,255,0.1)'
          },
        }} 
      />
      
      {/* PWA Update Notification */}
      <UpdatePrompt />

      {/* ROUTING ENGINE */}
      <div className="min-h-screen bg-bloom-cream font-sans selection:bg-bloom-brown selection:text-white">
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Protected Private Routes */}
          <Route path="/dashboard" element={ <ProtectedRoute><Dashboard /></ProtectedRoute>}/>
          <Route path="/groups/:category" element={<ProtectedRoute><GroupCategory /></ProtectedRoute>} />
          
          <Route 
            path="/profile" 
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            } 
          />
          <Route path="/transactions/:groupId" element={<ProtectedRoute><Transactions /></ProtectedRoute>} />
          <Route path="/join" element={<ProtectedRoute><JoinGroup /></ProtectedRoute>} />
          <Route path="/join/:code" element={<ProtectedRoute><JoinGroup /></ProtectedRoute>} />

          <Route 
            path="/stats" 
            element={<ProtectedRoute><Stats /></ProtectedRoute>} 
          />

          {/* Fallback: Redirect any unknown path to login or dashboard */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </Router>
  );
}

function SessionExpiryHandler() {
  const navigate = useNavigate();

  useEffect(() => {
    const handleSessionExpired = () => {
      toast.error('Your session expired. Please sign in again.');
      navigate('/', { replace: true });
    };
    window.addEventListener('bloom:session-expired', handleSessionExpired);
    return () => window.removeEventListener('bloom:session-expired', handleSessionExpired);
  }, [navigate]);

  return null;
}

export default App;
