import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js"
import { createMcpHandler, withMcpAuth } from "mcp-handler"

import { auth0Mcp } from "@/lib/mcp/auth0"
import { registerTools } from "@/lib/mcp/register-tools"

// mcp-handler v1+ requires a dynamic [transport] segment so it can route
// /api/mcp (Streamable HTTP) to the right handler. `basePath: "/api"` tells
// the handler where the transport segment lives. Reachable by external MCP
// clients (Claude.ai, MCP Inspector, etc.) as well as our own in-app agent —
// see lib/agent/mcp-client.ts for how the agent attaches its own token.
const handler = createMcpHandler(
  async (server: McpServer) => {
    registerTools(server)
  },
  {
    serverInfo: {
      name: "HotelZero Booking MCP",
      version: "1.0.0",
    },
  },
  {
    basePath: "/api",
    verboseLogs: process.env.NODE_ENV !== "production",
    disableSse: true,
  },
)

const authHandler = withMcpAuth(
  handler,
  async (_req, token) => {
    if (!token) return undefined
    return auth0Mcp.verify(token)
  },
  {
    // Enforcement happens per-tool via requireScopes(); this just controls
    // whether an unauthenticated request is rejected at the transport level
    // before reaching any tool.
    required: false,
    resourceMetadataPath: "/.well-known/oauth-protected-resource/api/mcp",
  },
)

export { authHandler as GET, authHandler as POST, authHandler as DELETE }
