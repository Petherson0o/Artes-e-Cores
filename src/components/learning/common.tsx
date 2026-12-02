/**
 * Peças comuns das áreas de Cursos e Tutoriais.
 * Visual provisório (padrão atual do sistema) — será ajustado ao design base.
 */
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import ReactMarkdown from "react-markdown";
import "@fontsource/open-sans/400.css";
import "@fontsource/open-sans/600.css";
import "@fontsource/open-sans/700.css";
import "@fontsource/permanent-marker/400.css";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  CircleDashed,
  CircleDot,
  ClipboardCheck,
  FileText,
  Lock,
  PlayCircle,
  SearchX,
  ShieldOff,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth";
import {
  COURSE_STATUS_LABEL,
  CONTENT_TYPE_LABEL,
  KIND_LABEL,
  formatDuration,
  learningErrorMessage,
  useCanLearn,
  type ContentType,
  type CourseStatus,
  type LearningKind,
  type ProgressStatus,
} from "@/lib/learning";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Caminhos (cursos e tutoriais compartilham as mesmas telas)
// ---------------------------------------------------------------------------
export const listPath = (kind: LearningKind) => (kind === "course" ? "/cursos" : "/tutoriais");
export const detailPath = (kind: LearningKind) =>
  kind === "course" ? ("/cursos/$id" as const) : ("/tutoriais/$id" as const);
export const contentPath = (kind: LearningKind) =>
  kind === "course"
    ? ("/cursos/$id/conteudo/$conteudoId" as const)
    : ("/tutoriais/$id/conteudo/$conteudoId" as const);

// ---------------------------------------------------------------------------
// Controle de acesso: só artesão e admin
// ---------------------------------------------------------------------------
export function LearningGate({ children }: { children: ReactNode }) {
  const { loading, user } = useAuth();
  const canLearn = useCanLearn();

  if (loading) {
    return (
      <AppShell>
        <LpPage>
          <PageSkeleton />
        </LpPage>
      </AppShell>
    );
  }
  if (!user) {
    return (
      <AppShell>
        <StateCard
          icon={<ShieldOff className="h-8 w-8" />}
          title="Entre na sua conta para continuar"
          action={
            <Button asChild>
              <Link to="/auth">Entrar</Link>
            </Button>
          }
        />
      </AppShell>
    );
  }
  if (!canLearn) {
    return (
      <AppShell>
        <StateCard
          icon={<ShieldOff className="h-8 w-8" />}
          title="Esta área é exclusiva para artesãos"
          description="Os cursos e tutoriais ajudam artesãos a usar o computador e a plataforma."
          action={
            <Button asChild variant="outline">
              <Link to="/">Voltar ao início</Link>
            </Button>
          }
        />
      </AppShell>
    );
  }
  return (
    <AppShell>
      <LpPage>{children}</LpPage>
    </AppShell>
  );
}

