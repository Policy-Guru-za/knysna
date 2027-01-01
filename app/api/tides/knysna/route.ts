import { getKnysnaTides } from "@/lib/tides/service";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json(getKnysnaTides(), { headers });
  } catch {
    return Response.json({ error: "Tide estimates unavailable." }, { status: 503, headers });
  }
}
