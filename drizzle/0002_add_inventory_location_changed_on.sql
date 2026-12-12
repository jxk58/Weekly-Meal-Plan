ALTER TABLE "inventory_items" ADD COLUMN "location_changed_on" date;--> statement-breakpoint
ALTER TABLE "inventory_items" ADD COLUMN "previous_location" "storage_location";