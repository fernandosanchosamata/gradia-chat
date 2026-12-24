import { useEffect, useState } from 'react';
import {
  ApiError,
  archiveConversation,
  fetchConversationHistory,
  fetchConversationTraces,
  fetchConversations,
} from '../../api/client';
import type {
  ConversationMessage,
  ConversationSummary,
  ConversationHistoryResponse,
  TurnTrace,
} from '../../api/types';

const ORIGIN_LABEL: Record<ConversationMessage['origin'], string> = {
  customer: 'Cliente',
  assistant: 'Asistente',
  operator: 'Operador',
  system: 'Sistema',
};

const DELIVERY_LABEL: Record<ConversationMessage['deliveryStatus'], string> = {
  received: 'Recibido',
  pending: 'Pendiente de envío (no confirmado)',
  sending: 'Enviando (sin confirmación)',
  accepted: 'Aceptado por el canal',
  failed: 'Envío fallido',
  uncertain: 'Resultado incierto',
  cancelled: 'Cancelado',
};

function initialConversationId(): string | null {
  const value = new URLSearchParams(window.location.search).get('conversation');
  return value && value.trim().length > 0 ? value : null;
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'No se pudo cargar la información.';
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' });
}

function contactLabel(conversation: ConversationSummary): string {
  const displayName = conversation.contact.displayName?.trim();
  if (displayName) return displayName;
  if (conversation.contact.phoneE164) return conversation.contact.phoneE164;
  return conversation.contact.externalContactKey;
}

interface InboxProps {
  accessToken: string;
  canArchive?: boolean;
}

