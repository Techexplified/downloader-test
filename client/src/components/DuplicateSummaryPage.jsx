import { useMemo, useState } from "react";
import {
  formatBytesShort,
  formatReportDate,
} from "../services/exportReports.js";
import { downloadDuplicatesCsv } from "../services/duplicateSummary.js";

const CATEGORY_COLORS = {
  Images: "#38bdf8",
  PDFs: "#f87171",
  Documents: "#94a3b8",
  Videos: "#c084fc",
  "ZIP files": "#fbbf24",
  Spreadsheets: "#4ade80",
  "Design files": "#f472b6",
};

export default function DuplicateSummaryPage({
  boardName,
  groups,
  isMockData,
  excludedIds = [],
  splitByList = false,
  splitByCard = true,
  onChooseKeptCopy,
  onBackToHome,
}) {
  const [search, setSearch] = useState("");
  const [selectedList, setSelectedList] = useState("all");
  const [expandedIds, setExpandedIds] = useState(() =>
    groups.length ? [groups[0].id] : [],
  );
  const [managingGroup, setManagingGroup] = useState(null);
  const [pendingKeepId, setPendingKeepId] = useState("");
  const [keptOverrides, setKeptOverrides] = useState({});
  const [notice, setNotice] = useState(null);

  const allLists = useMemo(() => {
    const set = new Set();
    for (const g of groups) {
      for (const l of g.lists) set.add(l);
    }
    return Array.from(set);
  }, [groups]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return groups.filter((g) => {
      if (selectedList !== "all" && !g.lists.includes(selectedList)) {
        return false;
      }
      if (!q) return true;
      if (g.fileName.toLowerCase().includes(q)) return true;
      return g.occurrences.some(
        (o) =>
          o.listName.toLowerCase().includes(q) ||
          o.cardName.toLowerCase().includes(q),
      );
    });
  }, [groups, search, selectedList]);

  const totals = useMemo(() => {
    let extraCopies = 0;
    let reclaimableBytes = 0;
    const cardSet = new Set();
    for (const g of groups) {
      extraCopies += g.extraCopies;
      reclaimableBytes += g.reclaimableBytes;
      for (const c of g.cards) cardSet.add(c);
    }
    return {
      groupCount: groups.length,
      extraCopies,
      reclaimableBytes,
      affectedCards: cardSet.size,
    };
  }, [groups]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const expandAll = () => setExpandedIds(filteredGroups.map((g) => g.id));
  const collapseAll = () => setExpandedIds([]);

  const showNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const getKeptId = (group) => {
    if (keptOverrides[group.id]) return keptOverrides[group.id];
    const notExcluded = group.occurrences.find(
      (o) => !excludedIds.includes(o.id),
    );
    return (notExcluded || group.occurrences[0])?.id || "";
  };

  const openManageModal = (group) => {
    setManagingGroup(group);
    setPendingKeepId(getKeptId(group));
  };

  const handleSaveManage = () => {
    if (!managingGroup || !pendingKeepId) return;
    const chosen = managingGroup.occurrences.find(
      (o) => o.id === pendingKeepId,
    );
    setKeptOverrides((prev) => ({
      ...prev,
      [managingGroup.id]: pendingKeepId,
    }));
    onChooseKeptCopy?.(managingGroup, pendingKeepId);
    setManagingGroup(null);
    if (chosen) {
      showNotice(
        `Keeping copy from "${chosen.listName} / ${chosen.cardName}" in the final export.`,
      );
    }
  };

  const formatFolderPath = (occ, fileName) => {
    const parts = [];
    if (splitByList) parts.push(occ.listName);
    if (splitByCard) parts.push(occ.cardName);
    parts.push(fileName);
    return parts.join(" / ");
  };

  return (
    <div style={ds.container}>
      <div className="dl-scroll" style={ds.pageBody}>
        {/* ── Header ── */}
        <div style={ds.headerRow}>
          <div style={ds.headerLeft}>
            <div style={ds.headerIcon}>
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
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </div>
            <div>
              <h1 style={ds.headerTitle}>Duplicate Summary</h1>
              <p style={ds.headerSub}>
                Duplicate attachments found across lists and cards on this board.
              </p>
            </div>
          </div>

          <div style={ds.headerActions}>
            <div style={ds.boardBadge} title={boardName}>
              <span style={ds.boardBadgeDot} />
              <span>{boardName}</span>
            </div>
            {groups.length > 0 && (
              <button
                type="button"
                className="dl-ghost"
                style={ds.secondaryBtn}
                onClick={() => downloadDuplicatesCsv(filteredGroups, boardName)}
              >
                Export CSV
              </button>
            )}
          </div>
        </div>

        {/* ── Backend notice / sample indicator ── */}
        {isMockData && (
          <div style={ds.sampleBanner}>
            Showing sample duplicate data for preview. Live board scanning and
            history persistence will connect when the backend is ready.
          </div>
        )}

        {/* ── Stats Summary Strip ── */}
        <div style={ds.statsGrid}>
          <StatCard
            label="Duplicate Files"
            value={totals.groupCount}
            sub="Unique names repeated"
            accent="#2dd4bf"
          />
          <StatCard
            label="Extra Copies"
            value={totals.extraCopies}
            sub="Skipped when enabled"
            accent="#38bdf8"
          />
          <StatCard
            label="Duplicate Size"
            value={formatBytesShort(totals.reclaimableBytes)}
            sub="Extra transfer saved"
            accent="#fbbf24"
          />
          <StatCard
            label="Affected Cards"
            value={totals.affectedCards}
            sub={`Across ${allLists.length} list${allLists.length === 1 ? "" : "s"}`}
            accent="#c084fc"
          />
        </div>

        {notice && <div style={ds.noticeBanner}>{notice}</div>}

        {/* ── Empty State ── */}
        {groups.length === 0 ? (
          <div style={ds.emptyState}>
            <div style={ds.emptyIcon}>✓</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#f1f5f9" }}>
              No duplicate attachments found
            </div>
            <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 4 }}>
              Every attachment on this board has a unique filename and size.
            </div>
          </div>
        ) : (
          <>
            {/* ── Filter & Search Bar ── */}
            <div style={ds.toolbar}>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by file name, list, or card..."
                style={ds.searchInput}
                aria-label="Search duplicate attachments"
              />
              <div style={ds.toolbarRight}>
                <button
                  type="button"
                  className="dl-ghost"
                  style={ds.textBtn}
                  onClick={expandAll}
                >
                  Expand all
                </button>
                <button
                  type="button"
                  className="dl-ghost"
                  style={ds.textBtn}
                  onClick={collapseAll}
                >
                  Collapse all
                </button>
              </div>
            </div>

            {allLists.length > 1 && (
              <div style={ds.listFilterRow}>
                <button
                  type="button"
                  onClick={() => setSelectedList("all")}
                  style={{
                    ...ds.filterChip,
                    ...(selectedList === "all" ? ds.filterChipActive : null),
                  }}
                >
                  All Lists ({groups.length})
                </button>
                {allLists.map((listName) => {
                  const count = groups.filter((g) =>
                    g.lists.includes(listName),
                  ).length;
                  const active = selectedList === listName;
                  return (
                    <button
                      key={listName}
                      type="button"
                      onClick={() => setSelectedList(listName)}
                      style={{
                        ...ds.filterChip,
                        ...(active ? ds.filterChipActive : null),
                      }}
                    >
                      {listName} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {/* ── Duplicate Groups List ── */}
            {filteredGroups.length === 0 ? (
              <div style={ds.noMatches}>
                No duplicate attachments match your current search or list filter.
              </div>
            ) : (
              <div style={ds.groupList}>
                {filteredGroups.map((group) => {
                  const expanded = expandedIds.includes(group.id);
                  const catColor =
                    CATEGORY_COLORS[group.category] || "#94a3b8";
                  return (
                    <div key={group.id} style={ds.groupCard}>
                      <button
                        type="button"
                        onClick={() => toggleExpand(group.id)}
                        style={ds.groupHeader}
                        aria-expanded={expanded}
                      >
                        <span
                          style={{
                            ...ds.catBar,
                            background: catColor,
                          }}
                        />
                        <div style={ds.groupTitleWrap}>
                          <div style={ds.groupNameRow}>
                            <span style={ds.groupName} title={group.fileName}>
                              {group.fileName}
                            </span>
                            <span style={ds.copyBadge}>
                              {group.copyCount} copies
                            </span>
                            <span
                              style={{
                                ...ds.catPill,
                                color: catColor,
                                borderColor: `${catColor}44`,
                                background: `${catColor}14`,
                              }}
                            >
                              {group.category}
                            </span>
                          </div>
                          <div style={ds.groupSub}>
                            {formatBytesShort(group.fileSize)} each ·{" "}
                            <span style={{ color: "#fbbf24" }}>
                              {formatBytesShort(group.reclaimableBytes)} extra
                            </span>{" "}
                            · Found in {group.lists.length} list
                            {group.lists.length === 1 ? "" : "s"} and{" "}
                            {group.cards.length} card
                            {group.cards.length === 1 ? "" : "s"}
                          </div>
                        </div>
                        <span
                          style={{
                            ...ds.chevron,
                            transform: expanded ? "rotate(180deg)" : "none",
                          }}
                        >
                          ▾
                        </span>
                      </button>

                      {expanded && (() => {
                        const keptId = getKeptId(group);
                        return (
                        <div style={ds.occurrencesWrap}>
                          <div style={ds.occTableHead}>
                            <span>List</span>
                            <span>Card</span>
                            <span style={{ textAlign: "right" }}>Uploaded</span>
                          </div>
                          {group.occurrences.map((occ) => (
                            <div key={occ.id} style={ds.occRow}>
                              <div style={ds.occListCell}>
                                <span style={ds.listBadge}>
                                  {occ.listName}
                                </span>
                                {occ.id === keptId && (
                                  <span style={ds.originalTag}>Kept</span>
                                )}
                              </div>
                              <div style={ds.occCardCell} title={occ.cardName}>
                                {occ.cardName}
                              </div>
                              <div style={ds.occDateCell}>
                                {occ.date ? formatReportDate(occ.date) : "—"}
                              </div>
                            </div>
                          ))}

                          <div style={ds.occFooter}>
                            <span style={ds.occHint}>
                              Only the copy marked &ldquo;Kept&rdquo; will be
                              included in the export.
                            </span>
                            <button
                              type="button"
                              className="dl-ghost"
                              style={ds.cleanupBtn}
                              onClick={() => openManageModal(group)}
                            >
                              Manage copies
                            </button>
                          </div>
                        </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Pinned Footer ── */}
      <div style={ds.footer}>
        <button
          type="button"
          className="dl-ghost"
          style={ds.backBtn}
          onClick={onBackToHome}
        >
          ← Back to Home
        </button>
        <button
          type="button"
          className="dl-btn"
          style={ds.doneBtn}
          onClick={onBackToHome}
        >
          Done
        </button>
      </div>

      {/* ── Manage Copies Modal ── */}
      {managingGroup && (
        <div
          className="dl-overlay"
          style={ds.modalOverlay}
          onClick={() => setManagingGroup(null)}
        >
          <div
            className="dl-popup"
            style={ds.modalCard}
            role="dialog"
            aria-modal="true"
            aria-label="Manage duplicate copies"
            onClick={(e) => e.stopPropagation()}
          >
            <div style={ds.modalHeader}>
              <div style={{ minWidth: 0 }}>
                <div style={ds.modalTitle}>Choose Copy to Keep</div>
                <div style={ds.modalSub} title={managingGroup.fileName}>
                  {managingGroup.fileName} ·{" "}
                  {formatBytesShort(managingGroup.fileSize)}
                </div>
              </div>
              <button
                type="button"
                className="dl-ghost"
                style={ds.modalClose}
                onClick={() => setManagingGroup(null)}
                aria-label="Close manage copies modal"
              >
                ✕
              </button>
            </div>

            <div style={ds.modalHint}>
              Select which location&apos;s copy to include in your final export.
              Other copies will be excluded to match your folder structure.
            </div>

            <div className="dl-scroll" style={ds.modalList}>
              {managingGroup.occurrences.map((occ) => {
                const isSelected = pendingKeepId === occ.id;
                return (
                  <label
                    key={occ.id}
                    style={{
                      ...ds.choiceRow,
                      ...(isSelected ? ds.choiceRowActive : null),
                    }}
                  >
                    <input
                      type="radio"
                      name="kept-copy"
                      checked={isSelected}
                      onChange={() => setPendingKeepId(occ.id)}
                      style={{ accentColor: "#23B5B5", margin: 0, flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={ds.choiceTop}>
                        <span style={ds.listBadge}>{occ.listName}</span>
                        <span style={ds.choiceCard} title={occ.cardName}>
                          {occ.cardName}
                        </span>
                      </div>
                      <div
                        style={ds.choicePath}
                        title={formatFolderPath(occ, managingGroup.fileName)}
                      >
                        Path: {formatFolderPath(occ, managingGroup.fileName)}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            <div style={ds.modalFooter}>
              <button
                type="button"
                className="dl-ghost"
                style={ds.backBtn}
                onClick={() => setManagingGroup(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="dl-btn"
                style={ds.doneBtn}
                onClick={handleSaveManage}
              >
                Keep Selected Copy
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, sub, accent }) {
  return (
    <div style={ds.statCard}>
      <div style={ds.statLabel}>{label}</div>
      <div style={{ ...ds.statValue, color: accent }}>{value}</div>
      <div style={ds.statSub}>{sub}</div>
    </div>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────
const ds = {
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
  secondaryBtn: {
    background: "rgba(255,255,255,0.04)",
    color: "#e2e8f0",
    border: "1px solid rgba(255,255,255,0.14)",
    borderRadius: 999,
    padding: "7px 14px",
    fontSize: 12,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  sampleBanner: {
    marginBottom: 12,
    padding: "8px 12px",
    borderRadius: 9,
    background: "rgba(56,189,248,0.08)",
    border: "1px solid rgba(56,189,248,0.22)",
    color: "#93c5fd",
    fontSize: 11.5,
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

  // Stats
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: 8,
    marginBottom: 12,
  },
  statCard: {
    background: "rgba(255,255,255,0.025)",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: 11,
    padding: "11px 13px",
  },
  statLabel: {
    fontSize: 10,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.07em",
    color: "#64748b",
  },
  statValue: {
    fontSize: 20,
    fontWeight: 800,
    marginTop: 4,
    lineHeight: 1.1,
    fontVariantNumeric: "tabular-nums",
  },
  statSub: {
    fontSize: 11,
    color: "#94a3b8",
    marginTop: 4,
  },

  // Toolbar & Filters
  toolbar: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
    flexWrap: "wrap",
  },
  searchInput: {
    flex: 1,
    minWidth: 200,
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.09)",
    borderRadius: 9,
    padding: "8px 12px",
    fontSize: 12.5,
    color: "#e2e8f0",
    fontFamily: "inherit",
    outline: "none",
  },
  toolbarRight: {
    display: "flex",
    alignItems: "center",
    gap: 6,
  },
  textBtn: {
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.08)",
    color: "#94a3b8",
    borderRadius: 8,
    padding: "6px 10px",
    fontSize: 11.5,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  listFilterRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 12,
  },
  filterChip: {
    background: "rgba(255,255,255,0.035)",
    border: "1px solid rgba(255,255,255,0.09)",
    color: "#94a3b8",
    borderRadius: 999,
    padding: "5px 11px",
    fontSize: 11.5,
    fontWeight: 600,
    fontFamily: "inherit",
    cursor: "pointer",
  },
  filterChipActive: {
    background: "rgba(35,181,181,0.14)",
    borderColor: "rgba(35,181,181,0.5)",
    color: "#5eead4",
  },

  // Groups
  groupList: {
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  groupCard: {
    background: "rgba(255,255,255,0.025)",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 12,
    overflow: "hidden",
  },
  groupHeader: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    width: "100%",
    padding: "12px 14px",
    background: "transparent",
    border: "none",
    cursor: "pointer",
    textAlign: "left",
    fontFamily: "inherit",
  },
  catBar: {
    width: 4,
    height: 32,
    borderRadius: 4,
    flexShrink: 0,
  },
  groupTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  groupNameRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  groupName: {
    fontSize: 13.5,
    fontWeight: 700,
    color: "#f1f5f9",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    maxWidth: "100%",
  },
  copyBadge: {
    fontSize: 10.5,
    fontWeight: 700,
    padding: "2px 8px",
    borderRadius: 999,
    background: "rgba(35,181,181,0.14)",
    border: "1px solid rgba(35,181,181,0.35)",
    color: "#5eead4",
    flexShrink: 0,
  },
  catPill: {
    fontSize: 10.5,
    fontWeight: 600,
    padding: "2px 8px",
    borderRadius: 999,
    border: "1px solid",
    flexShrink: 0,
  },
  groupSub: {
    fontSize: 11.5,
    color: "#94a3b8",
    marginTop: 4,
  },
  chevron: {
    fontSize: 12,
    color: "#64748b",
    transition: "transform 0.15s ease",
    flexShrink: 0,
  },

  // Occurrences Table
  occurrencesWrap: {
    borderTop: "1px solid rgba(255,255,255,0.06)",
    background: "rgba(0,0,0,0.2)",
    padding: "8px 14px 10px",
  },
  occTableHead: {
    display: "grid",
    gridTemplateColumns: "1fr 1.2fr 88px",
    gap: 8,
    padding: "4px 6px 8px",
    fontSize: 10,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.07em",
    color: "#64748b",
    borderBottom: "1px solid rgba(255,255,255,0.05)",
  },
  occRow: {
    display: "grid",
    gridTemplateColumns: "1fr 1.2fr 88px",
    gap: 8,
    alignItems: "center",
    padding: "8px 6px",
    borderBottom: "1px solid rgba(255,255,255,0.04)",
    fontSize: 11.5,
  },
  occListCell: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    minWidth: 0,
  },
  listBadge: {
    fontSize: 11,
    fontWeight: 600,
    color: "#5eead4",
    background: "rgba(35,181,181,0.12)",
    padding: "2px 7px",
    borderRadius: 5,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  originalTag: {
    fontSize: 10,
    fontWeight: 700,
    color: "#94a3b8",
    background: "rgba(255,255,255,0.06)",
    padding: "1px 6px",
    borderRadius: 4,
    flexShrink: 0,
  },
  occCardCell: {
    color: "#e2e8f0",
    fontWeight: 500,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  occDateCell: {
    color: "#64748b",
    fontSize: 11,
    textAlign: "right",
    fontVariantNumeric: "tabular-nums",
  },
  occFooter: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingTop: 10,
    flexWrap: "wrap",
  },
  occHint: {
    fontSize: 11,
    color: "#64748b",
  },
  cleanupBtn: {
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.12)",
    color: "#cbd5e1",
    borderRadius: 8,
    padding: "5px 11px",
    fontSize: 11.5,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "inherit",
  },

  emptyState: {
    padding: "42px 20px",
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
    padding: "28px 16px",
    textAlign: "center",
    fontSize: 12.5,
    color: "#64748b",
    background: "rgba(255,255,255,0.02)",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: 10,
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

  // Manage Copies Modal
  modalOverlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(3,7,18,0.72)",
    backdropFilter: "blur(2px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    zIndex: 55,
  },
  modalCard: {
    width: "100%",
    maxWidth: 460,
    maxHeight: "90%",
    display: "flex",
    flexDirection: "column",
    background:
      "linear-gradient(168deg, #13233d 0%, #0d1a2e 62%, #0b1626 100%)",
    border: "1px solid rgba(255,255,255,0.09)",
    borderRadius: 14,
    boxShadow:
      "0 28px 60px rgba(0,0,0,0.6), 0 0 0 1px rgba(35,181,181,0.14)",
    padding: "16px 18px",
  },
  modalHeader: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 15.5,
    fontWeight: 800,
    color: "#f8fafc",
  },
  modalSub: {
    fontSize: 11.5,
    color: "#5eead4",
    marginTop: 2,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  modalClose: {
    background: "rgba(255,255,255,0.05)",
    border: "1px solid rgba(255,255,255,0.09)",
    color: "#94a3b8",
    borderRadius: 8,
    width: 28,
    height: 28,
    fontSize: 12,
    cursor: "pointer",
    flexShrink: 0,
    fontFamily: "inherit",
  },
  modalHint: {
    fontSize: 11.5,
    color: "#94a3b8",
    lineHeight: 1.5,
    marginBottom: 10,
  },
  modalList: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    maxHeight: 250,
    paddingRight: 2,
  },
  choiceRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "10px 12px",
    borderRadius: 10,
    background: "rgba(255,255,255,0.025)",
    border: "1px solid rgba(255,255,255,0.07)",
    cursor: "pointer",
  },
  choiceRowActive: {
    background: "rgba(35,181,181,0.12)",
    borderColor: "rgba(35,181,181,0.5)",
  },
  choiceTop: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    minWidth: 0,
  },
  choiceCard: {
    fontSize: 12.5,
    fontWeight: 600,
    color: "#f1f5f9",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  choicePath: {
    fontSize: 10.5,
    color: "#64748b",
    marginTop: 4,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  modalFooter: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 14,
    paddingTop: 12,
    borderTop: "1px solid rgba(255,255,255,0.07)",
  },
};
