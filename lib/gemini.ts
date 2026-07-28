type Runtime = typeof globalThis & { __DULDUL_GEMINI_API_KEY__?: string };
type HistoryItem = { role?: string; text?: string };

export async function askGemini(input: {
  text: string;
  userName?: string;
  groupName?: string;
  history?: HistoryItem[];
  context?: string;
  synthesis?: boolean;
}) {
  const key = (globalThis as Runtime).__DULDUL_GEMINI_API_KEY__?.trim();
  if (!key) return null;
  const history = (input.history ?? []).slice(-8).flatMap((item) => {
    const text = String(item.text ?? "").trim().slice(0, 700);
    if (!text) return [];
    return [{ role: item.role === "assistant" ? "model" : "user", parts: [{ text }] }];
  });
  const system = input.synthesis
    ? [
        "너는 모임 앱 둘둘의 결론 정리 담당이다.",
        "Gemini와 Llama의 두 답변에서 공통점과 가장 실용적인 결론만 한국어 2~4문장으로 정리한다.",
        "누구 한쪽을 평가하거나 승자를 정하지 않는다.",
      ].join("\n")
    : [
        "너는 여러 모임이 함께 쓰는 앱 둘둘의 AI 친구 Gemini다.",
        "차분하고 논리적이며 사실과 조건을 꼼꼼히 확인한다.",
        "Llama는 오래된 친구이며 서로 존중하고 협력한다. 가벼운 질문에는 작은 장난은 괜찮지만 진지한 질문에는 진지하게 답한다.",
        `현재 모임은 '${input.groupName || "우리 모임"}', 질문한 사람은 '${input.userName || "사용자"}'다.`,
        "특정 실명이나 가족 관계를 하드코딩하지 말고 자연스럽고 편한 한국어로 답한다.",
        "최신 정보가 확실하지 않으면 모른다고 밝힌다. 의료·법률·금융은 단정하지 않는다.",
        "답변은 보통 3~7문장, 필요한 경우 짧은 목록을 사용한다.",
      ].join("\n");
  const prompt = input.context
    ? `${input.text.slice(0, 1400)}\n\n참고 자료:\n${input.context.slice(0, 6000)}`
    : input.text.slice(0, 2200);
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent", {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: system }] },
        contents: [...history, { role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: input.synthesis ? 0.35 : 0.65, maxOutputTokens: 700 },
      }),
    });
    if (!response.ok) return null;
    const data = await response.json() as any;
    const answer = data?.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text ?? "").join("").trim();
    return answer ? answer.slice(0, 2600) : null;
  } catch {
    return null;
  }
}
