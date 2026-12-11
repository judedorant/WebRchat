import { performance } from "node:perf_hooks";

const origin = new URL(process.argv[2] ?? "http://localhost:5174");
if (origin.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
  throw new Error("Use a bare local HTTP origin, such as http://localhost:5174.");
}

const samples = [];
let failures = 0;
const total = 120;
const workers = 6;
const started = performance.now();

await Promise.all(Array.from({ length: workers }, async (_, worker) => {
  for (let i = worker; i < total; i += workers) {
    const start = performance.now();
    try {
      const response = await fetch(new URL("/api/v1/health", origin), { redirect: "error", signal: AbortSignal.timeout(5000) });
      const result = await response.json();
      if (!response.ok || result.data?.status !== "ok") failures++;
    } catch {
      failures++;
    }
    samples.push(performance.now() - start);
  }
}));

samples.sort((a, b) => a - b);
const percentile = (p) => Math.round(samples[Math.ceil(p * samples.length) - 1]);
console.log(JSON.stringify({
  requests: total,
  concurrency: workers,
  failures,
  p50_ms: percentile(0.5),
  p95_ms: percentile(0.95),
  elapsed_ms: Math.round(performance.now() - started),
}, null, 2));
if (failures > 0) process.exitCode = 1;
