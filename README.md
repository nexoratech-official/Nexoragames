# Nexora Games

A dark neon game download site for PC and Android, with a password-protected admin dashboard.

- Public site: homepage, featured game, search, genre filter, sorting, PC and Android sections, game detail with download button
- Admin dashboard at `/admin`: sign in, add, edit and delete games, upload cover images and APK / EXE / MSI / ZIP packages, or attach an external download link
- Backend: Express API, file uploads with Multer, game listings stored in `data/games.json`
- No build step. The site is plain HTML, CSS and JavaScript served by Express.

## Run it locally

You need Node.js 20.6 or newer.

```bash
cd nexora-games
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Open `.env` and set:

- `ADMIN_PASSWORD`: a long unique password (10+ characters)
- `SESSION_SECRET`: a random string (24+ characters). Generate one with
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

The server refuses to start while these still hold the placeholder values.

```bash
npm start
```

- Site: http://localhost:3000
- Admin: http://localhost:3000/admin

The six games in `data/seed.json` are samples with no files. Delete them from the dashboard once you add your own.

## Folder layout

```
server.js               Express server, API, auth, uploads
data/games.json         Game listings (created on first run from seed.json)
storage/uploads/covers  Cover images (served publicly)
storage/uploads/packages  APK / EXE / MSI / ZIP files (only served through /download/:id)
public/                 Website and admin dashboard
```

## How downloads work

Uploaded packages are stored under random names outside the public folder. Visitors download them through `/download/:id`, which counts the download and sends the file with its original name. If a game has no uploaded package but has an external link, the visitor is redirected there.

## Security built in

- Server-side admin login with a signed, HttpOnly, SameSite=Strict cookie that expires after 8 hours
- Login attempts limited to 8 per 15 minutes per IP address
- Admin write requests require a custom header, which blocks cross-site form posts
- Uploads limited by extension and size (`MAX_UPLOAD_MB`, default 500), stored under random names
- Content Security Policy and other security headers on every response

## Before you put it on the internet

1. Serve it over HTTPS (Nginx or Caddy as a reverse proxy, or a host that provides HTTPS) and set `NODE_ENV=production` so the cookie is marked Secure.
2. Keep `storage/` and `data/` on persistent disk, and back them up. Platforms with temporary disks will lose uploads on restart.
3. Scan every package for malware before you upload it. Only host files you own or have permission to distribute, and review the laws on game distribution where you operate.
4. If your reverse proxy limits upload size (Nginx `client_max_body_size`), raise it to match `MAX_UPLOAD_MB`.
5. For many thousands of games or several admins, move from `games.json` to a database such as SQLite or PostgreSQL.

## API summary

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/games?platform=&genre=&q=&sort=&featured=` | List games |
| GET | `/api/genres` | List genres |
| GET | `/download/:id` | Download a game |
| POST | `/api/admin/login` | Sign in |
| POST | `/api/admin/logout` | Sign out |
| GET/POST | `/api/admin/games` | List / add (admin) |
| PUT/DELETE | `/api/admin/games/:id` | Edit / delete (admin) |
