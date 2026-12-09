# Meus Recursos 2.0

Aplicação web de gestão financeira pessoal em português (MZN), com autenticação Firebase e dados isolados por utilizador no Cloud Firestore.

## Funcionalidades existentes
- Autenticação por email/palavra-passe e Google.
- Dashboard com ganhos, despesas, poupança e saldo do mês.
- Indicador de saúde financeira, dicas e limite diário estimado.
- Gráfico de despesas por categoria e evolução dos últimos seis meses.
- Lista de movimentos recentes.
- Movimentos, categorias e limites mensais.
- Metas de poupança, movimentos recorrentes e projectos.
- Mentor financeiro baseado em regras locais.
- Relatório para impressão/PDF e exportação CSV.

## Tecnologias
HTML, CSS e JavaScript ES Modules; Firebase Authentication; Cloud Firestore; Chart-free visualizações CSS; GitHub Pages.

## Configuração Firebase
1. Abra Firebase Console e seleccione o projecto `recursos-14652` ou o seu projecto.
2. Em Authentication, active Email/Password e, se utilizar, Google.
3. Crie/active Cloud Firestore.
4. Em Firestore > Rules, publique o conteúdo de `firestore.rules`.
5. Em Authentication > Settings > Authorized domains, adicione o domínio `mfliming48-source.github.io`.
6. Confirme a configuração em `firebase-config.js`. O `apiKey` da aplicação web é um identificador público; a segurança depende das regras do Firestore e das definições de Authentication.

## Publicar no GitHub Pages
1. Extraia o ZIP.
2. Envie os ficheiros da pasta para a raiz do repositório `Recursos`.
3. No GitHub, abra Settings > Pages.
4. Escolha Deploy from a branch, branch `main`, pasta `/ (root)`.
5. Aguarde o workflow de publicação e abra `https://mfliming48-source.github.io/Recursos/`.

Não publique ficheiros de service account, chaves privadas ou segredos de servidor.

## Compatibilidade de dados
A aplicação mantém os nomes de colecções e o formato actual:
`users/{uid}/transacoes`, `categorias`, `recorrentes` e `metas`.
Assim, os registos existentes permanecem no mesmo caminho do Firestore.

## Notas
- O mentor actual interpreta comandos por regras locais; não chama um modelo de IA externo.
- O PDF é gerado através da função de impressão do navegador (escolha “Guardar como PDF”).
- A exportação CSV inclui os movimentos do mês seleccionado.
