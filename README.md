# pearl (organizador 2027)

App pessoal em português do Brasil para computador, celular e iPad. A complexidade fica no funcionamento interno, nunca no uso do dia a dia.

## O que já funciona

Hoje, Caixa de entrada, Agenda, Tarefas (com repetição, etapas e dependências), Casa, Hábitos com versão mínima, Dinheiro (gastos, contas, cartões com parcelas, dívidas e reservas), Wishlist, Loja de recompensas, Biblioteca (jogos, séries, fanfics, livros, K-pop, criativo e coleções próprias, com sorteio), Metas de seis tipos, Áreas da vida, Estudos, Trabalho, Evolução (níveis, conquistas), Revisões do dia ao ano, Projetos (lista, quadro, calendário e cronograma), Anotações com pastas, etiquetas e imagem, busca em tudo, Lembretes, temas que abrem por nível, Foco, Rever com calma, XP e pontos com extrato, preferências de conforto, backup e recuperação de apagados.

## Limites conhecidos

- Anexos são só imagens, uma por anotação, reduzidas no aparelho. Outros arquivos não são guardados.
- Avisos exigem conta. São preparados para 30 dias a cada sincronização. No iPhone e no iPad, só com o app na Tela de Início (iOS 16.4 ou mais novo).
- Avisos podem atrasar um ou dois minutos e dependem do sistema do aparelho. Não servem para o que não pode falhar.

## Como rodar

```bash
npm install
npm run dev
npm test
npm run build   # gera dist/
```

Requer Node 20.19 ou mais novo.

## Como os módulos conversam

- `src/core`: regras puras e testadas. Cada tarefa, hábito, projeto ou compromisso é um registro com id único. Nenhum módulo guarda cópias: agenda, painel e projetos leem os mesmos registros.
- `src/data`: banco do aparelho (IndexedDB), fila de envio e sincronização. Em cada registro vale a edição mais recente.
- `src/app`: a única porta de escrita (`Store.run`), que salva e permite desfazer.
- `src/pages` e `src/ui`: telas e peças visuais.

Dinheiro: o saldo, a fatura e o que falta de uma dívida são sempre calculados a partir dos lançamentos. Compra no cartão conta como gasto no dia da compra e sai da conta quando a fatura é paga. Um desejo pode ter uma reserva e um custo em pontos; resgatar na loja gasta só pontos, e o gasto em dinheiro só é criado com confirmação.

Wishlist pelo link: o desejo é guardado na hora e `functions/api/link.ts` (Cloudflare Pages Functions, publicada junto com o app) lê a página da loja e devolve nome, foto, preço e loja. A leitura fica em `src/core/link.ts`. Só preenche campos vazios, e preço em outra moeda não é convertido. Loja que bloqueia fica com o nome que estiver no endereço. No iPhone, um atalho abre `/wishlist?link=ENDEREÇO`. No computador, um botão de favoritos manda também as etiquetas do produto da página aberta (`#pagina=`), para lojas que bloqueiam a leitura. `npm run dev` não roda a função; para testar, `npm run build` e `npx wrangler pages dev dist`.

Biblioteca: cada avanço guarda só a diferença do dia, e metas de leitura somam essas linhas. Um item da biblioteca e o mesmo item na wishlist são ligados, e nome e capa mudam juntos. Metas, níveis, conquistas e revisões são sempre calculados dos registros.

Lembretes: `src/core/reminders.ts` calcula os avisos a partir dos registros. Depois de cada sincronização, a lista pronta vai para `push_queue`; a cada minuto o banco chama a função `avisos`, que envia por Web Push. Concluir, adiar ou mudar um item refaz a lista.

O extrato de XP e pontos só recebe acréscimos. Desfazer uma ação cria uma linha contrária, e o id de cada linha impede contar a mesma conclusão duas vezes. A contagem começa em 01/01/2027.

## Nuvem

Sem configuração, os dados ficam só no aparelho. Para ter login e sincronização, aplique `supabase/migrations` em um projeto Supabase e defina no build:

```
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_KEY=sb_publishable_xxx
```

Em Authentication, configure a Site URL e as Redirect URLs com o endereço do app. A chave publishable pode ficar no navegador: quem protege os dados são as políticas de acesso por conta.

Para os avisos, publique `supabase/functions/avisos` sem verificação de JWT (ela confere a chave do agendador ou o login por conta própria) e grave o endereço dela: `update private.push_config set url = 'https://SEU-PROJETO.supabase.co/functions/v1/avisos';`. As chaves de envio são criadas na primeira chamada e nunca saem do banco.

## Imagens e ícones

A tela Hoje é um quadro de cartões: `src/core/widgets.ts` tem os tipos, tamanhos e a ordem (guardada nas preferências), `src/pages/Cartoes.tsx` o conteúdo de cada um e `src/pages/Quadro.tsx` o modo de arrumar. As cores da agenda saem de `src/core/category.ts`.

As drs (histórias dos dois) ficam no us como itens (`src/core/drs.ts`, `src/pages/Drs.tsx`): a capa é um item e cada personagem, cena, carta ou lugar é outro, para os dois escreverem ao mesmo tempo. Nenhum texto das histórias entra no repositório.

Os ícones são do Phosphor. Os desenhos em traço ficam em `src/ui/kit.tsx`. A capa de Hoje e a fotinha do menu são escolhidas pela pessoa em Ajustes, reduzidas no aparelho e guardadas como registros comuns (`src/core/photo.ts`), nunca no repositório.
