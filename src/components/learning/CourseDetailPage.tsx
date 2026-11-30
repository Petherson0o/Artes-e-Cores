/** Tela de detalhe: /cursos/$id e /tutoriais/$id */
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Award, Clock, Lock, MessageSquare } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import {
  CONTENT_TYPE_LABEL,
  KIND_LABEL,
  courseStatus,
  formatDuration,
  formatScore,
  nextContent,
  primaryActionLabel,
  useAssessment,
  useContentProgress,
  useCourse,
  useCourseProgress,
  useModuleProgress,
  type ContentProgress,
  type CourseProgress,
  type CourseWithModules,
  type LearningKind,
  type ModuleProgress,
  type ProgressStatus,
} from "@/lib/learning";
import { cn } from "@/lib/utils";
import {
  ComingSoon,
  ContentTypeIcon,
  CourseStatusBadge,
  ErrorState,
  ItemStatusIcon,
  NotFoundState,
  PageSkeleton,
  PlaceholderBadge,
  ProgressBar,
  cleanTitle,
  contentPath,
  listPath,
} from "@/components/learning/common";

export function CourseDetailPage({ kind, courseId }: { kind: LearningKind; courseId: string }) {
  const course = useCourse(courseId);
  const modules = useModuleProgress(courseId);
  const contents = useContentProgress(course.data);
  const overall = useCourseProgress();

  if (course.isLoading || modules.isLoading || overall.isLoading) return <PageSkeleton />;
  if (course.error)
    return <ErrorState error={course.error} onRetry={() => void course.refetch()} />;
  if (!course.data || course.data.kind !== kind) return <NotFoundState kind={kind} />;

  return (
    <CourseDetail
      course={course.data}
      moduleProgress={modules.data ?? []}
      contentProgress={contents.data ?? new Map()}
      progress={overall.data?.find((p) => p.course_id === courseId)}
    />
  );
}

