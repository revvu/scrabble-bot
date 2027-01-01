import { redirect } from "next/navigation";
import { STEPS } from "../../guide/steps.tsx";

export default function HowToPlayPage() {
  redirect(`/how-to-play/${STEPS[0]!.slug}`);
}
