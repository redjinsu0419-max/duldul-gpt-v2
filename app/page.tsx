"use client";


import {
  Bell, Bot, CalendarDays, Camera, Check, ChevronDown, ChevronLeft, ChevronRight,
  Clock3, Copy, Download, ExternalLink, FileText, Home, Image as ImageIcon, Link2, LoaderCircle,
  MapPin, Megaphone, MessageCircle, Plus, Send, Settings, Shield, Sparkles, Trash2, UserMinus,
  Plane, RefreshCw, UserPlus, UsersRound, Wallet, X,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";


type User = {
  id: string; display_name: string; avatar_emoji: string; home_address?: string; home_lat?: number | null;
  home_lon?: number | null; vehicle_model?: string; vehicle_fuel?: string; vehicle_efficiency?: number;
};
type Member = {
  id: string; display_name: string; avatar_emoji: string; role: "owner" | "manager" | "member";
  status_message: string; status_updated_at?: string; last_seen_at: string; online: number;
  visit_count?: number; total_access_seconds?: number;
};
type NoticeItem = {
  id: number; group_id: string; author_id: string; title: string; body: string; created_at: string;
  author_name?: string; author_emoji?: string;
};
type Group = {
  id: string; name: string; emoji: string; color: string; owner_id: string; role: "owner" | "manager" | "member";
  member_count: number; members: Member[]; interests: string[]; notices: NoticeItem[]; unread_notice_count: number;
};
type EventItem = {
  id: number; group_id: string; title: string; event_date: string; event_time: string;
  place: string; memo: string; creator_id: string; created_at: string; updated_at: string;
};
type EventResponse = { event_id: number; user_id: string; response: "going" | "pending" | "declined" };
type Note = { id: number; group_id: string; user_id: string; body: string; created_at: string; display_name: string; avatar_emoji: string };
type RecordItem = {
  id: string; group_id: string; user_id: string; type: "text" | "photo"; title: string; body: string;
  content_type?: string; created_at: string; display_name: string; avatar_emoji: string;
};
type ChatMessage = { id: string; role: "user" | "llama"; text: string; pending?: boolean };
type GroupChatMessage = { id: number; group_id: string; user_id: string; body: string; created_at: string; display_name: string; avatar_emoji: string };
type Recommendation = {
  id: string; name: string; category: string; address: string; distanceKm: number | null;
  durationMin: number | null; weather: string; temperature: number | null; mapUrl: string; source: string;
  imageUrl: string | null;
};
type RecommendationPayload = { needsLocation: boolean; interests: string[]; recommendations: Recommendation[]; warning?: string };
type Tab = "home" | "calendar" | "chat" | "ai" | "records" | "settings";
type AppPayload = { user: User | null; groups: Group[]; invite?: Record<string, unknown> | null };
type FeedPayload = { events: EventItem[]; responses: EventResponse[]; notes: Note[] };
type AppPreferences = {
  theme: "system" | "light" | "dark"; fontScale: "small" | "normal" | "large"; startTab: Tab;
  reduceMotion: boolean; sound: boolean; vibration: boolean;
};
type PushPreferences = {
  enabled: boolean; notice: boolean; photo: boolean; note: boolean; chat: boolean;
};
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };


const avatarOptions = ["🙂", "😊", "😎", "🥰", "🤗", "🧑", "👩", "👨", "🧒", "👵", "👴", "🐻"];
const groupEmojiOptions = ["👥", "🏠", "💛", "🚗", "✈️", "⚽", "🍽️", "🎓", "🏢", "🎉"];
const groupColors = ["#11a6a2", "#3977e8", "#8a62d6", "#f06f61", "#ef9a32", "#2d9b63"];
const interestOptions = ["레저", "커피", "식사", "핫플", "여행", "축제", "아이와", "드라이브"];
const responseLabel = { going: "참석", pending: "미정", declined: "불참" } as const;
const defaultPreferences: AppPreferences = { theme: "system", fontScale: "normal", startTab: "home", reduceMotion: false, sound: false, vibration: true };
const defaultPushPreferences: PushPreferences = { enabled: true, notice: true, photo: true, note: true, chat: true };


