CREATE TABLE IF NOT EXISTS `group_chat_messages_v3` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`group_id` text NOT NULL,
	`user_id` text NOT NULL,
	`body` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `group_chat_group_idx` ON `group_chat_messages_v3` (`group_id`,`id`);
