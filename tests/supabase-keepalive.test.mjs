import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const script = fileURLToPath(new URL("../scripts/supabase-keepalive.mjs", import.meta.url));
const dir = await mkdtemp(path.join(tmpdir(), "assay-keepalive-test-"));
const config = path.join(dir, "config.js");
const TOKEN = "test-token";
const REF = "testref";

// One fake server plays both the project's REST endpoint and the Management API.
// `pings` and `projects` are the answers to give, in order; the last one repeats.
let pings, projects, restoreAnswer, calls;
const answer = (res, list, kind) => {
  const next = list.length > 1 ? list.shift() : list[0];
  calls.push(kind);
  res.writeHead(next.status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(next.body ?? {}));
};
const server = createServer((req, res) => {
  if (req.url.startsWith("/rest/v1/app_settings")) return answer(res, pings, "ping");
  assert.equal(req.headers.authorization, "Bearer " + TOKEN, "the Management API gets the token");
  if (req.method === "GET" && req.url === `/v1/projects/${REF}`) return answer(res, projects, "status");
  if (req.method === "POST" && req.url === `/v1/projects/${REF}/restore`) {
    calls.push("restore");
    pings = [{ status: 200 }];
    projects = [{ status: 200, body: { status: "ACTIVE_HEALTHY" } }];
    res.writeHead(restoreAnswer);
    return res.end("{}");
  }
  res.writeHead(500);
  res.end();
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

// The server lives in this process, so the script must run without blocking it.
const run = ({ token = "" } = {}) => new Promise(resolve => {
  const child = spawn(process.execPath, [script], {
    cwd: dir,
    env: {
      ...process.env,
      PVL_CONFIG_FILE: config, SUPABASE_URL: base, SUPABASE_KEY: "anon-key", SUPABASE_PROJECT_REF: REF,
      SUPABASE_API_BASE: base, SUPABASE_ACCESS_TOKEN: token, KEEPALIVE_POLL_MS: "10", KEEPALIVE_MAX_WAIT_MS: "5000",
    },
  });
  let stdout = "", stderr = "";
  child.stdout.on("data", d => { stdout += d; });
  child.stderr.on("data", d => { stderr += d; });
  child.on("close", status => resolve({ status, stdout, stderr, out: stdout + stderr }));
});
const scenario = async (setup, options) => {
  ({ pings, projects } = setup);
  restoreAnswer = setup.restoreAnswer ?? 200;
  calls = [];
  return run(options);
};

try {
  await writeFile(config, `window.PVL_CONFIG = { supabaseUrl: "${base}", supabaseKey: "anon-key" };\n`);
  const healthy = { status: 200, body: { status: "ACTIVE_HEALTHY" } };
  let r;

  r = await scenario({ pings: [{ status: 200 }], projects: [healthy] });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /database read succeeded \(HTTP 200\)/);
  assert.deepEqual(calls, ["ping"], "without a token the Management API is never called");

  r = await scenario({ pings: [{ status: 200 }], projects: [healthy] }, { token: TOKEN });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /Access token accepted \(project status: ACTIVE_HEALTHY\)/);
  assert.deepEqual(calls, ["ping", "status"]);

  for (const status of [401, 403]) {
    r = await scenario({ pings: [{ status: 200 }], projects: [{ status }] }, { token: TOKEN });
    assert.equal(r.status, 1, `a refused token fails the run (HTTP ${status})`);
    assert.match(r.stderr, new RegExp(`FAILED: the access token was refused \\(HTTP ${status}\\)`));
    assert.deepEqual(calls, ["ping", "status"], "a refusal is not retried");
  }

  r = await scenario({ pings: [{ status: 200 }], projects: [{ status: 404 }] }, { token: TOKEN });
  assert.equal(r.status, 1, "a token that cannot see the project fails the run");
  assert.match(r.stderr, /cannot see project testref \(HTTP 404\)/);

  r = await scenario({ pings: [{ status: 200 }], projects: [{ status: 503 }, healthy] }, { token: TOKEN });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /Access token accepted/);
  assert.deepEqual(calls, ["ping", "status", "status"], "a server error gets one retry");

  r = await scenario({ pings: [{ status: 200 }], projects: [{ status: 503 }] }, { token: TOKEN });
  assert.equal(r.status, 0, "an unreachable Management API does not fail a run whose database read succeeded");
  assert.match(r.stdout, /::warning::could not check the access token \(HTTP 503\)/);
  assert.deepEqual(calls, ["ping", "status", "status"]);

  r = await scenario({ pings: [{ status: 503 }], projects: [healthy] });
  assert.equal(r.status, 1, "a failed read without a token fails the run");
  assert.match(r.stderr, /configure SUPABASE_ACCESS_TOKEN for automatic restore/);

  r = await scenario({ pings: [{ status: 503 }], projects: [{ status: 200, body: { status: "INACTIVE" } }] }, { token: TOKEN });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /Restore requested\./);
  assert.deepEqual(calls, ["ping", "status", "restore", "status", "ping"], "a paused project is restored, then read again");

  r = await scenario({ pings: [{ status: 503 }], projects: [{ status: 401 }] }, { token: TOKEN });
  assert.equal(r.status, 1, "a refused token still fails the restore path");
  assert.match(r.stderr, /the access token was refused \(HTTP 401\)/);

  console.log("Supabase keep-alive tests passed");
} finally {
  server.close();
  await rm(dir, { recursive: true, force: true });
}
