import { jsonHeaders, limited } from '../../../lib/api';

export const dynamic = 'force-dynamic';

type RpcResponse = { result?: string; error?: { message?: string } };
const assetsLengthSelector = '0xf50477a2';
const assetsSelector = '0xcf35bdd0';
const feedsSelector = '0xe90f1a43';
function word(value: bigint): string { return value.toString(16).padStart(64, '0'); }
async function read(rpc: string, address: string, data: string): Promise<string> { const response = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: address, data }, 'latest'] }) }); if (!response.ok) throw new Error(`RPC request failed: ${response.status}`); const result = await response.json() as RpcResponse; if (!result.result) throw new Error(result.error?.message ?? 'RPC call failed'); return result.result; }
function assetName(value: string): string { return Buffer.from(value.slice(2), 'hex').toString('utf8').replace(/\0/g, ''); }

export async function GET(request: Request) {
  if (limited(request)) return Response.json({ error: 'Too many requests' }, { status: 429 });
  if (process.env.NEXT_PUBLIC_DEMO === '1') return Response.json({ assets: ['BTC'] }, { headers: jsonHeaders(60) });
  const rpc = process.env.RPC_URL;
  const address = process.env.NEXT_PUBLIC_POA_ADDRESS;
  if (!rpc || !address) return Response.json({ error: 'Live asset configuration is incomplete' }, { status: 503 });
  try {
    const length = BigInt(await read(rpc, address, assetsLengthSelector));
    const assets: string[] = [];
    for (let index = 0n; index < length; index++) {
      const asset = await read(rpc, address, `${assetsSelector}${word(index)}`);
      const feed = await read(rpc, address, `${feedsSelector}${asset.slice(2).padStart(64, '0')}`);
      const exists = BigInt(`0x${feed.slice(130, 194)}`) !== 0n;
      const enabled = BigInt(`0x${feed.slice(194, 258)}`) !== 0n;
      if (exists && enabled) assets.push(assetName(asset));
    }
    return Response.json({ assets }, { headers: jsonHeaders(60) });
  } catch {
    return Response.json({ error: 'Unable to read configured assets' }, { status: 503 });
  }
}
