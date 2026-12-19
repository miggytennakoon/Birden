-- Photo ID switch (v96): remembers on the account whether photo ID is on.
-- Nothing else is needed: "Own profile update" on profiles already lets people change only their own
-- row, and the column goes with the row when an account is deleted.
alter table public.profiles add column if not exists photo_id_on boolean not null default true;
