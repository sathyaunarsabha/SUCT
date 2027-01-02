export const ORIGIN_LABELS: Record<string, string> = {
  THU: 'Thulir', GUR: 'Gurukulam', PAT: 'Pattarai', MYG: 'Mouna yogigal',
  NPT: 'Non-pattarai', DON: 'Donor', VOL: 'Volunteer', STF: 'Staff',
  TRS: 'Trustee', GEN: 'General',
};

export const ROLE_LABELS: Record<string, string> = {
  thulir: 'Thulir', gurukulam: 'Gurukulam', pattarai: 'Pattarai',
  mouna_yogigal: 'Mouna yogigal', non_pattarai: 'Non-pattarai',
  donor: 'Donor', mounam_participant: 'Mounam participant',
  visitor: 'Visitor', volunteer: 'Volunteer', staff: 'Staff',
  maintenance_staff: 'Maintenance staff', trustee: 'Trustee',
};

export const ID_TYPE_LABELS: Record<string, string> = {
  trust_pattarai_id: 'Trust / Pattarai ID', trust_member_id: 'Trust member ID',
  trust_id: 'Trust ID', tirunelveli_id: 'Tirunelveli center ID',
  kutralam_id: 'Kutralam center ID', center_id: 'Center ID',
  non_pattarai_id: 'Non-pattarai ID', mouna_yogigal_id: 'Mouna yogigal ID',
  master_application_id: 'MASTER application ID', sbi_running_no: 'SBI statement row no.',
  np_running_no: 'Non-pattarai running no.', zoom_ss_id: 'Zoom sheet ID',
};

export const REVIEW_LABELS: Record<string, string> = {
  unmatched_id: 'Legacy ID matches nothing', ambiguous_id: 'Ambiguous / multiple IDs',
  sbi_name_match: 'SBI statement name to confirm', master_doubts: 'MASTER doubts',
  missing_from_master: 'Form image missing from MASTER',
  form_image_no_id: 'Form image has no readable ID',
  relationship_candidate: 'Possible relationship',
  donation_unverified: 'Unverified donation',
  mysql_match_candidate: 'PHP/MySQL record needs review',
  delta_update: 'New data in repeat import',
};

export const FIELD_LABELS: Record<string, string> = {
  phone_normalized: 'Phone (canonical)', phone_raw: 'Phone (as written)',
  email: 'Email', address: 'Address', city: 'City',
  date_of_birth: 'Date of birth', gender: 'Gender',
  document_ref: 'ID / document reference', full_name: 'Full name',
  status: 'Status', origin_date: 'Earliest verified date',
};

export const NAME_SOURCE_LABELS: Record<string, string> = {
  member_data: 'Member data', sbi_statement: 'SBI statement',
  form_image: 'Form image', center_sheet: 'Center sheet',
};

export const labelOf = (map: Record<string, string>, code?: string | null): string =>
  (code && map[code]) || code || '—';

export const fmt = (value?: string | number | null): string =>
  value === null || value === undefined || String(value).trim() === '' ? '—' : String(value);

export const fmtMoney = (value?: number | null): string =>
  value === null || value === undefined ? '—' : `₹${Number(value).toLocaleString('en-IN')}`;

/** Turn raw spreadsheet/DB column keys into readable labels. */
export const prettyKey = (key: string): string =>
  key
    .replace(/^mbr_|^tlr_sch_|^tlr_|^gklm_|^sus_/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .replace(/\bId\b/g, 'ID')
    .replace(/\bNo\b/g, 'No.')
    .replace(/\bFname\b/g, 'Name')
    .trim();

export function humanPairs(obj: unknown): Array<[string, string]> {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return [];
  return Object.entries(obj as Record<string, unknown>)
    .filter(([k, v]) => !k.startsWith('_') && v !== null && v !== undefined && String(v).trim() !== '')
    .map(([k, v]) => [prettyKey(k), typeof v === 'object' ? JSON.stringify(v) : String(v)]);
}
