-- E2. Проверка ON DELETE CASCADE и возврат исходного ON DELETE RESTRICT.
-- Выполнять после добавления внешнего ключа (C6). Скрипт в конце САМ возвращает RESTRICT.
ALTER TABLE books DROP CONSTRAINT books_author_id_fkey;

ALTER TABLE books
  ADD CONSTRAINT books_author_id_fkey
  FOREIGN KEY (author_id) REFERENCES authors (id)
  ON DELETE CASCADE;

-- Тестовый автор с тестовой книгой (создаём обоих, потом проверим, что книга исчезнет сама):
INSERT INTO authors (name, country, born_year) VALUES ('Тестовый автор CASCADE', 'Тест', 1990) RETURNING id;
-- Запомните id из ответа выше (на чистой базе это будет 7) или используйте подзапрос ниже:
INSERT INTO books (title, author_id, year, price)
VALUES ('Временная книга для CASCADE', (SELECT id FROM authors WHERE name = 'Тестовый автор CASCADE'), 2020, 100.00);

SELECT COUNT(*) AS books_before_delete FROM books WHERE title = 'Временная книга для CASCADE'; -- 1

DELETE FROM authors WHERE name = 'Тестовый автор CASCADE';

SELECT COUNT(*) AS books_after_cascade FROM books WHERE title = 'Временная книга для CASCADE'; -- 0: книга удалена каскадом

-- Возвращаем поведение ON DELETE RESTRICT для сдачи:
ALTER TABLE books DROP CONSTRAINT books_author_id_fkey;
ALTER TABLE books
  ADD CONSTRAINT books_author_id_fkey
  FOREIGN KEY (author_id) REFERENCES authors (id)
  ON DELETE RESTRICT;

SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conname = 'books_author_id_fkey';
