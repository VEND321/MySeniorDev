import React, { useEffect, useMemo, useRef } from "react";

function parseReview(text) {
  const lines = String(text || "").split("\n");
  const items = [];

  let inCode = false;
  let codeLines = [];
  let section = null;

  const pushSection = () => {
    if (section && section.lines.length) items.push(section);
    section = null;
  };

  const startSection = (level) => {
    pushSection();
    section = { kind: "section", level, lines: [] };
  };

  const pushCode = () => {
    if (!codeLines.length) return;
    pushSection();
    items.push({ kind: "code", code: codeLines.join("\n") });
    codeLines = [];
  };

  for (const raw of lines) {
    const line = raw ?? "";

    if (line.trim().startsWith("```")) {
      if (inCode) {
        inCode = false;
        pushCode();
      } else {
        inCode = true;
        codeLines = [];
      }
      continue;
    }

    if (inCode) {
      codeLines.push(line);
      continue;
    }

    const trimmed = line.trimStart();
    if (trimmed.startsWith("🔴")) startSection("red");
    else if (trimmed.startsWith("🟡")) startSection("yellow");
    else if (trimmed.startsWith("🟢")) startSection("green");
    else if (!section) section = { kind: "section", level: "neutral", lines: [] };

    section.lines.push(line);
  }

  if (inCode) pushCode();
  pushSection();
  return items;
}

function lineWithLabel(line) {
  const labels = ["WHY:", "FIX:", "WHY IT MATTERS:", "HOW TO FIX IT:", "Top 3 things to fix first:"];
  const found = labels.find((l) => line.startsWith(l));
  if (!found) return null;
  return { label: found, rest: line.slice(found.length).trimStart() };
}

export default function ReviewPanel({ reply, loading }) {
  const topRef = useRef(null);

  const items = useMemo(() => parseReview(reply), [reply]);

  useEffect(() => {
    if (!reply) return;
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [reply]);

  if (!reply) {
    return (
      <div
        style={{
          height: "100%",
          minHeight: 560,
          border: "1px solid var(--border)",
          borderRadius: 14,
          background: "var(--bg-secondary)",
          padding: 22,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
        }}
      >
        <div>
          <div style={{ fontSize: 20, opacity: 0.35, marginBottom: 6 }}>
            {loading ? "Please wait..." : "Waiting for code..."}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
            {loading ? "Running your review" : "Paste your code and run a review"}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        height: "100%",
        minHeight: 560,
        border: "1px solid var(--border)",
        borderRadius: 14,
        background: "var(--bg-secondary)",
        overflow: "auto",
      }}
    >
      <div ref={topRef} />
      {loading ? (
        <div
          style={{
            padding: "10px 18px",
            borderBottom: "1px solid var(--border)",
            color: "var(--text-secondary)",
            fontSize: 12,
          }}
        >
          Please wait...
        </div>
      ) : null}
      <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 12 }}>
        {items.map((it, idx) => {
          if (it.kind === "code") {
            return (
              <pre
                key={`code-${idx}`}
                style={{
                  margin: 0,
                  padding: 14,
                  borderRadius: 12,
                  background: "rgba(8, 13, 20, 0.7)",
                  border: "1px solid var(--border)",
                  overflowX: "auto",
                  fontSize: 12,
                  lineHeight: "18px",
                  color: "var(--text-primary)",
                }}
              >
                <code>{it.code}</code>
              </pre>
            );
          }

          const borderColor =
            it.level === "red"
              ? "var(--red)"
              : it.level === "yellow"
                ? "var(--yellow)"
                : it.level === "green"
                  ? "var(--green)"
                  : "rgba(56, 139, 253, 0.25)";

          return (
            <div
              key={`sec-${idx}`}
              style={{
                borderLeft: `3px solid ${borderColor}`,
                padding: "10px 12px",
                borderRadius: 12,
                background: "var(--bg-panel)",
                border: "1px solid var(--border)",
              }}
            >
              {it.lines.map((line, li) => {
                const label = lineWithLabel(line.trim());
                if (label) {
                  return (
                    <div
                      key={`l-${li}`}
                      style={{
                        fontSize: 12,
                        lineHeight: "18px",
                        whiteSpace: "pre-wrap",
                        marginBottom: 6,
                      }}
                    >
                      <span style={{ color: "var(--text-primary)", fontWeight: 600 }}>
                        {label.label}
                      </span>{" "}
                      <span style={{ color: "var(--text-secondary)" }}>{label.rest}</span>
                    </div>
                  );
                }

                return (
                  <div
                    key={`l-${li}`}
                    style={{
                      fontSize: 12,
                      lineHeight: "18px",
                      whiteSpace: "pre-wrap",
                      color: "var(--text-secondary)",
                      marginBottom: 6,
                    }}
                  >
                    {line}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
