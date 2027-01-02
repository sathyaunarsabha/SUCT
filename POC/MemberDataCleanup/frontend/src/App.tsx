import { useCallback, useEffect, useState } from 'react';
import { api, type Stats } from './api';
import { AdminPanel } from './components/AdminPanel';
import { Directory } from './components/Directory';
import { ImportBatches } from './components/ImportBatches';
import { MatchReview } from './components/MatchReview';
import { Overview } from './components/Overview';
import { PersonView } from './components/PersonView';
import { ReviewQueue } from './components/ReviewQueue';
import { RulesAndDocuments } from './components/RulesAndDocuments';

type Tab = 'overview' | 'members' | 'matches' | 'queue' | 'persons' | 'rules' | 'imports' | 'admin';
type DirectoryFilters = { hasReview?: boolean; origin?: string; role?: string };

const NAV: Array<[Tab, string]> = [
  ['overview', 'Overview'],
  ['members', 'Members'],
  ['matches', 'Match review'],
  ['queue', 'Review queues'],
  ['persons', 'Person 360'],
  ['rules', 'Rules & form images'],
  ['imports', 'Imports'],
  ['admin', 'Admin'],
];

export default function App() {
  const [tab, setTab] = useState<Tab>('members');
  const [stats, setStats] = useState<Stats | null>(null);
  const [selectedPersonId, setSelectedPersonId] = useState<string | undefined>();
  const [directoryFilters, setDirectoryFilters] = useState<DirectoryFilters>({});
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setStats(await api.stats());
      setError('');
    } catch (e) {
      setError(`Cannot reach API: ${String(e)}`);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const openPerson = (personId: string) => {
    setSelectedPersonId(personId);
    setTab('persons');
  };

  const openDirectory = (filters: DirectoryFilters = {}) => {
    setDirectoryFilters(filters);
    setTab('members');
  };

  return (
    <div className="layout">
      <aside>
        <h1>SUCT Member Data</h1>
        <p className="muted">Phase 1 · canonical consolidation</p>
        <nav>
          {NAV.map(([key, label]) => (
            <button key={key} className={tab === key ? 'nav active' : 'nav'} onClick={() => setTab(key)}>
              {label}
              {key === 'matches' && stats ? ` (${stats.match_candidates})` : ''}
              {key === 'queue' && stats ? ` (${stats.review_items})` : ''}
            </button>
          ))}
        </nav>
      </aside>
      <main>
        {error && <p className="error">{error}</p>}
        {tab === 'overview' && (
          <Overview
            onOpenPerson={openPerson}
            onOpenDirectory={openDirectory}
            onChanged={() => void refresh()}
          />
        )}
        {tab === 'members' && (
          <Directory
            key={JSON.stringify(directoryFilters)}
            initial={directoryFilters}
            onOpenPerson={openPerson}
          />
        )}
        {tab === 'matches' && (
          <MatchReview onOpenPerson={openPerson} onChanged={() => void refresh()} />
        )}
        {tab === 'queue' && (
          <ReviewQueue onOpenPerson={openPerson} onChanged={() => void refresh()} />
        )}
        {tab === 'persons' && (
          <PersonView
            key={selectedPersonId ?? 'none'}
            initialPersonId={selectedPersonId}
            onChanged={() => void refresh()}
          />
        )}
        {tab === 'rules' && <RulesAndDocuments />}
        {tab === 'imports' && <ImportBatches />}
        {tab === 'admin' && <AdminPanel onChanged={() => void refresh()} />}
      </main>
    </div>
  );
}
