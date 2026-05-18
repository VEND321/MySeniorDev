import fetch from "node-fetch";
import { SYSTEM_PROMPT } from "./prompt.js";

const MODEL = "gemma-3-27b-it";

function toContents(messages) {
  return messages
    .filter((m) => m && (m.role === "user" || m.role === "assistant"))
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: String(m.content ?? "") }],
    }));
}

export async function callFallback(messages) {
  const apiKey = process.env.GOOGLE_AI_KEY;
  if (!apiKey) {
    throw new Error(
      "GOOGLE_AI_KEY is not set. Add it to your environment (or .env) to use the fallback provider.",
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 90_000);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(
      apiKey,
    )}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: toContents(messages),
        generationConfig: {
          temperature: 0.2,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      throw new Error(
        `Google AI Studio error (${res.status}): ${bodyText || res.statusText}`.trim(),
      );
    }

    const data = await res.json();
    const reply =
      data?.candidates?.[0]?.content?.parts
        ?.map((p) => p?.text)
        .filter(Boolean)
        .join("") ?? data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!reply || typeof reply !== "string") {
      throw new Error(
        "Google AI Studio returned an unexpected response shape.",
      );
    }

    return reply;
  } catch (err) {
    const isAbort =
      err &&
      typeof err === "object" &&
      "name" in err &&
      err.name === "AbortError";
    if (isAbort) {
      throw new Error("Fallback request timed out after 90 seconds.");
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}
