-- Coordinated release: apply after v40/v41. Preserve all historical work and audit records.
CREATE TABLE IF NOT EXISTS app_private.v42_released_work_scopes(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES public.department_work_orders(id),
 complaint_id uuid NOT NULL REFERENCES public.complaints(id), department_id text NOT NULL,
 previous_anchor uuid NOT NULL, actor_id uuid NOT NULL, reason text NOT NULL, action text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE app_private.v42_released_work_scopes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.v42_released_work_scopes FROM PUBLIC,anon,authenticated,service_role;

-- Call only after a scoped head RPC has locked the complaint and authorized the action.
CREATE OR REPLACE FUNCTION app_private.v42_release_scope(p_order uuid,p_complaint uuid,p_department text,p_actor uuid,p_action text,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.department_work_orders%ROWTYPE; new_anchor uuid; remaining integer;
BEGIN
 SELECT * INTO o FROM public.department_work_orders WHERE id=p_order FOR UPDATE;
 IF NOT FOUND OR o.department_id IS DISTINCT FROM p_department OR o.status NOT IN ('assigned','in_progress','returned')
 OR NOT EXISTS(SELECT 1 FROM public.department_work_order_reports WHERE order_id=p_order AND complaint_id=p_complaint AND department_id=p_department)
 OR EXISTS(SELECT 1 FROM public.department_work_evidence WHERE order_id=p_order AND decision IN ('pending','approved'))
 THEN RAISE EXCEPTION 'Work scope cannot be released while evidence is pending or approved'; END IF;
 SELECT count(*) INTO remaining FROM public.department_work_order_reports WHERE order_id=p_order AND complaint_id<>p_complaint;
 INSERT INTO app_private.v42_released_work_scopes(order_id,complaint_id,department_id,previous_anchor,actor_id,reason,action)
 VALUES(p_order,p_complaint,p_department,o.anchor_complaint_id,p_actor,app_private.v37_safe_text(p_reason),p_action);
 IF remaining=0 THEN
  UPDATE public.department_work_orders SET status='rejected',rejection_reason=p_action,rejected_by=p_actor,rejected_at=now(),review_note=app_private.v37_safe_text(p_reason),extension_requested_due_at=NULL,extension_reason=NULL WHERE id=p_order;
 ELSE
  IF o.anchor_complaint_id=p_complaint THEN
   SELECT r.complaint_id INTO new_anchor FROM public.department_work_order_reports r
   WHERE r.order_id=p_order AND r.complaint_id<>p_complaint
   AND NOT EXISTS(SELECT 1 FROM public.department_work_orders w WHERE w.department_id=p_department AND w.anchor_complaint_id=r.complaint_id AND w.id<>p_order)
   ORDER BY r.complaint_id LIMIT 1;
   IF new_anchor IS NULL THEN RAISE EXCEPTION 'No eligible remaining anchor; supervisor must review the shared assignment'; END IF;
   UPDATE public.department_work_orders SET anchor_complaint_id=new_anchor WHERE id=p_order;
  END IF;
  DELETE FROM public.department_work_order_reports WHERE order_id=p_order AND complaint_id=p_complaint AND department_id=p_department;
 END IF;
 INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type)
 VALUES(o.officer_id,p_department,CASE WHEN p_action='department_transfer' THEN 'Complaint transferred' ELSE 'Complaint flag approved' END,
 CASE WHEN remaining=0 THEN 'The department assignment has been closed by your head.' ELSE 'One complaint was removed from the shared assignment. Continue the remaining work.' END,'assignment');
END $$;
REVOKE ALL ON FUNCTION app_private.v42_release_scope(uuid,uuid,text,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;

-- Prevent legacy assignment RPCs from silently reopening a scope closed by an approved false complaint.
CREATE OR REPLACE FUNCTION app_private.v42_guard_closed_scope() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $scope_guard$
BEGIN
 IF EXISTS(SELECT 1 FROM app_private.v42_released_work_scopes x
 WHERE x.complaint_id=NEW.complaint_id AND x.department_id=NEW.department_id AND x.action='false_complaint')
 THEN RAISE EXCEPTION 'This complaint scope was closed by supervisor review' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $scope_guard$;
REVOKE ALL ON FUNCTION app_private.v42_guard_closed_scope() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS z_v42_guard_closed_scope ON public.department_work_order_reports;
CREATE TRIGGER z_v42_guard_closed_scope BEFORE INSERT OR UPDATE ON public.department_work_order_reports FOR EACH ROW EXECUTE FUNCTION app_private.v42_guard_closed_scope();


CREATE OR REPLACE FUNCTION public.v42_hod_transfer_complaint(p_complaint uuid,p_source text,p_target text,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=app_private.v38_require_head(p_source); c public.complaints%ROWTYPE; old_labels text[]; labels text[]; order_row record; next_status text;
BEGIN
 IF p_target IS NULL OR p_source=p_target OR coalesce(length(trim(p_reason)),0) NOT BETWEEN 5 AND 500
 OR NOT EXISTS(SELECT 1 FROM public.departments WHERE id=p_target AND is_active)
 THEN RAISE EXCEPTION 'Choose a different active department and enter a reason'; END IF;
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint FOR UPDATE;
 IF NOT FOUND OR c.is_demonstration OR c.status NOT IN ('submitted','assigned','accepted','in_progress','partly_resolved')
 OR app_private.v37_privacy_hold(c.sanitized_description,c.redaction_flags)
 OR EXISTS(SELECT 1 FROM public.ai_classification_reviews r WHERE r.complaint_id=c.id AND r.status='pending')
 THEN RAISE EXCEPTION 'Complaint cannot be transferred'; END IF;
 old_labels:=CASE WHEN cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))>0 THEN c.assigned_department_ids ELSE ARRAY[c.assigned_department_id] END;
 IF NOT coalesce(p_source=ANY(old_labels),false) OR coalesce(p_target=ANY(old_labels),false)
 OR EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=p_source AND i.status IN ('completed','resolved'))
 OR EXISTS(SELECT 1 FROM app_private.v40_false_complaint_flags f WHERE f.complaint_id=c.id AND f.department_id=p_source AND f.status='pending')
 OR EXISTS(SELECT 1 FROM public.department_work_orders o WHERE o.department_id=p_target AND o.anchor_complaint_id=c.id)
 OR EXISTS(SELECT 1 FROM public.department_work_order_reports r WHERE r.complaint_id=c.id AND r.department_id=p_target)
 OR EXISTS(SELECT 1 FROM app_private.v42_released_work_scopes x WHERE x.complaint_id=c.id AND x.department_id=p_target AND x.action='false_complaint')
 THEN RAISE EXCEPTION 'Scope not eligible for transfer'; END IF;
 SELECT array_agg(CASE WHEN x=p_source THEN p_target ELSE x END ORDER BY ord) INTO labels FROM unnest(old_labels) WITH ORDINALITY AS u(x,ord);
 IF cardinality(labels) NOT BETWEEN 1 AND 2 OR EXISTS(SELECT 1 FROM unnest(labels) x WHERE x IS NULL) THEN RAISE EXCEPTION 'Invalid routing state'; END IF;
 FOR order_row IN SELECT r.order_id FROM public.department_work_order_reports r WHERE r.complaint_id=c.id AND r.department_id=p_source ORDER BY r.order_id LOOP
  PERFORM app_private.v42_release_scope(order_row.order_id,c.id,p_source,actor,'department_transfer',trim(p_reason));
 END LOOP;
 -- Do not remove historical issue rows; only close the source department's active scope.
 UPDATE public.complaint_issues SET status='rejected',updated_at=now() WHERE complaint_id=c.id AND department_id=p_source AND status IN ('assigned','under_review','accepted','in_progress');
 INSERT INTO public.complaint_issues(complaint_id,department_id,issue_type,evidence_span,status)
 VALUES(c.id,p_target,'human_verified_department_transfer',app_private.v37_safe_text(c.sanitized_description),'assigned');
 next_status:=CASE WHEN EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=ANY(labels) AND i.status='resolved') THEN 'partly_resolved'
 WHEN EXISTS(SELECT 1 FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=c.id AND o.department_id=ANY(labels) AND o.status IN ('in_progress','returned','pending_review','verified')) THEN 'in_progress'
 ELSE 'assigned' END;
 UPDATE public.complaints SET assigned_department_id=labels[1],assigned_department_ids=labels,is_multilabel=cardinality(labels)>1,status=next_status,updated_at=now() WHERE id=c.id;
 INSERT INTO public.complaint_timeline_events(complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
 VALUES(c.id,next_status,'Department routing updated','محکمہ تبدیل کیا گیا','Your complaint was redirected to the responsible department.','آپ کی شکایت متعلقہ محکمے کو منتقل کر دی گئی ہے۔','department_staff',actor);
 INSERT INTO public.complaint_audit_logs(complaint_id,actor_user_id,action,previous_state,new_state,details)
 VALUES(c.id,actor,'hod_department_transfer',jsonb_build_object('departments',old_labels,'status',c.status),jsonb_build_object('departments',labels,'status',next_status),jsonb_build_object('reason',app_private.v37_safe_text(trim(p_reason)),'source',p_source,'target',p_target));
 RETURN jsonb_build_object('success',true,'assignedDepartments',labels);
END $$;

DROP INDEX IF EXISTS app_private.v40_one_pending_flag;
CREATE UNIQUE INDEX IF NOT EXISTS v42_one_pending_flag_per_report ON app_private.v40_false_complaint_flags(order_id,complaint_id) WHERE status='pending';

CREATE OR REPLACE FUNCTION public.v42_officer_flag_targets(p_order uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE o public.department_work_orders%ROWTYPE; result jsonb;
BEGIN
 SELECT * INTO o FROM public.department_work_orders WHERE id=p_order;
 IF NOT FOUND OR auth.uid() IS NULL OR o.officer_id IS DISTINCT FROM auth.uid() OR NOT coalesce(public.v16_staff_operational_access(auth.uid(),o.department_id,'officer'),false)
 THEN RAISE EXCEPTION 'Assigned officer required' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',c.id,'referenceNumber',c.reference_number,'pending',EXISTS(SELECT 1 FROM app_private.v40_false_complaint_flags f WHERE f.order_id=p_order AND f.complaint_id=c.id AND f.status='pending')) ORDER BY c.reference_number),'[]'::jsonb)
 INTO result FROM public.department_work_order_reports r JOIN public.complaints c ON c.id=r.complaint_id
 WHERE r.order_id=p_order AND r.department_id=o.department_id AND c.status NOT IN ('resolved','rejected') AND o.status IN ('assigned','in_progress','returned');
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.v42_flag_report(p_order uuid,p_complaint uuid,p_reason text,p_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); o public.department_work_orders%ROWTYPE; c public.complaints%ROWTYPE; flag uuid;
BEGIN
 SELECT * INTO c FROM public.complaints WHERE id=p_complaint FOR UPDATE;
 IF NOT FOUND OR c.status IN ('resolved','rejected') OR c.is_demonstration THEN RAISE EXCEPTION 'Complaint not eligible'; END IF;
 SELECT * INTO o FROM public.department_work_orders WHERE id=p_order FOR UPDATE;
 IF actor IS NULL OR NOT FOUND OR o.officer_id IS DISTINCT FROM actor OR NOT coalesce(public.v16_staff_operational_access(actor,o.department_id,'officer'),false)
 THEN RAISE EXCEPTION 'Assigned officer required' USING ERRCODE='42501'; END IF;
 IF o.status NOT IN ('assigned','in_progress','returned') OR p_reason IS NULL OR p_reason NOT IN ('wrong_location','no_issue_found','duplicate_report','other')
 OR coalesce(length(trim(p_note)),0) NOT BETWEEN 5 AND 1000
 OR NOT EXISTS(SELECT 1 FROM public.department_work_order_reports WHERE order_id=o.id AND complaint_id=c.id AND department_id=o.department_id)
 OR EXISTS(SELECT 1 FROM app_private.v42_released_work_scopes WHERE order_id=o.id AND complaint_id=c.id)
 THEN RAISE EXCEPTION 'Flag not eligible'; END IF;
 INSERT INTO app_private.v40_false_complaint_flags(order_id,complaint_id,officer_id,department_id,reason,note)
 VALUES(o.id,c.id,actor,o.department_id,p_reason,app_private.v37_safe_text(trim(p_note)))
 ON CONFLICT (order_id,complaint_id) WHERE status='pending' DO NOTHING RETURNING id INTO flag;
 IF flag IS NULL THEN RETURN jsonb_build_object('success',true,'alreadyPending',true); END IF;
 INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type)
 SELECT m.user_id,o.department_id,'False complaint flag','An officer submitted an individual complaint flag for your decision.','warning'
 FROM public.department_memberships m WHERE m.department_id=o.department_id AND m.status='active' AND m.staff_role='head';
 RETURN jsonb_build_object('success',true);
END $$;

-- Preserve existing single-complaint callers; use the same scoped validation.
CREATE OR REPLACE FUNCTION public.v40_flag_false_complaint(p_order uuid,p_reason text,p_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE anchor uuid;
BEGIN
 SELECT anchor_complaint_id INTO anchor FROM public.department_work_orders WHERE id=p_order;
 RETURN public.v42_flag_report(p_order,anchor,p_reason,p_note);
END $$;

CREATE OR REPLACE FUNCTION public.v40_decide_false_flag(p_flag uuid,p_department text,p_approve boolean,p_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=app_private.v38_require_head(p_department); f app_private.v40_false_complaint_flags%ROWTYPE; c public.complaints%ROWTYPE; o public.department_work_orders%ROWTYPE; labels text[]; next_status text;
BEGIN
 IF p_approve IS NULL OR coalesce(length(trim(p_note)),0) NOT BETWEEN 5 AND 500 THEN RAISE EXCEPTION 'Review reason required'; END IF;
 SELECT * INTO f FROM app_private.v40_false_complaint_flags WHERE id=p_flag AND department_id=p_department;
 IF NOT FOUND OR f.status<>'pending' THEN RAISE EXCEPTION 'Flag no longer pending'; END IF;
 SELECT * INTO c FROM public.complaints WHERE id=f.complaint_id FOR UPDATE;
 SELECT * INTO o FROM public.department_work_orders WHERE id=f.order_id FOR UPDATE;
 SELECT * INTO f FROM app_private.v40_false_complaint_flags WHERE id=p_flag AND department_id=p_department FOR UPDATE;
 IF NOT FOUND OR f.status<>'pending' OR o.department_id IS DISTINCT FROM p_department OR o.officer_id IS DISTINCT FROM f.officer_id THEN RAISE EXCEPTION 'Assignment changed'; END IF;
 IF p_approve THEN
  labels:=CASE WHEN cardinality(coalesce(c.assigned_department_ids,'{}'::text[]))>0 THEN c.assigned_department_ids ELSE ARRAY[c.assigned_department_id] END;
  IF c.status IN ('resolved','rejected') OR NOT coalesce(p_department=ANY(labels),false) THEN RAISE EXCEPTION 'Complaint no longer eligible'; END IF;
  PERFORM app_private.v42_release_scope(o.id,c.id,p_department,actor,'false_complaint',trim(p_note));
  UPDATE public.complaint_issues SET status='rejected',updated_at=now() WHERE complaint_id=c.id AND department_id=p_department AND status NOT IN ('resolved','duplicate');
  IF NOT EXISTS(SELECT 1 FROM unnest(labels) d WHERE NOT EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d AND i.status='rejected') OR EXISTS(SELECT 1 FROM public.complaint_issues i WHERE i.complaint_id=c.id AND i.department_id=d AND i.status NOT IN ('rejected','duplicate'))) THEN next_status:='rejected';
  ELSE next_status:=c.status; END IF;
  UPDATE public.complaints SET status=next_status,updated_at=now() WHERE id=c.id;
  INSERT INTO public.complaint_timeline_events(complaint_id,status,title,title_urdu,description,description_urdu,actor_role,actor_id)
  VALUES(c.id,next_status,'Department reviewed reported issue','محکمانہ جائزہ مکمل',CASE WHEN next_status='rejected' THEN 'The department reviewed and closed this complaint because the reported issue could not be confirmed.' ELSE 'One department closed its scope after reviewing the reported issue. Other departments are unaffected.' END,
  CASE WHEN next_status='rejected' THEN 'متعلقہ محکمے نے جائزے کے بعد شکایت بند کر دی۔' ELSE 'ایک محکمے نے اپنا حصہ بند کیا۔ دوسرے محکمے متاثر نہیں ہوئے۔' END,'department_staff',actor);
 ELSE
  INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type)
  VALUES(f.officer_id,p_department,'Complaint flag declined','The assignment remains active; continue work.','verification');
 END IF;
 UPDATE app_private.v40_false_complaint_flags SET status=CASE WHEN p_approve THEN 'approved' ELSE 'declined' END,reviewed_by=actor,reviewed_at=now(),review_note=app_private.v37_safe_text(trim(p_note)) WHERE id=f.id;
 INSERT INTO public.complaint_audit_logs(complaint_id,actor_user_id,action,previous_state,new_state,details)
 VALUES(c.id,actor,'hod_false_complaint_decision',jsonb_build_object('flag','pending'),jsonb_build_object('flag',CASE WHEN p_approve THEN 'approved' ELSE 'declined' END),jsonb_build_object('flagId',f.id,'department',p_department));
 RETURN jsonb_build_object('success',true);
END $$;
REVOKE ALL ON FUNCTION public.v42_hod_transfer_complaint(uuid,text,text,text),public.v42_officer_flag_targets(uuid),public.v42_flag_report(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v42_hod_transfer_complaint(uuid,text,text,text),public.v42_officer_flag_targets(uuid),public.v42_flag_report(uuid,uuid,text,text) TO authenticated;
