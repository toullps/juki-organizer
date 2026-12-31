# Organizador 2027

App pessoal em português do Brasil para computador, celular e iPad. A complexidade fica no funcionamento interno, nunca no uso do dia a dia.

## O que já funciona

Hoje, Caixa de entrada, Agenda, Tarefas (com repetição, etapas e dependências), Casa, Hábitos com versão mínima, Dinheiro (gastos, contas, cartões com parcelas, dívidas e reservas), Wishlist, Loja de recompensas, Biblioteca (jogos, séries, fanfics, livros, K-pop, criativo e coleções próprias, com sorteio), Metas de seis tipos, Áreas da vida, Estudos, Trabalho, Evolução (níveis, conquistas), Revisões do dia ao ano, Projetos (lista e quadro), Anotações, Foco, Rever com calma, XP e pontos com extrato, preferências de conforto, backup e recuperação de apagados.

## O que ainda não existe

Anexos, busca global, temas desbloqueáveis e lembretes no celular. Projetos ainda não têm calendário nem cronograma próprios.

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

Biblioteca: cada avanço guarda só a diferença do dia, e metas de leitura somam essas linhas. Um item da biblioteca e o mesmo item na wishlist são ligados, e nome e capa mudam juntos. Metas, níveis, conquistas e revisões são sempre calculados dos registros.

O extrato de XP e pontos só recebe acréscimos. Desfazer uma ação cria uma linha contrária, e o id de cada linha impede contar a mesma conclusão duas vezes. A contagem começa em 01/01/2027.

## Nuvem

Sem configuração, os dados ficam só no aparelho. Para ter login e sincronização, aplique `supabase/migrations` em um projeto Supabase e defina no build:

```
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_KEY=sb_publishable_xxx
```

Em Authentication, configure a Site URL e as Redirect URLs com o endereço do app. A chave publishable pode ficar no navegador: quem protege os dados são as políticas de acesso por conta.

## Imagens e ícones

Os ícones são do Phosphor. O laço em traço fica em `src/ui/kit.tsx`. As fotos do topo, do menu e do cartão são escolhidas pela pessoa em Ajustes, reduzidas no aparelho e guardadas como registros comuns (`src/core/photo.ts`), nunca no repositório.
