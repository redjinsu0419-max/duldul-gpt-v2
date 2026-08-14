import { bucket, database } from "../../../lib/runtime";
import { sendGroupPush } from "../../../lib/push";

function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
function clean(value: unknown, max = 80) {
  return String(value ?? "").trim().slice(0, max);
}
function numberValue(value: unknown, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
function makeId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;
}
function makeToken() {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 24);
}
async function addColumn(table: string, definition: string) {
  try { await database().prepare(`ALTER TABLE ${table} ADD COLUMN ${definition}`).run(); } catch { /* already exists */ }
}

async function ensureTables() {
  const db = database();
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users_v3 (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      avatar_emoji TEXT NOT NULL DEFAULT '🙂',
      home_address TEXT NOT NULL DEFAULT '',
      home_lat REAL,
      home_lon REAL,
      vehicle_model TEXT NOT NULL DEFAULT '',
      vehicle_fuel TEXT NOT NULL DEFAULT '',
      vehicle_efficiency REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS groups_v3 (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      emoji TEXT NOT NULL DEFAULT '👥',
      color TEXT NOT NULL DEFAULT '#11a6a2',
      owner_id TEXT NOT NULL,
      interests TEXT NOT NULL DEFAULT '["레저","커피","식사","핫플"]',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS group_members_v3 (
      group_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      status_message TEXT NOT NULL DEFAULT '',
      status_updated_at TEXT,
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_heartbeat_at TEXT,
      visit_count INTEGER NOT NULL DEFAULT 0,
      total_access_seconds INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (group_id, user_id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS group_invites_v3 (
      token TEXT PRIMARY KEY,
      group_id TEXT NOT NULL,
      created_by TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      max_uses INTEGER NOT NULL DEFAULT 30,
      use_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS group_notices_v3 (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id TEXT NOT NULL,
      author_id TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS notice_reads_v3 (
      group_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(group_id,user_id)
    )`),
    db.prepare("CREATE INDEX IF NOT EXISTS group_members_user_idx ON group_members_v3(user_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS group_invites_group_idx ON group_invites_v3(group_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS group_notices_group_idx ON group_notices_v3(group_id,created_at)"),
  ]);
  const additions: Array<[string, string]> = [
    ["users_v3", "home_address TEXT NOT NULL DEFAULT ''"],
    ["users_v3", "home_lat REAL"],
    ["users_v3", "home_lon REAL"],
    ["users_v3", "vehicle_model TEXT NOT NULL DEFAULT ''"],
    ["users_v3", "vehicle_fuel TEXT NOT NULL DEFAULT ''"],
    ["users_v3", "vehicle_efficiency REAL NOT NULL DEFAULT 0"],
    ["groups_v3", "interests TEXT NOT NULL DEFAULT '[\"레저\",\"커피\",\"식사\",\"핫플\"]'"],
    ["group_members_v3", "status_updated_at TEXT"],
    ["group_members_v3", "last_heartbeat_at TEXT"],
    ["group_members_v3", "visit_count INTEGER NOT NULL DEFAULT 0"],
    ["group_members_v3", "total_access_seconds INTEGER NOT NULL DEFAULT 0"],
  ];
  for (const [table, definition] of additions) await addColumn(table, definition);
}

async function memberOf(groupId: string, userId: string) {
  const row = await database().prepare(
    "SELECT role FROM group_members_v3 WHERE group_id=? AND user_id=?",
  ).bind(groupId, userId).first<{ role: string }>();
  return row?.role ?? null;
}
async function inviteInfo(token: string) {
  if (!token) return null;
  return database().prepare(`
    SELECT i.token,i.group_id,i.expires_at,i.max_uses,i.use_count,
           g.name AS group_name,g.emoji AS group_emoji,u.display_name AS inviter_name
    FROM group_invites_v3 i
    JOIN groups_v3 g ON g.id=i.group_id
    LEFT JOIN users_v3 u ON u.id=i.created_by
    WHERE i.token=?
  `).bind(token).first();
}
function parseInterests(value: unknown) {
  try {
    const parsed = JSON.parse(String(value || "[]"));
    return Array.isArray(parsed) ? parsed.map((item) => clean(item, 20)).filter(Boolean).slice(0, 4) : [];
  } catch { return []; }
}

async function loadApp(userId: string, token = "") {
  const db = database();
  await db.prepare(`UPDATE group_members_v3 SET status_message=''
    WHERE status_message<>'' AND COALESCE(status_updated_at,last_seen_at)<datetime('now','-4 hours')`).run();
  const user = userId
    ? await db.prepare(`SELECT id,display_name,avatar_emoji,home_address,home_lat,home_lon,
        vehicle_model,vehicle_fuel,vehicle_efficiency,created_at,updated_at FROM users_v3 WHERE id=?`)
      .bind(userId).first()
    : null;
  const groupRows = userId
    ? await db.prepare(`
      SELECT g.id,g.name,g.emoji,g.color,g.owner_id,g.interests,g.created_at,m.role,
             (SELECT COUNT(*) FROM group_members_v3 gm WHERE gm.group_id=g.id) AS member_count
      FROM groups_v3 g
      JOIN group_members_v3 m ON m.group_id=g.id
      WHERE m.user_id=?
      ORDER BY m.joined_at ASC
    `).bind(userId).all()
    : { results: [] };

  const groups: Array<Record<string, unknown>> = [];
  for (const group of groupRows.results as Array<Record<string, unknown>>) {
    const groupId = String(group.id);
    const [members, notices, readRow] = await Promise.all([
      db.prepare(`
        SELECT u.id,u.display_name,u.avatar_emoji,m.role,
          CASE WHEN m.status_message<>'' AND COALESCE(m.status_updated_at,m.last_seen_at)>=datetime('now','-4 hours') THEN m.status_message ELSE '' END AS status_message,
          m.status_updated_at,m.joined_at,m.last_seen_at,m.visit_count,m.total_access_seconds,
          CASE WHEN m.last_seen_at >= datetime('now','-90 seconds') THEN 1 ELSE 0 END AS online
        FROM group_members_v3 m
        JOIN users_v3 u ON u.id=m.user_id
        WHERE m.group_id=?
        ORDER BY online DESC,CASE m.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END,m.joined_at ASC
      `).bind(groupId).all(),
      db.prepare(`SELECT n.id,n.group_id,n.author_id,n.title,n.body,n.created_at,u.display_name AS author_name,u.avatar_emoji AS author_emoji
        FROM group_notices_v3 n LEFT JOIN users_v3 u ON u.id=n.author_id
        WHERE n.group_id=? ORDER BY n.id DESC LIMIT 30`).bind(groupId).all(),
      db.prepare("SELECT read_at FROM notice_reads_v3 WHERE group_id=? AND user_id=?").bind(groupId, userId).first<{ read_at?: string }>(),
    ]);
    const readAt = readRow?.read_at || "1970-01-01 00:00:00";
    const unread = (notices.results as Array<{ created_at?: string }>).filter((item) => String(item.created_at || "") > readAt).length;
    groups.push({
      ...group,
      interests: parseInterests(group.interests),
      members: members.results,
      notices: notices.results,
      unread_notice_count: unread,
    });
  }
  return { user, groups, invite: await inviteInfo(token) };
}

export async function GET(request: Request) {
  try {
    await ensureTables();
    const url = new URL(request.url);
    return Response.json(await loadApp(
      clean(url.searchParams.get("userId"), 80),
      clean(url.searchParams.get("invite"), 80),
    ));
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "앱 정보를 불러오지 못했어요.", 500);
  }
}

export async function POST(request: Request) {
  try {
    await ensureTables();
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const action = clean(body.action, 40);
    const db = database();

    if (action === "register") {
      const userId = clean(body.userId, 80) || makeId("user");
      const displayName = clean(body.displayName, 30);
      const avatarEmoji = clean(body.avatarEmoji, 8) || "🙂";
      if (!displayName) return jsonError("사용할 이름을 입력해 주세요.");
      await db.prepare(`INSERT INTO users_v3(id,display_name,avatar_emoji,updated_at)
        VALUES(?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name,
          avatar_emoji=excluded.avatar_emoji,updated_at=CURRENT_TIMESTAMP`)
        .bind(userId, displayName, avatarEmoji).run();
      return Response.json({ userId, ...(await loadApp(userId, clean(body.inviteToken, 80))) });
    }

    const userId = clean(body.userId, 80);
    if (!userId) return jsonError("사용자 정보를 확인해 주세요.");
    const user = await db.prepare("SELECT id FROM users_v3 WHERE id=?").bind(userId).first();
    if (!user) return jsonError("먼저 프로필을 만들어 주세요.", 401);

    if (action === "createGroup") {
      const name = clean(body.name, 40);
      const emoji = clean(body.emoji, 8) || "👥";
      const color = clean(body.color, 20) || "#11a6a2";
      if (!name) return jsonError("모임 이름을 입력해 주세요.");
      const groupId = makeId("group");
      await db.batch([
        db.prepare("INSERT INTO groups_v3(id,name,emoji,color,owner_id) VALUES(?,?,?,?,?)").bind(groupId, name, emoji, color, userId),
        db.prepare("INSERT INTO group_members_v3(group_id,user_id,role,visit_count,last_heartbeat_at) VALUES(?,?,'owner',1,CURRENT_TIMESTAMP)").bind(groupId, userId),
      ]);
      return Response.json({ groupId, ...(await loadApp(userId)) }, { status: 201 });
    }

    if (action === "joinGroup") {
      const token = clean(body.token, 80);
      const invite = await inviteInfo(token) as Record<string, unknown> | null;
      if (!invite) return jsonError("초대장이 올바르지 않아요.", 404);
      const now = new Date().toISOString().replace("T", " ").slice(0, 19);
      if (String(invite.expires_at) < now) return jsonError("초대장 사용 기간이 끝났어요.", 410);
      if (Number(invite.use_count) >= Number(invite.max_uses)) return jsonError("초대장 사용 횟수가 끝났어요.", 410);
      const groupId = String(invite.group_id);
      if (!await memberOf(groupId, userId)) {
        await db.batch([
          db.prepare("INSERT INTO group_members_v3(group_id,user_id,role,visit_count,last_heartbeat_at) VALUES(?,?,'member',1,CURRENT_TIMESTAMP)").bind(groupId, userId),
          db.prepare("UPDATE group_invites_v3 SET use_count=use_count+1 WHERE token=?").bind(token),
        ]);
      }
      return Response.json({ groupId, ...(await loadApp(userId)) });
    }

    if (action === "createInvite") {
      const groupId = clean(body.groupId, 80);
      if (!await memberOf(groupId, userId)) return jsonError("이 모임의 초대장을 만들 수 없어요.", 403);
      const days = [1, 7, 30, 0].includes(Number(body.expiryDays)) ? Number(body.expiryDays) : 7;
      const token = makeToken();
      const expiresAt = days === 0 ? "9999-12-31 23:59:59" : `+${days} days`;
      if (days === 0) {
        await db.prepare(`INSERT INTO group_invites_v3(token,group_id,created_by,expires_at,max_uses)
          VALUES(?,?,?,'9999-12-31 23:59:59',1000)`).bind(token, groupId, userId).run();
      } else {
        await db.prepare(`INSERT INTO group_invites_v3(token,group_id,created_by,expires_at,max_uses)
          VALUES(?,?,?,datetime('now',?),100)`).bind(token, groupId, userId, expiresAt).run();
      }
      return Response.json({ token, expiryDays: days, invite: await inviteInfo(token) }, { status: 201 });
    }

    if (action === "heartbeat") {
      const groupId = clean(body.groupId, 80);
      if (!await memberOf(groupId, userId)) return jsonError("모임을 확인해 주세요.", 403);
      const hasStatusUpdate = Boolean(body.hasStatusUpdate);
      const statusMessage = clean(body.statusMessage, 80);
      await db.prepare(`UPDATE group_members_v3 SET
        total_access_seconds=total_access_seconds+CASE
          WHEN last_heartbeat_at IS NULL THEN 0
          ELSE MIN(60,MAX(0,CAST((julianday('now')-julianday(last_heartbeat_at))*86400 AS INTEGER))) END,
        visit_count=visit_count+CASE WHEN last_heartbeat_at IS NULL OR last_heartbeat_at<datetime('now','-15 minutes') THEN 1 ELSE 0 END,
        last_heartbeat_at=CURRENT_TIMESTAMP,last_seen_at=CURRENT_TIMESTAMP,
        status_message=CASE WHEN ?=1 THEN ? ELSE status_message END,
        status_updated_at=CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE status_updated_at END
        WHERE group_id=? AND user_id=?`)
        .bind(hasStatusUpdate ? 1 : 0, statusMessage, hasStatusUpdate ? 1 : 0, groupId, userId).run();
      return Response.json({ ok: true });
    }

    if (action === "updateProfile") {
      const displayName = clean(body.displayName, 30);
      const avatarEmoji = clean(body.avatarEmoji, 8) || "🙂";
      if (!displayName) return jsonError("이름을 입력해 주세요.");
      await db.prepare("UPDATE users_v3 SET display_name=?,avatar_emoji=?,updated_at=CURRENT_TIMESTAMP WHERE id=?")
        .bind(displayName, avatarEmoji, userId).run();
      return Response.json(await loadApp(userId));
    }

    if (action === "updatePreferences") {
      const homeAddress = clean(body.homeAddress, 160);
      const lat = body.homeLat === "" || body.homeLat == null ? null : numberValue(body.homeLat, NaN);
      const lon = body.homeLon === "" || body.homeLon == null ? null : numberValue(body.homeLon, NaN);
      const vehicleModel = clean(body.vehicleModel, 60);
      const vehicleFuel = clean(body.vehicleFuel, 30);
      const efficiency = Math.max(0, Math.min(100, numberValue(body.vehicleEfficiency, 0)));
      if ((lat !== null && !Number.isFinite(lat)) || (lon !== null && !Number.isFinite(lon))) return jsonError("위치 좌표를 확인해 주세요.");
      await db.prepare(`UPDATE users_v3 SET home_address=?,home_lat=?,home_lon=?,vehicle_model=?,vehicle_fuel=?,vehicle_efficiency=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`)
        .bind(homeAddress, lat, lon, vehicleModel, vehicleFuel, efficiency, userId).run();
      return Response.json(await loadApp(userId));
    }

    if (action === "updateInterests") {
      const groupId = clean(body.groupId, 80);
      const role = await memberOf(groupId, userId);
      if (!role || !["owner", "manager"].includes(role)) return jsonError("모임 관심사를 바꿀 권한이 없어요.", 403);
      const interests = Array.isArray(body.interests)
        ? body.interests.map((item) => clean(item, 20)).filter(Boolean).slice(0, 4)
        : [];
      if (!interests.length) return jsonError("관심사를 하나 이상 골라 주세요.");
      await db.prepare("UPDATE groups_v3 SET interests=? WHERE id=?").bind(JSON.stringify(interests), groupId).run();
      return Response.json(await loadApp(userId));
    }

    if (action === "setMemberRole") {
      const groupId = clean(body.groupId, 80);
      if (await memberOf(groupId, userId) !== "owner") return jsonError("모임장만 운영자를 지정할 수 있어요.", 403);
      const targetUserId = clean(body.targetUserId, 80);
      const role = clean(body.role, 20);
      if (!targetUserId || !["manager", "member"].includes(role)) return jsonError("권한 정보를 확인해 주세요.");
      const target = await db.prepare("SELECT role FROM group_members_v3 WHERE group_id=? AND user_id=?").bind(groupId, targetUserId).first<{ role: string }>();
      if (!target || target.role === "owner") return jsonError("모임장 권한은 여기서 바꿀 수 없어요.");
      await db.prepare("UPDATE group_members_v3 SET role=? WHERE group_id=? AND user_id=?").bind(role, groupId, targetUserId).run();
      return Response.json(await loadApp(userId));
    }

    if (action === "kickMember") {
      const groupId = clean(body.groupId, 80);
      const myRole = await memberOf(groupId, userId);
      const targetUserId = clean(body.targetUserId, 80);
      const target = await db.prepare("SELECT role FROM group_members_v3 WHERE group_id=? AND user_id=?").bind(groupId, targetUserId).first<{ role: string }>();
      if (!myRole || !target || targetUserId === userId || target.role === "owner") return jsonError("내보낼 모임원을 확인해 주세요.", 403);
      if (myRole === "member" || (myRole === "manager" && target.role !== "member")) return jsonError("이 모임원을 내보낼 권한이 없어요.", 403);
      await db.prepare("DELETE FROM group_members_v3 WHERE group_id=? AND user_id=?").bind(groupId, targetUserId).run();
      return Response.json(await loadApp(userId));
    }

    if (action === "postNotice") {
      const groupId = clean(body.groupId, 80);
      const role = await memberOf(groupId, userId);
      if (!role || !["owner", "manager"].includes(role)) return jsonError("공지 작성 권한이 없어요.", 403);
      const title = clean(body.title, 80);
      const text = clean(body.body, 600);
      if (!title) return jsonError("공지 제목을 입력해 주세요.");
      await db.prepare("INSERT INTO group_notices_v3(group_id,author_id,title,body) VALUES(?,?,?,?)")
        .bind(groupId, userId, title, text).run();
      const group = await db.prepare("SELECT name FROM groups_v3 WHERE id=?").bind(groupId).first<{ name: string }>();
      await sendGroupPush(groupId, userId, "notice", {
        title: `${group?.name || "둘둘"} 새 공지`, body: title, url: "/?tab=home", tag: `duldul-${groupId}`,
      }).catch((error) => console.warn("공지 푸시를 보내지 못했어요.", error));
      return Response.json(await loadApp(userId), { status: 201 });
    }

    if (action === "markNoticesRead") {
      const groupId = clean(body.groupId, 80);
      if (!await memberOf(groupId, userId)) return jsonError("모임을 확인해 주세요.", 403);
      await db.prepare(`INSERT INTO notice_reads_v3(group_id,user_id,read_at) VALUES(?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(group_id,user_id) DO UPDATE SET read_at=CURRENT_TIMESTAMP`).bind(groupId, userId).run();
      return Response.json(await loadApp(userId));
    }

    if (action === "renameGroup") {
      const groupId = clean(body.groupId, 80);
      const role = await memberOf(groupId, userId);
      if (!role || !["owner", "manager"].includes(role)) return jsonError("모임 이름을 바꿀 권한이 없어요.", 403);
      const name = clean(body.name, 40);
      if (!name) return jsonError("모임 이름을 입력해 주세요.");
      await db.prepare("UPDATE groups_v3 SET name=? WHERE id=?").bind(name, groupId).run();
      return Response.json(await loadApp(userId));
    }

    if (action === "leaveGroup") {
      const groupId = clean(body.groupId, 80);
      const role = await memberOf(groupId, userId);
      if (!role) return jsonError("가입하지 않은 모임이에요.");
      if (role === "owner") {
        const count = await db.prepare("SELECT COUNT(*) AS count FROM group_members_v3 WHERE group_id=?")
          .bind(groupId).first<{ count: number }>();
        if (Number(count?.count ?? 0) > 1) return jsonError("모임장은 운영자에게 권한을 넘긴 뒤 나갈 수 있어요.");
        const photoObjects = await db.prepare("SELECT object_key FROM records_v3 WHERE group_id=? AND object_key IS NOT NULL").bind(groupId).all<{ object_key: string }>();
        await Promise.all((photoObjects.results || []).map((item) => bucket().delete(item.object_key).catch(() => undefined)));
        await db.batch([
          db.prepare("DELETE FROM event_responses_v3 WHERE event_id IN (SELECT id FROM events_v3 WHERE group_id=?)").bind(groupId),
          db.prepare("DELETE FROM events_v3 WHERE group_id=?").bind(groupId),
          db.prepare("DELETE FROM group_notes_v3 WHERE group_id=?").bind(groupId),
          db.prepare("DELETE FROM group_chat_messages_v3 WHERE group_id=?").bind(groupId),
          db.prepare("DELETE FROM records_v3 WHERE group_id=?").bind(groupId),
          db.prepare("DELETE FROM group_invites_v3 WHERE group_id=?").bind(groupId),
          db.prepare("DELETE FROM group_notices_v3 WHERE group_id=?").bind(groupId),
          db.prepare("DELETE FROM notice_reads_v3 WHERE group_id=?").bind(groupId),
          db.prepare("DELETE FROM group_members_v3 WHERE group_id=?").bind(groupId),
          db.prepare("DELETE FROM groups_v3 WHERE id=?").bind(groupId),
        ]);
      } else {
        await db.prepare("DELETE FROM group_members_v3 WHERE group_id=? AND user_id=?").bind(groupId, userId).run();
      }
      return Response.json(await loadApp(userId));
    }

    if (action === "deleteProfile") {
      const memberships = await db.prepare("SELECT COUNT(*) AS count FROM group_members_v3 WHERE user_id=?")
        .bind(userId).first<{ count: number }>();
      if (Number(memberships?.count ?? 0) > 0) return jsonError("가입한 모임에서 먼저 나가 주세요.");
      await db.batch([
        db.prepare("DELETE FROM push_subscriptions_v3 WHERE user_id=?").bind(userId),
        db.prepare("DELETE FROM users_v3 WHERE id=?").bind(userId),
      ]);
      return Response.json({ ok: true });
    }

    return jsonError("지원하지 않는 요청이에요.");
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "요청을 처리하지 못했어요.", 500);
  }
}
