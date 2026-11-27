# Plan de Diseño y Desarrollo — **Ricky Styles** (Versión 1.0)

Aplicación web para la gestión integral de la peluquería **Ricky Styles**, diseñada con una estética minimalista inspirada en Apple y pensada para funcionar de forma rápida tanto en la computadora local como en un servidor dentro del negocio con acceso en red.

---

## 1. Configuración General del Negocio

- **Nombre de la peluquería:** Ricky Styles
- **Horario de atención:** 09:00 am – 08:00 pm (Hora de Venezuela, `America/Caracas`, UTC-4)
- **Moneda principal:** Dólar estadounidense (`$ USD`)
- **Conversión a Bolívares (`Bs. VES`):**
  - Consulta automática a la API gratuita del Banco Central de Venezuela (`https://ve.dolarapi.com/v1/dolares/oficial`).
  - Se mostrará el precio en `$` y su equivalente en `Bs.` en servicios, citas y cobros.
  - La última tasa consultada se guardará en la base de datos como respaldo por si en algún momento falla el internet en el local, con opción para que el Administrador pueda actualizar o ajustar la tasa manualmente si hace falta.

---

## 2. Estilo Visual y Experiencia de Uso (Inspirado en Apple)

- **Estética limpia y luminosa:** Fondos en blanco puro (`#FFFFFF`) y gris suave (`#F5F5F7`), tarjetas con esquinas redondeadas, sombras sutiles y barra superior con efecto de vidrio esmerilado.
- **Tipografía clara y elegante:** Estilo *SF Pro* (fuentes del sistema de Apple con respaldo moderno en Windows) con jerarquía visual muy marcada.
- **Animaciones fluidas:** Transiciones suaves al abrir ventanas modales, cambiar entre secciones, filtrar la agenda o actualizar estados de citas.
- **Diseño adaptable:** Cómodo de usar en monitor de recepción, laptop, tablet o teléfono.

---

## 3. Perfiles de Usuario y Permisos (3 Roles)

El sistema contará con inicio de sesión seguro (usuario y contraseña encriptada) y 3 perfiles bien diferenciados:

1. **Administrador**
   - Acceso total a toda la aplicación.
   - Gestiona usuarios (crear, editar, activar/desactivar peluqueros y recepcionistas).
   - Gestiona el catálogo de servicios y precios.
   - Accede al **Panel de Consolidación** (todas las citas, todos los trabajos e ingresos totales en `$` y `Bs.`).
   - Puede agendar, editar y cobrar citas, y gestionar clientes.

2. **Recepción**
   - Enfocado en la atención al cliente y llamadas telefónicas.
   - Puede agendar, reprogramar, confirmar y cancelar citas rápidamente.
   - Puede crear y editar fichas de clientes y consultar su historial.
   - Puede registrar el cobro de una cita completada, **sin acceso** a los reportes financieros consolidados ni a la configuración de usuarios.

3. **Peluquero/a**
   - Vista enfocada en su trabajo diario.
   - Ve su propia agenda de citas (del día y de la semana).
   - Puede marcar sus citas como *En atención* o *Completada* y agregar notas técnicas del trabajo realizado (por ejemplo, fórmula de tinte usada).
   - **No tiene acceso** a las ganancias totales del negocio ni a la gestión de otros usuarios.

---

## 4. Módulos de la Aplicación (V1.0)

### A. Módulo de Citas (Pensado para llamadas telefónicas)
- **Botón rápido "Nueva Cita":** Siempre accesible para atender llamadas en segundos.
- **Flujo ágil en un solo formulario:**
  1. Buscar cliente por nombre o teléfono (o registrarlo ahí mismo si es nuevo).
  2. Elegir uno o varios servicios (calculando duración y total en `$` y `Bs.`).
  3. Seleccionar al peluquero (o ver quién está disponible).
  4. Elegir fecha y hora dentro del rango **09:00 am – 08:00 pm**.
- **Prevención de cruces:** El sistema verifica automáticamente que el peluquero no tenga otra cita en ese mismo horario.
- **Vista de agenda:** Vista diaria por columnas (una columna por peluquero con su color identificador) y lista rápida de citas del día.
- **Estados de cita:** *Pendiente*, *Confirmada*, *En atención*, *Completada* y *Cancelada*.

### B. Módulo de Clientes
- Directorio completo con buscador instantáneo por nombre o número de teléfono.
- Ficha detallada con: datos de contacto, notas importantes (alergias, preferencias de corte o color) e historial automático de citas y trabajos anteriores.

### C. Módulo de Usuarios y Peluqueros
- Administración de cuentas para Administrador, Recepción y Peluqueros.
- Cada peluquero tiene nombre, especialidad, color identificador en la agenda y estado (activo/inactivo).

### D. Catálogo de Servicios
- Lista de servicios (corte de cabello, secado, tinte, mechas, barba, hidratación, etc.) con precio base en `$`, conversión automática a `Bs.` y duración estimada en minutos.

### E. Panel de Consolidación (Solo Administrador)
- Resumen en tarjetas con: total de citas, trabajos completados, ingresos cobrados en `$` y su equivalente en `Bs.` según la tasa BCV.
- Filtros por rango de fechas (hoy, esta semana, este mes o fechas personalizadas), por peluquero y por estado.
- Tabla consolidada de **todos los trabajos y citas** con método de pago (*Efectivo $, Efectivo Bs., Pago Móvil, Punto de venta, Transferencia/Zelle*).
- Desglose de rendimiento y trabajos realizados por cada peluquero.

---

## 5. Base de Datos y Arquitectura Técnica

- **Base de datos:** **SQLite** (gratuita, sin instalaciones externas; guarda toda la información en un único archivo local fácil de respaldar y copiar al servidor de la peluquería).
- **Frontend:** Interfaz web moderna con **React + Vite** y estilos limpios tipo Apple.
- **Backend:** Servidor ligero en **Node.js + Express** con API REST y conexión directa a SQLite.
- **Seguridad:** Las claves secretas de sesión se manejarán mediante variables de entorno (`.env`, nunca dentro del código ni en archivos públicos) y las contraseñas se guardarán encriptadas.
- **Datos iniciales de prueba:** Se incluirá un cargador inicial (*seed*) con usuarios de ejemplo para los 3 perfiles, servicios típicos y clientes de prueba para poder probar la app de inmediato.

---

## 6. Despliegue en Local y en el Servidor de la Peluquería

1. **En tu computadora (V1.0 de prueba):** Se ejecutará con un comando sencillo y se abrirá desde el navegador web.
2. **En el servidor de la peluquería:** Bastará con copiar la carpeta del proyecto (junto con el archivo de la base de datos SQLite) e iniciar el servidor configurado para escuchar en la red local, permitiendo que recepcionistas, peluqueros y administrador entren desde cualquier computadora, tablet o teléfono conectado a la red del local (o de forma remota).
