import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { toast, Toaster } from "sonner";
import { generateQuestions, type DifficultyTier, type Question } from "@/lib/questions.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  component: LearnQuest,
});

type Stage = "setup" | "playing" | "results";

const SUBJECTS = [
  "Math", "Science", "English", "History", "Geography", "Coding",
  "Arts", "Music", "Finance", "Economics", "Business", "Psychology",
  "Philosophy", "Literature", "Computer Science", "Sports", "General Knowledge",
];
const GRADES = ["Grade 1-3", "Grade 4-6", "Grade 7-9", "Grade 10-12", "College", "Adult Learner"];
const EXAMS = ["None", "SAT", "ACT", "GRE", "IELTS", "TOEFL", "JEE", "NEET", "UPSC", "Olympiad"];
const LANGUAGES = ["English", "Hindi", "Spanish", "French", "German", "Portuguese", "Mandarin", "Arabic", "Japanese", "Bengali", "Tamil"];
const TIERS: { id: DifficultyTier; label: string; hint: string }[] = [
  { id: "chill",       label: "Chill",       hint: "Warm-up pace" },
  { id: "balanced",    label: "Balanced",    hint: "Recommended" },
  { id: "challenging", label: "Challenging", hint: "Push yourself" },
  { id: "expert",      label: "Expert",      hint: "No mercy" },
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

const SAVE_KEY = "learnquest:v2";
const HISTORY_KEY = "learnquest:history:v1";
const REVIEW_KEY = "learnquest:review:v1";

type SavedState = {
  stage: Stage;
  name: string;
  grade: string;
  subject: string;
  topic: string;
  exam: string;
  count: number;
  tier: DifficultyTier;
  language: string;
  questions: Question[];
  current: number;
  picks: (number | null)[];
  locked: number | null;
  score: number;
  streak: number;
};

type HistoryEntry = {
  at: number;
  name: string;
  subject: string;
  topic: string;
  tier: DifficultyTier;
  correct: number;
  total: number;
  score: number;
};

type ReviewItem = {
  q: Question;
  subject: string;
  topic: string;
  dueAt: number;      // ms epoch
  interval: number;   // days
  addedAt: number;
};

function loadSaved(): SavedState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? (JSON.parse(raw) as SavedState) : null;
  } catch { return null; }
}
function loadHistory(): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? (JSON.parse(raw) as HistoryEntry[]) : [];
  } catch { return []; }
}
function loadReview(): ReviewItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(REVIEW_KEY);
    return raw ? (JSON.parse(raw) as ReviewItem[]) : [];
  } catch { return []; }
}
function saveReview(items: ReviewItem[]) {
  try { localStorage.setItem(REVIEW_KEY, JSON.stringify(items.slice(0, 60))); } catch { /* quota */ }
}

