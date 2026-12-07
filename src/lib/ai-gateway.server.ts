import { GatewayError, streamChatCompletion } from "@lovable.dev/ai-gateway";

// Server-only helper for LearnQuest's generate-quest flow.
export async function generateQuizText(prompt: string): Promise<string> {
  try {
    const stream = await streamChatCompletion({
      model: "google/gemini-3-flash-preview",
      messages: [
        { role: "system", content: "You output only strict JSON. No prose, no markdown." },
        { role: "user", content: prompt },
      ],
      response_format: { type: "json_object" },
    });

    let content = "";
    for await (const event of stream) {
      if (!("choices" in event)) continue;
      for (const choice of event.choices) {
        if (typeof choice.delta.content === "string") content += choice.delta.content;
      }
    }

    return content;
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error("[LearnQuest] Quiz AI request failed", {
        code: error.code,
        httpStatus: error.httpStatus,
        requestId: error.ids?.requestId,
      });
    } else {
      console.error("[LearnQuest] Quiz AI request failed unexpectedly.");
    }

    throw new Error("Quiz generation is temporarily unavailable. Please try again.");
  }
}
