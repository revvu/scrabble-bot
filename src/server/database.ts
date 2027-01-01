import pg from "pg";
import { SCHEMA } from "./schema.ts";

/** Any two numbers, the same in every copy of this site. */
const SCHEMA_LOCK = 7_140_001;
/** Held while the line of waiting bots changes, so that its limits count every bot. */
export const QUEUE_LOCK = 7_140_002;

export type Query = Pick<pg.ClientBase, "query">;

export class Database {
  readonly #pool: pg.Pool;
  #schema: Promise<void> | undefined;

  constructor(connectionString: string) {
    this.#pool = new pg.Pool({ connectionString, max: 5 });
    // An idle connection that the server closes would otherwise stop the whole process.
    this.#pool.on("error", (error) => console.error("A database connection was lost.", error.message));
  }

  async query<Row extends pg.QueryResultRow>(text: string, values?: unknown[]): Promise<Row[]> {
    await this.#ready();
    return (await this.#pool.query<Row>(text, values)).rows;
  }

  async transaction<Result>(work: (query: Query) => Promise<Result>): Promise<Result> {
    await this.#ready();
    return this.#transaction(work);
  }

  close(): Promise<void> {
    return this.#pool.end();
  }

  #ready(): Promise<void> {
    this.#schema ??= this.#transaction(async (client) => {
      // Two copies of this site can start at the same time.
      await client.query("select pg_advisory_xact_lock($1)", [SCHEMA_LOCK]);
      await client.query(SCHEMA);
    }).catch((error: unknown) => {
      this.#schema = undefined;
      throw error;
    });
    return this.#schema;
  }

  async #transaction<Result>(work: (query: Query) => Promise<Result>): Promise<Result> {
    const client = await this.#pool.connect();
    try {
      await client.query("begin");
      const result = await work(client);
      await client.query("commit");
      client.release();
      return result;
    } catch (error) {
      // A connection that cannot roll back is closed instead of being used again.
      const broken = await client.query("rollback").then(
        () => false,
        () => true,
      );
      client.release(broken);
      throw error;
    }
  }
}

const shared = globalThis as { scrabbleBotDatabase?: Database };

/** Undefined while the site has no database. Everything but the leaderboard works without one. */
export function database(): Database | undefined {
  const url = process.env.DATABASE_URL;
  if (!url) return undefined;
  // Next.js loads this file again after each change in development.
  return (shared.scrabbleBotDatabase ??= new Database(url));
}
