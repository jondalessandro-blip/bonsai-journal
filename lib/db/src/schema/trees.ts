import { boolean, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const treesTable = pgTable("trees", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id"),
  name: text("name").notNull(),
  species: text("species"),
  acquiredDate: text("acquired_date"),
  archivedDate: text("archived_date"),
  archiveReason: text("archive_reason"),
  archiveNotes: text("archive_notes"),
  climate: text("climate"),
  foliage: text("foliage"),
  style: text("style"),
  tags: text("tags").array().notNull().default([]),
  notes: text("notes"),
  photoUrl: text("photo_url"),
  coverThumb: text("cover_thumb"),
  stage: text("stage"),
  status: text("status"),
  isDormant: boolean("is_dormant").notNull().default(false),
  dormantSince: timestamp("dormant_since", { withTimezone: true }),
  coverPosition: jsonb("cover_position").$type<{
    x: number;
    y: number;
    zoom: number;
    frame?: "portrait" | "landscape";
    fit?: boolean;
  }>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertTreeSchema = createInsertSchema(treesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertTree = z.infer<typeof insertTreeSchema>;
export type Tree = typeof treesTable.$inferSelect;
