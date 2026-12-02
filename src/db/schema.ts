// Sumber kebenaran: docs/schema.md
import { sqliteTable, integer, text, uniqueIndex, index, check } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

const now = sql`(cast(unixepoch('subsec') * 1000 as integer))`;

export const settings = sqliteTable(
  "settings",
  {
    id: integer("id").primaryKey().default(1),
    dailyLimit: integer("daily_limit").notNull().default(100),
    minDelaySec: integer("min_delay_sec").notNull().default(30),
    maxDelaySec: integer("max_delay_sec").notNull().default(240),
    windowStart: text("window_start").notNull().default("08:00"),
    windowEnd: text("window_end").notNull().default("20:00"),
    timezone: text("timezone").notNull().default("Asia/Jakarta"),
    // tampilkan "sedang mengetik…" sebelum tiap pesan (anti-blokir)
    typingEnabled: integer("typing_enabled", { mode: "boolean" }).notNull().default(true),
    // null = belum pernah diganti -> pakai APP_PASSWORD env atau default "123456"
    passwordHash: text("password_hash"),
    updatedAt: integer("updated_at").notNull().default(now),
  },
  (t) => [
    check("settings_singleton", sql`${t.id} = 1`),
    check("settings_limit", sql`${t.dailyLimit} BETWEEN 1 AND 1000`),
    check("settings_delay", sql`${t.minDelaySec} >= 5 AND ${t.maxDelaySec} >= ${t.minDelaySec} AND ${t.maxDelaySec} <= 3600`),
  ],
);

export const providers = sqliteTable("providers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  baseUrl: text("base_url").notNull(),
  apiKeyEnc: text("api_key_enc").notNull(),
  apiKeyHint: text("api_key_hint").notNull(),
  createdAt: integer("created_at").notNull().default(now),
});

export const models = sqliteTable(
  "models",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    providerId: integer("provider_id")
      .notNull()
      .references(() => providers.id, { onDelete: "cascade" }),
    modelId: text("model_id").notNull(),
    source: text("source", { enum: ["sync", "manual"] }).notNull(),
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [uniqueIndex("models_provider_model").on(t.providerId, t.modelId)],
);

export const attachments = sqliteTable("attachments", {
  id: text("id").primaryKey(),
  filename: text("filename").notNull(),
  mime: text("mime").notNull(),
  kind: text("kind", { enum: ["image", "file"] }).notNull(),
  size: integer("size").notNull(),
  path: text("path").notNull(),
  agentSessionId: text("agent_session_id"), // FK dijaga app (hindari siklus definisi)
  createdAt: integer("created_at").notNull().default(now),
});

export const SESSION_STATUS = ["active", "running", "closed"] as const;
export const agentSessions = sqliteTable(
  "agent_sessions",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull().default("Sesi baru"),
    status: text("status", { enum: SESSION_STATUS }).notNull().default("active"),
    providerId: integer("provider_id").references(() => providers.id, { onDelete: "set null" }),
    modelId: integer("model_id").references(() => models.id, { onDelete: "set null" }),
    draftJson: text("draft_json"),
    campaignId: integer("campaign_id").unique(),
    createdAt: integer("created_at").notNull().default(now),
    updatedAt: integer("updated_at").notNull().default(now),
  },
  (t) => [index("agent_sessions_updated").on(t.updatedAt)],
);

export const agentMessages = sqliteTable(
  "agent_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: text("session_id")
      .notNull()
      .references(() => agentSessions.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["user", "assistant", "tool", "report"] }).notNull(),
    content: text("content").notNull(),
    toolCallsJson: text("tool_calls_json"),
    toolCallId: text("tool_call_id"),
    attachmentId: text("attachment_id").references(() => attachments.id, { onDelete: "set null" }),
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [index("agent_messages_session").on(t.sessionId, t.id)],
);

export const CAMPAIGN_STATUS = [
  "queued",
  "running",
  "paused_user",
  "paused_quota",
  "paused_window",
  "paused_waha",
  "completed",
  "cancelled",
] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUS)[number];
export const ACTIVE_STATUSES: CampaignStatus[] = ["running", "paused_user", "paused_quota", "paused_window", "paused_waha"];

export const campaigns = sqliteTable(
  "campaigns",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    source: text("source", { enum: ["manual", "agent"] }).notNull(),
    agentSessionId: text("agent_session_id").references(() => agentSessions.id, { onDelete: "set null" }),
    attachmentId: text("attachment_id").references(() => attachments.id),
    status: text("status", { enum: CAMPAIGN_STATUS }).notNull().default("queued"),
    total: integer("total").notNull(),
    nextSendAt: integer("next_send_at"),
    createdAt: integer("created_at").notNull().default(now),
    startedAt: integer("started_at"),
    finishedAt: integer("finished_at"),
  },
  (t) => [index("campaigns_status").on(t.status, t.id)],
);

export const ITEM_STATUS = ["pending", "sending", "sent", "delivered", "failed", "cancelled"] as const;
export type ItemStatus = (typeof ITEM_STATUS)[number];

export const campaignItems = sqliteTable(
  "campaign_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    campaignId: integer("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    phone: text("phone").notNull(),
    message: text("message").notNull(),
    status: text("status", { enum: ITEM_STATUS }).notNull().default("pending"),
    error: text("error"),
    errorDetail: text("error_detail"),
    wahaMessageId: text("waha_message_id"),
    sentAt: integer("sent_at"),
    deliveredAt: integer("delivered_at"),
  },
  (t) => [
    uniqueIndex("campaign_items_phone").on(t.campaignId, t.phone),
    index("campaign_items_queue").on(t.campaignId, t.status, t.position),
    index("campaign_items_waha").on(t.wahaMessageId),
    index("campaign_items_sent").on(t.sentAt),
  ],
);
