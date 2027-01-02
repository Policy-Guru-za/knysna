import { unstable_cache } from "next/cache";
import { getKnysnaWeather } from "@/lib/weather/service";
import { outlook, onHour, type Outlook } from "@/lib/weather/pressure";
import { modelId, reasoning, interpret } from "@/lib/weather/pressure-analysis";

export const dynamic = "force-dynamic";

// Only server weather data can trigger analysis. The forecast signature includes
// the SAST hour, trend, weather series and all permitted statements. It never
// includes credentials, query parameters, cookies or visitor data.
const pending = new Map<string, Promise<string>>();
let retryAfter = 0;
async function analyse(model: Outlook) {
  const token = process.env.KNYSNA_OPENAI_API_KEY;
  const fallback = { text: model.fallback, engine: "forecast" };
  if (!token || Date.now() < retryAfter) return fallback;
  try {
    let task = pending.get(model.key);
    if (!task) {
      task = unstable_cache(
        () => interpret(model, token),
        ["knysna-outlook-v4", modelId, reasoning, model.key],
        { revalidate: 3600 },
      )().finally(() => pending.delete(model.key));
      pending.set(model.key, task);
    }
    return { text: await task, engine: modelId, reasoning };
  } catch (err) {
    retryAfter = Date.now() + 5 * 60_000;
    console.warn(
      "Knysna pressure analysis",
      err instanceof Error && /^OpenAI \d+([a-zA-Z_ ]*)$/.test(err.message)
        ? err.message
        : "Model unavailable",
    );
    return fallback;
  }
}

export async function GET() {
  try {
    const data = await getKnysnaWeather();
    const model = outlook(data, onHour(Date.now()));
    if (!model) return new Response(null, { status: 204 });
    const result = await analyse(model);
    return Response.json(
      { ...result, key: model.key },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
