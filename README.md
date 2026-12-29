# hub-it
Plugin do Claude Code que mantém um hub pessoal em dia. Enquanto você trabalha, ele percebe as decisões e os fatos que você diz, guarda a frase literal com a data e cobra da sessão que registre no projeto.

**Este plugin sozinho não basta.** Ele conversa com um hub, uma pasta sua com `entrada/projetos.json`, `hub/segredo.mjs`, `hub/respostas.mjs` e `hub/entrada.sh`. O hub é privado e não está aqui. O código está aberto como referência; os dados nunca ficam neste repositório.

## O que ele faz
- Liga por projeto com `"hubit": true` em `entrada/projetos.json`. Desliga tudo com `HUB_IT=0`.
- `/hub-it`: mostra o que esta sessão já registrou, o que falta e até que fala ele analisou. `/hub-it <texto>`: guarda essa decisão na hora.
- O que você diz numa sessão fica nela. O que você responde no hub vai só para a sessão do mesmo assunto (Sonnet compara).
- Uma sessão reserva o item. Se fechar, ou ficar 24 h parada, ele volta a esperar. `solta` devolve.
- Ao fim de cada resposta: triagem solta, sem atrasar a sessão. Haiku; Sonnet em falas longas ou em terceira pessoa.
- No `conclude`: entrega a fila e os avisos abertos, para conferir antes de sair. Não bloqueia a saída.
- Projetos do app do Claude: lê só a palavra da pessoa. Notas do coordenador e de outros tópicos não contam.
- Pedido de trabalho não some quando a sessão só anota: `anotado` guarda o que falta fazer, e o hub mostra até alguém rodar `feito`.
- Se o hub tiver `hub/cartoes.mjs`, pede uma comparação dos cartões com o projeto quando guarda uma decisão e quando a sessão fecha.
- Codex do terminal: `scripts/hub-it-codex.sh` faz o mesmo.
- `"sem_valores": true` no projeto: todo número vira "[número]" antes de ser guardado.
- Projetos do mesmo `bloco` dividem as decisões da semana.

## Instalar no computador do hub
1. Diga onde fica o hub e como chamar você, em `~/.config/hub-it.json`: `{"hub":"~/meu-hub","nome":"Nome","dados":"Dono/hub-dados"}`. `dados` só é preciso para a nuvem.
2. Instale por um caminho só:
   - `/plugin marketplace add DevOtts/hub-it` e `/plugin install hub-it@hub-it`; ou
   - `git clone https://github.com/DevOtts/hub-it ~/.claude/mods/hub-it`, com `"CLAUDE_CODE_PLUGIN_DIRS": "<pasta de mods, caminho completo>"` em `env` do `~/.claude/settings.json`.
3. Codex (opcional): em `~/.codex/hooks.json`, um grupo por evento chamando `scripts/hub-it-codex.sh` com `inicio` (SessionStart), `pergunta` (UserPromptSubmit), `fim` (Stop) e `sai` (SessionEnd, até 3 s). Depois, aprovar em `/hooks`.

## Nuvem
Na nuvem não há hub. O plugin guarda cada fala quando ela chega e, ao fim da resposta, grava tudo num repositório **privado** seu. Não depende do arquivo da conversa, que nem toda sessão na nuvem tem; o computador do hub busca com `bash scripts/hub-it.sh puxa` (agende, por exemplo, a cada 15 minutos) e faz a mesma triagem.

1. Crie o repositório privado com uma pasta `sessoes/` e um `hub-it.json`: `{"projetos":{"nome-no-hub":["Dono/repositorio"]}}`.
2. Ligue o plugin na sua conta, em claude.ai/customize/plugins.
3. Dê ao app do Claude no GitHub acesso ao repositório privado e adicione-o à sessão ou ao Projeto, junto com o do código.

Ele só grava se o repositório de dados estiver ligado à sessão e for privado, e se todos os outros repositórios dela estiverem na lista e forem do mesmo projeto. Fala com cara de senha ou chave não é gravada; valor em dinheiro vira "[valor]". O filtro pega os formatos comuns, não todos.

## Onde olhar
Fila: `registro/<projeto>.jsonl` no hub. Registro do que rodou e por que algo não foi guardado, sem o que foi dito: `~/Library/Logs/hub-it.log` (nuvem: `~/.hub-it/hub-it.log`). Testes, com um hub configurado: `node --test testes/*.mjs`.

---
_Authored by [DevOtts](https://github.com/DevOtts)._
