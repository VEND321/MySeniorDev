import { useCallback, useEffect, useMemo, useState } from "react";
import { getStatus, postReviewStream } from "../utils/api.js";

const MODE_INSTRUCTIONS = {
  security: "Use SECURITY MODE.\n",
  architecture: "Use ARCHITECTURE MODE.\n",
  general: "Use GENERAL MODE.\n",
};

export function useReview() {
  const [code, setCode] = useState("");
  const [mode, setMode] = useState("security");
  const [concise, setConcise] = useState(false);
  const [history, setHistory] = useState([]);
  const [reply, setReply] = useState("");
  const [source, setSource] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [ollamaRunning, setOllamaRunning] = useState(false);
  const [ollamaModel, setOllamaModel] = useState("");

  const refreshStatus = useCallback(async () => {
    if (typeof navigator !== "undefined" && navigator && navigator.onLine === false) {
      setOllamaRunning(false);
      return;
    }
    try {
      const data = await getStatus();
      setOllamaRunning(Boolean(data?.ollamaRunning));
      setOllamaModel(typeof data?.model === "string" ? data.model : "");
    } catch (_e) {
      setOllamaRunning(false);
      setOllamaModel("");
    }
  }, []);

  useEffect(() => {
    refreshStatus();
    const id = setInterval(refreshStatus, 5000);
    return () => clearInterval(id);
  }, [refreshStatus]);

  const runReview = useCallback(async (overrideCode) => {
    setLoading(true);
    setError("");
    setSource(null);

    try {
      const sourceCode =
        typeof overrideCode === "string" ? overrideCode : String(code || "");
      const trimmed = sourceCode.trim();
      if (!trimmed) {
        throw new Error("Paste some code first.");
      }

      const userContent = `${MODE_INSTRUCTIONS[mode]}\n${trimmed}`;
      setReply("");
      let acc = "";
      await postReviewStream({
        code: trimmed,
        mode,
        history,
        concise,
        onDelta: (delta) => {
          acc += delta;
          setReply(acc);
        },
      });

      setSource("ollama");
      setHistory((h) => [
        ...h,
        { role: "user", content: userContent },
        { role: "assistant", content: String(acc || "") },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setLoading(false);
      refreshStatus();
    }
  }, [code, concise, history, mode, refreshStatus]);

  const sendFollowup = useCallback(
    async (question) => {
      setLoading(true);
      setError("");
      setSource(null);

      try {
        const q = String(question || "").trim();
        if (!q) return;

        const snippet = code.trim();
        const combined = `Here is the code:\n\n\`\`\`\n${snippet}\n\`\`\`\n\nFollow-up question:\n${q}`;

        const userContent = `${MODE_INSTRUCTIONS[mode]}\n${combined}`;
        setReply("");
        let acc = "";
        await postReviewStream({
          code: combined,
          mode,
          history,
          concise,
          onDelta: (delta) => {
            acc += delta;
            setReply(acc);
          },
        });

        setSource("ollama");
        setHistory((h) => [
          ...h,
          { role: "user", content: userContent },
          { role: "assistant", content: String(acc || "") },
        ]);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Request failed.");
      } finally {
        setLoading(false);
        refreshStatus();
      }
    },
    [code, concise, history, mode, refreshStatus]
  );

  const canSendFollowup = useMemo(() => Boolean(reply && !loading), [reply, loading]);

  return {
    code,
    setCode,
    mode,
    setMode,
    concise,
    setConcise,
    history,
    reply,
    source,
    loading,
    error,
    ollamaRunning,
    ollamaModel,
    runReview,
    sendFollowup,
    canSendFollowup,
  };
}