function CourseDetail({
  course,
  moduleProgress,
  contentProgress,
  progress,
}: {
  course: CourseWithModules;
  moduleProgress: ModuleProgress[];
  contentProgress: Map<string, ContentProgress>;
  progress?: CourseProgress | undefined;
}) {
  const kind = course.kind;
  const mpById = useMemo(
    () => new Map(moduleProgress.map((m) => [m.module_id, m])),
    [moduleProgress],
  );
  const unlocked = useMemo(
    () => new Set(moduleProgress.filter((m) => m.unlocked).map((m) => m.module_id)),
    [moduleProgress],
  );
  const status = courseStatus(progress);
  const target = nextContent(course, contentProgress, progress?.last_content_id, unlocked);

  return (
    <div className="grid gap-5">
      <Link
        to={listPath(kind)}
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> {KIND_LABEL[kind].plural}
      </Link>

      <header className="craft-card grid gap-4 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <CourseStatusBadge status={status} />
          <PlaceholderBadge show={course.is_placeholder} />
        </div>
        <div className="grid gap-2">
          <h1 className="text-2xl leading-tight">{cleanTitle(course.title)}</h1>
          {course.description && <p className="text-muted-foreground">{course.description}</p>}
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {course.duration_minutes > 0 && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-4 w-4" aria-hidden /> {formatDuration(course.duration_minutes)}
              </span>
            )}
            <span>
              {course.modules.length} {course.modules.length === 1 ? "módulo" : "módulos"}
            </span>
            {kind === "course" && course.navigation === "sequential" && (
              <span className="inline-flex items-center gap-1">
                <Lock className="h-4 w-4" aria-hidden /> Módulos liberados em sequência
              </span>
            )}
          </p>
        </div>
        <ProgressBar value={progress?.percent ?? 0} />
        {target && (
          <Button asChild size="lg" className="h-12 w-full sm:w-fit">
            <Link to={contentPath(kind)} params={{ id: course.id, conteudoId: target.id }}>
              {primaryActionLabel(status, kind)}
              {status === "in_progress" && `: ${target.title}`}
            </Link>
          </Button>
        )}
      </header>

      <section className="grid gap-3">
        <h2 className="section-title">Módulos</h2>
        {course.modules.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Este {KIND_LABEL[kind].singular.toLowerCase()} ainda não tem módulos.
          </p>
        ) : (
          <Accordion
            type="multiple"
            defaultValue={target ? [target.module_id] : undefined}
            className="grid gap-3"
          >
            {course.modules.map((m) => {
              const mp = mpById.get(m.id);
              const locked = mp ? !mp.unlocked : false;
              const mStatus: ProgressStatus | undefined =
                mp && mp.total_required > 0 && mp.completed_required === mp.total_required
                  ? "completed"
                  : mp && mp.completed_required > 0
                    ? "in_progress"
                    : m.contents.some((c) => contentProgress.get(c.id))
                      ? "in_progress"
                      : "pending";
              return (
                <AccordionItem key={m.id} value={m.id} className="craft-card border-b-0 px-4">
                  <AccordionTrigger className="gap-3 py-4 text-left hover:no-underline">
                    <div className="flex flex-1 items-center gap-3">
                      <span
                        className={cn(
                          "grid h-9 w-9 shrink-0 place-items-center rounded-full font-display text-base",
                          locked ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
                        )}
                      >
                        {m.position}
                      </span>
                      <div className="grid flex-1 gap-0.5">
                        <span className="font-semibold leading-tight">{m.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {m.contents.length} {m.contents.length === 1 ? "conteúdo" : "conteúdos"}
                          {m.duration_minutes > 0 && ` · ${formatDuration(m.duration_minutes)}`}
                          {mp && !locked && ` · ${Math.round(mp.percent)}% concluído`}
                        </span>
                      </div>
                      <ItemStatusIcon status={mStatus} locked={locked} withLabel variant="module" />
                    </div>
                  </AccordionTrigger>
                  <AccordionContent>
                    {m.description && (
                      <p className="mb-3 text-sm text-muted-foreground">{m.description}</p>
                    )}
                    {locked && (
                      <p className="mb-3 flex items-center gap-2 rounded-lg bg-muted p-3 text-sm">
                        <Lock className="h-4 w-4 shrink-0" aria-hidden />
                        Conclua o módulo anterior para liberar.
                      </p>
                    )}
                    <ul className="grid gap-1">
                      {m.contents.map((c) => {
                        const p = contentProgress.get(c.id);
                        const row = (
                          <>
                            <ContentTypeIcon type={c.type} className="text-muted-foreground" />
                            <span className="grid flex-1 gap-0.5">
                              <span className="text-sm leading-tight">{c.title}</span>
                              <span className="text-xs text-muted-foreground">
                                {CONTENT_TYPE_LABEL[c.type]}
                                {c.duration_seconds > 0 &&
                                  ` · ${formatDuration(0, c.duration_seconds)}`}
                              </span>
                            </span>
                            <ItemStatusIcon status={p?.status} locked={locked} withLabel />
                          </>
                        );
                        return (
                          <li key={c.id}>
                            {locked ? (
                              <div className="flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 opacity-60">
                                {row}
                              </div>
                            ) : (
                              <Link
                                to={contentPath(kind)}
                                params={{ id: course.id, conteudoId: c.id }}
                                className="flex min-h-12 items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent"
                              >
                                {row}
                              </Link>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        )}
      </section>

      {kind === "course" && <AssessmentCard course={course} progress={progress} />}

      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <MessageSquare className="h-4 w-4" aria-hidden />
        <ComingSoon>Enviar feedback do curso</ComingSoon>
      </div>
    </div>
  );
}

function AssessmentCard({
  course,
  progress,
}: {
  course: CourseWithModules;
  progress?: CourseProgress | undefined;
}) {
  const assessment = useAssessment(course.id);
  if (assessment.isLoading || !assessment.data) return null;
  const { assessment: a, questions } = assessment.data;
  const remaining = progress ? progress.total_required - progress.completed_required : 0;
  const ready = !!progress?.completed_at;

  return (
    <section className={cn("craft-card grid gap-3 p-5", !ready && "bg-muted/40")}>
      <div className="flex items-center gap-2">
        {ready ? (
          <Award className="h-5 w-5 text-gold" aria-hidden />
        ) : (
          <Lock className="h-5 w-5 text-muted-foreground" aria-hidden />
        )}
        <h2 className="section-title">Avaliação final</h2>
      </div>
      {!ready ? (
        <p className="text-sm text-muted-foreground">
          Conclua todos os módulos para liberar a avaliação.{" "}
          {remaining > 0 && (
            <strong className="text-foreground">
              Falta{remaining === 1 ? "" : "m"} {remaining}{" "}
              {remaining === 1 ? "conteúdo" : "conteúdos"}.
            </strong>
          )}
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-2 text-center text-sm">
            <div className="rounded-lg bg-muted/60 p-2">
              <dt className="text-xs text-muted-foreground">Questões</dt>
              <dd className="font-semibold">{questions.length}</dd>
            </div>
            <div className="rounded-lg bg-muted/60 p-2">
              <dt className="text-xs text-muted-foreground">Nota mínima</dt>
              <dd className="font-semibold">{formatScore(Number(a.passing_score))}</dd>
            </div>
            <div className="rounded-lg bg-muted/60 p-2">
              <dt className="text-xs text-muted-foreground">Melhor nota</dt>
              <dd className="font-semibold">{formatScore(progress?.best_score)}</dd>
            </div>
          </dl>
          <Button disabled className="h-11 w-full sm:w-fit">
            {progress?.attempts ? "Refazer avaliação" : "Fazer avaliação"}
          </Button>
          <ComingSoon>A avaliação será liberada na próxima etapa</ComingSoon>
        </>
      )}
    </section>
  );
}
