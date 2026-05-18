import React, { useState } from "react";

export default function ChatInput({ onSend, disabled }) {
  const [value, setValue] = useState("");

  const submit = async () => {
    const v = value.trim();
    if (!v) return;
    setValue("");
    await onSend(v);
  };

  return (
    <div
      style={{
        display: "flex",
        gap: 10,
        marginTop: 12,
      }}
    >
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          }
        }}
        disabled={disabled}
        placeholder="Ask a follow-up question..."
        style={{
          flex: 1,
          padding: "12px 12px",
          borderRadius: 12,
          border: "1px solid var(--border)",
          background: "var(--bg-panel)",
          color: "var(--text-primary)",
          outline: "none",
          fontFamily: "inherit",
          fontSize: 12,
          opacity: disabled ? 0.75 : 1,
        }}
      />
      <button
        type="button"
        onClick={submit}
        disabled={disabled}
        style={{
          width: 110,
          padding: "12px 12px",
          borderRadius: 12,
          border: "1px solid var(--border)",
          background: "rgba(56, 139, 253, 0.12)",
          color: "var(--text-primary)",
          cursor: disabled ? "not-allowed" : "pointer",
          fontFamily: "inherit",
          fontSize: 12,
          letterSpacing: 0.3,
          opacity: disabled ? 0.75 : 1,
        }}
      >
        Send
      </button>
    </div>
  );
}

