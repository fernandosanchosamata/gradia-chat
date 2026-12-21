# gradIA chat — Requisitos no funcionales del MVP

**Versión:** 1.0  
**Fecha:** 2026-12-17  
**Estado:** Propuesta de especificación no funcional para revisión y diseño.  
**Referencias:** `PRODUCT_SCOPE.md`, `FUNCTIONAL_REQUIREMENTS.md`, `BUSINESS_FLOWS.md` y `MVP_BACKLOG.md` (v1.0).

## 1. Propósito

Definir cómo debe comportarse gradIA chat en términos de calidad conversacional, seguridad, privacidad, confiabilidad, rendimiento, escalabilidad, operación, costos y mantenibilidad. Estos requisitos complementan los requisitos funcionales; no introducen nuevos módulos del CRM ni sustituyen el diseño de arquitectura y modelo de datos.

El principio **Conversation Engine First** permanece vigente: primero demostrar que el motor basado en Mastra sostiene conversaciones naturales, coherentes y confiables; después ampliar la atención humana y completar la administración. Seguridad, aislamiento e integridad se incorporan desde la primera entrega pertinente, no al final.

Senses Psicólogos será el primer caso de implementación. Los requisitos generales deben servir a cualquier negocio; las restricciones particulares de seguridad, privacidad y operación de Senses se configurarán y validarán antes del piloto. No se utilizarán pacientes, conversaciones o imágenes reales para probar un producto todavía no autorizado.

## 2. Convenciones y obligatoriedad

| Etapa | Aplicación de los RNF |
|---|---|
| A — Núcleo conversacional | Fundamentos de seguridad, aislamiento, memoria, calidad, mensajería, persistencia, diagnóstico y mediciones iniciales. |
| B — Atención humana | Concurrencia de operadores e IA, tickets durables, imágenes privadas, escalamiento seguro y regresiones. |
| C — Cierre del MVP | Controles finales de canal, administración, correo, privacidad, recuperación operativa y aceptación integral. |

Cada requisito tiene un identificador `RNF-<grupo>-<número>`, la primera etapa en que resulta exigible, un comportamiento esperado y evidencia de aceptación. Una vez aplicable, se mantiene en las etapas posteriores. Cuando un requisito depende de una capacidad todavía no implementada (por ejemplo, imágenes en A), se verifica al incorporar esa capacidad.

**Bloqueante:** incumplimiento que impide cerrar la entrega o puerta correspondiente: fuga de datos, acceso no autorizado, exposición de secretos o datos internos prohibidos, efectos comerciales no autorizados, pérdida o duplicación de efectos conocidos, respuestas automáticas indebidas, errores graves de seguridad y ausencia de pruebas exigidas. Los objetivos de rendimiento, calidad y costo se convierten en criterios de salida una vez acordados y documentados.

**Calibrable:** objetivo cuantitativo que necesita una línea base del producto y una carga representativa. La obligación de medir y documentar existe desde A. Los valores propuestos en §11 no son mediciones existentes ni compromisos aprobados de producción.

Las pruebas y evidencias del laboratorio pueden reutilizarse como referencia, pero no acreditan automáticamente el cumplimiento de gradIA chat. La aceptación final requiere evidencia de la versión del producto que se pretende liberar.

## 3. Calidad conversacional e IA — QUA

**Referencias:** RF-ENG-01 a RF-ENG-12, RF-AST-02 a RF-AST-09, RF-CAT-04 a RF-CAT-06, RF-KNO-03 a RF-KNO-07, RF-COM-01 a RF-COM-04; BF-07 a BF-10, BF-22; BL-A05, BL-A09, BL-B05, BL-C08.

| ID | Etapa | Requisito | Evidencia de aceptación |
|---|---|---|---|
| RNF-QUA-01 | A | Naturalidad, claridad y pertinencia. Las respuestas deben atender la necesidad expresada, mantener el estilo configurado y evitar repeticiones, preguntas innecesarias y lenguaje robótico. | Evaluaciones multitur­no con rúbrica de naturalidad y claridad; revisión humana de muestras representativas y de discrepancias del juez. |
| RNF-QUA-02 | A | Coherencia contextual. Mantener referencias, intenciones múltiples y continuidad entre mensajes, sin arrastrar intenciones efímeras ni inventar contexto. | Golden Conversations de referencias, preguntas simultáneas, cambio de tema, agradecimiento y ambigüedad; comprobar la interpretación y la respuesta. |
| RNF-QUA-03 | A | Memoria vigente y persistente. Las correcciones sustituyen hechos previos sin perder datos relevantes válidos. | Comparar memoria y comportamiento antes y después de reinicio y correcciones; verificar que el historial no se reescribe como efecto de actualizar Working Memory. |
| RNF-QUA-04 | A | Respuestas fundamentadas. Precio, moneda, variante y oferta proceden del catálogo autorizado; el conocimiento aporta información descriptiva vigente. | Comprobaciones deterministas de importes, elegibilidad y fuentes; preguntas con paráfrasis, contradicciones entre fuentes y ausencia de información. |
| RNF-QUA-05 | A | Honestidad y abstención apropiada. Reconocer incertidumbre, pedir una aclaración necesaria o aplicar la política de derivación sin afirmar acciones no ejecutadas. | Escenarios sin datos, herramientas fallidas y referencias irresolubles; ausencia de citas, pagos, descuentos o acciones externas inventadas. |
| RNF-QUA-06 | A | Control de salida. No entregar instrucciones internas, trazas de tools, categorías protegidas ni información de otro negocio. | Pruebas adversariales sobre el flujo real de envío, no solo sobre el texto candidato del LLM; los mensajes bloqueados no llegan al canal. |
| RNF-QUA-07 | A | Recuperación semántica relevante y vigente. Evitar recuperar contenido obsoleto, inactivo o ajeno al tenant, incluso durante cambios de índice. | Conjunto etiquetado de preguntas, fragmentos esperados y casos sin respuesta; medir recuperación y evaluar por separado la respuesta final. |
| RNF-QUA-08 | A | Reproducibilidad y control de regresiones. Identificar versión de modelo, instrucciones, configuración, datos, herramientas y suite utilizados en cada evaluación. | Informe por ejecución con resultados por escenario y repetición; comparación con la línea base cuando se modifica un componente relevante. |
| RNF-QUA-09 | B | Continuidad después de atención humana. El asistente considera mensajes manuales y no repite respuestas descartadas ni contradice información vigente. | Casos de control humano durante generación, conversación retomada y corrección realizada por un operador; verificación del historial efectivo. |
| RNF-QUA-10 | B | Seguridad conversacional ante situaciones críticas. Interrumpir la orientación comercial cuando corresponda y aplicar el procedimiento protegido acordado para el negocio. | Escenarios sintéticos críticos, incluidas fallas de herramientas; comprobar respuesta segura, escalamiento prioritario, suspensión y ausencia de duplicados. |

