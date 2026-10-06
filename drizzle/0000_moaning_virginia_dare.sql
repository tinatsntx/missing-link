CREATE TABLE `daily_puzzles` (
	`number` integer PRIMARY KEY NOT NULL,
	`puzzle` text NOT NULL,
	`fingerprint` text NOT NULL,
	`strategy` text NOT NULL,
	`frozen_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `leaderboard` (
	`token` text PRIMARY KEY NOT NULL,
	`nickname` text NOT NULL,
	`posted_at` integer NOT NULL,
	FOREIGN KEY (`token`) REFERENCES `sessions`(`token`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `group_observations` (
	`session_key` text NOT NULL,
	`group_key` text NOT NULL,
	`completed` integer NOT NULL,
	`guesses` integer NOT NULL,
	`hinted` integer NOT NULL,
	`assisted` integer NOT NULL,
	PRIMARY KEY(`session_key`, `group_key`)
);
--> statement-breakpoint
CREATE INDEX `idx_observations_group` ON `group_observations` (`group_key`);--> statement-breakpoint
CREATE TABLE `play_statistics` (
	`session_key` text PRIMARY KEY NOT NULL,
	`number` integer NOT NULL,
	`complete` integer NOT NULL,
	`wrong_links` integer NOT NULL,
	`elapsed_ms` integer NOT NULL,
	`feedback` text
);
--> statement-breakpoint
CREATE INDEX `idx_play_statistics_number` ON `play_statistics` (`number`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`owner_id` text PRIMARY KEY NOT NULL,
	`nickname` text NOT NULL,
	`name_key` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_profiles_reserved_name` ON `profiles` (`name_key`);--> statement-breakpoint
CREATE TABLE `progress` (
	`owner_id` text NOT NULL,
	`number` integer NOT NULL,
	`game` text NOT NULL,
	`run` text,
	`updated_at` integer NOT NULL,
	`revision` integer NOT NULL,
	PRIMARY KEY(`owner_id`, `number`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`token` text PRIMARY KEY NOT NULL,
	`number` integer NOT NULL,
	`fingerprint` text NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`elapsed_ms` integer,
	`division` text,
	`guesses` integer,
	`wrong_links` integer,
	`hints` integer,
	`assists` integer,
	`owner_id` text
);
--> statement-breakpoint
CREATE INDEX `idx_sessions_daily_rank` ON `sessions` (`number`,`division`,`elapsed_ms`);--> statement-breakpoint
CREATE INDEX `idx_sessions_owner` ON `sessions` (`owner_id`,`finished_at`);