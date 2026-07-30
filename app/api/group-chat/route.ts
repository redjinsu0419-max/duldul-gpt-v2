import { database } from "../../../lib/runtime";

function clean(value: unknown, max = 500) { return String(value ?? "").trim().slice(0, max); }
function error(message: string, status = 400) { return Response.json({ error: message }, { status }); }

async function ensureChatTable() {
  const db = database();
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS group_chat_messages_v3 (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS group_chat_group_idx ON group_chat_messages_v3(group_id,id)"),
  ]);
}

async function isMember(groupId: string, userId: string) {
  return Boolean(await database().prepare("SELECT 1 FROM group_members_v3 WHERE group_id=? AND user_id=?").bind(groupId, userId).first());
}

async function listMessages(groupId: string) {
  const result = await database().prepare(`SELECT c.id,c.group_id,c.user_id,c.body,c.created_at,u.display_name,u.avatar_emoji
    FROM (SELECT * FROM group_chat_messages_v3 WHERE group_id=? ORDER BY id DESC LIMIT 200) c
    JOIN users_v3 u ON u.id=c.user_id ORDER BY c.id ASC`).bind(groupId).all();
  return result.results || [];
}

export async function GET(request: Request) {
  try {
    await ensureChatTable();
    const url = new URL(request.url);
    const groupId = clean(url.searchParams.get("groupId"), 80);
    const userId = clean(url.searchParams.get("userId"), 80);
    if (!groupId || !userId) return error("모임과 사용자 정보를 확인해 주세요.");
    if (!await isMember(groupId, userId)) return error("이 모임의 채팅을 볼 수 없어요.", 403);
    return Response.json({ messages: await listMessages(groupId) });
  } catch (err) { return error(err instanceof Error ? err.message : "채팅을 불러오지 못했어요.", 500); }
}

export async function POST(request: Request) {
  try {
    await ensureChatTable();
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const groupId = clean(body.groupId, 80);
    const userId = clean(body.userId, 80);
    const text = clean(body.body, 500);
    if (!groupId || !userId) return error("모임과 사용자 정보를 확인해 주세요.");
    if (!text) return error("메시지를 입력해 주세요.");
    if (!await isMember(groupId, userId)) return error("이 모임에 메시지를 보낼 수 없어요.", 403);
    await database().prepare("INSERT INTO group_chat_messages_v3(group_id,user_id,body) VALUES(?,?,?)").bind(groupId, userId, text).run();
    return Response.json({ messages: await listMessages(groupId) }, { status: 201 });
  } catch (err) { return error(err instanceof Error ? err.message : "메시지를 보내지 못했어요.", 500); }
}
