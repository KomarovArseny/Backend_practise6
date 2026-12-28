-- E3. JOIN-запрос к данным итогового проекта (база shop_project, запускать после project/schema.sql).
-- Связь категории и товаров: INNER JOIN по внешнему ключу products.category_id = categories.id.

SELECT
  c.name AS category_name,
  p.name AS product_name,
  p.price,
  p.in_stock
FROM categories c
INNER JOIN products p ON p.category_id = c.id
ORDER BY c.name, p.price DESC;

-- Сохранённый результат выполнения этого запроса (PostgreSQL 15, 6 строк):
--
-- +---------------+-----------------------+-----------+----------+
-- | category_name | product_name          | price     | in_stock |
-- +---------------+-----------------------+-----------+----------+
-- | Ноутбуки      | Lenovo Legion Pro 5   | 139990.00 | true     |
-- | Ноутбуки      | ASUS Vivobook 15      | 62990.00  | false    |
-- | Ноутбуки      | Lenovo IdeaPad Slim 3 | 54990.00  | true     |
-- | Смартфоны     | Apple iPhone 15       | 89990.00  | true     |
-- | Смартфоны     | Samsung Galaxy S24    | 69990.00  | true     |
-- | Смартфоны     | Xiaomi Redmi Note 13  | 24990.00  | false    |
-- +---------------+-----------------------+-----------+----------+
