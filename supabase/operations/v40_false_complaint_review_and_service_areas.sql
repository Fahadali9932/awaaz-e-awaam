-- Candidate release operation, after v38/v39.
-- Preserve historical orders and avoid falsely resolving rejected tasks.
ALTER TABLE public.department_work_orders DROP CONSTRAINT IF EXISTS department_work_orders_status_check;
ALTER TABLE public.department_work_orders ADD CONSTRAINT department_work_orders_status_check CHECK(status IN ('assigned','in_progress','pending_review','verified','returned','rejected'));
CREATE OR REPLACE FUNCTION app_private.v40_guard_rejected_order() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF OLD.status='rejected' AND NEW IS DISTINCT FROM OLD THEN RAISE EXCEPTION 'Rejected work order is closed'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS v40_guard_rejected_order ON public.department_work_orders;
CREATE TRIGGER v40_guard_rejected_order BEFORE UPDATE ON public.department_work_orders FOR EACH ROW EXECUTE FUNCTION app_private.v40_guard_rejected_order();

CREATE TABLE IF NOT EXISTS app_private.v40_false_complaint_flags(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES public.department_work_orders(id),
 complaint_id uuid NOT NULL REFERENCES public.complaints(id), officer_id uuid NOT NULL, department_id text NOT NULL,
 reason text NOT NULL CHECK(reason IN ('wrong_location','no_issue_found','duplicate_report','other')),
 note text NOT NULL CHECK(length(trim(note)) BETWEEN 5 AND 1000),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','declined')),
 created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz, reviewed_by uuid, review_note text
);
CREATE UNIQUE INDEX IF NOT EXISTS v40_one_pending_flag ON app_private.v40_false_complaint_flags(order_id) WHERE status='pending';
ALTER TABLE app_private.v40_false_complaint_flags ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.v40_false_complaint_flags FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.v40_flag_false_complaint(p_order uuid,p_reason text,p_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); o public.department_work_orders%ROWTYPE; flag uuid;
BEGIN
 SELECT * INTO o FROM public.department_work_orders WHERE id=p_order FOR UPDATE;
 IF actor IS NULL OR NOT FOUND OR o.officer_id IS DISTINCT FROM actor OR NOT coalesce(public.v16_staff_operational_access(actor,o.department_id,'officer'),false)
 THEN RAISE EXCEPTION 'Assigned officer required' USING ERRCODE='42501'; END IF;
 IF o.status NOT IN ('assigned','in_progress','returned') OR p_reason IS NULL OR p_reason NOT IN ('wrong_location','no_issue_found','duplicate_report','other')
 OR coalesce(length(trim(p_note)),0) NOT BETWEEN 5 AND 1000 THEN RAISE EXCEPTION 'Flag not eligible'; END IF;
 -- Shared orders are not eligible for blanket rejection. Each report needs a scoped review.
 IF (SELECT count(*) FROM public.department_work_order_reports WHERE order_id=o.id)<>1
 OR NOT EXISTS(SELECT 1 FROM public.department_work_order_reports WHERE order_id=o.id AND complaint_id=o.anchor_complaint_id)
 THEN RAISE EXCEPTION 'Shared work order needs individual complaint review'; END IF;
 INSERT INTO app_private.v40_false_complaint_flags(order_id,complaint_id,officer_id,department_id,reason,note)
 VALUES(o.id,o.anchor_complaint_id,actor,o.department_id,p_reason,app_private.v37_safe_text(trim(p_note)))
 ON CONFLICT (order_id) WHERE status='pending' DO NOTHING RETURNING id INTO flag;
 IF flag IS NULL THEN RETURN jsonb_build_object('success',true,'alreadyPending',true); END IF;
 INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type)
 SELECT m.user_id,o.department_id,'False complaint flag','An officer submitted a complaint flag for your decision.','warning'
 FROM public.department_memberships m WHERE m.department_id=o.department_id AND m.status='active' AND m.staff_role='head';
 RETURN jsonb_build_object('success',true);
END $$;

