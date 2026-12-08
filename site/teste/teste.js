/* Hóspede de exemplo: segue o Contrato de Módulo v1 exatamente como um site da PIVA faria. */
(function () {
  "use strict";
  var $ = function (s) { return document.querySelector(s); }, q = new URLSearchParams(location.search), f = $("#opcoes").elements;
  ["empresa", "tema", "ativo", "falha"].forEach(function (n) { if (q.has(n)) f[n].value = q.get(n); f[n].addEventListener("change", function () { q.set(n, f[n].value); location.search = q; }); });
  document.documentElement.dataset.tema = f.tema.value;
  var modulos = { agenda: { ativo: f.ativo.value === "1", base: f.falha.value === "script" ? "/nao-existe" : new URL("../v1", location.href).href, empresa: f.empresa.value } };
  // Config local do hóspede: fluxo base e textos de apresentação
  var LOCAL = [{ codigo: "corte", nome: "Corte (config local)", preco: 1, texto: "Texto de apresentação do site." }, { codigo: "so-no-config", nome: "Só no config", preco: 2, texto: "Some com o módulo ativo." }];

  function desenhar(lista, oficial) {
    $("#servicos").replaceChildren.apply($("#servicos"), lista.map(function (s) {
      var li = document.createElement("li"), l = document.createElement("label"), c = document.createElement("input"), n = document.createElement("span"), p = document.createElement("b"), t = document.createElement("small");
      var local = LOCAL.find(function (x) { return x.codigo === s.codigo; });
      c.type = "checkbox"; c.value = s.codigo; n.textContent = s.nome + " "; t.textContent = [s.duracao_min ? s.duracao_min + " min" : "", local ? local.texto : ""].filter(Boolean).join(" · "); n.append(t);
      p.textContent = s.preco == null ? "sob consulta" : "R$ " + s.preco; l.append(c, n, p); li.append(l); return li;
    }));
    $("#agendar").textContent = oficial ? "Agendar" : "Pedir pelo WhatsApp (fluxo base)";
    document.body.dataset.modo = oficial ? "modulo" : "base";
  }
  function base(motivo) { desenhar(LOCAL, false); $("#estado").textContent = "Fluxo base. " + motivo; }
  function carregar() {
    if (f.falha.value === "lento") { var real = window.fetch; window.fetch = function (u, o) { return /pa_iniciar/.test(u) ? new Promise(function (_, n) { o.signal.addEventListener("abort", function () { n(new Error("corte")); }); }) : real(u, o); }; }
    var css = document.createElement("link"), js = document.createElement("script"), m = modulos.agenda;
    css.rel = "stylesheet"; css.href = m.base + "/piva-agenda.css"; js.src = m.base + "/piva-agenda.js"; js.defer = true;
    return new Promise(function (ok) {
      var t = setTimeout(function () { ok({ disponivel: false }); }, 8000);
      js.onerror = function () { clearTimeout(t); ok({ disponivel: false }); };
      js.onload = function () { window.PIVAAgenda.iniciar({ empresa: m.empresa }).then(function (r) { clearTimeout(t); ok(r); }); };
      document.head.append(css, js);
    });
  }
  ["aberto", "agendado", "fechado"].forEach(function (n) {
    document.addEventListener("piva-agenda:" + n, function (e) { var li = document.createElement("li"); li.textContent = "piva-agenda:" + n + " " + (e.detail ? JSON.stringify(e.detail) : ""); $("#eventos").append(li); });
  });
  $("#agendar").addEventListener("click", function () {
    if (document.body.dataset.modo !== "modulo") return;
    window.PIVAAgenda.abrir({ servicos: [].map.call(document.querySelectorAll("#servicos input:checked"), function (c) { return c.value; }) });
  });
  if (!modulos.agenda.ativo) return base("Módulo desligado: nenhum arquivo do add-on foi carregado.");
  var t0 = performance.now();
  carregar().then(function (r) {
    window.__resultado = r; window.__tempo = performance.now() - t0;
    if (!r.disponivel) return base("Add-on indisponível.");
    desenhar(r.servicos, true); $("#estado").textContent = "Módulo ativo: " + r.servicos.length + " serviços oficiais, ambiente " + r.ambiente + ".";
  });
})();
