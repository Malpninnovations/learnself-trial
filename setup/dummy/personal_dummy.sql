-- DUMMY personal-mode content for the demo college (Kaveri College of Pharmacy).
-- Sample Arena items and daily pharmacy updates, posted as the LearnSelf team.
-- All items are made-up examples for testing. Safe to run again (it replaces the samples).
-- Run after supabase/migrations/20261031000300_personal_arena.sql.

delete from public.arena_item where title like '[Sample]%';
delete from public.domain_update where title like '[Sample]%';

insert into public.arena_item (kind, title, summary, details, subject_codes, team_size_max, closes_on, status, posted_by)
select x.kind, x.title, x.summary, x.details, x.codes, x.size, current_date + x.days, 'open',
       (select id from public.person where email = 'team@learnself.example.com')
from (values
  ('challenge', '[Sample] Read a medicine label like a pharmacist',
   'Pick three medicines at home and explain each label to a family member.',
   'Photograph three labels (cover any personal details). For each, explain the active ingredient, strength, dosage form, storage and one warning in simple words. Record what your family member asked and how you answered.',
   array['BP102T', 'BP103T'], 3, 21),
  ('challenge', '[Sample] Python helper for dose calculations',
   'Write a small Python script that converts doses between units and checks for mistakes.',
   'Your script should take a dose and unit (mg, g, mcg, mL), convert it, and warn when a value looks unsafe for a made-up example drug. Share the code link and three test cases you tried.',
   array['BP101T'], 2, 28),
  ('hackathon', '[Sample] Campus Health Hack: medicine safety',
   'A one-day college hackathon on safe use of medicines in hostels.',
   'Teams of up to four build anything that helps hostel students use medicines safely: a poster set, a reminder app mock-up, a short video, a first-aid kit checklist. Judged on usefulness, accuracy and how well you tested it with real students.',
   array['BP102T', 'BP104T'], 4, 35),
  ('gov_project', '[Sample] Medicinal plants survey near your town',
   'Example of a government-style project: map medicinal plants in your area.',
   'Sample only. Real government calls will be posted here by the LearnSelf team with their official link and dates. For this sample, map ten plants near your home with photos, local names, botanical names and known uses from your Pharmacognosy course.',
   array['BP105T'], 4, 60),
  ('research', '[Sample] Mini-review: water quality and inorganic impurities',
   'Read three papers and write a two-page review with a guide.',
   'Find three open-access papers on inorganic impurities in drinking water. Summarise methods, results and limits. A guide reviews your draft before you submit.',
   array['BP106T'], 2, 45)
) as x(kind, title, summary, details, codes, size, days);

insert into public.domain_update (programme_id, title, summary, published_on)
select (select id from public.programme where code = 'BPHARM'), x.title, x.summary, current_date - x.ago
from (values
  ('[Sample] Why storage temperature matters for insulin', 'A short note on cold-chain basics and what patients should do during a power cut.', 0),
  ('[Sample] Generic vs branded medicines: what is the same', 'Same active ingredient and strength; differences are in fillers, shape and price.', 1),
  ('[Sample] How pharmacovigilance reports are made', 'What an adverse drug reaction report contains and who can file one.', 2)
) as x(title, summary, ago);
