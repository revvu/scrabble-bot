import { constants } from "node:os";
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
  NOT_AN_ANSWER,
  parseBody,
  type Bot,
  type BotAnswer,
} from "./bot.ts";
import { LOAD_LIMIT_MS, MOVE_LIMIT_MS } from "./limits.ts";
import { readWordLists } from "./word-lists.ts";

type Message = { kind: string; body: string };

const LONGEST_MESSAGE = 100_000;
const IN_OWN_GROUP = process.platform !== "win32";

/** How a bot's process is started and stopped. */
export type Launcher = {
  /** bot_host.py, with bot_contract.py beside it. */
  host: string;
  /** The program and arguments that run a command as the bot. */
  command: (program: string, args: string[]) => [program: string, args: string[]];
  environment: NodeJS.ProcessEnv;
  /** Where a bot's print() goes. */
  output: "inherit" | "ignore";
  /** Stops programs that the bot moved out of its own process group. */
  stopRest: () => void;
};

export const ordinaryProgram: Launcher = {
  host: fileURLToPath(new URL("bot_host.py", import.meta.url)),
  command: (program, args) => [program, args],
  environment: process.env,
  output: "inherit",
  stopRest: () => {},
};

function botEnvironment(launcher: Launcher): NodeJS.ProcessEnv {
  const environment = { ...launcher.environment };
  for (const name of Object.keys(environment)) {
    if (name.startsWith("PYTHON")) delete environment[name];
  }
  // A fixed hash seed keeps the order of a set of strings the same, so a seeded game can repeat.
  return Object.assign(environment, { PYTHONHASHSEED: "0", PYTHONDONTWRITEBYTECODE: "1" });
}

/**
 * For a program that runs bots. A bot is in its own process group, which Ctrl+C and a closed
 * terminal do not reach. Only this process's exit handler stops it, and a signal that ends this
 * process by default skips that handler.
 */
export function stopBotsOnSignals(): void {
  for (const signal of ["SIGHUP", "SIGINT", "SIGQUIT", "SIGTERM"] as const) {
    process.once(signal, () => process.exit(128 + constants.signals[signal]));
  }
}

/** One running Python process that holds a loaded bot. */
class BotProcess {
  readonly #child: ChildProcessByStdio<Writable, Readable, null>;
  readonly #stopWithRunner = () => this.stop();
  readonly #stopRest: () => void;
  #unread = "";
  #deliver: ((message: Message) => void) | undefined;
  #ended: string | undefined;

  constructor(python: string, file: string, launcher: Launcher) {
    this.#stopRest = launcher.stopRest;
    // -S and -s leave installed packages out: a bot may use the standard library only.
    this.#child = spawn(...launcher.command(python, ["-S", "-s", launcher.host, file]), {
      stdio: ["pipe", "pipe", launcher.output],
      env: botEnvironment(launcher),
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
    // Sent, and not read by the bot's process from files, so that the files can be closed to it.
    this.#child.stdin.write(JSON.stringify(readWordLists()) + "\n");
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
    this.#stopRest();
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
  readonly #launcher: Launcher;
  #process: BotProcess | undefined;

  constructor(file: string, python: string, launcher = ordinaryProgram) {
    this.#file = file;
    this.#python = python;
    this.#launcher = launcher;
  }

  async load(): Promise<string | undefined> {
    if (this.#process?.running) return undefined;
    this.#process?.stop();
    this.#process = new BotProcess(this.#python, this.#file, this.#launcher);
    const { kind, body } = await this.#process.ask(undefined, LOAD_LIMIT_MS);
    if (kind === "ready") return undefined;
    this.stop();
    if (kind === "late") return LATE_LOAD;
    if (kind === "failed") return loadFailure(body);
    return kind === "ended" ? body : NOT_AN_ANSWER;
  }

  /** The time limit runs from sending the position to receiving the answer. */
  async move(game: Game): Promise<BotAnswer> {
    const started = performance.now();
    const { kind, body } = await this.#process!.ask(describePosition(game), MOVE_LIMIT_MS);
    const tookMs = performance.now() - started;
    if (kind === "move") return { ok: true, answer: parseBody(body), tookMs };
    if (kind === "error") return { ok: false, cause: "failed", reason: moveFailure(body), tookMs };
    this.stop();
    if (kind === "late") return { ok: false, cause: "late", reason: LATE_MOVE, tookMs };
    return { ok: false, cause: "failed", reason: kind === "ended" ? body : NOT_AN_ANSWER, tookMs };
  }

  stop(): void {
    this.#process?.stop();
    this.#process = undefined;
  }
}
