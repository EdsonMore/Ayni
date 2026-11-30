# AYNI

App privada para parejas (Expo + React Native). Fase 1: auth simulado, vinculación, racha, pregunta diaria y corazón.

## Requisitos

- Node 24+
- PostgreSQL local con la base `ayni` y el esquema aplicado:
  ```bash
  psql -U postgres -c "CREATE DATABASE ayni"
  psql -U postgres -d ayni -f supabase/schema.sql
  ```
- `npm install`
- Copia `.env.example` a `.env` y completa `DATABASE_URL`.

## Levantar el entorno local

1. **API** (expone PostgreSQL a la app):
   ```bash
   npm run api
   ```
2. **Túnel** (en otra terminal) para que el celular llegue a la API:
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
3. **Actualiza `.env`** con la URL `https://….trycloudflare.com` que imprime el túnel (cambia en cada arranque):
   ```
   EXPO_PUBLIC_API_URL=https://xxxx.trycloudflare.com
   ```
   Luego inicia la app con `npx expo start` (reinícialo si ya estaba corriendo, para que tome el nuevo `.env`).

## Comandos útiles

- `npm test`: tests de la lógica de racha
- `npx tsc --noEmit` y `npx expo lint`: tipos y lint

## Estructura

- `src/app/`: pantallas (Expo Router)
- `src/lib/db/`: única capa de datos. `index.ts` es lo que usa la app; `pg.ts` y `server.ts` se reemplazan por `supabase-js` al migrar.
- `src/lib/streak.ts`: lógica de racha y multiplicador
- `supabase/schema.sql`: esquema de la base
