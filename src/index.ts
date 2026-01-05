import { serve } from '@hono/node-server'
import { Hono } from 'hono'

import { z } from 'zod'
import dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

import { streamText, generateText } from 'ai';
import { anthropic } from "@ai-sdk/anthropic";

import { streamText as honoStreamText } from "hono/streaming"

import fs from "fs"

const app = new Hono()

app.get('/', (c) => {
  return c.text('Hello Hono!')
})

app.get('/ai', async (c) => {
  const { text } = await generateText({
    model: anthropic("claude-haiku-4-5-20251001"),
    prompt: "Hello AI!"
  })
  return c.text(text)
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

serve({
  fetch: app.fetch,
  port: 3000
}, (info) => {
  console.log(`Server is running on http://localhost:${info.port}`)
})
