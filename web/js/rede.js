// Regras do app Wi-Fi, sem tela: canal e banda pela frequência, qualidade do sinal, segurança,
// ocupação dos canais, melhor canal para o roteador, estatística do ping e texto do QR code do Wi-Fi.
// Usado pelo app (window.Rede) e pelos testes.
(function (raiz) {
  "use strict";

  // ---------- Frequência, canal e banda ----------
  function banda(freq) {
    if (freq >= 2400 && freq < 2500) return "2.4";
    if (freq >= 4900 && freq < 5900) return "5";
    if (freq >= 5925 && freq < 7125) return "6";
    return "";
  }

  function nomeBanda(b) {
    return { "2.4": "2,4 GHz", "5": "5 GHz", "6": "6 GHz" }[b] || "?";
  }

  function canal(freq) {
    if (freq === 2484) return 14;
    if (freq >= 2412 && freq <= 2472) return Math.round((freq - 2407) / 5);
    if (freq >= 4900 && freq < 5900) return Math.round((freq - 5000) / 5);
    if (freq === 5935) return 2;
    if (freq >= 5950 && freq < 7125) return Math.round((freq - 5950) / 5);
    return 0;
  }

  // Canais de 5 GHz que exigem DFS (o roteador precisa sair do canal se detectar radar).
  function dfs(c) {
    return c >= 52 && c <= 144;
  }

  // Canais de 20 MHz ocupados por uma rede, considerando a largura (40, 80, 160 MHz).
  function canaisOcupados(r) {
    const c = canal(r.frequencia);
    const largura = r.largura || 20;
    if (banda(r.frequencia) === "2.4" || largura <= 20 || !r.centro0) return [c];
    const centro = canal(r.centro0);
    const meia = largura / 10; // em canais de 5 MHz: 40 MHz cobre o centro ± 4
    const lista = [];
    for (let k = centro - meia + 2; k <= centro + meia - 2; k += 4) lista.push(k);
    return lista.length ? lista : [c];
  }

  // ---------- Sinal ----------
  // -100 dBm ou menos = 0%, -50 dBm ou mais = 100%.
  function qualidade(dbm) {
    const n = Number(dbm);
    if (!isFinite(n)) return 0;
    return Math.max(0, Math.min(100, Math.round(2 * (n + 100))));
  }

  function nivelSinal(dbm) {
    if (dbm >= -55) return { texto: "Ótimo", classe: "otimo", barras: 4 };
    if (dbm >= -67) return { texto: "Bom", classe: "bom", barras: 3 };
    if (dbm >= -75) return { texto: "Regular", classe: "regular", barras: 2 };
    return { texto: "Fraco", classe: "fraco", barras: 1 };
  }

  // ---------- Segurança ----------
  function seguranca(cap) {
    const c = String(cap || "").toUpperCase();
    if (c.includes("EAP")) return "Empresarial";
    if (c.includes("SAE") && (c.includes("PSK") || c.includes("RSN-PSK"))) return "WPA2/WPA3";
    if (c.includes("SAE")) return "WPA3";
    if (c.includes("OWE")) return "Aberta (protegida)";
    if (c.includes("RSN") || c.includes("WPA2")) return "WPA2";
    if (c.includes("WPA")) return "WPA";
    if (c.includes("WEP")) return "WEP";
    return "Aberta";
  }

  function padraoWifi(n) {
    return { 4: "Wi-Fi 4", 5: "Wi-Fi 5", 6: "Wi-Fi 6", 7: "WiGig", 8: "Wi-Fi 7" }[n] || "";
  }

  function nomeRede(r) {
    const s = String(r.ssid || "").replace(/^"|"$/g, "");
    return s && s !== "<unknown ssid>" ? s : "";
  }

  // Junta os dados de cada rede vista na busca, sem repetir o mesmo BSSID, da mais forte para a mais fraca.
  function organizar(redes) {
    const porBssid = new Map();
    for (const r of redes || []) {
      if (!r || !isFinite(r.frequencia) || !isFinite(r.nivel)) continue;
      const chave = String(r.bssid || "").toLowerCase() || Math.random().toString(36);
      const atual = porBssid.get(chave);
      if (!atual || r.nivel > atual.nivel) porBssid.set(chave, r);
    }
    return [...porBssid.values()]
      .map((r) => ({
        ...r,
        bssid: String(r.bssid || "").toLowerCase(),
        nome: nomeRede(r),
        canal: canal(r.frequencia),
        banda: banda(r.frequencia),
        seguranca: seguranca(r.capacidades),
        qualidade: qualidade(r.nivel),
      }))
      .filter((r) => r.banda)
      .sort((a, b) => b.nivel - a.nivel);
  }

  // ---------- Canais ----------
  // Peso de uma rede vizinha no canal: quanto mais forte, mais atrapalha. -90 dBm quase nada, -40 dBm muito.
  function peso(dbm) {
    return Math.max(0, Math.min(1, (dbm + 95) / 55));
  }

  // Em 2,4 GHz um canal de 20 MHz se sobrepõe aos 4 canais de cada lado.
  function interferencia24(redes, c, ignorar) {
    let total = 0;
    for (const r of redes) {
      if (r.banda !== "2.4" || (ignorar && r.bssid === ignorar)) continue;
      const largura = r.largura || 20;
      const distancia = Math.abs(r.canal - c);
      const alcance = largura >= 40 ? 7 : 5;
      if (distancia < alcance) total += peso(r.nivel) * (1 - distancia / alcance);
    }
    return total;
  }

  // Melhor canal de 2,4 GHz entre 1, 6 e 11 (os únicos que não se sobrepõem), sem contar a rede do próprio roteador.
  function melhorCanal24(redes, ignorarBssid) {
    const lista = [1, 6, 11].map((c) => ({
      canal: c,
      nota: interferencia24(redes, c, ignorarBssid),
      redes: redes.filter((r) => r.banda === "2.4" && r.bssid !== ignorarBssid && Math.abs(r.canal - c) < 5).length,
    }));
    lista.sort((a, b) => a.nota - b.nota || a.canal - b.canal);
    return { melhor: lista[0], todos: [...lista].sort((a, b) => a.canal - b.canal) };
  }

  const CANAIS_5 = [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144, 149, 153, 157, 161, 165];

  function ocupacao5(redes, ignorarBssid) {
    const mapa = new Map(CANAIS_5.map((c) => [c, { canal: c, nota: 0, redes: 0, dfs: dfs(c) }]));
    for (const r of redes) {
      if (r.banda !== "5" || r.bssid === ignorarBssid) continue;
      for (const c of canaisOcupados(r)) {
        const item = mapa.get(c);
        if (item) {
          item.nota += peso(r.nivel);
          item.redes += 1;
        }
      }
    }
    return [...mapa.values()];
  }

  // Melhor canal de 5 GHz: o menos ocupado entre os que não precisam de DFS; mostra também o melhor com DFS.
  function melhorCanal5(redes, ignorarBssid) {
    const todos = ocupacao5(redes, ignorarBssid);
    const ordenar = (lista) => [...lista].sort((a, b) => a.nota - b.nota || a.redes - b.redes || a.canal - b.canal);
    return {
      melhor: ordenar(todos.filter((c) => !c.dfs))[0],
      melhorDfs: ordenar(todos.filter((c) => c.dfs))[0],
      todos,
    };
  }

  function canaisDe(redes, b) {
    const mapa = new Map();
    for (const r of redes) {
      if (r.banda !== b) continue;
      mapa.set(r.canal, (mapa.get(r.canal) || 0) + 1);
    }
    return mapa;
  }

  // ---------- Ping ----------
  function estatistica(tempos, enviados) {
    const t = (tempos || []).filter((x) => isFinite(x));
    const env = Math.max(enviados || 0, t.length);
    if (!t.length) return { min: null, media: null, max: null, jitter: null, perda: env ? 100 : null, recebidos: 0, enviados: env };
    const soma = t.reduce((a, b) => a + b, 0);
    let variacao = 0;
    for (let i = 1; i < t.length; i++) variacao += Math.abs(t[i] - t[i - 1]);
    return {
      min: Math.min(...t),
      media: soma / t.length,
      max: Math.max(...t),
      jitter: t.length > 1 ? variacao / (t.length - 1) : 0,
      perda: env ? Math.round((100 * (env - t.length)) / env) : 0,
      recebidos: t.length,
      enviados: env,
    };
  }

  function mediana(lista) {
    const t = [...lista].filter((x) => isFinite(x)).sort((a, b) => a - b);
    if (!t.length) return null;
    const m = Math.floor(t.length / 2);
    return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
  }

  // Destino de ping aceito: IPv4 ou nome de domínio simples (o app Android passa isso direto para o ping do sistema).
  function destinoValido(texto) {
    const s = String(texto || "").trim();
    if (/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(s)) return s.split(".").every((p) => Number(p) <= 255);
    return /^(?=.{1,253}$)([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}$/.test(s);
  }

  // ---------- Velocidade ----------
  function mbps(bytes, ms) {
    if (!ms || ms <= 0) return 0;
    return (bytes * 8) / (ms / 1000) / 1e6;
  }

  function formatarMbps(v) {
    if (v === null || v === undefined || !isFinite(v)) return "–";
    if (v >= 100) return String(Math.round(v));
    if (v >= 10) return v.toFixed(1).replace(".", ",");
    return v.toFixed(2).replace(".", ",");
  }

  function formatarMs(v) {
    if (v === null || v === undefined || !isFinite(v)) return "–";
    return v >= 10 ? String(Math.round(v)) : v.toFixed(1).replace(".", ",");
  }

  // ---------- QR code do Wi-Fi ----------
  // Formato lido pelas câmeras do Android e do iPhone: WIFI:T:WPA;S:nome;P:senha;H:true;;
  function escaparQR(s) {
    return String(s).replace(/([\\;,:"])/g, "\\$1");
  }

  function textoQRWifi({ ssid, senha, tipo, oculta }) {
    const nome = String(ssid || "");
    if (!nome) throw new Error("Falta o nome da rede.");
    const t = tipo === "nopass" ? "nopass" : tipo === "WEP" ? "WEP" : "WPA";
    if (t !== "nopass" && !senha) throw new Error("Falta a senha.");
    let texto = "WIFI:T:" + t + ";S:" + escaparQR(nome) + ";";
    if (t !== "nopass") texto += "P:" + escaparQR(senha) + ";";
    if (oculta) texto += "H:true;";
    return texto + ";";
  }

  // ---------- Aparelhos da rede ----------
  const PORTAS = {
    22: "SSH",
    53: "DNS",
    80: "página web",
    139: "compartilhamento Windows",
    443: "página web segura",
    445: "compartilhamento Windows",
    554: "câmera (RTSP)",
    8008: "Chromecast ou TV",
    8080: "página web",
    62078: "iPhone ou iPad",
  };

  function descreverAparelho(a, gateway, meuIp) {
    if (a.ip === meuIp) return "Este aparelho";
    if (a.ip === gateway) return "Roteador";
    const portas = a.portas || [];
    if (portas.includes(62078)) return "iPhone ou iPad";
    if (portas.includes(554)) return "Câmera";
    if (portas.includes(8008)) return "Chromecast ou TV";
    if (portas.includes(445) || portas.includes(139)) return "Computador";
    return "";
  }

  function ordenarIps(lista) {
    const n = (ip) => String(ip).split(".").reduce((a, p) => a * 256 + Number(p), 0);
    return [...lista].sort((a, b) => n(a.ip) - n(b.ip));
  }

  const api = {
    banda, nomeBanda, canal, dfs, canaisOcupados, qualidade, nivelSinal, seguranca, padraoWifi, nomeRede, organizar,
    peso, interferencia24, melhorCanal24, CANAIS_5, ocupacao5, melhorCanal5, canaisDe,
    estatistica, mediana, destinoValido, mbps, formatarMbps, formatarMs, escaparQR, textoQRWifi,
    PORTAS, descreverAparelho, ordenarIps,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else raiz.Rede = api;
})(typeof window !== "undefined" ? window : globalThis);
