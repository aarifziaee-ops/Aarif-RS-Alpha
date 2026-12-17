import type { IncomingMessage, ServerResponse } from "http";
import { createApiApp } from "./_app.js";

const app = createApiApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.url) {
    const urlObj = new URL(req.url, "http://localhost");
    const pathParam = urlObj.searchParams.get("__path");
    if (pathParam !== null) {
      urlObj.searchParams.delete("__path");
      const qs = urlObj.searchParams.toString();
      const cleanPath = pathParam.replace(/^\/+/, "");
      req.url = cleanPath ? `/api/${cleanPath}${qs ? `?${qs}` : ""}` : `/api${qs ? `?${qs}` : ""}`;
    }
  }
  return app(req as any, res as any);
}
