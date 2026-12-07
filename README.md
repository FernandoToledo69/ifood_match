# Comer Fora: conceito independente

Protótipo web mobile-first inspirado na organização de aplicativos brasileiros de delivery. Desenvolvido como conceito para demonstração, sem vínculo oficial com o iFood.

## Executar

Requer uma versão LTS compatível do Node.js (20 ou 22+) e npm.

```powershell
npm install
npm run dev
```

Abra o endereço informado pelo Vite. Para gerar a versão de produção: `npm run build`. Para executar os testes: `npm test`.

## Escopo

- Início com categorias, recomendações e acesso ao Comer Fora.
- Comer Fora com pesquisa, filtros gastronômicos, preço e avaliação.
- iFood Match com apresentação, busca de pessoa, troca entre Lucas e Marina, envio e resposta a convites, análise animada e recomendações gastronômicas.
- Busca por nome ou categoria, favoritos durante a visita, detalhes de restaurantes e reservas explicitamente simuladas.
- Perfil e pedidos em diálogos, sem autenticação, checkout, pagamentos, delivery real ou integrações externas.

Todos os restaurantes, preços, avaliações, endereços, perfil e datas são fictícios. Mudar a localização altera apenas o endereço ilustrativo do cabeçalho, não a lista de restaurantes.

## Demonstrar o iFood Match

Abra Comer Fora e selecione **Experimentar iFood Match**. O perfil inicial é Lucas. Clique em **Criar um Match**, busque Marina pelo nome ou por `marina@ifoodmatch.demo`, selecione o perfil e envie o convite. Use **Ver convite como Marina** ou o seletor **Perfil em uso** para aceitar ou recusar. Também é possível iniciar como Marina e convidar Lucas (`lucas@ifoodmatch.demo`).

O envio salva `pending` e notifica automaticamente o perfil destinatário, inclusive fora da página Match e em outra aba da mesma origem. Somente o destinatário pode salvar `accepted` ou `rejected`; o remetente pode salvar `cancelled`. O aceite salva convite, match e recomendações juntos, antes da animação de 3 a 5 segundos; a recusa também mostra esse carregamento antes do aviso. **Ver resultado agora** apenas abre o resultado já salvo, sem reverter o aceite. Os dois participantes acessam o mesmo resultado e o histórico de convites.

### Preferências e cálculo determinístico

| Categoria   | Lucas | Marina |
| ----------- | ----: | -----: |
| Italiana    |     5 |      5 |
| Japonesa    |     5 |      4 |
| Hambúrguer  |     4 |      4 |
| Nordestina  |     5 |      5 |
| Vegetariana |     2 |      2 |

As notas são fictícias, de 1 a 5. O algoritmo `preferences-v1` usa:

- Similaridade: `100 × (1 − soma das diferenças absolutas / 20)`, com peso de 70%.
- Afinidade mínima: `100 × soma dos menores valores por categoria / 25`, com peso de 20%.
- Qualidade dos restaurantes elegíveis: avaliação média dividida por 5, em porcentagem, com peso de 10%.

O resultado é arredondado e limitado a 0–100. Para esta matriz: similaridade 95%, afinidade 80%, avaliações 96%, resultado **92%**. A partir de 90%, o resultado mostra a mensagem "Uau, que combinação, hein?!!". Apenas categorias avaliadas com pelo menos 3/5 pelos dois são elegíveis: Italiana, Japonesa, Hambúrguer e Nordestina (só as três com restaurante cadastrado entram no ranking). Sem restaurantes elegíveis, o resultado é zero e nenhuma recomendação é inventada.

O ranking de cada restaurante usa 60% da preferência mínima, 25% da preferência média e 15% da avaliação, normalizadas para 0–100. Empates são ordenados pelo identificador. Cada recomendação salva a explicação com as notas de Lucas e Marina e a avaliação fictícia do restaurante. La Pasta, Casa Nordestina e Burger House ocupam as três posições neste conjunto.

### Persistência local e Supabase

As entidades são normalizadas em usuários, preferências, restaurantes, convites, matches e recomendações. Zod valida snapshots locais e respostas da API. Falhas de armazenamento ou dados corrompidos são exibidas; não são convertidas em sucesso. **Restaurar dados fictícios** limpa somente os dados desta demonstração, por ação explícita.

