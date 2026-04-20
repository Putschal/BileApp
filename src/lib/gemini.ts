interface ChatMessage {
    role: "user" | "model";
    parts: { text: string }[];
}

const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
const GEMINI_MODEL_FALLBACKS = [
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash-lite",
];

function formatGeminiError(status: number, errorMsg: string) {
    try {
        const parsed = JSON.parse(errorMsg);
        const message = parsed?.error?.message as string | undefined;
        const details = parsed?.error?.details as Array<any> | undefined;
        const quotaViolations = details?.find((detail) => detail?.["@type"] === "type.googleapis.com/google.rpc.QuotaFailure")?.violations;
        const model = quotaViolations?.[0]?.quotaDimensions?.model;

        if (status === 429 || parsed?.error?.status === "RESOURCE_EXHAUSTED") {
            const modelHint = model ? ` (${model})` : "";
            return `Gemini meldet aktuell ein Quota-/Rate-Limit für diesen API-Key bzw. das zugehörige Projekt${modelHint}. Bitte prüfe in Google AI Studio das Projekt, Billing und die Gemini-API-Quoten oder versuche es mit einem anderen API-Key.`;
        }

        if (status === 503) {
            return `Gemini ist aktuell stark ausgelastet. Die App hat bereits auf alternative Modelle umgeschaltet, aber im Moment hat keines davon geantwortet. Bitte versuche es gleich noch einmal.`;
        }

        if (message) {
            return `Gemini API Error: ${status} ${message}`;
        }
    } catch {
        // Fall back to the raw error message below.
    }

    return `Gemini API Error: ${status} ${errorMsg}`;
}

function getModelCandidates(model?: string) {
    if (!model) return GEMINI_MODEL_FALLBACKS;
    const ordered = [model, ...GEMINI_MODEL_FALLBACKS.filter((entry) => entry !== model)];
    return ordered;
}

async function fetchWithGeminiFallback(
    endpointFactory: (model: string) => string,
    body: unknown,
    preferredModel?: string
) {
    let lastError: Error | null = null;

    for (const model of getModelCandidates(preferredModel)) {
        const response = await fetch(endpointFactory(model), {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });

        if (response.ok) {
            return { response, model };
        }

        const errorMsg = await response.text();
        lastError = new Error(formatGeminiError(response.status, errorMsg));

        const shouldFallback = response.status === 503 || response.status === 500 || response.status === 502 || response.status === 504;
        if (!shouldFallback) {
            throw lastError;
        }
    }

    throw lastError ?? new Error("Gemini request failed");
}

export async function* streamGeminiResponse(
    chatHistory: ChatMessage[],
    apiKey: string,
    model = DEFAULT_GEMINI_MODEL
) {
    const { response } = await fetchWithGeminiFallback(
        (candidateModel) =>
            `https://generativelanguage.googleapis.com/v1beta/models/${candidateModel}:streamGenerateContent?alt=sse&key=${apiKey}`,
        {
            contents: chatHistory,
        },
        model
    );

    const reader = response.body?.getReader();
    if (!reader) throw new Error("No response body");

    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine.startsWith("data: ")) continue;

            const data = trimmedLine.slice(6);
            if (data === "[DONE]") continue;

            try {
                const parsed = JSON.parse(data);
                const textChunk = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
                if (textChunk) yield textChunk;
            } catch {
                // Ignore parse errors on incomplete chunks.
            }
        }
    }
}

export interface SemanticReference {
    book_id: number;
    chapter: number;
    verse: number;
}

export async function searchVersesSemantic(
    query: string,
    apiKey: string,
    books: { id: number; name_de: string }[],
    model = DEFAULT_GEMINI_MODEL
): Promise<SemanticReference[]> {
    const booksList = books.map((b) => `${b.id}: ${b.name_de}`).join("\n");

    const systemInstruction = `Du bist ein Bibel-Experte. Finde 5 bis 15 Bibelverse, die thematisch am besten zu der folgenden Suchanfrage passen, selbst wenn die genauen Wörter nicht im Vers vorkommen.
Deine Ausgabe MUSS ein strikt gültiges JSON-Array sein, das Objekte in diesem genauen Format enthält: {"book_id": 1, "chapter": 1, "verse": 1}
Hier ist die Liste der Bücher und ihrer IDs, die du verwenden MUSST (verwende nur diese IDs):
${booksList}

Antworte NUR mit dem JSON-Array, kein Markdown, kein Erklärtext.`;

    const { response } = await fetchWithGeminiFallback(
        (candidateModel) =>
            `https://generativelanguage.googleapis.com/v1beta/models/${candidateModel}:generateContent?key=${apiKey}`,
        {
            system_instruction: {
                parts: [{ text: systemInstruction }],
            },
            contents: [
                {
                    role: "user",
                    parts: [{ text: `Suchanfrage: "${query}"` }],
                },
            ],
            generationConfig: {
                responseMimeType: "application/json",
            },
        },
        model
    );

    const data = await response.json();
    const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!textResponse) {
        throw new Error("No text returned from Gemini");
    }

    try {
        return JSON.parse(textResponse) as SemanticReference[];
    } catch {
        console.error("Failed to parse Gemini JSON output:", textResponse);
        throw new Error("Gemini returned invalid JSON");
    }
}
