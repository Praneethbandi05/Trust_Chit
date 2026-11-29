import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';

import { AuthProvider, useAuth } from './context/AuthContext';
import LoadingSpinner from './components/ui/LoadingSpinner';
import AdminPanel from './pages/AdminPanel';
import AuctionRoom from './pages/AuctionRoom';
import Dashboard from './pages/Dashboard';
import GroupPage from './pages/GroupPage';
import LeaderDashboard from './pages/LeaderDashboard';
import Login from './pages/Login';
import Passbook from './pages/Passbook';
import PaymentPage from './pages/PaymentPage';
import SupportPage from './pages/SupportPage';
import VerifyDocuments from './pages/VerifyDocuments';

function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner fullScreen label="Loading..." />;
  return user ? children : <Navigate to="/login" replace />;
}

function MemberOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner fullScreen label="Loading..." />;
  if (!user) return <Navigate to="/login" replace />;
  return user.is_admin ? <Navigate to="/admin" replace /> : children;
}

function PublicLoginRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner fullScreen label="Loading..." />;
  if (!user) return children;
  return <Navigate to={user.is_admin ? '/admin' : '/dashboard'} replace />;
}

function AdminRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner fullScreen label="Loading..." />;
  if (!user) return <Navigate to="/login" replace />;
  return user.is_admin ? children : <Navigate to="/dashboard" replace />;
}

export default function App() {
  useEffect(() => {
    const saved = localStorage.getItem('chitfund_theme') || 'light';
    document.documentElement.setAttribute('data-theme', saved);
  }, []);

  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster
          position="bottom-right"
          toastOptions={{
            style: {
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              borderRadius: '12px',
              fontSize: '13.5px',
              background: '#133B5C',
              color: '#F4F6F9',
              border: '1px solid #1E4E75',
            },
          }}
        />
        <Routes>
          <Route path="/" element={<PublicLoginRoute><Login /></PublicLoginRoute>} />
          <Route path="/login" element={<PublicLoginRoute><Login /></PublicLoginRoute>} />
          <Route path="/dashboard" element={<MemberOnlyRoute><Dashboard /></MemberOnlyRoute>} />
          <Route path="/profile" element={<PrivateRoute><VerifyDocuments /></PrivateRoute>} />
          <Route path="/verify-documents" element={<PrivateRoute><VerifyDocuments /></PrivateRoute>} />
          <Route path="/admin" element={<AdminRoute><AdminPanel /></AdminRoute>} />
          <Route path="/group/:id" element={<MemberOnlyRoute><GroupPage /></MemberOnlyRoute>} />
          <Route path="/group/:id/leader" element={<MemberOnlyRoute><LeaderDashboard /></MemberOnlyRoute>} />
          <Route path="/auction/:groupId" element={<MemberOnlyRoute><AuctionRoom /></MemberOnlyRoute>} />
          <Route path="/payment/:groupId" element={<MemberOnlyRoute><PaymentPage /></MemberOnlyRoute>} />
          <Route path="/passbook" element={<MemberOnlyRoute><Passbook /></MemberOnlyRoute>} />
          <Route path="/support" element={<MemberOnlyRoute><SupportPage /></MemberOnlyRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
