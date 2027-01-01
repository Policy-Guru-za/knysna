import { complete, getKnysnaWeather } from "@/lib/weather/service";
import { localMinute } from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getKnysnaWeather();
    const age = Math.floor((Date.now() - data.meta.fetched) / 1000);
    const ttl = Math.max(0, (complete(data) ? 600 : 60) - age);
    const maxAge = Math.min(ttl, Math.max(0, (1439 - localMinute(Date.now())) * 60));
    return Response.json(data, {
      headers: { "Cache-Control": "public, max-age=0, s-maxage=" + maxAge },
    });
  } catch {
    return Response.json(
      { error: "Weather unavailable. Please try again." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
