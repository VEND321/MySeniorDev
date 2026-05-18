export async function getStatus() {
  const res = await fetch("/api/status");
  if (!res.ok) throw new Error(`Status error (${res.status})`);
  return res.json();
}

export async function postReview({ code, mode, history }) {
  const res = await fetch("/api/review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, mode, history }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Review error (${res.status})`);
  }
  return data;
}

export async function postReviewStream({
  code,
  mode,
  history,
  concise,
  onDelta,
}) {
  const res = await fetch("/api/review/stream", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, mode, history, concise: Boolean(concise) }),
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Review error (${res.status})`);
  }

  if (!res.body) {
    throw new Error("Stream is not supported in this environment.");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    while (true) {
      const sepIndex = buffer.indexOf("\n\n");
      if (sepIndex === -1) break;

      const chunk = buffer.slice(0, sepIndex);
      buffer = buffer.slice(sepIndex + 2);

      let eventName = "message";
      let dataText = "";

      for (const line of chunk.split("\n")) {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        if (line.startsWith("data:")) dataText += line.slice(5).trim();
      }

      if (!dataText) continue;

      let payload = null;
      try {
        payload = JSON.parse(dataText);
      } catch (_e) {
        payload = { delta: dataText };
      }

      if (eventName === "error") {
        throw new Error(payload?.error || "Streaming error.");
      }

      if (payload?.delta) {
        onDelta?.(String(payload.delta));
      }

      if (payload?.done) {
        return;
      }
    }
  }
}
