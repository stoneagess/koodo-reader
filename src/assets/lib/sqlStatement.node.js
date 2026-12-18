// Auto-generated from kookit-extra.min.mjs (SqlStatement).
// Main-process only: pure SQL strings plus self-contained functions. Keeping
// this dependency-free avoids loading the cloud SDK graph (~1.2s synchronous)
// on every DB IPC. Regenerate with scripts/generate-sql-statement-node.mjs.
const we = ["published", "modified", "identifier", "language", "subject", "rights", "isbn", "layout"];
const Ee = ["text", "markdown", "html"];
const Se = (e) => (Ee.includes(e) ? e : "text");
const SqlStatement = {
  "sqlStatement": {
    "createTableStatement": {
      "notes": "\n      CREATE TABLE IF NOT EXISTS \"notes\" (\n        \"key\" text PRIMARY KEY,\n        \"bookKey\" text,\n        \"date\" object,\n        \"chapter\" text,\n        \"chapterIndex\" integer,\n        \"text\" text,\n        \"cfi\" text,\n        \"range\" text,\n        \"notes\" text,\n        \"percentage\" text,\n        \"color\" integer,\n        \"tag\" array,\n        \"type\" text DEFAULT 'text'\n      )\n    ",
      "bookmarks": "\n      CREATE TABLE IF NOT EXISTS \"bookmarks\" (\n        \"key\" text PRIMARY KEY,\n        \"bookKey\" text,\n        \"cfi\" text,\n        \"label\" text,\n        \"percentage\" text,\n        \"chapter\" text\n      );\n    ",
      "books": "\n      CREATE TABLE IF NOT EXISTS \"books\" (\n        \"key\" text PRIMARY KEY,\n        \"name\" text,\n        \"author\" text,\n        \"description\" text,\n        \"md5\" text,\n        \"cover\" text,\n        \"format\" text,\n        \"publisher\" text,\n        \"size\" integer,\n        \"page\" integer,\n        \"path\" text,\n        \"charset\" text,\n        \"published\" text,\n        \"modified\" text,\n        \"identifier\" text,\n        \"language\" text,\n        \"subject\" text,\n        \"rights\" text,\n        \"isbn\" text,\n        \"layout\" text\n      );\n    ",
      "plugins": "\n      CREATE TABLE IF NOT EXISTS \"plugins\" (\n        \"key\" text PRIMARY KEY,\n        \"type\" text,\n        \"displayName\" text,\n        \"icon\" text,\n        \"version\" text,\n        \"config\" object,\n        \"autoValue\" string,\n        \"langList\" text,\n        \"voiceList\" text,\n        \"scriptSHA256\" text,\n        \"script\" text\n      );\n    ",
      "words": "\n      CREATE TABLE IF NOT EXISTS \"words\" (\n        \"key\" text PRIMARY KEY,\n        \"bookKey\" text,\n        \"date\" object,\n        \"word\" text,\n        \"sentence\" text,\n        \"chapter\" text\n      );\n    ",
      "temp-notes": "\n      CREATE TABLE IF NOT EXISTS \"notes\" (\n        \"key\" text PRIMARY KEY,\n        \"bookKey\" text,\n        \"date\" object,\n        \"chapter\" text,\n        \"chapterIndex\" integer,\n        \"text\" text,\n        \"cfi\" text,\n        \"range\" text,\n        \"notes\" text,\n        \"percentage\" text,\n        \"color\" integer,\n        \"tag\" array,\n        \"type\" text DEFAULT 'text'\n      )\n    ",
      "temp-bookmarks": "\n      CREATE TABLE IF NOT EXISTS \"bookmarks\" (\n        \"key\" text PRIMARY KEY,\n        \"bookKey\" text,\n        \"cfi\" text,\n        \"label\" text,\n        \"percentage\" text,\n        \"chapter\" text\n      );\n    ",
      "temp-books": "\n      CREATE TABLE IF NOT EXISTS \"books\" (\n        \"key\" text PRIMARY KEY,\n        \"name\" text,\n        \"author\" text,\n        \"description\" text,\n        \"md5\" text,\n        \"cover\" text,\n        \"format\" text,\n        \"publisher\" text,\n        \"size\" integer,\n        \"page\" integer,\n        \"path\" text,\n        \"charset\" text,\n        \"published\" text,\n        \"modified\" text,\n        \"identifier\" text,\n        \"language\" text,\n        \"subject\" text,\n        \"rights\" text,\n        \"isbn\" text,\n        \"layout\" text\n      );\n    ",
      "temp-plugins": "\n      CREATE TABLE IF NOT EXISTS \"plugins\" (\n        \"key\" text PRIMARY KEY,\n        \"type\" text,\n        \"displayName\" text,\n        \"icon\" text,\n        \"version\" text,\n        \"config\" object,\n        \"autoValue\" string,\n        \"langList\" text,\n        \"voiceList\" text,\n        \"scriptSHA256\" text,\n        \"script\" text\n      );\n    ",
      "temp-words": "\n      CREATE TABLE IF NOT EXISTS \"words\" (\n        \"key\" text PRIMARY KEY,\n        \"bookKey\" text,\n        \"date\" object,\n        \"word\" text,\n        \"sentence\" text,\n        \"chapter\" text\n      );\n    "
    },
    "migrateStatement": {
      "notes": ["ALTER TABLE notes ADD COLUMN \"type\" text DEFAULT 'text'"],
      "books": ["ALTER TABLE books ADD COLUMN \"published\" text", "ALTER TABLE books ADD COLUMN \"modified\" text", "ALTER TABLE books ADD COLUMN \"identifier\" text", "ALTER TABLE books ADD COLUMN \"language\" text", "ALTER TABLE books ADD COLUMN \"subject\" text", "ALTER TABLE books ADD COLUMN \"rights\" text", "ALTER TABLE books ADD COLUMN \"isbn\" text", "ALTER TABLE books ADD COLUMN \"layout\" text"],
      "words": ["ALTER TABLE words ADD COLUMN \"sentence\" text"],
      "temp-notes": ["ALTER TABLE notes ADD COLUMN \"type\" text DEFAULT 'text'"],
      "temp-books": ["ALTER TABLE books ADD COLUMN \"published\" text", "ALTER TABLE books ADD COLUMN \"modified\" text", "ALTER TABLE books ADD COLUMN \"identifier\" text", "ALTER TABLE books ADD COLUMN \"language\" text", "ALTER TABLE books ADD COLUMN \"subject\" text", "ALTER TABLE books ADD COLUMN \"rights\" text", "ALTER TABLE books ADD COLUMN \"isbn\" text", "ALTER TABLE books ADD COLUMN \"layout\" text"],
      "temp-words": ["ALTER TABLE words ADD COLUMN \"sentence\" text"]
    },
    "getAllStatement": {
      "notes": "SELECT * FROM notes",
      "bookmarks": "SELECT * FROM bookmarks",
      "books": "SELECT * FROM books",
      "plugins": "SELECT * FROM plugins",
      "words": "SELECT * FROM words",
      "temp-notes": "SELECT * FROM notes",
      "temp-bookmarks": "SELECT * FROM bookmarks",
      "temp-books": "SELECT * FROM books",
      "temp-plugins": "SELECT * FROM plugins",
      "temp-words": "SELECT * FROM words"
    },
    "getPagedStatement": {
      "notes": "SELECT * FROM notes LIMIT ? OFFSET ?",
      "bookmarks": "SELECT * FROM bookmarks LIMIT ? OFFSET ?",
      "books": "SELECT * FROM books LIMIT ? OFFSET ?",
      "plugins": "SELECT * FROM plugins LIMIT ? OFFSET ?",
      "words": "SELECT * FROM words LIMIT ? OFFSET ?",
      "temp-notes": "SELECT * FROM notes LIMIT ? OFFSET ?",
      "temp-bookmarks": "SELECT * FROM bookmarks LIMIT ? OFFSET ?",
      "temp-books": "SELECT * FROM books LIMIT ? OFFSET ?",
      "temp-plugins": "SELECT * FROM plugins LIMIT ? OFFSET ?",
      "temp-words": "SELECT * FROM words LIMIT ? OFFSET ?"
    },
    "getCountStatement": {
      "notes": "SELECT COUNT(*) as count FROM notes",
      "bookmarks": "SELECT COUNT(*) as count FROM bookmarks",
      "books": "SELECT COUNT(*) as count FROM books",
      "plugins": "SELECT COUNT(*) as count FROM plugins",
      "words": "SELECT COUNT(*) as count FROM words",
      "temp-notes": "SELECT COUNT(*) as count FROM notes",
      "temp-bookmarks": "SELECT COUNT(*) as count FROM bookmarks",
      "temp-books": "SELECT COUNT(*) as count FROM books",
      "temp-plugins": "SELECT COUNT(*) as count FROM plugins",
      "temp-words": "SELECT COUNT(*) as count FROM words"
    },
    "saveStatement": {
      "notes": "INSERT OR REPLACE INTO notes (key, bookKey, chapter, chapterIndex, text, cfi, range, notes, date, percentage, color, tag, type) VALUES (@key, @bookKey, @chapter, @chapterIndex, @text, @cfi, @range, @notes, @date, @percentage, @color, @tag, @type)",
      "bookmarks": "INSERT OR REPLACE INTO bookmarks (key, bookKey, cfi, label, percentage, chapter) VALUES (@key, @bookKey, @cfi, @label, @percentage, @chapter)",
      "books": "INSERT OR REPLACE INTO books (key, name, author, description, md5, cover, format, publisher, size, page, path, charset, published, modified, identifier, language, subject, rights, isbn, layout) VALUES (@key, @name, @author, @description, @md5, @cover, @format, @publisher, @size, @page, @path, @charset, @published, @modified, @identifier, @language, @subject, @rights, @isbn, @layout)",
      "plugins": "INSERT OR REPLACE INTO plugins (key, type, displayName, icon, version, config, autoValue, langList, voiceList, scriptSHA256, script) VALUES (@key, @type, @displayName, @icon, @version, @config, @autoValue, @langList, @voiceList, @scriptSHA256, @script)",
      "words": "INSERT OR REPLACE INTO words (key, bookKey, date, word, sentence, chapter) VALUES (@key, @bookKey, @date, @word, @sentence, @chapter)",
      "temp-notes": "INSERT OR REPLACE INTO notes (key, bookKey, chapter, chapterIndex, text, cfi, range, notes, date, percentage, color, tag, type) VALUES (@key, @bookKey, @chapter, @chapterIndex, @text, @cfi, @range, @notes, @date, @percentage, @color, @tag, @type)",
      "temp-bookmarks": "INSERT OR REPLACE INTO bookmarks (key, bookKey, cfi, label, percentage, chapter) VALUES (@key, @bookKey, @cfi, @label, @percentage, @chapter)",
      "temp-books": "INSERT OR REPLACE INTO books (key, name, author, description, md5, cover, format, publisher, size, page, path, charset, published, modified, identifier, language, subject, rights, isbn, layout) VALUES (@key, @name, @author, @description, @md5, @cover, @format, @publisher, @size, @page, @path, @charset, @published, @modified, @identifier, @language, @subject, @rights, @isbn, @layout)",
      "temp-plugins": "INSERT OR REPLACE INTO plugins (key, type, displayName, icon, version, config, autoValue, langList, voiceList, scriptSHA256, script) VALUES (@key, @type, @displayName, @icon, @version, @config, @autoValue, @langList, @voiceList, @scriptSHA256, @script)",
      "temp-words": "INSERT OR REPLACE INTO words (key, bookKey, date, word, sentence, chapter) VALUES (@key, @bookKey, @date, @word, @sentence, @chapter)"
    },
    "deleteAllStatement": {
      "notes": "DELETE FROM notes",
      "bookmarks": "DELETE FROM bookmarks",
      "books": "DELETE FROM books",
      "plugins": "DELETE FROM plugins",
      "words": "DELETE FROM words",
      "temp-notes": "DELETE FROM notes",
      "temp-bookmarks": "DELETE FROM bookmarks",
      "temp-books": "DELETE FROM books",
      "temp-plugins": "DELETE FROM plugins",
      "temp-words": "DELETE FROM words"
    },
    "updateStatement": {
      "notes": "UPDATE notes SET bookKey = @bookKey, chapter = @chapter, chapterIndex = @chapterIndex, text = @text, cfi = @cfi, range = @range, notes = @notes, date = @date, percentage = @percentage, color = @color, tag = @tag, type = @type WHERE key = @key",
      "bookmarks": "UPDATE bookmarks SET bookKey = @bookKey, cfi = @cfi, label = @label, percentage = @percentage, chapter = @chapter WHERE key = @key",
      "books": "UPDATE books SET name = @name, author = @author, description = @description, md5 = @md5, cover = @cover, format = @format, publisher = @publisher, size = @size, page = @page, path = @path, charset = @charset, published = @published, modified = @modified, identifier = @identifier, language = @language, subject = @subject, rights = @rights, isbn = @isbn, layout = @layout WHERE key = @key",
      "plugins": "UPDATE plugins SET type = @type, displayName = @displayName, icon = @icon, version = @version, config = @config, autoValue = @autoValue, langList = @langList, voiceList = @voiceList, scriptSHA256 = @scriptSHA256, script = @script WHERE key = @key",
      "words": "UPDATE words SET bookKey = @bookKey, date = @date, word = @word, sentence = @sentence, chapter = @chapter WHERE key = @key",
      "temp-notes": "UPDATE notes SET bookKey = @bookKey, chapter = @chapter, chapterIndex = @chapterIndex, text = @text, cfi = @cfi, range = @range, notes = @notes, date = @date, percentage = @percentage, color = @color, tag = @tag, type = @type WHERE key = @key",
      "temp-bookmarks": "UPDATE bookmarks SET bookKey = @bookKey, cfi = @cfi, label = @label, percentage = @percentage, chapter = @chapter WHERE key = @key",
      "temp-books": "UPDATE books SET name = @name, author = @author, description = @description, md5 = @md5, cover = @cover, format = @format, publisher = @publisher, size = @size, page = @page, path = @path, charset = @charset, published = @published, modified = @modified, identifier = @identifier, language = @language, subject = @subject, rights = @rights, isbn = @isbn, layout = @layout WHERE key = @key",
      "temp-plugins": "UPDATE plugins SET type = @type, displayName = @displayName, icon = @icon, version = @version, config = @config, autoValue = @autoValue, langList = @langList, voiceList = @voiceList, scriptSHA256 = @scriptSHA256, script = @script WHERE key = @key",
      "temp-words": "UPDATE words SET bookKey = @bookKey, date = @date, word = @word, sentence = @sentence, chapter = @chapter WHERE key = @key"
    },
    "deleteStatement": {
      "notes": "DELETE FROM notes WHERE key = ?",
      "bookmarks": "DELETE FROM bookmarks WHERE key = ?",
      "books": "DELETE FROM books WHERE key = ?",
      "plugins": "DELETE FROM plugins WHERE key = ?",
      "words": "DELETE FROM words WHERE key = ?",
      "temp-notes": "DELETE FROM notes WHERE key = ?",
      "temp-bookmarks": "DELETE FROM bookmarks WHERE key = ?",
      "temp-books": "DELETE FROM books WHERE key = ?",
      "temp-plugins": "DELETE FROM plugins WHERE key = ?",
      "temp-words": "DELETE FROM words WHERE key = ?"
    },
    "dropStatement": {
      "notes": "DROP TABLE IF EXISTS notes",
      "bookmarks": "DROP TABLE IF EXISTS bookmarks",
      "books": "DROP TABLE IF EXISTS books",
      "plugins": "DROP TABLE IF EXISTS plugins",
      "words": "DROP TABLE IF EXISTS words",
      "temp-notes": "DROP TABLE IF EXISTS notes",
      "temp-bookmarks": "DROP TABLE IF EXISTS bookmarks",
      "temp-books": "DROP TABLE IF EXISTS books",
      "temp-plugins": "DROP TABLE IF EXISTS plugins",
      "temp-words": "DROP TABLE IF EXISTS words"
    },
    "getStatement": {
      "notes": "SELECT * FROM notes WHERE key = ?",
      "bookmarks": "SELECT * FROM bookmarks WHERE key = ?",
      "books": "SELECT * FROM books WHERE key = ?",
      "plugins": "SELECT * FROM plugins WHERE key = ?",
      "words": "SELECT * FROM words WHERE key = ?",
      "temp-notes": "SELECT * FROM notes WHERE key = ?",
      "temp-bookmarks": "SELECT * FROM bookmarks WHERE key = ?",
      "temp-books": "SELECT * FROM books WHERE key = ?",
      "temp-plugins": "SELECT * FROM plugins WHERE key = ?",
      "temp-words": "SELECT * FROM words WHERE key = ?"
    },
    "getByBookKeyStatement": {
      "notes": "SELECT * FROM notes WHERE bookKey = ?",
      "bookmarks": "SELECT * FROM bookmarks WHERE bookKey = ?",
      "words": "SELECT * FROM words WHERE bookKey = ?",
      "books": "SELECT * FROM books WHERE key = ?",
      "temp-notes": "SELECT * FROM notes WHERE bookKey = ?",
      "temp-bookmarks": "SELECT * FROM bookmarks WHERE bookKey = ?",
      "temp-words": "SELECT * FROM words WHERE bookKey = ?",
      "temp-books": "SELECT * FROM books WHERE key = ?"
    },
    "getByBookKeysStatement": {
      "notes": e=>`SELECT * FROM notes WHERE bookKey IN (${e.map((()=>"?")).join(",")})`,
      "bookmarks": e=>`SELECT * FROM bookmarks WHERE bookKey IN (${e.map((()=>"?")).join(",")})`,
      "words": e=>`SELECT * FROM words WHERE bookKey IN (${e.map((()=>"?")).join(",")})`,
      "books": e=>`SELECT * FROM books WHERE key IN (${e.map((()=>"?")).join(",")})`,
      "temp-notes": e=>`SELECT * FROM notes WHERE bookKey IN (${e.map((()=>"?")).join(",")})`,
      "temp-bookmarks": e=>`SELECT * FROM bookmarks WHERE bookKey IN (${e.map((()=>"?")).join(",")})`,
      "temp-words": e=>`SELECT * FROM words WHERE bookKey IN (${e.map((()=>"?")).join(",")})`,
      "temp-books": e=>`SELECT * FROM books WHERE key IN (${e.map((()=>"?")).join(",")})`
    },
    "getKeysStatement": {
      "notes": "SELECT key FROM notes",
      "bookmarks": "SELECT key FROM bookmarks",
      "books": "SELECT key FROM books",
      "plugins": "SELECT key FROM plugins",
      "words": "SELECT key FROM words",
      "temp-notes": "SELECT key FROM notes",
      "temp-bookmarks": "SELECT key FROM bookmarks",
      "temp-books": "SELECT key FROM books",
      "temp-plugins": "SELECT key FROM plugins",
      "temp-words": "SELECT key FROM words"
    },
    "getWithSortAndPageStatement": {
      "notes": (e,t,i,o)=>`SELECT * FROM notes ORDER BY ${e} ${t} LIMIT ${i} OFFSET ${o}`,
      "bookmarks": (e,t,i,o)=>`SELECT * FROM bookmarks ORDER BY ${e} ${t} LIMIT ${i} OFFSET ${o}`,
      "books": (e,t,i,o)=>`SELECT * FROM books ORDER BY ${e} ${t} LIMIT ${i} OFFSET ${o}`,
      "plugins": (e,t,i,o)=>`SELECT * FROM plugins ORDER BY ${e} ${t} LIMIT ${i} OFFSET ${o}`,
      "words": (e,t,i,o)=>`SELECT * FROM words ORDER BY ${e} ${t} LIMIT ${i} OFFSET ${o}`,
      "temp-notes": (e,t,i,o)=>`SELECT * FROM notes ORDER BY ${e} ${t} LIMIT ${i} OFFSET ${o}`,
      "temp-bookmarks": (e,t,i,o)=>`SELECT * FROM bookmarks ORDER BY ${e} ${t} LIMIT ${i} OFFSET ${o}`,
      "temp-books": (e,t,i,o)=>`SELECT * FROM books ORDER BY ${e} ${t} LIMIT ${i} OFFSET ${o}`,
      "temp-plugins": (e,t,i,o)=>`SELECT * FROM plugins ORDER BY ${e} ${t} LIMIT ${i} OFFSET ${o}`,
      "temp-words": (e,t,i,o)=>`SELECT * FROM words ORDER BY ${e} ${t} LIMIT ${i} OFFSET ${o}`
    },
    "getByKeysStatement": {
      "notes": e=>`SELECT * FROM notes WHERE key IN (${e.map((()=>"?")).join(",")})`,
      "bookmarks": e=>`SELECT * FROM bookmarks WHERE key IN (${e.map((()=>"?")).join(",")})`,
      "books": e=>`SELECT * FROM books WHERE key IN (${e.map((()=>"?")).join(",")})`,
      "plugins": e=>`SELECT * FROM plugins WHERE key IN (${e.map((()=>"?")).join(",")})`,
      "words": e=>`SELECT * FROM words WHERE key IN (${e.map((()=>"?")).join(",")})`,
      "temp-notes": e=>`SELECT * FROM notes WHERE key IN (${e.map((()=>"?")).join(",")})`,
      "temp-bookmarks": e=>`SELECT * FROM bookmarks WHERE key IN (${e.map((()=>"?")).join(",")})`,
      "temp-books": e=>`SELECT * FROM books WHERE key IN (${e.map((()=>"?")).join(",")})`,
      "temp-plugins": e=>`SELECT * FROM plugins WHERE key IN (${e.map((()=>"?")).join(",")})`,
      "temp-words": e=>`SELECT * FROM words WHERE key IN (${e.map((()=>"?")).join(",")})`
    },
    "deleteByBookKeyStatement": {
      "notes": "DELETE FROM notes WHERE bookKey = ?",
      "bookmarks": "DELETE FROM bookmarks WHERE bookKey = ?",
      "words": "DELETE FROM words WHERE bookKey = ?",
      "temp-notes": "DELETE FROM notes WHERE bookKey = ?",
      "temp-bookmarks": "DELETE FROM bookmarks WHERE bookKey = ?",
      "temp-words": "DELETE FROM words WHERE bookKey = ?"
    }
  },
  "jsonToSqlite": {
    "notes": e=>{let t=Object.assign({},e);return t.date=JSON.stringify(e.date),t.tag=JSON.stringify(e.tag),t.type=Se(t.type),t},
    "bookmarks": e=>e,
    "books": e=>{let t=Object.assign({},e);t.page=e.page||0;for(let e of we)t[e]="string"==typeof t[e]?t[e]:"";return t},
    "plugins": e=>{let t=Object.assign({},e);return e.autoValue||(t.autoValue=null),e.langList?t.langList=JSON.stringify(e.langList):t.langList=null,e.voiceList?t.voiceList=JSON.stringify(e.voiceList):t.voiceList=null,t.config=JSON.stringify(e.config),t},
    "words": e=>{let t=Object.assign({},e);return t.date=JSON.stringify(e.date),void 0===t.sentence&&(t.sentence=""),t},
    "temp-notes": e=>{let t=Object.assign({},e);return t.date=JSON.stringify(e.date),t.tag=JSON.stringify(e.tag),t.type=Se(t.type),t},
    "temp-bookmarks": e=>e,
    "temp-books": e=>{let t=Object.assign({},e);t.page=e.page||0;for(let e of we)t[e]="string"==typeof t[e]?t[e]:"";return t},
    "temp-plugins": e=>{let t=Object.assign({},e);return e.autoValue||(t.autoValue=null),e.langList?t.langList=JSON.stringify(e.langList):t.langList=null,e.voiceList?t.voiceList=JSON.stringify(e.voiceList):t.voiceList=null,t.config=JSON.stringify(e.config),t},
    "temp-words": e=>{let t=Object.assign({},e);return t.date=JSON.stringify(e.date),void 0===t.sentence&&(t.sentence=""),t}
  },
  "sqliteToJson": {
    "notes": e=>{let t=Object.assign({},e);return t.date=JSON.parse(e.date),t.tag=JSON.parse(e.tag),t.type=Se(t.type),t},
    "bookmarks": e=>e,
    "books": e=>{var t;if(!e)return e;let i=Object.assign({},e);for(let e of we)i[e]=null!==(t=i[e])&&void 0!==t?t:"";return i},
    "plugins": e=>{let t=Object.assign({},e);return e.autoValue||delete t.autoValue,e.langList?t.langList=JSON.parse(e.langList):delete t.langList,e.voiceList?t.voiceList=JSON.parse(e.voiceList):delete t.voiceList,t.config=JSON.parse(e.config),t},
    "words": e=>{let t=Object.assign({},e);return t.date=JSON.parse(e.date),void 0===t.sentence&&(t.sentence=""),t},
    "temp-notes": e=>{let t=Object.assign({},e);return t.date=JSON.parse(e.date),t.tag=JSON.parse(e.tag),t.type=Se(t.type),t},
    "temp-bookmarks": e=>e,
    "temp-books": e=>{var t;if(!e)return e;let i=Object.assign({},e);for(let e of we)i[e]=null!==(t=i[e])&&void 0!==t?t:"";return i},
    "temp-plugins": e=>{let t=Object.assign({},e);return e.autoValue||delete t.autoValue,e.langList?t.langList=JSON.parse(e.langList):delete t.langList,e.voiceList?t.voiceList=JSON.parse(e.voiceList):delete t.voiceList,t.config=JSON.parse(e.config),t},
    "temp-words": e=>{let t=Object.assign({},e);return t.date=JSON.parse(e.date),void 0===t.sentence&&(t.sentence=""),t}
  }
};

module.exports = { SqlStatement };
