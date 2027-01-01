import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const MAX_REPORTS_PER_BOARD = 100;
const BOARD_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

// Storage: uses Vercel KV / Upstash Redis REST when configured, otherwise
// falls back to a JSON file in the OS temp directory (works in `vercel dev`
// and local testing without extra setup).
function getKvConfig() {
  const url =
    process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token =
    process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ""), token } : null;
}

function getLocalStorePath() {
  return (
    process.env.REPORTS_STORE_PATH ||
    path.join(os.tmpdir(), "trello-downloader-export-reports.json")
  );
}

async function readStoreMap() {
  const kv = getKvConfig();
  if (kv) {
    const res = await fetch(`${kv.url}/get/td_export_reports_v1`, {
      headers: { Authorization: `Bearer ${kv.token}` },
    });
    if (!res.ok) throw new Error(`KV read failed (${res.status})`);
    const data = await res.json();
    if (!data?.result) return {};
    return typeof data.result === "string"
      ? JSON.parse(data.result)
      : data.result;
  }

  try {
    const raw = await readFile(getLocalStorePath(), "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (err) {
    if (err?.code === "ENOENT") return {};
    throw err;
  }
}

async function writeStoreMap(map) {
  const kv = getKvConfig();
  if (kv) {
    const res = await fetch(`${kv.url}/set/td_export_reports_v1`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${kv.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(JSON.stringify(map)),
    });
    if (!res.ok) throw new Error(`KV write failed (${res.status})`);
    return;
  }

  const filePath = getLocalStorePath();
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(map, null, 2), "utf8");
}

async function verifyBoardAccess(boardId, token) {
  const key = process.env.TRELLO_API_KEY;
  if (!key) {
    return { ok: false, status: 500, error: "TRELLO_API_KEY is not configured" };
  }
  if (!token || typeof token !== "string") {
    return { ok: false, status: 401, error: "Missing Trello token" };
  }
  const url = `https://api.trello.com/1/boards/${encodeURIComponent(boardId)}?fields=id,name&key=${encodeURIComponent(key)}&token=${encodeURIComponent(token)}`;
  const res = await fetch(url);
  if (!res.ok) {
    return {
      ok: false,
      status: res.status === 401 || res.status === 403 ? res.status : 403,
      error: "Trello board authorization failed",
    };
  }
  const board = await res.json();
  return { ok: true, board };
}

function sanitizeReport(input, boardId, verifiedBoardName) {
  const nowIso = new Date().toISOString();
  const exportedAt =
    typeof input?.exportedAt === "string" &&
    !Number.isNaN(new Date(input.exportedAt).getTime())
      ? new Date(input.exportedAt).toISOString()
      : nowIso;

  return {
    id:
      typeof input?.id === "string" && input.id.trim()
        ? input.id.trim().slice(0, 80)
        : `exp_${Date.now()}`,
    boardId,
    boardName: String(
      verifiedBoardName || input?.boardName || "Current Board",
    ).slice(0, 120),
    status: "completed",
    fileName: String(input?.fileName || "trello-attachments.zip").slice(0, 200),
    format: String(input?.format || "ZIP").slice(0, 20),
    folderStructure: String(input?.folderStructure || "Flat").slice(0, 60),
    exportedAt,
    durationSeconds: Math.max(0, Number(input?.durationSeconds) || 0),
    exportType: String(input?.exportType || "Full Export").slice(0, 60),
    fileCount: Math.max(0, Number(input?.fileCount) || 0),
    skippedDuplicatesCount: Math.max(
      0,
      Number(input?.skippedDuplicatesCount) || 0,
    ),
    failedCount: Math.max(0, Number(input?.failedCount) || 0),
    totalBytes: Math.max(0, Number(input?.totalBytes) || 0),
    typeBreakdown: Array.isArray(input?.typeBreakdown)
      ? input.typeBreakdown.slice(0, 12).map((t) => ({
          label: String(t?.label || "Other").slice(0, 40),
          count: Math.max(0, Number(t?.count) || 0),
          percent: Math.max(0, Math.min(100, Number(t?.percent) || 0)),
          color: String(t?.color || "#23B5B5").slice(0, 24),
        }))
      : [],
    rootFolder: String(input?.rootFolder || "trello-attachments").slice(0, 200),
    folderPreview: Array.isArray(input?.folderPreview)
      ? input.folderPreview.slice(0, 100).map((f) => ({
          name: String(f?.name || "Root").slice(0, 120),
          fileCount: Math.max(0, Number(f?.fileCount) || 0),
        }))
      : [],
  };
}

export default async function handler(req, res) {
  const boardId =
    typeof req.query?.boardId === "string" ? req.query.boardId.trim() : "";
  const token =
    typeof req.query?.token === "string"
      ? req.query.token
      : req.headers["x-trello-token"];

  if (!boardId || !BOARD_ID_RE.test(boardId)) {
    return res.status(400).json({ error: "Invalid or missing boardId" });
  }

  try {
    const auth = await verifyBoardAccess(boardId, token);
    if (!auth.ok) {
      return res.status(auth.status).json({ error: auth.error });
    }

    if (req.method === "GET") {
      const store = await readStoreMap();
      const reports = Array.isArray(store[boardId]) ? store[boardId] : [];
      reports.sort(
        (a, b) =>
          new Date(b.exportedAt).getTime() - new Date(a.exportedAt).getTime(),
      );
      return res.status(200).json({ reports });
    }

    if (req.method === "POST") {
      const body =
        typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body;
      const report = sanitizeReport(body, boardId, auth.board?.name);

      const store = await readStoreMap();
      const existing = Array.isArray(store[boardId]) ? store[boardId] : [];
      const next = [
        report,
        ...existing.filter((r) => r.id !== report.id),
      ].slice(0, MAX_REPORTS_PER_BOARD);
      store[boardId] = next;
      await writeStoreMap(store);

      return res.status(201).json({ report, reports: next });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Server error" });
  }
}
