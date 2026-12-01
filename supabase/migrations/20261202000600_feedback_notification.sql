-- Email the admin when a visitor submits feedback.
--
-- Uses pg_net (asynchronous HTTP from Postgres) to call the Resend email API,
-- so no extra server or Edge Function is needed. Settings live in Supabase
-- Vault (encrypted); without them the feedback is still saved, just not emailed:
--
--   select vault.create_secret('<Resend API key>', 'resend_api_key');
--   select vault.create_secret('you@example.com', 'feedback_notify_email');
--   -- optional: verified sender (default works for sending to your own Resend email)
--   select vault.create_secret('族譜 <noreply@your-domain>', 'feedback_from_email');
--   -- optional: site address for the link in the email
--   select vault.create_secret('https://ping-hsun-chiang.github.io/NDHU-math-family/', 'site_url');

create function private.vault_secret(p_name text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select decrypted_secret from vault.decrypted_secrets where name = p_name limit 1;
$$;

create function private.notify_feedback()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  api_key text := private.vault_secret('resend_api_key');
  notify_to text := private.vault_secret('feedback_notify_email');
  sender text := coalesce(private.vault_secret('feedback_from_email'), '東華應數家族族譜 <onboarding@resend.dev>');
  site text := coalesce(private.vault_secret('site_url'), '');
  member_label text;
  body text;
begin
  if api_key is null or notify_to is null
     or coalesce(current_setting('app.restoring', true), '') = 'on' then
    return null;
  end if;

  select m.name || '（' || m.student_year || ' 級，' || f.name || '）'
  into member_label
  from public.members m join public.families f on f.id = m.family_id
  where m.id = new.member_id;

  body := concat_ws(E'\n',
    '有一則新的資料更正 / 留言：',
    '',
    '留言者：' || coalesce(new.sender_name, '（未填）'),
    '聯絡方式：' || coalesce(new.contact, '（未填）'),
    '相關系友：' || coalesce(member_label, '（未指定）'),
    '',
    new.message,
    '',
    case when site <> '' then '處理留言：' || site || 'admin/feedback' end
  );

  begin
    perform net.http_post(
      url := 'https://api.resend.com/emails',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || api_key,
        'Content-Type', 'application/json'
      ),
      body := jsonb_build_object(
        'from', sender,
        'to', jsonb_build_array(notify_to),
        'subject', '族譜留言：' || left(regexp_replace(new.message, '\s+', ' ', 'g'), 40),
        'text', body
      )
    );
  exception when others then
    -- Never lose a visitor's message because email delivery failed.
    raise warning 'feedback email not queued: %', sqlerrm;
  end;
  return null;
end;
$$;

create trigger feedback_notify after insert on public.feedback
  for each row execute function private.notify_feedback();

revoke all on all functions in schema private from public;
