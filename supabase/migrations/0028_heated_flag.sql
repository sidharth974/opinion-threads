-- 0028: 'Heated' = at least 10 votes and the leading option under 58% (only a flag; the split stays hidden until you vote).
create or replace view public.feed_prompts as
SELECT id, title, body, category, poll_options, status, published_at, closes_at,
    status = 'published'::prompt_status AND (closes_at IS NULL OR closes_at > now()) AS is_open,
    (( SELECT count(*) FROM preference_votes v WHERE v.prompt_id = p.id))::integer AS vote_count,
    (( SELECT count(*) FROM threads t WHERE t.prompt_id = p.id AND NOT t.is_hidden AND t.deleted_at IS NULL))::integer AS comment_count,
    ( SELECT v.selected_option FROM preference_votes v WHERE v.prompt_id = p.id AND v.user_id = auth.uid()) AS my_vote,
    COALESCE(( SELECT jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'bucket', 'prompt-media', 'path', m.storage_path, 'thumb_path', m.thumb_path, 'width', m.width, 'height', m.height, 'duration_ms', m.duration_ms, 'blurhash', m.blurhash) ORDER BY m."position") AS jsonb_agg
           FROM media m WHERE m.prompt_id = p.id AND m.status = 'ready'::media_status), '[]'::jsonb) AS media,
    (EXISTS ( SELECT 1 FROM profiles h WHERE h.id = p.owner_id AND h.role <> 'owner'::user_role)) AS is_guest,
    edited_at, cover_url, cover_credit, video_id, source_name, source_url, auto_kind, video_short, article,
    (((SELECT count(*) FROM preference_votes v WHERE v.prompt_id = p.id) >= 10) AND (SELECT max(c) * 100.0 / sum(c) FROM (SELECT count(*) AS c FROM preference_votes v WHERE v.prompt_id = p.id GROUP BY v.selected_option) x) < 58) AS is_heated
   FROM prompts p
  WHERE (status = ANY (ARRAY['published'::prompt_status, 'archived'::prompt_status])) AND auth.uid() IS NOT NULL;
