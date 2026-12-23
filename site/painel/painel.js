/* Painel da PIVA Agenda. O acesso é conferido no banco a cada chamada; esta tela não guarda dados de clientes.
   Na PIVA (agenda.pivasolutions.com.br/painel/): todas as empresas, só para quem administra.
   No site de cada cliente (/painel/): <script data-casa data-titulo data-logo>, travado naquela empresa e com o visual do site. */
(function () {
  "use strict";
  var URL_API = "https://iqhbzfcpcrusrcoeeopn.supabase.co", CHAVE = "sb_publishable_Y4Bn5NwQBDB1Oz6M637G5Q_JQxMZdIN", GUARDA = "piva-agenda-painel";
  var CASA = (document.currentScript || { dataset: {} }).dataset, NOME = CASA.titulo || "PIVA Agenda";
  var DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"], ORIGENS = { site: "pelo site", painel: "pelo painel", whatsapp: "pelo WhatsApp", importado: "importado" };
  var ERROS = {
    nome: "Escreva o nome.", telefone: "Confira o telefone, com DDD.", email: "Confira o e-mail, ou deixe em branco.", horario_ocupado: "Esse horário já está ocupado ou bloqueado. Nada foi mudado.",
    horario_invalido: "Confira o dia e os horários.", tem_agendamento: "Já existe cliente nesse período. Remarque ou cancele antes.", sem_profissional: "Esse profissional não faz todos os serviços.",
    servicos_invalidos: "Escolha ao menos um serviço ativo e com duração.", nao_encontrado: "Esse horário já foi cancelado ou mudou.", dados_invalidos: "Confira os campos preenchidos.",
    ainda_nao: "Só dá para registrar depois que o horário começar.", profissional_ocupado: "Esse profissional já tem um login. Mude ou exclua o outro antes.", proprio_acesso: "Você não pode mudar nem excluir o seu próprio acesso.",
    sem_usuario: "Esse e-mail ainda não tem login.", email: "Confira o e-mail.", outra_empresa: "Esse login também é usado em outra empresa: a própria pessoa troca a senha por lá.",
    horario_bloqueado: "Esse período está bloqueado na agenda. Libere o bloqueio antes, se quiser usar.",
    maquininha_desligada: "A cobrança na maquininha não está ligada.", ja_registrado: "Este horário já tem pagamento registrado.", ja_cobrado: "A maquininha já recebeu o pagamento deste horário.",
    falha_convite: "Não foi possível gerar o link. Tente de novo.", cliente_nao_encontrado: "Essa ficha mudou. Busque de novo.", despesa_nao_encontrada: "Essa despesa já foi apagada ou mudou.", nascimento: "Confira a data de nascimento.", observacoes_longas: "As observações das duas fichas juntas passam de 1.000 letras. Encurte uma delas antes de unir.",
    nao_disponivel: "Isso não está ligado nesta empresa.", sem_permissao: "Seu acesso não permite essa ação.", falha: "Não foi possível concluir. Tente de novo."
  };
  var VENCIDO = "Este link expirou ou já foi usado. Peça outro em “Esqueci minha senha”.";
  // "maquina" só existe em registro antigo, de antes de separar crédito e débito
  var FORMAS = { credito: "Crédito", debito: "Débito", pix: "Pix", dinheiro: "Dinheiro", maquina: "Máquina (sem detalhe)", cortesia: "Cortesia", importado: "Importado, sem a forma" };
  montar();
  var $ = function (s, r) { return (r || document).querySelector(s); }, tela = $("[data-tela]");
  var sessao = null, renovando = null, empresa = "", d = null, aba = "agenda", filtro = "", dia = "", mes = "", vez = 0, serie = 0;
  var rep = null, periodo = null, acessos = null, novoLink = null, buscando = {}, convite = null;
  // Paridade (Fase 4 da Agenda): só aparece quando o banco diz que está ligada na empresa (pa_painel_paridade)
  var par = null, fin = null, aberto = "", vista = "lista";
  // Clientes (PIVA-08, Fases 1 e 2): mesma flag da paridade, só para a dona
  var cli = null, pedidoCli = 0;
  // Importação (PIVA-08, Fase 3): a planilha aberta neste aparelho
  var imp = null;
  // Relatórios (PIVA-08, Fase 4): idem
  var rel = null, pedidoRel = 0;
  try { vista = localStorage.getItem(GUARDA + "-vista") || "lista"; } catch (e) { /* fica a lista */ }
  try { sessao = JSON.parse(localStorage.getItem(GUARDA)); } catch (e) { /* sem armazenamento: pede a senha a cada visita */ }

  function montar() {
    document.body.classList.add(CASA.casa ? "casa" : "central", "fora");
    document.body.innerHTML = `
      <p class="faixa-demo" data-demo hidden>Demonstração · horários fictícios</p>
      <p class="faixa-demo" data-suspensa hidden>Agenda suspensa: o site não recebe agendamentos</p>
      <header class="topo">
        <strong data-nome></strong>
        <label data-seletor hidden><span class="so-leitor">Empresa</span><select data-empresa></select></label>
        <button class="botao leve" type="button" data-sair hidden>Sair</button>
      </header>
      <main>
        <div class="entrada" data-entrada>
          <div class="entrada-arte" aria-hidden="true"></div>
          <div class="entrada-lado">
            <form id="entrar" class="cartao-form" novalidate hidden>
              <h1>Entrar no painel</h1>
              <p data-frase hidden></p>
              <div class="campo"><label for="p-email">E-mail</label><input id="p-email" name="email" type="email" autocomplete="username"></div>
              <div class="campo"><label for="p-senha">Senha</label><input id="p-senha" name="senha" type="password" autocomplete="current-password"></div>
              <p class="erro" role="alert"></p>
              <button class="botao" type="submit">Entrar</button>
              <button class="texto" type="button" data-esqueci>Esqueci minha senha</button>
            </form>
            <form id="esqueci" class="cartao-form" novalidate hidden>
              <h1>Esqueci minha senha</h1>
              <p>Escreva o seu e-mail de acesso. Você recebe um link para criar uma senha nova.</p>
              <div class="campo"><label for="p-pedido">E-mail</label><input id="p-pedido" name="email" type="email" autocomplete="username" maxlength="254"></div>
              <p class="erro" role="alert"></p>
              <p class="alerta ok" role="status" data-pedido hidden></p>
              <button class="botao" type="submit">Mandar o link</button>
              <button class="texto" type="button" data-voltar-entrar>Voltar para entrar</button>
            </form>
            <form id="senha" class="cartao-form" novalidate hidden>
              <h1>Crie sua senha</h1>
              <p>Você vai entrar no painel com o seu e-mail e esta senha.</p>
              <div class="campo"><label for="p-nova">Nova senha <small>(pelo menos 8 caracteres)</small></label><input id="p-nova" name="nova" type="password" autocomplete="new-password" minlength="8"></div>
              <div class="campo"><label for="p-repete">Repita a senha</label><input id="p-repete" name="repete" type="password" autocomplete="new-password"></div>
              <p class="erro" role="alert"></p>
              <button class="botao" type="submit">Salvar senha e entrar</button>
            </form>
          </div>
        </div>
        <div data-dentro hidden>
          <nav aria-label="Seções" data-abas></nav>
          <p class="recado" role="status" data-recado></p>
          <div data-tela></div>
        </div>
      </main>`;
    document.querySelector("[data-nome]").textContent = NOME;
    if (!CASA.casa) return;
    var frase = document.querySelector("[data-frase]"); frase.hidden = false; frase.textContent = "Sua agenda, seus atendimentos e sua equipe.";
    if (CASA.logo) [".topo", ".entrada-lado"].forEach(function (s) { document.querySelector(s).prepend(el("img", { class: "marca", src: CASA.logo, alt: s === ".topo" ? "" : NOME })); });
  }
  function el(tag, attrs) {
    var n = document.createElement(tag), a = attrs || {};
    [].slice.call(arguments, 2).forEach(function por(c) { if (Array.isArray(c)) c.forEach(por); else if (c != null && c !== false && c !== "") n.append(c); });
    Object.keys(a).forEach(function (k) { if (a[k] == null || a[k] === false) return; if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), a[k]); else n.setAttribute(k, a[k] === true ? "" : a[k]); });
    return n;
  }
  function fuso() { return d ? d.fuso : "America/Sao_Paulo"; }
  function formato(o, q) { o.timeZone = fuso(); return new Intl.DateTimeFormat("pt-BR", o).format(new Date(q)); }
  function hora(q) { return formato({ hour: "2-digit", minute: "2-digit" }, q); }
  function diaDe(q) { return new Intl.DateTimeFormat("en-CA", { timeZone: fuso(), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(q)); }
  function hoje() { return diaDe(Date.now()); }
  function maiuscula(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function civil(o, x) { o.timeZone = "UTC"; return maiuscula(new Intl.DateTimeFormat("pt-BR", o).format(new Date(x + "T12:00:00Z"))); }
  function nomeDia(x) { return civil({ weekday: "long", day: "numeric", month: "long" }, x); }
  function diasDoMes(m) { return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).getUTCDate(); }
  function reais(v) { return v == null ? "sob consulta" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v); }
  function codigo(t) { return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  function recado(t) { $("[data-recado]").textContent = t || ""; }
  function dona() { return d.papel === "dona"; }
  function dinheiro(t) { var v = String(t || "").trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); return /^\d+(\.\d{1,2})?$/.test(v) ? +v : null; }

  /* ---------- Acesso ---------- */
  function guardar(s) {
    sessao = s && { acesso: s.access_token, renovar: s.refresh_token, ate: Date.now() + (s.expires_in - 60) * 1000 };
    try { if (sessao) localStorage.setItem(GUARDA, JSON.stringify(sessao)); else localStorage.removeItem(GUARDA); } catch (e) { /* idem */ }
  }
  function falha(nome, r) { return Object.assign(new Error(nome), { status: r.status }); }
  function token(tipo, corpo) {
    return fetch(URL_API + "/auth/v1/token?grant_type=" + tipo, { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify(corpo) })
      .then(function (r) { if (!r.ok) throw falha("acesso", r); return r.json(); }).then(guardar);
  }
  function emDia() {
    if (!sessao) return Promise.reject(falha("acesso", { status: 401 }));
    if (Date.now() < sessao.ate) return Promise.resolve();
    renovando = renovando || token("refresh_token", { refresh_token: sessao.renovar }).finally(function () { renovando = null; });
    return renovando;
  }
  function rpc(nome, corpo) {
    return emDia().then(function () { return fetch(URL_API + "/rest/v1/rpc/pa_painel_" + nome, { method: "POST", headers: { apikey: CHAVE, Authorization: "Bearer " + sessao.acesso, "Content-Type": "application/json" }, body: JSON.stringify(corpo || {}) }); })
      .then(function (r) { if (!r.ok) throw falha("rpc", r); return r.json(); });
  }
  function funcao(corpo, nome) {
    return emDia().then(function () { return fetch(URL_API + "/functions/v1/piva-agenda-" + (nome || "acessos"), { method: "POST", headers: { apikey: CHAVE, Authorization: "Bearer " + sessao.acesso, "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ empresa: empresa }, corpo)) }); })
      .then(function (r) { if (r.status === 401) throw falha("acesso", r); return r.json(); });
  }
  function dentro(sim) {
    $("#entrar").hidden = sim; $("#senha").hidden = $("#esqueci").hidden = true; $("[data-dentro]").hidden = !sim; $("[data-entrada]").hidden = sim; document.body.classList.toggle("fora", !sim); $("[data-sair]").hidden = !sim;
    if (sim) return;
    d = null; tela.replaceChildren(); $("[data-abas]").replaceChildren();
    $("[data-seletor]").hidden = $("[data-demo]").hidden = $("[data-suspensa]").hidden = true; $("[data-nome]").hidden = false; $("[data-nome]").textContent = NOME;
  }
  function sair(t) { vez++; guardar(null); dentro(false); $("#entrar .erro").replaceChildren(t || ""); }
  function problema(e) {
    if (e.status === 401 || (e.status === 400 && e.message === "acesso")) return sair("Entre de novo para continuar.");
    recado(e.status === 403 ? "Seu acesso não permite essa ação." : "Não foi possível falar com a agenda. Verifique a internet e tente de novo.");
  }
  $("#entrar").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var f = ev.target, b = $("button", f), erro = $(".erro", f), c = f.elements;
    erro.textContent = c.email.value && c.senha.value ? "" : "Preencha o e-mail e a senha.";
    if (erro.textContent) return;
    b.disabled = true;
    token("password", { email: c.email.value.trim(), password: c.senha.value }).then(function () { f.reset(); return entrar(); })
      .catch(function (e) { erro.textContent = e.status === 400 ? "E-mail ou senha não conferem." : e.status === 429 ? "Muitas tentativas. Espere alguns minutos." : "Não foi possível entrar agora. Tente de novo."; }).finally(function () { b.disabled = false; });
  });
  // Esqueci minha senha: a resposta é sempre a mesma, para não contar a ninguém quais e-mails têm acesso
  function pedirSenha(sim) {
    var de = $(sim ? "#entrar" : "#esqueci"), para = $(sim ? "#esqueci" : "#entrar");
    para.elements.email.value = de.elements.email.value; $("#entrar .erro").replaceChildren(); $("#esqueci .erro").textContent = ""; $("[data-pedido]").hidden = true;
    de.hidden = true; para.hidden = false; para.elements.email.focus();
  }
  $("[data-esqueci]").addEventListener("click", function () { pedirSenha(true); });
  $("[data-voltar-entrar]").addEventListener("click", function () { pedirSenha(false); });
  $("#esqueci").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var f = ev.target, b = $("button", f), erro = $(".erro", f), certo = $("[data-pedido]"), email = f.elements.email.value.trim().toLowerCase();
    certo.hidden = true; erro.textContent = /^[^@\s<>",;]+@[^@\s<>",;]+\.[a-z]{2,}$/.test(email) ? "" : "Confira o e-mail.";
    if (erro.textContent) return;
    b.disabled = true;
    fetch(URL_API + "/functions/v1/piva-agenda-acessos", { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify({ acao: "esqueci", email: email, empresa: CASA.casa || "" }) })
      .then(function (r) { if (!r.ok) throw falha("esqueci", r); return r.json(); }).then(function (r) {
        if (!r.ok) { erro.textContent = "Confira o e-mail."; return; }
        certo.hidden = false; certo.textContent = "Se " + email + " tiver acesso a este painel, o link chega em alguns minutos. Olhe também o spam. O link vale por 1 hora.";
      }).catch(function () { erro.textContent = "Não foi possível pedir o link agora. Tente de novo."; }).finally(function () { b.disabled = false; });
  });
  // Link de convite ou de nova senha: a sessão chega no endereço, e a pessoa cria a própria senha aqui
  function criarSenha() {
    dentro(false); $("#entrar").hidden = true; $("#senha").hidden = false; $("#p-nova").focus();
  }
  // O convite só é gasto quando a pessoa salva a senha: abrir o link, ou o WhatsApp mostrar a prévia dele, não o invalida
  function usarConvite() {
    if (!convite) return emDia();
    return fetch(URL_API + "/auth/v1/verify", { method: "POST", headers: { apikey: CHAVE, "Content-Type": "application/json" }, body: JSON.stringify(convite) })
      .then(function (r) { if (!r.ok) throw falha("convite", { status: r.status >= 500 ? 500 : 401 }); return r.json(); }).then(function (s) { convite = null; guardar(s); });
  }
  $("#senha").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var f = ev.target, b = $("button", f), erro = $(".erro", f), c = f.elements;
    erro.textContent = c.nova.value.length < 8 ? "A senha precisa ter pelo menos 8 caracteres." : c.nova.value !== c.repete.value ? "As duas senhas não são iguais." : "";
    if (erro.textContent) return;
    b.disabled = true;
    usarConvite().then(function () { return fetch(URL_API + "/auth/v1/user", { method: "PUT", headers: { apikey: CHAVE, Authorization: "Bearer " + sessao.acesso, "Content-Type": "application/json" }, body: JSON.stringify({ password: c.nova.value }) }); })
      .then(function (r) { if (!r.ok) throw falha("senha", r); f.reset(); return entrar(); })
      .catch(function (e) { if (e.status === 401) return sair(VENCIDO); erro.textContent = e.status === 422 ? "Escolha uma senha diferente e mais difícil." : "Não foi possível salvar a senha. Tente de novo."; })
      .finally(function () { b.disabled = false; });
  });
  $("[data-sair]").addEventListener("click", function () {
    if (sessao) fetch(URL_API + "/auth/v1/logout?scope=local", { method: "POST", headers: { apikey: CHAVE, Authorization: "Bearer " + sessao.acesso } }).catch(function () { /* a sessão local já foi apagada */ });
    sair();
  });
  function zerar() { d = null; par = null; fin = null; cli = null; imp = null; rel = null; aberto = ""; filtro = ""; aba = "agenda"; rep = null; acessos = null; novoLink = null; periodo = null; tela.replaceChildren(); mes = hoje().slice(0, 7); dia = hoje(); }
  function entrar() {
    dentro(true); recado("Carregando…");
    return rpc("empresas").then(function (lista) {
      if (!lista.length) return sair("Este usuário ainda não está ligado a nenhuma empresa.");
      if (CASA.casa) {
        lista = lista.filter(function (e) { return e.slug === CASA.casa; });
        if (!lista.length) return sair("Este acesso não é do painel de " + NOME + ".");
      } else if (lista[0].gestor === false && lista[0].painel) {
        var destino = lista[0].painel, deQuem = lista[0].nome;
        sair(); $("#entrar .erro").append("O painel de " + deQuem + " fica em ", el("a", { href: destino }, destino.replace(/^https:\/\/|\/$/g, "")), ".");
        return;
      }
      var s = $("[data-empresa]"); s.replaceChildren.apply(s, lista.map(function (e) { return el("option", { value: e.slug }, e.nome); }));
      if (!lista.some(function (e) { return e.slug === empresa; })) empresa = lista[0].slug;
      s.value = empresa; $("[data-seletor]").hidden = lista.length < 2; $("[data-nome]").hidden = lista.length > 1;
      zerar(); return carregar();
    }).catch(problema);
  }
  $("[data-empresa]").addEventListener("change", function () { empresa = this.value; zerar(); carregar(); });

  function carregar(texto) {
    var n = ++vez; recado(texto || "Carregando…");
    return Promise.all([rpc("agenda", { p_empresa: empresa, p_de: mes + "-01", p_dias: diasDoMes(mes) }), rpc("paridade", { p_empresa: empresa }).catch(function () { return null; })]).then(function (x) {
      var r = x[0]; if (n !== vez) return;
      d = r; rep = null; fin = null; acessos = null; if (cli) { cli.lista = null; cli.achados = null; cli.dados = null; cli.erro = ""; } if (rel) { rel.dados = null; rel.desp = null; rel.perf = null; rel.erro = ""; } par = x[1] && x[1].ativo === true ? x[1] : null; if (!par && ["financeiro", "clientes", "relatorios"].indexOf(aba) >= 0) aba = "agenda"; if (!dona() && aba !== "repasse") aba = "agenda";
      $("[data-nome]").textContent = r.nome; $("[data-demo]").hidden = r.ambiente === "producao"; $("[data-suspensa]").hidden = r.status === "ativo";
      desenhar(); recado(texto);
    }).catch(function (e) { if (n === vez) problema(e); });
  }
  // Envia, mostra o erro no próprio formulário ou recarrega
  function enviar(f, nome, corpo, sucesso, depois) {
    var b = $("button[type=submit]", f), erro = $(".erro", f); b.disabled = true; erro.textContent = "";
    return rpc(nome, Object.assign({ p_empresa: empresa }, corpo)).then(function (r) {
      if (!r.ok && r.erro === "sobrepoe" && !corpo.p_sobrepor) {
        var quem = (r.conflitos || []).map(function (x) { return x.nome + " (" + hora(x.inicio) + " às " + hora(x.fim) + ")"; }).join(", ");
        if (window.confirm("Isso fica em cima de " + quem + ". Marcar mesmo assim como encaixe?")) { b.disabled = false; return enviar(f, nome, Object.assign({}, corpo, { p_sobrepor: true }), sucesso, depois); }
        erro.textContent = "Nada foi mudado: o horário cruza com " + quem + "."; return;
      }
      if (!r.ok) { erro.textContent = ERROS[r.erro] || "Não foi possível salvar."; return; }
      if (depois) depois();
      return carregar(sucesso);
    }).catch(function (e) { erro.textContent = e.status === 400 ? ERROS.dados_invalidos : "Não foi salvo."; if (e.status !== 400 || e.message === "acesso") problema(e); }).finally(function () { b.disabled = false; });
  }
  function form(aoEnviar, texto) {
    return el("form", { novalidate: true, onsubmit: function (e) { e.preventDefault(); aoEnviar(this, this.elements); } }, [].slice.call(arguments, 2), el("p", { class: "erro", role: "alert" }), el("button", { class: "botao", type: "submit" }, texto));
  }
  function campo(rotulo, nome, attrs, nota) { var id = "c" + (++serie); return el("div", { class: "campo" }, el("label", { for: id }, rotulo, nota && el("small", null, " " + nota)), el("input", Object.assign({ id: id, name: nome, type: "text", autocomplete: "off" }, attrs))); }
  function escolha(rotulo, nome, opcoes, valor, aoMudar) {
    var id = "c" + (++serie), s = el("select", { id: id, name: nome, onchange: aoMudar }, opcoes.map(function (o) { return el("option", { value: o[0] }, o[1]); }));
    if (valor != null) s.value = valor;
    return el("div", { class: "campo" }, el("label", { for: id }, rotulo), s);
  }
  // Vários serviços num horário: soma o tempo (que passa a ocupar a agenda) e o preço
  function duracaoTexto(m) { var h = Math.floor(m / 60), r = m % 60; return h ? h + "h" + (r ? String(r).padStart(2, "0") : "") : m + " min"; }
  function escolherServicos(marcados, prof) {
    var lista = d.servicos.filter(function (s) { return (s.ativo && s.duracao_min && (!prof || s.profissionais.indexOf(prof) >= 0)) || marcados.indexOf(s.codigo) >= 0; });
    var grupos = lista.map(function (s) { return s.categoria; }).filter(function (c, i, t) { return t.indexOf(c) === i; });
    var total = el("p", { class: "total-servicos", "aria-live": "polite" });
    var caixa = el("fieldset", { class: "opcoes servicos-escolha" }, el("legend", null, "Serviços"),
      el("div", { class: "lista-servicos" }, grupos.map(function (g) {
        return el("div", null, el("p", { class: "categoria" }, g || "Sem categoria"), lista.filter(function (s) { return s.categoria === g; }).map(function (s) {
          return el("label", null, el("input", { type: "checkbox", name: "servico", value: s.codigo, checked: marcados.indexOf(s.codigo) >= 0, onchange: somar }),
            el("span", null, s.nome, el("small", null, duracaoTexto(s.duracao_min || 0) + " · " + reais(s.preco))));
        }));
      })), total);
    function somar() {
      var cods = escolhidos(caixa), sel = d.servicos.filter(function (s) { return cods.indexOf(s.codigo) >= 0; });
      var min = sel.reduce(function (t, s) { return t + (s.duracao_min || 0); }, 0), valor = sel.reduce(function (t, s) { return t + (+s.preco || 0); }, 0);
      total.textContent = sel.length ? sel.length + (sel.length === 1 ? " serviço · " : " serviços · ") + duracaoTexto(min) + " · " + reais(valor) + (sel.some(function (s) { return s.preco == null; }) ? " + sob consulta" : "") : "Nenhum serviço escolhido.";
    }
    somar();
    return caixa;
  }
  function escolhidos(r) { return [].map.call(r.querySelectorAll("input[name=servico]:checked"), function (x) { return x.value; }); }
  function ativos() { return d.profissionais.filter(function (p) { return p.ativo; }).map(function (p) { return [p.codigo, p.nome]; }); }

  /* ---------- Telas ---------- */
  function desenhar() {
    var abas = [["agenda", "Agenda"]].concat(par && dona() ? [["clientes", "Clientes"], ["relatorios", "Relatórios"]] : [], [["repasse", "Repasse"]], dona() ? [["servicos", "Serviços"], ["expediente", "Expediente"], ["equipe", "Equipe"]].concat(par ? [["financeiro", "Financeiro"]] : []) : []), nav = $("[data-abas]");
    nav.hidden = abas.length < 2; nav.classList.toggle("muitas", abas.length > 4);
    nav.replaceChildren.apply(nav, abas.map(function (a) { return el("button", { type: "button", "aria-current": a[0] === aba ? "page" : null, onclick: function () { aba = a[0]; recado(); desenhar(); $("[aria-current]").focus(); } }, a[1]); }));
    tela.replaceChildren.apply(tela, [].concat(TELAS[aba]()).filter(Boolean));
  }
  function daVista(x) { return !filtro || x.profissional_codigo === filtro; }
  function marcadas(x) { return d.agendamentos.filter(function (g) { return g.status === "agendado" && daVista(g) && diaDe(g.inicio) === x; }).length; }
  function quantos(n) { return n === 1 ? "1 horário marcado" : n + " horários marcados"; }
  function verMes(k, alvo) {
    return function () {
      mes = k ? new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7) - 1 + k, 1)).toISOString().slice(0, 7) : hoje().slice(0, 7);
      dia = mes === hoje().slice(0, 7) ? hoje() : mes + "-01";
      carregar().then(function () { var b = $(alvo); if (b) b.focus(); });
    };
  }

  var TELAS = {
    repasse: function () { return par ? telaFinanceiro() : telaRepasse(); },
    financeiro: function () { return telaRegrasFinanceiras(); },
    clientes: function () { return telaClientes(); },
    relatorios: function () { return telaRelatorios(); },
    agenda: function () {
      var caixas = [], agora = hoje(), i, n, vazios = new Date(mes + "-01T12:00:00Z").getUTCDay(), total = marcadas(dia);
      for (i = 0; i < vazios; i++) caixas.push(el("span"));
      for (n = 1; n <= diasDoMes(mes); n++) (function (x, rotulo) {
        var q = marcadas(x);
        caixas.push(el("button", { type: "button", "data-dia": x, class: [q && "tem", x === agora && "hoje", x < agora && "passou"].filter(Boolean).join(" "), "aria-pressed": String(x === dia), "aria-label": nomeDia(x) + (q ? ", " + quantos(q) : ""),
          onclick: function () { dia = x; desenhar(); $("[data-dia='" + x + "']").focus({ preventScroll: true }); $("[data-lista]").scrollIntoView({ block: "nearest" }); } }, el("span", null, rotulo)));
      })(mes + "-" + String(n).padStart(2, "0"), String(n));
      var itens = d.agendamentos.filter(function (g) { return daVista(g) && diaDe(g.inicio) === dia; }).map(function (g) { return [g.inicio, cartao(g)]; })
        .concat(d.bloqueios.filter(function (b) { return daVista(b) && diaDe(b.inicio) <= dia && diaDe(new Date(b.fim) - 1) >= dia; }).map(function (b) { return [b.inicio, cartaoBloqueio(b)]; }))
        .sort(function (a, b) { return new Date(a[0]) - new Date(b[0]); });
      var emGrade = par && vista === "grade";
      return [
        par && el("div", { class: "vista", role: "group", "aria-label": "Ver o dia em" }, [["lista", "Lista"], ["grade", "Grade por profissional"]].map(function (v) {
          return el("button", { type: "button", class: "texto", "aria-pressed": String(vista === v[0]), "data-vista": v[0], onclick: function () { vista = v[0]; aberto = ""; try { localStorage.setItem(GUARDA + "-vista", vista); } catch (e) { /* só nesta visita */ } desenhar(); $("[data-vista=" + v[0] + "]").focus(); } }, v[1]);
        })),
        d.profissionais.length > 1 && el("div", { class: "filtro" }, escolha("Agenda de", "filtro", [["", "Toda a equipe"]].concat(d.profissionais.map(function (p) { return [p.codigo, p.nome]; })), filtro, function () { filtro = this.value; desenhar(); $("[name=filtro]").focus(); })),
        el("div", { class: "agenda" },
          el("section", { "aria-label": "Calendário" },
            el("div", { class: "mes" }, el("button", { type: "button", "data-m": "a", "aria-label": "Mês anterior", onclick: verMes(-1, "[data-m=a]") }, "‹"), el("h2", null, civil({ month: "long", year: "numeric" }, mes + "-01")), el("button", { type: "button", "data-m": "p", "aria-label": "Próximo mês", onclick: verMes(1, "[data-m=p]") }, "›")),
            el("div", { class: "cal semana", "aria-hidden": "true" }, ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map(function (s) { return el("span", null, s); })), el("div", { class: "cal" }, caixas),
            el("button", { type: "button", class: "texto", "data-hoje": true, onclick: verMes(0, "[data-hoje]") }, "Ir para hoje")),
          el("section", { "data-lista": true, "aria-live": "polite" }, el("h2", null, dia === agora ? "Hoje, " + nomeDia(dia).toLowerCase() : nomeDia(dia)), el("p", null, total ? quantos(total) + "." : "Nenhum horário marcado."), emGrade ? grade(dia) : itens.map(function (x) { return x[1]; }))),
        el("div", { class: "grupo" },
          el("details", { class: "novo", "data-marcar": true }, el("summary", null, "+ Marcar um horário"), novoHorario()),
          el("details", { class: "novo" }, el("summary", null, "+ Bloquear um período"), form(function (f, c) {
            enviar(f, "bloquear", { p_profissional: c.prof.value, p_inicio: c.de.value + "T" + c.das.value, p_fim: c.ate.value + "T" + c.as.value, p_motivo: c.motivo.value }, "Período bloqueado.");
          }, "Bloquear", el("p", null, "Para férias, folga, almoço ou compromisso. Ninguém agenda nesse período."), escolha("Profissional", "prof", ativos(), filtro || null),
            el("div", { class: "linha" }, campo("Do dia", "de", { type: "date", value: dia }), campo("Das", "das", { type: "time", value: "09:00" }), campo("Até o dia", "ate", { type: "date", value: dia }), campo("Às", "as", { type: "time", value: "10:00" })),
            campo("Motivo", "motivo", { maxlength: "120" }, "(opcional, só a equipe vê)"))))
      ];
    },
    servicos: function () {
      var grupos = d.servicos.map(function (s) { return s.categoria; }).filter(function (c, i, t) { return t.indexOf(c) === i; });
      return [el("p", null, "Aqui é a fonte oficial: o site mostra estes nomes, preços e durações."), el("details", { class: "novo" }, el("summary", null, "+ Novo serviço"), formServico(null))].concat(grupos.map(function (g) {
        return el("section", { class: "grupo" }, el("h2", null, g || "Sem categoria"), d.servicos.filter(function (s) { return s.categoria === g; }).map(function (s) {
          var fora = !s.ativo ? "Desligado" : !s.duracao_min ? "Sem duração: não aparece no site" : !s.profissionais.length ? "Sem profissional: não aparece no site" : "";
          return el("details", { class: fora ? "inativo" : null, "data-servico": s.codigo, ontoggle: function () { if (this.open && !$("form", this)) this.append(formServico(s)); } },
            el("summary", null, el("span", null, s.nome, el("small", null, fora || s.duracao_min + " min")), el("b", null, reais(s.preco))));
        }));
      }), par ? secaoComissoes() : null);
    },
    expediente: function () {
      if (!d.profissionais.length) return el("p", null, "Cadastre alguém na aba Equipe.");
      var p = d.profissionais.find(function (x) { return x.codigo === filtro; }) || d.profissionais[0];
      return [
        el("div", { class: "filtro" }, escolha("Profissional", "filtro", d.profissionais.map(function (x) { return [x.codigo, x.nome]; }), p.codigo, function () { filtro = this.value; desenhar(); $("[name=filtro]").focus(); })),
        form(function (f, c) {
          var turnos = [], ruim = "", x, n, i, z;
          for (x = 0; x < 7; x++) for (n = 0; n < 2; n++) {
            i = c[x + "-" + n + "-i"].value; z = c[x + "-" + n + "-f"].value;
            if (!i && !z) continue;
            if (!i || !z || z <= i) ruim = ruim || DIAS[x];
            turnos.push({ dia: x, inicio: i, fim: z });
          }
          if (ruim) { $(".erro", f).textContent = ruim + ": confira o início e o fim do turno."; return; }
          if (!turnos.length && !window.confirm("Sem nenhum turno, ninguém consegue agendar com " + p.nome + ". Salvar assim?")) return;
          enviar(f, "salvar_expediente", { p_profissional: p.codigo, p_turnos: turnos }, "Expediente de " + p.nome + " salvo.");
        }, "Salvar expediente", el("p", null, "Em branco = não atende. O segundo turno serve para quem faz pausa. Horários já marcados não mudam."),
          [1, 2, 3, 4, 5, 6, 0].map(function (x) {
            var t = p.expediente.filter(function (y) { return y.dia === x; });
            return el("div", { class: "turno" }, el("b", null, DIAS[x]), [0, 1].map(function (n) {
              return [["i", "inicio", "início"], ["f", "fim", "fim"]].map(function (k) { return el("input", { type: "time", name: x + "-" + n + "-" + k[0], value: t[n] ? t[n][k[1]] : null, "aria-label": DIAS[x] + ", " + (n + 1) + "º turno, " + k[2] }); });
            }));
          }))
      ];
    },
    equipe: function () {
      var r = d.regras;
      function formProf(p) {
        return form(function (f, c) {
          var cod = p ? p.codigo : codigo(c.nome.value);
          if (!p && d.profissionais.some(function (x) { return x.codigo === cod; })) { $(".erro", f).textContent = "Já existe alguém com esse nome."; return; }
          enviar(f, "salvar_profissional", { p_codigo: cod, p_nome: c.nome.value, p_ativo: c.ativo.checked }, p ? "Salvo." : "Cadastro feito. Agora defina o expediente e os serviços.");
        }, "Salvar", campo("Nome", "nome", { value: p ? p.nome : null, maxlength: "80" }), el("div", { class: "marcas" }, el("label", null, el("input", { type: "checkbox", name: "ativo", checked: !p || p.ativo }), "Atende e aparece no site")));
      }
      return [el("h2", null, "Equipe")].concat(
        d.profissionais.map(function (p) { return el("details", { class: p.ativo ? null : "inativo" }, el("summary", null, el("span", null, p.nome, !p.ativo && el("small", null, "Desligado"))), formProf(p)); }),
        el("details", { class: "novo" }, el("summary", null, "+ Nova pessoa"), formProf(null)),
        el("section", { class: "grupo" }, el("h2", null, "Regras do agendamento"), form(function (f, c) {
          enviar(f, "salvar_regras", { p_antecedencia: Math.round(c.ant.value * 60), p_janela: +c.jan.value, p_passo: +c.passo.value, p_intervalo: +c.int.value, p_max_futuros: +c.max.value }, "Regras salvas.");
        }, "Salvar regras", el("div", { class: "linha" },
          campo("Antecedência mínima", "ant", { type: "number", min: "0", step: "0.5", value: String(r.antecedencia_min / 60) }, "(horas)"), campo("Dá para marcar até", "jan", { type: "number", min: "1", max: "180", value: r.janela_dias }, "(dias à frente)"),
          escolha("Início a cada", "passo", [5, 10, 15, 20, 30, 60].map(function (n) { return [String(n), n + " min"]; }), String(r.passo_min)),
          campo("Intervalo entre clientes", "int", { type: "number", min: "0", max: "240", value: String(r.intervalo_min) }, "(min)"), campo("Horários futuros por telefone ou e-mail", "max", { type: "number", min: "1", max: "50", value: r.max_futuros })))),
        secaoAcessos());
    }
  };

  function cartao(g) {
    var fora = g.status === "cancelado", caixa, corpo = el("div", null, el("strong", null, g.nome), el("p", null, g.itens.map(function (i) { return i.nome; }).join(", ")),
      el("p", null, g.profissional + " · " + reais(g.valor) + (g.itens.some(function (i) { return i.preco == null; }) ? " + sob consulta" : "") + " · " + ORIGENS[g.origem]), g.email && el("p", null, g.email), fora && el("p", null, "Cancelado"),
      !fora && g.encaixe && el("p", { class: "selo encaixe" }, "Encaixe"));
    if (!fora) corpo.append(el("div", { class: "acoes" }, el("button", { type: "button", class: "texto", "aria-label": "Mudar os serviços de " + g.nome, onclick: function () {
      var aberto = $("form.mudar-servicos", caixa); if (aberto) return aberto.remove();
      var f = form(function (f) {
        var cods = escolhidos(f);
        if (!cods.length) { $(".erro", f).textContent = ERROS.servicos_invalidos; return; }
        enviar(f, "servicos", { p_id: g.id, p_servicos: cods }, "Serviços de " + g.nome + " atualizados.");
      }, "Salvar serviços", el("p", { class: "nota" }, "O horário continua começando às " + hora(g.inicio) + ". O fim acompanha o tempo dos serviços, e o site deixa de oferecer esse tempo."), escolherServicos(g.codigos || [], g.profissional_codigo));
      f.classList.add("mudar-servicos"); caixa.append(f); $("input", f).focus();
    } }, "Serviços")));
    if (!fora && new Date(g.inicio) <= Date.now() + 15 * 60e3) [selo(g), par && !g.situacao && atalhos(g, abrirRegistro), el("div", { class: "acoes" }, el("button", { type: "button", class: "texto", "aria-label": (g.situacao ? "Mudar o registro de " : "Registrar o atendimento de ") + g.nome, onclick: abrirRegistro }, g.situacao ? "Mudar registro" : par ? "Outro registro" : "Registrar atendimento")), maquininha(g, function () { if (caixa.isConnected) caixa.replaceWith(cartao(g)); })].filter(Boolean).forEach(function (n) { corpo.append(n); });
    if (!fora && new Date(g.fim) > Date.now()) corpo.append(el("div", { class: "acoes" },
      // Em demonstração nada leva a número de terceiro
      !g.telefone ? el("p", null, "Sem telefone") : d.ambiente === "producao" ? el("a", { class: "texto", href: "https://wa.me/55" + g.telefone, target: "_blank", rel: "noopener noreferrer", "aria-label": "Abrir conversa com " + g.nome + " no WhatsApp" }, "WhatsApp") : el("p", null, g.telefone),
      el("button", { type: "button", class: "texto", "aria-label": "Remarcar " + g.nome, onclick: function () {
        var aberto = $("form.remarcar", caixa); if (aberto) return aberto.remove();
        caixa.append(form(function (f, c) {
          enviar(f, "remarcar", { p_id: g.id, p_profissional: c.prof.value, p_inicio: c.dia.value + "T" + c.hora.value }, "Horário de " + g.nome + " remarcado.", function () { if (c.dia.value.slice(0, 7) === mes) dia = c.dia.value; });
        }, "Remarcar", el("div", { class: "linha" }, escolha("Profissional", "prof", ativos(), g.profissional_codigo), campo("Dia", "dia", { type: "date", value: diaDe(g.inicio) }), campo("Hora", "hora", { type: "time", value: hora(g.inicio) }))));
        caixa.lastChild.classList.add("remarcar"); $("form.remarcar select", caixa).focus();
      } }, "Remarcar"),
      el("button", { type: "button", class: "texto", "aria-label": "Cancelar horário de " + g.nome, onclick: function () {
        var b = this; if (!window.confirm("Cancelar o horário de " + g.nome + ", " + nomeDia(diaDe(g.inicio)) + ", às " + hora(g.inicio) + "?" + (g.email ? " O aviso sai por e-mail." : " Não há e-mail: avise " + (g.telefone ? "por telefone." : "a pessoa.")))) return;
        b.disabled = true; rpc("cancelar", { p_empresa: empresa, p_id: g.id }).then(function (r) { return carregar(r.ok ? "Horário de " + g.nome + " cancelado." : ERROS[r.erro]); }).catch(function (e) { b.disabled = false; problema(e); });
      } }, "Cancelar")));
    function abrirRegistro() {
      var aberto = $("form.registro", caixa); if (aberto) return aberto.remove();
      caixa.append(formAtendimento(g)); $("form.registro input", caixa).focus();
    }
    caixa = el("article", { class: "item" + (fora ? " cancelado" : "") }, el("time", { datetime: g.inicio }, hora(g.inicio), el("small", null, "até " + hora(g.fim))), corpo);
    return caixa;
  }
  /* ---------- Atendimento ---------- */
  function selo(g) {
    var t = g.situacao === "faltou" ? ["faltou", "Faltou"] : g.pagamento === "cortesia" ? ["pago", "Compareceu · Cortesia"] : g.pagamento ? ["pago", "Pago · " + pagouCom(g) + " · " + reais(g.valor_pago)]
      : g.situacao === "atendido" && g.origem === "importado" ? ["pago", "Compareceu · Importado"] : g.situacao === "atendido" ? ["pendente", "Compareceu · falta o pagamento"] : new Date(g.fim) < Date.now() ? ["pendente", "Sem registro"] : null;
    return t && el("p", { class: "selo " + t[0] }, t[1] + (g.atrasou ? " · Atrasou" : ""));
  }
  function pagouCom(x) { return FORMAS[x.pagamento] + (x.pagamento !== "credito" ? "" : x.parcelas > 1 ? " em " + x.parcelas + "x" : " à vista"); }
  // Um toque (PIVA-08, Fase 4): repete a última forma usada neste aparelho; sem ela, a do horário pago mais recente da tela. Cortesia nunca se repete sozinha.
  function ultimaForma() {
    // Guardada como "pix" ou, no crédito, "credito:3" (parcelas)
    var f = null; try { f = localStorage.getItem(GUARDA + "-forma-" + empresa); } catch (e) { /* usa a da tela */ }
    if (!f) d.agendamentos.forEach(function (g) { if (g.pagamento && g.pagamento !== "cortesia") f = g.pagamento + ":" + (g.parcelas || 1); });
    var p = String(f || "").split(":"), n = Math.round(+p[1]);
    return ["credito", "debito", "pix", "dinheiro"].indexOf(p[0]) >= 0 ? { forma: p[0], parcelas: p[0] === "credito" ? (n >= 1 && n <= 24 ? n : 1) : null } : null;
  }
  function lembrarForma(f, parcelas) { if (["credito", "debito", "pix", "dinheiro"].indexOf(f) < 0) return; try { localStorage.setItem(GUARDA + "-forma-" + empresa, f === "credito" ? f + ":" + (parcelas || 1) : f); } catch (e) { /* só não lembra */ } }
  // Só registra direto quando o valor é certo e a maquininha não está no meio; senão, abre o formulário
  function atalhos(g, abrir) {
    var ultima = ultimaForma(), forma = ultima && ultima.forma, cobrando = g.cobranca && ["criando", "enviada", "na_maquininha", "paga", "conferir"].indexOf(g.cobranca.estado) >= 0;
    var direto = forma && +g.valor > 0 && !cobrando && !g.itens.some(function (i) { return i.preco == null; }), nomeForma = forma && pagouCom({ pagamento: forma, parcelas: ultima.parcelas }), caixa;
    function gravar(corpo, texto) {
      [].forEach.call(caixa.querySelectorAll("button"), function (b) { b.disabled = true; });
      return rpc("atender", Object.assign({ p_empresa: empresa, p_id: g.id, p_atrasou: false, p_pagamento: null, p_valor: null }, corpo)).then(function (r) {
        if (r.ok && corpo.p_pagamento) lembrarForma(corpo.p_pagamento, corpo.p_parcelas);
        return carregar(r.ok ? texto + " Se errou, toque em Mudar registro." : ERROS[r.erro] || ERROS.falha);
      });
    }
    function solta(e) { [].forEach.call(caixa.querySelectorAll("button"), function (b) { b.disabled = false; }); problema(e); }
    function pagou() {
      if (!direto) return abrir();
      [].forEach.call(caixa.querySelectorAll("button"), function (b) { b.disabled = true; });
      // Extras já lançados neste horário entram no valor
      (par.itens.length ? rpc("extras", { p_empresa: empresa, p_id: g.id, p_itens: null }) : Promise.resolve({ ok: true, extras: [] })).then(function (r) {
        if (!r.ok) return carregar(ERROS[r.erro] || ERROS.falha);
        var v = Math.round((+g.valor + r.extras.reduce(function (t, x) { return t + x.preco * x.qtd; }, 0)) * 100) / 100;
        return gravar({ p_situacao: "atendido", p_pagamento: forma, p_valor: v, p_parcelas: ultima.parcelas }, g.nome + ": compareceu e pagou, " + nomeForma + ", " + reais(v) + ".");
      }).catch(solta);
    }
    caixa = el("div", { class: "atalhos", role: "group", "aria-label": "Registro rápido de " + g.nome },
      el("button", { type: "button", class: "botao", "data-pagou": direto ? forma : "abrir", onclick: pagou }, el("span", null, "Compareceu e pagou"), el("small", null, direto ? nomeForma + " · " + reais(g.valor) : "Escolher a forma")),
      el("button", { type: "button", class: "botao leve", "data-faltou": true, onclick: function () { gravar({ p_situacao: "faltou" }, g.nome + ": faltou.").catch(solta); } }, "Faltou"));
    return caixa;
  }
  function formAtendimento(g) {
    var inicial = g.situacao === "faltou" ? "faltou" : g.situacao === "atendido" && !g.pagamento ? "depois" : "pago";
    function grupo(nome, legenda, opcoes, valor, aoMudar) {
      return el("fieldset", { class: "opcoes" }, el("legend", null, legenda), el("div", { class: "marcas" }, opcoes.map(function (o) { return el("label", null, el("input", { type: "radio", name: nome, value: o[0], checked: o[0] === valor, onchange: aoMudar }), o[1]); })));
    }
    var ext = par ? caixaExtras(g) : null, tocado = false;
    // Extras primeiro: assim a composição do atendimento já nasce com eles
    function comExtras(f, seguir) {
      if (!ext || !ext.mudou || !ext.lido) return seguir();
      var b = $("button[type=submit]", f); b.disabled = true;
      rpc("extras", { p_empresa: empresa, p_id: g.id, p_itens: ext.lista() }).then(function (r) { b.disabled = false; if (!r.ok) { $(".erro", f).textContent = ERROS[r.erro] || ERROS.falha; return; } ext.mudou = false; seguir(); })
        .catch(function (e) { b.disabled = false; problema(e); });
    }
    var ultima = par && !g.pagamento ? ultimaForma() : null, parcelas = g.parcelas || (ultima && ultima.parcelas) || 1;
    var vezes = [["1", "À vista"]]; for (var i = 2; i <= Math.max(12, parcelas); i++) vezes.push([String(i), i + "x"]);
    var f = form(function (f, c) {
      var s = c.situacao.value, forma = (f.querySelector("input[name=forma]:checked") || {}).value, gratis = forma === "cortesia", valor = gratis ? 0 : dinheiro(c.valor.value);
      if (s === "pago" && !forma) { $(".erro", f).textContent = "Escolha como a pessoa pagou."; return; }
      if (s === "pago" && valor == null) { $(".erro", f).textContent = "Confira o valor. Exemplo: 90,00."; return; }
      (s === "pago" && gratis ? function (_, seguir) { seguir(); } : comExtras)(f, function () { enviar(f, "atender", { p_id: g.id, p_situacao: s === "faltou" ? "faltou" : "atendido", p_atrasou: s !== "faltou" && c.atrasou.checked, p_pagamento: s === "pago" ? forma : null, p_valor: s === "pago" ? valor : null, p_parcelas: s === "pago" && forma === "credito" ? +c.parcelas.value : null }, "Atendimento de " + g.nome + " registrado.", function () { if (s === "pago") lembrarForma(forma, forma === "credito" ? +c.parcelas.value : null); }); });
    }, "Salvar registro",
      grupo("situacao", "O que aconteceu", [["pago", "Compareceu e pagou"], ["depois", "Compareceu, paga depois"], ["faltou", "Faltou"]], inicial, mostrar),
      el("div", { class: "pagou" }, grupo("forma", "Pagou com", ["credito", "debito", "pix", "dinheiro"].concat(par || g.pagamento === "cortesia" ? ["cortesia"] : [], g.pagamento === "maquina" ? ["maquina"] : []).map(function (k) { return [k, FORMAS[k]]; }), g.pagamento || (ultima && ultima.forma), mostrar),
        el("div", { class: "parcelas" }, escolha("Parcelas", "parcelas", vezes, String(parcelas))),
        campo("Valor pago em reais", "valor", { inputmode: "decimal", value: Number(g.valor_pago != null && g.pagamento !== "cortesia" ? g.valor_pago : g.valor).toFixed(2).replace(".", ",") }),
        el("p", { class: "nota gratis" }, "Cortesia: valor zero. Conta como atendimento e não entra no repasse.")), ext,
      el("div", { class: "marcas atraso" }, el("label", null, el("input", { type: "checkbox", name: "atrasou", checked: g.atrasou }), "Chegou atrasado")));
    f.classList.add("registro");
    if (g.situacao) $("button[type=submit]", f).after(el("button", { type: "button", class: "texto", onclick: function () {
      enviar(f, "atender", { p_id: g.id, p_situacao: null, p_atrasou: false, p_pagamento: null, p_valor: null }, "Registro de " + g.nome + " apagado.");
    } }, "Apagar registro"));
    function mostrar() { var s = f.elements.situacao.value; $(".pagou", f).hidden = s !== "pago"; $(".atraso", f).hidden = s === "faltou"; $(".parcelas", f).hidden = !$("input[value=credito]", f).checked; var gratis = s === "pago" && ($("input[name=forma]:checked", f) || {}).value === "cortesia"; f.elements.valor.parentNode.hidden = gratis; $(".gratis", f).hidden = !gratis; if (ext) ext.hidden = s === "faltou" || gratis; }
    if (ext) {
      var somarValor = function () { if (!tocado) f.elements.valor.value = Number(+g.valor + ext.total()).toFixed(2).replace(".", ","); };
      f.elements.valor.addEventListener("input", function () { tocado = true; });
      ext.addEventListener("input", function () { ext.mudou = true; somarValor(); });
      ext.aoLer = function () { if (g.valor_pago == null) somarValor(); };
    }
    mostrar();
    return f;
  }

  /* ---------- Cobrança na maquininha ---------- */
  var RECUSAS = { insufficient_amount: "saldo ou limite insuficiente", amount_limit_exceeded: "passou do limite do cartão", bad_filled_card_data: "dados do cartão incorretos", card_disabled: "cartão bloqueado", required_call_for_authorize: "o banco pede que o cliente autorize",
    max_attempts_exceeded: "muitas tentativas", high_risk: "barrado por segurança", rejected_by_issuer: "o banco não aprovou", invalid_installments: "número de parcelas não aceito", processing_error: "falha na comunicação com o banco" };
  var AVISOS = { sem_resposta: "Sem resposta do Mercado Pago agora.", cancelando: "Pedido de cancelamento enviado. Aguarde a confirmação.", cancele_no_aparelho: "Não deu para cancelar por aqui. Cancele na própria maquininha." };
  function textoCobranca(c, g) {
    var v = reais(c.valor), det = c.detalhe;
    if (c.estado === "criando") return ["ruim", "Não deu para confirmar se a cobrança de " + v + " chegou à maquininha. Tente de novo: não cobra duas vezes."];
    if (c.estado === "enviada") return ["", "Enviando " + v + " para a maquininha…"];
    if (c.estado === "na_maquininha") return ["", det === "cancellation_requested" ? "Cancelando na maquininha…" : v + " na maquininha. O cliente já pode pagar."];
    if (c.estado === "paga") return c.registrou && g.pagamento ? ["", "Confirmado pela maquininha."] : ["ruim", "A maquininha recebeu " + v + " (" + pagouCom({ pagamento: c.forma, parcelas: c.parcelas }) + "), mas esse pagamento não entrou sozinho no registro. Confira o registro deste horário."];
    if (c.estado === "estornada") return ["ruim", "O pagamento de " + v + " foi estornado na maquininha. Confira o registro deste horário."];
    if (c.estado === "conferir") return ["ruim", det === "valor_diferente" ? "O valor pago na maquininha é diferente de " + v + ". Confira e registre à mão." : "Veja na maquininha se o pagamento de " + v + " passou. Se passou, registre à mão."];
    if (g.pagamento) return null; // não passou, mas já foi registrado à mão
    if (c.estado === "recusada") return ["ruim", "Pagamento recusado" + (RECUSAS[det] ? ": " + RECUSAS[det] : "") + ". Nada foi cobrado."];
    if (c.estado === "cancelada") return ["", "Cobrança cancelada. Nada foi cobrado."];
    if (c.estado === "expirada") return ["", "A cobrança venceu sem pagamento. Nada foi cobrado."];
    return ["ruim", det === "already_queued_order_for_terminal" ? "A maquininha está com outra cobrança. Termine ou cancele por lá e tente de novo." : det === "sem_resposta" ? "A cobrança não chegou à maquininha."
      : /^(sem_token|unauthorized|forbidden|40[13])/.test(det || "") ? "A ligação com o Mercado Pago precisa ser refeita. Avise o administrador." : "O Mercado Pago não aceitou a cobrança. Nada foi cobrado."];
  }
  // A caixa se atualiza sozinha enquanto a cobrança está aberta; o cartão inteiro só é refeito quando o pagamento entra
  function maquininha(g, refazer) {
    var c = g.cobranca, t = c && textoCobranca(c, g), aberta = c && ["criando", "enviada", "na_maquininha"].indexOf(c.estado) >= 0, aviso = el("p", { class: "nota" }), caixa, relogio;
    if (!t && !d.maquininha) return null;
    function receber(r) {
      if (!r.ok) { aviso.textContent = ERROS[r.erro] || ERROS.falha; return; }
      var antes = g.pagamento, estado = c && c.estado + c.detalhe; g.cobranca = r.cobranca; Object.assign(g, r.registro); rep = null;
      if (g.pagamento !== antes) { recado(g.nome + ": pago na maquininha, " + pagouCom(g).toLowerCase().replace("pix", "Pix") + "."); return refazer(); }
      if (r.cobranca.estado + r.cobranca.detalhe !== estado) { var nova = maquininha(g, refazer); if (!nova) return caixa.remove(); caixa.replaceWith(nova); caixa = nova; if (r.aviso && r.cobranca.estado !== "criando") nova.querySelector(".nota").textContent = AVISOS[r.aviso] || ""; return; }
      aviso.textContent = AVISOS[r.aviso] || "";
      vigiar();
    }
    function pedir(corpo, b) {
      if (b) b.disabled = true; clearTimeout(relogio);
      return funcao(corpo, "maquininha").then(receber).catch(function (e) { if (e.status === 401) return problema(e); aviso.textContent = "Sem conexão agora. A cobrança pode continuar na maquininha."; vigiar(); }).finally(function () { if (b) b.disabled = false; });
    }
    function vigiar() {
      clearTimeout(relogio); if (!aberta || c.estado === "criando") return;
      relogio = setTimeout(function () { if (!caixa.isConnected) return; if (document.hidden) return vigiar(); pedir({ acao: "consultar", cobranca: c.id }); }, 4000);
    }
    var botoes = [];
    if (aberta && c.estado === "criando") botoes.push(el("button", { type: "button", class: "texto", onclick: function () { pedir({ acao: "cobrar", id: g.id, valor: +c.valor }, this); } }, "Tentar de novo"));
    else if (aberta) botoes.push(c.detalhe !== "cancellation_requested" && el("button", { type: "button", class: "texto", "aria-label": "Cancelar a cobrança de " + g.nome, onclick: function () { pedir({ acao: "cancelar", cobranca: c.id }, this); } }, "Cancelar cobrança"));
    else if (d.maquininha && !g.pagamento && g.situacao !== "faltou" && !(c && (c.estado === "paga" || c.estado === "estornada"))) botoes.push(el("button", { type: "button", class: "botao leve", "aria-label": "Cobrar " + g.nome + " na maquininha", onclick: function () {
      var f = $("form.cobrar", caixa); if (f) return f.remove();
      if (c && c.estado === "conferir" && !window.confirm("O pagamento anterior pode ter passado. Confira na maquininha antes. Cobrar de novo mesmo assim?")) return;
      f = form(function (f, k) {
        var v = dinheiro(k.valor.value), b = $("button[type=submit]", f), erro = $(".erro", f);
        erro.textContent = v ? "" : "Confira o valor. Exemplo: 90,00."; if (!v) return;
        b.disabled = true;
        funcao({ acao: "cobrar", id: g.id, valor: v }, "maquininha").then(function (r) { if (!r.ok) erro.textContent = ERROS[r.erro] || ERROS.falha; else receber(r); })
          .catch(function (e) { if (e.status === 401) return problema(e); erro.textContent = "Sem conexão agora. Tente de novo: não cobra duas vezes."; }).finally(function () { b.disabled = false; });
      }, "Enviar para a maquininha", campo("Valor em reais", "valor", { inputmode: "decimal", value: Number(g.valor).toFixed(2).replace(".", ",") }), el("p", { class: "nota" }, "O cliente escolhe na maquininha: crédito, débito ou Pix. O registro entra sozinho."));
      f.classList.add("cobrar"); caixa.append(f); $("input", f).focus();
    } }, c ? "Cobrar de novo" : "Cobrar na maquininha"));
    if (!t && !botoes.length) return null;
    caixa = el("div", { class: "maquininha" + (t ? " com-estado" : "") + (t && t[0] ? " " + t[0] : "") }, t && el("p", { class: "estado", role: "status" }, t[1]), aviso, botoes.filter(Boolean).length ? el("div", { class: "acoes" }, botoes) : null);
    vigiar();
    return caixa;
  }

  /* ---------- Repasse ---------- */
  function numero(v) { return String(+v).replace(".", ","); }
  function valores(linhas) { return el("dl", { class: "valores" }, linhas.map(function (l) { return el("div", null, el("dt", null, l[0]), el("dd", null, l.length > 2 ? l[2] : reais(+l[1]))); })); }
  function buscar(nome, chamada, guardar) {
    if (buscando[nome]) return; buscando[nome] = true;
    var n = vez;
    chamada().then(function (r) {
      if (n !== vez) return;
      if (r && r.ok === false) return recado(ERROS[r.erro] || ERROS.falha);
      guardar(r); if (aba === nome) desenhar();
    }).catch(problema).finally(function () { buscando[nome] = false; });
  }
  function baixarPlanilha() {
    var linhas = [["Dia", "Hora", "Profissional", "Cliente", "Serviço", "Pagou com", "Parcelas", "Valor", "Atrasou"]].concat(rep.itens.map(function (i) {
      return [diaDe(i.inicio).split("-").reverse().join("/"), hora(i.inicio), i.profissional, i.cliente, i.servicos || "", FORMAS[i.pagamento], i.parcelas || "", numero(i.valor_pago), i.atrasou ? "sim" : ""];
    }));
    // Separador ";" e BOM: abre certo no Excel em português. Célula que começa com = + - @ vira texto.
    var csv = "\ufeff" + linhas.map(function (l) { return l.map(function (c) { c = String(c); if (/^[=+\-@]/.test(c)) c = "'" + c; return /[";\r\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(";"); }).join("\r\n");
    var a = el("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), download: "repasse-" + empresa + "-" + periodo.de + "-a-" + periodo.ate + ".csv" });
    document.body.append(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function telaRepasse() {
    var h = hoje();
    if (!periodo) periodo = { de: h.slice(0, 8) + "01", ate: h };
    if (!rep) { buscar("repasse", function () { return rpc("repasse", { p_empresa: empresa, p_de: periodo.de, p_ate: periodo.ate }); }, function (r) { rep = r; }); return el("p", null, "Carregando o repasse…"); }
    var todos = rep.profissionais, comPct = todos.some(function (p) { return p.repasse_pct != null; });
    function soma(k) { return todos.reduce(function (t, p) { return t + (+p[k] || 0); }, 0); }
    // "Máquina (sem detalhe)" só aparece se o período tiver registro antigo
    function porForma(v) { return Object.keys(FORMAS).filter(function (k) { return k !== "cortesia" && k !== "importado" && (k !== "maquina" || v(k)); }).map(function (k) { return [FORMAS[k], v(k)]; }); }
    function mes(n) { var x = new Date(Date.UTC(+h.slice(0, 4), +h.slice(5, 7) - 1 - n, 1)), ini = x.toISOString().slice(0, 10); return [ini, n ? new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).toISOString().slice(0, 10) : h]; }
    function ver(m) { periodo = { de: m[0], ate: m[1] }; rep = null; desenhar(); }
    return [
      form(function (f, c) { if (!c.de.value || !c.ate.value || c.ate.value < c.de.value) { $(".erro", f).textContent = "Confira as datas."; return; } ver([c.de.value, c.ate.value]); }, "Ver período",
        el("div", { class: "acoes" }, el("button", { type: "button", class: "texto", onclick: function () { ver(mes(0)); } }, "Este mês"), el("button", { type: "button", class: "texto", onclick: function () { ver(mes(1)); } }, "Mês passado")),
        el("div", { class: "linha" }, campo("De", "de", { type: "date", value: periodo.de }), campo("Até", "ate", { type: "date", value: periodo.ate }))),
      el("p", { class: "nota" }, "De " + nomeDia(periodo.de).toLowerCase() + " a " + nomeDia(periodo.ate).toLowerCase() + ". Entra só o que foi pago de fato: faltas e cancelamentos ficam de fora."),
      rep.sem_registro ? el("p", { class: "alerta" }, (rep.sem_registro === 1 ? "1 atendimento já passou" : rep.sem_registro + " atendimentos já passaram") + " sem pagamento registrado. Registre na Agenda para entrar na conta.") : null,
      dona() && todos.length > 1 ? el("section", { class: "grupo" }, el("h2", null, "Total da casa"), valores([["Recebido", soma("total")]].concat(porForma(soma),comPct ? [["Fica com os profissionais", soma("parte_profissional")], ["Fica com a casa", soma("parte_casa")]] : []))) : null
    ].concat(todos.map(function (p) {
        var pct = p.repasse_pct, meus = rep.itens.filter(function (i) { return i.profissional_codigo === p.codigo; });
        return el("section", { class: "grupo", "data-repasse": p.codigo }, el("h2", null, dona() ? p.nome : "Seu repasse"),
          valores([["Atendimentos pagos", 0, String(p.atendimentos)], ["Recebido", p.total]].concat(porForma(function (k) { return +p[k] || 0; }),pct != null ? [[(dona() ? "Fica com " + p.nome : "Fica com você") + " (" + numero(pct) + "%)", p.parte_profissional], ["Fica com a casa (" + numero(100 - pct) + "%)", p.parte_casa]] : [])),
          pct == null && el("p", { class: "nota" }, dona() ? "Defina a porcentagem para ver a divisão." : "A porcentagem ainda não foi definida."),
          dona() && el("details", { class: "novo" }, el("summary", null, pct == null ? "+ Definir a porcentagem" : "Mudar a porcentagem"), form(function (f, c) {
            var v = dinheiro(c.pct.value);
            if (v == null || v > 100) { $(".erro", f).textContent = "Use um número de 0 a 100."; return; }
            enviar(f, "salvar_repasse", { p_profissional: p.codigo, p_pct: v }, "Porcentagem de " + p.nome + " salva.");
          }, "Salvar", campo("Parte de " + p.nome, "pct", { inputmode: "decimal", maxlength: "6", value: pct != null ? numero(pct) : null }, "(em %; o resto fica com a casa)"))),
          meus.length ? el("details", null, el("summary", null, "Ver " + (meus.length === 1 ? "o atendimento" : "os " + meus.length + " atendimentos")), el("div", { class: "rolagem" }, el("table", { class: "tabela" },
            el("thead", null, el("tr", null, ["Dia", "Cliente", "Serviço", "Pagou com", "Valor"].map(function (t) { return el("th", { scope: "col" }, t); }))),
            el("tbody", null, meus.map(function (i) {
              return el("tr", null, el("td", null, formato({ day: "2-digit", month: "2-digit" }, i.inicio) + " " + hora(i.inicio)), el("td", null, i.cliente + (i.atrasou ? " (atrasou)" : "")), el("td", null, i.servicos || ""), el("td", null, pagouCom(i)), el("td", { class: "num" }, reais(+i.valor_pago)));
            }))))) : null);
      }), [rep.itens.length ? el("button", { type: "button", class: "botao leve", "data-planilha": true, onclick: baixarPlanilha }, "Baixar planilha") : null]);
  }

  /* ---------- Paridade (Fase 4 da Agenda): grade do dia, extras, financeiro ---------- */
  function hm(t) { var x = String(t).split(":"); return +x[0] * 60 + +x[1]; }
  function minutos(q) { return hm(hora(q)); }
  function lugar(n, linha, coluna) { n.style.gridRow = linha; if (coluna) n.style.gridColumn = String(coluna); return n; }
  // Mobile-first: rola de lado, com a coluna das horas presa. Tocar num horário abre o cartão dele embaixo.
  function grade(x) {
    var semana = new Date(x + "T12:00:00Z").getUTCDay();
    var ags = d.agendamentos.filter(function (g) { return g.status === "agendado" && diaDe(g.inicio) === x; });
    var blqs = d.bloqueios.filter(function (b) { return diaDe(b.inicio) <= x && diaDe(new Date(b.fim) - 1) >= x; });
    var profs = d.profissionais.filter(function (p) { return (!filtro || p.codigo === filtro) && (p.ativo || ags.some(function (g) { return g.profissional_codigo === p.codigo; })); });
    if (!profs.length) return el("p", null, "Ninguém da equipe neste dia.");
    var ini = 1440, fim = 0, P = 15;
    profs.forEach(function (p) { (p.expediente || []).filter(function (t) { return t.dia === semana; }).forEach(function (t) { ini = Math.min(ini, hm(t.inicio)); fim = Math.max(fim, hm(t.fim)); }); });
    ags.forEach(function (g) { ini = Math.min(ini, minutos(g.inicio)); fim = Math.max(fim, diaDe(g.fim) > x ? 1440 : minutos(g.fim)); });
    if (ini >= fim) { ini = 480; fim = 1200; }
    ini = Math.floor(ini / 60) * 60; fim = Math.min(1440, Math.ceil(fim / 60) * 60);
    function linhas(a, b) { var s0 = Math.max(a, ini), e = Math.min(Math.max(b, a + P), fim); return (2 + Math.floor((s0 - ini) / P)) + " / span " + Math.max(1, Math.ceil((e - s0) / P)); }
    var det = el("div", { class: "detalhe-grade", "data-detalhe": true, "aria-live": "polite" }), g0 = el("div", { class: "grade", "data-grade": true });
    g0.style.gridTemplateColumns = "3.25rem repeat(" + profs.length + ", minmax(8.75rem, 1fr))";
    g0.style.gridTemplateRows = "auto repeat(" + (fim - ini) / P + ", var(--pa-linha-grade, 1.8rem))";
    g0.append(lugar(el("span", { class: "canto" }), "1", 1));
    for (var h = ini; h < fim; h += 60) g0.append(lugar(el("span", { class: "hora" }, String(h / 60).padStart(2, "0") + ":00"), linhas(h, h + 60), 1));
    profs.forEach(function (p, i) {
      var col = i + 2;
      g0.append(lugar(el("b", { class: "cabeca", "data-coluna": p.codigo }, p.nome), "1", col));
      (p.expediente || []).filter(function (t) { return t.dia === semana; }).forEach(function (t) { g0.append(lugar(el("span", { class: "expediente-g", "aria-hidden": "true" }), linhas(hm(t.inicio), hm(t.fim)), col)); });
      blqs.filter(function (b) { return b.profissional_codigo === p.codigo; }).forEach(function (b) {
        var a = diaDe(b.inicio) < x ? 0 : minutos(b.inicio), z = diaDe(b.fim) > x ? 1440 : minutos(b.fim);
        g0.append(lugar(el("p", { class: "bloco bloqueio" }, "Bloqueado", b.motivo && el("small", null, b.motivo)), linhas(a, z), col));
      });
      ags.filter(function (g) { return g.profissional_codigo === p.codigo; }).forEach(function (g) {
        var t = g.situacao === "faltou" ? "faltou" : g.pagamento ? "pago" : (g.situacao === "atendido" || new Date(g.fim) < Date.now()) ? "pendente" : g.encaixe ? "encaixe" : "";
        g0.append(lugar(el("button", { type: "button", class: "bloco " + t, "data-horario": g.id, "aria-pressed": String(aberto === g.id), "aria-label": hora(g.inicio) + " às " + hora(g.fim) + ", " + g.nome + ", " + p.nome,
          onclick: function () {
            aberto = aberto === g.id ? "" : g.id;
            [].forEach.call(g0.querySelectorAll("[data-horario]"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.horario === aberto)); });
            det.replaceChildren(aberto ? cartao(g) : ""); if (aberto) det.scrollIntoView({ block: "nearest" });
          } }, el("time", null, hora(g.inicio)), el("span", null, g.nome), el("small", null, g.itens.map(function (i) { return i.nome; }).join(", "))), linhas(minutos(g.inicio), diaDe(g.fim) > x ? 1440 : minutos(g.fim)), col));
      });
    });
    var visto = ags.find(function (g) { return g.id === aberto; }); if (visto) det.append(cartao(visto));
    return [el("div", { class: "rolagem-grade" }, g0), det];
  }
  // Itens extras vendidos no atendimento (sem estoque). Lê os que já foram lançados antes de deixar mudar.
  function caixaExtras(g) {
    var itens = par.itens.filter(function (i) { return i.ativo; });
    if (!itens.length) return null;
    function qtd(i) { return +caixa.querySelector("[name='x-" + i.id + "']").value || 0; }
    var caixa = el("fieldset", { class: "opcoes extras", "data-extras": true }, el("legend", null, "Extras vendidos"), el("p", { class: "nota" }, "Carregando os extras…"),
      el("div", { class: "lista-extras" }, itens.map(function (i) {
        return el("label", null, el("span", null, i.nome, el("small", null, reais(i.preco))), el("input", { type: "number", min: "0", max: "99", step: "1", inputmode: "numeric", name: "x-" + i.id, value: "0", disabled: true, "aria-label": "Quantidade de " + i.nome }));
      })));
    caixa.mudou = false; caixa.lido = false;
    caixa.lista = function () { return itens.map(function (i) { return { item_id: i.id, qtd: Math.min(99, Math.max(0, Math.round(qtd(i)))) }; }).filter(function (x) { return x.qtd > 0; }); };
    caixa.total = function () { return itens.reduce(function (t, i) { return t + i.preco * qtd(i); }, 0); };
    rpc("extras", { p_empresa: empresa, p_id: g.id, p_itens: null }).then(function (r) {
      var nota = $(".nota", caixa);
      if (!r || !r.ok) { nota.textContent = ERROS[r && r.erro] || "Não deu para carregar os extras."; return; }
      r.extras.forEach(function (x) { var c = caixa.querySelector("[name='x-" + x.item_id + "']"); if (c) c.value = String(x.qtd); });
      caixa.lido = true; nota.textContent = "Entram no valor do atendimento. Sem controle de estoque.";
      [].forEach.call(caixa.querySelectorAll("input"), function (c) { c.disabled = false; }); if (caixa.aoLer) caixa.aoLer();
    }).catch(function () { $(".nota", caixa).textContent = "Não deu para carregar os extras."; });
    return caixa;
  }
  function planilha(linhas, nome) {
    var csv = "\ufeff" + linhas.map(function (l) { return l.map(function (c) { c = String(c == null ? "" : c); if (/^[=+\-@]/.test(c)) c = "'" + c; return /[";\r\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(";"); }).join("\r\n");
    var a = el("a", { href: URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), download: nome });
    document.body.append(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  // Repasse com a composição congelada na conclusão: taxas, extras, descontos, comissão, vales e adiantamentos
  function telaFinanceiro() {
    var h = hoje();
    if (!periodo) periodo = { de: h.slice(0, 8) + "01", ate: h };
    if (!fin) { buscar("repasse", function () { return rpc("financeiro", { p_empresa: empresa, p_de: periodo.de, p_ate: periodo.ate }); }, function (r) { fin = r; }); return el("p", null, "Carregando o repasse…"); }
    var todos = fin.profissionais;
    function soma(k) { return todos.reduce(function (t, p) { return t + (+p[k] || 0); }, 0); }
    function mes(n) { var x = new Date(Date.UTC(+h.slice(0, 4), +h.slice(5, 7) - 1 - n, 1)), ini = x.toISOString().slice(0, 10); return [ini, n ? new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).toISOString().slice(0, 10) : h]; }
    function ver(m) { periodo = { de: m[0], ate: m[1] }; fin = null; desenhar(); }
    function sinal(v) { return +v ? -v : 0; }
    return [
      form(function (f, c) { if (!c.de.value || !c.ate.value || c.ate.value < c.de.value) { $(".erro", f).textContent = "Confira as datas."; return; } ver([c.de.value, c.ate.value]); }, "Ver período",
        el("div", { class: "acoes" }, el("button", { type: "button", class: "texto", onclick: function () { ver(mes(0)); } }, "Este mês"), el("button", { type: "button", class: "texto", onclick: function () { ver(mes(1)); } }, "Mês passado")),
        el("div", { class: "linha" }, campo("De", "de", { type: "date", value: periodo.de }), campo("Até", "ate", { type: "date", value: periodo.ate }))),
      el("p", { class: "nota" }, "De " + nomeDia(periodo.de).toLowerCase() + " a " + nomeDia(periodo.ate).toLowerCase() + ". Entra só o que foi pago de fato. A conta de cada atendimento usa as regras do dia em que ele foi concluído."),
      dona() && todos.length > 1 ? el("section", { class: "grupo", "data-casa-total": true }, el("h2", null, "Total da casa"), valores([["Recebido", soma("bruto")], ["Taxas das formas de pagamento", sinal(soma("taxas"))], ["Comissões", sinal(soma("devido"))], ["Fica com a casa", soma("liquido") - soma("devido")]])) : null
    ].concat(todos.map(function (p) {
      var meus = fin.itens.filter(function (i) { return i.profissional_codigo === p.codigo; }), vales = fin.vales.filter(function (v) { return v.profissional_codigo === p.codigo; });
      return el("section", { class: "grupo", "data-financeiro": p.codigo }, el("h2", null, dona() ? p.nome : "Seu repasse"),
        valores([["Atendimentos pagos", 0, String(p.atendimentos)], ["Recebido", p.bruto], ["Taxas das formas de pagamento", sinal(p.taxas)], ["Recebido menos taxas", p.liquido], ["Extras vendidos", p.extras], ["Descontos dados", p.descontos], ["Comissão", p.devido]]
          .concat(p.sem_composicao ? [["Pagos antes do financeiro ligado (" + p.sem_composicao + ")", p.sem_composicao_total], ["Comissão deles, pela % atual", 0, p.sem_composicao_devido == null ? "sem %" : reais(+p.sem_composicao_devido)]] : [])
          .concat([["Vales", sinal(p.vales)], ["Adiantamentos", sinal(p.adiantamentos)], [dona() ? "A receber" : "Você tem a receber", p.a_receber]])),
        vales.length ? el("ul", { class: "vales" }, vales.map(function (v) {
          return el("li", null, el("span", null, (v.tipo === "vale" ? "Vale" : "Adiantamento") + " · " + civil({ day: "2-digit", month: "2-digit" }, v.dia) + " · " + reais(+v.valor) + (v.obs ? " · " + v.obs : "")),
            dona() && el("button", { type: "button", class: "texto", "aria-label": "Cancelar " + (v.tipo === "vale" ? "vale" : "adiantamento") + " de " + reais(+v.valor), onclick: function () {
              var b = this; if (!window.confirm("Cancelar este lançamento de " + reais(+v.valor) + "?")) return;
              b.disabled = true; rpc("vale_cancelar", { p_empresa: empresa, p_id: v.id }).then(function (r) { return carregar(r.ok ? "Lançamento cancelado." : ERROS[r.erro]); }).catch(function (e) { b.disabled = false; problema(e); });
            } }, "Cancelar"));
        })) : null,
        dona() && el("details", { class: "novo" }, el("summary", null, "+ Lançar vale ou adiantamento"), form(function (f, c) {
          var v = dinheiro(c.valor.value);
          if (!v) { $(".erro", f).textContent = "Confira o valor. Exemplo: 50,00."; return; }
          if (!c.dia.value) { $(".erro", f).textContent = "Escolha o dia."; return; }
          enviar(f, "vale", { p_profissional: p.codigo, p_tipo: c.tipo.value, p_valor: v, p_dia: c.dia.value, p_obs: c.obs.value }, "Lançado para " + p.nome + ".");
        }, "Lançar", el("div", { class: "linha" }, escolha("Tipo", "tipo", [["vale", "Vale"], ["adiantamento", "Adiantamento"]], "vale"), campo("Valor em reais", "valor", { inputmode: "decimal" }), campo("Dia", "dia", { type: "date", value: h })),
          campo("Observação", "obs", { maxlength: "120" }, "(opcional)"))),
        meus.length ? el("details", null, el("summary", null, "Ver " + (meus.length === 1 ? "o atendimento" : "os " + meus.length + " atendimentos")), el("div", { class: "rolagem" }, el("table", { class: "tabela" },
          el("thead", null, el("tr", null, ["Dia", "Cliente", "Serviços", "Extras", "Desconto", "Pagou com", "Taxa", "Comissão"].map(function (t) { return el("th", { scope: "col" }, t); }))),
          el("tbody", null, meus.map(function (i) {
            return el("tr", null, el("td", null, formato({ day: "2-digit", month: "2-digit" }, i.inicio) + " " + hora(i.inicio)), el("td", null, i.cliente), el("td", { class: "num" }, reais(+i.valor_servicos)), el("td", { class: "num" }, reais(+i.valor_extras)),
              el("td", { class: "num" }, reais(+i.desconto)), el("td", null, i.forma ? pagouCom({ pagamento: i.forma, parcelas: i.parcelas }) : "Falta pagar"), el("td", { class: "num" }, reais(+i.taxa_valor)),
              el("td", { class: "num" }, i.valor_devido == null ? "sem %" : reais(+i.valor_devido) + " (" + numero(+i.pct) + "%)"));
          }))))) : null);
    }), [fin.itens.length ? el("button", { type: "button", class: "botao leve", "data-planilha": true, onclick: function () {
      planilha([["Dia", "Hora", "Profissional", "Cliente", "Serviços", "Extras", "Desconto", "Pagou com", "Parcelas", "Valor pago", "Taxa (%)", "Taxa", "Base", "Comissão (%)", "Comissão", "Fica com a casa"]].concat(fin.itens.map(function (i) {
        return [diaDe(i.inicio).split("-").reverse().join("/"), hora(i.inicio), i.profissional_codigo, i.cliente, numero(i.valor_servicos), numero(i.valor_extras), numero(i.desconto), i.forma ? FORMAS[i.forma] : "", i.parcelas || "", numero(i.valor_pago),
          numero(i.taxa_pct), numero(i.taxa_valor), i.base === "liquido" ? "líquido" : "bruto", i.pct == null ? "" : numero(i.pct), i.valor_devido == null ? "" : numero(i.valor_devido), i.valor_casa == null ? "" : numero(i.valor_casa)];
      })), "repasse-" + empresa + "-" + periodo.de + "-a-" + periodo.ate + ".csv");
    } }, "Baixar planilha") : null]);
  }
  // Dona: base do repasse, taxas e itens extras. Nada disso muda atendimento já concluído.
  function telaRegrasFinanceiras() {
    if (!par) return el("p", null, ERROS.nao_disponivel);
    function taxa(forma, n) { var t = par.taxas.find(function (x) { return x.forma === forma && +x.parcelas === n; }); return t ? numero(t.pct) : ""; }
    var campos = [["credito", 1, "Crédito à vista"], ["credito", 0, "Crédito parcelado"], ["debito", 0, "Débito"], ["pix", 0, "Pix"], ["dinheiro", 0, "Dinheiro"]], vezes = [];
    for (var n = 2; n <= 12; n++) vezes.push(["credito", n, "Crédito " + n + "x"]);
    function caixaTaxa(t) { return campo(t[2], "t-" + t[0] + "-" + t[1], { inputmode: "decimal", maxlength: "6", value: taxa(t[0], t[1]) }, "(%)"); }
    function formItem(i) {
      return form(function (f, c) {
        var v = dinheiro(c.preco.value);
        if (!c.nome.value.trim()) { $(".erro", f).textContent = ERROS.nome; return; }
        if (v == null) { $(".erro", f).textContent = "Confira o preço. Exemplo: 25,00."; return; }
        enviar(f, "salvar_item", { p_id: i ? i.id : null, p_nome: c.nome.value.trim(), p_preco: v, p_ativo: c.ativo.checked }, i ? "Item salvo." : "Item cadastrado.");
      }, "Salvar", el("div", { class: "linha" }, campo("Nome", "nome", { value: i ? i.nome : null, maxlength: "60" }), campo("Preço em reais", "preco", { inputmode: "decimal", value: i ? Number(i.preco).toFixed(2).replace(".", ",") : null })),
        el("div", { class: "marcas" }, el("label", null, el("input", { type: "checkbox", name: "ativo", checked: !i || i.ativo }), "Aparece no registro do atendimento")));
    }
    return [
      el("p", { class: "nota" }, "As regras valem para os atendimentos concluídos daqui em diante. O que já foi concluído guarda as regras do dia e não muda."),
      el("section", { class: "grupo", "data-regras-financeiras": true }, el("h2", null, "Repasse e taxas"), form(function (f, c) {
        var taxas = [], ruim = "";
        campos.concat(vezes).forEach(function (t) { var x = c["t-" + t[0] + "-" + t[1]].value.trim(), v = x === "" ? null : dinheiro(x); if (x !== "" && (v == null || v > 100)) ruim = ruim || t[2]; if (v != null) taxas.push({ forma: t[0], parcelas: t[1], pct: v }); });
        if (ruim) { $(".erro", f).textContent = ruim + ": use um número de 0 a 100."; return; }
        enviar(f, "salvar_paridade", { p: { base_repasse: (f.querySelector("input[name=base]:checked") || {}).value || "bruto", taxas: taxas } }, "Regras salvas. Valem para os próximos atendimentos concluídos.");
      }, "Salvar regras",
        el("fieldset", { class: "opcoes" }, el("legend", null, "A comissão é calculada sobre"), el("div", { class: "marcas" }, [["bruto", "O valor pago (bruto)"], ["liquido", "O valor pago menos a taxa (líquido)"]].map(function (o) {
          return el("label", null, el("input", { type: "radio", name: "base", value: o[0], checked: par.base_repasse === o[0] }), o[1]);
        }))),
        el("p", { class: "nota" }, "Taxa de cada forma de pagamento, em %. Em branco = sem taxa."), el("div", { class: "linha" }, campos.map(caixaTaxa)),
        el("details", null, el("summary", null, "Taxa diferente por número de parcelas"), el("p", { class: "nota" }, "Em branco = vale a do crédito parcelado."), el("div", { class: "linha" }, vezes.map(caixaTaxa))))),
      el("section", { class: "grupo", "data-itens": true }, el("h2", null, "Itens extras"), el("p", { class: "nota" }, "Produtos vendidos junto com o atendimento, como pomada ou bebida. Sem controle de estoque."),
        par.itens.map(function (i) { return el("details", { class: i.ativo ? null : "inativo" }, el("summary", null, el("span", null, i.nome, !i.ativo && el("small", null, "Desligado")), el("b", null, reais(+i.preco))), formItem(i)); }),
        el("details", { class: "novo" }, el("summary", null, "+ Novo item"), formItem(null)))
    ];
  }
  function secaoComissoes() {
    return el("section", { class: "grupo", "data-comissoes": true }, el("h2", null, "Comissão e intervalo por serviço"), form(function (f, c) {
      var lista = [], ruim = "";
      par.servicos.forEach(function (s) {
        var cp = c["cp-" + s.codigo].value.trim(), it = c["it-" + s.codigo].value.trim(), v = cp === "" ? null : dinheiro(cp);
        if ((cp !== "" && (v == null || v > 100)) || (it !== "" && !(/^\d{1,3}$/.test(it) && +it <= 240))) ruim = ruim || s.nome;
        lista.push({ codigo: s.codigo, comissao_pct: v, intervalo_min: it === "" ? null : +it });
      });
      if (ruim) { $(".erro", f).textContent = ruim + ": comissão de 0 a 100 e intervalo de 0 a 240 minutos."; return; }
      enviar(f, "salvar_paridade", { p: { servicos: lista } }, "Comissões e intervalos salvos.");
    }, "Salvar comissões e intervalos",
      el("p", { class: "nota" }, "Comissão em branco = vale a porcentagem do profissional. Intervalo em branco = vale o da empresa (" + par.intervalo_empresa + " min). A comissão vale para atendimentos concluídos daqui em diante; o intervalo, para horários marcados daqui em diante."),
      el("div", { class: "rolagem" }, el("table", { class: "tabela" }, el("thead", null, el("tr", null, ["Serviço", "Comissão (%)", "Intervalo depois (min)"].map(function (t) { return el("th", { scope: "col" }, t); }))),
        el("tbody", null, par.servicos.map(function (s) {
          return el("tr", null, el("td", null, s.nome), el("td", null, el("input", { type: "text", inputmode: "decimal", maxlength: "6", name: "cp-" + s.codigo, value: s.comissao_pct == null ? null : numero(s.comissao_pct), "aria-label": "Comissão de " + s.nome })),
            el("td", null, el("input", { type: "text", inputmode: "numeric", maxlength: "3", name: "it-" + s.codigo, value: s.intervalo_min == null ? null : String(s.intervalo_min), "aria-label": "Intervalo depois de " + s.nome })));
        }))))));
  }

  /* ---------- Acessos ao painel ---------- */
  function caixaLink(link, trocar) {
    var campoLink = el("input", { type: "text", readonly: true, value: link, "aria-label": "Link de acesso", onfocus: function () { this.select(); } });
    return el("div", { class: "link-convite" },
      el("p", null, (trocar ? "Com este link a pessoa cria uma senha nova. " : "Com este link a pessoa cria a senha dela e já entra. ") + "Mande só para ela: vale por 1 hora e funciona uma vez."), campoLink,
      el("div", { class: "acoes" },
        el("button", { type: "button", class: "botao", onclick: function () {
          var b = this; (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { b.textContent = "Link copiado"; }, function () { campoLink.focus(); b.textContent = "Copie com Ctrl+C"; });
        } }, "Copiar link"),
        el("a", { class: "botao leve", href: "https://wa.me/?text=" + encodeURIComponent("Seu acesso ao painel" + (d ? " de " + d.nome : "") + " (vale por 1 hora): " + link), target: "_blank", rel: "noopener noreferrer" }, "Mandar pelo WhatsApp")));
  }
  function secaoAcessos() {
    var titulo = el("h2", null, "Acessos ao painel");
    if (!acessos) { buscar("acessos", function () { return rpc("acessos", { p_empresa: empresa }); }, function (r) {
      // Troca só esta parte: redesenhar a tela apagaria o que já foi digitado nas regras
      acessos = r; var espera = $("[data-espera]"); if (espera) espera.replaceWith(secaoAcessos());
    }); return el("section", { class: "grupo", "data-espera": true }, titulo, el("p", null, "Carregando…")); }
    var opcoes = [["", "Administrador: vê e muda tudo"]].concat(d.profissionais.map(function (p) { return [p.codigo, "Profissional: " + p.nome + " (só a agenda dele)"]; }));
    return el("section", { class: "grupo", "data-acessos": true }, titulo,
      el("p", null, "Cada pessoa entra com o próprio e-mail e senha. O profissional vê só a própria agenda e o próprio repasse."),
      novoLink && el("div", { class: "alerta ok" }, el("strong", null, novoLink.enviado ? "Convite enviado para " + novoLink.email + "." : "Acesso criado para " + novoLink.email + "."), novoLink.enviado && el("p", null, "Se o e-mail não chegar, use o link abaixo."), caixaLink(novoLink.link, false)),
      acessos.map(function (a) {
        var quando = a.eu ? "você" : !a.senha_criada ? "ainda não criou a senha" : a.ultimo_acesso ? "último acesso em " + formato({ day: "2-digit", month: "2-digit", year: "numeric" }, a.ultimo_acesso) : "senha criada";
        var caixa = el("details", { "data-acesso": a.email }, el("summary", null, el("span", null, a.email, el("small", null, (a.papel === "dona" ? "Administrador" : "Profissional: " + a.profissional) + " · " + quando))));
        if (a.eu) caixa.append(el("p", { class: "nota" }, "Este é o seu acesso. Outro administrador pode mudá-lo."));
        else caixa.append(
          form(function (f, c) { enviar(f, "vincular", { p_email: a.email, p_profissional: c.papel.value || null }, "Acesso de " + a.email + " salvo."); }, "Salvar acesso", escolha("Acesso", "papel", opcoes, a.profissional_codigo || "")),
          el("div", { class: "acoes" },
            el("button", { type: "button", class: "texto", onclick: function () {
              var b = this; b.disabled = true;
              funcao({ acao: "link", usuario: a.usuario }).then(function (r) {
                if (!r.ok) return recado(ERROS[r.erro] || ERROS.falha);
                var x = $(".link-convite", caixa); if (x) x.remove(); caixa.append(caixaLink(r.link, a.senha_criada)); recado(r.enviado ? "Convite enviado de novo por e-mail. O link também está aqui." : "Link gerado.");
              }).catch(problema).finally(function () { b.disabled = false; });
            } }, a.senha_criada ? "Gerar link para trocar a senha" : "Gerar novo link de convite"),
            el("button", { type: "button", class: "texto perigo", onclick: function () {
              var b = this; if (!window.confirm("Excluir o acesso de " + a.email + "? A pessoa não entra mais no painel desta empresa.")) return;
              b.disabled = true;
              funcao({ acao: "excluir", usuario: a.usuario }).then(function (r) {
                if (!r.ok) { b.disabled = false; return recado(ERROS[r.erro] || ERROS.falha); }
                novoLink = null; acessos = null; desenhar(); recado("Acesso de " + a.email + " excluído.");
              }).catch(function (e) { b.disabled = false; problema(e); });
            } }, "Excluir acesso")));
        return caixa;
      }),
      el("details", { class: "novo" }, el("summary", null, "+ Novo acesso"), form(function (f, c) {
        var b = $("button[type=submit]", f), erro = $(".erro", f), email = c.email.value.trim().toLowerCase();
        if (!/^[^@\s<>",;]+@[^@\s<>",;]+\.[a-z]{2,}$/.test(email)) { erro.textContent = ERROS.email; return; }
        b.disabled = true; erro.textContent = "";
        funcao({ acao: "convidar", email: email, profissional: c.papel.value || null }).then(function (r) {
          if (!r.ok) { erro.textContent = ERROS[r.erro] || ERROS.falha; return; }
          novoLink = r.link ? { email: email, link: r.link, enviado: r.enviado === true } : null; acessos = null; desenhar();
          recado(r.link ? (r.enviado ? "Convite enviado por e-mail." : "Acesso criado. Mande o link para a pessoa.") : "Acesso dado a " + email + ". Essa pessoa já tem login e entra com a senha dela." + (r.enviado ? " Avisamos por e-mail." : ""));
        }).catch(problema).finally(function () { b.disabled = false; });
      }, "Criar acesso", campo("E-mail da pessoa", "email", { type: "email", autocomplete: "off", maxlength: "254" }), escolha("Acesso", "papel", opcoes, ""))));
  }
  function cartaoBloqueio(b) {
    var varios = diaDe(b.inicio) !== diaDe(new Date(b.fim) - 1), curto = function (q) { return formato({ day: "2-digit", month: "2-digit" }, q) + " " + hora(q); };
    return el("article", { class: "item bloqueio" }, el("time", null, varios ? "Vários" : hora(b.inicio), el("small", null, varios ? "dias" : "até " + hora(b.fim))), el("div", null, el("strong", null, "Bloqueado · " + b.profissional), varios && el("p", null, "De " + curto(b.inicio) + " até " + curto(b.fim)), b.motivo && el("p", null, b.motivo),
      el("button", { type: "button", class: "texto", onclick: function () { var x = this; x.disabled = true; rpc("desbloquear", { p_empresa: empresa, p_id: b.id }).then(function () { return carregar("Período liberado."); }).catch(function (e) { x.disabled = false; problema(e); }); } }, "Liberar")));
  }
  /* ---------- Clientes: cadastro, retornos e sumidos ---------- */
  function telaClientes() {
    if (!cli) cli = { tela: "todos", servicos: [], filtroAberto: true, diasRetornos: 30, diasSumidos: 30, min: 1, busca: "", lista: null, erro: "", texto: "", achados: null, ficha: "", dados: null };
    var retornos = cli.tela === "retornos", kDias = retornos ? "diasRetornos" : "diasSumidos", caixa = el("div", { class: "clientes", "data-clientes": cli.tela });
    // Outro filtro: busca de novo e devolve o foco ao campo
    function mudar(k, v, foco) { cli[k] = v; cli.lista = null; cli.erro = ""; desenhar(); var n = $(foco); if (n) n.focus({ preventScroll: true }); }
    function numeroDe(campo, k, max) { var v = Math.round(+campo.value); if (!(v >= 1 && v <= max)) { campo.value = cli[k]; return; } if (v !== cli[k]) mudar(k, v, "[name=" + campo.name + "]"); }
    caixa.append(el("div", { class: "vista", role: "group", "aria-label": "Ver clientes" }, [["todos", "Todos"], ["retornos", "Retornos"], ["sumidos", "Sumidos"], ["aniversarios", "Aniversários"], ["importar", "Importar"]].map(function (v) {
      return el("button", { type: "button", class: "texto", "data-ver": v[0], "aria-pressed": String(cli.tela === v[0]), onclick: function () { if (cli.tela !== v[0] || cli.ficha) { cli.busca = ""; cli.ficha = ""; cli.dados = null; mudar("tela", v[0], "[data-ver=" + v[0] + "]"); } } }, v[1]);
    })));
    if (cli.tela === "todos") { caixa.append.apply(caixa, cli.ficha ? telaFicha() : telaCadastro()); return [caixa]; }
    if (cli.tela === "importar") { caixa.append.apply(caixa, telaImportar().flat().filter(Boolean)); return [caixa]; }
    if (cli.tela === "aniversarios") { caixa.append.apply(caixa, telaAniversarios(mudar).flat().filter(Boolean)); return [caixa]; }
    var falta = retornos && !cli.servicos.length;
    if (!falta && !cli.lista && !cli.erro) buscarClientes();
    var dias = campo(retornos ? "Depois de quantos dias" : "Último atendimento há", "dias", { type: "number", inputmode: "numeric", min: "1", max: "3650", value: String(cli[kDias]), onchange: function () { numeroDe(this, kDias, 3650); } }, retornos ? null : "(dias ou mais)");
    caixa.append(
      el("p", { class: "nota" }, retornos ? "Quem já fez o serviço e está na hora de voltar. Quem já tem esse serviço marcado não aparece." : "Quem não vem há um tempo, contando qualquer serviço."));
    if (retornos) caixa.append(filtroServicos(mudar));
    caixa.append(el("div", { class: "linha" }, dias, !retornos && campo("Pelo menos", "min", { type: "number", inputmode: "numeric", min: "1", max: "9999", value: String(cli.min), onchange: function () { numeroDe(this, "min", 9999); } }, "(atendimentos)")));
    if (falta) caixa.append(el("p", { class: "vazio" }, "Escolha um ou mais serviços para ver quem está na hora de voltar."));
    else if (cli.erro) caixa.append(el("p", { class: "alerta" }, cli.erro), el("button", { type: "button", class: "texto", onclick: function () { cli.erro = ""; desenhar(); } }, "Tentar de novo"));
    else if (!cli.lista) caixa.append(el("p", { role: "status" }, "Procurando clientes…"));
    else if (!cli.lista.length) caixa.append(el("p", { class: "vazio" }, "Ninguém com esses filtros."), el("p", { class: "nota" }, "Só entra quem teve o atendimento registrado na Agenda como “compareceu”."));
    else caixa.append.apply(caixa, listaClientes());
    return [caixa];
  }
  function nomesServicos(cods) { return d.servicos.filter(function (s) { return cods.indexOf(s.codigo) >= 0; }).map(function (s) { return s.nome; }).join(", "); }
  // Vários serviços contam como um grupo só
  function filtroServicos(mudar) {
    // O aviso "toggle" chega com atraso: antes de redesenhar, vale o que está na tela
    var naTela = $(".filtro-servicos", tela); if (naTela) cli.filtroAberto = naTela.open;
    var n = cli.servicos.length, grupos = d.servicos.map(function (s) { return s.categoria; }).filter(function (c, i, t) { return t.indexOf(c) === i; });
    return el("details", { class: "filtro-servicos", open: cli.filtroAberto, ontoggle: function () { if (cli && this.isConnected) cli.filtroAberto = this.open; } },
      el("summary", null, el("span", null, el("b", null, n ? (n === 1 ? "1 serviço" : n + " serviços") : "Escolha os serviços"), n > 0 && el("small", null, nomesServicos(cli.servicos)))),
      el("fieldset", { class: "opcoes servicos-escolha" }, el("legend", { class: "so-leitor" }, "Serviços"), el("div", { class: "lista-servicos" }, grupos.map(function (g) {
        return el("div", null, el("p", { class: "categoria" }, g || "Sem categoria"), d.servicos.filter(function (s) { return s.categoria === g; }).map(function (s) {
          return el("label", null, el("input", { type: "checkbox", name: "servico-retorno", value: s.codigo, checked: cli.servicos.indexOf(s.codigo) >= 0, onchange: function () {
            var rolagem = $(".filtro-servicos .lista-servicos").scrollTop, marcado = this.checked;
            mudar("servicos", cli.servicos.filter(function (c) { return c !== s.codigo; }).concat(marcado ? [s.codigo] : []), "[name=servico-retorno][value='" + s.codigo + "']"); $(".filtro-servicos .lista-servicos").scrollTop = rolagem;
          } }), el("span", null, s.nome + (s.ativo ? "" : " (desligado)")));
        }));
      }))),
      n > 1 && el("p", { class: "nota" }, "Conta o último atendimento de qualquer um deles. Quem já tem algum deles marcado não aparece."),
      n > 0 && el("button", { type: "button", class: "texto", "data-limpar": true, onclick: function () { mudar("servicos", [], ".filtro-servicos summary"); } }, "Limpar serviços"));
  }

  // Todos: busca no banco (nome ou telefone), 50 por vez
  function telaCadastro() {
    var caixa = el("div", { "data-achados": true }), espera;
    function procurar(mais) {
      var n = ++pedidoCli, v = vez, c = cli, q = c.texto.trim(), antes = mais ? c.achados.clientes : [];
      caixa.setAttribute("aria-busy", "true");
      return rpc("clientes", { p_empresa: empresa, p_busca: q || null, p_pular: antes.length }).then(function (r) {
        if (n !== pedidoCli || v !== vez || c !== cli) return;
        if (r.ok) { c.achados = { q: q, total: r.total, clientes: antes.concat(r.clientes), sugestoes: mais ? c.achados.sugestoes : r.sugestoes }; c.erro = ""; } else c.erro = ERROS[r.erro] || ERROS.falha;
        mostrar(); if (mais && caixa.isConnected) { var b = caixa.querySelectorAll("article.cliente")[antes.length]; if (b) $("button", b).focus(); }
      }).catch(function (e) { if (n !== pedidoCli || v !== vez || c !== cli) return; c.erro = "Não foi possível buscar os clientes."; mostrar(); problema(e); });
    }
    function mostrar() {
      caixa.removeAttribute("aria-busy"); var a = cli.achados;
      if (cli.erro) return caixa.replaceChildren(el("p", { class: "alerta" }, cli.erro), el("button", { type: "button", class: "texto", onclick: function () { cli.erro = ""; caixa.replaceChildren(el("p", { role: "status" }, "Procurando clientes…")); procurar(); } }, "Tentar de novo"));
      if (!a) return caixa.replaceChildren(el("p", { role: "status" }, "Procurando clientes…"));
      caixa.replaceChildren.apply(caixa, [].concat(a.sugestoes.map(sugestao),
        a.total ? el("p", { class: "nota", role: "status" }, quantasPessoas(a.total) + (a.q ? " com “" + a.q + "”." : " no cadastro, em ordem de nome.")) : el("p", { class: "vazio", role: "status" }, a.q ? "Ninguém com esse nome ou telefone." : "Nenhum cliente ainda. Quem marcar um horário entra aqui sozinho."),
        a.clientes.map(cartaoCadastro), a.clientes.length < a.total ? el("button", { type: "button", class: "botao leve", "data-mais": true, onclick: function () { this.disabled = true; procurar(true); } }, "Ver mais") : null).filter(Boolean));
    }
    var busca = campo("Buscar por nome ou telefone", "texto", { type: "search", maxlength: "80", value: cli.texto, oninput: function () { cli.texto = this.value; clearTimeout(espera); espera = setTimeout(function () { if (caixa.isConnected) procurar(); }, 350); } });
    mostrar(); if (!cli.erro && (!cli.achados || cli.achados.q !== cli.texto.trim())) procurar();
    return [busca, caixa];
  }
  function abrirFicha(id) { cli.ficha = id; cli.dados = null; cli.erro = ""; recado(); desenhar(); $("[data-voltar]").focus({ preventScroll: true }); $("[data-clientes]").scrollIntoView({ block: "start" }); }
  function cartaoCadastro(c) {
    return el("article", { class: "item cliente cadastro" }, el("div", null, el("button", { type: "button", class: "texto nome", "data-cliente": c.id, onclick: function () { abrirFicha(c.id); } }, c.nome), el("p", null, c.telefone || "Sem telefone, só por nome"),
      el("p", null, c.atendimentos ? (c.atendimentos === 1 ? "1 atendimento" : c.atendimentos + " atendimentos") + ", último em " + formato({ day: "2-digit", month: "2-digit", year: "numeric" }, c.ultimo) : "Nenhum atendimento registrado"),
      c.proximo && el("p", { class: "selo" }, "Marcado para " + formato({ day: "2-digit", month: "2-digit" }, c.proximo))));
  }
  function sugestao(s) {
    function responder(mesma) {
      return function () {
        [].forEach.call(caixa.querySelectorAll("button"), function (b) { b.disabled = true; });
        rpc("unir_cliente", { p_empresa: empresa, p_de: s.de, p_para: s.para, p_mesma: mesma }).then(function (r) { return carregar(!r.ok ? ERROS[r.erro] || ERROS.falha : mesma ? "Fichas de " + s.nome + " unidas." : "Certo, são pessoas diferentes."); })
          .catch(function (e) { [].forEach.call(caixa.querySelectorAll("button"), function (b) { b.disabled = false; }); problema(e); });
      };
    }
    var caixa = el("section", { class: "alerta sugestao", "aria-label": "É a mesma pessoa?" }, el("p", null, el("b", null, "É a mesma pessoa?")), el("p", null, s.nome_de + " (importado, sem telefone) e " + s.nome + " (" + s.telefone + ")."),
      el("div", { class: "acoes" }, el("button", { type: "button", class: "botao", "data-unir": true, onclick: responder(true) }, "Sim, unir"), el("button", { type: "button", class: "botao leve", "data-separar": true, onclick: responder(false) }, "Não")));
    return caixa;
  }
  function telaFicha() {
    var voltar = el("button", { type: "button", class: "texto", "data-voltar": true, onclick: function () { var id = cli.ficha; cli.ficha = ""; cli.dados = null; cli.erro = ""; desenhar(); var b = $("[data-cliente='" + id + "']"); (b || $("[name=texto]")).focus(); } }, "‹ Todos os clientes");
    if (cli.erro) return [voltar, el("p", { class: "alerta" }, cli.erro), el("button", { type: "button", class: "texto", onclick: function () { cli.erro = ""; desenhar(); } }, "Tentar de novo")];
    if (!cli.dados) { buscarFicha(); return [voltar, el("p", { role: "status" }, "Abrindo a ficha…")]; }
    var c = cli.dados.cliente, r = cli.dados.resumo, h = cli.dados.historico, zap = el("div"), idObs = "c" + (++serie);
    var obs = el("textarea", { id: idObs, name: "observacoes", rows: "4", maxlength: "1000" }); obs.value = c.observacoes || "";
    return [voltar, el("section", { "data-ficha": c.id }, el("h2", null, c.nome), el("p", null, c.telefone || "Sem telefone. Quando a pessoa marcar pelo site com esse nome, o painel sugere unir."),
      el("p", { class: "nota" }, "No cadastro desde " + formato({ day: "2-digit", month: "2-digit", year: "numeric" }, c.criado_em) + ", " + { site: "pelo site", painel: "pelo painel", importado: "por importação" }[c.origem] + "."),
      c.observacoes && el("p", { class: "observacoes" }, c.observacoes),
      el("div", { class: "acoes" }, c.telefone && el("button", { type: "button", class: "botao leve", onclick: function () { if (zap.firstChild) return zap.replaceChildren(); zap.replaceChildren(mensagem(c)); $("textarea", zap).focus(); } }, "WhatsApp"), el("button", { type: "button", class: "botao", onclick: function () { marcarPara(c); } }, "Marcar horário")), zap, aniversarioDaFicha(c), (cli.dados.unidos || []).map(uniaoFeita)),
      el("details", { class: "novo", "data-editar": true }, el("summary", null, "Editar ficha"), form(function (f, x) {
        enviar(f, "salvar_cliente", { p_id: c.id, p_nome: x.nome.value, p_email: x.email.value || null, p_nascimento: x.nascimento.value || null, p_observacoes: x.observacoes.value || null }, "Ficha de " + x.nome.value.trim() + " salva.");
      }, "Salvar ficha", el("div", { class: "linha" }, campo("Nome", "nome", { maxlength: "80", value: c.nome }), campo("E-mail", "email", { type: "email", maxlength: "254", value: c.email }, "(opcional)"), campo("Nascimento", "nascimento", { type: "date", min: "1900-01-01", max: hoje(), value: c.nascimento }, "(opcional)")),
        el("div", { class: "campo" }, el("label", { for: idObs }, "Observações"), obs, el("p", { class: "nota" }, "Não registre dados de saúde aqui.")))),
      el("section", { class: "grupo", "data-historico": true }, el("h2", null, "Histórico"), !h.length ? el("p", { class: "vazio" }, "Nenhum horário na Agenda.") : el("p", { class: "nota" }, (r.atendimentos === 1 ? "1 atendimento" : r.atendimentos + " atendimentos") + (r.faltas ? ", " + (r.faltas === 1 ? "1 falta" : r.faltas + " faltas") : "") + "." + (r.horarios > h.length ? " Mostrando os " + h.length + " horários mais recentes de " + r.horarios + "." : "")),
        h.map(function (g) {
          var fora = g.status === "cancelado", s = fora ? null : selo(g);
          return el("article", { class: "item" + (fora ? " cancelado" : "") }, el("time", { datetime: g.inicio }, formato({ day: "2-digit", month: "2-digit" }, g.inicio), el("small", null, formato({ year: "numeric" }, g.inicio))), el("div", null, el("strong", null, g.servicos), el("p", null, hora(g.inicio) + " · " + g.profissional + " · " + reais(g.valor)),
            fora ? el("p", null, "Cancelado") : s || el("p", { class: "selo" }, new Date(g.inicio) > Date.now() ? "Marcado" : "Em andamento")));
        }))];
  }
  // A data da ficha vale mais que a do site; do site vem só dia e mês
  function aniversarioDaFicha(c) {
    var q = c.nascimento ? c.nascimento.slice(5) : c.aniversario; if (!q) return null;
    return el("div", { class: "uniao", "data-aniversario": q }, el("p", { class: "nota" }, "Aniversário: " + q.slice(3) + "/" + q.slice(0, 2) + (c.nascimento ? "." : ", informado no site.")), !c.nascimento && el("button", { type: "button", class: "texto", onclick: function () {
      var b = this; if (!window.confirm("Apagar o aniversário de " + c.nome + "?")) return;
      b.disabled = true; rpc("apagar_aniversario", { p_empresa: empresa, p_id: c.id }).then(function (r) { return carregar(r.ok ? "Aniversário apagado." : ERROS[r.erro] || ERROS.falha); }).catch(function (e) { b.disabled = false; problema(e); });
    } }, "Apagar aniversário"));
  }
  function telaAniversarios(mudar) {
    var h = hoje(), x = cli.aniv; if (!cli.mesAniv) cli.mesAniv = +h.slice(5, 7);
    if (!cli.lista && !cli.erro) buscarClientes();
    var meses = Array.from({ length: 12 }, function (_, i) { return [String(i + 1), civil({ month: "long" }, "2000-" + String(i + 1).padStart(2, "0") + "-01")]; });
    var topo = [el("p", { class: "nota" }, "Quem faz aniversário no mês, pela data da ficha ou pelo que a pessoa informou no site."), escolha("Mês", "mesAniv", meses, String(cli.mesAniv), function () { mudar("mesAniv", +this.value, "[name=mesAniv]"); })];
    if (cli.erro) return topo.concat([el("p", { class: "alerta" }, cli.erro), el("button", { type: "button", class: "texto", onclick: function () { cli.erro = ""; desenhar(); } }, "Tentar de novo")]);
    if (!cli.lista) return topo.concat([el("p", { role: "status" }, "Procurando aniversariantes…")]);
    var pergunta = el("section", { class: "grupo", "data-pergunta": true }, el("div", { class: "marcas" }, el("label", null, el("input", { type: "checkbox", name: "pergunta", checked: x.pergunta_no_site, onchange: function () {
      var c = this, liga = c.checked; c.disabled = true;
      rpc("pedir_aniversario", { p_empresa: empresa, p_ligar: liga }).then(function (r) { return carregar(!r.ok ? ERROS[r.erro] || ERROS.falha : liga ? "O site agora pergunta o aniversário." : "O site não pergunta mais o aniversário."); }).catch(function (e) { c.disabled = false; c.checked = !liga; problema(e); });
    } }), "Perguntar o aniversário no site")), el("p", { class: "nota" }, "No agendamento aparece “Quer ganhar um mimo no seu aniversário?”. É opcional e pede só o dia e o mês. Ligue só se você for dar o mimo."));
    return topo.concat([el("p", { class: "nota", role: "status" }, !cli.lista.length ? "Ninguém com aniversário em " + meses[cli.mesAniv - 1][1].toLowerCase() + "." : quantasPessoas(cli.lista.length) + (cli.lista.length >= 500 ? " (a lista mostra no máximo 500)" : "") + ".")], cli.lista.map(function (c) { return cartaoAniversario(c, h); }),
      [el("p", { class: "nota" }, x.com_data + " de " + quantasPessoas(x.pessoas) + " no cadastro " + (x.com_data === 1 ? "tem" : "têm") + " a data. Para incluir alguém, abra a ficha em Todos e preencha o nascimento."), pergunta]);
  }
  function cartaoAniversario(c, h) {
    var caixa, ehHoje = cli.mesAniv === +h.slice(5, 7) && c.dia === +h.slice(8);
    caixa = el("article", { class: "item cliente", "data-aniversariante": c.id }, el("p", { class: "dias" }, el("b", null, String(c.dia)), " dia"), el("div", null, el("strong", null, c.nome), ehHoje && el("p", { class: "selo" }, "É hoje"),
      el("p", null, c.ultimo ? "Último atendimento: " + formato({ day: "2-digit", month: "2-digit", year: "numeric" }, c.ultimo) : "Nenhum atendimento registrado"), c.proximo && el("p", null, "Já marcou para " + formato({ day: "2-digit", month: "2-digit" }, c.proximo)), !c.telefone && el("p", null, "Sem telefone, só por nome"),
      el("div", { class: "acoes" }, c.telefone && el("button", { type: "button", class: "texto", "aria-label": "Escrever para " + c.nome + " no WhatsApp", onclick: function () { var a = $(".mensagem", caixa); if (a) return a.remove(); caixa.append(mensagem(c)); $("textarea", caixa).focus(); } }, "WhatsApp"),
        el("button", { type: "button", class: "texto", "aria-label": "Marcar horário para " + c.nome, onclick: function () { marcarPara(c); } }, "Marcar horário"),
        el("button", { type: "button", class: "texto", "aria-label": "Abrir a ficha de " + c.nome, onclick: function () { cli.tela = "todos"; cli.lista = null; cli.dados = null; cli.ficha = c.id; desenhar(); $("[data-voltar]").focus({ preventScroll: true }); } }, "Ver ficha"))));
    return caixa;
  }
  function uniaoFeita(u) {
    var nome = cli.dados.cliente.nome;
    return el("div", { class: "uniao" }, el("p", { class: "nota" }, "Unida com a ficha importada “" + u.nome + "”."), el("button", { type: "button", class: "texto", "data-desfazer": u.id, onclick: function () {
      var b = this; if (!window.confirm("Desfazer a união? O histórico importado de “" + u.nome + "” sai desta ficha e volta para a ficha sem telefone. O que você escreveu depois fica.")) return;
      b.disabled = true; rpc("desfazer_uniao", { p_empresa: empresa, p_id: u.id }).then(function (r) { return carregar(r.ok ? "União de " + nome + " desfeita." : ERROS[r.erro] || ERROS.falha); }).catch(function (e) { b.disabled = false; problema(e); });
    } }, "Desfazer união"));
  }
  function buscarFicha() {
    var n = ++pedidoCli, v = vez, c = cli, id = cli.ficha;
    function chegou() { if (aba !== "clientes") return; var foco = document.activeElement && document.activeElement.dataset.voltar != null; desenhar(); if (foco) $("[data-voltar]").focus({ preventScroll: true }); }
    rpc("cliente", { p_empresa: empresa, p_id: id }).then(function (r) { if (n !== pedidoCli || v !== vez || c !== cli) return; if (r.ok) c.dados = r; else c.erro = ERROS[r.erro] || ERROS.falha; chegou(); })
      .catch(function (e) { if (n !== pedidoCli || v !== vez || c !== cli) return; c.erro = "Não foi possível abrir a ficha."; chegou(); problema(e); });
  }
  function buscarClientes() {
    var n = ++pedidoCli, v = vez, c = cli;
    (c.tela === "aniversarios" ? rpc("aniversariantes", { p_empresa: empresa, p_mes: c.mesAniv }) : c.tela === "retornos" ? rpc("retornos_varios", { p_empresa: empresa, p_servicos: c.servicos, p_dias: c.diasRetornos }) : rpc("sumidos", { p_empresa: empresa, p_dias: c.diasSumidos, p_min: c.min })).then(function (r) {
      if (n !== pedidoCli || v !== vez || c !== cli) return;
      if (r.ok) { c.lista = r.clientes; c.aniv = r; } else c.erro = ERROS[r.erro] || ERROS.falha;
      if (aba === "clientes") trocarSemPerderFoco();
    }).catch(function (e) {
      if (n !== pedidoCli || v !== vez || c !== cli) return;
      c.erro = "Não foi possível buscar os clientes."; if (aba === "clientes") trocarSemPerderFoco(); problema(e);
    });
  }
  function trocarSemPerderFoco() {
    var a = document.activeElement, s = tela.contains(a) ? (a.name ? "[name=" + a.name + "]" + (a.type === "checkbox" ? "[value='" + a.value + "']" : "") : a.dataset.ver ? "[data-ver=" + a.dataset.ver + "]" : "") : "";
    var l = $(".filtro-servicos .lista-servicos"), rolagem = l && l.scrollTop;
    desenhar(); if (s && $(s, tela)) $(s, tela).focus({ preventScroll: true }); l = $(".filtro-servicos .lista-servicos"); if (l && rolagem) l.scrollTop = rolagem;
  }
  function semAcento(t) { return t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function quantasPessoas(n) { return n === 1 ? "1 pessoa" : n + " pessoas"; }
  function listaClientes() {
    var linhas = cli.lista.map(function (c) { return [semAcento(c.nome), cartaoCliente(c)]; }), conta = el("p", { class: "nota", role: "status" });
    function filtrar() {
      var q = semAcento(cli.busca.trim()), n = 0;
      linhas.forEach(function (l) { l[1].hidden = l[0].indexOf(q) < 0; if (!l[1].hidden) n++; });
      conta.textContent = q && !n ? "Ninguém com esse nome nesta lista." : quantasPessoas(n) + ", de quem está há mais dias para quem está há menos." + (cli.lista.length >= 500 ? " A lista mostra no máximo 500: aumente os dias para ver menos gente." : "");
    }
    var busca = campo("Buscar por nome", "busca", { type: "search", value: cli.busca, oninput: function () { cli.busca = this.value; filtrar(); } });
    filtrar();
    return [busca, conta].concat(linhas.map(function (l) { return l[1]; }));
  }
  function cartaoCliente(c) {
    var vezes = c.atendimentos === 1 ? "1 atendimento" : c.atendimentos + " atendimentos", caixa;
    caixa = el("article", { class: "item cliente" }, el("p", { class: "dias" }, el("b", null, String(c.dias)), c.dias === 1 ? " dia" : " dias"), el("div", null, el("strong", null, c.nome),
      el("p", null, "Último atendimento: " + formato({ weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }, c.ultimo)), el("p", null, vezes + (cli.tela !== "retornos" ? " no total" : cli.servicos.length > 1 ? " desses serviços. Último: " + nomesServicos(c.codigos) : " desse serviço")),
      c.proximo && el("p", { class: "selo" }, "Já marcou para " + formato({ day: "2-digit", month: "2-digit" }, c.proximo) + (cli.tela === "retornos" ? " (outro serviço)" : "")),
      !c.telefone && el("p", null, "Sem telefone, só por nome"),
      el("div", { class: "acoes" },
        c.telefone && el("button", { type: "button", class: "texto", "aria-label": "Escrever para " + c.nome + " no WhatsApp", onclick: function () { var a = $(".mensagem", caixa); if (a) return a.remove(); caixa.append(mensagem(c)); $("textarea", caixa).focus(); } }, "WhatsApp"),
        el("button", { type: "button", class: "texto", "aria-label": "Marcar horário para " + c.nome, onclick: function () { marcarPara(c); } }, "Marcar horário"))));
    return caixa;
  }
  // O texto não cita o serviço: a mensagem pode ser lida por outra pessoa. Quem envia é a própria empresa, pelo WhatsApp dela.
  function mensagem(c) {
    var oi = "Oi, " + c.nome.trim().split(/\s+/)[0] + "! " + d.nome + " por aqui. ", id = "c" + (++serie), producao = d.ambiente === "producao";
    var texto = el("textarea", { id: id, rows: "4", maxlength: "600", oninput: ligar });
    texto.value = oi + (cli.tela === "retornos" ? "Já faz " + c.dias + (c.dias === 1 ? " dia" : " dias") + " do seu último atendimento. Quer marcar o próximo?" : cli.tela === "aniversarios" ? "Feliz aniversário! Que o seu dia seja muito especial. Um abraço de toda a equipe." : cli.tela === "todos" ? "Quer marcar um horário?" : "Faz um tempo que você não vem, e vai ser muito bom te ver de novo. Quer marcar um horário?");
    // Em demonstração nada leva a número de terceiro
    var abrir = producao ? el("a", { class: "botao", target: "_blank", rel: "noopener noreferrer" }, "Abrir no WhatsApp") : el("button", { type: "button", class: "botao", disabled: true }, "Abrir no WhatsApp");
    function ligar() { if (producao) abrir.setAttribute("href", "https://wa.me/55" + c.telefone + "?text=" + encodeURIComponent(texto.value)); }
    ligar();
    return el("div", { class: "mensagem" }, el("div", { class: "campo" }, el("label", { for: id }, "Mensagem para " + c.nome), texto), abrir, !producao && el("p", { class: "nota" }, "Em demonstração, o WhatsApp não abre. Telefone: " + c.telefone + "."));
  }
  // Abre a marcação da aba Agenda já com a pessoa e, nos retornos, com o serviço
  function marcarPara(c) {
    var cods = cli.tela === "retornos" ? c.codigos || [] : [];
    aba = "agenda"; filtro = ""; desenhar();
    var caixa = $("[data-marcar]"), f = $("form", caixa), x = f.elements, s = [].filter.call(f.querySelectorAll("input[name=servico]"), function (i) { return cods.indexOf(i.value) >= 0; });
    caixa.open = true; x.nome.value = c.nome; x.fone.value = c.telefone || ""; if (x.dia.value < hoje()) x.dia.value = hoje();
    if (s.length) { s.forEach(function (i) { i.checked = true; }); s[0].dispatchEvent(new Event("change"));
      // Quem faz todos os serviços marcados
      var faz = d.servicos.filter(function (y) { return cods.indexOf(y.codigo) >= 0; }).map(function (y) { return y.profissionais; }).reduce(function (t, l) { return t.filter(function (q) { return l.indexOf(q) >= 0; }); }); if (faz.length && faz.indexOf(x.prof.value) < 0 && [].some.call(x.prof.options, function (o) { return o.value === faz[0]; })) x.prof.value = faz[0]; }
    recado("Escolha o dia e a hora para " + c.nome + "."); caixa.scrollIntoView({ block: "start" }); x.hora.focus({ preventScroll: true });
  }

  /* ---------- Importar horários ---------- */
  // A planilha é lida aqui, no aparelho. Ao banco só vão: profissional, início, fim, cliente, serviços, valor e situação. A coluna Observação não é lida: pode ter dado de saúde.
  var COLUNAS = { profissional: ["profissional"], data: ["data"], hora: ["horario", "hora"], cliente: ["cliente", "nome"], servicos: ["servicos", "servico"], valor: ["preco", "valor"], situacao: ["situacao", "status"] };
  var MOTIVOS = { cliente: "nome do cliente vazio ou grande demais", profissional: "profissional não escolhido", data: "data ou hora que não dá para ler", servico: "nenhum serviço para importar", valor: "valor que não dá para ler", repetido: "já importado antes ou repetido no arquivo", existente: "já está na Agenda" };
  function recusar(t) { throw Object.assign(new Error("planilha"), { aviso: t }); }
  // Excel (.xlsx) é um zip de XML: o navegador já sabe abrir os dois
  function lerXlsx(buf) {
    var v = new DataView(buf), b = new Uint8Array(buf), fim = b.length - 22, partes = {}, i, p, n, total = 0;
    if (typeof DecompressionStream !== "function") recusar("Este navegador não abre Excel. Atualize o navegador ou salve a planilha como CSV.");
    while (fim >= 0 && fim > b.length - 65558 && v.getUint32(fim, true) !== 0x06054b50) fim--;
    if (fim < 0 || v.getUint32(fim, true) !== 0x06054b50) recusar("Esse arquivo não é um Excel válido.");
    for (i = 0, n = v.getUint16(fim + 10, true), p = v.getUint32(fim + 16, true); i < n; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) recusar("Esse arquivo não é um Excel válido.");
      total += v.getUint32(p + 24, true);
      partes[new TextDecoder().decode(b.subarray(p + 46, p + 46 + v.getUint16(p + 28, true)))] = { metodo: v.getUint16(p + 10, true), tam: v.getUint32(p + 20, true), em: v.getUint32(p + 42, true) };
      p += 46 + v.getUint16(p + 28, true) + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    if (total > 80e6) recusar("Essa planilha é grande demais. Exporte um período menor.");
    function xml(nome) {
      var x = partes[nome]; if (!x) return Promise.resolve(null);
      var ini = x.em + 30 + v.getUint16(x.em + 26, true) + v.getUint16(x.em + 28, true), corpo = new Blob([b.subarray(ini, ini + x.tam)]);
      return new Response(x.metodo ? corpo.stream().pipeThrough(new DecompressionStream("deflate-raw")) : corpo).text().then(function (t) { return new DOMParser().parseFromString(t, "text/xml"); });
    }
    function todos(no, tag) { return [].slice.call(no ? no.getElementsByTagNameNS("*", tag) : []); }
    // Texto de célula, sem a leitura fonética (rPh)
    function texto(no) { return todos(no, "t").filter(function (t) { return t.parentNode.localName !== "rPh"; }).map(function (t) { return t.textContent; }).join(""); }
    return Promise.all([xml("xl/workbook.xml"), xml("xl/_rels/workbook.xml.rels"), xml("xl/sharedStrings.xml")]).then(function (x) {
      if (!x[0]) recusar("Esse arquivo não é um Excel válido.");
      var frases = todos(x[2], "si").map(texto), alvos = {}, d1904 = todos(x[0], "workbookPr").some(function (w) { return /^(1|true)$/.test(w.getAttribute("date1904")); });
      todos(x[1], "Relationship").forEach(function (r) { alvos[r.getAttribute("Id")] = r.getAttribute("Target").replace(/^\/?(xl\/)?/, "xl/"); });
      return Promise.all(todos(x[0], "sheet").slice(0, 10).map(function (f) { return xml(alvos[f.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || f.getAttribute("r:id")]); })).then(function (folhas) {
        return folhas.map(function (folha) {
          var linhas = [];
          todos(folha, "row").forEach(function (r, k) {
            var linha = [], prox = 0; linhas[(+r.getAttribute("r") || k + 1) - 1] = linha;
            todos(r, "c").forEach(function (c) {
              var ref = /^[A-Z]+/.exec(c.getAttribute("r") || ""), col = ref ? ref[0].split("").reduce(function (t, l) { return t * 26 + l.charCodeAt(0) - 64; }, 0) - 1 : prox, tipo = c.getAttribute("t"), w = todos(c, "v")[0]; prox = col + 1;
              linha[col] = tipo === "inlineStr" ? texto(c) : !w ? "" : tipo === "s" ? frases[+w.textContent] || "" : tipo === "str" || tipo === "e" || tipo === "b" ? w.textContent : tipo === "d" ? w.textContent.slice(0, 16) : { num: +w.textContent + (d1904 ? 1462 : 0), cru: +w.textContent };
            });
          });
          return linhas;
        });
      });
    });
  }
  function lerCsv(buf) {
    var t; try { t = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder("windows-1252").decode(buf); }
    t = t.replace(/^\ufeff/, "");
    var topo = t.slice(0, 2000).replace(/"[^"]*"/g, ""), sep = [";", ",", "\t"].sort(function (a, b) { return topo.split(b).length - topo.split(a).length; })[0], linhas = [], linha = [], c = "", dentro = false;
    for (var i = 0; i < t.length; i++) { var x = t[i];
      if (dentro) { if (x === '"') { if (t[i + 1] === '"') { c += x; i++; } else dentro = false; } else c += x; }
      else if (x === '"' && !c) dentro = true; else if (x === sep) { linha.push(c); c = ""; } else if (x === "\n" || x === "\r") { if (x === "\r" && t[i + 1] === "\n") i++; linha.push(c); linhas.push(linha); linha = []; c = ""; } else c += x;
    }
    if (c || linha.length) { linha.push(c); linhas.push(linha); }
    return [linhas];
  }
  function limpo(x) { return x == null || typeof x === "object" ? (x ? String(x.cru) : "") : String(x).replace(/\s+/g, " ").trim(); }
  function dois(n) { return String(n).padStart(2, "0"); }
  function lerData(x) {
    if (x && typeof x === "object") return x.num > 20000 && x.num < 80000 ? new Date(Math.floor(x.num) * 864e5 - 2209161600000).toISOString().slice(0, 10) : null;
    var t = limpo(x).replace(/^[^\d,]{2,14},?\s*(?=\d)/, ""), m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4}|\d{2})(?!\d)/.exec(t), n = /^(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(t);
    var y = m ? [m[3].length === 2 ? "20" + m[3] : m[3], dois(m[2]), dois(m[1])] : n ? [n[1], dois(n[2]), dois(n[3])] : null; if (!y) return null;
    y = y.join("-"); var c = new Date(y + "T12:00:00Z"); return !isNaN(c) && c.toISOString().slice(0, 10) === y ? y : null;
  }
  // "09:00", "9h30", "09:00 - 10:30" ou a fração de dia do Excel
  function lerHora(x) {
    if (x && typeof x === "object") { var q = Math.round((x.cru % 1) * 1440); return x.cru >= 0 && q < 1440 ? [dois(Math.floor(q / 60)) + ":" + dois(q % 60), null] : null; }
    var h = (limpo(x).match(/\d{1,2}\s*(?:[:h]\s*\d{2}(?::\d{2})?|h(?!\s*\d))/gi) || []).map(function (t) { var p = t.split(/[:h]/i); return +p[0] < 24 && +(p[1] || 0) < 60 ? dois(+p[0]) + ":" + dois(+(p[1] || 0)) : null; });
    return h.length && h[0] ? [h[0], h[1] || null] : null;
  }
  // Zero é cortesia; vazio (null) é "sem preço"; NaN é o que não dá para ler
  function lerValor(x) { if (x && typeof x === "object") return x.cru >= 0 ? Math.round(x.cru * 100) / 100 : NaN; var t = limpo(x).replace(/^R\$\s*/i, ""), v; if (t === "" || t === "-") return null; v = dinheiro(t); return v == null ? NaN : v; }
  function entender(folhas) {
    for (var f = 0; f < folhas.length; f++) for (var i = 0; i < Math.min(30, folhas[f].length); i++) {
      var nomes = [].map.call(Array.from(folhas[f][i] || []), function (c) { return codigo(limpo(c)).replace(/-/g, ""); }), col = {};
      Object.keys(COLUNAS).forEach(function (k) { COLUNAS[k].some(function (n) { var j = nomes.indexOf(n); if (j >= 0) col[k] = j; return j >= 0; }); });
      if (col.data == null || col.hora == null || col.cliente == null || col.servicos == null) continue;
      // O Minha Agenda separa com vírgula colada ("Corte,Barba"), e o nome de um serviço pode ter vírgula com espaço ("Corte, barba e sobrancelha")
      var linhas = [], colada = folhas[f].some(function (l, n) { return n > i && /,\S/.test(limpo(l[col.servicos])); });
      folhas[f].forEach(function (l, n) {
        if (n <= i || !Array.from(l).some(function (c) { return limpo(c); })) return;
        var h = lerHora(l[col.hora]), dia = lerData(l[col.data]), valor = col.valor == null ? null : lerValor(l[col.valor]);
        linhas.push({ n: n + 1, prof: col.profissional == null ? "" : limpo(l[col.profissional]), dia: dia, ini: h && h[0], fim: h && h[1], cliente: limpo(l[col.cliente]), servicos: limpo(l[col.servicos]).split(colada ? /,(?=\S)/ : ",").map(function (t) { return t.trim(); }).filter(Boolean), valor: valor, situacao: col.situacao == null ? "" : limpo(l[col.situacao]).slice(0, 60),
          motivo: !dia || !h ? "data" : valor !== valor ? "valor" : null });
      });
      if (!linhas.length) recusar("A planilha tem o cabeçalho, mas nenhum horário.");
      if (linhas.length > 5000) recusar("São " + linhas.length + " linhas, e o limite é 5.000 por vez. Exporte um período menor.");
      return linhas;
    }
    recusar("Não achei as colunas Data, Horário, Cliente e Serviço(s). Confira se é o relatório de agendamentos.");
  }
  function abrirPlanilha(arq) {
    var v = vez; imp = { nome: arq.name, lendo: true, aviso: "" }; var x = imp; desenhar();
    return (arq.size > 15e6 ? Promise.reject({ aviso: "Esse arquivo passa de 15 MB. Exporte um período menor." }) : /\.(xlsx|csv|txt)$/i.test(arq.name) ? arq.arrayBuffer() : Promise.reject({ aviso: /\.xls$/i.test(arq.name) ? "Esse é o Excel antigo (.xls). Abra e salve como .xlsx ou CSV." : "Escolha um arquivo .xlsx ou .csv." }))
      .then(function (buf) { var b = new Uint8Array(buf); return b[0] === 80 && b[1] === 75 ? lerXlsx(buf) : lerCsv(buf); }).then(function (folhas) {
        if (imp !== x || !d) return;
        x.linhas = entender(folhas); x.profs = mapear(x.linhas.map(function (l) { return [l.prof]; }), d.profissionais); x.servs = mapear(x.linhas.map(function (l) { return l.servicos; }), d.servicos);
        // Uma pessoa só na equipe, ou planilha sem a coluna: já escolhe
        if (d.profissionais.length === 1) x.profs.forEach(function (m) { m.para = d.profissionais[0].codigo; });
      }).catch(function (e) { if (imp !== x) return; imp = { erro: e.aviso || "Não consegui ler esse arquivo. Confira se ele abre no Excel." }; }).then(function () { if (imp && imp.lendo) imp.lendo = false; if (d && aba === "clientes" && cli && cli.tela === "importar") desenhar(); });
  }
  // Cada texto da planilha vira um item do cadastro; nome igual (sem acento) já vem escolhido
  function chaveTexto(t) { return codigo(t) || semAcento(t); }
  function mapear(listas, cadastro) {
    var conta = {}, ordem = [];
    listas.forEach(function (l) { l.forEach(function (t) { var k = chaveTexto(t); if (!conta["=" + k]) { conta["=" + k] = { texto: t, vezes: 0, chave: k }; ordem.push(conta["=" + k]); } conta["=" + k].vezes++; }); });
    ordem.forEach(function (m) { var iguais = cadastro.filter(function (c) { return chaveTexto(c.nome) === m.chave; }); m.para = iguais.length === 1 ? iguais[0].codigo : ""; m.sozinho = !!m.para; });
    return ordem.sort(function (a, b) { return b.vezes - a.vezes; });
  }
  function linhasParaEnviar() {
    function de(mapa) { var o = {}; mapa.forEach(function (m) { o["=" + m.chave] = m.para; }); return function (t) { return o["=" + chaveTexto(t)]; }; }
    var prof = de(imp.profs), serv = de(imp.servs), fora = [], vao = [];
    imp.linhas.forEach(function (l) {
      var cods = l.servicos.map(serv).filter(function (c, i, t) { return c && c !== "-" && t.indexOf(c) === i; }), motivo = l.motivo || (cods.length ? null : "servico");
      if (motivo) fora.push({ n: l.n, motivo: motivo }); else vao.push({ n: l.n, profissional: prof(l.prof), inicio: l.dia + "T" + l.ini, fim: l.fim, cliente: l.cliente, servicos: cods, valor: l.valor, situacao: l.situacao });
    });
    return { vao: vao, fora: fora };
  }
  function importar(gravar, b) {
    var x = imp, p = linhasParaEnviar(), v = vez; b.disabled = true; x.aviso = "";
    if (!p.vao.length) { x.aviso = "Nenhuma linha dá para importar. Confira os serviços escolhidos."; return desenhar(); }
    recado(gravar ? "Importando…" : "Conferindo…");
    rpc("importar", { p_empresa: empresa, p_linhas: p.vao, p_gravar: gravar }).then(function (r) {
      if (imp !== x || v !== vez) return;
      if (!r.ok) { x.aviso = r.erro === "horario_ocupado" ? "A agenda mudou enquanto conferia. Faça o ensaio de novo." : ERROS[r.erro] || ERROS.falha; x.ensaio = null; recado(); return desenhar(); }
      r.problemas = r.problemas.concat(p.fora).sort(function (a, c) { return a.n - c.n; }); r.linhas += p.fora.length;
      if (gravar) { imp = { feito: r }; return carregar(quantosHorarios(r.novos) + (r.novos === 1 ? " importado." : " importados.")); }
      x.ensaio = r; recado(); desenhar(); $("[data-ensaio]").focus({ preventScroll: true }); $("[data-ensaio]").scrollIntoView({ block: "start" });
    }).catch(function (e) { if (imp !== x) return; b.disabled = false; x.ensaio = gravar ? null : x.ensaio; x.aviso = gravar ? "Não deu para confirmar se gravou. Faça o ensaio de novo: o que já entrou aparece como repetido e não duplica." : "Não foi possível conferir agora."; desenhar(); problema(e); });
  }
  function quantosHorarios(n) { return n === 1 ? "1 horário" : new Intl.NumberFormat("pt-BR").format(n) + " horários"; }
  function escolhaMapa(m, opcoes, tipo, i) {
    var c = escolha(m.texto || "Horários sem profissional", tipo + "-" + i, [["", "Escolha…"]].concat(opcoes), m.para, function () { m.para = this.value; imp.ensaio = null; imp.aviso = ""; desenhar(); var n = $("[name='" + tipo + "-" + i + "']"); if (n) n.focus({ preventScroll: true }); });
    $("label", c).append(el("small", null, " (" + (m.vezes === 1 ? "1 vez" : m.vezes + " vezes") + ")")); if (!m.para) c.classList.add("falta"); return c;
  }
  function blocoMapa(titulo, mapa, opcoes, tipo) {
    function linha(m) { return escolhaMapa(m, opcoes, tipo, mapa.indexOf(m)); }
    var novos = mapa.filter(function (m) { return !m.sozinho; }), certos = mapa.filter(function (m) { return m.sozinho; });
    return el("section", { class: "grupo", "data-mapa": tipo }, el("h3", null, titulo), novos.map(linha),
      certos.length > 0 && el("details", { "data-certos": tipo, open: !!imp["certos-" + tipo], ontoggle: function () { if (imp && this.isConnected) imp["certos-" + tipo] = this.open; } }, el("summary", null, el("span", null, certos.length === 1 ? "1 reconhecido pelo nome" : certos.length + " reconhecidos pelo nome")), certos.map(linha)));
  }
  function listaProblemas(r) {
    if (!r.problemas.length) return null;
    var fora = r.linhas - r.novos;
    return el("details", { "data-problemas": true }, el("summary", null, el("span", null, fora === 1 ? "1 linha fica de fora" : fora + " linhas ficam de fora")), el("ul", { class: "problemas" }, r.problemas.slice(0, 100).map(function (p) { return el("li", null, "Linha " + p.n + ": " + (MOTIVOS[p.motivo] || p.motivo) + "."); })), fora > 100 && el("p", { class: "nota" }, "Mostrando as 100 primeiras."));
  }
  function telaImportar() {
    var trocar = el("label", { class: "botao leve arquivo" }, imp && imp.linhas ? "Trocar arquivo" : "Escolher planilha", el("input", { type: "file", name: "planilha", accept: ".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv", onchange: function () { if (this.files[0]) abrirPlanilha(this.files[0]); } }));
    var topo = [el("p", { class: "nota" }, "Traga os horários de outra agenda. Serve o relatório de agendamentos do Minha Agenda, em Excel (.xlsx) ou CSV, ou uma planilha com data, hora, cliente, serviço e valor."),
      el("p", { class: "nota" }, "A coluna Observação não é lida, porque pode ter dado de saúde. Ninguém recebe e-mail nem mensagem.")];
    if (imp && imp.feito) { var f = imp.feito; return [el("section", { "data-feito": true }, el("h2", null, quantosHorarios(f.novos) + (f.novos === 1 ? " entrou" : " entraram") + " na Agenda"), el("p", null, f.clientes_novos === 1 ? "1 cliente novo, só por nome." : f.clientes_novos + " clientes novos, só por nome."), el("p", { class: "nota" }, "Quando alguém com o mesmo nome marcar pelo site, o painel pergunta se é a mesma pessoa."), listaProblemas(f)),
      el("div", { class: "acoes" }, el("button", { type: "button", class: "botao", onclick: function () { imp = null; cli.tela = "todos"; desenhar(); $("[data-ver=todos]").focus(); } }, "Ver clientes"), el("button", { type: "button", class: "botao leve", onclick: function () { imp = null; desenhar(); $("[name=planilha]").focus(); } }, "Importar outra"))]; }
    if (!imp || imp.erro) return topo.concat([imp && el("p", { class: "alerta", role: "alert" }, imp.erro), trocar]);
    if (imp.lendo || !imp.linhas) return topo.concat([el("p", { role: "status" }, "Lendo a planilha…")]);
    var faltam = imp.profs.concat(imp.servs).filter(function (m) { return !m.para; }).length, e = imp.ensaio;
    var previa = el("section", { class: "grupo", "data-previa": true }, el("h2", null, imp.nome), el("p", null, quantosHorarios(imp.linhas.length) + " na planilha. Os primeiros:"), el("ul", { class: "previa" }, imp.linhas.slice(0, 3).map(function (l) {
      return el("li", null, el("b", null, l.cliente || "Sem nome"), el("small", null, (l.dia ? l.dia.split("-").reverse().join("/") : "data?") + " " + (l.ini || "hora?") + (l.fim ? " às " + l.fim : "") + " · " + (l.servicos.join(" + ") || "sem serviço") + " · " + (l.valor == null ? "sem preço" : l.valor !== l.valor ? "valor?" : reais(l.valor))));
    })), trocar);
    var fim = !e ? [faltam > 0 && el("p", { class: "nota" }, faltam === 1 ? "Falta escolher 1 item acima." : "Faltam escolher " + faltam + " itens acima."), imp.aviso && el("p", { class: "alerta", role: "alert" }, imp.aviso), el("button", { type: "button", class: "botao", "data-ensaiar": true, disabled: faltam > 0, onclick: function () { importar(false, this); } }, "Fazer o ensaio"), el("p", { class: "nota" }, "O ensaio mostra o que entraria, sem gravar nada.")]
      : [el("section", { class: "grupo", "data-ensaio": true, tabindex: "-1" }, el("h2", null, "Ensaio: nada foi gravado ainda"), valores([["Entram na Agenda", 0, quantosHorarios(e.novos)], ["Já passaram: compareceu", 0, String(e.compareceu)], ["Desses, cortesia (preço zero)", 0, String(e.cortesias)], ["Já passaram: faltou", 0, String(e.faltas)], ["Cancelados", 0, String(e.cancelados)], ["Ainda vão acontecer", 0, String(e.futuros)], ["Clientes novos", 0, String(e.clientes_novos)], ["Valor de quem compareceu", e.valor]]),
          e.encaixes > 0 && el("p", { class: "nota" }, (e.encaixes === 1 ? "1 horário cai" : e.encaixes + " horários caem") + " em cima de outro da mesma pessoa da equipe e " + (e.encaixes === 1 ? "entra" : "entram") + " como encaixe."), e.futuros > 0 && el("p", { class: "nota" }, "Os que ainda vão acontecer passam a ocupar a agenda do site."), listaProblemas(e),
          el("div", { class: "acoes" }, el("button", { type: "button", class: "botao", "data-gravar": true, disabled: !e.novos, onclick: function () { importar(true, this); } }, e.novos ? "Importar " + quantosHorarios(e.novos) : "Nada novo para importar"), el("button", { type: "button", class: "botao leve", onclick: function () { imp.ensaio = null; desenhar(); $("[data-ensaiar]").focus(); } }, "Voltar")))];
    return e ? fim : [previa, blocoMapa("Profissionais", imp.profs, d.profissionais.map(function (p) { return [p.codigo, p.nome + (p.ativo ? "" : " (desligado)")]; }), "prof-imp"),
      blocoMapa("Serviços", imp.servs, [["-", "Deixar este de fora"]].concat(d.servicos.map(function (s) { return [s.codigo, s.nome + (s.ativo ? "" : " (desligado)")]; })), "serv-imp")].concat(fim);
  }

  /* ---------- Relatórios ---------- */
  function mesMais(m, k) { return new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + k, 1)).toISOString().slice(0, 7); }
  function porCento(v) { return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(v) + "%"; }
  function telaRelatorios() {
    var agora = hoje().slice(0, 7);
    if (!rel) rel = { tela: "mes", mes: agora, futuros: false, todos: false, dados: null, erro: "", mesDesp: agora, desp: null, novaAberta: false, ano: +agora.slice(0, 4), periodo: "mes", perf: null };
    var visoes = el("div", { class: "acoes visoes", role: "group", "aria-label": "O que ver em Relatórios" }, [["mes", "Mês"], ["performance", "Performance"], ["despesas", "Despesas"]].map(function (v) {
      return el("button", { type: "button", class: "texto", "data-rel": v[0], "aria-pressed": String(rel.tela === v[0]), onclick: function () { if (rel.tela === v[0]) return; rel.tela = v[0]; rel.erro = ""; pedidoRel++; desenhar(); $("[data-rel=" + v[0] + "]").focus(); } }, v[1]);
    }));
    if (rel.tela !== "mes") return [visoes].concat(rel.tela === "despesas" ? telaDespesas() : telaPerformance());
    function ir(k, alvo) { return function () { rel.mes = k ? mesMais(rel.mes, k) : agora; rel.dados = null; rel.erro = ""; rel.todos = false; desenhar(); var b = $(alvo); if (b && !b.disabled) b.focus(); else $("[data-r=a]").focus(); }; }
    var caixa = el("div", { class: "relatorios", "data-relatorio": rel.mes }, el("div", { class: "mes" }, el("button", { type: "button", "data-r": "a", "aria-label": "Mês anterior", onclick: ir(-1, "[data-r=a]") }, "‹"), el("h2", null, civil({ month: "long", year: "numeric" }, rel.mes + "-01")),
      el("button", { type: "button", "data-r": "p", "aria-label": "Próximo mês", disabled: rel.mes >= agora, onclick: ir(1, "[data-r=p]") }, "›")));
    if (rel.erro) caixa.append(el("p", { class: "alerta" }, rel.erro), el("button", { type: "button", class: "texto", onclick: function () { rel.erro = ""; desenhar(); } }, "Tentar de novo"));
    else if (!rel.dados) { buscarRelatorio(); caixa.append(el("p", { role: "status" }, "Somando o mês…")); }
    else caixa.append.apply(caixa, corpoRelatorio(rel.dados));
    return [visoes, caixa];
  }
  function buscarRelatorio() {
    var n = ++pedidoRel, v = vez, r = rel;
    function chegou() { if (aba !== "relatorios") return; var a = document.activeElement, k = tela.contains(a) && a.dataset.r; desenhar(); if (k) { var b = $("[data-r=" + k + "]"); (b.disabled ? $("[data-r=a]") : b).focus(); } }
    rpc("relatorio", { p_empresa: empresa, p_mes: r.mes }).then(function (x) {
      if (n !== pedidoRel || v !== vez || r !== rel) return;
      if (x.ok) r.dados = x; else r.erro = ERROS[x.erro] || ERROS.falha;
      chegou();
    }).catch(function (e) { if (n !== pedidoRel || v !== vez || r !== rel) return; r.erro = "Não foi possível montar o relatório."; chegou(); problema(e); });
  }
  function corpoRelatorio(x) {
    var projeta = rel.futuros && x.futuros.horarios > 0, a = x.resumo, b = projeta ? x.anterior_cheio : x.anterior, nomeAnt = civil({ month: "long" }, x.anterior_ate).toLowerCase(), receita = +a.receita;
    var agora = projeta ? { receita: receita + +x.futuros.valor, atendimentos: a.atendimentos + x.futuros.horarios, clientes: x.futuros.clientes_no_mes, minutos: a.minutos + x.futuros.minutos } : { receita: receita, atendimentos: a.atendimentos, clientes: a.clientes, minutos: a.minutos };
    var diaAnt = +x.anterior_ate.slice(8), parcial = !projeta && diaAnt < diasDoMes(x.anterior_ate.slice(0, 7));
    function variacao(k) {
      var antes = +b[k], v = antes ? (agora[k] - antes) / antes * 100 : null;
      if (v == null) return agora[k] ? "Nada em " + nomeAnt : "";
      return Math.abs(v) < .05 ? "Igual a " + nomeAnt : (v > 0 ? "▲ " : "▼ ") + porCento(Math.abs(v)) + (v > 0 ? " a mais" : " a menos");
    }
    function quadro(rotulo, k, valor) { var v = variacao(k); return el("div", { class: "quadro", "data-quadro": k }, el("dt", null, rotulo, projeta && el("small", null, " (projeção)")), el("dd", null, el("b", null, valor), v && el("small", null, v))); }
    // Lista de barras de uma cor: o valor e a parte de cada linha ficam sempre escritos
    function barras(linhas) {
      var maior = linhas.reduce(function (t, l) { return Math.max(t, l[2]); }, 0);
      return el("ul", { class: "barras" }, linhas.map(function (l) {
        var barra = el("span", { class: "barra", "aria-hidden": "true" }, el("i")); barra.firstChild.style.width = (maior ? l[2] / maior * 100 : 0) + "%";
        return el("li", null, el("span", { class: "nome" }, l[0], el("small", null, l[1])), el("span", { class: "quanto" }, el("b", null, reais(l[2])), el("small", null, porCento(receita ? l[2] / receita * 100 : 0))), barra);
      }));
    }
    var formas = ["pix", "dinheiro", "credito", "debito", "cortesia", "maquina", "importado"].map(function (k) { var f = x.formas.filter(function (y) { return y.forma === k; })[0]; return [FORMAS[k], f ? f.atendimentos : 0, f ? +f.valor : 0, k]; })
      .filter(function (l) { return (l[3] !== "maquina" && l[3] !== "importado") || l[1]; }).sort(function (p, q) { return q[2] - p[2]; }).map(function (l) { return [l[0], l[1] === 1 ? "1 atendimento" : l[1] + " atendimentos", l[2]]; });
    var servicos = x.servicos.map(function (s) { return [s.nome, s.quantidade + (s.extras ? (s.quantidade === 1 ? " item" : " itens") : s.quantidade === 1 ? " vez" : " vezes"), +s.valor]; }), corta = servicos.length > 5 && !rel.todos;
    return [
      x.atual && x.futuros.horarios > 0 && el("div", { class: "marcas" }, el("label", null, el("input", { type: "checkbox", name: "futuros", checked: rel.futuros, onchange: function () { rel.futuros = this.checked; desenhar(); $("[name=futuros]").focus(); } }), "Incluir " + (x.futuros.horarios === 1 ? "1 horário futuro" : "os " + x.futuros.horarios + " horários futuros") + " do mês (projeção)")),
      projeta && el("p", { class: "alerta projecao" }, "Projeção: " + reais(receita) + " já recebidos + " + reais(+x.futuros.valor) + " de horários marcados que ainda não aconteceram."),
      x.sem_registro > 0 && el("p", { class: "alerta" }, (x.sem_registro === 1 ? "1 horário já passou" : x.sem_registro + " horários já passaram") + " sem presença ou pagamento registrado, e " + (x.sem_registro === 1 ? "está" : "estão") + " fora da receita. Registre na Agenda."),
      el("dl", { class: "quadros" }, quadro("Receita", "receita", reais(agora.receita)), quadro("Atendimentos", "atendimentos", String(agora.atendimentos)), quadro("Clientes atendidos", "clientes", String(agora.clientes)), quadro("Horas atendidas", "minutos", duracaoTexto(agora.minutos))),
      el("p", { class: "nota" }, "Comparado com " + nomeAnt + (parcial ? ", até o dia " + diaAnt : " inteiro") + ". Receita é o que foi pago nos horários deste mês."),
      !a.atendimentos ? el("p", { class: "vazio" }, "Nenhum atendimento registrado neste mês.") : el("section", { class: "grupo", "data-formas": true }, el("h2", null, "Receita por forma de pagamento"), barras(formas)),
      a.atendimentos ? el("section", { class: "grupo", "data-servicos": true }, el("h2", null, corta ? "Top 5 em receita por serviço" : "Receita por serviço"), barras(corta ? servicos.slice(0, 5) : servicos),
        servicos.length > 5 && el("button", { type: "button", class: "botao leve", "data-todos": true, onclick: function () { rel.todos = !rel.todos; desenhar(); $("[data-todos]").focus(); } }, rel.todos ? "Ver só os 5 primeiros" : "Ver todos (" + servicos.length + ")"),
        el("p", { class: "nota" }, "Quando o horário tem mais de um serviço, o valor pago é dividido pelo preço de cada um.")) : null
    ].filter(Boolean);
  }

  /* ---------- Despesas e Performance (PIVA-08, Fase 5) ---------- */
  var FORMAS_DESPESA = [["", "Não informar"], ["pix", "Pix"], ["dinheiro", "Dinheiro"], ["debito", "Débito"], ["credito", "Crédito"], ["boleto", "Boleto"], ["transferencia", "Transferência"]];
  // Busca uma visão de Relatórios; resposta atrasada ou de outra visão não entra
  function buscarVisao(nome, corpo, guarda) {
    var n = ++pedidoRel, v = vez, r = rel;
    function chegou() { if (aba !== "relatorios") return; var a = document.activeElement, k = tela.contains(a) && (a.dataset.r ? "[data-r=" + a.dataset.r + "]" : a.dataset.rel ? "[data-rel=" + a.dataset.rel + "]" : ""); desenhar(); if (k) { var b = $(k); if (b) (b.disabled ? $("[data-r=a]") : b).focus(); } }
    rpc(nome, Object.assign({ p_empresa: empresa }, corpo)).then(function (x) {
      if (n !== pedidoRel || v !== vez || r !== rel) return;
      if (x.ok) r[guarda] = x; else r.erro = ERROS[x.erro] || ERROS.falha;
      chegou();
    }).catch(function (e) { if (n !== pedidoRel || v !== vez || r !== rel) return; r.erro = "Não foi possível carregar agora."; chegou(); problema(e); });
  }
  function esperando(texto, buscarDeNovo) {
    if (rel.erro) return [el("p", { class: "alerta" }, rel.erro), el("button", { type: "button", class: "texto", onclick: function () { rel.erro = ""; desenhar(); } }, "Tentar de novo")];
    buscarDeNovo(); return [el("p", { role: "status" }, texto)];
  }
  function passador(titulo, antes, depois, limite, ir) {
    function vai(k, b) { return function () { rel.erro = ""; ir(k); desenhar(); var x = $("[data-r=" + b + "]"); (x.disabled ? $("[data-r=a]") : x).focus(); }; }
    return el("div", { class: "mes" }, el("button", { type: "button", "data-r": "a", "aria-label": antes, onclick: vai(-1, "a") }, "‹"), el("h2", null, titulo), el("button", { type: "button", "data-r": "p", "aria-label": depois, disabled: limite, onclick: vai(1, "p") }, "›"));
  }
  function telaDespesas() {
    var x = rel.desp, caixa = el("div", { class: "relatorios", "data-despesas": rel.mesDesp }, passador(civil({ month: "long", year: "numeric" }, rel.mesDesp + "-01"), "Mês anterior", "Próximo mês", rel.mesDesp >= mesMais(hoje().slice(0, 7), 12), function (k) { rel.mesDesp = mesMais(rel.mesDesp, k); rel.desp = null; }));
    if (rel.erro || !x) { caixa.append.apply(caixa, esperando("Buscando as despesas…", function () { buscarVisao("despesas", { p_mes: rel.mesDesp }, "desp"); })); return [caixa]; }
    var total = +x.total, maior = x.por_categoria.reduce(function (t, c) { return Math.max(t, +c.valor); }, 0);
    caixa.append(el("p", { class: "total-despesas" }, "Total do mês ", el("b", null, reais(total))),
      el("details", { class: "novo", "data-nova": true, open: rel.novaAberta, ontoggle: function () { if (rel && this.isConnected) rel.novaAberta = this.open; } }, el("summary", null, "Lançar despesa"), formDespesa(null)));
    if (!x.despesas.length) caixa.append(el("p", { class: "vazio" }, "Nenhuma despesa lançada neste mês."));
    else {
      if (x.por_categoria.length > 1) caixa.append(el("section", { class: "grupo", "data-categorias": true }, el("h2", null, "Por categoria"), el("ul", { class: "barras" }, x.por_categoria.map(function (c) {
        var barra = el("span", { class: "barra", "aria-hidden": "true" }, el("i")); barra.firstChild.style.width = +c.valor / maior * 100 + "%";
        return el("li", null, el("span", { class: "nome" }, c.categoria || "Sem categoria", el("small", null, c.quantidade === 1 ? "1 despesa" : c.quantidade + " despesas")), el("span", { class: "quanto" }, el("b", null, reais(+c.valor)), el("small", null, porCento(+c.valor / total * 100))), barra);
      }))));
      caixa.append(el("section", { class: "grupo", "data-lista": true }, el("h2", null, "Lançamentos"), x.despesas.map(cartaoDespesa)));
    }
    return [caixa];
  }
  function cartaoDespesa(e) {
    var forma = FORMAS_DESPESA.filter(function (f) { return f[0] && f[0] === e.forma; })[0], caixa = el("article", { class: "item despesa", "data-despesa": e.id }, el("div", null, el("div", { class: "linha-despesa" }, el("h3", null, e.descricao), el("b", null, reais(+e.valor))),
      el("p", null, [civil({ day: "2-digit", month: "2-digit" }, e.dia), e.categoria, forma && forma[1]].filter(Boolean).join(" · ")), e.obs && el("p", { class: "nota" }, e.obs),
      el("div", { class: "acoes" }, el("button", { type: "button", class: "texto", "aria-label": "Mudar " + e.descricao, onclick: function () { var f = $("form", caixa); if (f) return f.remove(); f = formDespesa(e); caixa.append(f); $("input", f).focus(); } }, "Mudar"),
        el("button", { type: "button", class: "texto perigo", "aria-label": "Apagar " + e.descricao, onclick: function () {
          var b = this; if (!window.confirm("Apagar “" + e.descricao + "”, de " + reais(+e.valor) + "? Ela sai das contas.")) return;
          b.disabled = true; rpc("apagar_despesa", { p_empresa: empresa, p_id: e.id }).then(function (r) { return carregar(r.ok ? "Despesa apagada." : ERROS[r.erro] || ERROS.falha); }).catch(function (x) { b.disabled = false; problema(x); });
        } }, "Apagar"))));
    return caixa;
  }
  function formDespesa(e) {
    var id = e ? e.id : crypto.randomUUID(), lista = "cat" + (++serie), h = hoje(), padrao = rel.mesDesp === h.slice(0, 7) ? h : rel.mesDesp + "-01";
    return form(function (f, c) {
      var v = dinheiro(c.valor.value), desc = c.descricao.value.trim(), erro = $(".erro", f);
      if (desc.length < 2) { erro.textContent = "Escreva o que foi. Exemplo: Conta de luz."; return c.descricao.focus(); }
      if (!v) { erro.textContent = "Confira o valor. Exemplo: 45,00."; return c.valor.focus(); }
      if (!c.dia.value) { erro.textContent = "Escolha o dia."; return c.dia.focus(); }
      enviar(f, "salvar_despesa", { p_id: id, p_dia: c.dia.value, p_descricao: desc, p_valor: v, p_categoria: c.categoria.value.trim() || null, p_forma: c.forma.value || null, p_obs: c.obs.value.trim() || null }, (e ? "Despesa atualizada: " : "Despesa lançada: ") + desc + ", " + reais(v) + ".", function () { rel.mesDesp = c.dia.value.slice(0, 7); });
    }, e ? "Salvar" : "Lançar", el("div", { class: "linha" }, campo("O que foi", "descricao", { maxlength: "120", value: e && e.descricao }), campo("Valor em reais", "valor", { inputmode: "decimal", value: e && (+e.valor).toFixed(2).replace(".", ",") }), campo("Dia", "dia", { type: "date", value: e ? e.dia : padrao })),
      el("div", { class: "linha" }, campo("Categoria", "categoria", { maxlength: "40", list: lista, value: e && e.categoria }, "(opcional)"), escolha("Forma de pagamento", "forma", FORMAS_DESPESA, e && e.forma || ""), campo("Observação", "obs", { maxlength: "300", value: e && e.obs }, "(opcional)")),
      el("datalist", { id: lista }, rel.desp.categorias.map(function (c) { return el("option", { value: c }); })));
  }
  function plural(n, um, varios) { return n + " " + (n === 1 ? um : varios); }
  function telaPerformance() {
    var x = rel.perf, h = hoje(), caixa = el("div", { class: "relatorios", "data-performance": rel.ano });
    function espera() { return esperando("Somando o ano…", function () { buscarVisao("performance", { p_ano: rel.ano }, "perf"); }); }
    if (!x) { caixa.append.apply(caixa, espera()); return [caixa]; }
    var ant = mesMais(h.slice(0, 7), -1), opcoes = [["mes", "Este mês", civil({ month: "long", year: "numeric" }, h)], ["anterior", "Mês anterior", civil({ month: "long", year: "numeric" }, ant + "-01")], ["este_ano", "Este ano", h.slice(0, 4)]], op = opcoes.filter(function (o) { return o[0] === rel.periodo; })[0], n = x[rel.periodo];
    function quadro(rotulo, k, valor, ruim) { return el("div", { class: "quadro" + (ruim ? " ruim" : ""), "data-quadro": k }, el("dt", null, rotulo), el("dd", null, el("b", null, valor))); }
    caixa.append(el("div", { class: "periodos", role: "group", "aria-label": "Período" }, opcoes.map(function (o) { return el("button", { type: "button", class: "botao leve", "data-periodo": o[0], "aria-pressed": String(rel.periodo === o[0]), onclick: function () { rel.periodo = o[0]; desenhar(); $("[data-periodo=" + o[0] + "]").focus(); } }, o[1]); })),
      el("h2", { "data-titulo": true }, op[2]),
      el("dl", { class: "quadros tres" }, quadro("Receita", "receita", reais(+n.receita)), quadro("Despesa", "despesa", reais(+n.despesa)), quadro("Lucro", "lucro", reais(+n.lucro), +n.lucro < 0)),
      el("dl", { class: "quadros" }, quadro("Dias trabalhados", "dias", String(n.dias)), quadro("Atendimentos", "atendimentos", String(n.atendimentos)), quadro("Clientes atendidos", "clientes", String(n.clientes)), quadro("Horas atendidas", "minutos", duracaoTexto(n.minutos))),
      el("p", { class: "nota" }, "Lucro é a receita menos as despesas lançadas. Repasse da equipe, vales e taxas do cartão só entram se você lançar como despesa."),
      el("section", { class: "retro", "data-retro": true }, passador("Retrospectiva de " + rel.ano, "Ano anterior", "Próximo ano", rel.ano >= +h.slice(0, 4), function (k) { rel.ano += k; }),
        // Trocar o ano só recarrega a retrospectiva
        rel.erro || x.ano !== rel.ano ? espera() : el("ul", { class: "meses" }, x.meses.map(function (m) { return linhaRetro(civil({ month: "long" }, m.mes + "-01"), m, m.mes > h.slice(0, 7)); }).concat([linhaRetro("Ano todo", x.total, false, true)]))));
    return [caixa];
  }
  function linhaRetro(nome, m, falta, total) {
    var vazio = !m.atendimentos && !+m.despesa;
    if (vazio && !total) return el("li", { class: "sem" }, el("b", null, nome), el("small", null, falta ? "Ainda não chegou" : "Sem movimento"));
    return el("li", { class: total ? "ano" : "" }, el("b", null, nome), el("dl", null, [["Receita", m.receita], ["Despesa", m.despesa], ["Lucro", m.lucro]].map(function (c) { return el("div", { class: c[0] === "Lucro" && +c[1] < 0 ? "ruim" : "" }, el("dt", null, c[0]), el("dd", null, reais(+c[1]))); })),
      el("small", null, [plural(m.dias, "dia", "dias"), plural(m.atendimentos, "atendimento", "atendimentos"), plural(m.clientes, "cliente", "clientes"), duracaoTexto(m.minutos)].join(" · ")));
  }

  function novoHorario() {
    var chave = crypto.randomUUID();
    return form(function (f, c) {
      var cods = escolhidos(f);
      if (!cods.length) { $(".erro", f).textContent = ERROS.servicos_invalidos; return; }
      enviar(f, "agendar", { p_chave: chave, p_servicos: cods, p_profissional: c.prof.value, p_inicio: c.dia.value + "T" + c.hora.value,
        p_nome: c.nome.value, p_telefone: c.fone.value, p_email: c.email.value || null, p_origem: c.origem.value }, "Horário marcado.", function () { if (c.dia.value.slice(0, 7) === mes) dia = c.dia.value; });
    }, "Marcar", el("p", null, "Vale fora do expediente. Se cair em cima de outro cliente, o painel pergunta antes e marca como encaixe."),
      el("div", { class: "linha" }, escolha("Profissional", "prof", ativos(), filtro || null), campo("Dia", "dia", { type: "date", value: dia }), campo("Hora", "hora", { type: "time" }), escolha("Pedido feito", "origem", [["painel", "No balcão ou telefone"], ["whatsapp", "Pelo WhatsApp"]])),
      escolherServicos([], null),
      el("div", { class: "linha" }, campo("Nome", "nome", { maxlength: "80" }), campo("Telefone com DDD", "fone", { type: "tel" }), campo("E-mail", "email", { type: "email" }, "(opcional)")));
  }
  function formServico(s) {
    return form(function (f, c) {
      var cod = s ? s.codigo : codigo(c.nome.value), preco = c.preco.value.trim().replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".");
      if (!s && d.servicos.some(function (x) { return x.codigo === cod; })) { $(".erro", f).textContent = "Já existe um serviço com esse nome."; return; }
      if (preco && !/^\d+(\.\d{1,2})?$/.test(preco)) { $(".erro", f).textContent = "Confira o preço. Exemplo: 45,00."; return; }
      enviar(f, "salvar_servico", { p_codigo: cod, p_nome: c.nome.value, p_categoria: c.categoria.value, p_duracao: c.duracao.value ? +c.duracao.value : null, p_preco: preco ? +preco : null, p_ativo: c.ativo.checked,
        p_profissionais: [].map.call(f.querySelectorAll("input[name=quem]:checked"), function (x) { return x.value; }) }, "Serviço salvo.");
    }, "Salvar serviço", campo("Nome", "nome", { value: s ? s.nome : null, maxlength: "120" }),
      el("div", { class: "linha" }, campo("Categoria", "categoria", { value: s ? s.categoria : null, maxlength: "80" }), campo("Duração", "duracao", { type: "number", min: "5", max: "600", value: s ? s.duracao_min : null }, "(min)"),
        campo("Preço em reais", "preco", { inputmode: "decimal", value: s && s.preco != null ? s.preco.toFixed(2).replace(".", ",") : null }, "(vazio = sob consulta)")),
      el("div", { class: "campo" }, el("b", null, "Quem faz"), el("div", { class: "marcas" }, d.profissionais.map(function (p) { return el("label", null, el("input", { type: "checkbox", name: "quem", value: p.codigo, checked: !s || s.profissionais.indexOf(p.codigo) > -1 }), p.nome); }))),
      el("div", { class: "marcas" }, el("label", null, el("input", { type: "checkbox", name: "ativo", checked: !s || s.ativo }), "Aparece no site")));
  }

  // Chegou pelo link de convite ou de nova senha? A sessão vem no endereço, que é limpo na hora.
  var chegada = new URLSearchParams(location.hash.slice(1));
  if (/^(invite|recovery)$/.test(chegada.get("tipo") || "") && chegada.get("convite")) {
    history.replaceState(null, "", location.pathname + location.search);
    guardar(null); convite = { type: chegada.get("tipo"), token_hash: chegada.get("convite") }; criarSenha();
  } else if (chegada.has("access_token") || chegada.has("error_code") || chegada.has("error")) {
    history.replaceState(null, "", location.pathname + location.search);
    if (chegada.has("access_token") && /^(invite|recovery|signup|magiclink)$/.test(chegada.get("type") || "")) {
      guardar({ access_token: chegada.get("access_token"), refresh_token: chegada.get("refresh_token"), expires_in: +chegada.get("expires_in") || 3600 });
      criarSenha();
    } else { guardar(null); dentro(false); $("#entrar .erro").textContent = VENCIDO; }
  } else if (sessao) entrar(); else dentro(false);
  // Voltou para a aba: busca o que entrou de novo, sem apagar o que está sendo digitado
  document.addEventListener("visibilitychange", function () { if (!document.hidden && sessao && d && aba === "agenda" && !tela.querySelector("details[open], .item form")) carregar(); });
})();
