"use client";

import { indentWithTab } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { keymap, lineNumbers } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { EditorView, minimalSetup } from "codemirror";
import { useEffect, useRef } from "react";

const colors = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.controlKeyword], color: "#a62b21" },
  {
    tag: [tags.function(tags.variableName), tags.function(tags.definition(tags.variableName))],
    color: "#1f5a82",
  },
  { tag: [tags.string, tags.special(tags.string)], color: "#1f6a43" },
  { tag: tags.comment, color: "#6a737c" },
]);

const look = EditorView.theme({
  "&": { height: "100%", color: "#2a1d14", fontSize: "17px" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--mono)", lineHeight: "33px" },
  ".cm-content": { padding: "10px 0" },
  ".cm-line": { padding: "0 20px 0 5px" },
  ".cm-gutters": { background: "#fff", border: "0", color: "#6a737c", fontSize: "15px" },
  // The gap is part of the gutter, because code scrolled sideways passes under the gutter.
  ".cm-lineNumbers .cm-gutterElement": { minWidth: "47px", padding: "0 14px 0 0" },
});

type CodeEditorProps = { initialCode: string; onChange: (code: string) => void };

/** Keeps its own text. To replace the text from outside, give it a new key. */
export function CodeEditor({ initialCode, onChange }: CodeEditorProps) {
  const parent = useRef<HTMLDivElement>(null);
  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  }, [onChange]);

  useEffect(() => {
    const view = new EditorView({
      parent: parent.current!,
      state: EditorState.create({
        doc: initialCode,
        extensions: [
          lineNumbers(),
          minimalSetup,
          python(),
          indentUnit.of("    "),
          keymap.of([indentWithTab]),
          syntaxHighlighting(colors),
          look,
          EditorView.contentAttributes.of({
            "aria-label": "Python code. Press Escape, then Tab, to leave it.",
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) report.current(update.state.doc.toString());
          }),
        ],
      }),
    });
    return () => view.destroy();
  }, [initialCode]);

  return <div ref={parent} style={{ height: "100%" }} />;
}
