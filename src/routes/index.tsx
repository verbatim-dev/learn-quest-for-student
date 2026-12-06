import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast, Toaster } from "sonner";
import { useWebMCP } from "use-webmcp-tool";
import jsPDF from "jspdf";
import { generateQuestions, type DifficultyTier, type Question } from "@/lib/questions.functions";
import { getExamBank, paperPlan, type ExamBlueprint } from "@/lib/syllabus-banks";
import { runWebMCPTool } from "@/lib/webmcp-telemetry";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  component: LearnQuest,
});

type Stage = "setup" | "playing" | "results";
type Syllabus = "topic" | "full";

const SUBJECTS = [
  "Math", "Science", "Physics", "Chemistry", "Biology",
  "English", "Hindi", "History", "Geography", "Sociology", "Coding",
  "Arts", "Music", "Finance", "Economics", "Business", "Psychology",
  "Philosophy", "Literature", "Computer Science", "Sports", "General Knowledge",
];
const GRADES = [
  "Grade 1", "Grade 2", "Grade 3", "Grade 4", "Grade 5", "Grade 6",
  "Grade 7", "Grade 8", "Grade 9", "Grade 10", "Grade 11", "Grade 12",
  "College", "Adult Learner",
];
const EXAMS = [
  "None",
  // India
  "JEE", "NEET", "UPSC", "CAT", "GATE", "NET-JRF", "TET", "CLAT", "Olympiad",
  "NDA", "CDS", "SSC CGL", "SSC CHSL", "IBPS PO", "SBI PO", "RRB NTPC",
  "CA Foundation", "CS Executive", "NIFT", "NID", "CUET", "BITSAT", "VITEEE",
  "AIIMS Nursing", "JAM", "XAT", "MAT", "AFCAT",
  // International
  "SAT", "ACT", "GRE", "GMAT", "LSAT", "MCAT", "IELTS", "TOEFL",
  "A-Levels", "IB Diploma", "AP Exams",
  "Gaokao (China)", "Suneung / CSAT (Korea)", "EJU (Japan)", "JEE-equivalent: Konkurs (Iran)",
  "Abitur (Germany)", "Baccalauréat (France)", "ENEM (Brazil)", "UTME / JAMB (Nigeria)",
  "NAPLAN (Australia)", "MCAT Canada / CASPer", "TOPIK", "HSK", "JLPT", "DELF", "Goethe-Zertifikat",
];
type ThemeMode = "light" | "dark" | "amoled";
const THEME_KEY = "learnquest:theme:v1";
const THEMES: { id: ThemeMode; label: string; icon: string }[] = [
  { id: "light",  label: "Light",  icon: "☀️" },
  { id: "dark",   label: "Dark",   icon: "🌙" },
  { id: "amoled", label: "AMOLED", icon: "⬛" },
];

const LANGUAGES = ["English", "Hindi", "Spanish", "French", "German", "Portuguese", "Mandarin", "Arabic", "Japanese", "Bengali", "Tamil"];
const TIERS: { id: DifficultyTier; label: string; hint: string }[] = [
  { id: "chill",       label: "Chill",       hint: "Warm-up pace" },
  { id: "balanced",    label: "Balanced",    hint: "Recommended" },
  { id: "challenging", label: "Challenging", hint: "Push yourself" },
  { id: "expert",      label: "Expert",      hint: "No mercy" },
];

const CHARACTERS: { id: string; emoji: string; name: string }[] = [
  { id: "fox",     emoji: "🦊", name: "Foxy"   },
  { id: "panda",   emoji: "🐼", name: "Pip"    },
  { id: "frog",    emoji: "🐸", name: "Ribbit" },
  { id: "cat",     emoji: "🐱", name: "Mochi"  },
  { id: "owl",     emoji: "🦉", name: "Hoot"   },
  { id: "bunny",   emoji: "🐰", name: "Bloom"  },
  { id: "dragon",  emoji: "🐲", name: "Ember"  },
  { id: "penguin", emoji: "🐧", name: "Waddle" },
];

const WHEEL_SLICES: { label: string; subject: string; topicHint: string; mode?: string; color: string; emoji: string }[] = [
  { label: "Science",       subject: "Science",           topicHint: "surprise",                                   color: "#a7d8ff", emoji: "🔬" },
  { label: "Sports",        subject: "Sports",            topicHint: "surprise",                                   color: "#b6e3c6", emoji: "⚽" },
  { label: "Art",           subject: "Arts",              topicHint: "surprise",                                   color: "#f5c9d6", emoji: "🎨" },
  { label: "Geography",     subject: "Geography",         topicHint: "surprise",                                   color: "#ffe1a8", emoji: "🌍" },
  { label: "History",       subject: "History",           topicHint: "surprise",                                   color: "#d6c6f0", emoji: "🏛️" },
  { label: "Entertainment", subject: "General Knowledge", topicHint: "Indian cinema (Bollywood) and Hollywood cinema", mode: "Fun trivia across Indian cinema (Bollywood) and Hollywood cinema — actors, films, songs, directors.", color: "#f0b4b4", emoji: "🎬" },
];

const DIFF_META: Record<string, { label: string; icon: string }> = {
  easy:   { label: "Warm-up",  icon: "○" },
  medium: { label: "Steady",   icon: "◔" },
  hard:   { label: "Tricky",   icon: "◐" },
  expert: { label: "Expert",   icon: "◕" },
  master: { label: "Master",   icon: "●" },
};

const SAVE_KEY    = "learnquest:v3";
const HISTORY_KEY = "learnquest:history:v2";
const REVIEW_KEY  = "learnquest:review:v1";
const SEEN_KEY    = "learnquest:seen:v1";
const CHAR_KEY    = "learnquest:char:v1";
const CLASS_KEY   = "learnquest:class:v1";
const PACK_KEY    = "learnquest:packs:v1";

type SavedState = {
  stage: Stage; name: string; grade: string; subject: string; topic: string;
  exam: string; count: number; tier: DifficultyTier; language: string;
  syllabus: Syllabus; character: string;
  questions: Question[]; current: number; picks: (number | null)[];
  locked: number | null; score: number; streak: number;
};

type HistoryEntry = {
  at: number; name: string; subject: string; topic: string; tier: DifficultyTier;
  correct: number; total: number; score: number; language: string; classCode?: string;
  /** Played while offline — waiting to sync. */
  pending?: boolean;
};

/** Offline pack: a downloaded quest kept on-device so play works with no internet. */
type OfflinePack = {
  id: string; at: number; subject: string; topic: string;
  grade: string; language: string; tier: DifficultyTier;
  questions: Question[];
};

/** Metadata for a timed practice paper sitting. */
type PaperMeta = {
  exam: string; label: string; durationMin: number; questions: number;
  marking?: string; sections: { name: string; questions: number; marksPerQ?: number }[];
};

type ReviewItem = {
  q: Question; subject: string; topic: string;
  dueAt: number; interval: number; addedAt: number;
  attempts: number; hits: number;
};

function safeLoad<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; }
  catch { return fallback; }
}
function safeSave(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* quota */ }
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEBMCP_EMPTY_SCHEMA = { type: "object", properties: {}, additionalProperties: false } as const;

function autoAdjustTier(current: DifficultyTier, pct: number): DifficultyTier {
  const order: DifficultyTier[] = ["chill", "balanced", "challenging", "expert"];
  const idx = order.indexOf(current);
  if (pct >= 85 && idx < order.length - 1) return order[idx + 1];
  if (pct <= 40 && idx > 0) return order[idx - 1];
  return current;
}

