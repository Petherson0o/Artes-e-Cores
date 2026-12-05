/**
 * Modal de feedback (Etapa 6) — um só para conteúdo, módulo ou curso/tutorial.
 * Estrelas 1–5, categoria, comentário (até 2000 caracteres). Precisa de
 * estrelas OU comentário. Pode ser enviado mais de uma vez sobre o mesmo item.
 *
 * Para adicionar uma categoria nova no futuro: inclua o valor no enum
 * feedback_category (banco) e o rótulo em FEEDBACK_CATEGORY_LABEL (learning.ts).
 */
import { useState, type ReactElement } from "react";
import { CheckCircle2, Star } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  FEEDBACK_CATEGORY_LABEL,
  learningErrorMessage,
  useSendFeedback,
  type FeedbackCategory,
} from "@/lib/learning";
import { cn } from "@/lib/utils";
import { lpButton, lpButtonOutline } from "@/components/learning/common";

const MAX_COMMENT = 2000;
const CATEGORIES = Object.keys(FEEDBACK_CATEGORY_LABEL) as FeedbackCategory[];

export type FeedbackTarget = {
  courseId: string;
  moduleId?: string | null | undefined;
  contentId?: string | null | undefined;
  /** O que está sendo avaliado, ex.: "Módulo 1 · Conhecendo o computador". */
  label: string;
};

export function FeedbackDialog({
  target,
  trigger,
  defaultCategory = "rating",
}: {
  target: FeedbackTarget;
  /** Elemento clicável que abre o modal (botão ou link). */
  trigger: ReactElement;
  defaultCategory?: FeedbackCategory;
}) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [category, setCategory] = useState<FeedbackCategory>(defaultCategory);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  const send = useSendFeedback();

  const reset = () => {
    setRating(null);
    setHover(null);
    setCategory(defaultCategory);
    setComment("");
    setSent(false);
  };

  const canSend = (rating !== null || comment.trim().length > 0) && !send.isPending;

  const submit = () => {
    if (!canSend) return;
    send.mutate(
      {
        courseId: target.courseId,
        moduleId: target.moduleId ?? null,
        contentId: target.contentId ?? null,
        category,
        rating,
        comment,
      },
      {
        onSuccess: () => setSent(true),
        onError: (e) => toast.error(learningErrorMessage(e)),
      },
    );
  };

  const shown = hover ?? rating ?? 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="w-[calc(100%-1.5rem)] max-w-md rounded-2xl border-0 bg-lp-panel p-6 font-lp text-lp-ink">
        {sent ? (
          <div className="grid justify-items-center gap-3 py-4 text-center">
            <CheckCircle2 className="h-12 w-12 text-emerald-600" aria-hidden />
            <DialogTitle className="font-lp text-xl font-bold">
              Obrigado pelo seu feedback!
            </DialogTitle>
            <DialogDescription className="text-sm text-lp-ink-soft">
              Ele nos ajuda a melhorar os cursos e tutoriais.
            </DialogDescription>
            <button type="button" className={cn(lpButton, "mt-2")} onClick={() => setOpen(false)}>
              Fechar
            </button>
          </div>
        ) : (
          <form
            className="grid gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="grid gap-1 pr-6">
              <DialogTitle className="font-lp text-xl font-bold">Enviar feedback</DialogTitle>
              <DialogDescription className="text-sm text-lp-ink-soft">
                {target.label}
              </DialogDescription>
            </div>

            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-semibold">Que nota você dá?</legend>
              <div className="flex gap-1" onMouseLeave={() => setHover(null)}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`}
                    aria-pressed={rating === n}
                    onMouseEnter={() => setHover(n)}
                    onClick={() => setRating(rating === n ? null : n)}
                    className="grid h-11 w-11 place-items-center rounded-full transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-lp-orange focus-visible:outline-none"
                  >
                    <Star
                      className={cn(
                        "h-8 w-8",
                        n <= shown ? "fill-lp-orange text-lp-orange" : "text-lp-track",
                      )}
                      aria-hidden
                    />
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-semibold">Sobre o quê?</legend>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={category === c}
                    onClick={() => setCategory(c)}
                    className={cn(
                      "h-10 rounded-full border-2 px-4 text-sm font-semibold transition-colors",
                      category === c
                        ? "border-lp-orange bg-lp-orange text-lp-on-orange"
                        : "border-lp-track bg-lp-panel text-lp-ink hover:border-lp-orange",
                    )}
                  >
                    {FEEDBACK_CATEGORY_LABEL[c]}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="grid gap-1.5">
              <label htmlFor="feedback-comment" className="text-sm font-semibold">
                Comentário {rating === null ? "" : "(opcional)"}
              </label>
              <textarea
                id="feedback-comment"
                value={comment}
                maxLength={MAX_COMMENT}
                onChange={(e) => setComment(e.target.value)}
                rows={4}
                placeholder="Conte o que achou, sua dúvida ou sugestão..."
                className="w-full resize-y rounded-xl border-2 border-lp-track bg-lp-panel p-3 text-sm focus:border-lp-orange focus:outline-none"
              />
              <span className="text-right text-xs text-lp-ink-soft">
                {comment.length}/{MAX_COMMENT}
              </span>
            </div>

            {!canSend && !send.isPending && (
              <p className="-mt-3 text-xs text-lp-ink-soft">
                Dê uma nota ou escreva um comentário para enviar.
              </p>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button type="button" className={lpButtonOutline} onClick={() => setOpen(false)}>
                Cancelar
              </button>
              <button type="submit" className={lpButton} disabled={!canSend}>
                {send.isPending ? "Enviando..." : "Enviar"}
              </button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
