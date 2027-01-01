"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import styles from "./bot-select.module.css";

export type Choice = { id: string; name: string; value?: string };
export type ChoiceGroup = { name?: string; choices: readonly Choice[] };

/** A list with groups and a value beside each name, which the browser's own list cannot show. */
export function BotSelect({
  groups,
  selected,
  onSelect,
}: {
  groups: readonly ChoiceGroup[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [active, setActive] = useState<number>();
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  const choices = groups.flatMap((group) => group.choices);
  const open = active !== undefined;
  const optionId = (id: string) => `${listId}-${id}`;
  const close = () => setActive(undefined);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  function show() {
    setActive(Math.max(0, choices.findIndex(({ id }) => id === selected)));
  }

  function choose(id: string) {
    close();
    if (id !== selected) onSelect(id);
  }

  function onKeyDown(event: KeyboardEvent) {
    const { key } = event;
    if (key === "Tab" || key === "Escape") return close();
    if (!["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(key)) return;
    event.preventDefault();
    if (active === undefined) return show();
    if (key === "Enter" || key === " ") return choose(choices[active]!.id);
    const last = choices.length - 1;
    const next = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), Home: 0, End: last }[key]!;
    setActive(next);
    document.getElementById(optionId(choices[next]!.id))?.scrollIntoView({ block: "nearest" });
  }

  const option = ({ id, name, value }: Choice) => (
    <div
      key={id}
      id={optionId(id)}
      role="option"
      aria-selected={id === selected}
      className={styles.option}
      data-active={choices[active ?? -1]?.id === id || undefined}
      onClick={() => choose(id)}
    >
      <span>{name}</span>
      {value && <span>{value}</span>}
    </div>
  );

  return (
    <div className={styles.select} ref={root}>
      <button
        type="button"
        role="combobox"
        className={styles.open}
        aria-label="Who plays"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? optionId(choices[active]!.id) : undefined}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
      >
        <span>{choices.find(({ id }) => id === selected)?.name}</span>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 5.5 L8 10.5 L13 5.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div role="listbox" id={listId} aria-label="Who plays" className={styles.list}>
          {groups.map(({ name, choices: own }, index) =>
            name ? (
              <div key={name} role="group" aria-labelledby={`${listId}-group-${index}`}>
                <div id={`${listId}-group-${index}`} className={styles.group}>
                  {name}
                </div>
                {own.map(option)}
              </div>
            ) : (
              own.map(option)
            ),
          )}
        </div>
      )}
    </div>
  );
}
