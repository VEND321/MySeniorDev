import express from "express";
import multer from "multer";
import fetch from "node-fetch";
import unzipper from "unzipper";

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

const MAX_FILES = 400;
const MAX_TOTAL_TEXT_BYTES = 2_000_000;
const MAX_FILE_TEXT_BYTES = 200_000;

function extOf(p) {
  const i = String(p || "").lastIndexOf(".");
  if (i === -1) return "";
  return String(p || "").slice(i + 1).toLowerCase();
}

function isIgnoredPath(p) {
  const norm = String(p || "").replaceAll("\\", "/");
  const ignores = [
    "/node_modules/",
    "/dist/",
    "/build/",
    "/.git/",
    "/.next/",
    "/.turbo/",
    "/.cache/",
  ];
  return ignores.some((s) => norm.includes(s));
}

function isTextLikePath(p) {
  const ext = extOf(p);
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
  return textExts.has(ext);
}

async function readStreamLimited(stream, byteLimit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let truncated = false;

    stream.on("data", (chunk) => {
      if (truncated) return;
      total += chunk.length;
      if (total > byteLimit) {
        truncated = true;
        const allowed = byteLimit - (total - chunk.length);
        if (allowed > 0) chunks.push(chunk.subarray(0, allowed));
        stream.resume();
        stream.removeAllListeners("data");
        stream.removeAllListeners("end");
        stream.removeAllListeners("error");
        resolve({ buffer: Buffer.concat(chunks), truncated: true });
        return;
      }
      chunks.push(chunk);
    });
    stream.on("end", () => resolve({ buffer: Buffer.concat(chunks), truncated: false }));
    stream.on("error", (e) => reject(e));
  });
}

async function extractZipBuffer(zipBuffer) {
  const directory = await unzipper.Open.buffer(zipBuffer);
  const out = [];

  let totalText = 0;
  let truncated = false;

  for (const entry of directory.files) {
    if (out.length >= MAX_FILES) {
      truncated = true;
      break;
    }

    if (entry.type !== "File") continue;
    const p = String(entry.path || "");
    if (!p) continue;
    if (isIgnoredPath(p)) continue;
    if (!isTextLikePath(p)) continue;

    const available = Math.max(0, Math.min(MAX_FILE_TEXT_BYTES, MAX_TOTAL_TEXT_BYTES - totalText));
    if (available === 0) {
      truncated = true;
      break;
    }

    const s = entry.stream();
    const { buffer, truncated: fileTruncated } = await readStreamLimited(s, available);
    totalText += buffer.length;
    if (fileTruncated) truncated = true;

    out.push({
      path: p,
      size: entry.uncompressedSize ?? buffer.length,
      content: buffer.toString("utf8"),
      contentTruncated: fileTruncated,
    });
  }

  return { files: out, truncated, totalTextBytes: totalText };
}

function parseGitHubRepoUrl(repoUrl) {
  const u = new URL(repoUrl);
  if (u.hostname !== "github.com") {
    throw new Error("Only github.com URLs are supported.");
  }
  const parts = u.pathname.split("/").filter(Boolean);
  if (parts.length < 2) {
    throw new Error("Repo URL must look like: https://github.com/<owner>/<repo>");
  }
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, "");
  return { owner, repo };
}

async function getDefaultBranch({ owner, repo }) {
  const token = process.env.GITHUB_TOKEN;
  const headers = {
    "User-Agent": "myseniordev",
    Accept: "application/vnd.github+json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const r = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    throw new Error(`GitHub repo lookup failed (${r.status}): ${t || r.statusText}`);
  }
  const data = await r.json();
  const branch = data?.default_branch;
  if (!branch) throw new Error("Could not determine default branch for this repo.");
  return String(branch);
}

router.post("/zip", upload.single("file"), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: "file is required." });
    if (!/zip/i.test(file.mimetype) && !/\.zip$/i.test(file.originalname)) {
      return res.status(400).json({ error: "Only .zip is supported for project imports." });
    }

    const result = await extractZipBuffer(file.buffer);
    return res.json({ source: "zip", ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Import failed.";
    return res.status(500).json({ error: msg });
  }
});

router.post("/github", async (req, res) => {
  try {
    const { repoUrl } = req.body ?? {};
    if (typeof repoUrl !== "string" || !repoUrl.trim()) {
      return res.status(400).json({ error: "repoUrl is required." });
    }

    const { owner, repo } = parseGitHubRepoUrl(repoUrl.trim());
    const branch = await getDefaultBranch({ owner, repo });
    const zipUrl = `https://codeload.github.com/${owner}/${repo}/zip/refs/heads/${encodeURIComponent(
      branch,
    )}`;

    const r = await fetch(zipUrl);
    if (!r.ok) {
      const t = await r.text().catch(() => "");
      throw new Error(`GitHub zip download failed (${r.status}): ${t || r.statusText}`);
    }

    const buf = Buffer.from(await r.arrayBuffer());
    const result = await extractZipBuffer(buf);
    return res.json({ source: "github", owner, repo, branch, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Import failed.";
    return res.status(500).json({ error: msg });
  }
});

export default router;