// ---------------------------------------------------------------------------
// Estados: carregando, erro, vazio, não encontrado
// ---------------------------------------------------------------------------
export function StateCard({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="lp-panel flex flex-col items-center gap-3 p-10 text-center font-lp">
      {icon && <div className="text-lp-orange">{icon}</div>}
      <h2 className="font-lp text-lg font-bold text-lp-ink">{title}</h2>
      {description && <p className="max-w-md text-sm text-lp-ink-soft">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <StateCard
      icon={<AlertTriangle className="h-8 w-8 text-destructive" />}
      title="Não foi possível carregar"
      description={learningErrorMessage(error)}
      action={onRetry && <Button onClick={onRetry}>Tentar novamente</Button>}
    />
  );
}

export function NotFoundState({ kind }: { kind: LearningKind }) {
  return (
    <StateCard
      icon={<SearchX className="h-8 w-8" />}
      title={`${KIND_LABEL[kind].singular} não encontrado`}
      description="Ele pode ter sido removido ou o endereço está incorreto."
      action={
        <Button asChild variant="outline">
          <Link to={listPath(kind)}>Ver {KIND_LABEL[kind].plural.toLowerCase()}</Link>
        </Button>
      }
    />
  );
}

export function PageSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Carregando">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-24 w-full" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-56 w-full" />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Progresso e status (sempre ícone + texto)
// ---------------------------------------------------------------------------
export function ProgressBar({
  value,
  label,
  className,
}: {
  value: number;
  label?: string;
  className?: string;
}) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const text = label ?? "Progresso atual";
  return (
    <div className={cn("grid gap-1.5 font-lp", className)}>
      <span className="text-xs text-current/80">
        {text}: <strong className="font-semibold">{v}%</strong>
      </span>
      <div
        role="progressbar"
        aria-valuenow={v}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${text}: ${v}%`}
        className="h-2.5 w-full overflow-hidden rounded-full bg-lp-track"
      >
        <div
          className="h-full rounded-full bg-lp-orange transition-[width]"
          style={{ width: `${v}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Selo de status no estilo do PDF (borda tracejada).
 * tone="onOrange": dentro dos cartões laranja; tone="onLight": sobre fundo claro.
 */
export function CourseStatusBadge({
  status,
  kind,
  tone = "onLight",
}: {
  status: CourseStatus;
  kind?: LearningKind | undefined;
  tone?: "onOrange" | "onLight";
}) {
  const label =
    status === "not_started"
      ? "Pendente"
      : status === "completed" && kind === "tutorial"
        ? "Visto"
        : COURSE_STATUS_LABEL[status];
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center rounded-md border border-dashed px-3 py-0.5 font-lp text-[11px] font-bold",
        tone === "onOrange"
          ? "border-lp-yellow text-lp-yellow"
          : status === "passed" || status === "completed"
            ? "border-emerald-600 text-emerald-700"
            : status === "failed"
              ? "border-red-500 text-red-600"
              : "border-lp-orange text-lp-orange-strong",
      )}
    >
      {label}
    </span>
  );
}

/** Status de um conteúdo/módulo: bloqueado, pendente, em andamento, concluído. */
export function ItemStatusIcon({
  status,
  locked,
  withLabel = false,
  variant = "content",
}: {
  status?: ProgressStatus | undefined;
  locked?: boolean | undefined;
  withLabel?: boolean | undefined;
  /** "module" usa Pendente/Concluído em vez de Não assistiu/Assistiu. */
  variant?: "content" | "module";
}) {
  const isModule = variant === "module";
  const conf = locked
    ? { Icon: Lock, label: "Bloqueado", cls: "text-lp-ink-soft" }
    : status === "completed"
      ? { Icon: CheckCircle2, label: isModule ? "Concluído" : "Assistiu", cls: "text-emerald-700" }
      : status === "in_progress"
        ? { Icon: CircleDot, label: "Em andamento", cls: "text-lp-orange-strong" }
        : {
            Icon: CircleDashed,
            label: isModule ? "Pendente" : "Não assistiu",
            cls: "text-muted-foreground",
          };
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 text-xs font-semibold", conf.cls)}>
      <conf.Icon className="h-4 w-4" aria-hidden />
      {withLabel ? <span>{conf.label}</span> : <span className="sr-only">{conf.label}</span>}
    </span>
  );
}

const CONTENT_ICON: Record<ContentType, typeof PlayCircle> = {
  video: PlayCircle,
  text: FileText,
  guide: BookOpen,
  checkpoint: ClipboardCheck,
};

export function ContentTypeIcon({ type, className }: { type: ContentType; className?: string }) {
  const Icon = CONTENT_ICON[type];
  return <Icon className={cn("h-4 w-4", className)} aria-label={CONTENT_TYPE_LABEL[type]} />;
}

export function PlaceholderBadge({
  show,
  onOrange = false,
}: {
  show?: boolean;
  onOrange?: boolean;
}) {
  if (!show) return null;
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center rounded-md px-2 py-0.5 font-lp text-[10px] font-bold uppercase tracking-wide",
        onOrange ? "bg-lp-on-orange/20 text-lp-on-orange" : "bg-lp-track text-lp-ink-soft",
      )}
      title="Conteúdo provisório de teste"
    >
      Teste
    </span>
  );
}

/** Remove o prefixo "[TESTE]" do título (o selo já indica). */
export function cleanTitle(title: string) {
  return title.replace(/^\s*\[TESTE\]\s*/i, "");
}

