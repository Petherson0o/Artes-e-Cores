/** Telas de lista: /cursos (abas Meus cursos | Notas) e /tutoriais. */
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { BookOpen, Clock, GraduationCap, Layers, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  KIND_LABEL,
  courseStatus,
  formatDuration,
  formatScore,
  primaryActionLabel,
  summarizeProgress,
  useAssessmentIndex,
  useAttempts,
  useCatalog,
  useCourseProgress,
  type CourseProgress,
  type CourseWithModules,
  type LearningKind,
} from "@/lib/learning";
import { formatDate } from "@/lib/format";
import {
  CourseStatusBadge,
  ErrorState,
  PageSkeleton,
  PlaceholderBadge,
  ProgressBar,
  StateCard,
  cleanTitle,
  detailPath,
} from "@/components/learning/common";

export function CatalogPage({
  kind,
  initialTab = "meus",
}: {
  kind: LearningKind;
  initialTab?: "meus" | "notas";
}) {
  const catalog = useCatalog(kind);
  const progress = useCourseProgress();

  const progressById = useMemo(
    () => new Map((progress.data ?? []).map((p) => [p.course_id, p])),
    [progress.data],
  );

  if (catalog.isLoading || progress.isLoading) return <PageSkeleton />;
  if (catalog.error)
    return <ErrorState error={catalog.error} onRetry={() => void catalog.refetch()} />;
  if (progress.error)
    return <ErrorState error={progress.error} onRetry={() => void progress.refetch()} />;

  const courses = catalog.data ?? [];
  const summary = summarizeProgress(progress.data ?? [], kind);
  const Icon = kind === "course" ? GraduationCap : BookOpen;

  const list = <CourseGrid kind={kind} courses={courses} progressById={progressById} />;

  return (
    <div className="grid gap-5">
      <header className="flex items-center gap-2">
        <Icon className="h-6 w-6 text-primary" aria-hidden />
        <h1 className="text-2xl">{KIND_LABEL[kind].plural}</h1>
      </header>

      <SummaryCard kind={kind} summary={summary} />

      {kind === "course" ? (
        <Tabs defaultValue={initialTab}>
          <TabsList>
            <TabsTrigger value="meus">Meus cursos</TabsTrigger>
            <TabsTrigger value="notas">Notas</TabsTrigger>
          </TabsList>
          <TabsContent value="meus" className="mt-4">
            {list}
          </TabsContent>
          <TabsContent value="notas" className="mt-4">
            <GradesTab courses={courses} progressById={progressById} />
          </TabsContent>
        </Tabs>
      ) : (
        <>
          <OnboardingHighlight courses={courses} progressById={progressById} />
          {list}
        </>
      )}
    </div>
  );
}

function SummaryCard({
  kind,
  summary,
}: {
  kind: LearningKind;
  summary: ReturnType<typeof summarizeProgress>;
}) {
  const items =
    kind === "course"
      ? [
          { label: "Em andamento", value: summary.inProgress },
          { label: "Concluídos", value: summary.completed },
          { label: "Disponíveis", value: summary.total },
        ]
      : [
          { label: "Vistos", value: summary.completed },
          { label: "Em andamento", value: summary.inProgress },
          { label: "Disponíveis", value: summary.total },
        ];
  return (
    <section className="craft-card grid gap-4 p-4">
      <dl className="grid grid-cols-3 gap-2 text-center">
        {items.map((i) => (
          <div key={i.label} className="rounded-lg bg-muted/60 p-3">
            <dt className="text-xs text-muted-foreground">{i.label}</dt>
            <dd className="font-display text-2xl">{i.value}</dd>
          </div>
        ))}
      </dl>
      <ProgressBar value={summary.percent} label="Progresso geral" />
    </section>
  );
}

