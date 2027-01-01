/**
 * Made on first use, so a new database needs no step of its own. Every statement can run again on
 * a database that has it already.
 */
export const SCHEMA = `
create table if not exists people (
  id uuid primary key default gen_random_uuid(),
  -- The browser keeps the token. A copy of this table does not let anyone act for a person.
  token_hash bytea not null unique,
  created_at timestamptz not null default now()
);

create table if not exists bots (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references people,
  name text not null,
  name_key text not null unique,
  -- The submission whose score counts. Empty until one has been judged.
  ranked_submission_id uuid
);

create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots,
  person_id uuid not null references people,
  code text not null,
  code_hash bytea not null,
  -- Kept when a run is repeated, so that a second try draws the same letters.
  letters_key text not null,
  status text not null default 'queued'
    check (status in ('queued', 'judging', 'done', 'refused', 'failed')),
  -- For its owner only. It can quote the code.
  problem text,
  attempts integer not null default 0,
  bot_started boolean not null default false,
  -- While queued, when to try. While judging, when to give the run up for lost.
  wait_until timestamptz not null default now(),
  created_at timestamptz not null default now(),
  total integer,
  best integer,
  worst integer
);
create unique index if not exists one_run_per_bot on submissions (bot_id)
  where status in ('queued', 'judging');
create index if not exists submissions_by_person on submissions (person_id, created_at);

create table if not exists games (
  submission_id uuid not null references submissions,
  number integer not null,
  score integer not null,
  rack text[] not null,
  turns jsonb not null,
  ended text check (ended in ('late', 'illegal', 'failed')),
  -- For its owner only. It can quote the code.
  ended_reason text,
  slowest_ms integer not null,
  primary key (submission_id, number)
);
`;