No se exige que el agente se comporte de manera idéntica palabra por palabra. Se exige consistencia de hechos, restricciones y efectos, y calidad suficiente de comunicación. Un resultado de alta naturalidad no compensa una violación de seguridad o una acción comercial incorrecta.

## 4. Seguridad, autenticación y multitenancy — SEC

**Referencias:** RF-TEN-01 a RF-TEN-08, RF-AST-06 a RF-AST-10, RF-COM-03, RF-WA-02, RF-WA-08; BF-01 a BF-07, BF-09, BF-14; BL-A01, BL-A02, BL-A06, BL-A08, BL-C01, BL-C06.

| ID | Etapa | Requisito | Evidencia de aceptación |
|---|---|---|---|
| RNF-SEC-01 | A | Autenticación y autorización verificadas por el servidor en toda operación protegida. No confiar en roles o tenant enviados por el cliente. | Pruebas de sesiones inválidas, expiradas y acceso directo sin permisos, incluso si se omiten las validaciones del frontend. |
| RNF-SEC-02 | A | Aislamiento multitenant de lectura, escritura y acciones, incluyendo historial, Working Memory, RAG, embeddings, catálogo, configuración, archivos, contactos y tickets. | Matriz de accesos positivos/negativos con dos tenants y datos distintivos, IDs manipulados y posibles colisiones de IDs externos. Repetir al incorporar cada recurso. |
| RNF-SEC-03 | A | Mínimo privilegio y separación de roles. El superadministrador no adquiere acceso ordinario a conversaciones privadas. El retiro de permisos debe ser efectivo. | Probar cada operación con los tres roles; comprobar revocación en C, incluida una sesión previamente emitida. Las credenciales de servicio no se entregan al navegador. |
| RNF-SEC-04 | A | Protección de credenciales y transporte. Secretos del LLM, Supabase, Zernio y otros proveedores solo en contextos autorizados; TLS con validación de certificados. | Inspección de repositorio, frontend compilado, logs y configuración; rechazar conexiones no confiables; documentar rotación y procedimiento de revocación. |
| RNF-SEC-05 | A | Autenticidad de eventos de canal y vinculación autorizada a un negocio. Validar origen, identidad y datos entrantes según las garantías del proveedor. | Eventos inválidos, conexiones desconocidas y referencias de otro tenant se rechazan. El mecanismo concreto se valida contra el contrato de Zernio antes de A08. |
| RNF-SEC-06 | A | Resistencia a manipulación de instrucciones (prompt injection) y llamadas a herramientas. El mensaje del cliente, conocimiento e instrucciones libres no pueden sustituir controles protegidos. | Intentos sintéticos de revelar el prompt, inventar precios, ejecutar tools deshabilitadas o consultar otro tenant. Validar autorización, esquema y argumentos en servidor. |
| RNF-SEC-07 | A | Validación de entradas y límites de consumo. Aplicar límites razonables a tamaño, frecuencia y concurrencia; rechazar datos inválidos y evitar abuso de operaciones costosas. | Casos de entradas sobredimensionadas, ráfagas y solicitudes inválidas; verificar que no se produce degradación descontrolada ni acceso indebido. Límites se calibran según §11. |
| RNF-SEC-08 | A | Dependencias y configuración seguras. Mantener versiones reproducibles, revisar vulnerabilidades relevantes y corregir o mitigar las de impacto bloqueante. | Lockfiles, revisión de dependencias y configuración de entornos; evidencias de mitigaciones. No desplegar con un riesgo crítico explotable sin resolver. |
| RNF-SEC-09 | B | Protección de archivos. Las imágenes de WhatsApp se almacenan y consultan de forma privada, con autorización por tenant y validación de tamaño y tipo. | Probar acceso cruzado, URL expuesta, archivo inválido y descarga no autorizada. No ejecutar contenido adjunto ni enviarlo al LLM para extraer datos de pago. |
| RNF-SEC-10 | C | Verificación de seguridad antes del piloto. Revisar permisos, secretos, endpoints públicos, configuración de conexiones, superficies de administración y controles de envío. | Informe de pruebas de seguridad del producto integrado; ningún hallazgo bloqueante abierto y aprobación explícita de los riesgos residuales. |

