import { adminHandler } from "../mcp/admin.js";
import rolesHandler from "../mcp/roles.js";
import permissionsHandler from "../mcp/permissions.js";
import codeSentinelApiHandler from "../mcp/codeSentinelApi.js";
import envAuditApiHandler from "../mcp/envAuditApi.js";
import url from "node:url";

export default async function handler(req, res) {
  const parsedUrl = url.parse(req.url || "", true);
  const pathname = parsedUrl.pathname || "";

  if (pathname.includes("/roles")) {
    return await rolesHandler(req, res);
  }
  if (pathname.includes("/permissions")) {
    return await permissionsHandler(req, res);
  }
  if (
    pathname.includes("/code-sentinel") ||
    parsedUrl.query?.action === "code_sentinel" ||
    parsedUrl.query?.action === "code-sentinel"
  ) {
    return await codeSentinelApiHandler(req, res);
  }
  if (
    pathname.includes("/env-audit") ||
    parsedUrl.query?.action === "env_audit" ||
    parsedUrl.query?.action === "env-audit"
  ) {
    return await envAuditApiHandler(req, res);
  }
  
  // Dispatch to default adminHandler for /check, /users, /user-data, etc.
  return await adminHandler(req, res);
}
