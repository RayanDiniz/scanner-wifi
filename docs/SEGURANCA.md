# Segurança

Revisão feita em 23/12/2026, na criação do app. O Wi-Fi lê dados da rede (redes por perto, aparelhos da rede local) e fala com a
internet só no teste de velocidade, então cada ponto abaixo foi pensado para que nada saia do aparelho sem a pessoa pedir.

| Ponto | Proteção |
|---|---|
| Internet | A CSP da página só libera `connect-src https://speed.cloudflare.com`, o servidor público de teste de velocidade. Sem anúncios, análise de uso ou servidor próprio. |
| Teste de velocidade | Para em 8 s por etapa ou 100 MB baixados, para não gastar o plano de dados. Não manda nenhum dado da pessoa: só blocos de teste. |
| Ping (Android) | Usa o `ping` do próprio Android, chamado com `ProcessBuilder` e argumentos separados, sem shell. O destino é conferido antes (só IPv4 ou domínio), no JavaScript e no Java, então não dá para injetar opções ou comandos. Até 20 pacotes. |
| Aparelhos da rede | Só a rede Wi-Fi ligada, e no máximo um bloco /24 (254 endereços). Testa ping e algumas portas comuns com tempo curto; não tenta entrar em nada nem guarda o resultado. |
| Permissões no Android | Wi-Fi, rede, internet, localização e "dispositivos por perto" (este com `neverForLocation`). A localização é exigência do Android para listar redes até o 12 e para mostrar o nome da rede ligada. Sem câmera, microfone, contatos ou armazenamento. |
| QR code | A senha digitada não é guardada e some ao fechar a tela. A biblioteca do QR code (`qrcode-generator`, MIT) vai junto com o app, sem internet. |
| Histórico de testes | Só velocidade, latência, data e nome da rede, no armazenamento do app, até 20 itens. Tem botão Limpar. |
| Backup automático do Android | Desligado (`allowBackup="false"` e `regras_backup.xml`). |
| Permissões no desktop | O Electron nega todas as permissões. |
| Electron | `contextIsolation`, `sandbox`, sem Node na página, sem navegar para outros sites, sem menu. |
| Chave de assinatura do Android | Nunca fica no repositório: os workflows usam secrets do GitHub (veja `PLAY-STORE.md`). |

## Limites conhecidos

- No navegador e no computador o sistema não deixa ver as redes Wi-Fi nem os aparelhos da rede; ali só funcionam o teste de velocidade, a latência e o QR code.
- O Android limita a busca de redes a 4 vezes a cada 2 minutos; fora disso o app mostra a última lista do sistema.
- Desde o Android 10 nenhum app sem root vê o endereço MAC nem o fabricante dos outros aparelhos da rede. Aparelhos que não respondem a ninguém podem não aparecer.

## Não testado ainda

- Aparelho Android de verdade. A tela foi testada no Electron com um plugin de mentira (`npm run test:tela`), e o código Java é conferido pelo build do GitHub Actions.
- O servidor de teste da Cloudflare a partir do app: o ambiente onde o app foi feito não alcança esse servidor.
