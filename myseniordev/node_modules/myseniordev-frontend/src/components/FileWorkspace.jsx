import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "";
  const units = ["B", "KB", "MB", "GB"];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  const fixed = i === 0 ? 0 : 1;
  return `${n.toFixed(fixed)} ${units[i]}`;
}

function extOf(name) {
  const i = String(name || "").lastIndexOf(".");
  if (i === -1) return "";
  return String(name || "").slice(i + 1).toLowerCase();
}

function classify(file) {
  const type = String(file?.type || "").toLowerCase();
  const ext = extOf(file?.name || "");

  if (type.startsWith("image/")) return { kind: "image", label: "Image" };
  if (type === "application/pdf" || ext === "pdf") return { kind: "pdf", label: "PDF" };

  const textExts = new Set([
    "txt",
    "md",
    "json",
    "js",
    "jsx",
    "ts",
    "tsx",
    "css",
    "html",
    "yml",
    "yaml",
    "env",
    "py",
    "go",
    "rs",
    "java",
    "rb",
    "php",
    "c",
    "cpp",
    "h",
    "sh",
    "toml",
    "ini",
    "sql",
    "xml",
  ]);
  if (type.startsWith("text/") || textExts.has(ext)) return { kind: "text", label: "Text" };

  const docExts = new Set(["doc", "docx", "ppt", "pptx", "xls", "xlsx"]);
  if (docExts.has(ext))
    return { kind: "doc", label: "Doc" };

  if (type === "application/zip" || ext === "zip")
    return { kind: "zip", label: "Zip" };

  return { kind: "binary", label: "File" };
}

function fileKey(file) {
  return `${file.name}::${file.size}::${file.lastModified}`;
}

async function readTextWithProgress(file, onProgress) {
  const chunkSize = 256 * 1024;
  const total = file.size;
  let offset = 0;
  let out = "";

  while (offset < total) {
    const slice = file.slice(offset, Math.min(total, offset + chunkSize));
    const chunk = await slice.text();
    out += chunk;
    offset += chunkSize;
    onProgress?.(Math.min(1, offset / total));
    await new Promise((r) => setTimeout(r, 0));
  }

  return out;
}

const MAX_TEXT_BYTES = 2_000_000;
const MAX_FILE_BYTES = 50_000_000;

