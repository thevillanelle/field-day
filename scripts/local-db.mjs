// A throwaway Supabase stand-in for local development and tests.
//
// Runs real Postgres (PGlite, in memory), applies the real migrations, and
// answers the small part of Supabase's REST and Realtime protocols this app
// uses. Nothing is persisted and nothing leaves the machine. Never deploy it.
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { WebSocketServer } from "ws";

const MIGRATIONS = new URL("../supabase/migrations/", import.meta.url);

const lit = (v) => (v === null ? "null" : `'${String(v).replaceAll("'", "''")}'`);
const id = (v) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(v)) throw new Error(`Bad identifier: ${v}`);
  return `"${v}"`;
};

const OPS = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };

function condition(column, expr) {
  if (expr.startsWith("not.")) return `not (${condition(column, expr.slice(4))})`;
  const dot = expr.indexOf(".");
  const op = expr.slice(0, dot);
  const value = expr.slice(dot + 1);
  if (op === "in") {
    const items = value.slice(1, -1).split(",").filter(Boolean).map((v) => v.replace(/^"|"$/g, ""));
    return items.length ? `${id(column)} in (${items.map(lit).join(",")})` : "false";
  }
  if (op === "is") return `${id(column)} is ${value === "null" ? "null" : value === "true"}`;
  if (!OPS[op]) throw new Error(`Unsupported operator: ${op}`);
  return `${id(column)} ${OPS[op]} ${lit(value)}`;
}

const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);

function where(params) {
  const parts = [];
  for (const [key, value] of params) {
    if (RESERVED.has(key)) continue;
    if (key === "or") {
      const any = value.slice(1, -1).split(",").map((c) => {
        const dot = c.indexOf(".");
        return condition(c.slice(0, dot), c.slice(dot + 1));
      });
      parts.push(`(${any.join(" or ")})`);
    } else {
      parts.push(condition(key, value));
    }
  }
  return parts.length ? ` where ${parts.join(" and ")}` : "";
}

const columns = (params) => {
  const sel = params.get("select");
  return !sel || sel === "*" ? "*" : sel.split(",").map((c) => id(c.trim())).join(",");
};

async function handleRest(db, req, table, params, body) {
  const cols = columns(params);
  const wrap = (sql) => `with r as (${sql}) select coalesce(json_agg(r), '[]'::json) as rows from r`;

  if (req.method === "GET" || req.method === "HEAD") {
    let sql = `select ${cols} from ${id(table)}${where(params)}`;
    if (params.get("order")) {
      sql += ` order by ${params.get("order").split(",").map((o) => {
        const [c, dir] = o.split(".");
        return `${id(c)} ${dir === "desc" ? "desc" : "asc"}`;
      }).join(",")}`;
    }
    if (params.get("limit")) sql += ` limit ${Number(params.get("limit"))}`;
    return (await db.query(wrap(sql))).rows[0].rows;
  }
  if (req.method === "POST") {
    const rows = Array.isArray(body) ? body : [body];
    const keys = Object.keys(rows[0]);
    const list = keys.map(id).join(",");
    let sql = `insert into ${id(table)} (${list}) select ${list} from json_populate_recordset(null::${id(table)}, ${lit(JSON.stringify(rows))}::json)`;
    if ((req.headers.prefer ?? "").includes("merge-duplicates")) {
      const target = (params.get("on_conflict") ?? "id").split(",").map(id).join(",");
      sql += ` on conflict (${target}) do update set ${keys.map((k) => `${id(k)} = excluded.${id(k)}`).join(",")}`;
    }
    return (await db.query(wrap(`${sql} returning ${cols}`))).rows[0].rows;
  }
  if (req.method === "PATCH") {
    const sets = Object.keys(body).map((k) => `${id(k)} = (select ${id(k)} from json_populate_record(null::${id(table)}, ${lit(JSON.stringify(body))}::json))`);
    return (await db.query(wrap(`update ${id(table)} set ${sets.join(",")}${where(params)} returning ${cols}`))).rows[0].rows;
  }
  if (req.method === "DELETE") {
    return (await db.query(wrap(`delete from ${id(table)}${where(params)} returning ${cols}`))).rows[0].rows;
  }
  throw new Error(`Unsupported method: ${req.method}`);
}

// ─── Realtime: broadcast + presence only ───────────────────────────────────

