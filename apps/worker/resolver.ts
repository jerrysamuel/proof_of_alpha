import { createPublicClient, createWalletClient, http, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { poaAbi } from '../../packages/shared/abi';

export type Round = { id: bigint; updatedAt: number };
export function findFirstRound(rounds: readonly Round[], expiry: number): Round | undefined { const ordered = [...rounds].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)); let low = 0; let high = ordered.length; while (low < high) { const middle = Math.floor((low + high) / 2); if (ordered[middle].updatedAt < expiry) low = middle + 1; else high = middle; } if (low >= ordered.length) return undefined; if (low === 0 || ordered[low - 1].updatedAt < expiry) return ordered[low]; return undefined; }

export type ResolverHealth = { lastAttempt: number | null; lastSuccess: number | null; lastError: string | null };
export class ResolverBot {
  private readonly state: ResolverHealth = { lastAttempt: null, lastSuccess: null, lastError: null };
  public constructor(private readonly publicClient: ReturnType<typeof createPublicClient>, private readonly walletClient: ReturnType<typeof createWalletClient>, private readonly account: ReturnType<typeof privateKeyToAccount>, private readonly address: Address, private readonly maxAttempts = 4) {}
  public health(): ResolverHealth { return { ...this.state }; }
  public client(): ReturnType<typeof createPublicClient> { return this.publicClient; }
  public contractAddress(): Address { return this.address; }
  public async resolve(id: bigint, roundId: bigint): Promise<{ status: 'submitted' | 'already-resolved'; hash?: Hex }> { this.state.lastAttempt = Date.now(); try { for (let attempt = 0; attempt < this.maxAttempts; attempt++) { try { const simulation = await this.publicClient.simulateContract({ address: this.address, abi: poaAbi, functionName: 'resolve', args: [id, roundId], account: this.account }); const hash = await this.walletClient.writeContract(simulation.request); await this.publicClient.waitForTransactionReceipt({ hash }); this.state.lastSuccess = Date.now(); this.state.lastError = null; return { status: 'submitted', hash }; } catch (cause) { if (isAlreadyResolved(cause)) { this.state.lastSuccess = Date.now(); this.state.lastError = null; return { status: 'already-resolved' }; } if (attempt === this.maxAttempts - 1) throw cause; await delay(250 * 2 ** attempt); } } throw new Error('Resolver exhausted retries'); } catch (cause) { this.state.lastError = cause instanceof Error ? cause.message : 'Resolver failed'; throw cause; } }
}
function isAlreadyResolved(cause: unknown): boolean { if (!(cause instanceof Error)) return false; const message = cause.message.toLowerCase(); return message.includes('alreadyresolved') || message.includes('0x6d5703c2'); }
function delay(ms: number): Promise<void> { return new Promise(resolve => setTimeout(resolve, ms)); }
export function createResolver(env: Readonly<Record<string, string | undefined>>): ResolverBot { const rpc = env.RPC_URL; const key = env.RESOLVER_PRIVATE_KEY as Hex | undefined; const address = env.NEXT_PUBLIC_POA_ADDRESS as Address | undefined; if (!rpc || !key || !address) throw new Error('RPC_URL, RESOLVER_PRIVATE_KEY and NEXT_PUBLIC_POA_ADDRESS are required'); const account = privateKeyToAccount(key); const chain = { id: Number(env.NEXT_PUBLIC_CHAIN_ID ?? 56), name: env.NEXT_PUBLIC_NETWORK_LABEL ?? 'configured network', nativeCurrency: { name: 'native', symbol: 'native', decimals: 18 }, rpcUrls: { default: { http: [rpc] } } }; const publicClient = createPublicClient({ transport: http(rpc), chain }); const walletClient = createWalletClient({ account, transport: http(rpc), chain }); return new ResolverBot(publicClient, walletClient, account, address); }
