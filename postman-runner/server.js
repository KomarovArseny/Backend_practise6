require("dotenv").config();
const fs = require("fs");
const path = require("path");
const express = require("express");
const { Pool } = require("pg");

const app = express();
const PORT = Number(process.env.PORT) || 3100;
const connectionString = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/library";

const pool = new Pool({ connectionString });

app.use(express.json({ limit: "2mb" }));

function formatResult(r) {
  return { command: r.command, rowCount: r.rowCount, rows: r.rows || [] };
}

// Проверка связи с PostgreSQL
app.get("/api/health", async (req, res) => {
  try {
    const r = await pool.query("SELECT version() AS version, current_database() AS database, current_user AS \"user\"");
    res.json({ ok: true, ...r.rows[0] });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message, hint: "Проверьте DATABASE_URL в файле postman-runner/.env и запущен ли PostgreSQL." });
  }
});

// Полный сброс и заполнение библиотеки из ../schema.sql и ../seed.sql (реальное применение, транзакционно)
app.post("/api/apply-lesson", async (req, res) => {
  const client = await pool.connect();
  try {
    const schema = fs.readFileSync(path.join(__dirname, "..", "schema.sql"), "utf8");
    const seed = fs.readFileSync(path.join(__dirname, "..", "seed.sql"), "utf8");
    await client.query("BEGIN");
    await client.query(schema);
    await client.query(seed);
    await client.query("COMMIT");
    res.json({ ok: true, message: "schema.sql и seed.sql применены: база library приведена к исходным 6 авторам и 15 книгам." });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    res.status(400).json({ ok: false, error: err.message, code: err.code || null });
  } finally {
    client.release();
  }
});

// Выполнение любого SQL (одного запроса или скрипта) в транзакции.
// По умолчанию в конце выполняется ROLLBACK — данные базы НЕ меняются!
// Чтобы реально сохранить изменения, передайте { "sql": "...", "commit": true }.
app.post("/api/sql", async (req, res) => {
  const sql = req.body && req.body.sql;
  const commit = req.body && req.body.commit === true;
  if (typeof sql !== "string" || !sql.trim()) {
    return res.status(400).json({ ok: false, error: "Передайте JSON вида { \"sql\": \"SELECT ...\" }" });
  }
  // Защита от случайного COMMIT внутри режима отката (позволяем BEGIN/ROLLBACK из демонстрации E2)
  const withoutComments = sql.replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
  if (!commit && /\bCOMMIT\b/i.test(withoutComments)) {
    return res.status(400).json({ ok: false, error: "В режиме отката (commit: false) нельзя передавать COMMIT внутри SQL." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const raw = await client.query(sql);
    const list = Array.isArray(raw) ? raw : [raw];
    if (commit) {
      await client.query("COMMIT");
    } else {
      await client.query("ROLLBACK").catch(() => {});
    }
    res.json({
      ok: true,
      committed: commit,
      rolledBack: !commit,
      results: list.map(formatResult),
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    res.status(400).json({
      ok: false,
      rolledBack: true,
      error: err.message,
      code: err.code || null,
      constraint: err.constraint || null,
      detail: err.detail || null,
    });
  } finally {
    client.release();
  }
});

// Демонстрация E2 (практика 5): транзакция BEGIN -> UPDATE -> ROLLBACK
app.post("/api/demo/transaction", async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("UPDATE books SET price = 0");
    const inTx = (await client.query("SELECT COUNT(*)::int AS c FROM books WHERE price = 0")).rows[0].c;
    await client.query("ROLLBACK");
    const after = (await client.query("SELECT COUNT(*)::int AS c FROM books WHERE price = 0")).rows[0].c;
    res.json({
      ok: true,
      countInTransaction: inTx,
      countAfterRollback: after,
      explanation: "Внутри транзакции все цены стали 0, но ROLLBACK отменил UPDATE — после него книг с ценой 0 снова 0 (при условии удалённой строки из D6).",
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    res.status(400).json({ ok: false, error: err.message });
  } finally {
    client.release();
  }
});

// Демонстрация E2 (практика 6): ON DELETE CASCADE в транзакции с последующим ROLLBACK (возвращается RESTRICT)
app.post("/api/demo/cascade", async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("ALTER TABLE books DROP CONSTRAINT IF EXISTS books_author_id_fkey");
    await client.query("ALTER TABLE books ADD CONSTRAINT books_author_id_fkey FOREIGN KEY (author_id) REFERENCES authors (id) ON DELETE CASCADE");
    await client.query("DELETE FROM authors WHERE name = 'Тестовый автор CASCADE'");
    await client.query("INSERT INTO authors (name, country, born_year) VALUES ('Тестовый автор CASCADE', 'Тест', 1990)");
    await client.query(
      "INSERT INTO books (title, author_id, year, price) VALUES ('Временная книга CASCADE', (SELECT id FROM authors WHERE name = 'Тестовый автор CASCADE'), 2020, 100.00)"
    );
    const before = (await client.query("SELECT COUNT(*)::int AS c FROM books WHERE title = 'Временная книга CASCADE'")).rows[0].c;
    await client.query("DELETE FROM authors WHERE name = 'Тестовый автор CASCADE'");
    const after = (await client.query("SELECT COUNT(*)::int AS c FROM books WHERE title = 'Временная книга CASCADE'")).rows[0].c;
    // Откатываем всю демонстрацию — исходное ограничение RESTRICT восстанавливается автоматически
    await client.query("ROLLBACK");

    const check = await client.query("SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'books_author_id_fkey'");
    res.json({
      ok: true,
      booksBeforeDelete: before,
      booksAfterCascade: after,
      constraintAfterRollback: check.rows[0] ? check.rows[0].def : null,
      explanation: "При CASCADE удаление тестового автора удалило и его книгу (1 -> 0). Затем транзакция демонстрации откатилась, и на базе снова действует исходный RESTRICT.",
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    res.status(400).json({ ok: false, error: err.message });
  } finally {
    client.release();
  }
});

// Создать таблицы и демо-данные итогового проекта E3 (project/schema.sql)
app.post("/api/apply-project", async (req, res) => {
  const projectFile = path.join(__dirname, "..", "project", "schema.sql");
  if (!fs.existsSync(projectFile)) {
    return res.status(404).json({ ok: false, error: "В этом проекте нет файла project/schema.sql" });
  }
  const client = await pool.connect();
  try {
    const sql = fs.readFileSync(projectFile, "utf8");
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
    res.json({ ok: true, message: "project/schema.sql применён: таблицы categories и products созданы с тестовыми данными." });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    res.status(400).json({ ok: false, error: err.message });
  } finally {
    client.release();
  }
});

app.listen(PORT, () => {
  console.log(`SQL-шлюз для Postman запущен: http://localhost:${PORT}`);
  console.log(`База: ${connectionString.replace(/:\/\/([^:]+):[^@]+@/, "://$1:***@")}`);
});
