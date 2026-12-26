import { useEffect, useRef } from "react";
import { fromPlain } from "@potluck/core";
import { cn } from "@/lib/utils";

const TAG = /\{\{[^{}]*\}\}|\[(?:verify|hypothesis)[^\]]*\]/g;
const NAMES: Record<string, string> = { name: "Company", first_name: "First name", product: "Your product", valueProp: "What it does", company: "Your company", sender: "Your name", hook: "Something real about them", facts: "What we know", pain: "The problem you fix", why: "Reason to write", "list:jobs": "Open jobs", "list:tech": "Their tools" };

/** What a merge field is called on screen: its plain name, or the note that says what to fill in. */
export function tagName(raw: string): string {
  const note = raw.match(/\[(?:verify|hypothesis):?\s*([^\]]*)\]/)?.[1];
  const key = raw.replace(/^\{\{|\}\}$/g, "").split("|")[0]!.trim();
  const text = NAMES[key] ?? (note?.replace(/^(?:a|an|the)\s+/i, "").split(",")[0] || key.replace(/^list:/, "").replace(/_/g, " "));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function draw(el: HTMLElement, value: string) {
  const out: Node[] = [];
  let last = 0;
  for (const m of value.matchAll(TAG)) {
    out.push(document.createTextNode(value.slice(last, m.index)));
    const tag = document.createElement("span");
    tag.contentEditable = "false";
    tag.dataset.tag = m[0];
    tag.textContent = tagName(m[0]);
    // Yellow: nothing fills this in, so you will be asked to.
    tag.className = /\[(?:verify|hypothesis)/.test(m[0]) ? "mark font-semibold" : "rounded-md bg-rind/14 px-1 py-0.5 text-[0.92em] font-semibold text-[#085c36] dark:text-rind";
    out.push(tag);
    last = m.index + m[0].length;
  }
  // A closing line break only shows when something follows it.
  out.push(document.createTextNode(value.slice(last)));
  el.replaceChildren(...out);
}

/** Back to the saved text, with every tag as its merge field. */
function read(node: Node): string {
  let s = "";
  node.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) s += n.textContent ?? "";
    else if (n instanceof HTMLElement) {
      if (n.dataset.tag) s += n.dataset.tag;
      else if (n.tagName === "BR") s += "\n";
      else s += (/^(DIV|P)$/.test(n.tagName) && s && !s.endsWith("\n") ? "\n" : "") + read(n);
    }
  });
  return s;
}

/** A text box that shows merge fields as named tags. Saves the same text as before, so templates don't change. */
export function TemplateBox({ value, onChange, label, line }: { value: string; onChange: (v: string) => void; label: string; line?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (ref.current && shown.current !== value) { draw(ref.current, value); shown.current = value; }
  }, [value]);
  const save = () => {
    const raw = read(ref.current!);
    const v = line ? raw.replace(/\n/g, " ") : raw;
    shown.current = v;
    if (v !== value) onChange(v);
  };
  return (
    <div ref={ref} role="textbox" aria-label={label} aria-multiline={!line} data-raw={value} contentEditable="plaintext-only" suppressContentEditableWarning spellCheck
      onInput={save} onBlur={() => {
        if (!ref.current) return;
        // "[first name]" typed by hand becomes a real blank.
        const now = shown.current ?? value, v = fromPlain(now);
        draw(ref.current, v); shown.current = v;
        if (v !== now) onChange(v);
      }}
      onKeyDown={(e) => { if (line && e.key === "Enter") e.preventDefault(); }}
      className={cn("w-full rounded-xl border border-line bg-ink-2 px-3.5 py-2.5 text-sm leading-7 break-words whitespace-pre-wrap text-zinc-100 outline-none focus:border-rind focus:ring-2 focus:ring-rind/25", !line && "min-h-36")} />
  );
}
