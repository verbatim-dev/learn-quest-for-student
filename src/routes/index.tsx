import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast, Toaster } from "sonner";
import { generateQuestions, type Question } from "@/lib/questions.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  component: LearnQuest,
});

type Stage = "setup" | "playing" | "results";

const SUBJECTS = ["Math", "Science", "English", "History", "Geography", "Coding", "General Knowledge"];
const GRADES = ["Grade 1-3", "Grade 4-6", "Grade 7-9", "Grade 10-12", "College", "Adult Learner"];
const EXAMS = ["None", "SAT", "ACT", "GRE", "IELTS", "TOEFL", "JEE", "NEET", "UPSC", "Olympiad"];

const DIFF_META: Record<string, { label: string; color: string; icon: string }> = {
  easy:   { label: "Warm-up",  color: "from-emerald-300 to-teal-300",   icon: "🌱" },
  medium: { label: "Climbing", color: "from-sky-300 to-indigo-300",     icon: "⛰️" },
  hard:   { label: "Tricky",   color: "from-amber-300 to-orange-400",   icon: "🔥" },
  expert: { label: "Expert",   color: "from-fuchsia-400 to-pink-400",   icon: "💎" },
  master: { label: "Master",   color: "from-yellow-300 to-rose-400",    icon: "👑" },
};

