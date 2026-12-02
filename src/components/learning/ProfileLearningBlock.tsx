/**
 * Bloco "Aprendizado" da tela de perfil (só artesão e admin).
 * Visual no padrão do design tutoriais.pdf: faixa "Continuar", blocos pêssego,
 * botões laranja. O contorno do bloco segue os outros blocos do perfil.
 */
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { BookOpen, ChevronRight, GraduationCap, Sparkles } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth";
import {
  KIND_LABEL,
  courseStatus,
  formatScore,
  learningErrorMessage,
  summarizeProgress,
  useCatalog,
  useCourseProgress,
  type CourseProgress,
  type CourseWithModules,
  type LearningKind,
} from "@/lib/learning";
import { cn } from "@/lib/utils";
import {
  CourseStatusBadge,
  ProgressBar,
  cleanTitle,
  listPath,
  lpButton,
} from "@/components/learning/common";
import { ContinueBanner, pickResume } from "@/components/learning/ContinueBanner";

export function ProfileLearningBlock() {
  const progress = useCourseProgress();
  const catalog = useCatalog();

  return (
    <section className="craft-card p-4 font-lp" aria-labelledby="aprendizado-title">
      <h2
        id="aprendizado-title"
        className="mb-4 flex items-center gap-2 font-lp-title text-2xl tracking-wide text-lp-ink uppercase dark:text-foreground"
      >
        <GraduationCap
          className="h-7 w-7 fill-lp-orange/25 text-lp-orange"
          strokeWidth={2.4}
          aria-hidden
        />
        Aprendizado
      </h2>

      {progress.isLoading || catalog.isLoading ? (
        <div className="grid gap-3" aria-busy="true" aria-label="Carregando aprendizado">
          <Skeleton className="h-20 w-full rounded-xl" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-28 rounded-2xl" />
          </div>
        </div>
      ) : progress.error || catalog.error ? (
        <div className="grid justify-items-start gap-2 rounded-xl bg-lp-yellow p-3 text-sm text-lp-ink">
          <p>
            Não foi possível carregar seu aprendizado.{" "}
            {learningErrorMessage(progress.error ?? catalog.error)}
          </p>
          <button
            type="button"
            className={cn(lpButton, "h-9 px-4")}
            onClick={() => {
              void progress.refetch();
              void catalog.refetch();
            }}
          >
            Tentar novamente
          </button>
        </div>
      ) : (
        <LearningContent rows={progress.data ?? []} courses={catalog.data ?? []} />
      )}
    </section>
  );
}

function LearningContent({
  rows,
  courses,
}: {
  rows: CourseProgress[];
  courses: CourseWithModules[];
}) {
  const { profile } = useAuth();
  const byId = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const resume = useMemo(() => pickResume(rows), [rows]);

  const onboarding = courses.find((c) => c.is_onboarding);
  const onboardingDone =
    profile?.onboarding_status === "completed" ||
    (!!onboarding && !!rows.find((r) => r.course_id === onboarding.id)?.completed_at);
  const graded = rows.filter((r) => r.kind === "course" && r.attempts > 0);
  const nothingStarted = !rows.some((r) => r.started_at || r.completed_required > 0);

  return (
    <div className="grid gap-4">
      {onboarding && !onboardingDone && (
        <div className="flex flex-col gap-3 rounded-xl bg-lp-yellow p-3 text-lp-ink sm:flex-row sm:items-center">
          <Sparkles className="h-6 w-6 shrink-0 text-lp-orange-strong" aria-hidden />
          <p className="flex-1 text-sm">
            <strong>Você ainda não viu o tour da plataforma.</strong> Leva poucos minutos e mostra
            onde fica cada coisa.
          </p>
          <Link to="/tutoriais/$id" params={{ id: onboarding.id }} className={cn(lpButton, "h-10")}>
            Ver agora
          </Link>
        </div>
      )}

      {resume ? (
        <ContinueBanner row={resume} showDetail />
      ) : nothingStarted ? (
        <p className="rounded-xl bg-lp-bg p-3 text-sm text-lp-ink dark:bg-muted dark:text-foreground">
          Comece seu primeiro curso e aprenda no seu ritmo. Seu progresso fica salvo aqui.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <KindCard kind="course" rows={rows} />
        <KindCard kind="tutorial" rows={rows} />
      </div>

      <div className="grid gap-2">
        <h3 className="font-lp text-sm font-bold">Minhas notas</h3>
        {graded.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma avaliação feita ainda.</p>
        ) : (
          <ul className="grid gap-1.5">
            {graded.map((r) => (
              <li key={r.course_id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">
                  {cleanTitle(byId.get(r.course_id)?.title ?? "Curso")}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <strong>{formatScore(r.best_score)}</strong>
                  <CourseStatusBadge status={courseStatus(r)} kind="course" />
                </span>
              </li>
            ))}
          </ul>
        )}
        <Link
          to="/cursos"
          search={{ aba: "notas" }}
          className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-lp-orange-strong hover:underline"
        >
          Ver histórico completo <ChevronRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

function KindCard({ kind, rows }: { kind: LearningKind; rows: CourseProgress[] }) {
  const s = summarizeProgress(rows, kind);
  const Icon = kind === "course" ? GraduationCap : BookOpen;
  return (
    <Link
      to={listPath(kind)}
      className="grid gap-2 rounded-2xl bg-lp-peach p-3 text-lp-ink transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-orange"
    >
      <span className="flex items-center gap-2 font-bold">
        <Icon className="h-4 w-4 text-lp-orange-strong" aria-hidden /> {KIND_LABEL[kind].plural}
      </span>
      <span className="text-xs">
        {s.completed} de {s.total} {kind === "course" ? "concluídos" : "vistos"}
        {s.inProgress > 0 && ` · ${s.inProgress} em andamento`}
      </span>
      <ProgressBar value={s.percent} label="Geral" />
    </Link>
  );
}
