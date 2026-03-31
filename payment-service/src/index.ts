import { Elysia, t } from "elysia";
import { swagger } from "@elysiajs/swagger";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 10 });

async function migrate() {
  await sql`
    CREATE TABLE IF NOT EXISTS payments (
      id         SERIAL PRIMARY KEY,
      order_id   INTEGER        NOT NULL,
      amount     DECIMAL(10, 2) NOT NULL CHECK (amount >= 0),
      status     VARCHAR(20)    NOT NULL,
      created_at TIMESTAMPTZ    DEFAULT NOW()
    )
  `;
}

await migrate();

const app = new Elysia()
  .use(
    swagger({
      documentation: {
        info: {
          title: "Payment Service API",
          version: "1.0.0",
          description: "Simula o processamento de pagamentos",
        },
        tags: [
          {
            name: "Payments",
            description: "Operações de processamento de pagamento",
          },
        ],
      },
    }),
  )

  .post(
    "/payments",
    async ({ body, set }) => {
      // Simulação: aprova se amount > 0 e número aleatório > 0.1 (90% de aprovação)
      const approved = body.amount > 0 && Math.random() > 0.1;
      const status = approved ? "APROVADO" : "RECUSADO";

      const [payment] = await sql`
        INSERT INTO payments (order_id, amount, status)
        VALUES (${body.orderId}, ${body.amount}, ${status})
        RETURNING *
      `;

      set.status = 201;
      return payment;
    },
    {
      body: t.Object({
        orderId: t.Integer({ description: "ID do pedido a ser pago" }),
        amount: t.Number({
          minimum: 0,
          description: "Valor total do pagamento",
        }),
      }),
      detail: {
        tags: ["Payments"],
        summary: "Processar pagamento de um pedido",
        description:
          "Simula o processamento de pagamento. Retorna status APROVADO ou RECUSADO.",
      },
    },
  )

  .get(
    "/payments/:orderId",
    async ({ params, error }) => {
      const payments =
        await sql`SELECT * FROM payments WHERE order_id = ${params.orderId} ORDER BY created_at DESC`;
      if (payments.length === 0)
        return error(404, {
          message: `Nenhum pagamento encontrado para o pedido ${params.orderId}`,
        });
      return payments;
    },
    {
      params: t.Object({ orderId: t.Numeric() }),
      detail: {
        tags: ["Payments"],
        summary: "Consultar pagamentos de um pedido",
      },
    },
  )

  .listen(Number(process.env.PORT) || 3005);

console.log(`Payment Service rodando em http://localhost:${app.server?.port}`);
console.log(`Swagger: http://localhost:${app.server?.port}/swagger`);
