import { createFileRoute } from "@tanstack/react-router";
import { LearningGate } from "@/components/learning/common";
import { CatalogPage } from "@/components/learning/CatalogPage";

export const Route = createFileRoute("/tutoriais/")({
  head: () => ({
    meta: [
      { title: "Tutoriais — Arte & Cores" },
      { name: "description", content: "Tutoriais sobre como usar a plataforma Arte & Cores." },
    ],
  }),
  component: Page,
});

function Page() {
  return (
    <LearningGate>
      <CatalogPage kind="tutorial" />
    </LearningGate>
  );
}
