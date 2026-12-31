# Security

## Reporting a problem

Please report security issues privately through GitHub: **Security → Report a vulnerability** on this repository. Do not open a public issue for a security problem.

You can expect a first reply within a few days. Fixes ship as a new npm release and a new deploy of the website.

## Supported versions

Only the latest release of `potluck-gtm` on npm and the current website are supported.

## How Potluck protects your data

- **Almost no backend.** The website is static files: no account, no database, no analytics. The hosted site has three optional server functions (password reset emails, Apollo lookups with your own key, company icons and contact photos). They store nothing.
- **Encrypted vault.** Everything you enter is stored in your browser, encrypted with a key derived from your password. There is no reset: a lost password means the data is gone.
- **Two network guards.** The build ships a strict Content-Security-Policy whose `connect-src` lists only the known data sources and AI providers. On top of that, the app blocks any request to a host you have not turned on, and logs every attempt in the Activity log.
- **Privacy shield.** Personal data is pseudonymized before it is sent to a cloud AI.
- **CSV exports** are protected against formula injection.
- **Local helper (`npx potluck-gtm serve`):** listens on `127.0.0.1` only, needs a random per-run token, checks the `Host` header and origin, accepts `GET` only, and fetches only public addresses: it resolves the host itself, refuses it if any address is private, loopback, link-local or cloud metadata, then connects to that exact IP (TLS still checks the real host name). It follows at most 3 redirects (each checked again) and caps responses at 5 MB and 15 seconds.
- **AI keys on the command line** are stored in the OS password store (macOS Keychain, Linux Secret Service, Windows DPAPI), passed to it on stdin and never on a command line or in a plain file.
- **Tests.** The end-to-end suite fails if creating a vault and finishing setup sends any request off the app's own origin.

See [docs/guide.md](docs/guide.md#17-security-model) for more.
