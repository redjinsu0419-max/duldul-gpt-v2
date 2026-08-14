import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("development host and secret bindings are configured", async () => {
  const vite = await read("vite.config.ts");
  assert.match(vite, /allowedHosts:\s*true/);
  const worker = await read("worker/index.ts");
  for (const key of ["GEMINI_API_KEY", "GROQ_API_KEY", "TMAP_APP_KEY", "KAKAO_REST_API_KEY"]) assert.match(worker, new RegExp(key));
});

test("Groq Llama is the single visible AI provider", async () => {
  const route = await read("app/api/ai-duo/route.ts");
  assert.match(route, /export async function GET/);
  assert.match(route, /askLlama/);
  assert.match(route, /Groq/);
  assert.doesNotMatch(route, /askGemini|Gemini/);
  const page = await read("app/page.tsx");
  assert.match(page, /둘둘 AI 대화방/);
  assert.doesNotMatch(page, /Gemini/);
  const runtime = await read("lib/runtime.ts");
  assert.match(runtime, /llama-3\.3-70b-versatile/);
  assert.match(runtime, /ai_config_v3/);
  assert.match(await read("app/api/configure-ai/route.ts"), /ai_setup_tokens_v3/);
});

test("requested member, notice, invite, status and recommendation features exist", async () => {
  const appRoute = await read("app/api/app/route.ts");
  for (const action of ["setMemberRole", "kickMember", "postNotice", "markNoticesRead", "updatePreferences", "updateInterests"]) assert.match(appRoute, new RegExp(action));
  assert.match(appRoute, /deleteProfile/);
  for (const table of ["events_v3", "group_chat_messages_v3", "records_v3"]) assert.match(appRoute, new RegExp(`DELETE FROM ${table}`));
  assert.match(appRoute, /-4 hours/);
  assert.match(appRoute, /\[1, 7, 30, 0\]/);
  const page = await read("app/page.tsx");
  for (const component of ["AdminModal", "NotificationModal", "AppEnvironmentModal", "InviteOptionsModal", "ResponseSummary"]) assert.match(page, new RegExp(component));
  assert.match(await read("app/api/recommendations/route.ts"), /apis\.openapi\.sk\.com\/tmap\/pois/);
  assert.match(await read("app/api/recommendations/route.ts"), /openapi\.naver\.com\/v1\/search\/local\.json/);
  assert.match(await read("app/api/recommendations/route.ts"), /dapi\.kakao\.com\/v2\/local\/search\/keyword\.json/);
  assert.match(await read("app/api/recommendations/route.ts"), /dapi\.kakao\.com\/v2\/search\/image/);
  assert.match(await read("app/api/recommendations/route.ts"), /rawLat === null/);
  assert.match(await read("app/api/recommendations/route.ts"), /!homeAddress \|\| !Number\.isFinite\(lat\)/);
  assert.match(await read("app/api/recommendations/route.ts"), /haversine\(lat, lon, poi\.lat, poi\.lon\) <= 100/);
});


test("system notification handling and private record images are guarded", async () => {
  const page = await read("app/page.tsx");
  assert.match(page, /NotificationOptInModal/);
  assert.match(page, /records\/file\/\$\{item\.id\}\?userId=/);
  const worker = await read("public/sw.js");
  assert.match(worker, /addEventListener\("message"/);
  const manifest = await read("app/manifest.ts");
  assert.match(manifest, /display: "standalone"/);
  assert.match(manifest, /icon-512\.png/);
  const fileRoute = await read("app/api/records/file/[id]/route.ts");
  assert.match(fileRoute, /group_members_v3/);
  assert.match(fileRoute, /cache-control": "private, no-store/);
});

test("notice, photo, note and chat alerts are configurable and photos open full screen", async () => {
  const chatRoute = await read("app/api/group-chat/route.ts");
  const recordsRoute = await read("app/api/records/route.ts");
  const feedRoute = await read("app/api/group-feed/route.ts");
  const page = await read("app/page.tsx");
  assert.match(chatRoute, /sendGroupPush\(groupId, userId, "chat"/);
  assert.match(chatRoute, /\?tab=chat/);
  assert.match(recordsRoute, /sendGroupPush\(groupId, userId, "photo"/);
  assert.match(recordsRoute, /\?tab=records/);
  assert.match(feedRoute, /sendGroupPush\(groupId, userId, "note"/);
  for (const label of ["공지", "사진", "한마디", "채팅"]) assert.match(page, new RegExp(label));
  assert.match(page, /photo-lightbox/);
  assert.match(page, /setOpenPhoto\(item\)/);
});

test("stable install, update, multi-group invite and real push are wired", async () => {
  const hosting = JSON.parse(await read(".openai/hosting.json"));
  assert.equal(hosting.r2, "BUCKET");
  const page = await read("app/page.tsx");
  for (const feature of ["beforeinstallprompt", "SKIP_WAITING", "JoinInviteModal", "pushManager.subscribe", "초대받은 모임 추가"]) assert.match(page, new RegExp(feature));
  const serviceWorker = await read("public/sw.js");
  assert.match(serviceWorker, /addEventListener\("push"/);
  assert.match(serviceWorker, /SKIP_WAITING/);
  assert.match(serviceWorker, /install[\s\S]*skipWaiting/);
  assert.match(page, /registration\.waiting\.postMessage\(\{ type: "SKIP_WAITING" \}\)/);
  const pushRoute = await read("app/api/push/route.ts");
  assert.match(pushRoute, /savePushSubscription/);
  assert.match(pushRoute, /updatePushPreferences/);
  const push = await read("lib/push.ts");
  assert.match(push, /generateVAPIDKeys/);
  assert.match(push, /push_config_v3/);
  for (const column of ["notice_enabled", "photo_enabled", "note_enabled", "chat_enabled"]) assert.match(push, new RegExp(column));
  const appRoute = await read("app/api/app/route.ts");
  assert.match(appRoute, /sendGroupPush\(groupId, userId, "notice"/);
  const pushPreferencesMigration = await read("drizzle/0008_push_preferences.sql");
  assert.match(pushPreferencesMigration, /ALTER TABLE `push_subscriptions_v3`/);
});

test("legacy users can move to the stable app with their identity and data", async () => {
  const page = await read("app/page.tsx");
  assert.match(page, /app\.github\.dev/);
  assert.match(page, /searchParams\.set\("transfer", userId\)/);
  assert.match(page, /기존 모임 그대로 이동/);
  const migration = await read("drizzle/0003_legacy_data.sql");
  assert.match(migration, /INSERT OR IGNORE INTO "groups_v3"/);
  assert.match(migration, /둘둘 정식 앱으로 이전했어요/);
});

test("travel planner builds won-only day schedules and saves them to the group", async () => {
  const page = await read("app/page.tsx");
  assert.match(page, /자동 여행 플래너/);
  assert.match(page, /전체 예산\(원\)/);
  assert.match(page, /모임 기록에 저장/);
  assert.match(page, /Intl\.NumberFormat\("ko-KR"\)/);
  assert.match(page, /type: "text", groupId: group\.id/);
});

test("secrets and heavy folders are excluded", async () => {
  const gitignore = await read(".gitignore");
  assert.match(gitignore, /node_modules\//);
  assert.match(gitignore, /\.dev\.vars/);
  assert.match(gitignore, /\.env/);
});
