import { useCallback, useEffect, useState } from 'react';
import Messages from './Messages';

interface ApiMessage {
  message: string;
  timestamp: string;
}

interface HealthStatus {
  status: string;
  service: string;
}

export default function App() {
  const [data, setData] = useState<ApiMessage | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchApi = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [healthRes, msgRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/message'),
      ]);
      if (!healthRes.ok || !msgRes.ok) {
        throw new Error(`API returned status ${healthRes.status} / ${msgRes.status}`);
      }
      const [healthJson, msgJson] = (await Promise.all([
        healthRes.json(),
        msgRes.json(),
      ])) as [HealthStatus, ApiMessage];
      setHealth(healthJson);
      setData(msgJson);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reach API');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchApi();
  }, [fetchApi]);

  return (
    <main className="container">
      <h1>Express + React Full-Stack App</h1>
      <section className="card">
        <h2>API Connection</h2>
        {loading && <p>Loading response from Express API...</p>}
        {error && <p className="error">Error: {error}</p>}
        {!loading && !error && data && health && (
          <div className="status">
            <p>
              <strong>Health:</strong> {health.status} ({health.service})
            </p>
            <p>
              <strong>Message:</strong> {data.message}
            </p>
            <p>
              <strong>Timestamp:</strong> {data.timestamp}
            </p>
          </div>
        )}
        <button type="button" onClick={() => void fetchApi()} disabled={loading}>
          {loading ? 'Refreshing...' : 'Refresh from API'}
        </button>
      </section>
      <Messages />
    </main>
  );
}
