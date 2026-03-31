import { Elysia, t } from "elysia";
import { swagger } from "@elysiajs/swagger";
import postgres from "postgres";

const sql = postgres(process.env.DATABASE_URL!, { max: 10 });

async function migrate() {
  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id         SERIAL PRIMARY KEY,
      name       VARCHAR(255) NOT NULL,
      email      VARCHAR(255) NOT NULL UNIQUE,
      created_at TIMESTAMPTZ  DEFAULT NOW()
    )
  `;
}

await migrate();

const app = new Elysia()
  .use(
    swagger({
      documentation: {
        info: {
          title: "User Service API",
          version: "1.0.0",
          description: "Gerencia os usuários/clientes do sistema",
        },
        tags: [
          { name: "Users", description: "Operações de cadastro de usuários" },
        ],
      },
    }),
  )

  .post(
    "/users",
    async ({ body, set, error }) => {
      try {
        const [user] = await sql`
          INSERT INTO users (name, email)
          VALUES (${body.name}, ${body.email})
          RETURNING *
        `;
        set.status = 201;
        return user;
      } catch (e: any) {
        if (e.code === "23505") {
          return error(409, { message: "E-mail já cadastrado" });
        }
        throw e;
      }
    },
    {
      body: t.Object({
        name: t.String({
          minLength: 1,
          description: "Nome completo do usuário",
        }),
        email: t.String({
          minLength: 5,
          description: "Endereço de e-mail único",
        }),
      }),
      detail: { tags: ["Users"], summary: "Cadastrar novo usuário" },
    },
  )

  .get(
    "/users/:id",
    async ({ params, error }) => {
      const [user] = await sql`SELECT * FROM users WHERE id = ${params.id}`;
      if (!user)
        return error(404, { message: `Usuário ${params.id} não encontrado` });
      return user;
    },
    {
      params: t.Object({ id: t.Numeric() }),
      detail: { tags: ["Users"], summary: "Buscar usuário por ID" },
    },
  )

  .listen(Number(process.env.PORT) || 3002);

console.log(`User Service rodando em http://localhost:${app.server?.port}`);
console.log(`Swagger: http://localhost:${app.server?.port}/swagger`);
