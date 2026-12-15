# Screenshots

Este diretório está reservado para capturas **sanitizadas** da interface.

## Regras

- Nunca comite capturas com chaves, e-mails, nomes de conta, caminhos pessoais ou histórico real de uso.
- Use um perfil limpo:

```powershell
$env:OCC_DATA_DIR="$PWD\.smoke-profile"
npm run smoke
```

- As imagens geradas em `artifacts/` são ignoradas pelo Git por padrão. Revise manualmente antes de copiar qualquer arquivo para cá.
- Para capturas nos temas **claro e escuro** (perfil isolado, nada do uso normal é tocado):

```powershell
npm run screenshots   # artifacts/visual/light-*.png e dark-*.png
```

- Prefira capturas do Painel, Cotas (anéis), Agent Workspace e Mascotes sem dados sensíveis.

Enquanto não houver capturas sanitizadas revisadas, o README não inclui imagens para evitar expor dados privados.