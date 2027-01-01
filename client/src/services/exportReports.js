// ─── Backend-ready Export Report service & mock seed ─────────────────────────
// When the backend is ready, replace `createSeedReports` with API calls:
//   GET  /api/boards/:boardId/reports              -> list reports for this board
//   POST /api/boards/:boardId/reports              -> persist a new export report
//   GET  /api/boards/:boardId/reports/:id/download -> re-download archived ZIP

const DONUT_COLORS = [
  "#23B5B5", // Images / primary teal
  "#f87171", // PDFs / coral red
  "#38bdf8", // Documents / sky blue
  "#fbbf24", // Others / amber
  "#c084fc", // Videos / purple
  "#4ade80", // Spreadsheets / green
];

const REPORTS_LS_KEY = "td_export_reports_v1";

function readReportsMap() {
  try {
    const raw = window.localStorage.getItem(REPORTS_LS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeReportsMap(map) {
  try {
    window.localStorage.setItem(REPORTS_LS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadBoardReports(boardId, token) {
  const key = boardId || "local";
  if (boardId && token) {
    try {
      const res = await fetch(
        `/api/reports?boardId=${encodeURIComponent(boardId)}`,
        {
          headers: { "x-trello-token": token },
        },
      );
      if (res.ok) {
        const data = await res.json();
        const serverReports = Array.isArray(data?.reports) ? data.reports : [];
        const map = readReportsMap();
        map[key] = serverReports;
        writeReportsMap(map);
        return serverReports;
      }
    } catch {
      // Fallback to local cache when /api/reports is unreachable (e.g. plain vite dev)
    }
  }
  const saved = readReportsMap()[key];
  return Array.isArray(saved) ? saved : [];
}

export async function saveBoardReport(boardId, token, report) {
  const key = boardId || "local";
  const map = readReportsMap();
  const existing = Array.isArray(map[key]) ? map[key] : [];
  const localNext = [
    report,
    ...existing.filter((r) => r.id !== report.id),
  ].slice(0, 100);
  map[key] = localNext;
  writeReportsMap(map);

  if (boardId && token) {
    try {
      const res = await fetch(
        `/api/reports?boardId=${encodeURIComponent(boardId)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-trello-token": token,
          },
          body: JSON.stringify(report),
        },
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.reports)) {
          const updatedMap = readReportsMap();
          updatedMap[key] = data.reports;
          writeReportsMap(updatedMap);
          return data.reports;
        }
      }
    } catch {
      // Local cache already saved above
    }
  }

  return localNext;
}

export function nowMs() {
  return Date.now();
}

export function formatReportDate(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString || "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return "—";
  if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem ? `${mins}m ${rem}s` : `${mins}m`;
}

export function formatBytesShort(bytes) {
  if (!bytes) return "0 KB";
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function csvCell(value) {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function downloadReportCsv(report) {
  const rows = [
    ["Field", "Value"],
    ["Report ID", report.id],
    ["Board", report.boardName],
    ["Status", report.status],
    ["File Name", report.fileName],
    ["Format", report.format],
    ["Folder Structure", report.folderStructure],
    ["Exported On", formatReportDate(report.exportedAt)],
    ["Time Taken", formatDuration(report.durationSeconds)],
    ["Export Type", report.exportType],
    ["Total Files", report.fileCount],
    ["Duplicates Skipped", report.skippedDuplicatesCount || 0],
    ["Failed / Skipped External", report.failedCount || 0],
    ["Total Size (bytes)", report.totalBytes],
    [],
    ["Type Breakdown", "Count", "Percentage"],
    ...report.typeBreakdown.map((t) => [t.label, t.count, `${t.percent}%`]),
    [],
    ["Folder", "File Count"],
    ...report.folderPreview.map((f) => [f.name, f.fileCount]),
  ];

  const csv = rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(report.fileName || "export-report").replace(/\.[^.]+$/, "")}-report.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Builds a structured ExportReport object from a live download run in Home,
 * ready to be displayed immediately and POSTed to a future backend.
 */
export function buildExportReportFromRun({
  boardId,
  boardName,
  items,
  format,
  fileName,
  folderStructure,
  durationSeconds,
  isFiltered,
  getCategory,
  skippedDuplicatesCount = 0,
  failedCount = 0,
}) {
  const totalCount = items.length;
  const totalBytes = items.reduce((sum, a) => sum + (a.bytes || 0), 0);

  const counts = {};
  for (const item of items) {
    const cat = getCategory(item.mimeType);
    counts[cat] = (counts[cat] || 0) + 1;
  }

  const sortedCats = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const typeBreakdown = sortedCats.map(([label, count], idx) => ({
    label,
    count,
    percent: totalCount ? Math.round((count / totalCount) * 100) : 0,
    color: DONUT_COLORS[idx % DONUT_COLORS.length],
  }));

  const folderMap = new Map();
  for (const item of items) {
    const key = item.listName || item.cardName || "Root";
    folderMap.set(key, (folderMap.get(key) || 0) + 1);
  }
  const folderPreview = Array.from(folderMap.entries()).map(
    ([name, fileCount]) => ({ name, fileCount }),
  );

  return {
    id: `exp_${Date.now()}`,
    boardId: boardId || "local",
    boardName: boardName || "Current Board",
    status: "completed",
    fileName,
    format,
    folderStructure,
    exportedAt: new Date().toISOString(),
    durationSeconds: Math.max(1, durationSeconds || 1),
    exportType: isFiltered ? "Filtered Export" : "Full Export",
    fileCount: totalCount,
    skippedDuplicatesCount,
    failedCount,
    totalBytes,
    typeBreakdown,
    rootFolder: fileName.replace(/\.[^.]+$/, ""),
    folderPreview,
    isLiveSession: true,
  };
}
