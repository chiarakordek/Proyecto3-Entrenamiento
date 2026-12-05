# DER – Base de datos del Proyecto 3

Es el DER del grupo con las correcciones necesarias para cumplir el documento del proyecto. La base del back (`back/src/entidades`) tiene esas **12 tablas y 14 claves foráneas**, más una tabla de auditoría (`logro_obtenido`) que se agregó para persistir los logros del alumno. GitHub dibuja el diagrama de abajo automáticamente.

```mermaid
erDiagram
    TIPO_EJERCICIO ||--o{ GRUPO_MUSCULAR : clasifica
    GRUPO_MUSCULAR ||--o{ EJERCICIO : agrupa
    ENTRENADOR ||--o{ ALUMNO : supervisa
    ENTRENADOR ||--o{ PLAN_ENTRENAMIENTO : arma
    ALUMNO ||--o{ PLAN_ENTRENAMIENTO : recibe
    ALUMNO ||--o{ OBJETIVO : define
    ALUMNO ||--o{ REGISTRO_PESO : registra
    ALUMNO ||--o{ SESION : entrena
    PLAN_ENTRENAMIENTO ||--|{ DIA_PLAN : "tiene 3"
    DIA_PLAN ||--|{ DETALLE_PLAN : "ordena"
    EJERCICIO ||--o{ DETALLE_PLAN : "se prescribe en"
    DIA_PLAN ||--o{ SESION : "se entrena en"
    SESION ||--|{ SERIE_REGISTRADA : contiene
    DETALLE_PLAN ||--o{ SERIE_REGISTRADA : "se registra en"
    ALUMNO ||--o{ LOGRO_OBTENIDO : gana
    SESION |o--o{ LOGRO_OBTENIDO : "se gana en"

    TIPO_EJERCICIO {
        varchar id_tipo_ejercicio PK
        varchar nombre
    }
    GRUPO_MUSCULAR {
        varchar id_grupo_muscular PK
        varchar id_tipo_ejercicio FK
        varchar nombre
    }
    EJERCICIO {
        varchar id_ejercicio PK
        varchar id_grupo_muscular FK
        varchar nombre "agregado"
        text descripcion_tecnica
        varchar medicion "agregado: repeticiones o tiempo"
        varchar equipo "agregado"
        varchar video_url "agregado"
    }
    ENTRENADOR {
        varchar id_entrenador PK
        varchar nombre
        varchar apellido
        varchar email UK
        varchar password_hash "agregado"
        varchar fecha_alta
    }
    ALUMNO {
        varchar id_alumno PK
        varchar id_entrenador FK "nulo hasta vincularlo"
        varchar nombre
        varchar apellido
        varchar email UK
        varchar password_hash "agregado"
        varchar fecha_alta
    }
    OBJETIVO {
        varchar id_objetivo PK
        varchar id_alumno FK
        varchar objetivo "corregido"
        float peso_actual_kg "corregido"
        float peso_ideal_kg "corregido: solo si es bajar de peso"
        varchar fecha_definicion "corregido"
    }
    REGISTRO_PESO {
        varchar id_registro_peso PK
        varchar id_alumno FK
        varchar fecha
        float peso_kg
    }
    PLAN_ENTRENAMIENTO {
        varchar id_plan_entrenamiento PK
        varchar id_entrenador FK
        varchar id_alumno FK
        varchar nombre "agregado"
        varchar estado "agregado: borrador, activo, finalizado"
        varchar fecha_inicio
        varchar fecha_fin
        varchar creado_en
    }
    DIA_PLAN {
        varchar id_dia_plan PK
        varchar id_plan_entrenamiento FK
        int numero_dia "1, 2 o 3"
        varchar titulo "agregado"
    }
    DETALLE_PLAN {
        varchar id_detalle_plan PK
        varchar id_dia_plan FK
        varchar id_ejercicio FK
        int orden "agregado"
        int series
        int repeticiones
        int repeticiones_max "agregado: rango"
        int tiempo_seg
        int descanso_seg
        float peso_sugerido_kg
        varchar notas_tecnicas
    }
    SESION {
        varchar id_sesion PK
        varchar id_alumno FK
        varchar id_dia_plan FK
        varchar fecha_hora_inicio
        varchar fecha_hora_fin "con valor: cerrada e inmutable"
        int esfuerzo_percibido "1 a 10"
        text comentarios
    }
    SERIE_REGISTRADA {
        varchar id_serie PK
        varchar id_sesion FK
        varchar id_detalle_plan FK
        int numero_serie
        float peso_real_kg
        int repeticiones_realizadas
        int tiempo_real_seg
    }
    LOGRO_OBTENIDO {
        varchar id_logro_obtenido PK
        varchar id_alumno FK
        varchar id_sesion FK "nulo si la sesión se borra"
        varchar logro_id
        varchar ganado_en
    }
```

