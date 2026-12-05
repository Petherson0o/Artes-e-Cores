import { assertEquals } from "jsr:@std/assert";
import { matchesKeywords } from "./core.ts";

const keywords = [
  "artesanato",
  "artesão",
  "artesã",
  "artesanal",
  "economia criativa",
  "renda de bilro",
  "cerâmica artesanal",
  "feira de artesanato",
  "bordado",
  "cultura popular",
  "patrimônio imaterial",
  "mestres da cultura",
  "mestras da cultura",
  "trabalho artesanal"
];

Deno.test("aceita conteúdo sobre artesanato", () => {
  assertEquals(matchesKeywords("Feira de artesanato no Ceará", keywords), true);
});

Deno.test("aceita expressão renda de bilro", () => {
  assertEquals(matchesKeywords("Renda de bilro ganha destaque", keywords), true);
});

Deno.test("aceita associação de artesãos", () => {
  assertEquals(matchesKeywords("Edital para associação de artesãos", keywords), true);
});

Deno.test("aceita cerâmica artesanal", () => {
  assertEquals(matchesKeywords("Oficina de cerâmica artesanal", keywords), true);
});

Deno.test("aceita bordado artesanal", () => {
  assertEquals(matchesKeywords("Projeto de bordado artesanal", keywords), true);
});

Deno.test("rejeita pesca artesanal", () => {
  assertEquals(matchesKeywords("Pesca artesanal de caranguejo", keywords), false);
});

Deno.test("rejeita economia criativa genérica", () => {
  assertEquals(matchesKeywords("Edital de economia criativa", keywords), false);
});

Deno.test("rejeita pontos de cultura genéricos", () => {
  assertEquals(matchesKeywords("Premiação de Pontos de Cultura", keywords), false);
});

Deno.test("rejeita mestre da cultura sem relação com artesanato", () => {
  assertEquals(matchesKeywords("Prêmio Mestre João Caboclo de Cultura Viva", keywords), false);
});

Deno.test("rejeita quadrilhas juninas", () => {
  assertEquals(matchesKeywords("Edital para festivais de quadrilhas juninas", keywords), false);
});

Deno.test("rejeita aulas de capoeira", () => {
  assertEquals(matchesKeywords("Escola de Cultura Viver Capoeira", keywords), false);
});

Deno.test("rejeita conteúdo sem relação com artesanato", () => {
  assertEquals(matchesKeywords("Aulas de matemática para crianças", keywords), false);
});

Deno.test("aceita construção de pífanos pela descrição", () => {
  assertEquals(
    matchesKeywords(
      "Vanildo Franco Curso de Construção de Pífanos de Taquara no ateliê Atos Percussivos",
      keywords
    ),
    true
  );
});

Deno.test("aceita pífano de taquara", () => {
  assertEquals(matchesKeywords("Pífano de taquara", keywords), true);
});

Deno.test("rejeita artesanato fora do escopo", () => {
  assertEquals(matchesKeywords("Pesca artesanal e economia criativa", keywords), false);
});
