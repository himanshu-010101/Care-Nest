-- Persist the ID proof number collected during careFamily onboarding.
alter table public.caretaker_profiles
  add column if not exists id_proof_number text;
