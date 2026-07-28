import { database } from "../../../lib/runtime";

function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

function clean(value: unknown, max = 80) {
  return String(value ?? "").trim().slice(0, max);
}

function makeId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replaceAll("-", "")}`;
}

function makeToken() {
  return crypto.randomUUID().replaceAll("-", "").slice(0, 24);
}

async function ensureTables() {
  const db = database();
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users_v3 (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      avatar_emoji TEXT NOT NULL DEFAULT '🙂',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS groups_v3 (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      emoji TEXT NOT NULL DEFAULT '👥',
      color TEXT NOT NULL DEFAULT '#11a6a2',
      owner_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS group_members_v3 (
      group_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      status_message TEXT NOT NULL DEFAULT '',
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
    db.prepare("CREATE INDEX IF NOT EXISTS group_members_user_idx ON group_members_v3(user_id)"),
    db.prepare("CREATE INDEX IF NOT EXISTS group_invites_group_idx ON group_invites_v3(group_id)"),
  ]);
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

async function loadApp(userId: string, token = "") {
  const db = database();
  const user = userId
    ? await db.prepare("SELECT id,display_name,avatar_emoji,created_at,updated_at FROM users_v3 WHERE id=?")
      .bind(userId).first()
    : null;
  const groupRows = userId
    ? await db.prepare(`
      SELECT g.id,g.name,g.emoji,g.color,g.owner_id,g.created_at,m.role,
             (SELECT COUNT(*) FROM group_members_v3 gm WHERE gm.group_id=g.id) AS member_count
      FROM groups_v3 g
      JOIN group_members_v3 m ON m.group_id=g.id
      WHERE m.user_id=?
      ORDER BY m.joined_at ASC
    `).bind(userId).all()
    : { results: [] };

  const groups = [] as Array<Record<string, unknown>>;
  for (const group of groupRows.results as Array<Record<string, unknown>>) {
    const members = await db.prepare(`
      SELECT u.id,u.display_name,u.avatar_emoji,m.role,m.status_message,m.joined_at,m.last_seen_at,
             CASE WHEN m.last_seen_at >= datetime('now','-90 seconds') THEN 1 ELSE 0 END AS online
      FROM group_members_v3 m
      JOIN users_v3 u ON u.id=m.user_id
      WHERE m.group_id=?
      ORDER BY online DESC,m.joined_at ASC
    `).bind(String(group.id)).all();
    groups.push({ ...group, members: members.results });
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
    const action = clean(body.action, 30);
    const db = database();

    if (action === "register") {
      const userId = clean(body.userId, 80) || makeId("user");
      const displayName = clean(body.displayName, 30);
      const avatarEmoji = clean(body.avatarEmoji, 8) || "🙂";
      if (!displayName) return jsonError("사용할 이름을 입력해 주세요.");
      await db.prepare(`
        INSERT INTO users_v3(id,display_name,avatar_emoji,updated_at)
        VALUES(?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name,
          avatar_emoji=excluded.avatar_emoji,updated_at=CURRENT_TIMESTAMP
      `).bind(userId, displayName, avatarEmoji).run();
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
        db.prepare("INSERT INTO groups_v3(id,name,emoji,color,owner_id) VALUES(?,?,?,?,?)")
          .bind(groupId, name, emoji, color, userId),
        db.prepare("INSERT INTO group_members_v3(group_id,user_id,role) VALUES(?,?,'owner')")
          .bind(groupId, userId),
      ]);
      return Response.json({ groupId, ...(await loadApp(userId)) }, { status: 201 });
    }

    if (action === "joinGroup") {
      const token = clean(body.token, 80);
      const invite = await inviteInfo(token) as Record<string, unknown> | null;
      if (!invite) return jsonError("초대장이 올바르지 않아요.", 404);
      if (String(invite.expires_at) < new Date().toISOString().replace("T", " ").slice(0, 19)) {
        return jsonError("초대장 사용 기간이 끝났어요.", 410);
      }
      if (Number(invite.use_count) >= Number(invite.max_uses)) return jsonError("초대장 사용 횟수가 끝났어요.", 410);
      const groupId = String(invite.group_id);
      const already = await memberOf(groupId, userId);
      if (!already) {
        await db.batch([
          db.prepare("INSERT INTO group_members_v3(group_id,user_id,role) VALUES(?,?,'member')")
            .bind(groupId, userId),
          db.prepare("UPDATE group_invites_v3 SET use_count=use_count+1 WHERE token=?").bind(token),
        ]);
      }
      return Response.json({ groupId, ...(await loadApp(userId)) });
    }

    if (action === "createInvite") {
      const groupId = clean(body.groupId, 80);
      if (!await memberOf(groupId, userId)) return jsonError("이 모임의 초대장을 만들 수 없어요.", 403);
      const token = makeToken();
      await db.prepare(`
        INSERT INTO group_invites_v3(token,group_id,created_by,expires_at,max_uses)
        VALUES(?,?,?,datetime('now','+7 days'),30)
      `).bind(token, groupId, userId).run();
      return Response.json({ token, invite: await inviteInfo(token) }, { status: 201 });
    }

    if (action === "heartbeat") {
      const groupId = clean(body.groupId, 80);
      const statusMessage = clean(body.statusMessage, 80);
      if (!await memberOf(groupId, userId)) return jsonError("모임을 확인해 주세요.", 403);
      await db.prepare(`
        UPDATE group_members_v3
        SET last_seen_at=CURRENT_TIMESTAMP,status_message=?
        WHERE group_id=? AND user_id=?
      `).bind(statusMessage, groupId, userId).run();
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
        if (Number(count?.count ?? 0) > 1) return jsonError("모임장은 다른 사람에게 권한을 넘긴 뒤 나갈 수 있어요.");
        await db.batch([
          db.prepare("DELETE FROM group_invites_v3 WHERE group_id=?").bind(groupId),
          db.prepare("DELETE FROM group_members_v3 WHERE group_id=?").bind(groupId),
          db.prepare("DELETE FROM groups_v3 WHERE id=?").bind(groupId),
        ]);
      } else {
        await db.prepare("DELETE FROM group_members_v3 WHERE group_id=? AND user_id=?").bind(groupId, userId).run();
      }
      return Response.json(await loadApp(userId));
    }

    return jsonError("지원하지 않는 요청이에요.");
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "요청을 처리하지 못했어요.", 500);
  }
}
