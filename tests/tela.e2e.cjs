// Teste de tela no Electron: abre web/index.html como no navegador e como no app Android
// (com um plugin Wifi de mentira, que devolve redes, aparelhos e ping fixos) e confere o resultado.
// Uso: npm run test:tela   (no Linux sem tela: xvfb-run -a npm run test:tela)
// Com CAPTURAS=pasta, salva capturas de tela 1080 x 2160 para a Play Store.
const { app, BrowserWindow } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");

const PAGINA = path.join(__dirname, "..", "web", "index.html");
const CAPTURAS = process.env.CAPTURAS || "";
let falhas = 0, ok = 0;

function confere(cond, texto) {
  if (cond) { ok++; console.log("ok  " + texto); }
  else { falhas++; console.log("ERRO " + texto); }
}

// Plugin de mentira, no lugar do WifiPlugin.java.
const FALSO = `
window.Capacitor = {
  isNativePlatform: () => true,
  Plugins: {
    Wifi: {
      buscarRedes: async () => ({
        doCache: false,
        conectada: { ssid: "ZinidTech", bssid: "aa:bb:cc:00:00:01", nivel: -48, frequencia: 2437, velocidade: 144 },
        rede: { ip: "192.168.0.23", prefixo: 24, gateway: "192.168.0.1", dns: ["192.168.0.1"] },
        redes: [
          { ssid: "ZinidTech", bssid: "aa:bb:cc:00:00:01", frequencia: 2437, nivel: -48, largura: 20, capacidades: "[RSN-PSK-CCMP][ESS]", padrao: 4 },
          { ssid: "ZinidTech_5G", bssid: "aa:bb:cc:00:00:02", frequencia: 5180, nivel: -55, largura: 80, centro0: 5210, capacidades: "[RSN-PSK+SAE-CCMP][ESS]", padrao: 6 },
          { ssid: "Vizinho 202", bssid: "aa:bb:cc:00:00:03", frequencia: 2412, nivel: -63, largura: 20, capacidades: "[RSN-PSK-CCMP][ESS]", padrao: 4 },
          { ssid: "Padaria Pão Quente", bssid: "aa:bb:cc:00:00:04", frequencia: 2437, nivel: -71, largura: 40, centro0: 2447, capacidades: "[WPA2-PSK-CCMP][ESS]", padrao: 4 },
          { ssid: "", bssid: "aa:bb:cc:00:00:05", frequencia: 2412, nivel: -80, largura: 20, capacidades: "[RSN-PSK-CCMP][ESS]" },
          { ssid: "Elo Fibra 5G", bssid: "aa:bb:cc:00:00:06", frequencia: 5745, nivel: -74, largura: 80, centro0: 5775, capacidades: "[RSN-SAE-CCMP][ESS]", padrao: 6 },
          { ssid: "Visitantes", bssid: "aa:bb:cc:00:00:07", frequencia: 2462, nivel: -86, largura: 20, capacidades: "[ESS]" },
        ],
      }),
      buscarAparelhos: async () => ({
        meuIp: "192.168.0.23", gateway: "192.168.0.1", faixa: "192.168.0.0/24",
        aparelhos: [
          { ip: "192.168.0.23", portas: [] },
          { ip: "192.168.0.1", portas: [80, 53], nome: "router.lan" },
          { ip: "192.168.0.31", portas: [62078] },
          { ip: "192.168.0.40", portas: [554, 80] },
          { ip: "192.168.0.12", portas: [445, 139], nome: "DESKTOP-ZT" },
        ],
      }),
      ping: async ({ destino }) => ({ tempos: [3.2, 2.9, 4.1, 3.0, 12.5, 3.3, 2.8, 3.1, 3.6], enviados: 10, recebidos: 9 }),
      addListener: async () => ({ remove() {} }),
    },
  },
};`;

