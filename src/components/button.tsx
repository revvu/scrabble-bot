import Link from "next/link";
import type { ComponentProps } from "react";
import styles from "./button.module.css";

type Look = { look?: "primary" | "outline" | "plain" };

function className(look: Look["look"] = "outline", extra?: string): string {
  const own = look === "plain" ? styles.plain : `${styles.button} ${look === "primary" ? styles.primary : ""}`;
  return extra ? `${own} ${extra}` : own!;
}

export function Button({ look, className: extra, ...rest }: ComponentProps<"button"> & Look) {
  return <button type="button" {...rest} className={className(look, extra)} />;
}

export function ButtonLink({ look, className: extra, ...rest }: ComponentProps<typeof Link> & Look) {
  return <Link {...rest} className={className(look, extra)} />;
}
