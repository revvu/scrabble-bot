import { spawn, type ChildProcessByStdio } from "node:child_process";
import type { Readable, Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import type { Game } from "../engine/game.ts";
import {
  describePosition,
  LATE_LOAD,
  LATE_MOVE,
  loadFailure,
  moveFailure,
  parseBody,
  type Bot,
  type BotAnswer,
} from "./bot.ts";
import { LOAD_LIMIT_MS, MOVE_LIMIT_MS } from "./limits.ts";
import { WORD_LIST_FILES } from "./word-lists.ts";

type Message = { kind: string; body: string };

const HOST = fileURLToPath(new URL("bot_host.py", import.meta.url));
const LONGEST_MESSAGE = 100_000;
const IN_OWN_GROUP = process.platform !== "win32";

function botEnvironment(): NodeJS.ProcessEnv {
  const environment = { ...process.env };
  for (const name of Object.keys(environment)) {
    if (name.startsWith("PYTHON")) delete environment[name];
  }
  // A fixed hash seed keeps the order of a set of strings the same, so a seeded game can repeat.
  return Object.assign(environment, { PYTHONHASHSEED: "0", PYTHONDONTWRITEBYTECODE: "1" });
}

/** One running Python process that holds a loaded bot. */
class BotProcess {
  readonly #child: ChildProcessByStdio<Writable, Readable, null>;
  readonly #stopWithRunner = () => this.stop();
  #unread = "";
  #deliver: ((message: Message) => void) | undefined;
  #ended: string | undefined;

  constructor(python: string, file: string) {
    // -S and -s leave installed packages out: a bot may use the standard library only.
    this.#child = spawn(python, ["-S", "-s", HOST, file, ...WORD_LIST_FILES], {
      stdio: ["pipe", "pipe", "inherit"],
      env: botEnvironment(),
      // Its own group, so that stopping a bot also stops programs it started.
      detached: IN_OWN_GROUP,
    });
    this.#child.stdout.setEncoding("utf8").on("data", (text: string) => this.#read(text));
    this.#child.stdin.on("error", () => {});
    this.#child.on("error", (error) => this.#end(`could not start ${python}: ${error.message}`));
    // "close" comes after the last output, unlike "exit", so a final message is never lost.
    this.#child.on("close", (code, signal) => {
      this.#end(`the bot's process ended by itself (${signal ?? `exit code ${code}`})`);
    });
    process.once("exit", this.#stopWithRunner);
  }

  get running(): boolean {
    return this.#ended === undefined;
  }

  /** Sends a line, when there is one, and waits for the next message. */
  async ask(line: string | undefined, limitMs: number): Promise<Message> {
    if (this.#ended !== undefined) return { kind: "ended", body: this.#ended };
    const started = performance.now();
    const message = await new Promise<Message>((resolve) => {
      const timer = setTimeout(() => this.#deliver?.({ kind: "late", body: "" }), limitMs);
      this.#deliver = (received) => {
        clearTimeout(timer);
        this.#deliver = undefined;
        resolve(received);
      };
      if (line !== undefined) this.#child.stdin.write(line + "\n");
    });
    // A busy computer can run the timer late, and an answer past the limit is still late.
    return performance.now() - started > limitMs ? { kind: "late", body: "" } : message;
  }

  stop(): void {
    this.#end("the bot was stopped");
    process.off("exit", this.#stopWithRunner);
    const { pid } = this.#child;
    if (pid === undefined) return;
    try {
      process.kill(IN_OWN_GROUP ? -pid : pid, "SIGKILL");
    } catch {
      // Nothing is left to stop.
    }
  }

  #end(reason: string): void {
    this.#ended ??= reason;
    this.#deliver?.({ kind: "ended", body: this.#ended });
  }

  #read(text: string): void {
    if (this.#ended !== undefined) return;
    const lines = (this.#unread + text).split("\n");
    this.#unread = lines.pop() ?? "";
    for (const line of lines) {
      const space = line.indexOf(" ");
      const kind = space < 0 ? line : line.slice(0, space);
      const body = space < 0 ? "" : line.slice(space + 1);
      this.#deliver?.({ kind, body });
    }
    if (this.#unread.length > LONGEST_MESSAGE) {
      this.#deliver?.({ kind: "error", body: JSON.stringify("the answer is too long") });
      this.stop();
    }
  }
}

/** A bot file that can be asked for moves. It is loaded again after its process was stopped. */
export class PythonBot implements Bot {
  readonly #file: string;
  readonly #python: string;
  #process: BotProcess | undefined;

  constructor(file: string, python: string) {
    this.#file = file;
    this.#python = python;
  }

  async load(): Promise<string | undefined> {
    if (this.#process?.running) return undefined;
    this.#process?.stop();
    this.#process = new BotProcess(this.#python, this.#file);
    const { kind, body } = await this.#process.ask(undefined, LOAD_LIMIT_MS);
    if (kind === "ready") return undefined;
    this.stop();
    if (kind === "late") return LATE_LOAD;
    return kind === "failed" ? loadFailure(body) : body;
  }

  /** The time limit runs from sending the position to receiving the answer. */
  async move(game: Game): Promise<BotAnswer> {
    const started = performance.now();
    const { kind, body } = await this.#process!.ask(describePosition(game), MOVE_LIMIT_MS);
    const tookMs = performance.now() - started;
    if (kind === "move") return { ok: true, answer: parseBody(body), tookMs };
    if (kind === "error") return { ok: false, reason: moveFailure(body), tookMs };
    this.stop();
    return { ok: false, reason: kind === "late" ? LATE_MOVE : body, tookMs };
  }

  stop(): void {
    this.#process?.stop();
    this.#process = undefined;
  }
}