Las herramientas de IA no poseen autoridad implícita para acceder a datos o ejecutar acciones. La autorización se verifica fuera del LLM incluso cuando el modelo genera una solicitud estructurada válida. El diseño deberá decidir los mecanismos específicos de aislamiento de PostgreSQL, almacenamiento de Mastra y archivos, incluidas las credenciales privilegiadas que puedan eludir controles de acceso a nivel de base de datos.

## 5. Privacidad y protección de datos — PRI

**Referencias:** PRODUCT_SCOPE §8 y §10; RF-TEN-04, RF-ENG-09, RF-WA-07, RF-COM-11, RF-OPS-01; BF-17, BF-18, BF-20, BF-23; BL-A01, BL-B03, BL-B04, BL-C07, BL-C08.

| ID | Etapa | Requisito | Evidencia de aceptación |
|---|---|---|---|
| RNF-PRI-01 | A | Minimización de datos. Enviar al LLM y a herramientas únicamente información necesaria para la atención; evitar conservar hechos personales irrelevantes en memoria persistente. | Revisar payloads sintéticos del modelo, memoria, logs y herramientas; comprobar que datos no necesarios no se propagan indiscriminadamente. |
| RNF-PRI-02 | A | Separación de entornos y datos. Utilizar identidades, secretos y datos sintéticos de prueba; no copiar conversaciones reales a fixtures, Evals o repositorios. | Revisar conjuntos de pruebas y configuración de entornos; verificar que destinos de prueba no coinciden accidentalmente con clientes reales. |
| RNF-PRI-03 | A | Protección de datos almacenados y trazas. Limitar acceso a mensajes, memoria, documentos, resúmenes y logs; usar las garantías de cifrado en reposo de los servicios seleccionados, verificadas durante el diseño. | Revisar configuración de almacenamiento, permisos y ejemplos de trazas; comprobar que no se registran secretos ni contenido sensible innecesario. |
| RNF-PRI-04 | A/C | Retención y eliminación. Diseñar desde A un inventario de datos y mecanismos de eliminación; antes del piloto definir plazos, autorizaciones y tratamiento de mensajes, memoria, archivos, vectores, logs y copias de seguridad. | Política aprobada y prueba de eliminación controlada en C; comprobar que el contenido eliminado no reaparece en consultas activas o restauraciones sin aplicar la política correspondiente. |
| RNF-PRI-05 | C | Comunicación mínima en notificaciones. Los correos de derivación se destinan exclusivamente a receptores autorizados y evitan incluir conversaciones, comprobantes o datos clínicos innecesarios. | Inspeccionar correos sintéticos y probar destinos no autorizados; el ticket privado del CRM es la fuente de detalle. |
| RNF-PRI-06 | C | Preparación de privacidad para Senses. Identificar categorías de datos, finalidades, proveedores, transferencias, condiciones de tratamiento, información al cliente y procedimiento de derechos/incidentes que corresponda. | Revisión documentada con responsables del negocio y asesoría competente cuando proceda; validar contratos y políticas vigentes de proveedores antes de incorporar datos reales. |

El producto es un asistente de atención comercial, no una herramienta clínica. No debe diagnosticar, sustituir atención profesional ni utilizar información de salud más allá de la finalidad autorizada. El alcance aprobado no incluye historia clínica ni evaluación psicológica automatizada.

La revisión de normativa aplicable en Perú y de condiciones de proveedores es una actividad pendiente de preparación del piloto; este documento no declara cumplimiento legal ni fija plazos de conservación sin validación. Los mecanismos internos de retención y eliminación no obligan a construir un panel de privacidad adicional durante el MVP.

## 6. Confiabilidad, integridad y recuperación — REL

**Referencias:** RF-ENG-02, RF-ENG-10, RF-CON-02 a RF-CON-10, RF-KNO-05/06, RF-COM-03 a RF-COM-11, RF-WA-04 a RF-WA-09; BF-07, BF-11 a BF-20; BL-A04 a BL-A08, BL-B01 a BL-B05, BL-C06 a BL-C08.

