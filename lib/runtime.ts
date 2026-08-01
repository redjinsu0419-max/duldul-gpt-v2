type Runtime = typeof globalThis & {
  __DULDUL_DB__?: D1Database;
  __DULDUL_BUCKET__?: R2Bucket;
  __DULDUL_TMAP_API_KEY__?: string;
  __DULDUL_GEMINI_API_KEY__?: string;
  __DULDUL_GROQ_API_KEY__?: string;
  __DULDUL_OPENROUTER_API_KEY__?: string;
  __DULDUL_GEMINI_MODEL__?: string;
  __DULDUL_LLAMA_MODEL__?: string;
  __DULDUL_VAPID_PUBLIC_KEY__?: string;
  __DULDUL_VAPID_PRIVATE_KEY__?: string;
  __DULDUL_NAVER_CLIENT_ID__?: string;
  __DULDUL_NAVER_CLIENT_SECRET__?: string;
  __DULDUL_KAKAO_REST_API_KEY__?: string;
};

export function database() {
  const db = (globalThis as Runtime).__DULDUL_DB__;
  if (!db) throw new Error("공유 데이터베이스를 사용할 수 없어요.");
  return db;
}

export function bucket() {
  const storage = (globalThis as Runtime).__DULDUL_BUCKET__;
  if (!storage) throw new Error("사진 저장소를 사용할 수 없어요.");
  return storage;
}

export function runtimeSecrets() {
  const runtime = globalThis as Runtime;
  return {
    tmap: runtime.__DULDUL_TMAP_API_KEY__?.trim() || "",
    gemini: runtime.__DULDUL_GEMINI_API_KEY__?.trim() || "",
    groq: runtime.__DULDUL_GROQ_API_KEY__?.trim() || "",
    openRouter: runtime.__DULDUL_OPENROUTER_API_KEY__?.trim() || "",
    geminiModel: runtime.__DULDUL_GEMINI_MODEL__?.trim() || "gemini-3.6-flash",
    llamaModel: runtime.__DULDUL_LLAMA_MODEL__?.trim() || "llama-3.3-70b-versatile",
    vapidPublicKey: runtime.__DULDUL_VAPID_PUBLIC_KEY__?.trim() || "",
    vapidPrivateKey: runtime.__DULDUL_VAPID_PRIVATE_KEY__?.trim() || "",
    naverClientId: runtime.__DULDUL_NAVER_CLIENT_ID__?.trim() || "",
    naverClientSecret: runtime.__DULDUL_NAVER_CLIENT_SECRET__?.trim() || "",
    kakaoRestApiKey: runtime.__DULDUL_KAKAO_REST_API_KEY__?.trim() || "",
  };
}

export async function appSecrets() {
  const configured = runtimeSecrets();
  try {
    const stored = await database().prepare("SELECT gemini_api_key,groq_api_key,naver_client_id,naver_client_secret,kakao_rest_api_key FROM ai_config_v3 WHERE id=1").first<{
      gemini_api_key: string; groq_api_key: string; naver_client_id: string; naver_client_secret: string; kakao_rest_api_key: string;
    }>();
    return {
      ...configured,
      gemini: configured.gemini || stored?.gemini_api_key?.trim() || "",
      groq: configured.groq || stored?.groq_api_key?.trim() || "",
      naverClientId: configured.naverClientId || stored?.naver_client_id?.trim() || "",
      naverClientSecret: configured.naverClientSecret || stored?.naver_client_secret?.trim() || "",
      kakaoRestApiKey: configured.kakaoRestApiKey || stored?.kakao_rest_api_key?.trim() || "",
    };
  } catch {
    return configured;
  }
}

export const aiSecrets = appSecrets;
