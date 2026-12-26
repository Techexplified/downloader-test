import { formatReportDate } from "../services/exportReports.js";

const FORMAT_LABELS = {
  zip: "ZIP Archive",
  "images-pdf": "Images PDF",
  "csv-manifest": "CSV Manifest",
  "html-index": "HTML Index",
};

const DATE_LABELS = {
  all: "All Dates",
  today: "Today",
  yesterday: "Yesterday",
  "7d": "Past 7 Days",
  custom: "Custom Date Range",
};

function resolveNames(ids, collection, fallbackPrefix) {
  if (!ids?.length) return [];
  const map = new Map((collection || []).map((item) => [item.id, item]));
  return ids.map((id) => {
    const found = map.get(id);
    if (!found) return `${fallbackPrefix} (${id.slice(0, 6)})`;
    return found.name || found.fullName || found.username || found.color || id;
  });
}

export default function PresetsPage({
  board,
  presets,
  allTypeCount,
  onApplyPreset,
  onDeletePreset,
  onOpenSaveModal,
  onBackToHome,
}) {
  const boardName = board?.name || "Product Board";

  return (
    <div style={ps.container}>
      <div className="dl-scroll" style={ps.pageBody}>
        {/* ── Header ── */}
        <div style={ps.headerRow}>
          <div style={ps.headerLeft}>
            <div style={ps.headerIcon}>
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
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <div>
              <h1 style={ps.headerTitle}>Saved Presets</h1>
              <p style={ps.headerSub}>
                Your personal export configurations for this board. Apply any
                preset to load its filters and options on Home.
              </p>
            </div>
          </div>

          <div style={ps.headerActions}>
            <div style={ps.boardBadge} title={boardName}>
              <span style={ps.boardBadgeDot} />
              <span>{boardName}</span>
            </div>
            <button
              type="button"
              className="dl-btn"
              style={ps.primaryBtn}
              onClick={onOpenSaveModal}
            >
              + Save Current Setup
            </button>
          </div>
        </div>

        {/* ── Info banner ── */}
        <div style={ps.infoBanner}>
          Presets are saved privately to your Trello account for this board
          using Trello local member storage.
        </div>

        {/* ── Empty State ── */}
        {presets.length === 0 ? (
          <div style={ps.emptyState}>
            <div style={ps.emptyIcon}>
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#2dd4bf"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#f1f5f9" }}>
              No presets saved yet
            </div>
            <div
              style={{
                fontSize: 12.5,
                color: "#64748b",
                marginTop: 4,
                maxWidth: 420,
              }}
            >
              Configure your filters, folder structure, and format on Home, then
              save them as a preset to reuse in one click.
            </div>
            <button
              type="button"
              className="dl-btn"
              style={{ ...ps.primaryBtn, marginTop: 16 }}
              onClick={onOpenSaveModal}
            >
              + Save Current Home Options
            </button>
          </div>
        ) : (
          <div style={ps.presetList}>
            {presets.map((preset) => {
              const cfg = preset.config || {};
              const listNames = resolveNames(
                cfg.selectedLists,
                board?.lists,
                "List",
              );
              const labelNames = resolveNames(
                cfg.selectedLabels,
                board?.labels,
                "Label",
              );
              const memberNames = resolveNames(
                cfg.selectedMembers,
                board?.members,
                "Member",
              );
              const cardName = cfg.selectedCard
                ? resolveNames([cfg.selectedCard], board?.cards, "Card")[0]
                : null;

              const typeSummary =
                !cfg.selectedTypes?.length ||
                cfg.selectedTypes.length === allTypeCount
                  ? "All file types"
                  : cfg.selectedTypes.join(", ");

              const dateSummary =
                cfg.datePreset === "custom"
                  ? `${cfg.customFrom || "Start"} → ${cfg.customTo || "Today"}`
                  : DATE_LABELS[cfg.datePreset] || "All Dates";

              const folderSummary = [
                cfg.splitByList ? "List folders" : null,
                cfg.splitByCard ? "Card folders" : null,
              ]
                .filter(Boolean)
                .join(" + ");

              return (
                <div key={preset.id} style={ps.presetCard}>
                  <div style={ps.presetTop}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={ps.presetTitleRow}>
                        <span style={ps.presetName} title={preset.name}>
                          {preset.name}
                        </span>
                        <span style={ps.formatBadge}>
                          {FORMAT_LABELS[cfg.formatChoice] || "ZIP Archive"}
                        </span>
                      </div>
                      <div style={ps.presetMeta}>
                        Saved {formatReportDate(preset.createdAt)}
                      </div>
                    </div>

                    <div style={ps.presetActions}>
                      <button
                        type="button"
                        className="dl-btn"
                        style={ps.applyBtn}
                        onClick={() => onApplyPreset(preset)}
                      >
                        Apply Preset
                      </button>
                      <button
                        type="button"
                        className="dl-ghost"
                        style={ps.deleteBtn}
                        onClick={() => onDeletePreset(preset.id)}
                        title="Delete preset"
                        aria-label={`Delete preset ${preset.name}`}
                      >
                        Delete
                      </button>
                    </div>
                  </div>

                  {/* Option Summary Pills */}
                  <div style={ps.summaryGrid}>
                    <SummaryItem label="File Types" value={typeSummary} />
                    <SummaryItem label="Upload Date" value={dateSummary} />
                    <SummaryItem
                      label="Folders"
                      value={folderSummary || "Flat (no folders)"}
                    />
                    <SummaryItem
                      label="Duplicates"
                      value={
                        cfg.skipDuplicates !== false
                          ? "Skip duplicates"
                          : "Include duplicates"
                      }
                    />
                  </div>

                  {(listNames.length > 0 ||
                    labelNames.length > 0 ||
                    memberNames.length > 0 ||
                    cardName ||
                    cfg.selectedDue?.length > 0) && (
                    <div style={ps.facetRow}>
                      {listNames.length > 0 && (
                        <span style={ps.facetPill}>
                          Lists: {listNames.join(", ")}
                        </span>
                      )}
                      {labelNames.length > 0 && (
                        <span style={ps.facetPill}>
                          Labels: {labelNames.join(", ")}
                        </span>
                      )}
                      {memberNames.length > 0 && (
                        <span style={ps.facetPill}>
                          Members: {memberNames.join(", ")}
                        </span>
                      )}
                      {cardName && (
                        <span style={ps.facetPill}>Card: {cardName}</span>
                      )}
                      {cfg.selectedDue?.length > 0 && (
                        <span style={ps.facetPill}>
                          Due: {cfg.selectedDue.join(", ")}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Pinned Footer ── */}
      <div style={ps.footer}>
        <button
          type="button"
          className="dl-ghost"
          style={ps.backBtn}
          onClick={onBackToHome}
        >
          ← Back to Home
        </button>
        <button
          type="button"
          className="dl-btn"
          style={ps.doneBtn}
          onClick={onBackToHome}
        >
          Done
        </button>
      </div>
    </div>
  );
}

function SummaryItem({ label, value }) {
  return (
    <div style={ps.summaryItem}>
      <div style={ps.summaryLabel}>{label}</div>
      <div style={ps.summaryValue} title={value}>
        {value}
      </div>
    </div>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
const ps = {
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
    padding: "18px 22px 16px",
  },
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
  headerActions: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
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
    maxWidth: 220,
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
  primaryBtn: {
    background: "linear-gradient(135deg, #2dd4bf, #1a9f9f)",
    color: "#042026",
    border: "none",
    borderRadius: 999,
    padding: "8px 16px",
    fontSize: 12,
    fontWeight: 800,
    cursor: "pointer",
    fontFamily: "inherit",
    boxShadow: "0 4px 14px rgba(35,181,181,0.28)",
  },
  infoBanner: {
    marginBottom: 14,
    padding: "8px 12px",
    borderRadius: 9,
    background: "rgba(56,189,248,0.08)",
    border: "1px solid rgba(56,189,248,0.22)",
    color: "#93c5fd",
    fontSize: 11.5,
  },
  emptyState: {
    padding: "42px 20px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    background: "rgba(255,255,255,0.02)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: 12,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: "50%",
    background: "rgba(45,212,191,0.14)",
    border: "1px solid rgba(45,212,191,0.3)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  presetList: {
    display: "flex",
    flexDirection: "column",
    gap: 12,
  },
  presetCard: {
    background: "rgba(255,255,255,0.025)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 12,
    padding: "14px 16px",
  },
  presetTop: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    flexWrap: "wrap",
    marginBottom: 12,
  },
  presetTitleRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  presetName: {
    fontSize: 14.5,
    fontWeight: 700,
    color: "#f8fafc",
  },
  formatBadge: {
    fontSize: 10.5,
    fontWeight: 700,
    padding: "2px 9px",
    borderRadius: 999,
    background: "rgba(56,189,248,0.12)",
    border: "1px solid rgba(56,189,248,0.3)",
    color: "#7dd3fc",
  },
  presetMeta: {
    fontSize: 11,
    color: "#64748b",
    marginTop: 3,
  },
  presetActions: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  applyBtn: {
    background: "linear-gradient(135deg, #2dd4bf, #1a9f9f)",
    color: "#042026",
    border: "none",
    borderRadius: 999,
    padding: "7px 15px",
    fontSize: 12,
    fontWeight: 800,
    cursor: "pointer",
    fontFamily: "inherit",
    boxShadow: "0 4px 12px rgba(35,181,181,0.22)",
  },
  deleteBtn: {
    background: "rgba(248,113,113,0.08)",
    border: "1px solid rgba(248,113,113,0.25)",
    color: "#fca5a5",
    borderRadius: 999,
    padding: "7px 13px",
    fontSize: 11.5,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  summaryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
    gap: 8,
    padding: "10px 12px",
    borderRadius: 9,
    background: "rgba(0,0,0,0.2)",
    border: "1px solid rgba(255,255,255,0.05)",
  },
  summaryItem: {
    minWidth: 0,
  },
  summaryLabel: {
    fontSize: 9.5,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.07em",
    color: "#64748b",
  },
  summaryValue: {
    fontSize: 12,
    fontWeight: 600,
    color: "#cbd5e1",
    marginTop: 2,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  facetRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 10,
  },
  facetPill: {
    fontSize: 11,
    color: "#5eead4",
    background: "rgba(35,181,181,0.1)",
    border: "1px solid rgba(35,181,181,0.25)",
    borderRadius: 999,
    padding: "3px 9px",
  },

  // Footer
  footer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "12px 22px",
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
