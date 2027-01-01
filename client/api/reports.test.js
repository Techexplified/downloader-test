import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { rm } from "node:fs/promises";
import handler from "./reports.js";

function createMockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test("POST and GET /api/reports persist and return board export history sorted by date", async () => {
  const storeFile = path.join(
    os.tmpdir(),
    `td-reports-test-${Date.now()}.json`,
  );
  const origStore = process.env.REPORTS_STORE_PATH;
  const origKey = process.env.TRELLO_API_KEY;
  const origFetch = globalThis.fetch;

  process.env.REPORTS_STORE_PATH = storeFile;
  process.env.TRELLO_API_KEY = "test_key";
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ id: "board123", name: "Engineering Board" }),
  });

  try {
    // 1. Initially empty
    const res1 = createMockRes();
    await handler(
      { method: "GET", query: { boardId: "board123", token: "tok1" }, headers: {} },
      res1,
    );
    assert.equal(res1.statusCode, 200);
    assert.deepEqual(res1.body.reports, []);

    // 2. Post older export
    const res2 = createMockRes();
    await handler(
      {
        method: "POST",
        query: { boardId: "board123" },
        headers: { "x-trello-token": "tok1" },
        body: {
          id: "exp_1",
          fileName: "older.zip",
          exportedAt: "2027-01-01T10:00:00.000Z",
          fileCount: 3,
          totalBytes: 1024,
        },
      },
      res2,
    );
    assert.equal(res2.statusCode, 201);
    assert.equal(res2.body.report.boardName, "Engineering Board");

    // 3. Post newer export
    const res3 = createMockRes();
    await handler(
      {
        method: "POST",
        query: { boardId: "board123" },
        headers: { "x-trello-token": "tok1" },
        body: {
          id: "exp_2",
          fileName: "newer.zip",
          exportedAt: "2027-01-01T12:30:00.000Z",
          fileCount: 5,
          totalBytes: 4096,
        },
      },
      res3,
    );
    assert.equal(res3.statusCode, 201);

    // 4. GET returns newest first
    const res4 = createMockRes();
    await handler(
      { method: "GET", query: { boardId: "board123", token: "tok1" }, headers: {} },
      res4,
    );
    assert.equal(res4.statusCode, 200);
    assert.deepEqual(
      res4.body.reports.map((r) => r.id),
      ["exp_2", "exp_1"],
    );
  } finally {
    globalThis.fetch = origFetch;
    if (origStore === undefined) delete process.env.REPORTS_STORE_PATH;
    else process.env.REPORTS_STORE_PATH = origStore;
    if (origKey === undefined) delete process.env.TRELLO_API_KEY;
    else process.env.TRELLO_API_KEY = origKey;
    await rm(storeFile, { force: true });
  }
});
