import "dotenv/config";
import express from "express";
import http from "http";
import { createServer as createViteServer } from "vite";
import path from "path";
import { createApiApp } from "./api/_app.js";

async function startServer() {
  const app = createApiApp();
  const httpServer = http.createServer(app);
  const PORT = Number(process.env.PORT) || 3000;

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const hmrDisabled = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: hmrDisabled
        ? {
            middlewareMode: true,
            hmr: false,
            ws: false,
          }
        : {
            middlewareMode: true,
            hmr: { server: httpServer },
          },
      appType: "spa",
    });

    if (hmrDisabled || vite.config.server.hmr === false) {
      app.get("/@vite/client", async (req, res, next) => {
        try {
          const result = await vite.transformRequest(req.originalUrl);
          if (!result) return next();
          const patchedCode = result.code.replace(
            /transport\.connect\(createHMRHandler\(handleMessage\)\);?/g,
            `transport.send = async () => {};
transport.invoke = async () => undefined;
transport.disconnect = async () => {};
transport.connect = async () => {};
/* HMR disabled: WebSocket connection skipped */`
          );
          res.setHeader("Content-Type", "application/javascript");
          res.setHeader("Cache-Control", "no-cache");
          return res.send(patchedCode);
        } catch {
          return next();
        }
      });
    }

    app.use(vite.middlewares);
  } else {
    // Production mode
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    // Support dynamic client side routing for Express v4
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  process.on("unhandledRejection", (reason) => {
    console.warn("Unhandled Rejection at server:", reason);
  });

  process.on("uncaughtException", (err) => {
    console.error("Uncaught Exception at server:", err);
  });

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
