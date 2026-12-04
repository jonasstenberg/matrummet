# dev.matrummet.se

A password-protected copy of the app for trying a branch before it reaches production.
It runs on the production server but shares none of its data, secrets or files.

| Part | Where |
|---|---|
| Files | `/opt/matrummet-dev`, run as the user `matrummet-dev` |
| Web app | `matrummet-dev`, 127.0.0.1:3013, own Node 24 |
| Images | `matrummet-dev-image`, port 4016 |
| PostgREST | `postgrest-matrummet-dev`, 127.0.0.1:4446, not exposed by nginx |
| Database | separate Postgres cluster `18/dev`, localhost:5434 |
| nginx | `/etc/nginx/sites-enabled/dev.matrummet.se` |

There is no email service, Stripe, Mistral or Google login here, so signup emails, payments,
AI features and Google login do not work. Add test keys to `/opt/matrummet-dev/env/web.env` if needed.

## Deploy a branch

- Push to the `dev` branch: `git push --force origin my-branch:dev`. The branch must contain
  `.github/workflows/deploy-dev.yml`, so update it from `main` first if it is older than that.
- Or run the "Deploy to dev" workflow from `main` and type a branch name.
- Or from your own machine: `infra/dev/deploy.sh <branch>`.

The last branch deployed wins. Migrations are not undone when you switch to a branch without
them; start the database over if that causes trouble.

## Security

Branch code is built in a CI job without secrets. The deploy key is in the GitHub environment
`dev` (usable from the `dev` and `main` branches only) and can do one thing: start `receive.sh`
as `matrummet-dev-deploy`. That user owns the deployed files and may, through sudo, start
`activate.sh`, which migrates as `matrummet-dev` and restarts the dev services. Files from a
branch are never run, read or copied as root, and the dev database role is never a superuser
outside `reset-db.sh`. Dev still runs on the production machine: it shares CPU, disk and
localhost with it.

## Logins

    ssh <server> 'sudo cat /opt/matrummet-dev/env/{site-login,test-account}.txt'

`site-login.txt` is the nginx password. `test-account.txt` is an app account in the dev database.

## Set up or update the server

Needs the certificate (`acme.sh --issue -d dev.matrummet.se --dns dns_hetznercloud --keylength ec-256 --server letsencrypt`).
Copy this directory to the server and run `sudo bash setup.sh [deploy-key.pub]`. It can be run
again and keeps existing secrets. A new server also needs `reset-db.sh` once, before the first deploy.

## Start the database over

Copy `reset-db.sh` and `flyway/sql` from `main` to the server and run `sudo bash reset-db.sh <sql directory>`.
Deploy again afterwards.
