/** Player: /cursos/$id/conteudo/$conteudoId e /tutoriais/$id/conteudo/$conteudoId */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ListTree,
  Lock,
  MessageSquare,
  PartyPopper,
  VideoOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  CONTENT_TYPE_LABEL,
  learningErrorMessage,
  saveContentProgress,
  siblingContents,
  useContentProgress,
  useCourse,
  useMediaUrl,
  useModuleProgress,
  useSaveProgress,
  type ContentProgress,
  type CourseWithModules,
  type LearningKind,
  type ModuleContent,
} from "@/lib/learning";
import { cn } from "@/lib/utils";
import { FeedbackDialog } from "@/components/learning/FeedbackDialog";
import {
  ContentTypeIcon,
  ErrorState,
  ItemStatusIcon,
  Markdown,
  NotFoundState,
  PageSkeleton,
  PlaceholderBadge,
  cleanTitle,
  contentPath,
  detailPath,
  lpButton,
  lpButtonOutline,
} from "@/components/learning/common";

const SAVE_EVERY_SECONDS = 10;

export function ContentPlayerPage({
  kind,
  courseId,
  contentId,
}: {
  kind: LearningKind;
  courseId: string;
  contentId: string;
}) {
  const course = useCourse(courseId);
  const modules = useModuleProgress(courseId);
  const contents = useContentProgress(course.data);

  if (course.isLoading || modules.isLoading || contents.isLoading) return <PageSkeleton />;
  if (course.error)
    return <ErrorState error={course.error} onRetry={() => void course.refetch()} />;
  if (contents.error)
    return <ErrorState error={contents.error} onRetry={() => void contents.refetch()} />;
  const data = course.data;
  if (!data || data.kind !== kind) return <NotFoundState kind={kind} />;

  const content = data.modules.flatMap((m) => m.contents).find((c) => c.id === contentId);
  if (!content) return <NotFoundState kind={kind} />;

  const unlocked = new Set((modules.data ?? []).filter((m) => m.unlocked).map((m) => m.module_id));

  return (
    <Player
      key={content.id}
      course={data}
      content={content}
      unlocked={unlocked}
      progress={contents.data ?? new Map()}
    />
  );
}