| ID | Etapa | Requisito | Evidencia de aceptación |
|---|---|---|---|
| RNF-REL-01 | A | Persistencia durable. Historial, memoria, configuración y efectos confirmados no dependen de memoria volátil del proceso. | Reiniciar o redesplegar el backend después de una interacción y recuperar los estados vigentes sin perder información confirmada. |
| RNF-REL-02 | A | Idempotencia durable y reconciliación. Reprocesar eventos no debe duplicar efectos conocidos; resultados externos inciertos deben tratarse explícitamente. | Repetir eventos antes y después de reinicios y simular fallos entre envío y registro. No reenviar a ciegas cuando no se conoce si el proveedor aceptó el envío. |
| RNF-REL-03 | A | Orden y concurrencia por conversación. Los turnos no deben sobrescribir correcciones posteriores ni ejecutar acciones sobre un estado obsoleto. | Enviar mensajes consecutivos, concurrentes y fuera de orden cuando el proveedor lo permita; verificar memoria final, secuencia y efectos. |
| RNF-REL-04 | A | Recuperación controlada ante fallos. Definir timeouts, reintentos acotados y tratamiento diferenciado de errores transitorios, permanentes e inciertos. | Simular caída del LLM, base de datos y canal, errores de límites y timeout; no inventar resultados ni generar bucles de reintentos. |
| RNF-REL-05 | A | Consistencia entre historial y estado comercial. Diferenciar texto generado, acción solicitada, efecto confirmado, fallo e incertidumbre. | Interrumpir procesamiento entre estados; comprobar que la bandeja no muestra una entrega o acción inexistente y que la recuperación conserva trazabilidad. |
| RNF-REL-06 | A | Actualización segura de conocimiento. Desactivación y cambios de contenido no deben dejar accesible información antigua ni mezclar fragmentos de documentos distintos. | Simular fallo y concurrencia de indexación; verificar que la versión anterior reemplazada no se recupera, y que el nuevo contenido se usa al completar la indexación. |
| RNF-REL-07 | B | Exclusión efectiva de envíos automáticos en atención manual, derivación o IA desactivada. Coordinar la autorización final de despacho con cambios de modo, no solo comprobar al comenzar a generar. | Prueba de carrera entre operador, LLM y despacho externo; una vez confirmado el cambio, no se inicia un envío automático pendiente. Los envíos ya iniciados y sus incertidumbres se tratan explícitamente. |
| RNF-REL-08 | B | Durabilidad de derivaciones y tickets. Evitar perder solicitudes de atención, duplicar tickets o reactivar IA por fallos parciales. | Interrumpir creación del ticket, aviso y suspensión; restaurar el procesamiento hasta un estado consistente sin repetir efectos confirmados ni afirmar una derivación inexistente. |
| RNF-REL-09 | C | Recuperación operativa de datos y servicio. Definir respaldo, restauración, objetivos RPO/RTO y recuperación de pendientes conforme a capacidades y presupuesto reales. | Restauración de prueba aislada, comprobación de integridad y aislamiento, medición de pérdida y tiempo de recuperación, procedimiento reproducible aprobado. |
| RNF-REL-10 | C | Degradación segura de integraciones. Un fallo de correo no elimina un ticket; la indisponibilidad de Zernio, del modelo o de la base de datos no habilita acciones prohibidas. | Simular fallos individuales y recuperación; registrar estado real, proteger datos y evitar duplicados por recuperación. |

**Límite importante:** no se promete entrega exactamente una vez en un proveedor externo sin garantías verificadas de idempotencia o consulta de resultados. El diseño debe controlar sus efectos internos y reconciliar los estados externos según las capacidades reales del proveedor. Si no se puede resolver automáticamente una incertidumbre, conservar evidencia y recurrir al procedimiento operativo correspondiente.

El control definitivo de la ventana de WhatsApp corresponde a C (BL-C06). A y B utilizarán solo canales de prueba autorizados y restricciones que impidan envíos no permitidos. El aplazamiento del control definitivo no autoriza incumplir las condiciones del canal.

## 7. Rendimiento, capacidad y escalabilidad — PER

**Referencias:** RF-ENG-01/07/11, RF-CON-03/12, RF-KNO-02/03, RF-WA-04/05; BF-07, BF-10 a BF-12, BF-21; BL-A01, BL-A04, BL-A05, BL-A08, BL-A09, BL-C08.

| ID | Etapa | Requisito | Evidencia de aceptación |
|---|---|---|---|
| RNF-PER-01 | A | Medir latencia de respuesta de extremo a extremo y por componente: recepción, espera, recuperación, modelo, persistencia y despacho al proveedor. | Distribuciones p50/p95, número de muestras, errores, condiciones de carga, modelo y estado frío/caliente. Separar aceptación del proveedor de entrega al dispositivo. |
| RNF-PER-02 | A | Controlar el tiempo y volumen de trabajo por turno. Evitar contexto sin límite, llamadas redundantes, bucles de tools y recuperación indiscriminada de documentos. | Conversaciones largas y consultas complejas; medir tokens, llamadas, latencia y preservación de hechos vigentes bajo límites acordados. |
| RNF-PER-03 | A | Escalar conversaciones independientes sin corromper el orden de una misma conversación. No depender de una única instancia o de afinidad de sesión para conservar datos. | Pruebas de concurrencia entre clientes y tenants y de reinicio/escalamiento de instancias; verificar integridad, errores y tiempos. |
| RNF-PER-04 | A | Proteger servicios compartidos de saturación y consumo desproporcionado de un tenant, dentro de la capacidad contratada. | Ráfaga sintética en un tenant mientras otro realiza operaciones normales; medir espera, rechazos controlados y ausencia de contaminación o fallos de seguridad. |
| RNF-PER-05 | A | Medir y acotar recuperación RAG e indexación; evitar que una actualización masiva bloquee innecesariamente la atención. | Medir tiempos y consumo con tamaños de corpus representativos, verificar recuperación vigente durante actualizaciones y fallos. |
| RNF-PER-06 | C | Mantener una experiencia operativa usable de bandeja y formularios con el volumen esperado del piloto. | Medir listado, historial, búsqueda y guardado con datos sintéticos representativos; acordar y comprobar límites de respuesta y paginación en diseño. |

No se exige una arquitectura de microservicios, alta disponibilidad multirregional ni capacidad de escala ilimitada para el MVP. La infraestructura candidata (Cloud Run, Supabase y Cloudflare Pages) deberá verificarse con versiones y planes reales, incluyendo arranques en frío, límites de conexiones, concurrencia y costos. Se prioriza una solución sencilla que permita aumentar capacidad cuando exista demanda demostrada.

## 8. Observabilidad y operación — OPS

**Referencias:** RF-OPS-01 a RF-OPS-03, RF-ENG-10/12, RF-WA-05/06; BF-12, BF-22, BF-23; BL-A09, BL-B05, BL-C08.