export function Inbox({ accessToken, canArchive = false }: InboxProps) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId);

  const [history, setHistory] = useState<ConversationHistoryResponse | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [traces, setTraces] = useState<TurnTrace[] | null>(null);
  const [tracesError, setTracesError] = useState<string | null>(null);
  const [loadingTraces, setLoadingTraces] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  async function loadConversations(cursor: string | null): Promise<void> {
    setLoadingList(true);
    setListError(null);
    try {
      const result = await fetchConversations(accessToken, cursor ?? undefined);
      setConversations((current) =>
        cursor ? [...current, ...result.conversations] : result.conversations,
      );
      setNextCursor(result.nextCursor);
    } catch (error) {
      setListError(errorMessage(error));
    } finally {
      setLoadingList(false);
    }
  }

  useEffect(() => {
    void loadConversations(null);
  }, [accessToken]);

  useEffect(() => {
    if (!selectedId) {
      setHistory(null);
      setHistoryError(null);
      return;
    }
    let cancelled = false;
    setLoadingHistory(true);
    setHistoryError(null);
    void fetchConversationHistory(accessToken, selectedId)
      .then((result) => {
        if (!cancelled) setHistory(result);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setHistory(null);
          setHistoryError(errorMessage(error));
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken, selectedId]);

  function selectConversation(conversationId: string): void {
    setSelectedId(conversationId);
    const url = new URL(window.location.href);
    url.searchParams.set('conversation', conversationId);
    window.history.replaceState({}, '', url);
  }

  async function loadTraces(): Promise<void> {
    if (!selectedId) return;
    setLoadingTraces(true);
    setTracesError(null);
    try {
      setTraces(await fetchConversationTraces(accessToken, selectedId));
    } catch (error) {
      setTraces(null);
      setTracesError(errorMessage(error));
    } finally {
      setLoadingTraces(false);
    }
  }

  async function handleArchive(): Promise<void> {
    if (!selectedId || archiving) return;
    setArchiving(true);
    setArchiveError(null);
    try {
      const archived = await archiveConversation(accessToken, selectedId);
      setConversations((current) =>
        current.map((item) => (item.id === archived.id ? archived : item)),
      );
      setHistory((current) =>
        current && current.conversation.id === archived.id
          ? { ...current, conversation: archived }
          : current,
      );
    } catch (error) {
      setArchiveError(errorMessage(error));
    } finally {
      setArchiving(false);
    }
  }

  async function loadOlderMessages(): Promise<void> {
    if (!selectedId || !history?.nextBeforeSeq || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const older = await fetchConversationHistory(
        accessToken,
        selectedId,
        history.nextBeforeSeq,
      );
      setHistory((current) =>
        current && current.conversation.id === older.conversation.id
          ? {
              ...current,
              conversation: older.conversation,
              messages: [...older.messages, ...current.messages],
              hasMore: older.hasMore,
              nextBeforeSeq: older.nextBeforeSeq,
            }
          : current,
      );
    } catch (error) {
      setHistoryError(errorMessage(error));
    } finally {
      setLoadingOlder(false);
    }
  }

  return (
    <section className="inbox" aria-label="Bandeja de conversaciones">
      <h2>Conversaciones de prueba</h2>
      <p className="muted">
        Historial del canal. Las respuestas pendientes o fallidas no se muestran como envíos
        confirmados.
      </p>

      {listError ? (
        <p className="error" role="alert">
          {listError}
        </p>
      ) : null}

      <div className="inbox-grid">
        <div>
          {loadingList && conversations.length === 0 ? (
            <p className="muted">Cargando conversaciones…</p>
          ) : null}
          {!loadingList && conversations.length === 0 && !listError ? (
            <p className="muted">No hay conversaciones para mostrar.</p>
          ) : null}
          {conversations.length > 0 ? (
            <ul className="conversation-list">
              {conversations.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    className={`conversation-item${
                      selectedId === conversation.id ? ' selected' : ''
                    }`}
                    aria-pressed={selectedId === conversation.id}
                    onClick={() => selectConversation(conversation.id)}
                  >
                    <span className="conversation-contact">
                      {contactLabel(conversation)}
                      {conversation.archivedAt ? ' · Archivada' : ''}
                    </span>
                    <span className="conversation-time">
                      {formatDate(conversation.lastActivityAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {nextCursor ? (
            <button
              type="button"
              disabled={loadingList}
              onClick={() => void loadConversations(nextCursor)}
            >
              {loadingList ? 'Cargando…' : 'Cargar más conversaciones'}
            </button>
          ) : null}
        </div>

        <div className="conversation-panel">
          {!selectedId ? (
            <p className="muted">Selecciona una conversación para revisar su historial.</p>
          ) : null}
          {selectedId && loadingHistory ? <p className="muted">Cargando historial…</p> : null}
          {historyError ? (
            <p className="error" role="alert">
              {historyError}
            </p>
          ) : null}
          {selectedId && !loadingHistory && history ? (
            <>
              <h3>
                {contactLabel(history.conversation)}
                {history.conversation.archivedAt ? ' (Archivada)' : ''}
              </h3>
              {canArchive && !history.conversation.archivedAt ? (
                <button type="button" disabled={archiving} onClick={() => void handleArchive()}>
                  {archiving ? 'Archivando…' : 'Archivar conversación'}
                </button>
              ) : null}
              {archiveError ? (
                <p className="error" role="alert">
                  {archiveError}
                </p>
              ) : null}
              {history.hasMore && history.nextBeforeSeq ? (
                <button
                  type="button"
                  disabled={loadingOlder}
                  onClick={() => void loadOlderMessages()}
                >
                  {loadingOlder ? 'Cargando…' : 'Cargar mensajes anteriores'}
                </button>
              ) : null}
              <ol className="message-list">
                {history.messages.map((message) => (
                  <li
                    key={message.id}
                    className={`message message-${message.direction} status-${message.deliveryStatus}`}
                  >
                    <div className="message-meta">
                      <strong>{ORIGIN_LABEL[message.origin]}</strong>
                      <span className="message-status">{DELIVERY_LABEL[message.deliveryStatus]}</span>
                      <time dateTime={message.createdAt}>{formatDate(message.createdAt)}</time>
                    </div>
                    <p className="message-body">{message.body}</p>
                  </li>
                ))}
              </ol>
              <div className="trace-panel">
                <button type="button" disabled={loadingTraces} onClick={() => void loadTraces()}>
                  {loadingTraces ? 'Cargando trazas…' : 'Ver trazabilidad'}
                </button>
                {tracesError ? (
                  <p className="error" role="alert">
                    {tracesError}
                  </p>
                ) : null}
                {traces ? (
                  <div>
                    <h4>Trazabilidad por turno</h4>
                    {traces.length === 0 ? <p className="muted">Sin trazas registradas.</p> : null}
                    <ol className="trace-list">
                      {traces.map((trace) => (
                        <li key={trace.id} className="trace-item">
                          <div className="message-meta">
                            <strong>{formatDate(trace.createdAt)}</strong>
                            <span>Modelos: {trace.data.models ? `${trace.data.models.semanticModel} / ${trace.data.models.commercialModel}` : 'no registrados'}</span>
                            <span>Entrega: {trace.deliveryStatus ?? 'sin respuesta'}</span>
                          </div>
                          <p><strong>Entrante:</strong> {trace.data.inbound.text}</p>
                          <p>
                            <strong>Semántica:</strong> {trace.data.semantic.status}
                            {trace.data.semantic.result
                              ? ` · intents: ${trace.data.semantic.result.intents.join(', ')} · catálogo: ${trace.data.semantic.result.catalogQuery ?? '—'} · conocimiento: ${trace.data.semantic.result.knowledgeQuery ?? '—'}`
                              : ''}
                            {trace.data.semantic.durationMs !== undefined
                              ? ` · ${trace.data.semantic.durationMs} ms · tokens ${trace.data.semantic.inputTokens ?? '—'}/${trace.data.semantic.outputTokens ?? '—'}`
                              : ''}
                          </p>
                          <p>
                            <strong>Catálogo:</strong>{' '}
                            {trace.data.catalog
                              ? `${trace.data.catalog.status} · ${trace.data.catalog.offers.map((offer) => `${offer.name} (${offer.currency} ${offer.price ?? 'sin precio'})`).join('; ') || 'sin ofertas'}`
                              : 'no consultado'}
                          </p>
                          <p>
                            <strong>Conocimiento:</strong>{' '}
                            {trace.data.knowledge
                              ? `${trace.data.knowledge.status} · ${trace.data.knowledge.hits.map((hit) => `${hit.title} [${hit.score.toFixed(3)}]`).join('; ') || 'sin hits'}`
                              : 'no consultado'}
                          </p>
                          <p>
                            <strong>Acciones:</strong>{' '}
                            {trace.data.actions.map((action) => `${action.actionType}:${action.status}`).join(', ') || 'ninguna'}
                            {' · '}<strong>Tools:</strong> {trace.data.tools.join(', ') || 'ninguna'}
                          </p>
                          <p>
                            <strong>Comercial:</strong>{' '}
                            {trace.data.commercial
                              ? `${trace.data.commercial.mode ?? ''} ${trace.data.commercial.outcome ?? ''} · ${trace.data.commercial.durationMs ?? '—'} ms · tokens ${trace.data.commercial.inputTokens ?? '—'}/${trace.data.commercial.outputTokens ?? '—'}`
                              : 'no ejecutado'}
                          </p>
                          <p><strong>Respuesta:</strong> {trace.data.response ?? '—'}</p>
                          {trace.data.error ? <p className="error"><strong>Error:</strong> {trace.data.error}</p> : null}
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
