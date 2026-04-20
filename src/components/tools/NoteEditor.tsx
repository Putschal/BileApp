import { useEffect, useState } from "react";
import { StickyNote, Save, Trash2, X } from "lucide-react";
import { Verse as DbVerse, deleteNoteForVerse, getNoteForVerse, saveNoteForVerse } from "@/lib/db";
import { Button } from "@/components/ui/button";

interface NoteEditorProps {
  context: { verse: DbVerse; lang: "de" | "ro" } | null;
  onClose: () => void;
  onNoteSaved?: () => void;
}

export function NoteEditor({ context, onClose, onNoteSaved }: NoteEditorProps) {
  const [content, setContent] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [hasExistingNote, setHasExistingNote] = useState(false);

  useEffect(() => {
    if (!context) return;

    setContent("Laden...");
    setHasExistingNote(false);
    setIsSaved(false);

    getNoteForVerse(context.verse.id)
      .then((note) => {
        setContent(note?.markdown_content || "");
        setHasExistingNote(Boolean(note?.markdown_content));
      })
      .catch((err) => {
        console.error("Error loading note", err);
        setContent("");
        setHasExistingNote(false);
      });
  }, [context]);

  const handleSave = async () => {
    if (!context || isSaving) return;

    setIsSaving(true);
    try {
      const trimmed = content.trim();
      await saveNoteForVerse(context.verse.id, trimmed);
      setHasExistingNote(Boolean(trimmed));
      setIsSaved(true);
      onNoteSaved?.();
    } catch (e: any) {
      console.error("Failed to save note", e);
      setContent(`FEHLER BEIM SPEICHERN:\n${e?.message || e?.toString() || JSON.stringify(e)}\n\nBisheriger Text:\n${content}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!context || isSaving || !hasExistingNote) return;

    setIsSaving(true);
    try {
      await deleteNoteForVerse(context.verse.id);
      setContent("");
      setHasExistingNote(false);
      onNoteSaved?.();
    } catch (e) {
      console.error("Failed to delete note", e);
    } finally {
      setIsSaving(false);
    }
  };

  if (!context) {
    return (
      <div className="rounded-[28px] border bg-card p-6 text-card-foreground shadow-sm">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <StickyNote className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Notizen</h3>
            <p className="text-xs text-muted-foreground">Wählen Sie einen Vers aus, um eine Notiz zu schreiben.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col rounded-[28px] border bg-card text-card-foreground shadow-sm">
      <div className="flex items-start justify-between border-b px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <StickyNote className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold">Notizen</div>
            <div className="text-xs text-muted-foreground">Vers {context.verse.verse_number}</div>
          </div>
        </div>
        <Button variant="ghost" size="icon" className="rounded-full" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="border-b px-5 py-4">
        <div className="rounded-2xl bg-secondary px-4 py-3 text-sm italic leading-6 text-muted-foreground">
          "{context.lang === "de" ? context.verse.text_de : context.verse.text_ro}"
        </div>
      </div>

      <div className="flex-1 px-5 py-4">
        <textarea
          className="h-full min-h-[260px] w-full resize-none rounded-2xl border bg-background p-4 text-sm leading-6 text-foreground outline-none transition focus:border-amber-300 focus:ring-2 focus:ring-amber-100"
          placeholder="Schreiben Sie hier Ihre Gedanken auf... (Markdown unterstützt)"
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            setIsSaved(false);
          }}
        />
      </div>

      <div className="flex items-center justify-between border-t px-5 py-4">
        <div className="text-xs text-muted-foreground">{isSaved ? "Gespeichert" : "Lokale SQLite Speicherung"}</div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="icon"
            className="rounded-full"
            onClick={() => void handleDelete()}
            title="Notiz löschen"
            disabled={!hasExistingNote || isSaving}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
          <Button onClick={() => void handleSave()} disabled={isSaving} className="rounded-full px-4">
            <Save className="mr-2 h-4 w-4" />
            {isSaving ? "Speichert..." : "Speichern"}
          </Button>
        </div>
      </div>
    </div>
  );
}
