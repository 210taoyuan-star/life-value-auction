import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const rooms = sqliteTable("rooms", {
  id: text("id").primaryKey(),
  hostKey: text("host_key").notNull(),
  status: text("status").notNull().default("lobby"),
  itemIndex: integer("item_index").notNull().default(0),
  currentPrice: integer("current_price").notNull().default(0),
  leaderId: text("leader_id"),
  deadlineAt: integer("deadline_at"),
  hardDeadlineAt: integer("hard_deadline_at"),
  version: integer("version").notNull().default(0),
  createdAt: integer("created_at").notNull(),
});

export const players = sqliteTable("players", {
  id: text("id").primaryKey(),
  roomId: text("room_id").notNull(),
  name: text("name").notNull(),
  remaining: integer("remaining").notNull().default(1_000_000),
  spent: integer("spent").notNull().default(0),
  isHost: integer("is_host").notNull().default(0),
  allocationJson: text("allocation_json"),
});

export const results = sqliteTable("auction_results", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  roomId: text("room_id").notNull(),
  itemIndex: integer("item_index").notNull(),
  winnerId: text("winner_id"),
  winnerName: text("winner_name"),
  price: integer("price").notNull().default(0),
}, (table) => [uniqueIndex("auction_result_once_per_item").on(table.roomId, table.itemIndex)]);
