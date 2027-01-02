import { unstable_cache } from "next/cache";
import { getKnysnaWeather } from "@/lib/weather/service";
import { outlook, onHour, modelId, reasoning, type Outlook } from "@/lib/weather/pressure";
import { interpret } from "@/lib/weather/pressure-analysis";

export const dynamic = "force-dynamic";

// Only server weather data can trigger analysis. The forecast signature includes
// the SAST hour, trend, pressure history and hourly weather. It never
// includes credentials, query parameters, cookies or visitor data.
const pending = new Map<string, ReturnType<typeof interpret>>();
let retryAfter = 0;
async function analyse(model: Outlook) {
  const token = process.env.KNYSNA_OPENAI_API_KEY;
  if (!token || Date.now() < retryAfter) return null;
  try {
    let task = pending.get(model.key);
    if (!task) {
      task = unstable_cache(
        () => interpret(model, token),
        ["knysna-outlook-v5", modelId, reasoning, model.key],
        { revalidate: 3600 },
      )().finally(() => pending.delete(model.key));
      pending.set(model.key, task);
    }
    return { ...(await task), engine: modelId, reasoning };
  } catch (err) {
    retryAfter = Date.now() + 5 * 60_000;
    console.warn(
      "Knysna pressure analysis",
      err instanceof Error && /^OpenAI \d+([a-zA-Z_ ]*)$/.test(err.message)
        ? err.message
        : "Model unavailable",
    );
    return null;
  }
}

export async function GET() {
  try {
    const data = await getKnysnaWeather();
    const model = outlook(data, onHour(Date.now()));
    const result = model && (await analyse(model));
    if (!model || !result)
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    return Response.json(
      { ...result, key: model.key },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return new Response(null, { status: 503 });
  }
}
