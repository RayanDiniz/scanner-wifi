<p align="center">
  <img src="design/icones/wifi-1024.png" alt="Ícone do Wi-Fi" width="128">
</p>

<h1 align="center">Wi-Fi</h1>

<p align="center">
  Redes por perto, melhor canal, aparelhos na rede, ping e teste de velocidade, da <b>ZinidTech</b>.<br>
  App Android, com versão para navegador, Linux e Windows. Sem anúncios e sem coletar dados.
</p>

<p align="center">
  <a href="https://github.com/RayanDiniz/scanner-wifi/releases/download/teste-atual/WiFi-Android-teste.apk"><img src="https://img.shields.io/badge/Android-baixar%20APK-101114?style=flat-square&logo=android&logoColor=3DDC84" alt="Android"></a>
  <a href="https://github.com/RayanDiniz/scanner-wifi/releases/latest/download/WiFi-Windows-Instalador.exe"><img src="https://img.shields.io/badge/Windows-baixar-101114?style=flat-square&logo=windows&logoColor=white" alt="Windows"></a>
  <a href="https://github.com/RayanDiniz/scanner-wifi/releases/latest/download/WiFi-Linux.AppImage"><img src="https://img.shields.io/badge/Linux-baixar-101114?style=flat-square&logo=linux&logoColor=white" alt="Linux"></a>
</p>

<p align="center">
  <img src="play-store/captura-1-redes.png" alt="Lista de redes Wi-Fi com canal e sinal" width="200">
  <img src="play-store/captura-2-canais.png" alt="Gráfico de canais com o melhor canal" width="200">
  <img src="play-store/captura-3-aparelhos.png" alt="Aparelhos encontrados na rede" width="200">
</p>

## Baixar

| Plataforma | Download |
|---|---|
| 🤖 Android | [APK de teste mais novo](https://github.com/RayanDiniz/scanner-wifi/releases/download/teste-atual/WiFi-Android-teste.apk) |
| 🪟 Windows | [Instalador](https://github.com/RayanDiniz/scanner-wifi/releases/latest/download/WiFi-Windows-Instalador.exe) · [Portátil, sem instalar](https://github.com/RayanDiniz/scanner-wifi/releases/latest/download/WiFi-Windows-Portatil.exe) |
| 🐧 Linux | [AppImage](https://github.com/RayanDiniz/scanner-wifi/releases/latest/download/WiFi-Linux.AppImage) · [.deb (Debian, Ubuntu, Mint)](https://github.com/RayanDiniz/scanner-wifi/releases/latest/download/WiFi-Linux.deb) |

O APK do Android é sempre o teste mais novo da `main` (atualizado a cada mudança, sem precisar lançar versão).
Os instaláveis de Windows e Linux saem na versão oficial mais nova; veja [docs/VERSOES.md](docs/VERSOES.md).
No Android, permita instalar apps desta fonte quando o celular pedir.

## Recursos

- **Redes:** todas as redes por perto, com canal, banda (2,4, 5 ou 6 GHz), sinal em dBm, largura, segurança e padrão Wi-Fi. A rede ligada aparece no topo, com IP, roteador e velocidade do link. A lista se atualiza sozinha.
- **Canais:** gráfico das redes em cada canal e o canal mais livre para o seu roteador em 2,4 GHz (1, 6 ou 11) e em 5 GHz (com e sem DFS).
- **Aparelhos:** quem está ligado na sua rede Wi-Fi, com IP, nome (quando o roteador sabe) e uma pista do tipo pelas portas que respondem.
- **Testes:** ping de verdade (ICMP) até o roteador, o Google, a Cloudflare ou qualquer endereço, com média, jitter e perda; teste de velocidade de download, upload e latência, com histórico.
- **Compartilhar o Wi-Fi:** QR code para outra pessoa entrar na rede pela câmera.
- Sem anúncios, sem conta e sem coleta de dados ([política de privacidade](web/politica-de-privacidade.html)).

## Limites do sistema

- No navegador e no computador o sistema não deixa um app ver as redes Wi-Fi nem os aparelhos da rede. Ali funcionam o teste de velocidade, a latência (HTTP) e o QR code.
- O Android limita a busca de redes a 4 vezes a cada 2 minutos e pede a permissão de dispositivos por perto (Android 13+) ou de localização (até o 12).
- Desde o Android 10 nenhum app sem root vê o endereço MAC dos outros aparelhos, e o Android não deixa ler as senhas salvas do Wi-Fi.

## Estrutura

```
web/            o app em HTML, CSS e JavaScript: o site e a base de todas as plataformas
android/        app Android (Capacitor), com o plugin de Wi-Fi (redes, ping e aparelhos)
desktop/        apps de desktop (Electron)
play-store/     textos e imagens da página da Play Store
design/icones/  ícone do Wi-Fi e o gerador de todos os tamanhos
tests/          testes das regras e da tela
docs/           documentação
```

Detalhes em [docs/ESTRUTURA.md](docs/ESTRUTURA.md).

## Desenvolvimento

Precisa do Node 24. O Android pede também o JDK 21 e o Android SDK.

```bash
npm install
npm test                 # testes das regras (canais, sinal, ping, QR code)
npm run test:tela        # teste da tela no Electron (no Linux sem tela: xvfb-run -a npm run test:tela)
npm run desktop          # abre o app de desktop
npm run android:apk      # gera o APK de debug
```

## Documentação

- [Estrutura e decisões](docs/ESTRUTURA.md)
- [Análise de segurança](docs/SEGURANCA.md)
- [Versões oficiais e downloads](docs/VERSOES.md)
- [Publicar na Play Store](docs/PLAY-STORE.md)
- [Ícone e estilo](design/icones/ESTILO.md)

## Ajude o projeto

Para apoiar o trabalho, você pode enviar um Pix pelo link https://livepix.gg/rayandiniz
