// Wi-Fi ZinidTech: telas. As regras ficam em rede.js e o teste de velocidade em velocidade.js.
// Buscar redes, ver aparelhos e fazer ping de verdade (ICMP) usam o plugin Android "Wifi" (WifiPlugin.java).
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const R = window.Rede;
  const V = window.Velocidade;
  const esc = ZT.escapar;
  const CHAVE_HISTORICO = "zt-wifi-historico";
  const INTERVALO_BUSCA = 15000;

  const plugin = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Wifi) || null;
  const nativo = !!(ZT.nativo && plugin);

  // ---------- Ícones (traço 2 px, estilo do padrão ZinidTech) ----------
  const DESENHOS = {
    atualizar: '<path d="M20 11a8 8 0 0 0-14.9-4M4 4v4h4M4 13a8 8 0 0 0 14.9 4M20 20v-4h-4"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v.01M17 21h4v-4M14 21v-3"/>',
    roteador: '<rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 16.5h.01M11 16.5h.01M8 9a6 6 0 0 1 8 0M5 6a10 10 0 0 1 14 0"/>',
    celular: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
    computador: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    tv: '<rect x="2" y="5" width="20" height="13" rx="2"/><path d="M8 21h8M9 2l3 3 3-3"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    aparelho: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 9h6v6H9z"/>',
    wifi: '<path d="M2 8.5a15 15 0 0 1 20 0M5 12a10 10 0 0 1 14 0M8.5 15.5a5 5 0 0 1 7 0M12 19h.01"/>',
  };
  const icone = (nome) => (DESENHOS[nome] ? `<svg viewBox="0 0 24 24" aria-hidden="true">${DESENHOS[nome]}</svg>` : ZT.icone(nome));

  function iconeSinal(dbm) {
    const n = R.nivelSinal(dbm);
    const barras = [0, 1, 2, 3]
      .map((i) => `<rect class="${i < n.barras ? "acesa" : ""}" x="${2 + i * 5.5}" y="${18 - (i + 1) * 4}" width="4" height="${(i + 1) * 4 + 2}" rx="1"/>`)
      .join("");
    return `<span class="sinal ${n.classe}" title="${n.texto}"><svg viewBox="0 0 24 24" aria-hidden="true">${barras}</svg></span>`;
  }

  // ---------- Estado ----------
  let redes = [];
  let conectada = null;
  let infoRede = null; // { ip, prefixo, gateway, dns }
  let ultimaBusca = 0;
  let buscando = false;
  let tela = "redes";
  let filtroBanda = "";
  let bandaCanal = "2.4";
  let destinoPing = "";
  let destinoEscolhido = false; // até a pessoa escolher, o ping vai para o primeiro (o roteador, quando conhecido)
  let historico = ZT.carregar(CHAVE_HISTORICO, []);
  if (!Array.isArray(historico)) historico = [];

  $("abrir-qr").innerHTML = icone("qr");
  $("atualizar").innerHTML = icone("atualizar");
  document.querySelectorAll("[data-fechar]").forEach((b) => {
    b.innerHTML = ZT.icone("fechar");
    b.addEventListener("click", () => fecharFolha());
  });

  // ---------- Abas ----------
  function irPara(nova) {
    tela = nova;
    ["redes", "canais", "aparelhos", "testes"].forEach((t) => {
      $("tela-" + t).hidden = t !== tela;
      $("aba-" + t).setAttribute("aria-selected", String(t === tela));
    });
    $("atualizar").hidden = !(nativo && (tela === "redes" || tela === "canais"));
    if (tela === "canais") renderCanais();
    if ((tela === "redes" || tela === "canais") && Date.now() - ultimaBusca > INTERVALO_BUSCA) buscar();
    $("conteudo").scrollTop = 0;
  }
  document.querySelectorAll(".aba").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.tela)));

  function segmentos(id, aoEscolher) {
    const grupo = $(id);
    grupo.addEventListener("click", (e) => {
      const b = e.target.closest("button[role=radio]");
      if (!b) return;
      grupo.querySelectorAll("button[role=radio]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
      aoEscolher(b);
    });
  }
  segmentos("filtro-banda", (b) => { filtroBanda = b.dataset.banda; renderRedes(); });
  segmentos("filtro-canal", (b) => { bandaCanal = b.dataset.banda; renderCanais(); });

  // ---------- Busca de redes ----------
  function mostrarAvisoBusca(titulo, texto, acao) {
    $("aviso-busca").hidden = !titulo;
    if (!titulo) return;
    $("aviso-busca-titulo").textContent = titulo;
    $("aviso-busca-texto").textContent = texto;
    $("aviso-busca-acao").textContent = acao || "Tentar de novo";
  }
  $("aviso-busca-acao").addEventListener("click", () => buscar(true));

  async function buscar(manual) {
    if (!nativo || buscando) return;
    buscando = true;
    $("atualizar").classList.add("girando");
    if (!redes.length) $("resumo-busca").textContent = "Procurando redes…";
    try {
      const r = await plugin.buscarRedes();
      redes = R.organizar(r.redes || []);
      conectada = r.conectada || null;
      infoRede = r.rede || null;
      ultimaBusca = Date.now();
      mostrarAvisoBusca(null);
      if (manual && r.doCache) ZT.aviso("O Android limita as buscas a 4 a cada 2 minutos. Mostrando a última lista.");
    } catch (e) {
      const codigo = e && e.code;
      if (codigo === "SEM_PERMISSAO") {
        mostrarAvisoBusca("Falta a permissão de Wi-Fi", "Para ver as redes por perto o Android pede a permissão de dispositivos por perto (ou de localização nos Androids mais antigos). O app não guarda nem envia onde você está.", "Dar permissão");
      } else if (codigo === "LOCALIZACAO_DESLIGADA") {
        mostrarAvisoBusca("Ligue a localização", "Neste Android a busca de redes Wi-Fi só funciona com a localização ligada, nas configurações rápidas.", "Já liguei");
      } else if (codigo === "WIFI_DESLIGADO") {
        mostrarAvisoBusca("O Wi-Fi está desligado", "Ligue o Wi-Fi para ver as redes por perto.", "Já liguei");
      } else {
        mostrarAvisoBusca("Não consegui buscar as redes", (e && e.message) || "Tente de novo em alguns segundos.");
      }
    } finally {
      buscando = false;
      $("atualizar").classList.remove("girando");
      render();
    }
  }
  $("atualizar").addEventListener("click", () => buscar(true));

  // Busca de novo a cada 15 s com o app aberto nas telas de redes ou canais.
  setInterval(() => {
    if (document.visibilityState === "visible" && (tela === "redes" || tela === "canais") && $("folha-qr").hidden) buscar();
  }, INTERVALO_BUSCA);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - ultimaBusca > INTERVALO_BUSCA && (tela === "redes" || tela === "canais")) buscar();
  });

  // ---------- Tela: Redes ----------
  function etiquetas(r) {
    const partes = [`<span class="zt-etiqueta">Canal ${r.canal}</span>`, `<span>${R.nomeBanda(r.banda)}</span>`];
    if (r.largura && r.largura > 20) partes.push(`<span>${r.largura} MHz</span>`);
    partes.push(`<span>${esc(r.seguranca)}</span>`);
    const padrao = R.padraoWifi(r.padrao);
    if (padrao) partes.push(`<span>${padrao}</span>`);
    return partes.join("");
  }

  function renderConectada() {
    const el = $("conectada");
    if (!conectada || !conectada.bssid) {
      el.hidden = true;
      return;
    }
    const nome = R.nomeRede(conectada) || "Rede sem nome visível";
    const freq = conectada.frequencia;
    const linhas = [
      ["Sinal", `${conectada.nivel} dBm · ${R.nivelSinal(conectada.nivel).texto}`],
      ["Canal", freq ? `${R.canal(freq)} (${R.nomeBanda(R.banda(freq))})` : "–"],
      ["Velocidade do link", conectada.velocidade > 0 ? `${conectada.velocidade} Mbps` : "–"],
      ["IP do celular", infoRede && infoRede.ip ? infoRede.ip : "–"],
      ["Roteador", infoRede && infoRede.gateway ? infoRede.gateway : "–"],
      ["BSSID", conectada.bssid],
    ];
    el.innerHTML = `<div class="conectada-topo">${iconeSinal(conectada.nivel)}<div><span class="zt-rotulo">Ligado em</span><br><strong>${esc(nome)}</strong></div></div>
      <dl class="dados">${linhas.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>`;
    el.hidden = false;
  }

  function renderRedes() {
    const tem6 = redes.some((r) => r.banda === "6");
    $("filtro-banda").querySelector('[data-banda="6"]').hidden = !tem6;
    const lista = redes.filter((r) => !filtroBanda || r.banda === filtroBanda);
    const bssidLigado = conectada && conectada.bssid ? conectada.bssid.toLowerCase() : "";
    $("lista-redes").innerHTML = lista
      .map((r) => {
        const ligada = String(r.bssid || "").toLowerCase() === bssidLigado;
        const nome = r.nome ? esc(r.nome) : "Rede oculta";
        return `<li class="rede${ligada ? " ligada" : ""}">
          ${iconeSinal(r.nivel)}
          <span class="rede-nome${r.nome ? "" : " oculta"}">${nome}${ligada ? " · ligado" : ""}</span>
          <span class="rede-dbm">${r.nivel} dBm</span>
          <span class="rede-detalhes">${etiquetas(r)}</span>
          <span class="rede-bssid">${esc(r.bssid || "")}</span>
        </li>`;
      })
      .join("");
    if (!nativo) {
      $("resumo-busca").textContent = "";
      return;
    }
    if (!ultimaBusca) return;
    const n24 = redes.filter((r) => r.banda === "2.4").length;
    const n5 = redes.filter((r) => r.banda === "5").length;
    $("resumo-busca").textContent = redes.length
      ? `${redes.length} ${redes.length === 1 ? "rede" : "redes"} por perto: ${n24} em 2,4 GHz e ${n5} em 5 GHz${tem6 ? ", " + (redes.length - n24 - n5) + " em 6 GHz" : ""}. Atualiza sozinho.`
      : "Nenhuma rede encontrada por perto.";
  }

  // ---------- Tela: Canais ----------
  const CORES = ["#22C55E", "#60A5FA", "#F59E0B", "#C084FC", "#2DD4BF", "#F472B6", "#A3E635", "#FB923C", "#94A3B8"];

  function bssidMeu() {
    return conectada && conectada.bssid ? conectada.bssid : null;
  }

  function graficoCurvas(lista, melhor) {
    const W = 360, H = 180, topo = 14, base = 150, minC = -1, maxC = 15;
    const x = (c) => 16 + ((c - minC) / (maxC - minC)) * (W - 24);
    const y = (dbm) => base - ((Math.max(-100, Math.min(-30, dbm)) + 100) / 70) * (base - topo);
    const meu = bssidMeu();
    let svg = `<line class="eixo" x1="${x(minC)}" y1="${base}" x2="${x(maxC)}" y2="${base}"/>`;
    for (const d of [-90, -70, -50]) {
      svg += `<line class="eixo" x1="${x(minC)}" y1="${y(d)}" x2="${x(maxC)}" y2="${y(d)}" stroke-dasharray="2 4"/>`;
      svg += `<text class="rotulo" x="2" y="${y(d) + 4}">${d}</text>`;
    }
    for (let c = 1; c <= 13; c++) {
      svg += `<text class="rotulo${melhor && c === melhor ? " melhor" : ""}" x="${x(c)}" y="${base + 16}" text-anchor="middle">${c}</text>`;
    }
    const ordenadas = [...lista].sort((a, b) => a.nivel - b.nivel); // as fortes ficam por cima
    ordenadas.forEach((r, i) => {
      const minha = meu && r.bssid === meu;
      const cor = minha ? "#E32636" : CORES[i % CORES.length];
      const meia = r.largura >= 40 ? 4 : 2;
      const centro = r.largura >= 40 && r.centro0 ? R.canal(r.centro0) : r.canal;
      const yp = y(r.nivel);
      const ctrl = 2 * yp - base;
      svg += `<path class="curva${minha ? " minha" : ""}" d="M${x(centro - meia)} ${base} Q${x(centro)} ${ctrl} ${x(centro + meia)} ${base}" stroke="${cor}" fill="${cor}"/>`;
    });
    // Nome das 6 redes mais fortes, no pico de cada curva.
    [...lista].sort((a, b) => b.nivel - a.nivel).slice(0, 6).forEach((r) => {
      const minha = meu && r.bssid === meu;
      const cor = minha ? "#FFFFFF" : "#A1A1AA";
      const centro = r.largura >= 40 && r.centro0 ? R.canal(r.centro0) : r.canal;
      const nome = (r.nome || "oculta").slice(0, 14);
      svg += `<text class="nome-curva" x="${x(centro)}" y="${y(r.nivel) - 4}" text-anchor="middle" fill="${cor}">${esc(nome)}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`;
  }

  function graficoColunas(todos, melhor) {
    const W = 360, H = 170, base = 130, topo = 10;
    const passo = (W - 20) / todos.length;
    const maior = Math.max(1, ...todos.map((c) => c.nota));
    let svg = `<line class="eixo" x1="10" y1="${base}" x2="${W - 10}" y2="${base}"/>`;
    todos.forEach((c, i) => {
      const altura = c.nota > 0 ? Math.max(3, (c.nota / maior) * (base - topo)) : 0;
      const cx = 10 + i * passo + passo / 2;
      const classe = c.canal === melhor ? "melhor" : c.dfs ? "dfs" : "";
      if (altura) svg += `<rect class="coluna-canal ${classe}" x="${cx - passo * 0.35}" y="${base - altura}" width="${passo * 0.7}" height="${altura}" rx="2"/>`;
      if (c.canal === melhor) svg += `<rect class="coluna-canal melhor" x="${cx - passo * 0.35}" y="${base - 3}" width="${passo * 0.7}" height="3" rx="1"/>`;
      svg += `<text class="rotulo${c.canal === melhor ? " melhor" : ""}" x="${cx}" y="${base + 10}" transform="rotate(-60 ${cx} ${base + 10})" text-anchor="end">${c.canal}</text>`;
    });
    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">${svg}</svg>`;
  }

  function classeNota(nota) {
    return nota < 0.3 ? "livre" : nota < 1.2 ? "media" : "cheia";
  }

  function barraCanal(c, melhor) {
    const largura = Math.min(100, Math.round((c.nota / 2.5) * 100));
    const texto = c.redes ? `${c.redes} ${c.redes === 1 ? "rede" : "redes"}` : "livre";
    return `<li class="barra-item${c.canal === melhor ? " melhor" : ""}">
      <span class="barra-nome">Canal ${c.canal}</span>
      <div class="barra-trilho"><div class="barra-cheia ${classeNota(c.nota)}" style="width:${Math.max(2, largura)}%"></div></div>
      <span class="barra-valor">${texto}${c.dfs ? " · DFS" : ""}</span>
    </li>`;
  }

  function renderCanais() {
    const meu = bssidMeu();
    const minha = meu ? redes.find((r) => r.bssid === meu) : null;
    const rec = $("recomendacao");
    if (!nativo || !ultimaBusca) {
      rec.innerHTML = `<span class="zt-rotulo">Melhor canal</span><p class="zt-apoio">${nativo ? "Procurando redes…" : "Disponível no app Android."}</p>`;
      $("grafico").innerHTML = "";
      $("barras-canais").innerHTML = "";
      $("grafico-legenda").textContent = "";
      return;
    }
    if (bandaCanal === "2.4") {
      const lista = redes.filter((r) => r.banda === "2.4");
      const { melhor, todos } = R.melhorCanal24(redes, meu);
      let texto = melhor.redes ? `${melhor.redes} ${melhor.redes === 1 ? "rede alcança" : "redes alcançam"} esse canal, e é onde elas atrapalham menos.` : "Nenhuma rede por perto usa esse canal.";
      if (minha) {
        texto += minha.canal === melhor.canal
          ? ` Sua rede já está no canal ${minha.canal}.`
          : ` Sua rede está no canal ${minha.canal}. Trocar para o ${melhor.canal} no roteador deve diminuir a interferência.`;
      }
      rec.innerHTML = `<span class="zt-rotulo">Melhor canal em 2,4 GHz</span><span class="numero">${melhor.canal}<span class="zt-ponto">.</span></span>
        <p class="zt-apoio">${esc(texto)} Em 2,4 GHz use só 1, 6 ou 11, com largura de 20 MHz.</p>`;
      $("grafico-titulo").textContent = "Redes por canal";
      $("grafico").innerHTML = graficoCurvas(lista, melhor.canal);
      $("grafico").setAttribute("aria-label", `${lista.length} redes em 2,4 GHz, desenhadas pelo canal e pelo sinal`);
      $("grafico-legenda").textContent = lista.length
        ? "Cada curva é uma rede: a largura é a faixa que ela ocupa e a altura é a força do sinal (dBm)." + (minha ? " A sua está em vermelho." : "")
        : "Nenhuma rede de 2,4 GHz por perto.";
      $("barras-canais").innerHTML = todos.map((c) => barraCanal(c, melhor.canal)).join("");
    } else {
      const { melhor, melhorDfs, todos } = R.melhorCanal5(redes, meu);
      const n5 = redes.filter((r) => r.banda === "5").length;
      let texto = melhor.redes ? `É o canal sem DFS com menos interferência (${melhor.redes} ${melhor.redes === 1 ? "rede" : "redes"}).` : "Nenhuma rede por perto usa esse canal, e ele não precisa de DFS.";
      if (melhorDfs && melhorDfs.nota < melhor.nota) texto += ` Se o seu roteador aceitar DFS, o canal ${melhorDfs.canal} está ainda mais livre.`;
      if (minha) texto += minha.canal === melhor.canal ? ` Sua rede já está no canal ${minha.canal}.` : ` Sua rede está no canal ${minha.canal}.`;
      rec.innerHTML = `<span class="zt-rotulo">Melhor canal em 5 GHz</span><span class="numero">${melhor.canal}<span class="zt-ponto">.</span></span>
        <p class="zt-apoio">${esc(texto)}</p>`;
      $("grafico-titulo").textContent = "Ocupação por canal";
      $("grafico").innerHTML = graficoColunas(todos, melhor.canal);
      $("grafico").setAttribute("aria-label", `${n5} redes em 5 GHz, ocupação de cada canal`);
      $("grafico-legenda").textContent = n5
        ? "Coluna mais alta é canal mais cheio, contando a largura de cada rede (40, 80 ou 160 MHz). Os cinza-escuros são canais DFS."
        : "Nenhuma rede de 5 GHz por perto.";
      const mostrar = todos.filter((c) => !c.dfs || c.redes || (melhorDfs && c.canal === melhorDfs.canal));
      $("barras-canais").innerHTML = mostrar.map((c) => barraCanal(c, melhor.canal)).join("");
    }
  }

  // ---------- Tela: Aparelhos ----------
  const ICONE_APARELHO = { "Este aparelho": "celular", "Roteador": "roteador", "iPhone ou iPad": "celular", "Câmera": "camera", "Chromecast ou TV": "tv", "Computador": "computador" };

  function renderAparelhos(r) {
    const lista = R.ordenarIps(r.aparelhos || []);
    $("lista-aparelhos").innerHTML = lista
      .map((a) => {
        const tipo = R.descreverAparelho(a, r.gateway, r.meuIp);
        const nome = a.nome && a.nome !== a.ip ? a.nome : tipo || "Aparelho";
        const portas = (a.portas || []).map((p) => R.PORTAS[p]).filter(Boolean);
        const sub = [tipo && tipo !== nome ? tipo : "", portas.length ? "responde: " + [...new Set(portas)].join(", ") : ""].filter(Boolean).join(" · ");
        return `<li class="aparelho"><span class="icone-item">${icone(ICONE_APARELHO[tipo] || "aparelho")}</span>
          <strong>${esc(nome)}</strong><span class="ip">${esc(a.ip)}</span>
          <small>${esc(sub || "respondeu na rede")}</small></li>`;
      })
      .join("");
    $("aparelhos-info").textContent = `${lista.length} ${lista.length === 1 ? "aparelho encontrado" : "aparelhos encontrados"} em ${r.faixa || "sua rede"}.`;
    $("aparelhos-dica").hidden = false;
  }

  let progressoOuvinte = null;
  $("buscar-aparelhos").addEventListener("click", async () => {
    if (!nativo) return;
    const botao = $("buscar-aparelhos");
    botao.disabled = true;
    botao.textContent = "Procurando…";
    $("aparelhos-progresso").hidden = false;
    $("aparelhos-barra").style.width = "0%";
    try {
      if (!progressoOuvinte && plugin.addListener) {
        progressoOuvinte = await plugin.addListener("progressoAparelhos", (p) => {
          $("aparelhos-barra").style.width = Math.round((100 * p.feitos) / Math.max(1, p.total)) + "%";
        });
      }
      const r = await plugin.buscarAparelhos();
      renderAparelhos(r);
    } catch (e) {
      $("aparelhos-info").textContent = e && e.code === "SEM_WIFI" ? "O celular não está ligado numa rede Wi-Fi." : (e && e.message) || "Não consegui procurar os aparelhos.";
    } finally {
      botao.disabled = false;
      botao.textContent = "Procurar de novo";
      $("aparelhos-progresso").hidden = true;
    }
  });

  // ---------- Tela: Testes ----------
  function destinos() {
    if (!nativo) return [{ id: "http", nome: "Internet (HTTP)" }];
    const lista = [];
    if (infoRede && infoRede.gateway) lista.push({ id: infoRede.gateway, nome: "Roteador" });
    lista.push({ id: "8.8.8.8", nome: "Google 8.8.8.8" }, { id: "1.1.1.1", nome: "Cloudflare 1.1.1.1" }, { id: "outro", nome: "Outro" });
    return lista;
  }

  function renderDestinos() {
    const lista = destinos();
    if (!destinoEscolhido || !lista.some((d) => d.id === destinoPing)) destinoPing = lista[0].id;
    $("destinos").innerHTML = lista
      .map((d) => `<button type="button" role="radio" data-destino="${esc(d.id)}" aria-checked="${d.id === destinoPing}">${esc(d.nome)}</button>`)
      .join("");
    $("destino-outro").hidden = destinoPing !== "outro";
  }
  segmentos("destinos", (b) => {
    destinoPing = b.dataset.destino;
    destinoEscolhido = true;
    $("destino-outro").hidden = destinoPing !== "outro";
    if (destinoPing === "outro") $("destino-outro").focus();
  });

  function grafico(tempos, enviados) {
    const W = 300, H = 48;
    if (!tempos.length) return "";
    const maior = Math.max(...tempos.filter((t) => t !== null), 1);
    const n = Math.max(enviados, tempos.length);
    const x = (i) => (n > 1 ? (i / (n - 1)) * (W - 4) + 2 : W / 2);
    const pontos = [], perdidos = [];
    tempos.forEach((t, i) => {
      if (t === null) perdidos.push(`<circle class="perdido" cx="${x(i)}" cy="${H - 4}" r="3"/>`);
      else pontos.push(`${x(i).toFixed(1)},${(H - 4 - (t / maior) * (H - 10)).toFixed(1)}`);
    });
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pontos.join(" ")}"/>${perdidos.join("")}</svg>`;
  }

  $("testar-ping").addEventListener("click", async () => {
    const botao = $("testar-ping");
    let destino = destinoPing;
    if (destino === "outro") {
      destino = $("destino-outro").value.trim();
      if (!R.destinoValido(destino)) {
        $("p-estado").textContent = "Digite um IP (ex.: 192.168.0.1) ou um endereço (ex.: google.com).";
        return;
      }
    }
    botao.disabled = true;
    ["p-media", "p-jitter", "p-perda"].forEach((id) => ($(id).textContent = "–"));
    $("p-grafico").innerHTML = "";
    $("p-estado").textContent = "Testando…";
    try {
      let tempos, enviados;
      if (destino === "http") {
        tempos = await V.latencia(10);
        enviados = tempos.length;
      } else {
        const r = await plugin.ping({ destino, quantidade: 10 });
        enviados = r.enviados || 10;
        tempos = r.tempos || [];
        if (r.erro && !tempos.length) throw new Error(r.erro);
      }
      const s = R.estatistica(tempos, enviados);
      $("p-media").textContent = R.formatarMs(s.media);
      $("p-jitter").textContent = R.formatarMs(s.jitter);
      $("p-perda").textContent = s.perda === null ? "–" : String(s.perda);
      const serie = tempos.concat(Array(Math.max(0, enviados - tempos.length)).fill(null));
      $("p-grafico").innerHTML = grafico(serie, enviados);
      $("p-estado").textContent = s.recebidos
        ? `${s.recebidos} de ${s.enviados} respostas. Mínimo ${R.formatarMs(s.min)} ms, máximo ${R.formatarMs(s.max)} ms.`
        : "Nenhuma resposta. O destino pode estar fora do ar ou bloquear ping.";
    } catch (e) {
      $("p-estado").textContent = destino === "http" ? "Não consegui falar com o servidor de teste. Confira a internet." : (e && e.message) || "Não consegui fazer o ping.";
    } finally {
      botao.disabled = false;
    }
  });

  let testeAtivo = null;
  $("testar-velocidade").addEventListener("click", async () => {
    const botao = $("testar-velocidade");
    if (testeAtivo) {
      testeAtivo.abort();
      return;
    }
    testeAtivo = new AbortController();
    botao.textContent = "Parar";
    ["v-down", "v-up", "v-lat"].forEach((id) => { $(id).textContent = "–"; $(id).classList.remove("ativo"); });
    const NOMES = { latencia: "Medindo a latência…", download: "Medindo o download…", upload: "Medindo o upload…" };
    try {
      const r = await V.testar((fase, valor) => {
        $("v-estado").textContent = NOMES[fase];
        ["v-down", "v-up", "v-lat"].forEach((id) => $(id).classList.remove("ativo"));
        if (fase === "latencia") { $("v-lat").classList.add("ativo"); if (valor) $("v-lat").textContent = R.formatarMs(R.mediana([valor.media])); }
        if (fase === "download") { $("v-down").classList.add("ativo"); $("v-down").textContent = R.formatarMbps(valor); }
        if (fase === "upload") { $("v-up").classList.add("ativo"); $("v-up").textContent = R.formatarMbps(valor); }
      }, testeAtivo.signal);
      ["v-down", "v-up", "v-lat"].forEach((id) => $(id).classList.remove("ativo"));
      $("v-lat").textContent = R.formatarMs(r.latencia);
      $("v-down").textContent = R.formatarMbps(r.download);
      $("v-up").textContent = R.formatarMbps(r.upload);
      const mb = Math.round(r.bytes / 1e6);
      $("v-estado").textContent = `Pronto. O teste usou uns ${mb} MB.`;
      historico.unshift({
        quando: Date.now(),
        rede: conectada ? R.nomeRede(conectada) : "",
        down: r.download, up: r.upload, lat: r.latencia,
      });
      historico = historico.slice(0, 20);
      ZT.salvar(CHAVE_HISTORICO, historico);
      renderHistorico();
    } catch (e) {
      ["v-down", "v-up", "v-lat"].forEach((id) => $(id).classList.remove("ativo"));
      $("v-estado").textContent = e && e.name === "AbortError" ? "Teste parado." : "Não consegui falar com o servidor de teste. Confira a internet e tente de novo.";
    } finally {
      testeAtivo = null;
      botao.textContent = "Testar de novo";
    }
  });

  function renderHistorico() {
    $("bloco-historico").hidden = !historico.length;
    $("historico").innerHTML = historico
      .map((h) => `<li><span>${esc(h.rede || "Internet")}</span><strong>↓ ${R.formatarMbps(h.down)} · ↑ ${R.formatarMbps(h.up)} Mbps</strong>
        <small>${ZT.dataCurta(h.quando)} · latência ${R.formatarMs(h.lat)} ms</small></li>`)
      .join("");
  }
  $("limpar-historico").addEventListener("click", () => {
    const antigo = historico;
    historico = [];
    ZT.salvar(CHAVE_HISTORICO, historico);
    renderHistorico();
    ZT.aviso("Histórico apagado.", "Desfazer", () => { historico = antigo; ZT.salvar(CHAVE_HISTORICO, historico); renderHistorico(); });
  });

  // ---------- QR code do Wi-Fi ----------
  function abrirFolha() {
    $("folha-qr").hidden = false;
    if (!$("qr-ssid").value && conectada) $("qr-ssid").value = R.nomeRede(conectada);
    const minha = conectada && conectada.bssid ? redes.find((r) => r.bssid === conectada.bssid) : null;
    if (minha) $("qr-tipo").value = minha.seguranca.startsWith("Aberta") ? "nopass" : minha.seguranca === "WEP" ? "WEP" : "WPA";
    $("qr-senha").disabled = $("qr-tipo").value === "nopass";
    if (window.matchMedia("(hover: hover)").matches) setTimeout(() => $("qr-ssid").focus(), 50);
  }
  function fecharFolha() {
    $("folha-qr").hidden = true;
    $("qr-senha").value = ""; // a senha não fica guardada
    $("qr-resultado").hidden = true;
    $("qr-imagem").innerHTML = "";
  }
  $("abrir-qr").addEventListener("click", abrirFolha);
  $("qr-mostrar").addEventListener("change", () => ($("qr-senha").type = $("qr-mostrar").checked ? "text" : "password"));
  $("qr-tipo").addEventListener("change", () => ($("qr-senha").disabled = $("qr-tipo").value === "nopass"));
  $("qr-salvar").hidden = nativo; // no Android, mostre a tela para a outra pessoa
  let qrUrl = "";
  $("form-qr").addEventListener("submit", (e) => {
    e.preventDefault();
    let texto;
    try {
      texto = R.textoQRWifi({ ssid: $("qr-ssid").value, senha: $("qr-senha").value, tipo: $("qr-tipo").value, oculta: $("qr-oculta").checked });
    } catch (erro) {
      ZT.aviso(erro.message);
      return;
    }
    qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
    const qr = qrcode(0, "M");
    qr.addData(texto, "Byte");
    qr.make();
    qrUrl = qr.createDataURL(10, 0);
    $("qr-imagem").innerHTML = `<img src="${qrUrl}" alt="QR code da rede ${esc($("qr-ssid").value)}">`;
    $("qr-resultado").hidden = false;
    $("qr-resultado").scrollIntoView({ behavior: "smooth", block: "center" });
  });
  $("qr-salvar").addEventListener("click", () => {
    if (!qrUrl) return;
    const a = document.createElement("a");
    a.href = qrUrl;
    a.download = "wifi-" + ($("qr-ssid").value || "rede").replace(/[^\w-]+/g, "_").slice(0, 40) + ".gif";
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  // ---------- Teclado e botão voltar ----------
  function fecharAberto() {
    if (!$("folha-qr").hidden) { fecharFolha(); return true; }
    return false;
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharAberto(); });
  if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
    window.Capacitor.Plugins.App.addListener("backButton", () => {
      if (!fecharAberto()) window.Capacitor.Plugins.App.exitApp();
    });
  }

  // ---------- Começo ----------
  function render() {
    renderConectada();
    renderRedes();
    renderDestinos();
    if (tela === "canais") renderCanais();
  }

  $("aviso-web").hidden = nativo;
  if (!nativo) {
    // Sem o plugin Android: as telas de redes, canais e aparelhos ficam só com o aviso, e o app abre nos testes.
    $("buscar-aparelhos").hidden = true;
    $("aparelhos-info").textContent = "Disponível no app Android.";
    $("filtro-banda").hidden = true;
    $("filtro-canal").hidden = true;
  }
  render();
  renderHistorico();
  irPara(nativo ? "redes" : "testes");
  window.__wifi = { estado: () => ({ redes, conectada, infoRede, historico, tela }), definirRedes: (r) => { redes = R.organizar(r.redes || []); conectada = r.conectada || null; infoRede = r.rede || null; ultimaBusca = Date.now(); render(); } };
})();
