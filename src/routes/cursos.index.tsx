import { createFileRoute } from "@tanstack/react-router";
import { LearningGate } from "@/components/learning/common";
import { CatalogPage } from "@/components/learning/CatalogPage";

export const Route = createFileRoute("/cursos/")({
  validateSearch: (search: Record<string, unknown>): { aba?: "notas" } =>
    search["aba"] === "notas" ? { aba: "notas" } : {},
  head: () => ({
    meta: [
      { title: "Cursos — Arte & Cores" },
      { name: "description", content: "Minicursos de informática básica para artesãos." },
    ],
  }),
  component: Page,
});

function Page() {
  const { aba } = Route.useSearch();
  return (
    <LearningGate>
      <CatalogPage kind="course" initialTab={aba === "notas" ? "notas" : "meus"} />
    </LearningGate>
  );
}
