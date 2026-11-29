/** Shared KYC document constants used across Profile Vault, Admin, and Leader panels. */

export const KYC_DOC_ORDER = ['profile_pic', 'aadhaar', 'pan'];

export const KYC_DOC_LABELS = {
  profile_pic: 'Profile Photo',
  aadhaar: 'Aadhaar Card',
  pan: 'PAN Card',
};

export const KYC_DOCUMENT_FIELDS = [
  { key: 'aadhaar', label: 'Aadhaar Card', accept: 'image/jpeg,image/png,image/webp,application/pdf' },
  { key: 'pan', label: 'PAN Card', accept: 'image/jpeg,image/png,image/webp,application/pdf' },
  { key: 'profile_pic', label: 'Profile Picture', accept: 'image/jpeg,image/png,image/webp' },
];
