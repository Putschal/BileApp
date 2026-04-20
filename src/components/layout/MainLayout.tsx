import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Languages,
  Library,
  MessageSquare,
  Search,
  Settings,
  Sparkles,
  StickyNote,
  SunMedium,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import {
  getAllNotesWithVerseInfo,
  getBooks,
  getChapters,
  getChapter,
  getVerses,
  Book as DbBook,
  Chapter,
  NoteWithVerseInfo,
  Verse as DbVerse,
} from "@/lib/db";
import { Verse } from "@/components/bible/Verse";

type ToolPanel = "chat" | "notes" | "settings" | "plans" | "bookmarks" | "compare" | null;
type ResizeSide = "left" | "right" | null;
type TranslationView = "both" | "de" | "ro";

const AiChat = lazy(() => import("@/components/tools/AiChat").then((module) => ({ default: module.AiChat })));
const NoteEditor = lazy(() => import("@/components/tools/NoteEditor").then((module) => ({ default: module.NoteEditor })));
const SearchModal = lazy(() => import("@/components/tools/SearchModal").then((module) => ({ default: module.SearchModal })));

function PanelLoader() {
  return <div className="p-4 text-sm text-muted-foreground">Lade Ansicht...</div>;
}

const navItems: Array<{ id: ToolPanel | "bible"; label: string; icon: typeof BookOpen }> = [
  { id: "bible", label: "Bibel", icon: BookOpen },
  { id: "plans", label: "Lesepläne", icon: Library },
  { id: "notes", label: "Notizen", icon: StickyNote },
  { id: "bookmarks", label: "Lesezeichen", icon: Bookmark },
  { id: "compare", label: "Vergleichen", icon: Languages },
  { id: "settings", label: "Einstellungen", icon: Settings },
];

function ResizeGrip({ onMouseDown }: { onMouseDown: () => void }) {
  return (
    <div
      className="relative z-30 flex w-3 shrink-0 cursor-col-resize items-center justify-center bg-background"
      onMouseDown={onMouseDown}
    >
      <div className="flex h-16 w-2 items-center justify-center rounded-full border border-border bg-card shadow-sm hover:bg-accent">
        <GripVertical className="h-3.5 w-3.5 text-muted-foreground" />
      </div>
    </div>
  );
}

function UtilityPlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-[24px] border bg-card p-6 text-card-foreground shadow-sm">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{description}</p>
    </div>
  );
}

