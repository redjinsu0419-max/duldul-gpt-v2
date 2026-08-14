import webpush from "web-push";
import { database, runtimeSecrets } from "./runtime";

export type StoredPushSubscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

export type PushCategory = "notice" | "photo" | "note" | "chat";
export type PushPreferences = {
  enabled: boolean;
  notice: boolean;
  photo: boolean;
  note: boolean;
  chat: boolean;
};

export const defaultPushPreferences: PushPreferences = {
  enabled: true,
  notice: true,
  photo: true,
  note: true,
  chat: true,
};

function bool(value: unknown, fallback = true) {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  return fallback;
}

export function normalizePushPreferences(value: unknown): PushPreferences {
  const input = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    enabled: bool(input.enabled),
    notice: bool(input.notice),
    photo: bool(input.photo),
    note: bool(input.note),
    chat: bool(input.chat),
  };
}

export async function ensurePushTable() {
  const db = database();
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS push_subscriptions_v3 (
      endpoint TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      notice_enabled INTEGER NOT NULL DEFAULT 1,
      photo_enabled INTEGER NOT NULL DEFAULT 1,
      note_enabled INTEGER NOT NULL DEFAULT 1,
      chat_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions_v3(user_id)"),
    db.prepare(`CREATE TABLE IF NOT EXISTS push_config_v3 (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      public_key TEXT NOT NULL,
      private_key TEXT NOT NULL,
      subject TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
  ]);
}

export async function pushConfig() {
  const configured = runtimeSecrets();
  if (configured.vapidPublicKey && configured.vapidPrivateKey) {
    return { publicKey: configured.vapidPublicKey, privateKey: configured.vapidPrivateKey, subject: "mailto:notifications@duldul.app" };
  }
  await ensurePushTable();
  const existing = await database().prepare("SELECT public_key,private_key,subject FROM push_config_v3 WHERE id=1").first<{
    public_key: string; private_key: string; subject: string;
  }>();
  if (existing) return { publicKey: existing.public_key, privateKey: existing.private_key, subject: existing.subject };
  const generated = webpush.generateVAPIDKeys();
  await database().prepare(`INSERT OR IGNORE INTO push_config_v3(id,public_key,private_key,subject)
    VALUES(1,?,?,?)`).bind(generated.publicKey, generated.privateKey, "mailto:notifications@duldul.app").run();
  const saved = await database().prepare("SELECT public_key,private_key,subject FROM push_config_v3 WHERE id=1").first<{
    public_key: string; private_key: string; subject: string;
  }>();
  if (!saved) throw new Error("알림 서버 키를 준비하지 못했어요.");
  return { publicKey: saved.public_key, privateKey: saved.private_key, subject: saved.subject };
}

export async function pushPublicKey() { return (await pushConfig()).publicKey; }

export async function savePushSubscription(userId: string, subscription: StoredPushSubscription) {
  await ensurePushTable();
  await database().prepare(`INSERT INTO push_subscriptions_v3(endpoint,user_id,p256dh,auth,updated_at)
    VALUES(?,?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,p256dh=excluded.p256dh,
      auth=excluded.auth,updated_at=CURRENT_TIMESTAMP`)
    .bind(subscription.endpoint, userId, subscription.keys.p256dh, subscription.keys.auth).run();
  return getPushPreferences(userId, subscription.endpoint);
}

export async function getPushPreferences(userId: string, endpoint: string) {
  await ensurePushTable();
  const row = await database().prepare(`SELECT enabled,notice_enabled,photo_enabled,note_enabled,chat_enabled
    FROM push_subscriptions_v3 WHERE endpoint=? AND user_id=?`).bind(endpoint, userId).first<{
      enabled: number; notice_enabled: number; photo_enabled: number; note_enabled: number; chat_enabled: number;
    }>();
  if (!row) return defaultPushPreferences;
  return {
    enabled: Boolean(row.enabled),
    notice: Boolean(row.notice_enabled),
    photo: Boolean(row.photo_enabled),
    note: Boolean(row.note_enabled),
    chat: Boolean(row.chat_enabled),
  } satisfies PushPreferences;
}

export async function updatePushPreferences(userId: string, endpoint: string, value: unknown) {
  await ensurePushTable();
  const preferences = normalizePushPreferences(value);
  await database().prepare(`UPDATE push_subscriptions_v3 SET enabled=?,notice_enabled=?,photo_enabled=?,note_enabled=?,chat_enabled=?,updated_at=CURRENT_TIMESTAMP
    WHERE endpoint=? AND user_id=?`).bind(
      Number(preferences.enabled), Number(preferences.notice), Number(preferences.photo), Number(preferences.note), Number(preferences.chat), endpoint, userId,
    ).run();
  return preferences;
}

export async function removePushSubscription(endpoint: string) {
  await ensurePushTable();
  await database().prepare("DELETE FROM push_subscriptions_v3 WHERE endpoint=?").bind(endpoint).run();
}

export async function sendGroupPush(groupId: string, excludeUserId: string, category: PushCategory, payload: Record<string, unknown>) {
  const config = await pushConfig();
  await ensurePushTable();
  webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  const preferenceColumn = {
    notice: "notice_enabled",
    photo: "photo_enabled",
    note: "note_enabled",
    chat: "chat_enabled",
  }[category];
  const rows = await database().prepare(`SELECT DISTINCT p.endpoint,p.p256dh,p.auth
    FROM push_subscriptions_v3 p JOIN group_members_v3 m ON m.user_id=p.user_id
    WHERE m.group_id=? AND p.user_id<>? AND p.enabled=1 AND p.${preferenceColumn}=1`).bind(groupId, excludeUserId).all<{
      endpoint: string; p256dh: string; auth: string;
    }>();
  const subscriptions = (rows.results || []) as Array<{ endpoint: string; p256dh: string; auth: string }>;
  await Promise.all(subscriptions.map(async (row) => {
    try {
      await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, JSON.stringify({ ...payload, category }));
    } catch (cause) {
      const statusCode = (cause as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) await removePushSubscription(row.endpoint);
      else console.warn("둘둘 푸시 전송 실패", statusCode || cause);
    }
  }));
}
