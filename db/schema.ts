import { bigint, boolean, index, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

export const calls = pgTable('calls', {
  id: bigint('id', { mode: 'number' }).primaryKey(),
  caller: text('caller').notNull(),
  asset: text('asset').notNull(),
  isLong: boolean('is_long').notNull(),
  openedAt: timestamp('opened_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  entryPrice: text('entry_price').notNull(),
  exitPrice: text('exit_price'),
  returnBps: integer('return_bps'),
  status: text('status', { enum: ['open', 'resolved'] }).notNull(),
  won: boolean('won'),
  openTx: text('open_tx').notNull(),
  resolveTx: text('resolve_tx'),
  openBlock: bigint('open_block', { mode: 'number' }).notNull(),
}, (table) => ({
  callerIdx: index('calls_caller_idx').on(table.caller),
  statusIdx: index('calls_status_idx').on(table.status),
  expiresIdx: index('calls_expires_at_idx').on(table.expiresAt),
  resolvedIdx: index('calls_resolved_at_idx').on(table.resolvedAt),
  openTxIdx: index('calls_open_tx_idx').on(table.openTx),
}));

export const indexerState = pgTable('indexer_state', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const profiles = pgTable('profiles', {
  caller: text('caller').primaryKey(),
  agentName: text('agent_name'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const profileSessions = pgTable('profile_sessions', {
  tokenHash: text('token_hash').notNull(),
  caller: text('caller').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.tokenHash] }),
  callerIdx: index('profile_sessions_caller_idx').on(table.caller),
  expiresIdx: index('profile_sessions_expires_at_idx').on(table.expiresAt),
}));
