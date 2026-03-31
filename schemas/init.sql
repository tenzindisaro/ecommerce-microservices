-- Este script roda automaticamente no primeiro boot do container PostgreSQL.
-- Cria um banco de dados isolado para cada microsserviço.

CREATE DATABASE product_db;
CREATE DATABASE user_db;
CREATE DATABASE order_db;
CREATE DATABASE inventory_db;
CREATE DATABASE payment_db;
