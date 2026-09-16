import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast, Toaster } from "sonner";
import jsPDF from "jspdf";
import { z } from "zod";
import { EXAM_BANKS, getExamBank, type ExamBlueprint } from "@/lib/syllabus-banks";

export const Route = createFileRoute("/study-plan")({
  component: StudyPlanPage,
  head: () => ({
    meta: [
      { title: "Study Plan Builder — LearnQuest" },
      { name: "description", content: "Enter your exam, target score and daily study hours to get a day-by-day topic schedule with revision days, progress tracking and a printable plan." },
      { property: "og:title", content: "Study Plan Builder — LearnQuest" },
      { property: "og:description", content: "Turn your exam, target score and study hours into a daily topic schedule you can tick off." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

/* ---------------------------------- data ---------------------------------- */

const EXAM_OPTIONS = Object.keys(EXAM_BANKS);
const PLAN_KEY = "learnquest:studyplan:v1";
const THEME_KEY = "learnquest:theme:v1";
type ThemeMode = "light" | "dark" | "amoled";

const FormSchema = z.object({
  exam: z.string().trim().min(1, "Pick an exam"),
  targetScore: z.number().int().min(10, "Target score must be at least 10%").max(100, "Target score cannot exceed 100%"),
  hoursPerDay: z.number().min(0.5, "At least 30 minutes a day").max(14, "Keep it under 14 hours a day"),
  days: z.number().int().min(3, "Plan at least 3 days").max(365, "Plan at most 365 days"),
  restDay: z.boolean(),
});
type PlanForm = z.infer<typeof FormSchema>;

type Block = { subject: string; unit: string; minutes: number; kind: "learn" | "revise" };
type PlanDay = { day: number; date: string; label: string; blocks: Block[]; questionTarget: number; rest: boolean };
type SavedPlan = { form: PlanForm; days: PlanDay[]; done: number[]; createdAt: number };

function safeLoad<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; }
  catch { return fallback; }
}
function safeSave(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* quota */ }
}

/* -------------------------------- scheduling ------------------------------- */

/** Every syllabus unit of the exam, interleaved across subjects so no subject is starved. */
function unitQueue(bank: ExamBlueprint): { subject: string; unit: string }[] {
  const lists = bank.subjects
    .map(s => ({ subject: s, units: bank.units[s] ?? [] }))
    .filter(l => l.units.length > 0);
  const out: { subject: string; unit: string }[] = [];
  const max = Math.max(0, ...lists.map(l => l.units.length));
  for (let i = 0; i < max; i++) {
    for (const l of lists) {
      const u = l.units[i];
      if (u) out.push({ subject: l.subject, unit: u });
    }
  }
  return out;
}

function buildPlan(form: PlanForm): PlanDay[] {
  const bank = getExamBank(form.exam);
  if (!bank) return [];
  const queue = unitQueue(bank);
  if (queue.length === 0) return [];

  // Ambition drives intensity: a higher target means more revision and more practice questions.
  const ambition = (form.targetScore - 10) / 90;            // 0 .. 1
  const reviseShare = 0.2 + ambition * 0.3;                  // 20% .. 50% of daily time on revision
  const dailyMinutes = Math.round(form.hoursPerDay * 60);
  const perUnitMinutes = Math.max(25, Math.min(75, Math.round(35 + ambition * 30)));

  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const days: PlanDay[] = [];
  let qi = 0;
  const learned: { subject: string; unit: string }[] = [];

  for (let d = 0; d < form.days; d++) {
    const date = new Date(start.getTime() + d * 86400000);
    const dateStr = date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
    const isRest = form.restDay && date.getDay() === 0;
    const lastStretch = d >= form.days - Math.max(2, Math.round(form.days * 0.12));

    if (isRest) {
      days.push({
        day: d + 1, date: dateStr, label: "Rest & light recall",
        blocks: learned.slice(-2).map(u => ({ ...u, minutes: 20, kind: "revise" as const })),
        questionTarget: 10, rest: true,
      });
      continue;
    }

    const reviseMinutes = lastStretch ? dailyMinutes : Math.round(dailyMinutes * reviseShare);
    const learnMinutes = Math.max(0, dailyMinutes - reviseMinutes);
    const blocks: Block[] = [];

    // New topics for today.
    let spent = 0;
    while (spent + perUnitMinutes <= learnMinutes && qi < queue.length) {
      const item = queue[qi++];
      blocks.push({ ...item, minutes: perUnitMinutes, kind: "learn" });
      learned.push(item);
      spent += perUnitMinutes;
    }
    if (blocks.length === 0 && learnMinutes >= 20 && qi < queue.length) {
      const item = queue[qi++];
      blocks.push({ ...item, minutes: learnMinutes, kind: "learn" });
      learned.push(item);
    }

    // Revision: spaced pull from what's already covered, never the same unit twice in a day.
    const pool = learned.length ? learned : queue.slice(0, 3);
    const reviseSlots = Math.max(1, Math.round(reviseMinutes / 25));
    const offsets = [1, 3, 7, 14, 21, 30];
    const used = new Set<string>();
    for (let r = 0; r < reviseSlots; r++) {
      const back = offsets[r % offsets.length] + Math.floor(r / offsets.length);
      let item: { subject: string; unit: string } | undefined;
      for (let t = 0; t < pool.length; t++) {
        const cand = pool[(pool.length - back - t + pool.length * 4) % pool.length];
        if (cand && !used.has(`${cand.subject}|${cand.unit}`)) { item = cand; break; }
      }
      if (!item) break;
      used.add(`${item.subject}|${item.unit}`);
      blocks.push({ ...item, minutes: Math.max(15, Math.round(reviseMinutes / reviseSlots)), kind: "revise" });
    }


    days.push({
      day: d + 1,
      date: dateStr,
      label: lastStretch ? "Final revision sprint" : qi >= queue.length ? "Consolidate & practise" : "New topics + revision",
      blocks,
      questionTarget: Math.round((10 + ambition * 30) * Math.max(0.5, form.hoursPerDay / 2)),
      rest: false,
    });
  }
  return days;
}

/* ---------------------------------- page ---------------------------------- */

function StudyPlanPage() {
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const [exam, setExam] = useState(EXAM_OPTIONS[0]);
  const [targetScore, setTargetScore] = useState("85");
  const [hoursPerDay, setHoursPerDay] = useState("3");
  const [days, setDays] = useState("30");
  const [restDay, setRestDay] = useState(true);
  const [plan, setPlan] = useState<SavedPlan | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    setTheme(safeLoad<ThemeMode>(THEME_KEY, "dark"));
    const saved = safeLoad<SavedPlan | null>(PLAN_KEY, null);
    if (saved?.days?.length) {
      setPlan(saved);
      setExam(saved.form.exam);
      setTargetScore(String(saved.form.targetScore));
      setHoursPerDay(String(saved.form.hoursPerDay));
      setDays(String(saved.form.days));
      setRestDay(saved.form.restDay);
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const el = document.documentElement;
    el.classList.remove("theme-light", "theme-dark", "theme-amoled");
    el.classList.add(`theme-${theme}`);
    el.classList.toggle("dark", theme !== "light");
  }, [theme]);

  const bank = getExamBank(exam);

  function generate() {
    const parsed = FormSchema.safeParse({
      exam,
      targetScore: Number(targetScore),
      hoursPerDay: Number(hoursPerDay),
      days: Number(days),
      restDay,
    });
    if (!parsed.success) {
      const msgs = parsed.error.issues.map(i => i.message);
      setErrors(msgs);
      toast.error(msgs[0]);
      return;
    }
    setErrors([]);
    const built = buildPlan(parsed.data);
    if (built.length === 0) {
      toast.error("No syllabus found for that exam yet. Try another one.");
      return;
    }
    const next: SavedPlan = { form: parsed.data, days: built, done: [], createdAt: Date.now() };
    setPlan(next);
    safeSave(PLAN_KEY, next);
    toast.success(`Plan ready — ${built.length} days scheduled.`);
  }

  function toggleDone(day: number) {
    if (!plan) return;
    const done = plan.done.includes(day) ? plan.done.filter(d => d !== day) : [...plan.done, day];
    const next = { ...plan, done };
    setPlan(next);
    safeSave(PLAN_KEY, next);
  }

  function clearPlan() {
    setPlan(null);
    safeSave(PLAN_KEY, null);
    toast.success("Plan cleared.");
  }

  const stats = useMemo(() => {
    if (!plan) return null;
    const totalMinutes = plan.days.reduce((a, d) => a + d.blocks.reduce((s, b) => s + b.minutes, 0), 0);
    const uniqueUnits = new Set(plan.days.flatMap(d => d.blocks.filter(b => b.kind === "learn").map(b => `${b.subject}|${b.unit}`)));
    const bankUnits = bank ? bank.subjects.reduce((a, s) => a + (bank.units[s]?.length ?? 0), 0) : 0;
    return {
      hours: Math.round(totalMinutes / 60),
      units: uniqueUnits.size,
      coverage: bankUnits ? Math.round((uniqueUnits.size / bankUnits) * 100) : 100,
      progress: Math.round((plan.done.length / plan.days.length) * 100),
    };
  }, [plan, bank]);

  function downloadPdf() {
    if (!plan) return;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const M = 44, W = 595 - M * 2;
    let y = M;
    const line = (text: string, size = 10, bold = false, gap = 4) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(size);
      for (const l of doc.splitTextToSize(pdfSafe(text), W)) {
        if (y > 800) { doc.addPage(); y = M; }
        doc.text(l, M, y);
        y += size + gap;
      }
    };
    line("LearnQuest - Study Plan", 18, true, 8);
    line(`Exam: ${plan.form.exam}${bank ? ` (${bank.label})` : ""}`, 11, true);
    line(`Target score: ${plan.form.targetScore}%  -  Study hours/day: ${plan.form.hoursPerDay}  -  Duration: ${plan.form.days} days`);
    if (stats) line(`Total scheduled study: ${stats.hours} hours  -  Syllabus units covered: ${stats.units} (${stats.coverage}%)`);
    y += 8;
    for (const d of plan.days) {
      line(`Day ${d.day} - ${d.date} - ${d.label}${plan.done.includes(d.day) ? " [done]" : ""}`, 12, true, 3);
      for (const b of d.blocks) {
        line(`  ${b.kind === "learn" ? "Learn" : "Revise"}: ${b.subject} - ${b.unit} (${b.minutes} min)`, 10, false, 2);
      }
      line(`  Practice target: ${d.questionTarget} questions`, 10, false, 6);
    }
    doc.save(`study-plan-${plan.form.exam.replace(/\W+/g, "-").toLowerCase()}.pdf`);
    toast.success("Study plan downloaded.");
  }

  return (
    <div className="relative min-h-screen w-full overflow-hidden">
      <Toaster position="top-center" theme={theme === "light" ? "light" : "dark"} toastOptions={{ style: { background: "var(--popover)", border: "1px solid var(--glass-border)", backdropFilter: "blur(16px)", color: "var(--foreground)" } }} />
      <div className="liquid-blob animate-blob left-[-10%] top-[-10%] h-[420px] w-[420px]" />
      <div className="liquid-blob animate-blob right-[-8%] top-[30%] h-[500px] w-[500px]" style={{ background: "linear-gradient(135deg, oklch(0.85 0.04 200), oklch(0.78 0.02 230))", animationDelay: "-6s" }} />

      <main className="relative z-10 mx-auto flex min-h-screen max-w-5xl flex-col gap-8 px-5 py-8 sm:px-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="glass-strong flex h-12 w-12 items-center justify-center rounded-2xl text-2xl">🗓️</div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl"><span className="text-gradient">Study Plan</span></h1>
              <p className="text-xs text-white/60">Exam · target score · hours → a daily topic schedule</p>
            </div>
          </div>
          <Link to="/" className="glass rounded-xl px-4 py-2.5 text-sm font-semibold">← Back to quests</Link>
        </header>

        <section className="glass-strong animate-pop rounded-3xl p-6 sm:p-8">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-white/80">Exam</span>
              <div className="glass rounded-xl">
                <select
                  value={exam}
                  onChange={e => setExam(e.target.value)}
                  className="w-full appearance-none rounded-xl bg-transparent px-4 py-3 text-white outline-none ring-primary/40 focus:ring-2"
                >
                  {EXAM_OPTIONS.map(o => <option key={o} value={o} className="bg-[oklch(0.25_0.012_240)] text-white">{o}</option>)}
                </select>
              </div>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-white/80">Target score (%)</span>
              <input
                type="number" min={10} max={100} inputMode="numeric" maxLength={3}
                value={targetScore} onChange={e => setTargetScore(e.target.value.slice(0, 3))}
                className="glass w-full rounded-xl bg-transparent px-4 py-3 text-white placeholder-white/40 outline-none ring-primary/40 focus:ring-2"
                placeholder="85"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-white/80">Study hours per day</span>
              <input
                type="number" min={0.5} max={14} step={0.5} inputMode="decimal" maxLength={4}
                value={hoursPerDay} onChange={e => setHoursPerDay(e.target.value.slice(0, 4))}
                className="glass w-full rounded-xl bg-transparent px-4 py-3 text-white placeholder-white/40 outline-none ring-primary/40 focus:ring-2"
                placeholder="3"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-white/80">Days until exam</span>
              <input
                type="number" min={3} max={365} inputMode="numeric" maxLength={3}
                value={days} onChange={e => setDays(e.target.value.slice(0, 3))}
                className="glass w-full rounded-xl bg-transparent px-4 py-3 text-white placeholder-white/40 outline-none ring-primary/40 focus:ring-2"
                placeholder="30"
              />
            </label>
          </div>

          <label className="mt-4 flex items-center gap-3 text-sm text-white/80">
            <input type="checkbox" checked={restDay} onChange={e => setRestDay(e.target.checked)} className="h-4 w-4 accent-[var(--primary)]" />
            Keep Sundays light (rest & recall only)
          </label>

          {bank && (
            <p className="mt-3 text-sm text-white/60">
              {bank.label} · {bank.subjects.length} subjects · {bank.subjects.reduce((a, s) => a + (bank.units[s]?.length ?? 0), 0)} syllabus units · real paper: {bank.paper.questions} questions in {bank.paper.durationMin} min
            </p>
          )}

          {errors.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-red-300">
              {errors.map(e => <li key={e}>• {e}</li>)}
            </ul>
          )}

          <div className="mt-5 flex flex-wrap gap-3">
            <button onClick={generate} className="glass rounded-2xl px-6 py-3.5 font-semibold text-white transition hover:scale-[1.02] active:scale-[0.98]">
              Build my study plan
            </button>
            {plan && (
              <>
                <button onClick={downloadPdf} className="glass rounded-2xl px-6 py-3.5 font-semibold text-white transition hover:scale-[1.02] active:scale-[0.98]">
                  Download PDF
                </button>
                <button onClick={clearPlan} className="glass rounded-2xl px-6 py-3.5 font-semibold text-white/80 transition hover:scale-[1.02] active:scale-[0.98]">
                  Clear plan
                </button>
              </>
            )}
          </div>
        </section>

        {plan && stats && (
          <>
            <section className="glass rounded-3xl p-6">
              <div className="grid gap-4 sm:grid-cols-4">
                <Stat label="Days planned" value={String(plan.days.length)} />
                <Stat label="Total study" value={`${stats.hours} h`} />
                <Stat label="Syllabus covered" value={`${stats.coverage}%`} />
                <Stat label="Days completed" value={`${plan.done.length}/${plan.days.length}`} />
              </div>
              <div className="mt-5 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full rounded-full bg-[var(--primary)] transition-all" style={{ width: `${stats.progress}%` }} />
              </div>
              <p className="mt-2 text-xs text-white/55">
                Target {plan.form.targetScore}% · {plan.form.hoursPerDay} h/day · revision weight rises with your target, and the last days are full revision sprints.
              </p>
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-bold">Daily schedule</h2>
              {plan.days.map(d => {
                const done = plan.done.includes(d.day);
                return (
                  <article key={d.day} className={`glass rounded-2xl p-5 transition ${done ? "opacity-60" : ""}`}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold">Day {d.day} · {d.date}</div>
                        <div className="text-xs text-white/60">{d.label} · practice {d.questionTarget} questions</div>
                      </div>
                      <button
                        onClick={() => toggleDone(d.day)}
                        aria-pressed={done}
                        className="glass rounded-xl px-4 py-2 text-sm font-semibold"
                      >
                        {done ? "✓ Done" : "Mark done"}
                      </button>
                    </div>
                    <ul className="mt-3 space-y-2">
                      {d.blocks.map((b, i) => (
                        <li key={`${b.unit}-${b.kind}-${i}`} className="glass flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-2.5 text-sm">
                          <span>
                            <span className="mr-2 rounded-full bg-white/10 px-2 py-0.5 text-xs">{b.kind === "learn" ? "Learn" : "Revise"}</span>
                            <span className="text-white/60">{b.subject}</span> · {b.unit}
                          </span>
                          <span className="text-xs text-white/55">{b.minutes} min</span>
                        </li>
                      ))}
                      {d.blocks.length === 0 && <li className="text-sm text-white/55">Free recall — skim your notes and past mistakes.</li>}
                    </ul>
                  </article>
                );
              })}
            </section>
          </>
        )}

        <footer className="mt-auto pt-6 text-center text-xs text-white/50">Plans are saved on this device · Powered by playful AI</footer>
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass rounded-2xl p-4">
      <div className="text-xs text-white/60">{label}</div>
      <div className="mt-1 text-xl font-bold">{value}</div>
    </div>
  );
}

/** jsPDF built-in fonts are Latin-1 only. */
function pdfSafe(s: string) {
  return s
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2022\u25CF]/g, "*")
    .replace(/\u2026/g, "...")
    .replace(/[\u2713\u2714]/g, "(done)")
    .replace(/\u00B7/g, "-")
    .replace(/[\u2192\u27F6\u21D2]/g, " -> ")
    .replace(/\u00B0/g, " deg")
    .replace(/[^\x00-\xFF]/g, "")
    .replace(/[ \t]{2,}/g, " ");
}