CREATE OR REPLACE FUNCTION public.v40_hod_false_flags(p_department text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM app_private.v38_require_head(p_department);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',f.id,'referenceNumber',c.reference_number,'officerName',coalesce(p.full_name,'Officer'),'reason',f.reason,'note',f.note,'status',f.status,'reviewNote',f.review_note,'createdAt',f.created_at) ORDER BY f.created_at DESC),'[]'::jsonb)
 INTO result FROM app_private.v40_false_complaint_flags f JOIN public.complaints c ON c.id=f.complaint_id LEFT JOIN public.profiles p ON p.id=f.officer_id WHERE f.department_id=p_department;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.v40_decide_false_flag(p_flag uuid,p_department text,p_approve boolean,p_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=app_private.v38_require_head(p_department); f app_private.v40_false_complaint_flags%ROWTYPE;
 o public.department_work_orders%ROWTYPE; c public.complaints%ROWTYPE; labels text[]; next_status text;
BEGIN
 IF p_approve IS NULL OR coalesce(length(trim(p_note)),0) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Review reason required'; END IF;
 SELECT * INTO f FROM app_private.v40_false_complaint_flags WHERE id=p_flag AND department_id=p_department FOR UPDATE;
 IF NOT FOUND OR f.status<>'pending' THEN RAISE EXCEPTION 'Flag no longer pending'; END IF;
 SELECT * INTO c FROM public.complaints WHERE id=f.complaint_id FOR UPDATE;
 SELECT * INTO o FROM public.department_work_orders WHERE id=f.order_id FOR UPDATE;
 IF NOT FOUND OR o.department_id IS DISTINCT FROM p_department OR o.officer_id IS DISTINCT FROM f.officer_id
 THEN RAISE EXCEPTION 'Assignment changed'; END IF;
 IF p_approve THEN
  IF o.status NOT IN ('assigned','in_progress','returned') OR c.status IN ('resolved','rejected')
  OR (SELECT count(*) FROM public.department_work_order_reports WHERE order_id=o.id)<>1
  OR NOT EXISTS(SELECT 1 FROM public.department_work_order_reports WHERE order_id=o.id AND complaint_id=c.id AND department_id=p_department)
  THEN RAISE EXCEPTION 'Work progressed or scope changed; decline the flag instead'; END IF;
  UPDATE public.department_work_orders SET status='rejected',rejection_reason=f.reason,rejected_by=actor,rejected_at=now(),review_note=app_private.v37_safe_text(trim(p_note)),extension_requested_due_at=NULL,extension_reason=NULL WHERE id=o.id;
  UPDATE public.complaint_issues SET status='rejected',updated_at=now() WHERE complaint_id=c.id AND department_id=p_department AND status NOT IN ('resolved','duplicate');
  labels:=CASE WHEN cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))>0 THEN c.assigned_department_ids ELSE ARRAY[c.assigned_department_id] END;
  IF NOT coalesce(p_department=ANY(labels),false) THEN RAISE EXCEPTION 'Complaint routing changed'; END IF;
  IF NOT EXISTS(SELECT 1 FROM unnest(labels) d WHERE NOT EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d AND i.status='rejected') OR EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d AND i.status NOT IN ('rejected','duplicate')))
  THEN next_status:='rejected'; ELSE next_status:=c.status; END IF;
  UPDATE public.complaints SET status=next_status,updated_at=now() WHERE id=c.id;
  INSERT INTO public.complaint_timeline_events(complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
  VALUES(c.id,next_status,'Department reviewed reported issue','محکمانہ جائزہ مکمل',CASE WHEN next_status='rejected' THEN 'The department reviewed and closed this complaint because the reported issue could not be confirmed.' ELSE 'One department closed its scope after reviewing the reported issue. Other departments are unaffected.' END,
  CASE WHEN next_status='rejected' THEN 'متعلقہ محکمے نے جائزہ لینے کے بعد شکایت بند کر دی کیونکہ مسئلے کی تصدیق نہیں ہو سکی۔' ELSE 'ایک محکمے نے جائزے کے بعد اپنا حصہ بند کیا۔ دوسرے محکمے متاثر نہیں ہوئے۔' END,'department_staff',actor);
 END IF;
 UPDATE app_private.v40_false_complaint_flags SET status=CASE WHEN p_approve THEN 'approved' ELSE 'declined' END,reviewed_by=actor,reviewed_at=now(),review_note=app_private.v37_safe_text(trim(p_note)) WHERE id=f.id;
 INSERT INTO public.complaint_audit_logs(complaint_id,actor_user_id,action,previous_state,new_state,details)
 VALUES(f.complaint_id,actor,'hod_false_complaint_decision',jsonb_build_object('flag','pending'),jsonb_build_object('flag',CASE WHEN p_approve THEN 'approved' ELSE 'declined' END),jsonb_build_object('flagId',f.id,'department',p_department));
 INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type)
 VALUES(f.officer_id,p_department,CASE WHEN p_approve THEN 'Complaint flag approved' ELSE 'Complaint flag declined' END,CASE WHEN p_approve THEN 'The flagged assignment was closed by the department head.' ELSE 'The assignment remains active; continue work.' END,'verification');
 RETURN jsonb_build_object('success',true);
