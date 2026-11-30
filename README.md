# AYNI

App privada para parejas, hecha con Expo SDK 58 y React Native. Dos personas se vinculan con un código de 6 dígitos y comparten un espacio propio: una racha diaria, una pregunta del día, recuerdos, notas selladas, una alcancía, su estado de ánimo y juegos con puntos de amor.

> **Estado:** QA aprobado (21 pruebas unitarias + 11 comprobaciones de integración), probada en celular y lista para producción local (PostgreSQL en tu PC + túnel). Para publicarla, ver [Siguientes pasos](#siguientes-pasos-supabase-y-google-play).

**Capturas:** guarda las capturas del celular en `docs/capturas/` (por ejemplo `inicio.png`, `pregunta.png`, `juegos.png`) y enlázalas aquí con `![Inicio](docs/capturas/inicio.png)`. También sirven para la ficha de Google Play.

## Qué hace

| Pantalla | Funciones |
|---|---|
| **Inicio** | Foto de perfil y saludo, estado de tu pareja, días juntos, racha con multiplicador y puntos, misiones del día, rescate de racha, distancia en km, alcancía AYNI y corazón para mandar latidos |
| **Pregunta** | Pregunta del día con bloqueo mutuo: la respuesta del otro solo se ve cuando ambos respondieron. **📖 Historial**: álbum de respuestas pasadas con "❤️ Me gustó" |
| **Diario** | Bóveda de recuerdos con foto o video, fecha, foto a pantalla completa y opción de borrar tus propios recuerdos |
| **Juegos** 🎲 | Ruleta de retos (+20 puntos de amor por reto, máximo 3 retos al día) y **Nuestra Historia**: línea del tiempo con sus hitos |
| **Nosotros** | Estadísticas de pareja, ánimo diario (14 días), acceso a la Cápsula y guía anti-pelea |
| **Cápsula** (desde Nosotros) | Cápsula del tiempo y baúl de "No lo dije": notas que se abren en una fecha futura |
| **Perfil** (⚙️) | Foto de perfil, estado rápido (🎮 💼 😴 🍔 ❤️), estado de tu pareja y código de pareja |
| **Widget** | La nota más reciente de tu pareja o su ánimo de hoy (solo con development build) |

**Alcancía AYNI:** dinero simbólico, sin pagos reales. Pueden depositar S/ 0.50, 1.00 o 5.00, ponerse una meta con barra de progreso y usar S/ 0.90 del fondo para rescatar la racha (máximo 3 al mes). El rescate gratis se consigue con la misión de tocar los dos el corazón con menos de 1 minuto de diferencia.

**Misiones y puntos de amor:** cada día hay 3 misiones para la pareja: mandar un latido (10 pts), subir un recuerdo (30 pts) y responder la pregunta (50 pts). Se completan solas al hacer la acción (la puede hacer cualquiera de los dos) y suman una sola vez a `couples.love_points`. Los puntos son virtuales.

**Privacidad:** la ubicación se guarda redondeada a ~1 km (la base de datos no admite más precisión) y las notas selladas no salen del servidor antes de su fecha de apertura.

### Historial de fases

- **Fase 1:** auth simulado, vinculación con código, racha con multiplicador, pregunta diaria con bloqueo mutuo y corazón.
- **Fase 2:** bóveda de recuerdos (foto/video), días juntos, cápsula del tiempo y baúl de "No lo dije".
- **Fase 3:** rescate de racha (alcancía AYNI), distancia en km y notificaciones locales.
- **Fase 4:** estadísticas de pareja, registro de ánimo (14 días), guía anti-pelea y widget de pantalla de inicio.
- **Fase 4.5:** perfil (foto, estado rápido, código de pareja), alcancía con meta y depósitos, foto a pantalla completa y borrar recuerdos propios.
- **Fase 5:** historial de preguntas con reacciones, misiones diarias con puntos de amor, ruleta de retos y línea del tiempo. La Cápsula pasa de pestaña a Nosotros (Android admite máximo 5 pestañas).
- **Fase 5.1:** límite de 3 retos de ruleta por día (hora de Lima) y QA de integración automático (`npm run qa`).

## Requisitos

- Node 24+
- PostgreSQL 13+ local con la base `ayni` y el esquema aplicado:
  ```bash
  psql -U postgres -c "CREATE DATABASE ayni"
  psql -U postgres -d ayni -f supabase/schema.sql
  ```
  Si ya tenías la base de fases anteriores, aplica solo los bloques nuevos del final de `supabase/schema.sql` ("Fase 4": tabla `moods`; "Fase 4.5": foto/estado en `users` y `savings_goal` en `couples`; "Fase 5": `answers.id`, tablas `reactions` y `missions`, y `love_points` en `couples`; "Fase 5.1": `challenges_day` y `challenges_count` en `couples`).
- [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) para el túnel
- `npm install`
- Copia `.env.example` a `.env` y completa `DATABASE_URL`.

## Pruebas

```bash
npm test          # pruebas unitarias (lógica pura, sin base de datos)
npm run qa        # QA de integración contra la base local
```

`npm run qa` simula a dos personas usando la app: crea los usuarios A y B, los vincula y comprueba que las 3 misiones se completan con su acción (latido, recuerdo, pregunta) y suman puntos una sola vez. También comprueba que la ruleta acepta 3 retos y rechaza el 4.º, que el historial sale ordenado y respeta el bloqueo mutuo, que el "Me gustó" funciona y que Nuestra Historia genera sus hitos. Al terminar borra todos los datos de prueba, aunque alguna comprobación falle. Solo necesita `DATABASE_URL`; no hace falta la API ni el celular.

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
4. **App:**
   ```bash
   npx expo start
   ```
   Escanea el QR con Expo Go (o con tu development build). Si ya estaba corriendo, reinícialo para que tome el nuevo `.env`.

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

- `npm test`: tests de racha, fechas, distancia, estadísticas y montos de la alcancía
- `npx tsc --noEmit` y `npx expo lint`: tipos y lint
- `npx expo export --platform android`: comprueba que el bundle compila
- `npx expo-doctor`: revisa dependencias y configuración

## Estructura

- `src/app/`: pantallas (Expo Router). `(tabs)/`: Inicio, Pregunta, Diario, Juegos y Nosotros; fuera de pestañas: `capsula.tsx`, `historial.tsx`, `historia.tsx`, `perfil.tsx`, `guia.tsx`, `login.tsx` y `vincular.tsx`.
- `src/components/`: `ui.tsx` (componentes base y avatar) y `fund-modal.tsx` (alcancía).
- `src/lib/db/`: única capa de datos. `index.ts` es lo que usa la app; `pg.ts` y `server.ts` se reemplazan por `supabase-js` al migrar; `qa.ts` es el QA de integración.
- `src/lib/`: lógica pura con tests (`streak.ts`, `geo.ts`, `profile.ts`, `games.ts`), notificaciones, preguntas, sesión y tema.
- `src/widgets/`: widget de pantalla de inicio (solo development build).
- `supabase/schema.sql`: esquema de la base (10 tablas).

## Siguientes pasos: Supabase y Google Play

**Supabase**
1. Crear el proyecto y correr `supabase/schema.sql` en el SQL Editor, con `users.id` referenciando `auth.users(id)`.
2. Activar Supabase Auth (email con enlace mágico o contraseña) en lugar del login simulado.
3. Mover fotos, videos y avatares de `bytea` a Supabase Storage (bucket privado, URLs firmadas).
4. Agregar políticas RLS: cada usuario solo lee y escribe las filas de su pareja.
5. Mover a funciones de Postgres (RPC) o Edge Functions las reglas que hoy están en `pg.ts`: bloqueo mutuo de respuestas, notas selladas, rescate y límites de la alcancía.
6. Reescribir `src/lib/db/index.ts` con `supabase-js` y borrar `pg.ts` y `server.ts`.

**Google Play**
1. Cambiar `com.ayni.app` por tu identificador definitivo en `app.json`.
2. Crear una cuenta de Google Play Console (pago único de US$ 25).
3. Generar el build de producción: `npx eas-cli@latest build --profile production --platform android` (genera un `.aab`).
4. Preparar la ficha: ícono, capturas, descripción, política de privacidad (la app usa ubicación aproximada y fotos) y formulario de seguridad de los datos.
5. Subir primero a prueba interna o cerrada y después a producción: `npx eas-cli@latest submit --platform android`.
6. Publicar actualizaciones de JavaScript sin pasar por la tienda con `npx eas-cli@latest update`.
