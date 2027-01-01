// ─── Backend-ready Duplicate Summary service & mock seed ─────────────────────
// When the backend is ready, replace client-side grouping / seed data with:
//   GET  /api/boards/:boardId/duplicates        -> list duplicate attachment groups
//   POST /api/boards/:boardId/duplicates/clean  -> remove selected duplicate copies

import { formatBytesShort } from "./exportReports.js";
import { getDuplicateKey } from "./zipExport.js";

function csvCell(value) {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/**
 * Groups live board attachments that share the same filename (case-insensitive)
 * and known file size into duplicate groups. Attachments with missing sizes are
 * never assumed to be duplicates.
 */
export function findDuplicateGroups(attachments, getCategory) {
  if (!attachments?.length) return [];

  const buckets = new Map();
  for (const att of attachments) {
    const key = getDuplicateKey(att);
    if (!key) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(att);
  }

  const groups = [];
  for (const [key, items] of buckets.entries()) {
    if (items.length < 2) continue;
    const first = items[0];
    const fileSize = first.bytes || 0;
    const extraCopies = items.length - 1;
    const lists = Array.from(
      new Set(items.map((i) => i.listName || "Unknown List")),
    );
    const cards = Array.from(
      new Set(items.map((i) => i.cardName || "Unknown Card")),
    );

    groups.push({
      id: `dup_${key}`,
      fileName: first.name || first.id,
      mimeType: first.mimeType || "application/octet-stream",
      category: getCategory ? getCategory(first.mimeType) : "Documents",
      fileSize,
      copyCount: items.length,
      extraCopies,
      reclaimableBytes: fileSize * extraCopies,
      lists,
      cards,
      occurrences: items.map((i) => ({
        id: i.id,
        listId: i.listId,
        listName: i.listName || "Unknown List",
        cardId: i.cardId,
        cardName: i.cardName || "Unknown Card",
        date: i.date || null,
        url: i.url || "",
      })),
      isMock: false,
    });
  }

  return groups.sort(
    (a, b) =>
      b.reclaimableBytes - a.reclaimableBytes || b.copyCount - a.copyCount,
  );
}

/**
 * Sample duplicate attachment groups shown when no live board data is loaded
 * (e.g. local preview) until the backend API is connected.
 */
export function createSeedDuplicates(boardName = "Product Board") {
  return [
    {
      id: "dup_seed_1",
      fileName: "Brand_Guidelines_v3.pdf",
      mimeType: "application/pdf",
      category: "PDFs",
      fileSize: 2457600,
      copyCount: 3,
      extraCopies: 2,
      reclaimableBytes: 4915200,
      lists: ["To Do", "In Progress", "Review"],
      cards: [
        "Homepage Redesign",
        "Marketing Deck Assets",
        "Partner Onboarding Kit",
      ],
      occurrences: [
        {
          id: "occ_1a",
          listId: "l1",
          listName: "To Do",
          cardId: "c1",
          cardName: "Homepage Redesign",
          date: "2025-03-10T09:15:00.000Z",
          url: "#",
        },
        {
          id: "occ_1b",
          listId: "l2",
          listName: "In Progress",
          cardId: "c2",
          cardName: "Marketing Deck Assets",
          date: "2025-03-11T14:40:00.000Z",
          url: "#",
        },
        {
          id: "occ_1c",
          listId: "l3",
          listName: "Review",
          cardId: "c3",
          cardName: "Partner Onboarding Kit",
          date: "2025-03-12T11:05:00.000Z",
          url: "#",
        },
      ],
      isMock: true,
      boardName,
    },
    {
      id: "dup_seed_2",
      fileName: "hero-banner-desktop.png",
      mimeType: "image/png",
      category: "Images",
      fileSize: 892416,
      copyCount: 4,
      extraCopies: 3,
      reclaimableBytes: 2677248,
      lists: ["To Do", "Done"],
      cards: [
        "Landing Page Hero",
        "Release Notes Q1",
        "Social Promo Graphics",
        "App Store Screenshots",
      ],
      occurrences: [
        {
          id: "occ_2a",
          listId: "l1",
          listName: "To Do",
          cardId: "c4",
          cardName: "Landing Page Hero",
          date: "2025-03-04T10:20:00.000Z",
          url: "#",
        },
        {
          id: "occ_2b",
          listId: "l1",
          listName: "To Do",
          cardId: "c5",
          cardName: "Release Notes Q1",
          date: "2025-03-05T16:00:00.000Z",
          url: "#",
        },
        {
          id: "occ_2c",
          listId: "l4",
          listName: "Done",
          cardId: "c6",
          cardName: "Social Promo Graphics",
          date: "2025-03-07T08:30:00.000Z",
          url: "#",
        },
        {
          id: "occ_2d",
          listId: "l4",
          listName: "Done",
          cardId: "c7",
          cardName: "App Store Screenshots",
          date: "2025-03-09T13:12:00.000Z",
          url: "#",
        },
      ],
      isMock: true,
      boardName,
    },
    {
      id: "dup_seed_3",
      fileName: "Q1_Launch_Checklist.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      category: "Spreadsheets",
      fileSize: 184320,
      copyCount: 2,
      extraCopies: 1,
      reclaimableBytes: 184320,
      lists: ["In Progress", "Done"],
      cards: ["Sprint 14 QA", "Release Sign-off"],
      occurrences: [
        {
          id: "occ_3a",
          listId: "l2",
          listName: "In Progress",
          cardId: "c8",
          cardName: "Sprint 14 QA",
          date: "2025-03-01T12:00:00.000Z",
          url: "#",
        },
        {
          id: "occ_3b",
          listId: "l4",
          listName: "Done",
          cardId: "c9",
          cardName: "Release Sign-off",
          date: "2025-03-03T17:45:00.000Z",
          url: "#",
        },
      ],
      isMock: true,
      boardName,
    },
  ];
}

export function downloadDuplicatesCsv(groups, boardName = "board") {
  const headers = [
    "File Name",
    "Category",
    "Copies",
    "File Size",
    "Extra Size",
    "List",
    "Card",
    "Uploaded On",
  ];
  const rows = [];
  for (const g of groups) {
    for (const occ of g.occurrences) {
      rows.push([
        g.fileName,
        g.category,
        g.copyCount,
        formatBytesShort(g.fileSize),
        formatBytesShort(g.reclaimableBytes),
        occ.listName,
        occ.cardName,
        occ.date || "",
      ]);
    }
  }
  const csv = [headers, ...rows]
    .map((r) => r.map(csvCell).join(","))
    .join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${boardName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-duplicates.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
