# E-commerce Microsserviços

Sistema de e-commerce baseado em arquitetura de microsserviços utilizando **Bun**, **ElysiaJS** e **PostgreSQL**.

## Serviços

| Serviço            | Porta | Responsabilidade                             | Banco          |
|--------------------|-------|----------------------------------------------|----------------|
| Product Service    | 3001  | Catálogo de produtos                         | `product_db`   |
| User Service       | 3002  | Cadastro de usuários                         | `user_db`      |
| Order Service      | 3003  | Orquestração de pedidos (integra os demais)  | `order_db`     |
| Inventory Service  | 3004  | Controle de estoque                          | `inventory_db` |
| Payment Service    | 3005  | Simulação de pagamentos                      | `payment_db`   |

Cada serviço possui seu **próprio banco de dados isolado** e se comunica com os demais **exclusivamente via HTTP/REST**.

---

## Pré-requisitos

- [Docker](https://docs.docker.com/get-docker/) e [Docker Compose](https://docs.docker.com/compose/)
- (Opcional, para desenvolvimento local) [Bun](https://bun.sh/) `>= 1.0`

---

## Como executar (Docker — recomendado)

```bash
# Na raiz do projeto:
docker compose up --build
```

Todos os serviços sobem automaticamente. O PostgreSQL é inicializado com os 5 bancos de dados via `schemas/init.sql`.

Para parar:
```bash
docker compose down
```

Para parar e remover os volumes (banco zerado):
```bash
docker compose down -v
```

---

## Como executar individualmente (desenvolvimento local)

Requisito: PostgreSQL rodando localmente com os bancos criados.

```bash
cd product-service
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/product_db bun run dev

cd user-service
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/user_db bun run dev

cd inventory-service
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/inventory_db bun run dev

cd payment-service
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/payment_db bun run dev

cd order-service
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/order_db \
PRODUCT_SERVICE_URL=http://localhost:3001 \
INVENTORY_SERVICE_URL=http://localhost:3004 \
PAYMENT_SERVICE_URL=http://localhost:3005 \
bun run dev
```

---

## Documentação das APIs (Swagger)

Após subir os serviços, acesse:

| Serviço           | URL                              |
|-------------------|----------------------------------|
| Product Service   | http://localhost:3001/swagger    |
| User Service      | http://localhost:3002/swagger    |
| Order Service     | http://localhost:3003/swagger    |
| Inventory Service | http://localhost:3004/swagger    |
| Payment Service   | http://localhost:3005/swagger    |

---

## Endpoints

### Product Service — `http://localhost:3001`

| Método | Rota             | Descrição                |
|--------|------------------|--------------------------|
| GET    | `/products`      | Listar todos os produtos |
| GET    | `/products/:id`  | Buscar produto por ID    |
| POST   | `/products`      | Cadastrar novo produto   |

**POST /products — corpo:**
```json
{ "name": "Camiseta", "description": "Camiseta preta M", "price": 49.90 }
```

---

### User Service — `http://localhost:3002`

| Método | Rota          | Descrição               |
|--------|---------------|-------------------------|
| POST   | `/users`      | Cadastrar novo usuário  |
| GET    | `/users/:id`  | Buscar usuário por ID   |

**POST /users — corpo:**
```json
{ "name": "João Silva", "email": "joao@email.com" }
```

---

### Inventory Service — `http://localhost:3004`

| Método | Rota                       | Descrição                          |
|--------|----------------------------|------------------------------------|
| GET    | `/inventory/:productId`    | Consultar estoque de um produto    |
| PUT    | `/inventory/:productId`    | Definir/atualizar estoque (upsert) |

**PUT /inventory/:productId — corpo:**
```json
{ "quantity": 100 }
```

---

### Order Service — `http://localhost:3003`

| Método | Rota           | Descrição              |
|--------|----------------|------------------------|
| POST   | `/orders`      | Criar novo pedido      |
| GET    | `/orders/:id`  | Consultar pedido por ID|

**POST /orders — corpo:**
```json
{
  "userId": 1,
  "items": [
    { "productId": 1, "quantity": 2 }
  ]
}
```

**Fluxo interno ao criar pedido:**
1. Valida produtos no Product Service
2. Verifica estoque no Inventory Service
3. Persiste pedido com status `CRIADO`
4. Processa pagamento no Payment Service
5. Atualiza status para `PAGO` ou `CANCELADO`
6. Se aprovado, dá baixa no estoque

---

### Payment Service — `http://localhost:3005`

| Método | Rota                    | Descrição                         |
|--------|-------------------------|-----------------------------------|
| POST   | `/payments`             | Processar pagamento               |
| GET    | `/payments/:orderId`    | Consultar pagamentos de um pedido |

**POST /payments — corpo:**
```json
{ "orderId": 1, "amount": 99.80 }
```

**Resposta — status possíveis:** `APROVADO` | `RECUSADO`

---

## Fluxo de demonstração (cenário de sucesso)

```bash
# 1. Criar produto
POST http://localhost:3001/products
{ "name": "Camiseta", "price": 49.90 }

# 2. Definir estoque (productId = 1)
PUT http://localhost:3004/inventory/1
{ "quantity": 50 }

# 3. Criar usuário
POST http://localhost:3002/users
{ "name": "João Silva", "email": "joao@email.com" }

# 4. Criar pedido (orquestra tudo automaticamente)
POST http://localhost:3003/orders
{ "userId": 1, "items": [{ "productId": 1, "quantity": 2 }] }

# 5. Consultar pedido
GET http://localhost:3003/orders/1
```

## Fluxo de demonstração (cenário de falha — estoque insuficiente)

```bash
# Tentar pedir mais do que há em estoque → retorna 422
POST http://localhost:3003/orders
{ "userId": 1, "items": [{ "productId": 1, "quantity": 9999 }] }
```

---

## Estrutura do projeto

```
.
├── docker-compose.yml
├── schemas/
│   ├── init.sql              # Cria os 5 bancos de dados
│   ├── product-service.sql   # Schema de referência
│   ├── user-service.sql
│   ├── order-service.sql
│   ├── inventory-service.sql
│   └── payment-service.sql
├── product-service/
├── user-service/
├── order-service/
├── inventory-service/
└── payment-service/
```
