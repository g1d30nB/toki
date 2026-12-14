// Sessions Buddy doesn't carry (a terminal, VS Code) on Toki's face: run with `npm --prefix bridge test`.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { HookNormaliser } from "../../simulator/src/state/hooks.ts";
import { TerminalTurns, appOf, passedOn } from "../src/terminal.ts";

function feed(t: TerminalTurns, n: HookNormaliser, p: Record<string, unknown>) {
  const e = n.normalise(p, 0);
  return t.hook(String(p.session_id), String(p.hook_event_name), e, p.tool_input as Record<string, unknown> | undefined);
}

test("every session is passed on but the desktop app's, which Buddy carries", () => {
  assert.equal(passedOn("cli"), true, "a terminal, VS Code's included");
  assert.equal(passedOn("claude-vscode"), true, "the VS Code extension's panel");
  assert.equal(passedOn("sdk-ts"), true);
  assert.equal(passedOn("claude-desktop"), false);
  assert.equal(passedOn("claude-desktop-3p"), false);
  assert.equal(passedOn(""), false, "hooks installed before the header can't say where they come from");
  assert.equal(passedOn(undefined), false);
});

test("where a passed-on session runs, for the icon top right", () => {
  assert.equal(appOf("cli"), "terminal");
  assert.equal(appOf("claude-vscode"), "editor");
  assert.equal(appOf("claude-jetbrains"), "editor");
  assert.equal(appOf("sdk-ts"), "terminal");
});

test("a turn reaches the robot shaped like Buddy's, without prompt text or tool output", () => {
  const t = new TerminalTurns();
  const n = new HookNormaliser();
  assert.deepEqual(feed(t, n, { hook_event_name: "UserPromptSubmit", session_id: "a", prompt: "secret plans" }), [
    { work: { role: "user", content: [{ type: "text" }], app: "terminal" } },
  ]);
  const pre = feed(t, n, {
    hook_event_name: "PreToolUse",
    session_id: "a",
    tool_name: "Bash",
    tool_use_id: "tu1",
    tool_input: { command: "npm test", description: "Run the tests" },
  });
  assert.deepEqual(pre, [
    { work: { role: "assistant", content: [{ type: "tool_use", id: "tu1", name: "Bash", input: { command: "npm test" } }], app: "terminal" } },
  ]);
  const post = feed(t, n, {
    hook_event_name: "PostToolUseFailure",
    session_id: "a",
    tool_name: "Bash",
    tool_use_id: "tu1",
    tool_response: "lots of output",
  });
  assert.deepEqual(post, [{ work: { role: "user", content: [{ type: "tool_result", tool_use_id: "tu1", is_error: true }], app: "terminal" } }]);
});

test("a stop says whether another passed-on session is still at work", () => {
  const t = new TerminalTurns();
  const n = new HookNormaliser();
  feed(t, n, { hook_event_name: "UserPromptSubmit", session_id: "a" });
  feed(t, n, { hook_event_name: "UserPromptSubmit", session_id: "b" });
  assert.deepEqual(feed(t, n, { hook_event_name: "Stop", session_id: "a" }), [{ stop: { error: false, others: 1, app: "terminal" } }]);
  assert.deepEqual(feed(t, n, { hook_event_name: "StopFailure", session_id: "b" }), [{ stop: { error: true, others: 0, app: "terminal" } }]);
});

test("a long input is cut, and unknown fields never leave the Mac", () => {
  const t = new TerminalTurns();
  const n = new HookNormaliser();
  const [line] = feed(t, n, {
    hook_event_name: "PreToolUse",
    session_id: "a",
    tool_name: "Write",
    tool_use_id: "tu2",
    tool_input: { file_path: "/x/" + "a".repeat(500), content: "the whole file" },
  }) as { work: { content: { input: Record<string, string> }[] } }[];
  const input = line.work.content[0].input;
  assert.deepEqual(Object.keys(input), ["file_path"]);
  assert.equal(input.file_path.length, 200);
});
