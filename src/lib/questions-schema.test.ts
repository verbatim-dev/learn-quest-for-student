import assert from "node:assert/strict";
import { test } from "node:test";
import { GeneratedQuestionsSchema, QuizRequestSchema } from "./questions-schema";

const validQuizRequest = {
  name: "Sam",
  grade: "Grade 5",
  subject: "Science",
  topic: "Plants",
};

const validQuestion = {
  level: 1,
  difficulty: "easy",
  question: "What do plants need to grow?",
  options: ["Light", "Plastic", "Glass", "Metal"],
  answerIndex: 0,
  explanation: "Plants use light to make food.",
};

test("quiz requests accept 50 questions and reject more than 50", () => {
  assert.equal(QuizRequestSchema.safeParse({ ...validQuizRequest, count: 50 }).success, true);
  assert.equal(QuizRequestSchema.safeParse({ ...validQuizRequest, count: 51 }).success, false);
});

test("quiz requests reject missing required student and topic fields", () => {
  assert.equal(QuizRequestSchema.safeParse({ ...validQuizRequest, topic: " " }).success, false);
});

test("generated questions require exactly four answer options", () => {
  assert.equal(GeneratedQuestionsSchema.safeParse({ questions: [validQuestion] }).success, true);
  assert.equal(
    GeneratedQuestionsSchema.safeParse({
      questions: [{ ...validQuestion, options: validQuestion.options.slice(0, 3) }],
    }).success,
    false,
  );
});

test("generated correct-answer indexes must point to one of four options", () => {
  assert.equal(
    GeneratedQuestionsSchema.safeParse({ questions: [{ ...validQuestion, answerIndex: 4 }] }).success,
    false,
  );
});