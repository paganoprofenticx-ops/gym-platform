# Gimnasios por subdominio

Cada sede usa `https://<slug>.<dominio-base>`; por ejemplo, `https://move.kinectic.com.ar`.
El dominio base predeterminado es `kinectic.com.ar` y se puede cambiar con
`TENANT_BASE_DOMAIN`. Los slugs se administran en **Panel → Gimnasios** y se usan
como subdominio; los nombres reservados de plataforma no se pueden asignar.

## Configuración previa a producción

Estos pasos necesitan acceso al proveedor del dominio, Vercel y Supabase; no se
pueden completar desde el código:

1. En Vercel, agregar el dominio raíz y el wildcard `*.kinectic.com.ar` al mismo
   proyecto y seguir la verificación que indique Vercel.
2. En DNS, crear los registros solicitados por Vercel para el dominio raíz y
   `*`. Esperar la propagación y verificar que Vercel haya emitido el certificado
   TLS para los subdominios.
3. En las variables de entorno de Vercel, configurar:
   - `TENANT_BASE_DOMAIN=kinectic.com.ar`
   - `NEXT_PUBLIC_APP_URL=https://kinectic.com.ar`
   - Las variables existentes de Supabase, incluyendo `SUPABASE_SERVICE_ROLE_KEY`
     solo en el entorno de servidor.
4. En **Supabase → Authentication → URL Configuration → Redirect URLs**, permitir
   el dominio raíz, los subdominios de gimnasios y los callbacks necesarios. Por
   ejemplo, según el formato de patrones admitido por el proyecto Supabase:
   - `https://kinectic.com.ar/**`
   - `https://**.kinectic.com.ar/**`
   - Para desarrollo local: `http://localhost:3000/**` y
     `http://**.localhost:3000/**`
5. Aplicar las migraciones de Supabase, incluida `0029_tenant_domains.sql`, antes
   de habilitar el tráfico del nuevo código. Después, desplegar y comprobar inicio
   de sesión, recuperación de contraseña e invitaciones en un subdominio real.

No habilitar tráfico tenant antes de aplicar la migración: la aplicación requiere
`gyms.is_active`, el contexto de autorización y la asociación de sesión definida
allí.

## Desarrollo local

La aplicación interpreta `<slug>.localhost:3000` como un tenant; por ejemplo,
`http://move.localhost:3000`. No requiere modificar el archivo `hosts`. La
configuración de correo de Supabase debe permitir los redirects localhost para
probar callbacks de autenticación.

## Aislamiento y operación

- El host solo identifica el gimnasio solicitado; la autorización requiere una
  membresía activa para ese gimnasio y el gimnasio debe estar habilitado.
- La sede queda asociada al ID de sesión firmado de Supabase. Esto evita que el
  gimnasio activo global de una cuenta cambie el contexto de otra sesión abierta
  simultáneamente en otro subdominio. Las cookies de Auth siguen siendo host-only.
- Un subdominio no coincide con otra sede ni con el host `admin`; este último está
  reservado para usuarios `super_admin`. Los hosts de preview de Vercel no se
  consideran tenants.
- Desactivar un gimnasio bloquea el acceso por su subdominio y evita seleccionarlo
  como gimnasio activo. La administración de la plataforma permanece en el host
  raíz.
- El nombre, logo, mensaje de bienvenida y colores se editan desde **Panel →
  Gimnasios**. El manifiesto PWA de un tenant usa su nombre y colores. El login
  muestra su marca y la atribución “Powered by KINETIC”.

El logo alternativo y una imagen de fondo de login no forman parte de los campos
de marca disponibles actualmente; el login usa los colores configurados y el logo
principal del gimnasio.
