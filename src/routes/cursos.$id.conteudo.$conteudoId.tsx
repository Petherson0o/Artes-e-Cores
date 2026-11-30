import { createFileRoute } from "@tanstack/react-router";
import { LearningGate } from "@/components/learning/common";
import { ContentPlayerPage } from "@/components/learning/ContentPlayerPage";

export const Route = createFileRoute("/cursos/$id/conteudo/$conteudoId")({
  head: () => ({
    meta: [
      { title: "Conteúdo do curso — Arte & Cores" },
      { name: "description", content: "Assista e acompanhe seu progresso." },
    ],
  }),
  component: Page,
});

function Page() {
  const { id, conteudoId } = Route.useParams();
  return (
    <LearningGate>
      <ContentPlayerPage kind="course" courseId={id} contentId={conteudoId} />
    </LearningGate>
  );
}
