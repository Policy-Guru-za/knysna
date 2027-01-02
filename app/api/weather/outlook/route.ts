import { unstable_cache } from "next/cache";
import { getKnysnaWeather } from "@/lib/weather/service";
import { outlook, onHour, type Outlook } from "@/lib/weather/pressure";
import { modelId, reasoning, interpret } from "@/lib/weather/pressure-analysis";

export const dynamic = "force-dynamic";

async function analyse(model: Outlook, token?: string) {
  if (token) {
    try {
      const text = await interpret(model, token);
      return { text, engine: modelId, reasoning };
    } catch (err) {
      console.warn(
        "Knysna pressure analysis",
        err instanceof Error && /^Gateway \d+([a-zA-Z_ ]*)$/.test(err.message)
          ? err.message
          : "Model unavailable",
      );
    }
  }
  return { text: model.fallback, engine: "forecast" };
}

const pending = new Map<string, ReturnType<typeof analyse>>();

export async function GET(request: Request) {
  try {
    const data = await getKnysnaWeather();
    const model = outlook(data, onHour(Date.now()));
    if (!model) return new Response(null, { status: 204 });
    // Only use project credentials on Vercel. No prompt, lookup key or
    // forecast is accepted from a visitor. Keep tokens out of cache keys.
    const token =
      process.env.VERCEL === "1" && process.env.KNYSNA_PRESSURE_AI !== "disabled"
        ? (request.headers.get("x-vercel-oidc-token") ?? process.env.VERCEL_OIDC_TOKEN)
        : undefined;
    const id = (token ? "gateway:" : "local:") + model.key;
    let task = pending.get(id);
    if (!task) {
      task = unstable_cache(
        () => analyse(model, token),
        ["knysna-outlook-v3", modelId, reasoning, id],
        {
          revalidate: 3600,
        },
      )().finally(() => pending.delete(id));
      pending.set(id, task);
    }
    const result = await task;
    return Response.json(
      { ...result, key: model.key },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