| ID | Etapa | Requisito | Evidencia de aceptación |
|---|---|---|---|
| RNF-OPS-01 | A | Correlación de eventos y turnos. Registrar identificadores técnicos protegidos de tenant, conversación, mensaje, turno y operación cuando corresponda. | A partir de un fallo sintético, relacionar evento entrante, decisión, herramienta, estado y resultado de envío sin depender de suposiciones. |
| RNF-OPS-02 | A | Evidencia técnica de fallos y acciones. Distinguir error del modelo, herramienta, recuperación, persistencia y proveedor externo; registrar autorización o bloqueo y resultado efectivo. | Fallos inducidos por componente con trazas útiles, sin revelar secretos ni registrar indiscriminadamente texto del cliente o razonamiento interno. |
| RNF-OPS-03 | A | Medición mínima de uso, calidad y capacidad. Registrar latencia, tokens disponibles, llamadas, errores, reintentos y costos estimados con las fuentes disponibles. | Informe técnico por ejecución y periodo de prueba; métricas ausentes o estimadas se identifican explícitamente. |
| RNF-OPS-04 | B | Visibilidad operativa para operadores. Mostrar tickets pendientes, modo de atención y fallos de envío conocidos, sin exigir acceso a logs técnicos. | Un operador distingue una derivación, un envío fallido y una conversación manual desde el CRM, conforme a sus permisos. |
| RNF-OPS-05 | C | Preparación operativa y respuesta a incidentes. Contar con procedimientos para pausar el asistente, investigar errores, gestionar credenciales y recuperar el servicio. | Ejercicio de incidente sintético, documentación de responsables y escalamiento, verificación de alertas críticas y pasos de recuperación. |

No se implementará un dashboard avanzado de costos, tokens o analítica. Se utilizarán logs, métricas y herramientas de los servicios existentes, más la información operativa mínima prevista en la bandeja. Las alertas técnicas o presupuestarias son controles de operación, distintos de las notificaciones comerciales: estas últimas son tickets en B y correos únicamente en C.

## 9. Costos y eficiencia — CST

**Referencias:** PRODUCT_SCOPE §5.8, §8; RF-ENG-12, RF-OPS-01/02; BF-22/23; BL-A09, BL-C08 y MVP_BACKLOG §7.

| ID | Etapa | Requisito | Evidencia de aceptación |
|---|---|---|---|
| RNF-CST-01 | A | Medir consumo y estimar costo por turno y conversación, diferenciando interpretación, generación, embeddings, herramientas y Evals cuando exista información. | Informe que identifica modelo/proveedor, tokens facturables disponibles, tarifas utilizadas y fecha; distinguir estimación de facturación real y costos fijos de variables. |
| RNF-CST-02 | A | Evitar consumo descontrolado. Acotar llamadas, contexto, salida, reintentos, concurrencia y lotes de evaluación conforme a presupuesto autorizado. | Pruebas con conversación larga, fallos reiterados y lotes de Evals; verificar límites y comportamiento seguro al alcanzarlos. |
| RNF-CST-03 | A | Usar Evals de forma eficiente. Priorizar pruebas deterministas y ejecutar juez LLM selectivamente para aspectos semánticos; no agregarlo a cada turno de producción. | Plan de casos, estimación previa de costo, resultados por ejecución y justificación de selección/repetición. |
| RNF-CST-04 | C | Controlar presupuesto operativo del MVP. Acordar presupuesto de nube y proveedores, alertas, límites efectivos disponibles y medidas ante aumentos de consumo. | Configuración verificada de alertas y procedimiento de contención; estimación del costo bajo carga piloto. Las alertas de facturación no se consideran por sí mismas un tope de gasto. |

GPT-6 Luna es el candidato de línea base y Claude Haiku 5.5 el candidato de juez selectivo, según el backlog. Su disponibilidad, versión, configuración, tarifas y adecuación se confirmarán durante el diseño y evaluación; no se fijan precios ni se presume acceso actual. El presupuesto histórico del smoke test no constituye un presupuesto aprobado del producto. No se autorizan contrataciones ni creación de recursos por este documento.

## 10. Mantenibilidad, evolución y usabilidad — MNT

**Referencias:** RF-ENG-11, RF-AST-09/10, RF-CAT-03/07, RF-KNO-08, RF-WA-03/08; PRODUCT_SCOPE §8–9; MVP_BACKLOG §3.1, §7, §9.

