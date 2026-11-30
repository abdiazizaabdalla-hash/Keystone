-- Deal types (Short Sale, REO, Cash...) and email rules that depend on them. Safe to run more than once.
alter table transactions add column if not exists deal_type text;
alter table template_rules add column if not exists deal_types text[] not null default '{}';
