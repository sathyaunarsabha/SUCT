import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState, type FormEvent } from 'react'

import { api, type ImportSummary, type UserInput } from '../api'
import { Modal } from '../components/Modal'
import { displayName, errorMessage } from '../utils'

const EMPTY_USER: UserInput = {
  user_id: '',
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  department: '',
}

export function UsersPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [importResult, setImportResult] = useState<ImportSummary | null>(null)
  const [form, setForm] = useState<UserInput>(EMPTY_USER)

  const usersQuery = useQuery({ queryKey: ['users'], queryFn: () => api.listUsers() })
  const configQuery = useQuery({ queryKey: ['config'], queryFn: api.config })

  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data])
  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return users
    return users.filter((user) =>
      [
        user.user_id,
        displayName(user),
        user.email ?? '',
        user.effective_email,
        user.department ?? '',
        user.phone ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    )
  }, [users, search])

  const aliasCount = users.filter((user) => user.is_alias).length

  const createMutation = useMutation({
    mutationFn: (payload: UserInput) => api.createUser(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      setShowAdd(false)
      setForm(EMPTY_USER)
      setAddError(null)
    },
    onError: (error) => setAddError(errorMessage(error)),
  })

  const handleAdd = (event: FormEvent) => {
    event.preventDefault()
    createMutation.mutate({
      ...form,
      user_id: form.user_id.trim(),
      first_name: form.first_name.trim(),
      last_name: form.last_name?.trim() || null,
      email: form.email?.trim() || null,
      phone: form.phone?.trim() || null,
      department: form.department?.trim() || null,
    })
  }

  const updateField = <K extends keyof UserInput>(key: K, value: UserInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }))

  const aliasPreview = form.user_id.trim()
    ? `user-${form.user_id.trim().toLowerCase()}@${configQuery.data?.alias_email_domain ?? 'alias.example.com'}`
    : null

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Users</h1>
          <p className="page-subtitle">
            The user directory used to register participants. Users without an email get a
            generated alias address.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="button" onClick={() => setShowImport(true)}>
            Import CSV
          </button>
          <button
            type="button"
            className="button primary"
            onClick={() => {
              setShowAdd(true)
              setAddError(null)
            }}
          >
            + Add user
          </button>
        </div>
      </div>

      <section className="stats-grid" aria-label="Summary">
        <div className="stat">
          <span className="stat-label">Users</span>
          <span className="stat-value">{users.length}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Using alias emails</span>
          <span className="stat-value">{aliasCount}</span>
        </div>
        <div className="stat stat-wide">
          <span className="stat-label">Alias domain</span>
          <span className="stat-value stat-value-small mono">
            {configQuery.data?.alias_email_domain ?? '—'}
          </span>
        </div>
      </section>

      <section className="panel">
        <div className="toolbar">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search users…"
            aria-label="Search users"
          />
          <span className="muted small-text">
            {filtered.length} of {users.length} shown
          </span>
        </div>

        {usersQuery.isError ? (
          <div className="alert error">
            Could not load users. Is the backend running? ({errorMessage(usersQuery.error)})
          </div>
        ) : null}

        {usersQuery.isLoading ? (
          <div className="skeleton skeleton-block" />
        ) : filtered.length === 0 ? (
          <div className="panel-empty">No users match your search.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Email used for Zoom</th>
                  <th>Department</th>
                  <th>Phone</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="person">
                        <span className="avatar" aria-hidden="true">
                          {user.first_name.charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <strong>{displayName(user)}</strong>
                          <span className="muted">ID {user.user_id}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="mono small-text">{user.effective_email}</span>
                      {user.is_alias ? (
                        <span className="badge alias" title="Generated because no email was provided">
                          alias
                        </span>
                      ) : null}
                    </td>
                    <td>{user.department ?? <span className="muted">—</span>}</td>
                    <td>{user.phone ?? <span className="muted">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showAdd ? (
        <Modal
          title="Add user"
          onClose={() => {
            setShowAdd(false)
            setAddError(null)
          }}
        >
          {addError ? <div className="alert error">{addError}</div> : null}
          <form className="form" onSubmit={handleAdd}>
            <div className="field-row">
              <div className="field">
                <label htmlFor="user-id">User ID</label>
                <input
                  id="user-id"
                  value={form.user_id}
                  onChange={(event) => updateField('user_id', event.target.value)}
                  required
                  autoFocus
                  maxLength={64}
                />
              </div>
              <div className="field">
                <label htmlFor="user-department">Department</label>
                <input
                  id="user-department"
                  value={form.department ?? ''}
                  onChange={(event) => updateField('department', event.target.value)}
                  maxLength={120}
                />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="user-first">First name</label>
                <input
                  id="user-first"
                  value={form.first_name}
                  onChange={(event) => updateField('first_name', event.target.value)}
                  required
                  maxLength={120}
                />
              </div>
              <div className="field">
                <label htmlFor="user-last">Last name</label>
                <input
                  id="user-last"
                  value={form.last_name ?? ''}
                  onChange={(event) => updateField('last_name', event.target.value)}
                  maxLength={120}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="user-email">Email (optional)</label>
              <input
                id="user-email"
                type="email"
                value={form.email ?? ''}
                onChange={(event) => updateField('email', event.target.value)}
                placeholder="Leave blank to use an alias email"
              />
              {aliasPreview ? (
                <small className="hint">
                  If left blank, Zoom registrations will use{' '}
                  <span className="mono">{aliasPreview}</span>
                </small>
              ) : null}
            </div>
            <div className="field">
              <label htmlFor="user-phone">Phone</label>
              <input
                id="user-phone"
                value={form.phone ?? ''}
                onChange={(event) => updateField('phone', event.target.value)}
                maxLength={40}
              />
            </div>
            <div className="form-actions">
              <button
                type="button"
                className="button ghost"
                onClick={() => {
                  setShowAdd(false)
                  setAddError(null)
                }}
              >
                Cancel
              </button>
              <button type="submit" className="button primary" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Saving…' : 'Add user'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {showImport ? (
        <ImportModal
          onClose={() => {
            setShowImport(false)
            setImportError(null)
            setImportResult(null)
          }}
          error={importError}
          result={importResult}
          onError={setImportError}
          onResult={(summary) => {
            setImportResult(summary)
            queryClient.invalidateQueries({ queryKey: ['users'] })
          }}
        />
      ) : null}
    </div>
  )
}

interface ImportModalProps {
  onClose: () => void
  error: string | null
  result: ImportSummary | null
  onError: (message: string | null) => void
  onResult: (summary: ImportSummary) => void
}

function ImportModal({ onClose, error, result, onError, onResult }: ImportModalProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    const file = inputRef.current?.files?.[0]
    if (!file) {
      onError('Choose a CSV file to import.')
      return
    }
    setPending(true)
    onError(null)
    try {
      const summary = await api.importUsers(file)
      onResult(summary)
    } catch (err) {
      onError(errorMessage(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      title="Import users from CSV"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="button ghost" onClick={onClose}>
            {result ? 'Close' : 'Cancel'}
          </button>
          {result ? null : (
            <button type="submit" form="import-form" className="button primary" disabled={pending}>
              {pending ? 'Importing…' : 'Import'}
            </button>
          )}
        </>
      }
    >
      {error ? <div className="alert error">{error}</div> : null}

      {result ? (
        <div className="import-result">
          <div className="import-counts">
            <div>
              <span className="stat-value">{result.created}</span>
              <span className="stat-label">Created</span>
            </div>
            <div>
              <span className="stat-value">{result.updated}</span>
              <span className="stat-label">Updated</span>
            </div>
            <div>
              <span className="stat-value">{result.skipped}</span>
              <span className="stat-label">Skipped</span>
            </div>
          </div>
          {result.errors.length ? (
            <div className="alert warning">
              <strong>Rows that need attention</strong>
              <ul>
<<<<<<< HEAD
                {result.errors.map((item, idx) => {
                  const text =
                    typeof item === 'string'
                      ? item
                      : `Row ${item.row ?? '?'}: ${item.message}${item.user_id ? ` (${item.user_id})` : ''}`
                  return <li key={`${idx}-${text}`}>{text}</li>
                })}
=======
                {result.errors.map((item) => (
                  <li key={item}>{item}</li>
                ))}
>>>>>>> ff9c365fa1d9d8b82fcecb837db066407dfa4b53
              </ul>
            </div>
          ) : (
            <p className="muted">All rows imported successfully.</p>
          )}
        </div>
      ) : (
        <form id="import-form" className="form" onSubmit={handleSubmit}>
          <p className="muted">
            Upload a UTF-8 CSV with at least <span className="mono">user_id</span> and{' '}
            <span className="mono">first_name</span> columns. Existing users are updated by{' '}
            <span className="mono">user_id</span>.
          </p>
          <div className="field">
            <label htmlFor="csv-file">CSV file</label>
            <input
              id="csv-file"
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => {
                setFileName(event.target.files?.[0]?.name ?? null)
                onError(null)
              }}
            />
            {fileName ? <small className="hint">Selected: {fileName}</small> : null}
          </div>
          <details className="csv-help">
            <summary>Expected format</summary>
            <pre>{`user_id,first_name,last_name,email,phone,department
1001,Asha,Rao,asha@example.com,,Engineering
1002,Vikram,Shah,,,Operations`}</pre>
            <p className="muted small-text">
              Rows without an email automatically use the alias domain.
            </p>
          </details>
        </form>
      )}
    </Modal>
  )
}