export default function FileWorkspace({ setCode, disabled }) {
  const inputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [errors, setErrors] = useState([]);
  const [autoSelectKey, setAutoSelectKey] = useState("");

  const activeItem = useMemo(
    () => items.find((i) => i.id === activeId) || null,
    [items, activeId],
  );

  const addError = (msg) => {
    setErrors((e) => [...e, { id: `${Date.now()}-${Math.random()}`, msg }]);
  };

  const addFiles = async (files) => {
    const list = Array.from(files || []).filter(Boolean);
    if (!list.length) return;

    setErrors([]);

    let firstAddedKey = "";
    const firstTextCandidate = list.find((f) => {
      if (!f) return false;
      if (f.size > MAX_FILE_BYTES) return false;
      const meta = classify(f);
      return meta.kind === "text" && f.size <= MAX_TEXT_BYTES;
    });

    setItems((prev) => {
      const existing = new Set(prev.map((p) => p.key));
      const next = [...prev];
      for (const f of list) {
        const k = fileKey(f);
        if (existing.has(k)) {
          addError(`Duplicate skipped: ${f.name}`);
          continue;
        }
        if (f.size > MAX_FILE_BYTES) {
          addError(`File too large skipped: ${f.name} (${formatBytes(f.size)})`);
          continue;
        }
        const meta = classify(f);
        next.push({
          id: `${Date.now()}-${Math.random()}`,
          key: k,
          file: f,
          name: f.name,
          size: f.size,
          type: f.type,
          lastModified: f.lastModified,
          kind: meta.kind,
          kindLabel: meta.label,
          progress: 0,
          status: "ready",
          objectUrl: null,
          text: null,
          previewText: null,
        });
        if (!firstAddedKey) firstAddedKey = k;
      }
      return next;
    });

    if (firstAddedKey) setAutoSelectKey(firstAddedKey);
    if (firstTextCandidate) {
      try {
        const text = await readTextWithProgress(firstTextCandidate);
        setCode(text);
      } catch (_e) {}
    }
  };

  const ensureLoaded = useCallback(
    async (id) => {
      const current = items.find((i) => i.id === id);
      if (!current) return;
      if (current.status === "loading" || current.status === "ready-loaded") return;

      if (current.kind === "image" || current.kind === "pdf") {
        const url = URL.createObjectURL(current.file);
        setItems((prev) =>
          prev.map((i) =>
            i.id === id
              ? { ...i, objectUrl: url, status: "ready-loaded", progress: 1 }
              : i,
          ),
        );
        return;
      }

      if (current.kind === "text") {
        if (current.size > MAX_TEXT_BYTES) {
          setItems((prev) =>
            prev.map((i) =>
              i.id === id
                ? {
                    ...i,
                    status: "ready-loaded",
                    progress: 1,
                    previewText: `File is large (${formatBytes(i.size)}). Preview disabled for performance.`,
                  }
                : i,
            ),
          );
          return;
        }

        setItems((prev) =>
          prev.map((i) =>
            i.id === id ? { ...i, status: "loading", progress: 0 } : i,
          ),
        );

        try {
          const full = await readTextWithProgress(current.file, (p) => {
            setItems((prev) =>
              prev.map((i) => (i.id === id ? { ...i, progress: p } : i)),
            );
          });

          const preview =
            full.length > 20_000 ? `${full.slice(0, 20_000)}\n\n…(truncated)` : full;

          setItems((prev) =>
            prev.map((i) =>
              i.id === id
                ? {
                    ...i,
                    status: "ready-loaded",
                    progress: 1,
                    text: full,
                    previewText: preview,
                  }
                : i,
            ),
          );
        } catch (e) {
          const msg = e instanceof Error ? e.message : "Failed to read file.";
          setItems((prev) =>
            prev.map((i) =>
              i.id === id ? { ...i, status: "error", progress: 0 } : i,
            ),
          );
          addError(`${current.name}: ${msg}`);
        }
        return;
      }

      setItems((prev) =>
        prev.map((i) =>
          i.id === id
            ? {
                ...i,
                status: "ready-loaded",
                progress: 1,
                previewText: "No in-browser preview for this file type yet.",
              }
            : i,
        ),
      );
    },
    [items],
  );

  useEffect(() => {
    if (!activeId) return;
    ensureLoaded(activeId);
  }, [activeId, ensureLoaded]);

  useEffect(() => {
    if (!autoSelectKey) return;
    const match = items.find((i) => i.key === autoSelectKey);
    if (!match) return;
    setActiveId(match.id);
    setAutoSelectKey("");
  }, [autoSelectKey, items]);

  useEffect(() => {
    if (!activeItem) return;
    if (activeItem.kind !== "text") return;
    if (activeItem.status !== "ready-loaded") return;
    if (!activeItem.text) return;
    setCode(activeItem.text);
  }, [activeItem, setCode]);

  useEffect(() => {
    return () => {
      for (const it of items) {
        if (it.objectUrl) URL.revokeObjectURL(it.objectUrl);
      }
    };
  }, [items]);

  const onDrop = async (e) => {
    e.preventDefault();
    if (disabled) return;
    await addFiles(e.dataTransfer.files);
  };

  const onPaste = async (e) => {
    if (disabled) return;
    const dt = e.clipboardData;
    if (!dt) return;

    const fileList = Array.from(dt.files || []);
    if (fileList.length) {
      e.preventDefault();
      await addFiles(fileList);
      return;
    }

    const text = dt.getData("text/plain");
    if (text && text.trim()) {
      e.preventDefault();
      const blob = new Blob([text], { type: "text/plain" });
      const f = new File([blob], `clipboard-${Date.now()}.txt`, {
        type: "text/plain",
        lastModified: Date.now(),
      });
      await addFiles([f]);
    }
  };

  const removeFile = (id) => {
    setItems((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.objectUrl) URL.revokeObjectURL(target.objectUrl);
      const next = prev.filter((p) => p.id !== id);
      return next;
    });
    if (activeId === id) setActiveId(null);
  };

  const openPicker = () => {
    if (disabled) return;
    inputRef.current?.click();
  };

  const accepted = useMemo(
    () =>
      [
        "image/*",
        "application/pdf",
        "text/*",
        ".md",
        ".json",
        ".js",
        ".jsx",
        ".ts",
        ".tsx",
        ".css",
        ".html",
        ".yml",
        ".yaml",
        ".env",
        ".py",
        ".go",
        ".rs",
        ".java",
        ".rb",
        ".php",
        ".c",
        ".cpp",
        ".h",
        ".sh",
        ".toml",
        ".ini",
        ".sql",
        ".xml",
        ".doc",
        ".docx",
        ".ppt",
        ".pptx",
        ".xls",
        ".xlsx",
        ".zip",
      ].join(","),
    [],
  );

  return (
    <div
      tabIndex={0}
      onPaste={onPaste}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      style={{
        border: "1px solid var(--border)",
        borderRadius: 14,
        background: "var(--bg-secondary)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          padding: 12,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid var(--border)",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text-primary)" }}>
            Files
          </div>
          <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
            Drop, click to upload, or paste
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <button
            type="button"
            onClick={openPicker}
            disabled={disabled}
            style={{
              padding: "10px 12px",
              borderRadius: 12,
              border: "1px solid var(--border)",
              background: "var(--bg-panel)",
              color: "var(--text-primary)",
              cursor: disabled ? "not-allowed" : "pointer",
              fontFamily: "inherit",
              fontSize: 12,
            }}
          >
            Upload
          </button>
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept={accepted}
          onChange={async (e) => {
            const files = e.target.files;
            await addFiles(files);
            e.target.value = "";
          }}
          style={{ display: "none" }}
        />
      </div>

      {errors.length ? (
        <div
          style={{
            padding: "10px 12px",
            borderBottom: "1px solid var(--border)",
            background: "rgba(248, 81, 73, 0.08)",
            color: "var(--text-primary)",
            fontSize: 12,
            whiteSpace: "pre-wrap",
          }}
        >
          {errors.map((e) => (
            <div key={e.id}>{e.msg}</div>
          ))}
        </div>
      ) : null}

      <div style={{ display: "flex", height: 280 }}>
        <div
          style={{
            width: 260,
            borderRight: "1px solid var(--border)",
            background: "rgba(15, 23, 36, 0.35)",
            overflow: "auto",
          }}
        >
          {items.length ? (
            items.map((it) => {
              const active = it.id === activeId;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => setActiveId(it.id)}
                  disabled={disabled}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "10px 10px",
                    border: "none",
                    borderBottom: "1px solid rgba(56, 139, 253, 0.08)",
                    background: active ? "rgba(56, 139, 253, 0.10)" : "transparent",
                    color: "var(--text-primary)",
                    cursor: disabled ? "not-allowed" : "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {it.name}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                        {it.kindLabel} · {formatBytes(it.size)}
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(it.id);
                        }}
                        disabled={disabled}
                        style={{
                          border: "1px solid var(--border)",
                          background: "transparent",
                          color: "var(--text-secondary)",
                          borderRadius: 10,
                          padding: "4px 8px",
                          fontFamily: "inherit",
                          fontSize: 11,
                          cursor: disabled ? "not-allowed" : "pointer",
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  {it.status === "loading" ? (
                    <div
                      style={{
                        marginTop: 8,
                        height: 6,
                        borderRadius: 999,
                        background: "rgba(56, 139, 253, 0.12)",
                        overflow: "hidden",
                        border: "1px solid rgba(56, 139, 253, 0.18)",
                      }}
                    >
                      <div
                        style={{
                          height: "100%",
                          width: `${Math.round(it.progress * 100)}%`,
                          background: "var(--accent)",
                        }}
                      />
                    </div>
                  ) : null}
                </button>
              );
            })
          ) : (
            <div style={{ padding: 14, color: "var(--text-secondary)", fontSize: 12 }}>
              Drop files here
            </div>
          )}
        </div>

        <div style={{ flex: 1, overflow: "auto", padding: 12, background: "var(--bg-panel)" }}>
          {!activeItem ? (
            <div style={{ color: "var(--text-secondary)", fontSize: 12 }}>
              Select a file to preview.
            </div>
          ) : activeItem.kind === "image" && activeItem.objectUrl ? (
            <img
              src={activeItem.objectUrl}
              alt={activeItem.name}
              style={{ maxWidth: "100%", borderRadius: 12, border: "1px solid var(--border)" }}
            />
          ) : activeItem.kind === "pdf" && activeItem.objectUrl ? (
            <iframe
              title={activeItem.name}
              src={activeItem.objectUrl}
              style={{
                width: "100%",
                height: 250,
                border: "1px solid var(--border)",
                borderRadius: 12,
                background: "var(--bg-secondary)",
              }}
            />
          ) : (
            <pre
              style={{
                margin: 0,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontSize: 12,
                lineHeight: "18px",
                color: "var(--text-primary)",
              }}
            >
              {activeItem.previewText || "Loading preview..."}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
