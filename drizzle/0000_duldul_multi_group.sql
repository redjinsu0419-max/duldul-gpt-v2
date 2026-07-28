CREATE TABLE `users_v3` (
  `id` text PRIMARY KEY NOT NULL,
  `display_name` text NOT NULL,
  `avatar_emoji` text DEFAULT '🙂' NOT NULL,
  `created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
  `updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `groups_v3` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `emoji` text DEFAULT '👥' NOT NULL,
  `color` text DEFAULT '#11a6a2' NOT NULL,
  `owner_id` text NOT NULL,
  `created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `group_members_v3` (
  `group_id` text NOT NULL,
  `user_id` text NOT NULL,
  `role` text DEFAULT 'member' NOT NULL,
  `status_message` text DEFAULT '' NOT NULL,
  `joined_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
  `last_seen_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY(`group_id`,`user_id`)
);
--> statement-breakpoint
CREATE INDEX `group_members_user_idx` ON `group_members_v3` (`user_id`);
--> statement-breakpoint
CREATE TABLE `group_invites_v3` (
  `token` text PRIMARY KEY NOT NULL,
  `group_id` text NOT NULL,
  `created_by` text NOT NULL,
  `expires_at` text NOT NULL,
  `max_uses` integer DEFAULT 30 NOT NULL,
  `use_count` integer DEFAULT 0 NOT NULL,
  `created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `group_invites_group_idx` ON `group_invites_v3` (`group_id`);
--> statement-breakpoint
CREATE TABLE `events_v3` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `group_id` text NOT NULL,
  `title` text NOT NULL,
  `event_date` text NOT NULL,
  `event_time` text NOT NULL,
  `place` text DEFAULT '' NOT NULL,
  `memo` text DEFAULT '' NOT NULL,
  `creator_id` text NOT NULL,
  `created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
  `updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `events_group_date_idx` ON `events_v3` (`group_id`,`event_date`,`event_time`);
--> statement-breakpoint
CREATE TABLE `event_responses_v3` (
  `event_id` integer NOT NULL,
  `user_id` text NOT NULL,
  `response` text DEFAULT 'pending' NOT NULL,
  `updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
  PRIMARY KEY(`event_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `group_notes_v3` (
  `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  `group_id` text NOT NULL,
  `user_id` text NOT NULL,
  `body` text NOT NULL,
  `created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `notes_group_created_idx` ON `group_notes_v3` (`group_id`,`created_at`);
--> statement-breakpoint
CREATE TABLE `records_v3` (
  `id` text PRIMARY KEY NOT NULL,
  `group_id` text NOT NULL,
  `user_id` text NOT NULL,
  `type` text NOT NULL,
  `title` text DEFAULT '' NOT NULL,
  `body` text DEFAULT '' NOT NULL,
  `object_key` text,
  `content_type` text,
  `created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `records_group_created_idx` ON `records_v3` (`group_id`,`created_at`);
