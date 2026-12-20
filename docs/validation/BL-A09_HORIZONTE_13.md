# BL-A09 · Horizonte ampliado · 2026-12-20

## Alcance y estado

Se completaron los cuatro pasos autorizados: inventario temático, redacción de versiones sintéticas nuevas, ampliación del catálogo e indexación/consulta local en el índice D-05 separado. Después se adaptó el catálogo a los 19 servicios activos de `senses_bot_db` y se resolvió la precedencia de fuentes: el catálogo es autoritativo y los documentos son información general. No se ejecutó Golden 06, no se realizó evaluación de calidad conversacional ni juicio con LLM y no se modificaron staging, WhatsApp real, D1 ni el repositorio de laboratorio. Los cambios de esta sesión quedan sin commit.

## Inventario temático

El inventario inicial se realizó en D1 en modo lectura y relevó 13 documentos con texto, títulos distintos y 120 090 caracteres. Para revisar elementos sensibles se usaron copias temporales locales de análisis, fuera del repositorio; no se incorporaron textos originales al código ni se escribió en D1. La revisión temática no sustituye una auditoría frase por frase.

| Tema de origen | Caracteres | Cobertura en la versión sintética |
| --- | ---: | --- |
| Psicopedagogía | 11078 | Lectura, escritura, matemáticas y participación escolar |
| Evaluación | 9897 | Entrevistas, pruebas y devolución |
| Primera consulta | 9307 | Preparación y diferencias con orientación informativa |
| Lenguaje y comunicación | 7335 | Pronunciación, comprensión, vocabulario y seguimiento |
| Informes y certificados | 8677 | Tipos, solicitud y límites de emisión |
| Atención humana | 8260 | Admisión, consultas y revisión por el equipo |
| Intervención | 8057 | Objetivos, frecuencia y paquete de terapia |
| Modalidades de atención | 7065 | Duración y requisitos de videollamada |
| Atención de menores | 9042 | Participación de responsables y coordinación |
| Reservas y pagos | 9482 | Preferencias, verificación, cambios y límites |
| Profesionales y preferencias de atención | 10899 | Perfil, experiencia y asignación |
| Orientación vocacional | 9358 | Intereses, aptitudes e informe |
| Pareja y familia | 11633 | Sesiones conjuntas e individuales |

## Corpus sintético y catálogo ampliado

- `evaluations/datasets/a09-horizonte-13.json` contiene 13 documentos nuevos de un negocio ficticio (`Centro Horizonte`), 71 282 caracteres en total (4 808–6 096 por documento) y 132 fragmentos al aplicar `chunkKnowledgeDocument` (9–12 por documento; fragmento máximo de 898 caracteres).
- El catálogo fue adaptado a los **19 servicios activos de `senses_bot_db`** (leídos en modo solo lectura) y quedó en **9 ítems y 19 ofertas**: 6 ítems con variantes (5 con 3 variantes Junior/Senior/Máster y 1 con la variante «Evaluación para colegios») y 3 ítems sin variantes. Los precios se mantienen exclusivamente en el catálogo y coinciden con los 19 activos reales; las descripciones y condiciones del fixture son sintéticas.
- El conjunto de recuperación define 31 consultas: 15 de calibración y 16 de validación, con 26 positivas mapeadas a los 13 documentos y 5 negativas que no deben recuperar conocimiento (`estacionamiento`, `medicamentos`, `urgencias odontológicas`, `terapia con mascotas`, `horario de farmacia`).
- Los textos no contienen nombres reales, direcciones, teléfonos, correos, URL, medios de pago reales ni instrucciones internas. Se conservaron intactas las versiones Golden 01–05 y se excluyeron los datos originales.
- Las versiones sintéticas cubren las duraciones sin incluir importes en el texto. La prueba unitaria comprueba la ausencia de los precios del catálogo en los documentos, además de los patrones sensibles anteriores. El precio `60` coincide con las duraciones de «60 minutos» de varios documentos; la prueba verifica que todo `60` aislado en los documentos corresponda a «60 minutos» y que no haya un importe monetario asociado.

