import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { once } from "node:events";
import { createServer, type AddressInfo } from "node:net";
import { delimiter, join } from "node:path";

/**
 * Postgres looks for its other files beside the program it was started as. Some package managers
 * put only a link to the program on the path.
 */
function program(name: string): string {
  const folder = (process.env.PATH ?? "").split(delimiter).find((each) => existsSync(join(each, name)));
  if (folder === undefined) throw new Error(`Install Postgres first. There is no ${name} on the path.`);
  return realpathSync(join(folder, name));
}

/** A Postgres on this computer that only this computer can reach. Its files stay in the folder. */
export async function startPostgres(folder: string, port: number): Promise<{ url: string; process: ChildProcess }> {
  if (!existsSync(`${folder}/PG_VERSION`)) {
    execFileSync(program("initdb"), ["--pgdata", folder, "--username", "postgres", "--auth", "trust", "--encoding", "UTF8", "--locale", "C"]);
  }
  const settings = ["listen_addresses=127.0.0.1", "unix_socket_directories="];
  const postgres = spawn(
    program("postgres"),
    ["-D", folder, "-p", String(port), ...settings.flatMap((setting) => ["-c", setting])],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  let log = "";
  await new Promise<void>((resolve, reject) => {
    postgres.on("error", reject);
    postgres.on("exit", () => reject(new Error(`Postgres did not start.\n${log}`)));
    postgres.stderr!.setEncoding("utf8").on("data", (text: string) => {
      log += text;
      if (log.includes("ready to accept connections")) resolve();
    });
  });
  return { url: `postgresql://postgres@127.0.0.1:${port}/postgres`, process: postgres };
}

export async function freePort(): Promise<number> {
  const server = createServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, "close");
  return port;
}
