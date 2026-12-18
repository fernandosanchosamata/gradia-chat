-- Corrección de grants de M04: el servicio genera el UUID de conversación para
-- derivar server-side mastra_thread_id y mastra_resource_id antes del INSERT.

grant insert (id) on app.conversations to gradia_runtime;
