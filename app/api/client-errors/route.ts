export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  console.warn("둘둘 클라이언트 오류", body);
  return Response.json({ ok: true });
}
