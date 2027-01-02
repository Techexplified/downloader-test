import test from "node:test";
import assert from "node:assert/strict";
import { runZipExportFlow } from "./zipExport.js";
import {
  getIncrementalAttachments,
  loadIncrementalState,
  recordBoardExport,
  resetIncrementalState,
} from "./incrementalDownload.js";
import { buildExportReportFromRun } from "./exportReports.js";

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
}

function createFakeZip({ failGenerate = false, onGenerate } = {}) {
  const files = new Map();
  return {
    files,
    file(path, data) {
      files.set(path, data);
    },
    async generateAsync() {
      if (onGenerate) await onGenerate();
      if (failGenerate) throw new Error("ZIP compression failed");
      return new Blob(["zip-bytes"]);
    },
  };
}

function makeBoardItems() {
  return [
    {
      id: "att_1",
      name: "Spec.pdf",
      bytes: 1000,
      listName: "To Do",
      cardName: "Card A",
      mimeType: "application/pdf",
      date: "2027-01-01T10:00:00.000Z",
    },
    {
      id: "att_2",
      name: "Diagram.png",
      bytes: 2000,
      listName: "To Do",
      cardName: "Card B",
      mimeType: "image/png",
      date: "2027-01-01T11:00:00.000Z",
    },
    {
      id: "att_3",
      name: "Notes.txt",
      bytes: 500,
      listName: "Done",
      cardName: "Card C",
      mimeType: "text/plain",
      date: "2027-01-01T12:00:00.000Z",
    },
  ];
}

test("All files download successfully: all marked exported, Incremental becomes empty", async () => {
  const origStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const items = makeBoardItems();
    let downloaded = false;

    const result = await runZipExportFlow({
      itemsToDownload: items,
      skipDuplicates: true,
      createZip: async () => createFakeZip(),
      fetchBlob: async (att) => `blob-${att.id}`,
      triggerDownload: () => {
        downloaded = true;
      },
      onComplete: async ({ includedItems, failedCount, skippedDuplicateCount }) => {
        const report = buildExportReportFromRun({
          boardId: "b1",
          boardName: "Board 1",
          items: includedItems,
          format: "ZIP",
          fileName: "trello-attachments.zip",
          folderStructure: "By Card",
          durationSeconds: 2,
          isFiltered: false,
          getCategory: () => "Documents",
          skippedDuplicatesCount: skippedDuplicateCount,
          failedCount,
        });
        assert.equal(report.fileCount, 3);
        assert.equal(report.failedCount, 0);
        assert.equal(report.skippedDuplicatesCount, 0);

        await recordBoardExport(null, "b1", {
          exportedItemIds: includedItems.map((i) => i.id),
          fileName: report.fileName,
        });
      },
    });

    assert.equal(result.status, "completed");
    assert.equal(downloaded, true);

    const state = await loadIncrementalState(null, "b1");
    assert.deepEqual(state.exportedIds, ["att_1", "att_2", "att_3"]);
    assert.deepEqual(getIncrementalAttachments(items, state), []);
  } finally {
    await resetIncrementalState(null, "b1");
    globalThis.localStorage = origStorage;
  }
});

test("Some files fail: only succeeded files are marked exported and failed files remain in Incremental for retry", async () => {
  const origStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const items = makeBoardItems();

    await runZipExportFlow({
      itemsToDownload: items,
      skipDuplicates: true,
      createZip: async () => createFakeZip(),
      fetchBlob: async (att) => (att.id === "att_2" ? null : `blob-${att.id}`),
      triggerDownload: () => {},
      onComplete: async ({ includedItems, failedCount, skippedDuplicateCount }) => {
        const report = buildExportReportFromRun({
          boardId: "b1",
          boardName: "Board 1",
          items: includedItems,
          format: "ZIP",
          fileName: "trello-attachments.zip",
          folderStructure: "By Card",
          durationSeconds: 2,
          isFiltered: false,
          getCategory: () => "Documents",
          skippedDuplicatesCount: skippedDuplicateCount,
          failedCount,
        });
        assert.equal(report.fileCount, 2);
        assert.equal(report.failedCount, 1);
        assert.equal(report.skippedDuplicatesCount, 0);

        await recordBoardExport(null, "b1", {
          exportedItemIds: includedItems.map((i) => i.id),
          fileName: report.fileName,
        });
      },
    });

    let state = await loadIncrementalState(null, "b1");
    const remaining = getIncrementalAttachments(items, state);
    assert.deepEqual(
      remaining.map((a) => a.id),
      ["att_2"],
    );

    // Retry the failed file and verify it succeeds and clears Incremental
    await runZipExportFlow({
      itemsToDownload: remaining,
      skipDuplicates: true,
      createZip: async () => createFakeZip(),
      fetchBlob: async (att) => `blob-${att.id}`,
      triggerDownload: () => {},
      onComplete: async ({ includedItems }) => {
        await recordBoardExport(null, "b1", {
          exportedItemIds: includedItems.map((i) => i.id),
          fileName: "trello-incremental-attachments.zip",
        });
      },
    });

    state = await loadIncrementalState(null, "b1");
    assert.deepEqual(getIncrementalAttachments(items, state), []);
  } finally {
    globalThis.localStorage = origStorage;
  }
});

test("All files fail: tracking is not updated and all files remain in Incremental", async () => {
  const origStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const items = makeBoardItems();
    let completeCalled = false;
    let downloaded = false;

    const result = await runZipExportFlow({
      itemsToDownload: items,
      skipDuplicates: true,
      createZip: async () => createFakeZip(),
      fetchBlob: async () => null,
      triggerDownload: () => {
        downloaded = true;
      },
      onComplete: async () => {
        completeCalled = true;
      },
    });

    assert.equal(result.status, "all_failed");
    assert.equal(result.failedCount, 3);
    assert.equal(completeCalled, false);
    assert.equal(downloaded, false);

    const state = await loadIncrementalState(null, "b1");
    assert.equal(state.lastExportedAt, null);
    assert.deepEqual(
      getIncrementalAttachments(items, state).map((a) => a.id),
      ["att_1", "att_2", "att_3"],
    );
  } finally {
    globalThis.localStorage = origStorage;
  }
});

