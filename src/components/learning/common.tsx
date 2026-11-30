/**
 * Peças comuns das áreas de Cursos e Tutoriais.
 * Visual provisório (padrão atual do sistema) — será ajustado ao design base.
 */
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import ReactMarkdown from "react-markdown";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/lib/auth";
import {
  COURSE_STATUS_LABEL,
  CONTENT_TYPE_LABEL,
  KIND_LABEL,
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
        <PageSkeleton />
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
  return <AppShell>{children}</AppShell>;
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
    <div className="craft-card flex flex-col items-center gap-3 p-10 text-center">
      {icon && <div className="text-muted-foreground">{icon}</div>}
      <h2 className="text-lg">{title}</h2>
      {description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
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
export function ProgressBar({ value, label }: { value: number; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="grid gap-1">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label ?? "Progresso"}</span>
        <span className="font-semibold text-foreground">{v}%</span>
      </div>
      <Progress value={v} aria-label={`${label ?? "Progresso"}: ${v}%`} />
    </div>
  );
}

const STATUS_STYLE: Record<CourseStatus, string> = {
  not_started: "bg-muted text-muted-foreground",
  in_progress: "bg-gold/30 text-gold-foreground",
  completed: "bg-forest text-forest-foreground",
  passed: "bg-forest text-forest-foreground",
  failed: "bg-secondary text-secondary-foreground",
};

export function CourseStatusBadge({ status }: { status: CourseStatus }) {
  const Icon =
    status === "not_started" ? CircleDashed : status === "in_progress" ? CircleDot : CheckCircle2;
  return (
    <Badge variant="secondary" className={cn("gap-1 border-0", STATUS_STYLE[status])}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {COURSE_STATUS_LABEL[status]}
    </Badge>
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
    ? { Icon: Lock, label: "Bloqueado", cls: "text-muted-foreground" }
    : status === "completed"
      ? { Icon: CheckCircle2, label: isModule ? "Concluído" : "Assistiu", cls: "text-forest" }
      : status === "in_progress"
        ? { Icon: CircleDot, label: "Em andamento", cls: "text-primary" }
        : {
            Icon: CircleDashed,
            label: isModule ? "Pendente" : "Não assistiu",
            cls: "text-muted-foreground",
          };
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 text-xs", conf.cls)}>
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

export function PlaceholderBadge({ show }: { show?: boolean }) {
  if (!show) return null;
  return (
    <Badge variant="outline" className="border-dashed text-[10px] uppercase tracking-wide">
      Teste
    </Badge>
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
  if (!children)
    return <p className="text-sm text-muted-foreground">Conteúdo ainda não disponível.</p>;
  return (
    <div
      className={cn(
        "max-w-prose text-[15px] leading-relaxed",
        "[&_h1]:mt-6 [&_h1]:mb-2 [&_h1]:text-xl [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:text-lg [&_h3]:mt-4 [&_h3]:mb-1 [&_h3]:font-semibold",
        "[&_p]:my-3 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1.5",
        "[&_strong]:font-semibold [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-gold [&_blockquote]:pl-4 [&_blockquote]:italic",
        "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1",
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
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <Sparkles className="h-3.5 w-3.5" aria-hidden />
      {children} — em breve
    </span>
  );
}
