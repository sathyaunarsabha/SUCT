import { useEffect, useState } from 'react';
import { api, type Person } from '../api';

type Props = {
  onSelect: (person: Person) => void;
  label?: string;
  excludeId?: string;
};

export function PersonPicker({ onSelect, label = 'Find canonical person', excludeId }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const term = query.trim();
    if (!term) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setBusy(true);
      setError('');
      try {
        const found = await api.searchPersons(term);
        if (!cancelled) setResults(found.filter((p) => p.person_id !== excludeId));
      } catch (e) {
        if (!cancelled) setError(String(e));
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, excludeId]);

  return (
    <div className="picker">
      <label className="field-label">{label}</label>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search name, member code, phone, or legacy ID…"
      />
      {busy && <small className="muted">Searching…</small>}
      {error && <small className="error">{error}</small>}
      {results.length > 0 && (
        <ul className="picker-results">
          {results.map((p) => (
            <li key={p.person_id}>
              <button type="button" onClick={() => onSelect(p)}>
                <strong>{p.full_name}</strong>
                <span className="code">{p.member_code}</span>
                <span className="muted">{p.phone_normalized ?? '—'}</span>
                <span className="badge">{p.origin_code}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim() && !busy && results.length === 0 && (
        <small className="muted">No matches found.</small>
      )}
    </div>
  );
}
