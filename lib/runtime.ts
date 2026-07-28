type Runtime = typeof globalThis & {
  __DULDUL_DB__?: D1Database;
  __DULDUL_BUCKET__?: R2Bucket;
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