function CourseGrid({
  kind,
  courses,
  progressById,
}: {
  kind: LearningKind;
  courses: CourseWithModules[];
  progressById: Map<string, CourseProgress>;
}) {
  if (courses.length === 0) {
    return (
      <StateCard
        icon={<Layers className="h-8 w-8" />}
        title={`Nenhum ${KIND_LABEL[kind].singular.toLowerCase()} disponível ainda`}
        description="Assim que novos conteúdos forem publicados, eles aparecerão aqui."
      />
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {courses.map((c) => (
        <li key={c.id}>
          <CourseCard course={c} progress={progressById.get(c.id)} />
        </li>
      ))}
    </ul>
  );
}

export function CourseCard({
  course,
  progress,
}: {
  course: CourseWithModules;
  progress?: CourseProgress | undefined;
}) {
  const status = courseStatus(progress);
  const contents = course.modules.reduce((s, m) => s + m.contents.length, 0);
  return (
    <article className="craft-card flex h-full flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <CourseStatusBadge status={status} />
        <PlaceholderBadge show={course.is_placeholder} />
      </div>
      <div className="grid gap-1">
        <h2 className="text-lg leading-tight">{cleanTitle(course.title)}</h2>
        {course.description && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{course.description}</p>
        )}
      </div>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {course.duration_minutes > 0 && (
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden /> {formatDuration(course.duration_minutes)}
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <Layers className="h-3.5 w-3.5" aria-hidden /> {course.modules.length}{" "}
          {course.modules.length === 1 ? "módulo" : "módulos"} · {contents}{" "}
          {contents === 1 ? "conteúdo" : "conteúdos"}
        </span>
      </p>
      <div className="mt-auto grid gap-3">
        <ProgressBar value={progress?.percent ?? 0} />
        <Button asChild className="h-11 w-full">
          <Link to={detailPath(course.kind)} params={{ id: course.id }}>
            {primaryActionLabel(status, course.kind)}
          </Link>
        </Button>
      </div>
    </article>
  );
}

function OnboardingHighlight({
  courses,
  progressById,
}: {
  courses: CourseWithModules[];
  progressById: Map<string, CourseProgress>;
}) {
  const onboarding = courses.find((c) => c.is_onboarding);
  if (!onboarding || progressById.get(onboarding.id)?.completed_at) return null;
  return (
    <section className="craft-card flex flex-col gap-3 border-gold bg-gold/15 p-4 sm:flex-row sm:items-center">
      <PlayCircle className="h-10 w-10 shrink-0 text-primary" aria-hidden />
      <div className="grid flex-1 gap-1">
        <h2 className="text-lg">Comece por aqui: {cleanTitle(onboarding.title)}</h2>
        <p className="text-sm text-muted-foreground">
          Um tour rápido para você conhecer a plataforma
          {onboarding.duration_minutes > 0 &&
            ` (cerca de ${formatDuration(onboarding.duration_minutes)})`}
          .
        </p>
      </div>
      <Button asChild className="h-11">
        <Link to="/tutoriais/$id" params={{ id: onboarding.id }}>
          Ver agora
        </Link>
      </Button>
    </section>
  );
}

function GradesTab({
  courses,
  progressById,
}: {
  courses: CourseWithModules[];
  progressById: Map<string, CourseProgress>;
}) {
  const attempts = useAttempts();
  const index = useAssessmentIndex();

  if (attempts.isLoading || index.isLoading) return <PageSkeleton />;
  if (attempts.error)
    return <ErrorState error={attempts.error} onRetry={() => void attempts.refetch()} />;

  const courseByAssessment = new Map((index.data ?? []).map((a) => [a.id, a]));
  const graded = courses.filter((c) => (progressById.get(c.id)?.attempts ?? 0) > 0);

  if (graded.length === 0) {
    return (
      <StateCard
        icon={<GraduationCap className="h-8 w-8" />}
        title="Você ainda não fez nenhuma avaliação"
        description="Ao concluir todos os módulos de um curso, a avaliação final é liberada."
      />
    );
  }

  return (
    <Accordion type="multiple" className="craft-card px-4">
      {graded.map((c) => {
        const p = progressById.get(c.id)!;
        const list = (attempts.data ?? []).filter(
          (a) => courseByAssessment.get(a.assessment_id)?.course_id === c.id,
        );
        return (
          <AccordionItem key={c.id} value={c.id}>
            <AccordionTrigger className="gap-3 text-left">
              <div className="grid flex-1 gap-1">
                <span className="font-semibold">{cleanTitle(c.title)}</span>
                <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <CourseStatusBadge status={courseStatus(p)} />
                  Melhor nota:{" "}
                  <strong className="text-foreground">{formatScore(p.best_score)}</strong>·{" "}
                  {p.attempts} {p.attempts === 1 ? "tentativa" : "tentativas"}
                </span>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-1 font-medium">Tentativa</th>
                    <th className="py-1 font-medium">Data</th>
                    <th className="py-1 text-right font-medium">Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((a) => (
                    <tr key={a.id} className="border-t border-border">
                      <td className="py-2">{a.attempt_number}ª</td>
                      <td className="py-2">{formatDate(a.created_at)}</td>
                      <td className="py-2 text-right font-semibold">
                        {formatScore(a.score)} {a.passed ? "✓" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </AccordionContent>
          </AccordionItem>
        );
      })}
    </Accordion>
  );
}
