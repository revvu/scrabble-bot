import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Board } from "../../../components/board.tsx";
import { ButtonLink } from "../../../components/button.tsx";
import { Header } from "../../../components/header.tsx";
import { boardAfter, newSquares } from "../../../guide/examples.ts";
import styles from "../../../guide/guide.module.css";
import { NewBotButton } from "../../../guide/new-bot-button.tsx";
import { SAMPLE_BOT } from "../../../guide/sample-bot.ts";
import { STEPS } from "../../../guide/steps.tsx";

type Props = PageProps<"/how-to-play/[step]">;

export const dynamicParams = false;

export function generateStaticParams() {
  return STEPS.map(({ slug }) => ({ step: slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { step } = await params;
  return { title: STEPS.find(({ slug }) => slug === step)?.title };
}

export default async function GuidePage({ params }: Props) {
  const { step: slug } = await params;
  const index = STEPS.findIndex((each) => each.slug === slug);
  const step = STEPS[index];
  if (!step) notFound();
  const [back, next] = [STEPS[index - 1], STEPS[index + 1]];
  return (
    <>
      <Header />
      <main className={styles.page}>
        {step.example ? (
          <Board letters={boardAfter(step.example)} fresh={newSquares(step.example)} />
        ) : (
          <pre className={styles.code} tabIndex={0} aria-label="The sample bot">
            {SAMPLE_BOT}
          </pre>
        )}
        <div className={styles.words}>
          <h1>{step.title}</h1>
          {step.text}
          <nav className={styles.steps} aria-label="Steps">
            {back && <ButtonLink href={`/how-to-play/${back.slug}`}>Back</ButtonLink>}
            {next ? (
              <ButtonLink look="primary" href={`/how-to-play/${next.slug}`}>
                Next
              </ButtonLink>
            ) : (
              <NewBotButton />
            )}
          </nav>
        </div>
      </main>
    </>
  );
}
