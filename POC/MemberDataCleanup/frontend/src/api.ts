export interface Stats {
  person: number;
  person_identifiers: number;
  person_names: number;
  import_batches: number;
  source_records: number;
  match_candidates: number;
  review_items: number;
  merge_audit: number;
  person_roles: number;
  donations: number;
  person_relationships: number;
  [key: string]: number;
}

export interface Person {
  person_id: string;
  member_code: string;
  spiritual_status?: string;
  spiritual_batch?: string;
  alt_phone?: string;
  blood_group?: string;
  education?: string;
  occupation?: string;
  marital_status?: string;
  wedding_date?: string;
  spouse_name?: string;
  children_names?: string;
  prior_meditation_experience?: string;
  referred_by?: string;
  referee_relation?: string;
  origin_code: string;
  origin_source?: string;
  origin_date?: string;
  full_name: string;
  normalized_name?: string;
  date_of_birth?: string;
  gender?: string;
  phone_normalized?: string;
  phone_raw?: string;
  email?: string;
  address?: string;
  city?: string;
  document_ref?: string;
  status: string;
  notes?: string;
}

export interface PersonDetail extends Person {
  identifiers: Array<{
    id: number;
    source_code: string;
    identifier_type: string;
    identifier_value: string;
    is_primary_legacy: number;
  }>;
  names: Array<{ id: number; full_name: string; name_source: string; is_primary: number; document_ref?: string }>;
  roles: Array<Record<string, unknown>>;
  donations: Array<Record<string, unknown>>;
  eligibility: Array<Record<string, unknown>>;
  attendance: Array<Record<string, unknown>>;
  documents: Array<Record<string, unknown>>;
  relationships: Array<Record<string, unknown>>;
  source_records: Array<Record<string, unknown>>;
  provenance: Array<Record<string, unknown>>;
}

export interface PolicyRule {
  rule_code: string;
  title: string;
  rule_json: string;
  effective_from?: string;
  effective_to?: string;
  status: string;
  source?: string;
}

export interface DocumentLink {
  id: number;
  file_name: string;
  folder?: string;
  archive?: string;
  matched_identifier?: string;
  status: string;
  person_id?: string;
  member_code?: string;
  full_name?: string;
  id_hints_json?: string;
}

export interface MatchCandidate {
  id: number;
  source_record_id: number;
  candidate_person_id: string;
  score: number;
  reasons_json: string;
  status: string;
  source_code: string;
  sheet_name: string;
  raw_json: string;
  member_code: string;
  candidate_name: string;
}

export interface ReviewItem {
  id: number;
  item_type: string;
  source_record_id?: number;
  person_id?: string;
  payload_json: string;
  status: string;
  created_at?: string;
}

export interface MergeAuditEntry {
  id: number;
  survivor_person_id: string;
  survivor_code: string;
  survivor_name: string;
  merged_person_id: string;
  merged_code: string;
  merged_name: string;
  created_at: string;
}

export interface ImportBatch {
  id: number;
  source_code: string;
  file_name: string;
  imported_at: string;
  row_count: number;
  status: string;
}

export interface RelationType {
  code: string;
  label: string;
  inverse_code: string;
  is_symmetric: number;
  category: string;
}

export interface NameValue {
  code: string;
  label: string;
  count: number;
}

export interface BrowseMeta {
  origins: NameValue[];
  roles: NameValue[];
  batches: string[];
  facilities: string[];
  id_types: NameValue[];
  review_types: NameValue[];
  labels: Record<string, Record<string, string>>;
}

export interface Overview {
  counts: Record<string, number>;
  by_origin: NameValue[];
  by_role: NameValue[];
  by_batch: Array<{ batch: string; facility: string; n: number }>;
  review_by_type: NameValue[];
  documents_by_status: Array<{ status: string; n: number }>;
  id_types: NameValue[];
  name_sources: NameValue[];
  coverage: Record<string, number>;
  donations: Record<string, number | null>;
  recent_imports: ImportBatch[];
}

export interface DirectoryItem extends Person {
  origin_label: string;
  roles: Array<Record<string, unknown>>;
  role_labels: string[];
  batches: string[];
  multi_batch?: boolean;
  special_session_enabled?: boolean;
  effective_spiritual_status?: string;
  trust_id_primary?: string;
  trust_ids: string[];
  center_ids: string[];
  other_id_count: number;
  pending_reviews: number;
  pending_candidates: number;
  documents: number;
  name_sources: string[];
}

export interface DirectoryResponse {
  total: number;
  items: DirectoryItem[];
}

