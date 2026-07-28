import { bucket, database } from "../../../../../lib/runtime";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const row = await database().prepare("SELECT object_key,content_type FROM records_v3 WHERE id=?")
      .bind(id).first<{ object_key?: string; content_type?: string }>();
    if (!row?.object_key) return new Response("Not found", { status: 404 });
    const object = await bucket().get(row.object_key);
    if (!object) return new Response("Not found", { status: 404 });
    return new Response(object.body, {
      headers: {
        "content-type": row.content_type || object.httpMetadata?.contentType || "image/jpeg",
        "cache-control": "public, max-age=86400",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
