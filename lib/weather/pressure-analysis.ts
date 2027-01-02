import { modelId, reasoning, titles, type Outlook } from "./pressure";

const prompt = `You are a local weather forecaster interpreting a barometer for someone at the Knysna Heads, South Africa. Give the most likely change in outdoor conditions over the next 12 hours relative to now.
Read the recent pressure tendency, acceleration, previous day's tendency and forecast turn. Check them against hourly gusts, sustained wind, rain chance and amounts, cloud and temperature. Pressure alone does not predict rain. A dry day can worsen if wind strengthens substantially. Rising pressure need not bring immediate relief. Normal evening cooling alone is not deterioration.
Use improving or deteriorating for a clear meaningful change, steady for little change, unsettled for continuing poor weather, mixed for important competing changes or a reversal. Explain the most useful change and when, including what someone will notice. If evidence conflicts, say why. Never infer named systems, fronts, storms, safety or causes. No advice.
Write two short natural sentences, at most 44 words, in plain British English. Mention pressure and what the weather supports. Don't repeat the verdict, list readings or give generic lessons. Never imply rain when dry is true. Use plain prose, no markup. Include a relevant time for a change.
All arrays start at index zero. pastPressure covers the preceding 12 hours oldest first. change3, change6 and yesterday are hPa changes over the last three, six and same three hours yesterday. pressure starts now and ends in 12 hours. hours[i] covers the hour starting at times[i] SAST. Units are km/h, mm, percent, degrees and Celsius. Null means unknown.
Use placeholders for all figures. [t3] inserts times[3] including tomorrow where applicable. [g3] inserts the gust in hours[3] including km/h. Choose the matching index, e.g. "Gusts could reach [g3] around [t3]." Do not write literal numbers or units.`;

// A directional verdict needs a weather signal independent of the barometer.
// This is a plausibility check, not a second forecast.
function supports(facts: Outlook["facts"], trend: keyof typeof titles) {
  const [first, ...rest] = facts.hours;
  if (trend === "unsettled")
    return facts.hours.some((h) => h.gust >= 35 || h.chance >= 30 || h.rain > 0);
  if (trend !== "improving" && trend !== "deteriorating") return true;
  return rest.some((h) => {
    const [a, b] = trend === "improving" ? [h, first] : [first, h];
    return (
      b.gust - a.gust >= 8 ||
      b.chance - a.chance >= 20 ||
      b.rain - a.rain >= 0.1 ||
      (a.wind != null && b.wind != null && b.wind - a.wind >= 5) ||
      (a.cloud != null && b.cloud != null && b.cloud - a.cloud >= 25)
    );
  });
}

function validated(facts: Outlook["facts"], answer: unknown) {
  if (
    !answer ||
    typeof answer !== "object" ||
    !("trend" in answer) ||
    typeof answer.trend !== "string" ||
    !Object.hasOwn(titles, answer.trend) ||
    !("text" in answer) ||
    typeof answer.text !== "string"
  )
    throw Error("Invalid analysis");
  const trend = answer.trend as keyof typeof titles;
  const prose = answer.text.trim();
  const words = prose.replace(/\[[tg](?:[0-9]|1[0-2])\]/g, "");
  if (
    !supports(facts, trend) ||
    prose.length > 300 ||
    prose.split(/\s+/).length > 48 ||
    !/^[a-z ,.’'-]+$/i.test(words) ||
    !/\bpressure\b/i.test(words) ||
    !/(wind|gust|breez|rain|shower|dry|cloud|skies|drizzle|wet|clear|sun)/i.test(words) ||
    /(storm|front|cyclone|gale|safe|swim|boat|sail|warn|alert|guarantee|certain|flood|hPa)/i.test(
      words,
    ) ||
    (facts.dry &&
      /(shower|drizzle|wet|rain)/i.test(
        words.replace(/\b(no rain|rain is unlikely|rain stays unlikely|rain-free)\b/gi, ""),
      )) ||
    (facts.hours.every((h) => h.rain > 0) && /\bdry\b/i.test(words)) ||
    ((trend === "deteriorating" || trend === "improving") && !prose.includes("[t"))
  )
    throw Error("Unsupported analysis");
  const text = prose.replace(/\[([tg])(\d+)\]/g, (_, kind, index) => {
    if (kind === "t") return facts.times[Number(index)];
    const hour = facts.hours[Number(index)];
    if (!hour || !prose.includes("[t" + index + "]")) throw Error("Invalid gust");
    return hour.gust + " km/h";
  });
  return { trend, title: titles[trend], text, generatedAt: Date.now() };
}

export async function interpret(model: Outlook, token: string) {
  const { facts } = model;

  const reply = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(18000),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: modelId,
      store: false,
      reasoning_effort: reasoning,
      max_completion_tokens: 1400,
      messages: [
        {
          role: "system",
          content: prompt,
        },
        { role: "user", content: JSON.stringify(facts) },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "outlook",
          strict: true,
          schema: {
            type: "object",
            properties: {
              trend: { type: "string", enum: Object.keys(titles) },
              text: { type: "string" },
            },
            required: ["trend", "text"],
            additionalProperties: false,
          },
        },
      },
    }),
  });
  if (!reply.ok) {
    // Classify provider failures for operators without logging requests, credentials or response bodies.
    const detail = await reply.json().catch(() => null);
    const code = [detail?.error?.code, detail?.error?.type]
      .filter((v) => typeof v === "string" && /^[a-z_]{2,48}$/.test(v))
      .join(" ");
    throw Error(["OpenAI", reply.status, code].join(" ").trim());
  }
  const result = await reply.json();
  if (
    typeof result.model !== "string" ||
    !/^(openai\/)?gpt-6\.3-astra(?:-\d{4}-\d{2}-\d{2})?$/.test(result.model)
  )
    throw Error("Unexpected model");
  const choice = result.choices[0];
  if (choice.finish_reason !== "stop" || choice.message.refusal) throw Error("Incomplete response");
  return validated(facts, JSON.parse(choice.message.content));
}
