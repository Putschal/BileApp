import type Database from "@tauri-apps/plugin-sql";
import type { Database as SqlJsDatabase, SqlJsStatic } from "sql.js";

let tauriDbInstance: Database | null = null;
let sqlJsDbInstance: SqlJsDatabase | null = null;

const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

async function loadTauriModules() {
    const [{ appDataDir, join, resolveResource }, { exists, copyFile, mkdir }, sqlModule] = await Promise.all([
        import("@tauri-apps/api/path"),
        import("@tauri-apps/plugin-fs"),
        import("@tauri-apps/plugin-sql"),
    ]);

    return {
        appDataDir,
        join,
        resolveResource,
        exists,
        copyFile,
        mkdir,
        Database: sqlModule.default,
    };
}

async function loadSqlJsModules(): Promise<{ initSqlJs: typeof import("sql.js")["default"]; sqlWasmUrl: string }> {
    const [{ default: initSqlJs }, wasmModule] = await Promise.all([
        import("sql.js"),
        import("sql.js/dist/sql-wasm.wasm?url"),
    ]);

    return {
        initSqlJs,
        sqlWasmUrl: wasmModule.default,
    };
}

export async function getDb(): Promise<Database | SqlJsDatabase> {
    if (isTauri) {
        if (tauriDbInstance) return tauriDbInstance;
        try {
            const { appDataDir, join, resolveResource, exists, copyFile, mkdir, Database } = await loadTauriModules();
            const appDataDirPath = await appDataDir();
            if (!(await exists(appDataDirPath))) {
                await mkdir(appDataDirPath, { recursive: true });
            }
            const dbPath = await join(appDataDirPath, "bible.db");
            if (!(await exists(dbPath))) {
                console.log("Database not found in AppData, copying from resources...");
                try {
                    const resourcePath = await resolveResource("db/bible.db");
                    await copyFile(resourcePath, dbPath);
                } catch (err) {
                    console.error("Failed to copy bundled database.", err);
                }
            }
            tauriDbInstance = await Database.load("sqlite:bible.db");
            return tauriDbInstance;
        } catch (error) {
            console.error("Failed to load SQLite DB:", error);
            throw error;
        }
    }

    if (sqlJsDbInstance) return sqlJsDbInstance;
    try {
        const { initSqlJs, sqlWasmUrl } = await loadSqlJsModules();
        console.log("Running in Web Mode, loading sql.js with WASM URL:", sqlWasmUrl);
        const SQL: SqlJsStatic = await initSqlJs({
            locateFile: () => sqlWasmUrl,
        });
        const response = await fetch("/bible.db");
        if (!response.ok) {
            throw new Error("Failed to fetch bible.db from public folder");
        }
        const buffer = await response.arrayBuffer();
        sqlJsDbInstance = new SQL.Database(new Uint8Array(buffer));
        console.log("sql.js database loaded successfully in memory");
        return sqlJsDbInstance;
    } catch (error) {
        console.error("Failed to load sql.js DB:", error);
        throw error;
    }
}

export async function queryDb<T>(sql: string, params: any[] = []): Promise<T[]> {
    const db = await getDb();
    if (isTauri) {
        return await (db as Database).select<T[]>(sql, params);
    }

    const sqlDb = db as SqlJsDatabase;
    try {
        const stmt = sqlDb.prepare(sql);
        stmt.bind(params);
        const results: any[] = [];
        while (stmt.step()) {
            results.push(stmt.getAsObject());
        }
        stmt.free();
        return results as T[];
    } catch (e) {
        console.error("Query Db Error: ", sql, params, e);
        throw e;
    }
}

export async function executeDb(sql: string, params: any[] = []): Promise<void> {
    const db = await getDb();
    if (isTauri) {
        await (db as Database).execute(sql, params);
        return;
    }

    const sqlDb = db as SqlJsDatabase;
    try {
        const stmt = sqlDb.prepare(sql);
        stmt.bind(params);
        stmt.step();
        stmt.free();
    } catch (e) {
        console.error("Execute Db Error: ", sql, params, e);
        throw e;
    }
}

export interface Book {
    id: number;
    abbreviation: string;
    name_ro: string;
    name_de: string;
    testament: string;
}

export interface Chapter {
    id: number;
    book_id: number;
    chapter_number: number;
}

export interface Verse {
    id: number;
    chapter_id: number;
    verse_number: number;
    text_ro: string;
    text_de: string;
    has_note?: boolean;
    book_name_de?: string;
    book_name_ro?: string;
    chapter_number?: number;
}

export interface Note {
    id: number;
    verse_id: number;
    markdown_content: string;
    created_at: string;
    updated_at: string;
}

export interface NoteWithVerseInfo extends Note {
    verseText: string;
    reference: string;
    verseObj: Verse;
}

