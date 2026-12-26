import { resolution } from "./insights.mjs";
export const types = {
  atraso_entrega: [
    "Logística",
    "Solicitar posição e nova previsão à transportadora.",
  ],
  rastreio_parado: [
    "Logística",
    "Abrir busca pelo último evento e pedir comprovante de movimentação.",
  ],
  extravio: [
    "Logística",
    "Confirmar perda e disponibilidade antes de propor reenvio ou estorno.",
  ],
  devolvido_transportadora: [
    "Logística",
    "Verificar motivo da devolução e validar o endereço antes de reenviar.",
  ],
  endereco_divergente: [
    "Cadastro",
    "Bloquear despacho e confirmar endereço por canal autenticado.",
  ],
  avaria_transporte: [
    "Qualidade",
    "Conferir evidência da avaria e abrir análise da embalagem.",
  ],
  vazamento_produto: [
    "Qualidade",
    "Revisar vedação e rastrear lote antes de propor reposição.",
  ],
  falha_personalizacao: [
    "Produção",
    "Conferir arte aprovada e solicitar reimpressão em equipamento validado.",
  ],
  item_faltante: [
    "Expedição",
    "Conferir peso, leitura de itens e brinde antes de repor o faltante.",
  ],
  ruptura_pos_venda: [
    "Estoque",
    "Reservar alternativa e confirmar escolha do cliente antes de substituir.",
  ],
  pagamento_pendente: [
    "Financeiro",
    "Conciliar transação antes de cobrar novamente ou liberar envio.",
  ],
};
export function csv(s) {
  let rows = [],
    row = [],
    v = "",
    quoted = false;
  for (let i = 0; i <= s.length; i++) {
    let ch = s[i] ?? "\n";
    if (ch === '"') {
      if (quoted && s[i + 1] === '"') {
        v += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (ch === "," || ch === "\n")) {
      row.push(v.trim());
      v = "";
      if (ch === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else v += ch;
  }
  let keys = rows.shift();
  if (
    !keys ||
    quoted ||
    !rows.length ||
    rows.some((r) => r.length !== keys.length)
  )
    throw Error("Confira as colunas dos CSVs.");
  return rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]])));
}
const day = 86400000,
  iso = (t) => new Date(t).toISOString().slice(0, 10);
const work = (t) =>
  ![0, 6].includes(new Date(t).getUTCDay()) &&
  !["2026-09-07", "2026-10-12"].includes(iso(t));
function date(s) {
  let t = Date.parse(s);
  if (!Number.isFinite(t) || iso(t) !== s || !s.startsWith("2026-"))
    throw Error("Data inválida para o cenário de 2026.");
  return t;
}
export function promise(s, sla) {
  let t = date(s);
  if (!Number.isInteger(sla) || sla < 0 || sla > 90)
    throw Error("SLA inválido");
  for (let n = sla + 1; n > 0;) if (work((t += day))) n--;
  return iso(t);
}
function delay(a, b) {
  let n = 0,
    end = date(b);
  for (let t = date(a) + day; t <= end; t += day) if (work(t)) n++;
  return n;
}
export function analyze(orders, customers, routes) {
  const cs = new Map(customers.map((x) => [x.customer_id, x])),
    rs = new Map(
      routes.map((x) => [x.transportadora + "|" + x.uf_atendida, x]),
    ),
    all = new Map();
  for (let x of orders) {
    let old = all.get(x.order_id);
    if (old) {
      if (Object.keys(x).some((k) => k !== "status" && old[k] !== x[k]))
        throw Error("Pedidos repetidos com divergências além do status.");
      old.conflict ||= old.status !== x.status;
      continue;
    }
    let c = cs.get(x.customer_id),
      r = rs.get(x.transportadora + "|" + x.uf),
      kind = x.tipo_excecao;
    if (!c || !r || !Object.hasOwn(types, kind) || !x.order_id || !x.status)
      throw Error("Verifique tipos, clientes e rotas.");
    let value = +x.valor,
      freight = +r.custo_medio_frete,
      avg = c.receita_acumulada / c.n_pedidos;
    if (![value, freight, avg].every((n) => Number.isFinite(n) && n >= 0))
      throw Error("Valores inválidos.");
    let due = promise(x.data_pedido, +r.sla_contratado_dias_uteis);
    let delivered = !!x.data_entrega,
      late = delay(x.data_prometida, x.data_entrega || "2026-09-30");
    let logistics = [
      "atraso_entrega",
      "rastreio_parado",
      "extravio",
      "devolvido_transportadora",
      "endereco_divergente",
    ].includes(kind);
    let review = delivered && logistics;
    let p =
      !logistics || delivered || !late
        ? 0
        : late <= 2
          ? 0.04
          : late <= 5
            ? 0.1
            : late <= 10
              ? 0.22
              : 0.4;
    let cancel = p * value,
      loyalty = avg * (c.receita_acumulada > 1500 ? 0.35 : 0.14);
    let age = delay(x.data_abertura_excecao, "2026-09-30");
    let score = review ? 0 : cancel + loyalty + Math.min(age, 30) * 1.5;
    let [team, action] = types[kind];
    if (review) {
      team = "Conciliação";
      action =
        "Conferir comprovante e confirmar recebimento antes de encerrar.";
    }
    all.set(x.order_id, {
      ...x,
      value,
      due,
      late,
      p,
      age,
      cancel,
      loyalty,
      score,
      team,
      action,
      review,
      reship: value * 0.24 + freight,
      conflict: false,
    });
  }
  return [...all.values()].sort(
    (a, b) =>
      b.score - a.score ||
      a.data_abertura_excecao.localeCompare(b.data_abertura_excecao) ||
      a.order_id.localeCompare(b.order_id),
  );
}
// One-vs-rest categorical decision stumps learned by binary information gain.
const H = (p) =>
  p <= 0 || p >= 1 ? 0 : -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
