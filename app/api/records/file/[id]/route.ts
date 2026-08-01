import { bucket, database } from "../../../../../lib/runtime";

function clean(value: unknown, max = 80) {
  return String(value ?? "").trim().slice(0, max);
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const userId = clean(new URL(request.url).searchParams.get("userId"));
    if (!userId) return new Response("Forbidden", { status: 403 });
    const row = await database().prepare(`SELECT r.object_key,r.content_type,r.group_id
      FROM records_v3 r JOIN group_members_v3 m ON m.group_id=r.group_id
      WHERE r.id=? AND m.user_id=?`).bind(id, userId)
      .first<{ object_key?: string; content_type?: string; group_id?: string }>();
    if (!row?.object_key) return new Response("Not found", { status: 404 });
    const object = await bucket().get(row.object_key);
    if (!object) return new Response("Not found", { status: 404 });
    return new Response(object.body, {
      headers: {
        "content-type": row.content_type || object.httpMetadata?.contentType || "image/jpeg",
        "cache-control": "private, no-store, max-age=0",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
