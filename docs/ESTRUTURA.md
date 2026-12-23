# Estrutura e decisões

Um só código web (`web/`) vira o site, o app Android (Capacitor) e os apps de Linux e Windows (Electron), como nos outros apps do pacote ZinidTech.

```
web/
  index.html                  telas: Redes, Canais, Aparelhos, Testes e a folha do QR code
  css/zt-apps.css             padrão visual dos apps ZinidTech (cópia)
  css/style.css               telas próprias do Wi-Fi
  js/zt-comum.js              funções comuns dos apps ZinidTech (cópia)
  js/rede.js                  regras sem tela: canal, banda, sinal, segurança, melhor canal, estatística do ping, QR code
  js/velocidade.js            teste de velocidade e latência (servidor público da Cloudflare)
  js/app.js                   telas e ligação com o plugin Android
  js/vendor/qrcode.js         gerador de QR code (qrcode-generator 2.0.4, MIT)
  politica-de-privacidade.html
android/
  app/src/main/java/com/rayandiniz/scannerwifi/
    MainActivity.java         registra o plugin
    WifiPlugin.java           busca de redes, rede ligada, ping (ICMP) e aparelhos da rede
desktop/                      Electron (mesmo app web numa janela, sem permissões)
design/icones/                ícone e gerador de todos os tamanhos
play-store/                   textos, ícone, imagem de destaque e capturas
tests/                        testes das regras (node --test) e da tela (Electron)
```

## O que funciona em cada lugar

| Função | Android | Navegador e desktop |
|---|---|---|
| Redes por perto, canal, sinal, segurança | sim (plugin) | não: o sistema não deixa |
| Melhor canal para o roteador (2,4 e 5 GHz) | sim | não |
| Aparelhos na rede | sim, sem MAC (Android 10+) | não |
| Ping | ICMP de verdade, pelo `ping` do Android | latência HTTP até a Cloudflare |
| Teste de velocidade | sim | sim |
| QR code para compartilhar o Wi-Fi | sim (mostrar na tela) | sim (e salvar imagem) |

## Decisões

- **Melhor canal em 2,4 GHz:** só 1, 6 ou 11, os únicos que não se sobrepõem. Cada rede vizinha pesa pela força do sinal
  (-95 dBm quase nada, -40 dBm muito) e pela distância do canal; redes de 40 MHz alcançam mais longe. A rede ligada fica de fora,
  porque é o roteador que a pessoa quer ajustar.
- **Melhor canal em 5 GHz:** conta os canais de 20 MHz que cada rede ocupa pela largura (40, 80, 160 MHz) e pelo centro.
  Recomenda o menos ocupado sem DFS e mostra o melhor com DFS quando ele for ainda mais livre.
- **Busca de redes:** a cada 15 s com o app aberto em Redes ou Canais. O Android limita a 4 buscas a cada 2 minutos; quando
  recusa, o plugin devolve a última lista do sistema.
- **Aparelhos:** um aparelho conta como presente se responder ao ping ou a uma conexão em portas comuns (aceitar ou recusar
  já é resposta). Portas abertas dão uma pista do tipo (62078 iPhone, 554 câmera, 445 computador). O nome vem do DNS reverso do roteador, quando ele sabe.
- **Teste de velocidade:** 3 conexões em paralelo; o download ignora o primeiro segundo. O upload vai como `no-cors` com texto
  simples, para o navegador não exigir permissão extra do servidor.
- **Senha do QR code:** o Android não deixa ler as senhas salvas, então a pessoa digita. A senha não é guardada.
