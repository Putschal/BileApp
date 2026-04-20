import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Bot, Send, User, X } from "lucide-react";
import { Verse as DbVerse } from "@/lib/db";
import { streamGeminiResponse } from "@/lib/gemini";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";

interface AiChatProps {
    context: { verses: DbVerse[]; lang: "de" | "ro" } | null;
    onClose: () => void;
    isExpanded: boolean;
    onToggleExpand: () => void;
}

interface Message {
    id: string;
    role: "user" | "ai";
    content: string;
}

const EXPLAIN_ONE = "Erkläre diesen Vers";
const EXPLAIN_MANY = "Erkläre diese Verse";

function isStructuredError(content: string) {
    return content.startsWith("Fehler:") || content.includes("RESOURCE_EXHAUSTED") || content.includes("\"error\":");
}

export function AiChat({ context, onClose }: AiChatProps) {
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [apiKey, setApiKey] = useState(localStorage.getItem("gemini_api_key") || "");
    const [isEditingKey, setIsEditingKey] = useState(!apiKey);
    const [promptLength, setPromptLength] = useState<"short" | "medium" | "long">("medium");

    const contextText = useMemo(
        () => context?.verses.map((verse) => (context.lang === "de" ? verse.text_de : verse.text_ro)).join(" ") ?? "",
        [context]
    );

    const saveKey = () => {
        localStorage.setItem("gemini_api_key", apiKey.trim());
        setApiKey(apiKey.trim());
        setIsEditingKey(false);
    };

    const buildContextPrompt = (baseInput: string) => {
        if (!context) return baseInput;

        if (baseInput.startsWith(EXPLAIN_ONE) || baseInput.startsWith(EXPLAIN_MANY)) {
            const isPlural = context.verses.length > 1;
            if (promptLength === "short") {
                return `Erkläre kurz die wichtigsten Dinge zu ${isPlural ? "diesen Versen" : "diesem Vers"} (Bedeutung im Kontext und historischer Hintergrund) in maximal 2 Absätzen:\n"${contextText}"`;
            }

            if (promptLength === "medium") {
                return `Erkläre ${isPlural ? "diese Verse" : "diesen Vers"} im biblischen Kontext und gib den historischen Hintergrund an:\n"${contextText}"`;
            }

            return `Gib mir eine sehr ausführliche, detaillierte theologische, historische und kontextuelle Analyse ${isPlural ? "dieser Verse" : "dieses Verses"}, formatiert mit Überschriften, Aufzählungen und Absätzen:\n"${contextText}"`;
        }

        return baseInput;
    };

    const handleSend = async (rawInput = input) => {
        const trimmed = rawInput.trim();
        if (!trimmed || !apiKey.trim()) return;

        const finalInput = buildContextPrompt(trimmed);
        const userMsg: Message = { id: Date.now().toString(), role: "user", content: finalInput };
        const newMessages = [...messages, userMsg];
        setMessages(newMessages);
        if (rawInput === input) setInput("");

        try {
            let currentAiMsg = "";
            const aiMsgId = (Date.now() + 1).toString();

            setMessages((prev) => [...prev, { id: aiMsgId, role: "ai", content: "..." }]);

            const apiMessages = newMessages
                .filter((message) => message.content !== "..." && message.content.trim() !== "")
                .map((message) => ({
                    role: message.role === "ai" ? ("model" as const) : ("user" as const),
                    parts: [{ text: message.content }],
                }));

            for await (const chunk of streamGeminiResponse(apiMessages, apiKey.trim())) {
                currentAiMsg += chunk;
                setMessages((prev) => prev.map((message) => (message.id === aiMsgId ? { ...message, content: currentAiMsg } : message)));
            }
        } catch (e: any) {
            setMessages((prev) =>
                prev.map((message) =>
                    message.content === "..." ? { ...message, content: `Fehler: ${e.message}` } : message
                )
            );
        }
    };

    return (
        <div className="flex h-full min-h-0 flex-col bg-card text-card-foreground">
            <div className="flex items-center justify-between border-b bg-card/95 px-4 py-4">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <Bot className="h-5 w-5" />
                    </div>
                    <div>
                        <div className="text-sm font-semibold text-card-foreground">AI-Assistent</div>
                        <div className="text-xs text-muted-foreground">Erklärungen und Kontext</div>
                    </div>
                </div>
                <Button variant="ghost" size="icon" className="rounded-full text-muted-foreground" onClick={onClose}>
                    <X className="h-4 w-4" />
                </Button>
            </div>

            {isEditingKey && (
                <div className="border-b bg-muted/45 px-4 py-4 text-sm">
                    <p className="mb-2 text-muted-foreground">Bitte gib deinen Gemini API-Key ein:</p>
                    <div className="flex gap-2">
                        <Input
                            type="password"
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                            placeholder="AIzaSy..."
                            className="rounded-2xl bg-background"
                        />
                        <Button className="rounded-full" onClick={saveKey}>Speichern</Button>
                    </div>
                </div>
            )}

            {context && (
                <div className="border-b bg-accent/40 px-4 py-4 text-sm">
                    <div className="mb-2 font-semibold text-card-foreground">
                        Aktueller Kontext ({context.verses.length} Vers{context.verses.length > 1 ? "e" : ""})
                    </div>
                    <div className="max-h-28 overflow-y-auto rounded-2xl border bg-background/90 px-4 py-3 italic leading-6 text-muted-foreground">
                        "{contextText}"
                    </div>

                    <div className="mt-3 flex flex-col gap-2">
                        <div className="grid grid-cols-3 gap-2">
                            {(["short", "medium", "long"] as const).map((size) => (
                                <button
                                    key={size}
                                    className={`rounded-xl border px-3 py-2 text-xs transition ${
                                        promptLength === size
                                            ? "border-primary bg-primary text-primary-foreground"
                                            : "border-border bg-background text-muted-foreground hover:bg-accent"
                                    }`}
                                    onClick={() => setPromptLength(size)}
                                >
                                    {size === "short" ? "Kurz" : size === "medium" ? "Mittel" : "Lang"}
                                </button>
                            ))}
                        </div>
                        <Button
                            variant="outline"
                            className="rounded-full bg-background"
                            onClick={() => {
                                const prompt = context.verses.length > 1 ? EXPLAIN_MANY : EXPLAIN_ONE;
                                setInput(prompt);
                                void handleSend(prompt);
                            }}
                        >
                            {context.verses.length > 1 ? "Verse erklären lassen" : "Vers erklären lassen"}
                        </Button>
                    </div>
                </div>
            )}

            <ScrollArea className="min-h-0 flex-1">
                <div className="space-y-4 px-4 py-4">
                    {messages.length === 0 && !context && (
                        <div className="rounded-2xl border border-dashed bg-muted/20 px-4 py-6 text-center text-sm text-muted-foreground">
                            Wähle einen Vers aus oder stelle eine Frage.
                        </div>
                    )}

                    {messages.map((message) => (
                        <div key={message.id} className={`flex min-w-0 gap-3 ${message.role === "user" ? "flex-row-reverse" : ""}`}>
                            <div
                                className={`mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                                    message.role === "user" ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"
                                }`}
                            >
                                {message.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                            </div>
                            <div
                                className={`min-w-0 max-w-full rounded-2xl px-4 py-3 text-sm shadow-sm sm:max-w-[94%] ${
                                    message.role === "user"
                                        ? "bg-primary text-primary-foreground"
                                        : "border bg-card text-card-foreground"
                                }`}
                            >
                                {message.role === "ai" ? (
                                    isStructuredError(message.content) ? (
                                        <pre className="overflow-x-auto whitespace-pre-wrap break-all text-xs leading-6 text-card-foreground">
                                            {message.content}
                                        </pre>
                                    ) : (
                                        <div className="prose prose-sm max-w-none break-words text-inherit dark:prose-invert prose-p:my-2 prose-p:leading-7 prose-pre:overflow-x-auto prose-code:break-all">
                                            <ReactMarkdown
                                                components={{
                                                    p: ({ children }) => <p className="whitespace-pre-wrap break-words">{children}</p>,
                                                    code: ({ children }) => (
                                                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs text-card-foreground">
                                                            {children}
                                                        </code>
                                                    ),
                                                    pre: ({ children }) => (
                                                        <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-xl bg-muted/70 p-3 text-xs leading-6">
                                                            {children}
                                                        </pre>
                                                    ),
                                                }}
                                            >
                                                {message.content}
                                            </ReactMarkdown>
                                        </div>
                                    )
                                ) : (
                                    <div className="whitespace-pre-wrap break-words">{message.content}</div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </ScrollArea>

            <div className="border-t bg-card/95 px-4 py-4">
                <div className="flex gap-2">
                    {!isEditingKey && (
                        <Button variant="outline" className="rounded-full bg-background" onClick={() => setIsEditingKey(true)}>
                            Schlüssel
                        </Button>
                    )}
                    <Input
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="Frage an die KI..."
                        onKeyDown={(e) => e.key === "Enter" && void handleSend()}
                        disabled={!apiKey.trim()}
                        className="rounded-full bg-background"
                    />
                    <Button
                        onClick={() => void handleSend()}
                        disabled={!apiKey.trim() || !input.trim()}
                        className="h-10 w-10 rounded-full p-0"
                    >
                        <Send className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </div>
    );
}
