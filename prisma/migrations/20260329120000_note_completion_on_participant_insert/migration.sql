-- After each new participant row, recompute whether the note has reached its threshold.
-- Creator email does not count toward the participant total (defense in depth; app also rejects creator rows).

CREATE OR REPLACE FUNCTION public.recheck_note_completion_after_participant_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_threshold integer;
  v_creator_email text;
  v_non_creator_count bigint;
BEGIN
  SELECT n.threshold, n.creator_email
  INTO v_threshold, v_creator_email
  FROM notes AS n
  WHERE n.id = NEW.note_id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*)::bigint
  INTO v_non_creator_count
  FROM participants AS p
  WHERE p.note_id = NEW.note_id
    AND lower(trim(p.email)) IS DISTINCT FROM lower(trim(v_creator_email));

  IF v_non_creator_count >= v_threshold THEN
    UPDATE notes AS n
    SET
      status = 'completed'::"NoteStatus",
      unlocked_at = COALESCE(n.unlocked_at, now())
    WHERE n.id = NEW.note_id
      AND n.status = 'pending'::"NoteStatus";
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS participants_after_insert_recheck_note_completion ON participants;

CREATE TRIGGER participants_after_insert_recheck_note_completion
  AFTER INSERT ON participants
  FOR EACH ROW
  EXECUTE PROCEDURE public.recheck_note_completion_after_participant_insert();
