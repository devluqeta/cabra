# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 2.x | ✅ |
| 1.x | ❌ |

## Reporting a vulnerability

**Please do not open a public issue for security problems.**

Report privately via GitHub Security Advisories ("Security" → "Report a vulnerability") or by contacting the maintainer listed in `package.json`.

Include:
- Description and impact.
- Steps to reproduce.
- Affected version and platform.
- Any suggested mitigation.

We aim to acknowledge reports within 72 hours and to publish a fix as soon as practical.

## Design principles

- **Credentials never leave the machine.** API keys are encrypted at rest with Windows DPAPI (`safeStorage`) and stored as an opaque BLOB.
- **No secret in the renderer.** The UI only ever receives masked previews.
- **No secret in logs.** The logger receives messages and non-sensitive metadata only.
- **Explicit authorization.** Importing credentials from OpenCode requires a user action.
- **Read-only source access.** The app never modifies OpenCode configuration files.
- **Telemetry off.** External telemetry is disabled and not configurable.

## If a credential is exposed

1. Revoke/rotate the key at the provider immediately.
2. Remove it from the vault: Provider detail → Configuração → remove credential.
3. Delete the local database if needed (`%APPDATA%/Cabra`; the previous `%APPDATA%/opencode-control-center` folder is preserved after migration).
4. Report the incident privately.

## Dependency hygiene

`npm audit` is part of the CI pipeline. Known transitive advisories in packaging-only dependencies are tracked in [RELATORIO.md](RELATORIO.md).