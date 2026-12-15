import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { OpenCodeClient, OpenCodeEventStream, type OpenCodeEventCallbacks } from "../src/main/services/opencode-client";
import type { DiscoveredServer } from "../src/main/services/discovery";
import type { Logger } from "../src/main/lib/logger";

const PASSWORD = "local-test-password";
const BASIC = `Basic ${Buffer.from(`opencode:${PASSWORD}`, "utf8").toString("base64")}`;

const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

let server: http.Server;
let baseUrl: string;
let lastAuthorization: string | undefined;

function serverFor(url: string): DiscoveredServer {
  return { url, password: PASSWORD } as unknown as DiscoveredServer;
}

const handler: http.RequestListener = (request, response) => {
  lastAuthorization = request.headers.authorization;
  if (request.headers.authorization !== BASIC) {
    response.writeHead(401, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { message: "unauthorized" } }));
    return;
  }
  if (request.url === "/api/info") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ version: "2.5.1", pid: 1234, hostname: "test-host" }));
    return;
  }
  if (request.url === "/api/provider") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        location: { directory: "C:/work" },
        data: [{ id: "groq", name: "Groq", activation: "enabled" }],
      }),
    );
    return;
  }
  if (request.url === "/api/session/active") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ data: { ses_1: { type: "running" } } }));
    return;
  }
  if (request.url === "/api/event") {
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    response.write(
      `data: ${JSON.stringify({
        id: "evt_1",
        created: 1765800000000,
        type: "session.step.ended",
        data: { sessionID: "ses_1", tokens: { input: 10, output: 5 }, cost: 0.001 },
      })}\n\n`,
    );
    return;
  }
  if (!response.headersSent) response.writeHead(404);
  response.end();
};

beforeAll(async () => {
  server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterEach(() => {
  lastAuthorization = undefined;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("OpenCodeClient — integração HTTP real com autenticação Basic", () => {
  it("usa Basic auth e lê respostas embrulhadas", async () => {
    const client = new OpenCodeClient(serverFor(baseUrl));
    const info = await client.getInfo();
    expect(info.version).toBe("2.5.1");
    expect(info.pid).toBe(1234);
    expect(lastAuthorization).toBe(BASIC);

    const providers = await client.listProviders();
    expect(providers).toHaveLength(1);
    expect(providers[0].id).toBe("groq");

    const sessions = await client.getActiveSessions();
    expect(sessions.ses_1.type).toBe("running");
  });

  it("diferencia erro de autenticação sem vazar a senha", async () => {
    const isolated = http.createServer(handler);
    await new Promise<void>((resolve) => isolated.listen(0, "127.0.0.1", resolve));
    const port = (isolated.address() as AddressInfo).port;
    try {
      const wrongPassword = new OpenCodeClient({
        ...serverFor(`http://127.0.0.1:${port}`),
        password: "wrong-password",
      } as unknown as DiscoveredServer);
      const error = await wrongPassword.getInfo().catch((caught: unknown) => caught);
      expect(error).toMatchObject({ status: 401 });
      expect(String((error as Error).message)).not.toContain(PASSWORD);
      expect(String((error as Error).message)).not.toContain("wrong-password");
    } finally {
      isolated.closeAllConnections();
      await new Promise<void>((resolve) => isolated.close(() => resolve()));
    }
  });
});

describe("OpenCodeEventStream — frames SSE reais", () => {
  it("conecta e entrega session.step.ended", async () => {
    const received: Array<{ type: string; data: Record<string, unknown> }> = [];
    let onConnected: (() => void) | null = null;
    const connected = new Promise<void>((resolve) => {
      onConnected = resolve;
    });
    let disconnected = false;

    const callbacks: OpenCodeEventCallbacks = {
      onConnected: () => onConnected?.(),
      onEvent: (type, data) => received.push({ type, data }),
      onDisconnected: () => {
        disconnected = true;
      },
      onReconnect: () => undefined,
    };

    const stream = new OpenCodeEventStream(callbacks, logger);
    stream.start(serverFor(baseUrl));
    try {
      await Promise.race([
        connected,
        new Promise<void>((_, reject) => setTimeout(() => reject(new Error("timeout ao conectar SSE")), 3000)),
      ]);
      await waitFor(() => received.length > 0, 3000);
      expect(received[0].type).toBe("session.step.ended");
      expect(received[0].data.sessionID).toBe("ses_1");
      expect(lastAuthorization).toBe(BASIC);
    } finally {
      stream.stop();
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(disconnected).toBe(false);
  });
});

async function waitFor(predicate: () => boolean, timeoutMs: number): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error("timeout");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}