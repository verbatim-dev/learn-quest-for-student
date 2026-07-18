import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { callGateway } from "./ai-gateway.server";

const TIERS = ["chill", "balanced", "challenging", "expert"] as const;

const Input = z.object({
  name: z.string().min(1),
  grade: z.string().min(1),
  subject: z.string().min(1),
  topic: z.string().min(1),
  exam: z.string().optional().default(""),
  random: z.boolean().optional().default(false),
  count: z.number().int().min(3).max(10).optional().default(5),
  tier: z.enum(TIERS).optional().default("balanced"),
  language: z.string().optional().default("English"),
  mode: z.string().optional().default(""),
});

export type DifficultyTier = (typeof TIERS)[number];

export type Question = {
  level: number;
  difficulty: "easy" | "medium" | "hard" | "expert" | "master";
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  funFact?: string;
};

const LADDERS: Record<DifficultyTier, Question["difficulty"][]> = {
  chill:       ["easy", "easy", "medium", "medium", "medium", "hard", "hard", "hard", "hard", "expert"],
  balanced:    ["easy", "medium", "medium", "hard", "hard", "expert", "expert", "master", "master", "master"],
  challenging: ["medium", "medium", "hard", "hard", "expert", "expert", "master", "master", "master", "master"],
  expert:      ["hard", "hard", "expert", "expert", "master", "master", "master", "master", "master", "master"],
};

export const generateQuestions = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => Input.parse(v))
  .handler(async ({ data }): Promise<Question[]> => {
    const topic = data.random ? "a surprise topic you choose that fits the grade and subject" : data.topic;
    const ladder = LADDERS[data.tier].slice(0, data.count);
    const modeLine = data.mode ? `- Special mode: ${data.mode}` : "";
    const prompt = `You are a patient, encouraging tutor building a ${data.count}-question learning game for a student named ${data.name}.

Student context:
- Grade / Level: ${data.grade}
- Subject: ${data.subject}
- Topic: ${topic}
- Target exam / goal: ${data.exam || "general learning"}
- Overall difficulty tier: ${data.tier}
- Output language: ${data.language} (write EVERY question, option, explanation and fun fact in ${data.language})
${modeLine}

Generate EXACTLY ${data.count} multiple-choice questions that TEACH the concept progressively. Difficulty per question in order: ${ladder.join(", ")}. Each question must:
- Have 4 options
- Have exactly one correct answer
- Include a clear, friendly step-by-step explanation of WHY the correct answer is right and why the common wrong answers are tempting but wrong
- Include a short fun fact or memory tip

Return ONLY valid JSON (no markdown fences):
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
    const qs = (parsed.questions || []).slice(0, data.count).map((q, i) => ({
      ...q,
      level: i + 1,
      difficulty: ladder[i] ?? "easy",
      options: q.options?.slice(0, 4) ?? [],
      answerIndex: Math.max(0, Math.min(3, q.answerIndex ?? 0)),
    }));
    if (qs.length < data.count) throw new Error("AI returned fewer questions than requested. Please retry.");
    return qs;
  });