`BroadcastChannel` e eventos `storage` sincronizam abas da mesma origem sem recarga. Web Locks serializam gravações entre abas nos navegadores que oferecem essa API. Sem Web Locks, evite gravações simultâneas de múltiplas abas; o uso em uma aba e as notificações continuam disponíveis. O modo local não sincroniza computadores diferentes.

Por padrão, `VITE_MATCH_PROVIDER=local` e nenhum backend é necessário. Para configurar Supabase:

1. Use um projeto Supabase dedicado exclusivamente aos dados fictícios.
2. No SQL Editor, cole e execute o **conteúdo** de `supabase/match-demo.sql` e, em seguida, o de `supabase/match-demo-sessions.sql`. O segundo script isola convites, matches e recomendações por sessão de demonstração. Ele apaga os convites de teste anteriores.
3. Copie `.env.example` para `.env` e preencha `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`. Nunca use prefixo `VITE_` para credenciais.
4. Defina `VITE_MATCH_PROVIDER=supabase` e execute `npm run dev`. O próprio Vite atende `/api/match` em desenvolvimento, com o mesmo handler da produção.

O navegador consulta `/api/match` a cada 2,5 segundos (pausa com a aba oculta e atualiza ao voltar), sem SDK Supabase ou chaves. O servidor calcula os resultados com o mesmo módulo puro usado localmente. RLS nega acesso direto aos papéis `anon` e `authenticated`; as RPCs estão restritas à `service_role`. O modo remoto não muda silenciosamente para dados locais quando falha.

### Sessões de demonstração

Cada navegador recebe uma sessão aleatória, salva em `localStorage`. Assim, cada avaliador vê apenas os próprios convites. **Abrir em outro dispositivo** copia um link com `?demo=<sessão>`, para usar Lucas em um aparelho e Marina em outro. **Reiniciar demonstração** apaga somente os dados da sessão atual. Cada sessão aceita até 50 convites, e sessões sem uso por 7 dias são removidas.

### Caixa de entrada simulada

O botão **E-mail**, na barra do Match, abre a caixa de entrada do perfil em uso, com contador de não lidos. Convites, resultados, recusas e cancelamentos aparecem como e-mails derivados dos dados salvos. Os botões **Aceitar convite** e **Recusar convite** do e-mail executam as mesmas ações reais do app. Nenhum e-mail é enviado.

### Automação opcional com n8n

`n8n/ifood-match-convite.json` é um workflow importável. Um Database Webhook do Supabase (INSERT em `demo_invites`) aciona o n8n, que envia o convite por e-mail com links de aceite e recusa, aguarda o clique por até 24 horas, registra a resposta na API publicada (`/api/match`) e redireciona o navegador para o próprio app (`?demo=…&as=…&invite=…#match`), que mostra o carregamento e a tela de resultado. O cálculo continua na API. No aceite, o nó **IA (Groq): Por que esse match?** chama `/api/explain` e o nó **Inserir explicação no e-mail** adiciona o card "Por que esse match?" ao e-mail de resultado, que os dois participantes recebem; se a API falhar, o e-mail é enviado sem o card. Na recusa, o remetente é avisado. Os endereços fictícios viram aliases do Gmail (`seuemail+marina@gmail.com`). O n8n precisa ser acessível pela Internet, como no n8n Cloud, para que os links do e-mail funcionem.

### Explicação do match com IA

Na tela de resultado, o card **Por que esse match?** explica em até 2 frases por que o restaurante mais bem ranqueado combina com os dois. O algoritmo determinístico escolhe o restaurante; a IA (Llama via Groq) só redige a explicação.

