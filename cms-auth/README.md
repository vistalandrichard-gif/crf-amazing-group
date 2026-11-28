# CRF Amazing Group — CMS auth Worker

This Worker is the sign-in backend for the Sveltia editor at `/admin`.

## Sign-in methods

1. **Username and password** — for Crystal. The Worker checks the stored password hash and, if it matches, hands the CMS a GitHub token that lives only as a Worker secret. The password is never written to the repository or to client JavaScript.
2. **GitHub OAuth** — for Richard’s account `richardcuagdan20-lgtm`. This needs a GitHub OAuth App (or GitHub App) whose callback is `https://<this-worker>/callback`. Until those credentials are set as Worker secrets, the GitHub button will explain the remaining step.

Saves are committed to `richardcuagdan20-lgtm/crf-amazing-group` on `main`, which triggers the GitHub Pages workflow.

## Secrets (never commit these)

Set with Wrangler, or in the Cloudflare dashboard under the Worker’s variables and secrets:

- `EDITOR_USER` — editor username
- `EDITOR_PASS_HASH` — salted PBKDF2 hash (`pbkdf2-sha256$iterations$saltHex$hashHex`)
- `GITHUB_TOKEN` — a fine-grained personal access token is best: this repository only, Contents read and write. A broader token works but is riskier if it reaches a browser after password sign-in.
- `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` — only after the OAuth App exists
- `SESSION_SECRET` — random string used to sign OAuth state

## OAuth App (Richard)

GitHub does not let this be created through the API. In a browser:

1. Open [GitHub Developer settings → OAuth Apps](https://github.com/settings/developers) and click **New OAuth App**.
2. Application name: `CRF Amazing Group CMS`
3. Homepage URL: `https://rlcresidencesglobalcrf.com/` (the GitHub Pages URL `https://richardcuagdan20-lgtm.github.io/crf-amazing-group/` remains valid until the custom domain is live)
4. Authorization callback URL: `https://crf-cms-auth.<workers-subdomain>.workers.dev/callback`
5. Register the application, create a client secret, and add `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` as Worker secrets. Deploy or save.

## Local secrets file

`.dev.vars` is gitignored. Do not put passwords or tokens in source files.


## To finish password sign-in

Password checking is already configured on the Worker (a salted hash, not the raw password). One secret is still missing: `GITHUB_TOKEN`. Until it is set, a correct username and password will be accepted but the editor cannot write to the repository.

Create a **fine-grained personal access token** (preferred over a classic or account-wide token):

1. Open [Fine-grained personal access tokens](https://github.com/settings/personal-access-tokens) and click **Generate new token**.
2. Name it `CRF Amazing Group CMS`.
3. Set an expiry (90 days is a reasonable start).
4. Resource owner: `richardcuagdan20-lgtm`.
5. Under **Repository access**, choose **Only select repositories** and pick `crf-amazing-group`.
6. Under **Permissions** → **Repository permissions**:
   - Contents: **Read and write**
   - Pull requests: **Read and write** (only needed if you later turn on Sveltia’s editorial workflow)
7. Generate the token and copy it once.

Then add it as a Worker secret, without putting it in the repo or in any client file:

1. Open [Workers & Pages](https://dash.cloudflare.com/6a8b7b86ff277f3f8426f67afed521b9/workers-and-pages) and select **crf-cms-auth**.
2. Go to **Settings** → **Variables and Secrets**.
3. Add a secret named `GITHUB_TOKEN` and paste the token.
4. Save. No code deploy is required; the running Worker will see the new secret after the secret version is published.

A broader GitHub token with the `repo` scope would also work, but it can reach more repositories than this site needs. Prefer the fine-grained token above.
