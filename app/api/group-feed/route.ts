import { database } from "../../../lib/runtime";
import { sendGroupPush } from "../../../lib/push";

function clean(value: unknown, max = 120) {
  return String(value ?? "").trim().slice(0, max);
}
function bad(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
async function ensure() {
  const db = database();
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS events_v3 (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id TEXT NOT NULL,
      title TEXT NOT NULL,
      event_date TEXT NOT NULL,
      event_time TEXT NOT NULL,
      place TEXT NOT NULL DEFAULT '',
      memo TEXT NOT NULL DEFAULT '',
      creator_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS event_responses_v3 (
      event_id INTEGER NOT NULL,
      user_id TEXT NOT NULL,
      response TEXT NOT NULL DEFAULT 'pending',
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(event_id,user_id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS group_notes_v3 (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS events_group_date_idx ON events_v3(group_id,event_date,event_time)"),
    db.prepare("CREATE INDEX IF NOT EXISTS notes_group_created_idx ON group_notes_v3(group_id,created_at)"),
  ]);
}
async function allowed(groupId: string, userId: string) {
  return Boolean(await database().prepare("SELECT 1 AS ok FROM group_members_v3 WHERE group_id=? AND user_id=?")
    .bind(groupId, userId).first());
}
async function load(groupId: string) {
  const db = database();
  const [events, responses, notes] = await Promise.all([
    db.prepare("SELECT * FROM events_v3 WHERE group_id=? ORDER BY event_date ASC,event_time ASC").bind(groupId).all(),
    db.prepare(`SELECT r.event_id,r.user_id,r.response,r.updated_at,u.display_name,u.avatar_emoji
      FROM event_responses_v3 r JOIN users_v3 u ON u.id=r.user_id
      JOIN events_v3 e ON e.id=r.event_id WHERE e.group_id=?`).bind(groupId).all(),
    db.prepare(`SELECT n.id,n.group_id,n.user_id,n.body,n.created_at,u.display_name,u.avatar_emoji
      FROM group_notes_v3 n JOIN users_v3 u ON u.id=n.user_id
      WHERE n.group_id=? ORDER BY n.id DESC LIMIT 30`).bind(groupId).all(),
  ]);
  return { events: events.results, responses: responses.results, notes: notes.results };
}
export async function GET(request: Request) {
  try {
    await ensure();
    const url = new URL(request.url);
    const groupId = clean(url.searchParams.get("groupId"), 80);
    const userId = clean(url.searchParams.get("userId"), 80);
    if (!groupId || !userId || !await allowed(groupId, userId)) return bad("모임을 확인해 주세요.", 403);
    return Response.json(await load(groupId));
  } catch (error) {
    return bad(error instanceof Error ? error.message : "모임 내용을 불러오지 못했어요.", 500);
  }
}
export async function POST(request: Request) {
  try {
    await ensure();
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const groupId = clean(body.groupId, 80);
    const userId = clean(body.userId, 80);
    const action = clean(body.action, 30);
    if (!groupId || !userId || !await allowed(groupId, userId)) return bad("모임을 확인해 주세요.", 403);
    const db = database();
    if (action === "createEvent") {
      const title = clean(body.title, 80);
      const eventDate = clean(body.eventDate, 10);
      const eventTime = clean(body.eventTime, 5);
      const place = clean(body.place, 120);
      const memo = clean(body.memo, 400);
      if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || !/^\d{2}:\d{2}$/.test(eventTime)) {
        return bad("일정 제목, 날짜와 시간을 확인해 주세요.");
      }
      const result = await db.prepare(`INSERT INTO events_v3
        (group_id,title,event_date,event_time,place,memo,creator_id) VALUES(?,?,?,?,?,?,?)`)
        .bind(groupId, title, eventDate, eventTime, place, memo, userId).run();
      const eventId = Number(result.meta.last_row_id);
      await db.prepare("INSERT INTO event_responses_v3(event_id,user_id,response) VALUES(?,?,'going')")
        .bind(eventId, userId).run();
      return Response.json(await load(groupId), { status: 201 });
    }
    if (action === "respond") {
      const eventId = Number(body.eventId);
      const response = clean(body.response, 20);
      if (!Number.isInteger(eventId) || !["going", "pending", "declined"].includes(response)) return bad("참석 응답을 확인해 주세요.");
      const event = await db.prepare("SELECT 1 AS ok FROM events_v3 WHERE id=? AND group_id=?").bind(eventId, groupId).first();
      if (!event) return bad("일정을 찾지 못했어요.", 404);
      await db.prepare(`INSERT INTO event_responses_v3(event_id,user_id,response,updated_at)
        VALUES(?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(event_id,user_id) DO UPDATE SET response=excluded.response,updated_at=CURRENT_TIMESTAMP`)
        .bind(eventId, userId, response).run();
      return Response.json(await load(groupId));
    }
    if (action === "addNote") {
      const note = clean(body.body, 160);
      if (!note) return bad("한 줄을 입력해 주세요.");
      await db.prepare("INSERT INTO group_notes_v3(group_id,user_id,body) VALUES(?,?,?)").bind(groupId, userId, note).run();
      const context = await db.prepare(`SELECT g.name AS group_name,u.display_name
        FROM groups_v3 g JOIN users_v3 u ON u.id=? WHERE g.id=?`).bind(userId, groupId)
        .first<{ group_name: string; display_name: string }>();
      await sendGroupPush(groupId, userId, "note", {
        title: `${context?.group_name || "둘둘"} 새 한마디`,
        body: `${context?.display_name || "모임원"}님: ${note}`,
        url: "/?tab=home",
        tag: `duldul-note-${groupId}`,
      }).catch((pushError) => console.warn("한마디 푸시를 보내지 못했어요.", pushError));
      return Response.json(await load(groupId), { status: 201 });
    }
    if (action === "deleteNote") {
      const noteId = Number(body.noteId);
      if (!Number.isInteger(noteId)) return bad("기록을 확인해 주세요.");
      await db.prepare("DELETE FROM group_notes_v3 WHERE id=? AND group_id=? AND user_id=?")
        .bind(noteId, groupId, userId).run();
      return Response.json(await load(groupId));
    }
    return bad("지원하지 않는 요청이에요.");
  } catch (error) {
    return bad(error instanceof Error ? error.message : "모임 내용을 저장하지 못했어요.", 500);
  }
}
