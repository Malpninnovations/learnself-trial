-- One-off cleanup for databases set up BEFORE content files existed.
-- Removes placeholder topics that have no Learn content in subjects that DO have content.
-- Safe only while there is no real student data (dummy phase). Run after load_content.sql.
begin;
delete from public.topic t
using public.unit u
where t.unit_id = u.id
  and exists (select 1 from internal.learn_block b join public.topic t2 on t2.id = b.topic_id where t2.unit_id in (select id from public.unit where subject_id = u.subject_id))
  and not exists (select 1 from internal.learn_block b where b.topic_id = t.id);
commit;
