const assert = require("node:assert/strict");
const http = require("node:http");
const { after, before, test } = require("node:test");
const express = require("express");

let queryResult = { affectedRows: 1 };
let lastQuery;
const dbPath = require.resolve("../db");
const originalDbModule = require.cache[dbPath];
const fakeDbModule = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: {
    query: async (sql, params) => {
      lastQuery = { sql, params };
      return [queryResult, []];
    },
  },
};

require.cache[dbPath] = fakeDbModule;
const templateRoutes = require("./templateRoutes");
if (originalDbModule) {
  require.cache[dbPath] = originalDbModule;
} else {
  delete require.cache[dbPath];
}

const app = express();
app.use((req, res, next) => {
  const role = req.headers["x-test-role"];
  req.session = role ? { user: { role } } : null;
  next();
});
app.use("/", templateRoutes);

let server;
let baseUrl;

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("template deletion requires an administrator", async () => {
  const unauthenticated = await fetch(`${baseUrl}/admin/7`, {
    method: "DELETE",
  });
  assert.equal(unauthenticated.status, 401);

  const producer = await fetch(`${baseUrl}/admin/7`, {
    method: "DELETE",
    headers: { "x-test-role": "producer" },
  });
  assert.equal(producer.status, 403);
});

test("template deletion rejects invalid IDs without querying the database", async () => {
  lastQuery = null;
  const response = await fetch(`${baseUrl}/admin/0`, {
    method: "DELETE",
    headers: { "x-test-role": "admin" },
  });

  assert.equal(response.status, 400);
  assert.equal(lastQuery, null);
});

test("template deletion returns 404 when the template does not exist", async () => {
  queryResult = { affectedRows: 0 };
  const response = await fetch(`${baseUrl}/admin/7`, {
    method: "DELETE",
    headers: { "x-test-role": "admin" },
  });

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    success: false,
    message: "Template not found.",
  });
});

test("template deletion removes the requested template", async () => {
  queryResult = { affectedRows: 1 };
  const response = await fetch(`${baseUrl}/admin/7`, {
    method: "DELETE",
    headers: { "x-test-role": "admin" },
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    message: "Template deleted successfully.",
  });
  assert.deepEqual(lastQuery, {
    sql: "DELETE FROM canvas_templates WHERE template_id = ?",
    params: [7],
  });
});
