import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { callGateway } from "./ai-gateway.server";

const Input = z.object({
  name: z.string().min(1),
  grade: z.string().min(1),
  subject: z.string().min(1),
  topic: z.string().min(1),
  exam: z.string().optional().default(""),
  random: z.boolean().optional().default(false),
});

export type Question = {
  level: number;
  difficulty: "easy" | "medium" | "hard" | "expert" | "master";
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  funFact?: string;
};

const DIFFICULTIES = ["easy", "medium", "hard", "expert", "master"] as const;

export const generateQuestions = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => Input.parse(v))
  .handler(async ({ data }): Promise<Question[]> => {
    const topic = data.random ? "a surprise topic you choose" : data.topic;
    const prompt = `You are a playful, encouraging tutor building a 5-level learning game for a student named ${data.name}.

Student context:
- Grade / Level: ${data.grade}
- Subject: ${data.subject}
- Topic: ${topic}
- Target exam / goal: ${data.exam || "general learning"}

Generate EXACTLY 5 multiple-choice questions that TEACH the concept progressively. Difficulties in order: easy, medium, hard, expert, master. Each question must:
- Have 4 options
- Have exactly one correct answer
- Include a clear, friendly step-by-step explanation
- Include a short fun fact or memory tip

Return ONLY valid JSON matching this shape (no markdown fences):
{"questions":[{"level":1,"difficulty":"easy","question":"...","options":["a","b","c","d"],"answerIndex":0,"explanation":"...","funFact":"..."}]}`;

    const result = await callGateway({
      model: "google/gemini-3-flash-preview",
      messages: [
        { role: "system", content: "You output only strict JSON. No prose, no markdown." },
        { role: "user", content: prompt },
      ],
      response_format: { type: "json_object" },
    });

    const content: string = result.choices?.[0]?.message?.content ?? "{}";
    let parsed: { questions: Question[] };
    try {
      parsed = JSON.parse(content);
    } catch {
      const m = content.match(/\{[\s\S]*\}/);
      parsed = m ? JSON.parse(m[0]) : { questions: [] };
    }
    const qs = (parsed.questions || []).slice(0, 5).map((q, i) => ({
      ...q,
      level: i + 1,
      difficulty: DIFFICULTIES[i] ?? "easy",
      options: q.options?.slice(0, 4) ?? [],
      answerIndex: Math.max(0, Math.min(3, q.answerIndex ?? 0)),
    }));
    if (qs.length < 5) throw new Error("AI returned fewer than 5 questions. Please retry.");
    return qs;
  });