export async function getBooks(): Promise<Book[]> {
    return await queryDb<Book>("SELECT * FROM book");
}

export async function getChapters(bookId: number): Promise<Chapter[]> {
    return await queryDb<Chapter>("SELECT * FROM chapter WHERE book_id = ?", [bookId]);
}

export async function getChapter(chapterId: number): Promise<Chapter | null> {
    const res = await queryDb<Chapter>("SELECT * FROM chapter WHERE id = ?", [chapterId]);
    return res.length > 0 ? res[0] : null;
}

export async function getVerses(chapterId: number): Promise<Verse[]> {
    const rows = await queryDb<any>(
        `
        SELECT v.*, CASE WHEN n.id IS NOT NULL THEN 1 ELSE 0 END as has_note
        FROM verse v
        LEFT JOIN note n ON v.id = n.verse_id AND n.markdown_content != ''
        WHERE v.chapter_id = ?
        GROUP BY v.id
    `,
        [chapterId]
    );

    return rows.map((r) => ({
        ...r,
        has_note: r.has_note === 1 || r.has_note === true,
    })) as Verse[];
}

export async function searchVerses(query: string): Promise<Verse[]> {
    const searchPattern = `%${query}%`;
    return await queryDb<Verse>(
        `SELECT v.*, b.name_de as book_name_de, b.name_ro as book_name_ro, c.chapter_number
         FROM verse v
         JOIN chapter c ON v.chapter_id = c.id
         JOIN book b ON c.book_id = b.id
         WHERE v.text_de LIKE ? OR v.text_ro LIKE ? LIMIT 50`,
        [searchPattern, searchPattern]
    );
}

export async function getNoteForVerse(verseId: number): Promise<Note | null> {
    const notes = await queryDb<Note>("SELECT * FROM note WHERE verse_id = ? ORDER BY id DESC LIMIT 1", [verseId]);
    return notes.length > 0 ? notes[0] : null;
}

export async function saveNoteForVerse(verseId: number, content: string): Promise<void> {
    const existing = await getNoteForVerse(verseId);
    if (existing) {
        await executeDb("UPDATE note SET markdown_content = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [content, existing.id]);
    } else {
        await executeDb("INSERT INTO note (verse_id, markdown_content) VALUES (?, ?)", [verseId, content]);
    }
}

export async function deleteNoteForVerse(verseId: number): Promise<void> {
    await executeDb("DELETE FROM note WHERE verse_id = ?", [verseId]);
}

export async function getAllNotesWithVerseInfo(): Promise<NoteWithVerseInfo[]> {
    const rows = await queryDb<any>(
        `SELECT
            n.*,
            v.id as verse_id_value,
            v.chapter_id,
            v.verse_number,
            v.text_de,
            v.text_ro,
            b.name_de as book_name_de,
            b.name_ro as book_name_ro,
            c.chapter_number
         FROM note n
         JOIN verse v ON v.id = n.verse_id
         JOIN chapter c ON c.id = v.chapter_id
         JOIN book b ON b.id = c.book_id
         WHERE n.markdown_content != ''
         ORDER BY n.updated_at DESC`
    );

    return rows.map((row) => ({
        id: row.id,
        verse_id: row.verse_id,
        markdown_content: row.markdown_content,
        created_at: row.created_at,
        updated_at: row.updated_at,
        verseText: row.text_de || row.text_ro,
        reference: `${row.book_name_de} ${row.chapter_number}, ${row.verse_number}`,
        verseObj: {
            id: row.verse_id_value,
            chapter_id: row.chapter_id,
            verse_number: row.verse_number,
            text_de: row.text_de,
            text_ro: row.text_ro,
            book_name_de: row.book_name_de,
            book_name_ro: row.book_name_ro,
            chapter_number: row.chapter_number,
        } as Verse,
    }));
}

export async function getVersesByCoordinates(refs: { book_id: number; chapter: number; verse: number }[]): Promise<Verse[]> {
    if (refs.length === 0) return [];

    const conditions = refs.map(() => "(c.book_id = ? AND c.chapter_number = ? AND v.verse_number = ?)");
    const params = refs.flatMap((r) => [r.book_id, r.chapter, r.verse]);

    const query = `
        SELECT v.*, b.name_de as book_name_de, b.name_ro as book_name_ro, c.chapter_number, CASE WHEN n.id IS NOT NULL THEN 1 ELSE 0 END as has_note
        FROM verse v
        JOIN chapter c ON v.chapter_id = c.id
        JOIN book b ON c.book_id = b.id
        LEFT JOIN note n ON v.id = n.verse_id AND n.markdown_content != ''
        WHERE ${conditions.join(" OR ")}
        GROUP BY v.id
    `;

    const rows = await queryDb<any>(query, params);

    return rows.map((r) => ({
        ...r,
        has_note: r.has_note === 1 || r.has_note === true,
    })) as Verse[];
}
