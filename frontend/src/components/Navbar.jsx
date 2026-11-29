import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Bell, Coins, LogOut, MapPin, Menu, Moon, Settings, Sun, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  getAdminPendingUsers,
  getAdminTickets,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../utils/api';
import { formatDateTime } from '../utils/formatters';
import { SecureAvatar } from './SecureMedia';
import ModalShell from './ui/ModalShell';

const ADMIN_NAV_LINKS = [
  { id: 'groups', label: 'Groups', matchTabs: ['groups'] },
  { id: 'users', label: 'Users', countKey: 'pending', matchTabs: ['users', 'pending', 'verified', 'rejected', 'all'] },
  { id: 'insights', label: 'Insights', matchTabs: ['insights', 'analytics', 'audit'] },
  { id: 'notices', label: 'Notices', matchTabs: ['notices'] },
  { id: 'disputes', label: 'Disputes', countKey: 'disputes', matchTabs: ['disputes'] },
];

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('chitfund_theme') || 'light');
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [adminCounts, setAdminCounts] = useState({ pending: 0, disputes: 0 });
  const bellRef = useRef(null);

  const isAdmin = Boolean(user?.is_admin);
  const onAdminRoute = location.pathname === '/admin';
  const currentTab = onAdminRoute ? (searchParams.get('tab') || 'groups') : '';

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    localStorage.setItem('chitfund_theme', next);
    document.documentElement.setAttribute('data-theme', next);
  };

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const res = await getNotifications();
      setNotifications(res.data?.notifications || []);
      setUnreadCount(res.data?.unread_count || 0);
    } catch {
      // ignore transient errors on background poll
    }
  }, [user]);

  const loadAdminBadges = useCallback(async () => {
    if (!user?.is_admin) return;
    try {
      const [pendRes, tktRes] = await Promise.all([
        getAdminPendingUsers('pending'),
        getAdminTickets(),
      ]);
      setAdminCounts({
        pending: (pendRes.data?.requests || []).length,
        disputes: (tktRes.data || []).filter((t) => t.status !== 'resolved').length,
      });
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadNotifications();
    loadAdminBadges();
    const interval = setInterval(() => {
      loadNotifications();
      loadAdminBadges();
    }, 20000);
    const onAdminRefresh = () => loadAdminBadges();
    window.addEventListener('admin-counts-refresh', onAdminRefresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener('admin-counts-refresh', onAdminRefresh);
    };
  }, [loadNotifications, loadAdminBadges]);

  useEffect(() => {
    const handleOutside = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const confirmAndLogout = () => {
    setConfirmLogout(false);
    setMobileOpen(false);
    logout();
    navigate('/login');
  };

  const handleNotificationClick = async (item) => {
    if (!item.is_read) {
      try {
        await markNotificationRead(item.id);
        loadNotifications();
      } catch {
        // ignore
      }
    }
    setNotifOpen(false);
    if (item.link) navigate(item.link);
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      loadNotifications();
    } catch {
      // ignore
    }
  };

  const handleAdminLink = (id) => {
    setMobileOpen(false);
    const defaultTab = id === 'users' ? 'pending' : id === 'insights' ? 'analytics' : id;
    navigate(`/admin?tab=${defaultTab}`);
  };

  const isActive = (path) => location.pathname === path;
  const homePath = isAdmin ? '/admin?tab=groups' : '/dashboard';

  return (
    <>
      <nav
        style={{
          background: 'var(--nav-bg)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderBottom: '1px solid var(--border)',
          position: 'sticky',
          top: 0,
          zIndex: 50,
        }}
      >
        <div
          style={{
            width: '100%',
            padding: '0 1.75rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            height: 60,
            gap: 16,
          }}
        >
          {/* Brand Logo */}
          <Link to={homePath} style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none', flexShrink: 0 }}>
            <div
              style={{
                background: 'var(--accent)',
                borderRadius: 9,
                width: 34,
                height: 34,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Coins size={17} color="var(--gold)" />
            </div>
            <span style={{ fontWeight: 800, fontSize: '1.08rem', color: 'var(--ink)', letterSpacing: '-0.025em' }}>
              ChitFund <span style={{ color: 'var(--gold)' }}>Digital</span>
            </span>
          </Link>

          {/* Desktop Admin Navigation Links */}
          {isAdmin && (
            <div className="nav-desktop-links" style={{ marginLeft: 12 }}>
              {ADMIN_NAV_LINKS.map((item) => {
                const active = item.matchTabs.includes(currentTab);
                const count = item.countKey ? adminCounts[item.countKey] : 0;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleAdminLink(item.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      borderBottom: active ? '2px solid var(--accent)' : '2px solid transparent',
                      padding: '18px 2px 16px',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      fontSize: '0.86rem',
                      fontWeight: active ? 700 : 500,
                      color: active ? 'var(--accent)' : 'var(--muted)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      transition: 'color 0.16s, border-color 0.16s',
                    }}
                  >
                    <span>{item.label}</span>
                    {count > 0 && (
                      <span
                        className="tabular"
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: active ? 'var(--accent)' : 'var(--ink)',
                        }}
                      >
                        ({count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Desktop Top-Right Utility Controls: Notification · Theme · Profile · Sign Out */}
          <div className="nav-desktop-actions">
            {/* Notifications */}
            <div ref={bellRef} style={{ position: 'relative' }}>
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                title="Notifications"
                style={{
                  position: 'relative',
                  background: 'var(--surface-soft)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  cursor: 'pointer',
                  color: 'var(--ink-soft)',
                  width: 38,
                  height: 38,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: -5,
                      right: -5,
                      background: '#E11D48',
                      color: '#FFFFFF',
                      borderRadius: '999px',
                      fontSize: '0.62rem',
                      fontWeight: 800,
                      padding: '1px 5px',
                      minWidth: 16,
                      textAlign: 'center',
                    }}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 46,
                    width: 340,
                    maxHeight: 400,
                    overflowY: 'auto',
                    background: 'var(--surface)',
                    borderRadius: 16,
                    boxShadow: '0 20px 40px -12px rgba(15, 23, 42, 0.28)',
                    border: '1px solid var(--border)',
                    zIndex: 90,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 15px', borderBottom: '1px solid var(--border)' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--ink)' }}>
                      Notifications ({unreadCount})
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        style={{ background: 'none', border: 'none', color: 'var(--accent)', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  {notifications.length === 0 ? (
                    <p style={{ padding: '1.75rem', textAlign: 'center', fontSize: '0.82rem', color: 'var(--muted)' }}>
                      No notifications
                    </p>
                  ) : (
                    notifications.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNotificationClick(item)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          background: item.is_read ? 'var(--surface)' : 'var(--surface-soft)',
                          border: 'none',
                          borderBottom: '1px solid var(--border)',
                          padding: '10px 15px',
                          cursor: 'pointer',
                        }}
                      >
                        <p style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--ink)' }}>{item.title}</p>
                        <p style={{ fontSize: '0.76rem', color: 'var(--ink-soft)', marginTop: 2 }}>{item.message}</p>
                        <p style={{ fontSize: '0.68rem', color: 'var(--muted)', marginTop: 4 }}>{formatDateTime(item.created_at)}</p>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Light / Dark Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              aria-label="Toggle theme"
              style={{
                background: 'var(--surface-soft)',
                border: '1px solid var(--border)',
                borderRadius: 10,
                cursor: 'pointer',
                color: theme === 'dark' ? '#FBBF24' : '#334155',
                width: 38,
                height: 38,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {/* Profile Chip */}
            <Link
              to="/profile"
              title="Profile Settings"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                textDecoration: 'none',
                height: 38,
                padding: '0 11px 0 5px',
                borderRadius: 10,
                background: isActive('/profile') || isActive('/verify-documents') ? 'var(--accent-soft)' : 'var(--surface-soft)',
                border: isActive('/profile') || isActive('/verify-documents') ? '1px solid var(--accent-border)' : '1px solid var(--border)',
              }}
            >
              <SecureAvatar userId={user?.id} name={user?.name} size={28} />
              <div style={{ lineHeight: 1.15 }}>
                <p style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ink)' }}>{user?.name}</p>
                {user?.address && (
                  <p style={{ fontSize: '0.66rem', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: 2 }}>
                    <MapPin size={9} color="var(--accent)" /> {user.address}
                  </p>
                )}
              </div>
              <Settings size={13} color="var(--muted)" />
            </Link>

            {/* Sign Out Button */}
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              style={{
                background: 'var(--surface-soft)',
                border: '1px solid var(--border)',
                borderRadius: 10,
                cursor: 'pointer',
                color: 'var(--ink-soft)',
                width: 38,
                height: 38,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              title="Sign Out"
            >
              <LogOut size={15} />
            </button>
          </div>

          {/* Mobile Controls (< 768px only) */}
          <div className="nav-mobile-bar">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              style={{
                background: 'var(--surface-soft)',
                border: '1px solid var(--border)',
                borderRadius: 9,
                cursor: 'pointer',
                color: theme === 'dark' ? '#FBBF24' : 'var(--ink)',
                width: 36,
                height: 36,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              style={{
                background: 'var(--surface-soft)',
                border: '1px solid var(--border)',
                borderRadius: 9,
                cursor: 'pointer',
                color: 'var(--ink)',
                width: 36,
                height: 36,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {mobileOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div
            className="nav-mobile-drawer"
            style={{ background: 'var(--surface)', borderTop: '1px solid var(--border)', padding: '0.75rem 1.35rem 1rem' }}
          >
            {isAdmin &&
              ADMIN_NAV_LINKS.map((item) => {
                const active = item.matchTabs.includes(currentTab);
                const count = item.countKey ? adminCounts[item.countKey] : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleAdminLink(item.id)}
                    style={{
                      display: 'block',
                      width: '100%',
                      textAlign: 'left',
                      padding: '10px 0',
                      background: 'none',
                      border: 'none',
                      borderBottom: '1px solid var(--border)',
                      fontSize: '0.94rem',
                      fontWeight: active ? 700 : 500,
                      color: active ? 'var(--accent)' : 'var(--ink-soft)',
                      cursor: 'pointer',
                    }}
                  >
                    {item.label} {count > 0 ? `(${count})` : ''}
                  </button>
                );
              })}

            <Link
              to="/profile"
              onClick={() => setMobileOpen(false)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                padding: '11px 0',
                textDecoration: 'none',
                fontSize: '0.94rem',
                fontWeight: 600,
                color: isActive('/profile') ? 'var(--accent)' : 'var(--ink-soft)',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <Settings size={16} /> Profile & Settings
            </Link>
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                padding: '11px 0',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: '#E11D48',
                fontWeight: 600,
                fontSize: '0.94rem',
                width: '100%',
              }}
            >
              <LogOut size={16} /> Logout
            </button>
          </div>
        )}
      </nav>

      {/* Sign Out Verification Modal */}
      {confirmLogout && (
        <ModalShell onClose={() => setConfirmLogout(false)} maxWidth={380} zIndex={200}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: '#FFF1F2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#E11D48' }}>
              <LogOut size={18} />
            </div>
            <h2 style={{ fontWeight: 700, fontSize: '1.12rem' }}>Confirm Sign Out</h2>
          </div>
          <p style={{ fontSize: '0.88rem', color: 'var(--muted)', marginBottom: 18 }}>
            Sign out of your account?
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => setConfirmLogout(false)}
              className="btn-secondary"
              style={{ padding: '8px 18px' }}
            >
              No
            </button>
            <button
              type="button"
              onClick={confirmAndLogout}
              className="btn-danger"
              style={{ padding: '8px 18px' }}
            >
              Yes
            </button>
          </div>
        </ModalShell>
      )}
    </>
  );
}
