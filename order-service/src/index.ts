import { Elysia, t } from "elysia";
import { swagger } from "@elysiajs/swagger";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 10 });

const PRODUCT_SERVICE_URL =
  process.env.PRODUCT_SERVICE_URL ?? "http://localhost:3001";
const INVENTORY_SERVICE_URL =
  process.env.INVENTORY_SERVICE_URL ?? "http://localhost:3004";
const PAYMENT_SERVICE_URL =
  process.env.PAYMENT_SERVICE_URL ?? "http://localhost:3005";

async function migrate() {
  await sql`
    CREATE TABLE IF NOT EXISTS orders (
      id         SERIAL PRIMARY KEY,
      user_id    INTEGER        NOT NULL,
      status     VARCHAR(20)    NOT NULL DEFAULT 'CRIADO',
      total      DECIMAL(10, 2) NOT NULL CHECK (total >= 0),
      created_at TIMESTAMPTZ    DEFAULT NOW(),
      updated_at TIMESTAMPTZ    DEFAULT NOW()
    )
  `;
  await sql`
    CREATE TABLE IF NOT EXISTS order_items (
      id         SERIAL PRIMARY KEY,
      order_id   INTEGER        NOT NULL REFERENCES orders (id),
      product_id INTEGER        NOT NULL,
      quantity   INTEGER        NOT NULL CHECK (quantity > 0),
      unit_price DECIMAL(10, 2) NOT NULL CHECK (unit_price >= 0)
    )
  `;
}

await migrate();

// ── helpers ──────────────────────────────────────────────────────────────────

async function fetchJson<T>(
  url: string,
  options?: RequestInit,
): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(url, options);
  const data = (await res.json()) as T;
  return { ok: res.ok, status: res.status, data };
}

// ── app ───────────────────────────────────────────────────────────────────────

const app = new Elysia()
  .use(
    swagger({
      documentation: {
        info: {
          title: "Order Service API",
          version: "1.0.0",
          description:
            "Orquestra o ciclo de vida dos pedidos: valida estoque, registra o pedido e processa pagamento.",
        },
        tags: [
          { name: "Orders", description: "Criação e consulta de pedidos" },
        ],
      },
    }),
  )

  // ── POST /orders ────────────────────────────────────────────────────────────
  .post(
    "/orders",
    async ({ body, set, error }) => {
      const { userId, items } = body;

      // ── 1. Consultar dados dos produtos (Product Service) ──────────────────
      type Product = {
        id: number;
        name: string;
        price: number;
        description: string | null;
      };
      const productDetails: Array<{
        productId: number;
        quantity: number;
        product: Product;
      }> = [];

      for (const item of items) {
        const { ok, status, data } = await fetchJson<
          Product | { message: string }
        >(`${PRODUCT_SERVICE_URL}/products/${item.productId}`);
        if (!ok) {
          return error(422, {
            message: `Produto ${item.productId} não encontrado no catálogo`,
            detail: data,
          });
        }
        productDetails.push({
          productId: item.productId,
          quantity: item.quantity,
          product: data as Product,
        });
      }

      // ── 2. Verificar estoque (Inventory Service) ───────────────────────────
      type Inventory = { product_id: number; quantity: number };

      for (const item of productDetails) {
        const { ok, data } = await fetchJson<Inventory | { message: string }>(
          `${INVENTORY_SERVICE_URL}/inventory/${item.productId}`,
        );

        if (!ok) {
          return error(422, {
            message: `Produto ${item.productId} não encontrado no estoque`,
          });
        }

        const inventory = data as Inventory;
        if (inventory.quantity < item.quantity) {
          return error(422, {
            message: `Estoque insuficiente para o produto ${item.productId}`,
            disponivel: inventory.quantity,
            solicitado: item.quantity,
          });
        }
      }

      // ── 3. Calcular total e persistir pedido com status CRIADO ─────────────
      const total = productDetails.reduce(
        (sum, item) => sum + item.product.price * item.quantity,
        0,
      );

      const [order] = await sql`
        INSERT INTO orders (user_id, status, total)
        VALUES (${userId}, 'CRIADO', ${total})
        RETURNING *
      `;

      for (const item of productDetails) {
        await sql`
          INSERT INTO order_items (order_id, product_id, quantity, unit_price)
          VALUES (${order.id}, ${item.productId}, ${item.quantity}, ${item.product.price})
        `;
      }

      // ── 4. Processar pagamento (Payment Service) ───────────────────────────
      type Payment = {
        id: number;
        order_id: number;
        amount: number;
        status: "APROVADO" | "RECUSADO";
      };

      const { data: payment } = await fetchJson<Payment>(
        `${PAYMENT_SERVICE_URL}/payments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderId: order.id, amount: total }),
        },
      );

      // ── 5. Atualizar status do pedido conforme resultado do pagamento ───────
      const newStatus = payment.status === "APROVADO" ? "PAGO" : "CANCELADO";

      const [updatedOrder] = await sql`
        UPDATE orders
        SET status = ${newStatus}, updated_at = NOW()
        WHERE id = ${order.id}
        RETURNING *
      `;

      // ── 6. Se aprovado, dar baixa no estoque (opcional per spec) ───────────
      if (payment.status === "APROVADO") {
        for (const item of productDetails) {
          const { data: inv } = await fetchJson<Inventory>(
            `${INVENTORY_SERVICE_URL}/inventory/${item.productId}`,
          );
          await fetchJson(
            `${INVENTORY_SERVICE_URL}/inventory/${item.productId}`,
            {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                quantity: (inv as Inventory).quantity - item.quantity,
              }),
            },
          );
        }
      }

      set.status = 201;
      return {
        ...updatedOrder,
        payment: { id: payment.id, status: payment.status },
        items: productDetails.map((i) => ({
          productId: i.productId,
          productName: i.product.name,
          quantity: i.quantity,
          unitPrice: i.product.price,
          subtotal: i.product.price * i.quantity,
        })),
      };
    },
    {
      body: t.Object({
        userId: t.Integer({
          description: "ID do usuário que está fazendo o pedido",
        }),
        items: t.Array(
          t.Object({
            productId: t.Integer({ description: "ID do produto" }),
            quantity: t.Integer({
              minimum: 1,
              description: "Quantidade desejada",
            }),
          }),
          { minItems: 1, description: "Lista de itens do pedido" },
        ),
      }),
      detail: {
        tags: ["Orders"],
        summary: "Criar novo pedido",
        description:
          "Orquestra: (1) valida produtos, (2) verifica estoque, (3) registra pedido, (4) processa pagamento, (5) atualiza status e baixa estoque se aprovado.",
      },
    },
  )

  // ── GET /orders/:id ─────────────────────────────────────────────────────────
  .get(
    "/orders/:id",
    async ({ params, error }) => {
      const [order] = await sql`SELECT * FROM orders WHERE id = ${params.id}`;
      if (!order)
        return error(404, { message: `Pedido ${params.id} não encontrado` });

      const items =
        await sql`SELECT * FROM order_items WHERE order_id = ${params.id}`;
      return { ...order, items };
    },
    {
      params: t.Object({ id: t.Numeric() }),
      detail: { tags: ["Orders"], summary: "Consultar pedido por ID" },
    },
  )

  .listen(Number(process.env.PORT) || 3003);

console.log(`Order Service rodando em http://localhost:${app.server?.port}`);
console.log(`Swagger: http://localhost:${app.server?.port}/swagger`);