export interface ProfilePerson extends Person {
  origin_label: string;
  special_session?: { year: number; window: string; enabled: boolean; source: string | null; zoom_ss_rows: Array<Record<string, unknown>> };
  effective_spiritual_status?: string;
  batches?: string[];
  multi_batch_warning?: string | null;
  legacy: {
    trust_ids: Array<Record<string, unknown>>;
    center_ids: Array<Record<string, unknown>>;
    other_ids: Array<Record<string, unknown>>;
  };
  names: Array<Record<string, unknown>>;
  roles: Array<Record<string, unknown>>;
  timeline: Array<Record<string, unknown>>;
  donations: Array<Record<string, unknown>>;
  eligibility: Array<Record<string, unknown>>;
  attendance: Array<Record<string, unknown>>;
  sittings: Array<Record<string, unknown>>;
  documents: Array<Record<string, unknown>>;
  relationships: Array<Record<string, unknown>>;
  related_from: Array<Record<string, unknown>>;
  review_items: Array<Record<string, unknown>>;
  match_candidates: Array<Record<string, unknown>>;
  source_records: Array<Record<string, unknown>>;
  provenance: Array<Record<string, unknown>>;
  conflicts: Array<{ field_name: string; field_label: string; values: Array<Record<string, unknown>> }>;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(`${path}: ${detail}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  stats: () => request<Stats>('/stats'),
  browseMeta: () => request<BrowseMeta>('/api/browse-meta'),
  overview: () => request<Overview>('/api/overview'),
  profile: (id: string) => request<ProfilePerson>(`/api/persons/${encodeURIComponent(id)}/profile`),
  directory: (params: {
    q?: string; origin?: string; role?: string; batch?: string; facility?: string;
    status?: string; has_review?: boolean; has_trust_id?: boolean; has_center_id?: boolean;
    has_multi_batch?: boolean; spiritual_status?: string;
    sort?: string; limit?: number; offset?: number;
  }) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '' && v !== false) q.set(k, String(v));
    }
    return request<DirectoryResponse>(`/api/directory?${q.toString()}`);
  },
  persons: (limit = 50, offset = 0, origin?: string) =>
    request<Person[]>(`/persons?limit=${limit}&offset=${offset}${origin ? `&origin=${origin}` : ''}`),
  person: (id: string) => request<PersonDetail>(`/api/persons/${encodeURIComponent(id)}`),
  searchPersons: (q: string, limit = 25) =>
    request<Person[]>(`/api/search-persons?q=${encodeURIComponent(q)}&limit=${limit}`),
  createFromSource: (sourceRecordId: number, originCode?: string) =>
    request<{ person_id: string; member_code: string; existing: boolean }>(
      `/api/persons/from-source/${sourceRecordId}`,
      { method: 'POST', body: JSON.stringify({ origin_code: originCode }) },
    ),
  matchCandidates: (minScore = 0, limit = 200, status = 'pending') =>
    request<MatchCandidate[]>(`/match-candidates?min_score=${minScore}&limit=${limit}&status=${status}`),
  reviewItems: (itemType?: string, limit = 200) =>
    request<ReviewItem[]>(
      `/review-items?limit=${limit}${itemType ? `&item_type=${encodeURIComponent(itemType)}` : ''}`,
    ),
  importBatches: () => request<ImportBatch[]>('/api/import-batches'),
  policyRules: () => request<PolicyRule[]>('/api/policy-rules'),
  documents: (status?: string, limit = 100) =>
    request<DocumentLink[]>(
      `/api/documents?limit=${limit}${status ? `&status=${encodeURIComponent(status)}` : ''}`,
    ),
  sessionCalendar: () => request<Array<Record<string, unknown>>>('/api/session-calendar'),
  mergeAudit: () => request<MergeAuditEntry[]>('/api/merge-audit'),
  relationTypes: () => request<RelationType[]>('/api/relation-types'),
  acceptCandidate: (id: number, notes?: string) =>
    request(`/api/match-candidates/${id}/accept`, { method: 'POST', body: JSON.stringify({ notes }) }),
  rejectCandidate: (id: number, notes?: string) =>
    request(`/api/match-candidates/${id}/reject`, { method: 'POST', body: JSON.stringify({ notes }) }),
  merge: (survivor_person_id: string, merged_person_id: string) =>
    request('/api/merge', {
      method: 'POST',
      body: JSON.stringify({ survivor_person_id, merged_person_id }),
    }),
  undoMerge: (auditId: number) => request(`/api/merge/${auditId}/undo`, { method: 'POST' }),
  resolveItem: (id: number, person_id?: string, notes?: string) =>
    request(`/api/review-items/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ person_id, notes }),
    }),
  dismissItem: (id: number, notes?: string) =>
    request(`/api/review-items/${id}/dismiss`, { method: 'POST', body: JSON.stringify({ notes }) }),
  addRelationship: (body: {
    person_id: string;
    related_person_id: string;
    relation_type: string;
    valid_from?: string;
    referral_program?: string;
    notes?: string;
  }) => request('/api/relationships', { method: 'POST', body: JSON.stringify(body) }),
};

