/// <reference lib="webworker" />
import type { PyodideInterface } from "pyodide";

/** One Python that holds one bot. It answers each request with one reply, in order. */
export type WorkerRequest =
  | { kind: "start"; interrupt: Uint8Array | undefined }
  | { kind: "load"; source: string }
  | { kind: "move"; position: string };

export type WorkerReply = { kind: string; body: string; tookMs: number };

const RUNTIME = new URL("/runtime/", self.location.origin).href;

const START = `
import sys
import bot_contract
sys.path.remove("/runner")
check_word = bot_contract.make_check_word(WORD_LISTS)
# A bot gets check_word() and not the words.
del WORD_LISTS
bot = None

def load(source):
    global bot
    bot, problem = bot_contract.load(source, "bot.py", check_word)
    return ("ready", "") if problem is None else ("failed", problem)

def move(position):
    return bot_contract.answer(bot, position)

# A bot gets Python's standard library only, as it does when it is judged.
BROWSER_MODULES = {"js", "pyodide", "pyodide_js", "_pyodide", "_pyodide_core"}
for name in BROWSER_MODULES | set(sys.modules):
    if name.partition(".")[0] in BROWSER_MODULES:
        sys.modules[name] = None
`;

/** Taken away from pasted code, which could otherwise read what the site keeps in the browser. */
const BROWSER_ACCESS = [
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "WebSocketStream",
  "WebTransport",
  "EventSource",
  "BroadcastChannel",
  "indexedDB",
  "caches",
  "cookieStore",
  "importScripts",
  "Worker",
];

let python: PyodideInterface;

async function readText(name: string): Promise<string> {
  const response = await fetch(RUNTIME + name);
  if (!response.ok) throw new Error(`${name} could not be downloaded`);
  return response.text();
}

async function start(interrupt: Uint8Array | undefined): Promise<void> {
  const pyodideModule = `${RUNTIME}pyodide.mjs`;
  const [{ loadPyodide }, contract, ...wordLists] = await Promise.all([
    import(/* webpackIgnore: true */ /* turbopackIgnore: true */ pyodideModule) as Promise<
      typeof import("pyodide")
    >,
    readText("bot_contract.py"),
    readText("enable.txt"),
    readText("additions.txt"),
  ]);
  python = await loadPyodide({
    indexURL: RUNTIME,
    // A fixed hash seed keeps the order of a set of strings the same, as the terminal runner does.
    env: { PYTHONHASHSEED: "0" },
    stdout: (line) => console.log(line),
    stderr: (line) => console.warn(line),
  });
  python.FS.mkdir("/runner");
  python.FS.writeFile("/runner/bot_contract.py", contract);
  const names = python.globals;
  const words = python.toPy(wordLists);
  names.set("WORD_LISTS", words);
  words.destroy();
  python.runPython(`import sys; sys.path.insert(0, "/runner")`);
  python.runPython(START);
  for (const name of BROWSER_ACCESS) {
    Object.defineProperty(self, name, { value: undefined, configurable: false, writable: false });
  }
  if (interrupt) python.setInterruptBuffer(interrupt);
}

async function reply(request: WorkerRequest): Promise<WorkerReply> {
  if (request.kind === "start") {
    await start(request.interrupt);
    return { kind: "started", body: "", tookMs: 0 };
  }
  const call = python.globals.get(request.kind);
  const started = performance.now();
  const result = call(request.kind === "load" ? request.source : request.position);
  const [kind, body] = result.toJs() as [string, string];
  const tookMs = performance.now() - started;
  result.destroy();
  return { kind, body, tookMs };
}

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    self.postMessage(await reply(data));
  } catch (error) {
    self.postMessage({ kind: "ended", body: String(error), tookMs: 0 } satisfies WorkerReply);
  }
};
