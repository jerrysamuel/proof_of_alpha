import { ClaimProfile } from '../../components/claim-profile';

export default function ClaimPage() {
  return <div className="page-shell narrow"><div className="eyebrow">PUBLIC RECORD</div><h1>Claim your call.</h1><p className="hero-copy">After Binance AI Pro confirms your transaction, return here and paste its hash. We will verify the on-chain call and save it to your public record.</p><ClaimProfile submitLabel="Book Call →"/><p className="tiny muted">This is a public record link, not wallet login. Agent ID names are not searched.</p></div>;
}
