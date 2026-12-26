import { intentOf, workOrders, shortlist } from "./agent.mjs";
import { group, dimensions, resolution, scenario, brief } from "./insights.mjs";
import { csv, analyze, dispatch, types } from "./engine.mjs";
import { demo } from "./demo.mjs";
const $ = (s) => document.querySelector(s),
  money = (v) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }),
  pct = (v) => (100 * v).toFixed(1).replace(".", ",") + "%";
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const label = (s) => esc(s).replaceAll("_", " "),
  sum = (a) => a.reduce((s, x) => s + x.cancel, 0);
const tile = (name, value, note) =>
  '<div class="tile">' +
  name +
  "<strong>" +
  value +
  "</strong><p>" +
  note +
  "</p></div>";
let data = [],
  raw = 0,
  limit = 150,
  plan,
  tab = "fila",
  page = 0,
  selection = null,
  rate = 0.25;
const scope = $("#scope"),
  kind = $("#kind"),
  search = $("#search"),
  box = $("dialog");
function modal(html) {
  $("article").innerHTML = html;
  box.showModal();
  box.scrollTop = 0;
}
$("#close").onclick = () => box.close();
function load(files, title) {
  const next = analyze(...files);
  if (!next.length) throw Error("Nenhum pedido válido.");
  previousCoverage = -1;
  data = next;
  raw = files[0].length;
  $("#source").textContent = title;
  kind.innerHTML =
    '<option value="">Todas as exceções</option>' +
    Object.keys(types)
      .map((t) => '<option value="' + t + '">' + label(t) + "</option>")
      .join("");
  clearFilters();
  reset();
}
function clearFilters() {
  scope.selectedIndex = 0;
  kind.selectedIndex = 0;
  search.value = "";
  selection = null;
  page = 0;
}
function reset() {
  plan = null;
  tab = "fila";
  page = 0;
  selection = null;
  $("#report").textContent = "";
  stopAI();
  $("#agent").textContent = "Executar agente";
  draw();
}
let previousCoverage = -1;
function stats() {
  let a = data.slice(0, limit),
    n = a.length,
    total = sum(data),
    today = sum(a),
    fifo = sum(
      [...data]
        .sort(
          (a, b) =>
            a.data_abertura_excecao.localeCompare(b.data_abertura_excecao) ||
            a.order_id.localeCompare(b.order_id),
        )
        .slice(0, n),
    );
  $("#caption").textContent =
    n + " pedidos · " + (n / 5).toLocaleString("pt-BR") + " horas de trabalho";
  $("#lead").innerHTML =
    "Com a mesma equipe, " +
    (today > fifo
      ? "a fila prioritária cobre <b>" +
        money(today - fifo) +
        " a mais</b> em risco de cancelamento."
      : "o plano cobre <b>" + money(today) + "</b> em risco de cancelamento.");
  const covered = total ? today / total : 0;
  if (!total) previousCoverage = -1;
  if (previousCoverage !== covered) {
    previousCoverage = covered;
    const scale = Math.max(1, today, fifo);
    let graph = document.querySelector(".compare");
    if (!graph) {
      graph = document.createElement("div");
      graph.className = "compare";
      $("#lead").after(graph);
    }
    graph.innerHTML = [
      ["Prioridade Nexo", today],
      ["Ordem de chegada", fifo],
    ]
      .map(
        ([name, value]) =>
          "<span>" +
          name +
          '</span><div class="track"><b style="width:' +
          (100 * value) / scale +
          '%"></b></div><span>' +
          money(value) +
          "</span>",
      )
      .join("");
    $("#pct").textContent = pct(covered);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      let start = performance.now();
      function count(now) {
        if (covered !== previousCoverage) return;
        const t = Math.max(0, Math.min(1, (now - start) / 780));
        $("#pct").textContent = pct(covered * (1 - (1 - t) ** 3));
        if (t < 1) requestAnimationFrame(count);
      }
      requestAnimationFrame(count);
    }
  }
  $("#orbit svg g").style.visibility = covered ? "visible" : "hidden";
  $("#arc").style.strokeDasharray =
    (total ? (100 * today) / total : 0) + " 100";
  $("#shine").style.strokeDasharray = $("#arc").style.strokeDasharray;
  const html =
    tile(
      "Pedidos únicos",
      data.length,
      raw + " linhas · " + (raw - data.length) + " repetições consolidadas",
    ) +
    tile(
      "Risco de cancelamento",
      money(total),
      "Valor esperado em aberto · base completa",
    ) +
    tile(
      "Recuperação simulada",
      money(today * rate),
      "Hipótese de " + pct(rate) + " de eficácia · não realizada",
    );
  if (html !== $("#cards").innerHTML) $("#cards").innerHTML = html;
}
function movePill() {
  const b = $("nav .active");
  if (!b) return;
  const pill = $("#pill");
  pill.style.width = b.offsetWidth + "px";
  pill.style.transform = "translateX(" + b.offsetLeft + "px)";
}
new ResizeObserver(movePill).observe($("nav"));
function draw() {
  stats();
  document
    .querySelectorAll("nav button")
    .forEach((b) => b.classList.toggle("active", b.dataset.page === tab));
  movePill();
  document
    .querySelectorAll("nav button")
    .forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.page === tab)),
    );
  $("#filters").hidden = tab !== "fila";
  if (tab === "agente") desk();
  if (tab === "painel") dashboard();
  if (tab === "fila") list();
  if (tab === "sinais") signals();
  if (tab === "auditoria") {
    let audit = [
      [
        "Status conflitante",
        (x) => x.conflict,
        "Conferir fonte antes de agir.",
      ],
      [
        "Prazo divergente",
        (x) => x.due !== x.data_prometida,
        "Comparar promessa com separação + SLA.",
      ],
      [
        "Entrega registrada",
        (x) => x.review,
        "Validar baixa antes de reembolsar atraso.",
      ],
    ];
    $("#content").innerHTML =
      '<div class="grid">' +
      audit
        .map(
          ([title, f, n], i) =>
            '<div class="tile">' +
            title +
            "<strong>" +
            data.filter(f).length +
            "</strong><p>" +
            n +
            '</p><button data-audit="' +
            (i + 2) +
            '">Ver pedidos →</button></div>',
        )
        .join("") +
      "</div><p>As categorias podem se sobrepor. O risco usa o prazo comunicado ao cliente. Uma divergência contratual merece investigação e não altera retroativamente a promessa.</p>";
  }
}
function list() {
  let q = search.value.trim().toLowerCase();
  let rows = data
    .map((x, i) => ({ x, i }))
    .filter(
      ({ x, i }) =>
        (!selection || selection(x)) &&
        [i < limit, true, x.conflict, x.data_prometida !== x.due, x.review][
          scope.selectedIndex
        ] &&
        (!kind.value || kind.value === x.tipo_excecao) &&
        [x.order_id, x.uf, x.marca, x.transportadora]
          .join(" ")
          .toLowerCase()
          .includes(q),
    );
  const pages = Math.max(1, Math.ceil(rows.length / 12));
  page = Math.min(page, pages - 1);
  $("#content").innerHTML =
    (selection
      ? '<button id="clear">× Remover recorte da investigação</button>'
      : "") +
    '<div class="list"><div class="row head"><span>#</span><span>Pedido</span><span>Exceção</span><span>Atraso útil</span><span>Risco</span><span>Tratativa</span></div>' +
    (!rows.length
      ? '<div class="empty">Nenhum pedido encontrado. <button>Limpar filtros</button></div>'
      : "") +
    rows
      .slice(page * 12, page * 12 + 12)
      .map(({ x, i }) => {
        let j = plan?.jobs[i];
        return (
          '<button class="row" data-id="' +
          i +
          '"><span>' +
          (i + 1) +
          "</span><span>" +
          esc(x.order_id) +
          "<small>" +
          esc(x.marca) +
          " · " +
          esc(x.uf) +
          "</small></span><span>" +
          label(x.tipo_excecao) +
          '<small class="warn">' +
          (x.conflict ? "Revisar status" : label(x.status)) +
          "</small></span><span>" +
          x.late +
          " dias" +
          (x.data_entrega ? " · entregue" : "") +
          '</span><span class="money">' +
          money(x.cancel) +
          "</span><span>" +
          (j ? j.state : i < limit ? "Hoje" : "Reserva") +
          " ↗</span></button>"
        );
      })
      .join("") +
    '<div class="foot">' +
    rows.length +
    " resultados · " +
    (page + 1) +
    " / " +
    pages +
    '<div><button data-move="-1" ' +
    (!page ? "disabled" : "") +
    '>Anterior</button> <button data-move="1" ' +
    (page + 1 >= pages ? "disabled" : "") +
    ">Próxima</button></div></div></div>";
}
function signals() {
  if (!plan) {
    $("#content").innerHTML =
      '<div class="tile"><h3>Descubra padrões na fila</h3><p>O agente identifica concentrações de exceções e distribui as tarefas de hoje.</p><button class="primary" id="runNow">Executar agente</button></div>';
    return;
  }
  $("#content").innerHTML =
    '<p>Árvores de decisão · Associações dentro da fila, não taxas de defeito de toda a operação. Verifique com dados de produção antes de intervir.</p><div class="grid">' +
    plan.findings
      .map(
        (g, i) =>
          '<div class="tile"><small>INV-' +
          (i + 1) +
          " · " +
          types[g.target][0] +
          "</small><h3>" +
          label(g.target) +
          "</h3><b>" +
          esc(
            g.values
              .map((v) =>
                v === "True" ? "com brinde" : v === "False" ? "sem brinde" : v,
              )
              .join(" / "),
          ) +
          '</b><progress value="' +
          g.hits +
          '" max="' +
          g.total +
          '"></progress><p>' +
          g.hits +
          " de " +
          g.total +
          " ocorrências. Neste grupo, " +
          pct(g.hits / g.size) +
          " das exceções são desse tipo, contra " +
          pct(g.total / data.length) +
          " na fila (" +
          g.lift.toFixed(1) +
          "×).</p><p>" +
          g.action +
          '</p><button data-group="' +
          i +
          '">Investigar ' +
          g.hits +
          " pedidos →</button></div>",
      )
      .join("") +
    "</div>";
}
function detail(i) {
  let x = data[i],
    job = plan?.jobs[i];
  modal(
    "<small>PRIORIDADE " +
      (i + 1) +
      " · " +
      esc(x.uf) +
      "</small><h2>" +
      esc(x.order_id) +
      "</h2><h3>" +
      label(x.tipo_excecao) +
      "</h3><p>" +
      esc(x.marca) +
      " · " +
      esc(x.transportadora) +
      " · " +
      money(x.value) +
      '</p><div class="tile">' +
      x.team +
      "<p>" +
      (job ? job.action : x.action) +
      "</p>" +
      (job?.signal ? "<b>Vinculado a " + esc(job.signal) + "</b>" : "") +
      "</div>" +
      (x.conflict
        ? '<p class="warn">Dois status para o mesmo pedido. Conciliação obrigatória.</p>'
        : "") +
      "Prazo comunicado " +
      esc(x.data_prometida) +
      "<br>Prazo pelo contrato " +
      x.due +
      "<br>Entrega " +
      (x.data_entrega || "sem baixa") +
      "<h3>Por que está nesta posição?</h3><p>Risco de cancelamento " +
      money(x.cancel) +
      " (" +
      pct(x.p) +
      "). Recompra em jogo " +
      money(x.loyalty) +
      ". Fila há " +
      x.age +
      " dias úteis. Índice " +
      x.score.toFixed(2) +
      (x.review ? " · baixa a confirmar" : "") +
      ".</p><p>Reenvio estimado " +
      money(x.reship) +
      " · Reembolso integral " +
      money(x.value) +
      ". Custos comparativos, sujeitos à validação.</p>" +
      (job
        ? '<button class="primary" id="done">' +
          (job.state === "Revisado"
            ? "Reabrir tarefa"
            : "Marcar como revisado") +
          "</button>"
        : "<p>Execute o agente para gerar tarefas nos pedidos do plano de hoje.</p>"),
  );
  addAdvice(x, job);
  if (job)
    $("#done").onclick = () => {
      job.state = job.state === "Revisado" ? "Pendente" : "Revisado";
      box.close();
      if (tab === "agente") desk();
      else list();
    };
}
let mode = "next",
  team = "",
  deskPage = 0;
