-- Repair referral lifecycle without altering classifier predictions or historical audit records.
-- A confirmed department is not a claim about the specific fault.
CREATE OR REPLACE FUNCTION app_private.v54_referral_heading(p_labels text[]) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN cardinality(p_labels)>1 THEN 'Multiple municipal service complaints'
 WHEN p_labels[1]='kelectric' THEN 'Electricity service complaint'
 WHEN p_labels[1]='kwsc' THEN 'Water or sewerage service complaint'
 WHEN p_labels[1]='kmc' THEN 'Municipal service complaint'
 WHEN p_labels[1]='sbca' THEN 'Building control complaint'
 WHEN p_labels[1]='ssgc' THEN 'Gas service complaint'
 WHEN p_labels[1]='sswmb' THEN 'Waste management complaint'
 ELSE 'Citizen service complaint' END;
$$;
REVOKE ALL ON FUNCTION app_private.v54_referral_heading(text[]) FROM PUBLIC,anon,authenticated,service_role;

DO $migration$
DECLARE definition text; changed text;
BEGIN
 SELECT pg_get_functiondef('public.v43_hod_route_complaint(text,uuid,text[])'::regprocedure) INTO STRICT definition;
 changed:=replace(definition,
 'is_reviewed_by_admin=true,redaction_needs_review=false,updated_at=now()',
 'is_reviewed_by_admin=true,redaction_needs_review=false,
 title=CASE WHEN title IN (''Complaint awaiting department referral'',''Complaint pending privacy review.'',''Department referral required'') THEN app_private.v54_referral_heading(labels) ELSE title END,
 generated_heading=CASE WHEN generated_heading IS NULL OR generated_heading IN (''Complaint awaiting department referral'',''Complaint pending privacy review.'',''Department referral required'') THEN app_private.v54_referral_heading(labels) ELSE generated_heading END,
 redaction_flags=coalesce(redaction_flags,''{}''::jsonb)||jsonb_build_object(''manual_routing'',jsonb_build_object(''state'',''confirmed'',''departments'',labels,''confirmed_at'',now())),
 updated_at=now()');
 IF changed=definition THEN RAISE EXCEPTION 'Referral definition did not match expected version'; END IF;
 EXECUTE changed;
 SELECT pg_get_functiondef('app_private.v42_citizen_progress(uuid)'::regprocedure) INTO STRICT definition;
 changed:=replace(definition,'stage:=c.status;','stage:=CASE WHEN c.status=''under_review'' THEN ''submitted'' ELSE c.status END;');
 IF changed=definition THEN RAISE EXCEPTION 'Citizen stage definition did not match expected version'; END IF;
 definition:=changed;
 changed:=replace(definition,'t.status IN (''under_review'',''assigned'',''accepted'',''in_progress'',''partly_resolved'',''resolved'',''rejected'')','t.status IN (''assigned'',''accepted'',''in_progress'',''partly_resolved'',''resolved'',''rejected'')');
 IF changed=definition THEN RAISE EXCEPTION 'Citizen timeline definition did not match expected version'; END IF;
 definition:=changed;
 changed:=replace(definition,'ORDER BY i.updated_at DESC NULLS LAST LIMIT 1','ORDER BY i.updated_at DESC NULLS LAST, (i.status IN (''rejected'',''duplicate'')), i.id LIMIT 1');
 IF changed=definition THEN RAISE EXCEPTION 'Citizen issue projection did not match expected version'; END IF;
 EXECUTE changed;
END $migration$;

-- Repair only proven HOD-referral records; do not change their status, original text, work, or assignment.
UPDATE public.complaints c SET
 title=CASE WHEN c.title IN ('Complaint awaiting department referral','Complaint pending privacy review.','Department referral required') THEN app_private.v54_referral_heading(c.assigned_department_ids) ELSE c.title END,
 generated_heading=CASE WHEN c.generated_heading IS NULL OR c.generated_heading IN ('Complaint awaiting department referral','Complaint pending privacy review.','Department referral required') THEN app_private.v54_referral_heading(c.assigned_department_ids) ELSE c.generated_heading END,
 redaction_flags=coalesce(c.redaction_flags,'{}'::jsonb)||jsonb_build_object('manual_routing',jsonb_build_object('state','confirmed','departments',c.assigned_department_ids)),
 updated_at=clock_timestamp()
WHERE NOT c.is_demonstration AND c.status NOT IN ('submitted','under_review')
 AND c.assigned_department_id IS NOT NULL AND cardinality(c.assigned_department_ids) BETWEEN 1 AND 2
 AND (c.title IN ('Complaint awaiting department referral','Complaint pending privacy review.','Department referral required') OR c.generated_heading IN ('Complaint awaiting department referral','Complaint pending privacy review.','Department referral required'))
 AND EXISTS(SELECT 1 FROM app_private.v37_routing_decisions d WHERE d.complaint_id=c.id AND d.reason_code='HOD_ROUTING_REVIEW');

DO $verify$
BEGIN
 IF app_private.v54_referral_heading(ARRAY['kelectric']) <> 'Electricity service complaint' OR app_private.v54_referral_heading(ARRAY['kelectric','kwsc']) <> 'Multiple municipal service complaints' THEN RAISE EXCEPTION 'Heading mapping failed'; END IF;
 IF EXISTS(SELECT 1 FROM public.complaints c WHERE NOT c.is_demonstration AND c.status NOT IN ('submitted','under_review') AND c.assigned_department_id IS NOT NULL AND (c.title='Complaint awaiting department referral' OR c.generated_heading='Complaint awaiting department referral') AND EXISTS(SELECT 1 FROM app_private.v37_routing_decisions d WHERE d.complaint_id=c.id AND d.reason_code='HOD_ROUTING_REVIEW')) THEN RAISE EXCEPTION 'Stale referred complaint title remains'; END IF;
END $verify$;
