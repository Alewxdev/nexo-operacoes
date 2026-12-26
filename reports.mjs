import { resolution, scenario, group, dimensions } from "./insights.mjs";
const round = (n) => Math.round(n * 100) / 100;
const cash = (n) =>
  n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
async function library(path) {
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "./vendor/" + path + ".js";
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}
export async function report(format, data, plan, rate, source) {
  const n = plan.jobs.length,
    stats = scenario(data, n, rate);
  const summary = [
    ["Nexo | 30/09/2026", source],
    ["Pedidos únicos", data.length],
    ["Capacidade usada", n],
    ["Horas de trabalho", n / 5],
    ["Risco de cancelamento total (R$)", round(stats.total)],
    ["Cobertura por chegada (R$)", round(stats.base)],
    ["Cobertura Nexo (R$)", round(stats.today)],
    ["Eficácia hipotética", Math.round(rate * 100) + "%"],
    ["Recuperação bruta simulada (R$)", round(stats.recovery)],
    ["Ganho simulado sobre a ordem de chegada (R$)", round(stats.incremental)],
    ["Status em conflito", data.filter((x) => x.conflict).length],
    [
      "Prazos divergentes",
      data.filter((x) => x.due !== x.data_prometida).length,
    ],
    ["Entregas para conciliar", data.filter((x) => x.review).length],
  ];
  if (format === "xlsx") {
    if (!window.XLSX) await library("xlsx.mini.min");
    const X = window.XLSX,
      book = X.utils.book_new();
    const add = (name, rows, widths) => {
      let sheet = X.utils.aoa_to_sheet(rows);
      sheet["!cols"] = widths.map((wch) => ({ wch }));
      if (name !== "Resumo") sheet["!autofilter"] = { ref: sheet["!ref"] };
      X.utils.book_append_sheet(book, sheet, name);
    };
    add("Resumo", summary, [56, 30]);
    add(
      "Plano",
      [
        [
          "Prioridade",
          "Pedido",
          "Exceção",
          "Equipe",
          "Risco R$",
          "Reenvio R$",
          "Reembolso R$",
          "Recomendação",
          "Ação",
          "Estado",
          "Grupo",
          "Parecer revisável",
        ],
        ...plan.jobs.map((j, i) => {
          const x = data[i];
          return [
            i + 1,
            j.id,
            x.tipo_excecao,
            j.team,
            round(x.cancel),
            round(x.reship),
            x.value,
            resolution(x).option,
            j.action,
            j.state,
            j.signal,
            j.draft || "",
          ];
        }),
      ],
      [12, 18, 28, 22, 16, 16, 16, 26, 96, 18, 28, 85],
    );
    add(
      "Investigações",
      [
        [
          "Tipo",
          "Grupo",
          "Casos",
          "Total do tipo",
          "Concentração relativa",
          "Verificação",
        ],
        ...plan.findings.map((g) => [
          g.target,
          g.values.join(" / "),
          g.hits,
          g.total,
          round(g.lift),
          g.action,
        ]),
      ],
      [29, 32, 12, 17, 24, 85],
    );
    add(
      "Indicadores",
      [
        [
          "Dimensão",
          "Grupo",
          "Pedidos",
          "Cancelamento R$",
          "Valor dos pedidos R$",
          "Falhas de personalização",
        ],
        ...Object.entries(dimensions).flatMap(([key, title]) =>
          group(data, key, "count").map((g) => [
            title,
            g.name,
            g.count,
            round(g.risk),
            round(g.amount),
            g.failures,
          ]),
        ),
      ],
      [28, 30, 12, 22, 24, 28],
    );
    X.writeFile(book, "Nexo-Operacoes.xlsx", { compression: true });
    return;
  }
  if (!window.jspdf) await library("jspdf.umd.min");
  const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
  let y = 0;
  const text = (s, x, y, size = 11, color = "#1b2a43", weight = "normal") => {
    doc
      .setFont("helvetica", weight)
      .setFontSize(size)
      .setTextColor(color)
      .text(String(s), x, y);
  };
  const header = (t) => {
    if (y) doc.addPage();
    doc.setFillColor("#12325f").rect(0, 0, 210, 40, "F");
    text(
      "NEXO    /    OPERAÇÕES                                      30 SET 2026     •     " +
        source,
      16,
      14,
      10,
      "#aee1ff",
    );
    text(t, 16, 30, 21, "#ffffff", "bold");
    y = 54;
    text(
      "Revisão humana necessária. Valores simulados, sem garantia de recuperação.",
      16,
      286,
      9,
    );
    text(doc.getNumberOfPages(), 187, 286, 9);
  };
  function line(s, size = 11, bold = false) {
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
    const lines = doc.splitTextToSize(s, 176);
    for (const l of lines) {
      if (y > 271) header("Continuação");
      text(
        l,
        16,
        y,
        size,
        bold ? "#085bc4" : "#283954",
        bold ? "bold" : "normal",
      );
      y += size * 0.5 + 1;
    }
  }
  header("Resumo executivo");
  line("Cobertura adicional de " + cash(stats.today - stats.base), 16, true);
  line(
    "Comparação com os pedidos mais antigos, com a mesma capacidade. A exposição considera cancelamentos logísticos sem entrega.",
  );
  y += 6;
  for (const [k, v] of summary.slice(1)) {
    text(k, 16, y);
    text(String(k.includes("R$") ? cash(v) : v), 152, y, 10, "#085bc4", "bold");
    doc.setDrawColor("#d8e0ef").line(16, y + 3, 194, y + 3);
    y += 11;
  }
  line("Prioridades de processo", 14, true);
  for (const g of plan.findings.slice(0, 2))
    line(g.values.join(" / ") + " • " + g.action);
  line(
    "Valide os padrões pelo volume expedido. A base contém apenas pedidos com exceção.",
    10,
  );
  header("Investigações");
  if (!plan.findings.length) line("Nenhum grupo atingiu os critérios mínimos.");
  for (const g of plan.findings) {
    if (y > 244) header("Investigações");
    line(
      g.target.replaceAll("_", " ") + " | " + g.values.join(" / "),
      12,
      true,
    );
    line(
      g.hits +
        " de " +
        g.total +
        " casos do tipo. Concentração relativa de " +
        g.lift.toFixed(1) +
        "x. " +
        g.action,
      10,
    );
    y += 5;
  }
  header("Plano de ação");
  plan.jobs.forEach((j, i) => {
    if (y > 243) header("Plano de ação");
    line(
      i + 1 + ". " + j.id + "   /   " + j.team + "   /   " + j.state,
      12,
      true,
    );
    line(
      data[i].tipo_excecao.replaceAll("_", " ") +
        "  |  " +
        resolution(data[i]).option +
        "  |  Risco " +
        cash(data[i].cancel),
      10,
    );
    line(j.action, 10);
    y += 5;
  });
  doc.save("Nexo-Operacoes.pdf");
}
