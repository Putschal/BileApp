import { Lightbulb, StickyNote } from "lucide-react";
import { Verse as DbVerse } from "@/lib/db";
import { Button } from "@/components/ui/button";

interface VerseProps {
  verse: DbVerse;
  text: string;
  lang: "de" | "ro";
  isSelected?: boolean;
  onAiClick?: (verse: DbVerse, lang: "de" | "ro") => void;
  onNoteClick?: (verse: DbVerse) => void;
  onVerseClick?: (verse: DbVerse, lang: "de" | "ro", e: React.MouseEvent) => void;
}

export function Verse({ verse, text, lang, isSelected, onAiClick, onNoteClick, onVerseClick }: VerseProps) {
  return (
    <article
      className={`group relative rounded-2xl border px-5 py-4 transition-all duration-200 ${
        isSelected
          ? "border-amber-300 bg-amber-50/90 shadow-[0_10px_30px_rgba(201,138,45,0.14)]"
          : "border-border bg-card hover:bg-accent/60"
      }`}
      onClick={(e) => onVerseClick?.(verse, lang, e)}
    >
      <div className="flex gap-4">
        <div className="pt-1 text-right">
          <div className="inline-flex min-w-7 items-center justify-center rounded-full bg-secondary px-2 py-1 text-[11px] font-semibold text-muted-foreground">
            {verse.verse_number}
          </div>
          {verse.has_note ? <div className="mx-auto mt-2 h-2 w-2 rounded-full bg-amber-500" title="Notiz vorhanden" /> : null}
        </div>

        <div className="min-w-0 flex-1">
          <p className="whitespace-pre-line leading-8 text-foreground" style={{ fontFamily: "var(--verse-font)", fontSize: "var(--verse-size)" }}>
            {text}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-end gap-2 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
        <Button
          variant="outline"
          size="sm"
          className="h-8 rounded-full px-3"
          title="Erklären lassen"
          onClick={(e) => {
            e.stopPropagation();
            onAiClick?.(verse, lang);
          }}
        >
          <Lightbulb className="h-4 w-4 text-amber-500" />
          Erklären
        </Button>
        <Button
          variant="outline"
          size="sm"
          className={`h-8 rounded-full px-3 ${verse.has_note ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100" : ""}`}
          title="Notiz"
          onClick={(e) => {
            e.stopPropagation();
            onNoteClick?.(verse);
          }}
        >
          <StickyNote className="h-4 w-4" />
          Notiz
        </Button>
      </div>
    </article>
  );
}
