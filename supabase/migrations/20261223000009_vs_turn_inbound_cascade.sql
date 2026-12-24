-- BL-VS B - La asociación lote-mensajes es derivada del turno y se elimina con él.

alter table app.turn_inbound_messages
  drop constraint turn_inbound_messages_conversation_fk,
  drop constraint turn_inbound_messages_turn_fk,
  drop constraint turn_inbound_messages_message_fk;

alter table app.turn_inbound_messages
  add constraint turn_inbound_messages_conversation_fk foreign key (tenant_id, conversation_id)
    references app.conversations (tenant_id, id) on delete cascade,
  add constraint turn_inbound_messages_turn_fk foreign key (tenant_id, conversation_id, turn_id)
    references app.turns (tenant_id, conversation_id, id) on delete cascade,
  add constraint turn_inbound_messages_message_fk foreign key (tenant_id, conversation_id, message_id)
    references app.messages (tenant_id, conversation_id, id) on delete cascade;
