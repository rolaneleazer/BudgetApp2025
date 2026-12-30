import "dotenv/config";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

import adminApiHandler from "./api/admin.js";
import adminTestsHandler from "./api/admin-tests.js";
import healthHandler from "./api/health.js";
import honeypotHandler from "./api/honeypot.js";
import mcpHandler from "./api/mcp.js";
import oauthAuthorizeHandler from "./api/oauth/authorize.js";
import oauthMetadataHandler from "./api/oauth-metadata.js";
import oauthTokenHandler from "./api/oauth/token.js";
import profileHandler from "./api/profile.js";
import schedulesHandler from "./api/schedules.js";
import sendReportHandler from "./api/send-report.js";
import fundRequestsHandler from "./api/fund-requests.js";
import { healthPayload } from "./mcp/core.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 3000);
const host = "0.0.0.0";

function wrapHandler(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      console.error(`API error on ${req.method} ${req.originalUrl}:`, error);
      if (!res.headersSent) {
        res.status(500).json({ error: error?.message || "Internal server error" });
      }
    }
  };
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  // Health & telemetry endpoints
  app.all("/api/health", wrapHandler(healthHandler));
  app.get("/health", (_req, res) => {
    res.status(200).json(healthPayload());
  });

  // Honeypot telemetry & decoy trap endpoints
  app.all("/api/honeypot", wrapHandler(honeypotHandler));
  app.all("/api/debug-env", wrapHandler(honeypotHandler));
  app.all("/api/v1/export-db", wrapHandler(honeypotHandler));

  // Core application API endpoints
  app.all("/api/profile", wrapHandler(profileHandler));
  app.all("/api/schedules", wrapHandler(schedulesHandler));
  app.all("/api/send-report", wrapHandler(sendReportHandler));
  app.all("/api/fund-requests", wrapHandler(fundRequestsHandler));
  app.all("/api/admin-tests", wrapHandler(adminTestsHandler));
  app.all(/^\/api\/admin(\/.*)?$/, wrapHandler(adminApiHandler));

  // MCP & OAuth endpoints
  app.all("/api/mcp", wrapHandler(mcpHandler));
  app.all("/mcp", wrapHandler(mcpHandler));
  app.all("/api/oauth-metadata", wrapHandler(oauthMetadataHandler));
  app.all("/api/.well-known/oauth-authorization-server", wrapHandler(oauthMetadataHandler));
  app.all("/.well-known/oauth-authorization-server", wrapHandler(oauthMetadataHandler));
  app.all("/.well-known/openid-configuration", wrapHandler(oauthMetadataHandler));
  app.all("/api/oauth/authorize", wrapHandler(oauthAuthorizeHandler));
  app.all("/api/oauth/token", wrapHandler(oauthTokenHandler));

  // Graceful response when local Code Sentinel daemon is not running
  app.all(/^\/sentinel-api(\/.*)?$/, (_req, res) => {
    res.status(503).json({
      ok: false,
      error: "Local Code Sentinel daemon is not running in this environment.",
    });
  });

  if (isProduction) {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : undefined,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer({ maxHeaderSize: 65536 }, app);
  server.listen(port, host, () => {
    console.log(`Server listening on http://${host}:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
