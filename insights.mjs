export const dimensions = {
  transportadora: "Transportadoras",
  uf: "Estados",
  cd: "Centros de distribuição",
  maquina: "Impressoras",
  tipo_excecao: "Exceções",
  lote_produto: "Lotes",
};
export function resolution(x) {
  const replace = [
    "falha_personalizacao",
    "extravio",
    "avaria_transporte",
    "vazamento_produto",
    "item_faltante",
  ].includes(x.tipo_excecao);
  let option = "Investigar",
    why = x.action;
  if (x.conflict)
    why = "Conciliar os status antes de qualquer decisão financeira.";
  else if (x.review)
    why = "Conferir o comprovante da entrega registrada com o cliente.";
  else if (x.status === "aguardando_cliente")
    why = "Verificar a última interação e aguardar confirmação do cliente.";
  else if (x.tipo_excecao === "ruptura_pos_venda") {
    option = "Avaliar reembolso";
    why =
      "Confirmar indisponibilidade e oferecer alternativa. Consultar o cliente antes do estorno.";
  } else if (replace) {
    option = x.reship < x.value ? "Avaliar reenvio" : "Avaliar reembolso";
    why = x.action + " Confirmar evidência, estoque e preferência do cliente.";
  }
  return { option, why, delta: x.value - x.reship };
}
export function group(data, key, metric) {
  const groups = new Map();
  for (const x of data) {
    const name = x[key];
    if (!name) continue;
    if (!groups.has(name))
      groups.set(name, { name, count: 0, risk: 0, failures: 0, amount: 0 });
    let g = groups.get(name);
    g.count++;
    g.risk += x.cancel;
    g.amount += x.value;
    if (x.tipo_excecao === "falha_personalizacao") g.failures++;
  }
  return [...groups.values()].sort(
    (a, b) => b[metric] - a[metric] || b.count - a.count,
  );
}
export function scenario(data, limit, rate) {
  const risk = (rows) => rows.reduce((s, x) => s + x.cancel, 0);
  const fifo = [...data].sort(
    (a, b) =>
      a.data_abertura_excecao.localeCompare(b.data_abertura_excecao) ||
      a.order_id.localeCompare(b.order_id),
  );
  const today = risk(data.slice(0, limit)),
    base = risk(fifo.slice(0, limit));
  return {
    total: risk(data),
    today,
    base,
    recovery: today * rate,
    incremental: (today - base) * rate,
  };
}
const questions = {
  atraso_entrega: [
    "A coleta ocorreu no prazo contratado?",
    "A rota já tem nova previsão confirmada?",
  ],
  rastreio_parado: [
    "Qual foi o último evento físico confirmado?",
    "A transportadora já abriu uma busca?",
  ],
  extravio: [
    "Existe confirmação formal da perda pela transportadora?",
    "Há saldo disponível para uma reposição, se autorizada?",
  ],
  devolvido_transportadora: [
    "Qual foi o motivo documentado da devolução?",
    "O endereço foi validado após o retorno?",
  ],
  endereco_divergente: [
    "A expedição está bloqueada?",
    "O cliente autenticado já confirmou o endereço?",
  ],
  avaria_transporte: [
    "Há evidência da avaria no recebimento?",
    "A embalagem do lote foi inspecionada?",
  ],
  vazamento_produto: [
    "A vedação do lote foi inspecionada?",
    "Há ocorrências semelhantes no mesmo lote?",
  ],
  falha_personalizacao: [
    "O item corresponde à arte aprovada?",
    "A impressora passou pela última calibração?",
  ],
  item_faltante: [
    "O peso da remessa confere com os itens separados?",
    "A leitura de todos os itens foi registrada?",
  ],
  ruptura_pos_venda: [
    "O estoque disponível foi conferido no centro de distribuição?",
    "O cliente já avaliou uma alternativa?",
  ],
  pagamento_pendente: [
    "Existe confirmação do pagamento pelo adquirente?",
    "Há risco de cobrança duplicada?",
  ],
};
export function brief(x, job) {
  const q = [...questions[x.tipo_excecao]];
  if (x.conflict)
    q.unshift("Qual status consta na fonte operacional mais recente?");
  else if (x.review)
    q.unshift("O cliente confirmou o recebimento da entrega registrada?");
  else if (x.status === "aguardando_cliente")
    q.unshift("Qual foi a última resposta do cliente?");
  if (job?.signal)
    q.push(
      "Outros pedidos do mesmo grupo apresentam a mesma causa comprovada?",
    );
  return q;
}