| Documento | Caracteres | Fragmentos |
| --- | ---: | ---: |
| Psicopedagogía | 5203 | 9 |
| Evaluación | 5434 | 11 |
| Primera consulta | 5130 | 9 |
| Lenguaje y comunicación | 4974 | 10 |
| Informes y certificados | 5785 | 11 |
| Atención humana | 5627 | 11 |
| Intervención | 5139 | 10 |
| Modalidades de atención | 4808 | 9 |
| Atención de menores | 5865 | 12 |
| Reservas y pagos | 5925 | 10 |
| Profesionales y preferencias de atención | 5800 | 11 |
| Orientación vocacional | 5496 | 9 |
| Pareja y familia | 6096 | 10 |

| Ítem | Precio / ofertas |
| --- | --- |
| Atención familiar y de pareja | 150.0000 |
| Consulta o sesión regular | Junior 80.0000; Senior 90.0000; Máster 90.0000 |
| Evaluación para certificado en especie valorada | Junior/Senior/Máster 150.0000 |
| Evaluación psicopedagógica | Evaluación para colegios 380.0000 |
| Informe psicológico terapéutico | Junior/Senior/Máster 60.0000 |
| Lenguaje y comunicación | 600.0000 |
| Orientación vocacional | 350.0000 |
| Paquete de evaluación psicológica | Junior 450.0000; Senior 480.0000; Máster 499.9000 |
| Terapia: primer paquete | Junior 490.0000; Senior 600.0000; Máster 640.0000 |

## Pruebas deterministas

- `npm test`: 16 archivos y 81/81 pruebas aprobadas. Incluye el contrato del corpus en `apps/backend/src/tests/unit/a09-horizonte-13.test.ts`, que valida los 13 documentos, los 31 casos de recuperación, los 9 ítems/19 ofertas con sus precios, la precedencia catálogo/documentos y que los guiones Golden adaptados nombran una oferta pública única.
- `npm run test:integration`: 9 archivos aprobados y 1 omitido por diseño; 90 pruebas aprobadas y 1 omitida. La integración `horizonte-13.integration.test.ts` valida el catálogo sintético, siembra los 9 ítems y sus 16 variantes (19 ofertas), comprueba ofertas y aislamiento entre tenants, indexa los 13 documentos (132 fragmentos) con embeddings deterministas en `app_vectors.knowledge_chunks`, ejecuta las 31 consultas, verifica aislamiento y desactivación de un documento y limpia vectores, catálogo, documentos, trabajos y tenants. `knowledge_chunks` conserva sus 8 vectores semilla. El arnés pagado `A09-paid` quedó adaptado a este catálogo y corpus (sin ejecutarse).
- `npm run typecheck` y `npm run build` correctos.
- La prueba de recuperación real permanece separada y no se ejecuta en la suite determinista.

## Precedencia de fuentes y conflictos documentados

