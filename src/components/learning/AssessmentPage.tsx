/**
 * Avaliação final do curso (Etapa 6): /cursos/$id/avaliacao
 *
 * Etapas da tela: introdução → questões (uma por vez) → revisão → resultado.
 * Regras (definidas no banco, por avaliação — dá para mudar sem mexer aqui):
 *  - nota mínima (passing_score, hoje 6) e espera entre tentativas (cooldown_minutes);
 *  - tentativas ilimitadas; vale a maior nota;
 *  - a correção é feita no servidor e NÃO devolve a alternativa correta.
 * As respostas ficam salvas no navegador até o envio (retoma se fechar a aba).
 */
import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  MessageSquare,
  PartyPopper,
  RotateCcw,
  XCircle,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useAuth } from "@/lib/auth";
import {
  clearAssessmentDraft,
  flattenContents,
  formatScore,
  learningErrorMessage,
  loadAssessmentDraft,
  modulesToReview,
  retakeWaitMinutes,
  saveAssessmentDraft,
  useAssessment,
  useAttempts,
  useCourse,
  useCourseProgress,
  useSubmitAssessment,
  type Assessment,
  type AssessmentAttempt,
  type AssessmentQuestion,
  type CourseWithModules,
} from "@/lib/learning";
import { cn } from "@/lib/utils";
import {
  ErrorState,
  LpBand,
  LpTitle,
  NotFoundState,
  PageSkeleton,
  ProgressBar,
  StateCard,
  cleanTitle,
} from "@/components/learning/common";
import { lpButton, lpButtonOutline } from "@/components/learning/common";
import { FeedbackDialog } from "@/components/learning/FeedbackDialog";

type Phase = "intro" | "quiz" | "review" | "result";

export function AssessmentPage({ courseId }: { courseId: string }) {
  const course = useCourse(courseId);
  const assessment = useAssessment(courseId);
  const progress = useCourseProgress();

  if (course.isLoading || assessment.isLoading || progress.isLoading) return <PageSkeleton />;
  if (course.error)
    return <ErrorState error={course.error} onRetry={() => void course.refetch()} />;
  if (assessment.error)
    return <ErrorState error={assessment.error} onRetry={() => void assessment.refetch()} />;
  if (!course.data || course.data.kind !== "course") return <NotFoundState kind="course" />;
  if (!assessment.data || assessment.data.questions.length === 0) {
    return (
      <StateCard
        icon={<ClipboardCheck className="h-8 w-8" />}
        title="Este curso ainda não tem avaliação"
        action={
          <Link to="/cursos/$id" params={{ id: courseId }} className={lpButton}>
            Voltar ao curso
          </Link>
        }
      />
    );
  }

  const row = progress.data?.find((p) => p.course_id === courseId);
  return (
    <AssessmentFlow
      course={course.data}
      assessment={assessment.data.assessment}
      questions={assessment.data.questions}
      ready={!!row?.completed_at}
      remaining={row ? row.total_required - row.completed_required : 0}
      bestScore={row?.best_score ?? null}
    />
  );
}

