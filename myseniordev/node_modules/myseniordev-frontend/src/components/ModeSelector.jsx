import React from "react";

export default function ModeSelector({ mode, setMode, disabled }) {
  const modes = [
    { key: "security", label: "Security" },
    { key: "architecture", label: "Architecture" },
    { key: "general", label: "General" },
  ];

  return (
    <div style={{ display: "flex", gap: 10 }}>
      {modes.map((m) => {
        const active = mode === m.key;
        return (
          <button
            key={m.key}
            type="button"
            onClick={() => setMode(m.key)}
            disabled={disabled}
            style={{
              flex: 1,
              cursor: disabled ? "not-allowed" : "pointer",
              padding: "10px 12px",
              borderRadius: 10,
              border: active ? "1px solid var(--accent)" : "1px solid var(--border)",
              background: "var(--bg-secondary)",
              color: "var(--text-primary)",
              boxShadow: active ? "0 0 0 3px var(--accent-glow)" : "none",
              opacity: disabled ? 0.7 : 1,
              transition: "box-shadow 120ms ease, border-color 120ms ease",
              fontFamily: "inherit",
              fontSize: 12,
              letterSpacing: 0.3,
            }}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

