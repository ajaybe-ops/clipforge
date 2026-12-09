-- 003: helper view for the studio dashboard.
CREATE OR REPLACE VIEW project_summaries AS
SELECT
  p.id,
  p.title,
  p.status,
  p.stage,
  p.progress,
  p.source_type,
  p.duration_seconds,
  p.created_at,
  p.updated_at,
  COUNT(c.id) FILTER (WHERE c.status = 'ready') AS ready_clips,
  COUNT(c.id) AS total_clips,
  COALESCE(MAX(c.virality_score), 0) AS top_score
FROM projects p
LEFT JOIN clips c ON c.project_id = p.id
GROUP BY p.id;
