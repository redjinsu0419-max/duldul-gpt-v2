CREATE TABLE `push_config_v3` (
	`id` integer PRIMARY KEY NOT NULL CHECK (`id` = 1),
	`public_key` text NOT NULL,
	`private_key` text NOT NULL,
	`subject` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
