import { runtimeSecrets } from "./runtime";
import type { AiProviderResult } from "./gemini";

type HistoryItem = { role?: string; text?: string };

function safeError(status: number, body: string) {
  const lower = body.toLowerCase();
  if (status === 401 || status === 403 || lower.includes("api key")) return "Groq 키가 거절됐어요. 새 키와 권한을 확인해 주세요.";
  if (status === 404 || lower.includes("model")) return "Llama 모델을 찾지 못했어요. 모델 설정을 확인해 주세요.";
  if (status === 429) return "Llama 사용량이 잠시 꽉 찼어요. 잠시 뒤 다시 해 주세요.";
  return `Llama 연결 오류(${status})가 발생했어요.`;
}

export async function askLlama(input: {
  text: string;
  userName?: string;
  groupName?: string;
  history?: HistoryItem[];
}): Promise<AiProviderResult> {
  const secrets = runtimeSecrets();
  const useGroq = Boolean(secrets.groq);
  const key = useGroq ? secrets.groq : secrets.openRouter;
  const model = useGroq ? secrets.llamaModel : (secrets.llamaModel.includes("/") ? secrets.llamaModel : "meta-llama/llama-3.3-70b-instruct:free");
  if (!key) return { ok: false, text: "", error: "GROQ_API_KEY 또는 OPENROUTER_API_KEY가 연결되지 않았어요.", model };
  const messages = [
    {
      role: "system",
      content: [
        "너는 여러 모임이 함께 쓰는 앱 둘둘의 AI 친구 Llama다.",
        "창의적이고 유쾌하지만 현실적으로 실행 가능한 아이디어를 낸다.",
        "Gemini와 협력하며 진지한 질문은 따뜻하고 정확하게 답한다.",
        `현재 모임은 '${input.groupName || "우리 모임"}', 질문한 사람은 '${input.userName || "사용자"}'다.`,
        "특정 실명이나 가족 관계를 하드코딩하지 않는다.",
        "답변은 읽기 쉬운 자연스러운 한국어로 작성한다.",
      ].join("\n"),
    },
    ...(input.history ?? []).slice(-8).map((item) => ({
      role: item.role === "assistant" ? "assistant" : "user",
      content: String(item.text ?? "").slice(0, 900),
    })),
    { role: "user", content: input.text.slice(0, 2600) },
  ];
  try {
    const response = await fetch(useGroq
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
        ...(useGroq ? {} : { "HTTP-Referer": "https://duldul.app", "X-Title": "Duldul" }),
      },
      body: JSON.stringify({ model, messages, temperature: 0.75, max_tokens: 900 }),
      signal: AbortSignal.timeout(28000),
    });
    const raw = await response.text();
    if (!response.ok) return { ok: false, text: "", error: safeError(response.status, raw.slice(0, 500)), model };
    const data = JSON.parse(raw) as any;
    const answer = data?.choices?.[0]?.message?.content?.trim();
    if (!answer) return { ok: false, text: "", error: "Llama가 빈 답변을 보냈어요.", model };
    return { ok: true, text: answer.slice(0, 3600), error: "", model };
  } catch (error) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "Llama 응답 시간이 초과됐어요."
      : "Llama 서버에 연결하지 못했어요.";
    return { ok: false, text: "", error: message, model };
  }
}
