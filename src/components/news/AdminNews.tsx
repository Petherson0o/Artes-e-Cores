/**
 * Seção "Arrocha News" da área administrativa: cadastrar, aprovar sugestões
 * da comunidade, destacar, editar, recusar e excluir novidades.
 */
import { useState } from "react";
import { Check, Pencil, Plus, Star, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { formatDate } from "@/lib/format";
import {
  NEWS_TYPE_META,
  newsDateLine,
  newsErrorMessage,
  newsPlace,
  useAdminNews,
  useDeleteNews,
  useReviewNews,
  useSaveNews,
  type NewsItem,
  type NewsStatus,
} from "@/lib/news";
import { NewsForm, emptyNewsForm, formToRow } from "@/components/news/NewsForm";
import { AdminNewsSources } from "@/components/news/AdminNewsSources";

type Tab = NewsStatus | "all" | "sources";

const TABS: { key: Tab; label: string }[] = [
  { key: "pending", label: "Sugestões pendentes" },
  { key: "published", label: "Publicadas" },
  { key: "rejected", label: "Recusadas" },
  { key: "all", label: "Todas" },
  { key: "sources", label: "Fontes automáticas" },
];

const STATUS_LABEL: Record<NewsStatus, string> = {
  pending: "Pendente",
  published: "Publicada",
  rejected: "Recusada",
};

export function AdminNews() {
  const [tab, setTab] = useState<Tab>("pending");
  const [editing, setEditing] = useState<NewsItem | "new" | null>(null);
  const list = useAdminNews(tab === "sources" ? "pending" : tab);
  const pendingCount = useAdminNews("pending").data?.length ?? 0;
  const save = useSaveNews();
  const review = useReviewNews();
  const del = useDeleteNews();

  const ok = (msg: string) => () => toast.success(msg);
  const fail = (e: unknown) => toast.error(newsErrorMessage(e));

  return (
    <section className="craft-card p-4 lg:col-span-2" aria-labelledby="admin-news-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="admin-news-title" className="section-title">
          Arrocha News
        </h2>
        <Button size="sm" onClick={() => setEditing("new")}>
          <Plus className="mr-1 h-4 w-4" aria-hidden /> Nova novidade
        </Button>
      </div>

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Situação">
        {TABS.map((t) => (
          <Button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            size="sm"
            variant={tab === t.key ? "default" : "outline"}
            onClick={() => setTab(t.key)}
          >
            {t.label}
            {t.key === "pending" && pendingCount > 0 && ` (${pendingCount})`}
          </Button>
        ))}
      </div>

      {tab === "sources" ? (
        <AdminNewsSources />
      ) : list.isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando...</p>
      ) : list.error ? (
        <p className="text-sm">Não foi possível carregar. {newsErrorMessage(list.error)}</p>
      ) : (list.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {tab === "pending" ? "Nenhuma sugestão esperando aprovação." : "Nada por aqui."}
        </p>
      ) : (
        <ul className="grid gap-3">
          {(list.data ?? []).map((n) => {
            const date = newsDateLine(n);
            const place = newsPlace(n);
            return (
              <li key={n.id} className="grid gap-2 rounded-lg border border-border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{NEWS_TYPE_META[n.type].label}</Badge>
                  <Badge variant={n.status === "published" ? "default" : "outline"}>
                    {STATUS_LABEL[n.status]}
                  </Badge>
                  {n.pinned && (
                    <Badge variant="outline" className="gap-1">
                      <Star className="h-3 w-3" aria-hidden /> Destaque
                    </Badge>
                  )}
                  {n.source === "comunidade" && (
                    <Badge variant="outline">Sugestão da comunidade</Badge>
                  )}
                  {n.source === "exemplo" && <Badge variant="outline">Exemplo</Badge>}
                  {n.source === "automatica" && (
                    <Badge variant="outline">Robô · {n.source_name ?? "fonte externa"}</Badge>
                  )}
                  <span className="ml-auto text-xs text-muted-foreground">
                    {formatDate(n.created_at)}
                  </span>
                </div>
                <p className="font-semibold">{n.title}</p>
                {n.summary && <p className="line-clamp-2 text-muted-foreground">{n.summary}</p>}
                <p className="text-xs text-muted-foreground">
                  {[place, date?.text, n.link_url].filter(Boolean).join(" · ")}
                </p>
                <div className="flex flex-wrap gap-2">
                  {n.status !== "published" && (
                    <Button
                      size="sm"
                      onClick={() =>
                        review.mutate(
                          { id: n.id, status: "published" },
                          { onSuccess: ok("Publicada"), onError: fail },
                        )
                      }
                    >
                      <Check className="mr-1 h-4 w-4" aria-hidden />{" "}
                      {n.status === "pending" ? "Aprovar e publicar" : "Publicar"}
                    </Button>
                  )}
                  {n.status === "pending" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        review.mutate(
                          { id: n.id, status: "rejected" },
                          { onSuccess: ok("Recusada"), onError: fail },
                        )
                      }
                    >
                      <X className="mr-1 h-4 w-4" aria-hidden /> Recusar
                    </Button>
                  )}
                  {n.status === "published" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        save.mutate(
                          { id: n.id, values: { title: n.title, pinned: !n.pinned } },
                          {
                            onSuccess: ok(n.pinned ? "Destaque removido" : "Destacada"),
                            onError: fail,
                          },
                        )
                      }
                    >
                      <Star className="mr-1 h-4 w-4" aria-hidden />{" "}
                      {n.pinned ? "Tirar destaque" : "Destacar"}
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setEditing(n)}>
                    <Pencil className="mr-1 h-4 w-4" aria-hidden /> Editar
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="sm" variant="ghost" className="text-destructive">
                        <Trash2 className="mr-1 h-4 w-4" aria-hidden /> Excluir
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Excluir esta novidade?</AlertDialogTitle>
                        <AlertDialogDescription>
                          “{n.title}” será apagada de vez.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() =>
                            del.mutate(n.id, { onSuccess: ok("Excluída"), onError: fail })
                          }
                        >
                          Excluir
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[92vh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-2xl border-0 bg-lp-panel p-5 font-lp text-lp-ink">
          <div className="grid gap-1 pr-6">
            <DialogTitle className="font-lp text-xl font-bold">
              {editing === "new" ? "Nova novidade" : "Editar novidade"}
            </DialogTitle>
            <DialogDescription className="text-sm text-lp-ink-soft">
              Aparece para todos no Arrocha News quando publicada.
            </DialogDescription>
          </div>
          {editing !== null && (
            <NewsForm
              admin
              initial={emptyNewsForm(editing === "new" ? null : editing)}
              submitLabel={editing === "new" ? "Salvar" : "Salvar alterações"}
              pending={save.isPending}
              onCancel={() => setEditing(null)}
              onSubmit={(v) =>
                save.mutate(
                  { id: editing === "new" ? undefined : editing.id, values: formToRow(v, true) },
                  {
                    onSuccess: () => {
                      setEditing(null);
                      toast.success("Novidade salva");
                    },
                    onError: fail,
                  },
                )
              }
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
