/**
 * Bloco "Aprendizado" da tela de perfil (só artesão e admin).
 * Resumo de cursos/tutoriais, "continuar de onde parei", notas e aviso do tour.
 */
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { BookOpen, ChevronRight, GraduationCap, PlayCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth";
import {
  KIND_LABEL,
  courseStatus,
  formatScore,
  learningErrorMessage,
  nextContent,
  summarizeProgress,
  useCatalog,
  useContentProgress,
  useCourse,
  useCourseProgress,
  useModuleProgress,
  type CourseProgress,
  type CourseWithModules,
  type LearningKind,
} from "@/lib/learning";
import {
  CourseStatusBadge,
  ProgressBar,
  cleanTitle,
  contentPath,
  listPath,
} from "@/components/learning/common";

export function ProfileLearningBlock() {
  const progress = useCourseProgress();
  const catalog = useCatalog();

  return (
    <section className="craft-card p-4" aria-labelledby="aprendizado-title">
      <h2 id="aprendizado-title" className="section-title mb-3 flex items-center gap-2">
        <GraduationCap className="h-5 w-5" aria-hidden /> Aprendizado
      </h2>

      {progress.isLoading || catalog.isLoading ? (
        <div className="grid gap-3" aria-busy="true" aria-label="Carregando aprendizado">
          <Skeleton className="h-24 w-full" />
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </div>
        </div>
      ) : progress.error || catalog.error ? (
        <div className="grid justify-items-start gap-2 rounded-lg bg-muted/60 p-3 text-sm">
          <p>
            Não foi possível carregar seu aprendizado.{" "}
            {learningErrorMessage(progress.error ?? catalog.error)}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void progress.refetch();
              void catalog.refetch();
            }}
          >
            Tentar novamente
          </Button>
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
  const titleById = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  // Curso/tutorial acessado mais recentemente e ainda não concluído.
  const resume = useMemo(
    () =>
      rows
        .filter((r) => r.last_accessed_at && !r.completed_at)
        .sort((a, b) => (b.last_accessed_at ?? "").localeCompare(a.last_accessed_at ?? ""))[0],
    [rows],
  );

  const onboarding = courses.find((c) => c.is_onboarding);
  const onboardingDone =
    profile?.onboarding_status === "completed" ||
    (!!onboarding && !!rows.find((r) => r.course_id === onboarding.id)?.completed_at);
  const graded = rows.filter((r) => r.kind === "course" && r.attempts > 0);
  const nothingStarted = !rows.some((r) => r.started_at || r.completed_required > 0);

  return (
    <div className="grid gap-4">
      {onboarding && !onboardingDone && (
        <div className="flex flex-col gap-3 rounded-lg border border-gold bg-gold/15 p-3 sm:flex-row sm:items-center">
          <Sparkles className="h-6 w-6 shrink-0 text-primary" aria-hidden />
          <p className="flex-1 text-sm">
            <strong>Você ainda não viu o tour da plataforma.</strong> Leva poucos minutos e mostra
            onde fica cada coisa.
          </p>
          <Button asChild size="sm" className="h-10">
            <Link to="/tutoriais/$id" params={{ id: onboarding.id }}>
              Ver agora
            </Link>
          </Button>
        </div>
      )}

      {resume ? (
        <ResumeCard row={resume} />
      ) : nothingStarted ? (
        <p className="rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">
          Comece seu primeiro curso e aprenda no seu ritmo. Seu progresso fica salvo aqui.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3">
        <KindCard kind="course" rows={rows} />
        <KindCard kind="tutorial" rows={rows} />
      </div>

      <div className="grid gap-2">
        <h3 className="text-sm font-semibold">Minhas notas</h3>
        {graded.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma avaliação feita ainda.</p>
        ) : (
          <ul className="grid gap-1">
            {graded.map((r) => (
              <li key={r.course_id} className="flex items-center justify-between gap-2 text-sm">
                <span className="truncate">
                  {cleanTitle(titleById.get(r.course_id)?.title ?? "Curso")}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <strong>{formatScore(r.best_score)}</strong>
                  <CourseStatusBadge status={courseStatus(r)} />
                </span>
              </li>
            ))}
          </ul>
        )}
        <Link
          to="/cursos"
          search={{ aba: "notas" }}
          className="inline-flex w-fit items-center gap-1 text-sm text-primary hover:underline"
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
      className="grid gap-2 rounded-lg border border-border p-3 transition-colors hover:bg-accent"
    >
      <span className="flex items-center gap-2 font-semibold">
        <Icon className="h-4 w-4 text-primary" aria-hidden /> {KIND_LABEL[kind].plural}
      </span>
      <span className="text-xs text-muted-foreground">
        {s.completed} de {s.total} {kind === "course" ? "concluídos" : "vistos"}
        {s.inProgress > 0 && ` · ${s.inProgress} em andamento`}
      </span>
      <ProgressBar value={s.percent} label="Geral" />
    </Link>
  );
}

function ResumeCard({ row }: { row: CourseProgress }) {
  const course = useCourse(row.course_id);
  const modules = useModuleProgress(row.course_id);
  const contents = useContentProgress(course.data);

  if (!course.data || modules.isLoading || contents.isLoading) {
    return <Skeleton className="h-24 w-full" />;
  }
  const unlocked = new Set((modules.data ?? []).filter((m) => m.unlocked).map((m) => m.module_id));
  const target = nextContent(
    course.data,
    contents.data ?? new Map(),
    row.last_content_id,
    unlocked,
  );
  if (!target) return null;
  const mod = course.data.modules.find((m) => m.id === target.module_id);

  return (
    <div className="grid gap-3 rounded-lg bg-primary/5 p-3 ring-1 ring-primary/20">
      <div className="grid gap-0.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-primary">
          Continuar de onde parei
        </span>
        <span className="font-semibold leading-tight">{cleanTitle(course.data.title)}</span>
        <span className="text-xs text-muted-foreground">
          {mod && `Módulo ${mod.position} · `}
          {target.title}
        </span>
      </div>
      <ProgressBar value={row.percent} />
      <Button asChild className="h-11">
        <Link
          to={contentPath(course.data.kind)}
          params={{ id: course.data.id, conteudoId: target.id }}
        >
          <PlayCircle className="mr-1 h-4 w-4" aria-hidden /> Continuar
        </Link>
      </Button>
    </div>
  );
}
