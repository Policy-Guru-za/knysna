import { Dashboard } from "@/components/weather/dashboard";
import { getKnysnaTides } from "@/lib/tides/service";

export const dynamic = "force-dynamic";

function initialTides(now: number) {
  try {
    return getKnysnaTides(now);
  } catch {
    return null;
  }
}

export default function Home() {
  const now = new Date().getTime();
  return <Dashboard initialTime={now} initialTides={initialTides(now)} />;
}
