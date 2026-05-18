import React, { useMemo, useRef } from "react";

export default function Editor({ code, setCode, disabled, onRun }) {
  const gutterRef = useRef(null);
  const textareaRef = useRef(null);

  const lineNumbers = useMemo(() => {
    const lines = Math.max(1, String(code || "").split("\n").length);
    let out = "";
    for (let i = 1; i <= lines; i += 1) out += `${i}\n`;
    return out;
  }, [code]);

  const onScroll = (e) => {
    if (!gutterRef.current) return;
    gutterRef.current.scrollTop = e.currentTarget.scrollTop;
  };

  const onDrop = async (e) => {
    e.preventDefault();
    if (disabled) return;

    const files = Array.from(e.dataTransfer.files || []).filter(Boolean);
    if (!files.length) return;

    const parts = [];
    for (const file of files) {
      const text = await file.text();
      if (files.length === 1) {
        parts.push(text);
      } else {
        parts.push(`--- ${file.name} ---\n${text}`);
      }
    }

    const combined = parts.join("\n\n");
    setCode(combined);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
    if (typeof onRun === "function") {
      await onRun(combined);
    }
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      style={{
        display: "flex",
        width: "100%",
        height: 420,
        border: "1px solid var(--border)",
        borderRadius: 14,
        background: "var(--bg-panel)",
        overflow: "hidden",
      }}
    >
      <pre
        ref={gutterRef}
        aria-hidden="true"
        style={{
          margin: 0,
          padding: "14px 10px 14px 14px",
          width: 52,
          color: "rgba(125, 133, 144, 0.9)",
          borderRight: "1px solid var(--border)",
          background: "rgba(15, 23, 36, 0.6)",
          fontSize: 12,
          lineHeight: "18px",
          overflow: "hidden",
          userSelect: "none",
        }}
      >
        {lineNumbers}
      </pre>
      <textarea
        ref={textareaRef}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        onScroll={onScroll}
        disabled={disabled}
        placeholder={
          "Paste or drop file(s) — route, config,\n.env, component. Runs locally."
        }
        spellCheck={false}
        style={{
          flex: 1,
          resize: "none",
          border: "none",
          outline: "none",
          padding: 14,
          background: "transparent",
          color: "var(--text-primary)",
          fontSize: 12,
          lineHeight: "18px",
          fontFamily: "inherit",
          opacity: disabled ? 0.75 : 1,
        }}
      />
    </div>
  );
}
