"use client";

import {
  Bell, Bot, CalendarDays, Camera, Check, ChevronDown, ChevronLeft, ChevronRight,
  Clock3, Copy, FileText, Home, Image as ImageIcon, Link2, LoaderCircle, MapPin,
  Menu, MessageCircle, MoreHorizontal, Plus, RefreshCw, Search, Send, Settings,
  Sparkles, Trash2, UserRound, UsersRound, X,
} from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

type User = { id: string; display_name: string; avatar_emoji: string };
type Member = {
  id: string; display_name: string; avatar_emoji: string; role: "owner" | "manager" | "member";
  status_message: string; last_seen_at: string; online: number;
};
type Group = {
  id: string; name: string; emoji: string; color: string; owner_id: string; role: string;
  member_count: number; members: Member[];
};
type EventItem = {
  id: number; group_id: string; title: string; event_date: string; event_time: string;
  place: string; memo: string; creator_id: string; created_at: string; updated_at: string;
};
type EventResponse = { event_id: number; user_id: string; response: "going" | "pending" | "declined" };
type Note = {
  id: number; group_id: string; user_id: string; body: string; created_at: string;
  display_name: string; avatar_emoji: string;
};
type RecordItem = {
  id: string; group_id: string; user_id: string; type: "text" | "photo"; title: string; body: string;
  content_type?: string; created_at: string; display_name: string; avatar_emoji: string;
};
type ChatMessage = {
  id: string; role: "user" | "gemini" | "llama" | "consensus"; text: string; pending?: boolean;
};
type Tab = "home" | "calendar" | "ai" | "records" | "settings";

type AppPayload = { user: User | null; groups: Group[]; invite?: Record<string, unknown> | null };
type FeedPayload = { events: EventItem[]; responses: EventResponse[]; notes: Note[] };

const avatarOptions = ["🙂", "😊", "😎", "🥰", "🤗", "🧑", "👩", "👨", "🧒", "👵", "👴", "🐻"];
const groupEmojiOptions = ["👥", "🏠", "💛", "🚗", "✈️", "⚽", "🍽️", "🎓", "🏢", "🎉"];
const groupColors = ["#11a6a2", "#3977e8", "#8a62d6", "#f06f61", "#ef9a32", "#2d9b63"];
const responseLabel = { going: "참석", pending: "미정", declined: "불참" } as const;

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
async function readJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { error?: string }).error || "요청을 처리하지 못했어요.");
  return data as T;
}
function eventDateTime(item: EventItem) {
  return new Date(`${item.event_date}T${item.event_time}:00`).getTime();
}