function attachRealtime(server) {
  const wss = new WebSocketServer({ server, path: "/realtime/v1/websocket" });
  const topics = new Map(); // topic -> Map(socket -> { key, meta })

  const send = (ws, topic, event, payload, ref = null, joinRef = null) =>
    ws.send(JSON.stringify([joinRef, ref, topic, event, payload]));
  const others = (topic, ws) => [...(topics.get(topic)?.keys() ?? [])].filter((s) => s !== ws);

  function leave(topic, ws) {
    const members = topics.get(topic);
    const me = members?.get(ws);
    members?.delete(ws);
    if (me?.meta) {
      for (const s of others(topic, ws)) {
        send(s, topic, "presence_diff", { joins: {}, leaves: { [me.key]: { metas: [me.meta] } } });
      }
    }
  }

  function parseBinary(buf) {
    // Client "user broadcast push" frame — see realtime-js serializer.
    const [, jl, rl, tl, el, ml] = buf;
    let o = 7;
    const take = (n) => buf.subarray(o, (o += n)).toString();
    const joinRef = take(jl);
    const ref = take(rl);
    const topic = take(tl);
    const event = take(el);
    take(ml);
    return [joinRef, ref, topic, "broadcast", { type: "broadcast", event, payload: JSON.parse(buf.subarray(o).toString()) }];
  }

  wss.on("connection", (ws) => {
    ws.on("message", (data, isBinary) => {
      const [joinRef, ref, topic, event, payload] = isBinary ? parseBinary(data) : JSON.parse(data.toString());
      const ok = (response = {}) => send(ws, topic, "phx_reply", { status: "ok", response }, ref, joinRef);

      if (event === "phx_join") {
        if (!topics.has(topic)) topics.set(topic, new Map());
        const members = topics.get(topic);
        members.set(ws, { key: payload?.config?.presence?.key || crypto.randomUUID(), meta: null });
        ok({ postgres_changes: [] });
        const state = {};
        for (const m of members.values()) if (m.meta) state[m.key] = { metas: [m.meta] };
        send(ws, topic, "presence_state", state);
      } else if (event === "phx_leave") {
        leave(topic, ws);
        ok();
      } else if (event === "presence" && payload.event === "track") {
        const me = topics.get(topic)?.get(ws);
        if (me) {
          me.meta = { ...payload.payload, phx_ref: crypto.randomUUID() };
          ok();
          for (const s of topics.get(topic).keys()) {
            send(s, topic, "presence_diff", { joins: { [me.key]: { metas: [me.meta] } }, leaves: {} });
          }
        }
      } else if (event === "broadcast") {
        for (const s of others(topic, ws)) send(s, topic, "broadcast", payload);
        ok();
      } else {
        ok();
      }
    });
    ws.on("close", () => {
      for (const topic of topics.keys()) leave(topic, ws);
    });
  });
  return wss;
}

export async function startLocalDb({ port = 0 } = {}) {
  const db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls;");
  for (const file of readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = readFileSync(new URL(file, MIGRATIONS), "utf8").replace(/create extension[^;]*;/g, "");
    await db.exec(sql);
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const reply = (status, data) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(data === undefined ? undefined : JSON.stringify(data));
    };
    try {
      if (!url.pathname.startsWith("/rest/v1/")) return reply(404, { message: "Not found" });
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const role = req.headers.apikey === "local-service" ? "service_role" : "anon";
      const rows = await db.transaction(async (tx) => {
        await tx.query(`set local role ${role}`);
        return handleRest(tx, req, url.pathname.slice(9), url.searchParams, raw ? JSON.parse(raw) : null);
      });
      if ((req.headers.accept ?? "").includes("vnd.pgrst.object")) {
        if (rows.length !== 1) {
          return reply(406, { code: "PGRST116", message: "Cannot coerce the result to a single JSON object", details: `The result contains ${rows.length} rows`, hint: null });
        }
        return reply(200, rows[0]);
      }
      if (req.method !== "GET" && !(req.headers.prefer ?? "").includes("return=representation")) {
        return reply(req.method === "POST" ? 201 : 204);
      }
      return reply(200, rows);
    } catch (e) {
      return reply(400, { code: e.code ?? "LOCAL", message: e.message, details: null, hint: null });
    }
  });
  const wss = attachRealtime(server);
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return {
    db,
    url: `http://127.0.0.1:${server.address().port}`,
    async stop() {
      for (const c of wss.clients) c.terminate();
      wss.close();
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      await db.close();
    },
  };
}
