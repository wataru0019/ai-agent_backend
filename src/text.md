AI SDKを使用して**ワークフロー**や**Agentic RAG（エージェント型RAG）を作る場合、LangChainのように「フレームワークが決めたレール」に乗るのではなく、「関数（Tool）の組み合わせ」と「ループ制御」を自分で明示的に書く**スタイルになります。

これが、先ほどお伝えした「バックエンドをがっつり作る（＝ロジックを自分で掌握する）」という方針に非常にマッチします。

具体的な実装パターンを3つ紹介します。

---

### 1. 基本：`maxSteps` による自動ループ（Agentic RAG）

AI SDKの `generateText` には、モデルが「あ、これ知識が足りないから検索ツールを使おう」と判断して実行し、その結果を見て回答するまでを自動で繰り返す機能があります。

```typescript
import { generateText, tool } from 'ai';
import { z } from 'zod';

const result = await generateText({
  model: openai('gpt-4o'),
  maxSteps: 5, // 最大5回まで「考えてツールを使う」を繰り返す
  tools: {
    getKnowledge: tool({
      description: '社内ドキュメントから情報を検索する',
      parameters: z.object({ query: z.string() }),
      execute: async ({ query }) => {
        // ここに自作のベクトル検索(RAG)ロジックを書く
        return await myVectorSearch(query);
      },
    }),
  },
  prompt: '2024年の新規定について教えて',
});

```

* **Agenticポイント:** モデルは検索結果が不十分だと思えば、別のクエリで再度 `getKnowledge` を叩きます。これがエージェント的な挙動の最小単位です。

---

### 2. ワークフロー：`generateObject` による連鎖（Chaining）

ワークフローとは、Aの出力をBの入力にする連鎖です。AI SDKでは `generateObject` を使って**型定義されたデータ**を回すのが定石です。

1. **ステップ1:** ユーザーの要望を分類する（意図解釈）
2. **ステップ2:** 分類に基づき、必要な情報を検索する（RAG）
3. **ステップ3:** 最終的な回答を生成する

```typescript
// 1. ユーザーの意図を構造化データとして抽出
const { object: intent } = await generateObject({
  model: anthropic('claude-3-5-sonnet'),
  schema: z.object({
    category: z.enum(['support', 'sales', 'billing']),
    urgency: z.number(),
  }),
  prompt: userInput,
});

// 2. その結果を使って次のアクション（ワークフロー）を分岐
if (intent.category === 'billing') {
  // 支払い担当エージェントのロジックへ...
}

```

---

### 3. 高度なエージェント：`ToolLoopAgent` (AI SDK 6以降)

最新のアップデートでは、より複雑なエージェントを管理するための `ToolLoopAgent` クラスも登場しています。

* **状態の保持:** 会話履歴だけでなく、エージェントが「今何を実行中か」という状態をより扱いやすくします。
* **ストリーミング:** エージェントが裏でツールを動かしている最中の「思考プロセス」をフロントエンドに流すのも、AI SDKなら `streamText` と `onStepFinish` 等を組み合わせるだけで実装可能です。

---

### 「バックエンドをがっつり作る」人にとってのメリット

LangChainでは、これらのステップが `Chain` や `LCEL` という独自言語の中に隠されてしまいます。
AI SDKの場合：

* **デバッグが楽:** ただの `async/await` の関数なので、途中に `console.log` を入れたり、ブレークポイントを貼るのが簡単です。
* **GASやLINEへの最適化:** 「GASは実行時間制限が厳しいから、ここでは検索だけして一旦返す」といった、フロントエンドの都合に合わせた**泥臭い調整**がコード上で直感的に書けます。

### 次のステップとしてのおすすめ

まずは **「1つのツール（検索など）を持った `maxSteps` 付きの `generateText`」** を Hono などの軽量サーバーで動かしてみるのが一番の近道です。

もしよろしければ、**「具体的にどんなデータを検索して、どこ（LINEなど）に出したいか」**教えていただければ、より実戦的なコード構成案を作ります。