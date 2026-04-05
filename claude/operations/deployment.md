# Spec: VPS Deployment

---

## Stack on the Server

One VPS (Ubuntu 24.04 LTS). All services run on the same machine.

| Service | How It Runs |
|---------|-------------|
| Django (WSGI) | Gunicorn behind Nginx (reverse proxy) |
| Celery Worker | systemd service, 2 workers |
| Celery Beat | systemd service, 1 process |
| Redis | apt install, systemd |
| PostgreSQL 16 | apt install, systemd, with pgvector extension |
| Nginx | Reverse proxy + static files; SSL via Certbot (Let's Encrypt) |

No Docker in production. Docker is useful for local dev (docker-compose with postgres, redis, django, webpack). On the VPS, run everything natively via systemd. Simpler to debug, fewer moving parts, lower resource usage.

---

## Nginx Configuration

Nginx proxies to Gunicorn on localhost:8000. SSL via Certbot (`certbot --nginx`), which handles Let's Encrypt certificate issuance and auto-renewal.

```nginx
server {
    listen 443 ssl;
    server_name nyaga.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location /static/ {
        alias /path/to/nyaga/server/static/;
    }
}
```

WhiteNoise handles Django static files, but you can also let Nginx serve `server/static/` directly for better performance.

---

## WhiteNoise for Static Files

Django serves all static files via WhiteNoise middleware. No Caddy/Nginx static file rules needed. WhiteNoise adds compression (gzip + brotli) and cache headers automatically.

The React app bundle (built by webpack) lives in `server/static/ui/`. WhiteNoise serves it. Fast.

---

## Media Files

`media/` stays on disk at its default location in the Django project. It is NOT served publicly via any web server. Media files are accessed:
- By Django views (for downloads, exports — authenticated endpoints)
- By Celery workers (for reading skill files, writing summaries)
- By management commands (for ad-hoc analysis runs)

All processes have filesystem access because they all run on the same VPS. No S3. No cloud storage. This is deliberate — it keeps the agent → filesystem → Django loop fast and simple.

---

## Backup Strategy

- PostgreSQL: daily pg_dump to a separate disk or off-site (rsync to a backup VPS or Backblaze B2)
- media/ directory: daily rsync to the same backup location
- Retention: keep 30 days of daily backups

---

## VPS Sizing

For one user with ~50 interactions/day:
- **2 vCPU, 4 GB RAM** is plenty
- Postgres, Redis, Django, Celery, and Nginx all fit comfortably
- Estimated disk: <10 GB for years of use (text is small)
- Estimated cost: $10-20/month on Hetzner, DigitalOcean, or Linode

---

## Environment Variables

All secrets (Django SECRET_KEY, database URL, API keys for Claude/OpenAI/Whisper, GitHub tokens, Expo push credentials) live in environment variables, loaded via a `.env` file that is NOT in git. Gunicorn and Celery read from the same `.env`.

---

## Deployment Flow

1. Push to main branch
2. SSH to VPS, pull latest code
3. `pip install -r requirements.txt`
4. `python manage.py migrate`
5. `python manage.py collectstatic --noinput`
6. `cd ui && npm run build` (outputs to server/static/ui/)
7. `sudo systemctl restart gunicorn celery-worker celery-beat`

Later, automate this with a simple bash script or a GitHub Action that SSHes in and runs these steps. No Kubernetes. No CI/CD pipeline. Just a shell script.

---

## Supabase vs Self-Hosted (Decision)

**Self-hosted from day one.** Here's why:

- You want agents to have filesystem access to media/skills/. On Supabase, you'd need to use their Storage API for markdown files, adding latency and complexity.
- You want Celery workers running on the same machine as your database. Supabase is a remote database — Celery connects over the network.
- You're a solo user. The ops burden of PostgreSQL on a VPS is: `apt install postgresql`, configure pgvector, done. It's not complex.
- Supabase's auth is useful for multi-user apps. You have one user. Django's built-in auth + a service token for agents is sufficient.

Start self-hosted. It's simpler for your architecture. Supabase abstracts things you need direct access to.
