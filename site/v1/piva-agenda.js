/* PIVA Agenda v1: componente de agendamento embutível. Contrato de Módulo v1:
   PIVAAgenda.iniciar({ empresa }) → Promise<{ disponivel, ambiente, servicos }>   nunca rejeita
   PIVAAgenda.abrir({ servicos: [codigos] })
   Eventos no document: piva-agenda:aberto, piva-agenda:agendado { codigos, inicio }, piva-agenda:fechado
   A chave abaixo é a "publishable": pública por natureza, só alcança as funções liberadas no banco. */
(function () {
  "use strict";
  if (window.PIVAAgenda) return;
  var API = "https://iqhbzfcpcrusrcoeeopn.supabase.co/rest/v1/rpc/", CHAVE = "sb_publishable_Y4Bn5NwQBDB1Oz6M637G5Q_JQxMZdIN";
  var ORIGEM = (document.currentScript && document.currentScript.src) || "https://agenda.pivasolutions.com.br/v1/piva-agenda.js";
  var ESPERA = 7500; // o site desiste em 8 s: respondemos antes

  /* ---------- Ferramentas ---------- */
  function el(tag, attrs) { // texto sempre por nó, nunca por innerHTML
    var n = document.createElement(tag), a = attrs || {};
    Object.keys(a).forEach(function (k) {
      if (a[k] == null || a[k] === false) return;
      if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), a[k]);
      else if (k === "valor") n.value = a[k];
      else n.setAttribute(k, a[k] === true ? "" : a[k]);
    });
    [].slice.call(arguments, 2).forEach(function por(c) { if (Array.isArray(c)) c.forEach(por); else if (c != null && c !== false && c !== "") n.append(c); });
    return n;
  }
  function seta(d) {
    var ns = "http://www.w3.org/2000/svg", s = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path");
    s.setAttribute("viewBox", "0 0 14 14"); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", d); s.append(p); return s;
  }
  function rpc(nome, corpo, limite) {
    var corte = new AbortController(), t = setTimeout(function () { corte.abort(); }, limite || 15000);
    return fetch(API + nome, { method: "POST", signal: corte.signal, credentials: "omit", referrerPolicy: "no-referrer", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify(corpo) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).finally(function () { clearTimeout(t); });
  }
  function reais(v) { return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }).format(v); }
  function tempo(min) { var h = Math.floor(min / 60), m = min % 60; return [h ? h + " h" : "", m ? m + " min" : ""].filter(Boolean).join(" "); }
  function maiuscula(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function total(itens) {
    var soma = itens.reduce(function (t, s) { return t + (s.preco || 0); }, 0), falta = itens.some(function (s) { return s.preco == null; });
    return falta ? (soma ? reais(soma) + " + sob consulta" : "Valor sob consulta") : reais(soma);
  }
  function somarMin(itens) { return itens.reduce(function (t, s) { return t + s.duracao_min; }, 0); }
  function datas(fuso) {
    function f(o, q, z) { o.timeZone = z || fuso; return new Intl.DateTimeFormat("pt-BR", o).format(new Date(q)); }
    return {
      dia: function (q) { return maiuscula(f({ weekday: "long", day: "numeric", month: "long" }, q)); },
      hora: function (q) { return f({ hour: "2-digit", minute: "2-digit" }, q); },
      mes: function (m) { return maiuscula(f({ month: "long", year: "numeric" }, m + "-01T12:00:00Z", "UTC")); }
    };
  }
  function par(t, v) { return el("div", null, el("dt", null, t), el("dd", null, v)); }

  /* Calendário de dias e horários livres. Usado aqui e na página do link da cliente. */
  function calendario(dias, fuso, inicial, aoEscolher) {
    var D = datas(fuso), inicio = inicial || "", atual = dias.find(function (d) { return d.horarios.indexOf(inicio) > -1; }) || dias[0];
    var dia = atual.dia, mes = dia.slice(0, 7), caixa = el("div", { class: "pa-calendario" });
    function trocarMes(n) { mes = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7) - 1 + n, 1)).toISOString().slice(0, 7); desenhar("[data-mes='" + n + "']:not(:disabled), [data-mes]:not(:disabled)"); }
    function desenhar(foco) {
      var celulas = [], vazios = new Date(mes + "-01T12:00:00Z").getUTCDay(), n, i;
      for (i = 0; i < vazios; i++) celulas.push(el("span"));
      for (n = 1; n <= new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0)).getUTCDate(); n++) (function (d) {
        var livre = dias.find(function (x) { return x.dia === d; });
        celulas.push(el("button", { type: "button", disabled: !livre, "data-dia": d, "aria-pressed": livre ? String(d === dia) : null, "aria-label": livre ? D.dia(livre.horarios[0]) : null,
          onclick: function () { dia = d; inicio = ""; aoEscolher(""); desenhar("[data-dia='" + d + "']"); horas.scrollIntoView({ block: "nearest" }); } }, String(n)));
      })(mes + "-" + String(n).padStart(2, "0"));
      var doDia = dia.slice(0, 7) === mes && dias.find(function (x) { return x.dia === dia; });
      var horas = el("div", { class: "pa-horas" }, doDia ? [el("h3", null, D.dia(doDia.horarios[0]))].concat([["Manhã", "00", "12"], ["Tarde", "12", "18"], ["Noite", "18", "24"]].map(function (p) {
        var hs = doDia.horarios.filter(function (h) { var x = D.hora(h); return x >= p[1] && x < p[2]; });
        return hs.length ? [el("h4", null, p[0]), el("div", { role: "group", "aria-label": p[0] }, hs.map(function (h) {
          return el("button", { type: "button", "data-hora": h, "aria-pressed": String(h === inicio), onclick: function () {
            inicio = h; aoEscolher(h);
            caixa.querySelectorAll("[data-hora]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.hora === h)); });
          } }, D.hora(h));
        }))] : null;
      })) : el("p", { class: "pa-nota" }, "Toque em um dia para ver os horários."));
      caixa.replaceChildren(
        el("div", { class: "pa-mes" },
          el("button", { type: "button", "data-mes": "-1", "aria-label": "Mês anterior", disabled: mes <= dias[0].dia.slice(0, 7), onclick: function () { trocarMes(-1); } }, seta("M9 2L4 7l5 5")),
          el("h3", { "aria-live": "polite" }, D.mes(mes)),
          el("button", { type: "button", "data-mes": "1", "aria-label": "Próximo mês", disabled: mes >= dias[dias.length - 1].dia.slice(0, 7), onclick: function () { trocarMes(1); } }, seta("M5 2l5 5-5 5"))),
        el("div", { class: "pa-grade pa-semana", "aria-hidden": "true" }, ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map(function (s) { return el("span", null, s); })),
        el("div", { class: "pa-grade" }, celulas), horas);
      var alvo = foco && caixa.querySelector(foco); if (alvo) alvo.focus({ preventScroll: true });
    }
    desenhar();
    return caixa;
  }

  /* ---------- Estado ---------- */
  var loja = null, sinal = 0, gaveta, corpo, pe, titulo, aviso, voltarPara, fechando = false;
  var etapa, codigos, profissional, inicio, dias, ocupado, tentativa, busca = 0, dados = {};
  var TITULOS = { servicos: "Escolha os serviços", profissional: "Com quem?", horario: "Dia e horário", dados: "Seus dados", pronto: "Horário agendado" };

  function emitir(nome, detalhe) { document.dispatchEvent(new CustomEvent("piva-agenda:" + nome, { detail: detalhe || null })); }
  function unica() { return loja.selecao === "unica"; } // regra da empresa: um serviço por agendamento
  function escolhidos() { return loja.servicos.filter(function (s) { return codigos.indexOf(s.codigo) > -1; }); }
  function aptos() { return loja.profissionais.filter(function (p) { return codigos.every(function (c) { return p.servicos.indexOf(c) > -1; }); }); }
  function etapas() { return aptos().length > 1 ? ["servicos", "profissional", "horario", "dados"] : ["servicos", "horario", "dados"]; }
  function anunciar(t) { aviso.textContent = ""; setTimeout(function () { aviso.textContent = t; }, 30); }

  function iniciar(opcoes) {
    var vez = ++sinal, fora = { disponivel: false, ambiente: "demonstracao", servicos: [] };
    return Promise.resolve().then(function () { return rpc("pa_iniciar", { p_empresa: String((opcoes || {}).empresa || "") }, ESPERA); }).then(function (r) {
      var ok = r && r.disponivel === true && r.servicos.length > 0;
      if (vez === sinal) loja = ok ? Object.assign(r, { slug: opcoes.empresa }) : null;
      return ok ? { disponivel: true, ambiente: r.ambiente, servicos: r.servicos.map(function (s) { return { codigo: s.codigo, nome: s.nome, categoria: s.categoria, duracao_min: s.duracao_min, preco: s.preco }; }) } : fora;
    }).catch(function () { if (vez === sinal) loja = null; return fora; });
  }

  /* ---------- Gaveta ---------- */
  function montar() {
    if (gaveta) gaveta.remove();
    titulo = el("h2", { id: "pa-titulo", tabindex: "-1" });
    corpo = el("div", { class: "pa-corpo" }); pe = el("div", { class: "pa-pe" }); aviso = el("p", { class: "pa-leitor", role: "status" });
    gaveta = el("dialog", { class: "pa-gaveta", "aria-labelledby": "pa-titulo" },
      loja.ambiente === "demonstracao" && el("p", { class: "pa-faixa" }, "Demonstração · horários fictícios"),
      el("div", { class: "pa-topo" }, titulo, el("button", { type: "button", class: "pa-fechar", "aria-label": "Fechar", onclick: fechar }, seta("M2 2l10 10M12 2L2 12"))),
      corpo, pe, aviso);
    gaveta.addEventListener("cancel", function (e) { e.preventDefault(); fechar(); });
    gaveta.addEventListener("click", function (e) { if (e.target === gaveta) fechar(); });
    gaveta.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fechar(); return; }
      if (e.key !== "Tab") return;
      var f = [].slice.call(gaveta.querySelectorAll("button:not(:disabled), a[href], input, select, summary")).filter(function (x) {
        return x.getClientRects().length && (x.type !== "radio" || x.checked || !gaveta.querySelector("input[name='" + x.name + "']:checked"));
      }), a = document.activeElement, fora = f.indexOf(a) < 0;
      if (e.shiftKey && (a === f[0] || fora)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    gaveta.addEventListener("close", function () {
      fechando = false; document.documentElement.classList.remove("pa-travado"); gaveta.remove(); gaveta = null;
      if (voltarPara && voltarPara.isConnected) voltarPara.focus({ preventScroll: true });
      emitir("fechado");
    });
    document.body.append(gaveta);
  }
  function abrir(opcoes) {
    if (!loja || (gaveta && gaveta.open)) return;
    var pedidos = [].concat((opcoes || {}).servicos || []);
    var validos = loja.servicos.map(function (s) { return s.codigo; });
    codigos = unica() ? pedidos.filter(function (c) { return validos.indexOf(c) > -1; }).slice(0, 1) // vários pedidos: vale o primeiro
      : validos.filter(function (c) { return pedidos.indexOf(c) > -1; }).slice(0, 12);
    profissional = null; inicio = ""; dias = null; tentativa = null; ocupado = false;
    voltarPara = document.activeElement;
    montar(); gaveta.showModal(); document.documentElement.classList.add("pa-travado");
    ir("servicos"); emitir("aberto");
  }
  function fechar() {
    if (ocupado || fechando || !gaveta) return;
    fechando = true; gaveta.classList.add("pa-saindo");
    setTimeout(function () { gaveta.close(); }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 220);
  }

  function ir(nova) {
    etapa = nova; titulo.textContent = nova === "servicos" && unica() ? "Escolha o serviço" : TITULOS[nova];
    TELAS[nova](); rodape(); corpo.scrollTop = 0; titulo.focus({ preventScroll: true });
  }
  function voltar() { var e = etapas(); ir(e[Math.max(0, e.indexOf(etapa) - 1)]); }
  function avancar() {
    if (ocupado) return;
    if (etapa === "pronto") return fechar();
    if (etapa === "dados") return enviar();
    var falta = etapa === "servicos" ? (!codigos.length ? (unica() ? "Escolha um serviço." : "Escolha pelo menos um serviço.") : !aptos().length ? "Nenhum profissional faz todos esses serviços juntos. Tire um deles." : "") : etapa === "horario" && !inicio ? "Toque em um horário para continuar." : "";
    if (falta) { rodape(falta); anunciar(falta); return; }
    var e = etapas(); ir(e[e.indexOf(etapa) + 1]);
  }
  function rodape(recado) {
    var itens = escolhidos(), e = etapas(), passo = e.indexOf(etapa) + 1;
    var texto = { servicos: "Continuar", profissional: "Ver horários", horario: "Continuar", dados: ocupado ? "Agendando…" : "Agendar", pronto: "Concluir" }[etapa];
    var resumo = etapa === "pronto" ? "" : etapa === "horario" && inicio ? datas(loja.fuso).dia(inicio) + ", às " + datas(loja.fuso).hora(inicio)
      : itens.length ? (itens.length === 1 ? "1 serviço" : itens.length + " serviços") + " · " + tempo(somarMin(itens)) + " · " + total(itens) : "Nenhum serviço escolhido";
    pe.replaceChildren(
      el("p", { class: recado ? "pa-recado" : null }, recado || resumo),
      el("div", { class: "pa-acoes" }, passo > 1 && el("button", { type: "button", class: "pa-secundario", disabled: ocupado, onclick: voltar }, "Voltar"),
        (etapa !== "horario" || (dias && dias.length)) && el("button", { type: "button", class: "pa-principal", "aria-disabled": ocupado ? "true" : null, onclick: avancar }, texto)));
  }

  var TELAS = {
    servicos: function () {
      var grupos = loja.servicos.map(function (s) { return s.categoria; }).filter(function (c, i, t) { return t.indexOf(c) === i; }), muitos = loja.servicos.length > 12;
      function linha(s) {
        return el("label", { class: "pa-servico", "data-busca": simples(s.nome) },
          el("input", { type: unica() ? "radio" : "checkbox", name: unica() ? "pa-servico" : null, checked: codigos.indexOf(s.codigo) > -1, onchange: function () {
            if (unica()) codigos = [s.codigo]; // marcar outro troca o anterior
            else if (this.checked && codigos.length >= 12) { this.checked = false; rodape("Dá para marcar até 12 serviços por vez."); return; }
            else codigos = this.checked ? codigos.concat(s.codigo) : codigos.filter(function (c) { return c !== s.codigo; });
            inicio = ""; dias = null; profissional = null; rodape();
          } }), el("span", null, s.nome, el("small", null, tempo(s.duracao_min))), el("b", null, s.preco == null ? "sob consulta" : reais(s.preco)));
      }
      function simples(t) { return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
      var listas = grupos.map(function (g) {
        var itens = loja.servicos.filter(function (s) { return s.categoria === g; }), tem = itens.some(function (s) { return codigos.indexOf(s.codigo) > -1; });
        return el("details", { class: "pa-grupo", open: !muitos || tem || grupos.length === 1 }, el("summary", null, g || "Serviços", el("small", null, String(itens.length))), itens.map(linha));
      });
      var vazio = el("p", { class: "pa-nota", hidden: true }, "Nenhum serviço com esse nome.");
      corpo.replaceChildren.apply(corpo, (muitos ? [el("input", { type: "search", class: "pa-busca", placeholder: "Buscar serviço", "aria-label": "Buscar serviço", oninput: function () {
        var q = simples(this.value.trim()), achou = 0;
        listas.forEach(function (d) {
          var n = 0; d.querySelectorAll("label").forEach(function (l) { var sim = l.dataset.busca.indexOf(q) > -1; l.hidden = !sim; if (sim) n++; });
          d.hidden = !n; if (q) d.open = true; achou += n;
        });
        vazio.hidden = achou > 0;
      } })] : []).concat(listas, vazio));
    },
    profissional: function () {
      function opcao(codigo, nome, nota) {
        return el("label", { class: "pa-opcao" }, el("input", { type: "radio", name: "pa-profissional", checked: profissional === codigo, onchange: function () { profissional = codigo; inicio = ""; dias = null; } }), el("span", null, nome, nota && el("small", null, nota)));
      }
      corpo.replaceChildren(el("div", { role: "radiogroup", "aria-labelledby": "pa-titulo" }, opcao(null, "Qualquer disponível", "Mostra mais horários"), aptos().map(function (p) { return opcao(p.codigo, p.nome); })));
    },
    horario: function (recado) {
      var vez = ++busca;
      function estado(texto, repetir) {
        corpo.replaceChildren(el("p", { class: "pa-nota" }, texto), repetir ? el("button", { type: "button", class: "pa-secundario", onclick: function () { TELAS.horario(); titulo.focus(); } }, "Tentar de novo") : "");
        anunciar(texto); rodape();
      }
      dias = null; estado("Buscando os horários livres…");
      rpc("pa_horarios_livres", { p_empresa: loja.slug, p_servicos: codigos, p_profissional: profissional }).then(function (r) {
        if (vez !== busca || etapa !== "horario" || !gaveta) return;
        if (!r.ok) return estado(r.erro === "indisponivel" ? "O agendamento online está indisponível no momento." : "Um dos serviços não está disponível agora. Volte e escolha outro.");
        if (!r.dias.length) return estado("Não há horário livre para esse tempo nas próximas semanas." + (profissional ? " Tente com outro profissional." : ""));
        dias = r.dias;
        if (!dias.some(function (d) { return d.horarios.indexOf(inicio) > -1; })) inicio = "";
        corpo.replaceChildren(recado ? el("p", { class: "pa-alerta" }, recado) : "", calendario(dias, loja.fuso, inicio, function (h) { inicio = h; rodape(); }));
        anunciar(recado || "Horários carregados."); rodape();
      }).catch(function () { if (vez === busca && etapa === "horario" && gaveta) estado("Não foi possível carregar os horários. Verifique a internet.", true); });
    },
    dados: function () {
      function campo(nome, rotulo, nota, attrs) {
        return el("div", { class: "pa-campo" }, el("label", { for: "pa-" + nome }, rotulo, nota && el("small", null, " " + nota)),
          el("input", Object.assign({ id: "pa-" + nome, name: nome, valor: dados[nome] || "", "aria-describedby": "pa-erro-" + nome, oninput: function () { dados[nome] = this.value; marcar(nome, ""); } }, attrs)), el("p", { id: "pa-erro-" + nome, class: "pa-erro" }));
      }
      var p = loja.profissionais.find(function (x) { return x.codigo === profissional; }) || (aptos().length === 1 && aptos()[0]), D = datas(loja.fuso), itens = escolhidos();
      corpo.replaceChildren(
        el("dl", { class: "pa-resumo" }, par("Quando", D.dia(inicio) + ", às " + D.hora(inicio)), par("Com", p ? p.nome : "Qualquer disponível"), par(itens.length === 1 ? "Serviço" : "Serviços", itens.map(function (s) { return s.nome; }).join(", ")), par("Valor", total(itens))),
        el("form", { novalidate: true, onsubmit: function (e) { e.preventDefault(); avancar(); } },
          campo("nome", "Nome", "", { type: "text", autocomplete: "name", maxlength: "80" }),
          campo("telefone", "Telefone com DDD", "", { type: "tel", inputmode: "tel", autocomplete: "tel-national", maxlength: "20" }),
          campo("email", "E-mail", "(opcional, para receber a confirmação e o link de remarcar)", { type: "email", inputmode: "email", autocomplete: "email", maxlength: "254" }),
          loja.pede_aniversario === true && aniversario(),
          el("div", { class: "pa-campo" }, el("label", { class: "pa-aceite" }, el("input", { id: "pa-aceite", type: "checkbox", name: "aceite", checked: dados.aceite, "aria-describedby": "pa-erro-aceite", onchange: function () { dados.aceite = this.checked; marcar("aceite", ""); } }),
            el("span", null, "Concordo com o uso destes dados para o agendamento. ", el("a", { href: new URL("../privacidade/", ORIGEM).href, target: "_blank", rel: "noopener" }, "Privacidade"))), el("p", { id: "pa-erro-aceite", class: "pa-erro" })),
          el("button", { type: "submit", hidden: true, tabindex: "-1" })));
    },
    pronto: function () { /* montada em concluir() */ }
  };

  // Só dia e mês, opcional, e só quando a empresa liga a pergunta no painel dela
  function aniversario() {
    function lista(nome, rotulo, opcoes) {
      return el("select", { id: "pa-" + nome, name: nome, "aria-label": rotulo, "aria-describedby": "pa-erro-aniversario", onchange: function () { dados[nome] = this.value; marcarAniversario(""); } },
        [["", rotulo]].concat(opcoes).map(function (o) { return el("option", { value: o[0], selected: (dados[nome] || "") === o[0] }, o[1]); }));
    }
    var dias = Array.from({ length: 31 }, function (_, i) { return [String(i + 1), String(i + 1)]; }), M = datas("UTC"), meses = Array.from({ length: 12 }, function (_, i) { return [String(i + 1), M.mes("2000-" + String(i + 1).padStart(2, "0")).split(" ")[0]]; });
    return el("fieldset", { class: "pa-campo pa-aniversario" }, el("legend", null, "Quer ganhar um mimo no seu aniversário?", el("small", null, " (opcional, só para lembrar do seu dia)")), el("div", null, lista("dia", "Dia", dias), lista("mes", "Mês", meses)), el("p", { id: "pa-erro-aniversario", class: "pa-erro" }));
  }
  function marcarAniversario(texto) { var e = corpo.querySelector("#pa-erro-aniversario"); if (!e) return; e.textContent = texto; ["dia", "mes"].forEach(function (k) { var c = corpo.querySelector("#pa-" + k); if (texto) c.setAttribute("aria-invalid", "true"); else c.removeAttribute("aria-invalid"); }); }
  // Os dois ou nenhum; 29 de fevereiro vale
  function aniversarioRuim() { var x = +dados.dia || 0, m = +dados.mes || 0; return loja.pede_aniversario === true && (x > 0 || m > 0) && (!x || !m || new Date(Date.UTC(2000, m - 1, x)).getUTCMonth() !== m - 1); }

  /* ---------- Envio ---------- */
  var ERROS = { nome: "Escreva o seu nome.", telefone: "Confira o número, com DDD.", email: "Confira o e-mail, ou deixe em branco.", aceite: "Marque para continuar." };
  function marcar(nome, texto) { var c = corpo.querySelector("#pa-" + nome); if (texto) c.setAttribute("aria-invalid", "true"); else c.removeAttribute("aria-invalid"); corpo.querySelector("#pa-erro-" + nome).textContent = texto; }
  function enviar() {
    var fone = (dados.telefone || "").replace(/\D/g, ""), nome = (dados.nome || "").trim(), email = (dados.email || "").trim(), ruins = [];
    if (/^55\d{10,11}$/.test(fone)) fone = fone.slice(2);
    if (nome.length < 2) ruins.push("nome");
    if (!/^[1-9][1-9](9\d{8}|[2-5]\d{7})$/.test(fone)) ruins.push("telefone");
    if (email && !/^[^@\s<>",;]+@[^@\s<>",;]+\.[a-z]{2,}$/i.test(email)) ruins.push("email");
    if (!dados.aceite) ruins.push("aceite");
    Object.keys(ERROS).forEach(function (c) { marcar(c, ruins.indexOf(c) > -1 ? ERROS[c] : ""); });
    var ruim = aniversarioRuim(); marcarAniversario(ruim ? "Escolha o dia e o mês, ou deixe os dois em branco." : "");
    if (ruim && (!ruins.length || ruins[0] === "aceite")) ruins.unshift(dados.dia ? "mes" : "dia");
    if (ruins.length) { corpo.querySelector("#pa-" + ruins[0]).focus(); return; }

    var pedido = { p_empresa: loja.slug, p_servicos: codigos.slice(), p_profissional: profissional, p_inicio: inicio, p_nome: nome, p_telefone: fone, p_email: email || null, p_aceite: true };
    // A mesma tentativa leva sempre a mesma chave: repetir nunca marca duas vezes
    var assinatura = JSON.stringify(pedido);
    if (!tentativa || tentativa.assinatura !== assinatura) tentativa = { assinatura: assinatura, chave: crypto.randomUUID() };
    ocupado = true; rodape();
    function soltar(recado) { ocupado = false; rodape(recado); if (recado) anunciar(recado); }
    rpc("pa_agendar", Object.assign({ p_chave: tentativa.chave }, pedido)).then(function (r) {
      ocupado = false;
      if (r.ok) {
        // À parte e sem esperar: se falhar, o horário continua marcado
        if (loja.pede_aniversario === true && dados.dia && dados.mes) rpc("pa_aniversario", { p_empresa: loja.slug, p_chave: tentativa.chave, p_dia: +dados.dia, p_mes: +dados.mes }).catch(function () {});
        return concluir(r, pedido);
      }
      if (ERROS[r.erro]) { soltar(); marcar(r.erro, ERROS[r.erro]); corpo.querySelector("#pa-" + r.erro).focus(); return; }
      if (r.erro === "horario_ocupado") {
        inicio = ""; etapa = "horario"; titulo.textContent = TITULOS.horario; titulo.focus();
        return TELAS.horario("Esse horário acabou de ser preenchido. Escolha outro, por favor.");
      }
      soltar({ limite_telefone: "Este telefone ou e-mail já tem o máximo de horários marcados. Para marcar mais, fale com a gente pelo WhatsApp.", muitos_pedidos: "Muitas tentativas seguidas. Espere um pouco e tente de novo.", indisponivel: "O agendamento online está indisponível no momento." }[r.erro]
        || "Não foi possível agendar. Volte, escolha o horário de novo e tente mais uma vez.");
    }).catch(function () { soltar("A conexão falhou. Toque em Agendar de novo: o horário não será marcado duas vezes."); });
  }
  function concluir(r, pedido) {
    var D = datas(loja.fuso);
    ir("pronto");
    corpo.replaceChildren(
      el("dl", { class: "pa-resumo" }, par("Quando", D.dia(r.inicio) + ", às " + D.hora(r.inicio)), par("Com", r.profissional), par(r.itens.length === 1 ? "Serviço" : "Serviços", r.itens.map(function (i) { return i.nome; }).join(", ")),
        par("Valor", total(r.itens)), loja.endereco && par("Onde", loja.endereco)),
      el("p", { class: "pa-nota" }, r.ambiente === "demonstracao" ? "Isto é uma demonstração: o horário é fictício" + (!loja.avisa_cliente ? " e nenhum e-mail sai para você." : pedido.p_email ? ". Um e-mail de demonstração vai para " + pedido.p_email + "." : ".")
        : pedido.p_email ? "A confirmação vai para " + pedido.p_email + ", com o link para remarcar ou cancelar." : "Guarde o dia e a hora: sem e-mail, não há confirmação por escrito."));
    tentativa = null; anunciar("Horário agendado.");
    emitir("agendado", { codigos: pedido.p_servicos, inicio: r.inicio });
  }

  window.PIVAAgenda = { iniciar: iniciar, abrir: abrir, _interno: { el: el, rpc: rpc, calendario: calendario, datas: datas, par: par, total: total } };
})();
