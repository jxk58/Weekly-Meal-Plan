// @vitest-environment node
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import * as schema from "./schema";
import { groceryItems, inventoryItems, mealPlanEntries, stores } from "./schema";

// DB-backed: applies the committed migrations to a real Postgres when TEST_DATABASE_URL is set.
const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function connect(url: string) {
  const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  return { client, db: drizzle(client, { schema, casing: "snake_case" }) };
}

type Connection = ReturnType<typeof connect>;

/** The Postgres SQLSTATE behind a failed query (Drizzle wraps the driver error in `cause`). */
async function pgErrorCode(query: PromiseLike<unknown>): Promise<string | undefined> {
  try {
    await query;
  } catch (error: unknown) {
    const cause = error instanceof Error && error.cause !== undefined ? error.cause : error;
    if (typeof cause === "object" && cause !== null && "code" in cause) {
      return String(cause.code);
    }
    throw error;
  }
  return undefined;
}

describe.skipIf(!testDatabaseUrl)("database schema", () => {
  let conn: Connection;
  let costcoId: string;

  beforeAll(async () => {
    conn = connect(testDatabaseUrl!);
    await migrate(conn.db, { migrationsFolder: "drizzle" });
    const [costco] = await conn.db.select().from(stores).where(eq(stores.name, "Costco"));
    costcoId = costco!.id;
  });

  afterEach(async () => {
    const { db } = conn;
    await db.delete(groceryItems);
    await db.delete(inventoryItems);
    await db.delete(mealPlanEntries);
    await db.delete(stores).where(sql`${stores.name} not in ('Costco', 'Trader Joe''s')`);
  });

  afterAll(async () => {
    await conn?.client.end();
  });

  describe("stores", () => {
    it("seeds Costco and Trader Joe's as active stores", async () => {
      const rows = await conn.db.select().from(stores).orderBy(stores.name);
      expect(rows.map(({ name, active }) => ({ name, active }))).toEqual([
        { name: "Costco", active: true },
        { name: "Trader Joe's", active: true },
      ]);
    });

    it("rejects a store name that differs only by case", async () => {
      await expect(pgErrorCode(conn.db.insert(stores).values({ name: "costco" }))).resolves.toBe(
        "23505",
      );
    });

    it("rejects a blank store name", async () => {
      await expect(pgErrorCode(conn.db.insert(stores).values({ name: "  " }))).resolves.toBe(
        "23514",
      );
    });
  });

  describe("meal plan entries", () => {
    it("keeps the date and meal type exactly as saved", async () => {
      const [saved] = await conn.db
        .insert(mealPlanEntries)
        .values({ date: "2026-12-07", mealType: "dinner", mealName: "Tacos" })
        .returning();
      const [loaded] = await conn.db
        .select()
        .from(mealPlanEntries)
        .where(eq(mealPlanEntries.id, saved!.id));
      expect(loaded).toMatchObject({
        date: "2026-12-07",
        mealType: "dinner",
        mealName: "Tacos",
        notes: null,
      });
      expect(loaded!.id).toMatch(/^[0-9a-f-]{36}$/);
    });

    it("allows several meals in the same date and meal type", async () => {
      const { db } = conn;
      await db.insert(mealPlanEntries).values([
        { date: "2026-12-07", mealType: "dinner", mealName: "Salmon" },
        { date: "2026-12-07", mealType: "dinner", mealName: "Salad" },
      ]);
      const slot = await db
        .select({ mealName: mealPlanEntries.mealName })
        .from(mealPlanEntries)
        .where(and(eq(mealPlanEntries.date, "2026-12-07"), eq(mealPlanEntries.mealType, "dinner")));
      expect(slot.map((row) => row.mealName).sort()).toEqual(["Salad", "Salmon"]);
    });

    it("rejects a blank meal name", async () => {
      await expect(
        pgErrorCode(
          conn.db
            .insert(mealPlanEntries)
            .values({ date: "2026-12-07", mealType: "dinner", mealName: " " }),
        ),
      ).resolves.toBe("23514");
    });

    it("rejects a meal type outside the supported set", async () => {
      await expect(
        pgErrorCode(
          conn.client`insert into meal_plan_entries (date, meal_type, meal_name)
            values ('2026-12-07', 'brunch', 'Waffles')`,
        ),
      ).resolves.toBe("22P02");
    });

    it("rejects an invalid calendar date", async () => {
      await expect(
        pgErrorCode(
          conn.db
            .insert(mealPlanEntries)
            .values({ date: "2026-02-30", mealType: "lunch", mealName: "Soup" }),
        ),
      ).resolves.toBe("22008");
    });
  });

  describe("inventory items", () => {
    const milk = {
      name: "Milk",
      quantity: "1.5",
      unit: "gal",
      location: "fridge",
      dateAdded: "2026-12-01",
    } as const;

    it("accepts items without an expiration date", async () => {
      const [saved] = await conn.db.insert(inventoryItems).values(milk).returning();
      expect(saved).toMatchObject({ ...milk, quantity: "1.500", expirationDate: null });
    });

    it("keeps items with the same name as separate rows", async () => {
      const { db } = conn;
      await db.insert(inventoryItems).values([
        { ...milk, expirationDate: "2026-12-10" },
        { ...milk, expirationDate: "2026-12-20" },
      ]);
      await expect(db.$count(inventoryItems, eq(inventoryItems.name, "Milk"))).resolves.toBe(2);
    });

    it("rejects a negative quantity", async () => {
      await expect(
        pgErrorCode(conn.db.insert(inventoryItems).values({ ...milk, quantity: "-1" })),
      ).resolves.toBe("23514");
    });

    it("rejects an unsupported storage location", async () => {
      await expect(
        pgErrorCode(
          conn.client`insert into inventory_items (name, quantity, location, date_added)
            values ('Milk', 1, 'garage', '2026-12-01')`,
        ),
      ).resolves.toBe("22P02");
    });

    it("updates updated_at but not created_at on change", async () => {
      const { db } = conn;
      const [saved] = await db.insert(inventoryItems).values(milk).returning();
      await new Promise((resolve) => setTimeout(resolve, 20));
      const [updated] = await db
        .update(inventoryItems)
        .set({ quantity: "0.5", location: "freezer" })
        .where(eq(inventoryItems.id, saved!.id))
        .returning();
      expect(updated).toMatchObject({ quantity: "0.500", location: "freezer" });
      expect(updated!.createdAt).toEqual(saved!.createdAt);
      expect(updated!.updatedAt.getTime()).toBeGreaterThan(saved!.updatedAt.getTime());
    });
  });

  describe("grocery items", () => {
    it("defaults to not purchased and allows no quantity", async () => {
      const [saved] = await conn.db
        .insert(groceryItems)
        .values({ name: "Bananas", storeId: costcoId })
        .returning();
      expect(saved).toMatchObject({ purchased: false, quantity: null, unit: null, notes: null });
    });

    it("requires an existing store", async () => {
      await expect(
        pgErrorCode(
          conn.db
            .insert(groceryItems)
            .values({ name: "Bananas", storeId: "00000000-0000-4000-8000-000000000000" }),
        ),
      ).resolves.toBe("23503");
    });

    it("blocks deleting a store that still has grocery items", async () => {
      const { db } = conn;
      const [store] = await db.insert(stores).values({ name: "Safeway" }).returning();
      await db.insert(groceryItems).values({ name: "Eggs", storeId: store!.id });
      await expect(pgErrorCode(db.delete(stores).where(eq(stores.id, store!.id)))).resolves.toBe(
        "23503",
      );
    });
  });
});
