import { useEffect, useState } from 'react';
import { api, type ImportBatch } from '../api';

export function ImportBatches() {
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void api.importBatches().then(setBatches).catch((e) => setError(String(e)));
  }, []);

  return (
    <section>
      <h2>Imports</h2>
      {error && <p className="error">{error}</p>}
      <p className="muted">
        Raw Excel rows are staged with content hashes so unchanged re-imports are idempotent.
      </p>
      <table>
        <thead>
          <tr>
            <th>Batch</th>
            <th>Source</th>
            <th>File</th>
            <th>Rows</th>
            <th>Imported at</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {batches.map((b) => (
            <tr key={b.id}>
              <td>{b.id}</td>
              <td><span className="badge">{b.source_code}</span></td>
              <td>{b.file_name}</td>
              <td>{b.row_count}</td>
              <td>{b.imported_at}</td>
              <td>{b.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
