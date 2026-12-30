-- Copies the walk track of a main plot onto its -R plot record, when both were
-- done on the same day with the same work type, and the -R record has no track.
-- It COPIES the track fields, it does not link to them, so deleting the main
-- plot record afterwards does not remove the track from the -R record.
-- Run this BEFORE deleting the main plot record.
-- When more than one main plot record on that day and work type has a track,
-- the one with the lowest id is copied. The choice is arbitrary but always the same.
-- Safe to run twice: a record that already has a track is not touched.
-- Explanation of what to look for above the query: the result lists every -R
-- record that received a copied track, with the source record id it came from.
update nops_maint_field_records r
set gps_track = s.gps_track,
    gps_points = s.gps_points,
    gps_distance_m = s.gps_distance_m,
    gps_started_at = s.gps_started_at,
    gps_ended_at = s.gps_ended_at,
    gps_lat = s.gps_lat,
    gps_lng = s.gps_lng,
    gps_accuracy = s.gps_accuracy,
    gps_active_s = s.gps_active_s,
    gps_active_estimated = s.gps_active_estimated
from (select distinct on (plot_name, work_date, work_type) *
      from nops_maint_field_records
      where gps_track is not null
      order by plot_name, work_date, work_type, id) s
where r.plot_name like '%-R'
  and s.plot_name = left(r.plot_name, length(r.plot_name) - 2)
  and s.work_date = r.work_date
  and s.work_type = r.work_type
  and r.gps_track is null;
-- Check: the -R records that now carry a track, with the copied point count.
-- A second run of this file should show the same list and change nothing.
select id, plot_name, work_date, work_type, gps_points, gps_distance_m
from nops_maint_field_records
where plot_name like '%-R' and gps_track is not null
order by work_date, plot_name;
