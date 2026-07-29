ALTER TABLE `users_v3` ADD COLUMN `home_address` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `users_v3` ADD COLUMN `home_lat` real;
--> statement-breakpoint
ALTER TABLE `users_v3` ADD COLUMN `home_lon` real;
--> statement-breakpoint
ALTER TABLE `users_v3` ADD COLUMN `vehicle_model` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `users_v3` ADD COLUMN `vehicle_fuel` text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE `users_v3` ADD COLUMN `vehicle_efficiency` real DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `groups_v3` ADD COLUMN `interests` text DEFAULT '["레저","커피","식사","핫플"]' NOT NULL;
--> statement-breakpoint
ALTER TABLE `group_members_v3` ADD COLUMN `status_updated_at` text;
--> statement-breakpoint
ALTER TABLE `group_members_v3` ADD COLUMN `last_heartbeat_at` text;
--> statement-breakpoint
ALTER TABLE `group_members_v3` ADD COLUMN `visit_count` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
ALTER TABLE `group_members_v3` ADD COLUMN `total_access_seconds` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE TABLE `group_notices_v3` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `group_id` text NOT NULL,
  `author_id` text NOT NULL,
  `title` text NOT NULL,
  `body` text DEFAULT '' NOT NULL,
  `created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `group_notices_group_idx` ON `group_notices_v3` (`group_id`,`created_at`);
--> statement-breakpoint
CREATE TABLE `notice_reads_v3` (
  `group_id` text NOT NULL,
  `user_id` text NOT NULL,
  `read_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY(`group_id`,`user_id`)
);
