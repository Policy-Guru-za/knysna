export const forecast = () => ({
  utc_offset_seconds: 7200,
  current: { time: "2027-01-01T10:00", temperature_2m: 21.3, wind_speed_10m: 12, weather_code: 1 },
  daily: {
    time: ["2027-01-01"],
    temperature_2m_min: [17],
    temperature_2m_max: [22],
    sunrise: ["2027-01-01T05:15"],
    sunset: ["2027-01-01T19:22"],
  },
  hourly: {
    time: Array.from({ length: 11 }, (_, i) => "2027-01-01T" + (10 + i) + ":00"),
    temperature_2m: [20, 20, 20, 21, 20, 19, 19, 18, 18, 18, 17],
    wind_speed_10m: Array(11).fill(14),
    weather_code: Array(11).fill(2),
    wind_gusts_10m: [12, 24, 45, 17, 21, 22, 22, 31, 30, 25, 15],
    precipitation_probability: [90, 15, 15, 15, 45, 25, 10, 20, 15, 5, 20],
    precipitation: Array(11).fill(0),
  },
});
