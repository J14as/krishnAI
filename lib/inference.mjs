import { ToolLoopAgent, tool, isStepCount } from "ai";
import { groq } from "@ai-sdk/groq";
import { z } from "zod";
import { text } from "node:stream/consumers";
import verses from "../config/verses.json" with { type: "json" };

const { models, messages, instructions } = JSON.parse(
  await text(process.stdin),
);
const emit = (data) => process.stdout.write(JSON.stringify(data) + "\n");
const tools = {
  findVerses: tool({
    description:
      "Search Sanskrit excerpts and English commentary using English topic keywords.",
    inputSchema: z.object({
      keywords: z.array(z.string().max(60)).min(1).max(8),
    }),
    execute: async ({ keywords }) =>
      verses
        .map((verse) => ({
          verse,
          score: keywords.filter((k) =>
            Object.values(verse)
              .join(" ")
              .toLowerCase()
              .includes(k.toLowerCase()),
          ).length,
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map((item) => item.verse),
  }),
  dailyReading: tool({
    description:
      "Look up today’s Sanskrit reading, meaning and practical example.",
    inputSchema: z.object({}),
    execute: async () =>
      verses[(Math.floor(Date.now() / 86400000) + 2440588) % verses.length],
  }),
};
let started = false;
for (const id of models) {
  const direct = id === "groq";
  if (direct && !process.env.GROQ_API_KEY) continue;
  try {
    const model = direct
      ? groq(process.env.GROQ_MODEL || "openai/gpt-oss-20b")
      : id;
    const agent = new ToolLoopAgent({
      model,
      instructions,
      tools,
      stopWhen: isStepCount(4),
      maxRetries: 0,
      maxOutputTokens: 2400,
      onError: ({ error }) =>
        console.error(
          "Provider error:",
          id,
          error?.name,
          error?.statusCode ?? error?.cause?.code ?? "",
        ),
    });
    const result = await agent.stream({
      messages,
      abortSignal: AbortSignal.timeout(30000),
    });
    for await (const chunk of result.textStream) {
      if (!chunk) continue;
      started = true;
      emit({ text: chunk });
    }
    if (started && (await result.finishReason) === "stop") {
      emit({ complete: direct ? `groq/${model.modelId}` : id });
      break;
    }
  } catch (error) {
    console.error(
      "Inference unavailable:",
      id,
      error.name,
      error.statusCode ?? "",
    );
  }
  if (started) break;
}
