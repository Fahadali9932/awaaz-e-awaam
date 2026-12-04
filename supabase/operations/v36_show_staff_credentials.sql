-- Recover only system-generated HOD-issued officer keys, never personal passwords.
-- The existing V31 Vault cleanup function is reused for membership removal and reset.
-- V35 disabled old temporary-key endpoints; those grants remain revoked.
CREATE OR REPLACE FUNCTION public.v36_store_issued_officer_key(p_department text,p_target uuid,p_key text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE mid uuid; sid uuid; pwd text;
BEGIN
 IF auth.jwt()->>'role' IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Service authorization required.' USING ERRCODE='42501'; END IF;
 mid:=app_private.v31_target(p_department,p_target);
 IF p_key IS NULL OR length(p_key)<>18 THEN RETURN false; END IF;
 SELECT encrypted_password INTO pwd FROM auth.users WHERE id=p_target;
 IF pwd IS NULL OR extensions.crypt(p_key,pwd) IS DISTINCT FROM pwd THEN RETURN false; END IF;
 PERFORM app_private.v31_drop_key(mid);
 sid:=vault.create_secret(p_key,null,'HOD-issued officer access key');
 INSERT INTO app_private.v31_officer_key_escrow(membership_id,secret_id,issued_at,expires_at,password_fingerprint)
 VALUES(mid,sid,now(),'infinity'::timestamptz,encode(sha256(convert_to(pwd,'UTF8')),'hex'));
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.v36_show_staff_credentials(p_department text,p_target uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE mid uuid; k app_private.v31_officer_key_escrow%rowtype; pwd text; key_value text; uname text; emp text; official_email text; answer jsonb;
BEGIN
 PERFORM app_private.v31_require_actor(p_department,'head',true);
 mid:=app_private.v31_target(p_department,p_target);
 SELECT m.staff_username,m.employee_id INTO uname,emp FROM public.department_memberships m WHERE m.id=mid;
 SELECT u.encrypted_password,u.email INTO pwd,official_email FROM auth.users u WHERE u.id=p_target;
 SELECT * INTO k FROM app_private.v31_officer_key_escrow WHERE membership_id=mid FOR UPDATE;
 IF FOUND THEN
  IF k.expires_at IS DISTINCT FROM 'infinity'::timestamptz OR pwd IS NULL
   OR k.password_fingerprint IS DISTINCT FROM encode(sha256(convert_to(pwd,'UTF8')),'hex')
   OR EXISTS(SELECT 1 FROM public.department_memberships WHERE id=mid AND must_change_password)
  THEN
   PERFORM app_private.v31_drop_key(mid);
  ELSE
   SELECT decrypted_secret INTO key_value FROM vault.decrypted_secrets WHERE id=k.secret_id;
  END IF;
 END IF;
 INSERT INTO app_private.v31_officer_audit(actor_id,membership_id,department_id,action)
 VALUES(auth.uid(),mid,p_department,'staff_credentials_viewed');
 answer:=jsonb_build_object('success',true,'staffUsername',uname,'employeeId',emp,'officialEmail',official_email,'available',key_value IS NOT NULL);
 IF key_value IS NOT NULL THEN answer:=answer||jsonb_build_object('accessKey',key_value); END IF;
 RETURN answer;
END $$;
REVOKE ALL ON FUNCTION public.v36_store_issued_officer_key(text,uuid,text),public.v36_show_staff_credentials(text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v36_store_issued_officer_key(text,uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.v36_show_staff_credentials(text,uuid) TO authenticated;
-- Delete escrow when a membership is removed, revoked or ceases to be an officer.
CREATE OR REPLACE FUNCTION app_private.v36_cleanup_issued_key() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN PERFORM app_private.v31_drop_key(OLD.id); RETURN OLD; END IF;
 IF NEW.staff_role IS DISTINCT FROM OLD.staff_role OR NEW.status='revoked'
 OR NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.department_id IS DISTINCT FROM OLD.department_id THEN
  PERFORM app_private.v31_drop_key(OLD.id);
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION app_private.v36_cleanup_issued_key() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER v36_cleanup_issued_key BEFORE DELETE OR UPDATE OF staff_role,status,user_id,department_id ON public.department_memberships
FOR EACH ROW EXECUTE FUNCTION app_private.v36_cleanup_issued_key();
