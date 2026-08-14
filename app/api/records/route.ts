import { bucket, database } from "../../../lib/runtime";
import { sendGroupPush } from "../../../lib/push";

function clean(value: unknown, max = 120) {
  return String(value ?? "").trim().slice(0, max);
}
function bad(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
async function ensure() {
  await database().batch([
    database().prepare(`CREATE TABLE IF NOT EXISTS records_v3 (
      id TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      object_key TEXT,
      content_type TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    database().prepare("CREATE INDEX IF NOT EXISTS records_group_created_idx ON records_v3(group_id,created_at)"),
  ]);
}
async function allowed(groupId: string, userId: string) {
  return Boolean(await database().prepare("SELECT 1 AS ok FROM group_members_v3 WHERE group_id=? AND user_id=?")
    .bind(groupId, userId).first());
}
async function list(groupId: string) {
  const rows = await database().prepare(`SELECT r.id,r.group_id,r.user_id,r.type,r.title,r.body,r.content_type,r.created_at,
    u.display_name,u.avatar_emoji FROM records_v3 r JOIN users_v3 u ON u.id=r.user_id
    WHERE r.group_id=? ORDER BY r.created_at DESC LIMIT 100`).bind(groupId).all();
  return { records: rows.results };
}
function decodeDataUrl(dataUrl: string) {
  const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!match) throw new Error("사진 형식을 확인해 주세요.");
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return { bytes, contentType: match[1] };
}
export async function GET(request: Request) {
  try {
    await ensure();
    const url = new URL(request.url);
    const groupId = clean(url.searchParams.get("groupId"), 80);
    const userId = clean(url.searchParams.get("userId"), 80);
    if (!groupId || !userId || !await allowed(groupId, userId)) return bad("모임을 확인해 주세요.", 403);
    return Response.json(await list(groupId));
  } catch (error) {
    return bad(error instanceof Error ? error.message : "기록을 불러오지 못했어요.", 500);
  }
}
export async function POST(request: Request) {
  try {
    await ensure();
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const groupId = clean(body.groupId, 80);
    const userId = clean(body.userId, 80);
    const type = clean(body.type, 20);
    if (!groupId || !userId || !await allowed(groupId, userId)) return bad("모임을 확인해 주세요.", 403);
    const id = `record_${crypto.randomUUID().replaceAll("-", "")}`;
    const title = clean(body.title, 80);
    if (type === "text") {
      const text = clean(body.body, 1200);
      if (!text) return bad("기록 내용을 입력해 주세요.");
      await database().prepare("INSERT INTO records_v3(id,group_id,user_id,type,title,body) VALUES(?,?,?,'text',?,?)")
        .bind(id, groupId, userId, title || "우리의 기록", text).run();
      return Response.json(await list(groupId), { status: 201 });
    }
    if (type === "photo") {
      const dataUrl = String(body.dataUrl ?? "");
      const { bytes, contentType } = decodeDataUrl(dataUrl);
      if (bytes.byteLength > 4_500_000) return bad("사진이 너무 커요. 다시 선택해 주세요.");
      const objectKey = `groups/${groupId}/${id}`;
      await bucket().put(objectKey, bytes, { httpMetadata: { contentType } });
      await database().prepare(`INSERT INTO records_v3
        (id,group_id,user_id,type,title,object_key,content_type) VALUES(?,?,?,'photo',?,?,?)`)
        .bind(id, groupId, userId, title || "사진 기록", objectKey, contentType).run();
      const context = await database().prepare(`SELECT g.name AS group_name,u.display_name
        FROM groups_v3 g JOIN users_v3 u ON u.id=? WHERE g.id=?`).bind(userId, groupId)
        .first<{ group_name: string; display_name: string }>();
      await sendGroupPush(groupId, userId, "photo", {
        title: `${context?.group_name || "둘둘"} 새 사진`,
        body: `${context?.display_name || "모임원"}님이 ${title || "사진"}을 올렸어요.`,
        url: "/?tab=records",
        tag: `duldul-photo-${groupId}`,
      }).catch((pushError) => console.warn("사진 푸시를 보내지 못했어요.", pushError));
      return Response.json(await list(groupId), { status: 201 });
    }
    return bad("기록 종류를 확인해 주세요.");
  } catch (error) {
    return bad(error instanceof Error ? error.message : "기록을 저장하지 못했어요.", 500);
  }
}
export async function DELETE(request: Request) {
  try {
    await ensure();
    const url = new URL(request.url);
    const id = clean(url.searchParams.get("id"), 80);
    const userId = clean(url.searchParams.get("userId"), 80);
    const row = await database().prepare("SELECT group_id,user_id,object_key FROM records_v3 WHERE id=?")
      .bind(id).first<{ group_id: string; user_id: string; object_key?: string }>();
    if (!row || row.user_id !== userId || !await allowed(row.group_id, userId)) return bad("삭제할 기록을 확인해 주세요.", 403);
    if (row.object_key) await bucket().delete(row.object_key);
    await database().prepare("DELETE FROM records_v3 WHERE id=?").bind(id).run();
    return Response.json(await list(row.group_id));
  } catch (error) {
    return bad(error instanceof Error ? error.message : "기록을 삭제하지 못했어요.", 500);
  }
}