export default function DuldulApp() {
  const [user, setUser] = useState<User | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [activeGroupId, setActiveGroupId] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [feed, setFeed] = useState<FeedPayload>({ events: [], responses: [], notes: [] });
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [groupMenu, setGroupMenu] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [eventOpen, setEventOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const inviteToken = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("invite") || "";

  const activeGroup = groups.find((group) => group.id === activeGroupId) || groups[0] || null;
  const me = activeGroup?.members.find((member) => member.id === user?.id) || null;

  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  const applyApp = useCallback((data: AppPayload) => {
    setUser(data.user);
    setGroups(Array.isArray(data.groups) ? data.groups : []);
    setActiveGroupId((current) => {
      if (data.groups.some((group) => group.id === current)) return current;
      const saved = localStorage.getItem("duldul-active-group");
      if (saved && data.groups.some((group) => group.id === saved)) return saved;
      return data.groups[0]?.id || "";
    });
  }, []);

  const bootstrap = useCallback(async (userId: string) => {
    const params = new URLSearchParams({ userId });
    if (inviteToken) params.set("invite", inviteToken);
    const data = await readJson<AppPayload>(await fetch(`/api/app?${params}`));
    applyApp(data);
    if (inviteToken && data.invite && !data.groups.some((group) => group.id === String(data.invite?.group_id))) {
      try {
        const joined = await readJson<AppPayload & { groupId: string }>(await fetch("/api/app", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "joinGroup", userId, token: inviteToken }),
        }));
        applyApp(joined);
        setActiveGroupId(joined.groupId);
        window.history.replaceState({}, "", window.location.pathname);
        setNotice("초대받은 모임에 들어왔어요.");
      } catch (error) { setNotice(error instanceof Error ? error.message : "초대장 가입에 실패했어요."); }
    }
  }, [applyApp, inviteToken]);

  useEffect(() => {
    const userId = localStorage.getItem("duldul-user-id");
    if (!userId) { setLoading(false); return; }
    bootstrap(userId).catch((error) => setNotice(error instanceof Error ? error.message : "앱을 불러오지 못했어요."))
      .finally(() => setLoading(false));
  }, [bootstrap]);

  const loadFeed = useCallback(async () => {
    if (!user?.id || !activeGroupId) return;
    const params = new URLSearchParams({ userId: user.id, groupId: activeGroupId });
    const data = await readJson<FeedPayload>(await fetch(`/api/group-feed?${params}`));
    setFeed(data);
  }, [activeGroupId, user?.id]);

  const loadRecords = useCallback(async () => {
    if (!user?.id || !activeGroupId) return;
    const params = new URLSearchParams({ userId: user.id, groupId: activeGroupId });
    const data = await readJson<{ records: RecordItem[] }>(await fetch(`/api/records?${params}`));
    setRecords(data.records || []);
  }, [activeGroupId, user?.id]);

  useEffect(() => {
    if (!activeGroup || !user) return;
    localStorage.setItem("duldul-active-group", activeGroup.id);
    Promise.all([loadFeed(), loadRecords(), bootstrap(user.id)]).catch(() => {});
    const status = localStorage.getItem(`duldul-status-${activeGroup.id}`) || "";
    const heartbeat = () => fetch("/api/app", {
      method: "POST", headers: { "content-type": "application/json" }, keepalive: true,
      body: JSON.stringify({ action: "heartbeat", userId: user.id, groupId: activeGroup.id, statusMessage: status }),
    }).catch(() => {});
    void heartbeat();
    const timer = window.setInterval(() => {
      void heartbeat(); void bootstrap(user.id); void loadFeed();
    }, 45000);
    return () => window.clearInterval(timer);
  }, [activeGroup?.id, bootstrap, loadFeed, loadRecords, user?.id]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function register(displayName: string, avatarEmoji: string) {
    const userId = makeLocalId();
    const data = await readJson<AppPayload & { userId: string }>(await fetch("/api/app", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "register", userId, displayName, avatarEmoji, inviteToken }),
    }));
    localStorage.setItem("duldul-user-id", data.userId);
    applyApp(data);
    if (inviteToken) {
      try {
        const joined = await readJson<AppPayload & { groupId: string }>(await fetch("/api/app", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ action: "joinGroup", userId: data.userId, token: inviteToken }),
        }));
        applyApp(joined); setActiveGroupId(joined.groupId); window.history.replaceState({}, "", window.location.pathname);
      } catch (error) { setNotice(error instanceof Error ? error.message : "초대장 가입에 실패했어요."); }
    }
  }

  async function createGroup(name: string, emoji: string, color: string) {
    if (!user) return;
    const data = await readJson<AppPayload & { groupId: string }>(await fetch("/api/app", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "createGroup", userId: user.id, name, emoji, color }),
    }));
    applyApp(data); setActiveGroupId(data.groupId); setCreateGroupOpen(false); setNotice("새 모임을 만들었어요.");
  }

  async function createInvite() {
    if (!user || !activeGroup) return;
    const data = await readJson<{ token: string }>(await fetch("/api/app", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "createInvite", userId: user.id, groupId: activeGroup.id }),
    }));
    const url = `${window.location.origin}${window.location.pathname}?invite=${data.token}`;
    setInviteUrl(url); setInviteOpen(true);
  }

  async function shareInvite() {
    if (!inviteUrl || !activeGroup) return;
    if (navigator.share) {
      await navigator.share({ title: `${activeGroup.name} 초대장`, text: `둘둘에서 ${activeGroup.name} 모임에 함께해요.`, url: inviteUrl }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(inviteUrl); setNotice("초대 링크를 복사했어요.");
    }
  }

  if (loading) return <main className="loading-screen"><LoaderCircle /><p>둘둘을 준비하고 있어요.</p></main>;
  if (!user) return <Onboarding onSubmit={register} inviteToken={inviteToken} />;
  if (!groups.length) return <>
    <EmptyGroups user={user} onCreate={() => setCreateGroupOpen(true)} />
    {createGroupOpen && <CreateGroupModal onClose={() => setCreateGroupOpen(false)} onCreate={createGroup} />}
    {notice && <div className="toast">{notice}</div>}
  </>;

  return <main className="app-shell">
    <TopBar group={activeGroup} onGroupMenu={() => setGroupMenu(true)} />
    <section className="app-content">
      {tab === "home" && activeGroup && <HomeView
        group={activeGroup} user={user} feed={feed}
        onRespond={async (eventId, response) => {
          const data = await readJson<FeedPayload>(await fetch("/api/group-feed", {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "respond", userId: user.id, groupId: activeGroup.id, eventId, response }),
          })); setFeed(data);
        }}
        onTab={setTab} onEvent={() => setEventOpen(true)} onInvite={createInvite}
        onNote={() => setNoteOpen(true)} onStatus={async (status) => {
          localStorage.setItem(`duldul-status-${activeGroup.id}`, status);
          await fetch("/api/app", { method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "heartbeat", userId: user.id, groupId: activeGroup.id, statusMessage: status }) });
          await bootstrap(user.id);
        }}
      />}
      {tab === "calendar" && activeGroup && <CalendarView group={activeGroup} feed={feed} onCreate={() => setEventOpen(true)} />}
      {tab === "ai" && activeGroup && <TwinAiView group={activeGroup} user={user} />}
      {tab === "records" && activeGroup && <RecordsView records={records} user={user} onAdd={() => setRecordOpen(true)} onDelete={async (id) => {
        const params = new URLSearchParams({ id, userId: user.id });
        const data = await readJson<{ records: RecordItem[] }>(await fetch(`/api/records?${params}`, { method: "DELETE" }));
        setRecords(data.records || []);
      }} />}
      {tab === "settings" && activeGroup && <SettingsView
        user={user} group={activeGroup} groups={groups} onInvite={createInvite}
        onProfile={async (name, emoji) => {
          const data = await readJson<AppPayload>(await fetch("/api/app", {
            method: "POST", headers: { "content-type": "application/json" },
            body: JSON.stringify({ action: "updateProfile", userId: user.id, displayName: name, avatarEmoji: emoji }),
          })); applyApp(data); setNotice("프로필을 저장했어요.");
        }}
        onCreateGroup={() => setCreateGroupOpen(true)}
      />}
    </section>
    <BottomNav tab={tab} setTab={setTab} />
    {notice && <div className="toast">{notice}</div>}
    {groupMenu && <GroupSheet groups={groups} activeId={activeGroupId} onClose={() => setGroupMenu(false)}
      onSelect={(id) => { setActiveGroupId(id); setGroupMenu(false); setTab("home"); }}
      onCreate={() => { setGroupMenu(false); setCreateGroupOpen(true); }} />}
    {createGroupOpen && <CreateGroupModal onClose={() => setCreateGroupOpen(false)} onCreate={createGroup} />}
    {eventOpen && activeGroup && <EventModal onClose={() => setEventOpen(false)} onCreate={async (values) => {
      const data = await readJson<FeedPayload>(await fetch("/api/group-feed", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "createEvent", userId: user.id, groupId: activeGroup.id, ...values }),
      })); setFeed(data); setEventOpen(false); setNotice("일정을 만들었어요.");
    }} />}
    {noteOpen && activeGroup && <TextModal title="오늘 한 줄" placeholder="모임 사람들에게 한마디 남겨보세요." onClose={() => setNoteOpen(false)} onSave={async (body) => {
      const data = await readJson<FeedPayload>(await fetch("/api/group-feed", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "addNote", userId: user.id, groupId: activeGroup.id, body }),
      })); setFeed(data); setNoteOpen(false);
    }} />}
    {recordOpen && activeGroup && <RecordModal group={activeGroup} user={user} onClose={() => setRecordOpen(false)} onSaved={(items) => {
      setRecords(items); setRecordOpen(false); setNotice("기록을 저장했어요.");
    }} />}
    {inviteOpen && <InviteModal url={inviteUrl} groupName={activeGroup?.name || "모임"} onClose={() => setInviteOpen(false)} onShare={shareInvite} />}
  </main>;
}

