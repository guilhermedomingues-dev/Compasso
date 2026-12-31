<div align="center">

# Compasso

**Gestão de estudos por questões: mede acerto, tempo e constância.**

### [Ver demonstração](https://guilhermedomingues-dev.github.io/Compasso/?demo) · [Abrir o site](https://guilhermedomingues-dev.github.io/Compasso/)

[![Testes](https://github.com/guilhermedomingues-dev/Compasso/actions/workflows/site.yml/badge.svg)](https://github.com/guilhermedomingues-dev/Compasso/actions/workflows/site.yml)
![JavaScript](https://img.shields.io/badge/JavaScript-ES_Modules-F7DF1E?logo=javascript&logoColor=000)
![Firebase](https://img.shields.io/badge/Firebase-Auth_%2B_Firestore-DD2C00?logo=firebase&logoColor=fff)
![Sem framework](https://img.shields.io/badge/frameworks-nenhum-205CDF)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-2AD26B)](LICENSE)

<img src="docs/img/inicio.png" alt="Tela inicial com métricas, atividade da semana, meta do dia e acerto por matéria" width="860">

</div>

## Sobre

Quem estuda para provas costuma saber quantas questões acertou, mas não quanto tempo levou nem em que momento o rendimento caiu. O Compasso cronometra a sessão, registra cada questão com a barra de espaço e transforma isso em estatísticas por matéria.

As capturas usam os dados fictícios do modo de demonstração.

## Funcionalidades

- **Sessão ao vivo:** cronômetro com registro por questão, troca de matéria pelo teclado, pausa e desfazer.
- **Registro só no final:** para quem prefere informar o total de questões e de erros ao encerrar.
- **Estatísticas:** acerto e ritmo ao longo da sessão, por ordem da questão, horário e matéria, com evolução, volume semanal e calendário de 12 meses.
- **Sequência de estudos:** metas por dia da semana. Folgas não zeram a sequência, e estudar na folga rende um congelamento, usado sozinho em caso de falta.
- **Tolerante a imprevistos:** a sessão sobrevive a recarregar a página, e o site pergunta se deve descontar o tempo em que o notebook ficou suspenso.
- **Uso offline:** as gravações ficam no cache local e são enviadas quando a conexão volta.

| Sessão | Encerramento |
|---|---|
| <img src="docs/img/sessao.png" alt="Sessão em andamento com o cronômetro"> | <img src="docs/img/encerramento.png" alt="Marcação das questões erradas"> |

| Estatísticas | Celular |
|---|---|
| <img src="docs/img/estatisticas.png" alt="Painel de estatísticas"> | <img src="docs/img/celular.png" alt="Tela inicial no celular" width="220"> |

## Como experimentar

A [demonstração online](https://guilhermedomingues-dev.github.io/Compasso/?demo) traz dados fictícios, não precisa de conta e guarda tudo só no seu navegador.

Para rodar no computador, requer apenas Python 3 e um navegador atual. Não há dependências para instalar nem etapa de build.

```bash
git clone https://github.com/guilhermedomingues-dev/Compasso.git
cd Compasso
python3 tests/serve.py
```

Abra http://localhost:8000/?demo.

> Abrir o `index.html` direto do disco não funciona, porque o navegador bloqueia módulos em `file://`.

### Atalhos na sessão

| Tecla | Ação |
|---|---|
| <kbd>Espaço</kbd> | Conclui a questão |
| <kbd>1</kbd> a <kbd>9</kbd> | Troca a matéria |
| <kbd>P</kbd> | Pausa ou continua |
| <kbd>Backspace</kbd> | Desfaz a última questão |

## Tecnologia

| Camada | Escolha | Motivo |
|---|---|---|
| Interface | HTML, CSS e JavaScript puros, em módulos ES | Carregamento leve: cerca de 139 KB de código, sem minificação |
| Gráficos | SVG próprio | Evita uma biblioteca inteira para poucos tipos de gráfico |
| Dados e login | Firebase Auth e Cloud Firestore | Sincroniza entre aparelhos e funciona offline |
| Testes | Navegador real, sem dependências | Roda igual no computador e no GitHub Actions |

### Organização

```text
index.html
css/
  theme.css          variáveis de cor, tipografia e cantos
  base.css           elementos básicos, navegação e página
  components.css     botões, campos, tabelas, janelas e gráficos
  screens.css        partes específicas de cada tela
  responsive.css     adaptações para tablet e celular
js/
  app.js             ponto de entrada: escolhe e desenha a tela
  router.js          navegação entre as telas
  store.js           estado e acesso aos dados
  firebase.js        login e banco no Firebase
  demo.js            dados fictícios da demonstração
  timer.js           lógica do cronômetro
  stats.js           cálculos das estatísticas
  streak.js          regras da sequência de estudos
  charts.js          gráficos em SVG
  ui.js              trechos de interface compartilhados
  format.js          formatação de tempos, números e datas
  views/             uma tela por arquivo
tests/               testes, executor e servidor local
firestore.rules      regras de acesso ao banco
```

`timer.js`, `stats.js` e `streak.js` não acessam a página nem o banco: recebem dados e devolvem resultados, o que permite testá-los isoladamente.

### Modelo de dados

```text
users/{uid}                 { subjects, goals }
users/{uid}/sessions/{id}   { startedAt, endedAt, activeMs, questions, totals, spent? }
```

Cada sessão é um único documento. As estatísticas são calculadas no navegador a partir das sessões, então corrigir uma delas atualiza tudo. As regras do Firestore permitem que cada conta acesse apenas os próprios dados.

## Testes

```bash
python3 tests/run.py
```

Executa os testes de cronômetro, estatísticas e sequência no Chrome ou Chromium. Para vê-los no navegador, rode o servidor local e abra http://localhost:8000/tests/.

O código segue o [Prettier](https://prettier.io), com a configuração em `.prettierrc.json`. O GitHub Actions confere a formatação e os testes a cada envio.

## Configurar e publicar

<details>
<summary><b>1. Criar o projeto no Firebase</b></summary>

O repositório já aponta para o projeto do Compasso. Para usar o seu:

1. No [console do Firebase](https://console.firebase.google.com), crie um projeto.
2. Em **Configurações do projeto → Seus apps → Web**, registre o app e copie o `firebaseConfig` para `js/firebase-config.js`.
3. Com o [Firebase CLI](https://firebase.google.com/docs/cli), crie o banco, publique as regras e ative o login por e-mail:

   ```bash
   firebase login
   firebase use --add
   firebase deploy --only firestore,auth
   ```

   O banco é criado em São Paulo (`southamerica-east1`). Para outra região, mude `location` em `firebase.json` antes: ela não pode ser trocada depois.
4. Em **Authentication → Sign-in method**, ative **Google**. Em **Settings → Authorized domains**, inclua os endereços em que o site vai rodar.

As chaves do `firebaseConfig` são públicas por natureza. Quem protege os dados é o `firestore.rules`.

</details>

<details>
<summary><b>2. Publicar</b></summary>

Cada push na `main` roda os testes e, se passarem, publica o site no GitHub Pages (`.github/workflows/site.yml`).

Para publicar no Firebase Hosting:

```bash
firebase deploy --only firestore:rules,hosting
```

As regras precisam ser publicadas junto: são elas que impedem uma conta de ler os dados de outra. Qualquer pessoa com o link pode criar uma conta, que começa vazia.

</details>

<details>
<summary><b>3. Desenvolver com o emulador</b></summary>

```bash
firebase emulators:start --only auth,firestore --project demo-compasso
```

Requer Java 25 ou mais recente. Com o servidor local rodando, abra http://localhost:8000/?emulator.

</details>

## Regras de cálculo

<details>
<summary><b>Acerto e tempo</b></summary>

- **% de acerto:** total de acertos ÷ total de questões.
- **Média por sessão:** média das porcentagens de cada sessão.
- **Cores:** verde a partir de 85% e vermelho abaixo disso (`GOOD_PCT`, em `js/ui.js`).
- **Tempo:** pausas não contam. A questão em andamento ao encerrar só entra se for marcada.
- **Só no final:** o tempo é contado por matéria ativa. Se uma matéria com questões não chegou a ser ativada, o tempo da sessão é dividido na proporção das questões.
- Sessões sem a indicação de quais questões foram erradas ficam fora dos gráficos que dependem disso.

</details>

<details>
<summary><b>Sequência de estudos</b></summary>

- Cumprir o tempo de um dia de estudo soma 1. Dia de folga não soma nem zera.
- Estudar pelo menos 30 minutos na folga (ou a menor meta, se for menor) rende um congelamento.
- Não cumprir um dia de estudo gasta um congelamento automaticamente. Sem nenhum, a sequência zera.
- Vale o tempo do cronômetro, sem pausas, no dia em que a sessão começou.
- Mudar a meta vale de hoje em diante.

</details>

## Licença

Distribuído sob a [licença MIT](LICENSE). Desenvolvido por [Guilherme Domingues](https://github.com/guilhermedomingues-dev), com o código escrito com auxílio de inteligência artificial.

A fonte [Inter](https://rsms.me/inter/) e os ícones [Lucide](https://lucide.dev) têm licenças próprias, em [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
