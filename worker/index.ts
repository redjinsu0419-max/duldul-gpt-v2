/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  BUCKET: R2Bucket;
  INVITE_CODE?: string;
  SESSION_TOKEN?: string;
  TOUR_API_KEY?: string;
  TMAP_APP_KEY?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GROQ_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  LLAMA_MODEL?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  NAVER_CLIENT_ID?: string;
  NAVER_CLIENT_SECRET?: string;
  KAKAO_REST_API_KEY?: string;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

const runtime = globalThis as typeof globalThis & {
  __DULDUL_DB__?: D1Database;
  __DULDUL_BUCKET__?: R2Bucket;
  __DULDUL_INVITE_CODE__?: string;
  __DULDUL_SESSION_TOKEN__?: string;
  __DULDUL_TOUR_API_KEY__?: string;
  __DULDUL_TMAP_API_KEY__?: string;
  __DULDUL_GEMINI_API_KEY__?: string;
  __DULDUL_GEMINI_MODEL__?: string;
  __DULDUL_GROQ_API_KEY__?: string;
  __DULDUL_OPENROUTER_API_KEY__?: string;
  __DULDUL_LLAMA_MODEL__?: string;
  __DULDUL_VAPID_PUBLIC_KEY__?: string;
  __DULDUL_VAPID_PRIVATE_KEY__?: string;
  __DULDUL_NAVER_CLIENT_ID__?: string;
  __DULDUL_NAVER_CLIENT_SECRET__?: string;
  __DULDUL_KAKAO_REST_API_KEY__?: string;
};

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    // Block API routes before reading credentials or dispatching requests.
    const path = decodeURIComponent(new URL(request.url).pathname).replaceAll("\\", "/");
    if (path.toLowerCase().split("/").includes("api") || !["GET", "HEAD"].includes(request.method)) {
      return Response.json({ error: "API disabled" }, { status: 503 });
    }
    runtime.__DULDUL_DB__ = env.DB;
    runtime.__DULDUL_BUCKET__ = env.BUCKET;
    runtime.__DULDUL_INVITE_CODE__ = env.INVITE_CODE;
    runtime.__DULDUL_SESSION_TOKEN__ = env.SESSION_TOKEN;
    runtime.__DULDUL_TOUR_API_KEY__ = "";
    runtime.__DULDUL_TMAP_API_KEY__ = "";
    runtime.__DULDUL_GEMINI_API_KEY__ = "";
    runtime.__DULDUL_GEMINI_MODEL__ = env.GEMINI_MODEL;
    runtime.__DULDUL_GROQ_API_KEY__ = "";
    runtime.__DULDUL_OPENROUTER_API_KEY__ = "";
    runtime.__DULDUL_LLAMA_MODEL__ = env.LLAMA_MODEL;
    runtime.__DULDUL_VAPID_PUBLIC_KEY__ = env.VAPID_PUBLIC_KEY;
    runtime.__DULDUL_VAPID_PRIVATE_KEY__ = "";
    runtime.__DULDUL_NAVER_CLIENT_ID__ = env.NAVER_CLIENT_ID;
    runtime.__DULDUL_NAVER_CLIENT_SECRET__ = "";
    runtime.__DULDUL_KAKAO_REST_API_KEY__ = "";
    const url = new URL(request.url);

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return handler.fetch(request, env, ctx);
  },
};

export default worker;
