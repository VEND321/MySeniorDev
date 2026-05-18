import React from "react";
import ChatInput from "./components/ChatInput.jsx";
import Editor from "./components/Editor.jsx";
import FileWorkspace from "./components/FileWorkspace.jsx";
import ModeSelector from "./components/ModeSelector.jsx";
import ReviewPanel from "./components/ReviewPanel.jsx";
import { useReview } from "./hooks/useReview.js";

export default function App() {
  const {
    code,
    setCode,
    mode,
    setMode,
    concise,
    setConcise,
    reply,
    loading,
    error,
    ollamaRunning,
    ollamaModel,
    runReview,
    sendFollowup,
    canSendFollowup,
  } = useReview();

  return (
    <div style={{ minHeight: "100vh", padding: 22 }}>
      <style>
        {`
          .msd-shell {
            display: flex;
            gap: 16px;
            align-items: stretch;
          }
          .msd-left { width: 45%; min-width: 420px; }
          .msd-right { width: 55%; min-width: 520px; display: flex; flex-direction: column; }
          @media (max-width: 980px) {
            .msd-shell { flex-direction: column; }
            .msd-left, .msd-right { width: 100%; min-width: 0; }
          }
        `}
      </style>

      <div className="msd-shell">
        <div className="msd-left">
          <div
            style={{
              border: "1px solid var(--border)",
              borderRadius: 14,
              background: "var(--bg-secondary)",
              padding: 18,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 6,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: 0.2 }}>
                  MySeniorDev
                </div>
                <span
                  title={
                    ollamaRunning
                      ? `Ollama running${ollamaModel ? ` (${ollamaModel})` : ""}`
                      : "Ollama offline"
                  }
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 999,
                    background: "var(--accent)",
                    boxShadow: ollamaRunning ? "0 0 0 6px var(--accent-glow)" : "none",
                    opacity: ollamaRunning ? 1 : 0.25,
                  }}
                />
              </div>
            </div>

            <div style={{ color: "var(--text-secondary)", fontSize: 12, marginBottom: 14 }}>
              Your senior dev. Always available.
            </div>

            <ModeSelector mode={mode} setMode={setMode} disabled={loading} />

            <div style={{ height: 12 }} />

            <button
              type="button"
              onClick={() => setConcise((v) => !v)}
              disabled={loading}
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: 12,
                border: concise ? "1px solid var(--accent)" : "1px solid var(--border)",
                background: "var(--bg-secondary)",
                color: "var(--text-primary)",
                boxShadow: concise ? "0 0 0 3px var(--accent-glow)" : "none",
                cursor: loading ? "not-allowed" : "pointer",
                fontFamily: "inherit",
                fontSize: 12,
                letterSpacing: 0.3,
                textAlign: "left",
              }}
            >
              {concise ? "Concise mode: ON" : "Concise mode: OFF"}
            </button>

            <div style={{ height: 12 }} />

            <FileWorkspace setCode={setCode} disabled={loading} />

            <div style={{ height: 12 }} />

            <Editor code={code} setCode={setCode} disabled={loading} onRun={runReview} />

            <div style={{ height: 12 }} />

            <button
              type="button"
              onClick={runReview}
              disabled={loading}
              style={{
                width: "100%",
                padding: "12px 14px",
                borderRadius: 12,
                border: "1px solid rgba(56, 139, 253, 0.35)",
                background: "var(--accent)",
                color: "#06101f",
                fontFamily: "inherit",
                fontWeight: 700,
                cursor: loading ? "not-allowed" : "pointer",
                boxShadow: "0 12px 30px rgba(56, 139, 253, 0.18)",
              }}
            >
              {loading ? "Please wait..." : "Run Review →"}
            </button>

            <div style={{ marginTop: 10, fontSize: 11, color: "var(--text-secondary)" }}>
              Runs on your machine · Nothing leaves your computer
            </div>

            {error ? (
              <div
                style={{
                  marginTop: 10,
                  padding: "10px 12px",
                  borderRadius: 12,
                  background: "rgba(248, 81, 73, 0.08)",
                  border: "1px solid rgba(248, 81, 73, 0.18)",
                  color: "var(--text-primary)",
                  fontSize: 12,
                  whiteSpace: "pre-wrap",
                }}
              >
                {error}
              </div>
            ) : null}
          </div>
        </div>

        <div className="msd-right">
          <ReviewPanel reply={reply} loading={loading} />
          <ChatInput onSend={sendFollowup} disabled={!canSendFollowup || loading} />
        </div>
      </div>
    </div>
  );
}
