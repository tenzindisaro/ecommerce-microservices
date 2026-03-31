import { Elysia, t } from "elysia";
import { swagger } from "@elysiajs/swagger";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 10 });

async function migrate() {
  await sql`
    CREATE TABLE IF NOT EXISTS products (
      id          SERIAL PRIMARY KEY,
      name        VARCHAR(255)   NOT NULL,
      description TEXT,
      price       DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
      created_at  TIMESTAMPTZ    DEFAULT NOW()
    )
  `;
}

await migrate();

const app = new Elysia()
  .use(
    swagger({
      documentation: {
        info: {
          title: "Product Service API",
          version: "1.0.0",
          description: "Gerencia o catálogo de produtos",
        },
        tags: [
          {
            name: "Products",
            description: "Operações de catálogo de produtos",
          },
        ],
      },
    }),
  )

  .get(
    "/products",
    async () => {
      return await sql`SELECT * FROM products ORDER BY id`;
    },
    {
      detail: { tags: ["Products"], summary: "Listar todos os produtos" },
    },
  )

  .get(
    "/products/:id",
    async ({ params, error }) => {
      const [product] =
        await sql`SELECT * FROM products WHERE id = ${params.id}`;
      if (!product)
        return error(404, { message: `Produto ${params.id} não encontrado` });
      return product;
    },
    {
      params: t.Object({ id: t.Numeric() }),
      detail: { tags: ["Products"], summary: "Buscar produto por ID" },
    },
  )

  .post(
    "/products",
    async ({ body, set }) => {
      const [product] = await sql`
        INSERT INTO products (name, description, price)
        VALUES (${body.name}, ${body.description ?? null}, ${body.price})
        RETURNING *
      `;
      set.status = 201;
      return product;
    },
    {
      body: t.Object({
        name: t.String({ minLength: 1, description: "Nome do produto" }),
        description: t.Optional(
          t.String({ description: "Descrição do produto" }),
        ),
        price: t.Number({ minimum: 0, description: "Preço em reais" }),
      }),
      detail: { tags: ["Products"], summary: "Cadastrar novo produto" },
    },
  )

  .listen(Number(process.env.PORT) || 3001);

console.log(`Product Service rodando em http://localhost:${app.server?.port}`);
console.log(`Swagger: http://localhost:${app.server?.port}/swagger`);