END $$;

CREATE OR REPLACE FUNCTION public.v40_officer_flags() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); result jsonb;
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('orderId',f.order_id,'status',f.status,'reviewNote',f.review_note) ORDER BY f.created_at DESC),'[]'::jsonb)
 INTO result FROM app_private.v40_false_complaint_flags f WHERE f.officer_id=actor AND public.v16_staff_operational_access(actor,f.department_id,'officer');
 RETURN result;
END $$;

-- Per-department service areas; editable only by the responsible active head.
CREATE TABLE IF NOT EXISTS app_private.v40_officer_service_areas(
 department_id text NOT NULL REFERENCES public.departments(id), officer_id uuid NOT NULL,
 area text NOT NULL CHECK(length(trim(area)) BETWEEN 2 AND 120), updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(department_id,officer_id)
);
ALTER TABLE app_private.v40_officer_service_areas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.v40_officer_service_areas FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.v40_hod_officer_areas(p_department text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM app_private.v38_require_head(p_department);
 SELECT coalesce(jsonb_agg(jsonb_build_object('officerId',a.officer_id,'area',a.area)),'[]'::jsonb) INTO result
 FROM app_private.v40_officer_service_areas a JOIN public.department_memberships m ON m.department_id=a.department_id AND m.user_id=a.officer_id
 WHERE a.department_id=p_department AND m.staff_role='officer' AND m.status<>'revoked';
 RETURN result;
END $$;
CREATE OR REPLACE FUNCTION public.v40_set_officer_area(p_department text,p_officer uuid,p_area text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM app_private.v38_require_head(p_department);
 IF coalesce(length(trim(p_area)),0) NOT BETWEEN 2 AND 120 OR NOT EXISTS(SELECT 1 FROM public.department_memberships WHERE department_id=p_department AND user_id=p_officer AND staff_role='officer' AND status<>'revoked') THEN RAISE EXCEPTION 'Invalid service area or officer'; END IF;
 INSERT INTO app_private.v40_officer_service_areas(department_id,officer_id,area) VALUES(p_department,p_officer,trim(p_area))
 ON CONFLICT(department_id,officer_id) DO UPDATE SET area=excluded.area,updated_at=now();
 RETURN jsonb_build_object('success',true);
END $$;
REVOKE ALL ON FUNCTION public.v40_flag_false_complaint(uuid,text,text),public.v40_hod_false_flags(text),public.v40_decide_false_flag(uuid,text,boolean,text),public.v40_officer_flags(),public.v40_hod_officer_areas(text),public.v40_set_officer_area(text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v40_flag_false_complaint(uuid,text,text),public.v40_hod_false_flags(text),public.v40_decide_false_flag(uuid,text,boolean,text),public.v40_officer_flags(),public.v40_hod_officer_areas(text),public.v40_set_officer_area(text,uuid,text) TO authenticated;
