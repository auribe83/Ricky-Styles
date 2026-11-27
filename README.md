# Ricky Styles — Sistema de Gestión de Peluquería

Aplicación web integral para la gestión de la peluquería **Ricky Styles**, diseñada con una estética minimalista inspirada en Apple y pensada para funcionar tanto en una computadora local como en un servidor dentro del negocio con acceso en red.

---

## Características principales

- **Horario de atención:** 09:00 AM – 08:00 PM (Hora de Venezuela, `America/Caracas`, formato 12 horas).
- **Multimoneda ($ USD y Bs. VES):** Consulta automática de la tasa oficial del **Banco Central de Venezuela (BCV)** vía `https://ve.dolarapi.com/v1/dolares/oficial`, con respaldo local en caché y ajuste manual para el Administrador.
- **3 Perfiles de usuario:**
  - **Administrador:** Control total (agenda, citas, llamadas, clientes, facturación, servicios, equipo, consolidación financiera y copias de seguridad).
  - **Recepción:** Gestión de agenda, citas, llamadas, clientes y facturación (sin acceso a reportes financieros globales ni gestión de usuarios).
  - **Peluquero/a:** Visualización de su propia agenda diaria, cambio de estado de sus citas y registro de notas técnicas del trabajo.
- **Agenda y Citas:**
  - Vista visual por columnas (una por peluquero) y vista en tabla con búsqueda y filtros.
  - Registro rápido de citas telefónicas, reprogramación de horarios/peluqueros por emergencia y prevención automática de cruces.
  - Campo **Origen de la reserva** (*Llamada telefónica, WhatsApp, Presencial, Instagram / Redes, Correo electrónico, Otro*).
- **Gestión de Llamadas:** Registro de llamadas entrantes y salientes con botón directo para agendar una cita sin volver a escribir los datos.
- **Clientes:** Directorio con búsqueda por nombre, **Cédula / RIF**, teléfono o correo, edición, eliminación segura e historial de visitas.
- **Facturación SENIAT (Providencia SNAT/2026/00093):**
  - Numeración consecutiva de **N° de Factura** y **N° de Control**.
  - Fecha (`DD/MM/AAAA`) y hora exacta con segundos (`HH:MM:SS a.m./p.m.`).
  - Cédula/RIF del adquirente (con autocompletado desde la ficha del cliente), Base Imponible, IVA (`16%` o `0%` exento), tasa BCV aplicada y total en `$ USD` y `Bs. VES`.
  - Configuración de datos fiscales del emisor e impresión/PDF.
- **Bot Asistente de Citas:** Chat interactivo accesible desde la app y desde móviles/tablets sin iniciar sesión; verifica si el cliente existe por teléfono y **lo registra automáticamente si es nuevo**.
- **Copia de Seguridad:** Descarga y restauración de la base de datos **SQLite** (`ricky_styles.db`) en un clic.

---

## Instalación y puesta en marcha

### Requisitos previos
- [Node.js](https://nodejs.org/) v22 o superior (probado en Node.js v24 con `node:sqlite` integrado).

### Pasos
1. Clona el repositorio:
   ```bash
   git clone https://github.com/auribe83/Ricky-Styles.git
   cd Ricky-Styles
   ```
2. Instala las dependencias del servidor y de la interfaz web:
   ```bash
   npm install
   npm --prefix client install
   ```
3. Crea el archivo `.env` a partir de `.env.example` y define una clave secreta segura para `JWT_SECRET`:
   ```env
   PORT=3001
   HOST=0.0.0.0
   JWT_SECRET=coloca_aqui_una_clave_secreta_larga_y_unica
   DB_PATH=./ricky_styles.db
   ```
4. Carga los datos iniciales de prueba (usuarios, servicios, clientes y tasa BCV):
   ```bash
   npm run seed
   ```
5. Compila la interfaz web y arranca el servidor:
   ```bash
   npm run build
   npm start
   ```
6. Abre en tu navegador: `http://localhost:3001` (o desde otro dispositivo en la red local usando la IP del servidor y el puerto `3001`).

---

## Usuarios iniciales de prueba

Al ejecutar `npm run seed` se crean cuentas de ejemplo (recuerda cambiar la contraseña `ricky123` antes de usarla en producción):

| Perfil | Usuario | Contraseña inicial |
| :--- | :--- | :--- |
| **Administrador** | `admin` | `ricky123` |
| **Recepción** | `recepcion` | `ricky123` |
| **Peluquero** | `carlos` | `ricky123` |
| **Peluquera** | `sofia` | `ricky123` |
| **Peluquero** | `andres` | `ricky123` |

---

## Seguridad

- Las variables sensibles (`.env`) y la base de datos local (`*.db`) están excluidas del repositorio mediante `.gitignore`.
- Nunca subas tu archivo `.env` ni tu base de datos real a GitHub.