function TopBar({ group, onGroupMenu }: { group: Group | null; onGroupMenu: () => void }) {
  return <header className="topbar">
    <strong className="brand">둘둘</strong>
    <button className="group-switch" onClick={onGroupMenu} aria-label="모임 바꾸기">
      <span>{group?.emoji || "👥"}</span>{group?.name || "모임 선택"}<ChevronDown />
    </button>
    <div className="top-actions"><button aria-label="알림"><Bell /><i /></button></div>
  </header>;
}

function HomeView({ group, user, feed, onRespond, onTab, onEvent, onInvite, onNote, onStatus }: {
  group: Group; user: User; feed: FeedPayload;
  onRespond: (eventId: number, response: EventResponse["response"]) => void;
  onTab: (tab: Tab) => void; onEvent: () => void; onInvite: () => void; onNote: () => void;
  onStatus: (status: string) => Promise<void>;
}) {
  const [status, setStatus] = useState(group.members.find((member) => member.id === user.id)?.status_message || "");
  useEffect(() => { setStatus(group.members.find((member) => member.id === user.id)?.status_message || ""); }, [group.id, group.members, user.id]);
  const upcoming = useMemo(() => feed.events.filter((item) => eventDateTime(item) >= Date.now()).sort((a, b) => eventDateTime(a) - eventDateTime(b)), [feed.events]);
  const next = upcoming[0];
  const myResponse = next ? feed.responses.find((item) => item.event_id === next.id && item.user_id === user.id)?.response || "pending" : "pending";
  const online = group.members.filter((member) => member.online);
  return <div className="page home-page">
    <section className="presence-card card">
      <header><div><UsersRound /><strong>현재 <em>{online.length}명</em> 접속 중</strong></div><span>{group.members.length}명 모임</span></header>
      <div className="member-row">
        {group.members.slice(0, 8).map((member) => <article key={member.id} className={member.online ? "member online" : "member"}>
          <div className="avatar"><span>{member.avatar_emoji}</span><b /></div>
          <strong>{member.display_name}</strong>
          <small>{member.online ? "접속 중" : timeAgo(member.last_seen_at)}</small>
          {member.status_message && <p>{member.status_message}</p>}
        </article>)}
      </div>
      <form className="status-form" onSubmit={(event) => { event.preventDefault(); void onStatus(status.trim()); }}>
        <input value={status} onChange={(event) => setStatus(event.target.value)} placeholder="지금 내 상태를 한 줄로 알려주세요." maxLength={80} />
        <button>저장</button>
      </form>
    </section>

    <section className="next-card card">
      <header><div><CalendarDays /><strong>다음 약속</strong></div><button onClick={() => onTab("calendar")}>전체 일정 <ChevronRight /></button></header>
      {next ? <>
        <div className="event-main">
          <div className="date-box"><small>{prettyDate(next.event_date)}</small><strong>{next.event_time}</strong></div>
          <div className="event-copy"><h2>{next.title}</h2><p><MapPin />{next.place || "장소 미정"}</p>{next.memo && <small>{next.memo}</small>}</div>
        </div>
        <div className="response-buttons">
          {(["going", "pending", "declined"] as const).map((value) => <button key={value} className={`${value} ${myResponse === value ? "selected" : ""}`} onClick={() => onRespond(next.id, value)}>
            {value === "going" ? <Check /> : value === "pending" ? <Clock3 /> : <X />}{responseLabel[value]}
          </button>)}
        </div>
      </> : <button className="empty-action" onClick={onEvent}><Plus /> 첫 일정을 만들어 보세요.</button>}
    </section>

    <section className="section-block">
      <header className="section-title"><div><MessageCircle /><strong>오늘 한 줄</strong></div><button onClick={onNote}><Plus /> 남기기</button></header>
      <div className="note-scroll">
        {feed.notes.length ? feed.notes.slice(0, 8).map((note) => <article className="note-card" key={note.id}>
          <div><span>{note.avatar_emoji}</span><strong>{note.display_name}</strong><small>{timeAgo(note.created_at)}</small></div><p>{note.body}</p>
        </article>) : <p className="empty-copy">아직 한 줄이 없어요. 오늘의 기분부터 남겨보세요.</p>}
      </div>
    </section>

    <section className="section-block">
      <header className="section-title"><div><Sparkles /><strong>빠른 메뉴</strong></div></header>
      <div className="quick-grid">
        <button onClick={onEvent}><CalendarDays /><span>일정 만들기</span></button>
        <button onClick={() => onTab("ai")}><Bot /><span>AI에게 물어보기</span></button>
        <button onClick={onInvite}><Link2 /><span>초대장 보내기</span></button>
        <button onClick={() => onTab("records")}><ImageIcon /><span>사진 기록</span></button>
      </div>
    </section>

    <section className="recommendation card">
      <header><div><Sparkles /><strong>모임 추천</strong></div></header>
      <div className="recommend-grid">
        <article><span>여행</span><strong>가까운 곳부터 함께</strong><p>이번 모임 인원과 일정에 맞는 코스를 AI에게 물어보세요.</p></article>
        <article><span>맛집</span><strong>모두가 좋아할 한 끼</strong><p>거리, 메뉴, 예산을 넣으면 두 AI가 나란히 추천해요.</p></article>
      </div>
    </section>
  </div>;
}

