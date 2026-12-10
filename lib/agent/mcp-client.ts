import "server-only"
import { Client } from "@modelcontextprotocol/sdk/client/index.js"
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js"
import { tool, jsonSchema, type Tool } from "ai"

import { auth0 } from "@/lib/auth0"
import { MCP_AUDIENCE } from "@/lib/mcp/config"

interface TextContent {
  type: "text"
  text: string
}

const MCP_SCOPE = "openid profile email hotels:read"

const APP_BASE_URL =
  process.env.APP_BASE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000")

interface McpSessionTools {
  client: Client
  tools: Record<string, Tool>
  close: () => Promise<void>
}

export async function getMcpAccessToken(): Promise<string> {
  if (!auth0) throw new Error("Auth0 is not configured")
  if (!MCP_AUDIENCE) throw new Error("MCP_AUDIENCE is not configured")
  const result = await auth0.getAccessToken({
    audience: MCP_AUDIENCE,
    scope: MCP_SCOPE,
    refresh: true,
  })
  return result.token
}

/**
 * Open an MCP HTTP client to our own /api/mcp endpoint, authenticating with
 * a bearer access token for the MCP audience — the same endpoint external
 * MCP clients (Claude.ai, MCP Inspector, etc.) can connect to. Returns a
 * Vercel AI SDK tool map derived from the MCP tools the server exposes.
 */
export async function openMcpSession(): Promise<McpSessionTools> {
  const accessToken = await getMcpAccessToken()
  const url = new URL(`${APP_BASE_URL}/api/mcp`)

  const customFetch: typeof fetch = async (info, init) => {
    const headers = new Headers(init?.headers ?? {})
    headers.set("Authorization", `Bearer ${accessToken}`)
    return fetch(info, { ...init, headers })
  }

  const transport = new StreamableHTTPClientTransport(url, { fetch: customFetch })
  const client = new Client({ name: "hotelzero-in-app-agent", version: "1.0.0" }, { capabilities: {} })
  await client.connect(transport)

  const { tools: mcpTools } = await client.listTools()

  const aiTools: Record<string, Tool> = {}
  for (const t of mcpTools) {
    aiTools[t.name] = tool({
      description: t.description ?? t.title ?? t.name,
      inputSchema: jsonSchema(t.inputSchema as Parameters<typeof jsonSchema>[0]),
      execute: async (args) => {
        const result = await client.callTool({
          name: t.name,
          arguments: args as Record<string, unknown>,
        })
        const content = (result.content as unknown as TextContent[] | undefined) || []
        const text = content
          .filter((c) => c.type === "text")
          .map((c) => c.text)
          .join("\n")
        if (result.isError) {
          throw new Error(text || `Tool ${t.name} failed`)
        }
        try {
          return JSON.parse(text)
        } catch {
          return { result: text }
        }
      },
    })
  }

  return {
    client,
    tools: aiTools,
    close: async () => {
      try {
        await client.close()
      } catch {
        /* ignore */
      }
    },
  }
}