## Cambios respecto del DER original

Para pasar al dibujo del grupo:

| Tabla | Cambio | Por qué |
|---|---|---|
| Ejercicio | + `nombre` | El documento define el ejercicio con nombre, descripción técnica, tipo y grupo muscular. |
| Ejercicio | + `medicion`, `equipo`, `video_url` | Si se registra por repeticiones o por tiempo; "equipo requerido" (lenguaje ubicuo); "videos explicativos" (guion de la PPT). |
| Objetivo | `nombre`, `apellido`, `email`, `fecha_Alta` → `objetivo`, `peso_actual_kg`, `peso_ideal_kg`, `fecha_definicion` | Los campos originales estaban copiados de Alumno. El documento pide objetivo, peso actual obligatorio y peso ideal solo para bajar de peso. |
| DetallePlan | + `orden` | Cada día es una "colección ordenada de ejercicios". |
| DetallePlan | + `repeticiones_max` | El documento habla de "rango de repeticiones" (con `repeticiones` como mínimo). |
| Entrenador, Alumno | + `password_hash` | El login con email y contraseña. Se guarda el hash (bcrypt), nunca la contraseña. |
| PlanEntrenamiento | + `nombre`, `estado` | El estado marca el plan activo del alumno ("asignar el plan para dejarlo en estado activo"). |
| DiaPlan | + `titulo` | Opcional, por ejemplo "Día 1: Torso / Empuje" (ejemplo del lenguaje ubicuo). |

## Logros (`logro_obtenido`)

Los logros no son un dato que el alumno cargue: se **derivan** de sus sesiones cerradas. La definición y el cálculo viven en `back/src/dominio/logros.ts`; `back/src/logros/logros.service.ts` los recalcula y, cuando uno se gana, lo inserta en `logro_obtenido` con la fecha y la sesión que lo desbloqueó.

- `GET /api/datos` entrega `alumno.logros` (los 12, con `ganadoEn` y `progreso`).
- `POST /api/sesiones/:id/cerrar` devuelve `{ sesion, logrosNuevos, logros }`: los recién ganados (para el festejo) y el estado completo de los 12, así el front actualiza su copia sin recalcular nada.
- La tabla tiene un índice único `(id_alumno, logro_id)`: un logro se guarda una sola vez por alumno.
- Al arrancar, el back hace un *backfill* para alumnos con historial previo a la tabla.

## Reglas que el DER no muestra y valida el back

- Un plan tiene exactamente 3 días (1, 2 y 3) y no pueden ser iguales entre sí.
- Un alumno tiene un solo plan activo: al asignar uno nuevo, el anterior pasa a finalizado.
- Una sesión cerrada (con `fecha_hora_fin`) no se puede modificar.
- En un plan con historial se pueden ajustar cargas, series, descanso y notas, pero no sacar ni cambiar un ejercicio que ya tiene series registradas (para sustituirlo se arma un plan nuevo; el anterior queda con su historial).
- Un ejercicio solo se puede dar de baja si ningún plan lo usa.
- Un logro se guarda una sola vez por alumno (unique `id_alumno, logro_id`).
