ALTER TABLE `recurring_expenses` ADD `frequency` text DEFAULT 'monthly' NOT NULL;--> statement-breakpoint
ALTER TABLE `recurring_expenses` ADD `month_of_year` integer;