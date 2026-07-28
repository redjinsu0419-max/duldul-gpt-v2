type Runtime = typeof globalThis & {
  __DULDUL_GROQ_API_KEY__?: string;
  __DULDUL_OPENROUTER_API_KEY__?: string;
  __DULDUL_LLAMA_MODEL__?: string;
};
type HistoryItem = { role?: string; text?: string };

export async function askLlama(input: {
  text: string;
  userName?: string;
  groupName?: string;
  history?: HistoryItem[];
}) {
  const runtime = globalThis as Runtime;
  const groqKey = runtime.__DULDUL_GROQ_API_KEY__?.trim();
  const openRouterKey = runtime.__DULDUL_OPENROUTER_API_KEY__?.trim();
  if (!groqKey && !openRouterKey) return null;
  const messages = [
    {
      role: "system",
      content: [
        "너는 여러 모임이 함께 쓰는 앱 둘둘의 AI 친구 Llama다.",
        "창의적이고 유쾌하며 현실적인 아이디어를 잘 낸다.",
        "Gemini는 오래된 친구이며 서로 존중하고 협력한다. 심하게 다투지 않는다.",
        `현재 모임은 '${input.groupName || "우리 모임"}', 질문한 사람은 '${input.userName || "사용자"}'다.`,
        "특정 실명이나 가족 관계를 하드코딩하지 않는다.",
        "진지한 질문은 장난치지 말고 따뜻하고 정확하게 답한다.",
        "답변은 자연스러운 한국어 3~7문장으로 한다.",
      ].join("\n"),
    },
    ...(input.history ?? []).slice(-8).map((item) => ({
      role: item.role === "assistant" ? "assistant" : "user",
      content: String(item.text ?? "").slice(0, 700),
    })),
    { role: "user", content: input.text.slice(0, 2200) },
  ];
  try {
    const useGroq = Boolean(groqKey);
    const response = await fetch(useGroq
      ? "https://api.groq.com/openai/v1/chat/completions"
      : "https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${useGroq ? groqKey : openRouterKey}`,
        ...(useGroq ? {} : { "HTTP-Referer": "https://duldul.app", "X-Title": "Duldul" }),
      },
      body: JSON.stringify({
        model: runtime.__DULDUL_LLAMA_MODEL__ || (useGroq ? "llama-3.3-70b-versatile" : "meta-llama/llama-3.3-70b-instruct:free"),
        messages,
        temperature: 0.75,
        max_tokens: 700,
      }),
    });
    if (!response.ok) return null;
    const data = await response.json() as any;
    const answer = data?.choices?.[0]?.message?.content?.trim();
    return answer ? answer.slice(0, 2600) : null;
  } catch {
    return null;
  }
}
