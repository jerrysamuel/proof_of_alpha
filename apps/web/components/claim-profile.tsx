'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';

export function ClaimProfile() {
  const router = useRouter();
  const [hash, setHash] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage('Checking the confirmed transaction…');
    try {
      const response = await fetch('/api/profile/claim', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ transactionHash: hash.trim() }) });
      const result = await response.json() as { caller?: string; error?: string };
      if (!response.ok || !result.caller) throw new Error(result.error ?? 'The transaction could not be verified.');
      router.push(`/caller/${result.caller}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The transaction could not be verified.');
    } finally { setBusy(false); }
  }

  return <form className="terminal-card claim-form" onSubmit={submit}>
    <label className="form-label" htmlFor="profile-tx">PROOF OF ALPHA TRANSACTION HASH</label>
    <input id="profile-tx" className="text-input" value={hash} onChange={(event) => setHash(event.target.value)} placeholder="0x…" spellCheck={false} autoComplete="off" />
    <button type="submit" className="btn btn-p" disabled={busy || !hash.trim()}>{busy ? 'Checking…' : 'View my public profile →'}</button>
    <p className="tiny muted">We verify the confirmed CallPosted event. No wallet connection, Agent ID lookup, or private key is required.</p>
    {message && <p className="tiny muted" role="status">{message}</p>}
  </form>;
}