test("Some files skipped as duplicates: skipped duplicates remain unexported and counts stay separate", async () => {
  const origStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const items = [
      { id: "att_1", name: "Report.pdf", bytes: 2048, listName: "L1", cardName: "C1" },
      { id: "att_2", name: "Report.pdf", bytes: 2048, listName: "L2", cardName: "C2" },
      { id: "att_3", name: "Other.pdf", bytes: 1024, listName: "L1", cardName: "C1" },
    ];

    await runZipExportFlow({
      itemsToDownload: items,
      skipDuplicates: true,
      createZip: async () => createFakeZip(),
      fetchBlob: async (att) => `blob-${att.id}`,
      triggerDownload: () => {},
      onComplete: async ({ includedItems, failedCount, skippedDuplicateCount }) => {
        const report = buildExportReportFromRun({
          boardId: "b1",
          boardName: "Board 1",
          items: includedItems,
          format: "ZIP",
          fileName: "trello-attachments.zip",
          folderStructure: "By Card",
          durationSeconds: 1,
          isFiltered: false,
          getCategory: () => "PDFs",
          skippedDuplicatesCount: skippedDuplicateCount,
          failedCount,
        });
        assert.equal(report.fileCount, 2);
        assert.equal(report.skippedDuplicatesCount, 1);
        assert.equal(report.failedCount, 0);

        await recordBoardExport(null, "b1", {
          exportedItemIds: includedItems.map((i) => i.id),
          fileName: report.fileName,
        });
      },
    });

    const state = await loadIncrementalState(null, "b1");
    assert.deepEqual(state.exportedIds, ["att_1", "att_3"]);
    assert.deepEqual(
      getIncrementalAttachments(items, state).map((a) => a.id),
      ["att_2"],
    );
  } finally {
    globalThis.localStorage = origStorage;
  }
});

test("User cancels during download or ZIP generation: tracking is not updated", async () => {
  const origStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const items = makeBoardItems();

    // Case A: Cancel during fetch
    const ctrl1 = new AbortController();
    let complete1 = false;
    await assert.rejects(
      () =>
        runZipExportFlow({
          itemsToDownload: items,
          signal: ctrl1.signal,
          createZip: async () => createFakeZip(),
          fetchBlob: async (att) => {
            if (att.id === "att_2") ctrl1.abort();
            if (ctrl1.signal.aborted) {
              const e = new Error("Aborted");
              e.name = "AbortError";
              throw e;
            }
            return `blob-${att.id}`;
          },
          triggerDownload: () => {},
          onComplete: async () => {
            complete1 = true;
          },
        }),
      { name: "AbortError" },
    );
    assert.equal(complete1, false);

    // Case B: Cancel during ZIP generation
    const ctrl2 = new AbortController();
    let downloaded2 = false;
    let complete2 = false;
    await assert.rejects(
      () =>
        runZipExportFlow({
          itemsToDownload: items,
          signal: ctrl2.signal,
          createZip: async () =>
            createFakeZip({
              onGenerate: async () => {
                ctrl2.abort();
              },
            }),
          fetchBlob: async (att) => `blob-${att.id}`,
          triggerDownload: () => {
            downloaded2 = true;
          },
          onComplete: async () => {
            complete2 = true;
          },
        }),
      { name: "AbortError" },
    );
    assert.equal(downloaded2, false);
    assert.equal(complete2, false);

    const state = await loadIncrementalState(null, "b1");
    assert.equal(state.lastExportedAt, null);
    assert.deepEqual(getIncrementalAttachments(items, state).length, 3);
  } finally {
    globalThis.localStorage = origStorage;
  }
});

test("ZIP generation fails: tracking is not updated and download is not triggered", async () => {
  const origStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const items = makeBoardItems();
    let downloaded = false;
    let completed = false;

    await assert.rejects(
      () =>
        runZipExportFlow({
          itemsToDownload: items,
          createZip: async () => createFakeZip({ failGenerate: true }),
          fetchBlob: async (att) => `blob-${att.id}`,
          triggerDownload: () => {
            downloaded = true;
          },
          onComplete: async () => {
            completed = true;
          },
        }),
      /ZIP compression failed/,
    );

    assert.equal(downloaded, false);
    assert.equal(completed, false);
    const state = await loadIncrementalState(null, "b1");
    assert.equal(state.lastExportedAt, null);
  } finally {
    globalThis.localStorage = origStorage;
  }
});

test("CSV and HTML exports (empty exportedItemIds) do not change attachment download tracking", async () => {
  const origStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const items = makeBoardItems();

    // Simulate CSV / HTML export calling recordBoardExport with []
    const afterCsv = await recordBoardExport(null, "b1", {
      exportedItemIds: [],
      fileName: "trello-attachments-manifest.csv",
    });
    const afterHtml = await recordBoardExport(null, "b1", {
      exportedItemIds: [],
      fileName: "trello-attachments-index.html",
    });

    assert.equal(afterCsv.lastExportedAt, null);
    assert.deepEqual(afterCsv.exportedIds, []);
    assert.equal(afterHtml.lastExportedAt, null);
    assert.deepEqual(
      getIncrementalAttachments(items, afterHtml).map((a) => a.id),
      ["att_1", "att_2", "att_3"],
    );
  } finally {
    globalThis.localStorage = origStorage;
  }
});