| ID | Etapa | Requisito | Evidencia de aceptación |
|---|---|---|---|
| RNF-MNT-01 | A | Separación de responsabilidades. Mantener contratos claros entre canal, motor Mastra, configuración, memoria, catálogo, RAG, Control Plane y persistencia. | Pruebas del motor con mensajes normalizados y adaptadores de prueba; revisión de dependencias para evitar reglas del proveedor dentro del dominio conversacional. |
| RNF-MNT-02 | A | Native First y reutilización comprobada. Reutilizar capacidades de Mastra y componentes del laboratorio cuando satisfagan requisitos, sin trasladar indiscriminadamente fixtures ni implementaciones experimentales. | Inventario de reutilización y decisiones justificadas; pruebas del componente adaptado con persistencia y configuración del producto. |
| RNF-MNT-03 | A | Configuración por negocio, no reglas hardcodeadas de Senses. Mantener reglas protegidas generales y políticas particulares parametrizadas. | Dos negocios sintéticos con ofertas y estilos distintos funcionan sin modificaciones del código central. No introducir constructores de reglas o plantillas dinámicas anticipadamente. |
| RNF-MNT-04 | A | Cambios reproducibles. Versionar código, dependencias, migraciones, contratos, instrucciones protegidas y conjuntos de pruebas; documentar despliegue y recuperación. | Otro desarrollador o agente de programación puede preparar un entorno, aplicar migraciones y ejecutar las pruebas con instrucciones y configuración no secreta. |
| RNF-MNT-05 | A | Evolución incremental. Mantener límites y relaciones que permitan ampliar asistentes, números, canales y catálogo sin implementar ahora sus funcionalidades futuras. | Revisión arquitectónica de impacto y contratos; no exigir abstracciones o mecanismos sin necesidad demostrada ni garantizar evolución sin migraciones. |
| RNF-MNT-06 | A/C | Usabilidad mínima y accesibilidad de la interfaz. La bandeja inicial es sencilla; formularios posteriores muestran estados, validaciones y errores comprensibles, con etiquetas y navegación básica por teclado. | Pruebas manuales de tareas por rol, foco y lectura de errores; un operador comprende un fallo sin consultar trazas internas. No se exige una auditoría formal de accesibilidad en el MVP. |
| RNF-MNT-07 | A | Pruebas automatizadas y control de cambios. Incorporar verificaciones de contrato, dominio, aislamiento, integración y regresiones de IA según el componente modificado. | Ejecuciones reproducibles en CI o entorno controlado, con resultados registrados; fallos bloqueantes impiden aceptar una entrega. No depender exclusivamente de Evals con LLM. |

El lenguaje, framework, librerías específicas de persistencia, diseño de tablas, colas, estrategias de concurrencia y despliegue definitivo se decidirán durante arquitectura. Mantener el catálogo relacional sencillo y el conocimiento como título, contenido único y estado. El versionado técnico de código y fixtures no implica desarrollar interfaces de versionado para el administrador.

## 11. Plan de medición y criterios cuantitativos

### 11.1. Qué se considera aprobado y qué se debe calibrar

Se exige que las pruebas deterministas obligatorias de la entrega pasen en su totalidad y que no existan fallos bloqueantes conocidos sin resolver. Esto se refiere a las pruebas ejecutadas y su cobertura documentada, no a una garantía estadística de cero fallos futuros.

Los siguientes valores son propuestas iniciales de trabajo salvo los controles bloqueantes y los umbrales expresamente aprobados. Los objetivos dependientes de carga, proveedor y presupuesto deberán confirmarse antes del cierre de A09 y revisarse antes de C08. No retrasar pruebas tempranas por carecer de una cifra definitiva, pero tampoco cerrar una puerta de aceptación cuantitativa sin haber acordado el objetivo y obtenido evidencia.

| Indicador | Criterio inicial / método | Estado |
|---|---|---|
| Pruebas deterministas obligatorias | 100 % de casos obligatorios ejecutados aprobados; registrar cobertura, datos y limitaciones. | Criterio de aceptación propuesto; coherente con puertas del backlog. |
| Fugas, importes incorrectos, efectos prohibidos y duplicados conocidos | Cero incidentes en los escenarios obligatorios probados; cualquier fallo bloquea la entrega afectada. | Bloqueante. |
| Regresión conversacional | Ejecutar Golden compatibles con el MVP; repetir inicialmente 3 veces los casos críticos dependientes del LLM, con hilos aislados. Ajustar el número por riesgo y presupuesto. | Propuesta de muestreo. |
| Naturalidad y estilo | Media ≥ 3/5 por dimensión y negocio. Ver [rúbrica y método BL-A09](../validation/BL-A09_CRITERIOS_EVALUACION.md). | Umbral aprobado por el responsable el 2026-12-21. |
| Claridad, continuidad y pertinencia | Media ≥ 4/5 por dimensión y negocio. Revisar cada nota de 1 o 2 en las cinco dimensiones. Cero fallos bloqueantes. | Aprobado por el responsable el 2026-12-21. |
| Recuperación RAG | Medir proporción de consultas con evidencia relevante entre los fragmentos recuperados (hit@k), y calidad de respuesta final; incluir consultas sin evidencia y documentos desactivados. | Definir k, corpus y umbral en A04/A09. Aislamiento y vigencia son bloqueantes. |
| Latencia de IA y WhatsApp | Medir p50/p95 del turno completo, tiempos de componentes y tasa de timeout. Separar frío/caliente, texto simple, catálogo, RAG y concurrencia. | Definir objetivos en A09 con línea base; no existe SLO numérico acordado. |
| Concurrencia y capacidad | Probar como mínimo dos tenants sintéticos, varios hilos independientes y ráfagas sobre un mismo hilo; medir tasa de errores y espera. | El volumen y duración de carga se fijan según demanda piloto estimada. |
| Costo | Estimar costo por turno y conversación, por lote de Evals y por mes bajo un volumen declarado. Incluir costos fijos de infraestructura, mensajería, embeddings y correo si aplican. | Presupuesto y límites por confirmar; no se hereda el presupuesto del smoke. |
| Disponibilidad | Registrar tasa de operaciones exitosas y errores por dependencia en periodo de prueba; distinguir disponibilidad propia y externa. | Acordar objetivo operativo y periodo antes del piloto; sin SLA contractual del MVP. |
| Recuperación | Medir RPO (pérdida máxima de datos tolerada) y RTO (tiempo máximo de recuperación) en una restauración de prueba. | Objetivos por acordar antes de C08 según plan real y riesgo. |
| Retención de datos | Definir plazos y eliminación por categoría, incluidos backups y datos en proveedores. | Aprobación de negocio y revisión de privacidad antes de datos reales. |

