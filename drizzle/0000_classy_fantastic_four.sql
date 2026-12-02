CREATE TABLE `players` (
	`id` text PRIMARY KEY NOT NULL,
	`room_id` text NOT NULL,
	`name` text NOT NULL,
	`remaining` integer DEFAULT 1000000 NOT NULL,
	`spent` integer DEFAULT 0 NOT NULL,
	`is_host` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `auction_results` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`room_id` text NOT NULL,
	`item_index` integer NOT NULL,
	`winner_id` text,
	`winner_name` text,
	`price` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`host_key` text NOT NULL,
	`status` text DEFAULT 'lobby' NOT NULL,
	`item_index` integer DEFAULT 0 NOT NULL,
	`current_price` integer DEFAULT 0 NOT NULL,
	`leader_id` text,
	`version` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
