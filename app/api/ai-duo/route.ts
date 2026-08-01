import { askLlama } from "../../../lib/llama";
import { aiSecrets } from "../../../lib/runtime";

function clean(value: unknown, max = 2600) {
  return String(value ?? "").trim().slice(0, max);
}

export async function GET() {
  const secrets = await aiSecrets();
  return Response.json({
    llama: {
      connected: Boolean(secrets.groq || secrets.openRouter),
      model: secrets.llamaModel,
      provider: secrets.groq ? "Groq" : secrets.openRouter ? "OpenRouter" : "",
    },
  });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const text = clean(body.text);
    if (!text) return Response.json({ error: "질문을 입력해 주세요." }, { status: 400 });
    const history = Array.isArray(body.history) ? body.history.slice(-8) as Array<{ role?: string; text?: string }> : [];
    const result = await askLlama({
      text,
      history,
      userName: clean(body.userName, 40),
      groupName: clean(body.groupName, 60),
    });
    return Response.json({
      reply: result.ok ? result.text : result.error,
      provider: { ok: result.ok, error: result.error, model: result.model, name: "Groq" },
    });
  } catch {
    return Response.json({ error: "둘둘 AI 요청을 처리하지 못했어요." }, { status: 500 });
  }
}
