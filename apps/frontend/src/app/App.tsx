import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  fetchAssistant,
  fetchConnection,
  fetchPlatformTenants,
  fetchSession,
  fetchTenant,
  updateAssistantActivation,
} from '../api/client';
import { supabase } from '../api/supabase';
import type {
  AssistantProfile,
  ConnectionProfile,
  PlatformTenantSummary,
  SessionProfile,
  TenantProfile,
} from '../api/types';
import { LoginForm } from '../features/auth/LoginForm';
import { Inbox } from '../features/inbox/Inbox';

type LoadState =
  | { phase: 'loading' }
  | { phase: 'signed_out' }
  | { phase: 'error'; message: string }
  | {
      phase: 'ready';
      accessToken: string;
      session: SessionProfile;
      tenant: TenantProfile | null;
      assistant: AssistantProfile | null;
      connection: ConnectionProfile | null;
      platformTenants: PlatformTenantSummary[];
    };

function roleLabel(role: SessionProfile['role']): string {
  if (role === 'admin') return 'Administrador del negocio';
  if (role === 'operator') return 'Operador';
  return 'Superadministrador';
}

export function App() {
  const [state, setState] = useState<LoadState>({ phase: 'loading' });
  const [activationBusy, setActivationBusy] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);

  async function handleActivationToggle(accessToken: string, enabled: boolean): Promise<void> {
    setActivationBusy(true);
    setActivationError(null);
    try {
      const assistant = await updateAssistantActivation(accessToken, enabled);
      setState((current) => (current.phase === 'ready' ? { ...current, assistant } : current));
    } catch (error) {
      setActivationError(error instanceof ApiError ? error.message : 'No se pudo cambiar la activación.');
    } finally {
      setActivationBusy(false);
    }
  }

  const loadAuthorizedView = useCallback(async () => {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      setState({ phase: 'error', message: 'No se pudo recuperar la sesión.' });
      return;
    }
    const accessToken = data.session?.access_token;
    if (!accessToken) {
      setState({ phase: 'signed_out' });
      return;
    }

    setState({ phase: 'loading' });
    try {
      const session = await fetchSession(accessToken);

      if (session.kind === 'platform_admin') {
        const platformTenants = await fetchPlatformTenants(accessToken);
        setState({
          phase: 'ready',
          accessToken,
          session,
          tenant: null,
          assistant: null,
          connection: null,
          platformTenants,
        });
        return;
      }

      const [tenant, assistant] = await Promise.all([
        fetchTenant(accessToken),
        fetchAssistant(accessToken),
      ]);
      const connection =
        session.role === 'admin' ? await fetchConnection(accessToken) : null;

      setState({
        phase: 'ready',
        accessToken,
        session,
        tenant,
        assistant,
        connection,
        platformTenants: [],
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await supabase.auth.signOut();
        setState({ phase: 'signed_out' });
        return;
      }
      if (error instanceof ApiError) {
        setState({ phase: 'error', message: `${error.message} (${error.code})` });
        return;
      }
      setState({ phase: 'error', message: 'No se pudo cargar la información autorizada.' });
    }
  }, []);

  useEffect(() => {
    void loadAuthorizedView();
    const { data } = supabase.auth.onAuthStateChange(() => {
      void loadAuthorizedView();
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, [loadAuthorizedView]);

  async function handleSignOut(): Promise<void> {
    await supabase.auth.signOut();
    setState({ phase: 'signed_out' });
  }

  if (state.phase === 'loading') {
    return <main className="card">Cargando sesión…</main>;
  }

  if (state.phase === 'signed_out') {
    return <LoginForm onLoggedIn={() => void loadAuthorizedView()} />;
  }

  if (state.phase === 'error') {
    return (
      <main className="card">
        <h1>Acceso no disponible</h1>
        <p className="error" role="alert">
          {state.message}
        </p>
        <button type="button" onClick={() => void loadAuthorizedView()}>
          Reintentar
        </button>{' '}
        <button type="button" onClick={() => void handleSignOut()}>
          Cerrar sesión
        </button>
      </main>
    );
  }

  const { accessToken, session, tenant, assistant, connection, platformTenants } = state;

  return (
    <main className="card">
      <header className="header">
        <div>
          <h1>gradIA chat</h1>
          <p className="muted">Entorno local sintético</p>
        </div>
        <button type="button" onClick={() => void handleSignOut()}>
          Cerrar sesión
        </button>
      </header>

      <section>
        <h2>Sesión</h2>
        <dl>
          <dt>Rol</dt>
          <dd>{roleLabel(session.role)}</dd>
          <dt>Usuario</dt>
          <dd className="mono">{session.userId}</dd>
          {session.kind === 'member' ? (
            <>
              <dt>Negocio autorizado</dt>
              <dd className="mono">{session.tenantId}</dd>
            </>
          ) : null}
        </dl>
      </section>

      {session.kind === 'platform_admin' ? (
        <section>
          <h2>Negocios en la plataforma</h2>
          <p className="muted">
            El superadministrador solo consulta metadatos de plataforma; no accede automáticamente a
            conversaciones ni configuración privada.
          </p>
          <ul>
            {platformTenants.map((item) => (
              <li key={item.id}>
                {item.name} · {item.status} · <span className="mono">{item.id}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {tenant ? (
        <section>
          <h2>Negocio</h2>
          <dl>
            <dt>Nombre</dt>
            <dd>{tenant.name}</dd>
            <dt>Estado</dt>
            <dd>{tenant.status}</dd>
          </dl>
        </section>
      ) : null}

      {assistant ? (
        <section>
          <h2>Asistente</h2>
          <dl>
            <dt>Nombre</dt>
            <dd>{assistant.name}</dd>
            <dt>Idioma</dt>
            <dd>{assistant.language}</dd>
            <dt>Contexto del negocio</dt>
            <dd>{assistant.businessName ?? 'Sin nombre comercial'}</dd>
            <dt>Activación</dt>
            <dd>{assistant.enabled ? 'Habilitado' : 'Deshabilitado'}</dd>
            <dt>Revisión de configuración</dt>
            <dd>{assistant.configRevision}</dd>
          </dl>
          {session.kind === 'member' && session.role === 'admin' ? (
            <div>
              <button
                type="button"
                disabled={activationBusy}
                onClick={() => void handleActivationToggle(accessToken, !assistant.enabled)}
              >
                {activationBusy
                  ? 'Guardando…'
                  : assistant.enabled
                    ? 'Desactivar asistente'
                    : 'Activar asistente'}
              </button>
              {activationError ? (
                <p className="error" role="alert">
                  {activationError}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {connection ? (
        <section>
          <h2>Conexión de WhatsApp</h2>
          <dl>
            <dt>Canal / proveedor</dt>
            <dd>
              {connection.channel} / {connection.provider}
            </dd>
            <dt>Clave externa</dt>
            <dd className="mono">{connection.externalConnectionKey}</dd>
            <dt>Estado</dt>
            <dd>{connection.status}</dd>
            <dt>Credencial</dt>
            <dd>Referencia gestionada en servidor (no visible)</dd>
          </dl>
        </section>
      ) : null}

      {session.kind === 'member' ? <Inbox accessToken={accessToken} canArchive /> : null}
    </main>
  );
}
