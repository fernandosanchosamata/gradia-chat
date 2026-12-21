-- T15: leave unversioned historical messages untouched. Pending legacy
-- candidates cannot prove compatibility with the deployed prompt.
alter table app.messages add column assistant_prompt_version text
  check (assistant_prompt_version is null or
    (origin = 'assistant' and char_length(assistant_prompt_version) between 1 and 64));
grant insert (assistant_prompt_version) on app.messages to gradia_runtime;