function localDate(date = new Date()) {
  const value = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return value.toISOString().slice(0, 10);
}
function makeLocalId() {
  try { return `user_${crypto.randomUUID().replaceAll("-", "")}`; }
  catch { return `user_${Date.now()}_${Math.random().toString(36).slice(2)}`; }
}
function timeAgo(value: string) {
  if (!value) return "오래 전";
  const parsed = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  if (Number.isNaN(parsed.getTime())) return "오래 전";
  const seconds = Math.max(0, Math.floor((Date.now() - parsed.getTime()) / 1000));
  if (seconds < 90) return "접속 중";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}분 전`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}시간 전`;
  return `${Math.floor(seconds / 86400)}일 전`;
}
function prettyDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "short" }).format(date);
}
function eventDateTime(item: EventItem) { return new Date(`${item.event_date}T${item.event_time}:00`).getTime(); }
function roleLabel(role: Member["role"] | Group["role"]) { return role === "owner" ? "모임장" : role === "manager" ? "운영자" : "회원"; }
function accessTime(seconds = 0) {
  if (seconds < 60) return "1분 미만";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}분`;
  return `${Math.floor(seconds / 3600)}시간 ${Math.floor((seconds % 3600) / 60)}분`;
}
async function requestJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init);
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json().catch(() => ({})) : {};
  if (!response.ok) {
    const message = (data as { error?: string }).error || (response.status === 404 ? "서버 주소를 찾지 못했어요. 앱 서버를 다시 켜 주세요." : "요청을 처리하지 못했어요.");
    throw new Error(message);
  }
  return data as T;
}
function loadPreferences() {
  try { return { ...defaultPreferences, ...JSON.parse(localStorage.getItem("duldul-app-preferences") || "{}") } as AppPreferences; }
  catch { return defaultPreferences; }
}
function applyPreferences(prefs: AppPreferences) {
  const root = document.documentElement;
  root.dataset.theme = prefs.theme;
  root.dataset.fontScale = prefs.fontScale;
  root.classList.toggle("reduce-motion", prefs.reduceMotion);
}
function beep() {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass(); const oscillator = context.createOscillator(); const gain = context.createGain();
    oscillator.frequency.value = 740; gain.gain.value = 0.035; oscillator.connect(gain); gain.connect(context.destination);
    oscillator.start(); oscillator.stop(context.currentTime + 0.12); oscillator.addEventListener("ended", () => void context.close());
  } catch { /* browser blocked sound */ }
}



const PENDING_INVITE_KEY = "duldul-pending-invite";
const USER_COOKIE_KEY = "duldul_user_id";
const OFFICIAL_APP_URL = "https://duldul-gatherings.civil-pixie-1623.chatgpt.site/";

function readCookie(name: string) {
  if (typeof document === "undefined") return "";
  const prefix = encodeURIComponent(name) + "=";
  const item = document.cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith(prefix));
  return item ? decodeURIComponent(item.slice(prefix.length)) : "";
}
function saveCookie(name: string, value: string) {
  if (typeof document === "undefined" || !value) return;
  document.cookie = encodeURIComponent(name) + "=" + encodeURIComponent(value) + "; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
}
function readInviteTokenFromBrowser() {
  if (typeof window === "undefined") return "";
  const queryToken = new URLSearchParams(window.location.search).get("invite") || "";
  if (queryToken) {
    localStorage.setItem(PENDING_INVITE_KEY, queryToken);
    saveCookie(PENDING_INVITE_KEY, queryToken);
    return queryToken;
  }
  return localStorage.getItem(PENDING_INVITE_KEY) || readCookie(PENDING_INVITE_KEY);
}
function readStoredUserId() {
  if (typeof window === "undefined") return "";
  const userId = localStorage.getItem("duldul-user-id") || readCookie(USER_COOKIE_KEY);
  if (userId) localStorage.setItem("duldul-user-id", userId);
  return userId;
}
function persistUserId(userId: string) {
  localStorage.setItem("duldul-user-id", userId);
  saveCookie(USER_COOKIE_KEY, userId);
}
function isKakaoInAppBrowser() {
  return typeof navigator !== "undefined" && /KAKAOTALK/i.test(navigator.userAgent);
}
function isLegacyPreviewHost() {
  return typeof window !== "undefined" && window.location.hostname.endsWith("app.github.dev");
}
function LegacyMigrationGate() {
  const userId = readStoredUserId();
  const destination = new URL(OFFICIAL_APP_URL);
  if (userId) destination.searchParams.set("transfer", userId);
  return <main className="invite-browser-gate"><section className="invite-browser-card">
    <div className="invite-browser-logo">둘둘</div><small>둘둘 정식 주소가 생겼어요</small>
    <h1>이제 새 둘둘로<br />이동해 주세요.</h1>
    <p>아래 버튼을 누르면 지금 사용하던 프로필과 모임을 새 앱에서 이어서 불러옵니다. 앞으로는 새 주소에서 자동 업데이트됩니다.</p>
    <button onClick={() => { window.location.href = destination.toString(); }}>기존 모임 그대로 이동</button>
    <div className="ios-invite-help"><strong>홈 화면 아이콘도 한 번만 바꿔 주세요</strong><span>새 둘둘이 열린 뒤 설치 안내를 따라 홈 화면에 추가하고, 예전 둘둘 아이콘은 삭제하면 됩니다.</span></div>
  </section></main>;
}
function InviteBrowserGate({ inviteToken }: { inviteToken: string }) {
  const isIOS = typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const openExternal = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set("invite", inviteToken);
    localStorage.setItem(PENDING_INVITE_KEY, inviteToken);
    saveCookie(PENDING_INVITE_KEY, inviteToken);
    if (!isIOS) {
      const fallback = encodeURIComponent(url.toString());
      window.location.href = "intent://" + url.host + url.pathname + url.search + "#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=" + fallback + ";end";
      return;
    }
    await navigator.clipboard?.writeText(url.toString()).catch(() => undefined);
  };
  return <main className="invite-browser-gate"><section className="invite-browser-card">
    <div className="invite-browser-logo">둘둘</div>
    <small>모임 초대장이 도착했어요</small>
    <h1>설치된 둘둘 하나에<br />모임을 추가해 주세요.</h1>
    <p>링크를 복사한 뒤 설치된 둘둘에서 모임 이름을 누르고 ‘초대받은 모임 추가’를 선택하세요. 동창·창단 모임이 한 앱에 함께 표시됩니다.</p>
    <button onClick={() => void openExternal()}>{isIOS ? "초대 링크 복사하기" : "Chrome에서 초대 수락하기"}</button>
    {isIOS && <div className="ios-invite-help"><strong>아이폰에서 여는 방법</strong><span>‘초대 링크 복사하기’를 누르고 홈 화면의 둘둘을 여세요. 모임 이름 → 초대받은 모임 추가에서 붙여 넣으면 됩니다.</span></div>}
  </section></main>;
}

export default function DuldulApp() {
  const [user, setUser] = useState<User | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [activeGroupId, setActiveGroupId] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [feed, setFeed] = useState<FeedPayload>({ events: [], responses: [], notes: [] });
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationPayload>({ needsLocation: false, interests: [], recommendations: [] });
  const [recommendLoading, setRecommendLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [groupMenu, setGroupMenu] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [travelPlannerOpen, setTravelPlannerOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [inviteOptionsOpen, setInviteOptionsOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const [inviteExpiry, setInviteExpiry] = useState(7);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationPromptOpen, setNotificationPromptOpen] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [pushPreferences, setPushPreferences] = useState<PushPreferences>(defaultPushPreferences);
  const [adminOpen, setAdminOpen] = useState(false);
  const [environmentOpen, setEnvironmentOpen] = useState(false);
  const [joinInviteOpen, setJoinInviteOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [showIOSInstall, setShowIOSInstall] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [preferences, setPreferences] = useState<AppPreferences>(defaultPreferences);
  const previousUnread = useRef<Record<string, number>>({});
  const inviteToken = readInviteTokenFromBrowser();
  const activeGroup = groups.find((group) => group.id === activeGroupId) || groups[0] || null;


  useEffect(() => {
    const prefs = loadPreferences();
    setNotificationPermission("Notification" in window ? Notification.permission : "unsupported");
    const requestedTab = new URLSearchParams(window.location.search).get("tab") as Tab | null;
    const firstTab = requestedTab && ["home", "calendar", "chat", "ai", "records", "settings"].includes(requestedTab) ? requestedTab : prefs.startTab;
    setPreferences(prefs); setTab(firstTab); applyPreferences(prefs);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    setShowIOSInstall(ios && !standalone && sessionStorage.getItem("duldul-install-dismissed") !== "1");
    const onInstallPrompt = (event: Event) => { event.preventDefault(); setInstallPrompt(event as InstallPromptEvent); };
    window.addEventListener("beforeinstallprompt", onInstallPrompt);
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").then((registration) => {
      if (registration.waiting) registration.waiting.postMessage({ type: "SKIP_WAITING" });
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker?.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) worker.postMessage({ type: "SKIP_WAITING" });
        });
      });
      void registration.update();
    }).catch(() => undefined);
    let refreshing = false;
    const onControllerChange = () => { if (!refreshing) { refreshing = true; window.location.reload(); } };
    navigator.serviceWorker?.addEventListener("controllerchange", onControllerChange);
    const onUnhandled = (event: PromiseRejectionEvent) => { event.preventDefault(); console.warn("둘둘 처리되지 않은 요청", event.reason); };
    window.addEventListener("unhandledrejection", onUnhandled);
    return () => { window.removeEventListener("unhandledrejection", onUnhandled); window.removeEventListener("beforeinstallprompt", onInstallPrompt); navigator.serviceWorker?.removeEventListener("controllerchange", onControllerChange); };
  }, []);


  const applyApp = useCallback((data: AppPayload) => {
    setUser(data.user);
    const nextGroups = Array.isArray(data.groups) ? data.groups : [];
    setGroups(nextGroups);
    setActiveGroupId((current) => {
      if (nextGroups.some((group) => group.id === current)) return current;
      const saved = localStorage.getItem("duldul-active-group");
      if (saved && nextGroups.some((group) => group.id === saved)) return saved;
      return nextGroups[0]?.id || "";
    });
  }, []);


  const bootstrap = useCallback(async (userId: string, silent = false) => {
    try {
      const params = new URLSearchParams({ userId }); if (inviteToken) params.set("invite", inviteToken);
      const data = await requestJson<AppPayload>(`/api/app?${params}`); applyApp(data);
      if (inviteToken && data.invite && !data.groups.some((group) => group.id === String(data.invite?.group_id))) {
        const joined = await requestJson<AppPayload & { groupId: string }>("/api/app", {
          method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "joinGroup", userId, token: inviteToken }),
        });
        applyApp(joined); setActiveGroupId(joined.groupId); clearPendingInvite(); setNotice("초대받은 모임에 들어왔어요.");
      } else if (inviteToken && data.invite && data.groups.some((group) => group.id === String(data.invite?.group_id))) {
        clearPendingInvite();
      }
    } catch (error) {
      if (!silent) setNotice(error instanceof Error ? error.message : "앱을 불러오지 못했어요.");
      throw error;
    }
  }, [applyApp, inviteToken]);


  useEffect(() => {
    const transferId = new URLSearchParams(window.location.search).get("transfer")?.trim() || "";
    if (transferId) {
      persistUserId(transferId);
      const url = new URL(window.location.href); url.searchParams.delete("transfer"); window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
    const userId = transferId || readStoredUserId();
    if (!userId) { setLoading(false); return; }
    void bootstrap(userId).catch(() => undefined).finally(() => setLoading(false));
  }, [bootstrap]);


  const loadFeed = useCallback(async (silent = true) => {
    if (!user?.id || !activeGroupId) return;
    try {
      const params = new URLSearchParams({ userId: user.id, groupId: activeGroupId });
      setFeed(await requestJson<FeedPayload>(`/api/group-feed?${params}`));
    } catch (error) { if (!silent) setNotice(error instanceof Error ? error.message : "일정을 불러오지 못했어요."); }
  }, [activeGroupId, user?.id]);
  const loadRecords = useCallback(async (silent = true) => {
    if (!user?.id || !activeGroupId) return;
    try {
      const params = new URLSearchParams({ userId: user.id, groupId: activeGroupId });
      const data = await requestJson<{ records: RecordItem[] }>(`/api/records?${params}`); setRecords(data.records || []);
    } catch (error) { if (!silent) setNotice(error instanceof Error ? error.message : "기록을 불러오지 못했어요."); }
  }, [activeGroupId, user?.id]);
  const loadRecommendations = useCallback(async (silent = true) => {
    if (!user?.id || !activeGroupId) return;
    setRecommendLoading(true);
    try {
      const params = new URLSearchParams({ userId: user.id, groupId: activeGroupId });
      setRecommendations(await requestJson<RecommendationPayload>(`/api/recommendations?${params}`));
    } catch (error) { if (!silent) setNotice(error instanceof Error ? error.message : "추천 장소를 불러오지 못했어요."); }
    finally { setRecommendLoading(false); }
  }, [activeGroupId, user?.id]);


  useEffect(() => {
    if (!activeGroup || !user) return;
    localStorage.setItem("duldul-active-group", activeGroup.id);
    void loadFeed(); void loadRecords(); void loadRecommendations();
    const heartbeat = () => requestJson<{ ok: boolean }>("/api/app", {
      method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
      body: JSON.stringify({ action: "heartbeat", userId: user.id, groupId: activeGroup.id }),
    }).catch(() => undefined);
    void heartbeat();
    const timer = window.setInterval(() => {
      void heartbeat(); void bootstrap(user.id, true).catch(() => undefined); void loadFeed(true);
    }, 45000);
    return () => window.clearInterval(timer);
  }, [activeGroup?.id, bootstrap, loadFeed, loadRecords, loadRecommendations, user?.id]);


  useEffect(() => {
    if (!activeGroup) return;
    const previous = previousUnread.current[activeGroup.id] ?? activeGroup.unread_notice_count;
    if (activeGroup.unread_notice_count > previous && pushPreferences.enabled && pushPreferences.notice) {
      if (preferences.vibration && navigator.vibrate) navigator.vibrate([80, 50, 80]);
      if (preferences.sound) beep();
    }
    previousUnread.current[activeGroup.id] = activeGroup.unread_notice_count;
  }, [activeGroup, preferences.sound, preferences.vibration, pushPreferences.enabled, pushPreferences.notice]);


  useEffect(() => {
    if (!notice) return; const timer = window.setTimeout(() => setNotice(""), 3600); return () => window.clearTimeout(timer);
  }, [notice]);


  useEffect(() => {
    if (!user) return;
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setNotificationPermission("unsupported"); return;
    }
    setNotificationPermission(Notification.permission);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (/iPhone|iPad|iPod/i.test(navigator.userAgent) && !standalone) return;
    if (Notification.permission === "granted") {
      void connectPushNotifications(false).catch(() => undefined);
    } else if (Notification.permission === "default" && sessionStorage.getItem("duldul-notification-prompt-dismissed") !== "1") {
      setNotificationPromptOpen(true);
    }
  }, [user?.id]);


  async function register(displayName: string, avatarEmoji: string) {
    const userId = makeLocalId();
    const data = await requestJson<AppPayload & { userId: string }>("/api/app", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "register", userId, displayName, avatarEmoji, inviteToken }),
    });
    persistUserId(data.userId); applyApp(data);
    if (inviteToken) {
      const joined = await requestJson<AppPayload & { groupId: string }>("/api/app", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "joinGroup", userId: data.userId, token: inviteToken }),
      });
      applyApp(joined); setActiveGroupId(joined.groupId); clearPendingInvite();
    }
  }
  async function createGroup(name: string, emoji: string, color: string) {
    if (!user) return;
    const data = await requestJson<AppPayload & { groupId: string }>("/api/app", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "createGroup", userId: user.id, name, emoji, color }),
    });
    applyApp(data); setActiveGroupId(data.groupId); setCreateGroupOpen(false); setNotice("새 모임을 만들었어요.");
  }
  async function createInvite(expiryDays: number) {
    if (!user || !activeGroup) return;
    try {
      const data = await requestJson<{ token: string; expiryDays: number }>("/api/app", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "createInvite", userId: user.id, groupId: activeGroup.id, expiryDays }),
      });
      setInviteExpiry(data.expiryDays); setInviteUrl(`${window.location.origin}${window.location.pathname}?invite=${data.token}`);
      setInviteOptionsOpen(false); setInviteOpen(true);
    } catch (error) { setNotice(error instanceof Error ? error.message : "초대장을 만들지 못했어요."); }
  }
  async function shareInvite() {
    if (!inviteUrl || !activeGroup) return;
    if (navigator.share) await navigator.share({ title: `${activeGroup.name} 초대장`, text: `둘둘에서 ${activeGroup.name} 모임에 함께해요.`, url: inviteUrl }).catch(() => undefined);
    else { await navigator.clipboard.writeText(inviteUrl); setNotice("초대 링크를 복사했어요."); }
  }
  async function postApp(action: string, extra: Record<string, unknown> = {}) {
    if (!user) throw new Error("사용자 정보를 확인해 주세요.");
    const data = await requestJson<AppPayload>("/api/app", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, userId: user.id, ...extra }),
    });
    applyApp(data); return data;
  }
  async function joinInvitedGroup(value: string) {
    if (!user) return;
    const token = inviteTokenFromText(value);
    if (!token) throw new Error("초대 링크를 붙여 넣어 주세요.");
    const joined = await requestJson<AppPayload & { groupId: string }>("/api/app", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "joinGroup", userId: user.id, token }),
    });
    applyApp(joined); setActiveGroupId(joined.groupId); setJoinInviteOpen(false); setGroupMenu(false); setTab("home"); clearPendingInvite(); setNotice("초대받은 모임을 이 둘둘에 추가했어요.");
  }
  async function connectPushNotifications(requestPermission = true) {
    if (!user || !("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("이 기기에서는 푸시 알림을 사용할 수 없어요.");
    const standalone = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    if (/iPhone|iPad|iPod/i.test(navigator.userAgent) && !standalone) throw new Error("아이폰은 먼저 공유 버튼에서 ‘홈 화면에 추가’한 뒤, 설치된 둘둘에서 알림을 켜 주세요.");
    const permission = Notification.permission === "granted" ? "granted" : requestPermission ? await Notification.requestPermission() : Notification.permission;
    setNotificationPermission(permission);
    if (permission !== "granted") throw new Error("기기 설정에서 둘둘 알림을 허용해 주세요.");
    const config = await requestJson<{ enabled: boolean; publicKey: string }>("/api/push");
    if (!config.enabled || !config.publicKey) throw new Error("알림 서버 설정이 아직 완료되지 않았어요.");
    const registration = await navigator.serviceWorker.ready;
    const existing = await registration.pushManager.getSubscription();
    const subscription = existing || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: applicationServerKey(config.publicKey) });
    const data = await requestJson<{ ok: boolean; preferences: PushPreferences }>("/api/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId: user.id, subscription: subscription.toJSON() }) });
    const next = data.preferences || defaultPushPreferences;
    setPushPreferences(next); setNotificationPromptOpen(false);
    return next;
  }
  async function enablePushNotifications() {
    const next = await connectPushNotifications(true);
    setNotice("공지·사진·한마디·채팅 알림을 켰어요.");
    return next;
  }
  async function savePushPreferences(next: PushPreferences) {
    if (!user || !("Notification" in window) || !("serviceWorker" in navigator)) throw new Error("이 기기에서는 알림 설정을 바꿀 수 없어요.");
    const previous = pushPreferences;
    setPushPreferences(next);
    try {
      if (Notification.permission !== "granted") {
        if (!next.enabled) { setPushPreferences(next); return; }
        await connectPushNotifications(true);
      }
      const registration = await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription && next.enabled) {
        await connectPushNotifications(false);
        subscription = await registration.pushManager.getSubscription();
      }
      if (!subscription) { setPushPreferences(next); return; }
      const data = await requestJson<{ ok: boolean; preferences: PushPreferences }>("/api/push", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "preferences", userId: user.id, endpoint: subscription.endpoint, preferences: next }),
      });
      setPushPreferences(data.preferences || next);
      setNotice(next.enabled ? "알림 설정을 저장했어요." : "이 기기의 둘둘 알림을 껐어요.");
    } catch (error) {
      setPushPreferences(previous); throw error;
    }
  }
  async function openNotifications() {
    if (!activeGroup || !user) return;
    setNotificationOpen(true);
    if (activeGroup.unread_notice_count > 0) {
      try { await postApp("markNoticesRead", { groupId: activeGroup.id }); } catch { /* keep list usable */ }
    }
  }
  async function respond(eventId: number, response: EventResponse["response"]) {
    if (!user || !activeGroup) return;
    const previous = feed;
    setFeed((current) => ({ ...current, responses: [...current.responses.filter((item) => !(item.event_id === eventId && item.user_id === user.id)), { event_id: eventId, user_id: user.id, response }] }));
    try {
      const data = await requestJson<FeedPayload>("/api/group-feed", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "respond", userId: user.id, groupId: activeGroup.id, eventId, response }),
      }); setFeed(data);
    } catch (error) { setFeed(previous); setNotice(error instanceof Error ? error.message : "참석 응답을 저장하지 못했어요."); }
  }
  function saveEnvironment(next: AppPreferences) {
    setPreferences(next); localStorage.setItem("duldul-app-preferences", JSON.stringify(next)); applyPreferences(next); setEnvironmentOpen(false); setNotice("앱 환경을 저장했어요.");
  }


  if (isLegacyPreviewHost()) return <LegacyMigrationGate />;
  if (inviteToken && isKakaoInAppBrowser()) return <InviteBrowserGate inviteToken={inviteToken} />;
  if (loading) return <main className="loading-screen"><LoaderCircle /><p>둘둘을 준비하고 있어요.</p></main>;
  if (!user) return <Onboarding onSubmit={register} inviteToken={inviteToken} />;
  if (!groups.length) return <><EmptyGroups user={user} onCreate={() => setCreateGroupOpen(true)} />{createGroupOpen && <CreateGroupModal onClose={() => setCreateGroupOpen(false)} onCreate={createGroup} />}{notice && <div className="toast">{notice}</div>}</>;


  return <main className="app-shell">
    {(installPrompt || showIOSInstall) && <aside className="install-banner"><div><Download /><span><strong>둘둘 앱으로 바로 사용</strong><small>{showIOSInstall ? "공유 버튼 → 홈 화면에 추가" : "홈 화면에 설치하면 더 편해요."}</small></span></div><button onClick={async () => { if (installPrompt) { await installPrompt.prompt(); await installPrompt.userChoice; setInstallPrompt(null); } else setNotice("아이폰 아래의 공유 버튼을 누르고 ‘홈 화면에 추가’를 선택하세요."); }}>설치</button><button className="banner-close" aria-label="닫기" onClick={() => { setInstallPrompt(null); setShowIOSInstall(false); sessionStorage.setItem("duldul-install-dismissed", "1"); }}><X /></button></aside>}
    {waitingWorker && <aside className="update-banner"><div><RefreshCw /><span><strong>새 버전 준비 완료</strong><small>누르면 같은 둘둘이 바로 업데이트돼요.</small></span></div><button onClick={() => waitingWorker.postMessage({ type: "SKIP_WAITING" })}>업데이트</button></aside>}
    <TopBar group={activeGroup} onGroupMenu={() => setGroupMenu(true)} onNotifications={() => void openNotifications()} />
    <section className="app-content">
      {tab === "home" && activeGroup && <HomeView group={activeGroup} user={user} feed={feed} recommendations={recommendations} recommendLoading={recommendLoading}
        onRefreshRecommendations={() => void loadRecommendations(false)} onRespond={respond} onTab={setTab} onEvent={() => setEventOpen(true)}
        onTravel={() => setTravelPlannerOpen(true)} onInvite={() => setInviteOptionsOpen(true)} onNote={() => setNoteOpen(true)} onStatus={async (status) => {
          try {
            localStorage.setItem(`duldul-status-${activeGroup.id}`, JSON.stringify({ text: status, updatedAt: Date.now() }));
            await requestJson<{ ok: boolean }>("/api/app", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "heartbeat", userId: user.id, groupId: activeGroup.id, statusMessage: status, hasStatusUpdate: true }) });
            await bootstrap(user.id, true); setNotice(status ? "상태를 저장했어요. 4시간 뒤 자동 해제돼요." : "상태를 지웠어요.");
          } catch (error) { setNotice(error instanceof Error ? error.message : "상태를 저장하지 못했어요."); }
        }} />}
      {tab === "calendar" && activeGroup && <CalendarView group={activeGroup} user={user} feed={feed} onRespond={respond} onCreate={() => setEventOpen(true)} />}
      {tab === "chat" && activeGroup && <GroupChatView group={activeGroup} user={user} />}
      {tab === "ai" && activeGroup && <GroqAiView group={activeGroup} user={user} />}
      {tab === "records" && activeGroup && <RecordsView records={records} user={user} onAdd={() => setRecordOpen(true)} onDelete={async (id) => {
        try {
          const params = new URLSearchParams({ id, userId: user.id });
          const data = await requestJson<{ records: RecordItem[] }>(`/api/records?${params}`, { method: "DELETE" }); setRecords(data.records || []);
        } catch (error) { setNotice(error instanceof Error ? error.message : "기록을 삭제하지 못했어요."); }
      }} />}
      {tab === "settings" && activeGroup && <SettingsView user={user} group={activeGroup} groups={groups} onInvite={() => setInviteOptionsOpen(true)} onJoinInvite={() => setJoinInviteOpen(true)} onEnableNotifications={enablePushNotifications}
        notificationPermission={notificationPermission} pushPreferences={pushPreferences} onSavePushPreferences={savePushPreferences}
        onProfile={async (name, emoji) => { try { await postApp("updateProfile", { displayName: name, avatarEmoji: emoji }); setNotice("프로필을 저장했어요."); } catch (error) { setNotice(error instanceof Error ? error.message : "프로필을 저장하지 못했어요."); } }}
        onPreferences={async (values) => { try {
          const prepared = { ...values } as Record<string, unknown>;
          if ((prepared.homeLat === "" || prepared.homeLat == null) && String(prepared.homeAddress || "").trim()) {
            const found = await requestJson<{ address: string; lat: number; lon: number }>("/api/recommendations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ userId: user.id, groupId: activeGroup.id, address: prepared.homeAddress }) });
            prepared.homeAddress = found.address; prepared.homeLat = found.lat; prepared.homeLon = found.lon;
          }
          await postApp("updatePreferences", prepared); setNotice("출발 위치와 차량 정보를 저장했어요."); void loadRecommendations(false);
        } catch (error) { setNotice(error instanceof Error ? error.message : "설정을 저장하지 못했어요."); } }}
        onInterests={async (interests) => { try { await postApp("updateInterests", { groupId: activeGroup.id, interests }); setNotice("모임 관심사를 저장했어요."); void loadRecommendations(false); } catch (error) { setNotice(error instanceof Error ? error.message : "관심사를 저장하지 못했어요."); } }}
        onCreateGroup={() => setCreateGroupOpen(true)} onAdmin={() => setAdminOpen(true)} onEnvironment={() => setEnvironmentOpen(true)} />}
    </section>
    <BottomNav tab={tab} setTab={setTab} />
    {notice && <div className="toast">{notice}</div>}
    {groupMenu && <GroupSheet groups={groups} activeId={activeGroupId} onClose={() => setGroupMenu(false)} onSelect={(id) => { setActiveGroupId(id); setGroupMenu(false); setTab("home"); }} onCreate={() => { setGroupMenu(false); setCreateGroupOpen(true); }} onJoinInvite={() => { setGroupMenu(false); setJoinInviteOpen(true); }} />}
    {createGroupOpen && <CreateGroupModal onClose={() => setCreateGroupOpen(false)} onCreate={createGroup} />}
    {eventOpen && activeGroup && <EventModal onClose={() => setEventOpen(false)} onCreate={async (values) => {
      try {
        const data = await requestJson<FeedPayload>("/api/group-feed", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "createEvent", userId: user.id, groupId: activeGroup.id, ...values }) });
        setFeed(data); setEventOpen(false); setNotice("일정을 만들었어요.");
      } catch (error) { setNotice(error instanceof Error ? error.message : "일정을 만들지 못했어요."); }
    }} />}
    {travelPlannerOpen && activeGroup && <TravelPlannerModal group={activeGroup} user={user} onClose={() => setTravelPlannerOpen(false)} onSaved={(items) => {
      setRecords(items); setTravelPlannerOpen(false); setTab("records"); setNotice("여행 일정표를 모임 기록에 저장했어요.");
    }} />}
    {noteOpen && activeGroup && <TextModal title="오늘 한 줄" placeholder="모임 사람들에게 한마디 남겨보세요." onClose={() => setNoteOpen(false)} onSave={async (body) => {
      const data = await requestJson<FeedPayload>("/api/group-feed", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "addNote", userId: user.id, groupId: activeGroup.id, body }) });
      setFeed(data); setNoteOpen(false);
    }} />}
    {recordOpen && activeGroup && <RecordModal group={activeGroup} user={user} onClose={() => setRecordOpen(false)} onSaved={(items) => { setRecords(items); setRecordOpen(false); setNotice("기록을 저장했어요."); }} />}
    {inviteOptionsOpen && <InviteOptionsModal onClose={() => setInviteOptionsOpen(false)} onCreate={createInvite} />}
    {inviteOpen && <InviteModal url={inviteUrl} expiryDays={inviteExpiry} groupName={activeGroup?.name || "모임"} onClose={() => setInviteOpen(false)} onShare={shareInvite} />}
    {joinInviteOpen && <JoinInviteModal onClose={() => setJoinInviteOpen(false)} onJoin={joinInvitedGroup} />}
    {notificationPromptOpen && <NotificationOptInModal onEnable={enablePushNotifications} onLater={() => { setNotificationPromptOpen(false); sessionStorage.setItem("duldul-notification-prompt-dismissed", "1"); }} />}
    {notificationOpen && activeGroup && <NotificationModal group={activeGroup} canPost={["owner", "manager"].includes(activeGroup.role)} onClose={() => setNotificationOpen(false)} onPost={async (title, body) => {
      try { await postApp("postNotice", { groupId: activeGroup.id, title, body }); setNotice("공지를 올렸어요."); } catch (error) { setNotice(error instanceof Error ? error.message : "공지를 올리지 못했어요."); throw error; }
    }} />}
    {adminOpen && activeGroup && <AdminModal group={activeGroup} currentUserId={user.id} onClose={() => setAdminOpen(false)} onRole={async (targetUserId, role) => {
      try { await postApp("setMemberRole", { groupId: activeGroup.id, targetUserId, role }); setNotice("권한을 변경했어요."); } catch (error) { setNotice(error instanceof Error ? error.message : "권한을 바꾸지 못했어요."); }
    }} onKick={async (targetUserId) => {
      try { await postApp("kickMember", { groupId: activeGroup.id, targetUserId }); setNotice("모임원을 내보냈어요."); } catch (error) { setNotice(error instanceof Error ? error.message : "모임원을 내보내지 못했어요."); }
    }} />}
    {environmentOpen && <AppEnvironmentModal preferences={preferences} onClose={() => setEnvironmentOpen(false)} onSave={saveEnvironment} />}
  </main>;
}


function TopBar({ group, onGroupMenu, onNotifications }: { group: Group | null; onGroupMenu: () => void; onNotifications: () => void }) {
  return <header className="topbar"><strong className="brand">둘둘</strong><button className="group-switch" onClick={onGroupMenu} aria-label="모임 바꾸기"><span>{group?.emoji || "👥"}</span>{group?.name || "모임 선택"}<ChevronDown /></button><div className="top-actions"><button aria-label="공지와 알림" onClick={onNotifications}><Bell />{Boolean(group?.unread_notice_count) && <i />}</button></div></header>;
}


function HomeView({ group, user, feed, recommendations, recommendLoading, onRefreshRecommendations, onRespond, onTab, onEvent, onTravel, onInvite, onNote, onStatus }: {
  group: Group; user: User; feed: FeedPayload; recommendations: RecommendationPayload; recommendLoading: boolean;
  onRefreshRecommendations: () => void; onRespond: (eventId: number, response: EventResponse["response"]) => void;
  onTab: (tab: Tab) => void; onEvent: () => void; onTravel: () => void; onInvite: () => void; onNote: () => void; onStatus: (status: string) => Promise<void>;
}) {
  const [status, setStatus] = useState(group.members.find((member) => member.id === user.id)?.status_message || "");
  useEffect(() => { setStatus(group.members.find((member) => member.id === user.id)?.status_message || ""); }, [group.id, group.members, user.id]);
  const upcoming = useMemo(() => feed.events.filter((item) => eventDateTime(item) >= Date.now()).sort((a, b) => eventDateTime(a) - eventDateTime(b)), [feed.events]);
  const next = upcoming[0]; const myResponse = next ? feed.responses.find((item) => item.event_id === next.id && item.user_id === user.id)?.response || "pending" : "pending";
  const online = group.members.filter((member) => member.online);
  return <div className="page home-page">
    <section className="presence-card card"><header><div><UsersRound /><strong>현재 <em>{online.length}명</em> 접속 중</strong></div><span>{group.members.length}명 모임</span></header><div className="member-row">{group.members.slice(0, 10).map((member) => <article key={member.id} className={member.online ? "member online" : "member"}><div className="avatar"><span>{member.avatar_emoji}</span><b /></div><strong>{member.display_name}</strong><small>{member.online ? "접속 중" : timeAgo(member.last_seen_at)}</small>{member.status_message && <p>{member.status_message}</p>}</article>)}</div><form className="status-form" onSubmit={(event) => { event.preventDefault(); void onStatus(status.trim()); }}><div><input value={status} onChange={(event) => setStatus(event.target.value)} placeholder="지금 내 상태를 한 줄로 알려주세요." maxLength={80} /><small>저장 후 4시간이 지나면 자동으로 사라져요.</small></div><button>저장</button></form></section>
    <section className="next-card card"><header><div><CalendarDays /><strong>다음 약속</strong></div><button onClick={() => onTab("calendar")}>전체 일정 <ChevronRight /></button></header>{next ? <><div className="event-main"><div className="date-box"><small>{prettyDate(next.event_date)}</small><strong>{next.event_time}</strong></div><div className="event-copy"><h2>{next.title}</h2><p><MapPin />{next.place || "장소 미정"}</p>{next.memo && <small>{next.memo}</small>}</div></div><ResponseButtons selected={myResponse} onSelect={(value) => onRespond(next.id, value)} /><ResponseSummary group={group} responses={feed.responses.filter((item) => item.event_id === next.id)} /></> : <button className="empty-action" onClick={onEvent}><Plus /> 첫 일정을 만들어 보세요.</button>}</section>
    <section className="section-block"><header className="section-title"><div><Megaphone /><strong>오늘 한 줄</strong></div><button onClick={onNote}><Plus /> 남기기</button></header><div className="note-scroll">{feed.notes.length ? feed.notes.slice(0, 8).map((note) => <article className="note-card" key={note.id}><div><span>{note.avatar_emoji}</span><strong>{note.display_name}</strong><small>{timeAgo(note.created_at)}</small></div><p>{note.body}</p></article>) : <p className="empty-copy">아직 한 줄이 없어요. 오늘의 기분부터 남겨보세요.</p>}</div></section>
    <section className="section-block"><header className="section-title"><div><Sparkles /><strong>빠른 메뉴</strong></div></header><div className="quick-grid"><button onClick={onEvent}><CalendarDays /><span>일정 만들기</span></button><button onClick={onTravel}><Plane /><span>여행 플래너</span></button><button onClick={() => onTab("ai")}><Bot /><span>AI에게 물어보기</span></button><button onClick={onInvite}><Link2 /><span>초대장 보내기</span></button><button onClick={() => onTab("records")}><ImageIcon /><span>사진 기록</span></button><button onClick={onNote}><FileText /><span>오늘 한 줄</span></button></div></section>
    <section className="recommendation card"><header><div><Sparkles /><strong>100km 안 모임 추천</strong></div><button className="tiny-action" onClick={onRefreshRecommendations} disabled={recommendLoading}>{recommendLoading ? "찾는 중…" : "새로 찾기"}</button></header><div className="interest-chips">{(recommendations.interests.length ? recommendations.interests : group.interests).map((item) => <span key={item}>{item}</span>)}</div>{recommendations.needsLocation ? <button className="location-needed" onClick={() => onTab("settings")}><MapPin /><div><strong>출발 위치를 먼저 저장해 주세요.</strong><small>설정에서 집 위치를 저장하면 거리와 예상 시간이 나와요.</small></div><ChevronRight /></button> : <div className="recommend-grid live">{recommendations.recommendations.map((item) => <button className="recommend-card" key={item.id} onClick={() => window.open(item.mapUrl, "_blank", "noopener,noreferrer")}>{item.imageUrl && <img className="recommend-photo" src={item.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />}<header><span>{item.category}</span><small>{item.source}</small></header><strong>{item.name}</strong><p>{item.address}</p><div className="recommend-meta"><span>{item.distanceKm == null ? "주변 검색" : `${item.distanceKm}km`}</span><span>{item.durationMin == null ? "시간 확인" : `약 ${item.durationMin}분`}</span><span>{item.temperature == null ? item.weather : `${item.weather} ${item.temperature}°`}</span></div><small className="open-map">지도 열기 <ExternalLink /></small></button>)}</div>}{recommendations.warning && <p className="recommend-warning">{recommendations.warning}</p>}{!recommendLoading && !recommendations.needsLocation && !recommendations.recommendations.length && <p className="empty-copy">추천 장소를 불러오지 못했어요. 새로 찾기를 눌러 주세요.</p>}</section>
  </div>;
}


function ResponseButtons({ selected, onSelect }: { selected: EventResponse["response"]; onSelect: (value: EventResponse["response"]) => void }) {
  return <div className="response-buttons">{(["going", "pending", "declined"] as const).map((value) => <button type="button" key={value} className={`${value} ${selected === value ? "selected" : ""}`} onClick={() => onSelect(value)}>{value === "going" ? <Check /> : value === "pending" ? <Clock3 /> : <X />}{responseLabel[value]}</button>)}</div>;
}
function ResponseSummary({ group, responses }: { group: Group; responses: EventResponse[] }) {
  const byUser = new Map(responses.map((item) => [item.user_id, item.response]));
  const memberResponses = group.members.map((member) => ({ member, response: byUser.get(member.id) || "pending" as const }));
  const counts = { going: 0, pending: 0, declined: 0 };
  memberResponses.forEach((item) => { counts[item.response] += 1; });
  const goingNames = memberResponses.filter((item) => item.response === "going").map((item) => item.member.display_name);
  return <div className="response-summary"><span>참석 {counts.going}</span><span>미정 {counts.pending}</span><span>불참 {counts.declined}</span>{goingNames.length > 0 && <small>참석: {goingNames.join(", ")}</small>}</div>;
}


function CalendarView({ group, user, feed, onRespond, onCreate }: { group: Group; user: User; feed: FeedPayload; onRespond: (eventId: number, response: EventResponse["response"]) => void; onCreate: () => void }) {
  const [month, setMonth] = useState(() => new Date()); const year = month.getFullYear(); const mon = month.getMonth();
  const first = new Date(year, mon, 1); const last = new Date(year, mon + 1, 0).getDate();
  const cells: Array<number | null> = [...Array(first.getDay()).fill(null), ...Array.from({ length: last }, (_, index) => index + 1)]; while (cells.length % 7) cells.push(null);
  const future = feed.events.filter((item) => eventDateTime(item) >= Date.now()).sort((a, b) => eventDateTime(a) - eventDateTime(b));
  return <div className="page calendar-page"><header className="page-heading"><div><small>{group.name}</small><h1>일정</h1></div><button className="round-action" onClick={onCreate}><Plus /></button></header><section className="calendar-card card"><header><button onClick={() => setMonth(new Date(year, mon - 1, 1))}><ChevronLeft /></button><strong>{year}년 {mon + 1}월</strong><button onClick={() => setMonth(new Date(year, mon + 1, 1))}><ChevronRight /></button></header><div className="calendar-grid">{["일", "월", "화", "수", "목", "금", "토"].map((day) => <span className="weekday" key={day}>{day}</span>)}{cells.map((day, index) => { if (!day) return <span className="day empty" key={`e-${index}`} />; const date = `${year}-${String(mon + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`; const count = feed.events.filter((event) => event.event_date === date).length; return <span className={`day ${date === localDate() ? "today" : ""}`} key={date}><b>{day}</b>{count > 0 && <i>{count}</i>}</span>; })}</div></section><section className="section-block"><header className="section-title"><div><CalendarDays /><strong>다가오는 일정</strong></div></header><div className="event-list">{future.map((event) => { const mine = feed.responses.find((item) => item.event_id === event.id && item.user_id === user.id)?.response || "pending"; const eventResponses = feed.responses.filter((item) => item.event_id === event.id); return <article className="event-row card expanded" key={event.id}><div className="event-date"><strong>{event.event_date.slice(5).replace("-", ".")}</strong><small>{event.event_time}</small></div><div className="event-details"><h3>{event.title}</h3><p><MapPin />{event.place || "장소 미정"}</p><small>{event.memo}</small><ResponseButtons selected={mine} onSelect={(value) => onRespond(event.id, value)} /><ResponseSummary group={group} responses={eventResponses} /></div></article>; })}{!future.length && <p className="empty-copy">등록된 일정이 없어요.</p>}</div></section></div>;
}


function GroupChatView({ group, user }: { group: Group; user: User }) {
  const [messages, setMessages] = useState<GroupChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const bottom = useRef<HTMLDivElement | null>(null);
  const load = useCallback(async (silent = false) => {
    try {
      const params = new URLSearchParams({ groupId: group.id, userId: user.id });
      const data = await requestJson<{ messages: GroupChatMessage[] }>(`/api/group-chat?${params}`);
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      setError("");
    } catch (err) { if (!silent) setError(err instanceof Error ? err.message : "채팅을 불러오지 못했어요."); }
  }, [group.id, user.id]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(true), 5000);
    return () => window.clearInterval(timer);
  }, [load]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const body = input.trim();
    if (!body || busy) return;
    setBusy(true); setError("");
    try {
      const data = await requestJson<{ messages: GroupChatMessage[] }>("/api/group-chat", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ groupId: group.id, userId: user.id, body }),
      });
      setMessages(data.messages || []); setInput("");
    } catch (err) { setError(err instanceof Error ? err.message : "메시지를 보내지 못했어요."); }
    finally { setBusy(false); }
  }
  return <div className="page group-chat-page">
    <div className="page-heading"><div><small>우리끼리 이야기</small><h1>우리 채팅</h1><p>{group.name} 모임원 모두에게 보입니다.</p></div><button className="round-action" onClick={() => void load()} aria-label="채팅 새로고침"><MessageCircle /></button></div>
    <section className="group-chat-card card">
      <div className="group-chat-list">
        {!messages.length && !error && <div className="group-chat-empty"><MessageCircle /><strong>첫 메시지를 남겨보세요.</strong><p>같은 모임의 대화가 여기에 함께 저장됩니다.</p></div>}
        {messages.map((message) => { const mine = message.user_id === user.id; return <article key={message.id} className={mine ? "group-message mine" : "group-message"}>
          {!mine && <span className="group-message-avatar">{message.avatar_emoji}</span>}<div><small>{mine ? "나" : message.display_name}</small><p>{message.body}</p><time>{new Date(message.created_at.replace(" ", "T") + "Z").toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</time></div>
        </article>; })}
        <div ref={bottom} />
      </div>
      {error && <p className="group-chat-error">{error}</p>}
      <form className="group-chat-compose" onSubmit={sendMessage}><textarea value={input} onChange={(event) => setInput(event.target.value)} placeholder="우리 모임에 메시지 보내기…" maxLength={500} rows={1} /><button disabled={busy || !input.trim()} aria-label="메시지 보내기"><Send /></button></form>
    </section>
  </div>;
}

function GroqAiView({ group, user }: { group: Group; user: User }) {
  const storageKey = `duldul-ai-chat-${group.id}`; const [messages, setMessages] = useState<ChatMessage[]>([]); const [input, setInput] = useState(""); const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState<{ llama?: { connected: boolean; model: string; provider: string } }>({});
  const bottom = useRef<HTMLDivElement | null>(null);
  useEffect(() => { try { const saved = JSON.parse(localStorage.getItem(storageKey) || "[]") as ChatMessage[]; setMessages(saved.filter((item) => item.role === "user" || item.role === "llama")); } catch { setMessages([]); } void requestJson<typeof health>("/api/ai-duo").then(setHealth).catch(() => setHealth({})); }, [storageKey]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  function keep(next: ChatMessage[]) { const trimmed = next.slice(-60); setMessages(trimmed); localStorage.setItem(storageKey, JSON.stringify(trimmed)); }
  function animate(id: string, fullText: string, role: ChatMessage["role"], startDelay = 0) {
    window.setTimeout(() => { let index = 0; const timer = window.setInterval(() => { index = Math.min(fullText.length, index + Math.max(1, Math.ceil(fullText.length / 90))); setMessages((current) => { const next = current.map((message) => message.id === id ? { ...message, role, text: fullText.slice(0, index), pending: index < fullText.length } : message); localStorage.setItem(storageKey, JSON.stringify(next.slice(-60))); return next; }); if (index >= fullText.length) window.clearInterval(timer); }, 28); }, startDelay);
  }
  async function ask(text: string) {
    const clean = text.trim(); if (!clean || busy) return; const stamp = Date.now(); const userMessage: ChatMessage = { id: `u-${stamp}`, role: "user", text: clean }; const llamaId = `l-${stamp}`;
    keep([...messages, userMessage, { id: llamaId, role: "llama", text: "", pending: true }]); setInput(""); setBusy(true);
    try {
      const history = messages.slice(-8).map((message) => ({ role: message.role === "user" ? "user" : "assistant", text: message.text }));
      const data = await requestJson<{ reply: string; provider: { ok: boolean; model: string; name: string } }>("/api/ai-duo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: clean, userName: user.display_name, groupName: group.name, history }) });
      animate(llamaId, data.reply, "llama");
      setHealth({ llama: { connected: data.provider.ok, model: data.provider.model, provider: data.provider.name } });
    } catch (error) {
      const message = error instanceof Error ? error.message : "AI 연결이 잠시 불안해요.";
      setMessages((current) => {
        const next = current.map((item) => item.id === llamaId ? { ...item, text: message, pending: false } : item);
        localStorage.setItem(storageKey, JSON.stringify(next.slice(-60)));
        return next;
      });
    } finally { setBusy(false); }
  }
  return <div className="page ai-page"><header className="page-heading"><div><small>{group.name}</small><h1>둘둘 AI 대화방</h1><p>Groq로 빠르게 답하는 Llama AI예요.</p></div><button className="round-action" onClick={() => keep([])} aria-label="대화 지우기"><Trash2 /></button></header><div className="provider-status"><span className={health.llama?.connected ? "ok" : "bad"}>Groq · Llama {health.llama?.connected ? "연결됨" : "확인 필요"}</span></div><div className="ai-chatroom">{!messages.length && <section className="ai-welcome card"><div><Sparkles /></div><h2>둘둘 AI에게 물어보세요.</h2><p>여행, 맛집, 카페, 축제, 일정과 사진 이야기를 빠르고 친절하게 정리해 드려요.</p><div>{["이번 주말 모임 장소 추천해줘", "6명이 갈 맛집 골라줘", "사진 내용을 함께 정리해줘"].map((item) => <button key={item} onClick={() => void ask(item)}>{item}</button>)}</div></section>}{messages.map((message) => message.role === "user" ? <article className="chat-user" key={message.id}><p>{message.text}</p><small>{user.display_name}</small></article> : <article className="ai-answer llama" key={message.id}><header><span>L</span><strong>둘둘 AI</strong>{message.pending && <i><b /><b /><b /></i>}</header><p>{message.text || "답변을 준비하고 있어요…"}<span className={message.pending ? "typing-caret" : ""} /></p></article>)}<div ref={bottom} /></div><form className="ai-composer" onSubmit={(event) => { event.preventDefault(); void ask(input); }}><textarea value={input} onChange={(event) => setInput(event.target.value)} placeholder="둘둘 AI에게 물어볼 내용을 입력하세요…" rows={1} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void ask(input); } }} /><button disabled={busy || !input.trim()} aria-label="보내기">{busy ? <LoaderCircle className="spin" /> : <Send />}</button></form></div>;
}


function RecordsView({ records, user, onAdd, onDelete }: { records: RecordItem[]; user: User; onAdd: () => void; onDelete: (id: string) => void }) {
  const [filter, setFilter] = useState<"all" | "photo" | "text">("all");
  const [openPhoto, setOpenPhoto] = useState<RecordItem | null>(null);
  const shown = filter === "all" ? records : records.filter((item) => item.type === filter);
  useEffect(() => {
    if (!openPhoto) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpenPhoto(null); };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [openPhoto]);
  const photoUrl = (item: RecordItem) => `/api/records/file/${item.id}?userId=${encodeURIComponent(user.id)}&v=${encodeURIComponent(item.created_at)}`;
  return <div className="page records-page"><header className="page-heading"><div><small>사진과 이야기</small><h1>기록</h1></div><button className="round-action" onClick={onAdd}><Plus /></button></header><div className="segment"><button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>전체</button><button className={filter === "photo" ? "active" : ""} onClick={() => setFilter("photo")}>사진</button><button className={filter === "text" ? "active" : ""} onClick={() => setFilter("text")}>타임라인</button></div><div className="record-grid">{shown.map((item) => <article className={`record-card card ${item.type}`} key={item.id}>{item.type === "photo" && <button className="record-photo-button" onClick={() => setOpenPhoto(item)} aria-label={`${item.title} 사진 크게 보기`}><img src={photoUrl(item)} alt={item.title} /></button>}<div className="record-body"><header><span>{item.avatar_emoji}</span><div><strong>{item.title}</strong><small>{item.display_name} · {prettyDate(item.created_at.slice(0, 10))}</small></div>{item.user_id === user.id && <button onClick={() => onDelete(item.id)}><Trash2 /></button>}</header>{item.body && <p>{item.body}</p>}</div></article>)}{!shown.length && <div className="records-empty"><ImageIcon /><strong>아직 기록이 없어요.</strong><p>첫 사진이나 이야기를 남겨보세요.</p><button onClick={onAdd}><Plus /> 기록 추가</button></div>}</div>{openPhoto && <div className="photo-lightbox" role="dialog" aria-modal="true" aria-label={`${openPhoto.title} 사진 크게 보기`} onClick={() => setOpenPhoto(null)}><button className="photo-lightbox-close" onClick={() => setOpenPhoto(null)} aria-label="사진 닫기"><X /></button><img src={photoUrl(openPhoto)} alt={openPhoto.title} onClick={(event) => event.stopPropagation()} /></div>}</div>;
}


function SettingsView({ user, group, groups, onInvite, onJoinInvite, onEnableNotifications, notificationPermission, pushPreferences, onSavePushPreferences, onProfile, onPreferences, onInterests, onCreateGroup, onAdmin, onEnvironment }: {
  user: User; group: Group; groups: Group[]; onInvite: () => void; onJoinInvite: () => void; onEnableNotifications: () => Promise<PushPreferences>;
  notificationPermission: NotificationPermission | "unsupported"; pushPreferences: PushPreferences; onSavePushPreferences: (preferences: PushPreferences) => Promise<void>;
  onProfile: (name: string, emoji: string) => void; onPreferences: (values: Record<string, unknown>) => Promise<void>;
  onInterests: (interests: string[]) => Promise<void>; onCreateGroup: () => void; onAdmin: () => void; onEnvironment: () => void;
}) {
  const [name, setName] = useState(user.display_name); const [emoji, setEmoji] = useState(user.avatar_emoji);
  const [homeAddress, setHomeAddress] = useState(user.home_address || ""); const [homeLat, setHomeLat] = useState<number | "">(user.home_lat ?? ""); const [homeLon, setHomeLon] = useState<number | "">(user.home_lon ?? "");
  const [vehicleModel, setVehicleModel] = useState(user.vehicle_model || ""); const [vehicleFuel, setVehicleFuel] = useState(user.vehicle_fuel || ""); const [vehicleEfficiency, setVehicleEfficiency] = useState<number | "">(user.vehicle_efficiency || "");
  const [interests, setInterests] = useState(group.interests || []); const [saving, setSaving] = useState(false);
  useEffect(() => { setName(user.display_name); setEmoji(user.avatar_emoji); setHomeAddress(user.home_address || ""); setHomeLat(user.home_lat ?? ""); setHomeLon(user.home_lon ?? ""); setVehicleModel(user.vehicle_model || ""); setVehicleFuel(user.vehicle_fuel || ""); setVehicleEfficiency(user.vehicle_efficiency || ""); }, [user]);
  useEffect(() => setInterests(group.interests || []), [group.id, group.interests]);
  const toggleInterest = (item: string) => setInterests((current) => current.includes(item) ? current.filter((value) => value !== item) : current.length < 4 ? [...current, item] : current);
  const saveNotificationChange = (next: PushPreferences) => void onSavePushPreferences(next).catch((error) => window.alert(error instanceof Error ? error.message : "알림 설정을 저장하지 못했어요."));
  return <div className="page settings-page"><header className="page-heading"><div><small>내 정보와 모임 관리</small><h1>설정</h1></div></header>
    <section className="profile-settings card"><div className="big-avatar">{emoji}</div><div><label>이름 또는 별명<input value={name} onChange={(event) => setName(event.target.value)} maxLength={30} /></label><div className="emoji-picker">{avatarOptions.map((option) => <button className={emoji === option ? "active" : ""} key={option} onClick={() => setEmoji(option)}>{option}</button>)}</div><button className="primary-button" onClick={() => onProfile(name.trim(), emoji)}>프로필 저장</button></div></section>
    <section className="preference-card card"><header><div><MapPin /><strong>출발 위치와 차량</strong></div><small>추천 거리·시간 계산용</small></header><label>출발 주소<input value={homeAddress} onChange={(event) => { setHomeAddress(event.target.value); setHomeLat(""); setHomeLon(""); }} placeholder="예: 부산 해운대구" /></label><button className="secondary-button" onClick={() => navigator.geolocation?.getCurrentPosition((position) => { setHomeLat(Number(position.coords.latitude.toFixed(6))); setHomeLon(Number(position.coords.longitude.toFixed(6))); if (!homeAddress) setHomeAddress("현재 위치"); }, () => window.alert("현재 위치를 가져오지 못했어요."), { enableHighAccuracy: true, timeout: 10000 })}><MapPin /> 현재 위치 사용</button><div className="two-inputs"><label>차량 모델<input value={vehicleModel} onChange={(event) => setVehicleModel(event.target.value)} placeholder="예: K5" /></label><label>연료<select value={vehicleFuel} onChange={(event) => setVehicleFuel(event.target.value)}><option value="">선택 안 함</option><option>휘발유</option><option>경유</option><option>LPG</option><option>하이브리드</option><option>전기</option></select></label></div><label>평균 연비(km/L)<input type="number" min="0" step="0.1" value={vehicleEfficiency} onChange={(event) => setVehicleEfficiency(event.target.value === "" ? "" : Number(event.target.value))} /></label><button className="primary-button" disabled={saving} onClick={async () => { setSaving(true); try { await onPreferences({ homeAddress: homeAddress.trim(), homeLat, homeLon, vehicleModel: vehicleModel.trim(), vehicleFuel, vehicleEfficiency }); } finally { setSaving(false); } }}>{saving ? "저장 중…" : "위치·차량 저장"}</button></section>
    <section className="interest-settings card"><header><div><Sparkles /><strong>모임 관심사</strong></div><small>최대 4개</small></header><div className="interest-select">{interestOptions.map((item) => <button className={interests.includes(item) ? "active" : ""} key={item} onClick={() => toggleInterest(item)}>{item}</button>)}</div>{["owner", "manager"].includes(group.role) ? <button className="secondary-button" onClick={() => void onInterests(interests)}>관심사 저장</button> : <small>모임장 또는 운영자가 바꿀 수 있어요.</small>}</section>
    <section className="notification-settings card"><header><div><Bell /><strong>새 소식 알림</strong></div><small>{notificationPermission === "granted" ? "이 기기에 연결됨" : "휴대전화에서 한 번 허용해 주세요"}</small></header>{notificationPermission !== "granted" ? <button className="primary-button" onClick={async () => { try { await onEnableNotifications(); } catch (error) { window.alert(error instanceof Error ? error.message : "알림을 연결하지 못했어요."); } }}><Bell /> 알림 켜기</button> : <><label className="notification-master"><span><strong>전체 알림</strong><small>필요 없을 때 한 번에 끌 수 있어요.</small></span><input type="checkbox" checked={pushPreferences.enabled} onChange={(event) => saveNotificationChange({ ...pushPreferences, enabled: event.target.checked })} /></label><div className="notification-category-grid">{([{ key: "notice", label: "공지", copy: "운영자가 새 공지를 올릴 때" }, { key: "photo", label: "사진", copy: "모임원이 사진을 올릴 때" }, { key: "note", label: "한마디", copy: "오늘 한 줄을 남길 때" }, { key: "chat", label: "채팅", copy: "새 채팅이 도착할 때" }] as const).map((item) => <label key={item.key} className={!pushPreferences.enabled ? "disabled" : ""}><span><strong>{item.label}</strong><small>{item.copy}</small></span><input type="checkbox" disabled={!pushPreferences.enabled} checked={pushPreferences[item.key]} onChange={(event) => saveNotificationChange({ ...pushPreferences, [item.key]: event.target.checked })} /></label>)}</div></>}</section>
    <section className="settings-list card"><button onClick={onJoinInvite}><UserPlus /><div><strong>초대받은 모임 추가</strong><small>동창·창단 모임을 이 둘둘 하나에 모아요.</small></div><ChevronRight /></button><button onClick={onInvite}><Link2 /><div><strong>{group.name} 초대장</strong><small>초대 링크를 만들어 공유합니다.</small></div><ChevronRight /></button><button onClick={onCreateGroup}><UsersRound /><div><strong>새 모임 만들기</strong><small>현재 {groups.length}개 모임에 참여 중이에요.</small></div><ChevronRight /></button>{["owner", "manager"].includes(group.role) && <button onClick={onAdmin}><Shield /><div><strong>관리자 센터</strong><small>운영자와 모임원을 관리합니다.</small></div><ChevronRight /></button>}<button onClick={onEnvironment}><Settings /><div><strong>앱 환경</strong><small>테마, 글자 크기, 시작 화면, 소리와 진동</small></div><ChevronRight /></button></section>
    <section className="about-card card"><strong>둘둘</strong><p>여러 모임의 일정, 추억, 대화를 한곳에 모으는 AI 모임 앱</p><small>모임 {groups.length}개가 이 앱 하나에 연결되어 있어요.</small></section></div>;
}


function BottomNav({ tab, setTab }: { tab: Tab; setTab: (tab: Tab) => void }) {
  const items = [{ id: "home" as Tab, label: "홈", icon: Home }, { id: "calendar" as Tab, label: "일정", icon: CalendarDays }, { id: "chat" as Tab, label: "채팅", icon: MessageCircle }, { id: "ai" as Tab, label: "AI", icon: Sparkles }, { id: "records" as Tab, label: "기록", icon: ImageIcon }, { id: "settings" as Tab, label: "설정", icon: Settings }];
  return <nav className="bottom-nav">{items.map(({ id, label, icon: Icon }) => <button key={id} className={tab === id ? "active" : ""} onClick={() => { setTab(id); window.scrollTo({ top: 0 }); }}><Icon /><span>{label}</span></button>)}</nav>;
}


function Onboarding({ onSubmit, inviteToken }: { onSubmit: (name: string, emoji: string) => Promise<void>; inviteToken: string }) {
  const [name, setName] = useState(""); const [emoji, setEmoji] = useState("🙂"); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  return <main className="onboarding"><section className="onboarding-card"><div className="app-logo">둘둘</div><small>{inviteToken ? "초대받은 모임에 들어가기" : "모두의 계획, 추억, 대화를 하나로"}</small><h1>반가워요.<br />사용할 이름을 알려주세요.</h1><p>원하는 별명과 프로필을 직접 고르면 됩니다.</p><div className="onboarding-avatar">{emoji}</div><div className="emoji-picker large">{avatarOptions.map((option) => <button className={emoji === option ? "active" : ""} key={option} onClick={() => setEmoji(option)}>{option}</button>)}</div><form onSubmit={async (event) => { event.preventDefault(); if (!name.trim()) return; setBusy(true); setError(""); try { await onSubmit(name.trim(), emoji); } catch (err) { setError(err instanceof Error ? err.message : "시작하지 못했어요."); } finally { setBusy(false); } }}><input value={name} onChange={(event) => setName(event.target.value)} placeholder="이름 또는 별명" maxLength={30} autoFocus /><button disabled={busy || !name.trim()}>{busy ? "준비 중…" : inviteToken ? "초대 수락하고 시작" : "둘둘 시작하기"}</button></form>{error && <p className="form-error">{error}</p>}</section></main>;
}
function EmptyGroups({ user, onCreate }: { user: User; onCreate: () => void }) { return <main className="onboarding"><section className="onboarding-card"><div className="onboarding-avatar">{user.avatar_emoji}</div><small>{user.display_name}님, 준비됐어요.</small><h1>첫 모임을 만들어 볼까요?</h1><p>가족방, 친구방, 회사방처럼 여러 모임을 만들 수 있어요.</p><button className="primary-button giant" onClick={onCreate}><Plus /> 새 모임 만들기</button></section></main>; }
function GroupSheet({ groups, activeId, onClose, onSelect, onCreate, onJoinInvite }: { groups: Group[]; activeId: string; onClose: () => void; onSelect: (id: string) => void; onCreate: () => void; onJoinInvite: () => void }) { return <div className="modal-backdrop" onMouseDown={onClose}><section className="bottom-sheet" onMouseDown={(event) => event.stopPropagation()}><header><div><small>모임 이동</small><h2>어디로 갈까요?</h2></div><button onClick={onClose}><X /></button></header><div className="group-list">{groups.map((group) => <button key={group.id} className={group.id === activeId ? "selected" : ""} onClick={() => onSelect(group.id)}><span style={{ background: `${group.color}18`, color: group.color }}>{group.emoji}</span><div><strong>{group.name}</strong><small>{group.member_count}명 · {roleLabel(group.role)}</small></div>{group.id === activeId && <Check />}</button>)}</div><button className="sheet-create" onClick={onJoinInvite}><UserPlus /> 초대받은 모임 추가</button><button className="sheet-create" onClick={onCreate}><Plus /> 새 모임 만들기</button></section></div>; }

function JoinInviteModal({ onClose, onJoin }: { onClose: () => void; onJoin: (value: string) => Promise<void> }) {
  const [value, setValue] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  return <div className="modal-backdrop"><section className="dialog join-invite-dialog"><header><div><small>한 앱에 모임 모으기</small><h2>초대받은 모임 추가</h2></div><button onClick={onClose}><X /></button></header><p>카카오톡에서 받은 초대 링크를 복사해 아래에 붙여 넣으세요. 지금 쓰는 프로필 그대로 모임만 추가됩니다.</p><label>초대 링크<input value={value} onChange={(event) => setValue(event.target.value)} placeholder="https://…?invite=…" autoFocus /></label>{error && <p className="form-error">{error}</p>}<button className="primary-button" disabled={busy || !value.trim()} onClick={async () => { setBusy(true); setError(""); try { await onJoin(value); } catch (cause) { setError(cause instanceof Error ? cause.message : "모임을 추가하지 못했어요."); } finally { setBusy(false); } }}>{busy ? "추가하는 중…" : "이 둘둘에 모임 추가"}</button></section></div>;
}
function CreateGroupModal({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string, emoji: string, color: string) => Promise<void> }) {
  const [name, setName] = useState(""); const [emoji, setEmoji] = useState("👥"); const [color, setColor] = useState(groupColors[0]); const [busy, setBusy] = useState(false);
  return <div className="modal-backdrop"><section className="dialog"><header><div><small>새 공간</small><h2>모임 만들기</h2></div><button onClick={onClose}><X /></button></header><label>모임 이름<input value={name} onChange={(event) => setName(event.target.value)} placeholder="예: 우리 가족, 여행 친구" maxLength={40} autoFocus /></label><div className="group-preview" style={{ borderColor: color }}><span>{emoji}</span><strong>{name || "새 모임"}</strong></div><div className="emoji-picker">{groupEmojiOptions.map((option) => <button className={emoji === option ? "active" : ""} key={option} onClick={() => setEmoji(option)}>{option}</button>)}</div><div className="color-picker">{groupColors.map((option) => <button aria-label={option} className={color === option ? "active" : ""} style={{ background: option }} key={option} onClick={() => setColor(option)} />)}</div><button className="primary-button" disabled={!name.trim() || busy} onClick={async () => { setBusy(true); try { await onCreate(name.trim(), emoji, color); } finally { setBusy(false); } }}>{busy ? "만드는 중…" : "모임 만들기"}</button></section></div>;
}
function EventModal({ onClose, onCreate }: { onClose: () => void; onCreate: (values: Record<string, string>) => Promise<void> }) {
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); const [title, setTitle] = useState(""); const [eventDate, setEventDate] = useState(localDate(tomorrow)); const [eventTime, setEventTime] = useState("18:00"); const [place, setPlace] = useState(""); const [memo, setMemo] = useState(""); const [busy, setBusy] = useState(false);
  return <div className="modal-backdrop"><section className="dialog"><header><div><small>모임 일정</small><h2>새 약속 만들기</h2></div><button onClick={onClose}><X /></button></header><label>일정 이름<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="무슨 약속인가요?" autoFocus /></label><div className="two-inputs"><label>날짜<input type="date" value={eventDate} onChange={(event) => setEventDate(event.target.value)} /></label><label>시간<input type="time" value={eventTime} onChange={(event) => setEventTime(event.target.value)} /></label></div><label>장소<input value={place} onChange={(event) => setPlace(event.target.value)} placeholder="장소 또는 주소" /></label><label>메모<textarea value={memo} onChange={(event) => setMemo(event.target.value)} placeholder="준비물이나 알려줄 내용을 적어주세요." rows={3} /></label><button className="primary-button" disabled={!title.trim() || busy} onClick={async () => { setBusy(true); try { await onCreate({ title: title.trim(), eventDate, eventTime, place: place.trim(), memo: memo.trim() }); } finally { setBusy(false); } }}>{busy ? "저장 중…" : "일정 만들기"}</button></section></div>;
}
function TravelPlannerModal({ group, user, onClose, onSaved }: { group: Group; user: User; onClose: () => void; onSaved: (records: RecordItem[]) => void }) {
  const startDefault = new Date(); startDefault.setDate(startDefault.getDate() + 14);
  const endDefault = new Date(startDefault); endDefault.setDate(endDefault.getDate() + 2);
  const [destination, setDestination] = useState("");
  const [startDate, setStartDate] = useState(localDate(startDefault));
  const [endDate, setEndDate] = useState(localDate(endDefault));
  const [travelers, setTravelers] = useState(Math.max(1, group.member_count));
  const [budget, setBudget] = useState(600000);
  const [style, setStyle] = useState("균형");
  const [plan, setPlan] = useState<Array<{ date: string; morning: string; afternoon: string; evening: string; budget: number }>>([]);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  const won = (value: number) => `${new Intl.NumberFormat("ko-KR").format(Math.max(0, Math.round(value)))}원`;
  const makePlan = () => {
    setError("");
    const start = new Date(`${startDate}T12:00:00`); const end = new Date(`${endDate}T12:00:00`);
    const days = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;
    if (!destination.trim()) return setError("여행지를 입력해 주세요.");
    if (!Number.isFinite(days) || days < 1) return setError("여행 마지막 날을 시작일 이후로 골라 주세요.");
    if (days > 14) return setError("한 번에 최대 14일까지 만들 수 있어요.");
    if (!budget || budget < 10000) return setError("전체 예산을 1만원 이상 입력해 주세요.");
    if (!travelers || travelers < 1) return setError("여행 인원을 입력해 주세요.");
    const rows = Array.from({ length: days }, (_, index) => {
      const date = new Date(start); date.setDate(start.getDate() + index);
      const first = index === 0; const last = index === days - 1;
      return {
        date: localDate(date),
        morning: first ? `${destination.trim()} 이동 · 짐 맡기기` : last ? "느긋한 아침 · 체크아웃" : `${destination.trim()} 대표 명소 산책`,
        afternoon: first ? "현지 점심 · 중심가 둘러보기" : last ? "기념품 · 놓친 명소 한 곳" : style === "휴식" ? "카페 · 공원에서 여유롭게 쉬기" : style === "알뜰" ? "무료 명소 · 전통시장 둘러보기" : "지역 명소 · 체험 한 가지",
        evening: last ? "귀가 이동 · 여행 사진 정리" : style === "휴식" ? "숙소 근처 저녁 · 일찍 휴식" : "현지 맛집 저녁 · 야경 산책",
        budget: Math.round(budget / days),
      };
    });
    setPlan(rows);
  };
  const allocation = [
    ["교통", budget * .25], ["숙박", budget * .30], ["식비", budget * .25], ["관광·체험", budget * .15], ["비상금", budget * .05],
  ] as const;
  const save = async () => {
    if (!plan.length) return;
    setBusy(true); setError("");
    const body = [
      `${startDate} ~ ${endDate} · ${travelers}명 · ${style} 여행`,
      `전체 예산 ${won(budget)} (1인 약 ${won(budget / travelers)})`,
      `예산 배분: ${allocation.map(([name, value]) => `${name} ${won(value)}`).join(" · ")}`,
      "",
      ...plan.flatMap((day, index) => [
        `${index + 1}일차 · ${prettyDate(day.date)} · 하루 ${won(day.budget)}`,
        `오전: ${day.morning}`,
        `오후: ${day.afternoon}`,
        `저녁: ${day.evening}`,
        "",
      ]),
      "※ 실제 교통편·영업시간·숙박요금은 예약 전에 확인해 주세요.",
    ].join("\n");
    try {
      const data = await requestJson<{ records: RecordItem[] }>("/api/records", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ type: "text", groupId: group.id, userId: user.id, title: `${destination.trim()} 여행 일정표`, body, dataUrl: "" }),
      });
      onSaved(data.records || []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "여행 일정표를 저장하지 못했어요."); }
    finally { setBusy(false); }
  };
  return <div className="modal-backdrop"><section className="dialog travel-planner-dialog"><header><div><small>{group.name}</small><h2>자동 여행 플래너</h2></div><button onClick={onClose}><X /></button></header>
    <p className="planner-intro"><Plane /> 여행지, 기간, 예산을 넣으면 날짜별 일정과 예산표를 바로 만들어요.</p>
    <label>여행지<input value={destination} onChange={(event) => { setDestination(event.target.value); setPlan([]); }} placeholder="예: 제주도, 경주, 오사카" autoFocus /></label>
    <div className="two-inputs"><label>시작일<input type="date" value={startDate} onChange={(event) => { setStartDate(event.target.value); setPlan([]); }} /></label><label>마지막 날<input type="date" value={endDate} onChange={(event) => { setEndDate(event.target.value); setPlan([]); }} /></label></div>
    <div className="two-inputs"><label>인원<input type="number" min="1" max="50" value={travelers} onChange={(event) => { setTravelers(Number(event.target.value)); setPlan([]); }} /></label><label>전체 예산(원)<input type="number" min="10000" step="10000" value={budget} onChange={(event) => { setBudget(Number(event.target.value)); setPlan([]); }} /></label></div>
    <label>여행 스타일<select value={style} onChange={(event) => { setStyle(event.target.value); setPlan([]); }}><option>균형</option><option>알뜰</option><option>휴식</option></select></label>
    {error && <p className="form-error">{error}</p>}
    {!plan.length ? <button className="primary-button" onClick={makePlan}><Sparkles /> 일정표 자동 만들기</button> : <><section className="travel-budget"><header><Wallet /><strong>예산 나누기</strong><span>1인 약 {won(budget / travelers)}</span></header><div>{allocation.map(([name, value]) => <p key={name}><span>{name}</span><strong>{won(value)}</strong></p>)}</div></section><div className="travel-days">{plan.map((day, index) => <article key={day.date}><header><strong>{index + 1}일차 · {prettyDate(day.date)}</strong><span>{won(day.budget)}</span></header><p><b>오전</b>{day.morning}</p><p><b>오후</b>{day.afternoon}</p><p><b>저녁</b>{day.evening}</p></article>)}</div><div className="planner-actions"><button className="secondary-button" onClick={() => setPlan([])}>다시 입력</button><button className="primary-button" disabled={busy} onClick={() => void save()}>{busy ? "저장 중…" : "모임 기록에 저장"}</button></div></>}
  </section></div>;
}
function TextModal({ title, placeholder, onClose, onSave }: { title: string; placeholder: string; onClose: () => void; onSave: (body: string) => Promise<void> }) {
  const [body, setBody] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  return <div className="modal-backdrop"><section className="dialog"><header><div><small>모임 공유</small><h2>{title}</h2></div><button onClick={onClose}><X /></button></header><label>내용<textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder={placeholder} rows={5} autoFocus maxLength={160} /></label>{error && <p className="form-error">{error}</p>}<button className="primary-button" disabled={!body.trim() || busy} onClick={async () => { setBusy(true); setError(""); try { await onSave(body.trim()); } catch (err) { setError(err instanceof Error ? err.message : "저장하지 못했어요."); } finally { setBusy(false); } }}>{busy ? "저장 중…" : "남기기"}</button></section></div>;
}
async function compressImage(file: File) {
  const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => { const value = new Image(); value.onload = () => resolve(value); value.onerror = reject; value.src = dataUrl; });
  const scale = Math.min(1, 1400 / Math.max(image.width, image.height)); const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale)); const context = canvas.getContext("2d"); if (!context) throw new Error("사진을 처리하지 못했어요."); context.drawImage(image, 0, 0, canvas.width, canvas.height); return canvas.toDataURL("image/jpeg", 0.82);
}
function RecordModal({ group, user, onClose, onSaved }: { group: Group; user: User; onClose: () => void; onSaved: (records: RecordItem[]) => void }) {
  const [mode, setMode] = useState<"text" | "photo">("photo"); const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [dataUrl, setDataUrl] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  return <div className="modal-backdrop"><section className="dialog record-dialog"><header><div><small>{group.name}</small><h2>기록 추가</h2></div><button onClick={onClose}><X /></button></header><div className="segment"><button className={mode === "photo" ? "active" : ""} onClick={() => setMode("photo")}><Camera /> 사진</button><button className={mode === "text" ? "active" : ""} onClick={() => setMode("text")}><FileText /> 이야기</button></div><label>제목<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={mode === "photo" ? "사진 제목" : "기록 제목"} /></label>{mode === "photo" ? <label className="photo-picker">{dataUrl ? <img src={dataUrl} alt="미리보기" /> : <><Camera /><strong>사진 선택 또는 촬영</strong><small>큰 사진은 자동으로 줄여서 올려요.</small></>}<input type="file" accept="image/*" onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; setError(""); try { setDataUrl(await compressImage(file)); } catch { setError("사진을 읽지 못했어요."); } }} /></label> : <label>내용<textarea value={body} onChange={(event) => setBody(event.target.value)} rows={6} placeholder="함께 기억하고 싶은 이야기를 적어주세요." /></label>}{error && <p className="form-error">{error}</p>}<button className="primary-button" disabled={busy || (mode === "photo" ? !dataUrl : !body.trim())} onClick={async () => { setBusy(true); setError(""); try { const data = await requestJson<{ records: RecordItem[] }>("/api/records", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: mode, groupId: group.id, userId: user.id, title: title.trim(), body: body.trim(), dataUrl }) }); onSaved(data.records || []); } catch (err) { setError(err instanceof Error ? err.message : "기록을 저장하지 못했어요."); } finally { setBusy(false); } }}>{busy ? "올리는 중…" : "기록 저장"}</button></section></div>;
}
function InviteOptionsModal({ onClose, onCreate }: { onClose: () => void; onCreate: (days: number) => Promise<void> }) {
  const [days, setDays] = useState(7); const [busy, setBusy] = useState(false); const options = [{ value: 1, label: "1일" }, { value: 7, label: "7일" }, { value: 30, label: "30일" }, { value: 0, label: "무기한" }];
  return <div className="modal-backdrop"><section className="dialog"><header><div><small>초대 기간 선택</small><h2>초대장 만들기</h2></div><button onClick={onClose}><X /></button></header><div className="expiry-grid">{options.map((item) => <button className={days === item.value ? "active" : ""} key={item.value} onClick={() => setDays(item.value)}><strong>{item.label}</strong><small>{item.value === 0 ? "직접 폐기 전까지" : `${item.value}일 뒤 자동 만료`}</small></button>)}</div><button className="primary-button" disabled={busy} onClick={async () => { setBusy(true); try { await onCreate(days); } finally { setBusy(false); } }}>{busy ? "만드는 중…" : "초대장 만들기"}</button></section></div>;
}
function InviteModal({ url, expiryDays, groupName, onClose, onShare }: { url: string; expiryDays: number; groupName: string; onClose: () => void; onShare: () => Promise<void> }) {
  return <div className="modal-backdrop"><section className="dialog invite-dialog"><header><div><small>{expiryDays === 0 ? "무기한 사용 가능" : `${expiryDays}일 동안 사용 가능`}</small><h2>{groupName} 초대장</h2></div><button onClick={onClose}><X /></button></header><div className="invite-art"><UsersRound /><strong>둘둘에서 함께해요</strong><p>링크를 누르면 프로필을 만든 뒤 이 모임에 자동으로 합류합니다.</p></div><label>초대 링크<div className="copy-field"><input readOnly value={url} className="selectable" /><button onClick={async () => { await navigator.clipboard.writeText(url); }}><Copy /></button></div></label><button className="primary-button" onClick={() => void onShare()}><Send /> 초대장 공유하기</button></section></div>;
}
function NotificationOptInModal({ onEnable, onLater }: { onEnable: () => Promise<PushPreferences>; onLater: () => void }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  return <div className="modal-backdrop"><section className="dialog notification-opt-in"><div className="notification-opt-in-icon"><Bell /></div><small>둘둘 새 소식</small><h2>알림을 켜드릴까요?</h2><p>공지, 사진, 오늘 한마디와 채팅이 올라오면 바로 알려드려요. 필요 없을 때는 설정에서 전체 또는 항목별로 끌 수 있어요.</p>{error && <p className="form-error">{error}</p>}<button className="primary-button" disabled={busy} onClick={async () => { setBusy(true); setError(""); try { await onEnable(); } catch (cause) { setError(cause instanceof Error ? cause.message : "알림을 켜지 못했어요."); } finally { setBusy(false); } }}><Bell /> {busy ? "연결하는 중…" : "알림 켜기"}</button><button className="notification-later" disabled={busy} onClick={onLater}>나중에</button></section></div>;
}


function NotificationModal({ group, canPost, onClose, onPost }: { group: Group; canPost: boolean; onClose: () => void; onPost: (title: string, body: string) => Promise<void> }) {
  const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [busy, setBusy] = useState(false); const [posting, setPosting] = useState(false);
  return <div className="modal-backdrop"><section className="dialog notification-dialog"><header><div><small>{group.name}</small><h2>공지와 알림</h2></div><button onClick={onClose}><X /></button></header>{canPost && <><button className="secondary-button" onClick={() => setPosting((value) => !value)}><Megaphone /> {posting ? "작성 닫기" : "새 공지 작성"}</button>{posting && <div className="notice-form"><label>제목<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} /></label><label>내용<textarea value={body} onChange={(event) => setBody(event.target.value)} rows={4} maxLength={600} /></label><button className="primary-button" disabled={busy || !title.trim()} onClick={async () => { setBusy(true); try { await onPost(title.trim(), body.trim()); setTitle(""); setBody(""); setPosting(false); } finally { setBusy(false); } }}>{busy ? "올리는 중…" : "공지 올리기"}</button></div>}</>}<div className="notice-list">{group.notices?.map((item) => <article key={item.id}><header><span>{item.author_emoji || "📢"}</span><div><strong>{item.title}</strong><small>{item.author_name || "운영자"} · {timeAgo(item.created_at)}</small></div></header>{item.body && <p>{item.body}</p>}</article>)}{!group.notices?.length && <p className="empty-copy">새 공지가 없어요. 그래서 빨간 점도 뜨지 않아요.</p>}</div></section></div>;
}
function AdminModal({ group, currentUserId, onClose, onRole, onKick }: { group: Group; currentUserId: string; onClose: () => void; onRole: (userId: string, role: "manager" | "member") => Promise<void>; onKick: (userId: string) => Promise<void> }) {
  const isOwner = group.role === "owner";
  return <div className="modal-backdrop"><section className="dialog admin-dialog"><header><div><small>{group.name}</small><h2>관리자 센터</h2></div><button onClick={onClose}><X /></button></header><div className="admin-summary"><div><strong>{group.member_count}</strong><small>전체 모임원</small></div><div><strong>{group.members.filter((item) => item.online).length}</strong><small>현재 접속</small></div><div><strong>{group.members.filter((item) => item.role === "manager").length}</strong><small>운영자</small></div></div><div className="admin-members">{group.members.map((member) => <article key={member.id}><div className="admin-avatar">{member.avatar_emoji}</div><div className="admin-copy"><strong>{member.display_name} {member.id === currentUserId && <small>(나)</small>}</strong><span>{roleLabel(member.role)} · 마지막 접속 {timeAgo(member.last_seen_at)}</span><span>방문 {member.visit_count || 0}회 · 누적 {accessTime(member.total_access_seconds || 0)}</span></div><div className="admin-actions">{isOwner && member.role !== "owner" && <select value={member.role} onChange={(event) => void onRole(member.id, event.target.value as "manager" | "member")}><option value="member">회원</option><option value="manager">운영자</option></select>}{member.id !== currentUserId && member.role !== "owner" && (isOwner || (group.role === "manager" && member.role === "member")) && <button title="모임에서 내보내기" onClick={() => { if (window.confirm(`${member.display_name}님을 모임에서 내보낼까요?`)) void onKick(member.id); }}><UserMinus /></button>}</div></article>)}</div><p className="privacy-note">접속 통계는 모임 운영을 위한 대략적인 값이며, 45초 간격의 접속 신호를 기준으로 계산됩니다.</p></section></div>;
}
function AppEnvironmentModal({ preferences, onClose, onSave }: { preferences: AppPreferences; onClose: () => void; onSave: (prefs: AppPreferences) => void }) {
  const [draft, setDraft] = useState(preferences); const set = <K extends keyof AppPreferences>(key: K, value: AppPreferences[K]) => setDraft((current) => ({ ...current, [key]: value }));
  return <div className="modal-backdrop"><section className="dialog"><header><div><small>내 기기 설정</small><h2>앱 환경</h2></div><button onClick={onClose}><X /></button></header><label>화면 테마<select value={draft.theme} onChange={(event) => set("theme", event.target.value as AppPreferences["theme"])}><option value="system">기기 설정 따르기</option><option value="light">밝게</option><option value="dark">어둡게</option></select></label><label>글자 크기<select value={draft.fontScale} onChange={(event) => set("fontScale", event.target.value as AppPreferences["fontScale"])}><option value="small">작게</option><option value="normal">보통</option><option value="large">크게</option></select></label><label>앱을 열 때 첫 화면<select value={draft.startTab} onChange={(event) => set("startTab", event.target.value as Tab)}><option value="home">홈</option><option value="calendar">일정</option><option value="ai">AI</option><option value="records">기록</option><option value="settings">설정</option></select></label><div className="toggle-list"><label><span><strong>애니메이션 줄이기</strong><small>움직임을 최소화합니다.</small></span><input type="checkbox" checked={draft.reduceMotion} onChange={(event) => set("reduceMotion", event.target.checked)} /></label><label><span><strong>공지 소리</strong><small>새 공지를 확인할 때 짧은 소리</small></span><input type="checkbox" checked={draft.sound} onChange={(event) => set("sound", event.target.checked)} /></label><label><span><strong>공지 진동</strong><small>휴대전화가 지원할 때 진동</small></span><input type="checkbox" checked={draft.vibration} onChange={(event) => set("vibration", event.target.checked)} /></label></div><button className="primary-button" onClick={() => onSave(draft)}>앱 환경 저장</button></section></div>;
}
function clearPendingInvite() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(PENDING_INVITE_KEY);
  document.cookie = encodeURIComponent(PENDING_INVITE_KEY) + "=; Path=/; Max-Age=0; SameSite=Lax; Secure";
  const url = new URL(window.location.href); url.searchParams.delete("invite"); window.history.replaceState({}, "", url.pathname + url.search + url.hash);
}
function inviteTokenFromText(value: string) {
  const text = value.trim();
  if (!text) return "";
  try { return new URL(text).searchParams.get("invite")?.trim() || ""; } catch { return text.replace(/^.*[?&]invite=/, "").split(/[&#\s]/)[0].trim(); }
}
function applicationServerKey(value: string) {
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const binary = atob((value + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
