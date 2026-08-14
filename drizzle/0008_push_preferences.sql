ALTER TABLE `push_subscriptions_v3` ADD `enabled` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `push_subscriptions_v3` ADD `notice_enabled` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `push_subscriptions_v3` ADD `photo_enabled` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `push_subscriptions_v3` ADD `note_enabled` integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
ALTER TABLE `push_subscriptions_v3` ADD `chat_enabled` integer DEFAULT 1 NOT NULL;
