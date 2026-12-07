import { z } from "zod";

export const DIFFICULTY_TIERS = ["chill", "balanced", "challenging", "expert"] as const;

export const QuizRequestSchema = z.object({
  name: z.string().trim().min(1).max(80),
  grade: z.string().trim().min(1).max(40),
  subject: z.string().trim().min(1).max(100),
  topic: z.string().trim().min(1).max(220),
  exam: z.string().trim().max(120).optional().default(""),
  random: z.boolean().optional().default(false),
  count: z.number().int().min(3).max(50).optional().default(5),
  tier: z.enum(DIFFICULTY_TIERS).optional().default("balanced"),
  language: z.string().trim().min(1).max(50).optional().default("English"),
  mode: z.string().trim().max(1000).optional().default(""),
  syllabus: z.enum(["topic", "full"]).optional().default("topic"),
  forbidQuestions: z.array(z.string().max(500)).max(200).optional().default([]),
  curiosity: z.boolean().optional().default(false),
  paper: z.boolean().optional().default(false),
});

export const GeneratedQuestionSchema = z.object({
  level: z.number().int().min(1).max(50),
  difficulty: z.enum(["easy", "medium", "hard", "expert", "master"]),
  question: z.string().trim().min(1).max(3000),
  options: z.array(z.string().trim().min(1).max(800)).length(4),
  answerIndex: z.number().int().min(0).max(3),
  explanation: z.string().trim().min(1).max(4000),
  funFact: z.string().max(1000).optional(),
  steps: z.array(z.string().trim().min(1).max(600)).max(6).optional(),
  examples: z.array(z.string().trim().min(1).max(800)).max(4).optional(),
  misconception: z.string().max(1000).optional(),
});

export const GeneratedQuestionsSchema = z.object({
  questions: z.array(GeneratedQuestionSchema).max(50),
});

export type DifficultyTier = (typeof DIFFICULTY_TIERS)[number];
export type GeneratedQuestion = z.infer<typeof GeneratedQuestionSchema>;