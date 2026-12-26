import { types, promise } from "./engine.mjs";
export function demo() {
  let seed = 226;
  const random = (n) =>
    Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
  let orders = [],
    clients = [],
    routes = [];
  for (let uf of ["CE", "SP", "PE", "BA"])
    for (let transportadora of ["Aurora", "Vento", "Seta"])
      routes.push({
        transportadora,
        uf_atendida: uf,
        sla_contratado_dias_uteis: 2 + random(6),
        custo_medio_frete: 10 + random(19),
      });
  for (let i = 0; i < 640; i++) {
    let r = routes[random(routes.length)],
      customer_id = "D" + i,
      cd = "CD" + (1 + random(2)),
      turno = ["manhã", "tarde", "noite"][random(3)],
      maquina = "M" + random(8),
      lote_produto = "L" + random(14);
    let day = 1 + random(25),
      data_pedido = "2026-09-" + String(day).padStart(2, "0");
    let kind = Object.keys(types)[random(11)];
    if (cd === "CD2" && turno === "noite" && random(5)) kind = "item_faltante";
    if (maquina === "M5" && random(4)) kind = "falha_personalizacao";
    if (lote_produto === "L3" && random(6)) kind = "vazamento_produto";
    if (r.transportadora === "Seta" && r.uf_atendida === "CE")
      kind = "atraso_entrega";
    let due = promise(data_pedido, r.sla_contratado_dias_uteis);
    let order = {
      customer_id,
      order_id: "EV-" + (8200 + i),
      data_pedido,
      cd,
      turno,
      maquina,
      lote_produto,
      valor: 59 + random(380),
      marca: ["Norte", "Lume", "Pólen"][random(3)],
      tipo_excecao: kind,
      data_prometida: i % 3 ? due : data_pedido,
      data_abertura_excecao: data_pedido,
      transportadora: r.transportadora,
      uf: r.uf_atendida,
      status: "aberta",
      data_entrega: random(5) ? "" : "2026-09-29",
    };
    orders.push(order);
    if (i % 48 === 0) orders.push({ ...order, status: "em_analise" });
    clients.push({
      customer_id,
      n_pedidos: 2 + random(9),
      receita_acumulada: 400 + random(2400),
    });
  }
  return [orders, clients, routes];
}
