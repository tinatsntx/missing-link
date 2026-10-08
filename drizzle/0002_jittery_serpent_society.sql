ALTER TABLE `sessions` ADD `play_state` text;--> statement-breakpoint
ALTER TABLE `sessions` ADD `play_revision` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `sessions` ADD `last_move` text;