export interface ChangeLogEntry {
  id: number;
  created_at: string;
  actor: string;
  action: string;
  entity_type: string;
  entity_id?: string;
  person_id?: string;
  summary?: string;
  before_json?: unknown;
  after_json?: unknown;
  reverted_at?: string;
}

export interface BackupFile {
  name: string;
  path: string;
  size: number;
  modified_at: string;
}

export interface SourceSuggestion {
  person_id: string;
  member_code: string;
  full_name: string;
  reason: string;
  city?: string;
  origin_code?: string;
}

export const adminApi = {
  settings: () => request<Record<string, { value: string; updated_at: string }>>('/api/admin/settings'),
  updateSettings: (body: { audit_logging_enabled?: boolean; auto_backup_every_edits?: number }) =>
    request<{ ok: boolean; settings: Record<string, string> }>('/api/admin/settings', {
      method: 'POST', body: JSON.stringify(body),
    }),
  changeLog: (limit = 100, personId?: string) =>
    request<ChangeLogEntry[]>(`/api/admin/change-log?limit=${limit}${personId ? `&person_id=${encodeURIComponent(personId)}` : ''}`),
  revert: (logId: number, actor = 'admin/local') =>
    request<{ ok: boolean }>(`/api/admin/change-log/${logId}/revert`, {
      method: 'POST', body: JSON.stringify({ actor }),
    }),
  backups: () => request<BackupFile[]>('/api/admin/backups'),
  backup: () => request<{ ok: boolean; backup: BackupFile }>('/api/admin/backup', { method: 'POST', body: '{}' }),
  restore: (name: string) =>
    request<{ ok: boolean }>('/api/admin/restore', { method: 'POST', body: JSON.stringify({ name, confirm: name }) }),
  dedupeAllRoles: () => request<{ ok: boolean; removed_total: number }>('/api/admin/roles/dedupe', { method: 'POST', body: '{}' }),
  importNewMemberStubs: () => request<{ ok: boolean; created: Array<Record<string, unknown>>; skipped: Array<Record<string, unknown>> }>(
    '/api/admin/import-new-member-stubs', { method: 'POST', body: '{}' },
  ),
  updatePerson: (personId: string, body: Record<string, unknown>) =>
    request<{ ok: boolean; updated: string[] }>(`/api/persons/${encodeURIComponent(personId)}`, {
      method: 'POST', body: JSON.stringify(body),
    }),
  addRole: (personId: string, body: Record<string, unknown>) =>
    request<{ ok: boolean; role_id: number }>(`/api/persons/${encodeURIComponent(personId)}/roles`, {
      method: 'POST', body: JSON.stringify(body),
    }),
  updateRole: (roleId: number, body: Record<string, unknown>) =>
    request<{ ok: boolean }>(`/api/roles/${roleId}`, { method: 'POST', body: JSON.stringify(body) }),
  deleteRole: (roleId: number) => request<{ ok: boolean }>(`/api/roles/${roleId}`, { method: 'DELETE' }),
  dedupeRoles: (personId: string) =>
    request<{ ok: boolean; removed_count: number }>(`/api/persons/${encodeURIComponent(personId)}/roles/dedupe`, {
      method: 'POST', body: '{}',
    }),
  personSourceRecords: (personId: string) =>
    request<Array<Record<string, unknown>>>(`/api/persons/${encodeURIComponent(personId)}/source-records`),
  detachSource: (sourceRecordId: number, reason?: string) =>
    request<{ ok: boolean; suggestions: SourceSuggestion[] }>(`/api/source-records/${sourceRecordId}/detach`, {
      method: 'POST', body: JSON.stringify({ ignore: true, reason }),
    }),
  attachSource: (sourceRecordId: number, personId: string) =>
    request<{ ok: boolean }>(`/api/source-records/${sourceRecordId}/attach`, {
      method: 'POST', body: JSON.stringify({ person_id: personId }),
    }),
  sourceSuggestions: (sourceRecordId: number) =>
    request<{ suggestions: SourceSuggestion[] }>(`/api/source-records/${sourceRecordId}/suggestions`),
};
