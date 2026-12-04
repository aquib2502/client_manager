# Deployment (VPS)

Live at **https://asif.insulamumbaitours.in**, on the VPS (`deployer@69.62.73.169`, SSH port
2222) as its own Docker Compose project (`crm`). The shared stack file
(`~/app/stack/docker-compose.yml`) is not used or changed.

| What | Where |
|---|---|
| Code | `~/app/stack/insurance-crm` (clone of `git@github.com:aquib2502/client_manager.git`) |
| Services | `crm-db` (Postgres 16), `crm-api`, `crm-web`, defined in `deploy/docker-compose.yml` |
| Public port | `3010` (crm-web only). Nginx Proxy Manager forwards the domain here with HTTPS. |
| Secrets | `~/app/stack/insurance-crm/.env` (app) and `.env.db` (database), server only, never in git |
| Data | `~/crm-data/postgres`, `~/crm-data/uploads` |
| Photo backup | `~/crm-data/uploads-backup`, copied automatically on every deploy (`crm-uploads-backup`); not copied between deploys |
| Backups | `~/crm-data/backups`, daily at 02:15 by cron (`deploy/backup-db.sh`), 14 days kept |

## Update to the latest code

```sh
cd ~/app/stack/insurance-crm && git pull
docker compose -f deploy/docker-compose.yml up -d --build
```

This only ever touches the `crm-*` containers. Photos are copied to the backup folder first. Database migrations run automatically when
`crm-api` starts.

## Set or reset the login password

```sh
docker exec -it crm-api node --import tsx src/cli/set-password.ts
```

It asks for the password without showing it (at least 10 characters).

## Logs and status

```sh
cd ~/app/stack/insurance-crm && docker compose -f deploy/docker-compose.yml ps
docker logs --tail 100 crm-api
```

## Nginx Proxy Manager

Proxy host `asif.insulamumbaitours.in` forwards to `http://crm-web:3010` (or the server IP on
port 3010), with Websockets support and a Let's Encrypt certificate (Force SSL on). The login
cookie is marked Secure, so the site must be opened over HTTPS.
