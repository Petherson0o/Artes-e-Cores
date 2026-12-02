/**
 * Telas de lista: /tutoriais e /cursos — design tutoriais.pdf.
 * Título em pincel, resumo com 3 blocos, busca + "Enviar", faixa amarela
 * "Conteúdos" com "Continuar" e carrossel de cartões laranja.
 * Em /cursos há também a seção "Minhas notas" (padrão estendido do design).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import useEmblaCarousel from "embla-carousel-react";
import { ArrowLeft, ArrowRight, BookOpen, GraduationCap, Layers, SearchX } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { formatDate } from "@/lib/format";
import {
  KIND_LABEL,
  courseStatus,
  formatScore,
  summarizeProgress,
  useAssessmentIndex,
  useAttempts,
  useCatalog,
  useCourseProgress,
  type CourseProgress,
  type CourseWithModules,
  type LearningKind,
} from "@/lib/learning";
import { cn } from "@/lib/utils";
import {
  ArrowBubble,
  CourseStatusBadge,
  DurationTag,
  ErrorState,
  LpBand,
  LpTitle,
  PageSkeleton,
  PlaceholderBadge,
  ProgressBar,
  StateCard,
  cleanTitle,
  detailPath,
  lpButton,
} from "@/components/learning/common";
import { ContinueBanner, pickResume } from "@/components/learning/ContinueBanner";

const normalize = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function CatalogPage({
  kind,
  initialTab = "meus",
}: {
  kind: LearningKind;
  initialTab?: "meus" | "notas";
}) {
  const catalog = useCatalog(kind);
  const progress = useCourseProgress();
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");

  const progressById = useMemo(
    () => new Map((progress.data ?? []).map((p) => [p.course_id, p])),
    [progress.data],
  );

  // /cursos?aba=notas: rola até a seção de notas.
  useEffect(() => {
    if (initialTab !== "notas" || catalog.isLoading || progress.isLoading) return;
    document.getElementById("notas")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [initialTab, catalog.isLoading, progress.isLoading]);

  if (catalog.isLoading || progress.isLoading) return <PageSkeleton />;
  if (catalog.error)
    return <ErrorState error={catalog.error} onRetry={() => void catalog.refetch()} />;
  if (progress.error)
    return <ErrorState error={progress.error} onRetry={() => void progress.refetch()} />;

  const all = catalog.data ?? [];
  // Tour de boas-vindas não concluído vem primeiro.
  const ordered = [...all].sort(
    (a, b) =>
      Number(b.is_onboarding && !progressById.get(b.id)?.completed_at) -
      Number(a.is_onboarding && !progressById.get(a.id)?.completed_at),
  );
  const q = normalize(query.trim());
  const courses = q
    ? ordered.filter((c) => normalize(`${c.title} ${c.description ?? ""}`).includes(q))
    : ordered;
  const summary = summarizeProgress(progress.data ?? [], kind);
  const resume = pickResume(progress.data ?? [], kind);
  const label = KIND_LABEL[kind].plural;

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    setQuery(draft);
  };

  return (
    <>
      <LpTitle icon={kind === "course" ? GraduationCap : BookOpen}>{label}</LpTitle>

      <div className="mx-auto grid w-full max-w-xl gap-6">
        <SummaryPanel kind={kind} summary={summary} />

        <form role="search" onSubmit={onSearch} className="flex items-center gap-3">
          <label htmlFor="lp-search" className="sr-only">
            Buscar {label.toLowerCase()}
          </label>
          <input
            id="lp-search"
            type="search"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (e.target.value === "") setQuery("");
            }}
            placeholder={`Busque por ${label.toLowerCase()}...`}
            className="h-11 min-w-0 flex-1 rounded-full bg-lp-panel px-6 text-sm text-lp-ink shadow-[0_6px_14px_-6px_rgb(53_58_66/0.35)] placeholder:text-lp-ink-soft/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-lp-orange"
          />
          <button type="submit" className={lpButton}>
            Enviar
          </button>
        </form>
      </div>

      <LpBand title="Conteúdos">
        <div className="lp-panel relative grid gap-4 p-4 sm:p-5">
          {resume && !q && <ContinueBanner row={resume} />}
          {courses.length === 0 ? (
            q ? (
              <EmptyMessage
                icon={<SearchX className="h-8 w-8" />}
                text={`Nenhum resultado para “${query}”.`}
              />
            ) : (
              <EmptyMessage
                icon={<Layers className="h-8 w-8" />}
                text={`Nenhum ${KIND_LABEL[kind].singular.toLowerCase()} disponível ainda.`}
              />
            )
          ) : (
            <CardCarousel courses={courses} progressById={progressById} />
          )}
        </div>
      </LpBand>

      {kind === "course" && (
        <section id="notas" className="grid scroll-mt-24 gap-4">
          <LpTitle as="h2">Minhas notas</LpTitle>
          <GradesPanel courses={all} progressById={progressById} />
        </section>
      )}
    </>
  );
}

function SummaryPanel({
  kind,
  summary,
}: {
  kind: LearningKind;
  summary: ReturnType<typeof summarizeProgress>;
}) {
  const items = [
    { label: kind === "course" ? "Concluídos" : "Visto", value: summary.completed },
    { label: "Em andamento", value: summary.inProgress },
    { label: "Disponíveis", value: summary.total },
  ];
  return (
    <section className="lp-panel grid gap-5 p-4 sm:p-5" aria-label="Resumo do progresso">
      <dl className="grid grid-cols-3 gap-3 sm:gap-5">
        {items.map((i) => (
          <div
            key={i.label}
            className="grid justify-items-center gap-1 rounded-2xl bg-lp-peach px-2 py-3"
          >
            <dt className="text-center text-[11px] text-lp-ink">{i.label}</dt>
            <dd className="text-3xl font-bold text-lp-ink">{i.value}</dd>
          </div>
        ))}
      </dl>
      <ProgressBar value={summary.percent} />
    </section>
  );
}

function EmptyMessage({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="grid justify-items-center gap-2 py-10 text-center text-sm text-lp-ink-soft">
      <span className="text-lp-orange">{icon}</span>
      {text}
    </div>
  );
}

/** Carrossel de cartões laranja com setas laterais e pontos (como no PDF). */
function CardCarousel({
  courses,
  progressById,
}: {
  courses: CourseWithModules[];
  progressById: Map<string, CourseProgress>;
}) {
  const [ref, api] = useEmblaCarousel({ align: "start", containScroll: "trimSnaps" });
  const [snaps, setSnaps] = useState<number[]>([]);
  const [selected, setSelected] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const sync = useCallback(() => {
    if (!api) return;
    setSnaps(api.scrollSnapList());
    setSelected(api.selectedScrollSnap());
    setCanPrev(api.canScrollPrev());
    setCanNext(api.canScrollNext());
  }, [api]);

  useEffect(() => {
    if (!api) return;
    sync();
    api.on("select", sync).on("reInit", sync);
    return () => {
      api.off("select", sync).off("reInit", sync);
    };
  }, [api, sync]);

  // Recalcula quando a lista muda (ex.: busca).
  const ids = courses.map((c) => c.id).join();
  const prevIds = useRef(ids);
  useEffect(() => {
    if (api && prevIds.current !== ids) {
      prevIds.current = ids;
      api.reInit();
      api.scrollTo(0, true);
    }
  }, [api, ids]);

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <div className="relative min-w-0">
        <div ref={ref} className="overflow-hidden" aria-roledescription="carrossel">
          <ul className="-ml-4 flex">
            {courses.map((c) => (
              <li
                key={c.id}
                className="min-w-0 shrink-0 grow-0 basis-[88%] pl-4 sm:basis-1/2 lg:basis-1/3"
              >
                <OrangeCard course={c} progress={progressById.get(c.id)} />
              </li>
            ))}
          </ul>
        </div>
        <CarouselArrow side="prev" disabled={!canPrev} onClick={() => api?.scrollPrev()} />
        <CarouselArrow side="next" disabled={!canNext} onClick={() => api?.scrollNext()} />
      </div>
      {snaps.length > 1 && (
        <div
          className="flex items-center justify-center gap-1.5"
          role="tablist"
          aria-label="Páginas"
        >
          {snaps.map((_, i) => (
            <button
              key={i}
              type="button"
              role="tab"
              aria-selected={i === selected}
              aria-label={`Ir para a página ${i + 1}`}
              onClick={() => api?.scrollTo(i)}
              className={cn(
                "h-2.5 rounded-full transition-all",
                i === selected ? "w-5 bg-lp-yellow-strong" : "w-2.5 bg-lp-orange",
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CarouselArrow({
  side,
  disabled,
  onClick,
}: {
  side: "prev" | "next";
  disabled: boolean;
  onClick: () => void;
}) {
  const Icon = side === "prev" ? ArrowLeft : ArrowRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={side === "prev" ? "Anteriores" : "Próximos"}
      className={cn(
        "absolute top-1/2 z-10 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-lp-orange text-lp-on-orange shadow-md transition-opacity hover:bg-lp-orange-strong disabled:cursor-default disabled:opacity-40 disabled:hover:bg-lp-orange md:grid lg:h-14 lg:w-14",
        side === "prev" ? "-left-10 lg:-left-12" : "-right-10 lg:-right-12",
      )}
    >
      <Icon className="h-6 w-6" strokeWidth={2.5} aria-hidden />
    </button>
  );
}

/** Cartão laranja do PDF: selo tracejado, título, descrição, duração e seta. */
export function OrangeCard({
  course,
  progress,
}: {
  course: CourseWithModules;
  progress?: CourseProgress | undefined;
}) {
  const status = courseStatus(progress);
  return (
    <Link
      to={detailPath(course.kind)}
      params={{ id: course.id }}
      className="group relative flex h-full min-h-44 flex-col gap-2 rounded-2xl bg-lp-orange p-4 pb-5 text-lp-on-orange transition-colors hover:bg-lp-orange-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-ink"
    >
      <div className="flex flex-wrap items-center gap-2">
        <CourseStatusBadge status={status} kind={course.kind} tone="onOrange" />
        <PlaceholderBadge show={course.is_placeholder} onOrange />
      </div>
      <h3 className="font-lp text-lg leading-snug font-bold">{cleanTitle(course.title)}</h3>
      {course.description && (
        <p className="line-clamp-2 pr-10 text-xs opacity-90">{course.description}</p>
      )}
      <div className="mt-auto flex items-center gap-3 pr-12">
        <DurationTag minutes={course.duration_minutes} />
        {progress && progress.percent > 0 && (
          <span className="text-[11px] font-bold">{Math.round(progress.percent)}% concluído</span>
        )}
      </div>
      <ArrowBubble className="absolute -right-1 -bottom-1 transition-transform group-hover:scale-105" />
    </Link>
  );
}

function GradesPanel({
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
    <Accordion type="multiple" className="lp-panel px-4 sm:px-5">
      {graded.map((c) => {
        const p = progressById.get(c.id)!;
        const list = (attempts.data ?? []).filter(
          (a) => courseByAssessment.get(a.assessment_id)?.course_id === c.id,
        );
        return (
          <AccordionItem key={c.id} value={c.id} className="border-lp-track">
            <AccordionTrigger className="gap-3 text-left font-lp hover:no-underline">
              <div className="grid flex-1 gap-1.5">
                <span className="font-lp font-bold">{cleanTitle(c.title)}</span>
                <span className="flex flex-wrap items-center gap-2 text-xs text-lp-ink-soft">
                  <CourseStatusBadge status={courseStatus(p)} kind="course" />
                  Melhor nota: <strong className="text-lp-ink">
                    {formatScore(p.best_score)}
                  </strong>· {p.attempts} {p.attempts === 1 ? "tentativa" : "tentativas"}
                </span>
              </div>
            </AccordionTrigger>
            <AccordionContent>
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-lp-ink-soft">
                  <tr>
                    <th className="py-1 font-semibold">Tentativa</th>
                    <th className="py-1 font-semibold">Data</th>
                    <th className="py-1 text-right font-semibold">Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((a) => (
                    <tr key={a.id} className="border-t border-lp-track">
                      <td className="py-2">{a.attempt_number}ª</td>
                      <td className="py-2">{formatDate(a.created_at)}</td>
                      <td className="py-2 text-right font-bold">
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
