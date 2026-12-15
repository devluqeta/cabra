# Importação de credenciais / Credential import

## Português

### Como funciona

1. **Descoberta**: o Control Center localiza a instalação do OpenCode (arquivo de serviço, processos e último endpoint válido) e consulta a API local.
2. **Fontes lidas** (somente leitura):
   - `GET /api/credential` na API local do OpenCode.
   - `auth.json` do CLI do OpenCode (`~/.local/share/opencode/auth.json` no Windows: `%USERPROFILE%\.local\share\opencode\auth.json`).
3. **Associação**: cada credencial é associada ao adaptador de cota correto (OpenRouter, Groq, Token Harbor, Google AI Studio, OpenCode) por `integrationID` e/ou prefixo da chave.
4. **Autorização**: nada é importado sem uma ação explícita no assistente ou no botão **Atualizar e importar**.
5. **Armazenamento**: o segredo é cifrado com o `safeStorage` do Windows (DPAPI) e gravado como BLOB no SQLite. A interface recebe apenas a pré-visualização mascarada.
6. **Detecção**: um verificador periódico (intervalo configurável) compara impressões digitais HMAC-like derivadas do segredo (SHA-256, uso interno) para identificar credenciais novas ou alteradas, sem expor hashes na interface.

### O que nunca acontece

- A chave não é exibida, registrada em logs, copiada para `localStorage` ou enviada ao renderer.
- Nenhum arquivo de configuração do OpenCode é modificado.
- Recusar a importação não apaga nem altera credenciais do OpenCode.
- Uma falha temporária de leitura não remove a cópia segura existente.

### Quando a importação automática não é possível

- Se o OpenCode estiver fechado, o `auth.json` ainda pode ser lido; caso contrário, use **Configurar depois** e tente novamente.
- Provedores sem adaptador de cota (ex.: Anthropic) são apenas informados — não são importados.
- Se a criptografia do sistema não estiver disponível, a importação falha com segurança e nada é gravado.

## English

### How it works

1. **Discovery** locates the OpenCode installation and local API.
2. **Read-only sources**: `/api/credential` and the CLI `auth.json`.
3. **Mapping** binds each credential to the correct quota adapter.
4. **Authorization** is always explicit.
5. **Storage** uses Windows DPAPI (`safeStorage`); only masked previews reach the UI.
6. **Detection** compares internal SHA-256 fingerprints to flag new or rotated credentials without exposing them.

### Guarantees

- Secrets are never displayed, logged, stored in plaintext or sent to the renderer.
- OpenCode configuration is never modified.
- Declining import never deletes OpenCode credentials.
- Temporary read failures never delete a valid vault copy.