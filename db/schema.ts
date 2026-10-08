import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const daily = sqliteTable('daily_puzzles', {
  number: integer('number').primaryKey(), puzzle: text('puzzle').notNull(),
  fingerprint: text('fingerprint').notNull(), strategy: text('strategy').notNull(),
  frozenAt: integer('frozen_at').notNull(),
});

export const sessions = sqliteTable('sessions', {
  token: text('token').primaryKey(), number: integer('number').notNull(),
  fingerprint: text('fingerprint').notNull(), startedAt: integer('started_at').notNull(),
  finishedAt: integer('finished_at'), elapsedMs: integer('elapsed_ms'),
  division: text('division'), guesses: integer('guesses'), wrongLinks: integer('wrong_links'),
  hints: integer('hints'), assists: integer('assists'), ownerId: text('owner_id'),
  playState: text('play_state'), playRevision: integer('play_revision').notNull().default(0), lastMove: text('last_move'),
}, table => [index('idx_sessions_daily_rank').on(table.number, table.division, table.elapsedMs),
  index('idx_sessions_owner').on(table.ownerId, table.finishedAt)]);

export const leaderboard = sqliteTable('leaderboard', {
  token: text('token').primaryKey().references(() => sessions.token),
  nickname: text('nickname').notNull(), postedAt: integer('posted_at').notNull(),
  ownerId: text('owner_id'), number: integer('number'),
}, table => [uniqueIndex('idx_leaderboard_member_daily').on(table.ownerId, table.number)]);

export const profiles = sqliteTable('profiles', {
  ownerId: text('owner_id').primaryKey(), nickname: text('nickname').notNull(),
  nameKey: text('name_key').notNull(),
}, table => [uniqueIndex('idx_profiles_reserved_name').on(table.nameKey)]);

export const progress = sqliteTable('progress', {
  ownerId: text('owner_id').notNull(), number: integer('number').notNull(),
  game: text('game').notNull(), run: text('run'), updatedAt: integer('updated_at').notNull(),
  revision: integer('revision').notNull(),
}, table => [primaryKey({ columns: [table.ownerId, table.number] })]);

export const observations = sqliteTable('group_observations', {
  sessionKey: text('session_key').notNull(), groupKey: text('group_key').notNull(),
  completed: integer('completed').notNull(), guesses: integer('guesses').notNull(),
  hinted: integer('hinted').notNull(), assisted: integer('assisted').notNull(),
}, table => [primaryKey({ columns: [table.sessionKey, table.groupKey] }),
  index('idx_observations_group').on(table.groupKey)]);

export const plays = sqliteTable('play_statistics', {
  sessionKey: text('session_key').primaryKey(), number: integer('number').notNull(),
  complete: integer('complete').notNull(), wrongLinks: integer('wrong_links').notNull(),
  elapsedMs: integer('elapsed_ms').notNull(), feedback: text('feedback'),
}, table => [index('idx_play_statistics_number').on(table.number)]);
