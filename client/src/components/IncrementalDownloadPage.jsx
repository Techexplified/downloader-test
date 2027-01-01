import { useMemo, useState } from "react";
import {
  formatBytesShort,
  formatReportDate,
} from "../services/exportReports.js";

const CATEGORY_COLORS = {
  Images: "#38bdf8",
  PDFs: "#f87171",
  Documents: "#94a3b8",
  Videos: "#c084fc",
  "ZIP files": "#fbbf24",
  Spreadsheets: "#4ade80",
  "Design files": "#f472b6",
};

export default function IncrementalDownloadPage({
  boardName,
  items,
  incrementalState,
  isMockData,
  getCategory,
  downloading,
  progress,
  error,
  onDownloadIncremental,
  onResetBaseline,
  onBackToHome,
}) {
  const [search, setSearch] = useState("");
  const [excludedIds, setExcludedIds] = useState([]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (att) =>
        (att.name || "").toLowerCase().includes(q) ||
        (att.listName || "").toLowerCase().includes(q) ||
        (att.cardName || "").toLowerCase().includes(q),
    );
  }, [items, search]);

  const selectedItems = useMemo(
    () => filteredItems.filter((att) => !excludedIds.includes(att.id)),
    [filteredItems, excludedIds],
  );

  const totalBytes = useMemo(
    () => selectedItems.reduce((sum, a) => sum + (a.bytes || 0), 0),
    [selectedItems],
  );

  const allSelected =
    filteredItems.length > 0 && selectedItems.length === filteredItems.length;

  const toggleOne = (id) => {
    setExcludedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleAll = () => {
    if (allSelected) {
      setExcludedIds((prev) => [
        ...prev,
        ...filteredItems.filter((a) => !prev.includes(a.id)).map((a) => a.id),
      ]);
    } else {
      const visibleSet = new Set(filteredItems.map((a) => a.id));
      setExcludedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    }
  };

  const hasPriorExport = Boolean(
    incrementalState?.lastExportedAt ||
      incrementalState?.exportedIds?.length > 0,
  );

  return (
    <div style={idS.container}>
      <div className="dl-scroll" style={idS.pageBody}>
        {/* ── Header ── */}
        <div style={idS.headerRow}>
          <div style={idS.headerLeft}>
            <div style={idS.headerIcon}>
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#23B5B5"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
            </div>
            <div>
              <h1 style={idS.headerTitle}>Incremental Download</h1>
              <p style={idS.headerSub}>
                Only new or unexported attachments added since your last export.
              </p>
            </div>
          </div>

          <div style={idS.boardBadge} title={boardName}>
            <span style={idS.boardBadgeDot} />
            <span>{boardName}</span>
          </div>
        </div>

        {/* ── Subtle Notice ── */}
        <div style={idS.noticeBanner}>
          <span>
            {hasPriorExport
              ? `Download all files added after your last export (${formatReportDate(incrementalState.lastExportedAt)}).`
              : "Download all files added after your last export. No previous export recorded yet — showing all unexported files."}
            {isMockData ? " (Sample preview data)" : ""}
          </span>
          {hasPriorExport && (
            <button
              type="button"
              className="dl-ghost"
              style={idS.resetLink}
              onClick={onResetBaseline}
              title="Reset export tracking so all files appear as new"
            >
              Reset
            </button>
          )}
        </div>

        {/* ── Compact Stats ── */}
        <div style={idS.statsGrid}>
          <div style={idS.statCard}>
            <div style={idS.statLabel}>New Files</div>
            <div style={{ ...idS.statValue, color: "#2dd4bf" }}>
              {selectedItems.length}
            </div>
            <div style={idS.statSub}>of {items.length} unexported</div>
          </div>
          <div style={idS.statCard}>
            <div style={idS.statLabel}>Total Size</div>
            <div style={{ ...idS.statValue, color: "#38bdf8" }}>
              {formatBytesShort(totalBytes)}
            </div>
            <div style={idS.statSub}>Ready to archive</div>
          </div>
          <div style={idS.statCard}>
            <div style={idS.statLabel}>Last Export</div>
            <div style={idS.statDateValue}>
              {incrementalState?.lastExportedAt
                ? formatReportDate(incrementalState.lastExportedAt)
                : "Never"}
            </div>
            <div style={idS.statSub}>
              {incrementalState?.lastExportFileName || "No prior run"}
            </div>
          </div>
        </div>

        {error && <div style={idS.errorBox}>⚠ {error}</div>}

        {/* ── Empty State ── */}
        {items.length === 0 ? (
          <div style={idS.emptyState}>
            <div style={idS.emptyIcon}>✓</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#f1f5f9" }}>
              You&apos;re all caught up!
            </div>
            <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 4 }}>
              No new attachments have been added since your last export.
            </div>
          </div>
        ) : (
          <>
            {/* ── Search & Select All Toolbar ── */}
            <div style={idS.toolbar}>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter new files by name, list, or card..."
                style={idS.searchInput}
                aria-label="Filter incremental attachments"
              />
              <label style={idS.selectAllLabel}>
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  style={{ accentColor: "#23B5B5", margin: 0 }}
                />
                <span>Select all ({selectedItems.length})</span>
              </label>
            </div>

            {/* ── File List ── */}
            {filteredItems.length === 0 ? (
              <div style={idS.noMatches}>
                No new files match your search query.
              </div>
            ) : (
              <div style={idS.listWrap}>
                {filteredItems.map((att) => {
                  const checked = !excludedIds.includes(att.id);
                  const category = getCategory
                    ? getCategory(att.mimeType)
                    : "Documents";
                  const catColor = CATEGORY_COLORS[category] || "#94a3b8";

                  return (
                    <label
                      key={att.id}
                      className="dl-row"
                      style={{
                        ...idS.fileRow,
                        opacity: checked ? 1 : 0.45,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOne(att.id)}
                        style={{
                          accentColor: "#23B5B5",
                          margin: 0,
                          flexShrink: 0,
                        }}
                      />
                      <span
                        style={{
                          ...idS.catBar,
                          background: catColor,
                        }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={idS.fileName} title={att.name || att.id}>
                          {att.name || att.id}
                        </div>
                        <div style={idS.fileMeta}>
                          <span style={idS.listBadge}>{att.listName}</span>
                          <span style={idS.cardName} title={att.cardName}>
                            {att.cardName}
                          </span>
                          {att.date && (
                            <span style={idS.fileDate}>
                              · {formatReportDate(att.date)}
                            </span>
                          )}
                        </div>
                      </div>
                      <span style={idS.fileSize}>
                        {formatBytesShort(att.bytes)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* ── Progress ── */}
        {downloading && (
          <div style={{ marginTop: 12 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginBottom: 5,
              }}
            >
              <span style={{ fontSize: 11, color: "#64748b" }}>
                Packaging new files…
              </span>
              <span
                style={{ fontSize: 11, color: "#23B5B5", fontWeight: 700 }}
              >
                {progress}%
              </span>
            </div>
            <div style={idS.progressWrap}>
              <div style={{ ...idS.progressBar, width: `${progress}%` }} />
            </div>
          </div>
        )}
      </div>

      {/* ── Pinned Footer ── */}
      <div style={idS.footer}>
        <button
          type="button"
          className="dl-ghost"
          style={idS.backBtn}
          onClick={onBackToHome}
        >
          ← Back to Home
        </button>
        <button
          type="button"
          className="dl-btn"
          style={{
            ...idS.downloadBtn,
            opacity: downloading || selectedItems.length === 0 ? 0.5 : 1,
            cursor:
              downloading || selectedItems.length === 0
                ? "not-allowed"
                : "pointer",
          }}
          disabled={downloading || selectedItems.length === 0}
          onClick={() => onDownloadIncremental?.(selectedItems)}
        >
          {downloading
            ? `Downloading… ${progress}%`
            : `⬇ Download New Files (${selectedItems.length})`}
        </button>
      </div>
    </div>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
const idS = {
  container: {
    display: "flex",
    flexDirection: "column",
    flex: 1,
    minHeight: 0,
    minWidth: 0,
  },
  pageBody: {
    flex: 1,
    minHeight: 0,
    padding: "14px 16px 12px",
  },
  headerRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
    flexWrap: "wrap",
  },
  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 11,
    background: "rgba(35,181,181,0.14)",
    border: "1px solid rgba(35,181,181,0.35)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  headerTitle: {
    margin: 0,
    fontSize: 18,
    fontWeight: 800,
    color: "#f8fafc",
    letterSpacing: "-0.01em",
  },
  headerSub: {
    margin: "2px 0 0",
    fontSize: 12,
    color: "#94a3b8",
  },
  boardBadge: {
    display: "inline-flex",
    alignItems: "center",
    gap: 8,
    padding: "6px 11px",
    borderRadius: 10,
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.09)",
    color: "#e2e8f0",
    fontSize: 12,
    fontWeight: 600,
    maxWidth: 200,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  boardBadgeDot: {
    width: 8,
    height: 8,
    borderRadius: 3,
    background: "#23B5B5",
    flexShrink: 0,
  },
  noticeBanner: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 12,
    padding: "8px 12px",
    borderRadius: 9,
    background: "rgba(35,181,181,0.08)",
    border: "1px solid rgba(35,181,181,0.24)",
    color: "#99f6e4",
    fontSize: 11.5,
    lineHeight: 1.45,
  },
  resetLink: {
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.12)",
    color: "#cbd5e1",
    borderRadius: 7,
    padding: "3px 9px",
    fontSize: 11,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
    flexShrink: 0,
  },

  // Stats
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
    gap: 8,
    marginBottom: 12,
  },
  statCard: {
    background: "rgba(255,255,255,0.025)",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: 11,
    padding: "10px 12px",
    minWidth: 0,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.07em",
    color: "#64748b",
  },
  statValue: {
    fontSize: 19,
    fontWeight: 800,
    marginTop: 3,
    lineHeight: 1.15,
    fontVariantNumeric: "tabular-nums",
  },
  statDateValue: {
    fontSize: 12,
    fontWeight: 700,
    color: "#e2e8f0",
    marginTop: 5,
    lineHeight: 1.3,
  },
  statSub: {
    fontSize: 10.5,
    color: "#94a3b8",
    marginTop: 3,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },

  errorBox: {
    marginBottom: 10,
    background: "rgba(248,113,113,0.08)",
    border: "1px solid rgba(248,113,113,0.22)",
    borderRadius: 8,
    padding: "8px 12px",
    fontSize: 12,
    color: "#fca5a5",
  },

  // Toolbar
  toolbar: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
    flexWrap: "wrap",
  },
  searchInput: {
    flex: 1,
    minWidth: 160,
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.09)",
    borderRadius: 9,
    padding: "7px 11px",
    fontSize: 12,
    color: "#e2e8f0",
    fontFamily: "inherit",
    outline: "none",
  },
  selectAllLabel: {
    display: "inline-flex",
    alignItems: "center",
    gap: 7,
    fontSize: 12,
    fontWeight: 600,
    color: "#cbd5e1",
    cursor: "pointer",
  },

  // List
  listWrap: {
    background: "rgba(255,255,255,0.025)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 11,
    overflow: "hidden",
  },
  fileRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "9px 12px",
    borderBottom: "1px solid rgba(255,255,255,0.05)",
    cursor: "pointer",
  },
  catBar: {
    width: 3,
    height: 26,
    borderRadius: 3,
    flexShrink: 0,
  },
  fileName: {
    fontSize: 12.5,
    fontWeight: 600,
    color: "#f1f5f9",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  fileMeta: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
    minWidth: 0,
    flexWrap: "wrap",
  },
  listBadge: {
    fontSize: 10,
    fontWeight: 700,
    color: "#5eead4",
    background: "rgba(35,181,181,0.12)",
    borderRadius: 4,
    padding: "1px 6px",
    flexShrink: 0,
  },
  cardName: {
    fontSize: 11,
    color: "#94a3b8",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  fileDate: {
    fontSize: 10.5,
    color: "#64748b",
  },
  fileSize: {
    fontSize: 11,
    color: "#94a3b8",
    fontWeight: 600,
    flexShrink: 0,
    fontVariantNumeric: "tabular-nums",
  },

  emptyState: {
    padding: "40px 20px",
    textAlign: "center",
    background: "rgba(255,255,255,0.02)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: 12,
  },
  emptyIcon: {
    width: 40,
    height: 40,
    borderRadius: "50%",
    background: "rgba(45,212,191,0.16)",
    color: "#2dd4bf",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 18,
    fontWeight: 800,
    marginBottom: 10,
  },
  noMatches: {
    padding: "24px 16px",
    textAlign: "center",
    fontSize: 12,
    color: "#64748b",
    background: "rgba(255,255,255,0.02)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: 10,
  },

  progressWrap: {
    background: "rgba(255,255,255,0.06)",
    borderRadius: 6,
    height: 5,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    background: "linear-gradient(90deg, #23B5B5, #38bdf8)",
    borderRadius: 6,
    transition: "width 0.25s ease",
  },

  // Footer
  footer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    padding: "10px 16px",
    background: "#0a1120",
    borderTop: "1px solid rgba(255,255,255,0.07)",
    flexShrink: 0,
  },
  backBtn: {
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.12)",
    color: "#e2e8f0",
    borderRadius: 999,
    padding: "8px 16px",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  downloadBtn: {
    background: "linear-gradient(135deg, #2dd4bf, #1a9f9f)",
    color: "#042026",
    border: "none",
    borderRadius: 999,
    padding: "9px 18px",
    fontSize: 12,
    fontWeight: 800,
    fontFamily: "inherit",
    boxShadow: "0 4px 14px rgba(35,181,181,0.28)",
  },
};
