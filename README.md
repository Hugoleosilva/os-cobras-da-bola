# ⚽ Os Cobras da Bola — Quiz de Futebol para TV

Jogo interativo de perguntas e respostas de futebol feito para jogar na **TV via cabo HDMI** usando **joysticks Bluetooth** (PlayStation, Xbox ou genéricos) ou teclado, com **2 modos completos**:

1. **🎲 Modo Tabuleiro (2 a 4 jogadores):**
   - Campo de futebol com 40 casas alternando os **4 temas oficiais**:
     - 🟢 **Futebol Nacional** (Verde)
     - 🔴 **Futebol Internacional** (Vermelho)
     - 🟡 **Futebol de Seleções** (Amarelo)
     - 🔵 **Pontos Corridos** (Azul)
   - O jogador da vez aperta o botão para **girar o dado animado na tela** e **avança o pino casa por casa usando o joystick**.
   - Ao chegar na casa destino, abre a carta do tema com áudio da pergunta e opções **A, B, C, D**.
   - **Acertou:** permanece na casa nova (ou vence ao acertar na CHEGADA). **Errou:** volta automaticamente casa por casa para o lugar de antes!

2. **🚨 Modo Torta na Cara / Passa ou Repassa (X1 — 1 contra 1):**
   - Escolha a meta da partida: **10, 15 ou 20 pontos** (de 1 em 1).
   - A pergunta toca em **áudio sem mostrar as alternativas**.
   - **Sirenes luminosas estilo game show:** quem apertar o botão do controle primeiro acende sua sirene, **pausa imediatamente o áudio** e trava o adversário.
   - Dispara o cronômetro sonoro de **5 segundos** para responder falando em voz alta.
   - Quando a resposta certa aparece na tela, o **outro jogador confirma** pelo joystick:
     - **Acertou:** `+1 ponto`
     - **Errou ou estourou os 5s:** `-1 ponto` (Torta na Cara! 🥧)

---

## Como rodar na TV Samsung (via HDMI)

1. Conecte o notebook à TV com o cabo HDMI e pareie os **2 joysticks Bluetooth** no Windows.
2. Dê dois cliques em **`jogar.bat`** (ou rode no terminal):
   ```bash
   npm install
   npm run dev
   ```
3. Abra `http://localhost:5173` no Chrome ou Edge e clique em **Tela Cheia TV** (ou aperte `F11`).
4. Aperte qualquer botão nos controles Bluetooth para o navegador reconhecê-los automaticamente!

---

## Controles

| Ação | PlayStation | Xbox | Teclado |
| --- | --- | --- | --- |
| Jogar Dado / Avançar Casa | `✕` ou Direcional | `A` ou Direcional | `Espaço` / `Enter` / Setas |
| Responder A / B / C / D | `□` `△` `○` `✕` | `X` `Y` `B` `A` | `1` `2` `3` `4` ou `A` `B` `C` `D` |
| Bater Sirene (X1) | Qualquer botão / L1 / R1 | Qualquer botão / LB / RB | `Q` (J1) e `P` (J2) |
| Confirmar Acertou / Errou (X1) | `✕` (Sim) / `○` (Não) | `A` (Sim) / `B` (Não) | `1` (Sim) / `2` (Não) |

---

## Como adicionar suas cartas físicas escaneadas

1. No menu do jogo, clique em **Cartas** no canto superior direito.
2. Clique em **Copiar Prompt para IA**, envie as fotos das cartas físicas no ChatGPT ou Gemini junto com o prompt.
3. Cole o JSON gerado no campo de importação e clique em **Adicionar ao Baralho** (você também pode clicar em **Baixar perguntas.json** e substituir `public/perguntas.json`).

### Áudios das perguntas (opcional)
O jogo já narra automaticamente todas as cartas em português do Brasil usando a voz do sistema. Se quiser gerar arquivos `.mp3` com voz neural em lote para todas as cartas do `public/perguntas.json`:

```bash
npm install -D msedge-tts
npm run gerar-audios
```