async function esperar(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function abrir(nativo) {
  const extra = {};
  if (nativo) {
    const preload = path.join(os.tmpdir(), "wifi-falso-preload.js");
    fs.writeFileSync(preload, FALSO); // sem isolamento, o preload roda no mesmo window da página
    extra.preload = preload;
  }
  const janela = new BrowserWindow({
    width: 412, height: 860, show: Boolean(CAPTURAS), // janela escondida não redesenha tudo na captura
    webPreferences: { contextIsolation: false, nodeIntegration: false, sandbox: false, ...extra },
  });
  await janela.loadFile(PAGINA);
  await esperar(400);
  return janela;
}

const js = (j, codigo) => j.webContents.executeJavaScript(codigo);

async function capturar(j, nome) {
  if (!CAPTURAS) return;
  await esperar(300); // deixa a tela terminar de desenhar
  fs.mkdirSync(CAPTURAS, { recursive: true });
  const img = await j.webContents.capturePage();
  fs.writeFileSync(path.join(CAPTURAS, nome), img.resize({ width: 1080, height: 2160 }).toPNG());
}

app.on("window-all-closed", () => {}); // o teste fecha uma janela antes de abrir a outra

app.whenReady().then(async () => {
  try {
    // ----- Como site (sem o plugin Android) -----
    let j = await abrir(false);
    confere(await js(j, `!document.getElementById("aviso-web").hidden`), "no navegador mostra o aviso de que redes só funcionam no app Android");
    confere(await js(j, `!document.getElementById("tela-testes").hidden`), "no navegador abre direto nos testes");
    confere(await js(j, `document.querySelectorAll("#destinos button").length === 1`), "no navegador o ping é só pela internet (HTTP)");
    await js(j, `document.getElementById("abrir-qr").click()`);
    await js(j, `document.getElementById("qr-ssid").value = "Casa"; document.getElementById("qr-senha").value = "12345678"; document.querySelector("#form-qr button[type=submit]").click()`);
    confere(await js(j, `!!document.querySelector("#qr-imagem img") && !document.getElementById("qr-salvar").hidden`), "QR code do Wi-Fi gerado, com botão de salvar no navegador");
    await js(j, `document.querySelector("[data-fechar]").click()`);
    confere(await js(j, `document.getElementById("qr-senha").value === ""`), "a senha some ao fechar o QR code");
    j.destroy();

    // ----- Como app Android (plugin de mentira) -----
    j = await abrir(true);
    await esperar(300);
    confere(await js(j, `document.getElementById("aviso-web").hidden`), "no app não mostra o aviso do navegador");
    confere(await js(j, `document.querySelectorAll("#lista-redes li").length === 7`), "lista as 7 redes");
    confere(await js(j, `document.querySelector("#lista-redes li").classList.contains("ligada")`), "a rede ligada vem primeiro e marcada");
    confere(await js(j, `document.getElementById("conectada").textContent.includes("192.168.0.1")`), "mostra o roteador da rede ligada");
    confere(await js(j, `[...document.querySelectorAll(".rede-nome")].some(e => e.textContent.includes("Rede oculta"))`), "rede sem nome aparece como oculta");
    await capturar(j, "captura-1-redes.png");

    await js(j, `document.querySelector('#filtro-banda [data-banda="5"]').click()`);
    confere(await js(j, `document.querySelectorAll("#lista-redes li").length === 2`), "filtro de 5 GHz mostra 2 redes");

    await js(j, `document.getElementById("aba-canais").click()`);
    await esperar(150);
    confere(await js(j, `document.getElementById("aba-canais").getAttribute("aria-selected") === "true" && document.getElementById("aba-redes").getAttribute("aria-selected") === "false"`), "a aba Canais fica marcada");
    confere(await js(j, `document.querySelector("#recomendacao .numero").textContent.trim() === "11."`), "recomenda o canal 11 em 2,4 GHz");
    confere(await js(j, `document.querySelectorAll("#grafico path.curva").length === 5`), "gráfico desenha uma curva por rede de 2,4 GHz");
    await capturar(j, "captura-2-canais.png");
    await js(j, `document.querySelector('#filtro-canal [data-banda="5"]').click()`);
    const canal5 = await js(j, `document.querySelector("#recomendacao .numero").textContent.trim()`);
    confere(!["36.", "40.", "44.", "48."].includes(canal5), "em 5 GHz recomenda um canal fora dos ocupados (" + canal5 + ")");

    await js(j, `document.getElementById("aba-aparelhos").click(); document.getElementById("buscar-aparelhos").click()`);
    await esperar(200);
    confere(await js(j, `document.querySelectorAll("#lista-aparelhos li").length === 5`), "lista os 5 aparelhos");
    confere(await js(j, `document.querySelector("#lista-aparelhos li").textContent.includes("192.168.0.1")`), "aparelhos em ordem de IP, roteador primeiro");
    confere(await js(j, `document.getElementById("lista-aparelhos").textContent.includes("iPhone ou iPad")`), "reconhece o iPhone pela porta");
    await capturar(j, "captura-3-aparelhos.png");

    await js(j, `document.getElementById("aba-testes").click()`);
    confere(await js(j, `document.querySelectorAll("#destinos button").length === 4`), "no app o ping tem roteador, Google, Cloudflare e outro");
    confere(await js(j, `document.querySelector('#destinos [aria-checked="true"]').textContent === "Roteador"`), "o ping começa pelo roteador");
    await js(j, `document.getElementById("testar-ping").click()`);
    await esperar(200);
    confere(await js(j, `document.getElementById("p-perda").textContent === "10"`), "ping mostra 10% de perda");
    confere(await js(j, `!!document.querySelector("#p-grafico polyline")`), "ping desenha o gráfico das respostas");
    await capturar(j, "captura-4-testes.png");

    await js(j, `document.getElementById("abrir-qr").click()`);
    confere(await js(j, `document.getElementById("qr-ssid").value === "ZinidTech"`), "QR code já vem com o nome da rede ligada");
    confere(await js(j, `document.getElementById("qr-salvar").hidden`), "no app o botão de salvar imagem fica escondido");
    j.destroy();
  } catch (e) {
    falhas++;
    console.log("ERRO " + (e && e.stack || e));
  }
  console.log(`\n${ok} ok, ${falhas} com erro`);
  app.exit(falhas ? 1 : 0);
});
