/**
 * Seção "Feedbacks de cursos e tutoriais" da área administrativa (Etapa 6).
 * Lista filtrável por curso/tutorial, categoria e situação; marcar como resolvido.
 * Segue o visual atual da página /admin (craft-card), não o do módulo de cursos.
 */
import { useState } from "react";
import { CheckCircle2, MessageSquare, RotateCcw, Star } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";
import {
  FEEDBACK_CATEGORY_LABEL,
  KIND_LABEL,
  learningErrorMessage,
  useAdminFeedback,
  useCatalog,
  useSetFeedbackResolved,
  type AdminFeedbackFilters,
  type FeedbackCategory,
} from "@/lib/learning";

const selectCls =
  "h-10 rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function AdminLearningFeedback() {
  const [filters, setFilters] = useState<AdminFeedbackFilters>({ status: "open" });
  const catalog = useCatalog();
  const feedback = useAdminFeedback(filters);
  const setResolved = useSetFeedbackResolved();

  const toggle = (id: string, resolved: boolean) =>
    setResolved.mutate(
      { id, resolved },
      {
        onSuccess: () => toast.success(resolved ? "Marcado como resolvido" : "Reaberto"),
        onError: (e) => toast.error(learningErrorMessage(e)),
      },
    );

  return (
    <section className="craft-card p-4 lg:col-span-2" aria-labelledby="admin-feedback-title">
      <h2 id="admin-feedback-title" className="section-title mb-3 flex items-center gap-2">
        <MessageSquare className="h-5 w-5" aria-hidden /> Feedbacks de cursos e tutoriais
      </h2>

      <div className="mb-4 grid gap-2 sm:grid-cols-3">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Curso ou tutorial
          <select
            className={selectCls}
            value={filters.courseId ?? ""}
            onChange={(e) => setFilters((f) => ({ ...f, courseId: e.target.value || undefined }))}
          >
            <option value="">Todos</option>
            {(catalog.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {KIND_LABEL[c.kind].singular}: {c.title}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Categoria
          <select
            className={selectCls}
            value={filters.category ?? ""}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                category: (e.target.value || undefined) as FeedbackCategory | undefined,
              }))
            }
          >
            <option value="">Todas</option>
            {(Object.keys(FEEDBACK_CATEGORY_LABEL) as FeedbackCategory[]).map((c) => (
              <option key={c} value={c}>
                {FEEDBACK_CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Situação
          <select
            className={selectCls}
            value={filters.status ?? "all"}
            onChange={(e) =>
              setFilters((f) => ({
                ...f,
                status: e.target.value as AdminFeedbackFilters["status"],
              }))
            }
          >
            <option value="open">Em aberto</option>
            <option value="resolved">Resolvidos</option>
            <option value="all">Todos</option>
          </select>
        </label>
      </div>

      {feedback.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando feedbacks...</p>
      ) : feedback.error ? (
        <div className="flex items-center gap-3 text-sm">
          <span>Não foi possível carregar. {learningErrorMessage(feedback.error)}</span>
          <Button size="sm" variant="outline" onClick={() => void feedback.refetch()}>
            Tentar novamente
          </Button>
        </div>
      ) : (feedback.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhum feedback encontrado com esses filtros.
        </p>
      ) : (
        <ul className="grid gap-3">
          {(feedback.data ?? []).map((f) => (
            <li key={f.id} className="grid gap-2 rounded-lg border border-border p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{FEEDBACK_CATEGORY_LABEL[f.category]}</Badge>
                {f.rating !== null && (
                  <span
                    className="inline-flex items-center gap-0.5"
                    aria-label={`${f.rating} de 5 estrelas`}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className={
                          n <= (f.rating ?? 0)
                            ? "h-4 w-4 fill-primary text-primary"
                            : "h-4 w-4 text-muted"
                        }
                        aria-hidden
                      />
                    ))}
                  </span>
                )}
                {f.resolved && (
                  <Badge className="bg-forest text-forest-foreground">Resolvido</Badge>
                )}
                <span className="ml-auto text-xs text-muted-foreground">
                  {formatDate(f.created_at)}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {f.course_kind ? `${KIND_LABEL[f.course_kind].singular}: ` : ""}
                <strong className="text-foreground">{f.course_title}</strong>
                {f.module_title && ` · Módulo: ${f.module_title}`}
                {f.content_title && ` · Conteúdo: ${f.content_title}`}
                {" · por "}
                {f.user_name ?? "usuário"}
              </p>
              {f.comment && <p className="whitespace-pre-line">{f.comment}</p>}
              <div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={setResolved.isPending}
                  onClick={() => toggle(f.id, !f.resolved)}
                >
                  {f.resolved ? (
                    <>
                      <RotateCcw className="mr-1 h-4 w-4" aria-hidden /> Reabrir
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="mr-1 h-4 w-4" aria-hidden /> Marcar como resolvido
                    </>
                  )}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
