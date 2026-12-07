'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';

export function ClaimProfile({ submitLabel = 'View my public profile →' }: { submitLabel?: string }) {
  const router = useRouter();
  const [hash, setHash] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [verificationStep, setVerificationStep] = useState(0);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setVerificationStep(1);
    setMessage('Checking the confirmed transaction…');
    try {
      for (let attempt = 0; attempt < 40; attempt++) {
        const response = await fetch('/api/profile/claim', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ transactionHash: hash.trim() }) });
        const result = await response.json() as { caller?: string; error?: string; status?: string };
        if (response.status === 202 || result.status === 'pending_receipt') { setVerificationStep(1); setMessage('Transaction found. Waiting for confirmation on the network…'); await new Promise(resolve => setTimeout(resolve, 2500)); continue; }
        if (!response.ok || !result.caller) throw new Error(result.error ?? 'The transaction could not be verified.');
        setVerificationStep(3);
        setMessage('Transaction verified and your call was saved.');
        await new Promise(resolve => setTimeout(resolve, 350));
        router.push('/profile');
        return;
      }
      throw new Error('The transaction is taking longer than expected. Keep this hash and try again shortly.');
    } catch (error) {
      setVerificationStep(0);
      setMessage(error instanceof Error ? error.message : 'The transaction could not be verified.');
    } finally { setBusy(false); }
  }

  return <form className="terminal-card claim-form" onSubmit={submit}>
    <label className="form-label" htmlFor="profile-tx">PROOF OF ALPHA TRANSACTION HASH</label>
    <input id="profile-tx" className="text-input" value={hash} onChange={(event) => setHash(event.target.value)} placeholder="0x…" spellCheck={false} autoComplete="off" />
    <button type="submit" className="btn btn-p" disabled={busy || !hash.trim()}>{busy ? 'Checking…' : submitLabel}</button>
    <p className="tiny muted">We verify the confirmed CallPosted event, then read the Agent ID for that verified caller. No wallet connection or private key is required.</p>
    {verificationStep > 0 && <div className="verification-steps" aria-live="polite"><span className={verificationStep >= 1 ? 'active' : ''}>◉ Hash received</span><span className={verificationStep >= 2 ? 'active' : ''}>◉ Receipt confirmed</span><span className={verificationStep >= 3 ? 'active' : ''}>◉ Call saved</span></div>}
    {message && <p className="tiny muted" role="status">{message}</p>}
  </form>;
}
