# Sistema de Cine VIP — Trabajo Práctico N.º 1

**Materia:** Programación IV — UTN  
**División:** 141  
**Alumno:** Saulo Fernández Ibarguren  
**Docente:** Ricardo Gastón Plazas  
**Rama de Trabajo:** `develop`  
**Formato:** Progressive Web App (PWA)  

---

## 📌 Enlaces del Proyecto

* **Repositorio GitHub:** [serenomoon/ProgramacionIV_TP1](https://github.com/serenomoon/ProgramacionIV_TP1)
* **Despliegue Vercel:** [https://cinevip-beige.vercel.app](https://cinevip-beige.vercel.app)
* **Proyecto Supabase:** [qcmjzpjdqmvmvnbvonav](https://supabase.com/dashboard/project/qcmjzpjdqmvmvnbvonav)

---

## 🎬 Propósito del Sistema

El **Sistema de Cine VIP** es una solución integral desarrollada como Progressive Web App (PWA) para la comercialización, operación y administración de un establecimiento cinematográfico. La plataforma abarca desde la experiencia del cliente (consulta de cartelera, selección interactiva de butacas en tiempo real, compra de entradas y productos de Candy Bar, acumulación de puntos y cupones) hasta las herramientas operativas del personal (escaneo/validación de códigos QR) y el backoffice administrativo (gestión de salas, funciones, auditoría y reportes).

---

## 🛠️ Stack Tecnológico

| Capa | Tecnología | Razón de Elección |
| :--- | :--- | :--- |
| **Frontend** | Angular 22 (Standalone + Signals) | Arquitectura moderna basada en componentes independientes sin `NgModules` y estado reactivo de alto rendimiento. |
| **Componentes UI** | Ionic Framework (`@ionic/angular`) | Interfaz PWA mobile-first con transiciones nativas y soporte táctil. |
| **Estilos** | Vanilla CSS + TailwindCSS | Diseño propio, responsivo y adaptado a estándares visuales premium. |
| **Backend & BD** | Supabase (PostgreSQL) | Persistencia relacional, autenticación (Mail + OAuth Google/GitHub) y autorización por filas (RLS). |
| **Tiempo Real** | Supabase Realtime | Sincronización instantánea de disponibilidad de butacas en salas. |
| **Almacenamiento** | Supabase Storage | Almacenamiento seguro de pósters de películas, avatares e imágenes. |
| **Operaciones Atómicas** | PostgreSQL RPC / Edge Functions | Garantía de atomicidad transaccional en compras y reservas. |

---

## 🏗️ Arquitectura del Proyecto

El código está estructurado bajo los principios de **Screaming Architecture** y **Hexagonal Architecture (Puertos y Adaptadores)**:

```text
src/app/
├── core/                  <-- Capa de Dominio (Interfaces, Modelos, Servicios Singleton, Guards)
│   ├── models/            <-- Interfaces puras en TS (Movie, Seat, Showtime, Ticket, UserProfile)
│   ├── services/          <-- Adaptadores de infraestructura (SupabaseService, AuthService)
│   └── guards/            <-- Protección de rutas por roles (Cliente, Empleado, Admin)
├── features/              <-- Screaming Architecture (Módulos por características de negocio)
│   ├── auth/              <-- Login, Registro y Recuperación
│   ├── movies/            <-- Cartelera, Filtros por Género y Calificación Etaria
│   ├── seats/             <-- Mapa Interactivo de Butacas en Tiempo Real
│   ├── candy-bar/         <-- Catálogo de Pochoclos, Bebidas y Combos Destacados
│   ├── checkout/          <-- Flujo de Pago, Cupones, Crédito de Billetera y Generación de PDF/QR
│   ├── my-movies/         <-- Historial Visual de Películas Vistas y Reseñas
│   └── admin/             <-- Backoffice (ABM, Asignación de Salas, Auditoría, Reportes PDF/Excel)
└── shared/                <-- Componentes UI reutilizables, Pipes y Directivas
```

---

## 📋 Reglas de Negocio Implementadas

1. **Asignación Automática de Salas (RN-03, RN-04):**
   - El sistema evita la superposición de funciones en la misma sala y garantiza un intervalo mínimo de **30 minutos** entre funciones considerando la duración de la película.
2. **Mapa de Butacas y Zonas Especiales (RN-04, RN-15, RN-16):**
   - Distribución de 20 filas (A a T) con 3 bloques (4/20/4).
   - **Filas J y K:** Butacas accesibles adaptadas para discapacidad (distribución 2/10/2).
   - **Filas R, S y T:** Butacas VIP con tarifa diferencial superior y advertencia previa a la confirmación.
   - Sincronización en tiempo real de butacas seleccionadas/ocupadas mediante Supabase Realtime.
3. **Restricción Etaria (RN-01, RN-02):**
   - Validación automática de fecha de nacimiento al comprar entradas para películas con clasificación etaria (+13 / +18).
4. **Compra Atómica y Código QR Único (RN-09, RN-10):**
   - Transacción unificada de boleto, butacas, productos de Candy Bar, cupones y puntos.
   - Emisión de ticket PDF con un único código QR válido tanto para el ingreso a la sala como para el retiro en Candy Bar. El código se invalida tras completar su uso.
5. **Programa de Fidelización y Crédito en Billetera (RN-07, RN-08, RN-11, RN-14):**
   - Acumulación de 1 punto por cada $1 gastado en compras.
   - Cancelación de compra hasta 2 horas antes de la función con reembolso en crédito de billetera (sin reintegro monetario), combinable con otros medios de pago.

---

## 🚀 Instalación y Ejecución Local

1. **Clonar el repositorio:**
   ```bash
   git clone https://github.com/serenomoon/ProgramacionIV_TP1.git
   cd sistema-cine-vip
   ```

2. **Instalar dependencias:**
   ```bash
   npm install
   ```

3. **Ejecutar servidor de desarrollo:**
   ```bash
   npm start
   ```
   Navegar a `http://localhost:4200/`.

4. **Compilar para producción:**
   ```bash
   npm run build
   ```

---

*Desarrollado para la cátedra de Programación IV — UTN 2026.*