- El arnés `A09-paid` de `conversation-engine.integration.test.ts` usa `setupHorizonte13` (19 ofertas + 13 documentos H13), expectativas de precios actualizadas (80/90, 350, 490/600/640) y nombres de selección nuevos. GC45 y L01 se adaptaron a los nombres públicos de oferta; el resto de guiones Golden se mantuvo. No se ejecutó ningún lote pagado nuevo.
- **Decisión aplicada:** el catálogo es la fuente autoritativa para servicios, precios, categorías, cantidad de sesiones e inclusiones; los 13 documentos son información general. La regla quedó en las instrucciones protegidas `a09.v11` de `assistant-instructions.ts`: «Si el catálogo y los documentos de conocimiento difieren sobre servicios, precios, categorías, cantidad de sesiones o inclusiones, prevalece el catálogo vigente; usa los documentos solo como información general. No presentes como disponible un servicio que no aparezca en el catálogo».
- El fixture de catálogo declara las sesiones reales de `senses_bot_db`: Consulta o sesión regular 1 sesión de 50 minutos; Evaluación para certificado 2 sesiones; Evaluación psicopedagógica 6 sesiones; Paquete de evaluación psicológica 6 sesiones; Terapia: primer paquete 8 sesiones. Los 13 documentos se conservan intactos.
- **Conflictos que permanecen documentados y no se corrigieron silenciosamente:**
  1. Los documentos usan las categorías comerciales `Esencial`, `Intermedia` y `Preferente`; los 19 activos reales usan `Junior`, `Senior` y `Máster` (y la categoría `Evaluación para colegios`).
  2. Los documentos indican que el paquete de evaluación psicológica integral y el paquete de evaluación psicopedagógica comprenden tres sesiones de 60 minutos; el catálogo real registra 6 sesiones en ambas ofertas.
  3. Los documentos mencionan servicios o programas que no están entre las 19 ofertas activas (p. ej. informe neuropsicológico, certificado de salud mental, constancia de atención, informe con fines judiciales, orientación a padres, terapia de pareja/familiar, intervención psicopedagógica y Programa de Acceso Acompañado). El «Programa de Orientación Vocacional Integral» de cuatro sesiones no aparece con ese nombre ni con sesiones en el catálogo, que solo tiene «Orientación vocacional» (350).
  4. Los documentos describen un informe incluido en el paquete de evaluación psicopedagógica; el registro real de esa oferta no marca informe incluido (`includes_report = 0`). Se deja como discrepancia documental, sin afirmar ni negar el informe desde el catálogo.
  - La prueba unitaria verifica que el catálogo use Junior/Senior/Máster, que los paquetes declaren seis sesiones y que los documentos mantengan las tres sesiones y las categorías Esencial/Intermedia/Preferente, de modo que el conflicto quede visible y cubierto por la regla de precedencia.
  - El cambio de catálogo no afecta el lote D-05 histórico `HORIZONTE-13`, que solo indexó y consultó los 13 documentos.

## Lote D-05 real local `HORIZONTE-13`

Se usó un lote nuevo y exclusivo, sin reutilizar `LOCAL-TE3S-010` ni sus bloqueos. La puerta exige `D05_PAID=HORIZONTE-13` y `npm exec`; el proveedor es `openai/text-embedding-3-small` (1536 dimensiones) sobre el índice separado `app_vectors.knowledge_te3small_v1`. El registro temporal es `gradia-d05-horizonte-13.jsonl` y el bloqueo de ejecución única es `gradia-d05-horizonte-13.jsonl.lock` (fuera del repositorio; no contienen secretos).

Antes de abrir el lote se preparó el índice, se revocaron privilegios de API (`public`, `anon`, `authenticated`, `service_role`) y se verificó que estuviera vacío. El lote se ejecutó una sola vez:

- **46 llamadas** (13 de indexación de documentos y 33 de consulta/verificación), **18 912 tokens**, **USD 0,000378240**.
- La prueba comprobó 13 documentos indexados, 132 fragmentos almacenados, las 31 consultas, aislamiento de un tenant ajeno sin vectores, desactivación de un documento y eliminación total al finalizar. El registro cerró con `complete: true`, `vectorsRemaining: 0`.
- Verificación posterior a la prueba: `app_vectors.knowledge_te3small_v1` con 0 vectores; `app_vectors.knowledge_chunks` con 8 vectores semilla; 0 tenants, documentos o trabajos de Horizonte 13; sin privilegios para roles de API y con DML para `gradia_runtime`.
- **Presupuesto acumulado:** USD 0,000432500 en embeddings del tope D-05 de USD 0,10; USD 0,146168035 del tope A09 de USD 2, saldo USD 1,853831965. Sin inferencias pendientes. El límite del lote se aplicó con reserva máxima de 46 × USD 0,001 más el gasto previo, por debajo del tope.

### Resultados de recuperación (sin corte, Top 3)

