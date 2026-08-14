import { database } from "../../../lib/runtime";
import { pushPublicKey, removePushSubscription, savePushSubscription, updatePushPreferences, type StoredPushSubscription } from "../../../lib/push";

function clean(value: unknown, max = 500) { return String(value ?? "").trim().slice(0, max); }
function error(message: string, status = 400) { return Response.json({ error: message }, { status }); }

export async function GET() {
  const publicKey = await pushPublicKey();
  return Response.json({ enabled: Boolean(publicKey), publicKey });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const userId = clean(body.userId, 80);
    if (!userId || !await database().prepare("SELECT 1 AS ok FROM users_v3 WHERE id=?").bind(userId).first()) return error("사용자 정보를 확인해 주세요.", 403);
    const subscription = body.subscription as StoredPushSubscription | undefined;
    const endpoint = clean(subscription?.endpoint || body.endpoint, 2000);
    if (body.action === "unsubscribe") { if (endpoint) await removePushSubscription(endpoint); return Response.json({ ok: true }); }
    if (body.action === "preferences") {
      if (!endpoint) return error("알림 기기 정보를 확인해 주세요.");
      const preferences = await updatePushPreferences(userId, endpoint, body.preferences);
      return Response.json({ ok: true, preferences });
    }
    const p256dh = clean(subscription?.keys?.p256dh, 500); const auth = clean(subscription?.keys?.auth, 500);
    if (!await pushPublicKey()) return error("알림 서버 설정이 아직 완료되지 않았어요.", 503);
    if (!endpoint || !p256dh || !auth) return error("알림 기기 정보를 확인해 주세요.");
    const preferences = await savePushSubscription(userId, { endpoint, keys: { p256dh, auth } });
    return Response.json({ ok: true, preferences });
  } catch (cause) {
    return error(cause instanceof Error ? cause.message : "알림을 연결하지 못했어요.", 500);
  }
}
