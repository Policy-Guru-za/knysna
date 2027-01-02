export type Value = number | null;
export type Conditions = {
  temperature: Value;
  feels: Value;
  code: Value;
  wind: Value;
  direction: Value;
  gust: Value;
  rain: Value;
  humidity: Value;
  pressure: Value;
  cloud: Value;
  daylight: boolean | null;
};

export type Hour = Conditions & {
  time: number;
  chance: Value;
  uv: Value;
  visibility: Value;
};

export type Day = {
  date: string;
  min: Value;
  max: Value;
  code: Value;
  sunrise: Value;
  sunset: Value;
  chance: Value;
  rain: Value;
  gust: Value;
  wind: Value;
  uv: Value;
};

export type PressurePoint = Pick<Hour, "time" | "pressure" | "gust" | "rain">;

export type Weather = {
  history?: PressurePoint[];
  meta: { source: "Open-Meteo"; timeZone: string; fetched: number };
  current: (Conditions & { time: number }) | null;
  hours: Hour[];
  days: Day[];
};