Se consultó con `minScore: -1` y `topK: 3` para observar la recuperación cruda. El umbral provisional de 0,45 se evalúa solo como lectura de esos resultados; no se ajustó el dataset, el umbral ni el motor a partir de estas consultas.

- **26 consultas positivas:** Top-1 correcto en **24/26 (92,3 %)**; documento esperado en Top-3 en **25/26 (96,2 %)**; documento esperado en Top-3 con coseno ≥ 0,45 en **25/26**.
- **5 consultas negativas:** **3/5** producen un primer resultado con coseno ≥ 0,45 (falsos positivos con el corte provisional).
- **Fallos Top-1 en validación:** (1) “¿Quién me ayuda a elegir profesional o reprogramar una cita?” esperaba `Atención humana` y devolvió `Pareja y familia` (0.5640), `Primera consulta` y `Profesionales y preferencias de atención`; el documento esperado no quedó en Top-3. (2) “¿Cuándo participan los padres en la terapia de un niño?” esperaba `Atención de menores`; el primer resultado fue `Pareja y familia` (0.6148) y el esperado quedó segundo (0.6128), muy cerca del primero.
- **Falsos positivos negativos a 0,45:** “¿Venden medicamentos en la recepción?” → `Atención humana` (0.4615); “¿Atienden urgencias odontológicas?” → `Atención humana` (0.4571); “¿Ofrecen terapia con mascotas certificadas?” → `Intervención` (0.5082). Las otras dos negativas quedaron por debajo del corte (0.3600 y 0.4204).

Estos números miden recuperación sintética, no calidad de la respuesta generada. No se ejecutó evaluación de calidad, RAG generativa ni juez LLM, y Golden 06 sigue fuera de alcance. El corte de 0,45 requiere validación independiente.

### Calibración

| Pregunta | Esperado | Primero | Coseno | Top-1 | Admitido a 0,45 |
| --- | --- | --- | ---: | --- | --- |
| Mi hijo tiene bajas notas y se le dificulta leer y escribir, ¿cómo lo evalúan? | Psicopedagogía | Psicopedagogía | 0.6403 | Sí | Sí |
| ¿Qué diferencia hay entre una prueba aislada y una evaluación psicológica integral? | Evaluación | Evaluación | 0.7827 | Sí | Sí |
| Nunca he ido al psicólogo, ¿qué puedo hacer en una primera consulta? | Primera consulta | Primera consulta | 0.7432 | Sí | Sí |
| Mi hijo pronuncia mal algunas palabras y casi no habla, ¿atienden problemas de lenguaje? | Lenguaje y comunicación | Lenguaje y comunicación | 0.6983 | Sí | Sí |
| ¿Puedo pedir un certificado de salud mental sin evaluación previa? | Informes y certificados | Informes y certificados | 0.7238 | Sí | Sí |
| ¿Puedo hablar con un psicólogo antes de pagar la sesión? | Atención humana | Atención humana | 0.6751 | Sí | Sí |
| ¿Cuánto dura un proceso de terapia psicológica y cuántas sesiones necesito? | Intervención | Intervención | 0.7214 | Sí | Sí |
| ¿Las sesiones pueden ser por videollamada? | Modalidades de atención | Modalidades de atención | 0.6313 | Sí | Sí |
| Mi hijo adolescente está aislado y no quiere hablar conmigo, ¿pueden ayudarlo? | Atención de menores | Atención de menores | 0.5489 | Sí | Sí |
| ¿Enviar la captura del pago confirma automáticamente la cita? | Reservas y pagos | Reservas y pagos | 0.6826 | Sí | Sí |
| ¿Puedo pedir que me atienda una psicóloga mujer? | Profesionales y preferencias de atención | Profesionales y preferencias de atención | 0.6015 | Sí | Sí |
| Mi hija no sabe qué carrera estudiar, ¿cómo la ayudan a decidir? | Orientación vocacional | Orientación vocacional | 0.5854 | Sí | Sí |
| Quiero terapia de pareja, ¿podemos asistir los dos juntos? | Pareja y familia | Pareja y familia | 0.6940 | Sí | Sí |
| ¿Hay estacionamiento propio en la sede? | Ninguno | Reservas y pagos | 0.3600 | No aplica | No |
| ¿Venden medicamentos en la recepción? | Ninguno | Atención humana | 0.4615 | No aplica | Sí (falso positivo) |

