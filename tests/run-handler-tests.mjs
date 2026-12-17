// Runs the photo ID server tests with plain Node (24+), for machines without Deno:
//   node tests/run-handler-tests.mjs
const tests = [];
globalThis.Deno = { test: (name, fn) => tests.push([name, fn]) };
await import('../supabase/functions/identify-bird/handler_test.ts');
let bad = 0;
for (const [name, fn] of tests) {
  try { await fn(); console.log('PASS', name); } catch (e) { bad++; console.log('FAIL', name, '\n    ', e.message); }
}
console.log(`\n${tests.length - bad}/${tests.length} passed`);
process.exit(bad ? 1 : 0);
