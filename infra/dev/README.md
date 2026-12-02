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

    infra/dev/deploy.sh <branch>

Builds the branch, copies it over, runs its migrations and restarts dev. The last branch deployed wins.
Migrations are not undone when you switch to a branch without them; see below to start over.

## Logins

    ssh <server> 'sudo cat /opt/matrummet-dev/env/{site-login,test-account}.txt'

`site-login.txt` is the nginx password. `test-account.txt` is an app account in the dev database.

## Set up or update the server

Needs the certificate (`acme.sh --issue -d dev.matrummet.se --dns dns_hetznercloud --keylength ec-256 --server letsencrypt`).
Copy this directory to the server and run `sudo bash setup.sh`. It can be run again and keeps existing secrets.

## Start the database over

    sudo -u postgres psql -p 5434 -c 'DROP DATABASE matrummet WITH (FORCE)'
    sudo -u postgres psql -p 5434 -c "CREATE DATABASE matrummet OWNER matrummet TEMPLATE template0 ENCODING 'UTF8'"

Then deploy again. Always include `-p 5434`: without it, `psql` connects to production.
