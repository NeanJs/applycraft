import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("./inflight.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ES2022,
    target: ts.ScriptTarget.ES2022,
  },
});
const inflight = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

describe("in-flight request deduplication", () => {
  it("shares one generation promise for duplicate requests with the same key", async () => {
    let calls = 0;
    let resolveTask;
    const task = () => {
      calls += 1;
      return new Promise((resolve) => {
        resolveTask = resolve;
      });
    };

    const first = inflight.withInFlight("cover-letter-request", task);
    const duplicate = inflight.withInFlight("cover-letter-request", task);

    assert.equal(calls, 1);
    resolveTask("generated");
    assert.deepEqual(await Promise.all([first, duplicate]), [
      "generated",
      "generated",
    ]);
  });
});
