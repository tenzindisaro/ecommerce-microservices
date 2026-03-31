-- Schema de referência: Payment Service
-- Banco: payment_db
-- Este arquivo é apenas documentação. A tabela é criada automaticamente pelo serviço na inicialização.

CREATE TABLE IF NOT EXISTS payments (
  id         SERIAL PRIMARY KEY,
  order_id   INTEGER        NOT NULL,
  amount     DECIMAL(10, 2) NOT NULL CHECK (amount >= 0),
  status     VARCHAR(20)    NOT NULL,
  -- Status possíveis: APROVADO | RECUSADO
  created_at TIMESTAMPTZ    DEFAULT NOW()
);
