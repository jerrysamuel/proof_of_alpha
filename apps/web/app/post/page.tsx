'use client';

import { useEffect, useState } from 'react';
import { SectionTitle } from '../../components/ui';

type Address = `0x${string}`;
type Hash = `0x${string}`;
type EthereumProvider = { request(args: { method: string; params?: unknown[] }): Promise<unknown> };
type TransactionReceipt = { status?: string } | null;

declare global { interface Window { ethereum?: EthereumProvider } }

const poaAddress = process.env.NEXT_PUBLIC_POA_ADDRESS as Address | undefined;
const configuredChainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 56);
const hasAgentIdSelector = '0x69a83035';
const postCallSelector = '0xc77056f4';

function word(value: string) { return value.replace(/^0x/, '').padStart(64, '0'); }
function assetWord(asset: string) { return Array.from(new TextEncoder().encode(asset)).map(byte => byte.toString(16).padStart(2, '0')).join('').padEnd(64, '0'); }
function callData(selector: string, args: string[]) { return `${selector}${args.join('')}` as `0x${string}`; }
async function waitForReceipt(provider: EthereumProvider, hash: Hash) {
  for (;;) {
    const receipt = await provider.request({ method: 'eth_getTransactionReceipt', params: [hash] }) as TransactionReceipt;
    if (receipt) return receipt;
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
}

export default function Post() {
  const [assets, setAssets] = useState<string[]>([]);
  const [asset, setAsset] = useState('');
  const [side, setSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [duration, setDuration] = useState('86400');
  const [address, setAddress] = useState<Address>();
  const [eligible, setEligible] = useState<boolean>();
  const [hash, setHash] = useState<Hash>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/assets').then(async response => {
      if (!response.ok) throw new Error('Unable to load enabled assets.');
      return response.json() as Promise<{ assets?: string[] }>;
    }).then(result => {
      if (!active) return;
      const available = result.assets ?? [];
      setAssets(available);
      setAsset(current => current && available.includes(current) ? current : available[0] ?? '');
    }).catch(error => { if (active) setMessage(error instanceof Error ? error.message : 'Unable to load enabled assets.'); });
    return () => { active = false; };
  }, []);

  async function connectAndCheck() {
    setMessage('');
    if (!window.ethereum) { setMessage('Install a compatible wallet to continue.'); return; }
    if (!poaAddress) { setMessage('Live contract address is not configured. Demo mode cannot submit transactions.'); return; }
    setBusy(true);
    try {
      const chainId = Number(await window.ethereum.request({ method: 'eth_chainId' }));
      if (chainId !== configuredChainId) throw new Error(`Switch your wallet to the configured BNB network (chain ID ${configuredChainId}).`);
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' }) as string[];
      const account = accounts[0] as Address | undefined;
      if (!account) throw new Error('No wallet account was returned.');
      const data = callData(hasAgentIdSelector, [word(account)]);
      const result = await window.ethereum.request({ method: 'eth_call', params: [{ to: poaAddress, data }, 'latest'] }) as string;
      const ownsAgentId = BigInt(result) > 0n;
      setAddress(account); setEligible(ownsAgentId);
      setMessage(ownsAgentId ? 'Agent ID verified. You can prepare a call.' : 'This wallet does not hold an Agent ID.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Wallet verification failed.'); }
    finally { setBusy(false); }
  }

  async function postCall() {
    if (!window.ethereum || !poaAddress || !address || !eligible || !asset) return;
    setBusy(true); setMessage('Estimating gas before wallet confirmation...');
    try {
      const data = callData(postCallSelector, [assetWord(asset), word(side === 'LONG' ? '1' : '0'), word(BigInt(duration).toString(16))]);
      const transaction = { from: address, to: poaAddress, data };
      const gas = await window.ethereum.request({ method: 'eth_estimateGas', params: [transaction] }) as string;
      setMessage('Simulation passed. Review and confirm the transaction in your wallet.');
      const submitted = await window.ethereum.request({ method: 'eth_sendTransaction', params: [{ ...transaction, gas }] }) as Hash;
      setHash(submitted); setMessage('Transaction submitted. Waiting for confirmation...');
      const receipt = await waitForReceipt(window.ethereum, submitted);
      setMessage(receipt?.status === '0x0' ? 'Transaction reverted.' : 'Call posted and awaiting expiry before resolution.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Call submission failed.'); }
    finally { setBusy(false); }
  }

  const explorer = configuredChainId === 97 ? 'https://testnet.bscscan.com/tx/' : 'https://bscscan.com/tx/';
  return <div className="page-shell narrow"><div className="eyebrow">QUEST / FIRST CALL</div><h1>Build your call.</h1><p className="hero-copy">Your wallet proves Agent ID ownership with a read-only check. Posting a call requires your explicit wallet confirmation; this app never holds keys or funds.</p><div className="quest-list"><div className="quest done">01 <span>Connect an Agent ID wallet</span>✓</div><div className="quest">02 <span>Review the contract preview</span>○</div><div className="quest">03 <span>Confirm the transaction in your wallet</span>○</div><div className="quest">04 <span>Wait for the oracle-based resolution</span>○</div></div><section className="builder"><SectionTitle title="Call builder"/><label>Asset<select value={asset} onChange={e=>setAsset(e.target.value)} disabled={!assets.length}>{assets.length ? assets.map(item=><option key={item}>{item}</option>) : <option>Loading enabled assets…</option>}</select></label><div className="side-toggle"><button className={side==='LONG'?'selected':''} onClick={()=>setSide('LONG')}>↑ LONG</button><button className={side==='SHORT'?'selected':''} onClick={()=>setSide('SHORT')}>↓ SHORT</button></div><label>Duration<select value={duration} onChange={e=>setDuration(e.target.value)}><option value="3600">1 hour</option><option value="86400">1 day</option><option value="604800">7 days</option></select></label><div className="actions"><button className="button primary" onClick={connectAndCheck} disabled={busy}>{busy ? 'Checking…' : address ? 'Recheck Agent ID' : 'Connect wallet'}</button>{eligible && <button className="button ghost" onClick={postCall} disabled={busy || !asset}>Preview & post call</button>}</div>{address && <p className="muted tiny">Wallet: {address.slice(0, 6)}…{address.slice(-4)} · Agent ID: {eligible ? 'verified' : 'not found'}</p>}{message && <p className="tiny">{message}</p>}{hash && <p className="tiny">Transaction: <a href={`${explorer}${hash}`} target="_blank" rel="noreferrer">{hash.slice(0, 10)}…</a></p>}</section><p className="muted tiny">Calls are public records, not financial advice. Digital-asset prices are volatile, and historical results do not predict future results.</p></div>;
}
