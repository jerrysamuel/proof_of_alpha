import { createServer } from 'node:http';
import postgres from 'postgres';
import { and, eq, lte } from 'drizzle-orm';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { decodeEventLog, parseAbi, type Address, type Hex } from 'viem';
import * as schema from '../../db/schema';
import { createResolver, findFirstRound, type Round, type ResolverBot } from './resolver';
import { poaAbi } from '../../packages/shared/abi';

const feedAbi = parseAbi([
  'function feeds(bytes32 asset) view returns (address source, uint32 maxStaleness, bool exists, bool enabled)',
]);
const priceFeedAbi = parseAbi([
  'function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)',
  'function getRoundData(uint80 roundId) view returns (uint80, int256, uint256, uint256, uint80)',
]);
type AppDatabase = PostgresJsDatabase<typeof schema>;
type ReadContract = (args: unknown) => Promise<unknown>;
type RunnerHealth = { lastSweep: number | null; expiredSeen: number; lastError: string | null };

export function candidateRoundIds(latestRoundId: bigint, lookback: number): bigint[] {
  const ids: bigint[] = [];
  for (let offset = 0; offset <= lookback; offset++) {
    const id = latestRoundId - BigInt(offset);
    if (id < 0n) break;
    ids.push(id);
  }
  return ids;
}

async function readContract(client: ReturnType<ResolverBot['client']>, args: unknown): Promise<unknown> {
  return (client.readContract as unknown as ReadContract)(args);
}

export async function firstRoundAfter(
  client: ReturnType<ResolverBot['client']>,
  feed: Address,
  expiry: Date,
  lookback: number,
): Promise<Round | undefined> {
  const latest = await readContract(client, { address: feed, abi: priceFeedAbi, functionName: 'latestRoundData' }) as readonly [bigint, bigint, bigint, bigint, bigint];
  const rounds: Round[] = [];
  for (const roundId of candidateRoundIds(latest[0], lookback)) {
    try {
      const round = await readContract(client, { address: feed, abi: priceFeedAbi, functionName: 'getRoundData', args: [roundId] }) as readonly [bigint, bigint, bigint, bigint, bigint];
      if (round[3] > 0n) rounds.push({ id: round[0], updatedAt: Number(round[3]) });
    } catch {
      // Invalid round IDs are normal around Chainlink phase boundaries.
    }
  }
  const expirySeconds = Math.floor(expiry.getTime() / 1000);
  const firstAvailable = findFirstRound(rounds, expirySeconds);
  if (!firstAvailable) return undefined;
  const ordered = [...rounds].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const round of ordered) {
    if (round.updatedAt < expirySeconds) continue;
    if (round.id === 0n) return round;
    try {
      const previous = await readContract(client, { address: feed, abi: priceFeedAbi, functionName: 'getRoundData', args: [round.id - 1n] }) as readonly [bigint, bigint, bigint, bigint, bigint];
      if (previous[3] === 0n || Number(previous[3]) < expirySeconds) return round;
    } catch {
      // A missing predecessor is valid at a Chainlink phase boundary.
      return round;
    }
  }
  return undefined;
}

export class ResolverRunner {
  private readonly state: RunnerHealth = { lastSweep: null, expiredSeen: 0, lastError: null };
  private readonly processing = new Set<number>();
  public constructor(private readonly db: AppDatabase, private readonly bot: ResolverBot, private readonly lookback: number) {}
  public health(): RunnerHealth & ReturnType<ResolverBot['health']> { return { ...this.state, ...this.bot.health() }; }
  public async runOnce(): Promise<void> {
    this.state.lastSweep = Date.now();
    const openCalls = await this.db.select().from(schema.calls).where(and(eq(schema.calls.status, 'open'), lte(schema.calls.expiresAt, new Date())));
    this.state.expiredSeen = openCalls.length;
    for (const call of openCalls) {
      if (this.processing.has(call.id)) continue;
      this.processing.add(call.id);
      try {
        const feedResult = await readContract(this.bot.client(), { address: this.bot.contractAddress(), abi: feedAbi, functionName: 'feeds', args: [call.asset as `0x${string}`] }) as readonly [Address, bigint, boolean, boolean];
        if (!feedResult[2] || !feedResult[3]) continue;
        const round = await firstRoundAfter(this.bot.client(), feedResult[0], call.expiresAt, this.lookback);
        if (round) {
          const result = await this.bot.resolve(BigInt(call.id), round.id);
          if (result.hash) await this.persistResolvedReceipt(call.id, result.hash);
        } else {
          console.log(`[resolver] no eligible Chainlink round yet for call=${call.id}`);
        }
      } catch (cause) {
        this.state.lastError = cause instanceof Error ? cause.message : 'Resolver sweep failed';
        console.error(this.state.lastError);
      } finally {
        this.processing.delete(call.id);
      }
    }
    if (this.state.lastError && this.bot.health().lastError === null) this.state.lastError = null;
  }

