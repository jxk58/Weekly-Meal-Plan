-- Seed the PRD's initial stores (§4.3, D-009). Skips any that already exist, matched
-- case-insensitively through the stores_name_key unique index.
INSERT INTO "stores" ("name") VALUES ('Costco'), ('Trader Joe''s')
ON CONFLICT (lower("name")) DO NOTHING;
