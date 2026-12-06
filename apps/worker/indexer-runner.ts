import { createServer } from 'node:http';
import { createIndexer } from './indexer';

function indexerConfigInterval(values: Readonly<Record<string, string | undefined>>): number { return Number(values.LOG_POLL_MS ?? 5000); }

export async function runIndexerOnce(env: Readonly<Record<string, string | undefined>> = process.env): Promise<void> {
  const { indexer, close } = createIndexer(env);
  try {
    await indexer.initialize();
    await indexer.runOnce();
  } finally {
    await close();
  }
}

export async function startIndexerRunner(env: Readonly<Record<string, string | undefined>> = process.env): Promise<void> {
  const { indexer, close } = createIndexer(env);
  let error = '';
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try { await indexer.runOnce(); error = ''; }
    catch (cause) { error = cause instanceof Error ? cause.message : 'Indexer failed'; console.error(error); }
    finally { running = false; }
  }
  await indexer.initialize();
  await tick();
  const timer = setInterval(() => { void tick(); }, indexerConfigInterval(env));
  const server = createServer((_request, response) => { response.setHeader('content-type', 'application/json'); response.end(JSON.stringify({ ...indexer.health(), error })); });
  server.listen(Number(env.WORKER_HEALTH_PORT ?? 8787));
  async function shutdown() { clearInterval(timer); server.close(); await close(); process.exit(0); }
  process.on('SIGINT', () => { void shutdown(); }); process.on('SIGTERM', () => { void shutdown(); });
}

function main(): Promise<void> {
  return process.argv.includes('--once') ? runIndexerOnce() : startIndexerRunner();
}

if (process.argv[1]?.endsWith('indexer-runner.ts')) {
  void main().catch((cause: unknown) => {
    console.error(cause instanceof Error ? cause.message : cause);
    process.exitCode = 1;
  });
}
