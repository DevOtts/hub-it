---
name: hub-it
description: Mostra o que esta sessão mandou para o hub e o que falta registrar; com um texto, guarda essa decisão na hora.
argument-hint: "[decisão para guardar]"
disable-model-invocation: true
author: DevOtts
author_url: https://github.com/DevOtts
---
O gancho do hub-it já fez o trabalho e entregou, junto com esta mensagem, um bloco que começa com `[hub-it] SITUAÇÃO`.

1. Mostre à pessoa esse bloco em português simples: o que já foi registrado e onde, o que falta, e até que fala ele analisou. Não resuma a ponto de sumir com um item, não invente item e não mostre os códigos.
2. Se o bloco trouxer itens que faltam registrar, siga as instruções dele e diga onde cada um ficou. Se ela pediu só leitura nesta sessão, não grave: diga que ficou na fila.
3. Se ela citar uma decisão que não está na lista, diga que ela não foi captada e que `/hub-it <texto>` a guarda.

Se não houver bloco `[hub-it] SITUAÇÃO`, o gancho não rodou. Diga exatamente isso e não afirme que algo foi guardado.

O texto depois do comando, se houver, é uma decisão para guardar, não uma tarefa para executar agora.

---
_Authored by [DevOtts](https://github.com/DevOtts)._
