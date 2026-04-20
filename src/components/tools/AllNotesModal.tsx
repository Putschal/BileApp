import { useState, useEffect } from "react";
import { NoteWithVerseInfo, Verse as DbVerse, getAllNotesWithVerseInfo, executeDb } from "@/lib/db";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Trash2 } from "lucide-react";
import ReactMarkdown from "react-markdown";

interface AllNotesModalProps {
    isOpen: boolean;
    onClose: () => void;
    onResultClick: (verse: DbVerse) => void;
}

export function AllNotesModal({ isOpen, onClose, onResultClick }: AllNotesModalProps) {
    const [notes, setNotes] = useState<NoteWithVerseInfo[]>([]);
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (isOpen) {
            void loadAllNotes();
        }
    }, [isOpen]);

    const loadAllNotes = async () => {
        setIsLoading(true);
        try {
            setNotes(await getAllNotesWithVerseInfo());
        } catch (e) {
            console.error("Failed to load all notes", e);
        } finally {
            setIsLoading(false);
        }
    };

    const handleDelete = async (e: React.MouseEvent, noteId: number) => {
        e.stopPropagation();
        if (confirm("Möchten Sie diese Notiz wirklich löschen?")) {
            try {
                await executeDb("DELETE FROM note WHERE id = ?", [noteId]);
                await loadAllNotes();
            } catch (err) {
                console.error("Failed to delete note", err);
            }
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0">
                <DialogHeader className="p-6 pb-4 border-b">
                    <DialogTitle className="text-2xl font-semibold flex items-center gap-2">
                        Meine Notizen
                    </DialogTitle>
                </DialogHeader>

                <ScrollArea className="flex-1 p-6">
                    {isLoading ? (
                        <div className="text-center text-muted-foreground py-8">Lade Notizen...</div>
                    ) : notes.length === 0 ? (
                        <div className="text-center text-muted-foreground py-8">
                            Sie haben noch keine Notizen erstellt.
                        </div>
                    ) : (
                        <div className="space-y-6">
                            {notes.map((note) => (
                                <div
                                    key={note.id}
                                    className="border rounded-xl p-4 hover:border-primary/50 transition-colors bg-card cursor-pointer group"
                                    onClick={() => onResultClick(note.verseObj)}
                                >
                                    <div className="flex justify-between items-start mb-2">
                                        <div className="font-semibold text-primary">{note.reference}</div>
                                        <div className="flex items-center gap-3">
                                            <span className="text-xs text-muted-foreground">
                                                {new Date(note.updated_at).toLocaleDateString()}
                                            </span>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity text-red-500 hover:text-red-600 hover:bg-red-500/10"
                                                onClick={(e) => void handleDelete(e, note.id)}
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="text-sm italic text-muted-foreground mb-4 border-l-2 border-primary/20 pl-3">
                                        "{note.verseText}"
                                    </div>
                                    <div className="prose prose-sm dark:prose-invert max-w-none text-card-foreground">
                                        <ReactMarkdown>{note.markdown_content}</ReactMarkdown>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </ScrollArea>
            </DialogContent>
        </Dialog>
    );
}
