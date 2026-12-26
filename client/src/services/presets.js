// ─── Member-private Presets storage (Trello pluginData + localStorage fallback) ─
// Each Trello member has their own private presets via `member` / `private` scope.
// When a backend database is added later, swap these async functions for API calls.

const PRESETS_KEY = "downloader_presets_v1";
const LOCAL_STORAGE_KEY = "td_member_presets_v1";

async function readAllPresetsRaw(trello) {
  if (trello) {
    try {
      const stored = await trello.get("member", "private", PRESETS_KEY);
      if (Array.isArray(stored)) return stored;
    } catch {
      // Fall back to localStorage if Trello pluginData is unavailable
    }
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeAllPresetsRaw(trello, list) {
  if (trello) {
    try {
      await trello.set("member", "private", PRESETS_KEY, list);
    } catch {
      // Best-effort; still mirror in localStorage
    }
  }
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadBoardPresets(trello, boardId) {
  const all = await readAllPresetsRaw(trello);
  const targetBoard = boardId || "local";
  return all.filter((p) => (p.boardId || "local") === targetBoard);
}

export async function saveBoardPreset(trello, boardId, preset) {
  const all = await readAllPresetsRaw(trello);
  const next = [preset, ...all.filter((p) => p.id !== preset.id)];
  await writeAllPresetsRaw(trello, next);
  const targetBoard = boardId || "local";
  return next.filter((p) => (p.boardId || "local") === targetBoard);
}

export async function deleteBoardPreset(trello, boardId, presetId) {
  const all = await readAllPresetsRaw(trello);
  const next = all.filter((p) => p.id !== presetId);
  await writeAllPresetsRaw(trello, next);
  const targetBoard = boardId || "local";
  return next.filter((p) => (p.boardId || "local") === targetBoard);
}

export function buildPresetRecord({ name, boardId, boardName, config }) {
  return {
    id: `preset_${Date.now()}`,
    name: name.trim(),
    boardId: boardId || "local",
    boardName: boardName || "Current Board",
    createdAt: new Date().toISOString(),
    config: {
      selectedTypes: config.selectedTypes || [],
      datePreset: config.datePreset || "all",
      customFrom: config.customFrom || "",
      customTo: config.customTo || "",
      selectedLists: config.selectedLists || [],
      selectedLabels: config.selectedLabels || [],
      selectedMembers: config.selectedMembers || [],
      selectedCard: config.selectedCard || "",
      selectedDue: config.selectedDue || [],
      splitByList: !!config.splitByList,
      splitByCard: !!config.splitByCard,
      skipDuplicates: config.skipDuplicates !== false,
      formatChoice: config.formatChoice || "zip",
    },
  };
}