function LearnQuest() {
  const [stage, setStage] = useState<Stage>("setup");
  const [name, setName] = useState("");
  const [grade, setGrade] = useState(GRADES[1]);
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [topic, setTopic] = useState("");
  const [exam, setExam] = useState(EXAMS[0]);
  const [loading, setLoading] = useState(false);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [current, setCurrent] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const [locked, setLocked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);

  const gen = useServerFn(generateQuestions);

  async function startGame(random: boolean) {
    if (!name.trim()) { toast.error("Please enter your name to begin!"); return; }
    if (!random && !topic.trim()) { toast.error("Type a topic or hit Surprise Me 🎲"); return; }
    setLoading(true);
    try {
      const qs = await gen({ data: {
        name: name.trim(), grade, subject,
        topic: random ? "surprise" : topic.trim(),
        exam: exam === "None" ? "" : exam,
        random,
      }});
      setQuestions(qs);
      setCurrent(0); setPicks([]); setLocked(null); setScore(0); setStreak(0);
      setStage("playing");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not build the quest. Try again.");
    } finally { setLoading(false); }
  }

  function pick(i: number) {
    if (locked !== null) return;
    setLocked(i);
    const q = questions[current];
    const right = i === q.answerIndex;
    if (right) {
      setScore(s => s + (current + 1) * 10);
      setStreak(s => s + 1);
      toast.success("Nice one! ✨");
    } else {
      setStreak(0);
      toast("Not quite — check the hint after this level.", { icon: "💡" });
    }
    setPicks(p => [...p.slice(0, current), i, ...p.slice(current + 1)]);
  }

  function nextLevel() {
    if (current + 1 >= questions.length) { setStage("results"); return; }
    setCurrent(c => c + 1);
    setLocked(null);
  }

  function reset() {
    setStage("setup"); setQuestions([]); setCurrent(0); setPicks([]); setLocked(null); setScore(0); setStreak(0);
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden">
      <Toaster position="top-center" theme="dark" toastOptions={{ style: { background: "oklch(0.28 0.09 285 / 0.85)", border: "1px solid oklch(1 0 0 / 0.2)", backdropFilter: "blur(16px)", color: "white" } }} />
      <BackgroundBlobs />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col gap-8 px-5 py-8 sm:px-8">
        <Header />

        {stage === "setup" && (
          <SetupScreen
            name={name} setName={setName}
            grade={grade} setGrade={setGrade}
            subject={subject} setSubject={setSubject}
            topic={topic} setTopic={setTopic}
            exam={exam} setExam={setExam}
            loading={loading}
            onStart={() => startGame(false)}
            onRandom={() => startGame(true)}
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
            onPick={pick}
            onNext={nextLevel}
          />
        )}

        {stage === "results" && (
          <ResultsScreen
            name={name}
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
      <div className="liquid-blob animate-blob right-[-8%] top-[30%] h-[500px] w-[500px]" style={{ background: "linear-gradient(135deg, oklch(0.8 0.15 210), oklch(0.85 0.14 165))", animationDelay: "-6s" }} />
      <div className="liquid-blob animate-blob bottom-[-15%] left-[30%] h-[520px] w-[520px]" style={{ background: "linear-gradient(135deg, oklch(0.85 0.16 100), oklch(0.82 0.15 30))", animationDelay: "-12s" }} />
    </>
  );
}

function Header() {
  return (
    <header className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="glass-strong flex h-12 w-12 items-center justify-center rounded-2xl text-2xl">🦄</div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            <span className="text-gradient">LearnQuest</span>
          </h1>
          <p className="text-xs text-white/60">Play. Learn. Level up.</p>
        </div>
      </div>
      <span className="glass hidden rounded-full px-3 py-1.5 text-xs text-white/80 sm:inline">✨ 5 levels · AI-crafted · Any topic</span>
    </header>
  );
}

/* ─────────────────────────  SETUP  ───────────────────────── */

function SetupScreen(props: {
  name: string; setName: (v: string) => void;
  grade: string; setGrade: (v: string) => void;
  subject: string; setSubject: (v: string) => void;
  topic: string; setTopic: (v: string) => void;
  exam: string; setExam: (v: string) => void;
  loading: boolean;
  onStart: () => void; onRandom: () => void;
}) {
  return (
    <section className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
      <div className="glass-strong animate-pop relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <h2 className="text-3xl font-bold leading-tight sm:text-4xl">
          Hey there! Ready to <span className="text-gradient">learn something new?</span>
        </h2>
        <p className="mt-3 max-w-lg text-white/70">
          Tell us a little about you and pick a concept. Our AI mentor builds a bite-size 5-level game just for you.
        </p>

        <div className="mt-6 grid gap-4">
          <Field label="🧑‍🚀 Your name">
            <input
              value={props.name}
              onChange={e => props.setName(e.target.value)}
              placeholder="e.g. Ada"
              className="glass w-full rounded-xl bg-transparent px-4 py-3 text-white placeholder-white/40 outline-none ring-primary/40 focus:ring-2"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="🎓 Grade / Level">
              <Select value={props.grade} onChange={props.setGrade} options={GRADES} />
            </Field>
            <Field label="📚 Subject">
              <Select value={props.subject} onChange={props.setSubject} options={SUBJECTS} />
            </Field>
          </div>

          <Field label="💡 Topic or concept">
            <input
              value={props.topic}
              onChange={e => props.setTopic(e.target.value)}
              placeholder="e.g. Photosynthesis, Fractions, French Revolution…"
              className="glass w-full rounded-xl bg-transparent px-4 py-3 text-white placeholder-white/40 outline-none ring-primary/40 focus:ring-2"
            />
          </Field>

          <Field label="🎯 Exam you're prepping for (optional)">
            <Select value={props.exam} onChange={props.setExam} options={EXAMS} />
          </Field>

          <div className="mt-2 flex flex-wrap gap-3">
            <button
              disabled={props.loading}
              onClick={props.onStart}
              className="group relative overflow-hidden rounded-2xl bg-gradient-to-r from-fuchsia-400 via-pink-400 to-orange-300 px-6 py-3.5 font-bold text-neutral-900 shadow-[0_10px_30px_-8px_oklch(0.7_0.2_330/0.7)] transition hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60"
            >
              <span className="absolute inset-y-0 -left-1/3 w-1/3 skew-x-12 bg-white/40" style={{ animation: "shine 2.5s ease-in-out infinite" }} />
              {props.loading ? "Crafting your quest…" : "🚀 Start My Quest"}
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
        {options.map(o => <option key={o} value={o} className="bg-[oklch(0.25_0.08_285)] text-white">{o}</option>)}
      </select>
    </div>
  );
}

function MascotCard({ name }: { name: string }) {
  return (
    <div className="glass-strong animate-pop relative overflow-hidden rounded-3xl p-6 text-center">
      <div className="animate-floaty mx-auto flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-yellow-200 via-pink-300 to-purple-400 text-6xl shadow-[0_20px_60px_-10px_oklch(0.7_0.2_330/0.6)]">
        <span className="drop-shadow-lg">🦊</span>
      </div>
      <div className="pointer-events-none absolute left-6 top-6 text-2xl animate-sparkle">✨</div>
      <div className="pointer-events-none absolute right-8 top-10 text-xl animate-sparkle" style={{ animationDelay: "0.6s" }}>⭐</div>
      <div className="pointer-events-none absolute bottom-10 left-10 text-xl animate-sparkle" style={{ animationDelay: "1s" }}>💫</div>
      <h3 className="mt-4 text-xl font-bold">Meet Foxy, your buddy</h3>
      <p className="mt-1 text-sm text-white/70">
        {name ? `Great to meet you, ${name}! ` : ""}Foxy will cheer you on through every level.
      </p>
    </div>
  );
}

function QuickTips() {
  const tips = [
    { icon: "🎯", title: "Progressive levels", body: "Start gentle, ramp up to master — the sweet spot for real learning." },
    { icon: "💡", title: "Solutions unlocked", body: "Every level ends with a friendly explanation, not just a right/wrong." },
    { icon: "🧠", title: "Fun facts inside", body: "Tiny memory hooks that make concepts stick." },
  ];
  return (
    <div className="glass rounded-3xl p-5">
      <h4 className="mb-3 text-sm font-bold uppercase tracking-wider text-white/70">Why it works</h4>
      <ul className="space-y-3">
        {tips.map(t => (
          <li key={t.title} className="flex gap-3">
            <span className="text-xl">{t.icon}</span>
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

/* ─────────────────────────  PLAY  ───────────────────────── */

function PlayScreen(props: {
  name: string;
  questions: Question[]; current: number; locked: number | null;
  score: number; streak: number;
  onPick: (i: number) => void; onNext: () => void;
}) {
  const q = props.questions[props.current];
  const meta = DIFF_META[q.difficulty] ?? DIFF_META.easy;
  const total = props.questions.length;
  const progress = ((props.current + (props.locked !== null ? 1 : 0)) / total) * 100;
  const right = props.locked !== null && props.locked === q.answerIndex;

  return (
    <section className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="glass-strong animate-pop rounded-3xl p-6 sm:p-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className={cn("inline-flex items-center gap-2 rounded-full bg-gradient-to-r px-3 py-1.5 text-sm font-bold text-neutral-900", meta.color)}>
            <span>{meta.icon}</span> Level {q.level} · {meta.label}
          </div>
          <div className="flex items-center gap-2 text-sm text-white/70">
            <span>Level {props.current + 1} of {total}</span>
          </div>
        </div>

        <div className="mb-6 h-2 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-fuchsia-400 to-teal-300 transition-all duration-500" style={{ width: `${progress}%` }} />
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
                  "hover:scale-[1.01] hover:bg-white/15 active:scale-[0.99]",
                  isCorrect && "bg-emerald-400/25 ring-2 ring-emerald-300",
                  isWrong && "bg-rose-400/25 ring-2 ring-rose-300",
                  props.locked !== null && "cursor-not-allowed",
                )}
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/15 font-bold">
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="pt-1 text-white/95">{opt}</span>
                  {isCorrect && <span className="ml-auto text-2xl">✅</span>}
                  {isWrong && <span className="ml-auto text-2xl">❌</span>}
                </div>
              </button>
            );
          })}
        </div>

        {props.locked !== null && (
          <div className="animate-pop mt-6 rounded-2xl border border-white/15 bg-white/10 p-5">
            <div className="mb-2 flex items-center gap-2 text-lg font-bold">
              {right ? "🎉 You got it!" : "💡 Let's break it down"}
            </div>
            <p className="text-white/85">{q.explanation}</p>
            {q.funFact && (
              <p className="mt-3 rounded-xl bg-white/10 p-3 text-sm text-white/80">
                <span className="font-semibold text-yellow-200">Fun fact · </span>{q.funFact}
              </p>
            )}
            <div className="mt-4 flex justify-end">
              <button
                onClick={props.onNext}
                className="rounded-2xl bg-gradient-to-r from-teal-300 to-sky-300 px-5 py-2.5 font-bold text-neutral-900 shadow-lg transition hover:scale-[1.03] active:scale-[0.98]"
              >
                {props.current + 1 >= total ? "See results →" : "Next level →"}
              </button>
            </div>
          </div>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        <div className="glass rounded-3xl p-5 text-center">
          <div className="animate-floaty mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-yellow-200 via-pink-300 to-purple-400 text-5xl">
            <span className={cn(right && "animate-wiggle")}>🦊</span>
          </div>
          <p className="mt-3 text-sm text-white/80">
            {props.locked === null
              ? `You've got this, ${props.name || "friend"}!`
              : right ? "Woohoo! Onto the next 🚀" : "No worries — mistakes = XP."}
          </p>
        </div>
        <StatCard label="Score"  value={props.score}   accent="from-fuchsia-400 to-pink-300" icon="⭐" />
        <StatCard label="Streak" value={props.streak}  accent="from-amber-300 to-orange-300" icon="🔥" />
        <StatCard label="Level"  value={`${props.current + 1}/${total}`} accent="from-teal-300 to-sky-300" icon="🎮" />
      </aside>
    </section>
  );
}

function StatCard({ label, value, accent, icon }: { label: string; value: number | string; accent: string; icon: string }) {
  return (
    <div className="glass flex items-center gap-4 rounded-2xl p-4">
      <div className={cn("flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-2xl", accent)}>{icon}</div>
      <div>
        <div className="text-xs uppercase tracking-wider text-white/60">{label}</div>
        <div className="text-xl font-bold">{value}</div>
      </div>
    </div>
  );
}

/* ─────────────────────────  RESULTS  ───────────────────────── */

function ResultsScreen(props: {
  name: string; questions: Question[]; picks: number[]; score: number; onRestart: () => void;
}) {
  const correct = props.questions.filter((q, i) => props.picks[i] === q.answerIndex).length;
  const total = props.questions.length;
  const pct = Math.round((correct / total) * 100);
  const grade = useMemo(() => {
    if (pct >= 90) return { title: "Legend 👑", body: "You didn't just play — you owned it." };
    if (pct >= 70) return { title: "Sharp Mind 💎", body: "Great instincts. A little polish and you're unstoppable." };
    if (pct >= 40) return { title: "Rising Star ⭐", body: "Solid start — the solutions below are your cheat code." };
    return { title: "Brave Explorer 🌱", body: "The bravest move is showing up. Read the solutions and try again!" };
  }, [pct]);

  return (
    <section className="animate-pop grid gap-6">
      <div className="glass-strong overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="grid gap-6 sm:grid-cols-[auto_1fr_auto] sm:items-center">
          <div className="animate-floaty mx-auto flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-yellow-200 via-pink-300 to-purple-400 text-6xl">🦊</div>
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
          <button onClick={props.onRestart} className="rounded-2xl bg-gradient-to-r from-fuchsia-400 to-pink-400 px-6 py-3 font-bold text-neutral-900 transition hover:scale-[1.02]">
            🔁 Play Again
          </button>
          <button
            onClick={() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" })}
            className="glass rounded-2xl px-6 py-3 font-semibold"
          >
            📖 Read All Solutions
          </button>
        </div>
      </div>

      <div className="glass rounded-3xl p-6 sm:p-8">
        <h3 className="mb-4 text-xl font-bold">Full Solutions & Explanations</h3>
        <ol className="space-y-4">
          {props.questions.map((q, i) => {
            const pick = props.picks[i];
            const right = pick === q.answerIndex;
            return (
              <li key={i} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="mb-2 flex items-center gap-2 text-sm text-white/70">
                  <span>{DIFF_META[q.difficulty]?.icon} Level {q.level}</span>
                  <span>·</span>
                  <span className={right ? "text-emerald-300" : "text-rose-300"}>{right ? "Correct" : "Missed"}</span>
                </div>
                <div className="font-semibold">{q.question}</div>
                <div className="mt-2 grid gap-1 text-sm">
                  {q.options.map((o, oi) => (
                    <div key={oi} className={cn(
                      "rounded-lg px-3 py-1.5",
                      oi === q.answerIndex && "bg-emerald-400/20 text-emerald-100",
                      oi === pick && oi !== q.answerIndex && "bg-rose-400/20 text-rose-100",
                    )}>
                      {String.fromCharCode(65 + oi)}. {o}
                      {oi === q.answerIndex && " ✅"}
                      {oi === pick && oi !== q.answerIndex && " ← your pick"}
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-white/85"><span className="font-semibold text-yellow-200">Solution · </span>{q.explanation}</p>
                {q.funFact && <p className="mt-2 text-sm text-white/70">💡 {q.funFact}</p>}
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
    { icon: "⏱️", title: "Daily 5-min Sprint", body: "Bite-size sessions beat marathon cramming. Come back tomorrow for a fresh quest." },
    { icon: "🧩", title: "Concept Web", body: "Every topic links to related ones. Master fractions → unlock ratios → unlock proportions." },
    { icon: "🎧", title: "Focus Mode", body: "Soft ambient blobs, zero clutter. Deep-work vibes while you play." },
    { icon: "🏆", title: "Streaks & Badges", body: "Chain right answers to earn glowing badges (coming soon)." },
  ];
  return (
    <section className="mt-4">
      <h3 className="mb-4 text-sm font-bold uppercase tracking-widest text-white/60">Learn faster, remember longer</h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(it => (
          <div key={it.title} className="glass hover:glass-strong rounded-2xl p-5 transition">
            <div className="mb-2 text-3xl">{it.icon}</div>
            <div className="font-bold">{it.title}</div>
            <p className="mt-1 text-sm text-white/70">{it.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
