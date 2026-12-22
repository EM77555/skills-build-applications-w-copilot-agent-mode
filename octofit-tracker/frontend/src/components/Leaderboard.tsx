import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';
import { CapabilityCard } from './CapabilityCard.js';

type Entry = { teamName: string; totalPoints: number; rank: number };

export default function Leaderboard() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getJson<{ leaderboard: Entry[] }>('/api/leaderboard')
      .then((data) => setEntries(data.leaderboard))
      .catch(() => setError('Unable to load leaderboard'));
  }, []);

  return (
    <CapabilityCard title="Leaderboard" description="Compare team point totals.">
      {error && <p role="alert">{error}</p>}
      {entries === null && !error && <p role="status">Loading leaderboard...</p>}
      {entries?.length === 0 && <p>No leaderboard scores found.</p>}
      {entries && entries.length > 0 && (
        <ol>
          {entries.map((entry) => (
            <li key={entry.rank}>{entry.teamName}: {entry.totalPoints} points</li>
          ))}
        </ol>
      )}
    </CapabilityCard>
  );
}
