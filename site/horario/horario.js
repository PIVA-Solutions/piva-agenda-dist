/* Link do e-mail: ver, remarcar ou cancelar. O token vem depois do "#", que o navegador nunca envia a servidor de páginas. */
(function () {
  "use strict";
  var I = window.PIVAAgenda._interno, el = I.el, tela = document.getElementById("tela"), q = new URLSearchParams(location.hash.slice(1));
  var empresa = q.get("e") || "", token = q.get("t") || "", nome = "";
  function mostrar() { tela.replaceChildren.apply(tela, [].slice.call(arguments).flat().filter(Boolean)); var h = tela.querySelector("h1"); if (h) { h.tabIndex = -1; h.style.outline = "none"; h.focus(); } }
  function espaco(n) { return Object.assign(el("div"), { style: "height:" + n + "px" }); }
  function botao(texto, leve, acao) { return el("button", { type: "button", class: "botao" + (leve ? " leve" : ""), onclick: function () { acao(this); } }, texto); }
  function fim(titulo, texto) { mostrar(nome && el("p", null, nome), el("h1", null, titulo), espaco(12), el("p", null, texto)); }
  function erro(codigo) {
    if (codigo === "muitos_pedidos") return fim("Muitas tentativas", "Espere um pouco e abra o link de novo. Seu horário continua como estava.");
    if (codigo === "indisponivel") return fim("Agenda indisponível", "Fale direto com a empresa para mudar o seu horário.");
    fim("Este link não vale mais", "Ele já foi usado, o horário mudou ou já começou. Se você remarcou, use o link do e-mail mais recente.");
  }
  function semRede(b) { if (b) b.disabled = false; var p = tela.querySelector("[data-erro]") || el("p", { "data-erro": true, role: "alert" }); p.textContent = "A conexão falhou. Tente de novo."; tela.append(p); }
  function resumo(r) {
    var D = I.datas(r.fuso);
    return el("dl", { class: "pa-resumo" }, I.par("Quando", D.dia(r.inicio) + ", às " + D.hora(r.inicio)), I.par("Com", r.profissional), I.par("Serviços", r.itens.map(function (i) { return i.nome; }).join(", ")), I.par("Valor", I.total(r.itens)), r.endereco && I.par("Onde", r.endereco));
  }
  function linha() { return Object.assign(el.apply(null, ["div", null].concat([].slice.call(arguments))), { style: "display:flex;flex-wrap:wrap;gap:10px" }); }

  function inicio() {
    I.rpc("pa_ver", { p_empresa: empresa, p_token: token }).then(function (r) {
      if (!r.ok) return erro(r.erro);
      nome = r.empresa; document.title = "Seu horário | " + nome; document.querySelector(".faixa-demo").hidden = r.ambiente !== "demonstracao";
      mostrar(r.logo ? el("img", { src: r.logo, alt: nome, height: "48" }) : el("p", null, nome), el("h1", null, "Seu horário"), espaco(16), resumo(r), espaco(20),
        linha(botao("Remarcar", false, function (b) { b.disabled = true; remarcar("", b); }), botao("Cancelar horário", true, function () { confirmar(r); })));
    }).catch(function () { fim("Não foi possível carregar", "Verifique a internet e abra o link de novo."); });
  }
  function confirmar(r) {
    mostrar(el("p", null, nome), el("h1", null, "Cancelar este horário?"), espaco(16), resumo(r), espaco(20),
      linha(botao("Sim, cancelar", false, function (b) {
        b.disabled = true;
        I.rpc("pa_cancelar", { p_empresa: empresa, p_token: token }).then(function (x) { if (!x.ok) return erro(x.erro); fim("Horário cancelado", "O horário ficou livre. Para marcar outro, volte ao site."); }).catch(function () { semRede(b); });
      }), botao("Manter horário", true, inicio)));
  }
  function remarcar(recado, origem) {
    I.rpc("pa_ver", { p_empresa: empresa, p_token: token, p_horarios: true }).then(function (r) {
      if (!r.ok) return erro(r.erro);
      var escolha = "", ok = botao("Confirmar novo horário", false, function (b) {
        if (!escolha) return;
        b.disabled = true;
        I.rpc("pa_remarcar", { p_empresa: empresa, p_token: token, p_inicio: escolha }).then(function (x) {
          if (x.erro === "horario_ocupado") return remarcar("Esse horário acabou de ser preenchido. O seu original continua marcado: escolha outro.");
          if (!x.ok) return erro(x.erro);
          var D = I.datas(r.fuso); fim("Horário remarcado", "Agora é " + D.dia(x.inicio) + ", às " + D.hora(x.inicio) + ", com " + x.profissional + ". Um novo link chega por e-mail" + (r.ambiente === "demonstracao" && !r.avisa_cliente ? " (na demonstração, só para a PIVA)." : "."));
        }).catch(function () { semRede(b); });
      });
      ok.disabled = true;
      mostrar(el("p", null, nome), el("h1", null, "Escolha o novo horário"), recado && el("p", { role: "alert" }, recado), espaco(16),
        r.dias.length ? I.calendario(r.dias, r.fuso, "", function (h) { escolha = h; ok.disabled = !h; }) : el("p", null, "Não há horário livre nas próximas semanas."), espaco(20), linha(r.dias.length && ok, botao("Voltar", true, inicio)));
    }).catch(function () { semRede(origem); });
  }
  if (!empresa || !token) erro(); else inicio();
})();
