import Link from "next/link";
import { Board } from "../components/board.tsx";
import { MENU } from "../components/menu.ts";
import { Rack } from "../components/rack.tsx";
import styles from "./home.module.css";

export default function HomePage() {
  return (
    <main className={styles.home}>
      <div aria-hidden="true">
        <Board letters={{}} />
      </div>
      <div className={styles.side}>
        <div>
          <h1>scrabble-bot</h1>
          <nav aria-label="Pages">
            <ul className={styles.menu}>
              {MENU.map(({ href, name, about }) => (
                <li key={href}>
                  <Link href={href}>
                    <strong>{name}</strong>
                    <span>{about}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div aria-hidden="true">
          <Rack tiles={[..."RETAINS"]} />
        </div>
      </div>
    </main>
  );
}
