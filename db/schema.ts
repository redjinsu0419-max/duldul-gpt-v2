import { sql } from "drizzle-orm";
import { index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users_v3", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull(),
  avatarEmoji: text("avatar_emoji").notNull().default("🙂"),
  homeAddress: text("home_address").notNull().default(""),
  homeLat: real("home_lat"),
  homeLon: real("home_lon"),
  vehicleModel: text("vehicle_model").notNull().default(""),
  vehicleFuel: text("vehicle_fuel").notNull().default(""),
  vehicleEfficiency: real("vehicle_efficiency").notNull().default(0),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const groups = sqliteTable("groups_v3", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  emoji: text("emoji").notNull().default("👥"),
  color: text("color").notNull().default("#11a6a2"),
  ownerId: text("owner_id").notNull(),
  interests: text("interests").notNull().default('["레저","커피","식사","핫플"]'),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

export const groupMembers = sqliteTable("group_members_v3", {
  groupId: text("group_id").notNull(),
  userId: text("user_id").notNull(),
  role: text("role").notNull().default("member"),
  statusMessage: text("status_message").notNull().default(""),
  statusUpdatedAt: text("status_updated_at"),
  joinedAt: text("joined_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  lastSeenAt: text("last_seen_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  lastHeartbeatAt: text("last_heartbeat_at"),
  visitCount: integer("visit_count").notNull().default(0),
  totalAccessSeconds: integer("total_access_seconds").notNull().default(0),
}, (table) => [
  primaryKey({ columns: [table.groupId, table.userId] }),
  index("group_members_user_idx").on(table.userId),
]);

export const groupInvites = sqliteTable("group_invites_v3", {
  token: text("token").primaryKey(),
  groupId: text("group_id").notNull(),
  createdBy: text("created_by").notNull(),
  expiresAt: text("expires_at").notNull(),
  maxUses: integer("max_uses").notNull().default(30),
  useCount: integer("use_count").notNull().default(0),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("group_invites_group_idx").on(table.groupId)]);

export const events = sqliteTable("events_v3", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  groupId: text("group_id").notNull(),
  title: text("title").notNull(),
  eventDate: text("event_date").notNull(),
  eventTime: text("event_time").notNull(),
  place: text("place").notNull().default(""),
  memo: text("memo").notNull().default(""),
  creatorId: text("creator_id").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("events_group_date_idx").on(table.groupId, table.eventDate, table.eventTime)]);

export const eventResponses = sqliteTable("event_responses_v3", {
  eventId: integer("event_id").notNull(),
  userId: text("user_id").notNull(),
  response: text("response").notNull().default("pending"),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [primaryKey({ columns: [table.eventId, table.userId] })]);

export const groupNotes = sqliteTable("group_notes_v3", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  groupId: text("group_id").notNull(),
  userId: text("user_id").notNull(),
  body: text("body").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("notes_group_created_idx").on(table.groupId, table.createdAt)]);

export const records = sqliteTable("records_v3", {
  id: text("id").primaryKey(),
  groupId: text("group_id").notNull(),
  userId: text("user_id").notNull(),
  type: text("type").notNull(),
  title: text("title").notNull().default(""),
  body: text("body").notNull().default(""),
  objectKey: text("object_key"),
  contentType: text("content_type"),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("records_group_created_idx").on(table.groupId, table.createdAt)]);


export const groupNotices = sqliteTable("group_notices_v3", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  groupId: text("group_id").notNull(),
  authorId: text("author_id").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("group_notices_group_idx").on(table.groupId, table.createdAt)]);

export const noticeReads = sqliteTable("notice_reads_v3", {
  groupId: text("group_id").notNull(),
  userId: text("user_id").notNull(),
  readAt: text("read_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [primaryKey({ columns: [table.groupId, table.userId] })]);

export const pushSubscriptions = sqliteTable("push_subscriptions_v3", {
  endpoint: text("endpoint").primaryKey(),
  userId: text("user_id").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  enabled: integer("enabled").notNull().default(1),
  noticeEnabled: integer("notice_enabled").notNull().default(1),
  photoEnabled: integer("photo_enabled").notNull().default(1),
  noteEnabled: integer("note_enabled").notNull().default(1),
  chatEnabled: integer("chat_enabled").notNull().default(1),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
}, (table) => [index("push_subscriptions_user_idx").on(table.userId)]);
