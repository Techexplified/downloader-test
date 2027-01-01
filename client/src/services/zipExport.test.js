import test from "node:test";
import assert from "node:assert/strict";
import {
  executeZipPlan,
  getDuplicateKey,
  planZipExport,
} from "./zipExport.js";
import { findDuplicateGroups } from "./duplicateSummary.js";
import { buildExportReportFromRun } from "./exportReports.js";

const MB = 1024 * 1024;

function makeAtt(overrides) {
  return {
    id: overrides.id || `att_${Math.random().toString(36).slice(2, 8)}`,
    name: "Report.pdf",
    bytes: 2 * MB,
    listName: "To Do",
    cardName: "Card 1",
    mimeType: "application/pdf",
    ...overrides,
  };
}

test("Skip duplicates ON: skips matching name+size, keeps different size and renames collision", () => {
  const input = [
    makeAtt({ id: "1", name: "Report.pdf", bytes: 2 * MB }),
    makeAtt({ id: "2", name: "Report.pdf", bytes: 2 * MB }),
    makeAtt({ id: "3", name: "Report.pdf", bytes: 5 * MB }),
  ];

  const plan = planZipExport(input, {
    skipDuplicates: true,
    splitByList: false,
    splitByCard: false,
  });

  assert.equal(plan.skippedDuplicateCount, 1);
  assert.deepEqual(
    plan.entries.map((e) => ({ id: e.att.id, path: e.targetPath })),
    [
      { id: "1", path: "Report.pdf" },
      { id: "3", path: "Report (2).pdf" },
    ],
  );
});

test("Skip duplicates OFF: includes all attachments and adds numbered suffixes on collision", () => {
  const input = [
    makeAtt({ id: "1", name: "Report.pdf", bytes: 2 * MB }),
    makeAtt({ id: "2", name: "Report.pdf", bytes: 2 * MB }),
    makeAtt({ id: "3", name: "Report.pdf", bytes: 5 * MB }),
  ];

  const plan = planZipExport(input, {
    skipDuplicates: false,
    splitByList: false,
    splitByCard: false,
  });

  assert.equal(plan.skippedDuplicateCount, 0);
  assert.deepEqual(
    plan.entries.map((e) => ({ id: e.att.id, path: e.targetPath })),
    [
      { id: "1", path: "Report.pdf" },
      { id: "2", path: "Report (2).pdf" },
      { id: "3", path: "Report (3).pdf" },
    ],
  );
});

test("Case-insensitive filename matching for both duplicate detection and path collisions", () => {
  const input = [
    makeAtt({ id: "1", name: "report.pdf", bytes: 2 * MB }),
    makeAtt({ id: "2", name: "REPORT.PDF", bytes: 2 * MB }),
  ];

  const onPlan = planZipExport(input, {
    skipDuplicates: true,
    splitByList: false,
    splitByCard: false,
  });
  assert.equal(onPlan.skippedDuplicateCount, 1);
  assert.deepEqual(
    onPlan.entries.map((e) => e.targetPath),
    ["report.pdf"],
  );

  const offPlan = planZipExport(input, {
    skipDuplicates: false,
    splitByList: false,
    splitByCard: false,
  });
  assert.equal(offPlan.skippedDuplicateCount, 0);
  assert.deepEqual(
    offPlan.entries.map((e) => e.targetPath),
    ["report.pdf", "REPORT (2).PDF"],
  );
});

test("Handles filenames without extensions and dotfiles", () => {
  const input = [
    makeAtt({ id: "1", name: "README", bytes: 100 }),
    makeAtt({ id: "2", name: "README", bytes: 200 }),
    makeAtt({ id: "3", name: ".env", bytes: 50 }),
    makeAtt({ id: "4", name: ".env", bytes: 60 }),
  ];

  const plan = planZipExport(input, {
    skipDuplicates: true,
    splitByList: false,
    splitByCard: false,
  });

  assert.deepEqual(
    plan.entries.map((e) => e.targetPath),
    ["README", "README (2)", ".env", ".env (2)"],
  );
});

test("Handles existing numbered filenames without double-numbering", () => {
  const input = [
    makeAtt({ id: "1", name: "Report.pdf", bytes: 100 }),
    makeAtt({ id: "2", name: "Report (2).pdf", bytes: 200 }),
    makeAtt({ id: "3", name: "Report.pdf", bytes: 300 }),
    makeAtt({ id: "4", name: "Report (2).pdf", bytes: 400 }),
  ];

  const plan = planZipExport(input, {
    skipDuplicates: true,
    splitByList: false,
    splitByCard: false,
  });

  assert.deepEqual(
    plan.entries.map((e) => e.targetPath),
    ["Report.pdf", "Report (2).pdf", "Report (3).pdf", "Report (4).pdf"],
  );
});

