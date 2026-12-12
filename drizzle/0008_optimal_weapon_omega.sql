CREATE TABLE `gas_favorite_stations` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`brand` text NOT NULL,
	`station_name` text NOT NULL,
	`area` text DEFAULT '' NOT NULL,
	`primary_fuel` text DEFAULT 'regular' NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `gas_market_forecasts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`forecast_date` text NOT NULL,
	`trend` text NOT NULL,
	`action_label` text NOT NULL,
	`expected_delta_yen` integer NOT NULL,
	`summary` text NOT NULL,
	`national_regular_avg` real,
	`sources_json` text DEFAULT '[]' NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gas_market_forecasts_date_uidx` ON `gas_market_forecasts` (`forecast_date`);--> statement-breakpoint
CREATE TABLE `gas_station_prices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`station_id` integer NOT NULL,
	`fetched_date` text NOT NULL,
	`regular_price` real,
	`high_octane_price` real,
	`diesel_price` real,
	`regular_diff` real,
	`high_octane_diff` real,
	`diesel_diff` real,
	`source_note` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`station_id`) REFERENCES `gas_favorite_stations`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `gas_station_prices_station_date_uidx` ON `gas_station_prices` (`station_id`,`fetched_date`);