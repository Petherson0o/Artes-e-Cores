/**
 * Tela de detalhe: /cursos/$id e /tutoriais/$id
 * Visual no padrão do design tutoriais.pdf (painel branco, faixa amarela, laranja).
 */
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Award,
  BookOpen,
  Clock,
  GraduationCap,
  Lock,
  MessageSquare,
} from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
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
import { FeedbackDialog } from "@/components/learning/FeedbackDialog";
import {
  ContentTypeIcon,
  CourseStatusBadge,
  ErrorState,
  ItemStatusIcon,
  LpBand,
  LpTitle,
  NotFoundState,
  PageSkeleton,
  PlaceholderBadge,
  ProgressBar,
  cleanTitle,
  contentPath,
  listPath,
  lpButton,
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
    <>
      <Link
        to={listPath(kind)}
        className="inline-flex w-fit items-center gap-1 text-sm font-semibold text-lp-title/80 hover:text-lp-title"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden /> {KIND_LABEL[kind].plural}
      </Link>

      <LpTitle icon={kind === "course" ? GraduationCap : BookOpen}>
        {cleanTitle(course.title)}
      </LpTitle>

      <header className="lp-panel grid gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <CourseStatusBadge status={status} kind={kind} />
          <PlaceholderBadge show={course.is_placeholder} />
        </div>
        {course.description && <p className="text-lp-ink-soft">{course.description}</p>}
        <dl className="grid grid-cols-3 gap-3 sm:max-w-lg">
          <div className="grid justify-items-center gap-0.5 rounded-2xl bg-lp-peach px-2 py-2.5">
            <dt className="text-[11px]">Duração</dt>
            <dd className="font-bold">{formatDuration(course.duration_minutes) || "—"}</dd>
          </div>
          <div className="grid justify-items-center gap-0.5 rounded-2xl bg-lp-peach px-2 py-2.5">
            <dt className="text-[11px]">Módulos</dt>
            <dd className="font-bold">{course.modules.length}</dd>
          </div>
          <div className="grid justify-items-center gap-0.5 rounded-2xl bg-lp-peach px-2 py-2.5">
            <dt className="text-[11px]">Conteúdos</dt>
            <dd className="font-bold">
              {course.modules.reduce((s, m) => s + m.contents.length, 0)}
            </dd>
          </div>
        </dl>
        {kind === "course" && course.navigation === "sequential" && (
          <p className="inline-flex items-center gap-1.5 text-xs text-lp-ink-soft">
            <Lock className="h-3.5 w-3.5" aria-hidden /> Os módulos são liberados em sequência.
          </p>
        )}
        <ProgressBar value={progress?.percent ?? 0} />
        {target && (
          <Link
            to={contentPath(kind)}
            params={{ id: course.id, conteudoId: target.id }}
            className={cn(lpButton, "h-12 w-full sm:w-fit")}
          >
            <span className="truncate">
              {primaryActionLabel(status, kind)}
              {status === "in_progress" && (
                <span className="font-semibold">{`: ${target.title}`}</span>
              )}
            </span>
          </Link>
        )}
      </header>

      <LpBand title="Módulos">
        {course.modules.length === 0 ? (
          <div className="lp-panel p-6 text-sm text-lp-ink-soft">
            Este {KIND_LABEL[kind].singular.toLowerCase()} ainda não tem módulos.
          </div>
        ) : (
          <Accordion
            type="multiple"
            defaultValue={target ? [target.module_id] : undefined}
            className="grid gap-3"
          >
            {course.modules.map((m) => {
              const mp = mpById.get(m.id);
              const locked = mp ? !mp.unlocked : false;
              const mStatus: ProgressStatus =
                mp && mp.total_required > 0 && mp.completed_required === mp.total_required
                  ? "completed"
                  : (mp && mp.completed_required > 0) ||
                      m.contents.some((c) => contentProgress.get(c.id))
                    ? "in_progress"
                    : "pending";
              return (
                <AccordionItem key={m.id} value={m.id} className="lp-panel border-b-0 px-4 sm:px-5">
                  <AccordionTrigger className="gap-3 py-4 text-left font-lp hover:no-underline">
                    <div className="flex flex-1 items-center gap-3">
                      <span
                        className={cn(
                          "grid h-10 w-10 shrink-0 place-items-center rounded-xl font-bold",
                          locked
                            ? "bg-lp-track text-lp-ink-soft"
                            : "bg-lp-orange text-lp-on-orange",
                        )}
                      >
                        {locked ? <Lock className="h-4 w-4" aria-hidden /> : m.position}
                      </span>
                      <div className="grid flex-1 gap-0.5">
                        <span className="font-lp leading-tight font-bold">{m.title}</span>
                        <span className="text-xs text-lp-ink-soft">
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
                      <p className="mb-3 text-sm text-lp-ink-soft">{m.description}</p>
                    )}
                    {locked && (
                      <p className="mb-3 flex items-center gap-2 rounded-xl bg-lp-yellow p-3 text-sm">
                        <Lock className="h-4 w-4 shrink-0" aria-hidden />
                        Conclua o módulo anterior para liberar.
                      </p>
                    )}
                    <ul className="grid gap-1.5">
                      {m.contents.map((c) => {
                        const p = contentProgress.get(c.id);
                        const row = (
                          <>
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lp-peach text-lp-ink">
                              <ContentTypeIcon type={c.type} />
                            </span>
                            <span className="grid flex-1 gap-0.5">
                              <span className="text-sm leading-tight font-semibold">{c.title}</span>
                              <span className="text-xs text-lp-ink-soft">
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
                              <div className="flex min-h-12 items-center gap-3 rounded-xl px-2 py-2 opacity-60">
                                {row}
                              </div>
                            ) : (
                              <Link
                                to={contentPath(kind)}
                                params={{ id: course.id, conteudoId: c.id }}
                                className="flex min-h-12 items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-lp-yellow/60"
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

        {kind === "course" && <AssessmentCard course={course} progress={progress} />}
      </LpBand>

      <FeedbackDialog
        target={{
          courseId: course.id,
          label: `${KIND_LABEL[kind].singular} · ${cleanTitle(course.title)}`,
        }}
        trigger={
          <button
            type="button"
            className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-lp-title/80 hover:text-lp-title hover:underline"
          >
            <MessageSquare className="h-4 w-4" aria-hidden />
            Enviar feedback do {KIND_LABEL[kind].singular.toLowerCase()}
          </button>
        }
      />
    </>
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
    <section
      className={cn(
        "grid gap-3 rounded-2xl p-5",
        ready ? "bg-lp-orange text-lp-on-orange" : "lp-panel",
      )}
    >
      <div className="flex items-center gap-2">
        {ready ? (
          <Award className="h-6 w-6" aria-hidden />
        ) : (
          <Lock className="h-5 w-5 text-lp-ink-soft" aria-hidden />
        )}
        <h3 className="font-lp text-lg font-bold">Avaliação final</h3>
      </div>
      {!ready ? (
        <p className="text-sm text-lp-ink-soft">
          Conclua todos os módulos para liberar a avaliação.{" "}
          {remaining > 0 && (
            <strong className="text-lp-ink">
              Falta{remaining === 1 ? "" : "m"} {remaining}{" "}
              {remaining === 1 ? "conteúdo" : "conteúdos"}.
            </strong>
          )}
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-3 text-center text-sm text-lp-ink">
            <div className="rounded-xl bg-lp-yellow p-2">
              <dt className="text-[11px]">Questões</dt>
              <dd className="font-bold">{questions.length}</dd>
            </div>
            <div className="rounded-xl bg-lp-yellow p-2">
              <dt className="text-[11px]">Nota mínima</dt>
              <dd className="font-bold">{formatScore(Number(a.passing_score))}</dd>
            </div>
            <div className="rounded-xl bg-lp-yellow p-2">
              <dt className="text-[11px]">Melhor nota</dt>
              <dd className="font-bold">{formatScore(progress?.best_score)}</dd>
            </div>
          </dl>
          <Link
            to="/cursos/$id/avaliacao"
            params={{ id: course.id }}
            className="inline-flex h-11 w-full items-center justify-center rounded-full bg-lp-yellow px-6 text-sm font-bold text-lp-orange-strong transition-colors hover:bg-lp-yellow-strong sm:w-fit"
          >
            {progress?.attempts ? "Refazer avaliação" : "Fazer avaliação"}
          </Link>
          {!!progress?.attempts && (
            <span className="inline-flex items-center gap-1 text-xs">
              <Clock className="h-3.5 w-3.5" aria-hidden /> {progress.attempts}{" "}
              {progress.attempts === 1 ? "tentativa feita" : "tentativas feitas"} · vale a maior
              nota
            </span>
          )}
        </>
      )}
    </section>
  );
}
