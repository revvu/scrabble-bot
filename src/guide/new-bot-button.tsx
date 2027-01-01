"use client";

import { useRouter } from "next/navigation";
import { Button } from "../components/button.tsx";

/** A new bot starts as the sample bot. */
export function NewBotButton() {
  const router = useRouter();
  return (
    <Button look="primary" onClick={() => router.push(`/bot?id=${crypto.randomUUID()}`)}>
      Open it in the editor
    </Button>
  );
}