// ---------------------------------------------------------------------------
// Texto formatado (Markdown) para leituras e guias
// ---------------------------------------------------------------------------
export function Markdown({ children }: { children: string | null | undefined }) {
  if (!children) return <p className="text-sm text-lp-ink-soft">Conteúdo ainda não disponível.</p>;
  return (
    <div
      className={cn(
        "max-w-prose text-[15px] leading-relaxed",
        "[&_h1]:mt-6 [&_h1]:mb-2 [&_h1]:text-xl [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-lg [&_h3]:mt-4 [&_h3]:mb-1 [&_h3]:font-semibold",
        "[&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1.5",
        "[&_strong]:font-semibold [&_a]:text-lp-orange-strong [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-lp-orange [&_blockquote]:pl-4 [&_blockquote]:italic",
        "[&_code]:rounded [&_code]:bg-lp-track [&_code]:px-1",
      )}
    >
      <ReactMarkdown>{children}</ReactMarkdown>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Aviso de recurso que chega numa próxima etapa
// ---------------------------------------------------------------------------
export function ComingSoon({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <Sparkles className="h-3.5 w-3.5" aria-hidden />
      {children} — em breve
    </span>
  );
}

// ---------------------------------------------------------------------------
// Peças de página do design (tutoriais.pdf)
// ---------------------------------------------------------------------------

/** Fundo da página (claro #eff0e7 / escuro #353a42), de ponta a ponta. */
export function LpPage({ children }: { children: ReactNode }) {
  return (
    <div className="lp-bleed -mt-4 -mb-28 min-h-[60vh] bg-lp-bg pt-6 pb-28 font-lp text-lp-ink sm:-mb-12 sm:pb-12">
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 sm:px-8">
        {children}
      </div>
    </div>
  );
}

/** Título com ícone laranja e letra de pincel em caixa alta. */
export function LpTitle({
  icon: Icon,
  children,
  as: Tag = "h1",
  className,
}: {
  icon?: typeof BookOpen;
  children: ReactNode;
  as?: "h1" | "h2";
  className?: string;
}) {
  return (
    <Tag
      className={cn(
        "flex items-center gap-3 font-lp-title uppercase tracking-wide text-lp-title",
        Tag === "h1" ? "text-3xl sm:text-4xl" : "text-2xl sm:text-3xl",
        className,
      )}
    >
      {Icon && (
        <Icon
          className="h-9 w-9 shrink-0 fill-lp-orange/25 text-lp-orange sm:h-11 sm:w-11"
          strokeWidth={2.4}
          aria-hidden
        />
      )}
      <span className="min-w-0 leading-tight [overflow-wrap:anywhere]">{children}</span>
    </Tag>
  );
}

/** Faixa amarela de largura total (seção "Conteúdos"). */
export function LpBand({
  title,
  id,
  children,
}: {
  title: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="lp-bleed bg-lp-yellow py-8 text-lp-ink sm:py-10" aria-label={title}>
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-5 px-4 sm:px-8">
        <h2 className="font-lp-title text-2xl uppercase tracking-wide text-lp-ink sm:text-3xl">
          {title}
        </h2>
        {children}
      </div>
    </section>
  );
}

/** Classes dos botões do design: laranja arredondado com texto branco. */
export const lpButton =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-lp-orange px-6 font-lp text-sm font-bold text-lp-on-orange shadow-sm transition-colors hover:bg-lp-orange-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-ink focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50";
export const lpButtonOutline =
  "inline-flex h-11 items-center justify-center gap-1.5 rounded-full border-2 border-lp-orange bg-lp-panel px-5 font-lp text-sm font-bold text-lp-orange-strong transition-colors hover:bg-lp-yellow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lp-ink disabled:pointer-events-none disabled:opacity-50";

/** Botão redondo amarelo com seta ">" (canto dos cartões laranja). */
export function ArrowBubble({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid h-12 w-12 place-items-center rounded-full bg-lp-yellow text-lp-orange-strong ring-[5px] ring-lp-panel",
        className,
      )}
    >
      <ChevronRight className="h-5 w-5" strokeWidth={3} />
    </span>
  );
}

export function DurationTag({ minutes }: { minutes: number }) {
  if (!minutes) return null;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-bold">
      <Clock className="h-3.5 w-3.5" aria-hidden /> {formatDuration(minutes)}
    </span>
  );
}
