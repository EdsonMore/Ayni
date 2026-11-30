# AYNI

App privada para parejas (Expo SDK 58 + React Native).

- **Fase 1:** auth simulado, vinculación con código, racha con multiplicador, pregunta diaria con bloqueo mutuo y corazón.
- **Fase 2:** bóveda de recuerdos (foto/video), días juntos, cápsula del tiempo y baúl de "No lo dije".
- **Fase 3:** rescate de racha (alcancía AYNI), distancia en km y notificaciones locales.
- **Fase 4:** estadísticas de pareja, registro de ánimo (14 días), guía anti-pelea y widget de pantalla de inicio.
- **Fase 4.5:** perfil (foto, estado rápido, código de pareja), alcancía con meta y depósitos (el rescate pagado descuenta del fondo), foto a pantalla completa y borrar recuerdos propios.

## Requisitos

- Node 24+
- PostgreSQL local con la base `ayni` y el esquema aplicado:
  ```bash
  psql -U postgres -c "CREATE DATABASE ayni"
  psql -U postgres -d ayni -f supabase/schema.sql
  ```
  Si ya tenías la base de fases anteriores, aplica solo los bloques nuevos del final de `supabase/schema.sql` ("Fase 4": tabla `moods`; "Fase 4.5": foto/estado en `users` y `savings_goal` en `couples`).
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

## Development build (widgets y push real)

Expo Go **no** incluye el módulo nativo de widgets (`expo-widgets`). En Expo Go la app funciona igual, pero el widget no aparece: `src/lib/widget.ts` lo detecta y no hace nada. Para ver el widget hace falta un development build:

### Con EAS (en la nube, sin Android Studio ni Xcode)

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure          # la primera vez; crea eas.json
npx eas-cli@latest build --profile development --platform android
npx eas-cli@latest build --profile development --platform ios   # requiere cuenta de Apple Developer
```

Instala el build en el celular (EAS te da un QR o link) y luego:

```bash
npx expo start --dev-client
```

### En local

```bash
npx expo run:android    # requiere Android Studio / SDK
npx expo run:ios        # requiere macOS + Xcode
```

### Agregar el widget

- **Android:** mantén presionada la pantalla de inicio → Widgets → AYNI.
- **iOS:** mantén presionada la pantalla de inicio → "+" → AYNI (tamaño pequeño o mediano).

El widget muestra la nota más reciente que tu pareja te dejó y que ya se abrió (cápsula o "No lo dije"); si no hay, su ánimo de hoy (o el tuyo). Se actualiza al abrir la app y cada minuto mientras está abierta.

Archivos: `src/widgets/ayni.tsx` (iOS, SwiftUI), `src/widgets/ayni.android.tsx` (Android, Compose) y la configuración `expo-widgets` en `app.json`. Los identificadores (`com.ayni.app`, `group.com.ayni.app`) son provisionales: cámbialos por los tuyos antes de publicar.

### Push real

Las notificaciones actuales son locales (las programa cada celular). Para push remotas con `expo-notifications` hace falta el development build, un proyecto EAS (`projectId` en `app.json`, lo agrega `eas build:configure`) y credenciales FCM (Android) / APNs (iOS), que EAS gestiona con `npx eas-cli@latest credentials`.

## Comandos útiles

- `npm test`: tests de la lógica de racha, fechas y estadísticas
- `npx tsc --noEmit` y `npx expo lint`: tipos y lint
- `npx expo-doctor`: revisa dependencias y configuración

## Estructura

- `src/app/`: pantallas (Expo Router). `(tabs)/nosotros.tsx`: estadísticas y ánimo; `guia.tsx`: guía anti-pelea.
- `src/widgets/`: widget de pantalla de inicio (solo development build).
- `src/lib/db/`: única capa de datos. `index.ts` es lo que usa la app; `pg.ts` y `server.ts` se reemplazan por `supabase-js` al migrar.
- `src/lib/streak.ts`: lógica de racha, multiplicador y fechas
- `supabase/schema.sql`: esquema de la base
