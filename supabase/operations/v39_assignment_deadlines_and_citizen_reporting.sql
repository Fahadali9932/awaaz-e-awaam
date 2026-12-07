-- Release candidate: apply after v38 and isolated lifecycle tests.
-- New orders use the HOD's assigned deadline, not the time the officer opens the portal.
CREATE OR REPLACE FUNCTION app_private.v39_start_on_assignment() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NEW.status='assigned' AND NEW.started_at IS NULL THEN
  IF NEW.due_at IS NULL OR NEW.due_at<=NEW.assigned_at THEN RAISE EXCEPTION 'Invalid assignment deadline'; END IF;
  NEW.started_at:=NEW.assigned_at;
  NEW.effective_deadline_at:=NEW.due_at;
  NEW.assigned_duration_hours:=greatest(1,ceil(extract(epoch FROM (NEW.due_at-NEW.assigned_at))/3600)::integer);
  IF NEW.assigned_duration_hours>720 THEN RAISE EXCEPTION 'Invalid assignment duration'; END IF;
  NEW.status:='in_progress';
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS z_v39_start_on_assignment ON public.department_work_orders;
CREATE TRIGGER z_v39_start_on_assignment BEFORE INSERT ON public.department_work_orders
FOR EACH ROW EXECUTE FUNCTION app_private.v39_start_on_assignment();

-- Migrate existing unstarted orders without extending or resetting their authorized due date.
UPDATE public.department_work_orders SET started_at=assigned_at,effective_deadline_at=due_at,status='in_progress' WHERE status='assigned' AND started_at IS NULL;

ALTER TABLE public.officer_ranking_events DROP CONSTRAINT IF EXISTS officer_ranking_events_event_type_check;
ALTER TABLE public.officer_ranking_events ADD CONSTRAINT officer_ranking_events_event_type_check CHECK(event_type IN ('on_time_completion','overdue_submission','correction_penalty','citizen_dispute','overdue_citizen_report'));

-- Owner-only delayed service reports. One report per officer assignment and citizen complaint.
CREATE TABLE IF NOT EXISTS app_private.v39_overdue_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 order_id uuid NOT NULL REFERENCES public.department_work_orders(id),
 complaint_id uuid NOT NULL REFERENCES public.complaints(id),
 citizen_id uuid NOT NULL,
 officer_id uuid NOT NULL,
 department_id text NOT NULL,
 rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
 note text NOT NULL CHECK (length(trim(note)) BETWEEN 5 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(order_id,complaint_id)
);
ALTER TABLE app_private.v39_overdue_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.v39_overdue_reports FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.v39_citizen_work_status(p_complaint uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); result jsonb;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=p_complaint AND citizen_id=actor AND NOT is_demonstration)
 THEN RAISE EXCEPTION 'Complaint owner required' USING ERRCODE='42501'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('orderId',o.id,'department',o.department_id,'assignedAt',o.assigned_at,
 'deadline',coalesce(o.effective_deadline_at,o.due_at),'status',o.status,'serverNow',now(),
 'reported',EXISTS(SELECT 1 FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint),
 'canReport',o.status IN ('assigned','in_progress','returned') AND now()>=coalesce(o.effective_deadline_at,o.due_at)+interval '48 hours'
 AND NOT EXISTS(SELECT 1 FROM app_private.v39_overdue_reports x WHERE x.order_id=o.id AND x.complaint_id=p_complaint)) ORDER BY o.assigned_at),'[]'::jsonb) INTO result
 FROM public.department_work_order_reports r JOIN public.department_work_orders o ON o.id=r.order_id WHERE r.complaint_id=p_complaint;
 RETURN result;
END $$;

CREATE OR REPLACE FUNCTION public.v39_report_overdue_officer(p_complaint uuid,p_order uuid,p_rating integer,p_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid:=auth.uid(); o public.department_work_orders%ROWTYPE; report_id uuid;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT 1 FROM public.complaints WHERE id=p_complaint AND citizen_id=actor AND NOT is_demonstration)
 THEN RAISE EXCEPTION 'Complaint owner required' USING ERRCODE='42501'; END IF;
 IF p_rating IS NULL OR p_rating NOT BETWEEN 1 AND 5 OR coalesce(length(trim(p_note)),0) NOT BETWEEN 5 AND 1000 THEN RAISE EXCEPTION 'Rating and report required'; END IF;
 SELECT * INTO o FROM public.department_work_orders WHERE id=p_order FOR UPDATE;
 IF NOT FOUND OR o.status NOT IN ('assigned','in_progress','returned') OR now()<coalesce(o.effective_deadline_at,o.due_at)+interval '48 hours'
 OR NOT EXISTS(SELECT 1 FROM public.department_work_order_reports WHERE order_id=o.id AND complaint_id=p_complaint)
 THEN RAISE EXCEPTION 'Report not eligible'; END IF;
 INSERT INTO app_private.v39_overdue_reports(order_id,complaint_id,citizen_id,officer_id,department_id,rating,note)
 VALUES(o.id,p_complaint,actor,o.officer_id,o.department_id,p_rating,app_private.v37_safe_text(trim(p_note)))
 ON CONFLICT(order_id,complaint_id) DO NOTHING RETURNING id INTO report_id;
 IF report_id IS NULL THEN RETURN jsonb_build_object('success',true,'alreadyReported',true); END IF;
 -- Unique order/event limits penalties to one overdue-report deduction per order.
 INSERT INTO public.officer_ranking_events(officer_id,order_id,department_id,event_type,points_delta,notes)
 VALUES(o.officer_id,o.id,o.department_id,'overdue_citizen_report',-(6-p_rating)*2,'Overdue service report')
 ON CONFLICT(order_id,event_type) DO NOTHING;
 INSERT INTO public.staff_notifications(user_id,department_id,title,message,notification_type)
 SELECT m.user_id,o.department_id,'Overdue officer report','A citizen reported an overdue assignment.','warning'
 FROM public.department_memberships m WHERE m.department_id=o.department_id AND m.staff_role='head' AND m.status='active';
 RETURN jsonb_build_object('success',true);
END $$;

CREATE OR REPLACE FUNCTION public.v39_hod_overdue_reports(p_department text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM app_private.v38_require_head(p_department);
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'referenceNumber',c.reference_number,'officerId',r.officer_id,'officerName',coalesce(p.full_name,'Officer'),'rating',r.rating,'note',r.note,'createdAt',r.created_at) ORDER BY r.created_at DESC),'[]'::jsonb)
 INTO result FROM app_private.v39_overdue_reports r JOIN public.complaints c ON c.id=r.complaint_id LEFT JOIN public.profiles p ON p.id=r.officer_id WHERE r.department_id=p_department;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.v39_citizen_work_status(uuid),public.v39_report_overdue_officer(uuid,uuid,integer,text),public.v39_hod_overdue_reports(text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.v39_citizen_work_status(uuid),public.v39_report_overdue_officer(uuid,uuid,integer,text),public.v39_hod_overdue_reports(text) TO authenticated;