function Player({
  course,
  content,
  unlocked,
  progress,
}: {
  course: CourseWithModules;
  content: ModuleContent;
  unlocked: Set<string>;
  progress: Map<string, ContentProgress>;
}) {
  const kind = course.kind;
  const navigate = useNavigate();
  const save = useSaveProgress();
  const mod = course.modules.find((m) => m.id === content.module_id)!;
  const current = progress.get(content.id);
  const done = current?.status === "completed";
  const locked = !unlocked.has(mod.id);
  const { previous, next, index, total } = siblingContents(course, content.id);
  const nextLocked = !!next && !unlocked.has(next.module_id) && next.module_id !== mod.id;
  const moduleDone = mod.contents.every((c) => progress.get(c.id)?.status === "completed");
  const isLastOfModule = mod.contents[mod.contents.length - 1]?.id === content.id;

  // Conteúdo de módulo bloqueado (ex.: link direto): volta ao detalhe.
  useEffect(() => {
    if (!locked) return;
    toast.info("Conclua o módulo anterior para liberar este conteúdo.");
    if (kind === "course")
      void navigate({ to: "/cursos/$id", params: { id: course.id }, replace: true });
    else void navigate({ to: "/tutoriais/$id", params: { id: course.id }, replace: true });
  }, [locked, kind, course.id, navigate]);

  // Registra o acesso (atualiza "continuar de onde parei") sem perder a posição do vídeo.
  const registered = useRef(false);
  useEffect(() => {
    if (locked || registered.current) return;
    registered.current = true;
    save.mutate({
      contentId: content.id,
      lastPositionSeconds: current?.last_position_seconds ?? 0,
      watchedSeconds: current?.watched_seconds ?? 0,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked, content.id]);

  if (locked) return <PageSkeleton />;

  const markDone = () =>
    save.mutate(
      {
        contentId: content.id,
        completed: true,
        lastPositionSeconds: current?.last_position_seconds ?? 0,
        watchedSeconds: current?.watched_seconds ?? 0,
      },
      {
        onSuccess: () => toast.success("Conteúdo concluído!"),
        onError: (e) => toast.error(learningErrorMessage(e)),
      },
    );

  const outline = (
    <Outline course={course} currentId={content.id} unlocked={unlocked} progress={progress} />
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <div className="grid min-w-0 gap-4">
        {/* Topo */}
        <div className="flex items-start justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            {kind === "course" ? (
              <Link
                to="/cursos/$id"
                params={{ id: course.id }}
                className="inline-flex items-center gap-1 text-sm font-semibold text-lp-title/80 hover:text-lp-title"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden /> Voltar ao curso
              </Link>
            ) : (
              <Link
                to="/tutoriais/$id"
                params={{ id: course.id }}
                className="inline-flex items-center gap-1 text-sm font-semibold text-lp-title/80 hover:text-lp-title"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden /> Voltar ao tutorial
              </Link>
            )}
            <p className="truncate text-xs text-lp-title/70">
              {cleanTitle(course.title)} · Módulo {mod.position}: {mod.title}
            </p>
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button
                size="sm"
                className="shrink-0 rounded-full bg-lp-orange font-bold text-lp-on-orange hover:bg-lp-orange-strong lg:hidden"
              >
                <ListTree className="mr-1 h-4 w-4" aria-hidden /> Conteúdos
              </Button>
            </SheetTrigger>
            <SheetContent
              side="right"
              className="w-[88vw] overflow-y-auto bg-lp-panel font-lp text-lp-ink sm:max-w-sm"
            >
              <SheetHeader>
                <SheetTitle className="font-lp font-bold">{cleanTitle(course.title)}</SheetTitle>
              </SheetHeader>
              <div className="mt-4">{outline}</div>
            </SheetContent>
          </Sheet>
        </div>

        <article className="lp-panel grid gap-4 p-4 sm:p-6">
          <header className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-lp-ink-soft">
              <span className="inline-flex items-center gap-1">
                <ContentTypeIcon type={content.type} /> {CONTENT_TYPE_LABEL[content.type]}
              </span>
              <span>·</span>
              <span>
                Conteúdo {index + 1} de {total}
              </span>
              <PlaceholderBadge show={course.is_placeholder} />
            </div>
            <h1 className="font-lp text-2xl leading-tight font-bold">{content.title}</h1>
          </header>

          {content.type === "video" ? (
            <VideoContent content={content} progress={current} />
          ) : content.type === "checkpoint" ? (
            <div className="grid gap-3 rounded-xl border-2 border-dashed border-lp-orange bg-lp-yellow/50 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-lp-orange-strong">
                Atividade prática
              </p>
              <Markdown>{content.body}</Markdown>
            </div>
          ) : (
            <Markdown>{content.body}</Markdown>
          )}
        </article>

        {moduleDone && isLastOfModule && (
          <section className="flex flex-col gap-3 rounded-2xl bg-lp-yellow p-4 text-lp-ink sm:flex-row sm:items-center">
            <PartyPopper className="h-8 w-8 shrink-0 text-lp-orange-strong" aria-hidden />
            <div className="grid flex-1 gap-1">
              <h2 className="font-lp text-lg font-bold">Módulo concluído! 🎉</h2>
              <p className="text-sm text-lp-ink-soft">
                Você terminou “{mod.title}”.{" "}
                <FeedbackDialog
                  target={{
                    courseId: course.id,
                    moduleId: mod.id,
                    label: `Módulo ${mod.position} · ${mod.title}`,
                  }}
                  trigger={
                    <button
                      type="button"
                      className="font-semibold text-lp-orange-strong underline-offset-2 hover:underline"
                    >
                      Avaliar este módulo
                    </button>
                  }
                />
              </p>
            </div>
            {next && (
              <NextButton kind={kind} courseId={course.id} next={next} disabled={nextLocked} />
            )}
          </section>
        )}

        {/* Rodapé de ações */}
        <div className="lp-panel grid gap-3 p-3 sm:flex sm:items-center sm:justify-between">
          {done ? (
            <span className="inline-flex h-11 items-center justify-center gap-2 font-bold text-emerald-700">
              <CheckCircle2 className="h-5 w-5" aria-hidden /> Concluído
            </span>
          ) : (
            <Button onClick={markDone} disabled={save.isPending} className={lpButton}>
              <CheckCircle2 className="mr-1 h-4 w-4" aria-hidden />
              {content.type === "checkpoint" ? "Fiz a atividade" : "Marcar como concluído"}
            </Button>
          )}
          <div className="grid grid-cols-2 gap-2 sm:flex">
            {previous ? (
              <Button asChild variant="ghost" className={lpButtonOutline}>
                <Link to={contentPath(kind)} params={{ id: course.id, conteudoId: previous.id }}>
                  <ArrowLeft className="mr-1 h-4 w-4" aria-hidden /> Anterior
                </Link>
              </Button>
            ) : (
              <Button variant="ghost" className={lpButtonOutline} disabled>
                <ArrowLeft className="mr-1 h-4 w-4" aria-hidden /> Anterior
              </Button>
            )}
            {next ? (
              <NextButton
                kind={kind}
                courseId={course.id}
                next={next}
                disabled={nextLocked}
                variant="outline"
              />
            ) : (
              <Button asChild variant="ghost" className={lpButtonOutline}>
                <Link to={detailPath(kind)} params={{ id: course.id }}>
                  Finalizar <ArrowRight className="ml-1 h-4 w-4" aria-hidden />
                </Link>
              </Button>
            )}
          </div>
        </div>
        {nextLocked && (
          <p className="flex items-center gap-2 text-xs text-lp-title/80">
            <Lock className="h-3.5 w-3.5" aria-hidden /> Conclua os conteúdos deste módulo para
            liberar o próximo.
          </p>
        )}
        <FeedbackDialog
          target={{
            courseId: course.id,
            moduleId: mod.id,
            contentId: content.id,
            label: `Conteúdo · ${content.title}`,
          }}
          trigger={
            <button
              type="button"
              className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-lp-title/80 hover:text-lp-title hover:underline"
            >
              <MessageSquare className="h-4 w-4" aria-hidden />
              Enviar feedback ou tirar dúvida sobre este conteúdo
            </button>
          }
        />
      </div>

      <aside className="lp-panel sticky top-24 hidden max-h-[calc(100vh-8rem)] overflow-y-auto p-4 lg:block">
        <h2 className="mb-3 font-lp font-bold">{cleanTitle(course.title)}</h2>
        {outline}
      </aside>
    </div>
  );
}