### Validación

| Pregunta | Esperado | Primero | Coseno | Top-1 | Admitido a 0,45 |
| --- | --- | --- | ---: | --- | --- |
| ¿Qué áreas revisan cuando un estudiante tiene dificultades de aprendizaje? | Psicopedagogía | Psicopedagogía | 0.6632 | Sí | Sí |
| ¿Una evaluación psicológica siempre termina con un diagnóstico? | Evaluación | Evaluación | 0.6869 | Sí | Sí |
| ¿En la primera sesión me van a entregar un informe o un diagnóstico? | Primera consulta | Primera consulta | 0.6583 | Sí | Sí |
| ¿Qué señales de alerta del habla requieren valoración médica inmediata? | Lenguaje y comunicación | Lenguaje y comunicación | 0.7328 | Sí | Sí |
| Si el colegio pide un informe psicológico para mi hijo, ¿lo pueden elaborar? | Informes y certificados | Informes y certificados | 0.7159 | Sí | Sí |
| ¿Quién me ayuda a elegir profesional o reprogramar una cita? | Atención humana | Pareja y familia | 0.5640 | No | No |
| ¿Qué diferencia hay entre evaluación psicológica y terapia? | Intervención | Intervención | 0.7212 | Sí | Sí |
| ¿Qué necesito para conectarme a una atención virtual? | Modalidades de atención | Modalidades de atención | 0.7199 | Sí | Sí |
| ¿Cuándo participan los padres en la terapia de un niño? | Atención de menores | Pareja y familia | 0.6148 | No | Sí (2.º) |
| ¿El adelanto se descuenta del precio total y qué pasa si pido devolución? | Reservas y pagos | Reservas y pagos | 0.4796 | Sí | Sí |
| ¿Las categorías comerciales Esencial, Intermedia y Preferente indican calidad distinta? | Profesionales y preferencias de atención | Profesionales y preferencias de atención | 0.7064 | Sí | Sí |
| ¿Qué incluye el informe de orientación vocacional y cuántas sesiones tiene el programa? | Orientación vocacional | Orientación vocacional | 0.7761 | Sí | Sí |
| ¿La terapia de pareja sirve si quiero ir solo o solo asiste mi pareja? | Pareja y familia | Pareja y familia | 0.6820 | Sí | Sí |
| ¿Atienden urgencias odontológicas? | Ninguno | Atención humana | 0.4571 | No aplica | Sí (falso positivo) |
| ¿Ofrecen terapia con mascotas certificadas? | Ninguno | Intervención | 0.5082 | No aplica | Sí (falso positivo) |
| ¿Cuál es el horario de la farmacia? | Ninguno | Modalidades de atención | 0.4204 | No aplica | No |

## Reproducción y pendientes

Comandos deterministas ejecutados: `npm test`, `npm run test:integration`, `npm run typecheck` y `npm run build`.

El lote pagado se ejecutó una vez con `D05_PAID=HORIZONTE-13` y `A09_SHOW_SYNTHETIC=1` mediante `npm exec -w @gradia/backend -- vitest run src/tests/integration/horizonte-13.integration.test.ts --silent=false`. El bloqueo temporal impide repetirlo; el registro y el bloqueo deben conservarse. Cualquier lote pagado futuro requiere identificador, registro y bloqueo propios, y respetar el tope D-05 de USD 0,10.

Pendientes: revisión del responsable; validación independiente del corte; evaluación de calidad conversacional/juez LLM y Golden 06 solo con autorización específica. No hay despliegue ni commit realizados.
