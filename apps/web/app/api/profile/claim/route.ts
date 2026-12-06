import { decodeEventLog, createPublicClient, http, type Address, type Hex } from 'viem';
import { poaAbi } from '../../../../../../packages/shared/abi';
import { bad, limited, unavailable } from '../../../../lib/api';

const hashPattern = /^0x[a-fA-F0-9]{64}$/;

function chainConfig(rpc: string) {
  return {
    id: Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 56),
    name: process.env.NEXT_PUBLIC_NETWORK_LABEL ?? 'BNB Smart Chain',
    nativeCurrency: { name: 'native', symbol: 'native', decimals: 18 },
    rpcUrls: { default: { http: [rpc] } },
  } as const;
}

export async function POST(request: Request) {
  if (limited(request)) return Response.json({ error: 'Too many requests' }, { status: 429 });
  let body: unknown;
  try { body = await request.json(); } catch { return bad('Request body must be JSON'); }
  const hash = typeof body === 'object' && body !== null && 'transactionHash' in body ? (body as { transactionHash?: unknown }).transactionHash : undefined;
  if (typeof hash !== 'string' || !hashPattern.test(hash)) return bad('Enter a valid transaction hash');
  const rpc = process.env.RPC_URL;
  const configuredAddress = process.env.NEXT_PUBLIC_POA_ADDRESS;
  if (!rpc || !configuredAddress) return unavailable();
  const contract = configuredAddress.toLowerCase() as Address;
  const client = createPublicClient({ chain: chainConfig(rpc), transport: http(rpc) });
  try {
    const receipt = await client.getTransactionReceipt({ hash: hash as Hex });
    if (receipt.status !== 'success') return bad('That transaction did not succeed');
    if (!receipt.to || receipt.to.toLowerCase() !== contract) return bad('That transaction did not call Proof of Alpha');
    const log = receipt.logs.find((candidate) => {
      if (candidate.address.toLowerCase() !== contract) return false;
      const topics = (candidate as unknown as { topics?: readonly Hex[] }).topics;
      if (!topics) return false;
      try { const decoded = decodeEventLog({ abi: poaAbi, data: candidate.data, topics: [...topics] as [`0x${string}`, ...`0x${string}`[]] }) as unknown as { eventName?: string }; return decoded.eventName === 'CallPosted'; } catch { return false; }
    });
    if (!log) return bad('That transaction contains no Proof of Alpha call');
    const topics = (log as unknown as { topics?: readonly Hex[] }).topics;
    if (!topics) return bad('That transaction contains no decodable event topics');
    const decoded = decodeEventLog({ abi: poaAbi, data: log.data, topics: [...topics] as [`0x${string}`, ...`0x${string}`[]] }) as unknown as { eventName?: string; args?: { id?: bigint; caller?: Address } };
    if (decoded.eventName !== 'CallPosted') return bad('Invalid Proof of Alpha event');
    if (decoded.args?.id === undefined || !decoded.args.caller) return bad('Invalid Proof of Alpha event data');
    return Response.json({ verified: true, callId: Number(decoded.args.id), caller: decoded.args.caller, transactionHash: hash });
  } catch {
    return bad('Transaction not found or not yet confirmed');
  }
}
