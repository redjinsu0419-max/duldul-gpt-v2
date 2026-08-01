import { database } from "../../../lib/runtime";

function clean(value: unknown, max = 300) { return String(value ?? "").trim().slice(0, max); }
function error(message: string, status = 400) { return Response.json({ error: message }, { status }); }
async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const setupToken = clean(body.setupToken, 200);
    const geminiApiKey = clean(body.geminiApiKey);
    const groqApiKey = clean(body.groqApiKey);
    const naverClientId = clean(body.naverClientId);
    const naverClientSecret = clean(body.naverClientSecret);
    const kakaoRestApiKey = clean(body.kakaoRestApiKey);
    if (!setupToken || !geminiApiKey || !groqApiKey) return error("AI 키 입력을 확인해 주세요.");
    const tokenHash = await sha256(setupToken);
    const allowed = await database().prepare("SELECT 1 AS ok FROM ai_setup_tokens_v3 WHERE token_hash=?").bind(tokenHash).first();
    if (!allowed) return error("이미 사용했거나 올바르지 않은 설정 요청이에요.", 403);
    const existing = await database().prepare("SELECT naver_client_id,naver_client_secret,kakao_rest_api_key FROM ai_config_v3 WHERE id=1").first<{
      naver_client_id: string; naver_client_secret: string; kakao_rest_api_key: string;
    }>();
    await database().prepare(`INSERT INTO ai_config_v3(id,gemini_api_key,groq_api_key,naver_client_id,naver_client_secret,kakao_rest_api_key,updated_at)
        VALUES(1,?,?,?,?,?,CURRENT_TIMESTAMP)
        ON CONFLICT(id) DO UPDATE SET gemini_api_key=excluded.gemini_api_key,
          groq_api_key=excluded.groq_api_key,naver_client_id=excluded.naver_client_id,
          naver_client_secret=excluded.naver_client_secret,kakao_rest_api_key=excluded.kakao_rest_api_key,
          updated_at=CURRENT_TIMESTAMP`)
      .bind(geminiApiKey, groqApiKey, naverClientId || existing?.naver_client_id || "", naverClientSecret || existing?.naver_client_secret || "", kakaoRestApiKey || existing?.kakao_rest_api_key || "").run();
    return Response.json({ ok: true, gemini: true, llama: true });
  } catch {
    return error("AI 키를 안전하게 저장하지 못했어요.", 500);
  }
}
