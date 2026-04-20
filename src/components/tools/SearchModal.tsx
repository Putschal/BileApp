import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Verse as DbVerse, searchVerses, getBooks, getVersesByCoordinates } from "@/lib/db";
import { Search as SearchIcon, Loader2, Sparkles } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { searchVersesSemantic } from "@/lib/gemini";

interface SearchModalProps {
    isOpen: boolean;
    onClose: () => void;
    onResultClick: (verse: DbVerse) => void;
}

export function SearchModal({ isOpen, onClose, onResultClick }: SearchModalProps) {
    const [query, setQuery] = useState("");
    const [results, setResults] = useState<DbVerse[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [searchType, setSearchType] = useState<"standard" | "ai">("standard");
    const [apiKey, setApiKey] = useState("");
    const [isEditingKey, setIsEditingKey] = useState(false);
    const [hasSearched, setHasSearched] = useState(false);

    useEffect(() => {
        if (isOpen) {
            const key = localStorage.getItem("gemini_api_key");
            if (key) setApiKey(key);
            setHasSearched(false);
        }
    }, [isOpen]);

    const saveKey = () => {
        localStorage.setItem("gemini_api_key", apiKey);
        setIsEditingKey(false);
    };

    const handleSearch = async (type: "standard" | "ai") => {
        if (!query.trim()) return;

        if (type === "ai" && !apiKey) {
            setIsEditingKey(true);
            return;
        }

        setIsSearching(true);
        setSearchType(type);
        setHasSearched(true);
        setResults([]);

        try {
            if (type === "standard") {
                const dbResults = await searchVerses(query.trim());
                setResults(dbResults);
            } else {
                const books = await getBooks();
                const semanticRefs = await searchVersesSemantic(query.trim(), apiKey, books);
                if (semanticRefs.length > 0) {
                    const dbResults = await getVersesByCoordinates(semanticRefs);
                    setResults(dbResults);
                } else {
                    setResults([]);
                }
            }
        } catch (e: any) {
            console.error(e);
            alert(`Fehler bei der Suche: ${e.message}`);
            setResults([]);
        } finally {
            setIsSearching(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-w-3xl h-[80vh] flex flex-col p-0 overflow-hidden">
                <DialogHeader className="p-6 pb-2">
                    <DialogTitle className="text-2xl flex items-center gap-2">
                        <SearchIcon className="w-5 h-5" /> Bibel Durchsuchen
                    </DialogTitle>
                    <div className="flex flex-col gap-2 mt-4">
                        <div className="flex gap-2">
                            <Input
                                placeholder="Suchbegriff eingeben (z.B. 'Liebe', 'Gott' oder thematisch 'Homosexualität')..."
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                onKeyDown={(e) => e.key === "Enter" && void handleSearch("standard")}
                                className="text-lg flex-1"
                                autoFocus
                            />
                            <Button onClick={() => void handleSearch("standard")} disabled={isSearching || !query.trim()} variant="outline">
                                {isSearching && searchType === "standard" ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <SearchIcon className="w-4 h-4 mr-2" />} Standard
                            </Button>
                            <Button onClick={() => void handleSearch("ai")} disabled={isSearching || !query.trim()} className="bg-blue-600 hover:bg-blue-700 text-white">
                                {isSearching && searchType === "ai" ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Sparkles className="w-4 h-4 mr-2" />} AI Suche
                            </Button>
                        </div>

                        {isEditingKey && (
                            <div className="flex gap-2 items-center bg-muted/30 p-2 rounded-md border mt-2">
                                <span className="text-sm font-medium whitespace-nowrap">Gemini API Key:</span>
                                <Input
                                    type="password"
                                    value={apiKey}
                                    onChange={(e) => setApiKey(e.target.value)}
                                    placeholder="AIzaSy..."
                                    className="h-8"
                                />
                                <Button size="sm" onClick={saveKey}>Speichern</Button>
                                <Button size="sm" variant="ghost" onClick={() => setIsEditingKey(false)}>Abbrechen</Button>
                            </div>
                        )}
                    </div>
                </DialogHeader>

                <ScrollArea className="flex-1 p-6 pt-0">
                    <div className="space-y-4">
                        {results.length === 0 && query && hasSearched && !isSearching && (
                            <div className="text-center text-muted-foreground mt-8">
                                Keine Ergebnisse für "{query}" {searchType === "ai" ? "über AI " : ""}gefunden.
                            </div>
                        )}
                        {searchType === "ai" && results.length > 0 && (
                            <div className="text-xs text-blue-600 bg-blue-50 border border-blue-100 rounded p-2 mb-4 flex items-center gap-2 dark:bg-blue-950/30 dark:border-blue-900 dark:text-blue-400">
                                <Sparkles className="w-3 h-3" />
                                Diese Ergebnisse wurden durch KI thematisch ausgewählt und können vom exakten Wortlaut abweichen.
                            </div>
                        )}
                        {results.map((v) => (
                            <div key={v.id} className="p-3 border rounded-lg hover:border-primary cursor-pointer transition-colors" onClick={() => { onResultClick(v); onClose(); }}>
                                <div className="text-xs text-muted-foreground font-semibold mb-1">
                                    {v.book_name_de ? `${v.book_name_de} ${v.chapter_number}` : `Buch ID: ${v.chapter_id}`} - Vers {v.verse_number}
                                </div>
                                <div className="grid grid-cols-2 gap-4 text-sm font-serif">
                                    <div className="text-gray-900 dark:text-gray-100"><span className="font-bold mr-1">{v.verse_number}</span>{v.text_de}</div>
                                    <div className="text-muted-foreground"><span className="font-bold mr-1">{v.verse_number}</span>{v.text_ro}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </ScrollArea>
            </DialogContent>
        </Dialog>
    );
}
