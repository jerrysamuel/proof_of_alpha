import { redirect } from 'next/navigation';
import { ClaimProfile } from '../../components/claim-profile';
import { currentProfile } from '../../lib/data';

export default async function CallerSearch({ searchParams }: { searchParams: Promise<{ address?: string }> }) {
  const identity = await currentProfile();
  if (identity) redirect('/profile');
  const { address } = await searchParams;
  if (address && /^0x[a-fA-F0-9]{40}$/.test(address)) redirect(`/caller/${address}`);
  return <div className="page-shell narrow"><div className="eyebrow">PUBLIC PROFILE</div><h1>Find your record.</h1><p className="hero-copy">Paste the transaction hash from your confirmed Proof of Alpha call. We use it to find your public calls and rank without connecting a wallet.</p><ClaimProfile/><p className="tiny muted">Agent ID names are not searchable. Public records remain tied to the verified on-chain caller.</p></div>;
}
