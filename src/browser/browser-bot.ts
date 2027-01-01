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
} from "../runner/bot.ts";
import { isTooLarge, LOAD_LIMIT_MS, MOVE_LIMIT_MS } from "../runner/limits.ts";
import type { WorkerReply, WorkerRequest } from "./bot-worker.ts";

const INTERRUPT = 2;
/** The worker times the move itself. This leaves room for the message to reach it. */
const MESSAGE_SLACK_MS = 50;
/** Safari can keep a worker spinning after terminate(), so an interrupt gets to end it first. */
const INTERRUPT_GRACE_MS = 250;

const LATE: WorkerReply = { kind: "late", body: "", tookMs: Infinity };

/** One worker that holds one Python. */
class PythonWorker {
  readonly #worker = new Worker(new URL("./bot-worker.ts", import.meta.url), { type: "module" });
  readonly #interrupt = globalThis.crossOriginIsolated
    ? new Uint8Array(new SharedArrayBuffer(1))
    : undefined;
  #deliver: ((reply: WorkerReply) => void) | undefined;

  constructor() {
    this.#worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => this.#deliver?.(data);
    this.#worker.onerror = (event) => {
      this.#deliver?.({ kind: "ended", body: event.message || "Python could not start", tookMs: 0 });
    };
  }

  start(): Promise<WorkerReply> {
    return this.#send({ kind: "start", interrupt: this.#interrupt });
  }

  async ask(request: WorkerRequest, limitMs: number): Promise<WorkerReply> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tooLate = new Promise<WorkerReply>((resolve) => {
      timer = setTimeout(() => {
        if (this.#interrupt) this.#interrupt[0] = INTERRUPT;
        timer = setTimeout(() => resolve(LATE), INTERRUPT_GRACE_MS);
      }, limitMs + MESSAGE_SLACK_MS);
    });
    const reply = await Promise.race([this.#send(request), tooLate]);
    clearTimeout(timer);
    return reply.tookMs > limitMs ? LATE : reply;
  }

  stop(): void {
    this.#worker.terminate();
    this.#deliver?.({ kind: "ended", body: "the bot was stopped", tookMs: 0 });
  }

  #send(request: WorkerRequest): Promise<WorkerReply> {
    return new Promise((resolve) => {
      this.#deliver = resolve;
      this.#worker.postMessage(request);
    });
  }
}

/** A bot's code that can be asked for moves. It gets a new Python after a late move. */
export class BrowserBot implements Bot {
  readonly #source: string;
  #worker: PythonWorker | undefined;

  constructor(source: string) {
    this.#source = source;
  }

  async load(): Promise<string | undefined> {
    if (this.#worker) return undefined;
    if (isTooLarge(this.#source)) return "the bot file is larger than 100 KB";
    const worker = new PythonWorker();
    this.#worker = worker;
    const started = await worker.start();
    const { kind, body } =
      started.kind === "started"
        ? await worker.ask({ kind: "load", source: this.#source }, LOAD_LIMIT_MS)
        : started;
    if (kind === "ready") return undefined;
    this.stop();
    if (kind === "late") return LATE_LOAD;
    return kind === "failed" ? loadFailure(body) : body;
  }

  async move(game: Game): Promise<BotAnswer> {
    const request = { kind: "move", position: describePosition(game) } as const;
    const { kind, body, tookMs } = await this.#worker!.ask(request, MOVE_LIMIT_MS);
    if (kind === "move") return { ok: true, answer: parseBody(body), tookMs };
    if (kind === "error") return { ok: false, cause: "failed", reason: moveFailure(body), tookMs };
    this.stop();
    const late = kind === "late";
    return {
      ok: false,
      cause: late ? "late" : "failed",
      reason: late ? LATE_MOVE : body,
      tookMs: Math.min(tookMs, MOVE_LIMIT_MS),
    };
  }

  stop(): void {
    this.#worker?.stop();
    this.#worker = undefined;
  }
}
