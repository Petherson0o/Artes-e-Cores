import { createFileRoute } from "@tanstack/react-router";
import { LearningGate } from "@/components/learning/common";
import { ContentPlayerPage } from "@/components/learning/ContentPlayerPage";

export const Route = createFileRoute("/tutoriais/$id/conteudo/$conteudoId")({
  head: () => ({
    meta: [
      { title: "Conteúdo do tutorial — Arte & Cores" },
      { name: "description", content: "Assista e acompanhe seu progresso." },
    ],
  }),
  component: Page,
});

function Page() {
  const { id, conteudoId } = Route.useParams();
  return (
    <LearningGate>
      <ContentPlayerPage kind="tutorial" courseId={id} contentId={conteudoId} />
    </LearningGate>
  );
}
