-- Практическое занятие 6. Запросы частей B и C и дополнительного задания E1.

-- Полностью рабочий файл: команды C7 и C8 (ожидаемые ошибки) закомментированы — выполняйте их отдельно для скриншотов.

-- Перед полным запуском обновите схему с внешним ключом: schema.sql, затем seed.sql.



-- B1/B2 Проверка, что данные на месте (15 книг, 6 авторов)
SELECT * FROM books ORDER BY id;

-- B2 Проверка авторов
SELECT * FROM authors ORDER BY id;

-- B3 Поиск и удаление «битых» строк books без автора (обязательно до добавления внешнего ключа, если база из практики 5)
SELECT b.*
FROM books b
LEFT JOIN authors a ON b.author_id = a.id
WHERE a.id IS NULL;

DELETE FROM books
WHERE id IN (
  SELECT b.id FROM books b
  LEFT JOIN authors a ON b.author_id = a.id
  WHERE a.id IS NULL
);

-- C1 Все книги: цена по убыванию, затем название по возрастанию
SELECT * FROM books ORDER BY price DESC, title ASC;

-- C2 Названия книг 1850–1900 с буквой «о» (ILIKE)
SELECT title, year FROM books WHERE year BETWEEN 1850 AND 1900 AND title ILIKE '%о%' ORDER BY year, id;

-- C3 Пять агрегатов по таблице books в одном запросе
SELECT COUNT(*) AS total_books, SUM(price) AS total_price, AVG(price) AS avg_price, MIN(year) AS min_year, MAX(year) AS max_year FROM books;

-- C4 Количество книг и средняя цена по каждому автору (сортировка по количеству)
SELECT a.name AS author_name, COUNT(b.id) AS books_count, AVG(b.price) AS avg_price
FROM books b
JOIN authors a ON a.id = b.author_id
GROUP BY a.id, a.name
ORDER BY COUNT(b.id) DESC, a.name;

-- C5 HAVING: только авторы с 3 и более книгами
SELECT a.name AS author_name, COUNT(b.id) AS books_count, AVG(b.price) AS avg_price
FROM books b
JOIN authors a ON a.id = b.author_id
GROUP BY a.id, a.name
HAVING COUNT(b.id) >= 3
ORDER BY COUNT(b.id) DESC, a.name;

-- C6 Внешний ключ уже включён в schema.sql (для базы из практики 5 без сброса выполнить один раз):
-- ALTER TABLE books
--   ADD CONSTRAINT books_author_id_fkey
--   FOREIGN KEY (author_id) REFERENCES authors (id)
--   ON DELETE RESTRICT;

-- C7 Ожидаемая ошибка внешнего ключа при вставке (выполнить ОТДЕЛЬНО, скриншот по методичке называется C5.png).
-- Закомментировано, чтобы полный запуск queries.sql шёл без ошибок. Готовая команда также в fk_checks.sql.
-- INSERT INTO books (title, author_id, year, price) VALUES ('Книга с несуществующим автором', 999, 2000, 500.00);

-- C8 Ожидаемая ошибка внешнего ключа при удалении автора (выполнить ОТДЕЛЬНО, скриншот C6.png).
-- Закомментировано, чтобы полный запуск queries.sql шёл без ошибок. Готовая команда также в fk_checks.sql.
-- DELETE FROM authors WHERE id = 1;

-- C9 INNER JOIN: название книги, имя и страна автора
SELECT b.title AS book_title, a.name AS author_name, a.country
FROM books b
INNER JOIN authors a ON a.id = b.author_id
ORDER BY a.name, b.title;

-- C10 LEFT JOIN: имя автора и количество его книг (COUNT(b.id), включая авторов без книг)
SELECT a.name AS author_name, COUNT(b.id) AS books_count
FROM authors a
LEFT JOIN books b ON b.author_id = a.id
GROUP BY a.id, a.name
ORDER BY a.id;

-- C11 Индекс на books.author_id
CREATE INDEX IF NOT EXISTS idx_books_author_id ON books (author_id);

-- C11 Индекс на books.year
CREATE INDEX IF NOT EXISTS idx_books_year ON books (year);

-- C11 План выполнения запроса по author_id = 2 (EXPLAIN)
EXPLAIN SELECT * FROM books WHERE author_id = 2;

-- E1 Самая дорогая и самая дешёвая книга каждого автора (MIN/MAX + GROUP BY)
SELECT a.name AS author_name, MIN(b.price) AS min_price, MAX(b.price) AS max_price
FROM authors a
LEFT JOIN books b ON b.author_id = a.id
GROUP BY a.id, a.name
ORDER BY a.id;