test("Missing file sizes are never assumed to be duplicates, and still avoid path collisions", () => {
  const input = [
    makeAtt({ id: "1", name: "Notes.txt", bytes: undefined }),
    makeAtt({ id: "2", name: "Notes.txt", bytes: null }),
    makeAtt({ id: "3", name: "Notes.txt", bytes: Number.NaN }),
  ];

  for (const att of input) {
    assert.equal(getDuplicateKey(att), null);
  }

  const groups = findDuplicateGroups(input);
  assert.equal(groups.length, 0);

  const plan = planZipExport(input, {
    skipDuplicates: true,
    splitByList: false,
    splitByCard: false,
  });
  assert.equal(plan.skippedDuplicateCount, 0);
  assert.deepEqual(
    plan.entries.map((e) => e.targetPath),
    ["Notes.txt", "Notes (2).txt", "Notes (3).txt"],
  );
});

test("Preserves list and card folder structure while avoiding collisions per folder", () => {
  const input = [
    makeAtt({
      id: "1",
      name: "Spec.pdf",
      bytes: 1000,
      listName: "Backlog",
      cardName: "Auth",
    }),
    makeAtt({
      id: "2",
      name: "Spec.pdf",
      bytes: 2000,
      listName: "Doing",
      cardName: "Payments",
    }),
    makeAtt({
      id: "3",
      name: "Spec.pdf",
      bytes: 3000,
      listName: "Doing",
      cardName: "Payments",
    }),
  ];

  const plan = planZipExport(input, {
    skipDuplicates: true,
    splitByList: true,
    splitByCard: true,
  });

  assert.deepEqual(
    plan.entries.map((e) => e.targetPath),
    [
      "Backlog/Auth/Spec.pdf",
      "Doing/Payments/Spec.pdf",
      "Doing/Payments/Spec (2).pdf",
    ],
  );
});

test("Duplicate Summary and ZIP export agree on duplicate rules", () => {
  const input = [
    makeAtt({ id: "1", name: "Deck.pdf", bytes: 500 }),
    makeAtt({ id: "2", name: "deck.pdf", bytes: 500 }),
    makeAtt({ id: "3", name: "Deck.pdf", bytes: 900 }),
    makeAtt({ id: "4", name: "Unknown.bin", bytes: undefined }),
    makeAtt({ id: "5", name: "Unknown.bin", bytes: undefined }),
  ];

  const groups = findDuplicateGroups(input);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].fileName, "Deck.pdf");
  assert.equal(groups[0].extraCopies, 1);

  const plan = planZipExport(input, {
    skipDuplicates: true,
    splitByList: false,
    splitByCard: false,
  });
  assert.equal(plan.skippedDuplicateCount, 1);
  assert.equal(plan.entries.length, 4);
});

test("Concurrent downloads never overwrite each other and report counts accurately", async () => {
  const input = [
    makeAtt({ id: "1", name: "Report.pdf", bytes: 2 * MB }),
    makeAtt({ id: "2", name: "Report.pdf", bytes: 2 * MB }),
    makeAtt({ id: "3", name: "Report.pdf", bytes: 5 * MB }),
    makeAtt({ id: "4", name: "Broken.pdf", bytes: 1 * MB }),
  ];

  const plan = planZipExport(input, {
    skipDuplicates: false,
    splitByList: false,
    splitByCard: false,
  });

  const written = new Map();
  const fakeZip = {
    file(path, data) {
      written.set(path, data);
    },
  };

  // Deliberately resolve later items faster than earlier items
  const delays = { 1: 30, 2: 5, 3: 15, 4: 10 };
  const result = await executeZipPlan({
    entries: plan.entries,
    zip: fakeZip,
    fetchBlob: async (att) => {
      await new Promise((r) => setTimeout(r, delays[att.id]));
      if (att.id === "4") return null;
      return `blob-${att.id}`;
    },
  });

  assert.equal(written.size, 3);
  assert.equal(written.get("Report.pdf"), "blob-1");
  assert.equal(written.get("Report (2).pdf"), "blob-2");
  assert.equal(written.get("Report (3).pdf"), "blob-3");
  assert.equal(result.includedItems.length, 3);
  assert.equal(result.failedCount, 1);

  const report = buildExportReportFromRun({
    boardId: "b1",
    boardName: "Test Board",
    items: result.includedItems,
    format: "ZIP",
    fileName: "trello-attachments.zip",
    folderStructure: "Flat",
    durationSeconds: 2,
    isFiltered: false,
    getCategory: () => "PDFs",
    skippedDuplicatesCount: plan.skippedDuplicateCount,
    failedCount: result.failedCount,
  });

  assert.equal(report.fileCount, 3);
  assert.equal(report.skippedDuplicatesCount, 0);
  assert.equal(report.failedCount, 1);
  assert.equal(report.totalBytes, 9 * MB);
});
