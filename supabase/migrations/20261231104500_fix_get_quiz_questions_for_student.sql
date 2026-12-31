-- Fix get_quiz_questions_for_student RPC so it does not reference nonexistent courses.created_by
-- and properly authorizes instructors, admins, and enrolled students while returning part_id.

DROP FUNCTION IF EXISTS public.get_quiz_questions_for_student(uuid);

CREATE OR REPLACE FUNCTION public.get_quiz_questions_for_student(p_assignment_id uuid)
  RETURNS TABLE (
    id uuid,
    assignment_id uuid,
    part_id uuid,
    question_code text,
    question_type text,
    question_text text,
    question_image_url text,
    options jsonb,
    correct_answer jsonb,
    feedback text,
    ai_feedback text,
    points integer,
    order_index integer,
    created_at timestamptz,
    updated_at timestamptz
  )
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = public
  AS $$
DECLARE
  v_assignment record;
  v_current_user uuid;
  v_user_role app_role;
  v_is_instructor boolean := false;
  v_has_submitted boolean := false;
  v_can_see_answers boolean := false;
BEGIN
  v_current_user := auth.uid();

  IF v_current_user IS NULL THEN
    RETURN;
  END IF;

  -- Get assignment details
  SELECT * INTO v_assignment
  FROM elearning_assignments
  WHERE elearning_assignments.id = p_assignment_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  v_user_role := public.get_user_role(v_current_user);

  -- Check if user is admin/sub_admin/super_admin or instructor of this class/course
  IF v_user_role IN ('admin'::app_role, 'sub_admin'::app_role, 'super_admin'::app_role) THEN
    v_is_instructor := true;
  ELSE
    SELECT EXISTS (
      SELECT 1
      FROM elearning_classes c
      WHERE c.id = v_assignment.elearning_class_id
      AND (
        c.instructor_profile_id = v_current_user
        OR EXISTS (
          SELECT 1
          FROM course_instructors ci
          WHERE ci.course_id = c.course_id
          AND ci.instructor_profile_id = v_current_user
          AND (ci.class_group_id IS NULL OR ci.class_group_id = c.class_group_id)
        )
      )
    ) INTO v_is_instructor;
  END IF;

  IF v_is_instructor THEN
    v_can_see_answers := true;
  ELSE
    SELECT EXISTS (
      SELECT 1
      FROM elearning_submissions es
      WHERE es.assignment_id = p_assignment_id
      AND es.student_profile_id = v_current_user
    ) INTO v_has_submitted;

    IF v_has_submitted AND (
      v_assignment.show_answer_mode IN ('after_quiz', 'after_each', 'after_submission')
      OR (v_assignment.show_answer_mode = 'after_deadline' AND v_assignment.due_date < now())
    ) THEN
      v_can_see_answers := true;
    END IF;
  END IF;

  RETURN QUERY
  SELECT
    q.id,
    q.assignment_id,
    q.part_id,
    q.question_code,
    q.question_type,
    q.question_text,
    q.question_image_url,
    q.options,
    CASE WHEN v_can_see_answers THEN q.correct_answer ELSE NULL END AS correct_answer,
    CASE WHEN v_can_see_answers THEN q.feedback ELSE NULL END AS feedback,
    CASE WHEN v_can_see_answers THEN q.ai_feedback ELSE NULL END AS ai_feedback,
    q.points,
    q.order_index,
    q.created_at,
    q.updated_at
  FROM elearning_quiz_questions q
  WHERE q.assignment_id = p_assignment_id
  ORDER BY q.order_index ASC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_quiz_questions_for_student(uuid) TO authenticated;