const DAY_MS = 24 * 60 * 60 * 1000;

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
  const [grade, setGrade] = useState(GRADES[1]);
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [topic, setTopic] = useState("");
  const [exam, setExam] = useState(EXAMS[0]);
  const [count, setCount] = useState(5);
  const [tier, setTier] = useState<DifficultyTier>("balanced");
  const [language, setLanguage] = useState("English");
  const [loading, setLoading] = useState(false);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [current, setCurrent] = useState(0);
  const [picks, setPicks] = useState<(number | null)[]>([]);
  const [locked, setLocked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [isReview, setIsReview] = useState(false);

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [reviewDeck, setReviewDeck] = useState<ReviewItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);

  const gen = useServerFn(generateQuestions);

  // Load saved state on mount
  useEffect(() => {
    const saved = loadSaved();
    if (saved) {
      if (saved.name) setName(saved.name);
      if (saved.grade) setGrade(saved.grade);
      if (saved.subject) setSubject(saved.subject);
      if (saved.topic) setTopic(saved.topic);
      if (saved.exam) setExam(saved.exam);
      if (saved.count) setCount(saved.count);
      if (saved.tier) setTier(saved.tier);
      if (saved.language) setLanguage(saved.language);
      if (saved.stage === "playing" && saved.questions?.length) {
        setResumeAvailable(true);
      }
    }
    setHistory(loadHistory());
    setReviewDeck(loadReview());
    setHydrated(true);
  }, []);

  // Persist state after hydration
  useEffect(() => {
    if (!hydrated) return;
    const s: SavedState = { stage, name, grade, subject, topic, exam, count, tier, language, questions, current, picks, locked, score, streak };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* quota */ }
  }, [hydrated, stage, name, grade, subject, topic, exam, count, tier, language, questions, current, picks, locked, score, streak]);

  async function startGame(opts: { random?: boolean; subjectOverride?: string; topicOverride?: string; mode?: string } = {}) {
    if (!name.trim()) { toast.error("Please enter your name to begin."); return; }
    const random = !!opts.random;
    const effectiveSubject = opts.subjectOverride ?? subject;
    const effectiveTopic = opts.topicOverride ?? topic;
    if (!random && !effectiveTopic.trim()) { toast.error("Type a topic or hit Random Play."); return; }
    if (opts.subjectOverride) setSubject(opts.subjectOverride);
    if (opts.topicOverride !== undefined) setTopic(opts.topicOverride);
    setLoading(true);
    try {
      const qs = await gen({ data: {
        name: name.trim(), grade, subject: effectiveSubject,
        topic: random ? "surprise" : effectiveTopic.trim(),
        exam: exam === "None" ? "" : exam,
        random, count, tier, language,
        mode: opts.mode ?? "",
      }});
      setQuestions(qs);
      setCurrent(0);
      setPicks(new Array(qs.length).fill(null));
      setLocked(null); setScore(0); setStreak(0);
      setIsReview(false);
      setStage("playing");
      setResumeAvailable(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not build the quest. Try again.");
    } finally { setLoading(false); }
  }

  function startReview() {
    const now = Date.now();
    const due = reviewDeck.filter(r => r.dueAt <= now).slice(0, Math.max(3, count));
    if (due.length < 3) {
      toast.error("Not enough due items yet — keep playing to build your review deck.");
      return;
    }
    // Relevel questions 1..N and shuffle option order lightly (keep as-is for simplicity).
    const qs: Question[] = due.map((r, i) => ({ ...r.q, level: i + 1 }));
    setQuestions(qs);
    setCurrent(0);
    setPicks(new Array(qs.length).fill(null));
    setLocked(null); setScore(0); setStreak(0);
    setIsReview(true);
    setStage("playing");
    toast.success(`Review session — ${qs.length} due card${qs.length === 1 ? "" : "s"}.`);
  }

  function resume() {
    const saved = loadSaved();
    if (!saved) return;
    setQuestions(saved.questions);
    setCurrent(saved.current);
    setPicks(saved.picks ?? new Array(saved.questions.length).fill(null));
    setLocked(saved.locked ?? null);
    setScore(saved.score);
    setStreak(saved.streak);
    setStage("playing");
    setResumeAvailable(false);
  }

  function pick(i: number) {
    if (locked !== null) return;
    setLocked(i);
    const q = questions[current];
    const right = i === q.answerIndex;
    if (right) {
      setScore(s => s + (current + 1) * 10);
      setStreak(s => s + 1);
    } else {
      setStreak(0);
    }
    setPicks(p => {
      const next = [...p];
      next[current] = i;
      return next;
    });
  }

  function finalizeReviewDeck(finalPicks: (number | null)[]) {
    const now = Date.now();
    let deck = [...reviewDeck];

    if (isReview) {
      // Update ease/interval for the reviewed items.
      const reviewedIds = new Set(questions.map(q => q.question));
      deck = deck.map(item => {
        if (!reviewedIds.has(item.q.question)) return item;
        const idx = questions.findIndex(q => q.question === item.q.question);
        const right = idx >= 0 && finalPicks[idx] === item.q.answerIndex;
        const nextInterval = right ? Math.min(30, Math.max(1, item.interval * 2)) : 1;
        return { ...item, interval: nextInterval, dueAt: now + nextInterval * DAY_MS };
      });
      // Drop items answered right AND already mature.
      deck = deck.filter(item => {
        const idx = questions.findIndex(q => q.question === item.q.question);
        const right = idx >= 0 && finalPicks[idx] === item.q.answerIndex;
        return !(right && item.interval >= 21);
      });
    } else {
      // Add missed questions from this quest.
      const misses: ReviewItem[] = questions
        .map((q, i) => ({ q, i }))
        .filter(({ q, i }) => finalPicks[i] !== null && finalPicks[i] !== q.answerIndex)
        .map(({ q }) => ({
          q, subject, topic: topic || "Surprise",
          dueAt: now + DAY_MS, interval: 1, addedAt: now,
        }));
      // De-duplicate by question text.
      const existing = new Set(deck.map(d => d.q.question));
      for (const m of misses) if (!existing.has(m.q.question)) deck.unshift(m);
    }
    setReviewDeck(deck);
    saveReview(deck);
  }

  function nextLevel() {
    if (current + 1 >= questions.length) {
      const finalPicks = picks;
      const correct = questions.filter((q, i) => finalPicks[i] === q.answerIndex).length;
      const pct = Math.round((correct / questions.length) * 100);

      if (!isReview) {
        const entry: HistoryEntry = {
          at: Date.now(), name, subject, topic: topic || "Surprise", tier,
          correct, total: questions.length, score,
        };
        const nextHistory = [entry, ...history].slice(0, 20);
        setHistory(nextHistory);
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory)); } catch { /* quota */ }

        // Auto-adjust difficulty for the NEXT quest.
        const next = autoAdjustTier(tier, pct);
        if (next !== tier) {
          setTier(next);
          toast(`Difficulty auto-tuned → ${next}`, { description: `Based on ${pct}% accuracy.` });
        }
      }

      finalizeReviewDeck(finalPicks);
      setStage("results");
      return;
    }
    setCurrent(c => c + 1);
    setLocked(null);
  }

  function reset() {
    setStage("setup"); setQuestions([]); setCurrent(0); setPicks([]);
    setLocked(null); setScore(0); setStreak(0);
    setIsReview(false);
    setResumeAvailable(false);
  }

  function clearHistory() {
    setHistory([]);
    try { localStorage.removeItem(HISTORY_KEY); } catch { /* noop */ }
  }
  function clearReview() {
    setReviewDeck([]);
    try { localStorage.removeItem(REVIEW_KEY); } catch { /* noop */ }
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden">
      <Toaster position="top-center" theme="dark" toastOptions={{ style: { background: "oklch(0.28 0.012 240 / 0.85)", border: "1px solid oklch(1 0 0 / 0.18)", backdropFilter: "blur(16px)", color: "white" } }} />
      <BackgroundBlobs />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col gap-8 px-5 py-8 sm:px-8">
        <Header />

        {stage === "setup" && (
          <>
            {resumeAvailable && (
              <ResumeBanner onResume={resume} onDismiss={() => setResumeAvailable(false)} />
            )}
            <SetupScreen
              name={name} setName={setName}
              grade={grade} setGrade={setGrade}
              subject={subject} setSubject={setSubject}
              topic={topic} setTopic={setTopic}
              exam={exam} setExam={setExam}
              count={count} setCount={setCount}
              tier={tier} setTier={setTier}
              language={language} setLanguage={setLanguage}
              loading={loading}
              onStart={() => startGame({ random: false })}
              onRandom={() => setWheelOpen(true)}
            />
            <ReviewPanel deck={reviewDeck} onStart={startReview} onClear={clearReview} />
            {history.length > 0 && <HistoryPanel history={history} onClear={clearHistory} />}
          </>
        )}

        {wheelOpen && (
          <SpinWheelModal
            onClose={() => setWheelOpen(false)}
            onPicked={(slice) => {
              setWheelOpen(false);
              void startGame({
                random: true,
                subjectOverride: slice.subject,
                topicOverride: slice.topicHint,
                mode: slice.mode,
              });
            }}
          />
        )}

        {stage === "playing" && questions.length > 0 && (
          <PlayScreen
            name={name}
            questions={questions}
            current={current}
            locked={locked}
            score={score}
            streak={streak}
            picks={picks}
            onPick={pick}
            onNext={nextLevel}
            onQuit={reset}
          />
        )}

        {stage === "results" && (
          <ResultsScreen
            name={name}
            subject={subject}
            topic={topic}
            tier={tier}
            questions={questions}
            picks={picks}
            score={score}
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

function Header() {
  return (
    <header className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="glass-strong flex h-12 w-12 items-center justify-center rounded-2xl text-2xl">🦊</div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            <span className="text-gradient">LearnQuest</span>
          </h1>
          <p className="text-xs text-white/60">Play. Learn. Level up.</p>
        </div>
      </div>
      <span className="glass hidden rounded-full px-3 py-1.5 text-xs text-white/80 sm:inline">Progressive · AI-crafted · Saveable</span>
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
  loading: boolean;
  onStart: () => void; onRandom: () => void;
}) {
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
              placeholder="e.g. Photosynthesis, Fractions, French Revolution…"
              className="glass w-full rounded-xl bg-transparent px-4 py-3 text-white placeholder-white/40 outline-none ring-primary/40 focus:ring-2"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Exam you're prepping for (optional)">
              <Select value={props.exam} onChange={props.setExam} options={EXAMS} />
            </Field>
            <Field label="Question language">
              <Select value={props.language} onChange={props.setLanguage} options={LANGUAGES} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={`Questions per quest: ${props.count}`}>
              <div className="glass flex items-center gap-3 rounded-xl px-4 py-3">
                <input
                  type="range" min={3} max={10} step={1}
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
                    key={t.id}
                    type="button"
                    onClick={() => props.setTier(t.id)}
                    className={cn(
                      "rounded-lg px-2 py-2 text-sm font-medium transition",
                      props.tier === t.id ? "bg-white/90 text-neutral-900" : "text-white/80 hover:bg-white/10",
                    )}
                    title={t.hint}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </Field>
          </div>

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
            >
              🎲 Random Play
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <MascotCard name={props.name} />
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

function MascotCard({ name }: { name: string }) {
  return (
    <div className="glass-strong animate-pop relative overflow-hidden rounded-3xl p-6 text-center">
      <div className="animate-floaty mx-auto flex h-32 w-32 items-center justify-center rounded-full bg-white/10 text-6xl backdrop-blur-md ring-1 ring-white/20">
        <span className="drop-shadow-lg">🦊</span>
      </div>
      <div className="pointer-events-none absolute left-6 top-6 text-2xl animate-sparkle">✦</div>
      <div className="pointer-events-none absolute right-8 top-10 text-xl animate-sparkle" style={{ animationDelay: "0.6s" }}>✧</div>
      <div className="pointer-events-none absolute bottom-10 left-10 text-xl animate-sparkle" style={{ animationDelay: "1s" }}>·</div>
      <h3 className="mt-4 text-xl font-bold">Meet Foxy, your buddy</h3>
      <p className="mt-1 text-sm text-white/70">
        {name ? `Great to meet you, ${name}. ` : ""}Foxy will cheer you on through every level.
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
        {history.map((h, i) => {
          const pct = Math.round((h.correct / h.total) * 100);
          return (
            <li key={i} className="glass flex items-center justify-between rounded-2xl px-4 py-3">
              <div className="min-w-0">
                <div className="truncate font-semibold">{h.subject} · {h.topic}</div>
                <div className="text-xs text-white/60">
                  {new Date(h.at).toLocaleDateString()} · {h.tier} · {h.correct}/{h.total} right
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

/* ─────────────────────────  PLAY  ───────────────────────── */

function PlayScreen(props: {
  name: string;
  questions: Question[]; current: number; locked: number | null;
  score: number; streak: number;
  picks: (number | null)[];
  onPick: (i: number) => void; onNext: () => void; onQuit: () => void;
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
            <span>Level {props.current + 1} of {total}</span>
            <button onClick={props.onQuit} className="text-xs text-white/50 hover:text-white/90">Save & exit</button>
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
            <span className={cn(right && "animate-wiggle")}>🦊</span>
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
  name: string; subject: string; topic: string; tier: DifficultyTier;
  questions: Question[]; picks: (number | null)[]; score: number; onRestart: () => void;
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

  function downloadReport() {
    const lines: string[] = [];
    lines.push(`LearnQuest — Review Report`);
    lines.push(`Player: ${props.name || "Anonymous"}`);
    lines.push(`Subject: ${props.subject} · Topic: ${props.topic || "Surprise"} · Difficulty: ${props.tier}`);
    lines.push(`Score: ${props.score} · Correct: ${correct}/${total} (${pct}%)`);
    lines.push(`Date: ${new Date().toLocaleString()}`);
    lines.push("");
    props.questions.forEach((q, i) => {
      const p = props.picks[i];
      const right = p === q.answerIndex;
      lines.push(`Q${i + 1}. [${q.difficulty}] ${q.question}`);
      q.options.forEach((o, oi) => {
        const mark = oi === q.answerIndex ? "✓" : oi === p ? "✗" : " ";
        lines.push(`  ${mark} ${String.fromCharCode(65 + oi)}. ${o}`);
      });
      lines.push(`  Your answer: ${p == null ? "—" : String.fromCharCode(65 + p) + ". " + q.options[p]}`);
      lines.push(`  Correct answer: ${String.fromCharCode(65 + q.answerIndex)}. ${q.options[q.answerIndex]}`);
      lines.push(`  Result: ${right ? "Correct" : "Missed"}`);
      lines.push(`  Explanation: ${q.explanation}`);
      if (q.funFact) lines.push(`  Memory tip: ${q.funFact}`);
      lines.push("");
    });
    lines.push(`Key takeaways for study:`);
    if (missed.length === 0) {
      lines.push(`  • Full sweep — try the next difficulty tier to keep growing.`);
    } else {
      missed.slice(0, 5).forEach(q => lines.push(`  • ${q.explanation}`));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `learnquest-${(props.topic || props.subject).replace(/\s+/g, "-").toLowerCase()}-report.txt`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
    toast.success("Report downloaded.");
  }

  return (
    <section className="animate-pop grid gap-6">
      <div className="glass-strong overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="grid gap-6 sm:grid-cols-[auto_1fr_auto] sm:items-center">
          <div className="animate-floaty mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-white/10 text-6xl ring-1 ring-white/20">🦊</div>
          <div>
            <div className="text-sm uppercase tracking-wider text-white/60">Quest complete</div>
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
          <button onClick={props.onRestart} className="rounded-2xl bg-white/95 px-6 py-3 font-bold text-neutral-900 transition hover:scale-[1.02] hover:bg-white">
            ↻ Play Again
          </button>
          <button onClick={downloadReport} className="glass rounded-2xl px-6 py-3 font-semibold">
            ⤓ Download Report
          </button>
          <button
            onClick={() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" })}
            className="glass rounded-2xl px-6 py-3 font-semibold"
          >
            Read All Solutions
          </button>
        </div>
      </div>

      {/* Key takeaways */}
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
                <div className="mt-3 grid gap-1 text-sm text-white/80">
                  <div><span className="text-white/55">Your answer: </span>{p == null ? "—" : `${String.fromCharCode(65 + p)}. ${q.options[p]}`}</div>
                  <div><span className="text-white/55">Correct answer: </span>{`${String.fromCharCode(65 + q.answerIndex)}. ${q.options[q.answerIndex]}`}</div>
                </div>
                <p className="mt-3 text-white/85"><span className="font-semibold text-white">Why · </span>{q.explanation}</p>
                {q.funFact && <p className="mt-2 text-sm text-white/70">Memory tip · {q.funFact}</p>}
              </li>
            );
          })}
        </ol>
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
  // Weakest topics = topics with most items in the deck.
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
          <p className="text-sm text-white/65">
            {due.length} due now · {upcoming} scheduled for later
          </p>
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
    // Pointer at top (0deg). Slice center angles increase clockwise.
    const target = 360 * 6 + (360 - (pick * seg + seg / 2));
    setRotation(target);
    setTimeout(() => {
      setChosen(pick);
      setSpinning(false);
    }, 4200);
  }

  // Build conic-gradient background.
  const conic = slices
    .map((s, i) => `${s.color} ${i * seg}deg ${(i + 1) * seg}deg`)
    .join(", ");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md animate-fade-up">
      <div className="glass-strong relative w-full max-w-md rounded-3xl p-6 sm:p-8">
        <button onClick={onClose} className="absolute right-4 top-4 text-white/60 hover:text-white">✕</button>
        <h3 className="text-center text-2xl font-bold">Spin the Wheel</h3>
        <p className="mt-1 text-center text-sm text-white/70">Let fate pick your subject.</p>

        <div className="relative mx-auto mt-6 h-72 w-72">
          {/* Pointer */}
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
                  >
                    {s.label}
                  </div>
                </div>
              );
            })}
          </div>
          {/* Hub */}
          <div className="absolute left-1/2 top-1/2 z-10 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/95 shadow-lg ring-4 ring-white/40 flex items-center justify-center text-xl">
            🦊
          </div>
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
              onClick={spin}
              disabled={spinning}
              className="rounded-2xl bg-white/95 px-6 py-3 font-bold text-neutral-900 transition hover:scale-[1.02] hover:bg-white disabled:opacity-60"
            >
              {spinning ? "Spinning…" : chosen !== null ? "Spin again" : "Spin!"}
            </button>
            {chosen !== null && !spinning && (
              <button
                onClick={() => onPicked(slices[chosen])}
                className="glass rounded-2xl px-6 py-3 font-semibold"
              >
                Start quest →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