function NextButton({
  kind,
  courseId,
  next,
  disabled,
  variant,
}: {
  kind: LearningKind;
  courseId: string;
  next: ModuleContent;
  disabled: boolean;
  variant?: "outline";
}) {
  if (disabled) {
    return (
      <Button variant="ghost" className={variant ? lpButtonOutline : lpButton} disabled>
        <Lock className="mr-1 h-4 w-4" aria-hidden /> Próximo
      </Button>
    );
  }
  return (
    <Button asChild variant="ghost" className={variant ? lpButtonOutline : lpButton}>
      <Link to={contentPath(kind)} params={{ id: courseId, conteudoId: next.id }}>
        Próximo <ArrowRight className="ml-1 h-4 w-4" aria-hidden />
      </Link>
    </Button>
  );
}

/** Lista lateral de módulos e conteúdos. */
function Outline({
  course,
  currentId,
  unlocked,
  progress,
}: {
  course: CourseWithModules;
  currentId: string;
  unlocked: Set<string>;
  progress: Map<string, ContentProgress>;
}) {
  return (
    <nav aria-label="Conteúdos" className="grid gap-4">
      {course.modules.map((m) => {
        const locked = !unlocked.has(m.id);
        return (
          <div key={m.id} className="grid gap-1">
            <p className="flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-lp-ink-soft">
              {locked && <Lock className="h-3 w-3" aria-hidden />}
              Módulo {m.position} · {m.title}
            </p>
            <ul className="grid gap-0.5">
              {m.contents.map((c) => {
                const active = c.id === currentId;
                const inner = (
                  <>
                    <ItemStatusIcon status={progress.get(c.id)?.status} locked={locked} />
                    <span className="flex-1 leading-tight">{c.title}</span>
                  </>
                );
                return (
                  <li key={c.id}>
                    {locked ? (
                      <span className="flex min-h-10 items-center gap-2 rounded-md px-2 py-1.5 text-sm opacity-60">
                        {inner}
                      </span>
                    ) : (
                      <Link
                        to={contentPath(course.kind)}
                        params={{ id: course.id, conteudoId: c.id }}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex min-h-10 items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-lp-yellow/60",
                          active && "bg-lp-orange font-bold text-lp-on-orange hover:bg-lp-orange",
                        )}
                      >
                        {inner}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

/**
 * Vídeo do bucket course-media com o player padrão do navegador.
 * Retoma do ponto salvo, salva a cada 10s / ao pausar / ao sair e
 * o banco conclui automaticamente ao atingir 90% da duração.
 */
function VideoContent({
  content,
  progress,
}: {
  content: ModuleContent;
  progress?: ContentProgress | undefined;
}) {
  const qc = useQueryClient();
  const url = useMediaUrl(content.media_path);
  const ref = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const state = useRef({
    maxWatched: progress?.watched_seconds ?? 0,
    lastSaved: -1,
    saving: false,
  });

  const persist = useMemo(
    () =>
      async (force = false) => {
        const v = ref.current;
        if (!v || !Number.isFinite(v.currentTime)) return;
        const pos = Math.floor(v.currentTime);
        state.current.maxWatched = Math.max(state.current.maxWatched, pos);
        if (
          !force &&
          (state.current.saving || Math.abs(pos - state.current.lastSaved) < SAVE_EVERY_SECONDS)
        )
          return;
        state.current.saving = true;
        state.current.lastSaved = pos;
        try {
          const ended = v.ended || (v.duration > 0 && pos >= v.duration - 1);
          const row = await saveContentProgress({
            contentId: content.id,
            lastPositionSeconds: ended ? 0 : pos,
            watchedSeconds: state.current.maxWatched,
            // Se o cadastro não tiver duração, conclui quando o vídeo termina.
            completed: ended && content.duration_seconds === 0,
          });
          if (row.status === "completed") {
            void qc.invalidateQueries({ queryKey: ["learning"] });
          }
        } catch {
          // Falha silenciosa: tenta de novo no próximo salvamento.
        } finally {
          state.current.saving = false;
        }
      },
    [content.id, content.duration_seconds, qc],
  );

  // Salva ao sair da página/aba e ao desmontar.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void persist(true);
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      void persist(true).then(() => qc.invalidateQueries({ queryKey: ["learning"] }));
    };
  }, [persist, qc]);

  if (url.isLoading)
    return <div className="aspect-video w-full animate-pulse rounded-xl bg-lp-track" />;

  if (!url.data || failed) {
    return (
      <div className="grid aspect-video w-full place-items-center rounded-xl bg-lp-yellow/60 p-6 text-center">
        <div className="grid justify-items-center gap-2">
          <VideoOff className="h-10 w-10 text-lp-orange-strong" aria-hidden />
          <p className="font-semibold">Vídeo ainda não disponível</p>
          <p className="max-w-sm text-sm text-lp-ink-soft">
            O arquivo deste vídeo ainda não foi enviado. Você pode marcar como concluído para
            seguir.
          </p>
        </div>
      </div>
    );
  }

  return (
    <video
      ref={ref}
      src={url.data}
      controls
      playsInline
      preload="metadata"
      className="aspect-video w-full rounded-xl bg-black"
      onLoadedMetadata={(e) => {
        const v = e.currentTarget;
        const resume = progress?.last_position_seconds ?? 0;
        if (resume > 0 && resume < v.duration - 5) v.currentTime = resume;
      }}
      onTimeUpdate={() => void persist()}
      onPause={() => void persist(true)}
      onEnded={() => void persist(true)}
      onError={() => setFailed(true)}
    >
      Seu navegador não consegue reproduzir este vídeo.
    </video>
  );
}
