import { FormEvent, useCallback, useEffect, useState } from 'react';

interface Message {
  id: number;
  text: string;
  createdAt: string;
}

export default function Messages() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMessages = useCallback(async () => {
    try {
      const res = await fetch('/api/messages');
      if (!res.ok) throw new Error(`API returned status ${res.status}`);
      setMessages((await res.json()) as Message[]);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load messages');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const postMessage = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    setPosting(true);
    setError(null);
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? `API returned status ${res.status}`);
      }
      const created = (await res.json()) as Message;
      setMessages((current) => [created, ...current]);
      setText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post message');
    } finally {
      setPosting(false);
    }
  };

  return (
    <section className="card">
      <h2>Messages</h2>

      <form className="message-form" onSubmit={(e) => void postMessage(e)}>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Write a message..."
          maxLength={500}
          aria-label="Message"
          disabled={posting}
        />
        <button type="submit" disabled={posting || !text.trim()}>
          {posting ? 'Posting...' : 'Post'}
        </button>
      </form>

      {error && <p className="error">Error: {error}</p>}
      {loading && <p>Loading messages...</p>}
      {!loading && messages.length === 0 && !error && (
        <p className="muted">No messages yet. Be the first to post one!</p>
      )}

      <ul className="message-list">
        {messages.map((message) => (
          <li key={message.id}>
            <span>{message.text}</span>
            <time dateTime={message.createdAt}>
              {new Date(message.createdAt).toLocaleString()}
            </time>
          </li>
        ))}
      </ul>
    </section>
  );
}
