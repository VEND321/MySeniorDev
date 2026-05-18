import express from "express";
import fetch from "node-fetch";
import { callOllama, callOllamaStream, getOllamaConfig } from "../services/ollama.js";

const router = express.Router();

const MODE_INSTRUCTIONS = {
  security: "Use SECURITY MODE.\n",
  architecture: "Use ARCHITECTURE MODE.\n",
  general: "Use GENERAL MODE.\n",
};

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .filter((m) => m && (m.role === "user" || m.role === "assistant"))
    .map((m) => ({ role: m.role, content: String(m.content ?? "") }));
}

router.post("/review", async (req, res) => {
  try {
    const { code, mode, history, concise } = req.body ?? {};
    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ error: "code is required." });
    }

    if (!Object.prototype.hasOwnProperty.call(MODE_INSTRUCTIONS, mode)) {
      return res.status(400).json({
        error: 'mode must be one of: "security", "architecture", "general".',
      });
    }

    const conciseInstruction = concise
      ? "Be very concise. Keep the answer short and direct.\n"
      : "";

    const messages = [
      ...sanitizeHistory(history),
      {
        role: "user",
        content: `${MODE_INSTRUCTIONS[mode]}\n${conciseInstruction}\n${code}`,
      },
    ];

    const reply = await callOllama(messages);
    return res.json({ reply, source: "ollama" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown server error.";
    return res.status(500).json({ error: msg });
  }
});

router.post("/review/stream", async (req, res) => {
  try {
    const { code, mode, history, concise } = req.body ?? {};
    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ error: "code is required." });
    }

    if (!Object.prototype.hasOwnProperty.call(MODE_INSTRUCTIONS, mode)) {
      return res.status(400).json({
        error: 'mode must be one of: "security", "architecture", "general".',
      });
    }

    const conciseInstruction = concise
      ? "Be very concise. Keep the answer short and direct.\n"
      : "";

    const messages = [
      ...sanitizeHistory(history),
      {
        role: "user",
        content: `${MODE_INSTRUCTIONS[mode]}\n${conciseInstruction}\n${code}`,
      },
    ];

    const upstream = await callOllamaStream(messages);

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    const { model } = getOllamaConfig();
    res.write(
      `data: ${JSON.stringify({
        delta: `Please wait... (running ${model})\n`,
      })}\n\n`,
    );

    const pingId = setInterval(() => {
      res.write(`event: ping\ndata: {}\n\n`);
    }, 10_000);

    let buffer = "";
    res.on("close", () => {
      clearInterval(pingId);
      upstream.destroy();
    });
    upstream.on("data", (chunk) => {
      buffer += chunk.toString("utf8");

      while (true) {
        const idx = buffer.indexOf("\n");
        if (idx === -1) break;
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);

        if (!line) continue;

        let obj = null;
        try {
          obj = JSON.parse(line);
        } catch (_e) {
          continue;
        }

        const delta = obj?.message?.content ?? obj?.response;
        if (delta) {
          res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        }

        if (obj?.done) {
          res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
          res.end();
          upstream.destroy();
          return;
        }
      }
    });

    upstream.on("end", () => {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    });

    upstream.on("error", (e) => {
      const msg = e instanceof Error ? e.message : String(e);
      res.write(`event: error\ndata: ${JSON.stringify({ error: msg })}\n\n`);
      res.end();
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown server error.";
    return res.status(500).json({ error: msg });
  }
});

router.get("/status", async (_req, res) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 1500);

  try {
    const { host, model } = getOllamaConfig();
    const r = await fetch(`${host.replace(/\/$/, "")}/api/tags`, {
      method: "GET",
      signal: controller.signal,
    });
    const data = r.ok ? await r.json().catch(() => null) : null;
    const installedModels = Array.isArray(data?.models)
      ? data.models
          .map((m) => (m && (m.name || m.model) ? String(m.name || m.model) : ""))
          .filter(Boolean)
      : [];

    return res.json({ ollamaRunning: r.ok, model, installedModels });
  } catch (_err) {
    return res.json({ ollamaRunning: false });
  } finally {
    clearTimeout(timeoutId);
  }
});

export default router;
