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
  };
}
