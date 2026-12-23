# Ícone do app Wi-Fi

Segue o padrão visual dos apps simples da ZinidTech (o mesmo da Calculadora, Notas, Agenda, Câmera e Carteira).
O padrão completo, que vale para todos os apps do pacote, fica guardado fora deste repositório; aqui ficam só os arquivos do app Wi-Fi.

## Desenho

O sinal de Wi-Fi: três ondas brancas e o ponto do sinal em vermelho.

| Cor | Hex | Uso |
|---|---|---|
| Fundo | `#101114` | base do ícone |
| Fundo alto | `#1C1D23` | topo do degradê |
| Branco | `#FFFFFF` | as três ondas |
| Vermelho ZinidTech | `#E32636` | o único destaque (o ponto do sinal) |

Regras: fundo escuro em degradê com cantos de 22,5% do lado, glifo centralizado em 52% do lado, traço de 11% do glifo com pontas
redondas, tudo branco com um único detalhe vermelho, sem texto, sombra ou contorno.

## Arquivos

`npm run icones` (ou `python3 design/icones/gerar-icones.py`) gera tudo a partir do glifo `wifi` em `gerar-icones.py`. Precisa do Pillow e da fonte Inter.

| Arquivo | Para quê |
|---|---|
| `wifi.svg` | ícone mestre em vetor (também copiado para `web/icone.svg`) |
| `wifi-1024.png` | ícone grande, para o README e o site da ZinidTech |
| `estilo-icones.png` | folha de referência com tamanhos, formas e paleta |
| `android/app/src/main/res/mipmap-*` | ícones do Android (adaptativo, redondo, monocromático) e telas de abertura |
| `desktop/linux/icon.png`, `desktop/windows/icon.ico` | ícones dos apps de desktop |
