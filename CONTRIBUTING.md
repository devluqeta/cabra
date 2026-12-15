# Contribuindo com o OpenCode Control Center

Obrigado pelo interesse! Este projeto prioriza **dados reais**, **segurança de credenciais** e **nenhuma simulação**.

## Antes de começar

1. Leia o [README](README.md) e o [SECURITY.md](SECURITY.md).
2. Verifique se há uma issue aberta para o que você pretende fazer.
3. Para mudanças grandes, abra uma issue de discussão primeiro.

## Configuração

```powershell
npm install
npm run verify
```

## Fluxo de trabalho

1. Crie um branch: `feat/…`, `fix/…` ou `docs/…`.
2. Implemente mudanças pequenas e focadas.
3. Mantenha os tipos estritos — evite `any`.
4. Adicione ou atualize testes.
5. Execute:

```powershell
npm run typecheck
npm run scan:secrets
npm test
npm run build
```

6. Abra um Pull Request descrevendo o problema e a solução.

## Regras de ouro

- **Nunca** comite credenciais, `.env`, bancos SQLite reais, logs pessoais ou screenshots com dados privados.
- **Nunca** exponha segredos ao renderer, logs ou APIs internas.
- **Nunca** invente percentuais, saldos ou estados de agente. Se não houver fonte real, exiba "indisponível".
- Preserve os adaptadores e integrações existentes; não substitua dados reais por mocks.
- Mascotes devem ser originais ou ter licença compatível com distribuição pública.

## Estilo

- Português (Brasil) na interface.
- Componentes reutilizáveis, Tailwind e o design system existente.
- Commits claros e atômicos.

## Issues

Inclua: versão do app, versão do OpenCode, passos para reproduzir, comportamento esperado e logs **sem dados sensíveis**.