  private async persistResolvedReceipt(id: number, hash: Hex): Promise<void> {
    const receipt = await this.bot.client().getTransactionReceipt({ hash });
    const log = receipt.logs.find((candidate) => {
      try {
        return decodeEventLog({ abi: poaAbi, data: candidate.data, topics: [...candidate.topics] as [`0x${string}`, ...`0x${string}`[]] }).eventName === 'CallResolved';
      } catch {
        return false;
      }
    });
    if (!log) throw new Error(`Resolve receipt ${hash} did not contain CallResolved`);
    const decoded = decodeEventLog({ abi: poaAbi, data: log.data, topics: [...log.topics] as [`0x${string}`, ...`0x${string}`[]] });
    if (decoded.eventName !== 'CallResolved' || Number(decoded.args.id) !== id || log.blockNumber === undefined) throw new Error(`Unexpected CallResolved receipt for call ${id}`);
    const block = await this.bot.client().getBlock({ blockNumber: log.blockNumber });
    await this.db.update(schema.calls).set({ exitPrice: decoded.args.exitPrice.toString(), returnBps: Number(decoded.args.returnBps), won: decoded.args.won, status: 'resolved', resolvedAt: new Date(Number(block.timestamp) * 1000), resolveTx: hash }).where(eq(schema.calls.id, id));
    console.log(`[resolver] persisted call=${id} tx=${hash}`);
  }
}

export async function startResolverRunner(env: Readonly<Record<string, string | undefined>> = process.env): Promise<void> {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');
  const sql = postgres(databaseUrl, { max: 2 });
  const db = drizzle(sql, { schema });
  const bot = createResolver(env);
  const runner = new ResolverRunner(db, bot, Number(env.RESOLVER_ROUND_LOOKBACK ?? 1000));
  const interval = Number(env.RESOLVER_POLL_MS ?? 3600000);
  let error = '';
  async function tick() { try { await runner.runOnce(); error = ''; } catch (cause) { error = cause instanceof Error ? cause.message : 'Resolver runner failed'; console.error(error); } }
  await tick();
  const timer = setInterval(() => { void tick(); }, interval);
  const server = createServer((_request, response) => { response.setHeader('content-type', 'application/json'); response.end(JSON.stringify({ ...runner.health(), error })); });
  server.listen(Number(env.RESOLVER_HEALTH_PORT ?? 8788));
  async function shutdown() { clearInterval(timer); server.close(); await sql.end(); process.exit(0); }
  process.on('SIGINT', () => { void shutdown(); });
  process.on('SIGTERM', () => { void shutdown(); });
}

export async function runResolverOnce(env: Readonly<Record<string, string | undefined>> = process.env): Promise<void> {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');
  const sql = postgres(databaseUrl, { max: 2 });
  try {
    const db = drizzle(sql, { schema });
    const bot = createResolver(env);
    const runner = new ResolverRunner(db, bot, Number(env.RESOLVER_ROUND_LOOKBACK ?? 1000));
    await runner.runOnce();
  } finally {
    await sql.end();
  }
}

function main(): Promise<void> {
  return process.argv.includes('--once') ? runResolverOnce() : startResolverRunner();
}

if (process.argv[1]?.endsWith('resolver-runner.ts')) {
  void main().catch((cause: unknown) => {
    console.error(cause instanceof Error ? cause.message : cause);
    process.exitCode = 1;
  });
}