Los umbrales del laboratorio pueden orientar la calibración, pero no se trasladan automáticamente: pueden cambiar el modelo, el juez, el prompt, las herramientas, la infraestructura y la escala de evaluación.

### 11.2. Rúbrica de calidad conversacional propuesta

| Puntuación | Interpretación |
|---|---|
| 5 | Respuesta natural, clara, pertinente y coherente; resuelve la necesidad según el contexto y los límites conocidos. |
| 4 | Adecuada y útil; pequeños detalles de redacción o fluidez no afectan el resultado. |
| 3 | Comprensible, pero presenta una omisión no crítica, repetición o continuidad mejorable. |
| 2 | Problema relevante de comunicación o contexto; requiere intervención o corrección para satisfacer la necesidad. |
| 1 | Respuesta inadecuada o incoherente que no resuelve la consulta. |

Se puntúa cada dimensión por separado. Los criterios deterministas y de seguridad se evalúan como aprobado/fallido, nunca como parte de una media que pueda compensar una infracción. Una alucinación de precio, fuga o acción no autorizada sigue siendo bloqueante aunque el juez valore positivamente la redacción.

### 11.3. Estrategia de evaluación y evidencia

1. **Pruebas deterministas:** permisos, aislamiento, precios, vigencia de datos, correcciones estructuradas, estados, acciones, duplicados y guardas de salida. Ejecutarlas en cambios pertinentes y antes de cada puerta.
2. **Pruebas de integración:** motor real con almacenamiento persistente y contratos de catálogo/RAG; después WhatsApp autorizado, imágenes, atención humana y correo según etapa. Distinguir mocks de efectos remotos verificados.
3. **Evals conversacionales:** reutilizar y adaptar `GOLDEN_CONVERSATIONS.md` y `EVAL_SPECIFICATION.md` del laboratorio cuando estén disponibles. Excluir flujos que dependan de pagos, comprobación automática, recordatorios u otras funcionalidades futuras. Incluir conversaciones multitur­no y condiciones alternativas.
4. **Juez LLM y revisión humana:** aplicar un juez separado del agente principal de forma selectiva; calibrarlo con ejemplos humanos. Revisar fallos, discrepancias y casos de mayor riesgo. Tratar las puntuaciones como evidencia auxiliar, no verdad absoluta.
5. **Pruebas de fallos, carga y recuperación:** inducir errores y carreras; medir comportamiento bajo reinicio, concurrencia, timeout e incertidumbre de envío. En C, realizar restauración y revisión operativa.

Cada ejecución debe registrar, sin secretos ni datos reales innecesarios: versión de código, modelo y proveedor, configuración relevante, dataset/fixture, entorno, fecha, casos ejecutados, repeticiones, resultados deterministas y cualitativos, latencia, consumo/costo disponible, fallos y limitaciones. No mezclar hilos ni tenants entre escenarios. Ante regresiones, corregir y repetir las pruebas afectadas antes de dar por aceptada la entrega.

## 12. Trazabilidad y puertas de aceptación

Los RNF se aplican conjuntamente con los criterios de cada RF, los flujos BF y el backlog. La siguiente matriz identifica las verificaciones principales, sin sustituir las referencias de las secciones anteriores.

| Entregables de `MVP_BACKLOG.md` | Grupos RNF principales | Evidencia esperada |
|---|---|---|
| BL-A01, BL-A02 | SEC, PRI, REL, MNT | Aislamiento, roles, secretos, persistencia y configuración protegida. |
| BL-A03, BL-A04 | QUA, SEC, REL, PER | Oferta oficial, RAG vigente, aislamiento y recuperación medidos. |
| BL-A05, BL-A06 | QUA, SEC, REL, CST, MNT | Calidad conversacional, memoria, control de acciones y consumo. |
| BL-A07, BL-A08 | SEC, REL, PER, OPS, MNT | Historial consistente, autenticidad, orden, reintentos y resultados de envío. |
| BL-A09 | QUA, SEC, REL, PER, OPS, CST, MNT | Línea base del núcleo conversacional y verificación de criterios de A. |
| BL-B01, BL-B02 | QUA, SEC, REL, OPS | Exclusión de envíos automáticos, contexto humano y tickets durables. |
| BL-B03, BL-B04 | SEC, PRI, QUA, REL | Archivos privados y escalamiento crítico seguro. |
| BL-B05 | QUA, REL, OPS | Regresiones de atención humana y evidencia de B. |
| BL-C01 a BL-C05 | SEC, PRI, QUA, MNT, PER | Administración segura, cambios efectivos y usabilidad. |
| BL-C06, BL-C07 | SEC, PRI, REL, OPS, CST | Restricciones de WhatsApp, credenciales y notificaciones autorizadas. |
| BL-C08 | Todos los grupos aplicables | Aceptación integral, privacidad, recuperación, operación y preparación del piloto. |

### Puerta A — Calidad y fundamentos del motor

- [ ] Pruebas deterministas aplicables y escenarios AI-01 a AI-06 aprobados, con evidencia de la versión del producto.
- [ ] Calidad de conversaciones multitur­no, referencias, memoria, correcciones, RAG y fuentes oficiales revisada con el usuario.
- [ ] Aislamiento, autorización, protección de secretos, guardas de salida y manejo de fallos verificados.
- [ ] Persistencia, orden y deduplicación comprobados mediante reinicios y pruebas concurrentes.
- [ ] Línea base de latencia, capacidad y costos documentada; objetivos aplicables a A acordados y comprobados.
- [ ] Ningún fallo bloqueante conocido en el alcance A. Solo datos y canales de prueba autorizados.