function SettingsPanel({
  theme,
  setTheme,
  fontFamily,
  setFontFamily,
  fontSize,
  setFontSize,
  apiKey,
  setApiKey,
  onSaveApiKey,
}: {
  theme: "light" | "dark" | "parchment";
  setTheme: React.Dispatch<React.SetStateAction<"light" | "dark" | "parchment">>;
  fontFamily: string;
  setFontFamily: React.Dispatch<React.SetStateAction<string>>;
  fontSize: number;
  setFontSize: React.Dispatch<React.SetStateAction<number>>;
  apiKey: string;
  setApiKey: React.Dispatch<React.SetStateAction<string>>;
  onSaveApiKey: () => void;
}) {
  return (
    <div className="rounded-[24px] border bg-card p-6 text-card-foreground shadow-sm">
      <h3 className="text-base font-semibold">Einstellungen</h3>
      <p className="mt-1 text-sm text-muted-foreground">Darstellung, Lesemodus und KI-Zugriff anpassen.</p>

      <div className="mt-6 space-y-6">
        <section>
          <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Design</div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: "light", label: "Hell" },
              { id: "parchment", label: "Sepia" },
              { id: "dark", label: "Dunkel" },
            ].map((option) => (
              <button
                key={option.id}
                className={`rounded-2xl border px-3 py-3 text-sm transition ${
                  theme === option.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-secondary text-secondary-foreground hover:bg-accent"
                }`}
                onClick={() => setTheme(option.id as "light" | "dark" | "parchment")}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Schrift</div>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: "serif", label: "Serif" },
              { id: "sans", label: "Sans" },
              { id: "mono", label: "Mono" },
              { id: "comic", label: "Kurvig" },
            ].map((option) => (
              <button
                key={option.id}
                className={`rounded-2xl border px-3 py-3 text-sm transition ${
                  fontFamily === option.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-secondary text-secondary-foreground hover:bg-accent"
                }`}
                onClick={() => setFontFamily(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            <span>Schriftgröße</span>
            <span className="normal-case tracking-normal">{fontSize}px</span>
          </div>
          <input
            type="range"
            min="14"
            max="28"
            value={fontSize}
            onChange={(e) => setFontSize(parseInt(e.target.value))}
            className="w-full accent-[hsl(var(--primary))]"
          />
        </section>

        <section>
          <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Gemini API-Key</div>
          <div className="space-y-3">
            <input
              type="password"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full rounded-2xl border bg-background px-4 py-3 text-sm outline-none transition focus:border-primary"
            />
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs leading-5 text-muted-foreground">
                Der Schlüssel wird lokal gespeichert und vom AI-Assistenten sowie von der semantischen Suche verwendet.
              </p>
              <Button className="rounded-full" onClick={onSaveApiKey}>Speichern</Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function MainLayout() {
  const [books, setBooks] = useState<DbBook[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [verses, setVerses] = useState<DbVerse[]>([]);
  const [recentNotes, setRecentNotes] = useState<NoteWithVerseInfo[]>([]);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [activeTool, setActiveTool] = useState<ToolPanel>(null);
  const [activeContext, setActiveContext] = useState<{ verse: DbVerse; lang: "de" | "ro" } | null>(null);
  const [aiContext, setAiContext] = useState<{ verses: DbVerse[]; lang: "de" | "ro" } | null>(null);
  const [pendingChapterId, setPendingChapterId] = useState<number | null>(null);

  const [selectedVerseIds, setSelectedVerseIds] = useState<Set<number>>(new Set());
  const [selectionLang, setSelectionLang] = useState<"de" | "ro" | null>(null);

  const [selectedBook, setSelectedBook] = useState<DbBook | null>(() => {
    const saved = localStorage.getItem("app_last_book");
    return saved ? JSON.parse(saved) : null;
  });
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(() => {
    const saved = localStorage.getItem("app_last_chapter");
    return saved ? JSON.parse(saved) : null;
  });

  const [theme, setTheme] = useState<"light" | "dark" | "parchment">(() => (localStorage.getItem("app_theme") as any) || "light");
  const [fontSize, setFontSize] = useState(() => parseInt(localStorage.getItem("app_font_size") || "18"));
  const [fontFamily, setFontFamily] = useState(() => localStorage.getItem("app_font_family") || "serif");
  const [translationView, setTranslationView] = useState<TranslationView>(() => (localStorage.getItem("app_translation_view") as TranslationView) || "both");
  const [apiKeyInput, setApiKeyInput] = useState(() => localStorage.getItem("gemini_api_key") || "");

  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [rightPanelOpen, setRightPanelOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(320);
  const [rightWidth, setRightWidth] = useState(380);
  const [resizingSide, setResizingSide] = useState<ResizeSide>(null);

  const pickerRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const readingViewportRef = useRef<HTMLDivElement>(null);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.remove("dark", "theme-parchment");
    if (theme === "dark") document.documentElement.classList.add("dark");
    if (theme === "parchment") document.documentElement.classList.add("theme-parchment");
    localStorage.setItem("app_theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("app_font_size", fontSize.toString());
    document.documentElement.style.setProperty("--verse-size", `${fontSize}px`);
  }, [fontSize]);

  useEffect(() => {
    localStorage.setItem("app_font_family", fontFamily);
    let cssFont = "serif";
    if (fontFamily === "sans") cssFont = "sans-serif";
    if (fontFamily === "mono") cssFont = "monospace";
    if (fontFamily === "comic") cssFont = '"Comic Sans MS", "Comic Sans", cursive';
    document.documentElement.style.setProperty("--verse-font", cssFont);
  }, [fontFamily]);

  useEffect(() => {
    localStorage.setItem("app_translation_view", translationView);
  }, [translationView]);

  useEffect(() => {
    if (selectedBook) localStorage.setItem("app_last_book", JSON.stringify(selectedBook));
    else localStorage.removeItem("app_last_book");
  }, [selectedBook]);

  useEffect(() => {
    if (selectedChapter) localStorage.setItem("app_last_chapter", JSON.stringify(selectedChapter));
    else localStorage.removeItem("app_last_chapter");
  }, [selectedChapter]);

  useEffect(() => {
    getBooks()
      .then((loadedBooks) => {
        setBooks(loadedBooks);
        if (!selectedBook && loadedBooks.length > 0) setSelectedBook(loadedBooks[0]);
      })
      .catch((e: Error | any) => setDbError(e?.message || e?.toString() || "Unknown DB Error"));

    void refreshNotes();
  }, []);

  useEffect(() => {
    if (!selectedBook) {
      setChapters([]);
      return;
    }

    getChapters(selectedBook.id)
      .then((loadedChapters) => {
        setChapters(loadedChapters);
        if (!loadedChapters.some((chapter) => chapter.id === selectedChapter?.id)) {
          setSelectedChapter(loadedChapters[0] ?? null);
        }
      })
      .catch(console.error);
  }, [selectedBook]);

  useEffect(() => {
    if (!pendingChapterId || chapters.length === 0) return;
    const nextChapter = chapters.find((chapter) => chapter.id === pendingChapterId);
    if (nextChapter) {
      setSelectedChapter(nextChapter);
      setPendingChapterId(null);
    }
  }, [chapters, pendingChapterId]);

  useEffect(() => {
    if (!selectedChapter) {
      setVerses([]);
      return;
    }

    getVerses(selectedChapter.id).then(setVerses).catch(console.error);
  }, [selectedChapter]);

  useEffect(() => {
    if (!selectedChapter || !readingViewportRef.current) return;

    readingViewportRef.current.scrollTo({ top: 0, behavior: "auto" });
  }, [selectedChapter?.id]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setIsPickerOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleMove = (event: MouseEvent) => {
      if (!resizingSide || !shellRef.current) return;
      const bounds = shellRef.current.getBoundingClientRect();

      if (resizingSide === "left") {
        const next = Math.min(Math.max(event.clientX - bounds.left - 64, 240), 520);
        setLeftWidth(next);
      } else {
        const next = Math.min(Math.max(bounds.right - event.clientX, 280), 520);
        setRightWidth(next);
      }
    };

    const stopResize = () => setResizingSide(null);

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", stopResize);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", stopResize);
    };
  }, [resizingSide]);

  const refreshNotes = async () => {
    try {
      const notes = await getAllNotesWithVerseInfo();
      setRecentNotes(notes.slice(0, 8));
    } catch (e) {
      console.error("Failed to refresh notes", e);
    }
  };

  const refreshVerses = async () => {
    if (!selectedChapter) return;
    try {
      setVerses(await getVerses(selectedChapter.id));
    } catch (e) {
      console.error("Failed to refresh verses", e);
    }
  };

  const navigateChapter = async (direction: "prev" | "next") => {
    if (!selectedBook || !selectedChapter || books.length === 0) return;

    const currentChapterIndex = chapters.findIndex((chapter) => chapter.id === selectedChapter.id);
    if (currentChapterIndex === -1) return;

    if (direction === "next" && currentChapterIndex < chapters.length - 1) {
      setSelectedChapter(chapters[currentChapterIndex + 1]);
      return;
    }

    if (direction === "prev" && currentChapterIndex > 0) {
      setSelectedChapter(chapters[currentChapterIndex - 1]);
      return;
    }

    const currentBookIndex = books.findIndex((book) => book.id === selectedBook.id);
    if (currentBookIndex === -1) return;

    const targetBookIndex = direction === "next" ? currentBookIndex + 1 : currentBookIndex - 1;
    if (targetBookIndex < 0 || targetBookIndex >= books.length) return;

    const targetBook = books[targetBookIndex];
    try {
      const targetBookChapters = await getChapters(targetBook.id);
      if (targetBookChapters.length === 0) return;
      setSelectedBook(targetBook);
      setPendingChapterId(
        direction === "next"
          ? targetBookChapters[0].id
          : targetBookChapters[targetBookChapters.length - 1].id
      );
    } catch (error) {
      console.error("Failed to navigate chapters", error);
    }
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      const isEditable =
        !!target?.isContentEditable ||
        tagName === "input" ||
        tagName === "textarea" ||
        tagName === "select" ||
        tagName === "button";

      if (isEditable) return;

      if (event.key === "ArrowRight") {
        event.preventDefault();
        void navigateChapter("next");
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        void navigateChapter("prev");
      } else if (event.key === "ArrowDown") {
        const viewport = readingViewportRef.current;
        if (!viewport) return;
        event.preventDefault();
        viewport.scrollBy({ top: Math.max(140, Math.floor(viewport.clientHeight * 0.18)), behavior: "smooth" });
      } else if (event.key === "ArrowUp") {
        const viewport = readingViewportRef.current;
        if (!viewport) return;
        event.preventDefault();
        viewport.scrollBy({ top: -Math.max(140, Math.floor(viewport.clientHeight * 0.18)), behavior: "smooth" });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [books, chapters, selectedBook, selectedChapter]);

  const handleVerseClick = (verse: DbVerse, lang: "de" | "ro", e: React.MouseEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const newSet = new Set(selectedVerseIds);
      if (newSet.has(verse.id)) {
        newSet.delete(verse.id);
        if (newSet.size === 0) setSelectionLang(null);
      } else {
        if (selectionLang !== lang && newSet.size > 0) newSet.clear();
        newSet.add(verse.id);
        setSelectionLang(lang);
      }
      setSelectedVerseIds(newSet);
    }
  };

  const handleAiClick = (verse: DbVerse, lang: "de" | "ro") => {
    let versesToPass = [verse];
    if (selectedVerseIds.has(verse.id) && selectedVerseIds.size > 1) {
      versesToPass = verses.filter((entry) => selectedVerseIds.has(entry.id));
    } else if (selectedVerseIds.size > 0 && !selectedVerseIds.has(verse.id)) {
      setSelectedVerseIds(new Set());
      setSelectionLang(null);
    }
    setAiContext({ verses: versesToPass, lang });
    setActiveTool("chat");
    setRightPanelOpen(true);
  };

  const handleNoteClick = (verse: DbVerse, lang: "de" | "ro") => {
    setActiveContext({ verse, lang });
    setActiveTool("notes");
    setRightPanelOpen(true);
  };

  const jumpToVerse = async (verse: DbVerse) => {
    try {
      const chapter = await getChapter(verse.chapter_id);
      if (!chapter) return;
      const book = books.find((entry) => entry.id === chapter.book_id);
      if (!book) return;
      setSelectedBook(book);
      setPendingChapterId(chapter.id);
      setActiveContext({ verse, lang: "de" });
      setRightPanelOpen(true);
    } catch (e) {
      console.error(e);
    }
  };

  const openNoteFromList = async (note: NoteWithVerseInfo) => {
    await jumpToVerse(note.verseObj);
    setActiveContext({ verse: note.verseObj, lang: "de" });
    setActiveTool("notes");
    setRightPanelOpen(true);
  };

  const handleSearchResult = async (verse: DbVerse) => {
    setIsSearchOpen(false);
    await jumpToVerse(verse);
  };

  const handleSaveApiKey = () => {
    const trimmed = apiKeyInput.trim();
    localStorage.setItem("gemini_api_key", trimmed);
    setApiKeyInput(trimmed);
  };

  const currentReference = useMemo(() => {
    if (!selectedBook || !selectedChapter) return "Kapitel auswählen";
    return `${selectedBook.name_de} ${selectedChapter.chapter_number}`;
  }, [selectedBook, selectedChapter]);

  const activeNavId = activeTool ?? "bible";

  return (
    <div ref={shellRef} className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      <aside className="flex w-16 shrink-0 flex-col items-center justify-between border-r bg-card py-5">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-border bg-background shadow-sm">
            <Sparkles className="h-5 w-5 text-amber-600" />
          </div>
          <Button variant="ghost" size="icon" className="rounded-2xl" onClick={() => setLeftPanelOpen((open) => !open)}>
            {leftPanelOpen ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </Button>
        </div>

        <div className="flex flex-col gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNavId === item.id;
            return (
              <Button
                key={item.id}
                variant="ghost"
                size="icon"
                className={`rounded-2xl ${active ? "bg-primary text-primary-foreground hover:bg-primary" : ""}`}
                onClick={() => {
                  if (item.id === "bible") setActiveTool(null);
                  else {
                    setActiveTool(item.id as ToolPanel);
                    setRightPanelOpen(true);
                  }
                }}
              >
                <Icon className="h-4 w-4" />
              </Button>
            );
          })}
        </div>
      </aside>

      {leftPanelOpen && (
        <>
          <aside style={{ width: leftWidth }} className="shrink-0 border-r bg-card">
            <div className="flex h-full flex-col">
              <div className="border-b px-6 py-6">
                <div className="text-sm font-semibold">Bibel-Studium</div>
                <div className="mt-1 text-xs text-muted-foreground">Lesen, vergleichen, notieren</div>
              </div>

              <div className="border-b px-4 py-3">
                <div className="rounded-2xl border bg-background p-2">
                  {navItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeNavId === item.id;
                    return (
                      <button
                        key={item.id}
                        className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition last:mb-0 ${
                          active ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                        }`}
                        onClick={() => {
                          if (item.id === "bible") setActiveTool(null);
                          else {
                            setActiveTool(item.id as ToolPanel);
                            setRightPanelOpen(true);
                          }
                        }}
                      >
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="px-6 pb-3 pt-5">
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Bücher</div>
              </div>
              <ScrollArea className="min-h-0 flex-1 px-4">
                <div className="space-y-1 pb-5">
                  {books.map((book) => (
                    <button
                      key={book.id}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition ${
                        selectedBook?.id === book.id ? "bg-accent text-accent-foreground" : "hover:bg-accent"
                      }`}
                      onClick={() => setSelectedBook(book)}
                    >
                      <span className="truncate">{book.name_de}</span>
                      <span className="ml-2 text-xs text-muted-foreground">{book.name_ro}</span>
                    </button>
                  ))}
                </div>
              </ScrollArea>

              <div className="border-t px-6 py-5">
                <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Kapitel</div>
                <div className="grid grid-cols-4 gap-2">
                  {chapters.map((chapter) => (
                    <button
                      key={chapter.id}
                      className={`rounded-xl px-2 py-2 text-sm transition ${
                        selectedChapter?.id === chapter.id ? "bg-primary text-primary-foreground" : "bg-secondary hover:bg-accent"
                      }`}
                      onClick={() => setSelectedChapter(chapter)}
                    >
                      {chapter.chapter_number}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mx-5 mb-5 rounded-[24px] border bg-secondary p-4">
                <div className="mb-2 flex items-center gap-2 text-amber-700">
                  <SunMedium className="h-4 w-4" />
                  <span className="text-xs font-semibold uppercase tracking-[0.18em]">Tagesvers</span>
                </div>
                <p className="text-sm leading-6">Dein Wort ist meines Fußes Leuchte und ein Licht auf meinem Weg.</p>
                <p className="mt-3 text-xs text-muted-foreground">Psalm 119,105</p>
              </div>
            </div>
          </aside>
          <ResizeGrip onMouseDown={() => setResizingSide("left")} />
        </>
      )}

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-30 border-b bg-card px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative" ref={pickerRef}>
              <button
                className="inline-flex items-center gap-2 rounded-2xl border bg-popover px-4 py-2 text-sm font-semibold text-popover-foreground shadow-sm"
                onClick={() => setIsPickerOpen((open) => !open)}
              >
                <BookOpen className="h-4 w-4 text-muted-foreground" />
                <span>{currentReference}</span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </button>

              {isPickerOpen && (
                <div className="absolute left-0 top-[calc(100%+12px)] z-[120] grid w-[560px] grid-cols-[1.25fr_1fr] overflow-hidden rounded-[24px] border bg-popover text-popover-foreground shadow-[0_30px_80px_rgba(0,0,0,0.18)]">
                  <ScrollArea className="max-h-[440px] border-r">
                    <div className="p-4">
                      {books.map((book) => (
                        <button
                          key={book.id}
                          className={`mb-1 flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition last:mb-0 ${
                            selectedBook?.id === book.id ? "bg-accent text-accent-foreground" : "hover:bg-accent"
                          }`}
                          onClick={() => setSelectedBook(book)}
                        >
                          <span>{book.name_de}</span>
                          <span className="ml-2 text-xs text-muted-foreground">{book.name_ro}</span>
                        </button>
                      ))}
                    </div>
                  </ScrollArea>

                  <div className="p-4">
                    <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                      {selectedBook ? selectedBook.name_de : "Kapitel"}
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {chapters.map((chapter) => (
                        <button
                          key={chapter.id}
                          className={`rounded-xl px-2 py-2 text-sm transition ${
                            selectedChapter?.id === chapter.id ? "bg-primary text-primary-foreground" : "bg-secondary hover:bg-accent"
                          }`}
                          onClick={() => {
                            setSelectedChapter(chapter);
                            setIsPickerOpen(false);
                          }}
                        >
                          {chapter.chapter_number}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="inline-flex items-center rounded-2xl border bg-secondary p-1 text-xs">
              <button className="rounded-xl bg-card px-3 py-1.5 font-medium shadow-sm">Parallelansicht</button>
              <button className="rounded-xl px-3 py-1.5 text-muted-foreground" onClick={() => setRightPanelOpen((open) => !open)}>
                <Languages className="h-4 w-4" />
              </button>
            </div>

            <div className="ml-auto flex items-center gap-2">
              <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setIsSearchOpen(true)}>
                <Search className="h-4 w-4" />
              </Button>
              <div className="inline-flex items-center rounded-2xl border bg-secondary p-1 text-xs">
                {[
                  { id: "both", label: "Beide" },
                  { id: "de", label: "DE" },
                  { id: "ro", label: "RO" },
                ].map((option) => (
                  <button
                    key={option.id}
                    className={`rounded-xl px-3 py-1.5 font-medium transition ${
                      translationView === option.id
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:bg-accent"
                    }`}
                    onClick={() => setTranslationView(option.id as TranslationView)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as "light" | "dark" | "parchment")}
                className="rounded-2xl border bg-popover px-3 py-2 text-sm outline-none"
              >
                <option value="light">Hell</option>
                <option value="parchment">Sepia</option>
                <option value="dark">Dunkel</option>
              </select>
              <select
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
                className="rounded-2xl border bg-popover px-3 py-2 text-sm outline-none"
              >
                <option value="serif">Serif</option>
                <option value="sans">Sans</option>
                <option value="mono">Mono</option>
                <option value="comic">Kurvig</option>
              </select>
              <input
                type="range"
                min="14"
                max="28"
                value={fontSize}
                onChange={(e) => setFontSize(parseInt(e.target.value))}
                className="w-24 accent-[hsl(var(--primary))]"
              />
              <Button variant="ghost" size="icon" className="rounded-full" title="Vorheriges Kapitel" onClick={() => void navigateChapter("prev")}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="rounded-full" title="Nächstes Kapitel" onClick={() => void navigateChapter("next")}>
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setRightPanelOpen((open) => !open)}>
                {rightPanelOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </header>

        <div className="min-h-0 flex flex-1 overflow-hidden">
          <div className="min-w-0 flex-1">
            {dbError ? (
              <div className="flex h-full items-center justify-center p-8">
                <div className="max-w-lg rounded-[24px] border border-red-200 bg-red-50 px-6 py-5 text-sm text-red-700 shadow-sm">
                  Datenbankfehler: {dbError}
                </div>
              </div>
            ) : (
              <ResizablePanelGroup direction="horizontal" className="h-full">
                <ResizablePanel defaultSize={100} minSize={50}>
                  <div className="relative flex h-full min-h-0 flex-col bg-card">
                    <Button
                      variant="outline"
                      size="icon"
                      className="absolute left-3 top-1/2 z-20 h-10 w-10 -translate-y-1/2 rounded-full bg-background/95 shadow-md backdrop-blur"
                      title="Vorheriges Kapitel"
                      onClick={() => void navigateChapter("prev")}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      className="absolute right-3 top-1/2 z-20 h-10 w-10 -translate-y-1/2 rounded-full bg-background/95 shadow-md backdrop-blur"
                      title="Nächstes Kapitel"
                      onClick={() => void navigateChapter("next")}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                    <div
                      className={`grid shrink-0 border-b ${
                        translationView === "both" ? "grid-cols-2" : "grid-cols-1"
                      }`}
                    >
                      {(translationView === "both" || translationView === "de") && (
                        <div className={`${translationView === "both" ? "border-r" : ""} px-6 py-4`}>
                          <div className="text-sm font-semibold">{selectedBook?.name_de || "Elberfelder 2006"}</div>
                          <div className="mt-1 text-xs text-muted-foreground">Deutsch</div>
                        </div>
                      )}
                      {(translationView === "both" || translationView === "ro") && (
                        <div className="px-6 py-4">
                          <div className="text-sm font-semibold">{selectedBook?.name_ro || "Cornilescu"}</div>
                          <div className="mt-1 text-xs text-muted-foreground">Română</div>
                        </div>
                      )}
                    </div>

                    <ScrollArea className="min-h-0 flex-1 px-4 py-4" viewportRef={readingViewportRef}>
                      {verses.length > 0 ? (
                        <div className="space-y-3 pb-20">
                          {verses.map((verse) => (
                            <div
                              key={verse.id}
                              className={`grid gap-4 ${
                                translationView === "both" ? "grid-cols-2" : "grid-cols-1"
                              }`}
                            >
                              {(translationView === "both" || translationView === "de") && (
                                <Verse
                                  verse={verse}
                                  text={verse.text_de}
                                  lang="de"
                                  onAiClick={handleAiClick}
                                  onNoteClick={(item) => handleNoteClick(item, "de")}
                                  isSelected={selectedVerseIds.has(verse.id) && selectionLang === "de"}
                                  onVerseClick={handleVerseClick}
                                />
                              )}
                              {(translationView === "both" || translationView === "ro") && (
                                <Verse
                                  verse={verse}
                                  text={verse.text_ro}
                                  lang="ro"
                                  onAiClick={handleAiClick}
                                  onNoteClick={(item) => handleNoteClick(item, "ro")}
                                  isSelected={selectedVerseIds.has(verse.id) && selectionLang === "ro"}
                                  onVerseClick={handleVerseClick}
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="px-4 py-10 text-center text-sm text-muted-foreground">Wählen Sie ein Buch und Kapitel aus.</div>
                      )}
                    </ScrollArea>
                  </div>
                </ResizablePanel>
              </ResizablePanelGroup>
            )}
          </div>

          {rightPanelOpen && <ResizeGrip onMouseDown={() => setResizingSide("right")} />}

          {rightPanelOpen ? (
            <aside style={{ width: rightWidth }} className="shrink-0 border-l bg-card">
              <div className="flex h-full flex-col">
                <div className="flex items-center justify-between border-b px-5 py-4">
                  <div>
                    <div className="text-sm font-semibold">
                      {activeTool === "chat"
                        ? "AI-Assistent"
                        : activeTool === "settings"
                          ? "Einstellungen"
                          : activeTool === "plans"
                            ? "Lesepläne"
                            : activeTool === "bookmarks"
                              ? "Lesezeichen"
                              : activeTool === "compare"
                                ? "Vergleichen"
                                : "Notizen"}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">Arbeitsbereich rechts</div>
                  </div>
                  <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setRightPanelOpen(false)}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>

                <div className="min-h-0 flex-1 p-4">
                  <Suspense fallback={<PanelLoader />}>
                    {activeTool === "chat" ? (
                      <div className="h-full overflow-hidden rounded-[24px] border bg-card shadow-sm">
                        <AiChat
                          context={aiContext}
                          onClose={() => setActiveTool(null)}
                          isExpanded={false}
                          onToggleExpand={() => {}}
                        />
                      </div>
                    ) : activeTool === "settings" ? (
                      <SettingsPanel
                        theme={theme}
                        setTheme={setTheme}
                        fontFamily={fontFamily}
                        setFontFamily={setFontFamily}
                        fontSize={fontSize}
                        setFontSize={setFontSize}
                        apiKey={apiKeyInput}
                        setApiKey={setApiKeyInput}
                        onSaveApiKey={handleSaveApiKey}
                      />
                    ) : activeTool === "plans" ? (
                      <UtilityPlaceholder title="Lesepläne" description="Bereich vorbereitet. Hier können wir als Nächstes tägliche Pläne und Fortschritt ergänzen." />
                    ) : activeTool === "bookmarks" ? (
                      <UtilityPlaceholder title="Lesezeichen" description="Bereich vorbereitet. Als Nächstes können wir gespeicherte Verse und Sammlungen ergänzen." />
                    ) : activeTool === "compare" ? (
                      <UtilityPlaceholder title="Vergleichen" description="Mehrfachauswahl funktioniert bereits per Strg/Cmd-Klick. Dieser Bereich kann als Nächstes zu einem fokussierten Vergleichsmodus ausgebaut werden." />
                    ) : activeTool === "notes" && activeContext ? (
                      <NoteEditor
                        context={activeContext}
                        onClose={() => setActiveTool(null)}
                        onNoteSaved={() => {
                          void refreshNotes();
                          void refreshVerses();
                          setActiveTool(null);
                        }}
                      />
                    ) : (
                      <div className="flex h-full min-h-0 flex-col gap-4">
                        <div className="flex items-center justify-between px-1">
                          <div>
                            <div className="text-sm font-semibold">Letzte Notizen</div>
                            <div className="mt-1 text-xs text-muted-foreground">Springen Sie direkt zu Ihrer letzten Arbeit.</div>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            className="rounded-full"
                            onClick={() => activeContext && setActiveTool("notes")}
                            disabled={!activeContext}
                          >
                            Neue Notiz
                          </Button>
                        </div>

                        <ScrollArea className="min-h-0 flex-1">
                          <div className="space-y-3 pr-1">
                            {recentNotes.length > 0 ? recentNotes.map((note) => (
                              <button
                                key={note.id}
                                className="w-full rounded-2xl border bg-card p-4 text-left transition hover:bg-accent"
                                onClick={() => void openNoteFromList(note)}
                              >
                                <div className="flex items-center gap-2 text-xs font-semibold">
                                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                                  {note.reference}
                                </div>
                                <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted-foreground">{note.markdown_content}</p>
                                <div className="mt-3 text-xs text-muted-foreground">{new Date(note.updated_at).toLocaleDateString()}</div>
                              </button>
                            )) : (
                              <div className="rounded-2xl border border-dashed p-5 text-sm text-muted-foreground">
                                Noch keine Notizen vorhanden.
                              </div>
                            )}
                          </div>
                        </ScrollArea>
                      </div>
                    )}
                  </Suspense>
                </div>
              </div>
            </aside>
          ) : (
            <aside className="flex w-14 shrink-0 flex-col items-center justify-center gap-2 border-l bg-card py-4">
              <Button variant="ghost" size="icon" className="rounded-2xl" onClick={() => { setActiveTool("notes"); setRightPanelOpen(true); }}>
                <StickyNote className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="rounded-2xl" onClick={() => { setActiveTool("chat"); setRightPanelOpen(true); }}>
                <MessageSquare className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="rounded-2xl" onClick={() => { setActiveTool("settings"); setRightPanelOpen(true); }}>
                <Settings className="h-4 w-4" />
              </Button>
            </aside>
          )}
        </div>
      </main>

      <Suspense fallback={null}>
        <SearchModal
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          onResultClick={handleSearchResult}
        />
      </Suspense>
    </div>
  );
}
