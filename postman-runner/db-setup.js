require("dotenv").config();
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");

(async () => {
  const client = new Client({
    connectionString: process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/library",
  });
  await client.connect();
  try {
    await client.query("BEGIN");
    await client.query(fs.readFileSync(path.join(__dirname, "..", "schema.sql"), "utf8"));
    await client.query(fs.readFileSync(path.join(__dirname, "..", "seed.sql"), "utf8"));
    if (process.argv.includes("--project") && fs.existsSync(path.join(__dirname, "..", "project", "schema.sql"))) {
      await client.query(fs.readFileSync(path.join(__dirname, "..", "project", "schema.sql"), "utf8"));
    }
    await client.query("COMMIT");
    console.log("Готово: schema.sql и seed.sql успешно применены к базе.");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Ошибка применения SQL:", err.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
})();
