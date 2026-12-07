import { decodeEventLog, createPublicClient, http, type Address, type Hex } from 'viem';
import { NextResponse } from 'next/server';
import { poaAbi } from '../../../../../../packages/shared/abi';
import { calls, profiles } from '../../../../../../db/schema';
import { bad, limited, unavailable } from '../../../../lib/api';
import { createProfileSession, database, reverseAgentNames, PROFILE_COOKIE } from '../../../../lib/data';

const hashPattern = /^0x[a-fA-F0-9]{64}$/;

async function verifyTransaction(hash: string) {
  const rpc = process.env.RPC_URL;
  const configuredAddress = process.env.NEXT_PUBLIC_POA_ADDRESS;
  if (!rpc || !configuredAddress) throw new Error('configuration');
  const contract = configuredAddress.toLowerCase() as Address;
  const client = createPublicClient({ chain: chainConfig(rpc), transport: http(rpc) });
  const receipt = await client.getTransactionReceipt({ hash: hash as Hex });
  if (receipt.status !== 'success') throw new Error('That transaction did not succeed');
  if (!receipt.to || receipt.to.toLowerCase() !== contract) throw new Error('That transaction did not call Proof of Alpha');
  const log = receipt.logs.find((candidate) => {
    if (candidate.address.toLowerCase() !== contract) return false;
    const topics = (candidate as unknown as { topics?: readonly Hex[] }).topics;
    if (!topics) return false;
    try {
      const decoded = decodeEventLog({ abi: poaAbi, data: candidate.data, topics: [...topics] as [`0x${string}`, ...`0x${string}`[]] }) as unknown as { eventName?: string };
      return decoded.eventName === 'CallPosted';
    } catch { return false; }
  });
  if (!log) throw new Error('That transaction contains no Proof of Alpha call');
  const topics = (log as unknown as { topics?: readonly Hex[] }).topics;
  if (!topics || log.blockNumber === undefined) throw new Error('Invalid Proof of Alpha event data');
  const decoded = decodeEventLog({ abi: poaAbi, data: log.data, topics: [...topics] as [`0x${string}`, ...`0x${string}`[]] }) as unknown as {
    eventName?: string;
    args?: { id?: bigint; caller?: Address; asset?: Hex; isLong?: boolean; entryPrice?: bigint; expiresAt?: bigint };
  };
  if (decoded.eventName !== 'CallPosted' || decoded.args?.id === undefined || !decoded.args.caller || !decoded.args.asset || decoded.args.isLong === undefined || decoded.args.entryPrice === undefined || decoded.args.expiresAt === undefined) throw new Error('Invalid Proof of Alpha event data');
  if (decoded.args.caller.toLowerCase() !== receipt.from.toLowerCase()) throw new Error('Transaction caller does not match the Proof of Alpha caller');
  const block = await client.getBlock({ blockNumber: log.blockNumber });
  return { receipt, contract, client, log, decoded: decoded.args, openedAt: new Date(Number(block.timestamp) * 1000), hash };
}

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
  try {
    const verified = await verifyTransaction(hash);
    const { eq } = await import('drizzle-orm');
    const db = database();
    const decodedCaller = verified.decoded.caller;
    const decodedEntryPrice = verified.decoded.entryPrice;
    if (!decodedCaller || decodedEntryPrice === undefined) return bad('Invalid Proof of Alpha event data');
    const existing = await db.select().from(calls).where(eq(calls.id, Number(verified.decoded.id))).limit(1);
    if (!existing[0]) {
      await db.insert(calls).values({
        id: Number(verified.decoded.id), caller: decodedCaller.toLowerCase(), asset: verified.decoded.asset!,
        isLong: verified.decoded.isLong!, openedAt: verified.openedAt, expiresAt: new Date(Number(verified.decoded.expiresAt!) * 1000),
        entryPrice: decodedEntryPrice.toString(), status: 'open' as const, openTx: hash, openBlock: Number(verified.log.blockNumber),
      });
    } else if (existing[0].openTx.toLowerCase() !== hash.toLowerCase()) return bad('That call ID is already linked to another transaction');
    const caller = decodedCaller.toLowerCase();
    const agentName = (await reverseAgentNames([caller])).get(caller) ?? null;
    await db.insert(profiles).values({ caller, agentName, updatedAt: new Date() }).onConflictDoUpdate({ target: profiles.caller, set: { agentName, updatedAt: new Date() } });
    const session = await createProfileSession(caller);
    const response = NextResponse.json({ verified: true, stored: true, status: 'open', callId: Number(verified.decoded.id), caller: decodedCaller, agentName, transactionHash: hash });
    response.cookies.set(PROFILE_COOKIE, session.token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: Math.floor((session.expiresAt.getTime() - Date.now()) / 1000) });
    return response;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (message === 'configuration') return unavailable();
    if (message.toLowerCase().includes('could not be found') || message.toLowerCase().includes('not found')) return Response.json({ verified: false, stored: false, status: 'pending_receipt', transactionHash: hash }, { status: 202 });
    return bad(message || 'Transaction verification failed');
  }
}
