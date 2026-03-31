import { Elysia, t } from "elysia";
import { swagger } from "@elysiajs/swagger";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 10 });

async function migrate() {
  await sql`
    CREATE TABLE IF NOT EXISTS inventory (
      id         SERIAL PRIMARY KEY,
      product_id INTEGER     NOT NULL UNIQUE,
      quantity   INTEGER     NOT NULL DEFAULT 0 CHECK (quantity >= 0),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `;
}

await migrate();

const app = new Elysia()
  .use(
    swagger({
      documentation: {
        info: {
          title: "Inventory Service API",
          version: "1.0.0",
          description: "Controla o estoque de produtos",
        },
        tags: [
          {
            name: "Inventory",
            description: "Operações de controle de estoque",
          },
        ],
      },
    }),
  )

  .get(
    "/inventory/:productId",
    async ({ params, error }) => {
      const [item] =
        await sql`SELECT * FROM inventory WHERE product_id = ${params.productId}`;
      if (!item)
        return error(404, {
          message: `Produto ${params.productId} não encontrado no estoque`,
        });
      return item;
    },
    {
      params: t.Object({ productId: t.Numeric() }),
      detail: {
        tags: ["Inventory"],
        summary: "Consultar estoque de um produto",
      },
    },
  )

  .put(
    "/inventory/:productId",
    async ({ params, body }) => {
      const [item] = await sql`
        INSERT INTO inventory (product_id, quantity)
        VALUES (${params.productId}, ${body.quantity})
        ON CONFLICT (product_id)
        DO UPDATE SET quantity = ${body.quantity}, updated_at = NOW()
        RETURNING *
      `;
      return item;
    },
    {
      params: t.Object({ productId: t.Numeric() }),
      body: t.Object({
        quantity: t.Integer({
          minimum: 0,
          description: "Quantidade disponível em estoque",
        }),
      }),
      detail: {
        tags: ["Inventory"],
        summary: "Definir/atualizar estoque de um produto (upsert)",
      },
    },
  )

  .listen(Number(process.env.PORT) || 3004);

console.log(
  `Inventory Service rodando em http://localhost:${app.server?.port}`,
);
console.log(`Swagger: http://localhost:${app.server?.port}/swagger`);
