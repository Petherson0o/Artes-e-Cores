import { createFileRoute } from "@tanstack/react-router";
import { LearningGate } from "@/components/learning/common";
import { CatalogPage } from "@/components/learning/CatalogPage";

export const Route = createFileRoute("/cursos/")({
  head: () => ({
    meta: [
      { title: "Cursos — Arte & Cores" },
      { name: "description", content: "Minicursos de informática básica para artesãos." },
    ],
  }),
  component: Page,
});

function Page() {
  return (
    <LearningGate>
      <CatalogPage kind="course" />
    </LearningGate>
  );
}
