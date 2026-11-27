# Deployment (VPS)

Live at **https://asif.insulamumbaitours.in**, running in the existing Docker Compose stack on
the VPS (`deployer@69.62.73.169`, SSH port 2222), next to the other apps.

| What | Where |
|---|---|
| Code | `~/app/stack/insurance-crm` (clone of `git@github.com:aquib2502/client_manager.git`) |
| Services | `crm-db` (Postgres 16), `crm-api`, `crm-web`, defined in `~/app/stack/docker-compose.yml` (copy in `deploy/stack-services.yml`) |
| Public port | `3010` (crm-web only). Nginx Proxy Manager forwards the domain here with HTTPS. |
| Secrets | `~/app/stack/insurance-crm/.env` (app) and `.env.db` (database), server only, never in git |
| Data | `~/crm-data/postgres`, `~/crm-data/uploads` |
| Backups | `~/crm-data/backups`, daily at 02:15 by cron (`deploy/backup-db.sh`), 14 days kept |

## Update to the latest code

```sh
cd ~/app/stack/insurance-crm && git pull
cd ~/app/stack && docker compose build crm-api crm-web && docker compose up -d --no-deps crm-api crm-web
```

Always name the CRM services. A bare `docker compose up -d` would act on every app in the stack.
Database migrations run automatically when `crm-api` starts.

## Set or reset the login password

```sh
docker exec -it crm-api node --import tsx src/cli/set-password.ts
```

It asks for the password without showing it (at least 10 characters).

## Logs and status

```sh
cd ~/app/stack && docker compose ps crm-db crm-api crm-web
docker logs --tail 100 crm-api
```

## Nginx Proxy Manager

Proxy host `asif.insulamumbaitours.in` forwards to `http://crm-web:3010` (or the server IP on
port 3010), with Websockets support and a Let's Encrypt certificate (Force SSL on). The login
cookie is marked Secure, so the site must be opened over HTTPS.
