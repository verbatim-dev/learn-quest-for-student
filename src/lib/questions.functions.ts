import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { callGateway } from "./ai-gateway.server";
import { getExamBank, getExamUnits } from "./syllabus-banks";

const TIERS = ["chill", "balanced", "challenging", "expert"] as const;

const Input = z.object({
  name: z.string().min(1),
  grade: z.string().min(1),
  subject: z.string().min(1),
  topic: z.string().min(1),
  exam: z.string().optional().default(""),
  random: z.boolean().optional().default(false),
  count: z.number().int().min(3).max(50).optional().default(5),
  tier: z.enum(TIERS).optional().default("balanced"),
  language: z.string().optional().default("English"),
  mode: z.string().optional().default(""),
  syllabus: z.enum(["topic", "full"]).optional().default("topic"),
  forbidQuestions: z.array(z.string()).optional().default([]),
  curiosity: z.boolean().optional().default(false),
  /** Full exam-length practice paper mode (timed, real paper pattern). */
  paper: z.boolean().optional().default(false),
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
  /** "Explain like a teacher" — ordered reasoning steps. */
  steps?: string[];
  /** Everyday analogies / related examples that reinforce the idea. */
  examples?: string[];
  /** The common misconception behind the tempting wrong answers. */
  misconception?: string;
};

const BASE_LADDERS: Record<DifficultyTier, Question["difficulty"][]> = {
  chill:       ["easy", "easy", "medium", "medium", "hard"],
  balanced:    ["easy", "medium", "hard", "expert", "master"],
  challenging: ["medium", "hard", "expert", "master", "master"],
  expert:      ["hard", "expert", "master", "master", "master"],
};

// Expand base 5-step ladder to N items, stretching evenly.
function buildLadder(tier: DifficultyTier, count: number, examBoost: boolean): Question["difficulty"][] {
  const base = examBoost
    ? (["hard", "expert", "master", "master", "master"] as Question["difficulty"][])
    : BASE_LADDERS[tier];
  const out: Question["difficulty"][] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1);
    const idx = Math.min(base.length - 1, Math.floor(t * base.length));
    out.push(base[idx]);
  }
  return out;
}

