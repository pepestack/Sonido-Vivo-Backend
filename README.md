<p align="center"><img src="https://raw.githubusercontent.com/pepestack/Sonido-Vivo/main/src/assets/images/logo-v1.webp" alt="Sonido Vivo Logo" width=150></p>
<h1 align="center">Sonido Vivo – Backend</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Curso-DSY1104%20Desarrollo%20FullStack%20II-blue" alt="Curso">
  <img src="https://img.shields.io/badge/Node.js-6DA55F?logo=node.js&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/Express-%23404d59.svg?logo=express&logoColor=%2361DAFB" alt="Express">
  <img src="https://img.shields.io/badge/PostgreSQL-%23316192.svg?logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/JWT-black?logo=JSON%20web%20tokens" alt="JWT">
  <img src="https://img.shields.io/badge/AWS%20Lambda-FF9900?logo=awslambda&logoColor=white" alt="AWS Lambda">
</p>

<p align="center">API REST del proyecto semestral para Desarrollo Fullstack II</p>
<hr>

## Descripción

API REST del [frontend de Sonido Vivo](https://github.com/pepestack/Sonido-Vivo), una tienda **ficticia** de instrumentos musicales y equipos de sonido de Viña del Mar. Gestiona usuarios y roles con JWT, el catálogo y sus categorías, los pedidos con control de stock (*un pedido no puede superar el stock disponible*, `409`), el stock crítico y los reportes de ventas. Permite iniciar sesión con Google y pagar con Webpay Plus (ambiente de integración de Transbank). Usa PostgreSQL y corre como servidor local o en AWS Lambda.

### Integrantes (Grupo 1 – Vio Coders)
- José Calderón (jv.calderon@duocuc.cl)
- Sebastian Navarro (seba.navarro@duocuc.cl)
- Sebastian Apablaza (se.apablazap@duocuc.cl)

## Tabla de Contenidos
- [Direcciones](#direcciones)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Decisiones técnicas](#decisiones-técnicas)
- [Diseño de datos](#diseño-de-datos)
- [Responsabilidades del equipo](#responsabilidades-del-equipo)
- [Ejecución](#ejecución)
- [Endpoints](#endpoints)
- [Seguridad](#seguridad)
- [Estado del proyecto](#estado-del-proyecto)
- [Pruebas](#pruebas)
- [KaijuApp](#kaijuapp-dsy1105)
- [Bitácora](#bitácora)

## Direcciones

| Recurso | Local | Desplegado |
|---|---|---|
| API | `http://localhost:3000/api/v1` | `https://<url-id>.lambda-url.<region>.on.aws/api/v1` |
| Swagger UI | `http://localhost:3000/api-docs` | `https://<url-id>.lambda-url.<region>.on.aws/api-docs` |
| Especificación OpenAPI | `http://localhost:3000/api-docs.json` | `https://<url-id>.lambda-url.<region>.on.aws/api-docs.json` |
| Página web (frontend) | — | `http://<ip-publica-ec2>` |

### Probar rutas protegidas en Swagger
1. Ejecuta el login con **Try it out**: `POST /api/v1/auth/login` (ej. `admin@duoc.cl` / `1234`) o, para KaijuApp, `POST /api/v1/kaiju/auth/login` (ej. `admin.kaiju@duoc.cl` / `1234`).
2. Copia el `accessToken` de la respuesta.
3. Presiona **Authorize**, pega el token (sin `Bearer`) y confirma.
4. Las rutas con candado ya se pueden ejecutar; el token se mantiene al recargar.

Los tokens de Sonido Vivo y KaijuApp no son intercambiables: para cambiar de app, haz **Logout** en **Authorize** y pega el otro.

## Estructura del proyecto

**Arquitectura en capas** (rutas → controladores → servicios → repositorios): la capa HTTP, la lógica de negocio y el acceso a datos quedan separados.

```
├── server.js            # Arranque local (puerto 3000)
├── lambda.js            # Handler para AWS Lambda
├── docker-compose.yml   # PostgreSQL local
├── scripts/             # Usuarios de prueba y empaquetado para Lambda
└── src/
    ├── config/          # Variables de entorno y conexión a PostgreSQL
    ├── db/              # schema.sql y catalogo.sql (catálogo inicial)
    ├── docs/            # Especificación OpenAPI
    ├── routes/          # Método + ruta → controlador; aplica autenticación y rol
    ├── controllers/     # Lee la solicitud y arma la respuesta HTTP
    ├── services/        # Reglas de negocio y validaciones (400, 404, 409)
    ├── repositories/    # Consultas SQL parametrizadas y transacciones
    ├── middlewares/     # Verificación del JWT (401) y del rol (403)
    ├── security/        # Firma de tokens JWT
    └── utils/           # Validaciones y errores HTTP
```

## Decisiones técnicas

| Decisión | Elección | Por qué |
|---|---|---|
| Lenguaje y framework | Node.js + Express 5 | Mismo lenguaje que el frontend; permite separar rutas, controladores, servicios y repositorios. |
| Base de datos | PostgreSQL (`pg`) | Datos relacionales con llaves foráneas; las transacciones y `SELECT ... FOR UPDATE` cumplen la regla del stock aunque haya compras simultáneas. |
| Ejecución en la nube | AWS Lambda + Amazon RDS | No requiere un servidor encendido y los datos persisten en RDS, no en la memoria de la función. |
| Mismo código local y en Lambda | `serverless-http` | `lambda.js` envuelve la misma app que levanta `server.js`. |
| Base de datos local | PostgreSQL en Docker | Cada integrante tiene su propia base sin instalar PostgreSQL. |
| Frontend en el servidor | EC2 + Caddy | Caddy sirve el build de React y reenvía `/api/` a Lambda: mismo origen, sin problemas de CORS. |
| Inicio de sesión con Google | `google-auth-library` | Verifica en el servidor el ID token de Google (firma, emisor, vencimiento y audiencia) antes de emitir el JWT propio. |
| Pagos | Webpay Plus (`transbank-sdk`, integración) | Pasarela chilena estándar; el ambiente de pruebas no cobra dinero real y sus credenciales vienen en el SDK. |
| Documentación | OpenAPI 3 + Swagger UI | `src/docs/openapi.js`, publicada en `/api-docs`. |

## Diseño de datos

Modelo entidad-relación (columnas principales; el esquema completo está en `src/db/schema.sql`):

```mermaid
erDiagram
    roles ||--o{ usuarios : "asigna"
    usuarios |o--o{ pedidos : "realiza (opcional: invitado)"
    categorias ||--o{ productos : "agrupa"
    pedidos ||--|{ pedido_items : "contiene"
    productos ||--o{ pedido_items : "se vende en"
    pedidos ||--|{ pedido_estados : "registra"
    usuarios |o--o{ pedido_estados : "realiza el cambio"

    roles {
        smallint id PK
        varchar nombre UK "Administrador, Vendedor, Cliente"
    }
    usuarios {
        int id PK
        varchar rut UK
        varchar correo UK
        varchar contrasena_hash "bcrypt"
        smallint rol_id FK
        boolean activo "eliminación lógica"
    }
    categorias {
        int id PK
        varchar nombre UK
        boolean activo
    }
    productos {
        int id PK
        varchar codigo UK "ej. GA001"
        int categoria_id FK
        int precio
        int precio_promocional
        int precio_final "columna generada"
        int stock "CHECK >= 0"
        int stock_critico "por defecto 3"
        boolean activo
        timestamptz actualizado_en "control de concurrencia"
    }
    pedidos {
        int id PK
        int usuario_id FK "NULL si es invitado"
        varchar estado "pendiente, confirmado, enviado, entregado, cancelado"
        varchar seguimiento UK "se genera al despachar"
        int total
        boolean inventario_descontado
    }
    pedido_items {
        int pedido_id PK, FK
        int producto_id PK, FK
        int cantidad
        int precio_unitario "precio al momento de comprar"
    }
    pedido_estados {
        int id PK
        int pedido_id FK
        varchar estado
        int usuario_id FK "quién hizo el cambio"
        timestamptz creado_en
    }
```

- `pedido_items` guarda precio, nombre y código del producto al comprar: el comprobante no cambia si después se edita el producto.
- Usuarios, productos y categorías no se borran (`activo = false`) porque los pedidos antiguos los referencian.
- `kaiju_roles` y `kaiju_usuarios` son de KaijuApp y no se muestran porque no se relacionan con las tablas de Sonido Vivo.

## Responsabilidades del equipo

| Integrante | Backend | Frontend |
|---|---|---|
| **Sebastian Navarro** | Base del proyecto (entorno, PostgreSQL con SSL, Express, errores), tablas `roles` y `usuarios`, login JWT, validaciones del registro, usuarios de prueba, handler de Lambda, CRUD de usuarios, productos y categorías con Swagger | Catálogo y gestión de productos y categorías con la API |
| **José Calderón** | Middleware JWT y CORS, ids en la URL, Swagger de auth y usuarios, empaquetado a Lambda, tablas del catálogo y pedidos, precio promocional, control de concurrencia, reactivación, `GET /auth/sesion`, perfil propio, historial y seguimiento de pedidos, stock crítico, reportes de ventas y API de KaijuApp | Axios y DTO, login y registro, gestión de usuarios, adaptación del panel y despliegue con Caddy |
| **Sebastian Apablaza** | Registro (`POST /auth/registro`) y CRUD de pedidos con control de inventario y sus pruebas | Gestión de pedidos con la API |

## Ejecución

Requisitos: Node.js 24+, npm 11+ y PostgreSQL 14+ (o Docker).

```bash
git clone https://github.com/pepestack/Sonido-Vivo-Backend.git
cd Sonido-Vivo-Backend
npm install
cp .env.example .env        # completar la conexión y JWT_SECRET (obligatorio); DB_SSL=true para RDS
                            # Webpay: API_URL (URL pública de la API) y FRONTEND_URL; Google: GOOGLE_CLIENT_ID

# Base de datos: con Docker (crea las tablas y carga el catálogo)...
docker compose up -d
# ...o con un PostgreSQL propio
psql -d sonido_vivo -f src/db/schema.sql
psql -d sonido_vivo -f src/db/catalogo.sql

npm run db:seed             # usuarios de prueba (contraseña 1234)
npm run dev                 # http://localhost:3000
```

Para desplegar en Lambda: `npm run lambda:subir` (Windows) o `npm run lambda:subir:linux`.

## Endpoints

Todas las rutas parten de `/api/v1`. Las rutas protegidas requieren `Authorization: Bearer <token>`: sin token o con uno inválido o vencido responden `401`, y con un rol sin permiso, `403`.

| Método | Ruta | Acceso | Qué hace |
|---|---|---|---|
| `POST` | `/auth/login` | Público | Inicia sesión y devuelve un JWT |
| `POST` | `/auth/registro` | Público | Registra un usuario con rol `Cliente` |
| `POST` | `/auth/google` | Público | Inicia sesión con el ID token de Google; `404` con nombre y correo si la cuenta no existe (para completar el registro) |
| `GET`/`POST` | `/pagos/webpay/retorno` | Público | Retorno de Webpay: confirma el pago con Transbank y redirige a `/pago/resultado` del frontend |
| `GET` | `/auth/sesion` | Con sesión | Devuelve el id y el rol del token; `401` si venció o la cuenta se desactivó |

| Recurso | `GET` | `POST` | `PUT` | `DELETE` |
|---|---|---|---|---|
| `/usuarios`, `/usuarios/:id` | Admin | Admin | Admin | Admin ¹ |
| `/usuarios/me` | Con sesión | — | Con sesión ² | — |
| `/productos`, `/productos/:id` | Público ³ | Admin, Vendedor | Admin, Vendedor | Admin ¹ |
| `/categorias`, `/categorias/:id` | Público | Admin, Vendedor | Admin, Vendedor | Admin ¹ |
| `/pedidos`, `/pedidos/:id` | Cliente, Admin, Vendedor ⁴ | Público, JWT opcional | Admin, Vendedor | Admin ⁵ |
| `/reportes/ventas` | Admin, Vendedor | — | — | — |

¹ Eliminación lógica (`activo = false`).

² Solo datos personales; el rol, el estado, el RUN y la contraseña no cambian.

³ `?critico=true` lista los productos con `stock <= stock_critico` y requiere Admin o Vendedor.

⁴ El Cliente solo ve sus propios pedidos.

⁵ Cancela el pedido y repone el stock.

### Reglas de negocio

**Usuarios:** el Administrador no puede cambiar su propio rol ni desactivarse (`409`). El RUN no se modifica y un correo repetido responde `409`.

**Productos y categorías**
- Precio promocional: se aplica si es menor que el precio base (`precio_final`).
- Stock crítico: `stockCritico` es opcional; por defecto vale 3 y, al editar sin enviarlo, se conserva.
- Categorías: el nombre es único sin distinguir tildes ni mayúsculas ("Baterias" = "Baterías", `409`). No se elimina una categoría con productos activos (`409`). Al renombrarla, sus productos se mantienen.

**Pedidos**
- Cada pedido recibe `items` con `codigo` y `cantidad` (máx. 5 unidades por código). El servidor calcula el total con el precio final más $6.767 CLP de despacho; el retiro en tienda es gratuito. `metodoPago` acepta `simulado` (por defecto; `pagoSimulado` acepta `aprobado` o `rechazado`) o `webpay`. El invitado recibe el comprobante en la respuesta `201`.
- Estados: *En preparación → Despachado → Entregado*; el retiro en tienda pasa directo a *Entregado*. `PUT` acepta solo el siguiente estado (`409` si no corresponde).
- Al despachar se genera un número de seguimiento (ej. `SV000012-4F9A`). Cada cambio queda en `historial` (`estado`, `fecha`) y guarda internamente quién lo hizo.
- **Webpay:** el pedido se crea con el pago `pendiente` y la respuesta trae `pago.url` y `pago.token` para redirigir a Webpay. Al volver, el pago se confirma con Transbank (nunca con los datos de la URL) y se verifica el monto; si se rechaza o se anula, el pedido se cancela y el stock se repone. Sin pago aprobado no se despacha (`409`).
- `DELETE` solo cancela pedidos *En preparación* y repone el stock en la misma transacción; en otro estado responde `409`.

**Reportes:** `GET /reportes/ventas?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` (por defecto, los últimos 30 días; máx. 366; hora de Chile) devuelve un resumen (pedidos, total vendido, ticket promedio, unidades), los pedidos por estado, los 5 productos más vendidos y las ventas por día. Los pedidos cancelados no cuentan como venta.

## Seguridad

### Contraseñas
- Se guardan como **hash bcrypt** (`bcryptjs`, costo 10) y nunca se devuelven en la API.
- bcrypt agrega una sal aleatoria a cada hash y es lento a propósito, lo que encarece la fuerza bruta.
- El login responde el mismo `401` ("Correo o contraseña incorrectos") si el correo no existe, si la contraseña es incorrecta o si la cuenta está desactivada.

### JWT y permisos
- Firmado con **HS256** y `JWT_SECRET`. Incluye `sub` (id), `rol`, `iss` (`sonido-vivo-api`), `aud` (`sonido-vivo-web`) y `exp` (`JWT_EXPIRA`, por defecto **1 hora**).
- En cada ruta protegida, `middlewares/autenticacion.js` comprueba la firma, el emisor, la vigencia, que la cuenta siga activa y el rol; si algo falla, responde `401` o `403`.
- **Google:** `POST /auth/google` solo acepta un ID token verificado con `GOOGLE_CLIENT_ID` y un correo confirmado por Google; luego responde el mismo JWT que el login con contraseña.
- Al registrarse, el servidor asigna `Cliente`; solo el Administrador asigna o cambia roles.

```mermaid
sequenceDiagram
    actor U as Usuario
    participant F as Frontend (React)
    participant A as API (Express)
    participant BD as PostgreSQL

    U->>F: correo y contraseña
    F->>A: POST /api/v1/auth/login
    A->>BD: buscar usuario por correo
    A->>A: bcrypt.compare(contraseña, hash)
    alt datos incorrectos o cuenta inactiva
        A-->>F: 401 "Correo o contraseña incorrectos"
    else datos correctos
        A-->>F: 200 { accessToken, usuario }
        F->>F: guardar sesión en localStorage
    end

    U->>F: acción protegida (ej. despachar un pedido)
    F->>A: PUT /api/v1/pedidos/:id + Bearer token
    A->>BD: verificar que la cuenta (sub) siga activa
    alt token ausente, alterado o vencido, o cuenta inactiva
        A-->>F: 401
        F->>F: cerrar sesión y llevar a /login
    else rol sin permiso
        A-->>F: 403
    else permitido
        A->>BD: transacción con la regla de negocio
        A-->>F: 200 actualizado o 409 si la regla no se cumple
    end
```

### Fuentes
- RFC 7519, *JSON Web Token (JWT)*: https://www.rfc-editor.org/rfc/rfc7519
- OWASP, *Password Storage Cheat Sheet*: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OWASP, *Authentication Cheat Sheet*: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- OWASP, *SQL Injection Prevention Cheat Sheet* (consultas parametrizadas): https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html

## Estado del proyecto

| Funcionalidad | Diseñado | Implementado | Probado |
|---|:---:|:---:|:---:|
| Usuarios y roles en PostgreSQL; login JWT y registro (`Cliente`) | ✅ | ✅ | ✅ |
| CRUD de usuarios (solo Administrador) | ✅ | ✅ | ✅ |
| Rutas protegidas (`401`/`403`); un usuario no accede a datos de otro | ✅ | ✅ | ✅ |
| CRUD de productos y categorías | ✅ | ✅ | ✅ |
| Pedidos: no superan el stock (`409`); el cliente ve solo los suyos | ✅ | ✅ | ✅ |
| Frontend conectado a la API (sesión, catálogo, checkout, panel) | ✅ | ✅ | ✅ |
| Despliegue en AWS (RDS + Lambda) y Swagger | ✅ | ✅ | ✅ |
| Perfil propio (`/usuarios/me`) | ✅ | ✅ | ✅ |
| Historial de estados y número de seguimiento | ✅ | ✅ | ✅ |
| Stock crítico | ✅ | ✅ | ✅ |
| Reportes de ventas | ✅ | ✅ | ✅ |
| Inicio de sesión con Google | ✅ | ✅ | ✅ |
| Pago con Webpay Plus (integración) | ✅ | ✅ | ✅ |

✅ Hecho · 🟨 En avance

## Pruebas

**Automáticas** (`npm test`, ejecutor de pruebas de Node.js):
- `test/categoria.test.js` (repositorio simulado): nombre inválido (`400`), repetido (`409`), reactivación, inexistente (`404`) y eliminación con productos (`409`).
- `test/pedido.test.js`, sin base de datos: límite de 5 unidades por código aunque venga en varias líneas.
- `test/pedido.test.js`, con PostgreSQL (definir `TEST_DATABASE_URL`; la suite usa un esquema temporal):
  - Compra como invitado y con cuenta (JWT), con precio promocional y despacho; el cliente solo ve sus pedidos.
  - Rechazo de datos inválidos, productos inexistentes y pago rechazado.
  - Dos compras simultáneas por el último stock registran un solo pedido; si falla el descuento, se revierte todo.
  - Solo el Administrador cancela, el inventario se repone una sola vez y no se cancelan pedidos despachados ni entregados.
  - Volver a aplicar el esquema conserva los datos.

**Manuales** (Postman, Swagger y frontend):

| Caso | Esperado | Obtenido |
|---|---|---|
| Login correcto / incorrecto / sin datos | `200` / `401` / `400` | Correcto (16-11, Postman) |
| Registro desde EC2 y login con esa cuenta | `201` y `200` | Correcto (16-11, EC2) |
| Login contra RDS desde el equipo local | `200` | Correcto (16-11) |
| CRUD de usuarios como Administrador; sin token; como Vendedor | `200/201/204`; `401`; `403` | Correcto (19-11, Postman) |
| CRUD de productos; código repetido | `201/200/204`; `409` | Correcto (24-11, Postman) |
| CRUD de categorías desde el panel | Cambios guardados en PostgreSQL | Correcto (07-12, local) |

## KaijuApp (DSY1105)

Grupo de endpoints aparte (`/api/v1/kaiju`) para la app móvil [KaijuApp](https://github.com/pepestack/KaijuApp), con sus propios usuarios, roles y tokens JWT (no intercambiables con los de Sonido Vivo).

- `POST /kaiju/auth/login`: público.
- `GET|POST /kaiju/usuarios` y `GET|PUT|DELETE /kaiju/usuarios/:id`: requieren el token de Kaiju y rol Administrador; el `DELETE` es lógico.

| Correo | Rol | Contraseña |
|---|---|---|
| admin.kaiju@duoc.cl | Administrador | 1234 |
| encargado.kaiju@duoc.cl | Encargado de inventario | 1234 |
| vendedor.kaiju@duoc.cl | Vendedor | 1234 |

## Bitácora

### 2026-12-08
- **José Calderón**: Inicio de sesión con Google (`POST /api/v1/auth/google`) y pago con Webpay Plus en ambiente de integración (`metodoPago: "webpay"` y retorno en `/api/v1/pagos/webpay/retorno`).
- **José Calderón**: Agregó el historial de estados de los pedidos y el número de seguimiento al despachar, el stock crítico por producto (con el filtro `?critico=true`) y el reporte de ventas filtrable por fechas en `/api/v1/reportes/ventas`.

### 2026-12-07
- **Sebastian Navarro (sebi-nvrro)**: CRUD de categorías en `/api/v1/categorias` con Swagger y pruebas, y gestión de categorías del frontend conectada a la API.
- **José Calderón**: Perfil propio con `GET` y `PUT /api/v1/usuarios/me` para cualquier rol con sesión.

### 2026-11-19
- **Sebastian Navarro (sebi-nvrro)**: CRUD de usuarios en `/api/v1/usuarios`, solo para Administrador, con eliminación lógica y validaciones del registro (`400`/`404`/`409`). Lo probó en Postman, incluidos los `401` y `403`.
- **José Calderón**: Middleware JWT (`401`) y de roles (`403`), y `CORS_ORIGIN`. Cambió las rutas de usuarios para usar el `id` en vez del RUN, así un dato personal no queda expuesto en la URL.

### 2026-11-16
- **Sebastian Apablaza**: `POST /api/v1/auth/registro` con bcrypt y rol `Cliente`; probado en EC2 (`201` y login `200`).
- **Sebastian Navarro (sebi-nvrro)**: Base del proyecto (dependencias, entorno, PostgreSQL con SSL para RDS, Express con manejo de errores), tablas de roles y usuarios, login JWT, validaciones del registro, usuarios de prueba y adaptación a Lambda con `serverless-http`.
