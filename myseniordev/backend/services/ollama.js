import fetch from "node-fetch";
import { SYSTEM_PROMPT } from "./prompt.js";

const OLLAMA_HOST = String(process.env.OLLAMA_HOST || "http://localhost:11434");
const DEFAULT_OLLAMA_MODEL = "gemma4:e2b";
const LEGACY_OLLAMA_MODEL = "gemma2:2b";

function resolveOllamaModel() {
  const raw =
    typeof process.env.OLLAMA_MODEL === "string"
      ? process.env.OLLAMA_MODEL
      : "";
  const normalized = raw.trim();
  if (!normalized) return DEFAULT_OLLAMA_MODEL;
  if (normalized.toLowerCase() === LEGACY_OLLAMA_MODEL)
    return DEFAULT_OLLAMA_MODEL;
  return normalized;
}

const OLLAMA_MODEL = resolveOllamaModel();
const OLLAMA_URL = `${OLLAMA_HOST.replace(/\/$/, "")}/api/chat`;
const OLLAMA_TAGS_URL = `${OLLAMA_HOST.replace(/\/$/, "")}/api/tags`;

export function getOllamaConfig() {
  return { host: OLLAMA_HOST, model: OLLAMA_MODEL };
}

export async function callOllamaStream(messages) {
  const res = await fetch(OLLAMA_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: OLLAMA_MODEL,
      stream: true,
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
    }),
  });

  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    let errorText = bodyText || res.statusText;
    try {
      const parsed = JSON.parse(bodyText);
      if (parsed && typeof parsed.error === "string" && parsed.error.trim()) {
        errorText = parsed.error.trim();
      }
    } catch (_err) {}

    const modelNotFound =
      res.status === 404 &&
      /model/i.test(errorText) &&
      /not found/i.test(errorText);

    if (modelNotFound) {
      const installed = await getInstalledOllamaModels();
      const installedHint = installed.length
        ? `\n\nInstalled models: ${installed.join(", ")}`
        : "";
      throw new Error(
        `Ollama error (404): ${errorText}\n\nFix:\n- Pull the model: ollama pull ${OLLAMA_MODEL}\n- Or set OLLAMA_MODEL to an installed model\n- Verify with: ollama list${installedHint}`,
      );
    }

    throw new Error(`Ollama error (${res.status}): ${errorText}`.trim());
  }

  if (!res.body) {
    throw new Error("Ollama stream returned no body.");
  }

  return res.body;
}

async function getInstalledOllamaModels() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 1500);

  try {
    const r = await fetch(OLLAMA_TAGS_URL, {
      method: "GET",
      signal: controller.signal,
    });
    if (!r.ok) return [];

    const data = await r.json().catch(() => null);
    const models = Array.isArray(data?.models) ? data.models : [];
    return models
      .map((m) => (m && (m.name || m.model) ? String(m.name || m.model) : ""))
      .filter(Boolean);
  } catch (_err) {
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function callOllama(messages) {
  try {
    const res = await fetch(OLLAMA_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
      }),
    });

    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      let errorText = bodyText || res.statusText;
      try {
        const parsed = JSON.parse(bodyText);
        if (parsed && typeof parsed.error === "string" && parsed.error.trim()) {
          errorText = parsed.error.trim();
        }
      } catch (_err) {}

      const modelNotFound =
        res.status === 404 &&
        /model/i.test(errorText) &&
        /not found/i.test(errorText);

      if (modelNotFound) {
        const installed = await getInstalledOllamaModels();
        const installedHint = installed.length
          ? `\n\nInstalled models: ${installed.join(", ")}`
          : "";

        throw new Error(
          `Ollama error (404): ${errorText}\n\nFix:\n- Pull the model: ollama pull ${OLLAMA_MODEL}\n- Or set OLLAMA_MODEL to an installed model\n- Verify with: ollama list${installedHint}`,
        );
      }

      throw new Error(`Ollama error (${res.status}): ${errorText}`.trim());
    }

    const data = await res.json();
    const reply =
      data?.message?.content ??
      data?.response ??
      data?.choices?.[0]?.message?.content;

    if (!reply || typeof reply !== "string") {
      throw new Error("Ollama returned an unexpected response shape.");
    }

    return reply;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isConnRefused =
      /ECONNREFUSED/i.test(msg) ||
      /fetch failed/i.test(msg) ||
      /socket hang up/i.test(msg);

    if (isConnRefused) {
      throw new Error(
        `Ollama is not running. Start it with: ollama serve (and ensure it is reachable at ${OLLAMA_HOST}).`,
      );
    }

    throw err;
  }
}