function CalendarView({ group, feed, onCreate }: { group: Group; feed: FeedPayload; onCreate: () => void }) {
  const [month, setMonth] = useState(() => new Date());
  const year = month.getFullYear(); const mon = month.getMonth();
  const first = new Date(year, mon, 1); const last = new Date(year, mon + 1, 0).getDate();
  const cells: Array<number | null> = [...Array(first.getDay()).fill(null), ...Array.from({ length: last }, (_, index) => index + 1)];
  while (cells.length % 7) cells.push(null);
  return <div className="page calendar-page">
    <header className="page-heading"><div><small>{group.name}</small><h1>일정</h1></div><button className="round-action" onClick={onCreate}><Plus /></button></header>
    <section className="calendar-card card">
      <header><button onClick={() => setMonth(new Date(year, mon - 1, 1))}><ChevronLeft /></button><strong>{year}년 {mon + 1}월</strong><button onClick={() => setMonth(new Date(year, mon + 1, 1))}><ChevronRight /></button></header>
      <div className="calendar-grid">
        {["일", "월", "화", "수", "목", "금", "토"].map((day) => <span className="weekday" key={day}>{day}</span>)}
        {cells.map((day, index) => {
          if (!day) return <span className="day empty" key={`e-${index}`} />;
          const date = `${year}-${String(mon + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const count = feed.events.filter((event) => event.event_date === date).length;
          return <span className={`day ${date === localDate() ? "today" : ""}`} key={date}><b>{day}</b>{count > 0 && <i>{count}</i>}</span>;
        })}
      </div>
    </section>
    <section className="section-block">
      <header className="section-title"><div><CalendarDays /><strong>다가오는 일정</strong></div></header>
      <div className="event-list">
        {feed.events.filter((item) => eventDateTime(item) >= Date.now()).map((event) => <article className="event-row card" key={event.id}>
          <div className="event-date"><strong>{event.event_date.slice(5).replace("-", ".")}</strong><small>{event.event_time}</small></div>
          <div><h3>{event.title}</h3><p><MapPin />{event.place || "장소 미정"}</p><small>{event.memo}</small></div>
          <div className="attendee-stack">{feed.responses.filter((item) => item.event_id === event.id && item.response === "going").slice(0, 3).map((response) => {
            const member = group.members.find((person) => person.id === response.user_id); return <span key={response.user_id}>{member?.avatar_emoji || "🙂"}</span>;
          })}</div>
        </article>)}
        {!feed.events.length && <p className="empty-copy">등록된 일정이 없어요.</p>}
      </div>
    </section>
  </div>;
}

function TwinAiView({ group, user }: { group: Group; user: User }) {
  const storageKey = `duldul-ai-chat-${group.id}`;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    try { setMessages(JSON.parse(localStorage.getItem(storageKey) || "[]")); } catch { setMessages([]); }
  }, [storageKey]);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);
  function keep(next: ChatMessage[]) {
    const trimmed = next.slice(-60); setMessages(trimmed); localStorage.setItem(storageKey, JSON.stringify(trimmed));
  }
  function animate(id: string, fullText: string, role: ChatMessage["role"], startDelay = 0) {
    window.setTimeout(() => {
      let index = 0;
      const timer = window.setInterval(() => {
        index = Math.min(fullText.length, index + Math.max(1, Math.ceil(fullText.length / 90)));
        setMessages((current) => {
          const next = current.map((message) => message.id === id ? { ...message, role, text: fullText.slice(0, index), pending: index < fullText.length } : message);
          localStorage.setItem(storageKey, JSON.stringify(next.slice(-60))); return next;
        });
        if (index >= fullText.length) window.clearInterval(timer);
      }, 28);
    }, startDelay);
  }
  async function ask(text: string) {
    const clean = text.trim(); if (!clean || busy) return;
    const stamp = Date.now();
    const userMessage: ChatMessage = { id: `u-${stamp}`, role: "user", text: clean };
    const geminiId = `g-${stamp}`; const llamaId = `l-${stamp}`;
    const next = [...messages, userMessage,
      { id: geminiId, role: "gemini" as const, text: "", pending: true },
      { id: llamaId, role: "llama" as const, text: "", pending: true }];
    keep(next); setInput(""); setBusy(true);
    try {
      const history = messages.filter((message) => message.role === "user" || message.role === "consensus").slice(-8)
        .map((message) => ({ role: message.role === "user" ? "user" : "assistant", text: message.text }));
      const data = await readJson<{ gemini: string; llama: string; consensus: string }>(await fetch("/api/ai-duo", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: clean, userName: user.display_name, groupName: group.name, history }),
      }));
      animate(geminiId, data.gemini, "gemini"); animate(llamaId, data.llama, "llama", 90);
      const duration = Math.max(data.gemini.length, data.llama.length) * 30 + 800;
      window.setTimeout(() => {
        setMessages((current) => {
          const combined = [...current, { id: `c-${stamp}`, role: "consensus" as const, text: data.consensus }];
          localStorage.setItem(storageKey, JSON.stringify(combined.slice(-60))); return combined;
        });
      }, Math.min(8500, duration));
    } catch (error) {
      const message = error instanceof Error ? error.message : "AI 연결이 잠시 불안해요.";
      setMessages((current) => current.map((item) => item.id === geminiId || item.id === llamaId ? { ...item, text: message, pending: false } : item));
    } finally { setBusy(false); }
  }
  function submit(event: FormEvent) { event.preventDefault(); void ask(input); }
  return <div className="page ai-page">
    <header className="page-heading"><div><small>{group.name}</small><h1>쌍둥이 AI 대화방</h1><p>Gemini와 Llama가 동시에 생각하고 답해요.</p></div><button className="round-action" onClick={() => { keep([]); }} aria-label="대화 지우기"><Trash2 /></button></header>
    <div className="ai-chatroom">
      {!messages.length && <section className="ai-welcome card"><div><Sparkles /></div><h2>둘에게 한 번에 물어보세요.</h2><p>여행, 맛집, 카페, 축제, 일정과 사진 이야기를 두 관점으로 정리해 드려요.</p><div>{["이번 주말 모임 장소 추천해줘", "6명이 갈 맛집 골라줘", "사진 내용을 함께 정리해줘"].map((item) => <button key={item} onClick={() => void ask(item)}>{item}</button>)}</div></section>}
      {messages.map((message) => {
        if (message.role === "user") return <article className="chat-user" key={message.id}><p>{message.text}</p><small>{user.display_name}</small></article>;
        if (message.role === "consensus") return <article className="consensus-card card" key={message.id}><strong><UsersRound /> 둘둘 함께 정리</strong><p>{message.text}</p></article>;
        return <article className={`ai-answer ${message.role}`} key={message.id}>
          <header><span>{message.role === "gemini" ? "✦" : "L"}</span><strong>{message.role === "gemini" ? "Gemini" : "Llama"}</strong>{message.pending && <i><b /><b /><b /></i>}</header>
          <p>{message.text || "답변을 준비하고 있어요…"}<span className={message.pending ? "typing-caret" : ""} /></p>
        </article>;
      })}
      <div ref={bottom} />
    </div>
    <form className="ai-composer" onSubmit={submit}>
      <textarea value={input} onChange={(event) => setInput(event.target.value)} placeholder="둘에게 물어볼 내용을 입력하세요…" rows={1}
        onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void ask(input); } }} />
      <button disabled={busy || !input.trim()} aria-label="보내기">{busy ? <LoaderCircle className="spin" /> : <Send />}</button>
    </form>
  </div>;
}

function RecordsView({ records, user, onAdd, onDelete }: { records: RecordItem[]; user: User; onAdd: () => void; onDelete: (id: string) => void }) {
  const [filter, setFilter] = useState<"all" | "photo" | "text">("all");
  const shown = filter === "all" ? records : records.filter((item) => item.type === filter);
  return <div className="page records-page">
    <header className="page-heading"><div><small>사진과 이야기</small><h1>기록</h1></div><button className="round-action" onClick={onAdd}><Plus /></button></header>
    <div className="segment"><button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>전체</button><button className={filter === "photo" ? "active" : ""} onClick={() => setFilter("photo")}>사진</button><button className={filter === "text" ? "active" : ""} onClick={() => setFilter("text")}>타임라인</button></div>
    <div className="record-grid">
      {shown.map((item) => <article className={`record-card card ${item.type}`} key={item.id}>
        {item.type === "photo" && <img src={`/api/records/file/${item.id}`} alt={item.title} />}
        <div className="record-body"><header><span>{item.avatar_emoji}</span><div><strong>{item.title}</strong><small>{item.display_name} · {prettyDate(item.created_at.slice(0, 10))}</small></div>{item.user_id === user.id && <button onClick={() => onDelete(item.id)}><Trash2 /></button>}</header>{item.body && <p>{item.body}</p>}</div>
      </article>)}
      {!shown.length && <div className="records-empty"><ImageIcon /><strong>아직 기록이 없어요.</strong><p>첫 사진이나 이야기를 남겨보세요.</p><button onClick={onAdd}><Plus /> 기록 추가</button></div>}
    </div>
  </div>;
}

function SettingsView({ user, group, groups, onInvite, onProfile, onCreateGroup }: {
  user: User; group: Group; groups: Group[]; onInvite: () => void; onProfile: (name: string, emoji: string) => void; onCreateGroup: () => void;
}) {
  const [name, setName] = useState(user.display_name); const [emoji, setEmoji] = useState(user.avatar_emoji);
  useEffect(() => { setName(user.display_name); setEmoji(user.avatar_emoji); }, [user.display_name, user.avatar_emoji]);
  const [notification, setNotification] = useState(typeof Notification !== "undefined" ? Notification.permission : "unsupported");
  return <div className="page settings-page">
    <header className="page-heading"><div><small>내 정보와 모임 관리</small><h1>설정</h1></div></header>
    <section className="profile-settings card"><div className="big-avatar">{emoji}</div><div><label>이름 또는 별명<input value={name} onChange={(event) => setName(event.target.value)} maxLength={30} /></label><div className="emoji-picker">{avatarOptions.map((option) => <button className={emoji === option ? "active" : ""} key={option} onClick={() => setEmoji(option)}>{option}</button>)}</div><button className="primary-button" onClick={() => onProfile(name.trim(), emoji)}>프로필 저장</button></div></section>
    <section className="settings-list card">
      <button onClick={async () => { if (!("Notification" in window)) return; const result = await Notification.requestPermission(); setNotification(result); }}><Bell /><div><strong>알림 설정</strong><small>{notification === "granted" ? "휴대전화 알림 허용됨" : "일정과 초대 알림을 허용하세요."}</small></div><ChevronRight /></button>
      <button onClick={onInvite}><Link2 /><div><strong>{group.name} 초대장</strong><small>카카오톡, 문자, 링크로 모임원을 초대합니다.</small></div><ChevronRight /></button>
      <button onClick={onCreateGroup}><UsersRound /><div><strong>새 모임 만들기</strong><small>현재 {groups.length}개 모임에 참여 중이에요.</small></div><ChevronRight /></button>
      <button><Settings /><div><strong>앱 환경</strong><small>모바일 앱처럼 확대, 드래그, 바운스를 제한했어요.</small></div><ChevronRight /></button>
    </section>
    <section className="about-card card"><strong>둘둘</strong><p>여러 모임의 일정, 추억, 대화를 한곳에 모으는 AI 모임 앱</p><small>다중 모임 MVP · PWA</small></section>
  </div>;
}

function BottomNav({ tab, setTab }: { tab: Tab; setTab: (tab: Tab) => void }) {
  const items: Array<{ id: Tab; label: string; icon: typeof Home }> = [
    { id: "home", label: "홈", icon: Home }, { id: "calendar", label: "일정", icon: CalendarDays },
    { id: "ai", label: "AI", icon: Sparkles }, { id: "records", label: "기록", icon: ImageIcon },
    { id: "settings", label: "설정", icon: Settings },
  ];
  return <nav className="bottom-nav">{items.map(({ id, label, icon: Icon }) => <button key={id} className={tab === id ? "active" : ""} onClick={() => { setTab(id); window.scrollTo({ top: 0 }); }}><Icon /><span>{label}</span></button>)}</nav>;
}

function Onboarding({ onSubmit, inviteToken }: { onSubmit: (name: string, emoji: string) => Promise<void>; inviteToken: string }) {
  const [name, setName] = useState(""); const [emoji, setEmoji] = useState("🙂"); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  return <main className="onboarding"><section className="onboarding-card">
    <div className="app-logo">둘둘</div><small>{inviteToken ? "초대받은 모임에 들어가기" : "모두의 계획, 추억, 대화를 하나로"}</small><h1>반가워요.<br />사용할 이름을 알려주세요.</h1><p>특정 사람 이름이 정해져 있지 않아요. 원하는 별명과 프로필을 직접 고르면 됩니다.</p>
    <div className="onboarding-avatar">{emoji}</div><div className="emoji-picker large">{avatarOptions.map((option) => <button className={emoji === option ? "active" : ""} key={option} onClick={() => setEmoji(option)}>{option}</button>)}</div>
    <form onSubmit={async (event) => { event.preventDefault(); if (!name.trim()) return; setBusy(true); setError(""); try { await onSubmit(name.trim(), emoji); } catch (err) { setError(err instanceof Error ? err.message : "시작하지 못했어요."); } finally { setBusy(false); } }}>
      <input value={name} onChange={(event) => setName(event.target.value)} placeholder="이름 또는 별명" maxLength={30} autoFocus /><button disabled={busy || !name.trim()}>{busy ? "준비 중…" : inviteToken ? "초대 수락하고 시작" : "둘둘 시작하기"}</button>
    </form>{error && <p className="form-error">{error}</p>}
  </section></main>;
}

function EmptyGroups({ user, onCreate }: { user: User; onCreate: () => void }) {
  return <main className="onboarding"><section className="onboarding-card"><div className="onboarding-avatar">{user.avatar_emoji}</div><small>{user.display_name}님, 준비됐어요.</small><h1>첫 모임을 만들어 볼까요?</h1><p>가족방, 친구방, 회사방처럼 용도에 따라 여러 모임을 만들 수 있어요.</p><button className="primary-button giant" onClick={onCreate}><Plus /> 새 모임 만들기</button></section></main>;
}

function GroupSheet({ groups, activeId, onClose, onSelect, onCreate }: { groups: Group[]; activeId: string; onClose: () => void; onSelect: (id: string) => void; onCreate: () => void }) {
  return <div className="modal-backdrop" onMouseDown={onClose}><section className="bottom-sheet" onMouseDown={(event) => event.stopPropagation()}><header><div><small>모임 이동</small><h2>어디로 갈까요?</h2></div><button onClick={onClose}><X /></button></header><div className="group-list">{groups.map((group) => <button key={group.id} className={group.id === activeId ? "selected" : ""} onClick={() => onSelect(group.id)}><span style={{ background: `${group.color}18`, color: group.color }}>{group.emoji}</span><div><strong>{group.name}</strong><small>{group.member_count}명 · {group.role === "owner" ? "모임장" : "회원"}</small></div>{group.id === activeId && <Check />}</button>)}</div><button className="sheet-create" onClick={onCreate}><Plus /> 새 모임 만들기</button></section></div>;
}

function CreateGroupModal({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string, emoji: string, color: string) => Promise<void> }) {
  const [name, setName] = useState(""); const [emoji, setEmoji] = useState("👥"); const [color, setColor] = useState(groupColors[0]); const [busy, setBusy] = useState(false);
  return <div className="modal-backdrop"><section className="dialog"><header><div><small>새 공간</small><h2>모임 만들기</h2></div><button onClick={onClose}><X /></button></header><label>모임 이름<input value={name} onChange={(event) => setName(event.target.value)} placeholder="예: 우리 가족, 여행 친구" maxLength={40} autoFocus /></label><div className="group-preview" style={{ borderColor: color }}><span>{emoji}</span><strong>{name || "새 모임"}</strong></div><div className="emoji-picker">{groupEmojiOptions.map((option) => <button className={emoji === option ? "active" : ""} key={option} onClick={() => setEmoji(option)}>{option}</button>)}</div><div className="color-picker">{groupColors.map((option) => <button aria-label={option} className={color === option ? "active" : ""} style={{ background: option }} key={option} onClick={() => setColor(option)} />)}</div><button className="primary-button" disabled={!name.trim() || busy} onClick={async () => { setBusy(true); try { await onCreate(name.trim(), emoji, color); } finally { setBusy(false); } }}>{busy ? "만드는 중…" : "모임 만들기"}</button></section></div>;
}

function EventModal({ onClose, onCreate }: { onClose: () => void; onCreate: (values: Record<string, string>) => Promise<void> }) {
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const [title, setTitle] = useState(""); const [eventDate, setEventDate] = useState(localDate(tomorrow)); const [eventTime, setEventTime] = useState("18:00"); const [place, setPlace] = useState(""); const [memo, setMemo] = useState(""); const [busy, setBusy] = useState(false);
  return <div className="modal-backdrop"><section className="dialog"><header><div><small>모임 일정</small><h2>새 약속 만들기</h2></div><button onClick={onClose}><X /></button></header><label>일정 이름<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="무슨 약속인가요?" autoFocus /></label><div className="two-inputs"><label>날짜<input type="date" value={eventDate} onChange={(event) => setEventDate(event.target.value)} /></label><label>시간<input type="time" value={eventTime} onChange={(event) => setEventTime(event.target.value)} /></label></div><label>장소<input value={place} onChange={(event) => setPlace(event.target.value)} placeholder="장소 또는 주소" /></label><label>메모<textarea value={memo} onChange={(event) => setMemo(event.target.value)} placeholder="준비물이나 알려줄 내용을 적어주세요." rows={3} /></label><button className="primary-button" disabled={!title.trim() || busy} onClick={async () => { setBusy(true); try { await onCreate({ title: title.trim(), eventDate, eventTime, place: place.trim(), memo: memo.trim() }); } finally { setBusy(false); } }}>{busy ? "저장 중…" : "일정 만들기"}</button></section></div>;
}

function TextModal({ title, placeholder, onClose, onSave }: { title: string; placeholder: string; onClose: () => void; onSave: (body: string) => Promise<void> }) {
  const [body, setBody] = useState(""); const [busy, setBusy] = useState(false);
  return <div className="modal-backdrop"><section className="dialog"><header><div><small>모임 공유</small><h2>{title}</h2></div><button onClick={onClose}><X /></button></header><label>내용<textarea value={body} onChange={(event) => setBody(event.target.value)} placeholder={placeholder} rows={5} autoFocus maxLength={160} /></label><button className="primary-button" disabled={!body.trim() || busy} onClick={async () => { setBusy(true); try { await onSave(body.trim()); } finally { setBusy(false); } }}>{busy ? "저장 중…" : "남기기"}</button></section></div>;
}

async function compressImage(file: File) {
  const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => { const value = new Image(); value.onload = () => resolve(value); value.onerror = reject; value.src = dataUrl; });
  const scale = Math.min(1, 1400 / Math.max(image.width, image.height)); const canvas = document.createElement("canvas"); canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale)); const context = canvas.getContext("2d"); if (!context) throw new Error("사진을 처리하지 못했어요."); context.drawImage(image, 0, 0, canvas.width, canvas.height); return canvas.toDataURL("image/jpeg", 0.82);
}

function RecordModal({ group, user, onClose, onSaved }: { group: Group; user: User; onClose: () => void; onSaved: (records: RecordItem[]) => void }) {
  const [mode, setMode] = useState<"text" | "photo">("photo"); const [title, setTitle] = useState(""); const [body, setBody] = useState(""); const [dataUrl, setDataUrl] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  return <div className="modal-backdrop"><section className="dialog record-dialog"><header><div><small>{group.name}</small><h2>기록 추가</h2></div><button onClick={onClose}><X /></button></header><div className="segment"><button className={mode === "photo" ? "active" : ""} onClick={() => setMode("photo")}><Camera /> 사진</button><button className={mode === "text" ? "active" : ""} onClick={() => setMode("text")}><FileText /> 이야기</button></div><label>제목<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={mode === "photo" ? "사진 제목" : "기록 제목"} /></label>{mode === "photo" ? <label className="photo-picker">{dataUrl ? <img src={dataUrl} alt="미리보기" /> : <><Camera /><strong>사진 선택 또는 촬영</strong><small>큰 사진은 자동으로 줄여서 올려요.</small></>}<input type="file" accept="image/*" onChange={async (event) => { const file = event.target.files?.[0]; if (!file) return; setError(""); try { setDataUrl(await compressImage(file)); } catch { setError("사진을 읽지 못했어요."); } }} /></label> : <label>내용<textarea value={body} onChange={(event) => setBody(event.target.value)} rows={6} placeholder="함께 기억하고 싶은 이야기를 적어주세요." /></label>}{error && <p className="form-error">{error}</p>}<button className="primary-button" disabled={busy || (mode === "photo" ? !dataUrl : !body.trim())} onClick={async () => { setBusy(true); setError(""); try { const data = await readJson<{ records: RecordItem[] }>(await fetch("/api/records", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: mode, groupId: group.id, userId: user.id, title: title.trim(), body: body.trim(), dataUrl }) })); onSaved(data.records || []); } catch (err) { setError(err instanceof Error ? err.message : "기록을 저장하지 못했어요."); } finally { setBusy(false); } }}>{busy ? "올리는 중…" : "기록 저장"}</button></section></div>;
}

function InviteModal({ url, groupName, onClose, onShare }: { url: string; groupName: string; onClose: () => void; onShare: () => Promise<void> }) {
  return <div className="modal-backdrop"><section className="dialog invite-dialog"><header><div><small>7일 동안 사용 가능</small><h2>{groupName} 초대장</h2></div><button onClick={onClose}><X /></button></header><div className="invite-art"><UsersRound /><strong>둘둘에서 함께해요</strong><p>링크를 누르면 앱 설치 또는 로그인 후 이 모임에 자동으로 합류합니다.</p></div><label>초대 링크<div className="copy-field"><input readOnly value={url} className="selectable" /><button onClick={async () => { await navigator.clipboard.writeText(url); }}><Copy /></button></div></label><button className="primary-button" onClick={() => void onShare()}><Send /> 초대장 공유하기</button></section></div>;
}
