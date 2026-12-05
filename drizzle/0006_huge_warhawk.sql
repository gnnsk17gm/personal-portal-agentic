CREATE TABLE `payment_cards` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`issuer` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `finance_transactions` ADD `payment_method` text;--> statement-breakpoint
ALTER TABLE `finance_transactions` ADD `payment_card_id` integer REFERENCES payment_cards(id) ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE `recurring_expenses` ADD `payment_method` text;--> statement-breakpoint
ALTER TABLE `recurring_expenses` ADD `payment_card_id` integer REFERENCES payment_cards(id) ON DELETE SET NULL;