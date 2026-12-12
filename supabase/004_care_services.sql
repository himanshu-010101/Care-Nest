-- Services shown by careFamily onboarding.
insert into public.services (name, icon, description) values
  ('Caretaking', 'heart', 'Daily care and companionship'),
  ('Grooming', 'sparkles', 'Personal grooming assistance'),
  ('Cleaning', 'home', 'Household cleaning support'),
  ('Physiotherapy', 'accessibility', 'Mobility and physiotherapy support'),
  ('Nursing', 'medical', 'Nursing and health support')
on conflict (name) do nothing;