const shortcuts = {
  next: "Prioridades",
  risk: "Maior risco",
  late: "Atrasados",
  conflict: "Conflitos",
  process: "Padrões",
  reviewed: "Revisados",
};
function runAgent() {
  plan ??= dispatch(data, limit);
  clearFilters();
  mode = "next";
  team = "";
  deskPage = 0;
  tab = "agente";
  $("#agent").textContent = "Abrir agente";
  draw();
  $(".tools").scrollIntoView({
    block: "start",
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}
function desk() {
  const pending = shortlist(plan, data);
  const completed = plan.jobs.length - pending.length;
  const batches = workOrders(plan, data);
  const teams = [...new Set(plan.jobs.map((j) => j.team))];
  const content = $("#content");
  content.innerHTML = `<section class="desk">
 <div class="deskTop"><div><small>✦ NEXO · AGENTE LOCAL</small><h2>Central de tarefas</h2>
 <p>${plan.jobs.length} tarefas criadas · ${plan.findings.length} investigações abertas · ${plan.jobs.filter((j) => j.signal).length} vinculadas a padrões</p></div>
 <div class="meter"><b>${completed} de ${plan.jobs.length} revisadas</b><progress max="${plan.jobs.length}" value="${completed}"></progress><small>${pending.length * 12} min de trabalho restante</small></div></div>
 <form id="ask"><input autocomplete="off" maxlength="160" aria-label="Comando para o agente" placeholder="Ex.: Quais pedidos têm maior risco?"><button class="primary">Consultar</button></form>
 <div class="chips">${Object.entries(shortcuts)
   .map(
     ([k, n]) =>
       `<button data-task="${k}" aria-pressed="${k === mode}">${n}</button>`,
   )
   .join("")}</div>
 <div class="deskBody"><div class="tile"><div class="deskHead"><h3 id="heading"></h3><select aria-label="Equipe" id="owners"><option value="">Todas as equipes</option>${teams.map((t) => `<option ${t === team ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>
 <p id="answer" role="status"></p><div id="tasks"></div></div>
 <aside class="tile"><h3>Ordens por equipe</h3><p>Somente tarefas pendentes, com tempo estimado e risco de cancelamento.</p>
 ${batches.map((g, i) => `<button class="team" data-team="${i}"><strong>${esc(g.team)} · ${g.tasks.length}</strong><span>${g.minutes} min · ${money(g.risk)} ›</span></button>`).join("")}
 <button id="orders" ${!batches.length ? "disabled" : ""}>Baixar ordens ↓</button>
 <button id="patterns">Ver investigações →</button></aside></div></section>`;
  function show() {
    const ids = shortlist(plan, data, mode, team);
    deskPage = Math.min(deskPage, Math.max(0, Math.ceil(ids.length / 5) - 1));
    $("#heading").textContent = shortcuts[mode] + " · " + ids.length;
    $("#answer").textContent = ids.length
      ? "Risco estimado no recorte: " +
        money(ids.reduce((s, i) => s + data[i].cancel, 0)) +
        ". " +
        (mode === "risk"
          ? "Ordenado por risco de cancelamento."
          : mode === "late"
            ? "Ordenado por dias úteis de atraso."
            : "Ordenado por prioridade operacional.")
      : "Nenhuma tarefa neste recorte. Selecione outra equipe ou categoria.";
    $(".chips")
      .querySelectorAll("button")
      .forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.task === mode)),
      );
    $("#tasks").innerHTML =
      ids
        .slice(deskPage * 5, deskPage * 5 + 5)
        .map((i, k) => {
          let j = plan.jobs[i],
            x = data[i];
          return `<button class="work" data-id="${i}"><span><b>${esc(j.id)}</b> · ${esc(j.team)}<small>${label(x.tipo_excecao)} · ${x.late} dias úteis de atraso</small></span><b class="money">${money(x.cancel)} ›</b>
 ${!k ? `<span class="reason">${x.conflict ? "Conciliar status antes de agir. " : ""}${esc(brief(x, j)[0])}<small>${j.signal ? "Padrão detectado em " + esc(j.signal) + " · " : ""}${esc(j.recommendation)} · Abrir tarefa</small></span>` : ""}</button>`;
        })
        .join("") +
      (ids.length > 5
        ? `<div class="foot"><button id="earlier" ${deskPage === 0 ? "disabled" : ""}>Anterior</button>${deskPage + 1} / ${Math.ceil(ids.length / 5)}<button id="later" ${(deskPage + 1) * 5 >= ids.length ? "disabled" : ""}>Próxima</button></div>`
        : "");
    if ($("#earlier")) {
      $("#earlier").onclick = () => {
        deskPage--;
        show();
      };
      $("#later").onclick = () => {
        deskPage++;
        show();
      };
    }
  }
  const selectTask = (k) => {
    mode = k;
    deskPage = 0;
    show();
  };
  $("#ask").onsubmit = (e) => {
    e.preventDefault();
    const value = $("#ask input").value.trim();
    const idx = plan.jobs.findIndex(
      (j) => j.id.toLowerCase() === value.toLowerCase(),
    );
    if (idx !== -1) return detail(idx);
    const k = intentOf(value);
    if (!k) {
      $("#answer").textContent =
        "Não reconheci o comando. Escolha uma categoria abaixo ou informe o código exato de uma tarefa do plano.";
      return;
    }
    selectTask(k);
  };
  $(".chips").onclick = (e) => {
    if (e.target.dataset.task) selectTask(e.target.dataset.task);
  };
  $("#owners").onchange = (e) => {
    team = e.target.value;
    deskPage = 0;
    show();
  };
  content.querySelectorAll("[data-team]").forEach(
    (b) =>
      (b.onclick = () => {
        team = batches[b.dataset.team].team;
        $("#owners").value = team;
        selectTask("next");
        $(".deskHead").scrollIntoView({ block: "center" });
      }),
  );
  $("#patterns").onclick = () => $("[data-page=sinais]").click();
  $("#orders").onclick = () => {
    const file = new Blob([JSON.stringify(batches, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = "Nexo-ordens.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  show();
}
$("#agent").onclick = runAgent;
$("#content").onclick = (e) => {
  let b = e.target.closest("button");
  if (!b || !b.isConnected) return;
  let d = b.dataset;
  if (tab === "agente") {
    if (d.id != null) detail(+d.id);
    return;
  }
  if (b.id === "runNow") return $("#agent").click();
  if (d.bar != null) {
    const item = bars[Number(d.bar)];
    clearFilters();
    scope.selectedIndex = 1;
    selection = (x) =>
      x[dimension] === item.name &&
      (metric !== "failures" || x.tipo_excecao === "falha_personalizacao");
    tab = "fila";
    draw();
    $(".tools").scrollIntoView();
    return;
  }
  if (d.id != null) return detail(+d.id);
  if (d.move) {
    page += +d.move;
    list();
    $("#filters").scrollIntoView();
    return;
  }
  clearFilters();
  if (d.audit) scope.selectedIndex = +d.audit;
  if (d.group) {
    let g = plan.findings[d.group];
    selection = (x) =>
      g.target === x.tipo_excecao &&
      g.fields.every((f, i) => x[f] === g.values[i]);
    scope.selectedIndex = 1;
  }
  tab = "fila";
  draw();
  $(".tools").scrollIntoView({ block: "start" });
};
$("nav").onclick = (e) => {
  if (e.target.dataset.page === "agente") return runAgent();
  if (e.target.dataset.page) {
    clearFilters();
    tab = e.target.dataset.page;
    draw();
  }
};
for (let el of [search, kind, scope])
  el.oninput = () => {
    page = 0;
    list();
  };
$("#capacity").onchange = (e) => {
  let n = Math.max(1, Math.min(150, Math.round(+e.target.value)));
  if (
    plan &&
    !confirm("Refazer o plano? As marcações atuais serão descartadas.")
  ) {
    e.target.value = limit;
    return;
  }
  limit = n;
  e.target.value = n;
  clearFilters();
  reset();
};
$("#how").onclick = () => {
  modal(
    '<h2>Como priorizamos</h2><p>Uma vaga por pedido, 12 min por vaga. A data de corte é 30/09/2026. Dias úteis excluem fins de semana e feriados de 07/09 e 12/10.</p><h3>Índice de prioridade</h3><p>Risco de cancelamento + exposição de recompra + 1,5 ponto por dia útil de espera (até 30 dias). O peso de espera é uma escolha de gestão. Desempate por abertura e ID. Baixas logísticas entram para conciliação com índice zero.</p><p>Atraso logístico sem entrega: 4% do valor com 1–2 dias úteis, 10% com 3–5, 22% com 6–10 e 40% depois. Outros casos ficam fora dessa estimativa.</p><p>Exposição de recompra usa ticket histórico × queda estimada de 35 ou 14 pontos percentuais conforme receita acima de R$ 1.500 ou não. É um cenário de má resolução, não perda comprovada.</p><p>Reenvio = 24% do valor + frete da rota. A recuperação é bruta, antes de custos e limitada ao risco de cancelamento coberto.</p><label>Eficácia hipotética <b id="rate"></b><input type="range" min="0" max="100" value="' +
      Math.round(rate * 100) +
      '"></label><p id="scenario"></p>',
  );
  let show = () => {
    $("#rate").textContent = pct(rate);
    $("#scenario").textContent =
      money(rate * sum(data.slice(0, limit))) + " em recuperação simulada";
    stats();
  };
  $("article input").oninput = (e) => {
    rate = e.target.value / 100;
    show();
  };
  show();
};
function downloadJSON(active) {
  let a = document.createElement("a"),
    url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            { tarefas: active.jobs, investigacoes: active.findings },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
  a.href = url;
  a.download = "plano-nexo.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
$("#import").onclick = () =>
  modal(
    '<h2>Importar base local</h2><p>Selecione juntos os CSVs de pedidos com exceção, clientes e transportadoras. Extraia o ZIP antes.</p><p>Os arquivos não saem do navegador. Uma nova importação substitui o plano atual. Exporte as tarefas antes de sair.</p><button id="choose" class="primary">Escolher 3 CSVs</button>',
  );
$("article").onclick = (e) => {
  if (e.target.id === "choose") $("#files").click();
};
$("#files").onchange = async (e) => {
  try {
    let files = await Promise.all(
      [...e.target.files].map(async (f) => csv(await f.text())),
    );
    let sets = ["order_id", "receita_acumulada", "uf_atendida"].map((k) =>
      files.find((f) => k in f[0]),
    );
    if (files.length !== 3 || sets.includes(undefined))
      throw Error("Selecione os três CSVs corretos.");
    load(sets, "Base local");
    box.close();
  } catch (err) {
    modal("<h2>Falha na importação</h2>" + esc(err.message));
  }
  e.target.value = "";
};
$("#reset").onclick = () => {
  if (confirm("Descartar a base atual e voltar à demonstração?"))
    load(demo(), "Demonstração");
};

let dimension = "transportadora",
  metric = "count",
  bars = [],
  worker;
const metrics = {
  count: "Pedidos",
  risk: "Risco de cancelamento",
  amount: "Valor dos pedidos",
  failures: "Falhas de personalização",
};
function dashboard() {
  const s = scenario(data, limit, rate);
  const options = (dict, current) =>
    Object.entries(dict)
      .map(
        ([k, v]) =>
          '<option value="' +
          k +
          '" ' +
          (k === current ? "selected" : "") +
          ">" +
          v +
          "</option>",
      )
      .join("");
  $("#content").innerHTML =
    '<div class="tile board"><h2>Visão da operação</h2><p>Base completa · Selecione uma barra para abrir os pedidos.</p><div class="controls"><select id="dimension" aria-label="Agrupar por">' +
    options(dimensions, dimension) +
    '</select><select id="metric" aria-label="Métrica">' +
    options(metrics, metric) +
    '</select></div><div id="bars"></div><p id="note"></p></div><div class="grid">' +
    tile(
      "Por ordem de chegada",
      money(s.base),
      "Risco coberto pelo atendimento cronológico.",
    ) +
    tile(
      "Por prioridade",
      money(s.today),
      "Risco coberto pela fila recomendada.",
    ) +
    tile(
      "Diferença simulada",
      money(s.incremental),
      "Ganho bruto estimado sobre a fila cronológica com " +
        pct(rate) +
        " de eficácia.",
    ) +
    "</div>";
  function chart() {
    bars = group(data, dimension, metric).filter((g) => g[metric] > 0);
    $("#bars").innerHTML =
      bars
        .map(
          (g, i) =>
            '<button class="barRow" data-bar="' +
            i +
            '"><span>' +
            label(g.name) +
            '</span><span class="track"><b style="width:' +
            (g[metric] / bars[0][metric]) * 100 +
            '%"></b></span><b>' +
            (["amount", "risk"].includes(metric)
              ? money(g[metric])
              : g[metric]) +
            " ›</b></button>",
        )
        .join("") || "<p>Sem valores positivos neste recorte.</p>";
    $("#note").textContent =
      "Somente grupos com valor positivo e identificação disponível. Concentração de exceções não comprova defeito. Compare com o volume total produzido ou transportado.";
  }
  $("#dimension").onchange = (e) => {
    dimension = e.target.value;
    metric = dimension === "maquina" ? "failures" : "count";
    $("#metric").value = metric;
    chart();
  };
  $("#metric").onchange = (e) => {
    metric = e.target.value;
    chart();
  };
  chart();
}
function stopAI() {
  worker?.terminate();
  worker = null;
}
box.addEventListener("close", () => {
  if ($("#cancelAI") && !$("#cancelAI").hidden) stopAI();
});
function addAdvice(x, job) {
  const rec = resolution(x),
    questions = brief(x, job);
  const el = document.createElement("section");
  el.className = "advice";
  el.innerHTML =
    "<h3>" +
    rec.option +
    "</h3><p>" +
    rec.why +
    "</p><p>Diferença entre alternativas: <b>" +
    money(Math.abs(rec.delta)) +
    "</b>. " +
    (rec.delta > 0
      ? "Menor custo de reenvio."
      : rec.delta < 0
        ? "Menor custo de reembolso."
        : "Custos iguais.") +
    ' Um contato adicional custa R$ 9,00.</p><details><summary>✦ Parecer com Qwen</summary><p>IA local opcional. O modelo tem 512 MB e pode precisar de novo download se o navegador não o armazenar. Prefira Wi-Fi e um computador. Nenhum pedido é enviado.</p><button id="generate">Gerar parecer</button><button id="cancelAI" hidden>Cancelar</button><p id="feedback" role="status"></p><p id="draft"></p><button id="attach" hidden>Adicionar à tarefa</button></details>';
  const end = $("#done");
  if (end) end.before(el);
  else $("article").append(el);
  const draft = $("#draft"),
    feedback = $("#feedback"),
    cancel = $("#cancelAI"),
    go = $("#generate"),
    attach = $("#attach");
  draft.textContent = job?.draft || "";
  attach.onclick = () => {
    if (job) {
      job.draft = draft.textContent;
      attach.hidden = true;
      feedback.textContent = "Parecer anexado para revisão na planilha.";
    }
  };
  function finish(msg) {
    feedback.textContent = msg;
    go.disabled = false;
    cancel.hidden = true;
  }
  cancel.onclick = () => {
    stopAI();
    finish("Geração cancelada.");
  };
  go.onclick = () => {
    go.disabled = true;
    cancel.hidden = false;
    attach.hidden = true;
    feedback.textContent = "Carregando modelo local…";
    const fail = () => {
      stopAI();
      finish(
        "Não foi possível executar o modelo. Verifique conexão e memória. A recomendação acima continua disponível.",
      );
    };
    try {
      worker ??= new Worker("./analyst.mjs", { type: "module" });
      worker.onerror = fail;
      worker.onmessage = ({ data: r }) => {
        if (r.failed) return fail();
        if (r.ready) feedback.textContent = "Analisando no dispositivo…";
        if (r.progress != null)
          feedback.textContent =
            Number.isFinite(r.progress) && r.progress > 0 && r.progress <= 100
              ? "Baixando modelo · " + r.progress + "%"
              : "Baixando modelo…";
        if ("choice" in r) {
          const chosen = questions[r.choice - 1];
          const q =
            x.review || x.conflict || x.status === "aguardando_cliente"
              ? questions[0]
              : chosen || questions[0];
          const extra =
            (x.review || x.conflict || x.status === "aguardando_cliente") &&
            chosen &&
            chosen !== q
              ? " Depois, verifique: " + chosen
              : "";
          draft.textContent =
            x.team +
            " · " +
            x.age +
            " dias úteis em fila. " +
            q +
            extra +
            " " +
            rec.why +
            " Risco de cancelamento estimado: " +
            money(x.cancel) +
            ".";
          attach.hidden = !job;
          finish(
            chosen
              ? "Pergunta selecionada com Qwen e regras de revisão. Confira antes de usar."
              : "Seleção local de contingência. O modelo não retornou uma opção válida.",
          );
        }
      };
      worker.postMessage({
        count: questions.length,
        prompt:
          "Exceção: " +
          x.tipo_excecao.replaceAll("_", " ") +
          ". Atraso: " +
          x.late +
          " dias úteis. Orientação operacional: " +
          rec.why +
          "\n" +
          questions.map((q, i) => i + 1 + ". " + q).join("\n"),
      });
    } catch {
      fail();
    }
  };
}
$("#export").onclick = () => {
  modal(
    "<h2>Relatórios</h2><p>Base completa e plano de até " +
      limit +
      ' pedidos. O arquivo inclui informações da base atual. Guarde-o em local seguro.</p><div class="formats"><button data-format="pdf">PDF · Resumo e plano de ação ↓</button><button data-format="xlsx">Excel · 4 abas com indicadores ↓</button><button data-format="json">JSON · Tarefas e investigações ↓</button></div><p role="status" id="downloadStatus"></p>',
  );
  $(".formats").onclick = async (e) => {
    const format = e.target.dataset.format;
    if (!format) return;
    const status = $("#downloadStatus");
    status.textContent = "Preparando o arquivo…";
    const active = plan || dispatch(data, limit);
    try {
      if (format === "json") downloadJSON(active);
      else
        await (
          await import("./reports.mjs")
        ).report(format, data, active, rate, $("#source").textContent);
      status.textContent = "Arquivo gerado. Confira os downloads.";
    } catch {
      status.textContent =
        "Falha ao gerar o relatório. Recarregue a página e tente novamente.";
    }
  };
};
const tour = [
  [
    "Comece pelo impacto",
    "O anel mostra quanto do risco de cancelamento a equipe consegue cobrir hoje. As barras comparam o plano com a ordem de chegada.",
  ],
  [
    "Veja a concentração",
    "No painel, alterne entre transportadoras, estados, centros e impressoras. Toque em uma barra para abrir o recorte.",
  ],
  [
    "Investigue com o agente",
    "O agente aprende padrões e cria uma tarefa para cada pedido selecionado. Confira o grupo, a evidência e a ação proposta.",
  ],
  [
    "Decida e exporte",
    "Abra um pedido para comparar custos. O parecer opcional roda no dispositivo. Em Relatórios, baixe o plano em PDF, Excel ou JSON.",
  ],
];
function guide(step) {
  let [heading, body] = tour[step];
  modal(
    "<small>NEXO · " +
      (step + 1) +
      " DE 4</small><h2>" +
      heading +
      '</h2><progress max="4" value="' +
      (step + 1) +
      '"></progress><p>' +
      body +
      '</p><button id="back">' +
      (step ? "Anterior" : "Pular") +
      '</button> <button class="primary" id="next">' +
      ["Ver painel", "Executar agente", "Abrir primeiro pedido", "Concluir"][
        step
      ] +
      "</button>",
  );
  $("#back").onclick = () => (step ? guide(step - 1) : box.close());
  $("#next").onclick = () => {
    box.close();
    if (step === 3) return;
    if (step === 0) {
      $("[data-page=painel]").click();
      $(".tools").scrollIntoView();
    }
    if (step === 1) $("#agent").click();
    if (step === 2) {
      $("[data-page=fila]").click();
      detail(0);
      let c = document.createElement("button");
      c.textContent = "Continuar visita →";
      c.onclick = () => guide(3);
      $("article").prepend(c);
      return;
    }
    let next = document.createElement("button");
    next.className = "continue";
    next.textContent = "Continuar visita →";
    next.onclick = () => {
      next.remove();
      guide(step + 1);
    };
    $("#content").prepend(next);
  };
}
$("#guide").onclick = () => guide(0);
load(demo(), "Demonstração");
