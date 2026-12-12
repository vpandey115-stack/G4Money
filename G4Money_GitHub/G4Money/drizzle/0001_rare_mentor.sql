CREATE TABLE `recipient_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`owner` text NOT NULL,
	`recipient` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recipient_accounts_email_unique` ON `recipient_accounts` (`email`);--> statement-breakpoint
CREATE INDEX `idx_recipient_accounts_owner` ON `recipient_accounts` (`owner`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_recipient_accounts_owner_recipient` ON `recipient_accounts` (`owner`,`recipient`);