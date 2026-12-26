import { brief } from "./insights.mjs";

// Only match commands that can be carried out locally. No external side effects.
const commands = {
  risk: [
    "maior risco de cancelamento",
    "risco financeiro",
    "dinheiro em risco",
    "evitar cancelamentos",
    "prejuizo",
    "valor em risco",
  ],
  conflict: [
    "conflitos de status",
    "conciliar divergencias de status",
    "duplicados",
    "registros duplicados",
    "pedidos repetidos",
    "status conflitante",
  ],
  late: [
    "mais atrasados",
    "atraso",
    "entregas atrasadas",
    "prazo vencido",
    "maior atraso",
    "atrasos",
  ],
  process: [
    "investigar padroes",
    "causa raiz",
    "problemas recorrentes",
    "falhas de processo",
    "investigacoes",
    "padrao detectado",
  ],
  next: [
    "proximo pedido",
    "prioridades",
    "quem atender primeiro",
    "pendentes",
    "prioridade",
    "fila de hoje",
    "proxima tarefa",
  ],
  reviewed: [
    "pedidos revisados",
    "revisadas",
    "tarefas concluidas",
    "finalizados",
    "ja analisei",
    "concluidos",
  ],
};
const words = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .match(/[a-z0-9]+/g)
    ?.filter(
      (t) =>
        t.length > 2 &&
        ![
          "dos",
          "das",
          "com",
          "por",
          "qual",
          "que",
          "uma",
          "pedidos",
          "pedido",
          "tarefas",
          "tarefa",
          "quais",
          "mostrar",
          "listar",
          "ver",
          "mais",
          "maior",
        ].includes(t),
    ) || [];
const vocabulary = new Set();
const model = Object.entries(commands).map(([intent, samples]) => {
  const counts = new Map(),
    tokens = samples.flatMap(words);
  for (let t of tokens) {
    vocabulary.add(t);
    counts.set(t, (counts.get(t) || 0) + 1);
  }
  return { intent, counts, total: tokens.length };
});
// Multinomial Naive Bayes with equal priors and Laplace smoothing.
export function intentOf(text) {
  const tokens = words(text).filter((t) => vocabulary.has(t));
  if (!tokens.length) return null;
  const ranking = model
    .map((m) => ({
      intent: m.intent,
      score: tokens.reduce(
        (sum, t) =>
          sum +
          Math.log(((m.counts.get(t) || 0) + 1) / (m.total + vocabulary.size)),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score);
  return ranking[0].score - ranking[1].score > 0.25 ? ranking[0].intent : null;
}
export function shortlist(plan, data, intent = "next", team = "") {
  const ids = plan.jobs
    .map((j, i) => i)
    .filter((i) => {
      const j = plan.jobs[i],
        x = data[i];
      if (team && team !== j.team) return false;
      if (intent === "reviewed") return j.state === "Revisado";
      if (j.state === "Revisado") return false;
      switch (intent) {
        case "conflict":
          return x.conflict;
        case "late":
          return x.late > 0 && !x.data_entrega;
        case "risk":
          return x.cancel > 0;
        case "process":
          return Boolean(j.signal);
        default:
          return true;
      }
    });
  if (intent === "risk") ids.sort((a, b) => data[b].cancel - data[a].cancel);
  if (intent === "late") ids.sort((a, b) => data[b].late - data[a].late);
  return ids;
}
export function workOrders(plan, data) {
  const groups = new Map();
  plan.jobs.forEach((j, i) => {
    if (j.state === "Revisado") return;
    if (!groups.has(j.team))
      groups.set(j.team, { team: j.team, minutes: 0, risk: 0, tasks: [] });
    const g = groups.get(j.team);
    g.minutes += 12;
    g.risk += data[i].cancel;
    g.tasks.push({
      priority: i + 1,
      order: j.id,
      check: brief(data[i], j)[0],
      action: j.action,
      signal: j.signal,
      option: j.recommendation,
    });
  });
  return [...groups.values()].sort(
    (a, b) => b.risk - a.risk || b.minutes - a.minutes,
  );
}
