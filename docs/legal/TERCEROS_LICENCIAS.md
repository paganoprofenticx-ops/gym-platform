# Avisos de terceros y licencias

> Documento generado automáticamente con `npm run legal:notices`. Versión de `package.json`: 0.1.0. No editar a mano.

KINETIC es software propietario. El uso de la plataforma no concede ningún derecho sobre el código
ni sobre las marcas de terceros. Se respetan las licencias de cada dependencia incluida.

## Servicios externos y recursos

| Servicio | Función | Marco / licencia |
|---|---|---|
| Supabase (PostgreSQL, Auth, Storage, Edge/Functions) | Procesador de datos personales: base de datos, autenticación, archivos privados y correos transaccionales. | [Servicio contratado (DPA de Supabase)](https://supabase.com/legal/privacy) |
| Vercel | Alojamiento, CDN y ejecución de la aplicación (logs de acceso, IP y User-Agent). | [Servicio contratado (DPA de Vercel)](https://vercel.com/legal/dpa) |
| Mercado Pago / MercadoLibre | Procesador de pagos online preexistentes (webhook firmado y consulta de pagos). Los pagos en el local no pasan por este servicio. | [Servicio contratado (Términos y Política de Privacidad de Mercado Pago)](https://www.mercadopago.com.ar/ayuda/terminos-y-politicas_194) |
| Proveedores de Web Push (FCM/Google, APNs/Apple, Mozilla, Windows, Opera, Yandex) | Entrega de notificaciones push a los dispositivos que subscriben voluntariamente el usuario (VAPID). | [Servicios de plataforma del dispositivo/navegador](https://developer.mozilla.org/en-US/docs/Web/API/Push_API) |
| Google Fonts (Space Grotesk, Plus Jakarta Sans, JetBrains Mono) | Tipografías auto-alojadas en el build mediante next/font/google; sin peticiones a Google desde el navegador. | [SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/) |

## Dependencias npm (39 paquetes)

| Paquete | Versión | Licencia | Uso |
|---|---|---|---|
| @dnd-kit/core | 6.3.1 | [MIT](https://opensource.org/license/mit) | Producción |
| @dnd-kit/sortable | 10.0.0 | [MIT](https://opensource.org/license/mit) | Producción |
| @dnd-kit/utilities | 3.2.2 | [MIT](https://opensource.org/license/mit) | Producción |
| @hookform/resolvers | 7.0.25 | [MIT](https://opensource.org/license/mit) | Producción |
| @radix-ui/react-dialog | 1.3.6 | [MIT](https://opensource.org/license/mit) | Producción |
| @radix-ui/react-label | 2.1.21 | [MIT](https://opensource.org/license/mit) | Producción |
| @radix-ui/react-select | 2.5.1 | [MIT](https://opensource.org/license/mit) | Producción |
| @radix-ui/react-slot | 1.5.4 | [MIT](https://opensource.org/license/mit) | Producción |
| @supabase/ssr | 0.12.7 | [MIT](https://opensource.org/license/mit) | Producción |
| @supabase/supabase-js | 2.121.0 | [MIT](https://opensource.org/license/mit) | Producción |
| @tailwindcss/postcss | 4.3.5 | [MIT](https://opensource.org/license/mit) | Desarrollo / pruebas |
| @types/node | 24.19.5 | [MIT](https://opensource.org/license/mit) | Desarrollo / pruebas |
| @types/qrcode | 1.5.6 | [MIT](https://opensource.org/license/mit) | Desarrollo / pruebas |
| @types/react | 19.3.4 | [MIT](https://opensource.org/license/mit) | Desarrollo / pruebas |
| @types/react-dom | 19.3.0 | [MIT](https://opensource.org/license/mit) | Desarrollo / pruebas |
| @types/web-push | 3.6.4 | [MIT](https://opensource.org/license/mit) | Desarrollo / pruebas |
| class-variance-authority | 0.7.1 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | Producción |
| clsx | 2.1.1 | [MIT](https://opensource.org/license/mit) | Producción |
| date-fns | 4.4.0 | [MIT](https://opensource.org/license/mit) | Producción |
| eslint | 9.39.5 | [MIT](https://opensource.org/license/mit) | Desarrollo / pruebas |
| eslint-config-next | 16.5.3 | [MIT](https://opensource.org/license/mit) | Desarrollo / pruebas |
| idb | 8.0.4 | [ISC](https://opensource.org/license/isc-license-txt) | Producción |
| jsqr | 1.4.0 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | Producción |
| lucide-react | 1.95.0 | [ISC](https://opensource.org/license/isc-license-txt) | Producción |
| next | 16.5.3 | [MIT](https://opensource.org/license/mit) | Producción |
| playwright-core | 1.65.1 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | Desarrollo / pruebas |
| qrcode | 1.5.4 | [MIT](https://opensource.org/license/mit) | Producción |
| react | 19.3.1 | [MIT](https://opensource.org/license/mit) | Producción |
| react-dom | 19.3.1 | [MIT](https://opensource.org/license/mit) | Producción |
| react-hook-form | 7.94.0 | [MIT](https://opensource.org/license/mit) | Producción |
| recharts | 3.11.3 | [MIT](https://opensource.org/license/mit) | Producción |
| sonner | 2.0.8 | [MIT](https://opensource.org/license/mit) | Producción |
| tailwind-merge | 3.7.3 | [MIT](https://opensource.org/license/mit) | Producción |
| tailwindcss | 4.3.5 | [MIT](https://opensource.org/license/mit) | Desarrollo / pruebas |
| tw-animate-css | 1.5.0 | [MIT](https://opensource.org/license/mit) | Desarrollo / pruebas |
| typescript | 5.9.3 | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) | Desarrollo / pruebas |
| vitest | 5.1.2 | [MIT](https://opensource.org/license/mit) | Desarrollo / pruebas |
| web-push | 4.0.0 | [MPL-2.0](https://www.mozilla.org/en-US/MPL/2.0/) | Producción |
| zod | 4.6.7 | [MIT](https://opensource.org/license/mit) | Producción |

## Nota sobre licencias copyleft débiles

`web-push` se distribuye bajo **MPL-2.0**: si se modificaran sus archivos fuente, esas modificaciones
deben publicarse bajo MPL-2.0. KINETIC lo consume sin modificar su código, por lo que no se distribuyen
fuentes modificadas. El resto de las dependencias de producción son MIT, Apache-2.0 o ISC.

Las tipografías de Google Fonts se sirven bajo SIL OFL 1.1 y se empaquetan en el build
(`next/font/google`), por lo que el navegador no realiza solicitudes a Google.
