CREATE TABLE `ai_config_v3` (
	`id` integer PRIMARY KEY NOT NULL CHECK (`id` = 1),
	`gemini_api_key` text NOT NULL,
	`groq_api_key` text NOT NULL,
	`naver_client_id` text NOT NULL DEFAULT '',
	`naver_client_secret` text NOT NULL DEFAULT '',
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ai_setup_tokens_v3` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO `ai_setup_tokens_v3` (`token_hash`) VALUES ('c3164089267af7b01956c8012810b6d4cdc2dba87eaf23fb5b302f08bc4a9a94');
