// ─── Pure duplicate detection & ZIP filename collision helpers ──────────────
// Duplicate detection (same file = case-insensitive filename + exact size) is
// intentionally separate from ZIP path collision handling (renaming clashing
// destination paths with numbered suffixes before the extension).

export function sanitizePathSegment(name) {
  const raw = String(name || "file");
  let cleaned = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const code = raw.charCodeAt(i);
    if (
      code < 32 ||
      ch === "/" ||
      ch === "\\" ||
      ch === "?" ||
      ch === "%" ||
      ch === "*" ||
      ch === ":" ||
      ch === "|" ||
      ch === '"' ||
      ch === "<" ||
      ch === ">"
    ) {
      cleaned += "_";
    } else {
      cleaned += ch;
    }
  }
  return (cleaned || "file").slice(0, 200);
}

/**
 * Returns true if the attachment has a known, non-negative numeric byte size.
 * Missing sizes (null, undefined, NaN, negative) must not be assumed equal.
 */
export function hasKnownFileSize(att) {
  return (
    typeof att?.bytes === "number" &&
    Number.isFinite(att.bytes) &&
    att.bytes >= 0
  );
}

/**
 * Returns a canonical duplicate key (`lowercase_name::bytes`) or `null` if
 * the attachment has no name or its file size is missing.
 */
export function getDuplicateKey(att) {
  const rawName = (att?.name || att?.id || "").trim();
  if (!rawName || !hasKnownFileSize(att)) return null;
  return `${rawName.toLowerCase()}::${att.bytes}`;
}

export function splitFileName(fileName) {
  const lastDot = fileName.lastIndexOf(".");
  if (lastDot <= 0) {
    return { stem: fileName, ext: "" };
  }
  return {
    stem: fileName.slice(0, lastDot),
    ext: fileName.slice(lastDot),
  };
}

/**
 * Reserves a unique ZIP entry path inside `usedPathsLower` (case-insensitive)
 * by appending ` (2)`, ` (3)`, ... before the extension when needed.
 */
export function reserveUniqueZipPath(usedPathsLower, folder, fileName) {
  const initial = folder + fileName;
  if (!usedPathsLower.has(initial.toLowerCase())) {
    usedPathsLower.add(initial.toLowerCase());
    return initial;
  }

  const { stem, ext } = splitFileName(fileName);
  const numbered = stem.match(/^(.*) \((\d+)\)$/);
  const baseStem = numbered ? numbered[1] : stem;
  let suffix = numbered ? Number(numbered[2]) + 1 : 2;

  let candidate = `${folder}${baseStem} (${suffix})${ext}`;
  while (usedPathsLower.has(candidate.toLowerCase())) {
    suffix++;
    candidate = `${folder}${baseStem} (${suffix})${ext}`;
  }

  usedPathsLower.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Synchronously plans ZIP entries before any concurrent downloads start.
 * - Duplicate detection (when `skipDuplicates` is true) skips only when both
 *   filename (case-insensitive) and known file size match.
 * - Every kept entry gets a pre-reserved unique `targetPath`, so concurrent
 *   downloads can never overwrite each other in the ZIP.
 */
export function planZipExport(
  attachments,
  { skipDuplicates = true, splitByList = false, splitByCard = true } = {},
) {
  const seenDuplicates = new Set();
  const usedPathsLower = new Set();
  const entries = [];
  const skippedDuplicates = [];

  for (const att of attachments || []) {
    if (skipDuplicates) {
      const dupKey = getDuplicateKey(att);
      if (dupKey !== null) {
        if (seenDuplicates.has(dupKey)) {
          skippedDuplicates.push(att);
          continue;
        }
        seenDuplicates.add(dupKey);
      }
    }

    let folder = "";
    if (splitByList) folder += `${sanitizePathSegment(att.listName)}/`;
    if (splitByCard) folder += `${sanitizePathSegment(att.cardName)}/`;

    const safeName = sanitizePathSegment(att.name || att.id);
    const targetPath = reserveUniqueZipPath(usedPathsLower, folder, safeName);
    entries.push({ att, targetPath });
  }

  return {
    entries,
    skippedDuplicates,
    skippedDuplicateCount: skippedDuplicates.length,
  };
}

/**
 * Executes a pre-planned ZIP export concurrently. Each entry writes to its
 * own pre-reserved `targetPath`, preventing race conditions or overwrites.
 */
export async function executeZipPlan({ entries, zip, fetchBlob, onProgress }) {
  const total = entries.length;
  let done = 0;
  const includedItems = [];
  const failedItems = [];

  await Promise.all(
    entries.map(async ({ att, targetPath }) => {
      try {
        const blob = await fetchBlob(att);
        if (!blob) {
          failedItems.push(att);
        } else {
          zip.file(targetPath, blob);
          includedItems.push(att);
        }
      } catch (err) {
        if (err?.name === "AbortError") throw err;
        failedItems.push(att);
      } finally {
        done++;
        if (onProgress && total > 0) {
          onProgress(Math.round((done / total) * 90));
        }
      }
    }),
  );

  return {
    includedItems,
    failedItems,
    failedCount: failedItems.length,
  };
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    const err = new Error("Aborted");
    err.name = "AbortError";
    throw err;
  }
}

/**
 * Full ZIP export orchestrator: plans entries, downloads concurrently,
 * generates the ZIP, triggers the browser download, and invokes `onComplete`
 * only after ZIP generation and download initiation succeed.
 */
export async function runZipExportFlow({
  itemsToDownload,
  skipDuplicates = true,
  splitByList = false,
  splitByCard = true,
  signal,
  createZip,
  fetchBlob,
  onProgress,
  triggerDownload,
  onComplete,
}) {
  const { entries, skippedDuplicates, skippedDuplicateCount } = planZipExport(
    itemsToDownload,
    { skipDuplicates, splitByList, splitByCard },
  );

  if (entries.length === 0) {
    return {
      status: "empty_plan",
      includedItems: [],
      failedItems: [],
      failedCount: 0,
      skippedDuplicates,
      skippedDuplicateCount,
    };
  }

  throwIfAborted(signal);
  const zip = await createZip();
  throwIfAborted(signal);

  const { includedItems, failedItems, failedCount } = await executeZipPlan({
    entries,
    zip,
    fetchBlob,
    onProgress,
  });

  throwIfAborted(signal);

  if (includedItems.length === 0) {
    return {
      status: "all_failed",
      includedItems: [],
      failedItems,
      failedCount,
      skippedDuplicates,
      skippedDuplicateCount,
    };
  }

  onProgress?.(95);
  const content = await zip.generateAsync(
    {
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    },
    ({ percent }) => onProgress?.(95 + Math.round(percent * 0.05)),
  );

  throwIfAborted(signal);
  onProgress?.(100);
  triggerDownload(content);

  const summary = {
    status: "completed",
    includedItems,
    failedItems,
    failedCount,
    skippedDuplicates,
    skippedDuplicateCount,
  };

  await onComplete?.(summary);
  return summary;
}
