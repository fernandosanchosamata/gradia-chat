import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  parseZernioWebhookBody,
  sendZernioTextMessage,
  verifyZernioSignature,
} from '../../modules/channels/zernio-adapter.js';

const SECRET = 'synthetic-webhook-secret';

function sign(rawBody: string, secret = SECRET): string {
  return createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

describe('BL-A08 - adaptador Zernio', () => {
  it('verifica firmas HMAC fail-closed con prefijo sha256 opcional', () => {
    const raw = '{"event":"message.received"}';
    const signature = sign(raw);
    expect(verifyZernioSignature(raw, signature, SECRET)).toBe(true);
    expect(verifyZernioSignature(raw, `sha256=${signature}`, SECRET)).toBe(true);
    expect(verifyZernioSignature(raw, `sha256= ${signature}`, SECRET)).toBe(true);
    expect(verifyZernioSignature(raw, sign(raw, 'otro'), SECRET)).toBe(false);
    expect(verifyZernioSignature(raw, null, SECRET)).toBe(false);
    expect(verifyZernioSignature(raw, signature, '')).toBe(false);
    expect(verifyZernioSignature(raw, 'sha256=no-hex', SECRET)).toBe(false);
  });

  it('normaliza message.received y rechaza eventos o mensajes no soportados', () => {
    const parsed = parseZernioWebhookBody({
      event: 'message.received',
      id: 'evt-1',
      account: { id: 'acc-1' },
      conversation: { id: 'conv-1', participantUsername: 'Cliente' },
      message: {
        id: 'msg-1',
        text: 'Hola sintético',
        sender: { name: 'Cliente', phoneNumber: '+51900000001' },
        timestamp: 1700000000,
      },
    });
    expect(parsed).toEqual({
      status: 'message',
      event: {
        eventType: 'message.received',
        eventKey: 'evt-1',
        providerMessageId: 'msg-1',
        accountId: 'acc-1',
        conversationId: 'conv-1',
        text: 'Hola sintético',
        senderName: 'Cliente',
        senderPhone: '+51900000001',
        providerOccurredAt: '2023-11-14T22:13:20.000Z',
      },
    });

    const spaced = parseZernioWebhookBody({
      event: 'message.received',
      id: 'evt-phone',
      account: { id: 'acc-1' },
      conversation: { id: 'conv-1' },
      message: {
        id: 'msg-phone',
        text: 'Hola',
        sender: { phoneNumber: '+51 918 575 991' },
      },
    });
    expect(spaced.status === 'message' ? spaced.event.senderPhone : null).toBe('+51918575991');
    const jid = parseZernioWebhookBody({
      event: 'message.received',
      id: 'evt-jid',
      account: { id: 'acc-1' },
      conversation: { id: 'conv-1' },
      message: {
        id: 'msg-jid',
        text: 'Hola',
        sender: { phoneNumber: '56967381981@s.whatsapp.net' },
      },
    });
    expect(jid.status === 'message' ? jid.event.senderPhone : null).toBe('+56967381981');

    expect(
      parseZernioWebhookBody({
        event: 'message.delivered',
        id: 'evt-2',
        account: { id: 'acc-1' },
        conversation: { id: 'conv-1' },
        message: { text: 'x' },
      }),
    ).toEqual({ status: 'ignored', reason: 'unsupported_event' });

    expect(
      parseZernioWebhookBody({
        event: 'message.received',
        id: 'evt-3',
        account: { id: 'acc-1' },
        conversation: { id: 'conv-1' },
        message: { attachments: [{ type: 'image' }] },
      }),
    ).toEqual({ status: 'ignored', reason: 'non_text_or_empty' });

    expect(
      parseZernioWebhookBody({
        event: 'message.received',
        account: { id: 'acc-1' },
        conversation: { id: 'conv-1' },
        message: { text: 'sin id' },
      }),
    ).toEqual({ status: 'ignored', reason: 'missing_event_identity' });
  });

  it('envía texto por el contrato de Zernio con Bearer y accountId', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }));
    const result = await sendZernioTextMessage({
      apiBaseUrl: 'https://zernio.test/api/',
      apiKey: 'test-api-key',
      conversationId: 'conv/1',
      accountId: 'acc-1',
      text: 'Respuesta sintética',
      fetchImpl: fetchMock,
    });
    expect(result).toEqual({ ok: true, status: 200 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(
      'https://zernio.test/api/v1/inbox/conversations/conv%2F1/messages',
    );
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer test-api-key',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      message: 'Respuesta sintética',
      text: 'Respuesta sintética',
      accountId: 'acc-1',
    });

    await expect(
      sendZernioTextMessage({
        apiBaseUrl: 'https://zernio.test/api',
        apiKey: 'test-api-key',
        conversationId: 'conv/1',
        accountId: 'acc-1',
        text: '   ',
        fetchImpl: fetchMock,
      }),
    ).rejects.toThrow(/vacío/);
    await expect(
      sendZernioTextMessage({
        apiBaseUrl: 'https://zernio.test/api',
        apiKey: '',
        conversationId: 'conv/1',
        accountId: 'acc-1',
        text: 'Hola',
        fetchImpl: fetchMock,
      }),
    ).rejects.toThrow(/ZERNIO_API_KEY/);
  });
});
