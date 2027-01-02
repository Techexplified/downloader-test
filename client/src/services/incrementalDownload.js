// ─── Incremental Download state & helpers ────────────────────────────────────
// Stores a compact `lastExportedAt` watermark in Trello `member/private`
// pluginData (syncs per member across devices within Trello's 4 KB limit) and
// mirrors exact `exportedIds` in `localStorage` so filtered exports don't hide
// unexported files on the same browser.
// When a backend database is added later, swap these functions for API calls.

const INCREMENTAL_PLUGIN_KEY = "downloader_incremental_v1";
const INCREMENTAL_LS_KEY = "td_incremental_state_v1";

function getStorage() {
  return globalThis.window?.localStorage ?? globalThis.localStorage ?? null;
}

function readLocalMap() {
  try {
    const storage = getStorage();
    if (!storage) return {};
    const raw = storage.getItem(INCREMENTAL_LS_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalMap(map) {
  try {
    const storage = getStorage();
    if (!storage) return;
    storage.setItem(INCREMENTAL_LS_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

export async function loadIncrementalState(trello, boardId) {
  const key = boardId || "local";
  const localEntry = readLocalMap()[key] || null;
  let pluginEntry = null;

  if (trello) {
    try {
      const stored = await trello.get(
        "member",
        "private",
        INCREMENTAL_PLUGIN_KEY,
      );
      if (stored && typeof stored === "object") {
        pluginEntry = stored[key] || null;
      }
    } catch {
      // Fallback to localStorage only
    }
  }

  if (!pluginEntry && !localEntry) {
    return {
      lastExportedAt: null,
      lastExportFileName: null,
      lastExportCount: 0,
      exportedIds: [],
    };
  }

  const pluginTime = pluginEntry?.lastExportedAt
    ? new Date(pluginEntry.lastExportedAt).getTime()
    : 0;
  const localTime = localEntry?.lastExportedAt
    ? new Date(localEntry.lastExportedAt).getTime()
    : 0;
  const newer = pluginTime > localTime ? pluginEntry : localEntry || pluginEntry;

  return {
    lastExportedAt: newer?.lastExportedAt || null,
    lastExportFileName: newer?.lastExportFileName || null,
    lastExportCount: newer?.lastExportCount || 0,
    exportedIds: Array.isArray(localEntry?.exportedIds)
      ? localEntry.exportedIds
      : [],
  };
}

export async function recordBoardExport(
  trello,
  boardId,
  { exportedItemIds = [], fileName = "trello-attachments.zip" },
) {
  if (!Array.isArray(exportedItemIds) || exportedItemIds.length === 0) {
    return loadIncrementalState(trello, boardId);
  }

  const key = boardId || "local";
  const nowIso = new Date().toISOString();

  const localMap = readLocalMap();
  const prev = localMap[key] || {};
  const mergedIds = Array.from(
    new Set([...(prev.exportedIds || []), ...exportedItemIds]),
  );

  const nextLocal = {
    lastExportedAt: nowIso,
    lastExportFileName: fileName,
    lastExportCount: exportedItemIds.length,
    exportedIds: mergedIds,
  };
  localMap[key] = nextLocal;
  writeLocalMap(localMap);

  if (trello) {
    try {
      const existing =
        (await trello.get("member", "private", INCREMENTAL_PLUGIN_KEY)) || {};
      await trello.set("member", "private", INCREMENTAL_PLUGIN_KEY, {
        ...existing,
        [key]: {
          lastExportedAt: nowIso,
          lastExportFileName: fileName,
          lastExportCount: exportedItemIds.length,
        },
      });
    } catch {
      // Best-effort pluginData write
    }
  }

  return nextLocal;
}

export async function resetIncrementalState(trello, boardId) {
  const key = boardId || "local";
  const localMap = readLocalMap();
  delete localMap[key];
  writeLocalMap(localMap);

  if (trello) {
    try {
      const existing =
        (await trello.get("member", "private", INCREMENTAL_PLUGIN_KEY)) || {};
      if (existing[key]) {
        const next = { ...existing };
        delete next[key];
        await trello.set("member", "private", INCREMENTAL_PLUGIN_KEY, next);
      }
    } catch {
      // Best-effort
    }
  }

  return {
    lastExportedAt: null,
    lastExportFileName: null,
    lastExportCount: 0,
    exportedIds: [],
  };
}

/**
 * Filters board attachments to only those added/not yet exported since the
 * last recorded export.
 */
export function getIncrementalAttachments(attachments, state) {
  if (!attachments?.length) return [];

  const exportedIds = state?.exportedIds;
  if (Array.isArray(exportedIds) && exportedIds.length > 0) {
    const seen = new Set(exportedIds);
    return attachments.filter((att) => !seen.has(att.id));
  }

  if (state?.lastExportedAt) {
    const cutoff = new Date(state.lastExportedAt).getTime();
    if (!Number.isNaN(cutoff)) {
      return attachments.filter((att) => {
        if (!att.date) return false;
        const t = new Date(att.date).getTime();
        return !Number.isNaN(t) && t > cutoff;
      });
    }
  }

  return attachments;
}

/**
 * Sample unexported attachments shown when previewing outside Trello.
 */
export function createSeedIncrementalAttachments() {
  return [
    {
      id: "inc_seed_1",
      name: "Q2_Roadmap_Draft.pdf",
      bytes: 1648200,
      mimeType: "application/pdf",
      listName: "In Progress",
      cardName: "Product Strategy Q2",
      date: "2027-01-01T14:20:00.000Z",
      url: "#",
    },
    {
      id: "inc_seed_2",
      name: "onboarding-banner-new.png",
      bytes: 742100,
      mimeType: "image/png",
      listName: "To Do",
      cardName: "Welcome Flow Refresh",
      date: "2027-01-01T11:05:00.000Z",
      url: "#",
    },
    {
      id: "inc_seed_3",
      name: "API_Endpoints_Spec.docx",
      bytes: 318400,
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      listName: "Review",
      cardName: "Backend Sync",
      date: "2026-12-31T18:40:00.000Z",
      url: "#",
    },
  ];
}
