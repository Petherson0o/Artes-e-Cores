import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth";
import { AdminLearningFeedback } from "@/components/learning/AdminLearningFeedback";
import { AdminNews } from "@/components/news/AdminNews";
import { formatBRL, formatDate, ORDER_STATUS_LABEL, parseBRLToCents } from "@/lib/format";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Administração — Arte & Cores" },
      { name: "description", content: "Acompanhe categorias, artesãos, produtos e pedidos da plataforma." },
      { property: "og:title", content: "Administração — Arte & Cores" },
      { property: "og:description", content: "Visão geral da plataforma Arte & Cores." },
    ],
  }),
  component: Admin,
});

function Admin() {
  const { user, roles, loading } = useAuth();
  const qc = useQueryClient();
  const isAdmin = roles.includes("admin");

  const { data } = useQuery({
    queryKey: ["admin-overview"],
    enabled: isAdmin,
    queryFn: async () => {
      const [categories, artisans, products, orders] = await Promise.all([
        supabase.from("categories").select("id,name,active").order("name"),
        supabase.from("artisan_profiles").select("id,store_name,city,featured").order("store_name"),
        supabase.from("products").select("id,status"),
        supabase
          .from("orders")
          .select("id,order_number,status,total_cents,created_at")
          .order("created_at", { ascending: false })
          .limit(10),
      ]);
      if (categories.error) throw categories.error;
      if (artisans.error) throw artisans.error;
      if (products.error) throw products.error;
      if (orders.error) throw orders.error;
      return {
        categories: categories.data,
        artisans: artisans.data,
        products: products.data,
        orders: orders.data,
      };
    },
  });

  const { data: plans } = useQuery({
    queryKey: ["admin-plans"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("plans")
        .select("*")
        .order("audience")
        .order("sort_order");
      if (error) throw error;
      return data;
    },
  });

  const updatePlan = useMutation({
    mutationFn: async ({ id, active, price }: { id: string; active?: boolean; price?: string }) => {
      const payload = {
        ...(active === undefined ? {} : { active }),
        ...(price === undefined ? {} : { price_cents: parseBRLToCents(price) }),
      };
      const { error } = await supabase.from("plans").update(payload).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin-plans"] });
      toast.success("Plano atualizado");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Não foi possível atualizar o plano."),
  });

  const toggleCategory = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from("categories").update({ active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin-overview"] });
      void qc.invalidateQueries({ queryKey: ["categories"] });
      toast.success("Categoria atualizada");
    },
    onError: () => toast.error("Não foi possível atualizar a categoria."),
  });

  const toggleFeatured = useMutation({
    mutationFn: async ({ id, featured }: { id: string; featured: boolean }) => {
      const { error } = await supabase.from("artisan_profiles").update({ featured }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["admin-overview"] });
      toast.success("Destaque atualizado");
    },
    onError: () => toast.error("Não foi possível atualizar o destaque."),
  });

  if (!loading && (!user || !isAdmin)) {
    return (
      <AppShell>
        <div className="craft-card p-10 text-center">
          <h1 className="text-lg">Área restrita à administração</h1>
          <Button asChild className="mt-4">
            <Link to="/">Voltar ao início</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <h1 className="mb-4 text-2xl">Administração</h1>

      <div className="mb-5 grid grid-cols-3 gap-3">
        <div className="craft-card p-4">
          <p className="text-xs text-muted-foreground">Artesãos</p>
          <p className="font-display text-xl">{data?.artisans.length ?? 0}</p>
        </div>
        <div className="craft-card p-4">
          <p className="text-xs text-muted-foreground">Produtos publicados</p>
          <p className="font-display text-xl">
            {data?.products.filter((p) => p.status === "published").length ?? 0}
          </p>
        </div>
        <div className="craft-card p-4">
          <p className="text-xs text-muted-foreground">Categorias ativas</p>
          <p className="font-display text-xl">
            {data?.categories.filter((c) => c.active).length ?? 0}
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="craft-card p-4">
          <h2 className="section-title mb-3">Categorias</h2>
          <ul className="grid gap-2 text-sm">
            {(data?.categories ?? []).map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{c.name}</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => toggleCategory.mutate({ id: c.id, active: !c.active })}
                >
                  {c.active ? "Desativar" : "Ativar"}
                </Button>
              </li>
            ))}
          </ul>
        </section>

        <section className="craft-card p-4">
          <h2 className="section-title mb-3">Artesãos</h2>
          <ul className="grid gap-2 text-sm">
            {(data?.artisans ?? []).map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  {a.store_name}
                  {a.city ? ` · ${a.city}` : ""}
                </span>
                <Button
                  size="sm"
                  variant={a.featured ? "secondary" : "outline"}
                  onClick={() => toggleFeatured.mutate({ id: a.id, featured: !a.featured })}
                >
                  {a.featured ? "Em destaque" : "Destacar"}
                </Button>
              </li>
            ))}
          </ul>
        </section>

        <section className="craft-card p-4 lg:col-span-2">
          <h2 className="section-title mb-3">Planos</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {(plans ?? []).map((plan) => (
              <div key={plan.id} className="rounded-lg border border-border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{plan.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {plan.audience === "artisan" ? "Artesão" : "Cliente"} · {plan.billing_interval}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={plan.active ? "secondary" : "outline"}
                    onClick={() => updatePlan.mutate({ id: plan.id, active: !plan.active })}
                  >
                    {plan.active ? "Ativo" : "Inativo"}
                  </Button>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <Input
                    defaultValue={(plan.price_cents / 100).toFixed(2).replace(".", ",")}
                    className="max-w-32"
                    aria-label={`Preço de ${plan.name}`}
                    onBlur={(e) => {
                      const next = parseBRLToCents(e.currentTarget.value);
                      if (next !== plan.price_cents) updatePlan.mutate({ id: plan.id, price: e.currentTarget.value });
                    }}
                  />
                  <span className="text-xs text-muted-foreground">R$ / mês (editável)</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="craft-card p-4 lg:col-span-2">
          <h2 className="section-title mb-3">Últimos pedidos</h2>
          <ul className="grid gap-2 text-sm">
            {(data?.orders ?? []).map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  #{String(o.order_number).padStart(5, "0")} · {formatDate(o.created_at)}
                </span>
                <span className="flex items-center gap-2">
                  <Badge variant="secondary">{ORDER_STATUS_LABEL[o.status]}</Badge>
                  {formatBRL(o.total_cents)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <AdminLearningFeedback />

        <AdminNews />
      </div>
    </AppShell>
  );
}
