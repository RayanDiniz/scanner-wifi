// App de desktop do Wi-Fi (o mesmo para Linux e Windows).
// Abre a versão web (pasta web/) numa janela, com o Electron travado: sem Node na página,
// sem abrir outros sites e sem nenhuma permissão (câmera, microfone, localização, notificações ficam negados).
// Abrir extrato e salvar backup usam a janela de arquivos do sistema, que não precisa de permissão.
const { app, BrowserWindow, session, shell } = require("electron");
const path = require("node:path");

// Datas, horas e textos do sistema em português do Brasil.
app.commandLine.appendSwitch("lang", "pt-BR");

const PAGINA = path.join(__dirname, "..", "..", "web", "index.html");
const ICONE = path.join(__dirname, "..", "linux", "icon.png");

function criarJanela() {
  const janela = new BrowserWindow({
    width: 440,
    height: 780,
    minWidth: 360,
    minHeight: 520,
    title: "Wi-Fi",
    backgroundColor: "#101114",
    icon: process.platform === "linux" ? ICONE : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  janela.removeMenu();
  // O título da janela fica "Wi-Fi", mesmo que a página tenha outro.
  janela.on("page-title-updated", (evento) => evento.preventDefault());

  // O app não navega para lugar nenhum: link externo abre no navegador do sistema.
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });
  janela.webContents.on("will-navigate", (evento, url) => {
    if (url !== janela.webContents.getURL()) evento.preventDefault();
  });

  janela.loadFile(PAGINA);
}

app.whenReady().then(() => {
  // O app não pede nenhuma permissão: tudo é negado.
  session.defaultSession.setPermissionRequestHandler((conteudo, permissao, responder) => responder(false));
  session.defaultSession.setPermissionCheckHandler(() => false);

  criarJanela();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) criarJanela();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
