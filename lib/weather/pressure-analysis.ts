import type { Outlook } from "./pressure";

export const modelId = "openai/gpt-6.3-astra";
export const reasoning = "medium";

// The language model can rank facts but cannot introduce any free text,
// unsupported timing, causal inference, alerts or safety judgements.
export async function interpret(model: Outlook, token: string) {
  const { facts } = model;
  const options = facts.choices;
  const reply = await fetch("https://ai-gateway.vercel.sh/v1/chat/completions", {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(18000),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: modelId,
      reasoning_effort: reasoning,
      max_completion_tokens: 1400,
      messages: [
        {
          role: "system",
          content:
            "Analyse the Knysna pressure tendency, six-hour trend, same period yesterday and the hourly forecast. Pick zero-based indices for the most informative pressure insight and complementary weather implication. Prioritise a reversal, a change in gusts or the timing of rain. Prefer specific timing to repetition of the title. If a fall coincides with dry weather or a rise with rain, prefer supporting evidence. If the forecast supports both rain and strong gusts, prioritise the one the headline leaves out. Never infer a cause. Pressure in hPa is hourly from now, gust peaks, rainfall totals and chances cover successive two-hour blocks. Return only the two indices.",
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
              pressure: { type: "integer", enum: options.pressure.map((_, i) => i) },
              weather: { type: "integer", enum: options.weather.map((_, i) => i) },
            },
            required: ["pressure", "weather"],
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
    const message = String(detail?.error?.message ?? "");
    const hints = [
      "model",
      "provider",
      "credit",
      "payment",
      "balance",
      "enabled",
      "budget",
      "blocked",
      "token",
      "team",
      "project",
      "verified",
      "verification",
      "region",
      "enterprise",
      "subscription",
      "access",
      "country",
      "activate",
      "policy",
      "permission",
      "purchase",
      "key",
      "allowlist",
      "terms",
      "OIDC",
    ].filter((w) => message.toLowerCase().includes(w.toLowerCase()));
    throw Error(["Gateway", reply.status, code, ...hints].join(" ").trim());
  }
  const result = await reply.json();
  if (result.model && !/^(openai\/)?gpt-6\.3-astra(?:-\d{4}-\d{2}-\d{2})?$/.test(result.model))
    throw Error("Unexpected model");
  const answer = JSON.parse(result.choices[0].message.content);
  const a = answer.pressure,
    b = answer.weather;
  if (!Number.isInteger(a) || !Number.isInteger(b) || !options.pressure[a] || !options.weather[b])
    throw Error("Invalid selection");
  return options.pressure[a] + " " + options.weather[b];
}
