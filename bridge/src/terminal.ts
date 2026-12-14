// Sessions Buddy doesn't see, on Toki's face. Toki learns what Claude is doing
// from Buddy, the Claude desktop app's Bluetooth stream, which knows nothing of
// Claude Code in a terminal, in VS Code or in another IDE. For those sessions the
// bridge passes the hooks on, shaped like Buddy's turn events, so the robot
// handles both the same way:
//
//   {"work": {"role": "assistant", "content": [{"type": "tool_use", "id", "name", "input"}], "app": "terminal"}}
//   {"stop": {"error": false, "others": 0, "app": "terminal"}}
//
// `app` is where the session runs, for the icon top right: "terminal" or "editor".
//
// Every session except the desktop app's (ENTRYPOINT_HEADER: "claude-desktop",
// "claude-desktop-3p"), which reaches Toki through Buddy already and must not
// count twice. Hooks without the header (installed before it) aren't passed on
// either: they can't say where they come from.

import type { App, StreamEvent } from "../../simulator/src/replay/events.ts";

/** The input fields the robot reads for the label under the face (toolObject in toki.ino). */
const INPUT_KEYS = ["command", "file_path", "notebook_path", "pattern", "url", "query"];
const MAX_INPUT = 200; // the robot keeps 160 characters at most

/** True for a session Buddy doesn't carry: "cli" (a terminal), "claude-vscode", other IDEs, the Agent SDK. */
export const passedOn = (entrypoint: string | undefined) => !!entrypoint && !entrypoint.startsWith("claude-desktop");

/** Where a passed-on session runs: an IDE's extension is an editor; a terminal, the Agent SDK and the rest, a terminal. */
export function appOf(entrypoint: string | undefined): App {
  return /vscode|jetbrains|cursor|windsurf|ide/i.test(entrypoint ?? "") ? "editor" : "terminal";
}

type Turn = Extract<StreamEvent, { kind: "turn" }>;

/** A turn as Buddy would send it, with only what the robot reads: no prompt text, no tool output. */
export function workLine(e: Turn, input: Record<string, unknown> | undefined, app: App = "terminal") {
  const content: Record<string, unknown>[] = [];
  if (e.blocks.includes("text")) content.push({ type: "text" });
  for (const t of e.tools) content.push({ type: "tool_use", id: t.id ?? "", name: t.name, input: pick(input) });
  if (e.blocks.includes("tool_result")) {
    const ids = e.results?.length ? e.results : [""];
    for (const id of ids) content.push({ type: "tool_result", tool_use_id: id, is_error: e.toolError });
  }
  return { work: { role: e.role, content, app } };
}

function pick(input: Record<string, unknown> | undefined) {
  const out: Record<string, string> = {};
  for (const k of INPUT_KEYS) {
    const v = input?.[k];
    if (typeof v === "string" && v) out[k] = v.length > MAX_INPUT ? v.slice(0, MAX_INPUT) : v;
  }
  return out;
}

/**
 * Which passed-on sessions are mid-turn, so a finished turn knows whether another
 * is still at work (then the face stays on working, instead of going idle).
 */
export class TerminalTurns {
  private busy = new Set<string>();

  /** Feeds one hook; returns what to send to the robot, if anything. */
  hook(session: string, event: string, e: StreamEvent[], input: Record<string, unknown> | undefined, app: App = "terminal"): unknown[] {
    const out: unknown[] = [];
    if (event === "UserPromptSubmit" || event === "PreToolUse") this.busy.add(session);
    for (const x of e) {
      if (x.kind === "turn") out.push(workLine(x, input, app));
      if (x.kind === "stop") {
        this.busy.delete(session);
        out.push({ stop: { error: x.error, others: this.busy.size, app } });
      }
    }
    if (event === "SessionEnd") this.busy.delete(session);
    return out;
  }

  /** Other passed-on sessions mid-turn (for the simulator's copy of a stop). */
  get others() {
    return this.busy.size;
  }
}