function LearnQuest() {
  const [stage, setStage] = useState<Stage>("setup");
  const [name, setName] = useState("");
  const [grade, setGrade] = useState(GRADES[4]);
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [topic, setTopic] = useState("");
  const [exam, setExam] = useState(EXAMS[0]);
  const [count, setCount] = useState(5);
  const [tier, setTier] = useState<DifficultyTier>("balanced");
  const [language, setLanguage] = useState("English");
  const [syllabus, setSyllabus] = useState<Syllabus>("topic");
  const [character, setCharacter] = useState("fox");
  const [loading, setLoading] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>("dark");

  // Practice paper mode (timed, real exam pattern)
  const [paperMeta, setPaperMeta] = useState<PaperMeta | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);

  // Theme: load once, then keep <html> class + storage in sync.
  useEffect(() => {
    const saved = safeLoad<ThemeMode>(THEME_KEY, "dark");
    setTheme(saved);
  }, []);
  useEffect(() => {
    if (typeof document === "undefined") return;
    const el = document.documentElement;
    el.classList.remove("theme-light", "theme-dark", "theme-amoled");
    el.classList.add(`theme-${theme}`);
    el.classList.toggle("dark", theme !== "light");
    safeSave(THEME_KEY, theme);
  }, [theme]);


  const [questions, setQuestions] = useState<Question[]>([]);
  const [current, setCurrent] = useState(0);
  const [picks, setPicks] = useState<(number | null)[]>([]);
  const [locked, setLocked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [isReview, setIsReview] = useState(false);

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [reviewDeck, setReviewDeck] = useState<ReviewItem[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [classCode, setClassCode] = useState<string>("");
  const [teacherView, setTeacherView] = useState(false);
  const [online, setOnline] = useState(true);
  const [packs, setPacks] = useState<OfflinePack[]>([]);
  const [downloading, setDownloading] = useState(false);

  const gen = useServerFn(generateQuestions);

  // Online/offline awareness
  useEffect(() => {
    if (typeof window === "undefined") return;
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);


  // Practice-paper countdown: auto-submits when the clock runs out.
  useEffect(() => {
    if (deadline === null || stage !== "playing") { setTimeLeft(0); return; }
    const tick = () => {
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setTimeLeft(left);
      if (left === 0) {
        toast("Time's up — paper submitted.", { description: "Your answer key and solutions are below." });
        finishQuest(picks);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [deadline, stage, picks]);

  useEffect(() => {
    const saved = safeLoad<SavedState | null>(SAVE_KEY, null);
    if (saved) {
      if (saved.name) setName(saved.name);
      if (saved.grade && GRADES.includes(saved.grade)) setGrade(saved.grade);
      if (saved.subject) setSubject(saved.subject);
      if (saved.topic) setTopic(saved.topic);
      if (saved.exam) setExam(saved.exam);
      if (saved.count) setCount(saved.count);
      if (saved.tier) setTier(saved.tier);
      if (saved.language) setLanguage(saved.language);
      if (saved.syllabus) setSyllabus(saved.syllabus);
      if (saved.character) setCharacter(saved.character);
      if (saved.stage === "playing" && saved.questions?.length) setResumeAvailable(true);
    }
    setHistory(safeLoad<HistoryEntry[]>(HISTORY_KEY, []));
    setReviewDeck(safeLoad<ReviewItem[]>(REVIEW_KEY, []));
    setSeen(safeLoad<string[]>(SEEN_KEY, []));
    setPacks(safeLoad<OfflinePack[]>(PACK_KEY, []));
    const savedChar = safeLoad<string>(CHAR_KEY, "");
    if (savedChar) setCharacter(savedChar);
    // Class code via URL hash: #class=ABC12
    if (typeof window !== "undefined") {
      const m = window.location.hash.match(/class=([A-Za-z0-9-]+)/);
      if (m) { setClassCode(m[1]); setTeacherView(true); }
      else {
        const c = safeLoad<string>(CLASS_KEY, "");
        if (c) setClassCode(c);
      }
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const s: SavedState = { stage, name, grade, subject, topic, exam, count, tier, language, syllabus, character, questions, current, picks, locked, score, streak };
    safeSave(SAVE_KEY, s);
  }, [hydrated, stage, name, grade, subject, topic, exam, count, tier, language, syllabus, character, questions, current, picks, locked, score, streak]);

  useEffect(() => { if (hydrated) safeSave(CHAR_KEY, character); }, [hydrated, character]);

  // When the connection returns, flush anything recorded offline.
  useEffect(() => {
    if (!hydrated || !online) return;
    const pendingCount = history.filter(h => h.pending).length;
    if (pendingCount === 0) return;
    const synced = history.map(h => (h.pending ? { ...h, pending: false } : h));
    setHistory(synced);
    safeSave(HISTORY_KEY, synced);
    toast.success(`Back online — synced ${pendingCount} offline session${pendingCount === 1 ? "" : "s"}.`);
  }, [hydrated, online, history]);

  function cachePack(qs: Question[], subjectUsed: string, topicUsed: string) {
    const pack: OfflinePack = {
      id: `${Date.now()}`, at: Date.now(), subject: subjectUsed,
      topic: topicUsed || "Surprise", grade, language, tier, questions: qs,
    };
    const next = [pack, ...packs].slice(0, 12);
    setPacks(next);
    safeSave(PACK_KEY, next);
  }

  function playOfflinePack(pack: OfflinePack) {
    const qs = pack.questions.map((q, i) => ({ ...q, level: i + 1 }));
    setSubject(pack.subject);
    setTopic(pack.topic === "Surprise" ? "" : pack.topic);
    setQuestions(qs);
    setCurrent(0);
    setPicks(new Array(qs.length).fill(null));
    setLocked(null); setScore(0); setStreak(0);
    setIsReview(false);
    setStage("playing");
    setResumeAvailable(false);
    toast.success("Playing an offline pack — no internet needed.");
  }

  async function downloadPacks() {
    if (!online) { toast.error("You're offline — reconnect to download new packs."); return; }
    if (!name.trim()) { toast.error("Enter your name first."); return; }
    setDownloading(true);
    try {
      const qs = await gen({ data: {
        name: name.trim(), grade, subject,
        topic: syllabus === "full" ? "full syllabus sweep" : (topic.trim() || "surprise"),
        exam: exam === "None" ? "" : exam,
        random: !topic.trim(), count, tier, language, mode: "",
        syllabus, forbidQuestions: seen,
      }});
      cachePack(qs, subject, topic.trim());
      toast.success("Pack saved for offline play.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not download a pack.");
    } finally { setDownloading(false); }
  }

  async function startGame(opts: { random?: boolean; subjectOverride?: string; topicOverride?: string; mode?: string; curiosity?: boolean } = {}) {
    if (!name.trim()) { toast.error("Please enter your name to begin."); return; }
    const random = !!opts.random;
    const curiosity = !!opts.curiosity;
    const effectiveSubject = opts.subjectOverride ?? subject;
    const effectiveTopic = opts.topicOverride ?? topic;
    if (!random && !curiosity && syllabus === "topic" && !effectiveTopic.trim()) {
      toast.error("Type a topic, switch to Full Syllabus, or hit Random Play.");
      return;
    }
    if (!online) {
      const pack = packs.find(p => p.subject === effectiveSubject) ?? packs[0];
      if (pack) { playOfflinePack(pack); return; }
      toast.error("You're offline and have no saved packs. Reconnect once to download some.");
      return;
    }
    if (opts.subjectOverride) setSubject(opts.subjectOverride);
    if (opts.topicOverride !== undefined) setTopic(opts.topicOverride);
    setLoading(true);
    try {
      const qs = await gen({ data: {
        name: name.trim(), grade, subject: effectiveSubject,
        topic: curiosity
          ? "surprising everyday why-questions"
          : random ? "surprise" : (syllabus === "full" ? "full syllabus sweep" : effectiveTopic.trim()),
        exam: curiosity ? "" : (exam === "None" ? "" : exam),
        random: random || curiosity, count, tier, language,
        mode: opts.mode ?? "",
        curiosity,
        syllabus: (random || curiosity) ? "topic" : syllabus,
        forbidQuestions: seen,
      }});
      setQuestions(qs);
      setCurrent(0);
      setPicks(new Array(qs.length).fill(null));
      setLocked(null); setScore(0); setStreak(0);
      setIsReview(false);
      setPaperMeta(null); setDeadline(null);
      setStage("playing");
      setResumeAvailable(false);
      cachePack(qs, effectiveSubject, curiosity ? "Curiosity Quest" : effectiveTopic);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not build the quest. Try again.");
    } finally { setLoading(false); }
  }

  function startReviewSession() {
    if (!hydrated) throw new Error("Study progress is still loading; try again.");
    const now = Date.now();
    const due = reviewDeck.filter(r => r.dueAt <= now).slice(0, Math.max(3, Math.min(count, 20)));
    if (due.length < 3) throw new Error("Not enough due items yet — keep playing to build your review deck.");
    const qs: Question[] = due.map((r, i) => ({ ...r.q, level: i + 1 }));
    setQuestions(qs);
    setCurrent(0);
    setPicks(new Array(qs.length).fill(null));
    setLocked(null); setScore(0); setStreak(0);
    setIsReview(true);
    setStage("playing");
    return qs.length;
  }

  function startReview() {
    try {
      const sessionSize = startReviewSession();
      toast.success(`Review session — ${sessionSize} due card${sessionSize === 1 ? "" : "s"}.`);
    } catch (failure) {
      toast.error(failure instanceof Error ? failure.message : "Could not start a review session.");
    }
  }

  function resume() {
    const saved = safeLoad<SavedState | null>(SAVE_KEY, null);
    if (!saved) return;
    setQuestions(saved.questions);
    setCurrent(saved.current);
    setPicks(saved.picks ?? new Array(saved.questions.length).fill(null));
    setLocked(saved.locked ?? null);
    setScore(saved.score); setStreak(saved.streak);
    setStage("playing"); setResumeAvailable(false);
  }

  function pick(i: number) {
    if (locked !== null) return;
    setLocked(i);
    const q = questions[current];
    const right = i === q.answerIndex;
    if (right) { setScore(s => s + (current + 1) * 10); setStreak(s => s + 1); }
    else { setStreak(0); }
    setPicks(p => { const n = [...p]; n[current] = i; return n; });
  }

  function finalizeReviewDeck(finalPicks: (number | null)[]) {
    const now = Date.now();
    let deck = [...reviewDeck];
    if (isReview) {
      deck = deck.map(item => {
        const idx = questions.findIndex(q => q.question === item.q.question);
        if (idx < 0) return item;
        const right = finalPicks[idx] === item.q.answerIndex;
        const nextInterval = right ? Math.min(30, Math.max(1, item.interval * 2)) : 1;
        return {
          ...item, interval: nextInterval, dueAt: now + nextInterval * DAY_MS,
          attempts: item.attempts + 1, hits: item.hits + (right ? 1 : 0),
        };
      });
      deck = deck.filter(item => {
        const idx = questions.findIndex(q => q.question === item.q.question);
        if (idx < 0) return true;
        const right = finalPicks[idx] === item.q.answerIndex;
        return !(right && item.interval >= 21);
      });
    } else {
      const misses: ReviewItem[] = questions
        .map((q, i) => ({ q, i }))
        .filter(({ q, i }) => finalPicks[i] !== null && finalPicks[i] !== q.answerIndex)
        .map(({ q }) => ({
          q, subject, topic: topic || "Surprise",
          dueAt: now + DAY_MS, interval: 1, addedAt: now,
          attempts: 1, hits: 0,
        }));
      const existing = new Set(deck.map(d => d.q.question));
      for (const m of misses) if (!existing.has(m.q.question)) deck.unshift(m);
    }
    deck = deck.slice(0, 80);
    setReviewDeck(deck);
    safeSave(REVIEW_KEY, deck);
  }

  function finishQuest(finalPicks: (number | null)[]) {
    {
      const correct = questions.filter((q, i) => finalPicks[i] === q.answerIndex).length;
      const pct = Math.round((correct / questions.length) * 100);
      if (!isReview) {
        const entry: HistoryEntry = {
          at: Date.now(), name, subject, topic: topic || (syllabus === "full" ? "Full syllabus" : "Surprise"),
          tier, correct, total: questions.length, score, language,
          classCode: classCode || undefined,
          pending: !online,
        };
        const nextHistory = [entry, ...history].slice(0, 50);
        setHistory(nextHistory);
        safeSave(HISTORY_KEY, nextHistory);

        // Track seen question stems (dedup)
        const nextSeen = [...seen];
        for (const q of questions) {
          const stem = q.question.trim();
          if (stem && !nextSeen.includes(stem)) nextSeen.push(stem);
        }
        const trimmed = nextSeen.slice(-300);
        setSeen(trimmed);
        safeSave(SEEN_KEY, trimmed);

        const next = autoAdjustTier(tier, pct);
        if (next !== tier) {
          setTier(next);
          toast(`Difficulty auto-tuned → ${next}`, { description: `Based on ${pct}% accuracy.` });
        }
      }
      finalizeReviewDeck(finalPicks);
      setDeadline(null);
      setStage("results");
      return;
    }
  }

  function nextLevel() {
    if (current + 1 >= questions.length) { finishQuest(picks); return; }
    setCurrent(c => c + 1);
    setLocked(null);
  }

  // Practice paper: full exam-length paper on the real pattern, against the clock.
  async function startPaper() {
    if (!name.trim()) { toast.error("Please enter your name to begin."); return; }
    if (exam === "None") { toast.error("Pick an exam first — the paper follows its real pattern."); return; }
    if (!online) { toast.error("Practice papers need internet. Try an offline pack instead."); return; }
    const plan = paperPlan(exam);
    setLoading(true);
    try {
      const qs = await gen({ data: {
        name: name.trim(), grade, subject,
        topic: "full paper across the official syllabus",
        exam, random: false, count: plan.questions, tier: "expert",
        language, mode: "", syllabus: "full", paper: true, forbidQuestions: seen,
      }});
      const bank = plan.bank;
      setPaperMeta({
        exam, label: bank?.label ?? exam,
        durationMin: plan.durationMin, questions: qs.length,
        marking: bank?.paper.marking, sections: bank?.paper.sections ?? [],
      });
      setQuestions(qs);
      setCurrent(0);
      setPicks(new Array(qs.length).fill(null));
      setLocked(null); setScore(0); setStreak(0);
      setIsReview(false);
      setStage("playing");
      setResumeAvailable(false);
      setDeadline(Date.now() + plan.durationMin * 60 * 1000);
      toast.success(`Practice paper started — ${qs.length} questions in ${plan.durationMin} minutes.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not build the paper. Try again.");
    } finally { setLoading(false); }
  }

  function reset() {
    setStage("setup"); setQuestions([]); setCurrent(0); setPicks([]);
    setLocked(null); setScore(0); setStreak(0); setIsReview(false);
    setResumeAvailable(false); setPaperMeta(null); setDeadline(null);
  }

  useWebMCP({
    name: "get_study_overview",
    description: "Summarize this device's saved review cards and completed quest accuracy.",
    inputSchema: WEBMCP_EMPTY_SCHEMA,
    annotations: { readOnlyHint: true },
    enabled: hydrated,
    execute: (_args, { signal }) => runWebMCPTool("get_study_overview", () => {
      if (signal.aborted) throw new Error("This study overview request was cancelled.");
      if (!hydrated) throw new Error("Study progress is still loading; try again.");
      const now = Date.now();
      const due = reviewDeck.filter(item => item.dueAt <= now).length;
      const scheduled = reviewDeck.length - due;
      const answered = history.reduce((total, entry) => total + entry.total, 0);
      const correct = history.reduce((total, entry) => total + entry.correct, 0);
      const accuracy = answered > 0 ? `${Math.round((correct / answered) * 100)}% accuracy across ${answered} questions` : "accuracy not available yet";
      return `Study progress: ${history.length} completed quests; ${due} review cards due; ${scheduled} scheduled later; ${accuracy}.`;
    }),
  });

  useWebMCP({
    name: "start_quick_review",
    description: "Start a quick review session using the due cards saved on this device.",
    inputSchema: WEBMCP_EMPTY_SCHEMA,
    enabled: hydrated && stage === "setup" && !teacherView,
    execute: (_args, { signal }) => runWebMCPTool("start_quick_review", () => {
      if (signal.aborted) throw new Error("This review request was cancelled.");
      const sessionSize = startReviewSession();
      return `Started a quick review with ${sessionSize} due cards.`;
    }),
  });

  const char = CHARACTERS.find(c => c.id === character) ?? CHARACTERS[0];

  return (
    <div className="relative min-h-screen w-full overflow-hidden">
      <Toaster position="top-center" theme={theme === "light" ? "light" : "dark"} toastOptions={{ style: { background: "var(--popover)", border: "1px solid var(--glass-border)", backdropFilter: "blur(16px)", color: "var(--foreground)" } }} />
      <BackgroundBlobs />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col gap-8 px-5 py-8 sm:px-8">
        <Header char={char} theme={theme} setTheme={setTheme} />


        {teacherView && stage === "setup" && (
          <TeacherDashboard
            classCode={classCode}
            history={history}
            onExit={() => { setTeacherView(false); if (typeof window !== "undefined") window.location.hash = ""; }}
          />
        )}

        {stage === "setup" && !teacherView && (
          <>
            {resumeAvailable && <ResumeBanner onResume={resume} onDismiss={() => setResumeAvailable(false)} />}
            <SetupScreen
              name={name} setName={setName}
              grade={grade} setGrade={setGrade}
              subject={subject} setSubject={setSubject}
              topic={topic} setTopic={setTopic}
              exam={exam} setExam={setExam}
              count={count} setCount={setCount}
              tier={tier} setTier={setTier}
              language={language} setLanguage={setLanguage}
              syllabus={syllabus} setSyllabus={setSyllabus}
              character={character} setCharacter={setCharacter}
              char={char}
              loading={loading}
              onStart={() => startGame({ random: false })}
              onRandom={() => setWheelOpen(true)}
              onCuriosity={() => startGame({ curiosity: true })}
              onPaper={startPaper}
            />
            <OfflinePanel
              online={online}
              packs={packs}
              downloading={downloading}
              onDownload={downloadPacks}
              onPlay={playOfflinePack}
              onClear={() => { setPacks([]); safeSave(PACK_KEY, []); }}
              pendingCount={history.filter(h => h.pending).length}
            />
            <ReviewPanel deck={reviewDeck} onStart={startReview} onClear={() => { setReviewDeck([]); safeSave(REVIEW_KEY, []); }} />
            <MasteryHeatmap deck={reviewDeck} />
            <WeeklyPlanner deck={reviewDeck} onStart={startReview} />
            {history.length > 0 && (
              <>
                <Dashboard history={history} />
                <HistoryPanel history={history} onClear={() => { setHistory([]); safeSave(HISTORY_KEY, []); }} />
              </>
            )}
            <TeacherModePanel
              classCode={classCode}
              onSet={(c) => { setClassCode(c); safeSave(CLASS_KEY, c); }}
              onEnterView={() => setTeacherView(true)}
            />
          </>
        )}

        {wheelOpen && (
          <SpinWheelModal
            onClose={() => setWheelOpen(false)}
            onPicked={(slice) => {
              setWheelOpen(false);
              void startGame({ random: true, subjectOverride: slice.subject, topicOverride: slice.topicHint, mode: slice.mode });
            }}
          />
        )}

        {stage === "playing" && questions.length > 0 && (
          <PlayScreen
            name={name} char={char}
            questions={questions} current={current} locked={locked}
            score={score} streak={streak} picks={picks}
            onPick={pick} onNext={nextLevel} onQuit={reset}
            paperMeta={paperMeta} timeLeft={timeLeft}
            onSubmitPaper={() => finishQuest(picks)}
          />
        )}

        {stage === "results" && (
          <ResultsScreen
            name={name} char={char}
            subject={subject} topic={topic} tier={tier}
            questions={questions} picks={picks} score={score}
            reviewDeck={reviewDeck}
            paperMeta={paperMeta}
            onRestart={reset}
          />
        )}

        <ExtrasSection />
        <footer className="mt-auto pt-6 text-center text-xs text-white/50">
          Made with curiosity · Powered by playful AI
        </footer>
      </main>
    </div>
  );
}

function BackgroundBlobs() {
  return (
    <>
      <div className="liquid-blob animate-blob left-[-10%] top-[-10%] h-[420px] w-[420px]" />
      <div className="liquid-blob animate-blob right-[-8%] top-[30%] h-[500px] w-[500px]" style={{ background: "linear-gradient(135deg, oklch(0.85 0.04 200), oklch(0.78 0.02 230))", animationDelay: "-6s" }} />
      <div className="liquid-blob animate-blob bottom-[-15%] left-[30%] h-[520px] w-[520px]" style={{ background: "linear-gradient(135deg, oklch(0.9 0.03 210), oklch(0.82 0.02 240))", animationDelay: "-12s" }} />
    </>
  );
}

function Header({ char, theme, setTheme }: { char: typeof CHARACTERS[number]; theme: ThemeMode; setTheme: (t: ThemeMode) => void }) {
  return (
    <header className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="glass-strong flex h-12 w-12 items-center justify-center rounded-2xl text-2xl">{char.emoji}</div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            <span className="text-gradient">LearnQuest</span>
          </h1>
          <p className="text-xs text-white/60">Play. Learn. Level up.</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="glass flex items-center gap-1 rounded-full p-1">
          {THEMES.map(t => (
            <button
              key={t.id}
              onClick={() => setTheme(t.id)}
              aria-label={`${t.label} theme`}
              aria-pressed={theme === t.id}
              title={`${t.label} theme`}
              className={`rounded-full px-2.5 py-1.5 text-xs font-medium transition ${theme === t.id ? "bg-white/20 text-white" : "text-white/60 hover:text-white"}`}
            >
              <span className="mr-1">{t.icon}</span><span className="hidden sm:inline">{t.label}</span>
            </button>
          ))}
        </div>
        <span className="glass hidden rounded-full px-3 py-1.5 text-xs text-white/80 lg:inline">Progressive · AI-crafted · Saveable</span>
      </div>
    </header>
  );
}


function ResumeBanner({ onResume, onDismiss }: { onResume: () => void; onDismiss: () => void }) {
  return (
    <div className="glass-strong animate-pop flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <span className="text-2xl">💾</span>
        <div>
          <div className="font-semibold">You have a quest in progress</div>
          <div className="text-sm text-white/65">Pick up right where you left off.</div>
        </div>
      </div>
      <div className="flex gap-2">
        <button onClick={onDismiss} className="glass rounded-xl px-4 py-2 text-sm font-medium">Start fresh</button>
        <button onClick={onResume} className="rounded-xl bg-white/90 px-4 py-2 text-sm font-semibold text-neutral-900 transition hover:bg-white">Resume →</button>
      </div>
    </div>
  );
}

/* ─────────────────────────  SETUP  ───────────────────────── */

function SetupScreen(props: {
  name: string; setName: (v: string) => void;
  grade: string; setGrade: (v: string) => void;
  subject: string; setSubject: (v: string) => void;
  topic: string; setTopic: (v: string) => void;
  exam: string; setExam: (v: string) => void;
  count: number; setCount: (v: number) => void;
  tier: DifficultyTier; setTier: (v: DifficultyTier) => void;
  language: string; setLanguage: (v: string) => void;
  syllabus: Syllabus; setSyllabus: (v: Syllabus) => void;
  character: string; setCharacter: (v: string) => void;
  char: typeof CHARACTERS[number];
  loading: boolean;
  onStart: () => void; onRandom: () => void; onCuriosity: () => void;
  onPaper: () => void;
}) {
  const examSelected = props.exam !== "None";
  return (
    <section className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
      <div className="glass-strong animate-pop relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/5 blur-3xl" />
        <h2 className="text-3xl font-bold leading-tight sm:text-4xl">
          Hey there — ready to <span className="text-gradient">learn something new?</span>
        </h2>
        <p className="mt-3 max-w-lg text-white/70">
          Tell us a little about you and pick a concept. Our AI mentor builds a bite-size, saveable quest just for you.
        </p>

        <div className="mt-6 grid gap-4">
          <Field label="Your name">
            <input
              value={props.name}
              onChange={e => props.setName(e.target.value)}
              placeholder="e.g. Ada"
              className="glass w-full rounded-xl bg-transparent px-4 py-3 text-white placeholder-white/40 outline-none ring-primary/40 focus:ring-2"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Grade / Level">
              <Select value={props.grade} onChange={props.setGrade} options={GRADES} />
            </Field>
            <Field label="Subject">
              <Select value={props.subject} onChange={props.setSubject} options={SUBJECTS} />
            </Field>
          </div>

          <Field label="Topic or concept">
            <input
              value={props.topic}
              onChange={e => props.setTopic(e.target.value)}
              disabled={props.syllabus === "full"}
              placeholder={props.syllabus === "full" ? "Full syllabus mode — topic auto-picked" : "e.g. Photosynthesis, Fractions, French Revolution…"}
              className="glass w-full rounded-xl bg-transparent px-4 py-3 text-white placeholder-white/40 outline-none ring-primary/40 focus:ring-2 disabled:opacity-50"
            />
          </Field>

          <Field label="Coverage">
            <div className="glass grid grid-cols-2 gap-1 rounded-xl p-1">
              {([
                { id: "topic", label: "Topic focus" },
                { id: "full",  label: "Full syllabus" },
              ] as { id: Syllabus; label: string }[]).map(o => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => props.setSyllabus(o.id)}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-medium transition",
                    props.syllabus === o.id ? "bg-white/90 text-neutral-900" : "text-white/80 hover:bg-white/10",
                  )}
                >{o.label}</button>
              ))}
            </div>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Exam you're prepping for (optional)">
              <Select value={props.exam} onChange={props.setExam} options={EXAMS} />
            </Field>
            <Field label="Question language">
              <Select value={props.language} onChange={props.setLanguage} options={LANGUAGES} />
            </Field>
          </div>

          {examSelected && (
            <div className="glass rounded-xl px-4 py-3 text-sm text-white/80">
              ⚡ <span className="font-semibold">Exam mode on.</span> Difficulty is auto-boosted to exam-tier and every question is drawn from the real <span className="font-semibold">{props.exam}</span> syllabus bank below.
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Questions per quest: ${props.count}`}>
              <div className="glass flex items-center gap-3 rounded-xl px-4 py-3">
                <input
                  type="range" min={3} max={50} step={1}
                  value={props.count}
                  onChange={e => props.setCount(Number(e.target.value))}
                  className="w-full accent-white"
                />
              </div>
            </Field>
            <Field label="AI difficulty">
              <div className="glass grid grid-cols-2 gap-1 rounded-xl p-1">
                {TIERS.map(t => (
                  <button
                    key={t.id} type="button"
                    onClick={() => props.setTier(t.id)}
                    className={cn(
                      "rounded-lg px-2 py-2 text-sm font-medium transition",
                      props.tier === t.id ? "bg-white/90 text-neutral-900" : "text-white/80 hover:bg-white/10",
                    )}
                    title={t.hint}
                  >{t.label}</button>
                ))}
              </div>
            </Field>
          </div>

          <Field label="Pick your buddy">
            <div className="glass flex flex-wrap gap-2 rounded-xl p-2">
              {CHARACTERS.map(c => (
                <button
                  key={c.id} type="button"
                  onClick={() => props.setCharacter(c.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition",
                    props.character === c.id ? "bg-white/90 text-neutral-900" : "text-white/80 hover:bg-white/10",
                  )}
                  title={c.name}
                >
                  <span className="text-lg">{c.emoji}</span>
                  <span>{c.name}</span>
                </button>
              ))}
            </div>
          </Field>

          <div className="mt-2 flex flex-wrap gap-3">
            <button
              disabled={props.loading}
              onClick={props.onStart}
              className="group relative overflow-hidden rounded-2xl bg-white/95 px-6 py-3.5 font-bold text-neutral-900 shadow-[0_10px_30px_-14px_oklch(0_0_0/0.6)] transition hover:scale-[1.02] hover:bg-white active:scale-[0.98] disabled:opacity-60"
            >
              <span className="absolute inset-y-0 -left-1/3 w-1/3 skew-x-12 bg-white/60" style={{ animation: "shine 2.8s ease-in-out infinite" }} />
              {props.loading ? "Crafting your quest…" : "Start My Quest →"}
            </button>
            <button
              disabled={props.loading}
              onClick={props.onRandom}
              className="glass rounded-2xl px-6 py-3.5 font-semibold text-white transition hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
            >🎲 Random Play</button>
            <button
              disabled={props.loading}
              onClick={props.onCuriosity}
              className="glass rounded-2xl px-6 py-3.5 font-semibold text-white transition hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
              title="Only surprising real-life 'why does that happen?' questions"
            >💡 Curiosity Quest</button>
            {examSelected && (
              <button
                disabled={props.loading}
                onClick={props.onPaper}
                className="glass rounded-2xl px-6 py-3.5 font-semibold text-white transition hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
                title="Full exam-length paper, timed, with a printable answer key"
              >📝 Practice Paper</button>
            )}
            <Link
              to="/study-plan"
              className="glass rounded-2xl px-6 py-3.5 font-semibold text-white transition hover:scale-[1.02] active:scale-[0.98]"
              title="Turn your exam, target score and study hours into a daily schedule"
            >🗓️ Study Plan</Link>
          </div>

        </div>
      </div>

      <div className="flex flex-col gap-6">
        <MascotCard name={props.name} char={props.char} />
        {examSelected && <ExamBlueprintCard exam={props.exam} subject={props.subject} onPickUnit={props.setTopic} />}
        <QuickTips />
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold text-white/80">{label}</span>
      {children}
    </label>
  );
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <div className="glass rounded-xl">
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full appearance-none rounded-xl bg-transparent px-4 py-3 text-white outline-none ring-primary/40 focus:ring-2"
      >
        {options.map(o => <option key={o} value={o} className="bg-[oklch(0.25_0.012_240)] text-white">{o}</option>)}
      </select>
    </div>
  );
}

function MascotCard({ name, char }: { name: string; char: typeof CHARACTERS[number] }) {
  return (
    <div className="glass-strong animate-pop relative overflow-hidden rounded-3xl p-6 text-center">
      <div className="animate-floaty mx-auto flex h-32 w-32 items-center justify-center rounded-full bg-white/10 text-6xl backdrop-blur-md ring-1 ring-white/20">
        <span className="drop-shadow-lg">{char.emoji}</span>
      </div>
      <div className="pointer-events-none absolute left-6 top-6 text-2xl animate-sparkle">✦</div>
      <div className="pointer-events-none absolute right-8 top-10 text-xl animate-sparkle" style={{ animationDelay: "0.6s" }}>✧</div>
      <h3 className="mt-4 text-xl font-bold">Meet {char.name}, your buddy</h3>
      <p className="mt-1 text-sm text-white/70">
        {name ? `Great to meet you, ${name}. ` : ""}{char.name} will cheer you on through every level.
      </p>
    </div>
  );
}

function QuickTips() {
  const tips = [
    { icon: "◐", title: "Adaptive difficulty", body: "Pick a tier — the AI ladders questions from gentle to firm." },
    { icon: "◇", title: "Solutions after each",   body: "Every level ends with why-you-were-right or why-not." },
    { icon: "◈", title: "Auto-save",             body: "Close the tab, come back later — your quest resumes." },
  ];
  return (
    <div className="glass rounded-3xl p-5">
      <h4 className="mb-3 text-sm font-bold uppercase tracking-wider text-white/70">Why it works</h4>
      <ul className="space-y-3">
        {tips.map(t => (
          <li key={t.title} className="flex gap-3">
            <span className="text-xl text-white/70">{t.icon}</span>
            <div>
              <div className="font-semibold">{t.title}</div>
              <div className="text-sm text-white/65">{t.body}</div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HistoryPanel({ history, onClear }: { history: HistoryEntry[]; onClear: () => void }) {
  return (
    <section className="glass rounded-3xl p-6">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-bold">Completed quests</h3>
        <button onClick={onClear} className="text-xs text-white/60 hover:text-white/90">Clear history</button>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {history.slice(0, 12).map((h, i) => {
          const pct = Math.round((h.correct / h.total) * 100);
          return (
            <li key={i} className="glass flex items-center justify-between rounded-2xl px-4 py-3">
              <div className="min-w-0">
                <div className="truncate font-semibold">{h.subject} · {h.topic}</div>
                <div className="text-xs text-white/60">
                  {new Date(h.at).toLocaleDateString()} · {h.tier} · {h.correct}/{h.total} · {h.language}
                </div>
              </div>
              <div className="text-right">
                <div className="text-lg font-bold">{pct}%</div>
                <div className="text-xs text-white/60">{h.score} pts</div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ─────────────────────────  DASHBOARD  ───────────────────────── */

function Dashboard({ history }: { history: HistoryEntry[] }) {
  const chronological = [...history].reverse(); // oldest → newest
  const points = chronological.map(h => Math.round((h.correct / h.total) * 100));
  const scores = chronological.map(h => h.score);
  const maxScore = Math.max(1, ...scores);

  // streaks over history (chronological): consecutive quests with pct >= 60
  let bestStreak = 0, curStreak = 0;
  chronological.forEach((h) => {
    const p = h.correct / h.total;
    if (p >= 0.6) { curStreak++; bestStreak = Math.max(bestStreak, curStreak); } else curStreak = 0;
  });

  // per-language accuracy
  const byLang = new Map<string, { c: number; t: number }>();
  for (const h of history) {
    const cur = byLang.get(h.language) ?? { c: 0, t: 0 };
    cur.c += h.correct; cur.t += h.total;
    byLang.set(h.language, cur);
  }
  const langRows = [...byLang.entries()].map(([lang, v]) => ({ lang, pct: Math.round((v.c / v.t) * 100), total: v.t }))
    .sort((a, b) => b.total - a.total);

  const totalQuestions = history.reduce((s, h) => s + h.total, 0);
  const totalCorrect = history.reduce((s, h) => s + h.correct, 0);
  const overall = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

  return (
    <section className="glass-strong rounded-3xl p-6 sm:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold">Your dashboard</h3>
          <p className="text-sm text-white/65">{history.length} quests · {totalQuestions} questions · {overall}% overall accuracy</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="glass rounded-2xl p-4">
          <div className="mb-2 text-xs uppercase tracking-wider text-white/60">Score trend</div>
          <Sparkline values={scores} max={maxScore} />
          <div className="mt-2 text-xs text-white/60">Latest: <span className="font-semibold text-white/90">{scores[scores.length - 1] ?? 0} pts</span></div>
        </div>
        <div className="glass rounded-2xl p-4">
          <div className="mb-2 text-xs uppercase tracking-wider text-white/60">Accuracy trend</div>
          <Sparkline values={points} max={100} />
          <div className="mt-2 flex justify-between text-xs text-white/60">
            <span>Best streak: <span className="font-semibold text-white/90">{bestStreak}</span></span>
            <span>Levels: <span className="font-semibold text-white/90">{totalQuestions}</span></span>
          </div>
        </div>
        <div className="glass rounded-2xl p-4">
          <div className="mb-2 text-xs uppercase tracking-wider text-white/60">Accuracy by language</div>
          <ul className="space-y-2">
            {langRows.slice(0, 6).map(row => (
              <li key={row.lang} className="text-sm">
                <div className="flex justify-between">
                  <span>{row.lang}</span>
                  <span className="text-white/70">{row.pct}%</span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-white/70" style={{ width: `${row.pct}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Sparkline({ values, max }: { values: number[]; max: number }) {
  const w = 260, h = 60, pad = 4;
  if (values.length === 0) return <div className="text-xs text-white/50">No data yet.</div>;
  const step = values.length === 1 ? 0 : (w - pad * 2) / (values.length - 1);
  const points = values.map((v, i) => {
    const x = pad + i * step;
    const y = h - pad - (v / max) * (h - pad * 2);
    return `${x},${y}`;
  }).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full">
      <polyline fill="none" stroke="oklch(0.92 0.05 200)" strokeWidth="2" points={points} />
      {values.map((v, i) => {
        const x = pad + i * step;
        const y = h - pad - (v / max) * (h - pad * 2);
        return <circle key={i} cx={x} cy={y} r="2" fill="white" opacity="0.85" />;
      })}
    </svg>
  );
}

/* ─────────────────────────  MASTERY HEATMAP  ───────────────────────── */

function MasteryHeatmap({ deck }: { deck: ReviewItem[] }) {
  // Group by subject → topic, aggregate attempts/hits and interval maturity.
  const groups = new Map<string, Map<string, { attempts: number; hits: number; interval: number; n: number }>>();
  for (const r of deck) {
    if (!groups.has(r.subject)) groups.set(r.subject, new Map());
    const inner = groups.get(r.subject)!;
    const prev = inner.get(r.topic) ?? { attempts: 0, hits: 0, interval: 0, n: 0 };
    prev.attempts += r.attempts;
    prev.hits += r.hits;
    prev.interval += r.interval;
    prev.n += 1;
    inner.set(r.topic, prev);
  }
  if (groups.size === 0) return null;

  function bucket(v: { attempts: number; hits: number; interval: number; n: number }) {
    // mastered if attempts>=2 and hit-rate>=0.7, OR interval avg >= 14
    const rate = v.attempts > 0 ? v.hits / v.attempts : 0;
    const avgInt = v.interval / Math.max(1, v.n);
    if (avgInt >= 14 || (v.attempts >= 2 && rate >= 0.7)) return { label: "Mastered", cls: "bg-emerald-300/25 ring-emerald-200/50 text-emerald-100" };
    if (rate >= 0.4 || avgInt >= 4) return { label: "Progressing", cls: "bg-amber-300/20 ring-amber-200/40 text-amber-100" };
    return { label: "Needs practice", cls: "bg-rose-300/20 ring-rose-200/40 text-rose-100" };
  }

  return (
    <section className="glass rounded-3xl p-6">
      <h3 className="mb-1 text-lg font-bold">Topic mastery</h3>
      <p className="mb-4 text-sm text-white/65">Powered by your spaced-repetition history. Green = mastered · Amber = progressing · Rose = needs practice.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {[...groups.entries()].map(([subj, topics]) => (
          <div key={subj} className="glass rounded-2xl p-4">
            <div className="mb-2 text-sm font-semibold">{subj}</div>
            <div className="flex flex-wrap gap-2">
              {[...topics.entries()].map(([t, v]) => {
                const b = bucket(v);
                return (
                  <span key={t} className={cn("rounded-xl px-3 py-1.5 text-xs font-medium ring-1", b.cls)} title={`${b.label} · ${v.hits}/${v.attempts} correct`}>
                    {t} <span className="ml-1 opacity-70">·{v.n}</span>
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ─────────────────────────  TEACHER MODE  ───────────────────────── */

function TeacherModePanel({ classCode, onSet, onEnterView }: { classCode: string; onSet: (c: string) => void; onEnterView: () => void }) {
  const [draft, setDraft] = useState(classCode);
  useEffect(() => setDraft(classCode), [classCode]);
  const shareUrl = typeof window !== "undefined" && classCode
    ? `${window.location.origin}${window.location.pathname}#class=${classCode}`
    : "";

  return (
    <section className="glass rounded-3xl p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold">👩‍🏫 Teacher mode</h3>
          <p className="mt-1 text-sm text-white/65 max-w-xl">
            Set a class code and share the link. Students who play on this device with the same code tag their attempts so you can review the class dashboard.
            <span className="mt-1 block text-xs text-white/45">Note: results sync per device. Enable Lovable Cloud later for cross-device class syncing.</span>
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input
          value={draft}
          onChange={e => setDraft(e.target.value.replace(/[^A-Za-z0-9-]/g, "").slice(0, 12))}
          placeholder="e.g. MATH-7B"
          className="glass w-44 rounded-xl bg-transparent px-4 py-2.5 text-white placeholder-white/40 outline-none"
        />
        <button onClick={() => onSet(draft)} className="rounded-xl bg-white/90 px-4 py-2.5 text-sm font-semibold text-neutral-900 hover:bg-white">Save code</button>
        {classCode && (
          <>
            <button onClick={onEnterView} className="glass rounded-xl px-4 py-2.5 text-sm font-semibold">Open class dashboard</button>
            <button
              onClick={() => { if (shareUrl) { void navigator.clipboard.writeText(shareUrl); toast.success("Class link copied."); } }}
              className="glass rounded-xl px-4 py-2.5 text-sm font-semibold"
            >📋 Copy share link</button>
          </>
        )}
      </div>
    </section>
  );
}

function TeacherDashboard({ classCode, history, onExit }: { classCode: string; history: HistoryEntry[]; onExit: () => void }) {
  const entries = history.filter(h => h.classCode === classCode);
  const byStudent = new Map<string, HistoryEntry[]>();
  for (const e of entries) {
    const key = e.name || "Anonymous";
    const arr = byStudent.get(key) ?? [];
    arr.push(e);
    byStudent.set(key, arr);
  }
  const rows = [...byStudent.entries()].map(([student, list]) => {
    const total = list.reduce((s, h) => s + h.total, 0);
    const correct = list.reduce((s, h) => s + h.correct, 0);
    const score = list.reduce((s, h) => s + h.score, 0);
    return { student, quests: list.length, total, correct, pct: total ? Math.round((correct / total) * 100) : 0, score, last: list[0]?.at ?? 0 };
  }).sort((a, b) => b.score - a.score);

  return (
    <section className="glass-strong animate-pop rounded-3xl p-6 sm:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-white/60">Teacher · Class</div>
          <h2 className="text-2xl font-bold sm:text-3xl">{classCode || "—"}</h2>
          <p className="mt-1 text-sm text-white/65">{rows.length} student{rows.length === 1 ? "" : "s"} · {entries.length} completed quests</p>
        </div>
        <button onClick={onExit} className="glass rounded-xl px-4 py-2 text-sm">Exit teacher view</button>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-white/70">No completed quests for this class yet on this device.</p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-white/5 text-left text-xs uppercase tracking-wider text-white/60">
              <tr>
                <th className="px-4 py-2">Student</th>
                <th className="px-4 py-2">Quests</th>
                <th className="px-4 py-2">Accuracy</th>
                <th className="px-4 py-2">Score</th>
                <th className="px-4 py-2">Last activity</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.student} className="border-t border-white/10">
                  <td className="px-4 py-2 font-semibold">{r.student}</td>
                  <td className="px-4 py-2">{r.quests}</td>
                  <td className="px-4 py-2">{r.correct}/{r.total} · {r.pct}%</td>
                  <td className="px-4 py-2">{r.score}</td>
                  <td className="px-4 py-2 text-white/70">{r.last ? new Date(r.last).toLocaleString() : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/* ─────────────────────────  PLAY  ───────────────────────── */

function PlayScreen(props: {
  name: string; char: typeof CHARACTERS[number];
  questions: Question[]; current: number; locked: number | null;
  score: number; streak: number;
  picks: (number | null)[];
  onPick: (i: number) => void; onNext: () => void; onQuit: () => void;
  paperMeta: PaperMeta | null; timeLeft: number; onSubmitPaper: () => void;
}) {
  const q = props.questions[props.current];
  const meta = DIFF_META[q.difficulty] ?? DIFF_META.easy;
  const total = props.questions.length;
  const done = props.current + (props.locked !== null ? 1 : 0);
  const progress = (done / total) * 100;
  const right = props.locked !== null && props.locked === q.answerIndex;

  return (
    <section className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="glass-strong animate-pop rounded-3xl p-6 sm:p-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="glass inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold">
            <span className="text-white/80">{meta.icon}</span> Level {q.level} · {meta.label}
          </div>
          <div className="flex items-center gap-3 text-sm text-white/70">
            {props.paperMeta && (
              <span
                className={cn(
                  "glass rounded-full px-3 py-1.5 font-semibold tabular-nums",
                  props.timeLeft <= 60 && "text-rose-200",
                )}
                title={`${props.paperMeta.label} — ${props.paperMeta.durationMin} minute paper`}
              >⏱ {formatClock(props.timeLeft)}</span>
            )}
            <span>{props.paperMeta ? "Question" : "Level"} {props.current + 1} of {total}</span>
            {props.paperMeta
              ? <button onClick={props.onSubmitPaper} className="text-xs text-white/60 hover:text-white/90">Submit paper</button>
              : <button onClick={props.onQuit} className="text-xs text-white/50 hover:text-white/90">Save &amp; exit</button>}
          </div>
        </div>

        <div className="mb-6 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-white/70 transition-all duration-500" style={{ width: `${progress}%` }} />
        </div>

        <h3 className="text-2xl font-bold leading-snug sm:text-3xl">{q.question}</h3>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {q.options.map((opt, i) => {
            const isPicked = props.locked === i;
            const isCorrect = props.locked !== null && i === q.answerIndex;
            const isWrong = isPicked && i !== q.answerIndex;
            return (
              <button
                key={i}
                onClick={() => props.onPick(i)}
                disabled={props.locked !== null}
                className={cn(
                  "glass group relative overflow-hidden rounded-2xl p-4 text-left transition",
                  "hover:scale-[1.01] hover:bg-white/12 active:scale-[0.99]",
                  isCorrect && "bg-emerald-300/15 ring-2 ring-emerald-200/70",
                  isWrong && "bg-rose-300/15 ring-2 ring-rose-200/70",
                  props.locked !== null && "cursor-not-allowed",
                )}
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 font-bold">
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="pt-1 text-white/95">{opt}</span>
                  {isCorrect && <span className="ml-auto text-xl">✓</span>}
                  {isWrong && <span className="ml-auto text-xl">✕</span>}
                </div>
              </button>
            );
          })}
        </div>

        {props.locked !== null && (
          <div className="animate-pop mt-6 rounded-2xl border border-white/15 bg-white/8 p-5">
            <div className="mb-3 flex items-center gap-2 text-lg font-bold">
              {right ? "✓ Correct" : "✕ Not quite"}
              <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-xs font-medium text-white/70">
                +{right ? (props.current + 1) * 10 : 0} pts
              </span>
            </div>
            <div className="grid gap-2 text-sm">
              <div className="flex gap-2">
                <span className="w-20 shrink-0 text-white/55">Your pick</span>
                <span className={right ? "text-emerald-200" : "text-rose-200"}>
                  {String.fromCharCode(65 + (props.locked ?? 0))}. {q.options[props.locked ?? 0]}
                </span>
              </div>
              {!right && (
                <div className="flex gap-2">
                  <span className="w-20 shrink-0 text-white/55">Correct</span>
                  <span className="text-emerald-200">
                    {String.fromCharCode(65 + q.answerIndex)}. {q.options[q.answerIndex]}
                  </span>
                </div>
              )}
            </div>
            <p className="mt-4 text-white/85"><span className="font-semibold text-white">Why · </span>{q.explanation}</p>
            <TeacherSolution q={q} defaultOpen={!right} />
            {q.funFact && (
              <p className="mt-3 rounded-xl bg-white/8 p-3 text-sm text-white/80">
                <span className="font-semibold text-white">Memory tip · </span>{q.funFact}
              </p>
            )}
            <div className="mt-4 flex justify-end">
              <button
                onClick={props.onNext}
                className="rounded-2xl bg-white/95 px-5 py-2.5 font-bold text-neutral-900 shadow-lg transition hover:scale-[1.03] hover:bg-white active:scale-[0.98]"
              >
                {props.current + 1 >= total ? "See final report →" : "Next level →"}
              </button>
            </div>
          </div>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        <div className="glass rounded-3xl p-5 text-center">
          <div className="animate-floaty mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-white/10 text-5xl ring-1 ring-white/20">
            <span className={cn(right && "animate-wiggle")}>{props.char.emoji}</span>
          </div>
          <p className="mt-3 text-sm text-white/80">
            {props.locked === null
              ? `You've got this, ${props.name || "friend"}.`
              : right ? "Nice — onto the next." : "No worries — mistakes = XP."}
          </p>
        </div>
        <StatCard label="Score"  value={props.score}   icon="★" />
        <StatCard label="Streak" value={props.streak}  icon="⟳" />
        <StatCard label="Level"  value={`${props.current + 1}/${total}`} icon="◈" />
      </aside>
    </section>
  );
}

function StatCard({ label, value, icon }: { label: string; value: number | string; icon: string }) {
  return (
    <div className="glass flex items-center gap-4 rounded-2xl p-4">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-2xl text-white/80 ring-1 ring-white/15">{icon}</div>
      <div>
        <div className="text-xs uppercase tracking-wider text-white/60">{label}</div>
        <div className="text-xl font-bold">{value}</div>
      </div>
    </div>
  );
}

/* ─────────────────────────  RESULTS  ───────────────────────── */

function ResultsScreen(props: {
  name: string; char: typeof CHARACTERS[number];
  subject: string; topic: string; tier: DifficultyTier;
  questions: Question[]; picks: (number | null)[]; score: number;
  reviewDeck: ReviewItem[];
  paperMeta: PaperMeta | null;
  onRestart: () => void;
}) {
  const correct = props.questions.filter((q, i) => props.picks[i] === q.answerIndex).length;
  const total = props.questions.length;
  const pct = Math.round((correct / total) * 100);
  const grade = useMemo(() => {
    if (pct >= 90) return { title: "Legend", body: "You didn't just play — you owned it." };
    if (pct >= 70) return { title: "Sharp Mind", body: "Great instincts. A little polish and you're unstoppable." };
    if (pct >= 40) return { title: "Rising Star", body: "Solid start — the solutions below are your cheat code." };
    return { title: "Brave Explorer", body: "The bravest move is showing up. Read the takeaways and try again." };
  }, [pct]);

  const missed = props.questions.filter((q, i) => props.picks[i] !== q.answerIndex);

  function buildLines() {
    const lines: string[] = [];
    lines.push(`Player: ${props.name || "Anonymous"}`);
    lines.push(`Subject: ${props.subject} · Topic: ${props.topic || "Full syllabus sweep"} · Difficulty: ${props.tier}`);
    lines.push(`Score: ${props.score} · Correct: ${correct}/${total} (${pct}%)`);
    lines.push(`Date: ${new Date().toLocaleString()}`);
    lines.push("");
    props.questions.forEach((q, i) => {
      const p = props.picks[i];
      const right = p === q.answerIndex;
      lines.push(`Q${i + 1}. [${q.difficulty}] ${q.question}`);
      q.options.forEach((o, oi) => {
        const mark = oi === q.answerIndex ? "[correct]" : oi === p ? "[your pick]" : "         ";
        lines.push(`  ${mark} ${String.fromCharCode(65 + oi)}. ${o}`);
      });
      lines.push(`  Result: ${right ? "Correct" : "Missed"}`);
      lines.push(`  Explanation: ${q.explanation}`);
      if (q.funFact) lines.push(`  Memory tip: ${q.funFact}`);
      lines.push("");
    });
    lines.push(`Key takeaways for study:`);
    if (missed.length === 0) lines.push(`  • Full sweep — try the next difficulty tier to keep growing.`);
    else missed.slice(0, 5).forEach(q => lines.push(`  • ${q.explanation}`));
    return lines;
  }

  function downloadTxt() {
    const blob = new Blob([buildLines().join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `learnquest-${(props.topic || props.subject).replace(/\s+/g, "-").toLowerCase()}-report.txt`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
    toast.success("Report downloaded.");
  }

  // jsPDF's built-in fonts are Latin-1 only — swap typographic glyphs for safe ones.
  function pdfSafe(s: string) {
    return s
      .replace(/[\u2010-\u2015\u2212]/g, "-")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2022\u25CF\u25CB\u25D0]/g, "*")
      .replace(/\u2026/g, "...")
      .replace(/[\u2713\u2714]/g, "(correct)")
      .replace(/[\u2715\u2716\u2717\u2718]/g, "x")
      .replace(/\u00B7/g, "-")
      // Chemistry / maths symbols must survive as words, not vanish.
      .replace(/[\u21CC\u21C4\u21C6\u2194\u21D4]/g, " <=> ")
      .replace(/[\u2192\u27F6\u21D2\u2933]/g, " -> ")
      .replace(/[\u2190\u27F5\u21D0]/g, " <- ")
      .replace(/\u2191/g, "(up)")
      .replace(/\u2193/g, "(down)")
      .replace(/\u2206|\u0394/g, "delta ")
      .replace(/\u00B0/g, " deg")
      .replace(/\u2248/g, "~=")
      .replace(/\u2260/g, "!=")
      .replace(/\u2264/g, "<=")
      .replace(/\u2265/g, ">=")
      .replace(/\u00D7/g, "x")
      .replace(/\u00F7/g, "/")
      .replace(/\u221A/g, "sqrt")
      .replace(/\u03C0/g, "pi")
      .replace(/\u00B1/g, "+/-")
      .replace(/\u221E/g, "infinity")
      .replace(/\u2070/g, "^0").replace(/\u00B9/g, "^1").replace(/\u00B2/g, "^2").replace(/\u00B3/g, "^3")
      .replace(/[\u2074-\u2079]/g, m => "^" + (m.charCodeAt(0) - 0x2070))
      .replace(/[\u2080-\u2089]/g, m => String(m.charCodeAt(0) - 0x2080))
      .replace(/[^\x00-\xFF]/g, "")
      .replace(/[ \t]{2,}/g, " ");

  }

  function renderPdf(title: string, lines: string[]) {
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 40;
    let y = margin;
    doc.setFont("helvetica", "bold"); doc.setFontSize(18);
    doc.text(pdfSafe(title), margin, y); y += 24;
    doc.setFont("helvetica", "normal"); doc.setFontSize(11);
    const maxW = pageW - margin * 2;
    for (const raw of lines) {
      const wrapped = doc.splitTextToSize(pdfSafe(raw || " "), maxW);
      for (const line of wrapped) {
        if (y > pageH - margin) { doc.addPage(); y = margin; }
        doc.text(line, margin, y);
        y += 15;
      }
    }
    return doc;
  }

  function downloadPdf() {
    const doc = renderPdf("LearnQuest — Review Report", buildLines());
    doc.save(`learnquest-${(props.topic || props.subject).replace(/\s+/g, "-").toLowerCase()}-report.pdf`);
    toast.success("PDF downloaded.");
  }

  function downloadAnswerKeyPdf() {
    const pm = props.paperMeta;
    const lines: string[] = [];
    lines.push(`Paper: ${pm?.label ?? props.subject}`);
    lines.push(`Candidate: ${props.name || "Anonymous"}`);
    lines.push(`Questions: ${total} · Time allowed: ${pm?.durationMin ?? "—"} min · Date: ${new Date().toLocaleString()}`);
    if (pm?.sections?.length) lines.push(`Pattern: ${pm.sections.map(x => `${x.name} (${x.questions}Q)`).join("; ")}`);
    if (pm?.marking) lines.push(`Marking: ${pm.marking}`);
    lines.push("");
    lines.push("ANSWER KEY");
    const per = 6;
    for (let i = 0; i < total; i += per) {
      lines.push(props.questions.slice(i, i + per)
        .map((q, k) => `Q${i + k + 1}: ${String.fromCharCode(65 + q.answerIndex)}`)
        .join("    "));
    }
    lines.push("");
    lines.push(`Your result: ${correct}/${total} (${pct}%)`);
    lines.push("");
    lines.push("SOLUTIONS");
    props.questions.forEach((q, i) => {
      lines.push(`Q${i + 1}. ${q.question}`);
      lines.push(`  Correct: ${String.fromCharCode(65 + q.answerIndex)}. ${q.options[q.answerIndex] ?? ""}`);
      const p = props.picks[i];
      lines.push(`  Your answer: ${p === null || p === undefined ? "not attempted" : `${String.fromCharCode(65 + p)}. ${q.options[p] ?? ""}`}`);
      lines.push(`  Solution: ${q.explanation}`);
      (q.steps ?? []).forEach((st, si) => lines.push(`    ${si + 1}) ${st}`));
      lines.push("");
    });
    const doc = renderPdf("LearnQuest — Practice Paper Answer Key", lines);
    doc.autoPrint();
    doc.save(`learnquest-${(pm?.exam ?? props.subject).replace(/\s+/g, "-").toLowerCase()}-answer-key.pdf`);
    toast.success("Answer key ready to print.");
  }

  function downloadReviewPdf() {
    const lines: string[] = [];
    lines.push(`Spaced Repetition Review Deck`);
    lines.push(`Player: ${props.name || "Anonymous"}`);
    lines.push(`Cards: ${props.reviewDeck.length}`);
    lines.push(`Date: ${new Date().toLocaleString()}`);
    lines.push("");
    props.reviewDeck.forEach((r, i) => {
      lines.push(`${i + 1}. [${r.subject} · ${r.topic}]  ${r.q.question}`);
      r.q.options.forEach((o, oi) => {
        const mark = oi === r.q.answerIndex ? "[correct]" : "         ";
        lines.push(`   ${mark} ${String.fromCharCode(65 + oi)}. ${o}`);
      });
      lines.push(`   Why: ${r.q.explanation}`);
      const rate = r.attempts ? Math.round((r.hits / r.attempts) * 100) : 0;
      lines.push(`   Attempts: ${r.attempts} · Hit rate: ${rate}% · Next due: ${new Date(r.dueAt).toLocaleDateString()}`);
      lines.push("");
    });
    if (props.reviewDeck.length === 0) lines.push("Your review deck is empty — nice work.");
    const doc = renderPdf("LearnQuest — Spaced Repetition Deck", lines);
    doc.save(`learnquest-review-deck.pdf`);
    toast.success("Review deck PDF downloaded.");
  }

  return (
    <section className="animate-pop grid gap-6">
      <div className="glass-strong overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="grid gap-6 sm:grid-cols-[auto_1fr_auto] sm:items-center">
          <div className="animate-floaty mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-white/10 text-6xl ring-1 ring-white/20">{props.char.emoji}</div>
          <div>
            <div className="text-sm uppercase tracking-wider text-white/60">
              {props.paperMeta ? `Paper complete · ${props.paperMeta.label}` : "Quest complete"}
            </div>
            <h2 className="text-3xl font-bold sm:text-4xl">
              {props.name ? `${props.name}, you're a ` : ""}<span className="text-gradient">{grade.title}</span>
            </h2>
            <p className="mt-2 text-white/75">{grade.body}</p>
          </div>
          <div className="text-center">
            <div className="text-5xl font-black text-gradient">{pct}%</div>
            <div className="text-sm text-white/70">{correct} / {total} correct · {props.score} pts</div>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button onClick={props.onRestart} className="rounded-2xl bg-white/95 px-6 py-3 font-bold text-neutral-900 transition hover:scale-[1.02] hover:bg-white">↻ Play Again</button>
          <button onClick={downloadPdf} className="glass rounded-2xl px-6 py-3 font-semibold">⬇ Download PDF</button>
          {props.paperMeta && (
            <button onClick={downloadAnswerKeyPdf} className="glass rounded-2xl px-6 py-3 font-semibold">🖨 Printable answer key</button>
          )}
          <button onClick={downloadReviewPdf} className="glass rounded-2xl px-6 py-3 font-semibold">⬇ Review deck PDF</button>
          <button onClick={downloadTxt} className="glass rounded-2xl px-6 py-3 font-semibold">⤓ Download .txt</button>
        </div>
      </div>

      <div className="glass rounded-3xl p-6 sm:p-8">
        <h3 className="mb-4 text-lg font-bold">Key takeaways for study</h3>
        {missed.length === 0 ? (
          <p className="text-white/80">Full sweep — every answer landed. Try a tougher tier to keep growing.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {missed.slice(0, 6).map((q, i) => (
              <li key={i} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="mb-1 text-xs uppercase tracking-wider text-white/55">Revisit</div>
                <div className="font-semibold">{q.question}</div>
                <p className="mt-2 text-sm text-white/75">{q.explanation}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="glass rounded-3xl p-6 sm:p-8">
        <h3 className="mb-4 text-xl font-bold">Full review — every question</h3>
        <ol className="space-y-4">
          {props.questions.map((q, i) => {
            const p = props.picks[i];
            const right = p === q.answerIndex;
            return (
              <li key={i} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="mb-2 flex items-center gap-2 text-sm text-white/70">
                  <span>{DIFF_META[q.difficulty]?.icon} Level {q.level} · {q.difficulty}</span>
                  <span>·</span>
                  <span className={right ? "text-emerald-200" : "text-rose-200"}>{right ? "Correct" : "Missed"}</span>
                </div>
                <div className="font-semibold">{q.question}</div>
                <div className="mt-2 grid gap-1 text-sm">
                  {q.options.map((o, oi) => (
                    <div key={oi} className={cn(
                      "rounded-lg px-3 py-1.5",
                      oi === q.answerIndex && "bg-emerald-300/15 text-emerald-100",
                      oi === p && oi !== q.answerIndex && "bg-rose-300/15 text-rose-100",
                    )}>
                      {String.fromCharCode(65 + oi)}. {o}
                      {oi === q.answerIndex && " ✓"}
                      {oi === p && oi !== q.answerIndex && " ← your pick"}
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-white/85"><span className="font-semibold text-white">Why · </span>{q.explanation}</p>
                <TeacherSolution q={q} defaultOpen={!right} />
                {q.funFact && <p className="mt-2 text-sm text-white/70">Memory tip · {q.funFact}</p>}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* ─────────────  EXAM SYLLABUS BANK + PAPER  ───────────── */

function formatClock(sec: number) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function ExamBlueprintCard({ exam, subject, onPickUnit }: { exam: string; subject: string; onPickUnit: (t: string) => void }) {
  const bank: ExamBlueprint | null = getExamBank(exam);
  const plan = paperPlan(exam);
  const [open, setOpen] = useState(false);
  if (!bank) {
    return (
      <div className="glass rounded-3xl p-5 text-sm text-white/70">
        No official unit list stored for <span className="font-semibold text-white/90">{exam}</span> yet — questions still stay exam-styled and exam-tough.
      </div>
    );
  }
  const units = bank.units[subject] ?? Object.values(bank.units)[0] ?? [];
  const unitSubject = bank.units[subject] ? subject : Object.keys(bank.units)[0];
  return (
    <div className="glass rounded-3xl p-5">
      <h4 className="text-sm font-bold uppercase tracking-wider text-white/70">Syllabus bank</h4>
      <p className="mt-1 text-sm text-white/80">{bank.label}</p>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div className="glass rounded-xl px-3 py-2">Real paper · <span className="font-semibold">{bank.paper.questions}Q / {bank.paper.durationMin}m</span></div>
        <div className="glass rounded-xl px-3 py-2">Practice · <span className="font-semibold">{plan.questions}Q / {plan.durationMin}m</span></div>
      </div>
      {bank.paper.marking && <p className="mt-2 text-xs text-white/60">{bank.paper.marking}</p>}
      <button onClick={() => setOpen(o => !o)} className="mt-3 text-xs font-semibold text-white/75 hover:text-white">
        {open ? "Hide" : "Show"} official units for {unitSubject} ({units.length})
      </button>
      {open && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {units.map(u => (
            <li key={u}>
              <button
                onClick={() => { onPickUnit(u); toast.success(`Topic set to “${u}”.`); }}
                className="glass rounded-full px-2.5 py-1 text-xs text-white/85 transition hover:bg-white/15"
              >{u}</button>
            </li>
          ))}
        </ul>
      )}
      {bank.notes && <p className="mt-3 text-xs text-white/55">{bank.notes}</p>}
    </div>
  );
}

/* ─────────────  WEEKLY PLANNER  ───────────── */

function WeeklyPlanner({ deck, onStart }: { deck: ReviewItem[]; onStart: () => void }) {
  if (deck.length === 0) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = today.getTime();

  const days = Array.from({ length: 7 }, (_, i) => {
    const from = start + i * DAY_MS;
    const to = from + DAY_MS;
    // Day 0 also absorbs everything already overdue.
    const items = deck.filter(r => (i === 0 ? r.dueAt < to : r.dueAt >= from && r.dueAt < to));
    const topics = [...new Set(items.map(r => `${r.subject} · ${r.topic}`))];
    return { date: new Date(from), items, topics, minutes: Math.max(0, Math.round(items.length * 1.5)) };
  });

  // Weakest first: lowest hit rate across the deck.
  const weakest = [...new Map(deck.map(r => [`${r.subject} · ${r.topic}`, r])).keys()]
    .map(key => {
      const rows = deck.filter(r => `${r.subject} · ${r.topic}` === key);
      const attempts = rows.reduce((a, r) => a + r.attempts, 0);
      const hits = rows.reduce((a, r) => a + r.hits, 0);
      return { key, cards: rows.length, rate: attempts ? Math.round((hits / attempts) * 100) : 0 };
    })
    .sort((a, b) => a.rate - b.rate || b.cards - a.cards)
    .slice(0, 5);

  const dueToday = days[0].items.length;

  return (
    <section className="glass-strong rounded-3xl p-6 sm:p-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold">Weekly planner</h3>
          <p className="text-sm text-white/65">
            Your review sessions for the next 7 days · {dueToday} card{dueToday === 1 ? "" : "s"} due today
          </p>
        </div>
        <button onClick={onStart} className="rounded-2xl bg-white/90 px-5 py-2.5 text-sm font-bold text-neutral-900 transition hover:bg-white">
          Start today&apos;s session →
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {days.map((d, i) => (
          <div key={i} className={cn("glass rounded-2xl p-3", d.items.length > 0 && "ring-1 ring-white/25")}>
            <div className="text-xs uppercase tracking-wider text-white/60">
              {i === 0 ? "Today" : d.date.toLocaleDateString(undefined, { weekday: "short" })}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{d.items.length}</div>
            <div className="text-xs text-white/60">{d.items.length ? `~${d.minutes} min` : "Rest day"}</div>
            {d.topics.slice(0, 2).map(t => (
              <div key={t} className="mt-1 truncate text-[11px] text-white/70" title={t}>{t}</div>
            ))}
            {d.topics.length > 2 && <div className="text-[11px] text-white/45">+{d.topics.length - 2} more</div>}
          </div>
        ))}
      </div>

      <div className="mt-5">
        <h4 className="mb-2 text-sm font-bold uppercase tracking-wider text-white/70">Study these next</h4>
        <ul className="grid gap-2 sm:grid-cols-2">
          {weakest.map((w, i) => (
            <li key={w.key} className="glass flex items-center justify-between rounded-2xl px-4 py-3">
              <div className="min-w-0">
                <div className="truncate font-semibold">{i + 1}. {w.key}</div>
                <div className="text-xs text-white/60">{w.cards} card{w.cards === 1 ? "" : "s"} in deck</div>
              </div>
              <div className="text-sm font-bold text-white/85">{w.rate}%</div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ─────────────────────────  EXTRAS  ───────────────────────── */

function ExtrasSection() {
  const items = [
    { icon: "◔", title: "Daily 5-min Sprint", body: "Bite-size sessions beat marathon cramming. Come back tomorrow for a fresh quest." },
    { icon: "◇", title: "Concept Web", body: "Every topic links to related ones. Master fractions → unlock ratios → unlock proportions." },
    { icon: "◐", title: "Focus Mode", body: "Soft ambient glass, zero clutter. Deep-work vibes while you play." },
    { icon: "◈", title: "Streaks & Reports", body: "Chain right answers, save history, and download a review report for study." },
  ];
  return (
    <section className="mt-4">
      <h3 className="mb-4 text-sm font-bold uppercase tracking-widest text-white/60">Learn faster, remember longer</h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(it => (
          <div key={it.title} className="glass hover:glass-strong rounded-2xl p-5 transition">
            <div className="mb-2 text-3xl text-white/80">{it.icon}</div>
            <div className="font-bold">{it.title}</div>
            <p className="mt-1 text-sm text-white/70">{it.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ─────────────────────────  SPACED REPETITION  ───────────────────────── */

function ReviewPanel({ deck, onStart, onClear }: { deck: ReviewItem[]; onStart: () => void; onClear: () => void }) {
  const now = Date.now();
  const due = deck.filter(r => r.dueAt <= now);
  const upcoming = deck.length - due.length;
  const byTopic = new Map<string, number>();
  for (const r of deck) {
    const key = `${r.subject} · ${r.topic}`;
    byTopic.set(key, (byTopic.get(key) ?? 0) + 1);
  }
  const weakest = [...byTopic.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);

  if (deck.length === 0) {
    return (
      <section className="glass animate-fade-up rounded-3xl p-6">
        <h3 className="text-lg font-bold">Spaced repetition · Review Room</h3>
        <p className="mt-1 text-sm text-white/65">
          Play a quest first — any question you miss will land here on a smart schedule so weak spots come back for quick practice.
        </p>
      </section>
    );
  }

  return (
    <section className="glass-strong animate-fade-up rounded-3xl p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold">Spaced repetition · Review Room</h3>
          <p className="text-sm text-white/65">{due.length} due now · {upcoming} scheduled for later</p>
        </div>
        <div className="flex gap-2">
          <button
            disabled={due.length < 3}
            onClick={onStart}
            className="rounded-2xl bg-white/95 px-4 py-2 text-sm font-bold text-neutral-900 transition hover:scale-[1.02] hover:bg-white disabled:opacity-50"
          >
            {due.length < 3 ? `Need ${3 - due.length} more` : `Start Quick Review →`}
          </button>
          <button onClick={onClear} className="text-xs text-white/60 hover:text-white/90">Clear</button>
        </div>
      </div>
      {weakest.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {weakest.map(([label, n]) => (
            <span key={label} className="glass rounded-full px-3 py-1 text-xs text-white/80">
              {label} <span className="ml-1 text-white/50">× {n}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

/* ─────────────────────────  SPIN WHEEL  ───────────────────────── */

function SpinWheelModal({ onClose, onPicked }: {
  onClose: () => void;
  onPicked: (slice: typeof WHEEL_SLICES[number]) => void;
}) {
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);

  const slices = WHEEL_SLICES;
  const seg = 360 / slices.length;

  function spin() {
    if (spinning) return;
    setSpinning(true);
    setChosen(null);
    const pick = Math.floor(Math.random() * slices.length);
    const target = 360 * 6 + (360 - (pick * seg + seg / 2));
    setRotation(target);
    setTimeout(() => { setChosen(pick); setSpinning(false); }, 4200);
  }

  const conic = slices.map((s, i) => `${s.color} ${i * seg}deg ${(i + 1) * seg}deg`).join(", ");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md animate-fade-up">
      <div className="glass-strong relative w-full max-w-md rounded-3xl p-6 sm:p-8">
        <button onClick={onClose} className="absolute right-4 top-4 text-white/60 hover:text-white">✕</button>
        <h3 className="text-center text-2xl font-bold">Spin the Wheel</h3>
        <p className="mt-1 text-center text-sm text-white/70">Let fate pick your subject.</p>

        <div className="relative mx-auto mt-6 h-72 w-72">
          <div className="absolute left-1/2 top-[-6px] z-10 -translate-x-1/2">
            <div className="h-0 w-0 border-x-[12px] border-t-[18px] border-x-transparent border-t-white drop-shadow-md" />
          </div>
          <div
            className="absolute inset-0 rounded-full ring-4 ring-white/25 shadow-[0_20px_60px_-10px_rgba(0,0,0,0.6)]"
            style={{
              background: `conic-gradient(${conic})`,
              transform: `rotate(${rotation}deg)`,
              transition: spinning ? "transform 4s cubic-bezier(.15,.85,.25,1)" : "none",
            }}
          >
            {slices.map((s, i) => {
              const angle = i * seg + seg / 2;
              return (
                <div
                  key={s.label}
                  className="absolute left-1/2 top-1/2 origin-[0_0] text-center"
                  style={{ transform: `rotate(${angle}deg) translate(-50%, -110px)` }}
                >
                  <div className="text-2xl" style={{ transform: `rotate(${-angle}deg)` }}>{s.emoji}</div>
                  <div
                    className="mt-1 text-[11px] font-bold uppercase tracking-wider text-neutral-800"
                    style={{ transform: `rotate(${-angle}deg)` }}
                  >{s.label}</div>
                </div>
              );
            })}
          </div>
          <div className="absolute left-1/2 top-1/2 z-10 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/95 shadow-lg ring-4 ring-white/40 flex items-center justify-center text-xl">🎲</div>
        </div>

        <div className="mt-6 flex flex-col items-center gap-3">
          {chosen !== null && (
            <div className="animate-pop glass rounded-2xl px-4 py-2 text-center">
              <div className="text-xs uppercase tracking-wider text-white/60">You landed on</div>
              <div className="text-lg font-bold">{slices[chosen].emoji} {slices[chosen].label}</div>
            </div>
          )}
          <div className="flex gap-3">
            <button
              onClick={spin} disabled={spinning}
              className="rounded-2xl bg-white/95 px-6 py-3 font-bold text-neutral-900 transition hover:scale-[1.02] hover:bg-white disabled:opacity-60"
            >{spinning ? "Spinning…" : chosen !== null ? "Spin again" : "Spin!"}</button>
            {chosen !== null && !spinning && (
              <button
                onClick={() => onPicked(slices[chosen])}
                className="glass rounded-2xl px-6 py-3 font-semibold"
              >Start quest →</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─────────────  EXPLAIN LIKE A TEACHER  ───────────── */

function TeacherSolution({ q, defaultOpen }: { q: Question; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  const steps = q.steps ?? [];
  const examples = q.examples ?? [];
  if (steps.length === 0 && examples.length === 0 && !q.misconception) return null;

  return (
    <div className="mt-4 overflow-hidden rounded-2xl border border-white/12 bg-white/6">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold transition hover:bg-white/6"
      >
        <span className="text-base">👩‍🏫</span>
        <span>Explain like a teacher</span>
        <span className="ml-auto text-white/60">{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="animate-pop space-y-4 border-t border-white/10 px-4 py-4 text-sm">
          {steps.length > 0 && (
            <div>
              <div className="mb-2 text-xs uppercase tracking-wider text-white/55">Step by step</div>
              <ol className="space-y-2">
                {steps.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-bold">{i + 1}</span>
                    <span className="pt-0.5 text-white/85">{s}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {q.misconception && (
            <div className="rounded-xl bg-rose-300/10 p-3 text-white/85">
              <span className="font-semibold text-rose-100">Common trap · </span>{q.misconception}
            </div>
          )}
          {examples.length > 0 && (
            <div>
              <div className="mb-2 text-xs uppercase tracking-wider text-white/55">Related examples</div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {examples.map((e, i) => (
                  <li key={i} className="rounded-xl bg-white/6 p-3 text-white/80">{e}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─────────────────────  OFFLINE MODE  ───────────────────── */

function OfflinePanel(props: {
  online: boolean;
  packs: OfflinePack[];
  downloading: boolean;
  pendingCount: number;
  onDownload: () => void;
  onPlay: (p: OfflinePack) => void;
  onClear: () => void;
}) {
  return (
    <section className="glass rounded-3xl p-6 sm:p-8">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-lg font-bold">
          {props.online ? "📶 Offline mode — ready when you are" : "✈️ Offline mode — you're offline"}
        </h3>
        <span className={cn(
          "rounded-full px-3 py-1 text-xs font-semibold",
          props.online ? "bg-emerald-300/15 text-emerald-100" : "bg-amber-300/15 text-amber-100",
        )}>
          {props.online ? "Online" : "No internet"}
        </span>
        {props.pendingCount > 0 && (
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-white/75">
            {props.pendingCount} session{props.pendingCount === 1 ? "" : "s"} waiting to sync
          </span>
        )}
        <div className="ml-auto flex gap-2">
          <button
            onClick={props.onDownload}
            disabled={!props.online || props.downloading}
            className="rounded-xl bg-white/90 px-4 py-2 text-sm font-semibold text-neutral-900 transition hover:bg-white disabled:opacity-50"
          >{props.downloading ? "Saving…" : "⬇ Save a pack"}</button>
          {props.packs.length > 0 && (
            <button onClick={props.onClear} className="glass rounded-xl px-4 py-2 text-sm font-semibold">Clear</button>
          )}
        </div>
      </div>
      <p className="mt-2 text-sm text-white/70">
        Packs are stored on this device, so you can play and review with no internet. Scores earned offline sync automatically the moment you reconnect.
      </p>
      {props.packs.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-white/70">
          No offline packs yet. Every quest you play online is saved here automatically — or hit “Save a pack”.
        </p>
      ) : (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {props.packs.map(p => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
              <div className="min-w-0">
                <div className="truncate font-semibold">{p.subject} · {p.topic}</div>
                <div className="text-xs text-white/60">
                  {p.questions.length} questions · {p.language} · {new Date(p.at).toLocaleDateString()}
                </div>
              </div>
              <button
                onClick={() => props.onPlay(p)}
                className="ml-auto shrink-0 rounded-xl bg-white/90 px-3 py-1.5 text-sm font-semibold text-neutral-900 transition hover:bg-white"
              >Play</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
