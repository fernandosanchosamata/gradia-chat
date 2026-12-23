-- BL-VS S0 - Las trazas son observabilidad derivada: se eliminan con su turno.

alter table app.turn_traces
  drop constraint turn_traces_conversation_fk,
  drop constraint turn_traces_turn_fk,
  drop constraint turn_traces_inbound_fk;

alter table app.turn_traces
  add constraint turn_traces_conversation_fk foreign key (tenant_id, conversation_id)
    references app.conversations (tenant_id, id) on delete cascade,
  add constraint turn_traces_turn_fk foreign key (tenant_id, conversation_id, turn_id)
    references app.turns (tenant_id, conversation_id, id) on delete cascade,
  add constraint turn_traces_inbound_fk foreign key (tenant_id, conversation_id, inbound_message_id)
    references app.messages (tenant_id, conversation_id, id) on delete cascade;