export function investigate(data) {
  let N = data.length,
    features = [
      "maquina",
      "cd",
      "turno",
      "transportadora",
      "uf",
      "lote_produto",
      "sku",
      "cd turno",
      "cd turno brinde_no_pedido",
      "transportadora uf",
    ];
  let groups = new Map(),
    totals = {};
  for (let x of data) {
    let target = x.tipo_excecao;
    totals[target] = (totals[target] || 0) + 1;
    for (let f of features) {
      let fields = f.split(" "),
        values = fields.map((k) => x[k]);
      if (values.some((v) => !v)) continue;
      let key = JSON.stringify([f, ...values]);
      if (!groups.has(key))
        groups.set(key, { fields, values, size: 0, counts: {} });
      let g = groups.get(key);
      g.size++;
      g.counts[target] = (g.counts[target] || 0) + 1;
    }
  }
  let findings = [];
  for (let [target, total] of Object.entries(totals)) {
    let best;
    for (let g of groups.values()) {
      let m = g.size,
        hits = g.counts[target] || 0;
      if (hits < 12 || m >= N || hits / m < (1.5 * total) / N) continue;
      let gain =
        H(total / N) -
        (m / N) * H(hits / m) -
        ((N - m) / N) * H((total - hits) / (N - m));
      if (!best || gain > best.gain)
        best = {
          ...g,
          target,
          total,
          hits,
          gain,
          lift: ((hits / m) * N) / total,
        };
    }
    if (best) findings.push(best);
  }
  return findings.sort((a, b) => b.gain - a.gain);
}
export function dispatch(data, limit) {
  let queue = data.slice(0, limit),
    findings = investigate(data);
  for (let g of findings) {
    let f = g.fields[0];
    g.action =
      {
        maquina: "Comparar amostras antes e depois da calibração da máquina.",
        sku: "Cruzar SKU com lotes e inspecionar uma amostra de controle.",
        lote_produto: "Comparar vedação do lote com lotes vizinhos.",
        cd: "Auditar checklist, pesagem e escala do turno.",
        transportadora: "Cruzar manifesto, coleta e primeira leitura por rota.",
      }[f] || "Conferir volume expedido e comparar com o restante da rede.";
  }
  let jobs = queue.map((x) => {
    let signal = findings.find(
      (g) =>
        g.target === x.tipo_excecao &&
        g.fields.every((f, i) => x[f] === g.values[i]),
    );
    let action = x.conflict
      ? "Conciliar os dois status antes de agir. "
      : x.status === "aguardando_cliente"
        ? "Consultar último contato antes de insistir. "
        : "";
    return {
      id: x.order_id,
      recommendation: resolution(x).option,
      team: x.team,
      action: action + x.action,
      signal: signal ? signal.values.join(" / ") : "",
      state: "Pendente",
    };
  });
  return { jobs, findings };
}
