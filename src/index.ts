import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { messagingApi } from '@line/bot-sdk'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPTransport } from '@hono/mcp'

import uppercase from './lib/mytools.js'

const { MessagingApiClient } = messagingApi

import { z } from 'zod'
import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

import { streamText, generateText, tool, stepCountIs, Output } from 'ai';
import { anthropic } from "@ai-sdk/anthropic";

import { streamText as honoStreamText } from "hono/streaming"

import fs from "fs"

const app = new Hono()

// MCPサーバーの作成
const mcpServer = new McpServer({
  name: 'my-mcp-server',
  version: '1.0.0',
})

if (!process.env.LINE_ACCESS_TOKEN) {
  throw new Error('LINE_ACCESS_TOKEN is not defined in environment variables');
}

const client = new MessagingApiClient({
  channelAccessToken: process.env.LINE_ACCESS_TOKEN
})

app.get('/', (c) => {
  return c.text('Hello Hono!')
})

app.get('/uppercase/:text', (c) => {
  const text = c.req.param('text')
  return c.text(uppercase(text))
})

app.get('/ai', async (c) => {
  const { text } = await generateText({
    model: anthropic("claude-haiku-4-5-20251001"),
    tools: {
      uppercase: tool({
        description: "Uppercase the input text",
        inputSchema: z.object({
          lowerText: z.string()
        }),
        execute: async ({ lowerText }) => {
          return uppercase(lowerText)
        }
      })
    },
    stopWhen: stepCountIs(5),
    system: "You are a helpful assistant. You have uppercase tool. Use it when you need to uppercase the text.",
    prompt: "Uppercase the following text: Hello AI!"
  })
  return c.text(text)
})

app.get('/structure', async (c) => {
  const { output } = await generateText({
    model: anthropic("claude-haiku-4-5-20251001"),
    output: Output.object({
      schema: z.object({
        capital: z.string().describe("The capital of the country")
      })
    }),
    prompt: "What is the capital of France?"
  })
  return c.json(output)
})

// ツールの登録
mcpServer.registerTool('add', {
  title: 'Add',
  description: 'Adds two numbers together',
  inputSchema: {
    a: z.number().describe('First number'),
    b: z.number().describe('Second number'),
  },
}, ({ a, b }) => {
  return {
    content: [{ type: 'text', text: `${a} + ${b} = ${a + b}` }],
  }
})

// MCPエンドポイント
app.all('/mcp', async (c) => {
  const transport = new StreamableHTTPTransport()
  await mcpServer.connect(transport)
  return transport.handleRequest(c)
})

app.get('/ai-stream', async (c) => {
  const result = await streamText({
    model: anthropic("claude-haiku-4-5-20251001"),
    prompt: "Why is sky blue?"
  })
  return result.toTextStreamResponse()
})

app.get('/stream', (c) => {
  const filePath = "src/text.md"
  if (!fs.existsSync(filePath)) {
    return c.text("File not found", 404)
  }
  const text = fs.readFileSync(filePath, "utf-8")

  return honoStreamText(c, async (stream) => {
    // 文字列を1文字ずつストリーミング
    for (const char of text) {
      await stream.write(char)
      // 擬似的な待ち時間（5ミリ秒）
      await stream.sleep(5)
    }
  })
})

app.post('/webhook', async (c) => {
  const data = await c.req.json()
  const events = data.events

  // 全てのイベントを並列処理
  await Promise.all(
    events.map(async (event: any) => {
      if (event.type === 'message' && event.message.type === 'text') {
        const { text } = await generateText({
          model: anthropic("claude-haiku-4-5-20251001"),
          prompt: event.message.text
        })
        // おうむ返し
        await client.replyMessage({
          replyToken: event.replyToken,
          messages: [{ type: 'text', text: text }]
        })
      }
    })
  )

  return c.json({ status: 'ok' })
})

serve({
  fetch: app.fetch,
  port: 3000
}, (info) => {
  console.log(`Server is running on http://localhost:${info.port}`)
})
