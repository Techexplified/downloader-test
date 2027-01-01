import {
  downloadReportCsv,
  formatBytesShort,
  formatDuration,
  formatReportDate,
} from "../services/exportReports.js";

// ─── SVG Donut Chart ──────────────────────────────────────────────────────────
function DonutChart({ breakdown, total }) {
  const size = 128;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const cx = size / 2;
  const cy = size / 2;

  const segments = [];
  let offset = 0;
  for (const item of breakdown) {
    const fraction = total > 0 ? item.count / total : 0;
    const dash = fraction * circumference;
    segments.push({
      ...item,
      dash,
      offset,
    });
    offset += dash;
  }

  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{ transform: "rotate(-90deg)" }}
        aria-label="Files by type chart"
      >
        <circle
          cx={cx}
          cy={cy}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={strokeWidth}
        />
        {segments.map((seg) => (
          <circle
            key={seg.label}
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke={seg.color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${seg.dash} ${circumference - seg.dash}`}
            strokeDashoffset={-seg.offset}
            strokeLinecap="butt"
          />
        ))}
      </svg>
      <div style={rs.donutCenter}>
        <div style={rs.donutTotal}>{total}</div>
        <div style={rs.donutLabel}>Files</div>
      </div>
    </div>
  );
}

// ─── Main Export Report Page ──────────────────────────────────────────────────
export default function ExportReportPage({
  boardName,
  reports,
  selectedReportId,
  loading,
  onSelectReport,
  onRefresh,
  onSaveAsPreset,
  onBackToHome,
}) {
  const activeReport =
    reports.find((r) => r.id === selectedReportId) || reports[0] || null;

  if (!activeReport) {
    return (
      <div style={rs.container}>
        <div className="dl-scroll" style={rs.pageBody}>
          <div style={rs.emptyState}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>📋</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#f1f5f9" }}>
              {loading
                ? "Loading export history…"
                : "No exports recorded on this board yet"}
            </div>
            <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 4 }}>
              Run a download from Home or Incremental to record your first
              export report with date and time.
            </div>
            <button
              type="button"
              className="dl-btn"
              style={{ ...rs.primaryBtn, marginTop: 16 }}
              onClick={onBackToHome}
            >
              ← Go to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={rs.container}>
      <div className="dl-scroll" style={rs.pageBody}>
        {/* ── Top Header ── */}
        <div style={rs.headerRow}>
          <div style={rs.headerLeft}>
            <div style={rs.headerIcon}>📋</div>
            <div>
              <h1 style={rs.headerTitle}>Export Summary Report</h1>
              <p style={rs.headerSub}>
                All downloads made on this board and a detailed summary of each export.
              </p>
            </div>
          </div>
          <div style={rs.boardBadge} title={boardName || activeReport.boardName}>
            <span style={rs.boardBadgeIcon}>◫</span>
            <span>{boardName || activeReport.boardName}</span>
          </div>
        </div>

        {/* ── Board Download History List ── */}
        <div style={rs.historyCard}>
          <div style={rs.historyHeader}>
            <span style={rs.historyTitle}>
              Board Downloads ({reports.length})
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={rs.historyHint}>
                Click any export to inspect its summary
              </span>
              {onRefresh && (
                <button
                  type="button"
                  className="dl-ghost"
                  style={rs.refreshBtn}
                  onClick={onRefresh}
                  disabled={loading}
                >
                  {loading ? "Refreshing…" : "Refresh"}
                </button>
              )}
            </div>
          </div>
          <div style={rs.historyTableWrap}>
            {reports.map((rep) => {
              const isSelected = rep.id === activeReport.id;
              return (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => onSelectReport(rep.id)}
                  style={{
                    ...rs.historyRow,
                    ...(isSelected ? rs.historyRowActive : null),
                  }}
                >
                  <span style={rs.historyStatusDot} />
                  <span style={rs.historyFileName} title={rep.fileName}>
                    {rep.fileName}
                  </span>
                  <span style={rs.historyTag}>{rep.exportType}</span>
                  <span style={rs.historyMeta}>
                    {rep.fileCount} files · {formatBytesShort(rep.totalBytes)}
                  </span>
                  <span style={rs.historyDate}>
                    {formatReportDate(rep.exportedAt)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Hero Status Banner ── */}
        <div style={rs.heroBanner}>
          <div style={rs.heroLeft}>
            <div style={rs.checkCircle}>✓</div>
            <div>
              <div style={rs.heroTitle}>Download Completed Successfully!</div>
              <div style={rs.heroSub}>
                {activeReport.fileCount} files exported in 1 {activeReport.format} (
                {formatBytesShort(activeReport.totalBytes)})
                {activeReport.skippedDuplicatesCount > 0 &&
                  ` · ${activeReport.skippedDuplicatesCount} duplicate${activeReport.skippedDuplicatesCount === 1 ? "" : "s"} skipped`}
                {activeReport.failedCount > 0 &&
                  ` · ${activeReport.failedCount} failed`}
              </div>
            </div>
          </div>
          <div style={rs.heroActions}>
            <button
              type="button"
              className="dl-btn"
              style={rs.primaryBtn}
              onClick={() => downloadReportCsv(activeReport)}
            >
              📄 Download Report (CSV)
            </button>
          </div>
        </div>

        {/* ── 3-Row Detail Stack ── */}
        <div style={rs.grid3}>
          {/* Card 1: Export Details */}
          <div style={rs.card}>
            <div style={rs.cardHeader}>
              <span style={rs.cardHeaderIcon}>📚</span>
              <span style={rs.cardTitle}>Export Details</span>
            </div>
            <div style={rs.detailList}>
              <DetailRow icon="◫" label="Board" value={activeReport.boardName} />
              <DetailRow
                icon="📁"
                label="Folder Structure"
                value={activeReport.folderStructure}
              />
              <DetailRow
                icon="🏷"
                label="ZIP File Name"
                value={activeReport.fileName}
              />
              <DetailRow
                icon="📅"
                label="Exported On"
                value={formatReportDate(activeReport.exportedAt)}
              />
              <DetailRow
                icon="⏱"
                label="Time Taken"
                value={formatDuration(activeReport.durationSeconds)}
              />
              <DetailRow
                icon="⚡"
                label="Export Type"
                value={activeReport.exportType}
              />
              {(activeReport.skippedDuplicatesCount > 0 ||
                activeReport.failedCount > 0) && (
                <DetailRow
                  icon="⏭"
                  label="Skipped"
                  value={[
                    activeReport.skippedDuplicatesCount > 0
                      ? `${activeReport.skippedDuplicatesCount} duplicate${activeReport.skippedDuplicatesCount === 1 ? "" : "s"}`
                      : null,
                    activeReport.failedCount > 0
                      ? `${activeReport.failedCount} unavailable`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                />
              )}
            </div>
          </div>

          {/* Card 2: Files by Type */}
          <div style={rs.card}>
            <div style={rs.cardHeader}>
              <span style={rs.cardHeaderIcon}>🖼</span>
              <span style={rs.cardTitle}>Files by Type</span>
            </div>
            <div style={rs.donutWrap}>
              <DonutChart
                breakdown={activeReport.typeBreakdown}
                total={activeReport.fileCount}
              />
              <div style={rs.legendList}>
                {activeReport.typeBreakdown.map((item) => (
                  <div key={item.label} style={rs.legendRow}>
                    <span
                      style={{ ...rs.legendDot, background: item.color }}
                    />
                    <span style={rs.legendLabel}>{item.label}</span>
                    <span style={rs.legendValue}>
                      {item.count} ({item.percent}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Card 3: Export Preview */}
          <div style={rs.card}>
            <div style={rs.cardHeader}>
              <span style={rs.cardHeaderIcon}>📂</span>
              <span style={rs.cardTitle}>Export Preview</span>
            </div>
            <div style={rs.treeWrap}>
              <div style={rs.treeRoot}>
                <span style={{ color: "#94a3b8", fontSize: 11 }}>⌄</span>
                <span>📁</span>
                <span style={rs.treeRootName} title={activeReport.rootFolder}>
                  {activeReport.rootFolder}
                </span>
              </div>
              <div style={rs.treeChildren}>
                {activeReport.folderPreview.map((folder) => (
                  <div key={folder.name} style={rs.treeBranch}>
                    <span style={rs.treeLine} />
                    <span>📁</span>
                    <span style={rs.treeFolderName}>{folder.name}</span>
                    <span style={rs.treeCount}>
                      ({folder.fileCount} file{folder.fileCount === 1 ? "" : "s"})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ── Bottom Callout: What's Next? ── */}
        <div style={rs.whatsNextBanner}>
          <div style={rs.whatsNextLeft}>
            <div style={rs.sparkleIcon}>✦</div>
            <div>
              <div style={rs.whatsNextTitle}>What&apos;s Next?</div>
              <div style={rs.whatsNextSub}>
                Re-use this configuration for future exports.
              </div>
            </div>
          </div>
          <div style={rs.whatsNextActions}>
            <button
              type="button"
              className="dl-ghost"
              style={rs.secondaryBtn}
              onClick={() => onSaveAsPreset?.()}
            >
              🔖 Save as Preset
            </button>
          </div>
        </div>
      </div>

      {/* ── Pinned Footer ── */}
      <div style={rs.footer}>
        <button
          type="button"
          className="dl-ghost"
          style={rs.backBtn}
          onClick={onBackToHome}
        >
          ← Back
        </button>
        <button
          type="button"
          className="dl-btn"
          style={rs.doneBtn}
          onClick={onBackToHome}
        >
          ⬇ Done
        </button>
      </div>
    </div>
  );
}

function DetailRow({ icon, label, value, truncate }) {
  return (
    <div style={rs.detailRow}>
      <div style={rs.detailLabelWrap}>
        <span style={rs.detailIcon}>{icon}</span>
        <span style={rs.detailLabel}>{label}</span>
      </div>
      <span
        style={{
          ...rs.detailValue,
          ...(truncate
            ? {
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }
            : null),
        }}
        title={String(value)}
      >
        {value}
      </span>
    </div>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
const rs = {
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
  emptyState: {
    height: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    padding: 32,
  },

  // Header
  headerRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    marginBottom: 14,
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
    fontSize: 19,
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
    padding: "7px 12px",
    borderRadius: 10,
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.09)",
    color: "#e2e8f0",
    fontSize: 12.5,
    fontWeight: 600,
    maxWidth: 240,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  boardBadgeIcon: {
    color: "#23B5B5",
    fontSize: 14,
  },

  // Board Download History
  historyCard: {
    background: "rgba(255,255,255,0.025)",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: 12,
    padding: "10px 14px",
    marginBottom: 14,
  },
  historyHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 8,
  },
  historyTitle: {
    fontSize: 11,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.07em",
    color: "#94a3b8",
  },
  historyHint: {
    fontSize: 11,
    color: "#64748b",
  },
  refreshBtn: {
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.1)",
    color: "#cbd5e1",
    borderRadius: 7,
    padding: "3px 9px",
    fontSize: 11,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  historyTableWrap: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    maxHeight: 124,
    overflowY: "auto",
  },
  historyRow: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "4px 8px",
    width: "100%",
    padding: "7px 10px",
    borderRadius: 8,
    background: "rgba(255,255,255,0.02)",
    border: "1px solid rgba(255,255,255,0.05)",
    color: "#cbd5e1",
    fontSize: 11.5,
    fontFamily: "inherit",
    cursor: "pointer",
    textAlign: "left",
    transition: "background 0.15s, border-color 0.15s",
  },
  historyRowActive: {
    background: "rgba(35,181,181,0.12)",
    borderColor: "rgba(35,181,181,0.45)",
    color: "#f8fafc",
  },
  historyStatusDot: {
    width: 7,
    height: 7,
    borderRadius: "50%",
    background: "#2dd4bf",
    flexShrink: 0,
  },
  historyFileName: {
    flex: 1,
    minWidth: 0,
    fontWeight: 600,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  historyTag: {
    fontSize: 10.5,
    fontWeight: 600,
    padding: "2px 8px",
    borderRadius: 999,
    background: "rgba(56,189,248,0.12)",
    color: "#7dd3fc",
    flexShrink: 0,
  },
  historyMeta: {
    fontSize: 11.5,
    color: "#94a3b8",
    flexShrink: 0,
    fontVariantNumeric: "tabular-nums",
  },
  historyDate: {
    fontSize: 11,
    color: "#64748b",
    flexShrink: 0,
    fontVariantNumeric: "tabular-nums",
  },

  // Hero Banner
  heroBanner: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    flexWrap: "wrap",
    padding: "14px 18px",
    borderRadius: 12,
    background:
      "linear-gradient(120deg, rgba(16,185,129,0.18) 0%, rgba(35,181,181,0.14) 55%, rgba(13,24,41,0.85) 100%)",
    border: "1px solid rgba(45,212,191,0.35)",
    marginBottom: 14,
  },
  heroLeft: {
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  checkCircle: {
    width: 38,
    height: 38,
    borderRadius: "50%",
    background: "#2dd4bf",
    color: "#042f2e",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 18,
    fontWeight: 900,
    flexShrink: 0,
    boxShadow: "0 0 18px rgba(45,212,191,0.4)",
  },
  heroTitle: {
    fontSize: 15.5,
    fontWeight: 800,
    color: "#f8fafc",
  },
  heroSub: {
    fontSize: 12.5,
    color: "#cbd5e1",
    marginTop: 2,
  },
  heroActions: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  primaryBtn: {
    background: "linear-gradient(135deg, #2dd4bf, #1a9f9f)",
    color: "#042026",
    border: "none",
    borderRadius: 999,
    padding: "9px 16px",
    fontSize: 12.5,
    fontWeight: 800,
    cursor: "pointer",
    fontFamily: "inherit",
    boxShadow: "0 4px 14px rgba(35,181,181,0.28)",
  },
  secondaryBtn: {
    background: "rgba(255,255,255,0.04)",
    color: "#e2e8f0",
    border: "1px solid rgba(255,255,255,0.14)",
    borderRadius: 999,
    padding: "8px 14px",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
  },

  noticeBanner: {
    marginBottom: 12,
    padding: "8px 12px",
    borderRadius: 8,
    background: "rgba(56,189,248,0.1)",
    border: "1px solid rgba(56,189,248,0.28)",
    color: "#bae6fd",
    fontSize: 12,
  },

  // 3-Row Stack
  grid3: {
    display: "grid",
    gridTemplateColumns: "1fr",
    gap: 10,
    marginBottom: 12,
  },
  card: {
    background: "rgba(255,255,255,0.025)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 12,
    padding: "13px 15px",
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  cardHeader: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    paddingBottom: 10,
    marginBottom: 10,
    borderBottom: "1px solid rgba(255,255,255,0.06)",
  },
  cardHeaderIcon: {
    fontSize: 14,
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: 700,
    color: "#f1f5f9",
  },

  // Export Details
  detailList: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  detailRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    fontSize: 12,
  },
  detailLabelWrap: {
    display: "flex",
    alignItems: "center",
    gap: 7,
    color: "#64748b",
    flexShrink: 0,
  },
  detailIcon: {
    fontSize: 12,
    width: 15,
    textAlign: "center",
  },
  detailLabel: {
    color: "#94a3b8",
  },
  detailValue: {
    color: "#e2e8f0",
    fontWeight: 600,
    textAlign: "right",
    minWidth: 0,
    wordBreak: "break-word",
  },

  // Donut Chart
  donutWrap: {
    display: "flex",
    alignItems: "center",
    gap: 16,
    flex: 1,
    justifyContent: "center",
    padding: "4px 0",
  },
  donutCenter: {
    position: "absolute",
    inset: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    pointerEvents: "none",
  },
  donutTotal: {
    fontSize: 22,
    fontWeight: 800,
    color: "#f8fafc",
    lineHeight: 1.1,
  },
  donutLabel: {
    fontSize: 11,
    color: "#94a3b8",
    marginTop: 2,
  },
  legendList: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  legendRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 12,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 3,
    flexShrink: 0,
  },
  legendLabel: {
    color: "#cbd5e1",
    flex: 1,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  legendValue: {
    color: "#94a3b8",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
  },

  // Export Preview Tree
  treeWrap: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    fontSize: 12.5,
  },
  treeRoot: {
    display: "flex",
    alignItems: "center",
    gap: 7,
    color: "#f1f5f9",
    fontWeight: 600,
  },
  treeRootName: {
    wordBreak: "break-word",
  },
  treeChildren: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    marginLeft: 16,
    paddingLeft: 12,
    borderLeft: "1px solid rgba(255,255,255,0.12)",
  },
  treeBranch: {
    display: "flex",
    alignItems: "center",
    gap: 7,
    position: "relative",
  },
  treeLine: {
    position: "absolute",
    left: -12,
    width: 10,
    height: 1,
    background: "rgba(255,255,255,0.12)",
  },
  treeFolderName: {
    color: "#e2e8f0",
    fontWeight: 500,
  },
  treeCount: {
    color: "#64748b",
    fontSize: 11.5,
  },

  // What's Next Banner
  whatsNextBanner: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 14,
    flexWrap: "wrap",
    padding: "13px 18px",
    borderRadius: 12,
    background:
      "linear-gradient(115deg, rgba(139,92,246,0.18) 0%, rgba(35,181,181,0.12) 100%)",
    border: "1px solid rgba(167,139,250,0.28)",
  },
  whatsNextLeft: {
    display: "flex",
    alignItems: "center",
    gap: 12,
  },
  sparkleIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    background: "rgba(167,139,250,0.16)",
    border: "1px solid rgba(167,139,250,0.35)",
    color: "#c4b5fd",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 16,
    flexShrink: 0,
  },
  whatsNextTitle: {
    fontSize: 14,
    fontWeight: 700,
    color: "#f8fafc",
  },
  whatsNextSub: {
    fontSize: 12,
    color: "#94a3b8",
    marginTop: 1,
  },
  whatsNextActions: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },

  // Footer
  footer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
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
    padding: "8px 18px",
    fontSize: 12.5,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  doneBtn: {
    background: "linear-gradient(135deg, #2dd4bf, #1a9f9f)",
    color: "#042026",
    border: "none",
    borderRadius: 999,
    padding: "9px 22px",
    fontSize: 12.5,
    fontWeight: 800,
    cursor: "pointer",
    fontFamily: "inherit",
    boxShadow: "0 4px 14px rgba(35,181,181,0.28)",
  },
};
