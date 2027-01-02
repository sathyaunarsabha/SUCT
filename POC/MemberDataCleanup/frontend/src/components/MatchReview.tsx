import { useEffect, useState } from 'react';
import { api, type MatchCandidate, type Person, type ProfilePerson } from '../api';
import { fmt, humanPairs, labelOf, ORIGIN_LABELS } from '../labels';
import { PersonPicker } from './PersonPicker';

type Props = {
  onOpenPerson: (personId: string) => void;
  onChanged: () => void;
};

function parseReasons(raw: string): { reasons?: string[]; blocking_key?: string } {
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function parseRaw(raw: string): Array<[string, string]> {
  try {
    return humanPairs(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function MatchReview({ onOpenPerson, onChanged }: Props) {
  const [minScore, setMinScore] = useState(40);
  const [candidates, setCandidates] = useState<MatchCandidate[]>([]);
  const [selected, setSelected] = useState<MatchCandidate | null>(null);
  const [candidateProfile, setCandidateProfile] = useState<ProfilePerson | null>(null);
  const [otherPerson, setOtherPerson] = useState<Person | null>(null);
  const [survivorIsCandidate, setSurvivorIsCandidate] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async (score = minScore) => {
    setBusy(true);
    setError('');
    try {
      const list = await api.matchCandidates(score, 300);
      setCandidates(list);
      setSelected((prev) => list.find((c) => c.id === prev?.id) ?? list[0] ?? null);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void load();
  }, [minScore]);

  useEffect(() => {
    if (!selected) { setCandidateProfile(null); return; }
    let cancelled = false;
    void api.profile(selected.candidate_person_id)
      .then((p) => { if (!cancelled) setCandidateProfile(p); })
      .catch(() => { if (!cancelled) setCandidateProfile(null); });
    return () => { cancelled = true; };
  }, [selected?.candidate_person_id]);

  const decide = async (action: 'accept' | 'reject') => {
    if (!selected) return;
    setError('');
    try {
      if (action === 'accept') await api.acceptCandidate(selected.id);
      else await api.rejectCandidate(selected.id);
      await load();
      onChanged();
    } catch (e) {
      setError(String(e));
    }
  };

  const manualMerge = async () => {
    if (!selected || !otherPerson) return;
    setError('');
    try {
      const survivor = survivorIsCandidate ? selected.candidate_person_id : otherPerson.person_id;
      const merged = survivorIsCandidate ? otherPerson.person_id : selected.candidate_person_id;
      await api.merge(survivor, merged);
      setOtherPerson(null);
      await load();
      onChanged();
    } catch (e) {
      setError(String(e));
    }
  };

  const reasons = selected ? parseReasons(selected.reasons_json) : {};
  const rawRows = selected ? parseRaw(selected.raw_json) : [];

  return (
    <section>
      <h2>Match review</h2>
      <p className="muted">
        Every acceptance or merge is explicit and undoable on the Overview screen. No silent auto-merges.
      </p>
      <div className="toolbar">
        <label>
          Minimum score:{' '}
          <select value={minScore} onChange={(e) => setMinScore(Number(e.target.value))}>
            <option value={70}>≥ 70 likely same person</option>
            <option value={55}>≥ 55 possible match</option>
            <option value={40}>≥ 40 all suggestions</option>
          </select>
        </label>
        <span className="muted">{candidates.length} pending candidates{busy ? ' (loading…)' : ''}</span>
      </div>
      {error && <p className="error">{error}</p>}

      <div className="split">
        <div className="list-pane">
          {candidates.map((c) => (
            <button
              key={c.id}
              className={`list-item ${selected?.id === c.id ? 'active' : ''}`}
              onClick={() => {
                setSelected(c);
                setOtherPerson(null);
              }}
            >
              <span className={`score score-${c.score >= 70 ? 'high' : c.score >= 55 ? 'mid' : 'low'}`}>
                {c.score}
              </span>
              <span>
                <strong>{c.sheet_name}</strong> row {JSON.parse(c.raw_json)?._row_number ?? '?'}
                <br />
                <span className="muted">{c.source_code}</span> → <span>{c.candidate_name}</span>{' '}
                <span className="code">{c.member_code}</span>
              </span>
            </button>
          ))}
          {!busy && candidates.length === 0 && <p className="muted">No pending candidates at this score.</p>}
        </div>

        <div className="detail-pane">
          {selected ? (
            <>
              <div className="detail-head">
                <h3>Candidate comparison — score {selected.score}</h3>
                <span className="badge">{reasons.blocking_key}</span>
              </div>
              <p>
                <strong>Reasons:</strong> {reasons.reasons?.join(' · ') || '—'}
              </p>
              <div className="compare">
                <div className="compare-card">
                  <h4>Staged row — {selected.source_code} / {selected.sheet_name}</h4>
                  <table className="kv">
                    <tbody>
                      {rawRows.slice(0, 30).map(([k, v]) => (
                        <tr key={k}>
                          <th>{k}</th>
                          <td>{v}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="compare-card">
                  <h4>
                    Canonical person —{' '}
                    <button className="link" onClick={() => onOpenPerson(selected.candidate_person_id)}>
                      {selected.candidate_name} ({selected.member_code})
                    </button>
                  </h4>
                  <table className="kv">
                    <tbody>
                      <tr><th>Origin</th><td>{candidateProfile ? labelOf(ORIGIN_LABELS, candidateProfile.origin_code) : '—'}</td></tr>
                      <tr><th>Phone</th><td>{fmt(candidateProfile?.phone_normalized)}</td></tr>
                      <tr><th>Email</th><td>{fmt(candidateProfile?.email)}</td></tr>
                      <tr><th>DOB / City</th><td>{fmt(candidateProfile?.date_of_birth)} / {fmt(candidateProfile?.city)}</td></tr>
                      <tr><th>Trust IDs</th><td>{candidateProfile?.legacy?.trust_ids?.map((i) => i.identifier_value).join(', ') || '—'}</td></tr>
                      <tr><th>Center IDs</th><td>{candidateProfile?.legacy?.center_ids?.map((i) => i.identifier_value).join(', ') || '—'}</td></tr>
                      <tr><th>Roles</th><td>{candidateProfile?.roles?.map((r) => `${r.label}${r.batch ? ` (${r.batch})` : ''}`).join(', ') || '—'}</td></tr>
                      <tr><th>Names recorded</th><td>{candidateProfile?.names?.map((n) => `${n.full_name} [${n.source_label}]`).join(' · ') || '—'}</td></tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="actions">
                <button className="primary" onClick={() => void decide('accept')}>
                  Accept (link / merge)
                </button>
                <button onClick={() => void decide('reject')}>Reject</button>
                <button className="link" onClick={() => onOpenPerson(selected.candidate_person_id)}>
                  Open person 360
                </button>
              </div>

              <div className="manual-merge">
                <h4>Merge with another canonical person manually</h4>
                <PersonPicker
                  label="Select the other person"
                  excludeId={selected.candidate_person_id}
                  onSelect={setOtherPerson}
                />
                {otherPerson && (
                  <div className="actions">
                    <label>
                      <input
                        type="radio"
                        checked={survivorIsCandidate}
                        onChange={() => setSurvivorIsCandidate(true)}
                      />{' '}
                      Keep candidate ({selected.member_code}) as survivor
                    </label>
                    <label>
                      <input
                        type="radio"
                        checked={!survivorIsCandidate}
                        onChange={() => setSurvivorIsCandidate(false)}
                      />{' '}
                      Keep {otherPerson.member_code} as survivor
                    </label>
                    <button className="danger" onClick={() => void manualMerge()}>
                      Merge now
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="muted">Select a candidate to compare records.</p>
          )}
        </div>
      </div>
    </section>
  );
}
