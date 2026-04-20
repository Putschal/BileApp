const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, '../src-tauri/bible.db');
// Remove existing DB to start fresh
if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
}

const db = new Database(dbPath);

console.log('Creating tables...');
db.exec(`
  CREATE TABLE IF NOT EXISTS book (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    abbreviation TEXT UNIQUE,
    name_ro TEXT,
    name_de TEXT,
    testament TEXT
  );

  CREATE TABLE IF NOT EXISTS chapter (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER,
    chapter_number INTEGER,
    FOREIGN KEY(book_id) REFERENCES book(id)
  );

  CREATE TABLE IF NOT EXISTS verse (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chapter_id INTEGER,
    verse_number INTEGER,
    text_ro TEXT,
    text_de TEXT,
    FOREIGN KEY(chapter_id) REFERENCES chapter(id)
  );

  CREATE TABLE IF NOT EXISTS note (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    verse_id INTEGER,
    markdown_content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(verse_id) REFERENCES verse(id)
  );
`);

console.log('Loading JSON...');
const deDataRaw = fs.readFileSync(path.join(__dirname, '../data/de_schlachter.json'), 'utf8');
const deData = JSON.parse(deDataRaw.replace(/^\uFEFF/, ''));

const roDataRaw = fs.readFileSync(path.join(__dirname, '../data/ro_cornilescu.json'), 'utf8');
const roData = JSON.parse(roDataRaw.replace(/^\uFEFF/, ''));

// Prepared statements
const insertBook = db.prepare('INSERT INTO book (abbreviation, name_de, name_ro, testament) VALUES (?, ?, ?, ?)');
const insertChapter = db.prepare('INSERT INTO chapter (book_id, chapter_number) VALUES (?, ?)');
const insertVerse = db.prepare('INSERT INTO verse (chapter_id, verse_number, text_de, text_ro) VALUES (?, ?, ?, ?)');

console.log('Importing data (this should be fast)...');

db.transaction(() => {
    for (let b = 0; b < deData.length; b++) {
        const bookDe = deData[b];
        // Attempt to match RO book by abbreviation if possible, else index
        let bookRo = roData.find(ro => ro.id === bookDe.id);
        if (!bookRo) {
            console.warn(`Could not find Romanian book matching abbreviation '${bookDe.id}'. Falling back to index.`);
            bookRo = roData[b];
        }

        // Determine testament (assuming standard order: first 39 are OT)
        const testament = b < 39 ? 'OT' : 'NT';

        const info = insertBook.run(bookDe.id, bookDe.name, bookRo.name, testament);
        const bookId = info.lastInsertRowid;

        const chaptersDe = bookDe.chapters;
        const chaptersRo = bookRo.chapters || [];

        for (let c = 0; c < chaptersDe.length; c++) {
            const chapterNumber = c + 1;
            const chInfo = insertChapter.run(bookId, chapterNumber);
            const chapterId = chInfo.lastInsertRowid;

            const versesDe = chaptersDe[c];
            const versesRo = chaptersRo[c] || [];

            // Sometimes chapter lengths mismatch slightly in different translations. Get max.
            const verseCount = Math.max(versesDe.length, versesRo.length);

            for (let v = 0; v < verseCount; v++) {
                const verseNumber = v + 1;
                const textDe = versesDe[v] || '';
                const textRo = versesRo[v] || '';

                insertVerse.run(chapterId, verseNumber, textDe, textRo);
            }
        }
    }
})();

console.log('Import complete. DB size:', fs.statSync(dbPath).size / 1024 / 1024, 'MB');
db.close();