- O navegador envia apenas os IDs (`lucas`/`marina`) para `/api/explain`. O servidor recalcula os fatos com `src/match-model.ts`, monta o prompt (`src/match-explain.ts`) e chama o Groq com timeout de 6 segundos.
- A resposta só é aceita se tiver até 320 caracteres, citar o restaurante escolhido, não citar outros restaurantes e não inventar preços. Caso contrário, ou sem chave, ou com erro na API, o app usa um resumo automático montado por template. O selo do card indica **Gerado por IA** ou **Resumo automático**.
- Para ativar, defina `GROQ_API_KEY` (crie gratuitamente em [console.groq.com/keys](https://console.groq.com/keys)) no `.env` e na Vercel. `GROQ_MODEL` é opcional (padrão `openai/gpt-oss-20b`).
- Proteção de cota: como os fatos são recalculados no servidor, o mesmo prompt reaproveita a resposta da IA por 24 horas (falhas ficam em cache por 1 minuto), e chamadas novas ao Groq são limitadas por minuto (`EXPLAIN_AI_MAX_CALLS_PER_MINUTE`, padrão 10). Acima do limite, o app usa o resumo automático. O controle fica em memória de cada instância serverless; em produção, o ideal é um store compartilhado (Redis/KV) e um teto de gastos no console do Groq.

### Publicar na Vercel

1. Importe o projeto na Vercel. `vercel.json` já define Vite, `npm run build` e a pasta `dist`.
2. Em **Settings → Environment Variables**, cadastre `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_MATCH_PROVIDER=supabase` e, opcionalmente, `GROQ_API_KEY`.
3. Faça o deploy. A função `api/match.ts` usa `server/match-handler.ts` e `api/explain.ts` usa `server/explain-handler.ts`; as chaves ficam somente no servidor.

A API aceita apenas Lucas e Marina fictícios, exige o cabeçalho `X-Match-Demo` e recusa outras origens. Não use dados reais. Uma implantação real exige autenticação e autorização dos participantes.

Os cards permitem ver detalhes, salvar favoritos por perfil durante a visita e simular reservas. No modo local, convites, matches e recomendações ficam em `localStorage`, na chave `ifood-match-demo-v1`. Perfis são alternados por aba, sem autenticação. Não há envio real de e-mails nem reservas reais. O foco é exclusivamente gastronômico.

## Organização

`src/components.tsx` reúne componentes visuais compartilhados; `src/pages.tsx`, as páginas; `src/data.ts`, os dados fictícios; `src/App.tsx`, a navegação e os estados. As rotas utilizam fragmentos de URL para funcionar sem configuração adicional de servidor.

`src/match.tsx` e `src/match.css` implementam a experiência Match; `src/match-data.ts` contém os dados fictícios; `src/match-model.ts`, validação e cálculo; `src/match-repository.ts`, persistência local, sessão e polling HTTP; `src/match-inbox.tsx`, a caixa de entrada simulada. `server/match-handler.ts` contém a integração Supabase exclusivamente no backend, publicada por `api/match.ts`.

As fotografias ilustrativas estão em `public/images`. Não representam os estabelecimentos fictícios. As seguintes fotografias são do Unsplash:

- Hambúrguer: https://images.unsplash.com/photo-1568901346375-23c9450c58cd
- Pizza: https://images.unsplash.com/photo-1513104890138-7c749659a591
- Sushi: https://images.unsplash.com/photo-1579871494447-9811cf80d66c
- Salada: https://images.unsplash.com/photo-1512621776951-a57141f2eefd
- Doces: https://images.unsplash.com/photo-1551024506-0bccd828d307
- Restaurante: https://images.unsplash.com/photo-1517248135467-4c7edcad34c4
- Bistrô: https://images.unsplash.com/photo-1414235077428-338989a2e8c0
- Ambiente: https://images.unsplash.com/photo-1559339352-11d035aa65de
- Massas: https://images.unsplash.com/photo-1551183053-bf91a1d81141
- Avatar ilustrativo de Lucas: https://images.unsplash.com/photo-1500648767791-00dcc994a43e
- Avatar ilustrativo de Marina: https://images.unsplash.com/photo-1494790108377-be9c29b29330

`public/images/match-meal.svg`: [Eating Together, unDraw](https://undraw.co/illustration/eating-together_mr7m), utilizada sob a [licença unDraw](https://undraw.co/license), que permite uso e adaptação em projetos pessoais e comerciais. Cor de destaque adaptada para o vermelho do protótipo.

`public/images/feijoada.jpg`: **Foto: gildemax**, [Feijoada 2008.JPG](https://commons.wikimedia.org/wiki/File:Feijoada_2008.JPG), licenciada sob [CC BY-SA 2.0 DE](https://creativecommons.org/licenses/by-sa/2.0/de/deed.pt). Miniatura redimensionada, exibida com recorte via CSS. A imagem e seus recortes permanecem sob essa licença; o crédito também está no rodapé da aplicação.

Tipografia DM Sans, distribuída pelo pacote `@fontsource/dm-sans` sob licença OFL. Ícones Phosphor.
