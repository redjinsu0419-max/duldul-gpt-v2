import { askGemini } from "../../../lib/gemini";
import { askLlama } from "../../../lib/llama";

function clean(value: unknown, max = 2200) {
  return String(value ?? "").trim().slice(0, max);
}
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const text = clean(body.text);
  if (!text) return Response.json({ error: "질문을 입력해 주세요." }, { status: 400 });
  const history = Array.isArray(body.history) ? body.history.slice(-8) as Array<{ role?: string; text?: string }> : [];
  const userName = clean(body.userName, 40);
  const groupName = clean(body.groupName, 60);
  const [geminiResult, llamaResult] = await Promise.allSettled([
    askGemini({ text, history, userName, groupName }),
    askLlama({ text, history, userName, groupName }),
  ]);
  const gemini = geminiResult.status === "fulfilled" && geminiResult.value
    ? geminiResult.value
    : "Gemini 연결 키가 아직 설정되지 않았어요. 설정 파일에 GEMINI_API_KEY를 넣으면 함께 답할게요.";
  const llama = llamaResult.status === "fulfilled" && llamaResult.value
    ? llamaResult.value
    : "Llama 연결 키가 아직 설정되지 않았어요. GROQ_API_KEY 또는 OPENROUTER_API_KEY를 넣으면 함께 답할게요.";
  let consensus = "두 답변을 나란히 보고 모임 상황에 더 맞는 쪽을 골라보세요. 둘둘은 다음 질문에서 조건을 더 좁혀 함께 정리해 드릴게요.";
  if (!gemini.includes("연결 키") && !llama.includes("연결 키")) {
    consensus = await askGemini({
      text: `사용자 질문: ${text}\n\nGemini 답변:\n${gemini}\n\nLlama 답변:\n${llama}`,
      synthesis: true,
    }) || consensus;
  }
  return Response.json({ gemini, llama, consensus });
}
