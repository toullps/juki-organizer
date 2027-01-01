# pearl widgets (Android)

App pequeno, só com o que o site instalado não consegue fazer: cartões na tela de início e leitura opcional do aviso do banco.
Java puro, sem biblioteca nenhuma. Conversa só com `/api/porta`, com a chave criada em Ajustes, Celular.

- `Widgets.java`: os 10 cartões. Desenham a última resposta guardada.
- `Tap.java`: o toque num cartão. `Write.java`: a janela de anotar.
- `Sync.java`: fila e atualização. `Bank.java`: avisos dos apps escolhidos, só os que têm valor em reais.
- `build.sh`: monta e assina. A assinatura fica fora do repositório; sem ela não dá para atualizar o app instalado.

O APK pronto fica em `public/juki.apk`. Ao mudar o app, aumente `CODE` e `NAME`.
