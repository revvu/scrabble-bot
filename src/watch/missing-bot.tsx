import { ButtonLink } from "../components/button.tsx";
import styles from "./missing-bot.module.css";

export function MissingBot() {
  return (
    <main className={styles.missing}>
      <h1>This bot is not in this browser</h1>
      <p>It may have been deleted, or written in another browser.</p>
      <div>
        <ButtonLink look="primary" href="/watch">
          Watch another bot
        </ButtonLink>
        <ButtonLink href="/bot">Write a bot</ButtonLink>
      </div>
    </main>
  );
}
