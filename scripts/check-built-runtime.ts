import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { validationEnvironment } from "./validation-environment";

async function main() {
  // Match runtimes whose require hooks cannot load ESM, even when local Node supports require(esm).
  // Use the existing validation build; no workers, real Auth, database or mail credentials.
  const server = spawn(process.execPath, ["--no-experimental-require-module", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "0"], {
    env: { ...validationEnvironment(), NODE_ENV: "production", RESERVATION_VALIDATION_BUILD: "1", INQUIRY_FORM_SECRET: "", CRON_SECRET: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const closed = new Promise<void>(resolve => server.once("close", () => resolve()));
  let output = "";
  server.stdout.on("data", chunk => { output = (output + chunk.toString()).slice(-16000); });
  server.stderr.on("data", chunk => { output = (output + chunk.toString()).slice(-16000); });
  try {
    const origin = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Validation server startup timed out.")), 45000);
      const check = () => {
        const address = output.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
        if (address && output.includes("Ready in")) { clearTimeout(timer); resolve(address); }
      };
      server.stdout.on("data", check);
      server.once("error", error => { clearTimeout(timer); reject(error); });
      server.once("exit", code => { clearTimeout(timer); reject(new Error(`Validation server exited before readiness (${code}).`)); });
    });
    for (const path of ["/api/auth/session", "/api/accounts/me?contacts=1"]) {
      for (const headers of [new Headers(), new Headers({ Authorization: "Bearer invalid-token" })]) {
        const response = await fetch(`${origin}${path}`, { headers, signal: AbortSignal.timeout(15000) });
        assert.equal(response.status, 401, `${path}: expected an authentication response, not a startup crash.`);
        assert.match(response.headers.get("content-type") ?? "", /application\/json/);
        assert.equal(typeof (await response.json()).error, "string");
      }
    }
    // Invalid input stops before rate-limit persistence or any Google/Firebase network operation.
    const challenge = await fetch(`${origin}/api/auth/google/challenge`, {
      // NextURL normalizes loopback hostnames to localhost; match the handler's origin.
      method: "POST", headers: { "Content-Type": "application/json", Origin: origin.replace("127.0.0.1", "localhost") },
      body: JSON.stringify({ mode: "invalid" }), signal: AbortSignal.timeout(15000),
    });
    assert.equal(challenge.status, 400, "Google challenge must reach input validation without ERR_REQUIRE_ESM.");
    assert.match(challenge.headers.get("content-type") ?? "", /application\/json/);
    assert.equal(typeof (await challenge.json()).error, "string");
    for (const [method, status] of [["POST", 400], ["PUT", 401]] as const) {
      const response = await fetch(`${origin}/api/auth/administrator-invitation`, {
        method, headers: { "Content-Type": "application/json", Origin: origin.replace("127.0.0.1", "localhost") },
        body: JSON.stringify({ token: "invalid" }), signal: AbortSignal.timeout(15000),
      });
      assert.equal(response.status, status, "Invitation validation/authentication must stop before DB access.");
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    }
    console.log("Built runtime checks passed: session/account authentication, Google challenge and invitation validation, with require(esm) disabled.");
  } catch (error) {
    // Only isolated dummy settings are used; retain bounded server output to diagnose packaging failures.
    if (output) console.error(output);
    throw error;
  } finally {
    if (server.exitCode === null) server.kill("SIGTERM");
    const timer = setTimeout(() => server.kill("SIGKILL"), 5000);
    await closed;
    clearTimeout(timer);
  }
}
void main().catch(error => { console.error(error instanceof Error ? error.message : "Built runtime checks failed."); process.exitCode = 1; });
