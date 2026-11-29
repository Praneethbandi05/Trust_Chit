import axios from 'axios';

const API_BASE =
  process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:8000');

const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isLoginRequest = error.config?.url?.includes('/api/auth/login');
    const detail = error.response?.data?.detail || '';
    const isAccountHeld =
      error.response?.status === 403 &&
      (detail.includes('Account temporarily on hold') || detail.includes('Account permanently held'));
    if ((error.response?.status === 401 || isAccountHeld) && !isLoginRequest) {
      localStorage.clear();
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default api;

/** Fetch an authenticated image/PDF endpoint and return an object URL for rendering. */
export async function fetchProtectedBlobUrl(path) {
  const res = await api.get(path, { responseType: 'blob' });
  return {
    url: URL.createObjectURL(res.data),
    mime: res.data.type || 'application/octet-stream',
  };
}

// ── Auth ──────────────────────────────────────────────────────────────────────

export const loginUser = (username, password) =>
  api.post('/api/auth/login', { username, password });

export const registerUser = (formData) =>
  api.post('/api/auth/register', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const getMe = () => api.get('/api/auth/me');

export const changeMyPassword = (current_password, new_password) =>
  api.post('/api/auth/change-password', { current_password, new_password });

// ── Users ─────────────────────────────────────────────────────────────────────

export const getUser = (id) => api.get(`/api/users/${id}`);
export const updateUser = (id, data) => api.put(`/api/users/${id}`, data);

export const adminHoldUser = (userId, hold_type, hold_until = null, reason = '') =>
  api.post(`/api/users/${userId}/hold`, { hold_type, hold_until, reason });

export const adminResetUserPassword = (userId, new_password) =>
  api.post(`/api/users/${userId}/password`, { new_password });

// ── Profile Document Vault & Admin KYC ────────────────────────────────────────

export const getDocStatus = () => api.get('/api/documents/status');
export const getMyDocs = () => api.get('/api/documents/my');

export const uploadDocument = (formData) =>
  api.post('/api/documents/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const requestAdminVerification = () =>
  api.post('/api/documents/request-admin-verification');

export const getAdminPendingUsers = (statusFilter = 'pending') =>
  api.get('/api/documents/admin/pending-users', {
    params: { status_filter: statusFilter },
  });

export const adminVerifyUser = (userId, approved, remarks = '') =>
  api.post(`/api/documents/admin/verify-user/${userId}`, { approved, remarks });

// ── Admin Governance, Analytics, Notices & Disputes ───────────────────────────

export const adminSetGroupStatus = (groupId, status) =>
  api.post(`/api/groups/admin/${groupId}/status`, { status });

export const adminDeleteGroup = (groupId) =>
  api.delete(`/api/groups/admin/${groupId}`);

export const adminTransferLeader = (groupId, new_leader_id) =>
  api.post(`/api/groups/admin/${groupId}/transfer-leader`, { new_leader_id });

export const getAdminAnalytics = () => api.get('/api/admin/analytics');

export const getAdminAuditLogs = (params = {}) =>
  api.get('/api/admin/audit-logs', { params });

export const createAnnouncement = (data) =>
  api.post('/api/admin/announcements', data);

export const deleteAnnouncement = (id) =>
  api.delete(`/api/admin/announcements/${id}`);

export const getAdminTickets = (statusFilter) =>
  api.get('/api/admin/tickets', { params: statusFilter ? { status_filter: statusFilter } : {} });

export const updateAdminTicket = (ticketId, status, admin_response) =>
  api.put(`/api/admin/tickets/${ticketId}`, { status, admin_response });

// ── Groups, Discovery, Invitations, Leave & Notices ───────────────────────────

export const discoverGroups = (params = {}) =>
  api.get('/api/groups/discover', { params });

export const getAdminGroupsOverview = (q) =>
  api.get('/api/groups/admin/all-overview', { params: q ? { q } : {} });

export const createGroup = (data) => api.post('/api/groups/create', data);
export const listGroups = () => api.get('/api/groups/');
export const getGroup = (id) => api.get(`/api/groups/${id}`);
export const getGroupMembers = (id) => api.get(`/api/groups/${id}/members`);
export const getGroupNotices = (id) => api.get(`/api/groups/${id}/notices`);
export const joinGroup = (id) => api.post(`/api/groups/${id}/join`);
export const myGroups = () => api.get('/api/groups/my/groups');
export const myInvitations = () => api.get('/api/groups/my/invitations');
export const declineInvite = (groupId) => api.post(`/api/groups/${groupId}/decline-invite`);
export const requestLeaveGroup = (groupId, reason = '') =>
  api.post(`/api/groups/${groupId}/request-leave`, { reason });

// ── Leader Controls ───────────────────────────────────────────────────────────

export const getLeaderDashboard = (groupId) =>
  api.get(`/api/groups/${groupId}/admin/dashboard`);

export const openAuction = (groupId) =>
  api.post(`/api/groups/${groupId}/admin/open-auction`);

export const scheduleAuction = (groupId, scheduled_date) =>
  api.post(`/api/groups/${groupId}/admin/schedule-auction`, { scheduled_date });

export const closeAuction = (groupId, use_random_draw = false) =>
  api.post(`/api/groups/${groupId}/admin/close-auction`, { use_random_draw });

export const uploadPayoutProof = (groupId, auctionId, formData) =>
  api.post(`/api/groups/${groupId}/admin/auctions/${auctionId}/payout-proof`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const getLeaderBids = (groupId) =>
  api.get(`/api/groups/${groupId}/admin/bids`);

export const removeMember = (groupId, memberId) =>
  api.post(`/api/groups/${groupId}/admin/remove-member/${memberId}`);

export const handleLeaveDecision = (groupId, memberId, approve) =>
  api.post(`/api/groups/${groupId}/admin/handle-leave/${memberId}`, { approve });

export const acceptMember = (groupId, memberId) =>
  api.post(`/api/groups/${groupId}/admin/accept-member/${memberId}`);

export const rejectMember = (groupId, memberId, remarks = '') =>
  api.post(`/api/groups/${groupId}/admin/reject-member/${memberId}`, { remarks });

export const addMember = (groupId, identifier, name = '') =>
  api.post(`/api/groups/${groupId}/admin/add-member`, { identifier, name });

export const updateGroupRules = (groupId, rules) =>
  api.put(`/api/groups/${groupId}/admin/rules`, rules);

export const postGroupNotice = (groupId, message) =>
  api.post(`/api/groups/${groupId}/admin/notices`, { message });

export const deleteGroupNotice = (groupId, noticeId) =>
  api.delete(`/api/groups/${groupId}/admin/notices/${noticeId}`);

export const downloadGroupLedgerCsv = async (groupId, filename) => {
  const res = await api.get(`/api/groups/${groupId}/admin/export-ledger`, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || `chit_${groupId}_ledger.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

export const deleteGroup = (groupId) =>
  api.delete(`/api/groups/${groupId}/admin/delete`);

// ── Contributions, Reminders & Passbook ───────────────────────────────────────

export const submitContribution = (formData) =>
  api.post('/api/contributions/submit', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });

export const approveContribution = (contributionId, remarks = '') =>
  api.post(`/api/contributions/${contributionId}/approve`, { remarks });

export const rejectContribution = (contributionId, remarks = '') =>
  api.post(`/api/contributions/${contributionId}/reject`, { remarks });

export const getContributions = (groupId, month) =>
  api.get(`/api/contributions/${groupId}/${month}`);

export const getMyPaymentReminders = () =>
  api.get('/api/contributions/my/reminders');

export const getMyPassbook = () =>
  api.get('/api/contributions/my/passbook');

// ── Auctions ──────────────────────────────────────────────────────────────────

export const getCurrentAuction = (groupId) =>
  api.get(`/api/auctions/${groupId}/current`);

export const placeBid = (auctionId, amount) =>
  api.post(`/api/auctions/${auctionId}/bid`, { amount });

export const getAuctionBids = (auctionId) =>
  api.get(`/api/auctions/${auctionId}/bids`);

export const getAuctionHistory = (groupId) =>
  api.get(`/api/auctions/history/${groupId}`);

// ── Extras: Announcements, Tickets & Notifications ────────────────────────────

export const getAnnouncements = () => api.get('/api/announcements');
export const createTicket = (data) => api.post('/api/tickets', data);
export const getMyTickets = () => api.get('/api/tickets/my');

export const getNotifications = () => api.get('/api/notifications');
export const markNotificationRead = (id) => api.post(`/api/notifications/${id}/read`);
export const markAllNotificationsRead = () => api.post('/api/notifications/read-all');
