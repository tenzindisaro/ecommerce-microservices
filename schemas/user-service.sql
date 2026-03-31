-- Schema de referência: User Service
-- Banco: user_db
-- Este arquivo é apenas documentação. A tabela é criada automaticamente pelo serviço na inicialização.

CREATE TABLE IF NOT EXISTS users (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(255) NOT NULL,
  email      VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMPTZ  DEFAULT NOW()
);
