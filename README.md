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

# Equipo Vio Coders
 
## Descripción
 
**Sonido Vivo – Backend** es la API REST que da soporte al [frontend de Sonido Vivo](https://github.com/pepestack/Sonido-Vivo), el sistema web de la **ficticia** tienda de instrumentos musicales y equipos de sonido ubicada en Viña del Mar, Región de Valparaíso. Se encarga de la gestión de usuarios, roles y autenticación mediante JWT, del catálogo de productos y de los pedidos con control de stock, con persistencia en PostgreSQL, y puede ejecutarse como servidor local o desplegarse como función en AWS Lambda.

**Alcance (Evaluación Parcial 3):** usuarios, autenticación y roles; CRUD del catálogo (instrumentos, equipos y accesorios); y el flujo principal de **pedidos**, con la regla de negocio del caso: *un pedido no puede superar el stock disponible* (`409`), el cliente ve solo sus pedidos y el vendedor actualiza estados y stock.
 
### Integrantes (Grupo 1):
- José Calderón (jv.calderon@duocuc.cl)
- Sebastian Navarro (seba.navarro@duocuc.cl)
- Sebastian Apablaza (se.apablazap@duocuc.cl)
## Tabla de Contenidos
- [Direcciones públicas](#direcciones-públicas)
- [Estructura del proyecto](#estructura-del-proyecto)
- [Decisiones técnicas](#decisiones-técnicas)
- [Diseño de datos](#diseño-de-datos)
- [Responsabilidades del equipo](#responsabilidades-del-equipo)
- [Ejecución](#ejecución)
- [Endpoints](#endpoints)
- [Seguridad](#seguridad)
- [Estado del proyecto](#estado-del-proyecto)
- [Pruebas](#pruebas)
- [Dificultades y próximos pasos](#dificultades-y-próximos-pasos)
- [Checklist de la Guía 19](#checklist-de-la-guía-19)
- [KaijuApp](#kaijuapp-dsy1105)
- [Documentación (Swagger)](#documentación-swagger)
- [Bitácora](#bitácora)
## Direcciones públicas

| Recurso | Dirección |
|---|---|
| API | `https://<url-id>.lambda-url.<region>.on.aws/api/v1` |
| Swagger UI | `https://<url-id>.lambda-url.<region>.on.aws/api-docs` |
| Página web (frontend) | `http://<ip-publica-ec2>` |

## Estructura del proyecto
 
El sistema sigue una **arquitectura en capas** (rutas → controladores → servicios → repositorios), que separa la capa HTTP, la lógica de negocio y el acceso a datos para facilitar el mantenimiento y escalamiento del proyecto.
 
```
├── server.js            # Arranque local
├── lambda.js            # Handler para AWS Lambda
├── scripts/
│   └── semilla.js       # Usuarios de prueba
└── src/
    ├── config/          # Variables de entorno y conexión a PostgreSQL
    ├── db/              # Esquema SQL
    ├── middlewares/
    ├── routes/
    ├── controllers/
    ├── services/
    ├── repositories/
    ├── security/        # Firma de tokens JWT
    └── utils/           # Validaciones y errores HTTP
```

Cada capa tiene una sola responsabilidad:

| Capa | Responsabilidad | Ejemplo |
|---|---|---|
| `routes/` | Asocia método y ruta con el controlador y aplica los middlewares de autenticación y rol | `router.delete("/:id", autenticar, autorizar("Administrador"), ...)` |
| `controllers/` | Lee la solicitud HTTP y arma la respuesta (código de estado y JSON) | `producto.controller.js` |
| `services/` | Reglas del negocio y validaciones (`400`, `404`, `409`) | `pedido.service.js`: stock, estados, cálculo del total |
| `repositories/` | Consultas SQL parametrizadas a PostgreSQL | `pedido.repository.js`: transacción con `FOR UPDATE` |
| `middlewares/` | Verificación del JWT (`401`) y del rol (`403`) | `autenticacion.js` |

## Decisiones técnicas

| Decisión | Elección | Por qué |
|---|---|---|
| Lenguaje y framework | Node.js + Express 5 | El frontend ya está en JavaScript, así que el equipo usa un solo lenguaje. Express es el framework visto en la Guía 18 y deja separar rutas, controladores, servicios y repositorios. |
| Base de datos | PostgreSQL (`pg`) | Es relacional: usuarios, productos y pedidos se relacionan con llaves foráneas. Las transacciones y el bloqueo de filas (`SELECT ... FOR UPDATE`) permiten cumplir la regla del stock aunque haya compras simultáneas. |
| Ejecución en la nube | AWS Lambda + Amazon RDS | Decisión del equipo en la Guía 19. La Lambda no necesita un servidor encendido y la base de datos vive en RDS, por lo que la persistencia no depende de la memoria de la función (Guía 18). |
| Mismo código local y en Lambda | `serverless-http` | `server.js` levanta Express en el puerto 3000 y `lambda.js` envuelve la misma app para Lambda, sin duplicar código. |
| Base de datos local | PostgreSQL en Docker (`docker-compose.yml`) | Cada integrante desarrolla con su propia base sin instalar PostgreSQL. |
| Frontend en el servidor | EC2 + Caddy | Caddy entrega el build de React y reenvía `/api/` a la Lambda; el navegador llama al mismo origen y no hay problemas de CORS (ver README del frontend). |
| Documentación | OpenAPI 3 + Swagger UI | La especificación está en `src/docs/openapi.js` y se publica en `/api-docs` para probar cada endpoint con un token. |

## Diseño de datos

Modelo entidad-relación de Sonido Vivo (tablas de `src/db/schema.sql`):

```mermaid
erDiagram
    roles ||--o{ usuarios : "asigna"
    usuarios |o--o{ pedidos : "realiza (opcional: invitado)"
    categorias ||--o{ productos : "agrupa"
    pedidos ||--|{ pedido_items : "contiene"
    productos ||--o{ pedido_items : "se vende en"

    roles {
        smallint id PK
        varchar nombre UK "Administrador, Vendedor, Cliente"
    }
    usuarios {
        int id PK
        varchar rut UK
        varchar nombre
        varchar apellido
        date fecha_nacimiento
        varchar correo UK
        varchar contrasena_hash "bcrypt"
        varchar region
        varchar comuna
        varchar direccion
        smallint rol_id FK
        boolean activo "eliminación lógica"
        timestamptz creado_en
    }
    categorias {
        int id PK
        varchar nombre UK
        boolean activo
    }
    productos {
        int id PK
        varchar codigo UK "ej. GA001"
        varchar nombre
        varchar marca
        varchar modelo
        varchar descripcion
        int categoria_id FK
        int precio
        int precio_promocional
        int precio_final "columna generada"
        int stock "CHECK >= 0"
        varchar imagen
        boolean activo
        timestamptz actualizado_en "control de concurrencia"
    }
    pedidos {
        int id PK
        int usuario_id FK "NULL si es invitado"
        varchar estado "pendiente, enviado, entregado, cancelado"
        jsonb cliente
        jsonb entrega
        int subtotal
        int despacho
        int total
        boolean inventario_descontado
        timestamptz creado_en
    }
    pedido_items {
        int pedido_id PK, FK
        int producto_id PK, FK
        int cantidad
        int precio_unitario "precio al momento de comprar"
        varchar nombre_producto
        varchar codigo_producto
    }
```

- `pedido_items` guarda el precio, el nombre y el código al momento de comprar: el comprobante no cambia si después se edita el producto.
- Usuarios, productos y categorías no se borran (`activo = false`), porque los pedidos antiguos los referencian.
- Las tablas `kaiju_roles` y `kaiju_usuarios` son de la app móvil KaijuApp y no se relacionan con las de Sonido Vivo.

## Responsabilidades del equipo

El trabajo se repartió por funcionalidad completa (backend y frontend), según el historial de commits:

| Integrante | Backend | Frontend |
|---|---|---|
| **Sebastian Navarro** | Base del proyecto (variables de entorno, conexión a PostgreSQL con SSL para RDS, servidor Express y manejo de errores), tablas `roles` y `usuarios`, login con JWT, validaciones del registro, usuarios de prueba, handler de Lambda, CRUD de usuarios, CRUD de productos y CRUD de categorías con su documentación en Swagger | Catálogo, gestión de productos y categorías conectados a la API con Axios y DTO, estados de carga y errores |
| **José Calderón** | Middleware de JWT (`401`/`403`) y CORS, ids en la URL en vez del RUN, eliminación del rol Cajero, Swagger de autenticación y usuarios, scripts para empaquetar la Lambda, tablas de categorías, productos y pedidos con el catálogo inicial, precio promocional y control de concurrencia, reactivación, `GET /auth/sesion` y API de KaijuApp | Axios y DTO, login y registro con la API, gestión de usuarios con la API, adaptación del panel a los cambios de la API y despliegue con Caddy |
| **Sebastian Apablaza** | Registro de usuarios (`POST /auth/registro`) y CRUD de pedidos con control de inventario y sus pruebas | Gestión de pedidos integrada con la API |
 
## Ejecución
 
Para ejecutar el sistema debe tener instalado Node, npm y PostgreSQL en su equipo.
 
Luego clone el repositorio con `git clone`, entre al directorio de Sonido-Vivo-Backend y ejecute `npm install`
 
Copie el archivo `.env.example` como `.env` y complete los datos de conexión a la base de datos y la variable `JWT_SECRET` (obligatoria, sin ella la API no inicia). Si se conecta a Amazon RDS, defina `DB_SSL=true`.
 
Cree las tablas y cargue los usuarios de prueba (contraseña `1234`):
 
`psql -d sonido_vivo -f src/db/schema.sql`
 
`npm run db:seed`
 
Una vez configurado ejecute `npm run dev`
 
Ya iniciada, la API queda disponible por defecto en:
 
`http://localhost:3000`
 
Para detener el servidor, presione:
 
`Ctrl + C`
 
### Requisitos
- Node.js 24.x o superior
- npm 11.x o superior
- PostgreSQL 14 o superior
## Endpoints
 
| Método | Ruta | Acceso | Qué hace |
|---|---|---|---|
| `POST` | `/api/v1/auth/login` | Público | Inicia sesión y devuelve un token JWT de tipo Bearer |
| `POST` | `/api/v1/auth/registro` | Público | Registra un nuevo usuario con rol `Cliente` |
| `GET` | `/api/v1/auth/sesion` | Con sesión | Devuelve el id y el rol actuales del usuario del token; `401` si venció o la cuenta se desactivó |
| `GET` | `/api/v1/usuarios` | Administrador | Lista todos los usuarios |
| `GET` | `/api/v1/usuarios/:id` | Administrador | Obtiene un usuario por su id |
| `POST` | `/api/v1/usuarios` | Administrador | Crea un usuario con el rol indicado |
| `PUT` | `/api/v1/usuarios/:id` | Administrador | Modifica los datos y el rol de un usuario (el RUN no se modifica) |
| `DELETE` | `/api/v1/usuarios/:id` | Administrador | Desactiva un usuario (eliminación lógica) |
| `GET` | `/api/v1/productos` | Público | Lista los productos activos del catálogo |
| `GET` | `/api/v1/productos/:id` | Público | Obtiene un producto por su id |
| `POST` | `/api/v1/productos` | Administrador, Vendedor | Agrega un producto al catálogo |
| `PUT` | `/api/v1/productos/:id` | Administrador, Vendedor | Modifica un producto (incluido su stock) |
| `DELETE` | `/api/v1/productos/:id` | Administrador | Saca un producto del catálogo (eliminación lógica) |
| `GET` | `/api/v1/categorias` | Público | Lista las categorías activas |
| `GET` | `/api/v1/categorias/:id` | Público | Obtiene una categoría por su id |
| `POST` | `/api/v1/categorias` | Administrador, Vendedor | Crea una categoría, o reactiva la eliminada con ese nombre |
| `PUT` | `/api/v1/categorias/:id` | Administrador, Vendedor | Cambia el nombre de una categoría |
| `DELETE` | `/api/v1/categorias/:id` | Administrador | Elimina una categoría sin productos (eliminación lógica) |
| `POST` | `/api/v1/pedidos` | Público, JWT opcional | Compra como invitado o con cuenta y devuelve el comprobante |
| `GET` | `/api/v1/pedidos` | Cliente, Administrador, Vendedor | Lista los pedidos propios del Cliente o todos para el personal autorizado |
| `GET` | `/api/v1/pedidos/:id` | Cliente, Administrador, Vendedor | Devuelve el detalle dentro del mismo alcance |
| `PUT` | `/api/v1/pedidos/:id` | Administrador, Vendedor | Avanza el estado de entrega |
| `DELETE` | `/api/v1/pedidos/:id` | Administrador | Cancela un pedido En preparación y repone el stock descontado |

Las rutas protegidas requieren el encabezado `Authorization: Bearer <token>`. Sin token o con un token inválido o expirado responden `401`; con un rol sin permiso responden `403`.

### Categorías

- El nombre es obligatorio (máx. 50) y no se repite, sin distinguir tildes ni mayúsculas: "Baterias" y "Baterías" son la misma (`409`).
- Una categoría con productos activos no se elimina (`409`). La comprobación y la desactivación van en la misma consulta SQL.
- Al renombrarla, sus productos se mantienen, porque apuntan a `categoria_id` y no al nombre.

### Pedidos

- La API recibe `items` con `codigo` de catálogo y `cantidad`, hasta cinco unidades acumuladas por código. Obtiene la identidad del JWT cuando se envía. Para invitados, el comprobante se entrega en la respuesta `201`.
- El servidor aplica `productos.precio_promocional` cuando está definido y es inferior al precio base. Calcula el total con $6.767 CLP por despacho o retiro gratuito. `pagoSimulado` acepta `aprobado` o `rechazado`.
- `DELETE` conserva el pedido y sus ítems. Solo permite cancelar si está **En preparación**. Si hubo descuento de inventario, lo repone en la misma transacción del cambio a **Cancelado**. Otros estados, incluidos los ya cancelados, devuelven `409`.
- Los roles son los de la ERS (revisión 3): **Administrador** y **Vendedor** gestionan los pedidos; solo el **Administrador** los cancela; el **Cliente** consulta solo los suyos.

**Estados de un pedido:**

| Estado actual | Puede pasar a | Quién | Si no |
|---|---|---|---|
| En preparación (despacho) | Despachado | Administrador, Vendedor | `409` |
| En preparación (retiro en tienda) | Entregado | Administrador, Vendedor | `409` |
| Despachado | Entregado | Administrador, Vendedor | `409` |
| En preparación | Cancelado (repone el stock) | Administrador | `409` en otro estado |
| Entregado / Cancelado | — | — | `409` |

Para habilitar las tablas o columnas nuevas en una base existente, aplica el esquema en una sola transacción con `psql -d sonido_vivo -v ON_ERROR_STOP=1 -1 -f src/db/schema.sql`. Si la base todavía no tiene catálogo, `src/db/catalogo.sql` permite cargarlo.

## Seguridad

### Contraseñas
- Se guardan como **hash bcrypt** (`bcryptjs`, costo 10) en `usuarios.contrasena_hash`; nunca en texto plano ni en las respuestas de la API.
- bcrypt agrega una *sal* aleatoria a cada hash (dos usuarios con la misma contraseña tienen hashes distintos) y es lento a propósito, lo que encarece los ataques de fuerza bruta.
- El login responde el mismo `401` ("Correo o contraseña incorrectos") si el correo no existe, si la contraseña no coincide o si la cuenta está desactivada. Cuando el correo no existe, compara contra un hash falso (`HASH_FALSO`) para que el tiempo de respuesta no revele qué correos están registrados.
- Las claves (`JWT_SECRET`, `DB_PASSWORD`) van en `.env`, que no se sube al repositorio. `.env.example` solo trae los nombres de las variables.

### JWT, vigencia y permisos
- El token se firma con **HS256** y `JWT_SECRET`. Contiene `sub` (id del usuario), `rol`, `iss` (`sonido-vivo-api`), `aud` (`sonido-vivo-web`) y `exp`.
- **Vigencia:** `JWT_EXPIRA`, por defecto **1 hora**. Un token vencido responde `401` con "La sesión expiró, inicia sesión nuevamente".
- `middlewares/autenticacion.js` verifica en **cada solicitud protegida**:
  1. Que llegue `Authorization: Bearer <token>` → si no, `401`.
  2. Que la firma, el emisor, la audiencia y la fecha sean válidos → si no, `401`.
  3. Que la cuenta siga existiendo y activa, consultando la base de datos → si no, `401`. Por eso un cambio de rol o una desactivación aplica de inmediato, aunque el token siga vigente.
  4. Que el rol esté permitido en esa ruta (`autorizar(...)`) → si no, `403`.
- **Propiedad de los datos:** la identidad sale del token, no de la URL. Un Cliente que pide `/api/v1/pedidos/:id` de otro recibe `404`, y los usuarios solo los gestiona el Administrador.
- **Roles:** el servidor asigna `Cliente` al registrarse; solo el Administrador asigna o cambia roles (`PUT /usuarios/:id`) y no puede cambiar el suyo ni desactivarse (`409`).
- **Logout:** el frontend borra el token del navegador. El servidor no guarda sesiones, así que el token no se invalida en el servidor: deja de servir al vencer (1 hora) o apenas la cuenta se desactiva.
- **Dónde guarda el token el frontend:** en `localStorage`, para que la sesión se mantenga al recargar. Su riesgo es que un ataque XSS podría leerlo; se mitiga porque React escapa el contenido que muestra, el token dura 1 hora y la API vuelve a revisar el estado de la cuenta en cada solicitud. Una cookie `HttpOnly` evitaría ese riesgo, pero exigiría protección CSRF y configurar cookies entre la Lambda y el frontend.

### Diagrama de secuencia (login y solicitud protegida)

```mermaid
sequenceDiagram
    actor U as Usuario
    participant F as Frontend (React)
    participant A as API (Express)
    participant BD as PostgreSQL

    U->>F: correo y contraseña
    F->>A: POST /api/v1/auth/login
    A->>BD: buscar usuario por correo
    BD-->>A: usuario (o nada)
    A->>A: bcrypt.compare(contraseña, hash o HASH_FALSO)
    alt correo inexistente, contraseña incorrecta o cuenta inactiva
        A-->>F: 401 "Correo o contraseña incorrectos"
        F-->>U: mensaje de error
    else datos correctos
        A->>A: firmar JWT (sub, rol, exp = 1 h)
        A-->>F: 200 { accessToken, usuario }
        F->>F: guardar sesión en localStorage
    end

    U->>F: acción protegida (ej. cambiar estado de un pedido)
    F->>A: PUT /api/v1/pedidos/:id + Authorization: Bearer token
    alt sin token, firma alterada o token vencido
        A-->>F: 401
        F->>F: cerrar sesión y llevar a /login
    else token válido
        A->>BD: buscar usuario por id (sub)
        alt cuenta desactivada
            A-->>F: 401
        else rol sin permiso (ej. Cliente)
            A-->>F: 403 "No tienes permiso para esta acción"
        else permitido
            A->>BD: transacción con regla de negocio
            alt cambio de estado no permitido
                A-->>F: 409
            else
                A-->>F: 200 pedido actualizado
            end
        end
    end
```

### Fuentes
- RFC 7519, *JSON Web Token (JWT)*: https://www.rfc-editor.org/rfc/rfc7519
- OWASP, *Password Storage Cheat Sheet*: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- OWASP, *Authentication Cheat Sheet*: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
- OWASP, *SQL Injection Prevention Cheat Sheet* (consultas parametrizadas `$1`): https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
- Guía 19 y Guía 20 del curso DSY1104.

## Estado del proyecto

| Funcionalidad | Diseñado | Implementado | Probado |
|---|:---:|:---:|:---:|
| Tablas `roles` y `usuarios` en PostgreSQL | ✅ | ✅ | ✅ |
| Inicio de sesión con JWT | ✅ | ✅ | ✅ |
| Registro de usuarios (rol inicial `Cliente`) | ✅ | ✅ | ✅ |
| CRUD de usuarios (solo Administrador) | ✅ | ✅ | ✅ |
| Rutas protegidas: `401` sin token o token inválido, `403` por rol | ✅ | ✅ | ✅ |
| Un usuario no accede a datos de otro | ✅ | ✅ | ✅ |
| Despliegue en AWS (RDS + Lambda) | ✅ | ✅ | ✅ |
| Documentación con Swagger/OpenAPI | ✅ | ✅ | ✅ |
| Inicio de sesión y registro del frontend conectados a la API | ✅ | ✅ | ✅ |
| CRUD del catálogo (instrumentos, equipos y accesorios) | ✅ | ✅ | ✅ |
| Catálogo y gestión de productos del frontend conectados a la API | ✅ | ✅ | ✅ |
| CRUD de categorías y gestión del frontend conectada a la API | ✅ | ✅ | ✅ |
| Pedidos: no puede superar el stock (`409`); el cliente ve solo los suyos | ✅ | ✅ | ✅ |
| Pedidos del frontend (checkout, mis pedidos y panel) conectados a la API | ✅ | ✅ | ✅ |
| Sesión del frontend: persiste al recargar y se cierra con `401` | ✅ | ✅ | ✅ |

✅ Hecho · 🟨 En avance · ⬜ Pendiente

## Pruebas

**Automáticas** (`npm test`, ejecutor de pruebas de Node.js).

`test/categoria.test.js` (sin base de datos, con el repositorio simulado): nombre inválido (`400`), repetido (`409`), reactivación, categoría inexistente (`404`) y eliminación con productos (`409`).

`test/pedido.test.js`:

- Sin base de datos: el límite de cinco unidades se aplica al total del mismo código aunque venga en varias líneas, y la documentación indica el `409` al cancelar fuera de *En preparación*.
- Con PostgreSQL (se activan al definir `TEST_DATABASE_URL`, con un usuario que pueda crear esquemas; la suite crea y elimina su propio esquema temporal):
  - Un invitado recibe su comprobante con precio promocional y despacho.
  - Una compra autenticada usa la identidad del JWT y el cliente solo consulta sus pedidos.
  - Se rechaza la venta con datos inválidos, producto inexistente o pago simulado rechazado.
  - Dos compras simultáneas por el último stock solo registran un pedido.
  - Si falla el descuento de stock, PostgreSQL revierte el pedido y sus ítems.
  - Solo el Administrador cancela, y una cancelación concurrente repone el inventario una sola vez.
  - Los pedidos despachados o entregados no se cancelan; el retiro se entrega directamente.
  - Volver a aplicar el esquema conserva los datos.

**Manuales** (Postman y Swagger), registradas en la bitácora:

| Caso | Resultado esperado | Resultado obtenido |
|---|---|---|
| Login con datos correctos / incorrectos | `200` con token / `401` genérico | `200` y `401` (16-11, Postman) |
| Login sin correo o contraseña | `400` | `400` (16-11, Postman) |
| Registro válido desde EC2 y login con la cuenta creada | `201` y `200` | `201` y `200` (16-11, EC2) |
| CRUD de usuarios como Administrador; sin token; como Vendedor | `200/201/204`; `401`; `403` | Correcto, incluidos `401` y `403` (19-11, Postman) |
| CRUD de productos (crear, editar, desactivar; código repetido) | `201/200/204`; `409` | Correcto (24-11, Postman) |
| CRUD de categorías desde el panel del frontend | Los cambios se guardan en PostgreSQL | Correcto (07-12, local) |
| Login contra RDS desde el equipo local | `200` | `200` (16-11) |

## Dificultades y próximos pasos

**Dificultades:**
- Errores `500` al iniciar la API con Docker apagado o con `DB_PASSWORD` vacío en `.env` (`SASL ... password must be a string`). Además, `node --watch` no recarga los cambios del `.env`: hay que reiniciar.
- Tras cada `git pull` hay que correr `npm install` cuando alguien agrega una dependencia (pasó con `swagger-ui-express`).
- CORS duplicado al configurarlo en la Function URL de Lambda y en Express: el navegador rechaza la respuesta. Se dejó solo en Express (`CORS_ORIGIN`) y, en el servidor, Caddy reenvía `/api/` en el mismo origen.
- El primer `JWT_SECRET` quedó en un commit de `.env.example`; se descartó y se generó otro, guardado solo en `.env`.
- El catálogo del frontend identifica los productos por código (`GA001`) y la API por id numérico: se resolvió con un DTO (`idApi`).

**Próximos pasos (examen transversal):**
- Llevar a la API el stock crítico, la galería de imágenes, los reportes, el perfil y el historial por usuario, que hoy viven en el frontend.
- Permitir que el Vendedor vea su propio perfil (hoy `GET /usuarios/:id` es solo para el Administrador).

## Checklist de la Guía 19

- [x] Repo nuevo para el backend; frontend separado.
- [x] README con proyecto, caso, alcance e integrantes.
- [x] Enlaces cruzados backend ↔ frontend.
- [x] Tecnología y ejecución (EC2 o Lambda) justificadas.
- [x] BD definida y diagrama ER actualizado, sin diccionario de datos.
- [ ] Diagramas en Drive con enlace directo y acceso de lectura para el docente.
- [x] Responsabilidades del backend y de cada integrante.
- [x] Estructura, conexión a datos y endpoints, con su estado real.
- [x] API documentada con OpenAPI/Swagger y cómo consultarla.
- [x] Operaciones de la API relacionadas con el frontend.
- [x] Protección de contraseñas investigada y justificada, sin credenciales reales.
- [x] Flujo JWT y permisos, separando implementado de pendiente.
- [x] Diagrama de secuencia propio con casos de rechazo.
- [x] Pruebas reales registradas, separadas de lo pendiente.
- [x] Cómo ejecutar/desplegar y comprobar lo construido.
- [x] Trabajo organizado con próximos pasos claros.
- [ ] Todos pueden explicar decisiones, código y avance.


## KaijuApp (DSY1105)
Por temas de simplicidad, se integró una API independiente (en estricto rigor, otro grupo de endpoints) para la aplicación móvil [KaijuApp](https://github.com/pepestack/KaijuApp), con su propia tabla, roles y tokens JWT, éstos últimos no son intercambiables con los tokens de Sonido Vivo.

La API cuenta con login y CRUD de usuarios en `/api/v1/kaiju`:
- `POST /api/v1/kaiju/auth/login` (público; errores por campo en `detalles`)
- `GET|POST /api/v1/kaiju/usuarios`, `GET|PUT|DELETE /api/v1/kaiju/usuarios/:id` (requieren JWT y rol Administrador; DELETE es lógico, o sea que desactiva el usuario y no lo elimina de la base de datos)

| Correo | Rol | Contraseña |
|---|---|---|
| admin.kaiju@duoc.cl | Administrador | 1234 |
| encargado.kaiju@duoc.cl | Encargado de inventario | 1234 |
| vendedor.kaiju@duoc.cl | Vendedor | 1234 |

## Documentación (Swagger)

La API está documentada con OpenAPI 3 y se puede probar desde el navegador con Swagger UI.

| Recurso | Local | Desplegado |
|---|---|---|
| Swagger UI | http://localhost:3000/api-docs | `https://<url-id>.lambda-url.<region>.on.aws/api-docs` |
| Especificación JSON | http://localhost:3000/api-docs.json | `https://<url-id>.lambda-url.<region>.on.aws/api-docs.json` |

La documentación incluye estas secciones:

- **Autenticación**: login y registro de Sonido Vivo.
- **Usuarios**: CRUD de usuarios de Sonido Vivo (solo Administrador).
- **Productos**: consulta pública y administración del catálogo.
- **Categorías**: consulta pública y administración de las categorías del catálogo.
- **Pedidos**: compra, historial, cambios de estado y cancelación.
- **KaijuApp**: login y CRUD de usuarios de KaijuApp (solo para Administrador de Kaiju).

### Probar rutas protegidas

1. Ejecuta el login que corresponda con **Try it out**:
   - Sonido Vivo: `POST /api/v1/auth/login` (ej. `admin@duoc.cl` / `1234`).
   - KaijuApp: `POST /api/v1/kaiju/auth/login` (ej. `admin.kaiju@duoc.cl` / `1234`).
2. Copia el `accessToken` de la respuesta.
3. Presiona **Authorize** al inicio de la página, pega el token (sin escribir `Bearer`) y confirma.
4. Las rutas con candado ya se pueden ejecutar. El token queda guardado aunque se recargue la página.

Recordar que los tokens no son intercambiables entre Sonido Vivo y KaijuApp. Para cambiar de app, vuelve a **Authorize**, cierra la sesión (**Logout**) y pega el otro token.

## Bitácora

### 2026-12-07
- **Sebastian Navarro (sebi-nvrro)**: Agregó el CRUD de categorías en `/api/v1/categorias` (lectura pública; crear y editar para Administrador y Vendedor; eliminar solo para Administrador), con su documentación en Swagger y pruebas, y conectó la gestión de categorías del frontend a la API. `schema.sql` carga las categorías iniciales solo si la tabla está vacía.

### 2026-11-19
- **Sebastian Navarro (sebi-nvrro)**: Implementó el CRUD de usuarios en `/api/v1/usuarios` (listar, obtener, crear, modificar y eliminar), protegido con el middleware de autenticación y restringido al rol `Administrador`. Los usuarios se identifican por su RUN, la eliminación es lógica (`activo = false`) y se reutilizan las validaciones del registro, respondiendo `400`, `404` o `409` según corresponda. Verificó en Postman todos los casos, incluidos los `401` y `403`.

- **José Calderón**: Agregó el middleware que verifica el JWT (`401`) y controla los roles (`403`), y la variable `CORS_ORIGIN` para configurar los orígenes permitidos. Cambió las rutas de `/api/v1/usuarios` para identificar al usuario por su `id` en vez del RUN, evitando exponer un dato personal en la URL (logs e historial del navegador); un id no numérico responde `400`.

### 2026-11-16
- **Sebastian Apablaza**: Implementó `POST /api/v1/auth/registro` usando las validaciones existentes. El backend guarda el usuario en PostgreSQL con la contraseña protegida con bcrypt y asigna el rol `Cliente`. Verificó en EC2 el registro (`201 Created`) y el inicio de sesión con la cuenta creada (`200 OK`).
 
- **Sebastian Navarro (sebi-nvrro)**: Configuró la base del proyecto (dependencias, variables de entorno y conexión a PostgreSQL con soporte SSL para RDS), creó las tablas de roles y usuarios, montó el servidor Express con manejo global de errores, implementó el inicio de sesión con JWT y las validaciones del registro (RUN, correo y campos obligatorios), agregó usuarios de prueba con contraseñas hasheadas y dejó la API lista para AWS Lambda con `serverless-http`.
