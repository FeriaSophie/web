# Feria Sophie · Tienda online

Node.js + Express + SQLite. Panel de administración protegido con email y contraseña. Fotos y pedidos se guardan en una carpeta persistente.

## 1. Probarla en tu computadora
1. Instalá Node.js 18+.
2. `npm install`
3. Copiá `.env.example` a `.env`, completalo y cargá las variables (en Mac/Linux: `export $(cat .env | xargs)`).
4. `npm start` y abrí http://localhost:3000

## 2. Publicarla (ejemplo con Render.com)
1. Subí esta carpeta a un repositorio de GitHub.
2. En Render: **New → Web Service**, conectá el repo. Build: `npm install`. Start: `npm start`.
3. Agregá un **Disk** persistente montado en `/var/data` y la variable `DATA_DIR=/var/data`. Sin disco, se pierden productos y fotos en cada reinicio.
4. Cargá `ADMIN_EMAIL`, `ADMIN_PASSWORD` y `SESSION_SECRET` (32+ caracteres al azar).
5. En Settings → Custom Domains, conectá tu dominio (ej. feriasophie.com.ar).

## 3. Usarla
Al pie de la página: **Acceso administrador**. Desde ahí aparece el botón **Admin** para publicar prendas (con varias fotos), editar, pausar, marcar vendidas, ver pedidos y cambiarles el estado, y configurar WhatsApp, Instagram, políticas y opciones de envío.

## 4. Que Google la encuentre
Dominio propio + alta en Google Search Console (verificar el dominio y pedir indexación). Pendiente: título y descripción por prenda y un sitemap.

## 5. Pendiente (requiere tus cuentas)
- **Mercado Pago:** crear una app en mercadopago.com.ar/developers, guardar el Access Token en `MP_ACCESS_TOKEN` y completar `POST /api/mp/preference` (crear la preferencia de pago y recibir el webhook para marcar el pedido como pagado).
- **Envíos:** contratar la API de Correo Argentino o Andreani y completar `GET /api/shipping/quote`. Mientras tanto se usan las opciones manuales de Ajustes.
- **Stock:** hoy no baja solo al comprar; marcá la prenda como vendida desde el panel.
- **Backups:** copiá periódicamente la carpeta `DATA_DIR`.
