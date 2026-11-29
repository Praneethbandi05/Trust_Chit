import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { loginUser, registerUser } from '../utils/api';
import toast from 'react-hot-toast';
import { Coins, User, Lock, Phone, MapPin, Upload, ArrowRight, CheckCircle } from 'lucide-react';

export default function Login() {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [regForm, setRegForm] = useState({
    name: '',
    mobile: '',
    username: '',
    password: '',
    address: '',
  });
  const [profilePic, setProfilePic] = useState(null);
  const [picPreview, setPicPreview] = useState(null);
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();

  const handlePicChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Profile picture must be under 5 MB');
      return;
    }
    setProfilePic(file);
    setPicPreview(URL.createObjectURL(file));
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!loginForm.username.trim() || !loginForm.password) {
      return toast.error('Enter your username and password');
    }
    setLoading(true);
    try {
      const res = await loginUser(loginForm.username.trim(), loginForm.password);
      await login(res.data.access_token, res.data);
      toast.success(`Welcome back, ${res.data.name}!`);
      navigate(res.data.is_admin ? '/admin' : '/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Invalid username or password');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!profilePic) {
      return toast.error('Please upload your profile picture');
    }
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('name', regForm.name.trim());
      fd.append('mobile', regForm.mobile.trim());
      fd.append('username', regForm.username.trim());
      fd.append('password', regForm.password);
      fd.append('address', regForm.address.trim());
      fd.append('profile_pic', profilePic);

      const res = await registerUser(fd);
      await login(res.data.access_token, res.data);
      toast.success('Registration complete! Welcome to ChitFund Digital.');
      navigate('/dashboard');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'var(--canvas)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem 1rem',
      }}
    >
      <div
        className="animate-slide-up"
        style={{
          width: '100%',
          maxWidth: mode === 'register' ? 980 : 880,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))',
          background: 'var(--surface)',
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 14px 36px -14px rgba(24, 26, 24, 0.14)',
          border: '1px solid var(--border)',
        }}
      >
        {/* Left Brand Showcase */}
        <div
          style={{
            background: '#141413',
            color: '#FFFFFF',
            padding: '2.5rem 2.25rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 28,
          }}
        >
          <div>
            <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: 11, textDecoration: 'none', marginBottom: 28 }}>
              <div
                style={{
                  background: '#D4A145',
                  borderRadius: 10,
                  width: 38,
                  height: 38,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Coins size={20} color="#141413" />
              </div>
              <span style={{ fontWeight: 800, fontSize: '1.18rem', color: '#FFFFFF' }}>
                ChitFund <span style={{ color: '#E2B764' }}>Digital</span>
              </span>
            </Link>

            <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.2, marginBottom: 14 }}>
              Transparent Chit Pools, <span style={{ color: '#E2B764' }}>Leader Verified</span>
            </h1>
            <p style={{ color: '#C8C6BF', fontSize: '0.92rem', lineHeight: 1.65, marginBottom: 26 }}>
              Join verified community chit groups near you with live reverse auctions, digital passbooks, and instant UPI receipts.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              { title: 'One-Time KYC Vault', sub: 'Aadhaar, PAN & Photo' },
              { title: 'Live Reverse Auctions', sub: 'Real-time bid yield estimator' },
              { title: 'Direct UPI & Passbook', sub: 'Automated dues & receipts' },
            ].map((item) => (
              <div
                key={item.title}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(212, 161, 69, 0.24)',
                }}
              >
                <CheckCircle size={17} color="#E2B764" style={{ flexShrink: 0 }} />
                <div>
                  <p style={{ fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF' }}>{item.title}</p>
                  <p style={{ fontSize: '0.74rem', color: '#939089' }}>{item.sub}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right Form Panel */}
        <div style={{ padding: '2.5rem 2.25rem', background: 'var(--surface)' }}>
          {/* Mode Tabs */}
          <div className="tab-rail" style={{ width: '100%', marginBottom: 24 }}>
            {[
              { id: 'login', label: 'Sign In' },
              { id: 'register', label: 'Create Account' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`tab-pill ${mode === tab.id ? 'active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {mode === 'login' ? (
            <form onSubmit={handleLogin}>
              <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.35rem', marginBottom: 4 }}>
                Welcome Back
              </h2>
              <p style={{ color: '#646273', fontSize: '0.86rem', marginBottom: 22 }}>
                Sign in with your username and password
              </p>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '0.84rem', marginBottom: 6 }}>Username</label>
                <div style={{ position: 'relative' }}>
                  <User size={16} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: '#8A8899' }} />
                  <input
                    className="input-field"
                    style={{ paddingLeft: 40 }}
                    type="text"
                    placeholder="Enter username"
                    value={loginForm.username}
                    onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div style={{ marginBottom: 22 }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '0.84rem', marginBottom: 6 }}>Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: '#8A8899' }} />
                  <input
                    className="input-field"
                    style={{ paddingLeft: 40 }}
                    type="password"
                    placeholder="Enter password"
                    value={loginForm.password}
                    onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                    required
                  />
                </div>
              </div>

              <button type="submit" className="btn-primary" disabled={loading} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                {loading ? 'Signing in...' : <>Sign In <ArrowRight size={16} /></>}
              </button>

              <p style={{ textAlign: 'center', marginTop: 18, fontSize: '0.82rem', color: '#646273' }}>
                New here?{' '}
                <button
                  type="button"
                  onClick={() => setMode('register')}
                  style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 700, cursor: 'pointer' }}
                >
                  Create an account
                </button>
              </p>
            </form>
          ) : (
            <form onSubmit={handleRegister}>
              <h2 style={{ fontFamily: 'Outfit, sans-serif', fontWeight: 700, fontSize: '1.35rem', marginBottom: 4 }}>
                Create Your Account
              </h2>
              <p style={{ color: '#646273', fontSize: '0.84rem', marginBottom: 16 }}>
                Complete your profile to discover local chit groups
              </p>

              {/* Profile Pic Upload */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16, background: '#FAF8F4', padding: '12px 14px', borderRadius: 14, border: '1px solid #E7E2D8' }}>
                <div
                  style={{
                    width: 58,
                    height: 58,
                    borderRadius: '50%',
                    background: '#E7E2D8',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '2px solid var(--accent)',
                    flexShrink: 0,
                  }}
                >
                  {picPreview ? (
                    <img src={picPreview} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <User size={24} color="#646273" />
                  )}
                </div>
                <div style={{ flex: 1 }}>
                  <p style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: 2 }}>Profile Photo (Required for KYC)</p>
                  <p style={{ fontSize: '0.74rem', color: '#646273', marginBottom: 6 }}>Saved securely to your Profile Vault</p>
                  <label
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      background: 'var(--accent-soft)',
                      color: 'var(--accent)',
                      padding: '5px 12px',
                      borderRadius: 8,
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <Upload size={13} /> {profilePic ? 'Change Photo' : 'Upload Profile Pic'}
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePicChange} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>Full Name</label>
                  <input
                    className="input-field"
                    type="text"
                    placeholder="e.g. Praneeth Kumar"
                    value={regForm.name}
                    onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>Mobile Number</label>
                  <div style={{ position: 'relative' }}>
                    <Phone size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#8A8899' }} />
                    <input
                      className="input-field"
                      style={{ paddingLeft: 34 }}
                      type="tel"
                      placeholder="9876543210"
                      value={regForm.mobile}
                      onChange={(e) => setRegForm({ ...regForm, mobile: e.target.value })}
                      required
                    />
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 12 }}>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>Username</label>
                  <input
                    className="input-field"
                    type="text"
                    placeholder="e.g. praneeth05"
                    value={regForm.username}
                    onChange={(e) => setRegForm({ ...regForm, username: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>Password</label>
                  <input
                    className="input-field"
                    type="password"
                    placeholder="Min 6 characters"
                    value={regForm.password}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                    minLength={6}
                    required
                  />
                </div>
              </div>

              <div style={{ marginBottom: 18 }}>
                <label style={{ display: 'block', fontWeight: 600, fontSize: '0.8rem', marginBottom: 4 }}>Address / City / Locality</label>
                <div style={{ position: 'relative' }}>
                  <MapPin size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: '#8A8899' }} />
                  <input
                    className="input-field"
                    style={{ paddingLeft: 34 }}
                    type="text"
                    placeholder="e.g. Madhapur, Hyderabad"
                    value={regForm.address}
                    onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                    required
                  />
                </div>
              </div>

              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? 'Creating Account...' : 'Register & Continue'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
