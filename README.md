# ⚽ Os Cobras da Bola — Quiz de Futebol para TV

Jogo interativo de perguntas e respostas de futebol feito para jogar na **TV via cabo HDMI** usando **joysticks Bluetooth** (PlayStation, Xbox ou genéricos) e/ou **teclado**, com **3 modos completos**, **Placar Eletrônico LED**, **Avatares personalizados**, **torcida aplaudindo no acerto** e **vaias no erro**:

1. **🎲 TABULEIRO (1 a 4 jogadores • 60 casas):**
   - Campo de futebol completo com **60 casas** + LARGADA + CHEGADA alternando os **4 temas oficiais** (🟢 Futebol Nacional, 🔴 Futebol Internacional, 🟡 Futebol de Seleções, 🔵 Pontos Corridos).
   - Avatares grandes + Nomes estilizados + **Placar Eletrônico LED verde** nas laterais do campo.
   - Gire o dado animado na tela, avance o pino casa por casa pelo joystick ou teclado e responda cartas A–D com **áudio da pergunta e das opções**.
   - **Acertou:** torcida aplaude e o pino fica na casa. **Errou:** vaias da torcida e o pino volta automaticamente para onde estava!

2. **🛡️ DESCUBRA-ME (`1P Solo` ou `2P X1` • Carreira pelos Escudos):**
   - **130 craques** famosos (nacionais e internacionais) com os **escudos reais dos clubes** (armazenados localmente em `public/escudos/`).
   - Os escudos aparecem um a um (*"Eu iniciei no..."*). **Quanto menos escudos precisarem, mais pontos você ganha!**
   - No **`2P X1`**: bata a sirene no joystick ou teclado para responder em 5 segundos (meta **15, 25 ou 40 pontos**).
   - No **`1P Solo`**: jogue sozinho com **3 vidas**, escolha entre 4 opções (ou responda por voz) e registre seu recorde no **Hall da Fama 🏆**!

3. **🚨 X1 (`1P Solo` ou `2P X1` • Passa ou Repassa / Torta na Cara + 3 Desafios):**
   - No **`2P X1`**: meta configurável (**10, 15 ou 20 pontos**), pergunta só no áudio, sirenes luminosas + 5s (resposta oculta ao zerar até clicar para revelar) + **3 Desafios por jogador** valendo **+3 / +5 / +7 pontos**!
   - No **`1P Solo`**: jogue sozinho com **3 vidas**, combo de acertos (**🔥**) e registro de recordes no **Hall da Fama 🏆**!

---

## Como rodar na TV Samsung (via HDMI)

1. Conecte o notebook à TV com o cabo HDMI e pareie os **joysticks Bluetooth** no Windows.
2. Dê dois cliques em **`jogar.bat`** (ou rode `npm run dev` no terminal).
3. Abra `http://localhost:5174` no navegador e clique em **Tela Cheia TV** (ou aperte `F11`).

---

## Controles simples (Joystick ou Teclado)

- **Joystick (qualquer modelo Bluetooth ou 2.4 GHz):** use o **Direcional** para navegar e **qualquer botão** para jogar o dado, bater a sirene ou confirmar!
- **Teclado (apenas Setas + Enter):**
  - **TABULEIRO:** `Enter` joga o dado → `Setas` ou `Enter` avança as casas → `↑ ↓` escolhe A/B/C/D → `Enter` confirma.
  - **X1 e DESCUBRA-ME:** `←` bate a sirene do Jogador 1, `→` bate a sirene do Jogador 2, `Enter` inicia / mostra próximo escudo / revela resposta, e `← →` + `Enter` confirma Acertou ou Errou.

---

## Recursos extras

- **Resposta por Voz (Microfone):** Nos modos **X1** e **DESCUBRA-ME**, ative **Voz (Mic): ON** no topo (funciona no Chrome e Edge) para o jogo ouvir sua resposta nos 5 segundos e validar automaticamente!
- **Upload de Avatar:** No menu inicial, clique direto na foto de cada jogador para enviar, trocar ou remover o avatar personalizado (salvo automaticamente no navegador).
- **Modo Anti-Cola no Banco de Cartas:** Em **Cartas**, a lista começa oculta por padrão para evitar spoilers antes da partida, com botões para ocultar/mostrar cartas e respostas separadamente.
- **Áudio nas Opções A–D:** Toggle **Áudio Opções: ON/OFF** no menu e no topo do Tabuleiro.
- **Gerador de Áudios com Voz de Apresentador (opcional):**
  ```bash
  npm install -D msedge-tts
  npm run gerar-audios
  ```
