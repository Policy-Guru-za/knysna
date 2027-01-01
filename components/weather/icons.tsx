import type { Value } from "@/lib/weather/types";

const paths = {
  now: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z",
  hours: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6v6l4 2",
  tides: "M2 7q2.5 2.5 5 0t5 0 5 0 5 0M2 12q2.5 2.5 5 0t5 0 5 0 5 0M2 17q2.5 2.5 5 0t5 0 5 0 5 0",
  plan: "M3 21 10 6l4 8 3-5 5 12ZM10 6V2h5l-2 2 2 2h-5M8 12l2 2 2-2",
  days: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-14 5h2m5 0h2",
  wind: "M3 8h10a3 3 0 1 0-3-3M2 12h17a2.5 2.5 0 1 0-2.5-2.5M4 16h9a2.5 2.5 0 1 1-2.5 2.5",
  rain: "M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13ZM9 15a3 3 0 0 0 3 3",
  expand: "M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5",
  close: "M5 5l14 14M5 19 19 5",
  next: "m9 5 7 7-7 7",
  prev: "m15 5-7 7 7 7",
  link: "M6 18 18 6M7 6h11v11",
  arrow: "M3 12h18m-7-7 7 7-7 7",
  down: "m5 9 7 7 7-7",
  moon: "M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11Z",
};
export type SymbolName = keyof typeof paths;
export function Icon({ name, size = 20 }: { name: SymbolName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function Sky({ code, day = true, size = 28 }: { code: Value; day?: boolean; size?: number }) {
  if (code === null) return <span aria-hidden="true">–</span>;
  if (code === 0) return <Icon name={day ? "now" : "moon"} size={size} />;
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {code <= 2 &&
        (day ? (
          <path d="M8 16a6 6 0 1 1 11-6M13 1v2m-8 1 2 2m-6 6h3m17-8-2 2" />
        ) : (
          <path d="M7 16A8 8 0 0 1 12 3a7 7 0 0 0 6 8" />
        ))}
      <path d="M9 23a5 5 0 1 1 .5-10A8 8 0 0 1 25 15a4.1 4.1 0 0 1 0 8H9Z" fill="var(--paper)" />
      {code >= 95 ? (
        <path d="m17 19-4 6h5l-3 6" />
      ) : code >= 51 ? (
        <path d="m11 26-1 3m7-3-1 4m7-4-1 3" />
      ) : code >= 45 ? (
        <path d="M4 26h22M9 29h19" />
      ) : null}
    </svg>
  );
}