export const generateQuestions = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => Input.parse(v))
  .handler(async ({ data }): Promise<Question[]> => {
    const topic = data.random ? "a surprise topic you choose that fits the grade and subject" : data.topic;
    const examSet = !!data.exam;
    const ladder = buildLadder(data.tier, data.count, examSet);
    const modeLine = data.mode ? `- Special mode: ${data.mode}` : "";
    const syllabusLine = data.syllabus === "full"
      ? `- Coverage: FULL SYLLABUS for the selected subject at grade "${data.grade}". Sweep across the whole syllabus (multiple sub-topics), don't drill one topic.`
      : `- Coverage: focused on the topic "${topic}".`;

    const examLine = examSet
      ? `- Target exam: ${data.exam}. CRITICAL RULES:
    * Every question MUST fall inside the OFFICIAL SYLLABUS of ${data.exam}. Do NOT use out-of-syllabus material.
    * Match the STYLE, DEPTH and TOUGHNESS of real ${data.exam} questions.
    * Overall difficulty is HIGH — even "easy" here is exam-tier hard. Use multi-step reasoning, tricky distractors, application not recall.
    * If the subject "${data.subject}" is NOT part of ${data.exam}'s syllabus, pick the closest in-syllabus subject and note it briefly in the first explanation.`
      : `- Target exam: general learning.`;

    // Real syllabus bank: exact unit list + paper pattern for the chosen exam.
    const bank = examSet ? getExamBank(data.exam) : null;
    const unitInfo = examSet ? getExamUnits(data.exam, data.subject) : null;
    const bankLine = bank && unitInfo
      ? `\nREAL SYLLABUS BANK for ${bank.label} — ${unitInfo.subject}. Draw EVERY question from these official units, and name the unit at the start of each explanation:
${unitInfo.units.map((u, i) => `  ${i + 1}. ${u}`).join("\n")}
Paper pattern to imitate: ${bank.paper.questions} questions in ${bank.paper.durationMin} minutes — ${bank.paper.sections.map(s => `${s.name} (${s.questions}Q${s.marksPerQ ? `, ${s.marksPerQ} marks each` : ""})`).join("; ")}.${bank.paper.marking ? `\nMarking scheme: ${bank.paper.marking}` : ""}${bank.notes ? `\nExaminer notes: ${bank.notes}` : ""}`
      : "";

    const paperLine = data.paper && bank
      ? `\nPRACTICE PAPER MODE: build this like a real ${bank.label} paper sitting, not a tutorial. Spread questions across the units above in roughly the official section weightage, mix straightforward and killer questions the way the real paper does, and keep every stem self-contained and exam-worded.`
      : "";

    const forbidLine = data.forbidQuestions.length > 0
      ? `\nFORBIDDEN — do NOT repeat, paraphrase, or reuse any of these previously-seen question stems (write completely fresh questions):\n${data.forbidQuestions.slice(-80).map((q, i) => `  ${i + 1}. ${q.slice(0, 160)}`).join("\n")}`
      : "";

    const curiosityLine = data.curiosity
      ? `\nCURIOSITY QUEST MODE (very important):
    * Ask only surprising, everyday "why does that happen?" questions about things the student has actually noticed in real life.
    * Style examples: "Why does a shirt look darker when it gets wet?", "Why does bending coloured plastic turn the bend white, but cutting it doesn't?", "Why does the moon follow you when you walk?", "Why does hot water sometimes freeze faster?"
    * Each question must have a real scientific/logical answer that is genuinely counter-intuitive and fun to learn.
    * Ignore textbook phrasing — no formula drills, no definitions. Curiosity first.
    * You may roam across science, everyday physics, biology, materials, psychology and nature, staying understandable at grade "${data.grade}".`
      : "";

    const prompt = `You are a patient, encouraging tutor building a ${data.count}-question learning game for a student named ${data.name}.

Student context:
- Grade / Level: ${data.grade}
- Subject: ${data.subject}
${syllabusLine}
- Topic seed: ${topic}
${examLine}
- Overall difficulty tier: ${data.tier}${examSet ? " (auto-boosted for exam)" : ""}
- Output language: ${data.language} (write EVERY question, option, explanation, step, example and fun fact in ${data.language})
${modeLine}${bankLine}${paperLine}${curiosityLine}${forbidLine}

Generate EXACTLY ${data.count} multiple-choice questions that TEACH the concept progressively. Difficulty per question in order: ${ladder.join(", ")}. Each question must:
- Have 4 options, exactly one correct
- Be UNIQUE — no duplicates or near-duplicates within this set
- Never refer to options by letter or position (no "option A", "the first choice") — always name the option's content, because options get shuffled
- Include a clear, friendly explanation of WHY the correct answer is right and why tempting wrong ones are wrong
- Include "steps": 3 to 5 short numbered-style reasoning steps, written the way a great teacher works through it on a board (each step one sentence, building on the previous)
- Include "examples": 2 related everyday examples or analogies that make the idea stick
- Include "misconception": one sentence naming the wrong idea that makes students pick a distractor, and correcting it
- Include a short fun fact or memory tip

Return ONLY valid JSON (no markdown fences):
{"questions":[{"level":1,"difficulty":"easy","question":"...","options":["a","b","c","d"],"answerIndex":0,"explanation":"...","steps":["...","...","..."],"examples":["...","..."],"misconception":"...","funFact":"..."}]}`;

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
    // De-dupe by question stem within the response.
    const seen = new Set<string>();
    const cleaned: Question[] = [];
    for (const q of parsed.questions || []) {
      const key = (q.question || "").trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      cleaned.push(q);
      if (cleaned.length >= data.count) break;
    }
    const qs = cleaned.map((q, i) => {
      // Models tend to put the correct option first — shuffle so the key isn't all "A".
      const opts = (q.options ?? []).slice(0, 4);
      const correct = Math.max(0, Math.min(opts.length - 1, q.answerIndex ?? 0));
      const order = opts.map((_, k) => k);
      for (let k = order.length - 1; k > 0; k--) {
        const j = Math.floor(Math.random() * (k + 1));
        [order[k], order[j]] = [order[j], order[k]];
      }
      const shuffled = order.map(k => opts[k]);
      const newAnswer = Math.max(0, order.indexOf(correct));
      return {
        ...q,
        level: i + 1,
        difficulty: ladder[i] ?? "easy",
        options: shuffled,
        answerIndex: newAnswer,
        steps: Array.isArray(q.steps) ? q.steps.filter(Boolean).slice(0, 6) : undefined,
        examples: Array.isArray(q.examples) ? q.examples.filter(Boolean).slice(0, 4) : undefined,
      };
    });
    if (qs.length < data.count) throw new Error(`AI returned only ${qs.length}/${data.count} unique questions. Please retry.`);
    return qs;
  });
