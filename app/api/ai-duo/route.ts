import { askGemini } from "../../../lib/gemini";
import { askLlama } from "../../../lib/llama";
import { runtimeSecrets } from "../../../lib/runtime";

function clean(value: unknown, max = 2600) {
  return String(value ?? "").trim().slice(0, max);
}

export async function GET() {
  const secrets = runtimeSecrets();
  return Response.json({
    gemini: { connected: Boolean(secrets.gemini), model: secrets.geminiModel },
    llama: { connected: Boolean(secrets.groq || secrets.openRouter), model: secrets.llamaModel, provider: secrets.groq ? "Groq" : secrets.openRouter ? "OpenRouter" : "" },
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const text = clean(body.text);
    if (!text) return Response.json({ error: "질문을 입력해 주세요." }, { status: 400 });
    const history = Array.isArray(body.history) ? body.history.slice(-8) as Array<{ role?: string; text?: string }> : [];
    const userName = clean(body.userName, 40);
    const groupName = clean(body.groupName, 60);
    const [geminiResult, llamaResult] = await Promise.all([
      askGemini({ text, history, userName, groupName }),
      askLlama({ text, history, userName, groupName }),
    ]);
    const gemini = geminiResult.ok ? geminiResult.text : geminiResult.error;
    const llama = llamaResult.ok ? llamaResult.text : llamaResult.error;
    let consensus = "한쪽 연결이 불안정해요. 연결된 AI 답변을 먼저 참고하고, 설정을 확인한 뒤 다시 질문해 주세요.";
    if (geminiResult.ok && llamaResult.ok) {
      const synthesis = await askGemini({
        text: `사용자 질문: ${text}\n\nGemini 답변:\n${geminiResult.text}\n\nLlama 답변:\n${llamaResult.text}`,
        synthesis: true,
      });
      consensus = synthesis.ok ? synthesis.text : "두 답변의 공통 조건을 기준으로, 모임 인원·거리·예산을 한 번 더 확인한 뒤 결정해 보세요.";
    } else if (geminiResult.ok || llamaResult.ok) {
      consensus = "현재 한 AI만 연결됐어요. 위 답변은 사용할 수 있고, 다른 AI 키를 확인하면 두 답변을 함께 비교할 수 있어요.";
    }
    return Response.json({
      gemini,
      llama,
      consensus,
      providers: {
        gemini: { ok: geminiResult.ok, error: geminiResult.error, model: geminiResult.model },
        llama: { ok: llamaResult.ok, error: llamaResult.error, model: llamaResult.model },
      },
    });
  } catch {
    return Response.json({ error: "AI 요청을 처리하지 못했어요." }, { status: 500 });
  }
}
