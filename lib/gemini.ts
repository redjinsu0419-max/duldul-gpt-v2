import { runtimeSecrets } from "./runtime";

type HistoryItem = { role?: string; text?: string };
export type AiProviderResult = { ok: boolean; text: string; error: string; model: string };

function safeError(status: number, body: string) {
  const lower = body.toLowerCase();
  if (status === 401 || status === 403 || lower.includes("api key")) return "Gemini 키가 거절됐어요. 새 키와 권한을 확인해 주세요.";
  if (status === 404 || lower.includes("model")) return "Gemini 모델을 찾지 못했어요. 모델 설정을 확인해 주세요.";
  if (status === 429) return "Gemini 사용량이 잠시 꽉 찼어요. 잠시 뒤 다시 해 주세요.";
  return `Gemini 연결 오류(${status})가 발생했어요.`;
}

export async function askGemini(input: {
  text: string;
  userName?: string;
  groupName?: string;
  history?: HistoryItem[];
  context?: string;
  synthesis?: boolean;
}): Promise<AiProviderResult> {
  const { gemini: key, geminiModel: model } = runtimeSecrets();
  if (!key) return { ok: false, text: "", error: "GEMINI_API_KEY가 연결되지 않았어요.", model };
  const history = (input.history ?? []).slice(-8).flatMap((item) => {
    const text = String(item.text ?? "").trim().slice(0, 900);
    if (!text) return [];
    return [{ role: item.role === "assistant" ? "model" : "user", parts: [{ text }] }];
  });
  const system = input.synthesis
    ? [
        "너는 모임 앱 둘둘의 결론 정리 담당이다.",
        "두 AI 답변의 공통점과 바로 실행할 수 있는 결론만 한국어 2~4문장으로 정리한다.",
        "누구 한쪽을 평가하거나 승자를 정하지 않는다.",
      ].join("\n")
    : [
        "너는 여러 모임이 함께 쓰는 앱 둘둘의 AI 친구 Gemini다.",
        "차분하고 논리적이며 사실과 조건을 꼼꼼히 확인한다.",
        "Llama와 협력하며, 진지한 질문에는 진지하고 안전하게 답한다.",
        `현재 모임은 '${input.groupName || "우리 모임"}', 질문한 사람은 '${input.userName || "사용자"}'다.`,
        "특정 실명이나 가족 관계를 하드코딩하지 않는다.",
        "최신 정보가 확실하지 않으면 불확실성을 밝힌다. 의료·법률·금융은 단정하지 않는다.",
        "답변은 읽기 쉬운 자연스러운 한국어로 작성한다.",
      ].join("\n");
  const prompt = input.context
    ? `${input.text.slice(0, 1800)}\n\n참고 자료:\n${input.context.slice(0, 7000)}`
    : input.text.slice(0, 2600);
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: system }] },
        contents: [...history, { role: "user", parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: "low" } },
      }),
      signal: AbortSignal.timeout(28000),
    });
    const raw = await response.text();
    if (!response.ok) return { ok: false, text: "", error: safeError(response.status, raw.slice(0, 500)), model };
    const data = JSON.parse(raw) as any;
    const answer = data?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text ?? "").join("").trim();
    if (!answer) return { ok: false, text: "", error: "Gemini가 빈 답변을 보냈어요.", model };
    return { ok: true, text: answer.slice(0, 3600), error: "", model };
  } catch (error) {
    const message = error instanceof Error && error.name === "TimeoutError"
      ? "Gemini 응답 시간이 초과됐어요."
      : "Gemini 서버에 연결하지 못했어요.";
    return { ok: false, text: "", error: message, model };
  }
}