function AssessmentFlow({
  course,
  assessment,
  questions,
  ready,
  remaining,
  bestScore,
}: {
  course: CourseWithModules;
  assessment: Assessment;
  questions: AssessmentQuestion[];
  ready: boolean;
  remaining: number;
  bestScore: number | null;
}) {
  const { user } = useAuth();
  const attempts = useAttempts(assessment.id);
  const submit = useSubmitAssessment();
  const uid = user?.id ?? "";

  const [phase, setPhase] = useState<Phase>("intro");
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [current, setCurrent] = useState(0);
  const [result, setResult] = useState<AssessmentAttempt | null>(null);
  const [hasDraft, setHasDraft] = useState(false);

  // Relógio para atualizar o tempo de espera entre tentativas.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  // Rascunho salvo no navegador.
  useEffect(() => {
    if (!uid) return;
    const d = loadAssessmentDraft(uid, assessment.id);
    if (d && Object.keys(d.answers).length > 0) {
      setAnswers(d.answers);
      setCurrent(Math.min(d.current ?? 0, questions.length - 1));
      setHasDraft(true);
    }
  }, [uid, assessment.id, questions.length]);

  useEffect(() => {
    if (!uid || (phase !== "quiz" && phase !== "review")) return;
    saveAssessmentDraft(uid, assessment.id, { answers, current });
  }, [uid, assessment.id, answers, current, phase]);

  const list = attempts.data ?? [];
  const latest = list[0];
  // Limitado ao tempo configurado (evita "6 min" por diferença de relógio).
  const wait = Math.min(
    retakeWaitMinutes(latest?.created_at, assessment.cooldown_minutes, now),
    assessment.cooldown_minutes,
  );
  const nextAttempt = (latest?.attempt_number ?? 0) + 1;
  const answered = questions.filter((q) => answers[q.id] !== undefined).length;
  const passing = Number(assessment.passing_score);

  const start = () => {
    setHasDraft(false);
    setPhase("quiz");
  };
  const restart = () => {
    clearAssessmentDraft(uid, assessment.id);
    setAnswers({});
    setCurrent(0);
    setResult(null);
    setHasDraft(false);
    setPhase("quiz");
  };
  const send = () =>
    submit.mutate(
      { assessmentId: assessment.id, answers },
      {
        onSuccess: (attempt) => {
          setNow(new Date());
          clearAssessmentDraft(uid, assessment.id);
          setResult(attempt);
          setAnswers({});
          setCurrent(0);
          setPhase("result");
          window.scrollTo({ top: 0, behavior: "smooth" });
        },
        onError: (e) => toast.error(learningErrorMessage(e)),
      },
    );

  return (
    <>
      <Link
        to="/cursos/$id"
        params={{ id: course.id }}
        className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-lp-title/80 hover:text-lp-title"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> {cleanTitle(course.title)}
      </Link>
      <LpTitle icon={ClipboardCheck}>Avaliação final</LpTitle>

      {!ready ? (
        <section className="lp-panel grid justify-items-start gap-3 p-6">
          <p className="flex items-center gap-2 font-bold">
            <Lock className="h-5 w-5 text-lp-ink-soft" aria-hidden /> A avaliação ainda está
            bloqueada
          </p>
          <p className="text-sm text-lp-ink-soft">
            Conclua todos os módulos do curso para liberar.
            {remaining > 0 && (
              <strong className="text-lp-ink">
                {" "}
                Falta{remaining === 1 ? "" : "m"} {remaining}{" "}
                {remaining === 1 ? "conteúdo" : "conteúdos"}.
              </strong>
            )}
          </p>
          <Link to="/cursos/$id" params={{ id: course.id }} className={lpButton}>
            Voltar ao curso
          </Link>
        </section>
      ) : phase === "intro" ? (
        <Intro
          title={assessment.title}
          total={questions.length}
          passing={passing}
          attemptNumber={nextAttempt}
          bestScore={bestScore}
          wait={wait}
          hasDraft={hasDraft}
          answered={answered}
          latest={latest}
          onStart={start}
          onRestart={restart}
          onShowLatest={() => {
            if (latest) {
              setResult(latest);
              setPhase("result");
            }
          }}
        />
      ) : phase === "quiz" ? (
        <Quiz
          questions={questions}
          current={current}
          answers={answers}
          onAnswer={(qid, idx) => setAnswers((a) => ({ ...a, [qid]: idx }))}
          onMove={setCurrent}
          onFinish={() => setPhase("review")}
        />
      ) : phase === "review" ? (
        <Review
          questions={questions}
          answers={answers}
          sending={submit.isPending}
          onEdit={(i) => {
            setCurrent(i);
            setPhase("quiz");
          }}
          onSend={send}
        />
      ) : result ? (
        <Result
          course={course}
          questions={questions}
          attempt={result}
          passing={passing}
          bestScore={Math.max(bestScore ?? 0, Number(result.score))}
          wait={wait}
          onRetry={restart}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// 1. Introdução
// ---------------------------------------------------------------------------
function Intro({
  title,
  total,
  passing,
  attemptNumber,
  bestScore,
  wait,
  hasDraft,
  answered,
  latest,
  onStart,
  onRestart,
  onShowLatest,
}: {
  title: string;
  total: number;
  passing: number;
  attemptNumber: number;
  bestScore: number | null;
  wait: number;
  hasDraft: boolean;
  answered: number;
  latest: AssessmentAttempt | undefined;
  onStart: () => void;
  onRestart: () => void;
  onShowLatest: () => void;
}) {
  return (
    <section className="lp-panel grid gap-5 p-5 sm:p-6">
      <h2 className="font-lp text-xl font-bold">{title}</h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile label="Questões" value={String(total)} />
        <Tile label="Nota mínima" value={formatScore(passing)} />
        <Tile label="Tentativa" value={`${attemptNumber}ª`} />
        <Tile label="Melhor nota" value={formatScore(bestScore)} />
      </dl>
      <ul className="grid gap-1.5 text-sm text-lp-ink-soft">
        <li>• Responda uma questão por vez. Você pode voltar e mudar antes de enviar.</li>
        <li>• Não tem tempo limite. Suas respostas ficam salvas se você sair.</li>
        <li>• Pode refazer quantas vezes quiser. Vale a sua maior nota.</li>
      </ul>

      {wait > 0 ? (
        <p className="flex items-center gap-2 rounded-xl bg-lp-yellow p-3 text-sm font-semibold">
          <Clock className="h-5 w-5 shrink-0" aria-hidden />
          Você poderá fazer a próxima tentativa em {wait} {wait === 1 ? "minuto" : "minutos"}.
        </p>
      ) : hasDraft ? (
        <div className="grid gap-3 sm:flex">
          <button type="button" className={cn(lpButton, "h-12")} onClick={onStart}>
            Continuar de onde parei ({answered} de {total})
          </button>
          <button type="button" className={cn(lpButtonOutline, "h-12")} onClick={onRestart}>
            <RotateCcw className="h-4 w-4" aria-hidden /> Começar do zero
          </button>
        </div>
      ) : (
        <button type="button" className={cn(lpButton, "h-12 w-full sm:w-fit")} onClick={onStart}>
          {attemptNumber > 1 ? "Refazer avaliação" : "Começar"}{" "}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      )}

      {latest && (
        <button
          type="button"
          onClick={onShowLatest}
          className="w-fit text-sm font-semibold text-lp-orange-strong hover:underline"
        >
          Ver resultado da última tentativa (nota {formatScore(Number(latest.score))})
        </button>
      )}
    </section>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid justify-items-center gap-0.5 rounded-2xl bg-lp-peach px-2 py-3">
      <dt className="text-[11px]">{label}</dt>
      <dd className="text-xl font-bold">{value}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Questões (uma por vez)
// ---------------------------------------------------------------------------
function Quiz({
  questions,
  current,
  answers,
  onAnswer,
  onMove,
  onFinish,
}: {
  questions: AssessmentQuestion[];
  current: number;
  answers: Record<string, number>;
  onAnswer: (questionId: string, index: number) => void;
  onMove: (index: number) => void;
  onFinish: () => void;
}) {
  const q = questions[current]!;
  const last = current === questions.length - 1;
  const chosen = answers[q.id];

  return (
    <section className="lp-panel grid gap-5 p-5 sm:p-6" aria-labelledby="q-statement">
      <ProgressBar
        value={((current + 1) / questions.length) * 100}
        label={`Questão ${current + 1} de ${questions.length}`}
      />
      <h2 id="q-statement" className="font-lp text-xl leading-snug font-bold">
        {q.statement}
      </h2>
      <div role="radiogroup" aria-labelledby="q-statement" className="grid gap-3">
        {q.options.map((opt, i) => {
          const selected = chosen === i;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onAnswer(q.id, i)}
              className={cn(
                "flex min-h-14 items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors focus-visible:ring-2 focus-visible:ring-lp-orange focus-visible:outline-none",
                selected
                  ? "border-lp-orange bg-lp-orange text-lp-on-orange"
                  : "border-lp-track bg-lp-panel hover:border-lp-orange hover:bg-lp-yellow/40",
              )}
            >
              <span
                className={cn(
                  "grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold",
                  selected ? "bg-lp-yellow text-lp-orange-strong" : "bg-lp-peach text-lp-ink",
                )}
              >
                {String.fromCharCode(97 + i)}
              </span>
              <span className="font-semibold">{opt}</span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          className={lpButtonOutline}
          disabled={current === 0}
          onClick={() => onMove(current - 1)}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> Voltar
        </button>
        <button
          type="button"
          className={lpButton}
          onClick={() => (last ? onFinish() : onMove(current + 1))}
        >
          {last ? "Revisar respostas" : "Avançar"} <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 3. Revisão antes de enviar
// ---------------------------------------------------------------------------
function Review({
  questions,
  answers,
  sending,
  onEdit,
  onSend,
}: {
  questions: AssessmentQuestion[];
  answers: Record<string, number>;
  sending: boolean;
  onEdit: (index: number) => void;
  onSend: () => void;
}) {
  const blank = questions.filter((q) => answers[q.id] === undefined).length;
  return (
    <section className="lp-panel grid gap-4 p-5 sm:p-6">
      <h2 className="font-lp text-xl font-bold">Revise suas respostas</h2>
      {blank > 0 && (
        <p className="rounded-xl bg-lp-yellow p-3 text-sm font-semibold">
          {blank} {blank === 1 ? "questão está" : "questões estão"} sem resposta e{" "}
          {blank === 1 ? "contará" : "contarão"} como erro.
        </p>
      )}
      <ol className="grid gap-2">
        {questions.map((q, i) => {
          const a = answers[q.id];
          return (
            <li
              key={q.id}
              className="flex items-center gap-3 rounded-xl border border-lp-track p-3"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-lp-peach text-sm font-bold">
                {i + 1}
              </span>
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="truncate text-sm font-semibold">{q.statement}</span>
                <span
                  className={cn(
                    "text-xs",
                    a === undefined ? "font-bold text-red-600" : "text-lp-ink-soft",
                  )}
                >
                  {a === undefined
                    ? "Sem resposta"
                    : `Sua resposta: ${String.fromCharCode(97 + a)}) ${q.options[a]}`}
                </span>
              </span>
              <button
                type="button"
                onClick={() => onEdit(i)}
                className="shrink-0 text-sm font-semibold text-lp-orange-strong hover:underline"
              >
                Alterar
              </button>
            </li>
          );
        })}
      </ol>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <button type="button" className={cn(lpButton, "h-12")} disabled={sending}>
            {sending ? "Enviando..." : "Enviar respostas"}
          </button>
        </AlertDialogTrigger>
        <AlertDialogContent className="font-lp text-lp-ink">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-lp">Enviar respostas?</AlertDialogTitle>
            <AlertDialogDescription>
              Depois de enviar, não dá para mudar esta tentativa. Você poderá refazer a avaliação
              depois.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-full">Voltar</AlertDialogCancel>
            <AlertDialogAction className={lpButton} onClick={onSend}>
              Enviar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 4. Resultado (sem mostrar a alternativa correta)
// ---------------------------------------------------------------------------
function Result({
  course,
  questions,
  attempt,
  passing,
  bestScore,
  wait,
  onRetry,
}: {
  course: CourseWithModules;
  questions: AssessmentQuestion[];
  attempt: AssessmentAttempt;
  passing: number;
  bestScore: number;
  wait: number;
  onRetry: () => void;
}) {
  const score = Number(attempt.score);
  const byId = useMemo(() => new Map(questions.map((q) => [q.id, q])), [questions]);
  const correct = attempt.result.filter((r) => r.correct).length;
  const review = modulesToReview(attempt).flatMap((id) => {
    const m = course.modules.find((x) => x.id === id);
    return m ? [m] : [];
  });

  return (
    <>
      <section
        className={cn(
          "grid justify-items-center gap-3 rounded-2xl p-6 text-center shadow-sm",
          attempt.passed ? "bg-lp-orange text-lp-on-orange" : "lp-panel",
        )}
        aria-live="polite"
      >
        {attempt.passed ? (
          <PartyPopper className="h-12 w-12" aria-hidden />
        ) : (
          <Award className="h-12 w-12 text-lp-orange" aria-hidden />
        )}
        <p className="text-sm font-semibold">{attempt.attempt_number}ª tentativa · sua nota</p>
        <p className="font-lp text-6xl font-bold">{formatScore(score)}</p>
        <span
          className={cn(
            "rounded-full px-4 py-1 text-sm font-bold",
            attempt.passed ? "bg-lp-yellow text-lp-orange-strong" : "bg-red-100 text-red-700",
          )}
        >
          {attempt.passed ? "Aprovado! 🎉" : "Ainda não foi desta vez"}
        </span>
        <p className={cn("text-sm", attempt.passed ? "" : "text-lp-ink-soft")}>
          Nota mínima: {formatScore(passing)} · Você acertou {correct} de {attempt.result.length}
          {bestScore > score && ` · Sua melhor nota: ${formatScore(bestScore)}`}
        </p>
        {!attempt.passed && (
          <p className="max-w-md text-sm">
            Revise os módulos indicados abaixo e tente de novo. Você pode refazer quantas vezes
            quiser.
          </p>
        )}
      </section>

      <LpBand title="Correção">
        <ol className="lp-panel grid gap-2 p-4 sm:p-5">
          {attempt.result.map((r, i) => {
            const q = byId.get(r.question_id);
            return (
              <li key={r.question_id} className="flex items-start gap-3 rounded-xl p-2">
                {r.correct ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-hidden />
                ) : (
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden />
                )}
                <span className="grid gap-0.5">
                  <span className="text-sm font-semibold">
                    Questão {i + 1}: {q?.statement ?? "Questão removida"}
                  </span>
                  <span
                    className={cn(
                      "text-xs font-bold",
                      r.correct ? "text-emerald-700" : "text-red-700",
                    )}
                  >
                    {r.correct ? "Acertou" : r.chosen === null ? "Sem resposta" : "Errou"}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>

        {review.length > 0 && (
          <div className="lp-panel grid gap-3 p-4 sm:p-5">
            <h3 className="font-lp font-bold">Revise estes módulos</h3>
            <ul className="grid gap-2">
              {review.map((m) => {
                const first = flattenContents({ ...course, modules: [m] })[0];
                return (
                  <li key={m.id}>
                    {first ? (
                      <Link
                        to="/cursos/$id/conteudo/$conteudoId"
                        params={{ id: course.id, conteudoId: first.id }}
                        className="flex items-center gap-3 rounded-xl bg-lp-yellow p-3 text-sm font-semibold hover:bg-lp-yellow-strong"
                      >
                        <span className="grid h-8 w-8 place-items-center rounded-lg bg-lp-orange text-lp-on-orange">
                          {m.position}
                        </span>
                        {m.title}
                        <ArrowRight className="ml-auto h-4 w-4" aria-hidden />
                      </Link>
                    ) : (
                      <span className="text-sm">{m.title}</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </LpBand>

      <div className="grid gap-3 sm:flex sm:flex-wrap">
        <button
          type="button"
          className={cn(lpButton, "h-12")}
          disabled={wait > 0}
          onClick={onRetry}
        >
          <RotateCcw className="h-4 w-4" aria-hidden />
          {wait > 0 ? `Refazer em ${wait} min` : "Refazer avaliação"}
        </button>
        <Link to="/cursos/$id" params={{ id: course.id }} className={cn(lpButtonOutline, "h-12")}>
          Voltar ao curso
        </Link>
        <FeedbackDialog
          target={{ courseId: course.id, label: `Curso · ${cleanTitle(course.title)}` }}
          trigger={
            <button type="button" className={cn(lpButtonOutline, "h-12")}>
              <MessageSquare className="h-4 w-4" aria-hidden /> Avaliar o curso
            </button>
          }
        />
      </div>
    </>
  );
}