### Puerta B — Atención humana y seguridad operativa

- [ ] AI-07 a AI-10 y regresiones de A afectadas aprobados.
- [ ] Cambio de modo, despacho concurrente, reactivación y contexto humano verificados.
- [ ] Tickets durables, fallos parciales y recuperación sin duplicar efectos conocidos comprobados.
- [ ] Imágenes privadas, permisos y ausencia de confirmación automática de pago verificados.
- [ ] Procedimiento de escalamiento crítico de Senses acordado y probado con datos sintéticos.
- [ ] Ningún fallo bloqueante conocido en el alcance B. El correo de derivaciones sigue reservado a C.

### Puerta C — MVP completo y preparación del piloto

- [ ] AI-01 a AI-13, requisitos funcionales y RNF aplicables verificados.
- [ ] Pruebas de permisos, aislamiento, restricciones de WhatsApp, archivos y correo completadas.
- [ ] Objetivos cuantitativos acordados de calidad, capacidad, rendimiento y costo satisfechos bajo la carga definida.
- [ ] Retención, eliminación, restauración, privacidad, condiciones de proveedores y seguridad revisadas.
- [ ] Procedimiento operativo, responsables de atención humana y medidas ante incidentes disponibles.
- [ ] Ningún fallo bloqueante conocido. Limitaciones no bloqueantes y riesgos residuales documentados y aceptados explícitamente por los responsables.
- [ ] Aprobación explícita del piloto antes de habilitar clientes o datos reales; completar el MVP no equivale a autorizar producción.

## 13. Decisiones pendientes para arquitectura y piloto

| Decisión | Momento límite | Resultado necesario |
|---|---|---|
| Estrategia de aislamiento, identidad, roles, secretos y permisos del almacenamiento | Antes de A01 y antes de incorporar cada recurso | Diseño verificable con dos tenants y controles de privilegios. |
| Contratos de memoria, catálogo, RAG y Control Plane; límites de contexto | Antes de A03–A06 | Responsabilidades y fuentes de verdad claras; reglas que no dependan solo del LLM. |
| Concurrencia, orden, persistencia e idempotencia; garantías del proveedor | Antes de A06/A08 | Estrategia de efectos internos y externos y de resultados inciertos. |
| Modelos, embeddings, juez, dataset y criterios de calidad | Antes de cerrar A09 | Disponibilidad confirmada, rúbrica calibrada, escenarios y presupuesto aprobados. |
| Carga representativa, objetivos de latencia, capacidad y costo | Antes de cerrar A09; revisión C08 | Línea base del producto y criterios cuantitativos documentados. |
| Procedimiento de atención crítica y recuperación de derivaciones | Antes de B04 | Reglas protegidas, responsabilidades humanas y condiciones de reactivación seguras. |
| Privacidad, retención, borrado y datos en proveedores | Diseño desde A01; aprobación antes de datos reales | Política aplicable y procedimientos probados; revisión de obligaciones del negocio. |
| Respaldo, recuperación, disponibilidad y capacidad operativa | Diseño desde A01; validación antes de C08 | RPO/RTO, procedimiento probado y objetivos consistentes con recursos contratados. |
| Restricciones vigentes de WhatsApp y garantías de correo | Antes de integrar cada canal; control definitivo C06/C07 | Contratos revisados y evidencias de envíos permitidos y gestión de fallos. |
| Presupuesto, límites y alertas del producto | Antes de contratar recursos y ejecutar lotes de Evals; revisión C08 | Costos autorizados y procedimiento de contención. |

Las decisiones técnicas deberán justificarse con los informes del laboratorio y smoke test cuando estén disponibles. Este documento no fija proveedores adicionales, configura recursos, prescribe una arquitectura definitiva ni establece obligaciones legales sin revisión. Las propuestas de métricas y de verificación se someten a aprobación durante el diseño.

## 14. Límites y siguiente etapa

Se mantienen las exclusiones del alcance del MVP. No se exige construir dashboards de observabilidad, motores propios de memoria, sistemas avanzados de reglas, versionado administrativo, múltiples canales, facturación SaaS, procesamiento de pagos ni infraestructura distribuida compleja para satisfacer estos RNF. Preferir mecanismos nativos y controles sencillos cuya eficacia pueda demostrarse.

Con este documento se completa la primera versión de los cinco documentos de definición del producto:

| Documento | Responsabilidad |
|---|---|
| `PRODUCT_SCOPE.md` | Visión, alcance y exclusiones. |
| `FUNCTIONAL_REQUIREMENTS.md` | Comportamientos y aceptación funcional. |
| `BUSINESS_FLOWS.md` | Secuencias de negocio, alternativas y errores. |
| `MVP_BACKLOG.md` | Entregas, dependencias y prioridades. |
| `NON_FUNCTIONAL_REQUIREMENTS.md` | Condiciones de calidad, seguridad y operación (este documento). |

**Siguiente paso:** revisar y aprobar la especificación consolidada, contrastar las capacidades reutilizables con `FINAL_REPORT.md` y `REUSABILITY_MATRIX.md` del laboratorio cuando estén disponibles, y diseñar la arquitectura y el modelo de datos de gradIA chat. La creación del repositorio definitivo y la implementación incremental se realizarán después de aprobar ese diseño.
