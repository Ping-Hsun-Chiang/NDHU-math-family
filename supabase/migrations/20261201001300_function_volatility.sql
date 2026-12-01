-- Validators that raise through private.fail() must not claim to be STABLE or
-- IMMUTABLE: the planner may otherwise cache or reorder calls that are meant to
-- abort the transaction. They only run inside RPCs, so VOLATILE costs nothing.
alter function private.require_signed_in() volatile;
alter function private.require_verified_member() volatile;
alter function private.normalize_member_changes(public.members, jsonb) volatile;
alter function private.assert_own_uploaded_photo(jsonb, uuid) volatile;
alter function private.validate_binding_target(uuid, uuid) volatile;
alter function private.validate_review_decision(text, text) volatile;
