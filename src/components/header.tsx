"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./header.module.css";
import { MENU } from "./menu.ts";

export function Header() {
  const path = usePathname();
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand}>
        scrabble-bot
      </Link>
      <nav className={styles.menu} aria-label="Pages">
        {MENU.map(({ href, name }) => (
          <Link key={href} href={href} aria-current={path.startsWith(href) ? "page" : undefined}>
            {name}
          </Link>
        ))}
      </nav>
    </header>
  );
}
