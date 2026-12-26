import test from "node:test";
import assert from "node:assert/strict";
import { csv, analyze, promise, dispatch, investigate } from "./engine.mjs";
import { demo } from "./demo.mjs";
test("separação, sábado, domingo e feriado", () => {
  for (let d of ["04", "05", "06"])
    assert.equal(promise("2026-09-" + d, 1), "2026-09-09");
  assert.equal(promise("2026-10-09", 1), "2026-10-14");
});
test("vírgulas, aspas e linhas", () =>
  assert.deepEqual(csv('a,b\r\n"x,y","c""d"'), [{ a: "x,y", b: 'c"d' }]));
test("prioridade e consolidação", () => {
  const a = analyze(...demo());
  assert.equal(a.length, 640);
  assert.equal(a.filter((x) => x.conflict).length, 14);
  assert.ok(a.every((x, i) => !i || x.score <= a[i - 1].score));
  assert.ok(a.filter((x) => x.data_entrega).every((x) => x.cancel === 0));
  let { jobs, findings } = dispatch(a, 150);
  assert.equal(new Set(jobs.map((x) => x.id)).size, 150);
  assert.ok(findings.some((g) => g.values.includes("M5")));
  assert.ok(jobs.some((j) => j.signal));
  assert.equal(investigate(a.slice(0, 10)).length, 0);
});
test("não aceitar rota ausente", () => {
  let [a, b] = demo();
  assert.throws(() => analyze(a, b, []));
});
import { resolution, scenario, group, brief } from "./insights.mjs";
test("conflito bloqueia proposta financeira e prevalece na revisão", () => {
  const x = { tipo_excecao: "extravio", value: 100, reship: 25 };
  assert.equal(resolution(x).option, "Avaliar reenvio");
  assert.equal(resolution({ ...x, conflict: true }).option, "Investigar");
  assert.match(brief({ ...x, conflict: true })[0], /status/);
  assert.equal(resolution({ ...x, reship: 110 }).option, "Avaliar reembolso");
});
test("somas e simulação respeitam a capacidade", () => {
  const a = analyze(...demo());
  const s = scenario(a, 1, 0.25);
  assert.equal(s.today, a[0].cancel);
  assert.equal(s.recovery, s.today * 0.25);
  assert.equal(
    group(a, "uf", "count").reduce((t, g) => t + g.count, 0),
    a.length,
  );
});
import { intentOf, workOrders, shortlist } from "./agent.mjs";
test("classificação de comandos e rejeição de vocabulário desconhecido", () => {
  for (let [q, k] of [
    ["Quais pedidos têm maior risco?", "risk"],
    ["quero revisar os conflitos de status", "conflict"],
    ["mais atrasados", "late"],
    ["Quais são os padrões?", "process"],
    ["próximo pedido", "next"],
    ["revisados", "reviewed"],
    ["bom dia", null],
  ])
    assert.equal(intentOf(q), k);
});
test("ordens refletem prioridade, revisão, reabertura e tempo pendente", () => {
  let a = analyze(...demo()),
    p = dispatch(a, 150);
  const pending = () => workOrders(p, a).reduce((s, g) => s + g.minutes, 0);
  assert.equal(pending(), 1800);
  const risks = shortlist(p, a, "risk");
  assert.ok(
    risks.every(
      (i, k) =>
        a[i].cancel > 0 && (!k || a[i].cancel <= a[risks[k - 1]].cancel),
    ),
  );
  p.jobs[0].state = "Revisado";
  assert.equal(pending(), 1788);
  assert.deepEqual(shortlist(p, a, "reviewed"), [0]);
  assert.ok(
    shortlist(p, a, "next", p.jobs[1].team).every(
      (i) => p.jobs[i].team === p.jobs[1].team,
    ),
  );
  p.jobs[0].state = "Pendente";
  assert.equal(pending(), 1800);
});
