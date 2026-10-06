ALTER TABLE `leaderboard` ADD `owner_id` text;--> statement-breakpoint
ALTER TABLE `leaderboard` ADD `number` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_leaderboard_member_daily` ON `leaderboard` (`owner_id`,`number`);